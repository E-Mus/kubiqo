/**
 * Gemeinsame Bausteine für Möbel, die mit ihrer Größe mitwachsen:
 * - `autoCount` leitet Fächer, Türen oder Fronten aus Länge und Modulmaß ab,
 * - `fillCompartment` füllt ein Fach mit Inhalt (Bücher, Ordner, Boxen, Deko).
 * Teile mit festem Maß (Griffe, Füße, Bücher) bleiben gleich groß, nur ihre Anzahl ändert sich.
 */
import type { Params } from '../core/types';
import type { PartBuilder } from './builder';
import { bool, num } from './types';

export type FillKind = 'none' | 'books' | 'mixed' | 'boxes' | 'folders' | 'deco' | 'cans';

export const FILL_OPTIONS: { value: FillKind; label: string }[] = [
  { value: 'books', label: 'Bücher' },
  { value: 'mixed', label: 'Gemischt (Bücher, Boxen, Deko)' },
  { value: 'folders', label: 'Ordner' },
  { value: 'boxes', label: 'Aufbewahrungsboxen' },
  { value: 'deco', label: 'Deko' },
  { value: 'cans', label: 'Sprühdosen' },
  { value: 'none', label: 'Leer' },
];

/** Anzahl der Module für eine Länge, gerundet auf das nächste ganze Modul */
export function autoCount(span: number, module: number, min = 1, max = 99) {
  return Math.max(min, Math.min(max, Math.round(span / Math.max(0.05, module))));
}

/** Anzahl aus Automatik (Modulmaß) oder fester Zahl */
export function countFrom(p: Params, autoKey: string, countKey: string, span: number, module: number, min: number, max: number) {
  return bool(p, autoKey, true) ? autoCount(span, module, min, max) : Math.max(min, Math.min(max, Math.round(num(p, countKey, min))));
}

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const BOOKS = ['book_a', 'book_b', 'book_c', 'book_d', 'book_e'];
const BOXES = ['fabric_charcoal', 'fabric_fleece', 'fabric_sage', 'linen_sand', 'fabric_rust'];
const FOLDERS = ['blackLacquer', 'whiteLacquer', 'fabric_charcoal', 'sageLacquer'];
const SPRAYS = ['pink', 'yellow', 'mint', 'orange', 'blue', 'purple', 'red', 'black', 'green', 'white'].map((c) => `spray_${c}`);
function pickSpray(R: () => number) { return SPRAYS[Math.floor(R() * SPRAYS.length)]; }

/**
 * Füllt ein Fach. Lokale Koordinaten: x0..x1 Breite, y0 Fachboden, h lichte Höhe,
 * zFront Vorderkante (Inhalt steht dahinter), depth nutzbare Tiefe.
 */
