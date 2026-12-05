import type { V2 } from '../../core/types';
import type { PartBuilder } from '../builder';
import type { ClearZone, FurnitureDef } from '../types';
import { bool, num, storageLiters, str } from '../types';
import { decoRow } from './deco';
import { autoCount, countFrom, fillCompartment, FILL_OPTIONS, type FillKind } from '../fill';
import type { Params } from '../../core/types';

const CASE_MATS = [
  { value: 'oak', label: 'Eiche' },
  { value: 'walnut', label: 'Nussbaum' },
  { value: 'whiteLacquer', label: 'Weiß matt' },
  { value: 'blackLacquer', label: 'Schwarz matt' },
  { value: 'sageLacquer', label: 'Salbei matt' },
];

/** Einfacher deterministischer Zufall für Buchrücken etc. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function kallaxSize(p: Record<string, unknown>) {
  const cols = Math.round(num(p as never, 'cols', 3)), rows = Math.round(num(p as never, 'rows', 1));
  const cell = num(p as never, 'cell', 0.335), outer = num(p as never, 'board', 0.039), inner = 0.016;
  return { cols, rows, cell, outer, inner, W: cols * cell + (cols - 1) * inner + 2 * outer, H: rows * cell + (rows - 1) * inner + 2 * outer };
}

const KALLAX_COLORS = [
  { value: 'whiteLacquer', label: 'Weiß' }, { value: 'blackLacquer', label: 'Schwarzbraun' }, { value: 'oak', label: 'Eiche-Optik' },
  { value: 'spray_pink', label: 'Sprühlack pink' }, { value: 'spray_yellow', label: 'Sprühlack gelb' }, { value: 'spray_mint', label: 'Sprühlack mint' },
  { value: 'spray_orange', label: 'Sprühlack orange' }, { value: 'spray_blue', label: 'Sprühlack blau' }, { value: 'spray_purple', label: 'Sprühlack lila' },
  { value: 'spray_red', label: 'Sprühlack rot' }, { value: 'spray_green', label: 'Sprühlack grün' }, { value: 'spray_black', label: 'Sprühlack schwarz' },
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ value: `graffiti_${i}`, label: `Graffiti & Sticker ${i}` })),
];

export const kallax: FurnitureDef = {
  type: 'kallax',
  label: 'Regal KALLAX',
  category: 'Bestand',
  owned: true,
  description: 'KALLAX-Raster (33 × 33 cm Fächer, 39 cm tief) in beliebiger Größe, mit Füllung, Sprühlack-Farben und optionalem Trittbrett (für die Treppe).',
  defaultName: 'Regal unter dem Tisch',
  wallGap: 0.0,
  placement: { zone: 'wall', backToWall: true, avoid: ['radiator'], priority: 65 },
  storage(p) {
    const { cols, rows, cell } = kallaxSize(p);
    return { kind: 'shelf', liters: storageLiters(cols * cell, num(p, 'depth'), rows * cell) };
  },
  variants: [
    { group: 'Größe', label: '1 × 3 liegend', params: { cols: 3, rows: 1 } },
    { group: 'Größe', label: '1 × 4 (42 × 147)', description: 'IKEA KALLAX 42 × 39 × 147 cm, ca. 55 €', params: { cols: 1, rows: 4 } },
    { group: 'Größe', label: '2 × 2 (77 × 77)', description: 'ca. 40–65 €', params: { cols: 2, rows: 2 } },
    { group: 'Größe', label: '2 × 4 (77 × 147)', description: 'IKEA KALLAX 77 × 39 × 147 cm, ca. 60–85 €', params: { cols: 2, rows: 4 } },
    { group: 'Größe', label: '4 × 4 (147 × 147)', params: { cols: 4, rows: 4 } },
    { group: 'Füllung', label: 'Voll gemischt', description: 'Boxen, Bücher, Platten, Pflanzen, Deko, Türen', params: { fill: 'full' } },
    { group: 'Füllung', label: 'Bücher', params: { fill: 'books' } },
    { group: 'Füllung', label: 'Boxen', params: { fill: 'boxes' } },
    { group: 'Füllung', label: 'Deko', params: { fill: 'deco' } },
    { group: 'Füllung', label: 'Leer', params: { fill: 'none' } },
    { group: 'Farbe', label: 'Weiß', params: { color: 'whiteLacquer', innerColor: 'same' } },
    { group: 'Farbe', label: 'Pink/Gelb', params: { color: 'spray_pink', innerColor: 'spray_yellow' } },
    { group: 'Farbe', label: 'Mint/Lila', params: { color: 'spray_mint', innerColor: 'spray_purple' } },
    { group: 'Farbe', label: 'Orange/Blau', params: { color: 'spray_orange', innerColor: 'spray_blue' } },
    { group: 'Farbe', label: 'Schwarz/Rot', params: { color: 'spray_black', innerColor: 'spray_red' } },
    { group: 'Farbe', label: 'Graffiti & Sticker', params: { color: 'graffiti_1', innerColor: 'graffiti_6' } },
  ],
  params: [
    { key: 'cols', label: 'Fächer horizontal', type: 'number', unit: '', min: 1, max: 5, step: 1, default: 3, group: 'Raster' },
    { key: 'rows', label: 'Fächer vertikal', type: 'number', unit: '', min: 1, max: 5, step: 1, default: 1, group: 'Raster' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.3, max: 0.45, step: 0.01, default: 0.39, group: 'Maße' },
    { key: 'cell', label: 'Fachmaß (innen)', type: 'number', unit: 'cm', min: 0.25, max: 0.42, step: 0.005, default: 0.335, group: 'Maße', hint: 'KALLAX: 33,5 cm. Für Regale anderer Hersteller anpassen.' },
    { key: 'board', label: 'Außenwangen', type: 'number', unit: 'cm', min: 0.012, max: 0.05, step: 0.001, default: 0.039, group: 'Maße', hint: 'KALLAX: 3,9 cm' },
    { key: 'color', label: 'Farbe außen', type: 'select', default: 'whiteLacquer', group: 'Material', options: KALLAX_COLORS },
    { key: 'innerColor', label: 'Farbe innen (Böden & Wände)', type: 'select', default: 'same', group: 'Material', options: [{ value: 'same', label: 'Wie außen' }, ...KALLAX_COLORS] },
    { key: 'boxes', label: 'Stoffboxen (alt)', type: 'boolean', default: true, group: 'Material', hint: 'Nur wenn „Füllung“ auf Automatisch steht' },
    { key: 'fill', label: 'Füllung', type: 'select', default: 'auto', group: 'Füllung', options: [{ value: 'auto', label: 'Automatisch (Boxen ja/nein)' }, { value: 'full', label: 'Voll gemischt' }, { value: 'books', label: 'Bücher & Platten' }, { value: 'boxes', label: 'Boxen & Einsätze' }, { value: 'deco', label: 'Deko & Pflanzen' }, { value: 'none', label: 'Leer' }] },
    { key: 'seed', label: 'Zufall', type: 'number', unit: '', min: 1, max: 999, step: 1, default: 1, group: 'Füllung' },
    { key: 'handle', label: 'Griff an der Seite', type: 'select', default: 'none', group: 'Treppe', options: [{ value: 'none', label: 'Kein Griff' }, { value: 'left', label: 'Links' }, { value: 'right', label: 'Rechts' }], hint: 'Senkrechter Haltegriff an der Seitenfläche, z. B. zum Einsteigen ins Bett' },
    { key: 'tread', label: 'Trittbrett oben (Treppe)', type: 'boolean', default: false, group: 'Treppe', hint: '21 mm Brett mit Antirutsch – verteilt die Last auf die Seitenwände (KALLAX-Platten sind hohl)' },
  ],
  summary(p) {
    const { W, H } = kallaxSize(p);
    return [`Außenmaß ${(W * 100).toFixed(1).replace('.', ',')} × ${(H * 100).toFixed(1).replace('.', ',')} cm`];
  },
  build(p, b) {
    const fill = str(p, 'fill', 'auto');
    buildKallax(b, kallaxSize(p), num(p, 'depth'), str(p, 'color', 'whiteLacquer'), bool(p, 'boxes'), 'Regal', {
      fill: fill === 'auto' ? (bool(p, 'boxes') ? 'legacy' : 'none') : fill,
      inner: str(p, 'innerColor', 'same'),
      seed: num(p, 'seed', 1),
      tread: bool(p, 'tread'),
    });
    const hs = str(p, 'handle', 'none');
    if (hs !== 'none') {
      const { W, H } = kallaxSize(p);
      const sx = hs === 'left' ? -1 : 1, x = sx * (W / 2 + 0.035);
      const y0 = H * 0.2, y1 = H * 0.85;
      b.cylinder([x, (y0 + y1) / 2, 0], 0.014, y1 - y0, 'blackMetal', { collide: false, seg: 14 });
      for (const y of [y0 + 0.02, y1 - 0.02]) b.cylinder([sx * (W / 2 + 0.0175), y, 0], 0.01, 0.035, 'blackMetal', { collide: false, axis: 'x', seg: 10 });
    }
  },
};

const BOX_MATS = ['fabric_charcoal', 'fabric_fleece', 'fabric_rust', 'fabric_sage', 'fabric_moss', 'linen_sand', 'spray_yellow', 'spray_blue'];
const BOOKS = ['book_a', 'book_b', 'book_c', 'book_d', 'book_e'];

/** Inhalt eines Fachs (lokal: x0..x0+c, y0..y0+c, Tiefe -hd..hd) */
function fillCell(b: PartBuilder, kind: string, x0: number, y0: number, c: number, hd: number, R: () => number) {
  const x1 = x0 + c, y1 = y0 + c;
  const box = (a: [number, number, number], e: [number, number, number], m: string, radius = 0) => b.box(a, e, m, { collide: false, radius });
  switch (kind) {
    case 'box': {
      const m = BOX_MATS[Math.floor(R() * BOX_MATS.length)];
      box([x0 + 0.008, y0, -hd + 0.03], [x1 - 0.008, y1 - 0.01, hd - 0.004], m, 0.01);
      box([x0 + c * 0.38, y0 + c * 0.72, hd - 0.006], [x1 - c * 0.38, y0 + c * 0.8, hd], 'blackMetal');
      break;
    }
    case 'door': {
      const m = BOX_MATS[Math.floor(R() * BOX_MATS.length)];
      box([x0 + 0.002, y0 + 0.002, hd - 0.018], [x1 - 0.002, y1 - 0.002, hd], m.startsWith('spray') ? m : 'whiteLacquer');
      box([x1 - 0.05, y0 + c * 0.45, hd], [x1 - 0.035, y0 + c * 0.6, hd + 0.02], 'brass');
      break;
    }
    case 'drawers': {
      for (const [ya, yb] of [[y0 + 0.003, y0 + c / 2 - 0.003], [y0 + c / 2 + 0.003, y1 - 0.003]]) {
        box([x0 + 0.002, ya, hd - 0.018], [x1 - 0.002, yb, hd], 'oak');
        box([x0 + c * 0.4, (ya + yb) / 2 - 0.006, hd], [x1 - c * 0.4, (ya + yb) / 2 + 0.006, hd + 0.015], 'blackMetal');
      }
      break;
    }
    case 'books': {
      let x = x0 + 0.01;
      const lean = R() < 0.3;
      while (x < x1 - 0.03) {
        const w = 0.018 + R() * 0.03, h = Math.min(c - 0.02, 0.18 + R() * 0.12), d = Math.min(2 * hd - 0.06, 0.15 + R() * 0.08);
        if (x + w > x1 - 0.005) break;
        box([x, y0, hd - 0.02 - d], [x + w, y0 + h, hd - 0.02], BOOKS[Math.floor(R() * BOOKS.length)]);
        x += w + 0.002;
        if (lean && x > x0 + c * 0.6) { box([x0 + c * 0.7, y0, hd - 0.2], [x1 - 0.01, y0 + 0.05, hd - 0.03], BOOKS[Math.floor(R() * 5)]); break; }
      }
      break;
    }
    case 'vinyl': {
      for (let x = x0 + 0.02; x < x1 - 0.01; x += 0.006 + R() * 0.004) {
        const tilt = R() < 0.5;
        box([x, y0 + 0.002, -0.155], [x + 0.004, y0 + 0.31 - (tilt ? 0.01 : 0), 0.155], R() < 0.2 ? 'spray_pink' : R() < 0.5 ? 'blackLacquer' : BOOKS[Math.floor(R() * 5)]);
      }
      break;
    }
    case 'plant': {
      b.cylinder([x0 + c / 2, y0 + 0.06, 0.02], 0.065, 0.12, R() < 0.5 ? 'ceramic' : 'concreteBlock', { collide: false, rTop: 0.075 });
      b.cylinder([x0 + c / 2, y0 + 0.12 + 0.09, 0.02], 0.12, 0.18, R() < 0.5 ? 'leaf' : 'leafDark', { collide: false, rTop: 0.05 });
      for (let k = 0; k < 4; k++) box([x0 + 0.03 + R() * (c - 0.1), y0 + 0.02, hd - 0.03], [x0 + 0.06 + R() * (c - 0.1), y0 + 0.04 + R() * 0.12, hd - 0.01], 'leafDark');
      break;
    }
    case 'basket': {
      box([x0 + 0.01, y0, -hd + 0.03], [x1 - 0.01, y0 + c * 0.6, hd - 0.01], 'crateWood', 0.01);
      box([x0 + 0.03, y0 + c * 0.6, -hd + 0.06], [x1 - 0.03, y0 + c * 0.72, hd - 0.05], R() < 0.5 ? 'linen_white' : 'fabric_teddy', 0.03);
      break;
    }
    case 'deco':
      decoRow(b, 'x', x0, x1, 0.02, 2 * hd - 0.06, y0, c - 0.01, R);
      break;
  }
}

