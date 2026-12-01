import { buildCtx } from '../analysis/analysis';
import type { ResolvedRoom } from '../config/room';
import type { ProjectSetup } from '../core/projects';
import { uid } from '../core/store';
import type { FurnitureType, Params, PlanState, Settings, V2 } from '../core/types';
import { getDef, withDefaults } from '../furniture/registry';
import { findFreeSpot } from './placement';

interface StarterItem {
  type: FurnitureType;
  name?: string;
  near: V2;
  rot?: number;
  params?: Params;
}

export const STARTERS: Record<ProjectSetup['template'], StarterItem[]> = {
  empty: [],
  bedroom: [
    { type: 'bed', near: [0.24, 0.32] },
    { type: 'cabinet', name: 'Nachttisch', near: [0.53, 0.16], params: { width: 0.42, depth: 0.39, height: 0.53, sections: 1 } },
    { type: 'wardrobe', near: [0.82, 0.18] },
  ],
  living: [
    { type: 'couch', near: [0.5, 0.2] },
    { type: 'coffeeTable', near: [0.5, 0.47] },
    { type: 'floorLamp', near: [0.84, 0.2] },
  ],
  office: [
    { type: 'writingDesk', near: [0.45, 0.2] },
    { type: 'officeChair', near: [0.45, 0.42], rot: Math.PI },
    { type: 'bookshelf', near: [0.87, 0.17] },
  ],
};

export function buildStarterPlan(setup: ProjectSetup, room: ResolvedRoom, settings: Settings) {
  const plan: PlanState = { version: 1, name: 'Entwurf', items: [] };
  const ctx = buildCtx(room, settings.userHeight);
  const { minX, minZ, maxX, maxZ } = room.bounds;
  const skipped: string[] = [];
  for (const spec of STARTERS[setup.template]) {
    const name = spec.name ?? getDef(spec.type).defaultName;
    const item = {
      id: uid(spec.type), type: spec.type, name, x: 0, z: 0, y: 0, rot: spec.rot ?? 0,
      visible: true, locked: false, params: withDefaults(spec.type, spec.params ?? {}),
    };
    const near: V2 = [minX + spec.near[0] * (maxX - minX), minZ + spec.near[1] * (maxZ - minZ)];
    const spot = findFreeSpot(item, plan, room, ctx, near);
    if (spot) plan.items.push({ ...item, x: spot[0], z: spot[1] });
    else skipped.push(name);
  }
  return { plan, skipped };
}
