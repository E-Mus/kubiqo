import { DEFAULT_SETTINGS } from '../config/defaults';
import { hasEditableContour, resolveRoom, type ProjectOpening, type RoomConfig } from '../config/room';
import { EXAMPLE_PROJECTS, removeObsoleteWgExampleVariant } from '../projects/examples';
import { mergeRoom, normalizePlan, storage, uid, type SavedVariant } from './store';
import type { PlanState, Settings, V2 } from './types';
import { add, bbox, cross, dist, distPointSegment, dot, mul, norm, raySegment, signedArea, sub } from './math2d';

export type { ProjectOpening } from '../config/room';

export interface ProjectSetup {
  name: string;
  width: number;
  length: number;
  height: number;
  /** lShape: Aussparung oben rechts. chamfer: schräge Wand unten links. */
  shape?: RoomConfig['shape'];
  /** Ecken in Zentimetern, im Uhrzeigersinn in der Draufsicht. */
  polygon?: V2[];
  /** Breite der Aussparung bzw. der Schräge entlang der unteren Wand */
  notchWidth?: number;
  /** Tiefe der Aussparung bzw. der Schräge entlang der linken Wand */
  notchLength?: number;
  openings: ProjectOpening[];
  template: 'empty' | 'bedroom' | 'living' | 'office';
}

export interface ProjectSummary {
  id: string;
  name: string;
  active: boolean;
  isLegacy: boolean;
  area: number;
  itemCount: number;
}

export interface ProjectRecord {
  id: string;
  name: string;
  room: RoomConfig;
  plan: PlanState;
  settings: Settings;
  variants: SavedVariant[];
}

export interface ApartmentRecord {
  id: string;
  name: string;
  roomIds: string[];
}

export interface ProjectWorkspace {
  version: 1;
  activeId: string;
  projects: ProjectRecord[];
  apartments?: ApartmentRecord[];
}

export const PROJECT_LIMITS = {
  minSide: 100, maxSide: 1500, minHeight: 180, maxHeight: 600,
  maxOpenings: 16, openingEdge: 8, minOpeningGap: 12, minHeadroom: 8,
};
export const PROJECT_STORAGE_KEY = 'roomplanner.projects.v1';

export function projectPolygon(setup: ProjectSetup): V2[] {
  const { width, length } = setup;
  if (setup.shape === 'polygon') return setup.polygon ?? [];
  if (setup.shape === 'chamfer') {
    return [[0, 0], [width, 0], [width, length], [setup.notchWidth ?? width / 3, length], [0, length - (setup.notchLength ?? length / 3)]];
  }
  if (setup.shape !== 'lShape') return [[0, 0], [width, 0], [width, length], [0, length]];
  const x = width - (setup.notchWidth ?? width / 2);
  const z = setup.notchLength ?? length / 2;
  return [[0, 0], [x, 0], [x, z], [width, z], [width, length], [0, length]];
}

const WALL_LABELS: Record<NonNullable<ProjectSetup['shape']>, string[]> = {
  rectangle: ['Oben', 'Rechts', 'Unten', 'Links'],
  lShape: ['Oben', 'Aussparung links', 'Aussparung unten', 'Rechts', 'Unten', 'Links'],
  chamfer: ['Oben', 'Rechts', 'Unten', 'Schräge', 'Links'],
  polygon: [],
};

/** Seite jeder Wand, damit Öffnungen beim Wechsel der Raumform an derselben Seite bleiben */
const WALL_SIDES: Record<NonNullable<ProjectSetup['shape']>, string[]> = {
  rectangle: ['top', 'right', 'bottom', 'left'],
  lShape: ['top', 'notchLeft', 'notchBottom', 'right', 'bottom', 'left'],
  chamfer: ['top', 'right', 'bottom', 'cut', 'left'],
  polygon: [],
};
const SIDE_FALLBACK: Record<string, string> = { notchLeft: 'right', notchBottom: 'top', cut: 'bottom' };

