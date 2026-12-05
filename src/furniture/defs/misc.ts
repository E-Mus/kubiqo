import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Params } from '../../core/types';
import type { FurnitureDef } from '../types';
import { bool, num, str } from '../types';

// ---------------------------------------------------------------------------
// Couchtisch
// ---------------------------------------------------------------------------
export const coffeeTable: FurnitureDef = {
  placement: { zone: 'companion', priority: 26 },
  type: 'coffeeTable',
  label: 'Couchtisch',
  category: 'Wohnen',
  description: 'Rechteckig, rund oder oval – Holz, Glas oder Metall.',
  defaultName: 'Couchtisch',
  params: [
    { key: 'shape', label: 'Form', type: 'select', default: 'oval', group: 'Form', options: [{ value: 'rect', label: 'Rechteckig' }, { value: 'round', label: 'Rund' }, { value: 'oval', label: 'Oval' }] },
    { key: 'width', label: 'Breite / Ø', type: 'number', unit: 'cm', min: 0.4, max: 1.6, step: 0.01, default: 1.1, group: 'Maße' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.4, max: 1.2, step: 0.01, default: 0.65, group: 'Maße', hint: 'Bei „Rund“ ignoriert' },
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 0.25, max: 0.55, step: 0.01, default: 0.36, group: 'Maße' },
    { key: 'material', label: 'Material', type: 'select', default: 'oak', group: 'Material', options: [{ value: 'oak', label: 'Eiche' }, { value: 'walnut', label: 'Nussbaum' }, { value: 'glass', label: 'Glas' }, { value: 'blackMetal', label: 'Metall schwarz' }, { value: 'travertine', label: 'Travertin' }] },
  ],
  build(p, b) {
    const shape = str(p, 'shape');
    const W = num(p, 'width');
    const D = shape === 'round' ? W : num(p, 'depth');
    const H = num(p, 'height');
    const mat = str(p, 'material', 'oak');
    const glass = mat === 'glass';
    const t = glass ? 0.01 : mat === 'travertine' ? 0.04 : 0.028;
    const legMat = glass ? 'chrome' : mat === 'travertine' ? 'travertine' : mat;
    const hw = W / 2, hd = D / 2;
    if (shape === 'rect') {
      b.box([-hw, H - t, -hd], [hw, H, hd], mat, { tag: 'Tischplatte', radius: 0.006, grain: 'x' });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const r = glass ? 0.012 : 0.022;
        b.box([sx * (hw - 0.05) - r, 0, sz * (hd - 0.05) - r], [sx * (hw - 0.05) + r, H - t, sz * (hd - 0.05) + r], legMat, { tag: 'Bein', grain: 'y', radius: 0.004 });
      }
    } else {
      // Ellipse: Kollision als Kreuz aus zwei Quadern
      b.collider([-hw, H - t, -hd * 0.72], [hw, H, hd * 0.72], 'Tischplatte');
      b.collider([-hw * 0.72, H - t, -hd], [hw * 0.72, H, hd], 'Tischplatte');
      b.mesh(() => new THREE.CylinderGeometry(0.5, 0.5, t, 64), mat, [0, H - t / 2, 0], [0, 0, 0], { scale: [W, 1, D] });
      if (mat === 'travertine' || mat === 'blackMetal') {
        b.mesh(() => new THREE.CylinderGeometry(0.5, 0.5, H - t, 48), legMat, [0, (H - t) / 2, 0], [0, 0, 0], { scale: [W * 0.55, 1, D * 0.55] });
        b.collider([-hw * 0.55, 0, -hd * 0.55], [hw * 0.55, H - t, hd * 0.55], 'Sockel');
      } else {
        for (let i = 0; i < 4; i++) {
          const a = Math.PI / 4 + (i * Math.PI) / 2;
          const x = Math.cos(a) * hw * 0.68, z = Math.sin(a) * hd * 0.68;
          b.cylinder([x, (H - t) / 2, z], 0.02, H - t, legMat, { tag: 'Bein', rTop: 0.024 });
        }
      }
    }
  },
};

// ---------------------------------------------------------------------------
// Projektionsfläche
// ---------------------------------------------------------------------------
export function screenGeometry(p: Params) {
  const w = num(p, 'width');
  const ar = str(p, 'aspect', '16:9');
  const [a, c] = ar.split(':').map((s) => parseFloat(s));
  const h = w / (a / c);
  const bottom = num(p, 'bottomHeight');
  const style = str(p, 'style');
  const depth = style === 'paint' ? 0.004 : style === 'rollo' ? 0.08 : 0.035;
  return { w, h, bottom, top: bottom + h, centerY: bottom + h / 2, faceZ: depth / 2 - 0.001, depth, style };
}

