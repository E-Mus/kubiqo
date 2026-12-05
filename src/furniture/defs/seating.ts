import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Params } from '../../core/types';
import type { Anchor, FurnitureDef } from '../types';
import { bool, num, storageLiters, str } from '../types';

export const FABRICS = [
  { value: 'fabric_boucle', label: 'Bouclé creme' },
  { value: 'fabric_teddy', label: 'Teddy hafer' },
  { value: 'fabric_fleece', label: 'Fleece hellgrau' },
  { value: 'fabric_sage', label: 'Bouclé salbei' },
  { value: 'fabric_moss', label: 'Cord moosgrün' },
  { value: 'fabric_forest', label: 'Bouclé tannengrün' },
  { value: 'fabric_olive', label: 'Leinen oliv' },
  { value: 'fabric_rust', label: 'Cord rost' },
  { value: 'fabric_mustard', label: 'Breitcord senf' },
  { value: 'fabric_cord_salbei', label: 'Cord salbeigrün' },
  { value: 'fabric_cord_gruen', label: 'Cord grün' },
  { value: 'fabric_microfaser_anthrazit', label: 'Mikrofaser anthrazit' },
  { value: 'fabric_charcoal', label: 'Bouclé anthrazit' },
];

/** Anzahl Sitz- bzw. Rückenkissen: feste Kissenbreite, die Anzahl wächst mit der Sitzfläche */
export function couchCushions(span: number, p: Params) {
  return Math.max(1, Math.round(span / num(p, 'cushionWidth', 0.78)));
}

/** Sitzplätze für Personen (ca. 62 cm je Platz), wie in den Sichtachsen */
export function couchSeats(g: ReturnType<typeof couchGeometry>) {
  return Math.max(1, Math.floor((g.seatX1 - g.seatX0) / 0.62));
}

export function couchGeometry(p: Params) {
  const W = num(p, 'width'), D = num(p, 'depth');
  const shape = str(p, 'shape');
  const L = shape === 'L' || shape === 'U';
  const U = shape === 'U';
  const cs = str(p, 'chaiseSide') === 'right' ? 1 : -1;
  const cw = Math.min(num(p, 'chaiseWidth'), W * (U ? 0.42 : 0.6));
  const cl = Math.max(num(p, 'chaiseLength'), D + 0.2);
  const arm = str(p, 'arms');
  const armW = arm === 'wide' ? 0.24 : arm === 'slim' ? 0.13 : 0;
  // Eigene Maße: Armlehne links/rechts getrennt (z. B. 17 / 11 cm)
  const armL = arm === 'custom' ? num(p, 'armLeft', 0.17) : armW;
  const armR = arm === 'custom' ? num(p, 'armRight', 0.17) : armW;
  const backD = num(p, 'backDepth', 0.2);
  const chaiseX0 = cs > 0 ? W / 2 - cw : -W / 2;
  const chaiseX1 = cs > 0 ? W / 2 : -W / 2 + cw;
  // Alle Ottomanen: L = eine (Seite cs), U = beide Seiten
  const cl2 = Math.max(num(p, 'chaiseLength2', cl), D + 0.2);
  const chaises = !L ? [] : (U ? [-1, 1] : [cs]).map((side) => ({ side, cl: side === cs ? cl : cl2, x0: side > 0 ? W / 2 - cw : -W / 2, x1: side > 0 ? W / 2 : -W / 2 + cw }));
  // Sitzbereich zwischen den Ottomanen
  let seatX0 = -W / 2 + armL, seatX1 = W / 2 - armR;
  for (const c of chaises) { if (c.side > 0) seatX1 = c.x0; else seatX0 = c.x1; }
  return { W, D, L, U, cs, cw, cl, armW, armL, armR, backD, chaiseX0, chaiseX1, chaises, seatX0, seatX1 };
}

