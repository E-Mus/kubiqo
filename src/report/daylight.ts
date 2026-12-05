import { rayBox, type WorldBox } from '../collision/collision';
import { DEFAULT_ROOM, hasEditableContour, type Leaf, type Opening, type ResolvedRoom, type Segment } from '../config/room';
import { add, bbox, dot, mul, pointInPolygon, raySegment, signedArea, signedDistToPolygon, sub } from '../core/math2d';
import type { V2, V3 } from '../core/types';
import { compassToWorld, nowInZone, sunPositionAt, zoneLabel, zoneOf } from '../render/sun';

export interface DaylightAperture {
  label: string;
  from: V2;
  to: V2;
  sill: number;
  top: number;
}

export interface DaylightSample {
  hour: number;
  sunAltitude: number;
  sunAzimuth: number;
  sunDirection: V2;
  status: 'below-horizon' | 'no-apertures' | 'no-direct-entry' | 'direct-entry';
  coveredArea: number;
  patches: { apertureLabel: string; points: V2[] }[];
}

export type GlazingBand = 'low' | 'medium' | 'high';

export interface GlazingStudy {
  height: number;
  cellSize: number;
  bands: { id: GlazingBand; label: string }[];
  patches: { band: GlazingBand; points: V2[] }[];
}

export interface DaylightStudy {
  /** Kalendertag der Untersuchung, zur Formatierung in UTC. */
  date: Date;
  timeZoneLabel: string;
  orientationAssumed: boolean;
  cellSize: number;
  apertures: DaylightAperture[];
  samples: DaylightSample[];
  glazing: GlazingStudy;
  limits: string[];
}

export interface DaylightTiming {
  dayOfYear?: number;
  year?: number;
  hour?: number;
}

interface Pane {
  start: number;
  end: number;
  bottom: number;
  top: number;
  depth: number;
}

interface WindowPassage {
  opening: Opening;
  segment: Segment;
  aperture: DaylightAperture;
  inner: Pane[];
  outer: Pane[];
}

interface WallHit {
  distance: number;
  segment: Segment;
}

interface Blocker {
  box: WorldBox;
  bounds: ReturnType<typeof bbox>;
}

const SAMPLE_HOURS = [9, 12, 16];
const FLOOR_HEIGHT = 0.005;
const DESK_HEIGHT = 0.75;
const GLAZING_BANDS: GlazingStudy['bands'] = [
  { id: 'low', label: 'Geringe Sicht' },
  { id: 'medium', label: 'Mittlere Sicht' },
  { id: 'high', label: 'Hohe Sicht' },
];
const EPS = 1e-6;

function glassPanes(opening: Opening, segment: Segment, leaf: Leaf): Pane[] {
  // Profil, geschlossene Füllung und waagerechte Sprosse wie beim 3D-Blatt.
  const profile = 0.05;
  const hinge = sub(leaf.hinge, segment.a);
  const first = dot(hinge, segment.dir);
  const last = first + dot(leaf.closedDir, segment.dir) * leaf.width;
  const start = Math.min(first, last) + profile;
  const end = Math.max(first, last) - profile;
  const panel = opening.id === 'balconyDoor' && leaf.part === 'main';
  const bottom = leaf.yMin + (panel ? 0.45 + 0.8 * profile : profile);
  const top = leaf.yMax - profile;
  if (end <= start || top <= bottom) return [];

  const depth = -dot(hinge, segment.normal);
  const pane = { start, end, bottom, top, depth };
  if (leaf.part !== 'main' || !opening.muntin) return [pane];
  const split = (bottom + top) / 2;
  return [{ ...pane, top: split - 0.015 }, { ...pane, bottom: split + 0.015 }].filter((part) => part.top > part.bottom);
}

