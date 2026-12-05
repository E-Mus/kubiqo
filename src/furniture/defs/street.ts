/**
 * „Punkige“ Möbel: Truhe, Obstkisten, Vorhang und Fundstücke von Straße & Baustelle.
 */
import * as THREE from 'three';
import type { Params, V2, V3 } from '../../core/types';
import type { ClearZone, FurnitureDef, LightPattern, LightSpec } from '../types';
import type { PartBuilder } from '../builder';
import { bool, num, storageLiters, str } from '../types';
import { CURTAIN_FABRICS, curtainRun } from './curtain';
import { barrierPanel } from './barrier';

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const deg = (d: number) => (d * Math.PI) / 180;

export const WARN_COLORS: Record<string, number> = { amber: 0xffa000, red: 0xff2200, green: 0x22ff55, blue: 0x2a6bff, white: 0xfff4e0 };
const WARN_COLORS_OPTS = [{ value: 'amber', label: 'Gelb/Orange' }, { value: 'red', label: 'Rot' }, { value: 'green', label: 'Grün' }, { value: 'blue', label: 'Blau' }, { value: 'white', label: 'Weiß' }];
const PATTERNS = [{ value: 'steady', label: 'Dauerlicht' }, { value: 'blink', label: 'Blinken' }, { value: 'flash', label: 'Doppelblitz' }, { value: 'pulse', label: 'Atmen' }, { value: 'chase', label: 'Lauflicht (mit Nachbarn)' }, { value: 'random', label: 'Zufall' }];

// ---------------------------------------------------------------------------
// Truhe (statt Couchtisch)
// ---------------------------------------------------------------------------
export const chest: FurnitureDef = {
  type: 'chest',
  label: 'Truhe',
  category: 'Wohnen',
  description: 'Große alte Holztruhe als Couchtisch und Stauraum – Deckel klappt nach hinten auf.',
  defaultName: 'Truhe',
  storage(p) {
    const height = num(p, 'height');
    return { kind: 'closed', liters: storageLiters(num(p, 'width') - 0.044, num(p, 'depth') - 0.044, height - Math.min(0.09, height * 0.2) - 0.022) };
  },
  variants: [
    { group: 'Ausführung', label: 'Alte Truhe', params: { style: 'old' } },
    { group: 'Ausführung', label: 'Militärkiste', params: { style: 'army' } },
    { group: 'Ausführung', label: 'Werkzeugkiste', params: { style: 'tool' } },
    { group: 'Deckel', label: 'Zu', params: { lidOpen: 0 } },
    { group: 'Deckel', label: 'Offen', params: { lidOpen: 95 } },
  ],
  params: [
    { key: 'width', label: 'Breite', type: 'number', unit: 'cm', min: 0.6, max: 1.6, step: 0.01, default: 1.05, group: 'Maße' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.35, max: 0.9, step: 0.01, default: 0.58, group: 'Maße' },
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 0.3, max: 0.7, step: 0.01, default: 0.48, group: 'Maße' },
    { key: 'style', label: 'Ausführung', type: 'select', default: 'old', group: 'Material', options: [{ value: 'old', label: 'Alte Holztruhe mit Eisenbeschlägen' }, { value: 'army', label: 'Militärkiste oliv' }, { value: 'tool', label: 'Baustellen-Werkzeugkiste' }] },
    { key: 'lidOpen', label: 'Deckel offen', type: 'number', unit: 'deg', min: 0, max: 100, step: 5, default: 0, group: 'Deckel', slider: true },
  ],
  build(p, b) {
    const W = num(p, 'width'), D = num(p, 'depth'), H = num(p, 'height');
    const st = str(p, 'style');
    const body = st === 'army' ? 'armyGreen' : st === 'tool' ? 'floodHousing' : 'chestWood';
    const metal = st === 'tool' ? 'galvanized' : 'iron';
    const hw = W / 2, hd = D / 2;
    const lidH = Math.min(0.09, H * 0.2);
    const boxTop = H - lidH;
    b.box([-hw, 0, -hd], [hw, boxTop, hd], body, { tag: 'Truhe', grain: 'x', radius: 0.006 });
    // Eisenbänder und Eckbeschläge
    for (const x of [-hw * 0.6, hw * 0.6]) b.box([x - 0.025, 0.02, -hd - 0.003], [x + 0.025, boxTop, hd + 0.003], metal, { collide: false });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x0 = sx > 0 ? hw - 0.05 : -hw - 0.004, x1 = sx > 0 ? hw + 0.004 : -hw + 0.05;
      const z0 = sz > 0 ? hd - 0.05 : -hd - 0.004, z1 = sz > 0 ? hd + 0.004 : -hd + 0.05;
      b.box([x0, 0, z0], [x1, 0.06, z1], metal, { collide: false });
      b.box([x0, boxTop - 0.05, z0], [x1, boxTop, z1], metal, { collide: false });
    }
    for (const sx of [-1, 1]) b.cylinder([sx * (hw + 0.012), boxTop * 0.7, 0], 0.035, 0.012, metal, { axis: 'x', collide: false });
    // Deckel – dreht um die hintere Oberkante
    const a = deg(num(p, 'lidOpen'));
    b.sub([0, boxTop, -hd], 0, (s) => {
      if (s.group) s.group.rotation.x = -a;
      s.box([-hw - 0.006, 0, 0], [hw + 0.006, lidH, D + 0.006], body, { grain: 'x', radius: 0.008, collide: false });
      for (const x of [-hw * 0.6, hw * 0.6]) s.box([x - 0.026, -0.002, -0.003], [x + 0.026, lidH + 0.003, D + 0.009], metal, { collide: false });
      s.box([-0.04, lidH * 0.2, D + 0.006], [0.04, lidH * 0.9, D + 0.016], 'brass', { collide: false });
    }, 'none');
    // Kollision Deckel (geschlossen bzw. aufgeklappt)
    if (a < deg(10)) b.collider([-hw, boxTop, -hd], [hw, H, hd], 'Deckel');
    else b.collider([-hw, boxTop, -hd - lidH], [hw, boxTop + Math.sin(a) * D + lidH, -hd + Math.cos(a) * D + lidH], 'Deckel');
  },
  clearZones(p) {
    const W = num(p, 'width'), D = num(p, 'depth'), H = num(p, 'height');
    const poly: V2[] = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]];
    return [{ label: 'Deckel der Truhe', polygon: poly, yMin: H + 0.01, yMax: H + D }];
  },
};

// ---------------------------------------------------------------------------
// Obstkisten-Regal (statt Sideboard)
// ---------------------------------------------------------------------------
export function crateGrid(p: Params) {
  const cols = Math.round(num(p, 'cols', 3)), rows = Math.round(num(p, 'rows', 1));
  const cw = num(p, 'crateLength', 0.5), ch = num(p, 'crateHeight', 0.3), cd = num(p, 'crateDepth', 0.4);
  return { cols, rows, cw, ch, cd, W: cols * cw, H: rows * ch, D: cd };
}

