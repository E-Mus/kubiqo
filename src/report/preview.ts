import { buildCtx } from '../analysis/analysis';
import { allWorldBoxes } from '../collision/collision';
import { leafSweep, type ResolvedRoom } from '../config/room';
import type { PlanState } from '../core/types';
import { fixtureCorners } from '../room/construction';

const TYPE_COLOR: Record<string, string> = {
  loftBed: '#d9b48c', desk: '#c79a68', officeChair: '#6b6b70', kallax: '#e9e7e2', couch: '#e7dccb', armchair: '#d8c3a2',
  coffeeTable: '#b08a5e', sideboard: '#a5805a', wardrobe: '#f2f0eb', bookshelf: '#c79a68', projector: '#ffffff', screen: '#ffffff',
  rug: '#f0ead9', floorLamp: '#ffcf9a', deskLamp: '#2a2a2c', hammock: '#b4552f', sofaElement: '#b9c3a2', plant: '#5f8f58',
  chest: '#6b4a2e', crateShelf: '#d8bf94', windowCurtain: '#eee6d6', trafficCone: '#ff5a14', cableDrum: '#cfb083', pallet: '#dcc195',
  beerCrate: '#c0221c', scaffoldShelf: '#a99a85', barrel: '#1d4f9c', roadSign: '#d71920', workLight: '#f0b400', streetBarrier: '#d71920', warningLight: '#ffb000', platform: '#d9b48c', ledStrip: '#b04dff',
};

/** Kleine Draufsicht als SVG; Raum- und Linienfarben kommen aus den Theme-Tokens (styles.css) */
export function planThumb(plan: PlanState, room: ResolvedRoom, w = 180) {
  const b = room.bounds;
  const pad = 0.08;
  const sx = (b.maxX - b.minX) + 2 * pad, sz = (b.maxZ - b.minZ) + 2 * pad;
  const hgt = (w * sz) / sx;
  const X = (x: number) => ((x - b.minX + pad) / sx) * w;
  const Z = (z: number) => ((z - b.minZ + pad) / sz) * hgt;
  const poly = room.polygon.map((p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`).join(' ');
  const ctx = buildCtx(room, 1.8);
  const parts: string[] = [`<polygon points="${poly}" style="fill:var(--plan-floor);stroke:var(--plan-wall)" stroke-width="2.2"/>`];
  for (const fixture of room.fixtures) {
    if (!fixture.solid) continue;
    const points = fixtureCorners(fixture).map(([x, z]) => `${X(x).toFixed(1)},${Z(z).toFixed(1)}`).join(' ');
    parts.push(`<polygon points="${points}" style="fill:var(--plan-wall)" fill-opacity=".72"/>`);
  }
  for (const op of room.openings) {
    const s = room.segments[op.segment];
    const a = [s.a[0] + s.dir[0] * op.start, s.a[1] + s.dir[1] * op.start], e = [s.a[0] + s.dir[0] * op.end, s.a[1] + s.dir[1] * op.end];
    parts.push(`<line x1="${X(a[0])}" y1="${Z(a[1])}" x2="${X(e[0])}" y2="${Z(e[1])}" style="stroke:var(${op.id === 'entryDoor' ? '--plan-door' : '--plan-window'})" stroke-width="3.2"/>`);
    for (const l of op.leaves) {
      if (!l.checkCollision) continue;
      const sw = leafSweep(l, 6).map((p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`).join(' ');
      parts.push(`<polygon points="${sw}" style="fill:var(--plan-window);stroke:var(--plan-window)" fill-opacity=".12" stroke-opacity=".4" stroke-width=".6"/>`);
    }
  }
  const items = [...plan.items].sort((a, c) => Number(c.type === 'rug') - Number(a.type === 'rug'));
  for (const it of items) {
    if (!it.visible) continue;
    const boxes = it.type === 'rug' ? [] : allWorldBoxes({ ...plan, items: [it] }, ctx);
    if (it.type === 'rug') {
      const W = (it.params.width as number) / 2, D = (it.params.shape === 'round' ? (it.params.width as number) : (it.params.depth as number)) / 2;
      const c = Math.cos(it.rot), s2 = Math.sin(it.rot);
      const pts = [[-W, -D], [W, -D], [W, D], [-W, D]].map(([x, z]) => [it.x + x * c + z * s2, it.z - x * s2 + z * c]);
      parts.push(`<polygon points="${pts.map((p) => `${X(p[0])},${Z(p[1])}`).join(' ')}" fill="${TYPE_COLOR.rug}" fill-opacity=".18"/>`);
      continue;
    }
    for (const bx of boxes) {
      if (bx.yMin > 2.6) continue;
      const pts = bx.corners.map((p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`).join(' ');
      const col = TYPE_COLOR[it.type] ?? '#aaa';
      const op = it.type === 'loftBed' ? (bx.tag === 'Matratze' || bx.tag === 'Lattenrost' ? 0.12 : 0.85) : 0.75;
      parts.push(`<polygon points="${pts}" fill="${col}" fill-opacity="${op}" style="stroke:var(--plan-item-line)" stroke-opacity=".35" stroke-width=".4"/>`);
    }
  }
  return `<svg viewBox="0 0 ${w} ${hgt.toFixed(0)}" width="${w}" height="${hgt.toFixed(0)}" xmlns="http://www.w3.org/2000/svg">${parts.join('')}</svg>`;
}