export const couch: FurnitureDef = {
  type: 'couch',
  label: 'Couch',
  category: 'Wohnen',
  description: 'Modulare, tiefe Couch – gerade, als L mit Ottomane oder als U mit Ottomanen auf beiden Seiten. Weiche Stoffe: Bouclé, Teddy, Fleece.',
  defaultName: 'Couch',
  wallGap: 0.02,
  placement: { zone: 'wall', backToWall: true, avoid: ['radiator'], priority: 80, companions: [{ type: 'coffeeTable', anchor: 'frontCenter', gap: 0.24, optional: true }] },
  variants: [
    { group: 'Form', label: 'Gerade 200', params: { shape: 'straight', width: 2.0, depth: 0.98 } },
    { group: 'Form', label: 'Gerade 240 tief', params: { shape: 'straight', width: 2.4, depth: 1.1 } },
    { group: 'Form', label: 'L 250 rechts', params: { shape: 'L', width: 2.5, chaiseSide: 'right', chaiseLength: 1.6 } },
    { group: 'Form', label: 'L 250 links', params: { shape: 'L', width: 2.5, chaiseSide: 'left', chaiseLength: 1.6 } },
    { group: 'Form', label: 'U 280', params: { shape: 'U', width: 2.8, depth: 0.95, chaiseLength: 1.6, chaiseWidth: 0.9 } },
    { group: 'Form', label: 'Riesen-L 280', params: { shape: 'L', width: 2.8, depth: 1.1, chaiseLength: 1.9, chaiseWidth: 1.05 } },
    { group: 'Stoff', label: 'Bouclé', params: { fabric: 'fabric_boucle' } },
    { group: 'Stoff', label: 'Teddy', params: { fabric: 'fabric_teddy' } },
    { group: 'Stoff', label: 'Fleece', params: { fabric: 'fabric_fleece' } },
    { group: 'Stoff', label: 'Salbei', params: { fabric: 'fabric_sage' } },
    { group: 'Stoff', label: 'Anthrazit', params: { fabric: 'fabric_charcoal' } },
  ],
  params: [
    { key: 'shape', label: 'Form', type: 'select', default: 'L', group: 'Form', options: [{ value: 'straight', label: 'Gerade' }, { value: 'L', label: 'L-Couch (Ottomane)' }, { value: 'U', label: 'U-Couch (Ottomane beidseitig)' }] },
    { key: 'width', label: 'Gesamtbreite', type: 'number', unit: 'cm', min: 1.6, max: 3.4, step: 0.01, default: 2.5, group: 'Maße' },
    { key: 'depth', label: 'Gesamttiefe', type: 'number', unit: 'cm', min: 0.8, max: 1.5, step: 0.01, default: 1.02, group: 'Maße' },
    { key: 'seatHeight', label: 'Sitzhöhe', type: 'number', unit: 'cm', min: 0.3, max: 0.5, step: 0.01, default: 0.4, group: 'Maße' },
    { key: 'backHeight', label: 'Rückenhöhe', type: 'number', unit: 'cm', min: 0.55, max: 0.95, step: 0.01, default: 0.72, group: 'Maße' },
    {
      showIf: (p) => str(p, 'shape') === 'L',
      key: 'chaiseSide', label: 'Ottomane', type: 'select', default: 'right', group: 'Form',
      options: [{ value: 'left', label: 'Links (von vorne gesehen)' }, { value: 'right', label: 'Rechts (von vorne gesehen)' }],
    },
    { showIf: (p) => str(p, 'shape') !== 'straight', key: 'chaiseLength', label: 'Ottomane Länge', type: 'number', unit: 'cm', min: 1.2, max: 2.4, step: 0.01, default: 1.6, group: 'Form' },
    { showIf: (p) => str(p, 'shape') === 'U', key: 'chaiseLength2', label: 'Zweite Ottomane Länge (U)', type: 'number', unit: 'cm', min: 1.0, max: 2.1, step: 0.01, default: 1.6, group: 'Form', hint: 'Nur bei U-Form: Länge der Ottomane auf der anderen Seite' },
    { showIf: (p) => str(p, 'shape') !== 'straight', key: 'chaiseWidth', label: 'Ottomane Breite', type: 'number', unit: 'cm', min: 0.7, max: 1.5, step: 0.01, default: 0.95, group: 'Form' },
    { showIf: (p) => str(p, 'shape') !== 'straight', key: 'chaiseStorage', label: 'Bettkasten unter Ottomane', type: 'boolean',
      default: false, group: 'Form', hint: 'Geschätztes Innenvolumen für den Variantenbericht' },
    { key: 'arms', label: 'Armlehnen', type: 'select', default: 'slim', group: 'Form', options: [{ value: 'none', label: 'Keine' }, { value: 'slim', label: 'Schmal' }, { value: 'wide', label: 'Breit' }, { value: 'custom', label: 'Eigene Maße' }] },
    { key: 'armLeft', label: 'Armlehne links', type: 'number', unit: 'cm', min: 0, max: 0.35, step: 0.01, default: 0.17, group: 'Form', showIf: (p) => str(p, 'arms') === 'custom' },
    { key: 'armRight', label: 'Armlehne rechts', type: 'number', unit: 'cm', min: 0, max: 0.35, step: 0.01, default: 0.17, group: 'Form', showIf: (p) => str(p, 'arms') === 'custom' },
    { key: 'backDepth', label: 'Rückenlehne Tiefe', type: 'number', unit: 'cm', min: 0.12, max: 0.35, step: 0.01, default: 0.2, group: 'Maße' },
    { key: 'cushionWidth', label: 'Sitzkissen-Breite (Ziel)', type: 'number', unit: 'cm', min: 0.5, max: 1.2, step: 0.01, default: 0.78, group: 'Maße', hint: 'Wird die Couch länger, kommen Kissen dazu, statt dass sie breiter werden' },
    { key: 'fabric', label: 'Stoff', type: 'select', default: 'fabric_boucle', group: 'Material', options: FABRICS },
    {
      key: 'accent', label: 'Kissen', type: 'select', default: 'fabric_rust', group: 'Material',
      options: [...FABRICS, { value: 'none', label: 'Keine Zierkissen' }],
    },
  ],

  storage(p) {
    const geometry = couchGeometry(p);
    const chaise = geometry.chaises.find(({ side }) => side === geometry.cs);
    if (!bool(p, 'chaiseStorage') || !chaise) return { kind: 'closed', liters: 0 };
    const arm = chaise.side === -1 ? geometry.armL : geometry.armR;
    return { kind: 'closed', liters: storageLiters(chaise.x1 - chaise.x0 - arm - 0.09, chaise.cl - geometry.backD - 0.1, num(p, 'seatHeight') - 0.21) };
  },
  summary(p) {
    const g = couchGeometry(p);
    const cm = (m: number) => `${Math.round(m * 100)} cm`;
    const seat = g.seatX1 - g.seatX0, n = couchCushions(seat, p);
    const lines = [`Sitzfläche ${cm(seat)} · ${n} Kissen à ${cm(seat / n)} · ${couchSeats(g)} Sitzplätze`];
    if (g.chaises.length) lines.push(`Ottomane ${g.chaises.map((c) => `${cm(c.cl)} × ${cm(c.x1 - c.x0)}`).join(' und ')} (bleibt beim Verlängern gleich)`);
    return lines;
  },
  build(p, b) {
    const g = couchGeometry(p);
    const { W, D, L, armL, armR, backD } = g;
    const sh = num(p, 'seatHeight'), bh = num(p, 'backHeight');
    const fab = str(p, 'fabric', 'fabric_boucle');
    const hw = W / 2, hd = D / 2;
    const base = 0.04; // zurückgesetzter Sockel
    const cushionH = 0.15;

    // Kollision (bewusst einfach und konservativ)
    b.collider([-hw, 0, -hd], [hw, sh, hd], 'Sitzfläche');
    b.collider([-hw, 0, -hd], [hw, bh, -hd + backD + 0.05], 'Rückenlehne');
    for (const c of g.chaises) b.collider([c.x0, 0, hd - 0.01], [c.x1, sh, -hd + c.cl], 'Ottomane');

    // Sockel
    b.box([-hw + 0.04, 0, -hd + 0.04], [hw - 0.04, base, hd - 0.04], 'blackPlastic', { collide: false, cast: false });
    for (const c of g.chaises) b.box([c.x0 + 0.04, 0, hd - 0.05], [c.x1 - 0.04, base, -hd + c.cl - 0.04], 'blackPlastic', { collide: false, cast: false });

    // Polsterkorpus
    b.box([-hw, base, -hd], [hw, sh - cushionH + 0.02, hd], fab, { collide: false, radius: 0.04, segments: 4 });
    for (const c of g.chaises) b.box([c.x0, base, hd - 0.1], [c.x1, sh - cushionH + 0.02, -hd + c.cl], fab, { collide: false, radius: 0.04, segments: 4 });
    // Rückenrahmen
    b.box([-hw, base, -hd], [hw, bh - 0.1, -hd + backD], fab, { collide: false, radius: 0.06, segments: 4 });
    // Armlehnen
    const armH = sh + 0.17;
    const armSides: number[] = [];
    {
      if (armL > 0) armSides.push(-1);
      if (armR > 0) armSides.push(1);
      for (const s of armSides) {
        const armW = s < 0 ? armL : armR;
        const x0 = s < 0 ? -hw : hw - armW;
        const ch = g.chaises.find((c) => c.side === s); const zEnd = ch ? -hd + ch.cl : hd;
        b.box([x0, base, -hd], [x0 + armW, armH, zEnd], fab, { collide: false, radius: 0.06, segments: 4 });
        b.collider([x0, 0, -hd], [x0 + armW, armH, zEnd], 'Armlehne');
      }
    }

    // Sitzkissen Hauptteil
    const innerX0 = -hw + armL;
    const innerX1 = hw - armR;
    let seatX0 = innerX0, seatX1 = innerX1;
    for (const c of g.chaises) { if (c.side > 0) seatX1 = c.x0; else seatX0 = c.x1; }
    const seatW = seatX1 - seatX0;
    const n = couchCushions(seatW, p);
    const cw = seatW / n;
    for (let i = 0; i < n; i++) {
      const x0 = seatX0 + i * cw + 0.004, x1 = seatX0 + (i + 1) * cw - 0.004;
      b.box([x0, sh - cushionH, -hd + backD - 0.02], [x1, sh, hd - 0.005], fab, { collide: false, radius: 0.065, segments: 5 });
    }
    for (const c of g.chaises) {
      const x0 = c.side > 0 ? c.x0 + 0.004 : c.x0 + armL;
      const x1 = c.side > 0 ? c.x1 - armR : c.x1 - 0.004;
      b.box([x0, sh - cushionH, -hd + backD - 0.02], [x1, sh, -hd + c.cl - 0.005], fab, { collide: false, radius: 0.065, segments: 5 });
    }

    // Rückenkissen (leicht nach hinten geneigt)
    if (b.three) {
      const backs: [number, number][] = [];
      const bn = couchCushions(innerX1 - innerX0, p);
      const bw = (innerX1 - innerX0) / bn;
      for (let i = 0; i < bn; i++) backs.push([innerX0 + i * bw + 0.006, innerX0 + (i + 1) * bw - 0.006]);
      const cushionHgt = bh - sh + 0.06;
      for (const [x0, x1] of backs) {
        const w = x1 - x0;
        b.mesh(() => new RoundedBoxGeometry(w, cushionHgt, 0.2, 5, 0.07), fab, [(x0 + x1) / 2, sh + cushionHgt / 2 - 0.03, -hd + backD + 0.07], [-0.14, 0, 0]);
      }
      // Zierkissen
      const acc = str(p, 'accent');
      if (acc !== 'none') {
        const pillow = (x: number, rotZ: number, mat: string) =>
          b.mesh(() => new RoundedBoxGeometry(0.46, 0.44, 0.15, 5, 0.07), mat, [x, sh + 0.2, -hd + backD + 0.2], [-0.25, 0, rotZ]);
        pillow(innerX0 + 0.32, 0.12, acc);
        pillow(innerX0 + 0.62, -0.06, acc === fab ? acc : fab === 'fabric_boucle' ? 'fabric_teddy' : 'fabric_boucle');
        pillow(seatX1 - 0.34, -0.1, acc);
      }
      // Wurfdecke auf der Ottomane
      for (const c of g.chaises.slice(0, str(p, 'accent') === fab ? 0 : 1)) {
        const cx = (c.x0 + c.x1) / 2;
        b.mesh(() => new RoundedBoxGeometry(g.cw * 0.8, 0.04, 0.5, 3, 0.015), 'fabric_fleece', [cx, sh + 0.012, -hd + c.cl - 0.45], [0, 0.18, 0]);
      }
    }
  },

  anchors(p, ctx) {
    const g = couchGeometry(p);
    const sh = num(p, 'seatHeight');
    const eyeY = sh + ctx.userHeight * 0.38;
    const z = -g.D / 2 + Math.min(0.58, g.D * 0.55);
    const x0 = g.seatX0, x1 = g.seatX1;
    const n = couchSeats(g);
    const out: Anchor[] = [];
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * ((x1 - x0) / n);
      out.push({ kind: 'viewer', label: `Couch Sitzplatz ${i + 1}`, eye: [x, eyeY, z], look: [0, -0.05, 1], ignoreOwnTags: 'all' });
    }
    for (const [k, c] of g.chaises.entries()) {
      const cx = (c.x0 + c.x1) / 2;
      out.push({ kind: 'viewer', label: g.chaises.length > 1 ? `Ottomane ${k + 1} (halb liegend)` : 'Ottomane (halb liegend)', eye: [cx, sh + 0.55, -g.D / 2 + 0.45], look: [0, -0.1, 1], ignoreOwnTags: 'all' });
    }
    return out;
  },

  accessPoints(p) {
    const g = couchGeometry(p);
    const x0 = g.chaises.some((c) => c.side < 0) ? g.seatX0 : -g.W / 2, x1 = g.chaises.some((c) => c.side > 0) ? g.seatX1 : g.W / 2;
    return [{ label: 'Couch', pos: [(x0 + x1) / 2, g.D / 2 + 0.3], need: 0.35 }];
  },
};