export const crateShelf: FurnitureDef = {
  type: 'crateShelf',
  label: 'Obstkisten-Regal',
  category: 'Heimkino',
  description: 'Gestapelte Holz-Obstkisten auf der Seite, offen nach vorne – als Lowboard unter der Projektionsfläche oder als Regalwand.',
  defaultName: 'Obstkisten',
  storage(p) {
    const { cols, rows, cw, ch, cd } = crateGrid(p);
    return { kind: 'shelf', liters: storageLiters(cols * (cw - 0.035), cd - 0.018, rows * (ch - 0.035)) };
  },
  wallGap: 0.01,
  variants: [
    { group: 'Stapel', label: 'Lowboard 4 × 1', params: { cols: 4, rows: 1 } },
    { group: 'Stapel', label: 'Lowboard 4 × 2', params: { cols: 4, rows: 2 } },
    { group: 'Stapel', label: 'Bank 3 × 1', params: { cols: 3, rows: 1 } },
    { group: 'Stapel', label: 'Turm 1 × 5', params: { cols: 1, rows: 5 } },
    { group: 'Stapel', label: 'Regalwand 4 × 5', params: { cols: 4, rows: 5 } },
    { group: 'Stil', label: 'Ordentlich', params: { jitter: false, painted: false } },
    { group: 'Stil', label: 'Wild & bunt', params: { jitter: true, painted: true } },
  ],
  params: [
    { key: 'cols', label: 'Kisten nebeneinander', type: 'number', unit: '', min: 1, max: 8, step: 1, default: 4, group: 'Stapel' },
    { key: 'rows', label: 'Kisten übereinander', type: 'number', unit: '', min: 1, max: 6, step: 1, default: 1, group: 'Stapel' },
    { key: 'crateLength', label: 'Kiste Breite', type: 'number', unit: 'cm', min: 0.3, max: 0.7, step: 0.01, default: 0.5, group: 'Kiste', assumption: true },
    { key: 'crateHeight', label: 'Kiste Höhe', type: 'number', unit: 'cm', min: 0.2, max: 0.5, step: 0.01, default: 0.3, group: 'Kiste', assumption: true },
    { key: 'crateDepth', label: 'Kiste Tiefe', type: 'number', unit: 'cm', min: 0.2, max: 0.5, step: 0.01, default: 0.4, group: 'Kiste', assumption: true },
    { key: 'jitter', label: 'Schief gestapelt', type: 'boolean', default: true, group: 'Stil' },
    { key: 'painted', label: 'Einzelne Kisten bunt', type: 'boolean', default: true, group: 'Stil' },
    { key: 'fill', label: 'Platten, Bücher & Kram', type: 'boolean', default: true, group: 'Stil' },
    { key: 'seed', label: 'Zufall', type: 'number', unit: '', min: 1, max: 99, step: 1, default: 7, group: 'Stil' },
  ],
  build(p, b) {
    const g = crateGrid(p);
    const hw = g.W / 2, hd = g.D / 2;
    b.collider([-hw - 0.01, 0, -hd - 0.01], [hw + 0.01, g.H + 0.01, hd + 0.01], 'Obstkisten');
    if (!b.three) return;
    const R = rng(Math.round(num(p, 'seed')) * 97 + g.cols * 7 + g.rows);
    const jit = bool(p, 'jitter');
    const paints = ['crate_red', 'crate_yellow', 'crate_green', 'crate_blue'];
    const fills = ['book_a', 'book_b', 'book_c', 'book_d', 'book_e', 'blackPlastic'];
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
      const cx = -hw + (c + 0.5) * g.cw + (jit ? (R() - 0.5) * 0.02 : 0);
      const cz = jit ? (R() - 0.5) * 0.03 : 0;
      const rot = jit ? (R() - 0.5) * deg(3) : 0;
      const mat = bool(p, 'painted') && R() < 0.22 ? paints[Math.floor(R() * paints.length)] : R() < 0.35 ? 'weatheredWood' : 'crateWood';
      b.sub([cx, r * g.ch, cz], rot, (s) => {
        const w = g.cw - 0.006, h = g.ch - 0.004, d = g.cd;
        const e = 0.018, t = 0.009;
        // Stirnbretter (massiv) links/rechts
        s.box([-w / 2, 0, -d / 2], [-w / 2 + e, h, d / 2], mat, { collide: false, grain: 'z' });
        s.box([w / 2 - e, 0, -d / 2], [w / 2, h, d / 2], mat, { collide: false, grain: 'z' });
        // Latten oben/unten (je 3) und Rückseite (Kistenboden, 3 Latten)
        for (const y0 of [0, h - t]) for (let k = 0; k < 3; k++) {
          const z0 = -d / 2 + k * (d / 3) + 0.006, z1 = z0 + d / 3 - 0.018;
          s.box([-w / 2 + e, y0, z0], [w / 2 - e, y0 + t, z1], mat, { collide: false, grain: 'x' });
        }
        for (let k = 0; k < 3; k++) {
          const y0 = t + k * ((h - 2 * t) / 3) + 0.006, y1 = y0 + (h - 2 * t) / 3 - 0.02;
          s.box([-w / 2 + e, y0, -d / 2], [w / 2 - e, y1, -d / 2 + t], mat, { collide: false, grain: 'x' });
        }
        // Grifflöcher als dunkle Schlitze
        for (const sx of [-1, 1]) s.box([sx * (w / 2) - 0.0012, h * 0.55, -0.05], [sx * (w / 2) + 0.0012, h * 0.7, 0.05], 'shadowGap', { collide: false });
        // Inhalt
        if (bool(p, 'fill') && R() < 0.75) {
          let x = -w / 2 + e + 0.01;
          const kind = R();
          while (x < w / 2 - e - 0.03) {
            const bw = kind < 0.4 ? 0.006 : 0.02 + R() * 0.025;
            const bh = kind < 0.4 ? Math.min(h - 2 * t - 0.01, 0.31) : Math.min(h - 2 * t - 0.01, 0.15 + R() * 0.1);
            const bd = kind < 0.4 ? Math.min(d - 0.03, 0.31) : 0.14 + R() * 0.08;
            s.box([x, t, -d / 2 + t + 0.005], [x + bw, t + bh, -d / 2 + t + 0.005 + bd], kind < 0.4 ? (R() < 0.5 ? 'blackPlastic' : fills[Math.floor(R() * 5)]) : fills[Math.floor(R() * 5)], { collide: false });
            x += bw + (kind < 0.4 ? 0.004 : 0.003);
            if (R() < 0.05) x += 0.06;
          }
        }
      }, 'none');
    }
  },
  accessPoints(p) {
    return [{ label: 'Obstkisten', pos: [0, crateGrid(p).D / 2 + 0.45], need: 0.35 }];
  },
};

// ---------------------------------------------------------------------------
// Fenstervorhang
// ---------------------------------------------------------------------------
export const windowCurtain: FurnitureDef = {
  type: 'windowCurtain',
  label: 'Vorhang',
  category: 'Deko',
  description: 'Vorhangstange mit zwei Schals – vor Fenster oder Balkontür. Auch als Bauplane oder Absperrnetz.',
  defaultName: 'Vorhang',
  wallGap: 0.1,
  variants: [
    { group: 'Stoff', label: 'Leinen', params: { fabric: 'curtain_linen' } },
    { group: 'Stoff', label: 'Voile', params: { fabric: 'curtain_sheer' } },
    { group: 'Stoff', label: 'Samt', params: { fabric: 'curtain_velvet' } },
    { group: 'Stoff', label: 'Verdunklung', params: { fabric: 'curtain_black' } },
    { group: 'Stoff', label: 'Bauplane', params: { fabric: 'curtain_tarpBlue' } },
    { group: 'Stoff', label: 'Absperrnetz', params: { fabric: 'curtain_netOrange' } },
    { group: 'Zustand', label: 'Offen', params: { closed: 0 } },
    { group: 'Zustand', label: 'Halb', params: { closed: 0.5 } },
    { group: 'Zustand', label: 'Zu', params: { closed: 1 } },
  ],
  params: [
    { key: 'width', label: 'Stangenbreite', type: 'number', unit: 'cm', min: 0.6, max: 3.6, step: 0.01, default: 1.7, group: 'Maße' },
    { key: 'rodHeight', label: 'Höhe Stange', type: 'number', unit: 'cm', min: 1.5, max: 3.0, step: 0.01, default: 2.9, group: 'Maße', hint: 'Fenster und Balkontür enden bei 275 cm' },
    { key: 'dropTo', label: 'Länge', type: 'select', default: 'floor', group: 'Maße', options: [{ value: 'floor', label: 'Bis zum Boden' }, { value: 'sill', label: 'Bis zur Fensterbank' }, { value: 'custom', label: 'Bis Höhe (frei)' }] },
    { key: 'bottomHeight', label: 'Unterkante (frei)', type: 'number', unit: 'cm', min: 0.02, max: 2.8, step: 0.01, default: 2.2, group: 'Maße', hint: 'z. B. knapp über der Matratze als Sichtschutz fürs Hochbett' },
    { key: 'ceilingTrack', label: 'Deckenschiene statt Wandträger', type: 'boolean', default: false, group: 'Maße' },
    { key: 'closed', label: 'Zugezogen', type: 'number', unit: '', min: 0, max: 1, step: 0.05, default: 0, group: 'Stoff', slider: true, hint: '0 = offen, 1 = ganz zu' },
    { key: 'fabric', label: 'Stoff', type: 'select', default: 'curtain_linen', group: 'Stoff', options: CURTAIN_FABRICS },
    { key: 'split', label: 'Zwei Schals', type: 'boolean', default: true, group: 'Stoff' },
  ],
  build(p, b, ctx) {
    const W = num(p, 'width'), top = num(p, 'rodHeight');
    const drop = str(p, 'dropTo');
    const bottom = drop === 'sill' ? 0.8 : drop === 'custom' ? Math.min(top - 0.1, num(p, 'bottomHeight', 2.2)) : 0.015;
    const track = bool(p, 'ceilingTrack');
    curtainRun(b, [-W / 2, 0, 0], [W / 2, 0, 0], top, bottom, num(p, 'closed'), str(p, 'fabric', 'curtain_linen'), { split: bool(p, 'split'), rod: !track });
    if (track) {
      const c = ctx?.ceiling ?? 3.02;
      b.box([-W / 2, top + 0.015, -0.015], [W / 2, top + 0.035, 0.015], 'whiteMetal', { collide: false, grain: 'x' });
      for (let x = -W / 2 + 0.1; x <= W / 2 - 0.1 + 1e-6; x += Math.max(0.4, (W - 0.2) / Math.max(1, Math.round((W - 0.2) / 0.8)))) b.box([x - 0.01, top + 0.035, -0.01], [x + 0.01, c, 0.01], 'whiteMetal', { collide: false });
    } else for (const sx of [-1, 1]) b.box([sx * (W / 2 + 0.03) - 0.012, top + 0.005, -0.1], [sx * (W / 2 + 0.03) + 0.012, top + 0.035, 0.005], 'blackMetal', { collide: false });
  },
};

