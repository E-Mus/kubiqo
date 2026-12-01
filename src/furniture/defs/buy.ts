/**
 * Günstige Kaufmöbel für die „wenig Eigenbau“-Varianten – lassen sich in der
 * nächsten Wohnung wieder aufstellen. Maße nach Herstellerangaben (Stand 11/2026).
 */
import type { PartBuilder } from '../builder';
import type { FurnitureDef } from '../types';
import { bool, num, str } from '../types';
import { decoRow } from './deco';

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const GARMENTS = ['fabric_charcoal', 'linen_sand', 'fabric_rust', 'linen_white', 'fabric_sage', 'armyGreen', 'linen_grey', 'curtain_black', 'fabric_teddy', 'linen_rust'];

/** Kleidung an einer Stange entlang x */
export function hangClothes(b: PartBuilder, u0: number, u1: number, railY: number, zc: number, minY: number, R: () => number, depth = 0.42) {
  if (!b.three) return;
  let u = u0 + 0.05;
  while (u < u1 - 0.05) {
    const th = 0.025 + R() * 0.04;
    const len = Math.max(0.3, Math.min(railY - 0.08 - minY, 0.55 + R() * 0.6));
    b.box([u - 0.004, railY - 0.06, zc - 0.002], [u + 0.004, railY + 0.02, zc + 0.002], 'blackMetal', { collide: false });
    b.box([u - th / 2, railY - 0.06 - len, zc - depth / 2], [u + th / 2, railY - 0.05, zc + depth / 2], GARMENTS[Math.floor(R() * GARMENTS.length)], { collide: false, radius: 0.01, segments: 2 });
    u += th + 0.012 + R() * 0.03;
  }
}

/** IKEA MULIG Kleiderständer 99 × 46 × 152 cm (ca. 10 €) */
export const clothesRack: FurnitureDef = {
  type: 'clothesRack',
  label: 'Kleiderständer (MULIG-Art)',
  category: 'Stauraum',
  description: 'Offener Kleiderständer aus Stahlrohr mit Ablage unten – z. B. IKEA MULIG 99 × 46 × 152 cm (ca. 10 €, max. 20 kg). Passt unter das Hochbett.',
  defaultName: 'Kleiderständer',
  wallGap: 0.02,
  variants: [
    { group: 'Modell', label: 'MULIG 99 × 46 × 152', params: { width: 0.99, depth: 0.46, height: 1.52 } },
    { group: 'Modell', label: 'Rollständer 150 × 50 × 170', description: 'Baumarkt-Garderobenständer auf Rollen', params: { width: 1.5, depth: 0.5, height: 1.7 } },
  ],
  params: [
    { key: 'width', label: 'Breite', type: 'number', unit: 'cm', min: 0.6, max: 1.8, step: 0.01, default: 0.99, group: 'Maße' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.35, max: 0.6, step: 0.01, default: 0.46, group: 'Maße' },
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 1.2, max: 1.9, step: 0.01, default: 1.52, group: 'Maße' },
    { key: 'color', label: 'Farbe', type: 'select', default: 'whiteMetal', group: 'Material', options: [{ value: 'whiteMetal', label: 'Weiß' }, { value: 'blackMetal', label: 'Schwarz' }, { value: 'galvanized', label: 'Verzinkt' }] },
    { key: 'fill', label: 'Kleidung & Schuhe', type: 'boolean', default: true, group: 'Material' },
  ],
  build(p, b) {
    const W = num(p, 'width'), D = num(p, 'depth'), H = num(p, 'height');
    const mat = str(p, 'color', 'whiteMetal');
    const hw = W / 2, hd = D / 2, r = 0.012;
    b.collider([-hw, 0, -hd], [hw, H, hd], 'Kleiderständer');
    for (const sx of [-1, 1]) {
      const x = sx * (hw - r);
      b.cylinder([x, H / 2, 0], r, H, mat, { collide: false, seg: 12 });
      b.cylinder([x, 0.015, 0], r, D, mat, { axis: 'z', collide: false, seg: 12 });
    }
    b.cylinder([0, H - r, 0], r, W, mat, { axis: 'x', collide: false, seg: 12 });
    // Ablage unten aus Stäben
    for (let z = -hd + 0.06; z <= hd - 0.06; z += 0.08) b.cylinder([0, 0.2, z], 0.006, W - 0.04, mat, { axis: 'x', collide: false, seg: 8 });
    if (bool(p, 'fill')) {
      const R = rng(Math.round(W * 100));
      hangClothes(b, -hw + 0.03, hw - 0.03, H - r, 0, 0.3, R, Math.min(0.42, D));
      if (b.three) for (let x = -hw + 0.08; x < hw - 0.2; x += 0.26 + R() * 0.08) {
        b.box([x, 0.21, -0.12], [x + 0.11, 0.3, 0.14], R() < 0.5 ? 'rubberBlack' : 'fabric_rust', { collide: false, radius: 0.03, segments: 3 });
        b.box([x + 0.12, 0.21, -0.12], [x + 0.23, 0.3, 0.14], R() < 0.5 ? 'rubberBlack' : 'fabric_rust', { collide: false, radius: 0.03, segments: 3 });
      }
    }
  },
  accessPoints(p) {
    return [{ label: 'Kleiderständer', pos: [0, num(p, 'depth') / 2 + 0.45] }];
  },
};