export const screen: FurnitureDef = {
  type: 'screen',
  label: 'Projektionsfläche',
  category: 'Heimkino',
  description: 'Freie Wandfläche, Rahmenleinwand oder Rollo-Leinwand. Einstellbare Größe und Format.',
  defaultName: 'Projektionsfläche',
  wallGap: 0,
  placement: { zone: 'wall', backToWall: true, avoid: ['window'], priority: 51 },
  params: [
    { key: 'width', label: 'Bildbreite', type: 'number', unit: 'cm', min: 0.8, max: 3.2, step: 0.01, default: 1.8, group: 'Bild', slider: true },
    { key: 'aspect', label: 'Format', type: 'select', default: '16:9', group: 'Bild', options: [{ value: '16:9', label: '16:9' }, { value: '2.35:1', label: '2,35:1 Cinemascope' }, { value: '16:10', label: '16:10' }, { value: '4:3', label: '4:3' }] },
    { key: 'bottomHeight', label: 'Unterkante Bild', type: 'number', unit: 'cm', min: 0.2, max: 2.0, step: 0.01, default: 0.72, group: 'Bild' },
    { key: 'style', label: 'Ausführung', type: 'select', default: 'frame', group: 'Ausführung', options: [{ value: 'paint', label: 'Direkt auf die Wand' }, { value: 'frame', label: 'Rahmenleinwand' }, { value: 'rollo', label: 'Rollo-Leinwand' }] },
  ],
  build(p, b) {
    const g = screenGeometry(p);
    const hw = g.w / 2;
    const zf = g.faceZ;
    if (g.style === 'frame') {
      const f = 0.06;
      b.collider([-hw - f, g.bottom - f, -g.depth / 2], [hw + f, g.top + f, g.depth / 2], 'Leinwand');
      b.box([-hw - f, g.bottom - f, -g.depth / 2], [hw + f, g.bottom, g.depth / 2], 'velvet', { collide: false });
      b.box([-hw - f, g.top, -g.depth / 2], [hw + f, g.top + f, g.depth / 2], 'velvet', { collide: false });
      b.box([-hw - f, g.bottom, -g.depth / 2], [-hw, g.top, g.depth / 2], 'velvet', { collide: false });
      b.box([hw, g.bottom, -g.depth / 2], [hw + f, g.top, g.depth / 2], 'velvet', { collide: false });
    } else if (g.style === 'rollo') {
      b.collider([-hw - 0.08, g.top + 0.08, -g.depth / 2], [hw + 0.08, g.top + 0.18, g.depth / 2], 'Rollo-Kassette');
      b.collider([-hw - 0.02, g.bottom - 0.25, -0.01], [hw + 0.02, g.top + 0.08, 0.01], 'Leinwand');
      b.box([-hw - 0.08, g.top + 0.08, -g.depth / 2], [hw + 0.08, g.top + 0.18, g.depth / 2], 'whiteMetal', { collide: false, radius: 0.03 });
      b.box([-hw - 0.02, g.top, -0.004], [hw + 0.02, g.top + 0.08, 0.004], 'velvet', { collide: false });
      b.box([-hw - 0.02, g.bottom - 0.25, -0.004], [hw + 0.02, g.bottom, 0.004], 'velvet', { collide: false });
      b.box([-hw - 0.02, g.bottom - 0.27, -0.008], [hw + 0.02, g.bottom - 0.25, 0.008], 'blackMetal', { collide: false });
    }
    // Bildfläche (Material wird im Kinomodus zum Testbild)
    b.mesh(() => new THREE.PlaneGeometry(g.w, g.h), 'screenSurface', [0, g.centerY, zf], [0, 0, 0], { cast: false });
    if (g.style === 'paint') {
      // dezente Markierung der Projektionsfläche (Malerkrepp-Optik)
      const e = 0.012, z0 = zf, z1 = zf + 0.0015;
      b.box([-hw - e, g.bottom - e, z0], [hw + e, g.bottom, z1], 'markerLine', { collide: false, cast: false });
      b.box([-hw - e, g.top, z0], [hw + e, g.top + e, z1], 'markerLine', { collide: false, cast: false });
      b.box([-hw - e, g.bottom, z0], [-hw, g.top, z1], 'markerLine', { collide: false, cast: false });
      b.box([hw, g.bottom, z0], [hw + e, g.top, z1], 'markerLine', { collide: false, cast: false });
    }
  },
};

