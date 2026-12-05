import type { Params } from '../../core/types';
import type { FurnitureDef, ParamDef } from '../types';
import { bool, num, storageLiters, str } from '../types';
import { countFrom, fillCompartment, FILL_OPTIONS, rng, type FillKind } from '../fill';

const finishes = [
  { value: 'oak', label: 'Eiche' },
  { value: 'walnut', label: 'Nussbaum' },
  { value: 'whiteLacquer', label: 'Weiß' },
  { value: 'blackLacquer', label: 'Schwarz' },
  { value: 'sageLacquer', label: 'Salbei' },
];

export function dimension(key: string, label: string, initial: number, min: number, max: number): ParamDef {
  return { key, label, type: 'number', unit: 'cm', min, max, step: 0.01, default: initial, group: 'Maße' };
}

export function finish(initial = 'oak'): ParamDef {
  return { key: 'material', label: 'Oberfläche', type: 'select', options: finishes, default: initial, group: 'Material' };
}

export const bed: FurnitureDef = {
  type: 'bed',
  label: 'Bett',
  category: 'Schlafen',
  description: 'Bett mit Matratze und optionalem Kopfteil. Breite und Länge geben die Außenmaße an.',
  defaultName: 'Bett',
  wallGap: 0.01,
  placement: { zone: 'wall', backToWall: true, avoid: ['window', 'doorSwing', 'radiator'], prefer: ['farFromDoor'], priority: 100, companions: [{ type: 'nightstand', anchor: 'headLeft', gap: 0.05, optional: true }, { type: 'nightstand', anchor: 'headRight', gap: 0.05, optional: true }] },
  params: [
    dimension('width', 'Außenbreite', 1.4, 0.6, 2.4),
    dimension('depth', 'Außenlänge', 2, 1.2, 2.5),
    dimension('height', 'Liegehöhe', 0.46, 0.25, 0.85),
    dimension('headHeight', 'Kopfteilhöhe', 0.9, 0.5, 1.4),
    { key: 'headboard', label: 'Kopfteil', type: 'boolean', default: true, group: 'Ausführung' },
    finish(),
    { key: 'linen', label: 'Bettwäsche', type: 'select', default: 'linen_white', group: 'Material', options: [
      { value: 'linen_white', label: 'Naturweiß' },
      { value: 'linen_sand', label: 'Sand' },
      { value: 'linen_sage', label: 'Salbei' },
      { value: 'linen_grey', label: 'Grau' },
    ] },
  ],
  variants: [
    { group: 'Außenmaß', label: '90 × 200 cm', params: { width: 0.9, depth: 2 } },
    { group: 'Außenmaß', label: '140 × 200 cm', params: { width: 1.4, depth: 2 } },
    { group: 'Außenmaß', label: '160 × 200 cm', params: { width: 1.6, depth: 2 } },
    { group: 'Außenmaß', label: '180 × 200 cm', params: { width: 1.8, depth: 2 } },
  ],
  build(p, b) {
    const w = num(p, 'width') / 2, d = num(p, 'depth') / 2, h = num(p, 'height');
    const mat = str(p, 'material'), linen = str(p, 'linen');
    const base = h - 0.16;
    const frameBottom = Math.max(0.035, base - 0.12);
    const headboard = bool(p, 'headboard');
    const mattressRear = -d + (headboard ? 0.065 : 0.025);
    b.box([-w, frameBottom, -d], [w, base, d], mat, { tag: 'Bettgestell' });
    for (const x of [-w + 0.035, w - 0.085]) for (const z of [-d + 0.035, d - 0.085]) {
      b.box([x, 0, z], [x + 0.05, frameBottom, z + 0.05], mat, { tag: 'Bettfuß' });
    }
    b.box([-w + 0.025, base, mattressRear], [w - 0.025, h, d - 0.025], 'mattress', { tag: 'Matratze', radius: 0.035, segments: 2 });
    if (headboard) {
      b.box([-w, frameBottom, -d], [w, Math.max(h + 0.025, num(p, 'headHeight')), -d + 0.05], mat, { tag: 'Kopfteil', radius: 0.014, segments: 2 });
    }
    b.box([-w + 0.04, h - 0.01, mattressRear + 0.48], [w - 0.04, h + 0.035, d - 0.03], linen, { collide: false, radius: 0.02, segments: 2 });
    const pillows = w >= 0.7 ? [-w / 2, w / 2] : [0];
    const pillowWidth = w / pillows.length * 0.75;
    for (const x of pillows) {
      b.box([x - pillowWidth, h, mattressRear + 0.065], [x + pillowWidth, h + 0.095, mattressRear + 0.39], linen, { collide: false, radius: 0.045, segments: 2 });
    }
  },
  anchors(p) {
    return [{
      kind: 'lying', label: 'Blick vom Bett', eye: [0, num(p, 'height') + 0.23, -num(p, 'depth') / 2 + 0.32],
      look: [0, 0.05, 1], ignoreOwnTags: 'all',
    }];
  },
};

