/**
 * Kollisionserkennung (rein geometrisch, ohne three.js).
 * Jedes Möbel besteht aus mehreren achsparallelen Körpern im lokalen System,
 * die in der Welt zu orientierten Quadern (OBB) mit Höhenintervall werden.
 * Dadurch ist ein Schreibtisch unter dem Hochbett keine Kollision – nur echte
 * Überschneidungen mit Säulen, Kopfbändern, Regalen usw.
 */
import type { ItemState, PlanState, V2, V3 } from '../core/types';
import { add, convexOverlap, dist, mul, pointInPolygon, rotY, signedDistToPolygon } from '../core/math2d';
import { leafSweep, type Leaf, type ResolvedRoom } from '../config/room';
import { collidersFor, getDef, itemBuildContext } from '../furniture/registry';
import type { BuildContext, Collider } from '../furniture/types';
import { fixtureCorners, minCeiling, type FixtureKind } from '../room/construction';

export const TOL = 0.002;

export interface WorldBox {
  itemId: string;
  itemName: string;
  type: ItemState['type'] | 'fixture';
  fixtureKind?: FixtureKind;
  tag: string;
  cx: number; cy: number; cz: number;
  hx: number; hy: number; hz: number;
  rot: number;
  yMin: number; yMax: number;
  corners: V2[];
}

export function effectiveY(item: ItemState, ctx: BuildContext): number {
  const r = getDef(item.type).resolveY?.(item.params, itemBuildContext(item, ctx));
  return r ?? item.y;
}

export function localToWorld(item: Pick<ItemState, 'x' | 'z' | 'rot'>, l: V2): V2 {
  return add([item.x, item.z], rotY(l, item.rot));
}

export function localToWorld3(item: ItemState, l: V3, ctx: BuildContext): V3 {
  const p = localToWorld(item, [l[0], l[2]]);
  return [p[0], l[1] + effectiveY(item, ctx), p[1]];
}

export function localDirToWorld(item: Pick<ItemState, 'rot'>, d: V3): V3 {
  const r = rotY([d[0], d[2]], item.rot);
  return [r[0], d[1], r[1]];
}

export function colliderToWorld(item: ItemState, c: Collider, baseY: number): WorldBox {
  const lc: V2 = [(c.min[0] + c.max[0]) / 2, (c.min[2] + c.max[2]) / 2];
  const center = localToWorld(item, lc);
  const hx = (c.max[0] - c.min[0]) / 2, hz = (c.max[2] - c.min[2]) / 2;
  const ax = rotY([1, 0], item.rot), az = rotY([0, 1], item.rot);
  const corners: V2[] = [
    [center[0] - ax[0] * hx - az[0] * hz, center[1] - ax[1] * hx - az[1] * hz],
    [center[0] + ax[0] * hx - az[0] * hz, center[1] + ax[1] * hx - az[1] * hz],
    [center[0] + ax[0] * hx + az[0] * hz, center[1] + ax[1] * hx + az[1] * hz],
    [center[0] - ax[0] * hx + az[0] * hz, center[1] - ax[1] * hx + az[1] * hz],
  ];
  const yMin = c.min[1] + baseY, yMax = c.max[1] + baseY;
  return {
    itemId: item.id,
    itemName: item.name,
    type: item.type,
    tag: c.tag,
    cx: center[0], cz: center[1], cy: (yMin + yMax) / 2,
    hx, hz, hy: (yMax - yMin) / 2,
    rot: item.rot,
    yMin, yMax,
    corners,
  };
}

export function itemWorldBoxes(item: ItemState, ctx: BuildContext): WorldBox[] {
  if (!item.visible) return [];
  const y = effectiveY(item, ctx);
  return collidersFor(item, ctx).map((c) => colliderToWorld(item, c, y));
}

export function fixtureWorldBoxes(room: ResolvedRoom, avoid?: 'radiator'): WorldBox[] {
  return room.fixtures.filter((fixture) => fixture.solid && (!avoid || fixture.kind === avoid)).map((fixture) => {
    const { id, label, kind, x, z, y, rot, height } = fixture;
    const width = fixture.width + (avoid ? 0.2 : 0), depth = fixture.depth + (avoid ? 0.2 : 0);
    return {
      itemId: id, itemName: label, type: 'fixture', fixtureKind: kind, tag: label,
      cx: x, cy: y + height / 2, cz: z, hx: width / 2, hy: height / 2, hz: depth / 2,
      rot, yMin: y, yMax: y + height, corners: fixtureCorners({ ...fixture, width, depth }),
    };
  });
}

export function allWorldBoxes(plan: PlanState, ctx: BuildContext, room?: ResolvedRoom): WorldBox[] {
  const fixtures = room ? fixtureWorldBoxes(room) : [];
  return [...plan.items.flatMap((it) => (getDef(it.type).walkable ? [] : itemWorldBoxes(it, ctx))), ...fixtures];
}

export type CollisionKind = 'item' | 'wall' | 'ceiling' | 'opening' | 'zone' | 'fixture';