/** Verzinktes Schwerlast-Steckregal aus dem Baumarkt, z. B. 90 × 45 × 180 cm, 5 Böden (ca. 45–65 €) */
export const heavyShelf: FurnitureDef = {
  type: 'heavyShelf',
  label: 'Schwerlastregal (Baumarkt)',
  category: 'Stauraum',
  description: 'Verzinktes Steckregal mit MDF-Böden, z. B. 90 × 45 × 180 cm, 175–280 kg pro Boden (ca. 45–65 €). Werkzeuglos, wieder zerlegbar – passt in jede Wohnung.',
  defaultName: 'Schwerlastregal',
  wallGap: 0.01,
  variants: [
    { group: 'Größe', label: '90 × 45 × 180', params: { width: 0.9, depth: 0.45, height: 1.8, levels: 5 } },
    { group: 'Größe', label: '90 × 40 × 180', params: { width: 0.9, depth: 0.4, height: 1.8, levels: 5 } },
    { group: 'Größe', label: '120 × 50 × 200', params: { width: 1.2, depth: 0.5, height: 2.0, levels: 5 } },
    { group: 'Größe', label: '75 × 30 × 150', params: { width: 0.75, depth: 0.3, height: 1.5, levels: 4 } },
    { group: 'Inhalt', label: 'Kisten', params: { fill: 'crates' } },
    { group: 'Inhalt', label: 'Deko', params: { fill: 'deco' } },
    { group: 'Inhalt', label: 'Gemischt', params: { fill: 'mixed' } },
    { group: 'Inhalt', label: 'Technik', params: { fill: 'tech' } },
    { group: 'Größe', label: '45 × 45 × 160 (Technik am Tisch)', params: { width: 0.45, depth: 0.45, height: 1.6, levels: 4 } },
    { group: 'Größe', label: '160 × 22 × 74 (flach hinter dem Tisch)', params: { width: 1.6, depth: 0.22, height: 0.74, levels: 2 } },
  ],
  params: [
    { key: 'width', label: 'Breite', type: 'number', unit: 'cm', min: 0.4, max: 1.8, step: 0.01, default: 0.9, group: 'Maße' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.15, max: 0.6, step: 0.01, default: 0.45, group: 'Maße' },
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 0.4, max: 2.2, step: 0.01, default: 1.8, group: 'Maße' },
    { key: 'levels', label: 'Böden', type: 'number', unit: '', min: 2, max: 7, step: 1, default: 5, group: 'Maße' },
    { key: 'fill', label: 'Inhalt', type: 'select', default: 'mixed', group: 'Inhalt', options: [{ value: 'none', label: 'Leer' }, { value: 'crates', label: 'Obst- & Bierkisten' }, { value: 'deco', label: 'Deko' }, { value: 'mixed', label: 'Gemischt' }, { value: 'tech', label: 'Technik (PC, Router, Drucker, Kabel)' }] },
  ],
  build(p, b) {
    const W = num(p, 'width'), D = num(p, 'depth'), H = num(p, 'height');
    const n = Math.max(2, Math.round(num(p, 'levels')));
    const hw = W / 2, hd = D / 2, a = 0.035;
    b.collider([-hw, 0, -hd], [hw, H, hd], 'Regal');
    // Winkelpfosten
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x0 = sx < 0 ? -hw : hw - a, z0 = sz < 0 ? -hd : hd - a;
      b.box([x0, 0, z0], [x0 + a, H, z0 + a], 'galvanized', { collide: false, grain: 'y' });
    }
    const R = rng(Math.round(W * 1000 + H * 10));
    const fill = str(p, 'fill', 'mixed');
    const gapH = (H - 0.06) / (n - 1);
    for (let i = 0; i < n; i++) {
      const y = 0.06 + i * gapH - (i === n - 1 ? 0.03 : 0);
      // Traverse + MDF-Boden
      for (const sz of [-1, 1]) b.box([-hw + a, y - 0.04, sz < 0 ? -hd : hd - 0.02], [hw - a, y, sz < 0 ? -hd + 0.02 : hd], 'galvanized', { collide: false, grain: 'x' });
      b.box([-hw + 0.01, y, -hd + 0.01], [hw - 0.01, y + 0.012, hd - 0.01], 'plywood', { collide: false, grain: 'x' });
      if (i === n - 1 || !b.three) continue;
      const clear = gapH - 0.06;
      const kind = fill === 'mixed' ? (i % 2 === 0 ? 'crates' : 'deco') : fill;
      if (kind === 'crates') {
        let x = -hw + 0.03;
        while (x < hw - 0.3) {
          const cw = R() < 0.5 ? 0.4 : 0.3, ch = Math.min(clear, R() < 0.5 ? 0.27 : 0.3);
          if (x + cw > hw - 0.02) break;
          b.box([x, y + 0.012, -hd + 0.04], [x + cw, y + 0.012 + ch, hd - 0.04], R() < 0.4 ? 'crateWood' : `crate_${['red', 'green', 'yellow', 'blue', 'black'][Math.floor(R() * 5)]}`, { collide: false, radius: 0.004 });
          x += cw + 0.02;
        }
      } else if (kind === 'deco') decoRow(b, 'x', -hw + 0.02, hw - 0.02, 0, D - 0.04, y + 0.012, clear, R);
      else if (kind === 'tech') techLevel(b, i, -hw + 0.02, hw - 0.02, hd, y + 0.012, clear, R);
    }
    // Technik: auf der Oberseite Lautsprecher, Ladeschale, Pflanze
    if (b.three && fill === 'tech') {
      const yt = 0.06 + (n - 1) * gapH - 0.03 + 0.012;
      const sd = Math.min(D - 0.04, 0.16);
      for (const sx of [-1, 1]) {
        const x = sx * (hw - 0.12);
        b.box([x - 0.06, yt, -sd / 2], [x + 0.06, yt + 0.18, sd / 2], 'blackLacquer', { collide: false, radius: 0.008 });
        b.cylinder([x, yt + 0.11, sd / 2 + 0.001], 0.035, 0.004, 'rubberBlack', { collide: false, axis: 'z' });
      }
      if (W > 1) {
        b.cylinder([0.25, yt + 0.05, 0], 0.05, 0.1, 'ceramic', { collide: false, rTop: 0.06 });
        b.cylinder([0.25, yt + 0.16, 0], 0.08, 0.12, 'leaf', { collide: false, rTop: 0.03 });
        b.box([-0.2, yt, -0.05], [-0.08, yt + 0.015, 0.05], 'blackMetal', { collide: false, radius: 0.004 });
      }
    }
  },
};