const buildTable: FurnitureDef['build'] = (p, b) => {
  const w = num(p, 'width') / 2, h = num(p, 'height');
  const round = str(p, 'shape') === 'round';
  const d = round ? w : num(p, 'depth') / 2;
  const top = 0.034;
  const mat = str(p, 'material'), frame = str(p, 'frame');
  if (round) b.cylinder([0, h - top / 2, 0], w, top, mat, { tag: 'Tischplatte', seg: 28 });
  else b.box([-w, h - top, -d], [w, h, d], mat, { tag: 'Tischplatte', radius: 0.01, segments: 2 });
  const x = round ? w * 0.58 : w - 0.07;
  const z = round ? d * 0.58 : d - 0.07;
  for (const i of [-x, x]) for (const j of [-z, z]) {
    b.box([i - 0.025, 0, j - 0.025], [i + 0.025, h - top, j + 0.025], frame, { tag: 'Tischbein' });
  }
};

const tableFrame: ParamDef = {
  key: 'frame', label: 'Gestell', type: 'select', default: 'blackMetal', group: 'Material', options: [
    { value: 'blackMetal', label: 'Metall schwarz' },
    { value: 'whiteMetal', label: 'Metall weiß' },
    { value: 'oak', label: 'Eiche' },
  ],
};

export const table: FurnitureDef = {
  placement: { zone: 'free', priority: 45, companions: [{ type: 'diningChair', anchor: 'side', gap: 0.1, optional: true }] },
  type: 'table',
  label: 'Esstisch',
  category: 'Essen',
  description: 'Runder oder rechteckiger Tisch für die Essecke. Größe und Höhe lassen sich frei einstellen.',
  defaultName: 'Esstisch',
  params: [
    dimension('width', 'Breite oder Ø', 1.4, 0.45, 3.2),
    { ...dimension('depth', 'Tiefe', 0.8, 0.45, 1.6), hint: 'Bei runden Tischen gilt der Durchmesser.' },
    dimension('height', 'Höhe', 0.75, 0.3, 1.15),
    { key: 'shape', label: 'Form', type: 'select', default: 'rect', group: 'Ausführung', options: [
      { value: 'rect', label: 'Rechteckig' }, { value: 'round', label: 'Rund' },
    ] },
    finish(),
    tableFrame,
  ],
  variants: [
    { group: 'Tischgröße', label: 'Kompakt · 80 × 80', params: { shape: 'rect', width: 0.8, depth: 0.8 } },
    { group: 'Tischgröße', label: 'Rechteckig · 140 × 80', params: { shape: 'rect', width: 1.4, depth: 0.8 } },
    { group: 'Tischgröße', label: 'Rechteckig · 180 × 90', params: { shape: 'rect', width: 1.8, depth: 0.9 } },
    { group: 'Tischgröße', label: 'Rund · Ø 110', params: { shape: 'round', width: 1.1 } },
  ],
  build: buildTable,
};