export interface Collision {
  kind: CollisionKind;
  itemIds: string[];
  message: string;
  boxes: WorldBox[];
  depth: number;
  zone?: { polygon: V2[]; yMin: number; yMax: number; label: string };
}

function yOverlap(a: { yMin: number; yMax: number }, b: { yMin: number; yMax: number }) {
  return Math.min(a.yMax, b.yMax) - Math.max(a.yMin, b.yMin);
}

export function boxesOverlap(a: WorldBox, b: WorldBox, tol = TOL): number {
  const yo = yOverlap(a, b);
  if (yo <= tol) return 0;
  // Grober Vorab-Test
  const ra = Math.hypot(a.hx, a.hz), rb = Math.hypot(b.hx, b.hz);
  if (dist([a.cx, a.cz], [b.cx, b.cz]) > ra + rb) return 0;
  const pen = convexOverlap(a.corners, b.corners);
  return pen > tol ? Math.min(pen, yo) : 0;
}

export function leafZone(leaf: Leaf) {
  return { polygon: leafSweep(leaf), yMin: leaf.yMin, yMax: leaf.yMax, label: leaf.label };
}

export function itemClearZones(item: ItemState) {
  const def = getDef(item.type);
  if (!def.clearZones || !item.visible) return [];
  return def.clearZones(item.params).map((z) => ({
    label: z.label,
    polygon: z.polygon.map((p) => localToWorld(item, p)),
    yMin: z.yMin + item.y,
    yMax: z.yMax + item.y,
  }));
}

export function detectCollisions(plan: PlanState, room: ResolvedRoom, ctx: BuildContext, boxes?: WorldBox[]): Collision[] {
  const all = boxes ?? allWorldBoxes(plan, ctx, room);
  const out: Collision[] = [];
  const pairs = new Map<string, Collision>();

  // Möbel ↔ Möbel
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (a.itemId === b.itemId || (a.type === 'fixture' && b.type === 'fixture')) continue;
      const d = boxesOverlap(a, b);
      if (d <= 0) continue;
      const key = [a.itemId, a.tag, b.itemId, b.tag].join('|');
      const existing = pairs.get(key);
      if (existing) {
        existing.boxes.push(a, b);
        existing.depth = Math.max(existing.depth, d);
        continue;
      }
      const c: Collision = {
        kind: a.type === 'fixture' || b.type === 'fixture' ? 'fixture' : 'item',
        itemIds: [a, b].filter((box) => box.type !== 'fixture').map((box) => box.itemId),
        message: `${a.itemName} (${a.tag}) ↔ ${b.itemName} (${b.tag})`,
        boxes: [a, b],
        depth: d,
      };
      pairs.set(key, c);
      out.push(c);
    }
  }

  // Möbel ↔ Wände / Decke
  const wallHits = new Map<string, Collision>();
  for (const b of all) {
    if (b.type === 'fixture') continue;
    let worst = 0;
    for (const c of b.corners) worst = Math.min(worst, signedDistToPolygon(c, room.polygon));
    // einspringende Raumecken, die in den Körper ragen
    for (const v of room.polygon) {
      if (pointInPolygon(v, b.corners) && signedDistToPolygonEdges(v, b.corners) > TOL) worst = Math.min(worst, -0.01);
    }
    if (worst < -0.003) {
      const k = b.itemId;
      const c = wallHits.get(k);
      if (c) { c.boxes.push(b); c.depth = Math.max(c.depth, -worst); }
      else wallHits.set(k, { kind: 'wall', itemIds: [b.itemId], message: `${b.itemName} ragt in die Wand (${b.tag})`, boxes: [b], depth: -worst });
    }
    const H = minCeiling(room, b.corners);
    if (b.yMax > H + 0.003) {
      out.push({ kind: 'ceiling', itemIds: [b.itemId], message: `${b.itemName} stößt an die Decke (${b.tag})`, boxes: [b], depth: b.yMax - H });
    }
  }
  for (const c of wallHits.values()) {
    c.message += ` – ${(c.depth * 100).toFixed(1)} cm`;
    out.push(c);
  }

  // Möbel ↔ Fenster-/Türflügel
  for (const op of room.openings) {
    for (const leaf of op.leaves) {
      if (!leaf.checkCollision) continue;
      const z = leafZone(leaf);
      const zb = bboxOf(z.polygon);
      const hits = new Map<string, WorldBox[]>();
      for (const b of all) {
        if (yOverlap(b, z) <= TOL) continue;
        if (!bboxHit(zb, b.corners)) continue;
        if (convexOverlap(z.polygon, b.corners) > TOL) {
          const l = hits.get(b.itemId) ?? [];
          l.push(b);
          hits.set(b.itemId, l);
        }
      }
      for (const [id, bs] of hits) {
        out.push({
          kind: 'opening',
          itemIds: [id],
          message: `${bs[0].itemName} blockiert ${leaf.label} (${[...new Set(bs.map((x) => x.tag))].join(', ')})`,
          boxes: bs,
          depth: 0,
          zone: z,
        });
      }
    }
  }

  // Möbel ↔ freizuhaltende Bereiche anderer Möbel (Schranktüren …)
  for (const it of plan.items) {
    for (const z of itemClearZones(it)) {
      const zb = bboxOf(z.polygon);
      const hits = new Map<string, WorldBox[]>();
      for (const b of all) {
        if (b.itemId === it.id) continue;
        if (yOverlap(b, z) <= TOL || !bboxHit(zb, b.corners)) continue;
        // Schwenkbereiche sind nicht immer konvex (Rechteck ja, Viertelkreis ja) – beide konvex
        if (convexOverlap(z.polygon, b.corners) > TOL) {
          const l = hits.get(b.itemId) ?? [];
          l.push(b);
          hits.set(b.itemId, l);
        }
      }
      for (const [id, bs] of hits) {
        out.push({ kind: 'zone', itemIds: [id, it.id], message: `${bs[0].itemName} im Bereich „${z.label}“ (${it.name})`, boxes: bs, depth: 0, zone: z });
      }
    }
  }
  return out;
}

