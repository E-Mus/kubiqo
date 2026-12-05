import * as THREE from 'three';
import type { Params } from '../../core/types';
import { ERGO } from '../../config/defaults';
import type { FurnitureDef } from '../types';
import { bool, num, str } from '../types';
import { buildKallax, kallaxSize } from './storage';

export function monitorSize(inch: number) {
  const diag = inch * 0.0254;
  const pw = (diag * 16) / Math.hypot(16, 9);
  const ph = (diag * 9) / Math.hypot(16, 9);
  return { pw, ph, mw: pw + 0.018, mh: ph + 0.02 };
}

export function deskMetrics(p: Params) {
  const h = num(p, 'height');
  const d = num(p, 'depth');
  const { mh } = monitorSize(num(p, 'monitorSize', 27));
  const elev = num(p, 'monitorElevation', 0.1);
  const n = num(p, 'monitors', 2);
  const monitorZ = -d / 2 + num(p, 'monitorDistance', 0.2);
  return {
    height: h,
    standing: h >= ERGO.standingThreshold,
    monitorBottom: h + elev,
    monitorTop: n > 0 ? h + elev + mh : h,
    monitorCenterY: h + elev + mh / 2,
    monitorZ,
  };
}

export const desk: FurnitureDef = {
  type: 'desk',
  label: 'Steh-Schreibtisch',
  category: 'Bestand',
  owned: true,
  description: 'Elektrisch höhenverstellbar, Eichenplatte 160 × 91 cm, zwei 27″-Monitore, PC, Tastatur und Maus bewegen sich mit.',
  defaultName: 'Schreibtisch (Eiche)',
  wallGap: 0.0,
  placement: { zone: 'wall', backToWall: true, prefer: ['nearWindow', 'sideToWindow'], frontClearance: 0.9, priority: 68, companions: [{ type: 'officeChair', anchor: 'front', gap: 0.34, optional: true }] },
  params: [
    { key: 'height', label: 'Tischhöhe', type: 'number', unit: 'cm', min: 0.62, max: 1.27, step: 0.005, default: 0.74, group: 'Höhe', slider: true },
    { key: 'width', label: 'Breite', type: 'number', unit: 'cm', min: 1.0, max: 2.2, step: 0.01, default: 1.6, group: 'Maße' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.6, max: 1.0, step: 0.01, default: 0.91, group: 'Maße' },
    { key: 'topThickness', label: 'Plattenstärke', type: 'number', unit: 'cm', min: 0.016, max: 0.05, step: 0.001, default: 0.026, group: 'Maße', assumption: true },
    { key: 'legInset', label: 'Säulen-Einzug', type: 'number', unit: 'cm', min: 0.05, max: 0.4, step: 0.01, default: 0.18, group: 'Gestell', assumption: true },
    {
      key: 'frameColor', label: 'Gestellfarbe', type: 'select', default: 'blackMetal', group: 'Gestell', assumption: true,
      options: [{ value: 'blackMetal', label: 'Schwarz' }, { value: 'whiteMetal', label: 'Weiß' }, { value: 'greyMetal', label: 'Grau' }],
    },
    { key: 'monitors', label: 'Anzahl Monitore', type: 'number', unit: '', min: 0, max: 3, step: 1, default: 2, group: 'Monitore' },
    { key: 'monitorSize', label: 'Diagonale', type: 'number', unit: 'in', min: 21, max: 34, step: 1, default: 27, group: 'Monitore' },
    { key: 'monitorAngle', label: 'Winkel außen', type: 'number', unit: 'deg', min: 0, max: 35, step: 1, default: 14, group: 'Monitore' },
    { key: 'monitorElevation', label: 'Unterkante über Platte', type: 'number', unit: 'cm', min: 0.03, max: 0.3, step: 0.005, default: 0.1, group: 'Monitore', assumption: true },
    { key: 'monitorDistance', label: 'Abstand Hinterkante', type: 'number', unit: 'cm', min: 0.08, max: 0.75, step: 0.01, default: 0.2, group: 'Monitore' },
    {
      key: 'pc', label: 'Desktop-PC', type: 'select', default: 'deskRight', group: 'PC & Eingabe',
      options: [{ value: 'deskRight', label: 'Auf der Platte rechts' }, { value: 'deskLeft', label: 'Auf der Platte links' }, { value: 'floorRight', label: 'Boden rechts neben dem Tisch' }, { value: 'floorLeft', label: 'Boden links neben dem Tisch' }, { value: 'none', label: 'Kein PC' }],
    },
    { key: 'keyboard', label: 'Tastatur & Maus', type: 'boolean', default: true, group: 'PC & Eingabe' },
    { key: 'deskMat', label: 'Schreibtischunterlage', type: 'boolean', default: true, group: 'PC & Eingabe' },
    {
      key: 'underShelf', label: 'Position', type: 'select', default: 'back', group: 'Regal (KALLAX-Art) – fest verbunden',
      options: [{ value: 'back', label: 'Unter dem Tisch hinten' }, { value: 'sideLeft', label: 'Neben dem Tisch links' }, { value: 'sideRight', label: 'Neben dem Tisch rechts' }, { value: 'none', label: 'Kein Regal' }],
    },
    { key: 'underShelfCols', label: 'Fächer', type: 'number', unit: '', min: 1, max: 4, step: 1, default: 3, group: 'Regal (KALLAX-Art) – fest verbunden' },
    { key: 'underShelfOffset', label: 'Seitlich verschieben', type: 'number', unit: 'cm', min: -0.6, max: 0.6, step: 0.01, default: 0, group: 'Regal (KALLAX-Art) – fest verbunden' },
    { key: 'underShelfColor', label: 'Farbe', type: 'select', default: 'whiteLacquer', group: 'Regal (KALLAX-Art) – fest verbunden', options: [{ value: 'whiteLacquer', label: 'Weiß' }, { value: 'blackLacquer', label: 'Schwarzbraun' }, { value: 'oak', label: 'Eiche-Optik' }] },
    { key: 'underShelfBoxes', label: 'Stoffboxen', type: 'boolean', default: true, group: 'Regal (KALLAX-Art) – fest verbunden' },
  ],
  variants: [
    { group: 'Höhe', label: 'Sitzen 74', params: { height: 0.74 } },
    { group: 'Höhe', label: 'Sitzen 72', params: { height: 0.72 } },
    { group: 'Höhe', label: 'Stehen 108', params: { height: 1.08 } },
    { group: 'Höhe', label: 'Stehen 115', params: { height: 1.15 } },
    { group: 'Regal', label: 'Hinten unter dem Tisch', params: { underShelf: 'back' } },
    { group: 'Regal', label: 'Links daneben', params: { underShelf: 'sideLeft' } },
    { group: 'Regal', label: 'Rechts daneben', params: { underShelf: 'sideRight' } },
    { group: 'Regal', label: 'Ohne', params: { underShelf: 'none' } },
    { group: 'PC', label: 'Auf dem Tisch rechts', params: { pc: 'deskRight' } },
    { group: 'PC', label: 'Auf dem Tisch links', params: { pc: 'deskLeft' } },
    { group: 'PC', label: 'Boden rechts', params: { pc: 'floorRight' } },
    { group: 'PC', label: 'Boden links', params: { pc: 'floorLeft' } },
  ],

  build(p, b) {
    const w = num(p, 'width'), d = num(p, 'depth'), h = num(p, 'height'), t = num(p, 'topThickness');
    const frame = str(p, 'frameColor', 'blackMetal');
    const inset = num(p, 'legInset');
    const hw = w / 2, hd = d / 2;

    // Tischplatte Eiche
    b.box([-hw, h - t, -hd], [hw, h, hd], 'oak', { tag: 'Tischplatte', grain: 'x', radius: 0.004 });

    // Gestell: zwei Teleskopsäulen, T-Füße, Querzarge
    for (const sx of [-1, 1]) {
      const x = sx * (hw - inset);
      b.box([x - 0.035, 0, -hd + 0.06], [x + 0.035, 0.035, hd - 0.06], frame, { tag: 'Fuß', radius: 0.006 });
      const lowerTop = Math.min(0.6, h - t - 0.06);
      b.box([x - 0.04, 0.035, -0.035], [x + 0.04, lowerTop, 0.035], frame, { tag: 'Säule', radius: 0.004 });
      b.box([x - 0.033, lowerTop - 0.02, -0.028], [x + 0.033, h - t - 0.03, 0.028], frame, { tag: 'Säule', radius: 0.003 });
      b.box([x - 0.03, h - t - 0.03, -hd + 0.07], [x + 0.03, h - t, hd - 0.07], frame, { tag: 'Zarge' });
      // Gleiter
      for (const sz of [-1, 1]) b.cylinder([x, 0.006, sz * (hd - 0.08)], 0.018, 0.012, 'blackPlastic', { collide: false });
    }
    b.box([-(hw - inset), h - t - 0.055, -0.03], [hw - inset, h - t - 0.03, 0.03], frame, { tag: 'Zarge' });
    // Bedienteil
    b.box([hw - 0.26, h - t - 0.022, hd - 0.075], [hw - 0.12, h - t, hd - 0.035], 'blackPlastic', { collide: false });

    // Monitore
    const n = Math.round(num(p, 'monitors'));
    const { pw, ph, mw, mh } = monitorSize(num(p, 'monitorSize'));
    const elev = num(p, 'monitorElevation');
    const ang = (num(p, 'monitorAngle') * Math.PI) / 180;
    const zb = -hd + num(p, 'monitorDistance');
    const y0 = h + elev;
    let mi = 0;
    const monitor = (cx: number, cz: number, rot: number) => {
      const key = mi++ % 2 === 0 ? 'monitorScreen' : 'monitorScreen2';
      b.sub([cx, 0, cz], rot, (m) => {
        m.box([-mw / 2, y0, -0.012], [mw / 2, y0 + mh, 0.012], 'monitorBody', { tag: 'Monitor', radius: 0.004 });
        m.box([-mw / 2 + 0.06, y0 + 0.05, -0.05], [mw / 2 - 0.06, y0 + mh - 0.06, -0.012], 'monitorBody', { tag: 'Monitor', radius: 0.01 });
        m.mesh(() => new THREE.PlaneGeometry(pw, ph), key, [0, y0 + 0.012 + ph / 2, 0.0126], [0, 0, 0], { cast: false });
        // Fuß
        m.box([-0.035, h, -0.08], [0.035, y0 + mh * 0.55, -0.05], 'monitorBody', { tag: 'Monitorfuß', radius: 0.008 });
        m.box([-0.12, h, -0.17], [0.12, h + 0.012, 0.02], 'monitorBody', { tag: 'Monitorfuß', radius: 0.006 });
      });
    };
    if (n === 1) monitor(0, zb, 0);
    if (n >= 2) {
      const half = n === 3 ? mw / 2 : 0.003;
      if (n === 3) monitor(0, zb, 0);
      for (const sx of [-1, 1]) {
        const rot = -sx * ang;
        // Innenkante bei x = sx*half, Monitor dreht um diese Kante nach vorne
        const cx = sx * half + sx * (mw / 2) * Math.cos(rot);
        const cz = zb - sx * (mw / 2) * Math.sin(rot);
        monitor(cx, cz, rot);
      }
    }

    // PC
    const pc = str(p, 'pc');
    if (pc !== 'none') {
      const pcW = 0.215, pcH = 0.47, pcD = 0.45;
      const side = pc.endsWith('Left') ? -1 : 1;
      const onDesk = pc.startsWith('desk');
      const px = side * (hw - pcW / 2 - 0.05);
      const pz = onDesk ? -hd + pcD / 2 + 0.03 : -hd + pcD / 2 + 0.02;
      const py = onDesk ? h : 0.01;
      // Boden: neben dem Tisch (zwischen Säule und Kallax ist kein Platz)
      const usSide = str(p, 'underShelf') === (side < 0 ? 'sideLeft' : 'sideRight');
      const pxF = onDesk ? px : side * (hw + pcW / 2 + 0.02 + (usSide ? kallaxSize({ cols: num(p, 'underShelfCols', 3), rows: 1 }).W + 0.02 : 0));
      b.box([pxF - pcW / 2, py, pz - pcD / 2], [pxF + pcW / 2, py + pcH, pz + pcD / 2], 'pcCase', { tag: 'PC', radius: 0.006 });
      // Glasseite + LED
      b.box([pxF - side * (pcW / 2 + 0.001) - 0.001, py + 0.05, pz - pcD / 2 + 0.04], [pxF - side * (pcW / 2 + 0.001) + 0.001, py + pcH - 0.04, pz + pcD / 2 - 0.04], 'pcGlass', { collide: false, cast: false });
      b.box([pxF - 0.06, py + pcH - 0.05, pz + pcD / 2 + 0.0005], [pxF + 0.06, py + pcH - 0.045, pz + pcD / 2 + 0.002], 'ledWhite', { collide: false, cast: false });
    }

    // Regal fest mit dem Tisch verbunden (bleibt am Boden, wenn der Tisch hochfährt)
    const us = str(p, 'underShelf', 'back');
    if (us !== 'none') {
      const ks = kallaxSize({ cols: num(p, 'underShelfCols', 3), rows: 1 });
      const kd = 0.39;
      const off = num(p, 'underShelfOffset');
      const kx = us === 'back' ? off : us === 'sideLeft' ? -(hw + ks.W / 2 + 0.01) : hw + ks.W / 2 + 0.01;
      const kz = -hd + kd / 2 + (us === 'back' ? 0 : 0);
      b.sub([kx, 0, kz], 0, (s) => buildKallax(s, ks, kd, str(p, 'underShelfColor', 'whiteLacquer'), bool(p, 'underShelfBoxes'), 'Regal unter dem Tisch'));
    }

    if (bool(p, 'deskMat')) b.box([-0.45, h, hd - 0.47], [0.45, h + 0.003, hd - 0.05], 'felt', { collide: false, cast: false });
    if (bool(p, 'keyboard')) {
      b.box([-0.26, h + 0.003, hd - 0.28], [0.18, h + 0.026, hd - 0.15], 'keyboard', { collide: false, radius: 0.006 });
      b.box([0.26, h + 0.003, hd - 0.26], [0.325, h + 0.04, hd - 0.14], 'keyboard', { collide: false, radius: 0.02, segments: 4 });
    }
  },

  anchors(p, ctx) {
    const m = deskMetrics(p);
    const d = num(p, 'depth');
    const eyeY = m.standing ? ctx.userHeight * 0.935 : ctx.userHeight * 0.68;
    const ez = d / 2 + (m.standing ? 0.3 : 0.42);
    return [
      {
        kind: 'desk',
        label: m.standing ? 'Stehen am Schreibtisch' : 'Sitzen am Schreibtisch',
        eye: [0, eyeY, ez],
        look: [0, m.monitorCenterY - eyeY, m.monitorZ - ez],
        ignoreOwnTags: 'all',
      },
    ];
  },

  accessPoints(p) {
    return [{ label: 'Arbeitsplatz', pos: [0, num(p, 'depth') / 2 + 0.55] }];
  },
};