/** Wandindex nach dem Wechsel der Raumform */
export function mapWallToShape(wall: number, from: ProjectSetup['shape'], to: ProjectSetup['shape']) {
  const side = WALL_SIDES[from ?? 'rectangle'][wall] ?? 'top';
  const target = WALL_SIDES[to ?? 'rectangle'];
  const index = target.indexOf(side);
  return index >= 0 ? index : Math.max(0, target.indexOf(SIDE_FALLBACK[side] ?? 'top'));
}

export function projectWalls(setup: ProjectSetup) {
  const polygon = projectPolygon(setup);
  const labels = WALL_LABELS[setup.shape ?? 'rectangle'];
  return polygon.map(([x, z], i) => {
    const next = polygon[(i + 1) % polygon.length];
    return { label: labels[i] ?? `Wand ${i + 1}`, length: Math.hypot(next[0] - x, next[1] - z) };
  });
}

/** Legt eine Öffnung mit ihrem bisherigen Mittelpunkt möglichst nahe an der neuen Kontur ab. */
export function moveOpeningToContour(opening: ProjectOpening, before: V2[], after: V2[]): ProjectOpening {
  const start = before[opening.wall];
  if (!start || after.length < 2) return opening;
  const direction = norm(sub(before[(opening.wall + 1) % before.length], start));
  const center = add(start, mul(direction, opening.offset + opening.width / 2));
  let best = opening, nearest = Infinity;
  for (const [wall, point] of after.entries()) {
    const edge = sub(after[(wall + 1) % after.length], point);
    const length = Math.hypot(...edge);
    const offset = Math.max(PROJECT_LIMITS.openingEdge, Math.min(
      length - opening.width - PROJECT_LIMITS.openingEdge,
      dot(sub(center, point), norm(edge)) - opening.width / 2,
    ));
    if (offset + opening.width + PROJECT_LIMITS.openingEdge > length) continue;
    const distance = dist(center, add(point, mul(norm(edge), offset + opening.width / 2)));
    if (distance < nearest) {
      nearest = distance;
      const reversed = dot(direction, edge) < 0;
      best = { ...opening, wall, offset: Math.round(offset * 10) / 10,
        hinge: reversed ? opening.hinge === 'end' ? 'start' : 'end' : opening.hinge };
    }
  }
  return best;
}

function contourIssue(points: V2[]): string | undefined {
  if (points.length < 3 || points.length > 64 || points.some((point) =>
    !Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite))) {
    return 'Gib 3 bis 64 gültige Eckpunkte ein.';
  }
  const edges = points.map((a, index) => ({ a, b: points[(index + 1) % points.length] }));
  for (const [i, { a, b }] of edges.entries()) {
    const d = sub(b, a), next = sub(edges[(i + 1) % edges.length].b, b);
    if (dist(a, b) < 1 || (Math.abs(cross(d, next)) < 1e-7 && dot(d, next) < 0)) {
      return 'Jede Wand muss mindestens 1 cm lang sein und darf sich nicht überlappen.';
    }
    for (let j = i + 2; j < edges.length; j++) {
      if (i === 0 && j === edges.length - 1) continue;
      const { a: c, b: e } = edges[j];
      const t = raySegment(a, d, c, e);
      if ((t !== null && t <= 1 + 1e-7) || [c, e].some((point) => distPointSegment(point, a, b) < 1e-7)
        || [a, b].some((point) => distPointSegment(point, c, e) < 1e-7)) {
        return 'Wände dürfen einander nicht kreuzen oder berühren.';
      }
    }
  }
  if (signedArea(points) <= 0) return 'Die Kontur muss Fläche einschließen und im Uhrzeigersinn verlaufen.';
}