function windowPassages(room: ResolvedRoom): WindowPassage[] {
  return room.openings.flatMap((opening) => {
    if (opening.id === 'entryDoor') return [];
    const segment = room.segments[opening.segment];
    const inner = opening.leaves.filter((leaf) => leaf.layer === 'inner').flatMap((leaf) => glassPanes(opening, segment, leaf));
    const outer = opening.leaves.filter((leaf) => leaf.layer === 'outer').flatMap((leaf) => glassPanes(opening, segment, leaf));
    if (!inner.length) return [];

    const from = Math.min(...inner.map((pane) => pane.start));
    const to = Math.max(...inner.map((pane) => pane.end));
    const aperture: DaylightAperture = {
      label: opening.label,
      from: add(segment.a, mul(segment.dir, from)),
      to: add(segment.a, mul(segment.dir, to)),
      sill: Math.min(...inner.map((pane) => pane.bottom)),
      top: Math.max(...inner.map((pane) => pane.top)),
    };
    return [{ opening, segment, aperture, inner, outer }];
  });
}

function nearestWall(room: ResolvedRoom, point: V2, direction: V2): WallHit | undefined {
  let first: WallHit | undefined;
  for (const segment of room.segments) {
    if (dot(direction, segment.normal) >= -EPS) continue;
    const distance = raySegment(point, direction, segment.a, segment.b);
    if (distance !== null && (!first || distance < first.distance)) first = { distance, segment };
  }
  return first;
}

function throughWindow(
  passage: WindowPassage,
  point: V2,
  direction: V2,
  slope: number,
  wallDistance: number,
  heightAtOrigin: number,
) {
  const { opening, segment, inner, outer } = passage;
  const incursion = -dot(direction, segment.normal);
  const step = dot(direction, segment.dir);
  const base = dot(sub(point, segment.a), segment.dir);
  function crosses(start: number, end: number, bottom: number, top: number, depth: number) {
    const distance = wallDistance + depth / incursion;
    const x = base + distance * step;
    const height = heightAtOrigin + distance * slope;
    return x >= start && x <= end && height >= bottom && height <= top;
  }
  const fitsReveal = [0, segment.thickness].every((depth) => crosses(opening.start, opening.end, opening.sill, opening.top, depth));
  if (!fitsReveal) return false;
  const seesPane = (pane: Pane) => crosses(pane.start, pane.end, pane.bottom, pane.top, pane.depth);
  return inner.some(seesPane) && (!outer.length || outer.some(seesPane));
}

function rectangle(x0: number, z0: number, x1: number, z1: number): V2[] {
  return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
}

function obstructed(origin: V3, direction: V3, distance: number, bodies: readonly Blocker[]) {
  const end = origin.map((coordinate, axis) => coordinate + direction[axis] * distance);
  const minX = Math.min(origin[0], end[0]), maxX = Math.max(origin[0], end[0]);
  const minY = Math.min(origin[1], end[1]), maxY = Math.max(origin[1], end[1]);
  const minZ = Math.min(origin[2], end[2]), maxZ = Math.max(origin[2], end[2]);
  return bodies.some(({ box, bounds }) => {
    if (bounds.maxX < minX || bounds.minX > maxX || bounds.maxZ < minZ || bounds.minZ > maxZ || box.yMax < minY || box.yMin > maxY) return false;
    const hit = rayBox(origin, direction, box);
    return hit !== null && hit < distance + EPS;
  });
}