// ---------------------------------------------------------------------------
// Baustelle & Straße
// ---------------------------------------------------------------------------
export const trafficCone: FurnitureDef = {
  type: 'trafficCone',
  label: 'Leitkegel',
  category: 'Baustelle',
  description: 'Pylone mit Reflexstreifen – optional mit gelber Baustellenleuchte obendrauf (leuchtet bei Kunstlicht).',
  defaultName: 'Leitkegel',
  params: [
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 0.3, max: 1.0, step: 0.01, default: 0.75, group: 'Maße' },
    { key: 'beacon', label: 'Warnleuchte', type: 'boolean', default: true, group: 'Licht' },
    { key: 'beaconColor', label: 'Farbe', type: 'select', default: 'amber', group: 'Licht', options: WARN_COLORS_OPTS },
    { key: 'pattern', label: 'Programm', type: 'select', default: 'blink', group: 'Licht', options: PATTERNS },
    { key: 'speed', label: 'Tempo (Hz)', type: 'number', unit: '', min: 0.1, max: 4, step: 0.1, default: 1, group: 'Licht' },
    { key: 'phase', label: 'Versatz', type: 'number', unit: '', min: 0, max: 1, step: 0.05, default: 0, group: 'Licht', hint: 'Verschiebt den Takt gegenüber anderen Leuchten' },
  ],
  build(p, b) {
    const H = num(p, 'height');
    const base = 0.19 * (H / 0.75) + 0.05;
    b.collider([-base, 0, -base], [base, 0.04, base], 'Fuß');
    b.collider([-base * 0.7, 0.04, -base * 0.7], [base * 0.7, H, base * 0.7], 'Kegel');
    b.box([-base, 0, -base], [base, 0.035, base], 'rubberBlack', { collide: false, radius: 0.01 });
    const r0 = base * 0.72, r1 = 0.03;
    const rAt = (y: number) => r0 + (r1 - r0) * (y / H);
    b.cylinder([0, 0.035 + (H - 0.035) / 2, 0], r0, H - 0.035, 'coneOrange', { rTop: r1, collide: false, seg: 32 });
    for (const [y0, y1] of [[0.45, 0.58], [0.66, 0.74]] as const) {
      const ya = H * y0, yb = H * y1;
      b.cylinder([0, (ya + yb) / 2, 0], rAt(ya) + 0.002, yb - ya, 'reflectWhite', { rTop: rAt(yb) + 0.002, collide: false, seg: 32 });
    }
    if (bool(p, 'beacon')) {
      b.collider([-0.1, H, -0.06], [0.1, H + 0.2, 0.06], 'Warnleuchte');
      b.box([-0.08, H - 0.02, -0.04], [0.08, H + 0.04, 0.04], 'floodHousing', { collide: false, radius: 0.01 });
      b.cylinder([0, H + 0.11, 0.0], 0.085, 0.03, 'warnLens', { axis: 'z', collide: false, seg: 32, glow: 'lamp' });
      b.cylinder([0, H + 0.11, -0.022], 0.09, 0.016, 'blackPlastic', { axis: 'z', collide: false, seg: 32 });
    }
  },
  lights(p) {
    if (!bool(p, 'beacon')) return [];
    return [{ pos: [0, num(p, 'height') + 0.12, 0.05], color: WARN_COLORS[str(p, 'beaconColor', 'amber')] ?? 0xffa000, intensity: 1.4, distance: 4, group: 'warning', glow: 'lamp', anim: { pattern: str(p, 'pattern', 'blink') as LightPattern, speed: num(p, 'speed', 1), phase: num(p, 'phase') } }];
  },
};

export const cableDrum: FurnitureDef = {
  type: 'cableDrum',
  label: 'Kabeltrommel',
  category: 'Baustelle',
  description: 'Holz-Kabeltrommel als Beistell- oder Couchtisch, mit Kabelresten.',
  defaultName: 'Kabeltrommel',
  params: [
    { key: 'diameter', label: 'Durchmesser', type: 'number', unit: 'cm', min: 0.4, max: 1.2, step: 0.01, default: 0.8, group: 'Maße' },
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 0.3, max: 0.8, step: 0.01, default: 0.5, group: 'Maße' },
    { key: 'cable', label: 'Kabelrest', type: 'select', default: 'orange', group: 'Material', options: [{ value: 'none', label: 'Kein Kabel' }, { value: 'orange', label: 'Orange' }, { value: 'black', label: 'Schwarz' }] },
  ],
  build(p, b) {
    const Dm = num(p, 'diameter'), H = num(p, 'height'), r = Dm / 2;
    b.collider([-r, 0, -r * 0.72], [r, H, r * 0.72], 'Trommel');
    b.collider([-r * 0.72, 0, -r], [r * 0.72, H, r], 'Trommel');
    const t = 0.035;
    b.cylinder([0, t / 2, 0], r, t, 'plywood', { collide: false, seg: 48 });
    b.cylinder([0, H - t / 2, 0], r, t, 'plywood', { collide: false, seg: 48 });
    b.cylinder([0, H / 2, 0], r * 0.42, H - 2 * t, 'pine', { collide: false, seg: 32 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.cylinder([Math.cos(a) * r * 0.6, H / 2, Math.sin(a) * r * 0.6], 0.008, H, 'iron', { collide: false, seg: 8 });
    }
    const cab = str(p, 'cable');
    if (cab !== 'none' && b.three) {
      const mat = cab === 'black' ? 'cableBlack' : 'cableOrange';
      const n = Math.floor((H - 2 * t) / 0.024);
      for (let i = 0; i < Math.min(n, 6); i++) b.mesh(() => new THREE.TorusGeometry(r * 0.42 + 0.012, 0.012, 8, 48), mat, [0, t + 0.012 + i * 0.024, 0], [Math.PI / 2, 0, 0]);
    }
  },
};

