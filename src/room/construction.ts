import type { Opening, Segment } from '../config/room';
import { add, dot, lerp2, mul, rotY, signedDistToPolygon, sub } from '../core/math2d';
import type { V2 } from '../core/types';

export interface RoofSlope {
  wall: number;
  kneeHeight: number;
  angle: number;
}

export interface CeilingPlane {
  gradient: V2;
  intercept: number;
}

export const FIXTURES = {
  wall: { label: 'Innenwand', size: [150, 12, 240], y: 0, solid: true },
  column: { label: 'Stütze', size: [25, 25, 250], y: 0, solid: true },
  chimney: { label: 'Schornstein', size: [45, 40, 250], y: 0, solid: true },
  niche: { label: 'Nische', size: [80, 8, 120], y: 40, solid: false },
  radiator: { label: 'Heizkörper', size: [80, 12, 50], y: 15, solid: true },
  socket: { label: 'Steckdose', size: [8, 2, 8], y: 30, solid: false },
  switch: { label: 'Lichtschalter', size: [8, 2, 8], y: 105, solid: false },
  ceilingOutlet: { label: 'Deckenauslass', size: [9, 9, 3], y: 0, solid: false },
} as const;

export type FixtureKind = keyof typeof FIXTURES;

/** Die Position bezeichnet die Mitte; Maße und Einbauhöhe stehen in Zentimetern. */
export interface RoomFixture {
  kind: FixtureKind;
  x: number;
  z: number;
  y: number;
  width: number;
  depth: number;
  height: number;
  angle: number;
}

export interface ResolvedFixture extends Omit<RoomFixture, 'angle'> {
  id: string;
  label: string;
  rot: number;
  solid: boolean;
  recess?: { wall: number; start: number; end: number };
}

interface Ceiling {
  height: number;
  roofPlanes: readonly CeilingPlane[];
}

export const planeHeight = (plane: CeilingPlane, point: V2) => dot(plane.gradient, point) + plane.intercept;
export const ceilingPlanes = ({ height, roofPlanes }: Ceiling): CeilingPlane[] => [
  { gradient: [0, 0], intercept: height }, ...roofPlanes,
];

/** Konvexes Polygon auf den sichtbaren Anteil einer Deckenebene kürzen. */
export function roofFacet(polygon: V2[], surface: CeilingPlane, planes: readonly CeilingPlane[]): V2[] {
  let face = polygon;
  for (const plane of planes) {
    if (surface === plane || face.length < 3) continue;
    const clipped: V2[] = [];
    for (const [index, a] of face.entries()) {
      const b = face[(index + 1) % face.length];
      const da = planeHeight(surface, a) - planeHeight(plane, a);
      const db = planeHeight(surface, b) - planeHeight(plane, b);
      if (da <= 1e-8) clipped.push(a);
      if ((da <= 1e-8) !== (db <= 1e-8)) clipped.push(lerp2(a, b, (da - 1e-8) / (da - db)));
    }
    face = clipped;
  }
  return face.length >= 3 ? face : [];
}

export function ceilingAt({ height, roofPlanes }: Ceiling, point: V2): number {
  let result = height;
  for (const plane of roofPlanes) result = Math.min(result, planeHeight(plane, point));
  return Math.max(0, result);
}

export function minCeiling(ceiling: Ceiling, points: readonly V2[]) {
  return ceiling.roofPlanes.length ? Math.min(...points.map((point) => ceilingAt(ceiling, point))) : ceiling.height;
}

/** Profilknicke einschließlich flacher Decke; t läuft von 0 bis 1. */
export function ceilingProfile(ceiling: Ceiling, start: V2, end: V2): { t: number; height: number }[] {
  const planes = ceilingPlanes(ceiling);
  const positions = [0, 1];
  for (const [index, a] of planes.entries()) {
    for (const b of planes.slice(index + 1)) {
      const gapStart = planeHeight(a, start) - planeHeight(b, start);
      const gapEnd = planeHeight(a, end) - planeHeight(b, end);
      if (gapStart * gapEnd >= 0) continue;
      const t = gapStart / (gapStart - gapEnd);
      const point = lerp2(start, end, t);
      if (planeHeight(a, point) <= ceilingAt(ceiling, point) + 1e-8 &&
          !positions.some((position) => Math.abs(position - t) < 1e-8)) positions.push(t);
    }
  }
  return positions.sort((a, b) => a - b).map((t) => ({ t, height: ceilingAt(ceiling, lerp2(start, end, t)) }));
}

export function supportsRoofSlope(wall: Segment, polygon: readonly V2[]) {
  return polygon.every((point) => dot(sub(point, wall.a), wall.normal) >= -1e-7);
}

export function fixtureCorners(fixture: Pick<ResolvedFixture, 'x' | 'z' | 'width' | 'depth' | 'rot'>): V2[] {
  const { x, z, width, depth, rot } = fixture;
  const corners: V2[] = [[-width / 2, -depth / 2], [width / 2, -depth / 2], [width / 2, depth / 2], [-width / 2, depth / 2]];
  return corners.map((point) => add([x, z], rotY(point, rot)));
}

