import { DEFAULT_SETTINGS } from '../config/defaults';
import { resolveRoom, type ProjectOpening, type RoomConfig } from '../config/room';
import { PRESETS } from '../layouts/presets';
import { mergeRoom, normalizePlan, storage, uid, type SavedVariant } from './store';
import type { PlanState, Settings, V2 } from './types';

export type { ProjectOpening } from '../config/room';

export interface ProjectSetup {
  name: string;
  width: number;
  length: number;
  height: number;
  shape?: 'rectangle' | 'lShape';
  notchWidth?: number;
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

export interface ProjectWorkspace {
  version: 1;
  activeId: string;
  projects: ProjectRecord[];
}

export const PROJECT_LIMITS = {
  minSide: 100, maxSide: 1500, minHeight: 180, maxHeight: 600,
  maxOpenings: 16, openingEdge: 8, minOpeningGap: 12, minHeadroom: 8,
};
export const PROJECT_STORAGE_KEY = 'roomplanner.projects.v1';

export function projectPolygon(setup: ProjectSetup): V2[] {
  const { width, length } = setup;
  if (setup.shape !== 'lShape') return [[0, 0], [width, 0], [width, length], [0, length]];
  const x = width - (setup.notchWidth ?? width / 2);
  const z = setup.notchLength ?? length / 2;
  return [[0, 0], [x, 0], [x, z], [width, z], [width, length], [0, length]];
}

export function projectWalls(setup: ProjectSetup) {
  const polygon = projectPolygon(setup);
  const labels = setup.shape === 'lShape'
    ? ['Oben', 'Aussparung links', 'Aussparung unten', 'Rechts', 'Unten', 'Links']
    : ['Oben', 'Rechts', 'Unten', 'Links'];
  return polygon.map(([x, z], i) => {
    const next = polygon[(i + 1) % polygon.length];
    return { label: labels[i], length: Math.hypot(next[0] - x, next[1] - z) };
  });
}

function inRange(value: number | undefined, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

export function validateProjectSetup(setup: ProjectSetup): string[] {
  const { minSide, maxSide, minHeight, maxHeight, maxOpenings, openingEdge, minOpeningGap, minHeadroom } = PROJECT_LIMITS;
  const issues: string[] = [];
  if (!setup.name.trim() || setup.name.trim().length > 80) issues.push('Gib einen Projektnamen mit 1 bis 80 Zeichen ein.');
  if (!inRange(setup.width, minSide, maxSide) || !inRange(setup.length, minSide, maxSide)) {
    issues.push(`Breite und Länge müssen zwischen ${minSide} und ${maxSide} cm liegen.`);
  }
  if (!inRange(setup.height, minHeight, maxHeight)) issues.push(`Die Raumhöhe muss zwischen ${minHeight} und ${maxHeight} cm liegen.`);
  if (setup.shape === 'lShape' && (!inRange(setup.notchWidth, 50, setup.width - minSide) || !inRange(setup.notchLength, 50, setup.length - minSide))) {
    issues.push('Die Aussparung muss mindestens 50 cm breit und tief sein. Die verbleibenden Schenkel brauchen jeweils mindestens 100 cm.');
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
  });
  return issues;
}

export function createProjectRoom(setup: ProjectSetup, previous?: RoomConfig): RoomConfig {
  const issues = validateProjectSetup(setup);
  if (issues.length) throw new Error(issues[0]);
  return {
    layout: 'custom',
    name: setup.name.trim(),
    shape: setup.shape ?? 'rectangle',
    polygon: projectPolygon(setup),
    projectOpenings: setup.openings.map((op) => ({ ...op, sill: op.kind === 'door' ? 0 : op.sill })),
    wallLabels: projectWalls(setup).map((w) => w.label),
    ceilingHeight: setup.height,
    exteriorSegments: [...new Set(setup.openings.filter((op) => op.kind === 'window').map((op) => op.wall))],
    wallThickness: previous?.wallThickness ?? { exterior: 24, interior: 12 },
    floor: previous?.floor ?? { finish: 'oak', wear: 0 },
    orientation: previous?.orientation ?? { balconyAzimuth: 0, latitude: 50, longitude: 10 },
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
  if (room.layout !== 'custom') return undefined;
  const width = Math.max(...room.polygon.map(([x]) => x));
  const length = Math.max(...room.polygon.map(([, z]) => z));
  return {
    name, width, length, height: room.ceilingHeight, shape: room.shape ?? 'rectangle',
    notchWidth: room.shape === 'lShape' ? width - room.polygon[1][0] : undefined,
    notchLength: room.shape === 'lShape' ? room.polygon[2][1] : undefined,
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
    isLegacy: project.room.layout !== 'custom', area: resolveRoom(project.room).area, itemCount: project.plan.items.length,
  }));
}

export function openProjectWorkspace(): { workspace: ProjectWorkspace; welcome: boolean } {
  try {
    const raw = localStorage.getItem(PROJECT_STORAGE_KEY);
    if (raw) {
      const state = JSON.parse(raw) as ProjectWorkspace;
      if (state.version === 1 && Array.isArray(state.projects) && state.projects.some((p) => p.id === state.activeId)) {
        const projects = state.projects.map((p) => ({
          ...p,
          room: mergeRoom(p.room),
          plan: normalizePlan(p.plan),
          settings: { ...DEFAULT_SETTINGS, ...p.settings, lightGroups: { ...DEFAULT_SETTINGS.lightGroups, ...p.settings?.lightGroups } },
          variants: (p.variants ?? []).map((v) => ({ ...v, plan: normalizePlan(v.plan) })),
        }));
        return { workspace: { ...state, projects }, welcome: false };
      }
    }
  } catch (error) {
    console.warn('Projekte konnten nicht gelesen werden', error);
  }
  const plan = storage.loadPlan();
  const project: ProjectRecord = {
    id: uid('project'), name: 'WG-Zimmer', plan: plan ?? PRESETS[0].build(),
    room: storage.loadRoom(), settings: storage.loadSettings(), variants: storage.loadVariants(),
  };
  return { workspace: { version: 1, activeId: project.id, projects: [project] }, welcome: !plan };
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
