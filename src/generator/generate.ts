import { buildCtx, type AnalysisOptions } from '../analysis/analysis';
import type { ResolvedRoom } from '../config/room';
import { add, dist, distPointSegment, mul, normAngle, pointInPolygon, sub } from '../core/math2d';
import { detectCollisions } from '../collision/collision';
import type { FurnitureType, ItemState, PlanState, V2 } from '../core/types';
import { collidersFor, getDef, withDefaults } from '../furniture/registry';
import type { BuildContext } from '../furniture/types';
import { placeItem } from '../layouts/placement';
import { placeBeside, STARTERS } from '../layouts/starters';
import { evaluateCandidate, type GeneratorWeights } from './score';

export interface GeneratorRequest {
  room: ResolvedRoom;
  plan: PlanState;
  settings: AnalysisOptions;
  template: 'current' | 'bedroom' | 'office' | 'living' | 'shared';
  seed: number;
  count: number;
  weights: GeneratorWeights;
  effort?: number;
}

export interface GeneratedVariant {
  plan: PlanState;
  score: number;
  reasons: string[];
  signature: string;
}

interface PlacementTask {
  item: ItemState;
  beside?: FurnitureType;
  preferred?: V2;
  area: number;
}
interface Candidate { variant: GeneratedVariant; anchors: ItemState[]; walls: string }

const STARTS = 24;
const COMPLEX_PLACEMENT = { checkRoutes: false, candidateLimit: 640 };
const MOVE_DISTANCE = 0.6;
const TURN_DISTANCE = Math.PI / 4;
const accessories = new Set<FurnitureType>(['officeChair', 'coffeeTable', 'floorLamp', 'plant', 'rug']);
const unoriented = new Set<FurnitureType>(['coffeeTable', 'floorLamp', 'plant', 'rug', 'table']);
const shared = [
  ...STARTERS.bedroom.filter(({ type }) => type === 'bed'),
  ...STARTERS.office.filter(({ type }) => type === 'writingDesk' || type === 'officeChair'),
  ...STARTERS.living.filter(({ type }) => type === 'couch'),
];

function randomSequence(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 0x100000000;
  };
}

function footprint(item: ItemState, ctx: BuildContext) {
  const boxes = collidersFor(item, ctx);
  if (!boxes.length || getDef(item.type).walkable) return 0;
  const width = Math.max(...boxes.map(({ max }) => max[0])) - Math.min(...boxes.map(({ min }) => min[0]));
  const depth = Math.max(...boxes.map(({ max }) => max[2])) - Math.min(...boxes.map(({ min }) => min[2]));
  return width * depth;
}

function withinRoom(room: ResolvedRoom, fractional: V2): V2 {
  const { minX, minZ, maxX, maxZ } = room.bounds;
  return [minX + fractional[0] * (maxX - minX), minZ + fractional[1] * (maxZ - minZ)];
}

function prepare(request: GeneratorRequest, ctx: BuildContext) {
  const fixed = request.plan.items.filter((item) => item.locked || !item.visible);
  if (request.template === 'current') {
    const tasks: PlacementTask[] = request.plan.items
      .filter((item) => item.visible && !item.locked)
      .map((item) => ({ item, preferred: [item.x, item.z] as V2, area: footprint(item, ctx) }));
    return { fixed, tasks, order: request.plan.items };
  }

  const specs = request.template === 'shared' ? shared : STARTERS[request.template];
  const ids = new Set(fixed.map(({ id }) => id));
  const tasks: PlacementTask[] = [];
  for (const [index, spec] of specs.entries()) {
    if (fixed.some((item) => item.visible && item.type === spec.type && (!spec.name || item.name === spec.name))) continue;
    let id = `vorschlag-${request.template}-${spec.type}-${index + 1}`;
    while (ids.has(id)) id += '-neu';
    ids.add(id);
    const item: ItemState = {
      id, type: spec.type, name: spec.name ?? getDef(spec.type).defaultName,
      x: 0, z: 0, y: 0, rot: 0, visible: true, locked: false, params: withDefaults(spec.type, spec.params ?? {}),
    };
    tasks.push({
      item,
      area: footprint(item, ctx),
      ...('beside' in spec ? { beside: spec.beside } : { preferred: withinRoom(request.room, spec.near) }),
    });
  }
  return { fixed, tasks, order: [...fixed, ...tasks.map(({ item }) => item)] };
}

function randomPoint(room: ResolvedRoom, random: () => number): V2 {
  for (let attempt = 0; attempt < 12; attempt++) {
    const point = withinRoom(room, [random(), random()]);
    if (pointInPolygon(point, room.polygon)) return point;
  }
  return withinRoom(room, [0.5, 0.5]);
}