export const armchair: FurnitureDef = {
  placement: { zone: 'free', prefer: ['facingDoor'], priority: 47 },
  type: 'armchair',
  label: 'Sessel',
  category: 'Wohnen',
  description: 'Gemütlicher Lounge-Sessel als Ergänzung zur geraden Couch.',
  defaultName: 'Sessel',
  wallGap: 0.03,
  params: [
    { key: 'width', label: 'Breite', type: 'number', unit: 'cm', min: 0.6, max: 1.1, step: 0.01, default: 0.86, group: 'Maße' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.6, max: 1.1, step: 0.01, default: 0.88, group: 'Maße' },
    { key: 'seatHeight', label: 'Sitzhöhe', type: 'number', unit: 'cm', min: 0.3, max: 0.5, step: 0.01, default: 0.41, group: 'Maße' },
    { key: 'backHeight', label: 'Rückenhöhe', type: 'number', unit: 'cm', min: 0.6, max: 1.1, step: 0.01, default: 0.78, group: 'Maße' },
    { key: 'fabric', label: 'Stoff', type: 'select', default: 'fabric_teddy', group: 'Material', options: FABRICS },
  ],
  build(p, b) {
    const W = num(p, 'width'), D = num(p, 'depth'), sh = num(p, 'seatHeight'), bh = num(p, 'backHeight');
    const fab = str(p, 'fabric');
    const hw = W / 2, hd = D / 2, arm = 0.15;
    b.collider([-hw, 0, -hd], [hw, sh, hd], 'Sitzfläche');
    b.collider([-hw, 0, -hd], [hw, bh, -hd + 0.22], 'Rückenlehne');
    b.collider([-hw, 0, -hd], [-hw + arm, sh + 0.2, hd], 'Armlehne');
    b.collider([hw - arm, 0, -hd], [hw, sh + 0.2, hd], 'Armlehne');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cylinder([sx * (hw - 0.07), 0.05, sz * (hd - 0.07)], 0.018, 0.1, 'oak', { rTop: 0.024, collide: false });
    b.box([-hw, 0.1, -hd], [hw, sh - 0.1, hd], fab, { collide: false, radius: 0.05, segments: 4 });
    b.box([-hw, 0.1, -hd], [hw, bh, -hd + 0.2], fab, { collide: false, radius: 0.08, segments: 5 });
    b.box([-hw, 0.1, -hd], [-hw + arm, sh + 0.2, hd], fab, { collide: false, radius: 0.07, segments: 5 });
    b.box([hw - arm, 0.1, -hd], [hw, sh + 0.2, hd], fab, { collide: false, radius: 0.07, segments: 5 });
    b.box([-hw + arm + 0.005, sh - 0.12, -hd + 0.18], [hw - arm - 0.005, sh, hd - 0.005], fab, { collide: false, radius: 0.06, segments: 5 });
  },
  anchors(p, ctx) {
    const D = num(p, 'depth'), sh = num(p, 'seatHeight');
    return [{ kind: 'viewer', label: 'Sessel', eye: [0, sh + ctx.userHeight * 0.4, -D / 2 + 0.42], look: [0, -0.05, 1], ignoreOwnTags: 'all' }];
  },
  accessPoints(p) {
    return [{ label: 'Sessel', pos: [0, num(p, 'depth') / 2 + 0.3], need: 0.35 }];
  },
};