export const writingDesk: FurnitureDef = {
  type: 'writingDesk',
  label: 'Schreibtisch',
  category: 'Arbeiten',
  description: 'Schlichte Arbeitsfläche mit vier Beinen und frei einstellbarer Höhe.',
  defaultName: 'Schreibtisch',
  wallGap: 0.01,
  placement: { zone: 'wall', backToWall: true, prefer: ['nearWindow', 'sideToWindow'], frontClearance: 0.9, priority: 68, companions: [{ type: 'officeChair', anchor: 'front', gap: 0.34, optional: true }] },
  params: [
    dimension('width', 'Breite', 1.2, 0.55, 2.6),
    dimension('depth', 'Tiefe', 0.65, 0.4, 1.2),
    dimension('height', 'Höhe', 0.74, 0.55, 1.3),
    finish(),
    tableFrame,
  ],
  variants: [
    { group: 'Tischgröße', label: 'Kompakt · 100 × 55', params: { width: 1, depth: 0.55 } },
    { group: 'Tischgröße', label: 'Standard · 120 × 65', params: { width: 1.2, depth: 0.65 } },
    { group: 'Tischgröße', label: 'Breit · 160 × 80', params: { width: 1.6, depth: 0.8 } },
    { group: 'Arbeitshöhe', label: 'Sitzen · 74 cm', params: { height: 0.74 } },
    { group: 'Arbeitshöhe', label: 'Stehen · 110 cm', params: { height: 1.1 } },
  ],
  build: buildTable,
  anchors(p, ctx) {
    const seated = num(p, 'height') < 0.9;
    return [{
      kind: 'desk', label: seated ? 'Sitzen am Schreibtisch' : 'Stehen am Schreibtisch',
      eye: [0, ctx.userHeight * (seated ? 0.68 : 0.935), num(p, 'depth') / 2 + 0.35],
      look: [0, -0.15, -1], ignoreOwnTags: 'all',
    }];
  },
  accessPoints(p) {
    return [{ label: 'Arbeitsplatz', pos: [0, num(p, 'depth') / 2 + 0.5] }];
  },
};

export const diningChair: FurnitureDef = {
  type: 'diningChair',
  label: 'Stuhl',
  category: 'Essen',
  description: 'Stuhl mit Lehne oder Hocker. Maße und Materialien sind frei einstellbar.',
  defaultName: 'Stuhl',
  params: [
    dimension('width', 'Breite', 0.46, 0.3, 0.8),
    dimension('depth', 'Tiefe', 0.49, 0.3, 0.75),
    dimension('height', 'Sitzhöhe', 0.46, 0.3, 0.85),
    { key: 'back', label: 'Rückenlehne', type: 'boolean', default: true, group: 'Ausführung' },
    finish(),
    { key: 'seat', label: 'Sitzfläche', type: 'select', default: 'fabric_sage', group: 'Material', options: [
      { value: 'frame', label: 'Wie Gestell' },
      { value: 'fabric_boucle', label: 'Creme' },
      { value: 'fabric_sage', label: 'Salbei' },
      { value: 'fabric_charcoal', label: 'Anthrazit' },
    ] },
  ],
  variants: [
    { group: 'Ausführung', label: 'Esszimmerstuhl', params: { width: 0.46, depth: 0.49, height: 0.46, back: true } },
    { group: 'Ausführung', label: 'Hocker', params: { width: 0.39, depth: 0.39, height: 0.46, back: false } },
    { group: 'Ausführung', label: 'Barhocker', params: { width: 0.41, depth: 0.43, height: 0.75, back: false } },
  ],
  build(p, b) {
    const w = num(p, 'width') / 2, d = num(p, 'depth') / 2, h = num(p, 'height');
    const mat = str(p, 'material'), seat = str(p, 'seat');
    for (const x of [-w + 0.018, w - 0.05]) for (const z of [-d + 0.018, d - 0.05]) {
      const rear = z < 0 && bool(p, 'back');
      b.box([x, 0, z], [x + 0.032, rear ? h + 0.35 : h - 0.04, z + 0.032], mat, { tag: 'Gestell' });
    }
    if (h > 0.62) b.box([-w + 0.018, h * 0.42, d - 0.052], [w - 0.018, h * 0.42 + 0.032, d - 0.018], mat, { tag: 'Fußstütze' });
    b.box([-w, h - 0.04, -d], [w, h, d], seat === 'frame' ? mat : seat, { tag: 'Sitzfläche', radius: 0.015, segments: 2 });
    if (bool(p, 'back')) b.box([-w, h + 0.18, -d], [w, h + 0.37, -d + 0.037], mat, { tag: 'Rückenlehne', radius: 0.01, segments: 2 });
  },
  anchors(p, ctx) {
    return [{
      kind: 'viewer', label: 'Sitzplatz', eye: [0, num(p, 'height') + ctx.userHeight * 0.38, 0],
      look: [0, -0.07, 1], ignoreOwnTags: 'all',
    }];
  },
};