function rasterRuns<Label extends string>(
  room: ResolvedRoom,
  cellSize: number,
  classify: (point: V2) => Label | undefined,
) {
  const patches: { label: Label; points: V2[] }[] = [];
  if (!Number.isFinite(cellSize)) return patches;
  const { minX, minZ, maxX, maxZ } = room.bounds;
  const columns = Math.ceil((maxX - minX) / cellSize);
  const rows = Math.ceil((maxZ - minZ) / cellSize);

  function cellLabel(x0: number, z0: number, x1: number, z1: number) {
    const point: V2 = [(x0 + x1) / 2, (z0 + z1) / 2];
    if (!pointInPolygon(point, room.polygon)) return undefined;
    const label = classify(point);
    if (!label) return undefined;
    if (rectangle(x0, z0, x1, z1).some((corner) => signedDistToPolygon(corner, room.polygon) < -EPS)) return undefined;
    return label;
  }

  for (let row = 0; row < rows; row++) {
    const z0 = minZ + row * cellSize, z1 = Math.min(z0 + cellSize, maxZ);
    let runStart = minX;
    let runLabel: Label | undefined;
    for (let column = 0; column <= columns; column++) {
      const x0 = Math.min(minX + column * cellSize, maxX);
      const label = column < columns ? cellLabel(x0, z0, Math.min(x0 + cellSize, maxX), z1) : undefined;
      if (label === runLabel) continue;
      if (runLabel) patches.push({ label: runLabel, points: rectangle(runStart, z0, x0, z1) });
      runStart = x0;
      runLabel = label;
    }
  }
  return patches;
}

function litFloor(
  room: ResolvedRoom,
  passages: readonly WindowPassage[],
  bodies: readonly Blocker[],
  direction: V2,
  altitude: number,
  cellSize: number,
): Pick<DaylightSample, 'patches' | 'coveredArea'> {
  const facing = passages.filter(({ segment }) => dot(direction, segment.normal) < -EPS);
  if (!facing.length) return { patches: [], coveredArea: 0 };

  const slope = Math.tan(altitude * Math.PI / 180);
  const ray: V3 = [direction[0], slope, direction[1]];
  const patches = rasterRuns(room, cellSize, (point) => {
    const wall = nearestWall(room, point, direction);
    if (!wall) return undefined;
    const aperture = facing.find((passage) => passage.segment === wall.segment
      && throughWindow(passage, point, direction, slope, wall.distance, FLOOR_HEIGHT));
    if (!aperture || obstructed([point[0], FLOOR_HEIGHT, point[1]], ray, wall.distance, bodies)) return undefined;
    return aperture.aperture.label;
  });
  return {
    patches: patches.map(({ label, points }) => ({ apertureLabel: label, points })),
    coveredArea: patches.reduce((sum, { points }) => sum + Math.abs(signedArea(points)), 0),
  };
}

function sampleGlazing(passage: WindowPassage) {
  const { segment } = passage;
  return passage.inner.flatMap((pane) => {
    const width = pane.end - pane.start;
    const height = pane.top - pane.bottom;
    const columns = Math.min(3, Math.ceil(width / 0.8));
    const rows = Math.min(2, Math.ceil(height / 0.9));
    return Array.from({ length: columns * rows }, (_, index) => {
      const x = pane.start + width * ((index % columns) + 0.5) / columns;
      const y = pane.bottom + height * (Math.floor(index / columns) + 0.5) / rows;
      const point = add(add(segment.a, mul(segment.dir, x)), mul(segment.normal, -pane.depth));
      return { passage, point, y, area: width * height / (columns * rows) };
    });
  });
}

