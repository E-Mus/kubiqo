/**
 * Kleine Einbauten: Gerüstrohr als Haltestange / Handlauf und Bretter,
 * die exakt einer Wandkontur folgen (z. B. Ablage am Kopfende bis an die versetzte Wand).
 */
import * as THREE from 'three';
import type { V2, V3 } from '../../core/types';
import type { FurnitureDef } from '../types';
import { bool, num, str } from '../types';
import { decoRow } from './deco';
import { mannequinHead } from './showcase';

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Gerüstrohr Ø 48 mm: senkrechte Haltestange bis zur Decke oder schräger Handlauf */
export const pipeRail: FurnitureDef = {
  type: 'pipeRail',
  label: 'Gerüstrohr (Haltestange / Handlauf)',
  category: 'Baustelle',
  description: 'Verzinktes Gerüstrohr Ø 48 mm mit Kupplungen: senkrecht als Haltestange (Boden/Podest bis Decke) oder schräg als Handlauf an der Treppe.',
  defaultName: 'Haltestange',
  wallGap: 0.02,
  variants: [
    { group: 'Art', label: 'Haltestange bis Decke', params: { kind: 'pole' } },
    { group: 'Art', label: 'Handlauf schräg', params: { kind: 'rail' } },
    { group: 'Extra', label: 'Mit Lichterkette', params: { fairy: true } },
    { group: 'Extra', label: 'Mit Hängepflanze', params: { hangingPlant: true } },
  ],
  params: [
    { key: 'kind', label: 'Art', type: 'select', default: 'pole', group: 'Form', options: [{ value: 'pole', label: 'Senkrechte Haltestange bis zur Decke' }, { value: 'rail', label: 'Schräger Handlauf mit Stützen' }] },
    { key: 'base', label: 'Fußpunkt (Höhe)', type: 'number', unit: 'cm', min: 0, max: 2.5, step: 0.01, default: 0, group: 'Form', hint: 'z. B. auf einer KALLAX-Stufe' },
    { key: 'length', label: 'Länge Handlauf', type: 'number', unit: 'cm', min: 0.3, max: 3, step: 0.01, default: 1.2, group: 'Form' },
    { key: 'h0', label: 'Handlauf Höhe Anfang', type: 'number', unit: 'cm', min: 0.3, max: 2.8, step: 0.01, default: 1.5, group: 'Form' },
    { key: 'h1', label: 'Handlauf Höhe Ende', type: 'number', unit: 'cm', min: 0.3, max: 2.8, step: 0.01, default: 2.2, group: 'Form' },
    { key: 's0', label: 'Stütze Anfang steht auf', type: 'number', unit: 'cm', min: 0, max: 2.5, step: 0.01, default: 0.77, group: 'Form' },
    { key: 's1', label: 'Stütze Ende steht auf', type: 'number', unit: 'cm', min: 0, max: 2.5, step: 0.01, default: 1.47, group: 'Form' },
    { key: 'fairy', label: 'Lichterkette drumgewickelt', type: 'boolean', default: false, group: 'Extra' },
    { key: 'hangingPlant', label: 'Hängepflanze', type: 'boolean', default: false, group: 'Extra' },
  ],
  build(p, b, ctx) {
    const r = 0.024, ceil = ctx?.ceiling ?? 3.02;
    const pipe = (a: V3, c: V3) => {
      const len = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
      if (!b.three) return;
      b.mesh(() => {
        const g = new THREE.CylinderGeometry(r, r, len, 20);
        const dir = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize();
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
        g.translate((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2);
        return g;
      }, 'galvanized', [0, 0, 0]);
    };
    const clamp = (q: V3) => { if (b.three) b.box([q[0] - 0.04, q[1] - 0.03, q[2] - 0.04], [q[0] + 0.04, q[1] + 0.03, q[2] + 0.04], 'galvanized', { collide: false, radius: 0.008 }); };
    const fairyAlong = (a: V3, c: V3) => {
      if (!b.three || !bool(p, 'fairy')) return;
      const pts: V3[] = [];
      const n = 70;
      for (let i = 0; i <= n; i++) {
        const t = i / n, ang = t * Math.PI * 2 * 9;
        pts.push([a[0] + (c[0] - a[0]) * t + Math.cos(ang) * (r + 0.008), a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t + Math.sin(ang) * (r + 0.008)]);
      }
      b.bulbs(pts, 0.0075, { id: 'fairy', colors: [0xffc271], pattern: 'twinkle', speed: 0.6 });
    };
    if (str(p, 'kind', 'pole') === 'pole') {
      const y0 = num(p, 'base');
      b.collider([-r, y0, -r], [r, ceil, r], 'Haltestange');
      pipe([0, y0, 0], [0, ceil, 0]);
      if (b.three) {
        b.box([-0.07, y0, -0.07], [0.07, y0 + 0.008, 0.07], 'galvanized', { collide: false });
        b.box([-0.07, ceil - 0.008, -0.07], [0.07, ceil, 0.07], 'galvanized', { collide: false });
      }
      fairyAlong([0, y0 + 0.1, 0], [0, ceil - 0.1, 0]);
      if (bool(p, 'hangingPlant') && b.three) {
        const y = Math.min(ceil - 0.35, y0 + 1.0);
        b.cylinder([0.12, y, 0], 0.08, 0.13, 'ceramic', { collide: false, rTop: 0.1 });
        b.box([0.03, y + 0.065, -0.01], [0.04, ceil - 0.05, 0.01], 'cableBlack', { collide: false });
        const R = rng(17);
        for (let k = 0; k < 16; k++) {
          const ang = R() * Math.PI * 2, rr = 0.05 + R() * 0.07, l = 0.2 + R() * 0.45;
          const x = 0.12 + Math.cos(ang) * rr, z = Math.sin(ang) * rr;
          b.box([x - 0.012, y - l, z - 0.012], [x + 0.012, y + 0.08, z + 0.012], k % 3 ? 'leaf' : 'leafDark', { collide: false });
        }
      }
    } else {
      const L = num(p, 'length'), h0 = num(p, 'h0'), h1 = num(p, 'h1'), s0 = num(p, 's0'), s1 = num(p, 's1');
      const A: V3 = [-L / 2, h0, 0], B: V3 = [L / 2, h1, 0];
      b.collider([-L / 2 - r, Math.min(s0, s1), -r], [L / 2 + r, Math.max(h0, h1) + r, r], 'Handlauf');
      pipe(A, B);
      pipe([-L / 2, s0, 0], A);
      pipe([L / 2, s1, 0], B);
      clamp(A); clamp(B);
      if (b.three) for (const [x, y] of [[-L / 2, s0], [L / 2, s1]] as [number, number][]) b.box([x - 0.06, y, -0.06], [x + 0.06, y + 0.008, 0.06], 'galvanized', { collide: false });
      fairyAlong(A, B);
    }
  },
};

/** Brett entlang einer Wandkontur – Punkte in cm relativ zum Objekt, z. B. „0,0; 23,0; 23,98; 10,98; 10,72; 0,72“ */
export const contourBoard: FurnitureDef = {
  type: 'contourBoard',
  label: 'Brett nach Wandkontur',
  category: 'Stauraum',
  description: 'Ablage, die exakt der Wand folgt (Versätze, Nischen) – z. B. am Kopfende des Hochbetts bündig bis an die Wand, damit nichts runterfällt.',
  defaultName: 'Ablage nach Wandkontur',
  wallGap: 0,
  params: [
    { key: 'points', label: 'Kontur (cm, x,z; …)', type: 'text', default: '0,0; 60,0; 60,30; 0,30', group: 'Form' },
    { key: 'height', label: 'Oberkante', type: 'number', unit: 'cm', min: 0.2, max: 2.8, step: 0.005, default: 2.12, group: 'Form' },
    { key: 'thickness', label: 'Stärke', type: 'number', unit: 'cm', min: 0.012, max: 0.06, step: 0.001, default: 0.027, group: 'Form' },
    { key: 'material', label: 'Material', type: 'select', default: 'oak', group: 'Material', options: [{ value: 'oak', label: 'Eiche' }, { value: 'beech', label: 'Buche wie das Bett' }, { value: 'plywood', label: 'Multiplex' }, { value: 'weatheredWood', label: 'Altholz' }, { value: 'spray_pink', label: 'Sprühlack pink' }, { value: 'spray_mint', label: 'Sprühlack mint' }] },
    { key: 'ledger', label: 'Wandleiste darunter', type: 'boolean', default: true, group: 'Material' },
    { key: 'decor', label: 'Deko & Leselicht', type: 'boolean', default: true, group: 'Material' },
    { key: 'lamp', label: 'Leselampe', type: 'boolean', default: true, group: 'Material' },
    { key: 'extraLevels', label: 'Weitere Bretter darunter (Höhen cm)', type: 'text', default: '', group: 'Regal', hint: 'z. B. „40, 80, 120, 160“ – macht daraus ein mehrstöckiges Regal' },
    { key: 'extraPoints', label: 'Kontur der unteren Bretter', type: 'text', default: '', group: 'Regal', hint: 'leer = wie oben; z. B. schmaler, um Säulen/Kopfbänder auszusparen' },
    { key: 'extraDecor', label: 'Deko unten', type: 'select', default: 'mannequins', group: 'Regal', options: [{ value: 'mannequins', label: 'Schaufensterpuppenköpfe + Deko' }, { value: 'deco', label: 'Deko' }, { value: 'none', label: 'Leer' }] },
    { key: 'decorTo', label: 'Deko bis (z, cm)', type: 'number', unit: 'cm', min: 0, max: 10, step: 0.01, default: 0, group: 'Material', hint: '0 = über die ganze Länge' },
  ],
  build(p, b) {
    const pts: V2[] = str(p, 'points', '').split(';').map((q) => q.split(',').map((v) => parseFloat(v) / 100)).filter((q) => q.length === 2 && q.every(Number.isFinite)) as V2[];
    if (pts.length < 3) return;
    const top = num(p, 'height'), t = num(p, 'thickness');
    const mat = str(p, 'material', 'oak');
    // Kollision: z-Streifen mit Scanline (auch für nicht-konvexe Konturen)
    const zs = pts.map((q) => q[1]);
    const z0 = Math.min(...zs), z1 = Math.max(...zs);
    // Streifen an den z-Werten der Konturpunkte teilen, damit sie der Kontur exakt folgen
    const brk = [...new Set(zs.map((z) => Math.round(z * 1e4) / 1e4))].sort((u, v) => u - v);
    const bands: [number, number][] = [];
    for (let i = 0; i + 1 < brk.length; i++) {
      const n = Math.max(1, Math.ceil((brk[i + 1] - brk[i]) / 0.1));
      for (let k = 0; k < n; k++) bands.push([brk[i] + ((brk[i + 1] - brk[i]) * k) / n, brk[i] + ((brk[i + 1] - brk[i]) * (k + 1)) / n]);
    }
    for (const [z, zb] of bands) {
      const step = zb - z;
      const zm = z + step / 2;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], c = pts[(i + 1) % pts.length];
        if ((a[1] - zm) * (c[1] - zm) < 0) xs.push(a[0] + ((zm - a[1]) / (c[1] - a[1])) * (c[0] - a[0]));
      }
      xs.sort((u, v) => u - v);
      for (let k = 0; k + 1 < xs.length; k += 2) b.collider([xs[k], top - t, z], [xs[k + 1], top, zb], 'Ablage');
    }
    // weitere Bretter darunter: gleiche Bauart, Kontur eigens an Bett und Wand angepasst
    const lv = str(p, 'extraLevels', '').split(/[,;\s]+/).map((v) => parseFloat(v) / 100).filter((v) => v > 0.05 && v < top - 0.15).sort((a, c) => a - c);
    if (lv.length) {
      const ep = (str(p, 'extraPoints', '').trim() ? str(p, 'extraPoints', '') : str(p, 'points', '')).split(';').map((q) => q.split(',').map((v) => parseFloat(v) / 100)).filter((q) => q.length === 2 && q.every(Number.isFinite)) as V2[];
      const ezs = ep.map((q) => q[1]);
      const ez0 = Math.min(...ezs), ez1 = Math.max(...ezs);
      const exs = ep.map((q) => q[0]);
      const exc = (Math.min(...exs) + Math.max(...exs)) / 2, ed = Math.max(...exs) - Math.min(...exs);
      const R = rng(57);
      [...lv, top].forEach((y, i, arr) => {
        if (i === arr.length - 1) return;
        const yt = y + t;
        stripColliders(b, ep, y, yt, 'Regal');
        if (!b.three) return;
        b.mesh(() => {
          const s2 = new THREE.Shape();
          ep.forEach((q, k) => (k ? s2.lineTo(q[0], -q[1]) : s2.moveTo(q[0], -q[1])));
          s2.closePath();
          return new THREE.ExtrudeGeometry(s2, { depth: t, bevelEnabled: false });
        }, mat, [0, y, 0], [-Math.PI / 2, 0, 0]);
        // Leiste an der Wand darunter
        b.box([Math.min(...exs), y - 0.04, ez0 + 0.02], [Math.min(...exs) + 0.025, y, ez1 - 0.02], 'beech', { collide: false });
        const clear = arr[i + 1] - yt - 0.03;
        const deco = str(p, 'extraDecor', 'mannequins');
        if (deco === 'none' || clear < 0.1) return;
        if (deco === 'mannequins' && clear > 0.26) {
          const nHeads = Math.max(1, Math.floor((ez1 - ez0) / 0.45));
          for (let k = 0; k < nHeads; k++) {
            const hz = ez0 + 0.16 + k * ((ez1 - ez0 - 0.32) / Math.max(1, nHeads - 1));
            if (hz > ez1 - 0.1) continue;
            mannequinHead(b, exc, yt, hz, (i + k) % 2 ? 'mannequinBlack' : 'mannequinWhite', Math.PI / 2 + (R() - 0.5) * 0.8);
          }
          decoRow(b, 'z', ez0 + 0.3, ez1 - 0.05, exc, Math.min(0.16, ed - 0.03), yt, Math.min(clear, 0.25), R);
        } else decoRow(b, 'z', ez0 + 0.03, ez1 - 0.03, exc, Math.min(0.16, ed - 0.03), yt, clear, R);
      });
    }
    if (!b.three) return;
    b.mesh(() => {
      const s = new THREE.Shape();
      pts.forEach((q, i) => (i ? s.lineTo(q[0], -q[1]) : s.moveTo(q[0], -q[1])));
      s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
    }, mat, [0, top - t, 0], [-Math.PI / 2, 0, 0]);
    if (bool(p, 'ledger')) {
      // Leiste entlang der längsten Kante (Wand) unter dem Brett
      let best = 0, bi = 0;
      for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length]; const l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > best) { best = l; bi = i; } }
      const a = pts[bi], c = pts[(bi + 1) % pts.length];
      b.beam([a[0], top - t - 0.03, a[1]], [c[0], top - t - 0.03, c[1]], 0.03, 0.05, 'beech', { collide: false });
    }
    if (bool(p, 'decor')) {
      // Deko entlang der Mitte der längsten Ausdehnung in z
      const xs = pts.map((q) => q[0]);
      const xc = (Math.min(...xs) + Math.max(...xs)) / 2, d = Math.min(0.18, Math.max(...xs) - Math.min(...xs) - 0.03);
      const zEnd = num(p, 'decorTo') > 0 ? Math.min(z1, num(p, 'decorTo')) : z1;
      decoRow(b, 'z', z0 + 0.22, zEnd - 0.03, xc, d, top, 0.28, rng(31));
      if (bool(p, 'lamp')) b.cylinder([xc, top + 0.2, z0 + 0.12], 0.06, 0.12, 'lampShade', { collide: false, rTop: 0.04, glow: 'reading' });
    }
  },
  lights(p) {
    if (!bool(p, 'decor') || !bool(p, 'lamp')) return [];
    const pts = str(p, 'points', '').split(';').map((q) => q.split(',').map((v) => parseFloat(v) / 100));
    const xs = pts.map((q) => q[0]).filter(Number.isFinite), zs = pts.map((q) => q[1]).filter(Number.isFinite);
    const xc = (Math.min(...xs) + Math.max(...xs)) / 2;
    return [{ pos: [xc, num(p, 'height') + 0.22, Math.min(...zs) + 0.12], color: 0xffc58a, intensity: 1.2, distance: 3, group: 'lamp', glow: 'reading' }];
  },
};