function layoutKey(items: ItemState[]) {
  return JSON.stringify(items.map((item) => [
    item.type,
    item.params,
    Math.round(item.x / MOVE_DISTANCE),
    Math.round(item.z / MOVE_DISTANCE),
    unoriented.has(item.type) ? 0 : Math.round(normAngle(item.rot) / TURN_DISTANCE),
  ]).map((parts) => JSON.stringify(parts)).sort());
}

function materiallyDifferent(a: ItemState[], b: ItemState[]) {
  return a.some((item, index) => {
    const other = b[index];
    return dist([item.x, item.z], [other.x, other.z]) >= MOVE_DISTANCE
      || (!unoriented.has(item.type) && Math.abs(normAngle(item.rot - other.rot)) >= TURN_DISTANCE);
  });
}

function closestWall(item: ItemState, room: ResolvedRoom) {
  const point: V2 = [item.x, item.z];
  return room.segments.reduce((nearest, wall) => distPointSegment(point, wall.a, wall.b)
    < distPointSegment(point, nearest.a, nearest.b) ? wall : nearest);
}

function wallSignature(items: ItemState[], room: ResolvedRoom) {
  return items.filter((item) => getDef(item.type).placement?.backToWall)
    .map((item) => `${item.type}:${closestWall(item, room).index}`).sort().join('|');
}

function localMove(plan: PlanState, anchors: ItemState[], room: ResolvedRoom, ctx: BuildContext, random: () => number) {
  const first = anchors[Math.floor(random() * anchors.length)];
  const wall = closestWall(first, room);
  const swap = anchors[(anchors.indexOf(first) + 1 + Math.floor(random() * Math.max(1, anchors.length - 1))) % anchors.length];
  const mode = Math.floor(random() * 5);
  if (mode === 3 && swap.id !== first.id) {
    return { ...plan, items: plan.items.map((item) => item.id === first.id ? { ...item, x: swap.x, z: swap.z, rot: swap.rot }
      : item.id === swap.id ? { ...item, x: first.x, z: first.z, rot: first.rot } : item) };
  }
  const position: V2 = [first.x, first.z];
  const targetWall = room.segments[Math.floor(random() * room.segments.length)];
  const [x, z] = mode === 0 ? add(position, mul(wall.dir, (random() - 0.5) * 0.85))
    : mode === 1 ? add(add(targetWall.a, mul(sub(targetWall.b, targetWall.a), 0.25 + random() / 2)), mul(targetWall.normal, 0.15))
    : mode === 4 ? [room.bounds.minX + room.bounds.maxX - first.x, first.z] : position;
  const rot = normAngle(first.rot + (mode === 2 ? Math.PI / 2 : mode === 4 ? -first.rot * 2 : 0));
  const preferred = mode === 1 ? placeItem({ ...first, rot }, plan, room, ctx, [x, z], COMPLEX_PLACEMENT) : { x, z, rot };
  if (!preferred) return;
  return { ...plan, items: plan.items.map((item) => item.id === first.id ? { ...item, ...preferred } : item) };
}