function glazingStudy(room: ResolvedRoom, passages: readonly WindowPassage[], bodies: readonly Blocker[], roomSpan: number): GlazingStudy {
  const study = { height: DESK_HEIGHT, cellSize: Math.max(0.2, roomSpan / 75), bands: GLAZING_BANDS };
  const panes = passages.flatMap(sampleGlazing);
  if (!panes.length || room.height < DESK_HEIGHT) return { ...study, patches: [] };

  const patches = rasterRuns<GlazingBand>(room, study.cellSize, (point) => {
    let value = 0;
    for (const pane of panes) {
      const delta = sub(pane.point, point);
      const horizontal = Math.hypot(...delta);
      if (horizontal < EPS) continue;
      const direction = mul(delta, 1 / horizontal);
      const slope = (pane.y - DESK_HEIGHT) / horizontal;
      const wall = nearestWall(room, point, direction);
      if (!wall || wall.segment !== pane.passage.segment
        || !throughWindow(pane.passage, point, direction, slope, wall.distance, DESK_HEIGHT)) continue;
      const ray: V3 = [direction[0], slope, direction[1]];
      if (obstructed([point[0], DESK_HEIGHT, point[1]], ray, wall.distance, bodies)) continue;

      const distance = Math.hypot(horizontal, pane.y - DESK_HEIGHT);
      const incidence = -dot(delta, pane.passage.segment.normal) / distance;
      value += pane.area * incidence / (distance * distance);
    }
    if (value <= EPS) return undefined;
    // Feste Klassen für den Vergleich der Varianten, basierend auf der Raumwinkel-Näherung.
    if (value < 0.06) return 'low';
    return value < 0.22 ? 'medium' : 'high';
  });
  return { ...study, patches: patches.map(({ label, points }) => ({ band: label, points })) };
}

export function buildDaylightStudy(
  room: ResolvedRoom,
  bodies: readonly WorldBox[],
  issueDate: Date,
  timing: DaylightTiming = {},
): DaylightStudy {
  const orientation = room.config.orientation;
  const zone = zoneOf(orientation);
  const today = nowInZone(zone, issueDate);
  const year = timing.year ?? today.year;
  const lastDay = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86400000;
  const day = Math.max(1, Math.min(lastDay, Math.round(timing.dayOfYear ?? today.dayOfYear)));
  const date = new Date(Date.UTC(year, 0, day));

  const longitude = orientation.longitude ?? DEFAULT_ROOM.orientation.longitude;
  const orientationAssumed = orientation.longitude === undefined || (hasEditableContour(room.config)
    && orientation.balconyAzimuth === 0 && orientation.latitude === 50 && orientation.longitude === 10);
  const passages = windowPassages(room);
  const apertures = passages.map(({ aperture }) => aperture);
  const roomSpan = Math.max(room.bounds.maxX - room.bounds.minX, room.bounds.maxZ - room.bounds.minZ);
  const cellSize = Math.max(0.1, roomSpan / 150);
  const blockers = bodies.map((box): Blocker => ({ box, bounds: bbox(box.corners) }));
  const samples = SAMPLE_HOURS.map((hour): DaylightSample => {
    const sun = sunPositionAt(day, hour, orientation.latitude, longitude, year, zone);
    const sunDirection = compassToWorld(sun.azimuth, orientation.balconyAzimuth);
    const position = { hour, sunAltitude: sun.altitude, sunAzimuth: sun.azimuth, sunDirection };
    if (!apertures.length) return { ...position, status: 'no-apertures', coveredArea: 0, patches: [] };
    if (sun.altitude <= 0) return { ...position, status: 'below-horizon', coveredArea: 0, patches: [] };
    const visible = litFloor(room, passages, blockers, sunDirection, sun.altitude, cellSize);
    return { ...position, ...visible, status: visible.patches.length ? 'direct-entry' : 'no-direct-entry' };
  });
  const noon = sunPositionAt(day, 12, orientation.latitude, longitude, year, zone);
  return {
    date, timeZoneLabel: zoneLabel(zone, noon.tz), orientationAssumed, cellSize, apertures, samples,
    glazing: glazingStudy(room, passages, blockers, roomSpan),
    limits: [
      'Direkte Sonne auf der Bodenebene bei freiem Himmel. Fenster und verglaste Balkontüren sind separat markiert.',
      'Die Sicht zur Verglasung in 75 cm Höhe gewichtet sichtbare Teilflächen nach Blickwinkel und Entfernung.',
      'Berücksichtigt sind modellierte Laibungen, geschlossene Verglasung und vereinfachte Möbelkörper. Balkondach, Außenverschattung, diffuses Licht und Reflexionen sind in dieser Zeichnung nicht berechnet.',
    ],
  };
}
