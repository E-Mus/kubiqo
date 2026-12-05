import { buildCtx } from '../analysis/analysis';
import { localToWorld } from '../collision/collision';
import type { ResolvedRoom } from '../config/room';
import { dist, normAngle } from '../core/math2d';
import type { ProjectSetup } from '../core/projects';
import { uid } from '../core/store';
import type { FurnitureType, ItemState, Params, PlanState, Settings, V2 } from '../core/types';
import { getDef, withDefaults } from '../furniture/registry';
import { num, type BuildContext } from '../furniture/types';
import { placeItem, type PlacementSearchOptions } from './placement';

type StarterItem = {
  type: FurnitureType;
  name?: string;
  params?: Params;
} & ({ near: V2 } | { beside: 'bed' | 'writingDesk' | 'couch' });

export const STARTERS: Record<ProjectSetup['template'], StarterItem[]> = {
  empty: [],
  bedroom: [
    { type: 'bed', near: [0.24, 0.32] },
    { type: 'wardrobe', near: [0.82, 0.18] },
    { type: 'nightstand', beside: 'bed', params: { width: 0.42, depth: 0.39, height: 0.53 } },
  ],
  living: [
    { type: 'couch', near: [0.5, 0.2] },
    { type: 'coffeeTable', beside: 'couch' },
    { type: 'floorLamp', near: [0.84, 0.2] },
  ],
  office: [
    { type: 'writingDesk', near: [0.45, 0.2] },
    { type: 'bookshelf', near: [0.87, 0.17] },
    { type: 'officeChair', beside: 'writingDesk' },
  ],
};

export function placeBeside(
  item: ItemState, parent: ItemState, plan: PlanState, room: ResolvedRoom, ctx: BuildContext,
  options?: PlacementSearchOptions,
) {
  const { params } = parent;
  const depth = num(params, 'depth');
  const companion = getDef(parent.type).placement?.companions?.filter(({ type }) => type === item.type) ?? [];
  let offsets: V2[];
  let turn = 0;
  if (companion.some(({ anchor }) => anchor === 'headLeft' || anchor === 'headRight')) {
    const back = (num(item.params, 'depth') - depth) / 2;
    const side = (num(params, 'width') + num(item.params, 'width')) / 2;
    offsets = companion.map(({ anchor, gap }) => [anchor === 'headRight' ? side + gap : -side - gap, back]);
  } else if (companion[0]?.anchor === 'front') {
    offsets = [[0, depth / 2 + companion[0].gap]];
    turn = Math.PI;
  } else {
    const front = getDef(parent.type).accessPoints?.(params)[0]?.pos ?? [0, depth / 2 + 0.3];
    offsets = [[front[0], front[1] + num(item.params, 'depth') / 2 + (companion[0]?.gap ?? 0.24)]];
  }
  const aligned = { ...item, rot: normAngle(parent.rot + turn) };
  for (const offset of offsets) {
    const target = localToWorld(parent, offset);
    const position = placeItem(aligned, plan, room, ctx, target, options);
    if (position && dist([position.x, position.z], target) <= 0.25
      && Math.abs(normAngle(position.rot - aligned.rot)) < 0.05) return position;
  }
}

export function buildStarterPlan(setup: ProjectSetup, room: ResolvedRoom, settings: Settings) {
  const plan: PlanState = { version: 1, name: 'Entwurf', items: [] };
  const ctx = buildCtx(room, settings.userHeight);
  const { minX, minZ, maxX, maxZ } = room.bounds;
  const skipped: string[] = [];
  const priority = (spec: StarterItem) => 'beside' in spec ? -1 : getDef(spec.type).placement?.priority ?? 0;
  for (const spec of [...STARTERS[setup.template]].sort((a, b) => priority(b) - priority(a))) {
    const name = spec.name ?? getDef(spec.type).defaultName;
    const item: ItemState = {
      id: uid(spec.type), type: spec.type, name, x: 0, z: 0, y: 0, rot: 0,
      visible: true, locked: false, params: withDefaults(spec.type, spec.params ?? {}),
    };
    let position;
    if ('beside' in spec) {
      const parent = plan.items.find((other) => other.type === spec.beside);
      if (parent) position = placeBeside(item, parent, plan, room, ctx);
    } else {
      const near: V2 = [minX + spec.near[0] * (maxX - minX), minZ + spec.near[1] * (maxZ - minZ)];
      position = placeItem(item, plan, room, ctx, near);
    }
    if (position) plan.items.push({ ...item, ...position });
    else skipped.push(name);
  }
  return { plan, skipped };
}