/** Technik-Bestückung je Ebene: PC unten, Router/Drucker, Lautsprecher & Kabel, oben Kisten */
function techLevel(b: PartBuilder, i: number, x0: number, x1: number, hd: number, y: number, clear: number, R: () => number) {
  const box = (a: [number, number, number], e: [number, number, number], m: string, o: { radius?: number; glow?: string } = {}) => b.box(a, e, m, { collide: false, ...o });
  if (i === 0) {
    const shallow = 2 * hd < 0.3;
    const h = Math.min(clear - 0.02, 0.45);
    const px = x0 + 0.02;
    if (shallow) {
      // flaches Regal: Tower längs gedreht (42 cm entlang, 21 cm tief), Glasseite zum Raum
      const w = 0.42, d = Math.min(2 * hd - 0.02, 0.21);
      box([px, y, -d / 2], [px + w, y + h, d / 2], 'pcCase', { radius: 0.004 });
      box([px + 0.03, y + 0.03, d / 2 - 0.002], [px + w - 0.03, y + h - 0.03, d / 2 + 0.002], 'pcGlass');
      box([px + 0.08, y + h * 0.3, d / 2 - 0.04], [px + w - 0.1, y + h * 0.7, d / 2 - 0.01], 'ledDiffuser', { glow: 'pcRgb' });
      let x = px + w + 0.05;
      if (x + 0.3 < x1) { box([x, y, -0.06], [x + 0.3, y + 0.04, 0.0], 'whiteLacquer', { radius: 0.006 }); x += 0.34; }
      if (x + 0.36 < x1) { box([x, y, -d / 2], [x + 0.36, y + Math.min(clear - 0.05, 0.18), d / 2], 'whiteLacquer', { radius: 0.01 }); x += 0.4; }
      if (x + 0.2 < x1) { box([x, y, -d / 2], [x + 0.2, y + 0.04, d / 2 - 0.02], 'blackLacquer', { radius: 0.004 }); for (let k = 0; k < 4; k++) box([x + 0.03 + k * 0.03, y + 0.04, d / 2 - 0.02], [x + 0.04 + k * 0.03, y + 0.046, d / 2 - 0.018], 'ledWhite'); x += 0.24; }
      if (x + 0.25 < x1) box([x, y, -d / 2], [Math.min(x1 - 0.01, x + 0.3), y + Math.min(clear - 0.05, 0.25), d / 2], R() < 0.5 ? 'crate_yellow' : 'fabric_charcoal', { radius: 0.006 });
    } else {
      // PC-Tower mit Glasseite + Steckdosenleiste
      const w = 0.21, d = Math.min(2 * hd - 0.04, 0.42);
      box([px, y, -d / 2], [px + w, y + h, d / 2], 'pcCase', { radius: 0.004 });
      box([px + w - 0.004, y + 0.03, -d / 2 + 0.03], [px + w + 0.001, y + h - 0.03, d / 2 - 0.03], 'pcGlass');
      box([px + w * 0.3, y + h * 0.3, -d / 2 + 0.05], [px + w * 0.9, y + h * 0.7, d / 2 - 0.08], 'ledDiffuser', { glow: 'pcRgb' });
      box([px + w + 0.03, y, -0.03], [Math.min(x1, px + w + 0.33), y + 0.04, 0.03], 'whiteLacquer', { radius: 0.006 });
    }
  } else if (i === 1) {
    // Router, NAS/Festplatte, kleiner Drucker
    box([x0 + 0.02, y, -0.08], [x0 + 0.2, y + 0.04, 0.08], 'whiteLacquer', { radius: 0.01 });
    for (let k = 0; k < 4; k++) box([x0 + 0.04 + k * 0.03, y + 0.04, 0.081], [x0 + 0.05 + k * 0.03, y + 0.046, 0.083], 'ledWhite');
    box([x0 + 0.03, y + 0.045, -0.06], [x0 + 0.05, y + 0.2, -0.05], 'blackLacquer');
    if (x1 - x0 > 0.35) box([x0 + 0.24, y, -0.1], [Math.min(x1 - 0.01, x0 + 0.42), y + Math.min(clear - 0.05, 0.2), 0.14], 'whiteLacquer', { radius: 0.01 });
  } else if (i === 2) {
    // Lautsprecher, Kopfhörer, Kabelbox
    box([x0 + 0.02, y, -0.09], [x0 + 0.13, y + Math.min(clear - 0.03, 0.2), 0.08], 'blackLacquer', { radius: 0.008 });
    b.cylinder([x0 + 0.075, y + 0.13, 0.081], 0.035, 0.004, 'rubberBlack', { collide: false, axis: 'z' });
    box([x0 + 0.16, y, -0.12], [Math.min(x1 - 0.01, x0 + 0.38), y + 0.12, 0.12], R() < 0.5 ? 'crate_yellow' : 'crateWood', { radius: 0.006 });
    for (let k = 0; k < 5; k++) b.beam([x0 + 0.18 + k * 0.035, y + 0.12, 0.05], [x0 + 0.17 + k * 0.035, y + 0.2, 0.11], 0.01, 0.01, k % 2 ? 'cableBlack' : 'cableOrange', { collide: false });
  } else {
    box([x0 + 0.02, y, -0.15], [Math.min(x1 - 0.01, x0 + 0.38), y + Math.min(clear - 0.03, 0.28), 0.15], 'fabric_charcoal', { radius: 0.01 });
  }
}
