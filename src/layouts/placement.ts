import { analyzePlan } from '../analysis/analysis';
import { allWorldBoxes, boxesOverlap, fixtureWorldBoxes, itemClearZones, itemWorldBoxes, leafZone, TOL, type WorldBox } from '../collision/collision';
import { PASSAGE } from '../config/defaults';
import { leafSweep, type ResolvedRoom } from '../config/room';
import { add, clamp, convexOverlap, dist, dot, mul, normAngle, pointInPolygon, rotFacing, rotY, signedDistToPolygon, sub } from '../core/math2d';
import type { ItemState, PlanState, V2 } from '../core/types';
import { getDef } from '../furniture/registry';
import type { BuildContext, ClearZone } from '../furniture/types';
import { minCeiling } from '../room/construction';

export function findFreeSpot(
  item: ItemState, plan: PlanState, room: ResolvedRoom, ctx: BuildContext, preferred?: V2,
): V2 | undefined {
  const b = room.bounds;
  const center: V2 = preferred ?? [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2];
  if (getDef(item.type).walkable && pointInPolygon(center, room.polygon)) return center;

  const others = allWorldBoxes(plan, ctx, room);
  const zones = [
    ...room.openings.flatMap((o) => o.leaves.filter((l) => l.checkCollision).map(leafZone)),
    ...plan.items.filter((o) => o.visible).flatMap(itemClearZones),
  ];
  const candidates: V2[] = [];
  if (preferred) candidates.push(preferred);
  for (let x = b.minX + 0.1; x <= b.maxX - 0.099; x += 0.1) {
    for (let z = b.minZ + 0.1; z <= b.maxZ - 0.099; z += 0.1) candidates.push([x, z]);
  }
  const score = ([x, z]: V2) => (x - center[0]) ** 2 + (z - center[1]) ** 2;
  candidates.sort((a, c) => score(a) - score(c));

  return candidates.find(([x, z]) => {
    if (!pointInPolygon([x, z], room.polygon)) return false;
    return itemWorldBoxes({ ...item, x, z }, ctx).every((box) => {
      if (box.yMax > minCeiling(room, box.corners) + TOL || box.corners.some((p) => signedDistToPolygon(p, room.polygon) < 0.01)) return false;
      if (room.config.shape === 'lShape' && pointInPolygon(room.polygon[2], box.corners)) return false;
      if (others.some((other) => boxesOverlap(box, other) > 0)) return false;
      return !zones.some((zone) =>
        Math.min(zone.yMax, box.yMax) > Math.max(zone.yMin, box.yMin) &&
        convexOverlap(zone.polygon, box.corners) > 0.002);
    });
  });
}

type Placement = Pick<ItemState, 'x' | 'z' | 'rot'>;

export interface PlacementSearchOptions {
  /** Die Prüfung kann entfallen, wenn die fertige Variante vollständig auf Laufwege geprüft wird. */
  checkRoutes?: boolean;
  /** Begrenzt die Zahl geometrisch geprüfter Positionen. */
  candidateLimit?: number;
}

function insideRoom(points: V2[], room: ResolvedRoom) {
  return points.every((point) => signedDistToPolygon(point, room.polygon) >= -TOL)
    && !room.polygon.some((corner) => signedDistToPolygon(corner, points) > TOL);
}

function intersectsZone(box: WorldBox, zone: ClearZone) {
  return Math.min(box.yMax, zone.yMax) - Math.max(box.yMin, zone.yMin) > TOL
    && convexOverlap(box.corners, zone.polygon) > TOL;
}

function frontZone(item: ItemState, boxes: WorldBox[], depth: number): ClearZone | undefined {
  const yMin = Math.min(...boxes.map((box) => box.yMin));
  if (!boxes.length || yMin >= 1) return undefined;
  const right = rotY([1, 0], item.rot), front = rotY([0, 1], item.rot);
  const corners = boxes.flatMap((box) => box.corners);
  const sides = corners.map((corner) => dot(corner, right));
  const face = Math.max(...corners.map((corner) => dot(corner, front)));
  const left = Math.min(...sides), end = Math.max(...sides);
  const at = (x: number, z: number) => add(mul(right, x), mul(front, z));
  return {
    label: `Freiraum vor ${item.name}`, yMin, yMax: Math.min(yMin + 0.9, Math.max(...boxes.map((box) => box.yMax))),
    polygon: [at(left, face), at(end, face), at(end, face + depth), at(left, face + depth)],
  };
}

function openingZones(room: ResolvedRoom, avoidWindow = false): ClearZone[] {
  return room.openings.flatMap((opening) => {
    const wall = room.segments[opening.segment];
    const start = add(wall.a, mul(wall.dir, opening.start));
    const end = add(wall.a, mul(wall.dir, opening.end));
    const apron = mul(wall.normal, opening.id === 'window' ? 0.06 : 0.45);
    return [
      ...opening.leaves.filter((leaf) => leaf.checkCollision).map(leafZone),
      {
        label: opening.label, polygon: [start, end, add(end, apron), add(start, apron)],
        yMin: avoidWindow && opening.id !== 'entryDoor' ? 0 : opening.sill, yMax: opening.top,
      },
    ];
  });
}