/** KALLAX-artiges Regal (lokal zentriert, Unterkante 0) – auch vom Schreibtisch genutzt */
export function buildKallax(b: PartBuilder, size: ReturnType<typeof kallaxSize>, D: number, mat: string, boxes: boolean, tag = 'Regal', o: { fill?: string; inner?: string; seed?: number; tread?: boolean } = {}) {
  const { cols, rows, cell, outer, inner, W, H } = size;
  const hw = W / 2, hd = D / 2;
  const im = !o.inner || o.inner === 'same' ? mat : o.inner;
  const tH = o.tread ? 0.021 : 0;
  b.collider([-hw, 0, -hd], [hw, H + tH, hd], tag);
  b.box([-hw, 0, -hd], [-hw + outer, H, hd], mat, { collide: false });
  b.box([hw - outer, 0, -hd], [hw, H, hd], mat, { collide: false });
  b.box([-hw + outer, 0, -hd], [hw - outer, outer, hd], mat, { collide: false });
  b.box([-hw + outer, H - outer, -hd], [hw - outer, H, hd], mat, { collide: false });
  for (let c = 1; c < cols; c++) {
    const x = -hw + outer + c * cell + (c - 1) * inner;
    b.box([x, outer, -hd], [x + inner, H - outer, hd], im, { collide: false });
  }
  for (let r = 1; r < rows; r++) {
    const y = outer + r * cell + (r - 1) * inner;
    b.box([-hw + outer, y, -hd], [hw - outer, y + inner, hd], im, { collide: false });
  }
  if (o.tread) {
    b.box([-hw - 0.005, H, -hd - 0.01], [hw + 0.005, H + 0.021, hd + 0.005], 'oak', { collide: false, grain: 'x', radius: 0.002 });
    b.box([-hw + 0.02, H + 0.021, -hd + 0.01], [hw - 0.02, H + 0.023, -hd + 0.07], 'rubberBlack', { collide: false });
  }
  const fill = o.fill ?? (boxes ? 'legacy' : 'none');
  if (!b.three || fill === 'none') return;
  const R = rng(cols * 31 + rows * 7 + (o.seed ?? 1) * 101);
  const pick = (): string => {
    const r = R();
    if (fill === 'books') return r < 0.75 ? 'books' : r < 0.9 ? 'vinyl' : 'deco';
    if (fill === 'boxes') return r < 0.5 ? 'box' : r < 0.7 ? 'door' : r < 0.85 ? 'drawers' : 'basket';
    if (fill === 'deco') return r < 0.45 ? 'deco' : r < 0.75 ? 'plant' : r < 0.9 ? 'books' : 'basket';
    // voll gemischt
    return r < 0.22 ? 'books' : r < 0.38 ? 'box' : r < 0.48 ? 'deco' : r < 0.56 ? 'vinyl' : r < 0.64 ? 'plant' : r < 0.72 ? 'door' : r < 0.8 ? 'drawers' : r < 0.9 ? 'basket' : 'books';
  };
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const x0 = -hw + outer + c * (cell + inner), y0 = outer + r * (cell + inner);
    if (fill === 'legacy') {
      if (R() < 0.45) continue;
      b.box([x0 + 0.01, y0, -hd + 0.03], [x0 + cell - 0.01, y0 + cell - 0.02, hd - 0.005], R() > 0.5 ? 'fabric_fleece' : 'fabric_charcoal', { collide: false, radius: 0.01 });
      continue;
    }
    fillCell(b, pick(), x0, y0, cell, hd, R);
  }
}