// ---------------------------------------------------------------------------
// Beamer
// ---------------------------------------------------------------------------
/**
 * Epson EH-TW4400 laut Bedienungsanleitung (EH-TW4500/TW4400/TW3500/TW2900):
 *  - Gehäuse 450 (B) × 136 (H) × 360 (T) mm ohne Füße, ca. 7,3–7,5 kg
 *  - Zoom manuell ca. 1 : 2,1; Tabelle 100″ 16:9 = 298–636 cm → Projektionsverhältnis 1,35–2,87
 *  - Objektivverschiebung manuell, max. ca. 96 % vertikal, 47 % horizontal;
 *    bei voller vertikaler Verschiebung horizontal nur noch 9 % der Bildbreite
 *  - Lage der Objektivmitte seitlich: ANNAHME (≈ 9 cm aus der Mitte)
 */
export const TW4400 = { W: 0.45, H: 0.136, D: 0.36, lensX: -0.09, throwMin: 1.35, throwMax: 2.87, shiftV: 0.96, shiftH: 0.47, shiftHatFullV: 0.09, lumens: 1600 };

export function projectorGeometry(p: Params) {
  const tw = str(p, 'model', 'tw4400') === 'tw4400';
  const W = tw ? TW4400.W : 0.31, D = tw ? TW4400.D : 0.25, H = tw ? TW4400.H : 0.115;
  const lx = tw ? TW4400.lensX : 0.075;
  return { W, D, H, lens: [lx, H * 0.5, D / 2 + 0.03] as [number, number, number] };
}

/** zulässiger horizontaler Lens Shift (Anteil der Bildbreite) bei gegebenem vertikalen Shift */
export function allowedShiftH(p: Params, v: number) {
  const sv = num(p, 'lensShiftV', 96) / 100, sh = num(p, 'lensShiftH', 47) / 100;
  const atFull = str(p, 'model', 'tw4400') === 'tw4400' ? TW4400.shiftHatFullV : sh * 0.2;
  const t = Math.min(1, Math.abs(v) / Math.max(0.01, sv));
  return sh - (sh - atFull) * t;
}