interface WallSlot {
  wall: ResolvedRoom['segments'][number];
  start: number;
  end: number;
}

export function wallSlots(room: ResolvedRoom, blockers: readonly WorldBox[]): WallSlot[] {
  return room.segments.flatMap((wall) => {
    const clipped: [number, number][] = room.openings.filter((opening) => opening.segment === wall.index)
      .flatMap((opening) => [[opening.start, opening.end] as [number, number], ...opening.leaves
        .filter((leaf) => leaf.checkCollision && leaf.yMin < 0.9).map((leaf): [number, number] => {
          const along = leafSweep(leaf).map((point) => dot(sub(point, wall.a), wall.dir));
          return [Math.min(...along), Math.max(...along)];
        })]);
    for (const box of blockers) {
      if (box.yMin > 0.9) continue;
      const points = box.corners.map((point) => sub(point, wall.a));
      if (Math.min(...points.map((point) => dot(point, wall.normal))) > 0.13) continue;
      const along = points.map((point) => dot(point, wall.dir));
      clipped.push([Math.min(...along), Math.max(...along)]);
    }
    let start = 0;
    const slots: WallSlot[] = [];
    for (const [left, right] of clipped.sort((a, b) => a[0] - b[0])) {
      if (right < 0 || left > wall.length) continue;
      if (left > start) slots.push({ wall, start, end: left });
      start = Math.max(start, right);
    }
    if (start < wall.length) slots.push({ wall, start, end: wall.length });
    return slots;
  });
}

function wallPlacements(item: ItemState, room: ResolvedRoom, ctx: BuildContext, preferred: V2, blockers: WorldBox[]): Placement[] {
  const def = getDef(item.type);
  const rule = def.placement;
  const gap = Math.max(rule?.wallGap ?? def.wallGap ?? 0.02, TOL);
  const preferences = new Set(rule?.prefer);
  const windows = room.openings.filter((opening) => opening.id === 'window' || opening.id === 'balconyDoor');
  const doors = room.openings.filter((opening) => opening.id === 'entryDoor');
  const slots = wallSlots(room, blockers);
  const candidates: { placement: Placement; score: number }[] = [];

  for (const wall of room.segments) {
    const rot = rotFacing(wall.normal);
    const points = itemWorldBoxes({ ...item, x: 0, z: 0, rot }, ctx).flatMap((box) => box.corners);
    if (!points.length) continue;
    const along = points.map((point) => dot(point, wall.dir));
    const min = gap - Math.min(...along), max = wall.length - gap - Math.max(...along);
    if (max < min) continue;
    const setback = gap - Math.min(...points.map((point) => dot(point, wall.normal)));
    const base = add(wall.a, mul(wall.normal, setback));
    const preferredAlong = clamp(dot(sub(preferred, wall.a), wall.dir), min, max);
    const offsets = [preferredAlong, min, max];
    for (let offset = min + 0.05; offset < max; offset += 0.05) offsets.push(offset);
    for (const offset of offsets) {
      const position = add(base, mul(wall.dir, offset));
      const cornerDistance = rule?.zone === 'corner' ? Math.min(offset - min, max - offset) : 0;
      const nearestWindow = windows.reduce<(typeof windows)[number] | undefined>((pick, opening) =>
        !pick || dist(position, opening.center) < dist(position, pick.center) ? opening : pick, undefined);
      const windowDistance = nearestWindow && preferences.has('nearWindow') ? dist(position, nearestWindow.center) : 0;
      const windowAngle = nearestWindow && preferences.has('sideToWindow')
        ? Math.abs(dot(wall.normal, room.segments[nearestWindow.segment].normal)) : 0;
      const doorPenalty = doors.length && preferences.has('farFromDoor')
        ? Math.max(0, 3 - Math.min(...doors.map((opening) => dist(position, opening.center)))) : 0;
      const inSlot = slots.some((slot) => slot.wall === wall && offset + Math.min(...along) >= slot.start - TOL
        && offset + Math.max(...along) <= slot.end + TOL);
      candidates.push({
        placement: { x: position[0], z: position[1], rot },
        score: dist(position, preferred) + cornerDistance + windowDistance * 0.5 + windowAngle * 0.6
          + doorPenalty * 0.3 + (inSlot ? 0 : 0.2),
      });
    }
  }
  return candidates.sort((a, b) => a.score - b.score).map(({ placement }) => placement);
}