function frontZone(p: Params, label: string, clearance: number) {
  const w = num(p, 'width') / 2, d = num(p, 'depth') / 2;
  const polygon: [number, number][] = [[-w, d], [w, d], [w, d + clearance], [-w, d + clearance]];
  return [{ label, polygon, yMin: 0.08, yMax: num(p, 'height') }];
}

/** Einteilung: Schubladen ca. 24 cm hoch, Türen ca. 50 cm breit, offene Fächer ca. 36 cm hoch */
export function cabinetSections(p: Params) {
  const front = str(p, 'front');
  const span = front === 'doors' ? num(p, 'width') : num(p, 'height') - 0.06;
  const module = front === 'doors' ? 0.5 : front === 'drawers' ? 0.24 : 0.36;
  return countFrom(p, 'autoSections', 'sections', span, module, 1, 10);
}

export const cabinet: FurnitureDef = {
  type: 'cabinet',
  label: 'Schrank & Kommode',
  category: 'Stauraum',
  description: 'Anpassbarer Stauraum mit Türen, Schubladen oder offenen Ablagen.',
  defaultName: 'Schrank',
  wallGap: 0.02,
  placement: { zone: 'wall', backToWall: true, avoid: ['radiator'], frontClearance: 0.6, priority: 61 },
  storage(p) {
    const front = str(p, 'front');
    const count = cabinetSections(p);
    const width = num(p, 'width') - 0.036;
    const depth = num(p, 'depth') - 0.018;
    const height = num(p, 'height') - 0.06;
    if (front === 'doors') return { kind: 'closed', liters: storageLiters(width - (count - 1) * 0.018, depth - 0.021, height - 0.036) };
    if (front === 'open') return { kind: 'shelf', liters: storageLiters(width, depth, height - (count + 1) * 0.018) };
    return { kind: 'drawer', liters: storageLiters(width - 0.026, depth - 0.045, height - count * 0.038) };
  },
  params: [
    dimension('width', 'Breite', 0.9, 0.3, 3),
    dimension('depth', 'Tiefe', 0.45, 0.2, 0.85),
    dimension('height', 'Höhe', 0.85, 0.3, 2.7),
    { key: 'front', label: 'Front', type: 'select', default: 'drawers', group: 'Ausführung', options: [
      { value: 'doors', label: 'Türen' }, { value: 'drawers', label: 'Schubladen' }, { value: 'open', label: 'Offene Ablagen' },
    ] },
    { key: 'autoSections', label: 'Einteilung automatisch', type: 'boolean', default: true, group: 'Ausführung', hint: 'Schubladen folgen der Höhe, Türen der Breite, Fächer der Höhe' },
    { key: 'sections', label: 'Fronten oder Fächer', type: 'number', unit: '', min: 1, max: 10, step: 1, default: 3, group: 'Ausführung', showIf: (p) => !bool(p, 'autoSections', true) },
    { key: 'fill', label: 'Inhalt', type: 'select', default: 'mixed', group: 'Ausführung', options: FILL_OPTIONS, showIf: (p) => str(p, 'front') === 'open' },
    finish('whiteLacquer'),
  ],
  variants: [
    { group: 'Ausführung', label: 'Nachttisch', params: { width: 0.45, depth: 0.4, height: 0.52, front: 'drawers' } },
    { group: 'Ausführung', label: 'Kommode', params: { width: 0.9, depth: 0.45, height: 0.85, front: 'drawers' } },
    { group: 'Ausführung', label: 'Kleiderschrank', params: { width: 1.2, depth: 0.6, height: 2, front: 'doors' } },
    { group: 'Ausführung', label: 'Offenes Regal', params: { width: 0.8, depth: 0.35, height: 1.78, front: 'open' } },
  ],
  summary(p) {
    const n = cabinetSections(p), front = str(p, 'front');
    const w = num(p, 'width'), h = num(p, 'height') - 0.06;
    const cm = (m: number) => `${Math.round(m * 100)} cm`;
    if (front === 'doors') return [`${n} ${n === 1 ? 'Tür' : 'Türen'} à ${cm(w / n)}`];
    if (front === 'drawers') return [`${n} ${n === 1 ? 'Schublade' : 'Schubladen'} à ${cm(h / n)} hoch`];
    return [`${n} Fächer à ${cm(h / n)} hoch`];
  },
  onParamChange(key, value, p): Params {
    if (key === 'autoSections' && value === false) return { sections: cabinetSections(p) };
    return {};
  },
  build(p, b) {
    const w = num(p, 'width') / 2, d = num(p, 'depth') / 2, h = num(p, 'height');
    const mat = str(p, 'material'), front = str(p, 'front');
    const pieces = cabinetSections(p);
    const base = 0.06, board = 0.018, seam = 0.003;
    b.collider([-w, 0, -d], [w, h, d], 'Schrankkorpus');
    b.box([-w + 0.025, 0, -d + 0.025], [w - 0.025, base, d - 0.025], mat, { collide: false });
    if (front === 'open') {
      b.box([-w, base, -d], [w, h, -d + board], mat, { collide: false });
      b.box([-w, base, -d + board], [-w + board, h, d], mat, { collide: false });
      b.box([w - board, base, -d + board], [w, h, d], mat, { collide: false });
      const R = rng(Math.round(w * 2000 + h * 100));
      const fill = str(p, 'fill', 'mixed') as FillKind;
      for (let i = 0; i <= pieces; i++) {
        const y = base + (h - base - board) * i / pieces;
        b.box([-w + board, y, -d + board], [w - board, y + board, d], mat, { collide: false });
        if (i < pieces) fillCompartment(b, fill, -w + board, w - board, y + board, (h - base - board) / pieces - board, d - 0.01, 2 * d - board - 0.02, R);
      }
      return;
    }
    b.box([-w, base, -d], [w, h, d - board - seam], mat, { collide: false });
    const drawers = front === 'drawers';
    for (let i = 0; i < pieces; i++) {
      const x0 = drawers ? -w : -w + 2 * w * i / pieces;
      const x1 = drawers ? w : -w + 2 * w * (i + 1) / pieces;
      const y0 = drawers ? base + (h - base) * i / pieces : base;
      const y1 = drawers ? base + (h - base) * (i + 1) / pieces : h;
      const handleX = (x0 + x1) / 2, handleY = drawers ? (y0 + y1) / 2 : Math.min(y1 - 0.05, (y0 + y1) / 2);
      const span = Math.min(0.048, (x1 - x0) * 0.28);
      b.box([x0 + seam, y0 + seam, d - board], [x1 - seam, y1 - seam, d], mat, { collide: false });
      b.box([handleX - span, handleY - 0.006, d - 0.001], [handleX + span, handleY + 0.006, d + 0.017], 'blackMetal', { collide: false });
    }
  },
  clearZones(p) {
    const front = str(p, 'front');
    if (front === 'open') return [];
    return frontZone(p, front === 'drawers' ? 'Schubladen' : 'Schranktüren', front === 'drawers'
      ? num(p, 'depth') * 0.8
      : num(p, 'width') / cabinetSections(p));
  },
  accessPoints(p) {
    return [{ label: 'Zugang zum Stauraum', pos: [0, num(p, 'depth') / 2 + 0.45] }];
  },
};