/** Kollision einer (auch nicht-konvexen) Kontur als z-Streifen, an den Konturpunkten geteilt */
function stripColliders(b: { collider: (a: V3, c: V3, t: string) => void }, pts: V2[], y0: number, y1: number, tag: string) {
  const zs = [...new Set(pts.map((q) => Math.round(q[1] * 1e4) / 1e4))].sort((u, v) => u - v);
  for (let i = 0; i + 1 < zs.length; i++) {
    const n = Math.max(1, Math.ceil((zs[i + 1] - zs[i]) / 0.1));
    for (let k = 0; k < n; k++) {
      const z = zs[i] + ((zs[i + 1] - zs[i]) * k) / n, zb = zs[i] + ((zs[i + 1] - zs[i]) * (k + 1)) / n, zm = (z + zb) / 2;
      const xs: number[] = [];
      for (let j = 0; j < pts.length; j++) {
        const a = pts[j], c = pts[(j + 1) % pts.length];
        if ((a[1] - zm) * (c[1] - zm) < 0) xs.push(a[0] + ((zm - a[1]) / (c[1] - a[1])) * (c[0] - a[0]));
      }
      xs.sort((u, v) => u - v);
      for (let m = 0; m + 1 < xs.length; m += 2) b.collider([xs[m], y0, z], [xs[m + 1], y1, zb], tag);
    }
  }
}