export const officeChair: FurnitureDef = {
  type: 'officeChair',
  label: 'Bürostuhl',
  category: 'Bestand',
  owned: true,
  description: 'Drehstuhl mit Fußkreuz. Vorderseite zeigt in Blickrichtung des Sitzenden.',
  defaultName: 'Bürostuhl',
  params: [
    { key: 'seatHeight', label: 'Sitzhöhe', type: 'number', unit: 'cm', min: 0.4, max: 0.6, step: 0.005, default: 0.48, group: 'Maße', slider: true },
    { key: 'color', label: 'Farbe', type: 'select', default: 'mesh_black', group: 'Material', options: [{ value: 'mesh_black', label: 'Schwarz' }, { value: 'fabric_charcoal', label: 'Anthrazit' }, { value: 'fabric_fleece', label: 'Hellgrau' }] },
  ],
  build(p, b) {
    const sh = num(p, 'seatHeight');
    const col = str(p, 'color', 'mesh_black');
    b.collider([-0.33, 0, -0.33], [0.33, 0.11, 0.33], 'Fußkreuz');
    b.collider([-0.26, sh - 0.06, -0.25], [0.26, sh + 0.05, 0.27], 'Sitz');
    b.collider([-0.24, sh + 0.1, -0.33], [0.24, sh + 0.68, -0.22], 'Lehne');
    b.collider([-0.3, sh + 0.05, -0.16], [0.3, sh + 0.25, 0.12], 'Armlehnen');
    if (b.three) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const r = 0.3;
        b.mesh(() => new THREE.BoxGeometry(r, 0.03, 0.04), 'blackPlastic', [Math.sin(a) * r * 0.5, 0.075, Math.cos(a) * r * 0.5], [0, a + Math.PI / 2, 0]);
        b.mesh(() => new THREE.SphereGeometry(0.028, 12, 8), 'blackPlastic', [Math.sin(a) * r, 0.03, Math.cos(a) * r]);
      }
    }
    b.cylinder([0, 0.08, 0], 0.035, 0.05, 'blackPlastic', { collide: false });
    b.cylinder([0, (0.1 + sh - 0.06) / 2, 0], 0.016, sh - 0.16, 'chrome', { collide: false });
    b.box([-0.25, sh - 0.05, -0.24], [0.25, sh + 0.04, 0.26], col, { collide: false, radius: 0.035, segments: 4 });
    b.box([-0.03, sh - 0.04, -0.3], [0.03, sh + 0.22, -0.26], 'blackPlastic', { collide: false });
    b.mesh(() => new RoundedBoxGeometry(0.46, 0.56, 0.05, 4, 0.02), col, [0, sh + 0.4, -0.27], [0.12, 0, 0]);
    for (const sx of [-1, 1]) {
      b.box([sx * 0.27 - 0.015, sh, -0.08], [sx * 0.27 + 0.015, sh + 0.2, -0.04], 'blackPlastic', { collide: false });
      b.box([sx * 0.27 - 0.04, sh + 0.2, -0.14], [sx * 0.27 + 0.04, sh + 0.23, 0.1], 'blackPlastic', { collide: false, radius: 0.012 });
    }
  },
  anchors(p, ctx) {
    const sh = num(p, 'seatHeight');
    return [{ kind: 'viewer', label: 'Bürostuhl', eye: [0, sh + ctx.userHeight * 0.43, -0.05], look: [0, -0.1, 1], ignoreOwnTags: 'all' }];
  },
};
