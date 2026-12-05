import { DEFAULT_SETTINGS } from '../config/defaults';
import { DEFAULT_ROOM, FLOOR_FINISHES, hasEditableContour, isRoomColor, resolveRoom, type RoomConfig } from '../config/room';
import { FIXTURES } from '../room/construction';
import { DEFS } from '../furniture/registry';
import { dist, signedArea } from './math2d';
import { PROJECT_LIMITS, getProjectSetup, validateProjectSetup, type ApartmentRecord, type ProjectRecord, type ProjectWorkspace } from './projects';
import { mergeRoom, normalizeItemMetadata, normalizePlan, uid, type SavedVariant } from './store';
import type { PlanState, Settings, V2 } from './types';

const BACKUP_FORMAT = 'wg-zimmer-planner-backup';

interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: 1;
  workspace: ProjectWorkspace;
}

export function serializeProjectBackup(workspace: ProjectWorkspace): string {
  const file: BackupFile = { format: BACKUP_FORMAT, version: 1, workspace };
  return JSON.stringify(file, null, 2);
}

export function apartmentWorkspace(workspace: ProjectWorkspace, id: string): ProjectWorkspace | undefined {
  const apartment = workspace.apartments?.find((entry) => entry.id === id);
  if (!apartment?.roomIds.length) return;
  const roomIds = new Set(apartment.roomIds);
  const projects = workspace.projects.filter((project) => roomIds.has(project.id));
  if (!projects.length) return;
  const activeId = projects.some((project) => project.id === workspace.activeId) ? workspace.activeId : projects[0].id;
  return { version: 1, activeId, projects, apartments: [apartment] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPoint(value: unknown): value is V2 {
  return Array.isArray(value) && value.length === 2 && value.every(isNumber);
}

function invalid(context: string, reason: string): never {
  throw new Error(`${context}. ${reason}`);
}

/** Prüft vorhandene Felder, während ältere Dateien zusätzliche Standardwerte erhalten können. */
function matchesDefaults(value: unknown, defaults: unknown): boolean {
  if (Array.isArray(defaults)) return Array.isArray(value);
  if (isRecord(defaults)) {
    return isRecord(value) && Object.entries(defaults).every(([key, fallback]) =>
      !Object.hasOwn(value, key) || matchesDefaults(value[key], fallback));
  }
  if (typeof defaults === 'number') return isNumber(value);
  if (defaults === null) return value === null || isNumber(value);
  return typeof value === typeof defaults;
}

function validateRoom(value: unknown, context: string, name: string): RoomConfig {
  if (!isRecord(value) || !isId(value.name) || !Array.isArray(value.polygon) ||
      !isNumber(value.ceilingHeight) || !matchesDefaults(value, DEFAULT_ROOM) ||
      (value.layout !== undefined && value.layout !== 'custom')) {
    invalid(context, 'Die Raumdaten sind ungültig.');
  }
  const room = mergeRoom(value as Partial<RoomConfig>);
  const polygon: unknown = room.polygon;
  if (!Array.isArray(polygon) || polygon.length < 3 || !polygon.every(isPoint) ||
      room.ceilingHeight <= 0 ||
      polygon.some((point, index) => dist(point, polygon[(index + 1) % polygon.length]) === 0) ||
      signedArea(polygon) <= 0) {
    invalid(context, 'Der Grundriss oder die Raumhöhe ist ungültig.');
  }
  const xs = polygon.map(([x]) => x);
  const zs = polygon.map(([, z]) => z);
  if (Math.max(...xs) - Math.min(...xs) > PROJECT_LIMITS.maxSide ||
      Math.max(...zs) - Math.min(...zs) > PROJECT_LIMITS.maxSide) {
    invalid(context, `Die Raumseiten dürfen bis zu ${PROJECT_LIMITS.maxSide} cm lang sein.`);
  }
  if (!Array.isArray(room.wallLabels) || !room.wallLabels.every((label) => typeof label === 'string') ||
      !Array.isArray(room.exteriorSegments) || !room.exteriorSegments.every((index) =>
        Number.isInteger(index) && index >= 0 && index < polygon.length) ||
      !isRecord(room.wallThickness) || !isNumber(room.wallThickness.interior) || !isNumber(room.wallThickness.exterior) ||
      !isRecord(room.floor) || !FLOOR_FINISHES.some(({ value }) => value === room.floor.finish) || !isNumber(room.floor.wear) ||
      !isRecord(room.orientation) || !isNumber(room.orientation.balconyAzimuth) || !isNumber(room.orientation.latitude) ||
      !Array.isArray(room.measured) || room.measured.some((measurement) =>
        !isRecord(measurement) || typeof measurement.label !== 'string' || !isNumber(measurement.value) ||
        !['segment', 'depth', 'width'].includes(measurement.kind) ||
        (measurement.segment !== undefined && !Number.isInteger(measurement.segment))) ||
      !isRecord(room.windowWall) || !Number.isInteger(room.windowWall.segment) ||
      !isRecord(room.entryDoor) || !Number.isInteger(room.entryDoor.segment) ||
      !isRecord(room.balcony) || !isNumber(room.balcony.depth) || !isNumber(room.floorLevelAboveGround)) {
    invalid(context, 'Angaben zu Wänden, Boden, Ausrichtung oder Aufmaß fehlen oder sind ungültig.');
  }
  const surfaces = room.surfaces;
  if (surfaces !== undefined && (!isRecord(surfaces) ||
    (surfaces.wallColor !== undefined && !isRoomColor(surfaces.wallColor)) ||
    (surfaces.ceilingColor !== undefined && !isRoomColor(surfaces.ceilingColor)) ||
    (surfaces.baseboards !== undefined && typeof surfaces.baseboards !== 'boolean') ||
    (surfaces.wallAccents !== undefined && (!isRecord(surfaces.wallAccents) ||
      Object.entries(surfaces.wallAccents).some(([wall, color]) => !/^\d+$/.test(wall) || Number(wall) >= polygon.length || !isRoomColor(color)))))) {
    invalid(context, 'Die Angaben zu Wandfarben, Deckenfarbe oder Sockelleisten sind ungültig.');
  }
  if (room.roofSlopes !== undefined && (!Array.isArray(room.roofSlopes) || room.roofSlopes.length > 64 ||
    room.roofSlopes.some((slope) => !isRecord(slope) || !Number.isInteger(slope.wall) ||
      !isNumber(slope.kneeHeight) || !isNumber(slope.angle)))) {
    invalid(context, 'Die Angaben zu Dachschrägen sind ungültig.');
  }
  if (room.fixtures !== undefined && (!Array.isArray(room.fixtures) || room.fixtures.length > 64 ||
    room.fixtures.some((fixture) => !isRecord(fixture) || typeof fixture.kind !== 'string' ||
      !Object.hasOwn(FIXTURES, fixture.kind) ||
      ![fixture.x, fixture.z, fixture.y, fixture.width, fixture.depth, fixture.height, fixture.angle].every(isNumber)))) {
    invalid(context, 'Die Angaben zu festen Bauteilen sind ungültig.');
  }

  if (hasEditableContour(room)) {
    const shape = room.shape ?? 'rectangle';
    const corners = { rectangle: 4, lShape: 6, chamfer: 5, polygon: polygon.length };
    if (!Object.hasOwn(corners, shape) || corners[shape] !== polygon.length ||
        (room.projectOpenings !== undefined && (!Array.isArray(room.projectOpenings) ||
          room.projectOpenings.some((opening) => !isRecord(opening) ||
            (opening.leaves !== undefined && opening.leaves !== 1 && opening.leaves !== 2) ||
            (opening.hinge !== undefined && opening.hinge !== 'start' && opening.hinge !== 'end'))))) {
      invalid(context, 'Die Form des Raums oder seine Öffnungen sind ungültig.');
    }
    const setup = getProjectSetup(name, room)!;
    const [issue] = validateProjectSetup(setup);
    if (issue) invalid(context, issue);
  } else {
    const segments = [room.windowWall.segment, room.entryDoor.segment];
    if (segments.some((index) => !Number.isInteger(index) || index < 0 || index >= polygon.length) ||
        !Array.isArray(room.windowWall.chain) || room.windowWall.chain.some((part) =>
          !isRecord(part) || !['wall', 'window', 'balconyDoor'].includes(part.kind) || !isNumber(part.length)) ||
        !['scaleWalls', 'scaleAll', 'absorbLeft', 'absorbRight'].includes(room.windowWall.reconcile) ||
        !['start', 'end'].includes(room.entryDoor.hinge) ||
        [room.window.leafCount, room.window.transomLeafCount, room.balconyDoor.leafCount, room.balconyDoor.transomLeafCount]
          .some((count) => !Number.isInteger(count) || count < 0 || count > 4)) {
      invalid(context, 'Das WG-Aufmaß enthält ungültige Öffnungsdaten.');
    }
  }
  const [constructionIssue] = resolveRoom(room).constructionErrors;
  if (constructionIssue) invalid(context, constructionIssue);
  return room;
}

function validatePlan(value: unknown, context: string): PlanState {
  if (!isRecord(value) || value.version !== 1 || typeof value.name !== 'string' ||
      (value.description !== undefined && typeof value.description !== 'string') ||
      (value.origin !== undefined && typeof value.origin !== 'string') || !Array.isArray(value.items)) {
    invalid(context, 'Die Plandaten fehlen oder sind ungültig.');
  }
  const itemIds = new Set<string>();
  for (const [index, item] of value.items.entries()) {
    if (!isRecord(item) || !isId(item.id) || itemIds.has(item.id) || typeof item.type !== 'string' ||
        !Object.hasOwn(DEFS, item.type) || typeof item.name !== 'string' || !isRecord(item.params) ||
        (item.groupId !== undefined && !isId(item.groupId)) ||
        !Object.values(item.params).every((param) => isNumber(param) || typeof param === 'string' || typeof param === 'boolean') ||
        ![item.x, item.y, item.z, item.rot].every(isNumber) ||
        typeof item.visible !== 'boolean' || typeof item.locked !== 'boolean') {
      invalid(context, `Möbelposition ${index + 1} enthält ungültige Daten oder eine doppelte Kennung.`);
    }
    const { params } = item;
    const definition = DEFS[item.type as keyof typeof DEFS];
    if (definition.params.some(({ key, default: fallback }) =>
      Object.hasOwn(params, key) && typeof params[key] !== typeof fallback)) {
      invalid(context, `Möbelposition ${index + 1} enthält einen ungültigen Möbelparameter.`);
    }
    try { normalizeItemMetadata(item.meta, true); }
    catch { invalid(context, `Möbelposition ${index + 1} enthält einen ungültigen Preis, Produktlink oder Notiz.`); }
    itemIds.add(item.id);
  }
  return normalizePlan(value as unknown as PlanState);
}

function validateSettings(value: unknown, context: string): Settings {
  if (!isRecord(value) || !matchesDefaults(value, DEFAULT_SETTINGS)) {
    invalid(context, 'Die Projekteinstellungen sind ungültig.');
  }
  const groups = isRecord(value.lightGroups) ? value.lightGroups : undefined;
  const settings = { ...DEFAULT_SETTINGS, ...value, lightGroups: { ...DEFAULT_SETTINGS.lightGroups, ...groups } };
  if (!settings.hiddenWalls.every(Number.isInteger) || settings.gridSize <= 0 || settings.userHeight <= 0 ||
      !['auto', 'solid', 'ghost'].includes(settings.wallMode) ||
      !['auto', 'show', 'hide'].includes(settings.ceiling) ||
      !['color', 'white'].includes(settings.visualMode) ||
      !['standard', 'cozy', 'cinema', 'party', 'work', 'night'].includes(settings.lightScene)) {
    invalid(context, 'Die Projekteinstellungen enthalten unbekannte Werte.');
  }
  return structuredClone(settings);
}

function validateProject(value: unknown, index: number): ProjectRecord {
  const context = `Projekt ${index + 1}`;
  if (!isRecord(value) || !isId(value.id) || !isId(value.name) || !Array.isArray(value.variants)) {
    invalid(context, 'Projektname, Kennung oder Variantenliste sind ungültig.');
  }
  const room = validateRoom(value.room, context, value.name);
  const plan = validatePlan(value.plan, context);
  const settings = validateSettings(value.settings, context);
  const variantIds = new Set<string>();
  const variants = value.variants.map((variant: unknown, variantIndex): SavedVariant => {
    const variantContext = `${context}, Variante ${variantIndex + 1}`;
    if (!isRecord(variant) || !isId(variant.id) || variantIds.has(variant.id) ||
        !isId(variant.name) || typeof variant.savedAt !== 'string' || !Number.isFinite(Date.parse(variant.savedAt))) {
      invalid(variantContext, 'Name, Zeitstempel oder Kennung der Variante sind ungültig.');
    }
    variantIds.add(variant.id);
    return { id: variant.id, name: variant.name, savedAt: variant.savedAt, plan: validatePlan(variant.plan, variantContext) };
  });
  return { id: value.id, name: value.name, room, plan, settings, variants };
}

function validateApartments(value: unknown, projects: ProjectRecord[]): ApartmentRecord[] {
  if (!Array.isArray(value)) invalid('Wohnungen', 'Die Liste ist ungültig.');
  const ids = new Set<string>();
  const unassigned = new Set(projects.map((project) => project.id));
  return value.map((entry: unknown, index) => {
    const context = `Wohnung ${index + 1}`;
    if (!isRecord(entry) || !isId(entry.id) || ids.has(entry.id) || !isId(entry.name) || !Array.isArray(entry.roomIds)) {
      invalid(context, 'Name, Kennung oder Raumliste sind ungültig.');
    }
    ids.add(entry.id);
    const roomIds = entry.roomIds.map((id: unknown) => {
      if (!isId(id) || !unassigned.delete(id)) invalid(context, 'Ein Raum fehlt oder wurde mehrfach zugeordnet.');
      return id;
    });
    return { id: entry.id, name: entry.name, roomIds };
  });
}

export function parseProjectBackup(text: string): ProjectWorkspace {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error('Die Sicherung enthält kein gültiges JSON.');
  }
  if (!isRecord(file) || file.format !== BACKUP_FORMAT || file.version !== 1 ||
      !isRecord(file.workspace) || file.workspace.version !== 1 ||
      !isId(file.workspace.activeId) || !Array.isArray(file.workspace.projects)) {
    throw new Error('Die Datei ist keine unterstützte Projektsicherung.');
  }
  const { activeId } = file.workspace;
  const projects = file.workspace.projects.map(validateProject);
  if (new Set(projects.map((project) => project.id)).size !== projects.length ||
      !projects.some((project) => project.id === activeId)) {
    throw new Error('Die Projektsicherung enthält doppelte Kennungen oder kein gültiges aktives Projekt.');
  }
  const apartments = file.workspace.apartments;
  return apartments === undefined
    ? { version: 1, activeId, projects }
    : { version: 1, activeId, projects, apartments: validateApartments(apartments, projects) };
}

/** Fügt eine vollständig geprüfte Sicherung hinzu und gibt den neuen Speicherstand zurück. */
export function restoreProjectBackup(workspace: ProjectWorkspace, backup: ProjectWorkspace): {
  workspace: ProjectWorkspace;
  restoredCount: number;
} {
  const existingIds = new Set(workspace.projects.map((project) => project.id));
  const reservedIds = new Set([...existingIds, ...backup.projects.map((project) => project.id)]);
  const roomIds = new Map<string, string>();
  const projects = backup.projects.map((project) => {
    let { id } = project;
    if (existingIds.has(id)) {
      do { id = uid('project'); } while (reservedIds.has(id));
      reservedIds.add(id);
    }
    roomIds.set(project.id, id);
    return { ...structuredClone(project), id };
  });
  const next = { ...workspace, activeId: roomIds.get(backup.activeId)!, projects: [...workspace.projects, ...projects] };
  if (backup.apartments?.length) {
    const existing = new Set(workspace.apartments?.map((apartment) => apartment.id));
    const reserved = new Set([...existing, ...backup.apartments.map((apartment) => apartment.id)]);
    const imported = backup.apartments.map((apartment) => {
      let { id } = apartment;
      if (existing.has(id)) {
        do { id = uid('wohnung'); } while (reserved.has(id));
        reserved.add(id);
      }
      return { id, name: apartment.name, roomIds: apartment.roomIds.map((roomId) => roomIds.get(roomId)!) };
    });
    next.apartments = [...(workspace.apartments ?? []), ...imported];
  }
  return {
    workspace: next,
    restoredCount: projects.length,
  };
}
