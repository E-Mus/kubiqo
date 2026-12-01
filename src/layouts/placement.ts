import { allWorldBoxes, boxesOverlap, itemClearZones, itemWorldBoxes, leafZone } from '../collision/collision';
import type { ResolvedRoom } from '../config/room';
import { convexOverlap, pointInPolygon, signedDistToPolygon } from '../core/math2d';
import type { ItemState, PlanState, V2 } from '../core/types';
import { getDef } from '../furniture/registry';
import type { BuildContext } from '../furniture/types';

export function findFreeSpot(
  item: ItemState, plan: PlanState, room: ResolvedRoom, ctx: BuildContext, preferred?: V2,
): V2 | undefined {
  const b = room.bounds;
  const center: V2 = preferred ?? [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2];
  if (getDef(item.type).walkable && pointInPolygon(center, room.polygon)) return center;

  const others = allWorldBoxes(plan, ctx);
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
      if (box.yMax > room.height || box.corners.some((p) => signedDistToPolygon(p, room.polygon) < 0.01)) return false;
      if (room.config.shape === 'lShape' && pointInPolygon(room.polygon[2], box.corners)) return false;
      if (others.some((other) => boxesOverlap(box, other) > 0)) return false;
      return !zones.some((zone) =>
        Math.min(zone.yMax, box.yMax) > Math.max(zone.yMin, box.yMin) &&
        convexOverlap(zone.polygon, box.corners) > 0.002);
    });
  });
}