export function fillCompartment(b: PartBuilder, kind: FillKind, x0: number, x1: number, y0: number, h: number, zFront: number, depth: number, R: () => number) {
  if (!b.three || kind === 'none' || h < 0.08 || x1 - x0 < 0.08) return;
  const box = (a: [number, number, number], e: [number, number, number], m: string, radius = 0) => b.box(a, e, m, { collide: false, radius });
  const pick = (list: string[]) => list[Math.floor(R() * list.length)];
  const k: FillKind = kind === 'mixed' ? (['books', 'books', 'boxes', 'deco', 'folders'] as FillKind[])[Math.floor(R() * 5)] : kind;
  const zb = zFront - 0.015;
  switch (k) {
    case 'books': {
      let x = x0 + 0.01 + R() * 0.03;
      while (x < x1 - 0.03) {
        if (R() < 0.08) { x += 0.05 + R() * 0.08; continue; }
        const w = 0.018 + R() * 0.028, bh = Math.min(h - 0.025, 0.17 + R() * 0.12), d = Math.min(depth - 0.03, 0.15 + R() * 0.08);
        if (x + w > x1 - 0.005) break;
        box([x, y0, zb - d], [x + w, y0 + bh, zb], pick(BOOKS));
        x += w + 0.002;
      }
      // liegender Stapel, wenn rechts Platz bleibt
      if (x < x1 - 0.2 && h > 0.12) {
        for (let i = 0; i < 3; i++) box([x1 - 0.2, y0 + i * 0.03, zb - 0.2], [x1 - 0.02, y0 + i * 0.03 + 0.028, zb - 0.01], pick(BOOKS));
      }
      break;
    }
    case 'folders': {
      const fh = Math.min(h - 0.02, 0.32), d = Math.min(depth - 0.02, 0.285);
      if (fh < 0.2) { fillCompartment(b, 'books', x0, x1, y0, h, zFront, depth, R); return; }
      const col = pick(FOLDERS);
      for (let x = x0 + 0.01; x + 0.075 < x1 - 0.005; x += 0.078) {
        box([x, y0, zb - d], [x + 0.075, y0 + fh, zb], R() < 0.15 ? pick(FOLDERS) : col, 0.004);
        box([x + 0.02, y0 + fh * 0.62, zb], [x + 0.055, y0 + fh * 0.66, zb + 0.002], 'whiteLacquer');
      }
      break;
    }
    case 'boxes': {
      const bh = Math.min(h - 0.03, 0.3), d = Math.min(depth - 0.02, 0.33);
      const n = Math.max(1, Math.floor((x1 - x0) / 0.3));
      const bw = (x1 - x0 - 0.01 * (n + 1)) / n;
      const mat = pick(BOXES);
      for (let i = 0; i < n; i++) {
        const xa = x0 + 0.01 + i * (bw + 0.01);
        box([xa, y0, zb - d], [xa + bw, y0 + bh, zb], mat, 0.01);
        box([xa + bw * 0.35, y0 + bh * 0.72, zb], [xa + bw * 0.65, y0 + bh * 0.8, zb + 0.004], 'blackMetal');
      }
      break;
    }
    case 'cans': {
      // Sprühdosen Ø 6,6 cm: Anzahl folgt der Fachbreite, bei genug Tiefe zwei Reihen
      const r = 0.033, gap = 0.006, ch = Math.min(h - 0.015, 0.2);
      if (ch < 0.1) { fillCompartment(b, 'deco', x0, x1, y0, h, zFront, depth, R); return; }
      const n = autoCount(x1 - x0 - gap, 2 * r + gap, 1, 99);
      const pitch = (x1 - x0) / n;
      const rows = depth >= 4 * r + 0.03 ? 2 : 1;
      for (let row = 0; row < rows; row++) {
        const zc = zb - r - 0.005 - row * (2 * r + 0.01);
        for (let i = 0; i < n; i++) {
          if (row > 0 && R() < 0.25) continue;
          const cx = x0 + pitch * (i + 0.5);
          const body = ch * (0.78 + R() * 0.06);
          b.cylinder([cx, y0 + body / 2, zc], r, body, pickSpray(R), { collide: false, seg: 14 });
          b.cylinder([cx, y0 + body + 0.012, zc], r * 0.92, 0.024, R() < 0.5 ? 'blackPlastic' : pickSpray(R), { collide: false, seg: 12, rTop: r * 0.6 });
        }
      }
      break;
    }
    case 'deco': {
      const cx = x0 + (x1 - x0) * (0.3 + R() * 0.4), zc = zb - Math.min(depth, 0.3) / 2;
      const vh = Math.min(h - 0.04, 0.16 + R() * 0.1);
      if (R() < 0.5) {
        b.cylinder([cx, y0 + vh / 2, zc], 0.05, vh, 'ceramic', { collide: false, rTop: 0.035 });
      } else {
        b.cylinder([cx, y0 + 0.05, zc], 0.06, 0.1, 'ceramic', { collide: false, rTop: 0.07 });
        if (h > 0.22) b.cylinder([cx, y0 + 0.1 + Math.min(0.08, (h - 0.15) / 2), zc], 0.09, Math.min(0.16, h - 0.14), R() < 0.5 ? 'leaf' : 'leafDark', { collide: false, rTop: 0.04 });
      }
      // Bilderrahmen an die Rückwand gelehnt
      if (x1 - x0 > 0.35 && h > 0.25) {
        const fx = cx > (x0 + x1) / 2 ? x0 + 0.04 : x1 - 0.26;
        box([fx, y0, zb - depth + 0.02], [fx + 0.22, y0 + Math.min(h - 0.03, 0.28), zb - depth + 0.035], 'blackLacquer');
      }
      break;
    }
  }
}

/** Ältere Bücher-Schalter in die neue Füllung übernehmen */
export function fillFromLegacy(p: Params): FillKind {
  return p.books === false ? 'none' : 'books';
}