function* freePlacements(item: ItemState, room: ResolvedRoom, preferred: V2): Generator<Placement> {
  const { minX, minZ, maxX, maxZ } = room.bounds;
  const positions: V2[] = [preferred];
  for (let x = minX + 0.05; x < maxX; x += 0.1) {
    for (let z = minZ + 0.05; z < maxZ; z += 0.1) positions.push([x, z]);
  }
  const ranked = positions.map((position) => ({ position, distance: dist(position, preferred) }));
  ranked.sort((a, b) => a.distance - b.distance);
  const facesDoor = getDef(item.type).placement?.prefer?.includes('facingDoor');
  const entry = facesDoor ? room.openings.find((opening) => opening.id === 'entryDoor') : undefined;
  for (const { position: [x, z] } of ranked) {
    if (entry && dist(entry.center, [x, z]) > 0.1) yield { x, z, rot: rotFacing(sub(entry.center, [x, z])) };
    for (const angle of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
      yield { x, z, rot: normAngle(item.rot + angle) };
    }
  }
}

function routes(plan: PlanState, room: ResolvedRoom, ctx: BuildContext) {
  return analyzePlan(plan, room, { userHeight: ctx.userHeight, rightHanded: true }).targets.map((target) => ({
    key: JSON.stringify([target.itemId, target.label.replace(/ \(über .+\)$/, '')]),
    width: target.reachable ? target.width : 0,
    minimum: (target.need ?? PASSAGE.tight) * 0.75,
  }));
}

export function placeItem(
  item: ItemState, plan: PlanState, room: ResolvedRoom, ctx: BuildContext, preferred?: V2,
  options: PlacementSearchOptions = {},
): Placement | undefined {
  const { minX, minZ, maxX, maxZ } = room.bounds;
  const target: V2 = preferred ?? [(minX + maxX) / 2, (minZ + maxZ) / 2];
  const def = getDef(item.type);
  if (itemWorldBoxes(item, ctx).some((box) => box.yMax > room.height + TOL)) return;
  const items = plan.items.filter((other) => other.visible && other.id !== item.id);
  const existingPlan = { ...plan, items };
  const blockers = allWorldBoxes(existingPlan, ctx, room);
  const radiators = def.placement?.avoid?.includes('radiator') ? fixtureWorldBoxes(room, 'radiator') : [];
  const zones = [...openingZones(room, def.placement?.avoid?.includes('window')), ...items.flatMap(itemClearZones)];
  const needsRoutes = options.checkRoutes !== false && !def.walkable
    && (room.openings.length > 0 || def.accessPoints || items.some((other) => getDef(other.type).accessPoints));
  let existingWidths: Map<string, number> | undefined;
  const checked = new Set<string>();

  function* candidates() {
    if (def.placement?.zone === 'wall' || def.placement?.zone === 'corner') {
      const byWall = wallPlacements(item, room, ctx, target, blockers);
      yield* options.candidateLimit === undefined ? byWall : byWall.slice(0, Math.ceil(options.candidateLimit / 2));
    }
    yield* freePlacements(item, room, target);
  }

  let tested = 0;
  for (const position of candidates()) {
    if (options.candidateLimit !== undefined && tested++ >= options.candidateLimit) break;
    if (!pointInPolygon([position.x, position.z], room.polygon)) continue;
    const candidate = { ...item, ...position };
    const boxes = itemWorldBoxes(candidate, ctx);
    if (boxes.some((box) => !insideRoom(box.corners, room) || box.yMax > minCeiling(room, box.corners) + TOL)) continue;
    if (def.walkable) return position;
    if (boxes.some((box) => blockers.some((other) => boxesOverlap(box, other) > 0)
      || radiators.some((radiator) => boxesOverlap(box, radiator) > 0)
      || zones.some((zone) => intersectsZone(box, zone)))) continue;
    if (itemClearZones(candidate).some((zone) => !insideRoom(zone.polygon, room)
      || blockers.some((box) => intersectsZone(box, zone)))) continue;
    const clearance = def.placement?.frontClearance ? frontZone(candidate, boxes, def.placement.frontClearance) : undefined;
    if (clearance && (!insideRoom(clearance.polygon, room)
      || blockers.some((box) => box.type !== 'officeChair' && intersectsZone(box, clearance)))) continue;
    if (!needsRoutes) return position;

    // Routen auf räumlich verteilten Kandidaten prüfen, damit die Suche im UI begrenzt bleibt.
    const key = [Math.round(position.x / 0.2), Math.round(position.z / 0.2), position.rot].join(',');
    if (checked.has(key)) continue;
    checked.add(key);
    const previous = existingWidths ??= new Map(routes(existingPlan, room, ctx).map(({ key, width }) => [key, width]));
    const candidateRoutes = routes({ ...plan, items: [...items, candidate] }, room, ctx);
    if (candidateRoutes.every(({ key, width, minimum }) => width >= Math.min(minimum, previous.get(key) ?? minimum))) return position;
    if (checked.size >= 24) break;
  }
}