export function sideboardFronts(p: Params) {
  return countFrom(p, 'autoFronts', 'fronts', num(p, 'width'), num(p, 'frontWidth', 0.6), 1, 8);
}

export const sideboard: FurnitureDef = {
  type: 'sideboard',
  label: 'Sideboard',
  category: 'Heimkino',
  description: 'Niedriges, langes Lowboard unter der Projektionsfläche – Stauraum für Technik und Bücher.',
  defaultName: 'Sideboard',
  wallGap: 0.01,
  placement: { zone: 'wall', backToWall: true, avoid: ['radiator'], frontClearance: 0.6, priority: 64 },
  storage(p) {
    const count = sideboardFronts(p);
    const width = num(p, 'width') / count - 0.043;
    const depth = num(p, 'depth');
    const height = num(p, 'height') - num(p, 'legHeight') - 0.038;
    const style = str(p, 'style');
    let liters = 0;
    for (let i = 0; i < count; i++) {
      const open = style === 'open' || (style === 'mixed' && i === Math.floor(count / 2));
      const drawers = !open && (style === 'drawers' || (style === 'mixed' && i % 2 === 1));
      liters += storageLiters(width - (drawers ? 0.02 : 0), depth - (drawers ? 0.06 : 0.039), height - (drawers ? 0.03 : 0));
    }
    return { kind: style === 'open' ? 'shelf' : style === 'drawers' ? 'drawer' : 'closed', liters };
  },
  params: [
    { key: 'width', label: 'Breite', type: 'number', unit: 'cm', min: 0.8, max: 3.0, step: 0.01, default: 1.8, group: 'Maße' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.25, max: 0.55, step: 0.01, default: 0.35, group: 'Maße' },
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 0.25, max: 0.9, step: 0.01, default: 0.45, group: 'Maße' },
    { key: 'legHeight', label: 'Fußhöhe', type: 'number', unit: 'cm', min: 0, max: 0.25, step: 0.01, default: 0.1, group: 'Maße' },
    { key: 'autoFronts', label: 'Fronten automatisch', type: 'boolean', default: true, group: 'Fronten', hint: 'Frontanzahl folgt der Breite' },
    { key: 'frontWidth', label: 'Frontbreite (Ziel)', type: 'number', unit: 'cm', min: 0.3, max: 0.9, step: 0.01, default: 0.6, group: 'Fronten', showIf: (p) => bool(p, 'autoFronts', true) },
    { key: 'fronts', label: 'Anzahl Fronten', type: 'number', unit: '', min: 1, max: 8, step: 1, default: 3, group: 'Fronten', showIf: (p) => !bool(p, 'autoFronts', true) },
    { key: 'style', label: 'Fronttyp', type: 'select', default: 'mixed', group: 'Fronten', options: [{ value: 'doors', label: 'Türen' }, { value: 'drawers', label: 'Schubladen' }, { value: 'mixed', label: 'Gemischt + offenes Fach' }, { value: 'open', label: 'Offen' }] },
    { key: 'material', label: 'Material', type: 'select', default: 'oak', group: 'Material', options: CASE_MATS },
    { key: 'decor', label: 'Deko (Bücher, Vase)', type: 'boolean', default: true, group: 'Material' },
  ],
  summary(p) {
    const n = sideboardFronts(p);
    return [`${n} ${n === 1 ? 'Front' : 'Fronten'} à ${Math.round((num(p, 'width') / n) * 100)} cm`];
  },
  onParamChange(key, value, p): Params {
    return key === 'autoFronts' && value === false ? { fronts: sideboardFronts(p) } : {};
  },
  build(p, b) {
    const W = num(p, 'width'), D = num(p, 'depth'), H = num(p, 'height'), lh = num(p, 'legHeight');
    const mat = str(p, 'material', 'oak');
    const n = sideboardFronts(p);
    const style = str(p, 'style');
    const hw = W / 2, hd = D / 2;
    b.collider([-hw, 0, -hd], [hw, H, hd], 'Sideboard');
    const t = 0.019;
    // Korpus
    b.box([-hw, lh, -hd], [hw, H, hd - 0.02], mat, { collide: false, grain: 'x', radius: 0.003 });
    if (lh > 0.005) for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cylinder([sx * (hw - 0.06), lh / 2, sz * (hd - 0.06)], 0.012, lh, 'blackMetal', { collide: false, rTop: 0.016 });
    const fw = W / n;
    for (let i = 0; i < n; i++) {
      const x0 = -hw + i * fw + 0.0025, x1 = -hw + (i + 1) * fw - 0.0025;
      const open = style === 'open' || (style === 'mixed' && i === Math.floor(n / 2));
      if (open) {
        b.box([x0 + t, lh + t, hd - 0.025], [x1 - t, H - t, hd - 0.02], 'shadowGap', { collide: false });
        continue;
      }
      if (style === 'drawers' || (style === 'mixed' && i % 2 === 1)) {
        const rows = 2;
        const rh = (H - lh) / rows;
        for (let r = 0; r < rows; r++) {
          b.box([x0, lh + r * rh + 0.0025, hd - 0.02], [x1, lh + (r + 1) * rh - 0.0025, hd], mat, { collide: false, grain: 'x' });
          b.box([(x0 + x1) / 2 - 0.06, lh + (r + 1) * rh - 0.03, hd], [(x0 + x1) / 2 + 0.06, lh + (r + 1) * rh - 0.022, hd + 0.012], 'brass', { collide: false });
        }
      } else {
        b.box([x0, lh + 0.0025, hd - 0.02], [x1, H - 0.0025, hd], mat, { collide: false, grain: 'y' });
        const hx = i < n / 2 ? x1 - 0.03 : x0 + 0.03;
        b.box([hx - 0.004, H - 0.16, hd], [hx + 0.004, H - 0.04, hd + 0.012], 'brass', { collide: false });
      }
    }
    if (bool(p, 'decor') && b.three) {
      const R = rng(Math.round(W * 100));
      let x = -hw + 0.12;
      const cols = ['book_a', 'book_b', 'book_c', 'book_d'];
      for (let i = 0; i < 4; i++) {
        const bw = 0.25 + R() * 0.08, bh = 0.025 + R() * 0.02;
        b.box([x, H + i * 0.03, -0.12], [x + bw, H + i * 0.03 + bh, 0.1], cols[i % 4], { collide: false });
      }
      x = hw - 0.3;
      b.cylinder([x, H + 0.12, 0], 0.05, 0.24, 'ceramic', { collide: false, rTop: 0.035 });
    }
  },
  clearZones(p) {
    const W = num(p, 'width'), D = num(p, 'depth'), H = num(p, 'height'), lh = num(p, 'legHeight');
    if (str(p, 'style') === 'open') return [];
    const z0 = D / 2, z1 = D / 2 + Math.min(0.42, W / sideboardFronts(p) + 0.02);
    const poly: V2[] = [[-W / 2, z0], [W / 2, z0], [W / 2, z1], [-W / 2, z1]];
    return [{ label: 'Fronten Sideboard', polygon: poly, yMin: lh, yMax: H }];
  },
  accessPoints(p) {
    return [{ label: 'Sideboard', pos: [0, num(p, 'depth') / 2 + 0.45], need: 0.35 }];
  },
};

