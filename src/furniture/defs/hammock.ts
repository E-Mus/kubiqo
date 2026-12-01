/**
 * Hängematte (Tuch-Hängematte mit Aufhängeschnüren) zwischen zwei Haken.
 * Lokale Achsen: x = Verbindungslinie der Haken (Haken bei ±Spannweite/2), z quer, y nach oben ab Boden.
 * Kollisionskörper decken Tuch + liegende Person ab; Seile kollidieren nicht.
 */
import * as THREE from 'three';
import type { V3 } from '../../core/types';
import type { FurnitureDef } from '../types';
import { bool, num, str } from '../types';

const FABRICS = [
  { value: 'fabric_rust', label: 'Rostrot' }, { value: 'fabric_olive', label: 'Oliv' }, { value: 'fabric_moss', label: 'Moosgrün' },
  { value: 'fabric_sage', label: 'Salbei' }, { value: 'fabric_boucle', label: 'Naturweiß' }, { value: 'fabric_charcoal', label: 'Anthrazit' },
];

export interface HammockShape { S: number; fx: number; x0: number; low: number; rise: number; spread: number; cradle: number; hookL: V3; hookR: V3; endL: V3; endR: V3 }

/** Geometrie der Hängematte aus den Parametern (auch für Analysen) */
export function hammockShape(p: Record<string, unknown>, ceiling: number): HammockShape {
  const S = num(p as never, 'span'), mount = str(p as never, 'mount');
  const hL = mount === 'ceiling' ? ceiling - 0.02 : num(p as never, 'hookLeft');
  const hR = mount === 'ceiling' ? ceiling - 0.02 : num(p as never, 'hookRight');
  const fx = Math.min(num(p as never, 'fabric'), S - 0.5);
  const x0 = num(p as never, 'shift');
  const low = num(p as never, 'low'), rise = num(p as never, 'rise');
  return { S, fx, x0, low, rise, spread: num(p as never, 'spread'), cradle: 0.17, hookL: [-S / 2, hL, 0], hookR: [S / 2, hR, 0], endL: [x0 - fx / 2, low + rise, 0], endR: [x0 + fx / 2, low + rise, 0] };
}

const fabricY = (h: HammockShape, u: number, v: number) => h.low + h.rise * (2 * u - 1) ** 2 + h.cradle * v * v * Math.sin(Math.PI * u);
const halfW = (h: HammockShape, u: number) => 0.5 * h.spread * Math.sin(Math.PI * u) ** 0.75 + 0.015;