export const pallet: FurnitureDef = {
  type: 'pallet',
  label: 'Europalette',
  category: 'Baustelle',
  description: 'Gestapelte Europaletten (120 × 80 × 14,4 cm) – als Podest, Bank oder Tisch, optional mit Polster.',
  defaultName: 'Paletten',
  params: [
    { key: 'count', label: 'Anzahl gestapelt', type: 'number', unit: '', min: 1, max: 6, step: 1, default: 2, group: 'Stapel' },
    { key: 'cushion', label: 'Polster oben', type: 'select', default: 'none', group: 'Stapel', options: [{ value: 'none', label: 'Kein Polster' }, { value: 'fabric_charcoal', label: 'Anthrazit' }, { value: 'fabric_rust', label: 'Rost' }, { value: 'fabric_boucle', label: 'Bouclé' }] },
  ],
  build(p, b) {
    const n = Math.round(num(p, 'count'));
    const L = 1.2, Wd = 0.8, Hp = 0.144;
    const cush = str(p, 'cushion');
    const topY = n * Hp + (cush !== 'none' ? 0.12 : 0);
    b.collider([-L / 2, 0, -Wd / 2], [L / 2, topY, Wd / 2], 'Paletten');
    if (!b.three) return;
    const R = rng(n * 13 + 5);
    for (let i = 0; i < n; i++) {
      const y = i * Hp;
      const jx = (R() - 0.5) * 0.02, jz = (R() - 0.5) * 0.02;
      b.sub([jx, y, jz], (R() - 0.5) * deg(2), (s) => {
        const wood = R() < 0.4 ? 'weatheredWood' : 'pine';
        // Bodenbretter (3, längs)
        for (const z of [-0.4 + 0.05, 0, 0.4 - 0.05]) s.box([-0.6, 0, z - 0.05], [0.6, 0.022, z + 0.05], wood, { collide: false, grain: 'x' });
        // Klötze (9)
        for (const x of [-0.6 + 0.0725, 0, 0.6 - 0.0725]) for (const z of [-0.4 + 0.05, 0, 0.4 - 0.05]) s.box([x - 0.0725, 0.022, z - 0.05], [x + 0.0725, 0.1, z + 0.05], wood, { collide: false, grain: 'y' });
        // Querbretter (3)
        for (const x of [-0.6 + 0.0725, 0, 0.6 - 0.0725]) s.box([x - 0.0725, 0.1, -0.4], [x + 0.0725, 0.122, 0.4], wood, { collide: false, grain: 'z' });
        // Deckbretter (5)
        const zs: [number, number][] = [[-0.4, -0.255], [-0.21, -0.11], [-0.0725, 0.0725], [0.11, 0.21], [0.255, 0.4]];
        for (const [z0, z1] of zs) s.box([-0.6, 0.122, z0], [0.6, 0.144, z1], wood, { collide: false, grain: 'x' });
      }, 'none');
    }
    if (cush !== 'none') b.box([-0.58, n * Hp, -0.38], [0.58, n * Hp + 0.12, 0.38], cush, { collide: false, radius: 0.05, segments: 4 });
  },
};

export const beerCrate: FurnitureDef = {
  type: 'beerCrate',
  label: 'Getränkekiste',
  category: 'Baustelle',
  description: 'Gestapelte Getränkekisten (40 × 30 × 31 cm) – als Hocker, Nachttisch oder Regal.',
  defaultName: 'Getränkekisten',
  params: [
    { key: 'count', label: 'Anzahl gestapelt', type: 'number', unit: '', min: 1, max: 6, step: 1, default: 2, group: 'Stapel' },
    { key: 'color', label: 'Farbe', type: 'select', default: 'mixed', group: 'Stapel', options: [{ value: 'mixed', label: 'Gemischt' }, { value: 'crate_red', label: 'Rot' }, { value: 'crate_green', label: 'Grün' }, { value: 'crate_yellow', label: 'Gelb' }, { value: 'crate_blue', label: 'Blau' }, { value: 'crate_black', label: 'Schwarz' }] },
    { key: 'bottles', label: 'Flaschen in der oberen Kiste', type: 'boolean', default: true, group: 'Stapel' },
    { key: 'cushion', label: 'Sitzkissen', type: 'boolean', default: false, group: 'Stapel' },
  ],
  build(p, b) {
    const n = Math.round(num(p, 'count'));
    const L = 0.4, Wd = 0.3, H = 0.31;
    const top = n * H + (bool(p, 'cushion') ? 0.06 : 0);
    b.collider([-L / 2, 0, -Wd / 2], [L / 2, top, Wd / 2], 'Kisten');
    if (!b.three) return;
    const R = rng(n * 31 + 3);
    const colors = ['crate_red', 'crate_green', 'crate_yellow', 'crate_blue', 'crate_black'];
    for (let i = 0; i < n; i++) {
      const mat = str(p, 'color') === 'mixed' ? colors[Math.floor(R() * colors.length)] : str(p, 'color');
      b.sub([(R() - 0.5) * 0.015, i * H, (R() - 0.5) * 0.015], (R() - 0.5) * deg(4), (s) => {
        const t = 0.012;
        s.box([-L / 2, 0, -Wd / 2], [L / 2, 0.012, Wd / 2], mat, { collide: false });
        s.box([-L / 2, 0, -Wd / 2], [L / 2, H, -Wd / 2 + t], mat, { collide: false, radius: 0.004 });
        s.box([-L / 2, 0, Wd / 2 - t], [L / 2, H, Wd / 2], mat, { collide: false, radius: 0.004 });
        s.box([-L / 2, 0, -Wd / 2], [-L / 2 + t, H, Wd / 2], mat, { collide: false, radius: 0.004 });
        s.box([L / 2 - t, 0, -Wd / 2], [L / 2, H, Wd / 2], mat, { collide: false, radius: 0.004 });
        for (const sx of [-1, 1]) s.box([sx * L / 2 - 0.002, H - 0.09, -0.06], [sx * L / 2 + 0.002, H - 0.04, 0.06], 'shadowGap', { collide: false });
        if (i === n - 1 && bool(p, 'bottles') && !bool(p, 'cushion')) {
          for (let ix = 0; ix < 5; ix++) for (let iz = 0; iz < 4; iz++) {
            if (R() < 0.15) continue;
            const x = -L / 2 + (ix + 0.5) * (L / 5), z = -Wd / 2 + (iz + 0.5) * (Wd / 4);
            s.cylinder([x, 0.14, z], 0.031, 0.26, 'bottleBrown', { collide: false, seg: 12 });
            s.cylinder([x, 0.3, z], 0.013, 0.05, 'bottleBrown', { collide: false, seg: 10, rTop: 0.012 });
            s.cylinder([x, 0.328, z], 0.014, 0.006, 'capGold', { collide: false, seg: 10 });
          }
        }
      }, 'none');
    }
    if (bool(p, 'cushion')) b.box([-L / 2 + 0.01, n * H, -Wd / 2 + 0.01], [L / 2 - 0.01, n * H + 0.06, Wd / 2 - 0.01], 'fabric_rust', { collide: false, radius: 0.025 });
  },
};

export const scaffoldShelf: FurnitureDef = {
  type: 'scaffoldShelf',
  label: 'Gerüstbohlen-Regal',
  category: 'Baustelle',
  description: 'Gerüstbohlen auf gestapelten Ziegeln oder Hohlblocksteinen – grobes, flexibles Regal.',
  defaultName: 'Bohlenregal',
  wallGap: 0.01,
  params: [
    { key: 'length', label: 'Bohlenlänge', type: 'number', unit: 'cm', min: 0.8, max: 3.0, step: 0.01, default: 1.8, group: 'Maße' },
    { key: 'levels', label: 'Ebenen', type: 'number', unit: '', min: 1, max: 6, step: 1, default: 3, group: 'Maße' },
    { key: 'spacer', label: 'Abstandhalter', type: 'select', default: 'bricks', group: 'Material', options: [{ value: 'bricks', label: 'Ziegel' }, { value: 'blocks', label: 'Hohlblocksteine' }] },
    { key: 'books', label: 'Bücher', type: 'boolean', default: true, group: 'Material' },
  ],
  build(p, b) {
    const L = num(p, 'length'), n = Math.round(num(p, 'levels'));
    const bw = 0.3, bt = 0.045;
    const blocks = str(p, 'spacer') === 'blocks';
    const gap = blocks ? 0.238 : 0.071 * 4;
    const H = n * (gap + bt);
    b.collider([-L / 2, 0, -bw / 2], [L / 2, H, bw / 2], 'Regal');
    if (!b.three) return;
    const R = rng(Math.round(L * 100) + n);
    const supports = L > 1.4 ? [-L / 2 + 0.22, 0, L / 2 - 0.22] : [-L / 2 + 0.22, L / 2 - 0.22];
    for (let i = 0; i < n; i++) {
      const y0 = i * (gap + bt);
      for (const x of supports) {
        if (blocks) b.box([x - 0.12, y0, -0.12], [x + 0.12, y0 + gap, 0.12], 'concreteBlock', { collide: false });
        else for (let k = 0; k < 4; k++) {
          const jx = (R() - 0.5) * 0.01;
          b.box([x - 0.12 + jx, y0 + k * 0.071, -0.0575], [x + 0.12 + jx, y0 + (k + 1) * 0.071 - 0.004, 0.0575], 'brickRed', { collide: false });
        }
      }
      const yb = y0 + gap;
      b.box([-L / 2, yb, -bw / 2], [L / 2, yb + bt, bw / 2], 'weatheredWood', { collide: false, grain: 'x' });
      for (const sx of [-1, 1]) b.box([sx * (L / 2 - 0.02) - 0.012, yb - 0.002, -bw / 2 - 0.002], [sx * (L / 2 - 0.02) + 0.012, yb + bt + 0.002, bw / 2 + 0.002], 'galvanized', { collide: false });
      if (bool(p, 'books') && i < n - 0) {
        let x = -L / 2 + 0.3;
        while (x < L / 2 - 0.35) {
          if (R() < 0.15) { x += 0.15; continue; }
          const w = 0.02 + R() * 0.03, h = 0.16 + R() * 0.09;
          if (y0 + gap + bt + h > H + 0.4) break;
          b.box([x, yb + bt, -0.1], [x + w, yb + bt + Math.min(h, i < n - 1 ? gap - 0.01 : h), 0.09], ['book_a', 'book_b', 'book_c', 'book_d', 'book_e'][Math.floor(R() * 5)], { collide: false });
          x += w + 0.002;
        }
      }
    }
  },
};