/** Türanzahl des Kleiderschranks: Drehtüren nach Zielbreite, Schiebetüren bis ca. 90 cm, Vorhang ca. 60 cm je Bahn */
export function wardrobeDoors(p: Params) {
  const type = str(p, 'doorType');
  const module = type === 'sliding' ? 0.9 : type === 'curtain' ? 0.6 : num(p, 'doorWidth', 0.5);
  return countFrom(p, 'autoDoors', 'doors', num(p, 'width'), module, type === 'sliding' ? 2 : 1, 6);
}

export const wardrobe: FurnitureDef = {
  type: 'wardrobe',
  storage(p) {
    const depthAllowance = str(p, 'doorType') === 'sliding' ? 0.065 : 0.045;
    return { kind: 'hang', liters: storageLiters(num(p, 'width') - 0.038, num(p, 'depth') - depthAllowance, num(p, 'height') - 0.1) };
  },
  label: 'Kleiderschrank',
  category: 'Stauraum',
  description: 'Platzsparender Kleiderschrank, Dreh- oder Schiebetüren mit Schwenkbereichsprüfung.',
  defaultName: 'Kleiderschrank',
  wallGap: 0.01,
  placement: { zone: 'wall', backToWall: true, avoid: ['window', 'radiator'], frontClearance: 0.7, priority: 82 },
  variants: [
    { group: 'Modell', label: 'KLEPPSTAD 79 × 55 × 176', description: 'IKEA, 2 Türen, ca. 69 €', params: { width: 0.79, depth: 0.55, height: 1.76, autoDoors: false, doors: 2, doorType: 'swing', material: 'whiteLacquer' } },
    { group: 'Modell', label: 'KLEPPSTAD 117 × 55 × 176', description: 'IKEA, 3 Türen', params: { width: 1.17, depth: 0.55, height: 1.76, autoDoors: false, doors: 3, doorType: 'swing', material: 'whiteLacquer' } },
    { group: 'Modell', label: 'PAX 100 × 58 × 201', description: 'IKEA-Korpus (ca. 100 €) + 2 Türen; passt knapp unter die Längsbalken des Betts (200 cm)', params: { width: 1.0, depth: 0.58, height: 2.01, autoDoors: false, doors: 2, doorType: 'swing' } },
    { group: 'Modell', label: 'PAX 75 × 58 × 201', description: 'IKEA-Korpus ca. 75 € + 1 Tür', params: { width: 0.75, depth: 0.58, height: 2.01, autoDoors: false, doors: 1, doorType: 'swing' } },
    { group: 'Modell', label: 'PAX 100 mit Vorhang', description: 'Korpus ohne Türen, Vorhang davor – spart die Türen und den Schwenkbereich', params: { width: 1.0, depth: 0.58, height: 2.01, autoDoors: false, doors: 2, doorType: 'curtain' } },
    { group: 'Modell', label: 'VUKU Stoffschrank 74 × 51 × 149', description: 'IKEA, ca. 15 €, sehr leicht', params: { width: 0.74, depth: 0.51, height: 1.49, autoDoors: false, doors: 1, doorType: 'curtain' } },
  ],
  params: [
    { key: 'width', label: 'Breite', type: 'number', unit: 'cm', min: 0.5, max: 2.5, step: 0.01, default: 1.2, group: 'Maße' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.35, max: 0.7, step: 0.01, default: 0.6, group: 'Maße' },
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 1.4, max: 3.0, step: 0.01, default: 2.2, group: 'Maße' },
    { key: 'autoDoors', label: 'Türen automatisch', type: 'boolean', default: true, group: 'Türen', hint: 'Türanzahl folgt der Breite' },
    { key: 'doorWidth', label: 'Türbreite (Ziel)', type: 'number', unit: 'cm', min: 0.35, max: 0.7, step: 0.01, default: 0.5, group: 'Türen', showIf: (p) => bool(p, 'autoDoors', true) && str(p, 'doorType') === 'swing' },
    { key: 'doors', label: 'Anzahl Türen', type: 'number', unit: '', min: 1, max: 6, step: 1, default: 2, group: 'Türen', showIf: (p) => !bool(p, 'autoDoors', true) },
    { key: 'doorType', label: 'Türart', type: 'select', default: 'swing', group: 'Türen', options: [{ value: 'swing', label: 'Drehtüren' }, { value: 'sliding', label: 'Schiebetüren' }, { value: 'curtain', label: 'Vorhang' }] },
    { key: 'material', label: 'Material', type: 'select', default: 'whiteLacquer', group: 'Material', options: CASE_MATS },
  ],
  summary(p) {
    const n = wardrobeDoors(p), type = str(p, 'doorType');
    const what = type === 'curtain' ? 'Vorhangbahnen' : type === 'sliding' ? 'Schiebetüren' : 'Türen';
    return [`${n} ${n === 1 && type !== 'curtain' ? 'Tür' : what} à ${Math.round((num(p, 'width') / n) * 100)} cm`];
  },
  onParamChange(key, value, p): Params {
    return key === 'autoDoors' && value === false ? { doors: wardrobeDoors(p) } : {};
  },
  build(p, b) {
    const W = num(p, 'width'), D = num(p, 'depth'), H = num(p, 'height');
    const mat = str(p, 'material', 'whiteLacquer');
    const n = wardrobeDoors(p);
    const type = str(p, 'doorType');
    const hw = W / 2, hd = D / 2;
    b.collider([-hw, 0, -hd], [hw, H, hd], 'Schrank');
    b.box([-hw, 0.06, -hd], [hw, H, hd - 0.022], mat, { collide: false, grain: 'y' });
    b.box([-hw + 0.02, 0, -hd + 0.02], [hw - 0.02, 0.06, hd - 0.06], 'shadowGap', { collide: false });
    const fw = W / n;
    for (let i = 0; i < n; i++) {
      const x0 = -hw + i * fw + 0.002, x1 = -hw + (i + 1) * fw - 0.002;
      if (type === 'curtain') {
        b.box([x0, 0.08, hd - 0.02], [x1, H - 0.03, hd], 'linen_sand', { collide: false, radius: 0.008 });
        continue;
      }
      const zf = type === 'sliding' && i % 2 === 1 ? hd - 0.045 : hd - 0.022;
      b.box([x0, 0.062, zf], [x1, H - 0.002, zf + 0.022], mat, { collide: false, grain: 'y' });
      const hx = type === 'sliding' ? (i % 2 === 0 ? x1 - 0.04 : x0 + 0.04) : i < n / 2 ? x1 - 0.035 : x0 + 0.035;
      b.box([hx - 0.006, H * 0.42, zf + 0.022], [hx + 0.006, H * 0.42 + 0.3, zf + 0.04], 'brass', { collide: false });
    }
  },
  clearZones(p) {
    const W = num(p, 'width'), D = num(p, 'depth'), H = num(p, 'height');
    const n = wardrobeDoors(p);
    const type = str(p, 'doorType');
    const hd = D / 2, fw = W / n;
    if (type !== 'swing') {
      return [{ label: 'Zugang Kleiderschrank', polygon: [[-W / 2, hd], [W / 2, hd], [W / 2, hd + 0.55], [-W / 2, hd + 0.55]], yMin: 0.06, yMax: H }];
    }
    const zones: ClearZone[] = [];
    for (let i = 0; i < n; i++) {
      const leftHinge = i < n / 2;
      const hx = leftHinge ? -W / 2 + i * fw : -W / 2 + (i + 1) * fw;
      const poly: V2[] = [[hx, hd]];
      for (let k = 0; k <= 8; k++) {
        const a = (k / 8) * (Math.PI / 2);
        const dx = Math.cos(a) * fw * (leftHinge ? 1 : -1);
        poly.push([hx + dx, hd + Math.sin(a) * fw]);
      }
      zones.push({ label: `Schranktür ${i + 1}`, polygon: poly, yMin: 0.06, yMax: H });
    }
    return zones;
  },
  accessPoints(p) {
    return [{ label: 'Kleiderschrank', pos: [0, num(p, 'depth') / 2 + 0.6] }];
  },
};