export const hammock: FurnitureDef = {
  type: 'hammock',
  label: 'Hängematte',
  category: 'Wohnen',
  description: 'Tuch-Hängematte zwischen zwei Haken (Wand oder Decke). Mitte der Verbindungslinie = Position, Drehung = Richtung der Haken. Eingerollt hängt sie platzsparend an einem Haken.',
  defaultName: 'Hängematte',
  params: [
    { key: 'span', label: 'Hakenabstand', type: 'number', unit: 'cm', min: 2.4, max: 4.8, step: 0.01, default: 3.6, group: 'Aufhängung', hint: 'Für eine 3-m-Hängematte ideal 3,3–4,2 m' },
    { key: 'mount', label: 'Haken', type: 'select', default: 'wall', group: 'Aufhängung', options: [{ value: 'wall', label: 'Wandhaken' }, { value: 'ceiling', label: 'Deckenhaken' }] },
    { key: 'hookLeft', label: 'Haken links (Höhe)', type: 'number', unit: 'cm', min: 1.5, max: 2.9, step: 0.01, default: 1.9, group: 'Aufhängung' },
    { key: 'hookRight', label: 'Haken rechts (Höhe)', type: 'number', unit: 'cm', min: 1.5, max: 2.9, step: 0.01, default: 1.9, group: 'Aufhängung' },
    { key: 'low', label: 'Tiefster Punkt', type: 'number', unit: 'cm', min: 0.3, max: 1.6, step: 0.01, default: 0.48, group: 'Tuch', hint: 'Sitzhöhe ca. 45–50 cm' },
    { key: 'rise', label: 'Anstieg zu den Enden', type: 'number', unit: 'cm', min: 0.2, max: 0.9, step: 0.01, default: 0.55, group: 'Tuch' },
    { key: 'fabric', label: 'Tuchlänge (Projektion)', type: 'number', unit: 'cm', min: 1.6, max: 3.2, step: 0.01, default: 2.6, group: 'Tuch' },
    { key: 'spread', label: 'Breite (gespannt)', type: 'number', unit: 'cm', min: 0.6, max: 1.4, step: 0.01, default: 1.0, group: 'Tuch' },
    { key: 'shift', label: 'Tuch verschieben', type: 'number', unit: 'cm', min: -0.6, max: 0.6, step: 0.01, default: 0, group: 'Tuch' },
    { key: 'color', label: 'Stoff', type: 'select', default: 'fabric_rust', group: 'Material', options: FABRICS },
    { key: 'pillow', label: 'Kissen & Decke', type: 'boolean', default: true, group: 'Material' },
    { key: 'outdoor', label: 'Draußen (Balkon)', type: 'boolean', default: false, group: 'Aufhängung', hint: 'Außerhalb des Zimmers: keine Kollisionsprüfung mit dem Innenraum' },
    { key: 'stowed', label: 'Eingerollt (tagsüber)', type: 'boolean', default: false, group: 'Aufhängung', hint: 'Tuch hängt zusammengerollt am linken Haken, der Raum ist frei' },
  ],
  build(p, b, ctx) {
    const h = hammockShape(p, ctx.ceiling);
    const mat = str(p, 'color') as never, ceil = str(p, 'mount') === 'ceiling';
    // Haken
    for (const k of [h.hookL, h.hookR]) {
      if (ceil) {
        b.box([k[0] - 0.05, ctx.ceiling - 0.012, -0.05], [k[0] + 0.05, ctx.ceiling, 0.05], 'galvanized', { collide: false });
      } else {
        const sx = Math.sign(k[0]);
        b.box([k[0] - sx * 0.012, k[1] - 0.07, -0.035], [k[0], k[1] + 0.07, 0.035], 'galvanized', { collide: false });
        b.cylinder([k[0] - sx * 0.03, k[1], 0], 0.022, 0.008, 'galvanized', { collide: false, axis: 'z', seg: 16 });
      }
    }
    const tube = (pts: V3[], r: number, m: never) => b.mesh(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), 12, r, 5, false), m, [0, 0, 0], [0, 0, 0], { cast: true });
    const ropeMat = 'fabric_boucle' as never;
    if (bool(p, 'stowed')) {
      const k = h.hookL, x = k[0] + 0.12 * Math.sign(-k[0]);
      tube([k, [x, k[1] - 0.25, 0]], 0.006, ropeMat);
      b.cylinder([x, k[1] - 0.25 - 0.45, 0], 0.075, 0.9, mat, { collide: false, seg: 14 });
      if (!bool(p, 'outdoor')) b.collider([x - 0.09, k[1] - 1.17, -0.09], [x + 0.09, k[1] - 0.2, 0.09], 'Hängematte (eingerollt)');
      tube([h.hookR, [h.hookR[0] - 0.08 * Math.sign(h.hookR[0]), h.hookR[1] - 0.3, 0]], 0.006, ropeMat);
      return;
    }
    // Tuch als dünne Schale (oben + unten), damit es von beiden Seiten sichtbar ist
    const NU = 36, NV = 12, T = 0.012;
    b.mesh(() => {
      const pos: number[] = [], idx: number[] = [];
      for (const side of [0, 1]) {
        for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
          const u = i / NU, v = -1 + (2 * j) / NV;
          pos.push(h.x0 - h.fx / 2 + u * h.fx, fabricY(h, u, v) - side * T, v * halfW(h, u));
        }
      }
      const off = (NU + 1) * (NV + 1);
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
        const a = i * (NV + 1) + j, c = a + NV + 1;
        idx.push(a, a + 1, c, a + 1, c + 1, c);
        idx.push(off + a, off + c, off + a + 1, off + a + 1, off + c, off + c + 1);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    }, mat, [0, 0, 0]);
    // Aufhängung: Seil Haken → Ring, Schnurfächer Ring → Tuchende
    for (const [k, e, dir] of [[h.hookL, h.endL, -1], [h.hookR, h.endR, 1]] as [V3, V3, number][]) {
      const ring: V3 = [e[0] + dir * 0.42, e[1] + 0.2, 0];
      tube([k, ring], 0.007, ropeMat);
      b.cylinder(ring, 0.03, 0.012, 'galvanized', { collide: false, axis: 'x', seg: 14 });
      const u0 = dir < 0 ? 0.04 : 0.96;
      for (let j = 0; j <= 8; j++) {
        const v = -1 + j / 4, q: V3 = [h.x0 - h.fx / 2 + u0 * h.fx, fabricY(h, u0, v), v * halfW(h, u0)];
        tube([ring, q], 0.0022, ropeMat);
      }
    }
    if (bool(p, 'pillow')) {
      const u = 0.2, x = h.x0 - h.fx / 2 + u * h.fx;
      b.box([x - 0.2, fabricY(h, u, 0) + 0.02, -0.25], [x + 0.2, fabricY(h, u, 0) + 0.14, 0.25], 'fabric_sage', { collide: false, radius: 0.05 } as never);
      const u2 = 0.62, x2 = h.x0 - h.fx / 2 + u2 * h.fx;
      b.box([x2 - 0.32, fabricY(h, u2, 0) + 0.01, -0.3], [x2 + 0.32, fabricY(h, u2, 0) + 0.06, 0.3], 'fabric_olive', { collide: false, radius: 0.02 } as never);
    }
    // Kollision: Tuch + liegende Person in 10 Abschnitten (außer draußen)
    if (bool(p, 'outdoor')) return;
    const N = 10;
    for (let k = 0; k < N; k++) {
      const u0 = k / N, u1 = (k + 1) / N;
      let yMin = Infinity, yMax = -Infinity, w = 0;
      for (let s = 0; s <= 6; s++) {
        const u = u0 + ((u1 - u0) * s) / 6;
        yMin = Math.min(yMin, fabricY(h, u, 0)); yMax = Math.max(yMax, fabricY(h, u, 1)); w = Math.max(w, halfW(h, u));
      }
      const body = k === 0 || k === N - 1 ? 0.12 : 0.32;
      b.collider([h.x0 - h.fx / 2 + u0 * h.fx, yMin - 0.03, -w], [h.x0 - h.fx / 2 + u1 * h.fx, Math.max(yMax, yMin + body) + 0.02, w], 'Hängematte');
    }
  },
};