export function generateVariants(
  request: GeneratorRequest, onProgress?: (completed: number, total: number) => void,
): GeneratedVariant[] {
  const { room, plan, settings, weights } = request;
  const count = Number.isFinite(request.count) ? Math.max(0, Math.floor(request.count)) : 0;
  if (!count || !room.segments.length || room.errors.length || room.area <= 0) return [];
  const ctx = buildCtx(room, settings.userHeight);
  const { fixed, tasks, order } = prepare(request, ctx);
  if (!tasks.length) return [];

  const { minX, minZ, maxX, maxZ } = room.bounds;
  const workingArea = (maxX - minX) * (maxZ - minZ);
  const visibleCount = tasks.length + fixed.filter((item) => item.visible).length;
  const complexity = Math.max(1, Math.sqrt(workingArea / 32), visibleCount / 6);
  const effort = Number.isFinite(request.effort) ? Math.min(64, Math.max(6, request.effort!)) : STARTS;
  const starts = Math.max(6, Math.floor(effort / complexity));
  const refinementSteps = Math.max(6, Math.floor(starts / 2));
  const total = starts + refinementSteps;
  // Die vollständige Variante wird immer analysiert. Bei großen Zwischenständen reicht Geometrie beim Platzieren.
  const placementOptions = complexity > 1.4 ? COMPLEX_PLACEMENT : undefined;

  const random = randomSequence(request.seed);
  const wallOffset = Math.floor(random() * room.segments.length);
  const primary = tasks.filter(({ beside }) => !beside);
  const companions = tasks.filter(({ beside }) => beside);
  const keyTasks = primary.filter(({ item }) => !accessories.has(item.type));
  const anchors = (keyTasks.length ? keyTasks : tasks).map(({ item }) => item);
  const originalKey = request.template === 'current' ? layoutKey(anchors) : undefined;
  const candidates: Candidate[] = [];
  const seen = new Set<string>();

  function assess(candidate: PlanState, fastScreen: boolean): Candidate | undefined {
    const byId = new Map(candidate.items.map((item) => [item.id, item]));
    const keyItems = anchors.map(({ id }) => byId.get(id)!);
    const signature = layoutKey(keyItems);
    const differs = request.template !== 'current' || (signature !== originalKey && materiallyDifferent(keyItems, anchors));
    if (!differs || seen.has(signature)) return;
    if (fastScreen && !candidate.items.some((item) => item.type === 'projector' && item.params.autoAim)
      && detectCollisions(candidate, room, ctx).length) return;
    const rating = evaluateCandidate(candidate, room, settings, weights);
    if (rating) {
      seen.add(signature);
      return { variant: { plan: candidate, ...rating, signature }, anchors: keyItems, walls: wallSignature(keyItems, room) };
    }
  }

  onProgress?.(0, total);
  for (let attempt = 0; attempt < starts; attempt++) {
    const sorted = primary
      .map((task) => ({ task, priority: (task.area + (getDef(task.item.type).placement?.priority ?? 0) * 0.005)
        * (attempt ? 0.6 + random() * 0.8 : 1) }))
      .sort((a, b) => b.priority - a.priority)
      .map(({ task }) => task);
    const candidate: PlanState = { version: 1, name: plan.name, items: [...fixed] };

    for (const [index, task] of [...sorted, ...companions].entries()) {
      const { item } = task;
      let position;
      if (task.beside) {
        const parent = candidate.items.find((other) => other.visible && other.type === task.beside);
        if (parent) position = placeBeside(item, parent, candidate, room, ctx, placementOptions);
      } else {
        let preferred = task.preferred;
        if (attempt) {
          if (getDef(item.type).placement) {
            const wallIndex = index === 0 ? (wallOffset + attempt) % room.segments.length : Math.floor(random() * room.segments.length);
            const wall = room.segments[wallIndex];
            preferred = add(add(wall.a, mul(wall.dir, wall.length * (0.18 + random() * 0.64))), mul(wall.normal, 0.25));
          } else {
            preferred = randomPoint(room, random);
          }
        }
        const rot = normAngle(item.rot + (attempt ? Math.floor(random() * 4) * Math.PI / 2 : 0));
        position = placeItem({ ...item, rot }, candidate, room, ctx, preferred, placementOptions);
      }
      if (!position) break;
      candidate.items.push({ ...item, ...position });
    }

    if (candidate.items.length === order.length) {
      const byId = new Map(candidate.items.map((item) => [item.id, item]));
      candidate.items = order.map(({ id }) => byId.get(id)!);
      const evaluated = assess(candidate, complexity > 1.4);
      if (evaluated) candidates.push(evaluated);
    }
    onProgress?.(attempt + 1, total);
  }

  const byScore = (a: Candidate, b: Candidate) => b.variant.score - a.variant.score;
  const elite = candidates.slice().sort(byScore).slice(0, 3);
  for (let step = 0; elite.length && step < refinementSteps; step++) {
    const index = step % elite.length;
    const current = elite[index];
    const proposal = localMove(current.variant.plan, current.anchors, room, ctx, random);
    const next = proposal && assess(proposal, true);
    if (next) {
      candidates.push(next);
      const temperature = 3 * (1 - step / refinementSteps) + 0.3;
      if (next.variant.score >= current.variant.score
        || random() < Math.exp((next.variant.score - current.variant.score) / temperature)) elite[index] = next;
    }
    onProgress?.(starts + step + 1, total);
  }
  onProgress?.(total, total);

  const selected: Candidate[] = [];
  const ranked = candidates.sort(byScore);
  const usedWalls = new Set<string>();
  const select = (distinctWalls: boolean) => {
    for (const candidate of ranked) {
      if (selected.length >= count) break;
      if (distinctWalls && usedWalls.has(candidate.walls)) continue;
      if (!selected.every((other) => materiallyDifferent(candidate.anchors, other.anchors))) continue;
      selected.push(candidate);
      usedWalls.add(candidate.walls);
    }
  };
  select(true);
  select(false);
  return selected.sort(byScore).map(({ variant }, index) => ({
    ...variant,
    plan: {
      ...variant.plan,
      name: `Vorschlag ${index + 1}`,
      description: variant.reasons.join(' · '),
      items: structuredClone(variant.plan.items),
    },
  }));
}