export const barrel: FurnitureDef = {
  type: 'barrel',
  label: 'Ölfass',
  category: 'Baustelle',
  description: '200-Liter-Stahlfass als Beistelltisch.',
  defaultName: 'Fass',
  params: [
    { key: 'color', label: 'Farbe', type: 'select', default: 'drum_blue', group: 'Material', options: [{ value: 'drum_blue', label: 'Blau' }, { value: 'drum_red', label: 'Rot' }, { value: 'drum_yellow', label: 'Gelb' }, { value: 'drum_black', label: 'Schwarz' }, { value: 'drum_rust', label: 'Rostig' }] },
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 0.4, max: 0.95, step: 0.01, default: 0.88, group: 'Maße' },
  ],
  build(p, b) {
    const H = num(p, 'height'), r = 0.29;
    const mat = str(p, 'color', 'drum_blue');
    b.collider([-r, 0, -r], [r, H, r], 'Fass');
    b.cylinder([0, H / 2, 0], r - 0.005, H - 0.02, mat, { collide: false, seg: 40 });
    for (const y of [0.012, H - 0.012]) b.cylinder([0, y, 0], r, 0.024, mat, { collide: false, seg: 40 });
    for (const y of [H * 0.33, H * 0.67]) b.cylinder([0, y, 0], r + 0.006, 0.02, mat, { collide: false, seg: 40 });
    b.cylinder([r * 0.55, H + 0.004, 0], 0.03, 0.01, 'galvanized', { collide: false });
    b.cylinder([-r * 0.6, H + 0.004, 0.05], 0.02, 0.01, 'galvanized', { collide: false });
  },
};

const SIGNS = [
  { value: 'noEntry', label: 'Verbot der Einfahrt' },
  { value: 'construction', label: 'Baustelle' },
  { value: 'danger', label: 'Gefahrstelle' },
  { value: 'noStopping', label: 'Absolutes Halteverbot' },
  { value: 'oneWay', label: 'Einbahnstraße' },
  { value: 'deadEnd', label: 'Sackgasse' },
];

export const roadSign: FurnitureDef = {
  type: 'roadSign',
  label: 'Verkehrsschild',
  category: 'Baustelle',
  description: 'Verkehrszeichen auf Rohrpfosten mit Baustellenfuß – oder direkt an der Wand.',
  defaultName: 'Verkehrsschild',
  params: [
    { key: 'sign', label: 'Zeichen', type: 'select', default: 'noEntry', group: 'Schild', options: SIGNS },
    { key: 'size', label: 'Größe', type: 'number', unit: 'cm', min: 0.4, max: 0.9, step: 0.01, default: 0.6, group: 'Schild' },
    { key: 'mount', label: 'Montage', type: 'select', default: 'stand', group: 'Schild', options: [{ value: 'stand', label: 'Pfosten mit Fuß' }, { value: 'wall', label: 'An der Wand' }] },
    { key: 'signHeight', label: 'Höhe Mitte', type: 'number', unit: 'cm', min: 0.5, max: 2.6, step: 0.01, default: 1.6, group: 'Schild' },
  ],
  build(p, b) {
    const S = num(p, 'size'), hy = num(p, 'signHeight');
    const kind = str(p, 'sign');
    const wall = str(p, 'mount') === 'wall';
    const z = wall ? 0.004 : 0.03;
    b.collider([-S / 2, hy - S / 2, z - 0.004], [S / 2, hy + S / 2, z + 0.005], 'Schild');
    b.mesh(() => new THREE.PlaneGeometry(S, S), `sign_${kind}`, [0, hy, z + 0.004], [0, 0, 0], { cast: true });
    b.mesh(() => new THREE.PlaneGeometry(S * 0.98, S * 0.98), 'galvanized', [0, hy, z - 0.001], [0, Math.PI, 0]);
    if (!wall) {
      b.collider([-0.03, 0, -0.03], [0.03, hy + S / 2, 0.03], 'Pfosten');
      b.collider([-0.4, 0, -0.2], [0.4, 0.12, 0.2], 'Fuß');
      b.cylinder([0, (hy + S / 2) / 2, 0], 0.03, hy + S / 2, 'galvanized', { collide: false, seg: 16 });
      b.box([-0.4, 0, -0.2], [0.4, 0.11, 0.2], 'rubberBlack', { collide: false, radius: 0.02 });
      for (const y of [hy - S * 0.3, hy + S * 0.3]) b.box([-0.05, y - 0.02, 0.0], [0.05, y + 0.02, z], 'galvanized', { collide: false });
    }
  },
};

export const workLight: FurnitureDef = {
  type: 'workLight',
  label: 'Baustrahler',
  category: 'Baustelle',
  description: 'Gelber Baustrahler auf Dreibein-Stativ als Stehleuchte (leuchtet bei Kunstlicht).',
  defaultName: 'Baustrahler',
  params: [
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 0.8, max: 2.2, step: 0.01, default: 1.6, group: 'Maße' },
    { key: 'tilt', label: 'Neigung', type: 'number', unit: 'deg', min: -60, max: 60, step: 5, default: -20, group: 'Maße', hint: 'positiv = nach oben (indirekt an die Decke)' },
    { key: 'intensity', label: 'Helligkeit', type: 'number', unit: '%', min: 0, max: 200, step: 5, default: 100, group: 'Licht' },
  ],
  build(p, b) {
    const H = num(p, 'height');
    b.collider([-0.35, 0, -0.35], [0.35, H - 0.1, 0.35], 'Stativ');
    b.collider([-0.18, H - 0.14, -0.15], [0.18, H + 0.14, 0.15], 'Strahler');
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      b.beam([Math.cos(a) * 0.33, 0, Math.sin(a) * 0.33], [0, H * 0.45, 0], 0.02, 0.02, 'floodHousing', { collide: false });
    }
    b.cylinder([0, (H * 0.45 + H) / 2, 0], 0.013, H * 0.55, 'galvanized', { collide: false });
    b.sub([0, H, 0], 0, (s) => {
      if (s.group) s.group.rotation.x = -deg(num(p, 'tilt'));
      s.box([-0.15, -0.12, -0.06], [0.15, 0.12, 0.06], 'floodHousing', { collide: false, radius: 0.015 });
      s.box([-0.12, -0.095, 0.06], [0.12, 0.095, 0.064], 'floodGlass', { collide: false, glow: 'flood' });
      for (let i = 0; i < 5; i++) s.box([-0.14, -0.1 + i * 0.05, -0.08], [0.14, -0.09 + i * 0.05, -0.06], 'blackMetal', { collide: false });
      s.box([-0.17, -0.02, -0.01], [-0.15, 0.02, 0.01], 'blackMetal', { collide: false });
      s.box([0.15, -0.02, -0.01], [0.17, 0.02, 0.01], 'blackMetal', { collide: false });
    }, 'none');
  },
  lights(p) {
    const H = num(p, 'height');
    const t = deg(num(p, 'tilt'));
    return [{ pos: [0, H + Math.sin(t) * 0.25, Math.cos(t) * 0.25], color: 0xfff0d6, intensity: 9 * (num(p, 'intensity') / 100), distance: 8, group: 'work', glow: 'flood' }];
  },
};

