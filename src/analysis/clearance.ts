/**
 * Laufweg-Analyse auf einem 5-cm-Raster.
 * - Hindernisse: alle Kollisionskörper, die unterhalb von 1,0 m beginnen
 *   (unter einem Hochbett kann man also hindurchlaufen, an Säulen nicht).
 * - Abstandsfeld (Chamfer-Distanz) → lichte Durchgangsbreite ≈ 2 × Abstand.
 * - „Breitester Weg“ (Maximin-Dijkstra) von der Eingangstür zu allen Zielen.
 */
import type { V2 } from '../core/types';
import { pointInPolygon } from '../core/math2d';
import type { ResolvedRoom } from '../config/room';
import type { WorldBox } from '../collision/collision';
import { ceilingAt } from '../room/construction';

export const CELL = 0.05;
export const OBSTACLE_MAX_Y = 1.0;

export function blocksClearance(box: WorldBox): boolean {
  // Bürostühle sind beweglich, Vorhänge sind weich.
  return box.yMin < OBSTACLE_MAX_Y && box.yMax >= 0.03 && box.type !== 'officeChair' && box.tag !== 'Vorhang';
}

export interface ClearanceGrid {
  nx: number;
  nz: number;
  x0: number;
  z0: number;
  inside: Uint8Array;
  blocked: Uint8Array;
  /** Abstand zum nächsten Hindernis (m) */
  dist: Float32Array;
  /** Engstelle auf dem breitesten Weg von der Tür (m, Abstand) */
  reach: Float32Array;
  parent: Int32Array;
  start: number;
}

export function buildClearance(room: ResolvedRoom, boxes: WorldBox[], start: V2, headroom = 0): ClearanceGrid {
  const b = room.bounds;
  const x0 = b.minX, z0 = b.minZ;
  const nx = Math.ceil((b.maxX - b.minX) / CELL), nz = Math.ceil((b.maxZ - b.minZ) / CELL);
  const N = nx * nz;
  const inside = new Uint8Array(N), blocked = new Uint8Array(N);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const p: V2 = [x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL];
    const k = j * nx + i;
    inside[k] = pointInPolygon(p, room.polygon) ? 1 : 0;
    if (!inside[k] || (headroom > 0 && room.roofPlanes.length && ceilingAt(room, p) < headroom)) blocked[k] = 1;
  }
  // Hindernisse rastern
  for (const bx of boxes) {
    if (!blocksClearance(bx)) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const c of bx.corners) { minX = Math.min(minX, c[0]); maxX = Math.max(maxX, c[0]); minZ = Math.min(minZ, c[1]); maxZ = Math.max(maxZ, c[1]); }
    const i0 = Math.max(0, Math.floor((minX - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((maxX - x0) / CELL));
    const j0 = Math.max(0, Math.floor((minZ - z0) / CELL)), j1 = Math.min(nz - 1, Math.floor((maxZ - z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const p: V2 = [x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL];
      if (pointInPolygon(p, bx.corners)) blocked[j * nx + i] = 1;
    }
  }
  // Chamfer-Distanztransformation
  const dist = new Float32Array(N);
  const BIG = 1e6;
  for (let k = 0; k < N; k++) dist[k] = blocked[k] ? 0 : BIG;
  const a = CELL, d = CELL * Math.SQRT2;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    if (!dist[k]) continue;
    let v = dist[k];
    if (i > 0) v = Math.min(v, dist[k - 1] + a); else v = Math.min(v, a / 2);
    if (j > 0) v = Math.min(v, dist[k - nx] + a); else v = Math.min(v, a / 2);
    if (i > 0 && j > 0) v = Math.min(v, dist[k - nx - 1] + d);
    if (i < nx - 1 && j > 0) v = Math.min(v, dist[k - nx + 1] + d);
    dist[k] = v;
  }
  for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
    const k = j * nx + i;
    if (!dist[k]) continue;
    let v = dist[k];
    if (i < nx - 1) v = Math.min(v, dist[k + 1] + a); else v = Math.min(v, a / 2);
    if (j < nz - 1) v = Math.min(v, dist[k + nx] + a); else v = Math.min(v, a / 2);
    if (i < nx - 1 && j < nz - 1) v = Math.min(v, dist[k + nx + 1] + d);
    if (i > 0 && j < nz - 1) v = Math.min(v, dist[k + nx - 1] + d);
    dist[k] = v;
  }
  // Abstand am Rand einer Hinderniszelle = halbe Zellbreite
  for (let k = 0; k < N; k++) if (dist[k] > 0) dist[k] = Math.max(0, dist[k] - CELL / 2);

  // Breitester Weg (Maximin) ab Startzelle
  const reach = new Float32Array(N).fill(-1);
  const parent = new Int32Array(N).fill(-1);
  const startK = nearestFree(start, { nx, nz, x0, z0, blocked, dist }, 0.45);
  if (startK >= 0) {
    const heap = new MaxHeap();
    reach[startK] = dist[startK];
    heap.push(startK, reach[startK]);
    const nb = [-1, 1, -nx, nx, -nx - 1, -nx + 1, nx - 1, nx + 1];
    while (heap.size) {
      const [k, v] = heap.pop();
      if (v < reach[k]) continue;
      const i = k % nx;
      for (const o of nb) {
        const n = k + o;
        if (n < 0 || n >= N) continue;
        const ni = n % nx;
        if (Math.abs(ni - i) > 1) continue;
        if (blocked[n]) continue;
        const nv = Math.min(v, dist[n]);
        if (nv > reach[n]) { reach[n] = nv; parent[n] = k; heap.push(n, nv); }
      }
    }
  }
  return { nx, nz, x0, z0, inside, blocked, dist, reach, parent, start: startK };
}