export function resolveConstruction(raw: { roofSlopes?: RoofSlope[]; fixtures?: RoomFixture[] }, geometry: {
  polygon: V2[]; segments: Segment[]; openings: Opening[]; height: number;
}) {
  const { polygon, segments, openings, height } = geometry;
  const errors: string[] = [];
  const roofPlanes: CeilingPlane[] = [];
  const seen = new Set<number>();
  if (raw.roofSlopes !== undefined && (!Array.isArray(raw.roofSlopes) || raw.roofSlopes.length > segments.length)) {
    errors.push('Die Dachschrägen passen nicht zum Grundriss.');
  } else for (const slope of raw.roofSlopes ?? []) {
    const wall = segments[slope?.wall];
    if (!wall || !supportsRoofSlope(wall, polygon) || seen.has(slope.wall) ||
        !Number.isFinite(slope.angle) || slope.angle < 5 || slope.angle > 75 ||
        !Number.isFinite(slope.kneeHeight) || slope.kneeHeight < 20 || slope.kneeHeight >= height * 100) {
      errors.push('Eine Dachschräge braucht eine freie Außenkante, 5–75° Neigung und einen Kniestock unter der Decke.');
      continue;
    }
    const factor = Math.tan(slope.angle * Math.PI / 180);
    const gradient: V2 = [wall.normal[0] * factor, wall.normal[1] * factor];
    const plane = { gradient, intercept: slope.kneeHeight / 100 - dot(wall.a, gradient) };
    const obstruction = openings.find((opening) => {
      const segment = segments[opening.segment];
      return [opening.start, opening.end].some((dist) =>
        planeHeight(plane, lerp2(segment.a, segment.b, dist / segment.length)) < opening.top - 0.0001);
    });
    if (obstruction) {
      errors.push(`Die Dachschräge an „${wall.label}“ schneidet die Öffnung „${obstruction.label}“.`);
      continue;
    }
    seen.add(slope.wall);
    roofPlanes.push(plane);
  }
  const fixtures: ResolvedFixture[] = [];
  if (raw.fixtures !== undefined && (!Array.isArray(raw.fixtures) || raw.fixtures.length > 64)) {
    errors.push('Die Liste fester Bauteile ist ungültig.');
  } else for (const [index, fixture] of (raw.fixtures ?? []).entries()) {
    if (!fixture || !Object.hasOwn(FIXTURES, fixture.kind) ||
        ![fixture.x, fixture.z, fixture.y, fixture.width, fixture.depth, fixture.height, fixture.angle].every(Number.isFinite) ||
        fixture.y < 0 || Math.min(fixture.width, fixture.depth, fixture.height) < 1) {
      errors.push(`Bauteil ${index + 1} hat ungültige Maße.`);
      continue;
    }
    const spec = FIXTURES[fixture.kind];
    const { x, z, width, depth, angle, kind } = fixture;
    const resolved: ResolvedFixture = {
      kind, id: `bauteil-${index + 1}`, label: spec.label, solid: spec.solid,
      x: x / 100, z: z / 100, width: width / 100, depth: depth / 100,
      y: fixture.y / 100, height: fixture.height / 100, rot: angle * Math.PI / 180,
    };
    if (kind === 'niche') {
      const center: V2 = [resolved.x, resolved.z];
      const wall = segments.find((segment) => {
        const offset = dot(sub(center, segment.a), segment.dir);
        const distance = Math.abs(dot(sub(center, segment.a), segment.normal));
        return distance <= 0.006 && offset >= 0 && offset <= segment.length;
      });
      if (!wall) {
        errors.push(`Nische ${index + 1} braucht einen Mittelpunkt auf einer Wand.`);
        continue;
      }
      const at = dot(sub(center, wall.a), wall.dir);
      const start = at - resolved.width / 2, end = at + resolved.width / 2;
      const top = resolved.y + resolved.height;
      const atWall = (offset: number) => add(wall.a, mul(wall.dir, offset));
      const blocked = openings.some((opening) => opening.segment === wall.index &&
        start < opening.end + 0.005 && end > opening.start - 0.005 &&
        resolved.y < opening.top + 0.005 && top > opening.sill - 0.005)
        || fixtures.some((other) => other.recess?.wall === wall.index &&
          start < other.recess.end + 0.005 && end > other.recess.start - 0.005 &&
          top > other.y - 0.005 && resolved.y < other.y + other.height + 0.005);
      if (start < 0.005 || end > wall.length - 0.005 || resolved.depth > wall.thickness - 0.015 ||
          top >= minCeiling({ height, roofPlanes }, [atWall(start), atWall(end)]) - 0.005 || blocked) {
        errors.push(`Nische ${index + 1} braucht Platz in der Wand neben Türen, Fenstern und weiteren Nischen.`);
        continue;
      }
      [resolved.x, resolved.z] = add(atWall(at), mul(wall.normal, -resolved.depth / 2));
      resolved.rot = Math.atan2(-wall.dir[1], wall.dir[0]);
      resolved.recess = { wall: wall.index, start, end };
      fixtures.push(resolved);
      continue;
    }
    const corners = fixtureCorners(resolved);
    const clearHeight = minCeiling({ height, roofPlanes }, corners);
    if (corners.some((corner) => signedDistToPolygon(corner, polygon) < -0.003) ||
        polygon.some((point) => signedDistToPolygon(point, corners) > 0.003) ||
        (kind !== 'ceilingOutlet' && resolved.y + resolved.height > clearHeight + 0.003)) {
      errors.push(`${spec.label} ${index + 1} liegt teilweise außerhalb des Raums.`);
      continue;
    }
    if (kind === 'ceilingOutlet') resolved.y = Math.max(0, clearHeight - resolved.height);
    fixtures.push(resolved);
  }
  return { roofPlanes, fixtures, constructionErrors: errors };
}