export const streetBarrier: FurnitureDef = {
  type: 'streetBarrier',
  label: 'Absperrung',
  category: 'Baustelle',
  description: 'Rot-weiße Absperrschranke auf Füßen oder Absperrgitter – stehend als Raumteiler, von der Decke hängend als Regal (Pflanzen, Licht) oder hochkant an der Wand als Garderobe.',
  defaultName: 'Absperrung',
  variants: [
    { group: 'Montage', label: 'Stehend', params: { mount: 'stand' } },
    { group: 'Montage', label: 'Hängeregal (Decke)', params: { mount: 'hang', style: 'gitter' } },
    { group: 'Montage', label: 'Garderobe (Wand, hochkant)', params: { mount: 'wall', style: 'gitter' } },
    { group: 'Licht', label: 'Ruhig glimmen', params: { pattern: 'pulse', speed: 0.3 } },
    { group: 'Licht', label: 'Blinken', params: { pattern: 'blink', speed: 1 } },
  ],
  params: [
    { key: 'style', label: 'Typ', type: 'select', default: 'gitter', group: 'Typ', options: [{ value: 'gitter', label: 'Absperrschrankengitter (Kunststoff)' }, { value: 'schranke', label: 'Absperrschranke (Latte auf Füßen)' }] },
    { key: 'mount', label: 'Montage', type: 'select', default: 'stand', group: 'Typ', options: [{ value: 'stand', label: 'Stehend auf Füßen' }, { value: 'hang', label: 'Waagrecht von der Decke (Hängeregal)' }, { value: 'wall', label: 'Hochkant an der Wand (Garderobe)' }] },
    { key: 'length', label: 'Länge', type: 'number', unit: 'cm', min: 0.8, max: 2.5, step: 0.01, default: 2.0, group: 'Maße' },
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 0.6, max: 1.3, step: 0.01, default: 1.0, group: 'Maße' },
    { key: 'hangHeight', label: 'Hängeregal: Unterkante', type: 'number', unit: 'cm', min: 1.8, max: 2.9, step: 0.01, default: 2.55, group: 'Hängeregal' },
    { key: 'plants', label: 'Hängepflanzen', type: 'boolean', default: true, group: 'Hängeregal' },
    { key: 'fairy', label: 'Lichterkette', type: 'boolean', default: true, group: 'Hängeregal' },
    { key: 'wallBottom', label: 'Garderobe: Unterkante', type: 'number', unit: 'cm', min: 0, max: 1.2, step: 0.01, default: 0.12, group: 'Garderobe' },
    { key: 'coats', label: 'Jacken, Taschen, Schlüssel', type: 'boolean', default: true, group: 'Garderobe' },
    { key: 'shoes', label: 'Schuhe darunter', type: 'boolean', default: true, group: 'Garderobe' },
    { key: 'lamps', label: 'Warnleuchten', type: 'number', unit: '', min: 0, max: 3, step: 1, default: 1, group: 'Licht' },
    { key: 'beaconColor', label: 'Farbe', type: 'select', default: 'amber', group: 'Licht', options: WARN_COLORS_OPTS },
    { key: 'pattern', label: 'Programm', type: 'select', default: 'blink', group: 'Licht', options: PATTERNS },
    { key: 'speed', label: 'Tempo (Hz)', type: 'number', unit: '', min: 0.1, max: 4, step: 0.1, default: 1, group: 'Licht' },
    { key: 'phase', label: 'Versatz', type: 'number', unit: '', min: 0, max: 1, step: 0.05, default: 0, group: 'Licht' },
  ],
  lights(p) {
    const n = Math.round(num(p, 'lamps'));
    const L = num(p, 'length'), H = num(p, 'height');
    const mount = str(p, 'mount', 'stand');
    const out: LightSpec[] = [];
    for (let i = 0; i < n; i++) {
      let pos: V3;
      if (mount === 'hang') {
        const x = n === 1 ? 0 : -L / 2 + 0.25 + ((L - 0.5) * i) / (n - 1);
        pos = [x, num(p, 'hangHeight') + 0.2, 0];
      } else if (mount === 'wall') {
        pos = [(i - (n - 1) / 2) * 0.3, num(p, 'wallBottom') + L - 0.21, 0.16];
      } else {
        const x = n === 1 ? 0 : -L / 2 + 0.25 + ((L - 0.5) * i) / (n - 1);
        pos = [x, H + 0.2, 0.08];
      }
      out.push({ pos, color: WARN_COLORS[str(p, 'beaconColor', 'amber')] ?? 0xffa000, intensity: 1.2, distance: 4, group: 'warning', glow: `lamp${i}`, anim: { pattern: str(p, 'pattern', 'blink') as LightPattern, speed: num(p, 'speed', 1), phase: num(p, 'phase') + i * 0.33 } });
    }
    return out;
  },
  build(p, b, ctx) {
    const L = num(p, 'length'), H = num(p, 'height');
    const hl = L / 2;
    const nL = Math.round(num(p, 'lamps'));
    const mount = str(p, 'style') === 'schranke' ? 'stand' : str(p, 'mount', 'stand');
    if (mount === 'hang') {
      // waagrecht: Länge entlang x, Breite (Höhe des Gitters) entlang z, an vier Ketten
      const y = num(p, 'hangHeight'), ceil = ctx?.ceiling ?? 3.02;
      b.subRot([0, y + 0.03, 0], [-Math.PI / 2, 0, 0], (s) => barrierPanel(s, L, H, 'Hängeregal'));
      if (b.three) {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const x = sx * (hl - 0.06), z = sz * (H / 2 - 0.06);
          b.cylinder([x, (y + 0.06 + ceil) / 2, z], 0.004, ceil - y - 0.06, 'blackMetal', { collide: false, seg: 6 });
          b.box([x - 0.03, ceil - 0.01, z - 0.03], [x + 0.03, ceil, z + 0.03], 'galvanized', { collide: false });
        }
        if (bool(p, 'plants')) {
          let k = 0;
          for (let x = -hl + 0.3; x < hl - 0.2; x += 0.45, k++) {
            const z = (k % 2 ? 1 : -1) * 0.18, py = y - 0.35 - (k % 3) * 0.06;
            b.cylinder([x, y - 0.01 - (y - py) / 2, z], 0.003, y - py, 'cableBlack', { collide: false, seg: 5 });
            b.cylinder([x, py - 0.06, z], 0.075, 0.12, k % 2 ? 'ceramic' : 'concreteBlock', { collide: false, rTop: 0.09 });
            for (let j = 0; j < 9; j++) {
              const ang = j * 0.7 + k, rr = 0.04 + (j % 3) * 0.03, l = 0.15 + ((j * 37 + k * 11) % 10) / 20;
              const lx = x + Math.cos(ang) * rr, lz = z + Math.sin(ang) * rr;
              b.box([lx - 0.012, py - 0.12 - l, lz - 0.012], [lx + 0.012, py, lz + 0.012], j % 3 ? 'leaf' : 'leafDark', { collide: false });
            }
          }
        }
        if (bool(p, 'fairy')) {
          const pts: V3[] = [];
          for (let i = 0; i <= 80; i++) {
            const t = i / 80, x = -hl + L * t;
            pts.push([x, y - 0.02 - 0.06 * Math.abs(Math.sin(t * Math.PI * 6)), H / 2 - 0.02]);
          }
          for (let i = 0; i <= 80; i++) {
            const t = i / 80, x = hl - L * t;
            pts.push([x, y - 0.02 - 0.06 * Math.abs(Math.sin(t * Math.PI * 6)), -H / 2 + 0.02]);
          }
          b.bulbs(pts, 0.0075, { id: 'fairy', colors: [0xffc271], pattern: 'twinkle', speed: 0.6 });
        }
      }
      for (let i = 0; i < nL; i++) {
        const x = nL === 1 ? 0 : -L / 2 + 0.25 + ((L - 0.5) * i) / (nL - 1);
        b.sub([x, y + 0.06, 0], 0, (s) => warnLamp(s, `lamp${i}`));
      }
      return;
    }
    if (mount === 'wall') {
      // hochkant an der Wand: Länge senkrecht, Breite = Höhe des Gitters, Rückseite bei z = 0
      const y0 = num(p, 'wallBottom');
      b.subRot([0, y0 + L / 2, 0.03], [0, 0, Math.PI / 2], (s) => barrierPanel(s, L, H, 'Garderobe'));
      if (b.three) {
        // Wandhalter
        for (const yy of [y0 + 0.2, y0 + L - 0.2]) for (const sx of [-1, 1]) b.box([sx * (H / 2 - 0.05) - 0.02, yy - 0.02, 0], [sx * (H / 2 - 0.05) + 0.02, yy + 0.02, 0.01], 'galvanized', { collide: false });
        if (bool(p, 'coats')) {
          // S-Haken mit Jacken & Tasche, Schlüsselbund, Schuhe darunter
          const coats: [number, number, string][] = [[-0.3, 0.95, 'fabric_charcoal'], [-0.05, 0.85, 'armyGreen'], [0.22, 0.75, 'fabric_rust']];
          const hookY = y0 + L * 0.82;
          for (const [x, len, m] of coats) {
            b.box([x - 0.006, hookY - 0.05, 0.055], [x + 0.006, hookY + 0.02, 0.07], 'galvanized', { collide: false });
            b.box([x - 0.22, hookY - 0.05 - len, 0.06], [x + 0.22, hookY - 0.04, 0.2], m, { collide: false, radius: 0.04, segments: 3 });
            b.box([x - 0.07, hookY - 0.06, 0.06], [x + 0.07, hookY - 0.02, 0.16], m, { collide: false, radius: 0.02 });
          }
          b.box([0.32, y0 + L * 0.55 - 0.3, 0.06], [0.46, y0 + L * 0.55, 0.13], 'linen_sand', { collide: false, radius: 0.02 });
          b.box([0.38, y0 + L * 0.55, 0.06], [0.4, y0 + L * 0.55 + 0.1, 0.07], 'linen_sand', { collide: false });
          b.box([0.05, y0 + L * 0.6 - 0.08, 0.06], [0.09, y0 + L * 0.6, 0.075], 'brass', { collide: false });
          if (bool(p, 'shoes')) for (const [x, m] of [[-0.3, 'rubberBlack'], [0.0, 'fabric_fleece'], [0.28, 'fabric_rust']] as [number, string][]) {
            b.box([x - 0.12, 0, 0.08], [x - 0.02, 0.1, 0.36], m, { collide: false, radius: 0.03, segments: 3 });
            b.box([x + 0.01, 0, 0.08], [x + 0.11, 0.1, 0.36], m, { collide: false, radius: 0.03, segments: 3 });
          }
        }
      }
      // Leuchten vorne oben am Gitter (über den Haken; darüber ist oft kein Platz)
      for (let i = 0; i < nL; i++) b.sub([(i - (nL - 1) / 2) * 0.3, y0 + L - 0.34, 0.065], 0, (s) => warnLamp(s, `lamp${i}`));
      return;
    }
    for (let i = 0; i < nL; i++) {
      const x = nL === 1 ? 0 : -L / 2 + 0.25 + ((L - 0.5) * i) / (nL - 1);
      b.sub([x, H + (str(p, 'style') === 'schranke' ? 0 : 0.06), 0], 0, (s) => warnLamp(s, `lamp${i}`));
    }
    // Fußplatten
    for (const sx of [-1, 1]) {
      b.box([sx * (hl - 0.1) - 0.2, 0, -0.32], [sx * (hl - 0.1) + 0.2, 0.08, 0.32], 'rubberBlack', { tag: 'Fuß', radius: 0.02 });
    }
    if (str(p, 'style') === 'schranke') {
      for (const sx of [-1, 1]) b.box([sx * (hl - 0.1) - 0.02, 0.08, -0.02], [sx * (hl - 0.1) + 0.02, H, 0.02], 'galvanized', { tag: 'Pfosten' });
      b.box([-hl, H - 0.25, 0.02], [hl, H, 0.045], 'stripeRWdiag', { tag: 'Latte', grain: 'x' });
      return;
    }
    b.sub([0, H / 2 + 0.06, 0], 0, (s) => barrierPanel(s, L, H, 'Gitter'));
  },
};