function nearestFree(p: V2, g: { nx: number; nz: number; x0: number; z0: number; blocked: Uint8Array; dist: Float32Array }, radius: number): number {
  const ci = Math.floor((p[0] - g.x0) / CELL), cj = Math.floor((p[1] - g.z0) / CELL);
  const r = Math.ceil(radius / CELL);
  let best = -1, bestV = -1;
  for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
    if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) continue;
    if ((i - ci) ** 2 + (j - cj) ** 2 > r * r) continue;
    const k = j * g.nx + i;
    if (g.blocked[k]) continue;
    if (g.dist[k] > bestV) { bestV = g.dist[k]; best = k; }
  }
  return best;
}

export interface TargetResult {
  label: string;
  pos: V2;
  /** lichte Breite der Engstelle (m), 0 = unerreichbar */
  width: number;
  reachable: boolean;
  path: V2[];
  bottleneck?: V2;
  itemId?: string;
  need?: number;
}

export function evaluateTarget(g: ClearanceGrid, label: string, pos: V2, radius = 0.32, itemId?: string): TargetResult {
  const ci = Math.floor((pos[0] - g.x0) / CELL), cj = Math.floor((pos[1] - g.z0) / CELL);
  const r = Math.ceil(radius / CELL);
  let best = -1, bestV = -1;
  for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
    if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) continue;
    if ((i - ci) ** 2 + (j - cj) ** 2 > r * r) continue;
    const k = j * g.nx + i;
    if (g.reach[k] > bestV) { bestV = g.reach[k]; best = k; }
  }
  const path: V2[] = [];
  let bottleneck: V2 | undefined;
  if (best >= 0 && bestV >= 0) {
    let k = best, guard = 0;
    let narrowest = Infinity;
    while (k >= 0 && guard++ < 20000) {
      const point: V2 = [g.x0 + ((k % g.nx) + 0.5) * CELL, g.z0 + (Math.floor(k / g.nx) + 0.5) * CELL];
      path.push(point);
      if (g.dist[k] < narrowest) {
        narrowest = g.dist[k];
        bottleneck = point;
      }
      k = g.parent[k];
    }
    path.reverse();
  }
  const width = bestV > 0 ? Math.min(2, bestV * 2 + CELL) : 0;
  return { label, pos, width, reachable: bestV > 0.1, path, bottleneck, itemId };
}

export function freeArea(g: ClearanceGrid): number {
  let n = 0;
  for (let k = 0; k < g.inside.length; k++) if (g.inside[k] && !g.blocked[k] && g.dist[k] >= 0.15) n++;
  return n * CELL * CELL;
}

class MaxHeap {
  private k: number[] = [];
  private v: number[] = [];
  get size() { return this.k.length; }
  push(key: number, val: number) {
    this.k.push(key); this.v.push(val);
    let i = this.k.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.v[p] >= this.v[i]) break;
      this.swap(i, p); i = p;
    }
  }
  pop(): [number, number] {
    const rk = this.k[0], rv = this.v[0];
    const lk = this.k.pop()!, lv = this.v.pop()!;
    if (this.k.length) {
      this.k[0] = lk; this.v[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < this.k.length && this.v[l] > this.v[m]) m = l;
        if (r < this.k.length && this.v[r] > this.v[m]) m = r;
        if (m === i) break;
        this.swap(i, m); i = m;
      }
    }
    return [rk, rv];
  }
  private swap(a: number, b: number) {
    [this.k[a], this.k[b]] = [this.k[b], this.k[a]];
    [this.v[a], this.v[b]] = [this.v[b], this.v[a]];
  }
}