export const projector: FurnitureDef = {
  type: 'projector',
  label: 'Beamer',
  category: 'Heimkino',
  description: 'Standard: Epson EH-TW4400 (Full HD, 2,1×-Zoom 1,35–2,87, Lens Shift ±96 % vertikal / ±47 % horizontal). Richtet sich automatisch auf die Projektionsfläche aus.',
  defaultName: 'Beamer Epson EH-TW4400',
  variants: [
    { group: 'Modell', label: 'Epson EH-TW4400', params: { model: 'tw4400', throwMin: 1.35, throwMax: 2.87, lensShiftV: 96, lensShiftH: 47 } },
    { group: 'Montage', label: 'Decke, kurz abgehängt', params: { mount: 'ceiling', ceilingDrop: 0.15 } },
    { group: 'Montage', label: 'Decke, 25 cm', params: { mount: 'ceiling', ceilingDrop: 0.25 } },
    { group: 'Montage', label: 'Regal / Tisch', params: { mount: 'free' } },
  ],
  params: [
    { key: 'model', label: 'Modell', type: 'select', default: 'tw4400', group: 'Modell', options: [{ value: 'tw4400', label: 'Epson EH-TW4400' }, { value: 'custom', label: 'Anderer Beamer' }] },
    { key: 'mount', label: 'Montage', type: 'select', default: 'ceiling', group: 'Montage', options: [{ value: 'ceiling', label: 'Deckenmontage (über Kopf)' }, { value: 'free', label: 'Frei (Regal/Tisch)' }] },
    { key: 'ceilingDrop', label: 'Abhängung', type: 'number', unit: 'cm', min: 0.05, max: 1.2, step: 0.01, default: 0.2, group: 'Montage', hint: 'Decke bis Oberseite Beamer' },
    { key: 'throwMin', label: 'Projektionsverhältnis min', type: 'number', unit: '', min: 0.25, max: 3, step: 0.01, default: 1.35, group: 'Optik', hint: 'Abstand ÷ Bildbreite, Weitwinkel (TW4400: 1,35)' },
    { key: 'throwMax', label: 'Projektionsverhältnis max', type: 'number', unit: '', min: 0.25, max: 3.5, step: 0.01, default: 2.87, group: 'Optik', hint: 'Abstand ÷ Bildbreite, Tele (TW4400: 2,87)' },
    { key: 'lensShiftV', label: 'Lens Shift vertikal ±', type: 'number', unit: '%', min: 0, max: 150, step: 1, default: 96, group: 'Optik', hint: '% der Bildhöhe' },
    { key: 'lensShiftH', label: 'Lens Shift horizontal ±', type: 'number', unit: '%', min: 0, max: 80, step: 1, default: 47, group: 'Optik', hint: '% der Bildbreite' },
    { key: 'autoAim', label: 'Auf Projektionsfläche ausrichten', type: 'boolean', default: true, group: 'Optik' },
    { key: 'color', label: 'Farbe', type: 'select', default: 'blackMetal', group: 'Material', options: [{ value: 'whiteMetal', label: 'Weiß' }, { value: 'blackMetal', label: 'Schwarz' }] },
  ],
  resolveY(p, ctx) {
    if (str(p, 'mount') !== 'ceiling') return null;
    return ctx.ceiling - num(p, 'ceilingDrop') - projectorGeometry(p).H;
  },
  build(p, b, ctx) {
    const g = projectorGeometry(p);
    const col = str(p, 'color', 'blackMetal');
    b.box([-g.W / 2, 0, -g.D / 2], [g.W / 2, g.H, g.D / 2], col, { tag: 'Beamer', radius: 0.02, segments: 4 });
    b.cylinder([g.lens[0], g.lens[1], g.D / 2 + 0.012], 0.05, 0.03, 'blackPlastic', { axis: 'z', collide: false });
    b.cylinder([g.lens[0], g.lens[1], g.D / 2 + 0.028], 0.036, 0.006, 'lensGlass', { axis: 'z', collide: false });
    // Lüftungsgitter und Lens-Shift-Räder oben
    b.box([g.lens[0] + 0.09, g.H * 0.25, g.D / 2 - 0.001], [g.W / 2 - 0.03, g.H * 0.8, g.D / 2 + 0.002], 'shadowGap', { collide: false });
    for (const dx of [0.0, 0.05]) b.cylinder([g.lens[0] + dx, g.H + 0.004, g.D / 2 - 0.07], 0.016, 0.01, 'blackPlastic', { collide: false });
    if (str(p, 'mount') === 'ceiling') {
      const drop = num(p, 'ceilingDrop');
      b.cylinder([0, g.H + drop / 2, 0], 0.02, drop, 'blackMetal', { tag: 'Deckenhalter' });
      b.cylinder([0, g.H + drop - 0.006, 0], 0.08, 0.012, 'blackMetal', { collide: false });
      b.box([-0.15, g.H, -0.1], [0.15, g.H + 0.015, 0.1], 'blackMetal', { collide: false });
    } else {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cylinder([sx * (g.W / 2 - 0.05), -0.01, sz * (g.D / 2 - 0.05)], 0.015, 0.02, 'blackPlastic', { collide: false });
    }
    void ctx;
  },
};

// ---------------------------------------------------------------------------
// Teppich, Stehleuchte, Pflanze
// ---------------------------------------------------------------------------
export const rug: FurnitureDef = {
  placement: { zone: 'free', priority: 8 },
  type: 'rug',
  label: 'Teppich',
  category: 'Deko',
  description: 'Weicher Hochflor- oder Wollteppich. Begehbar, blockiert keine Wege.',
  defaultName: 'Teppich',
  walkable: true,
  params: [
    { key: 'shape', label: 'Form', type: 'select', default: 'rect', group: 'Form', options: [{ value: 'rect', label: 'Rechteckig' }, { value: 'round', label: 'Rund' }] },
    { key: 'width', label: 'Breite / Ø', type: 'number', unit: 'cm', min: 0.6, max: 3.5, step: 0.01, default: 2.0, group: 'Maße' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.6, max: 3.5, step: 0.01, default: 1.4, group: 'Maße' },
    { key: 'color', label: 'Farbe', type: 'select', default: 'rug_cream', group: 'Material', options: [{ value: 'rug_cream', label: 'Wollweiß' }, { value: 'rug_sand', label: 'Sand' }, { value: 'rug_grey', label: 'Grau' }, { value: 'rug_rust', label: 'Rost' }] },
  ],
  build(p, b) {
    const W = num(p, 'width'), D = str(p, 'shape') === 'round' ? W : num(p, 'depth');
    const mat = str(p, 'color', 'rug_cream');
    b.collider([-W / 2, 0, -D / 2], [W / 2, 0.012, D / 2], 'Teppich');
    if (str(p, 'shape') === 'round') b.mesh(() => new THREE.CylinderGeometry(0.5, 0.5, 0.012, 64), mat, [0, 0.006, 0], [0, 0, 0], { scale: [W, 1, D], cast: false });
    else b.mesh(() => new RoundedBoxGeometry(W, 0.012, D, 2, 0.005), mat, [0, 0.006, 0], [0, 0, 0], { cast: false });
  },
};