/** Raster des Bücherregals: Fächer aus der Höhe, Spalten aus der Breite */
export function bookshelfGrid(p: Params) {
  const W = num(p, 'width'), H = num(p, 'height'), t = 0.022;
  const inner = H - 2 * t;
  // Manuell zählt „Böden“ die Zwischenböden, Fächer = Böden + 1
  const rows = bool(p, 'autoShelves', true) ? autoCount(inner, num(p, 'shelfSpacing', 0.36), 1, 14) : Math.max(1, Math.min(14, Math.round(num(p, 'shelves')) + 1));
  const cols = bool(p, 'dividers', true) && W > 1.0 ? autoCount(W - 2 * t, 0.8, 1, 6) : 1;
  return { W, H, t, rows, cols, rowH: (inner - (rows - 1) * t) / rows, colW: (W - 2 * t - (cols - 1) * t) / cols };
}

export const bookshelf: FurnitureDef = {
  type: 'bookshelf',
  storage(p) {
    const { cols, colW, rows, rowH, t } = bookshelfGrid(p);
    return { kind: 'shelf', liters: storageLiters(cols * colW, num(p, 'depth') - t, rows * rowH) };
  },
  label: 'Bücherregal',
  category: 'Stauraum',
  description: 'Offenes Regal. Fächer und Inhalt passen sich der Größe an: Höhe ändern ergibt mehr oder weniger Fächer, ab 100 cm Breite kommen Trennwände dazu.',
  defaultName: 'Bücherregal',
  wallGap: 0.01,
  placement: { zone: 'wall', backToWall: true, avoid: ['radiator'], priority: 60 },
  params: [
    { key: 'width', label: 'Breite', type: 'number', unit: 'cm', min: 0.4, max: 3.6, step: 0.01, default: 0.8, group: 'Maße' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.2, max: 0.45, step: 0.01, default: 0.3, group: 'Maße' },
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 0.4, max: 3.0, step: 0.01, default: 2.0, group: 'Maße' },
    { key: 'autoShelves', label: 'Fächer automatisch', type: 'boolean', default: true, group: 'Fächer', hint: 'Fachanzahl folgt der Höhe' },
    { key: 'shelfSpacing', label: 'Fachhöhe (Ziel)', type: 'number', unit: 'cm', min: 0.2, max: 0.6, step: 0.01, default: 0.36, group: 'Fächer', showIf: (p) => bool(p, 'autoShelves', true) },
    { key: 'shelves', label: 'Zwischenböden', type: 'number', unit: '', min: 0, max: 13, step: 1, default: 4, group: 'Fächer', showIf: (p) => !bool(p, 'autoShelves', true) },
    { key: 'dividers', label: 'Senkrechte Trennwände', type: 'boolean', default: true, group: 'Fächer', hint: 'Ab 100 cm Breite etwa alle 80 cm, damit die Böden nicht durchhängen' },
    { key: 'fill', label: 'Inhalt', type: 'select', default: 'books', group: 'Inhalt', options: FILL_OPTIONS },
    { key: 'material', label: 'Material', type: 'select', default: 'oak', group: 'Material', options: CASE_MATS },
  ],
  variants: [
    { group: 'Größe', label: 'Schmal 40 × 200', params: { width: 0.4, height: 2.0 } },
    { group: 'Größe', label: 'Standard 80 × 200', params: { width: 0.8, height: 2.0 } },
    { group: 'Größe', label: 'Breit 160 × 200', params: { width: 1.6, height: 2.0 } },
    { group: 'Größe', label: 'Niedrig 120 × 80', params: { width: 1.2, height: 0.8 } },
    { group: 'Inhalt', label: 'Bücher', params: { fill: 'books' } },
    { group: 'Inhalt', label: 'Gemischt', params: { fill: 'mixed' } },
    { group: 'Inhalt', label: 'Ordner', params: { fill: 'folders' } },
    { group: 'Inhalt', label: 'Leer', params: { fill: 'none' } },
  ],
  summary(p) {
    const g = bookshelfGrid(p);
    const cm = (m: number) => `${Math.round(m * 100)} cm`;
    return [`${g.rows * g.cols} Fächer: ${g.rows} übereinander à ${cm(g.rowH)}${g.cols > 1 ? `, ${g.cols} nebeneinander à ${cm(g.colW)}` : ''}`];
  },
  onParamChange(key, value, p): Params {
    // Automatik aus: aktuelle Fachzahl übernehmen, damit sich nichts sichtbar ändert
    if (key === 'autoShelves' && value === false) return { shelves: bookshelfGrid(p).rows - 1 };
    return {};
  },
  build(p, b) {
    const g = bookshelfGrid(p);
    const D = num(p, 'depth');
    const { W, H, t } = g;
    const mat = str(p, 'material', 'oak');
    const fill = str(p, 'fill', 'books') as FillKind;
    const hw = W / 2, hd = D / 2;
    b.collider([-hw, 0, -hd], [hw, H, hd], 'Regal');
    // Seiten, Rückwand, Boden, Deckel
    b.box([-hw, 0, -hd], [-hw + t, H, hd], mat, { collide: false, grain: 'y' });
    b.box([hw - t, 0, -hd], [hw, H, hd], mat, { collide: false, grain: 'y' });
    b.box([-hw + t, 0, -hd], [hw - t, H, -hd + 0.008], mat, { collide: false, grain: 'y' });
    b.box([-hw + t, 0, -hd], [hw - t, t, hd], mat, { collide: false, grain: 'x' });
    b.box([-hw + t, H - t, -hd], [hw - t, H, hd], mat, { collide: false, grain: 'x' });
    // Trennwände
    for (let c = 1; c < g.cols; c++) {
      const x = -hw + t + c * g.colW + (c - 1) * t;
      b.box([x, t, -hd + 0.008], [x + t, H - t, hd], mat, { collide: false, grain: 'y' });
    }
    // Zwischenböden und Inhalt
    const R = rng(Math.round(W * 1000 + H * 10 + D * 7));
    for (let r = 0; r < g.rows; r++) {
      const y0 = t + r * (g.rowH + t);
      if (r > 0) b.box([-hw + t, y0 - t, -hd + 0.008], [hw - t, y0, hd], mat, { collide: false, grain: 'x' });
      for (let c = 0; c < g.cols; c++) {
        const x0 = -hw + t + c * (g.colW + t);
        fillCompartment(b, fill, x0, x0 + g.colW, y0, g.rowH, hd - 0.01, D - 0.02, R);
      }
    }
  },
};