function inRange(value: number | undefined, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

export function validateProjectSetup(setup: ProjectSetup): string[] {
  const { minSide, maxSide, minHeight, maxHeight, maxOpenings, openingEdge, minOpeningGap, minHeadroom } = PROJECT_LIMITS;
  const issues: string[] = [];
  if (!setup.name.trim() || setup.name.trim().length > 80) issues.push('Gib einen Projektnamen mit 1 bis 80 Zeichen ein.');
  const points = projectPolygon(setup);
  if (setup.shape === 'polygon') {
    const issue = contourIssue(points);
    if (issue) return [...issues, issue];
  }
  const bounds = bbox(points);
  const width = setup.shape === 'polygon' ? bounds.maxX - bounds.minX : setup.width;
  const length = setup.shape === 'polygon' ? bounds.maxZ - bounds.minZ : setup.length;
  if (!inRange(width, minSide, maxSide) || !inRange(length, minSide, maxSide)) {
    issues.push(`Breite und Länge müssen zwischen ${minSide} und ${maxSide} cm liegen.`);
  }
  if (!inRange(setup.height, minHeight, maxHeight)) issues.push(`Die Raumhöhe muss zwischen ${minHeight} und ${maxHeight} cm liegen.`);
  if (setup.shape === 'lShape' && (!inRange(setup.notchWidth, 50, setup.width - minSide) || !inRange(setup.notchLength, 50, setup.length - minSide))) {
    issues.push('Die Aussparung muss mindestens 50 cm breit und tief sein. Die verbleibenden Schenkel brauchen jeweils mindestens 100 cm.');
  }
  if (setup.shape === 'chamfer' && (!inRange(setup.notchWidth, 20, setup.width - 50) || !inRange(setup.notchLength, 20, setup.length - 50))) {
    issues.push('Die Schräge muss entlang beider Wände mindestens 20 cm lang sein. Die angrenzenden Wände brauchen jeweils mindestens 50 cm.');
  }
  if (setup.openings.length > maxOpenings) issues.push(`Je Raum sind bis zu ${maxOpenings} Öffnungen möglich.`);

  const walls = projectWalls(setup);
  setup.openings.forEach((op, i) => {
    const wall = walls[op.wall];
    const label = `Öffnung ${i + 1}`;
    const window = op.kind === 'window';
    if ((!window && op.kind !== 'door') || !wall) {
      issues.push(`${label} braucht einen Typ und eine Wand.`);
      return;
    }
    if (op.style && !(window ? op.style === 'tiltTurn' : ['outward', 'sliding', 'passage'].includes(op.style))) {
      issues.push(`${label} hat eine ungültige Öffnungsart.`);
    }
    const minWidth = window ? 30 : 50;
    const minOpeningHeight = window ? 30 : 160;
    const sill = window ? op.sill : 0;
    if (!inRange(sill, window ? 15 : 0, setup.height) ||
      !inRange(op.height, minOpeningHeight, setup.height - sill - minHeadroom)) {
      issues.push(`${label} braucht mindestens ${minOpeningHeight} cm Höhe und ${minHeadroom} cm Abstand zur Decke.`);
    }
    if (!inRange(op.width, minWidth, wall.length - 2 * openingEdge) ||
      !inRange(op.offset, openingEdge, wall.length - op.width - openingEdge)) {
      issues.push(`${label} braucht mindestens ${minWidth} cm Breite und ${openingEdge} cm Abstand zu den Wandecken.`);
    } else if (setup.openings.slice(0, i).some((other) =>
      other.wall === op.wall && other.offset + other.width + minOpeningGap > op.offset && op.offset + op.width + minOpeningGap > other.offset)) {
      issues.push(`${label} braucht ${minOpeningGap} cm Abstand zu anderen Öffnungen an derselben Wand.`);
    }
    if (op.style === 'sliding') {
      const parking = op.hinge === 'end' ? op.offset + op.width * 2 : op.offset - op.width;
      if (parking < 0 || parking > wall.length) issues.push(`${label} braucht neben der Öffnung eine freie Wandlänge in Türbreite.`);
    }
  });
  return issues;
}

export function createProjectRoom(setup: ProjectSetup, previous?: RoomConfig): RoomConfig {
  const issues = validateProjectSetup(setup);
  if (issues.length) throw new Error(issues[0]);
  const surfaces = previous?.surfaces ? structuredClone(previous.surfaces) : undefined;
  let roofSlopes = previous?.roofSlopes ? structuredClone(previous.roofSlopes) : undefined;
  const polygon = projectPolygon(setup);
  if (previous && (previous.shape !== setup.shape || (setup.shape === 'polygon'
      && JSON.stringify(previous.polygon) !== JSON.stringify(polygon)))) {
    const remap = (index: number) => {
      if (previous.shape !== 'polygon' && setup.shape !== 'polygon') {
        return WALL_SIDES[setup.shape ?? 'rectangle'].indexOf(WALL_SIDES[previous.shape ?? 'rectangle'][index]);
      }
      const start = previous.polygon[index];
      if (!start) return -1;
      const midpoint = mul(add(start, previous.polygon[(index + 1) % previous.polygon.length]), 0.5);
      const distances = polygon.map((point, i) => distPointSegment(midpoint, point, polygon[(i + 1) % polygon.length]));
      return distances.indexOf(Math.min(...distances));
    };
    if (surfaces?.wallAccents) surfaces.wallAccents = Object.fromEntries(Object.entries(surfaces.wallAccents)
      .map(([wall, color]) => [remap(Number(wall)), color] as const).filter(([wall]) => wall >= 0));
    const mappedSlopes = new Map<number, NonNullable<RoomConfig['roofSlopes']>[number]>();
    for (const slope of roofSlopes ?? []) {
      const wall = remap(slope.wall);
      if (wall >= 0 && !mappedSlopes.has(wall) && slope.kneeHeight < setup.height) mappedSlopes.set(wall, { ...slope, wall });
    }
    if (roofSlopes) roofSlopes = [...mappedSlopes.values()];
  }
  if (surfaces?.wallAccents) {
    surfaces.wallAccents = Object.fromEntries(Object.entries(surfaces.wallAccents).filter(([wall]) => Number(wall) < polygon.length));
  }
  return {
    layout: 'custom',
    name: setup.name.trim(),
    shape: setup.shape ?? 'rectangle',
    polygon: structuredClone(polygon),
    projectOpenings: setup.openings.map((op) => ({ ...op, sill: op.kind === 'door' ? 0 : op.sill })),
    wallLabels: projectWalls(setup).map((w) => w.label),
    ceilingHeight: setup.height,
    exteriorSegments: [...new Set(setup.openings.filter((op) => op.kind === 'window').map((op) => op.wall))],
    wallThickness: previous?.wallThickness ?? { exterior: 24, interior: 12 },
    floor: previous?.floor ?? { finish: 'oak', wear: 0 },
    surfaces,
    roofSlopes,
    fixtures: previous?.fixtures ? structuredClone(previous.fixtures) : undefined,
    orientation: previous?.orientation ?? { balconyAzimuth: 0, latitude: 50, longitude: 10, region: 'central', utcOffset: 1, dst: 'eu' },
    floorLevelAboveGround: 20,
    measured: [],
    // Die Aufmaßfelder bleiben für ältere JSON-Exporte Bestandteil von RoomConfig.
    windowWall: { segment: -1, chain: [], reconcile: 'scaleWalls' },
    window: { sillHeight: 90, height: 120, frameWidth: 4.5, leafCount: 1, transomHeight: 0, transomLeafCount: 0, openAngle: 90, boxDepth: 0, outerOpensOutward: false },
    balconyDoor: { height: 210, thresholdHeight: 0, frameWidth: 4.5, leafCount: 1, openAngle: 90, transomHeight: 0, transomLeafCount: 0, double: false, outerOpensOutward: false },
    entryDoor: { segment: -1, width: 90, height: 200, offset: null, hinge: 'start', openAngle: 90 },
    balcony: { depth: 0, railingHeight: 0, overhang: 0, fullWidth: false },
  };
}

export function getProjectSetup(name: string, room: RoomConfig): ProjectSetup | undefined {
  if (!hasEditableContour(room)) return undefined;
  const bounds = bbox(room.polygon);
  const width = bounds.maxX - bounds.minX;
  const length = bounds.maxZ - bounds.minZ;
  return {
    name, width, length, height: room.ceilingHeight, shape: room.shape ?? 'rectangle',
    polygon: room.shape === 'polygon' ? structuredClone(room.polygon) : undefined,
    notchWidth: room.shape === 'lShape' ? width - room.polygon[1][0] : room.shape === 'chamfer' ? room.polygon[3][0] : undefined,
    notchLength: room.shape === 'lShape' ? room.polygon[2][1] : room.shape === 'chamfer' ? length - room.polygon[4][1] : undefined,
    openings: structuredClone(room.projectOpenings ?? []), template: 'empty',
  };
}

export function newProjectSettings(): Settings {
  return {
    ...structuredClone(DEFAULT_SETTINGS), ambientOcclusion: false, showDimensions: false,
    showBeam: false, artificialLight: true,
  };
}

export function projectSummaries(workspace: ProjectWorkspace): ProjectSummary[] {
  return workspace.projects.map((project) => ({
    id: project.id, name: project.name, active: project.id === workspace.activeId,
    isLegacy: !hasEditableContour(project.room), area: resolveRoom(project.room).area, itemCount: project.plan.items.length,
  }));
}

export function normalizeProjectWorkspace(state: ProjectWorkspace | undefined): ProjectWorkspace | undefined {
  if (state?.version !== 1 || !Array.isArray(state.projects) || !state.projects.some((project) => project.id === state.activeId)) return;
  const projects = state.projects.map((p) => removeObsoleteWgExampleVariant({
    ...p,
    room: mergeRoom(p.room),
    plan: normalizePlan(p.plan),
    settings: { ...DEFAULT_SETTINGS, ...p.settings, lightGroups: { ...DEFAULT_SETTINGS.lightGroups, ...p.settings?.lightGroups } },
    variants: (p.variants ?? []).map((v) => ({ ...v, plan: normalizePlan(v.plan) })),
  }));
  if (!Array.isArray(state.apartments)) return { version: 1, activeId: state.activeId, projects };
  const apartmentIds = new Set<string>();
  const availableRooms = new Set(projects.map((project) => project.id));
  const apartments: ApartmentRecord[] = [];
  for (const entry of state.apartments) {
    if (!entry || typeof entry.id !== 'string' || !entry.id.trim() || apartmentIds.has(entry.id) ||
        typeof entry.name !== 'string' || !entry.name.trim() || !Array.isArray(entry.roomIds)) continue;
    apartmentIds.add(entry.id);
    apartments.push({ id: entry.id, name: entry.name, roomIds: entry.roomIds.filter((id) => availableRooms.delete(id)) });
  }
  return { version: 1, activeId: state.activeId, projects, apartments };
}

export function openProjectWorkspace(): { workspace: ProjectWorkspace; welcome: boolean } {
  try {
    const raw = localStorage.getItem(PROJECT_STORAGE_KEY);
    if (raw) {
      const workspace = normalizeProjectWorkspace(JSON.parse(raw) as ProjectWorkspace);
      if (workspace) return { workspace, welcome: false };
    }
  } catch (error) {
    console.warn('Projekte konnten nicht gelesen werden', error);
  }
  const plan = storage.loadPlan();
  if (plan) {
    // Frühere Einzelversion: vorhandenes WG-Zimmer übernehmen
    const project: ProjectRecord = {
      id: uid('project'), name: 'WG-Zimmer', plan,
      room: storage.loadRoom(), settings: storage.loadSettings(), variants: storage.loadVariants(),
    };
    return { workspace: { version: 1, activeId: project.id, projects: [project] }, welcome: false };
  }
  // Erster Start: Beispielprojekte anlegen
  const projects = EXAMPLE_PROJECTS.map((example) => ({ ...example.build(), id: uid('project') }));
  return { workspace: { version: 1, activeId: projects[0].id, projects }, welcome: true };
}

/** Ein Beispielprojekt als neues, eigenständiges Projekt */
export function createExampleProject(exampleId: string): ProjectRecord | undefined {
  const example = EXAMPLE_PROJECTS.find((e) => e.id === exampleId);
  return example && { ...example.build(), id: uid('project') };
}

export function writeProjectWorkspace(workspace: ProjectWorkspace): boolean {
  try {
    localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(workspace));
    return true;
  } catch (error) {
    console.warn('Projekte konnten nicht gespeichert werden', error);
    return false;
  }
}