// ---------------------------------------------------------------------------
// Baustellen-Warnleuchte (auf Leitbake, Pfosten, solo oder an der Wand)
// ---------------------------------------------------------------------------
/** Gehäuse mit runder Linse, Unterkante bei y = 0, Linse nach +z */
export function warnLamp(b: PartBuilder, glow = 'lamp') {
  b.collider([-0.11, 0, -0.05], [0.11, 0.24, 0.06], 'Warnleuchte');
  b.box([-0.03, 0, -0.03], [0.03, 0.03, 0.03], 'blackPlastic', { collide: false });
  b.box([-0.105, 0.03, -0.045], [0.105, 0.235, 0.03], 'floodHousing', { collide: false, radius: 0.02 });
  b.cylinder([0, 0.132, 0.034], 0.09, 0.012, 'blackPlastic', { axis: 'z', collide: false, seg: 32 });
  b.cylinder([0, 0.132, 0.045], 0.08, 0.02, 'warnLens', { axis: 'z', collide: false, seg: 32, glow });
  b.box([-0.03, 0.235, -0.02], [0.03, 0.255, 0.02], 'blackPlastic', { collide: false });
}

export const warningLight: FurnitureDef = {
  type: 'warningLight',
  label: 'Warnleuchte',
  category: 'Baustelle',
  description: 'Baustellen-Warnleuchte – auf Leitbake, Absperrpfosten, solo (auf Regal/Absperrung) oder an der Wand. Programmierbar: Dauer, Blinken, Doppelblitz, Atmen, Lauflicht mit Nachbarn, Zufall.',
  defaultName: 'Warnleuchte',
  variants: [
    { group: 'Halterung', label: 'Leitbake', params: { mount: 'bake' } },
    { group: 'Halterung', label: 'Pfosten', params: { mount: 'pole' } },
    { group: 'Halterung', label: 'Solo', params: { mount: 'solo' } },
    { group: 'Halterung', label: 'Wand', params: { mount: 'wall' } },
    { group: 'Programm', label: 'Dauer', params: { pattern: 'steady' } },
    { group: 'Programm', label: 'Blinken', params: { pattern: 'blink', speed: 1 } },
    { group: 'Programm', label: 'Doppelblitz', params: { pattern: 'flash', speed: 0.8 } },
    { group: 'Programm', label: 'Atmen', params: { pattern: 'pulse', speed: 0.3 } },
    { group: 'Programm', label: 'Lauflicht', params: { pattern: 'chase', speed: 0.6 } },
    { group: 'Programm', label: 'Zufall', params: { pattern: 'random', speed: 1.5 } },
    { group: 'Farbe', label: 'Gelb', params: { color: 'amber' } },
    { group: 'Farbe', label: 'Rot', params: { color: 'red' } },
    { group: 'Farbe', label: 'Blau', params: { color: 'blue' } },
    { group: 'Farbe', label: 'Grün', params: { color: 'green' } },
  ],
  params: [
    { key: 'mount', label: 'Halterung', type: 'select', default: 'bake', group: 'Halterung', options: [{ value: 'bake', label: 'Leitbake (rot-weiß auf Fuß)' }, { value: 'pole', label: 'Absperrpfosten mit Fuß' }, { value: 'solo', label: 'Nur Leuchte (Höhe frei)' }, { value: 'wall', label: 'An der Wand' }] },
    { key: 'mountHeight', label: 'Höhe Bake/Pfosten', type: 'number', unit: 'cm', min: 0.5, max: 2.2, step: 0.01, default: 1.0, group: 'Halterung' },
    { key: 'color', label: 'Farbe', type: 'select', default: 'amber', group: 'Licht', options: WARN_COLORS_OPTS },
    { key: 'pattern', label: 'Programm', type: 'select', default: 'blink', group: 'Licht', options: PATTERNS },
    { key: 'speed', label: 'Tempo (Hz)', type: 'number', unit: '', min: 0.1, max: 4, step: 0.1, default: 1, group: 'Licht' },
    { key: 'phase', label: 'Versatz', type: 'number', unit: '', min: 0, max: 1, step: 0.05, default: 0, group: 'Licht', hint: '0…1 – gegeneinander versetzt blinken' },
    { key: 'brightness', label: 'Helligkeit', type: 'number', unit: '%', min: 0, max: 300, step: 5, default: 100, group: 'Licht' },
  ],
  build(p, b) {
    const mount = str(p, 'mount', 'bake');
    const h = num(p, 'mountHeight');
    if (mount === 'bake') {
      b.box([-0.2, 0, -0.15], [0.2, 0.07, 0.15], 'rubberBlack', { tag: 'Fuß', radius: 0.015 });
      b.box([-0.125, 0.07, -0.015], [0.125, h, 0.015], 'stripeRWdiag', { tag: 'Leitbake', grain: 'y', radius: 0.01 });
      b.sub([0, h, 0], 0, (s) => warnLamp(s));
    } else if (mount === 'pole') {
      b.box([-0.2, 0, -0.2], [0.2, 0.06, 0.2], 'rubberBlack', { tag: 'Fuß', radius: 0.015 });
      b.cylinder([0, (0.06 + h) / 2, 0], 0.02, h - 0.06, 'stripeRW', { tag: 'Pfosten', seg: 16 });
      b.sub([0, h, 0], 0, (s) => warnLamp(s));
    } else if (mount === 'wall') {
      b.box([-0.04, 0.05, -0.005], [0.04, 0.2, 0.01], 'blackMetal', { collide: false });
      b.sub([0, 0, 0.05], 0, (s) => warnLamp(s));
    } else {
      b.sub([0, 0, 0], 0, (s) => warnLamp(s));
    }
  },
  lights(p) {
    const mount = str(p, 'mount', 'bake');
    const base = mount === 'bake' || mount === 'pole' ? num(p, 'mountHeight') : 0;
    const z = mount === 'wall' ? 0.15 : 0.1;
    return [{ pos: [0, base + 0.13, z], color: WARN_COLORS[str(p, 'color', 'amber')] ?? 0xffa000, intensity: 1.3 * (num(p, 'brightness', 100) / 100), distance: 4.5, group: 'warning', glow: 'lamp', anim: { pattern: str(p, 'pattern', 'blink') as LightPattern, speed: num(p, 'speed', 1), phase: num(p, 'phase') } }];
  },
};