export const floorLamp: FurnitureDef = {
  type: 'floorLamp',
  label: 'Stehleuchte',
  category: 'Deko',
  description: 'Warmweiße Stehleuchte – leuchtet, wenn künstliches Licht aktiviert ist.',
  defaultName: 'Stehleuchte',
  placement: { zone: 'corner', avoid: ['doorSwing'], priority: 14 },
  params: [
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 0.8, max: 2.0, step: 0.01, default: 1.55, group: 'Maße' },
    { key: 'shade', label: 'Schirm Ø', type: 'number', unit: 'cm', min: 0.2, max: 0.6, step: 0.01, default: 0.42, group: 'Maße' },
    { key: 'intensity', label: 'Helligkeit', type: 'number', unit: '%', min: 0, max: 200, step: 5, default: 100, group: 'Licht' },
  ],
  build(p, b) {
    const H = num(p, 'height'), S = num(p, 'shade');
    b.collider([-0.15, 0, -0.15], [0.15, H - 0.3, 0.15], 'Fuß');
    b.collider([-S / 2, H - 0.32, -S / 2], [S / 2, H, S / 2], 'Schirm');
    b.cylinder([0, 0.01, 0], 0.14, 0.02, 'blackMetal', { collide: false });
    b.cylinder([0, (H - 0.3) / 2, 0], 0.01, H - 0.3, 'brass', { collide: false });
    b.cylinder([0, H - 0.16, 0], S / 2, 0.3, 'lampShade', { rTop: S / 2 - 0.05, collide: false, seg: 40, glow: 'shade' });
  },
  lights(p) {
    return [{ pos: [0, num(p, 'height') - 0.2, 0], color: 0xffc58a, intensity: 6 * (num(p, 'intensity') / 100), distance: 7, group: 'lamp', glow: 'shade' }];
  },
};

export const plant: FurnitureDef = {
  type: 'plant',
  label: 'Pflanze',
  category: 'Deko',
  description: 'Große Zimmerpflanze im Keramiktopf.',
  defaultName: 'Pflanze',
  placement: { zone: 'corner', prefer: ['nearWindow'], priority: 12 },
  params: [
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 0.4, max: 2.4, step: 0.01, default: 1.3, group: 'Maße' },
    { key: 'spread', label: 'Breite', type: 'number', unit: 'cm', min: 0.3, max: 1.4, step: 0.01, default: 0.75, group: 'Maße' },
  ],
  build(p, b) {
    const H = num(p, 'height'), S = num(p, 'spread');
    const pot = Math.min(0.2, S * 0.3);
    b.collider([-pot, 0, -pot], [pot, 0.36, pot], 'Topf');
    b.collider([-S / 2, 0.36, -S / 2], [S / 2, H, S / 2], 'Blätter');
    b.cylinder([0, 0.18, 0], pot * 0.8, 0.36, 'ceramic', { rTop: pot, collide: false });
    if (!b.three) return;
    let seed = 7;
    const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const leaves = 14;
    for (let i = 0; i < leaves; i++) {
      const a = (i / leaves) * Math.PI * 2 + R() * 0.4;
      const r = (0.15 + R() * 0.35) * S;
      const y = 0.45 + R() * (H - 0.6);
      b.mesh(() => new THREE.SphereGeometry(0.5, 14, 8), i % 3 === 0 ? 'leafDark' : 'leaf', [Math.cos(a) * r, y, Math.sin(a) * r], [R() * 0.6 - 0.3, -a, 0.5 + R() * 0.5], { scale: [0.36 * S, 0.02, 0.18 * S] });
      b.mesh(() => new THREE.CylinderGeometry(0.004, 0.006, 1, 5), 'leafDark', [Math.cos(a) * r * 0.5, (y + 0.36) / 2, Math.sin(a) * r * 0.5], [0, 0, 0], { scale: [1, Math.max(0.05, y - 0.36), 1] });
    }
    void bool;
  },
};