export const kitchenUnit: FurnitureDef = {
  type: 'kitchenUnit',
  label: 'Küchenmodul',
  category: 'Küche',
  description: 'Unterschrank mit Arbeitsplatte, Spüle oder Kochfeld. Mehrere Module ergeben eine Zeile oder Insel.',
  defaultName: 'Küchenmodul',
  params: [
    dimension('width', 'Breite', 0.6, 0.4, 2.4),
    dimension('depth', 'Tiefe', 0.6, 0.4, 1.3),
    dimension('height', 'Arbeitshöhe', 0.91, 0.75, 1.1),
    { key: 'fixture', label: 'Arbeitsplatte', type: 'select', default: 'plain', group: 'Ausführung', options: [
      { value: 'plain', label: 'Ohne Einbau' }, { value: 'sink', label: 'Spüle' }, { value: 'hob', label: 'Kochfeld' },
    ] },
    finish('whiteLacquer'),
    { key: 'topMaterial', label: 'Plattenmaterial', type: 'select', default: 'oak', group: 'Material', options: [
      { value: 'oak', label: 'Eiche' },
      { value: 'travertine', label: 'Stein hell' },
      { value: 'blackLacquer', label: 'Schwarz' },
    ] },
  ],
  variants: [
    { group: 'Modulgröße', label: 'Unterschrank · 60', params: { width: 0.6, depth: 0.6, fixture: 'plain' } },
    { group: 'Modulgröße', label: 'Spüle · 80', params: { width: 0.8, depth: 0.6, fixture: 'sink' } },
    { group: 'Modulgröße', label: 'Kochfeld · 60', params: { width: 0.6, depth: 0.6, fixture: 'hob' } },
    { group: 'Modulgröße', label: 'Insel · 160 × 90', params: { width: 1.6, depth: 0.9, fixture: 'plain' } },
  ],
  build(p, b) {
    const w = num(p, 'width') / 2, d = num(p, 'depth') / 2, h = num(p, 'height');
    const mat = str(p, 'material'), topMat = str(p, 'topMaterial');
    const top = 0.036, plinth = 0.095, front = d - 0.018;
    const fixture = str(p, 'fixture');
    const doors = Math.max(1, Math.round(2 * w / 0.52));
    b.collider([-w, 0, -d], [w, h, d], 'Küchenmodul');
    b.box([-w + 0.018, 0, -d + 0.025], [w - 0.018, plinth, front - 0.045], 'blackLacquer', { collide: false });
    b.box([-w + 0.002, plinth, -d + 0.002], [w - 0.002, h - (fixture === 'sink' ? 0.105 : top), front - 0.021], mat, { collide: false });
    for (let i = 0; i < doors; i++) {
      const x0 = -w + 2 * w * i / doors, x1 = -w + 2 * w * (i + 1) / doors;
      const x = (x0 + x1) / 2;
      b.box([x0 + 0.002, plinth, front - 0.018], [x1 - 0.002, h - top - 0.003, front], mat, { collide: false });
      b.box([x - 0.052, h - 0.12, front], [x + 0.052, h - 0.108, front + 0.016], 'blackMetal', { collide: false });
    }
    if (fixture === 'sink') {
      const sw = Math.min(w * 0.72, 0.24), sd = Math.min(d * 0.64, 0.18);
      b.box([-w, h - top, -d], [-sw, h, d], topMat, { collide: false });
      b.box([sw, h - top, -d], [w, h, d], topMat, { collide: false });
      b.box([-sw, h - top, -d], [sw, h, -sd], topMat, { collide: false });
      b.box([-sw, h - top, sd], [sw, h, d], topMat, { collide: false });
      b.box([-sw, h - 0.107, -sd], [sw, h - 0.102, sd], 'greyMetal', { collide: false });
      b.box([-sw - 0.012, h - 0.105, -sd], [-sw + 0.01, h + 0.002, sd], 'chrome', { collide: false });
      b.box([sw - 0.01, h - 0.105, -sd], [sw + 0.012, h + 0.002, sd], 'chrome', { collide: false });
      b.box([-sw - 0.012, h - 0.105, -sd - 0.012], [sw + 0.012, h + 0.002, -sd + 0.01], 'chrome', { collide: false });
      b.box([-sw - 0.012, h - 0.105, sd - 0.01], [sw + 0.012, h + 0.002, sd + 0.012], 'chrome', { collide: false });
      const faucet = (-d - sd) / 2;
      b.cylinder([0, h + 0.105, faucet], 0.012, 0.21, 'chrome', { seg: 12, tag: 'Armatur' });
      b.cylinder([0, h + 0.204, faucet + 0.075], 0.011, 0.15, 'chrome', { axis: 'z', seg: 12, tag: 'Armatur' });
    } else {
      b.box([-w, h - top, -d], [w, h, d], topMat, { collide: false });
      if (fixture === 'hob') {
        const hw = Math.min(w * 0.84, 0.28), hd = Math.min(d * 0.84, 0.24);
        b.box([-hw, h, -hd], [hw, h + 0.008, hd], 'blackPlastic', { collide: false });
        for (const x of [-hw / 2, hw / 2]) for (const z of [-hd / 2, hd / 2]) {
          b.cylinder([x, h + 0.009, z], Math.min(hw, hd) * 0.37, 0.002, 'blackMetal', { collide: false, cast: false, seg: 16 });
        }
      }
    }
  },
  clearZones(p) {
    return frontZone(p, 'Küchenfront', num(p, 'depth') * 0.75);
  },
  accessPoints(p) {
    return [{ label: 'Küchenarbeitsfläche', pos: [0, num(p, 'depth') / 2 + 0.45] }];
  },
};