function signedDistToPolygonEdges(p: V2, poly: V2[]): number {
  return Math.abs(signedDistToPolygon(p, poly));
}

function bboxOf(poly: V2[]) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const p of poly) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]); }
  return { minX, minZ, maxX, maxZ };
}

function bboxHit(bb: ReturnType<typeof bboxOf>, corners: V2[]) {
  const o = bboxOf(corners);
  return !(o.maxX < bb.minX || o.minX > bb.maxX || o.maxZ < bb.minZ || o.minZ > bb.maxZ);
}

// ---------------------------------------------------------------------------
// Strahltests (Sichtachsen, Beamer)
// ---------------------------------------------------------------------------

/** Schnitt Strahl ↔ OBB. Gibt Entfernung t (in Einheiten von dir) oder null. */
export function rayBox(o: V3, d: V3, b: WorldBox): number | null {
  // In lokales Boxsystem transformieren (Drehung um -rot)
  const rel: V2 = [o[0] - b.cx, o[2] - b.cz];
  const lo = rotY(rel, -b.rot);
  const ld = rotY([d[0], d[2]], -b.rot);
  const O: V3 = [lo[0], o[1] - b.cy, lo[1]];
  const D: V3 = [ld[0], d[1], ld[1]];
  const H: V3 = [b.hx, b.hy, b.hz];
  let tmin = -Infinity, tmax = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(D[i]) < 1e-12) {
      if (O[i] < -H[i] || O[i] > H[i]) return null;
    } else {
      let t1 = (-H[i] - O[i]) / D[i], t2 = (H[i] - O[i]) / D[i];
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  if (tmax < 0) return null;
  return tmin >= 0 ? tmin : 0;
}

/** Erster Treffer entlang eines Segments von a nach b (0..1) */
export function segmentBlocked(a: V3, b: V3, boxes: WorldBox[], skip: (bx: WorldBox) => boolean, endMargin = 0.02): WorldBox | null {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L = Math.hypot(d[0], d[1], d[2]);
  const lim = 1 - endMargin / Math.max(L, 1e-6);
  let best: WorldBox | null = null, bestT = Infinity;
  for (const bx of boxes) {
    if (skip(bx)) continue;
    const t = rayBox(a, d, bx);
    if (t !== null && t > 1e-4 && t < lim && t < bestT) { bestT = t; best = bx; }
  }
  return best;
}

export function pointInBox(p: V3, b: WorldBox, margin = 0): boolean {
  if (p[1] < b.yMin - margin || p[1] > b.yMax + margin) return false;
  const l = rotY([p[0] - b.cx, p[2] - b.cz], -b.rot);
  return Math.abs(l[0]) <= b.hx + margin && Math.abs(l[1]) <= b.hz + margin;
}


/**
 * Wie weit lässt sich ein Flügel öffnen, bevor er an ein Möbel stößt? (0 … 1 des Öffnungswinkels)
 * Vorhänge werden ignoriert (die schiebt man beiseite).
 */
export function leafFreeFraction(leaf: Leaf, boxes: WorldBox[], steps = 18): number {
  const rel = boxes.filter((b) => b.tag !== 'Vorhang' && yOverlap(b, leaf) > TOL);
  if (!rel.length) return 1;
  const hit = (f: number) => {
    const poly = leafSweep({
      ...leaf, openAngle: leaf.openAngle * f, tiltAngle: leaf.tiltAngle === undefined ? undefined : leaf.tiltAngle * f,
      slide: leaf.slide ? mul(leaf.slide, f) : undefined,
    }, 6);
    const zb = bboxOf(poly);
    return rel.some((b) => bboxHit(zb, b.corners) && convexOverlap(poly, b.corners) > TOL);
  };
  if (!hit(1)) return 1;
  let ok = 0;
  for (let k = 1; k <= steps; k++) {
    const f = k / steps;
    if (hit(f)) break;
    ok = f;
  }
  return ok;
}