// ---------------------------------------------------------------------------
// LED-Streifen (indirektes, „passives“ Licht)
// ---------------------------------------------------------------------------
const LED_COLS: Record<string, number> = { warm: 0xffb36b, neutral: 0xfff1df, cold: 0xdbe8ff, red: 0xff2a2a, blue: 0x3d6bff, purple: 0xb04dff, green: 0x3dff7a, rgb: 0xffffff };
export const ledStrip: FurnitureDef = {
  type: 'ledStrip',
  label: 'LED-Streifen',
  category: 'Deko',
  description: 'Indirektes Licht: hinter Couch, Obstkisten oder Projektionsfläche (Bias-Licht fürs Kino), als Deckenvoute oder unter Regalen. Blockiert keine Wege.',
  defaultName: 'LED-Streifen',
  walkable: true,
  wallGap: 0.02,
  variants: [
    { group: 'Ort', label: 'Boden an der Wand', params: { mount: 'floor' } },
    { group: 'Ort', label: 'Hinter Bild (Bias)', params: { mount: 'wall', color: 'neutral', brightness: 60 } },
    { group: 'Ort', label: 'Deckenvoute', params: { mount: 'ceiling' } },
    { group: 'Farbe', label: 'Warm', params: { color: 'warm', pattern: 'steady' } },
    { group: 'Farbe', label: 'Lila', params: { color: 'purple', pattern: 'steady' } },
    { group: 'Farbe', label: 'Regenbogen', params: { color: 'rgb', pattern: 'rainbow' } },
    { group: 'Farbe', label: 'Atmen blau', params: { color: 'blue', pattern: 'pulse' } },
  ],
  params: [
    { key: 'length', label: 'Länge', type: 'number', unit: 'cm', min: 0.3, max: 4, step: 0.01, default: 1.8, group: 'Maße' },
    { key: 'mount', label: 'Montage', type: 'select', default: 'floor', group: 'Maße', options: [{ value: 'floor', label: 'Am Boden, strahlt die Wand an' }, { value: 'wall', label: 'An der Wand (Höhe = Höhe über Boden)' }, { value: 'ceiling', label: 'Unter der Decke, strahlt nach unten' }] },
    { key: 'color', label: 'Farbe', type: 'select', default: 'warm', group: 'Licht', options: [{ value: 'warm', label: 'Warmweiß' }, { value: 'neutral', label: 'Neutralweiß' }, { value: 'cold', label: 'Kaltweiß' }, { value: 'red', label: 'Rot' }, { value: 'blue', label: 'Blau' }, { value: 'purple', label: 'Lila' }, { value: 'green', label: 'Grün' }, { value: 'rgb', label: 'RGB' }] },
    { key: 'pattern', label: 'Programm', type: 'select', default: 'steady', group: 'Licht', options: [{ value: 'steady', label: 'Dauerlicht' }, { value: 'pulse', label: 'Atmen' }, { value: 'rainbow', label: 'Regenbogen' }, { value: 'blink', label: 'Blinken' }] },
    { key: 'speed', label: 'Tempo', type: 'number', unit: '', min: 0.02, max: 2, step: 0.02, default: 0.2, group: 'Licht' },
    { key: 'brightness', label: 'Helligkeit', type: 'number', unit: '%', min: 0, max: 300, step: 5, default: 100, group: 'Licht' },
  ],
  resolveY(p, ctx) {
    const m = str(p, 'mount', 'floor');
    if (m === 'floor') return 0;
    if (m === 'ceiling') return ctx.ceiling - 0.03;
    return null;
  },
  build(p, b) {
    const L = num(p, 'length');
    const m = str(p, 'mount', 'floor');
    const hl = L / 2;
    if (m === 'ceiling') {
      b.box([-hl, -0.01, -0.012], [hl, 0.0, 0.012], 'greyMetal', { collide: false, cast: false });
      b.box([-hl + 0.01, -0.013, -0.009], [hl - 0.01, -0.01, 0.009], 'ledDiffuser', { collide: false, cast: false, glow: 'strip' });
    } else {
      b.box([-hl, 0, -0.012], [hl, 0.012, 0.012], 'greyMetal', { collide: false, cast: false });
      b.box([-hl + 0.01, 0.012, -0.009], [hl - 0.01, 0.015, 0.009], 'ledDiffuser', { collide: false, cast: false, glow: 'strip' });
    }
  },
  lights(p) {
    const L = num(p, 'length');
    const m = str(p, 'mount', 'floor');
    const n = Math.max(1, Math.min(3, Math.round(L / 0.8)));
    const k = num(p, 'brightness', 100) / 100;
    const pat = str(p, 'pattern', 'steady') as LightPattern;
    const col = LED_COLS[str(p, 'color', 'warm')] ?? 0xffffff;
    const y = m === 'ceiling' ? -0.12 : 0.15;
    const out: LightSpec[] = [];
    for (let i = 0; i < n; i++) {
      const x = n === 1 ? 0 : -L / 2 + 0.2 + ((L - 0.4) * i) / (n - 1);
      out.push({ pos: [x, y, 0.06], color: col, intensity: 0.9 * k * (L / n / 0.8), distance: 2.8, group: 'accent', glow: 'strip', anim: pat === 'steady' ? undefined : { pattern: pat, speed: num(p, 'speed', 0.2), phase: i * 0.15 } });
    }
    return out;
  },
};

export const STREET_DEFS = { chest, crateShelf, windowCurtain, trafficCone, cableDrum, pallet, beerCrate, scaffoldShelf, barrel, roadSign, workLight, streetBarrier, warningLight, ledStrip };
export type { ClearZone, V3 };
