import type { V2 } from './types';

export const EPS = 1e-9;

export const add = (a: V2, b: V2): V2 => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: V2, b: V2): V2 => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: V2, s: number): V2 => [a[0] * s, a[1] * s];
export const dot = (a: V2, b: V2) => a[0] * b[0] + a[1] * b[1];
export const cross = (a: V2, b: V2) => a[0] * b[1] - a[1] * b[0];
export const len = (a: V2) => Math.hypot(a[0], a[1]);
export const dist = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const norm = (a: V2): V2 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l];
};
export const lerp2 = (a: V2, b: V2, t: number): V2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/**
 * Drehung eines Plan-Vektors so wie three.js eine Drehung um +Y auf (x, z) anwendet:
 * x' = x cos + z sin, z' = -x sin + z cos
 */
export function rotY(v: V2, a: number): V2 {
  const c = Math.cos(a), s = Math.sin(a);
  return [v[0] * c + v[1] * s, -v[0] * s + v[1] * c];
}

/** Rotation, bei der die lokale +z-Achse (Vorderseite) in Richtung dir zeigt. */
export function rotFacing(dir: V2): number {
  return Math.atan2(dir[0], dir[1]);
}

/** Vorzeichenbehaftete Fläche im (x,z)-System */
export function signedArea(poly: V2[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function pointInPolygon(p: V2, poly: V2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    const intersect = zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi + EPS) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function distPointSegment(p: V2, a: V2, b: V2): number {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)));
  return dist(p, add(a, mul(ab, t)));
}

/** Abstand eines Punktes zur Polygonkontur (positiv innen, negativ außen) */
export function signedDistToPolygon(p: V2, poly: V2[]): number {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, distPointSegment(p, poly[i], poly[(i + 1) % poly.length]));
  return pointInPolygon(p, poly) ? d : -d;
}

export function bbox(points: V2[]) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
    minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]);
  }
  return { minX, minZ, maxX, maxZ };
}

/** SAT-Überlappung zweier konvexer Polygone. Rückgabe: minimale Eindringtiefe (<=0 = keine Überlappung) */
export function convexOverlap(a: V2[], b: V2[]): number {
  let minPen = Infinity;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const edge = sub(q, p);
      const l = len(edge);
      if (l < 1e-7) continue;
      const axis: V2 = [-edge[1] / l, edge[0] / l];
      let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
      for (const v of a) { const d = dot(v, axis); aMin = Math.min(aMin, d); aMax = Math.max(aMax, d); }
      for (const v of b) { const d = dot(v, axis); bMin = Math.min(bMin, d); bMax = Math.max(bMax, d); }
      const pen = Math.min(aMax, bMax) - Math.max(aMin, bMin);
      if (pen <= 0) return pen;
      minPen = Math.min(minPen, pen);
    }
  }
  return minPen;
}

/** Schnitt Strahl (o + t·d) mit Segment a–b; gibt t zurück oder null */
export function raySegment(o: V2, d: V2, a: V2, b: V2): number | null {
  const e = sub(b, a);
  const den = cross(d, e);
  if (Math.abs(den) < 1e-12) return null;
  const ao = sub(a, o);
  const t = cross(ao, e) / den;
  const u = cross(ao, d) / den;
  if (t >= 0 && u >= -1e-9 && u <= 1 + 1e-9) return t;
  return null;
}

/** Schnitt zweier unendlicher Geraden p + t·r und q + u·s */
export function lineIntersect(p: V2, r: V2, q: V2, s: V2): V2 | null {
  const den = cross(r, s);
  if (Math.abs(den) < 1e-12) return null;
  const t = cross(sub(q, p), s) / den;
  return add(p, mul(r, t));
}

export const deg = (r: number) => (r * 180) / Math.PI;
export const rad = (d: number) => (d * Math.PI) / 180;

export function normAngle(a: number): number {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
