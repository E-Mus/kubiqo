/**
 * Elementsofa (Polstergarnitur aus Einzelteilen) – nach der Büffelleder-Garnitur aus der Kleinanzeige:
 * Zweisitzer mit Rollarmlehne, Eckelement, Einzelsitz mit hohem Steppenrücken, rundes Endstück
 * mit abnehmbaren Armlehnen und Nierenhocker auf Rollen. Jedes Teil ist ein eigenes Möbel,
 * damit sich die Garnitur frei kombinieren lässt.
 * Lokale Achsen: x = Breite, z+ = Sitzvorderkante (Blickrichtung), y nach oben.
 */
import * as THREE from 'three';
import type { V3 } from '../../core/types';
import type { PartBuilder } from '../builder';
import type { Anchor, FurnitureDef } from '../types';
import { num, str } from '../types';

const LEATHERS = [
  { value: 'leather_pistachio', label: 'Büffelleder pistazie' },
  { value: 'leather_cognac', label: 'Leder cognac' },
  { value: 'leather_black', label: 'Leder schwarz' },
  { value: 'fabric_moss', label: 'Cord moosgrün' },
  { value: 'fabric_mustard', label: 'Breitcord senf' },
];

/** Radius der Rundung am Rundende (= halbe Sitztiefe); der Hocker hat innen denselben Radius */
const ROUND_R = 0.475;
const DEF: Record<string, { w: number; d: number; bh: number }> = {
  two: { w: 1.35, d: 0.95, bh: 0.88 },    // Rollarmlehne 20 + 2 Sitze à 57,5  → kurzer Schenkel 230 mit Ecke
  single: { w: 0.75, d: 0.95, bh: 0.88 },
  corner: { w: 0.95, d: 0.95, bh: 0.88 },
  round: { w: 0.8, d: 0.95, bh: 0.88 },    // Rundende, am freien Ende halbrund → langer Schenkel 250 mit Ecke + Einzelsitz
  hocker: { w: 0.88, d: 0.62, bh: 0 },
};

function feet(b: PartBuilder, pts: [number, number][]) {
  for (const [x, z] of pts) b.cylinder([x, 0.035, z], 0.022, 0.07, 'chrome', { collide: false, seg: 14 });
}

/** Gerollte Armlehne: niedriger Korpus, oben nach außen gerollter Wulst */
function rolledArm(b: PartBuilder, x0: number, z0: number, z1: number, sh: number, mat: never, side: number) {
  const aw = 0.22, top = sh + 0.16;
  b.box([x0, 0.07, z0], [x0 + aw, top - 0.08, z1], mat, { collide: true, tag: 'Armlehne', radius: 0.05, segments: 4 });
  // Wulst etwas nach außen versetzt, vorne mit Schnecke
  const cx = x0 + aw / 2 + side * 0.03;
  b.cylinder([cx, top - 0.06, (z0 + z1) / 2 + 0.01], 0.1, z1 - z0 - 0.04, mat, { collide: false, axis: 'z', seg: 28 });
  b.cylinder([cx, top - 0.06, z1 - 0.015], 0.085, 0.03, mat, { collide: false, axis: 'z', seg: 28 });
}

function seatBlock(b: PartBuilder, x0: number, x1: number, z0: number, z1: number, sh: number, mat: never) {
  b.box([x0, 0.07, z0], [x1, sh - 0.13, z1], mat, { collide: false, radius: 0.04, segments: 3 });
  b.box([x0 + 0.01, sh - 0.15, z0 + 0.02], [x1 - 0.01, sh, z1 - 0.005], mat, { collide: false, radius: 0.06, segments: 5 });
  b.collider([x0, 0, z0], [x1, sh, z1], 'Sitzfläche');
}

/** Form in der XZ-Ebene extrudieren (Höhe y0..y1) */
function extrudeXZ(b: PartBuilder, pts: [number, number][], y0: number, y1: number, mat: never, bevel = 0.03) {
  b.mesh(() => {
    const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.01, y1 - y0 - 2 * bevel), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 32 });
    return g;
  }, mat, [0, y0 + bevel, 0], [-Math.PI / 2, 0, 0]);
}

/** Umriss der runden Endsitzfläche: hinten gerade, vorne Halbkreis */
function dShape(w: number, d: number, inset = 0): [number, number][] {
  const r = w / 2 - inset, zb = -d / 2 + inset, zc = d / 2 - w / 2;
  const out: [number, number][] = [[-r, zb], [r, zb], [r, zc]];
  for (let i = 1; i < 24; i++) { const a = (i / 24) * Math.PI; out.push([r * Math.cos(a), zc + r * Math.sin(a)]); }
  out.push([-r, zc]);
  return out;
}

/** Durchgehende Rückenlehne entlang einer Mittellinie (Plan): Polsterband, Kopfrolle oben, eine waagrechte Naht */
function bandBack(b: PartBuilder, mid: [number, number][], y0: number, y1: number, mat: never, t = 0.2) {
  const n = mid.length, L: [number, number][] = [], Rr: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [ax, az] = mid[Math.max(0, i - 1)], [bx, bz] = mid[Math.min(n - 1, i + 1)];
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
    L.push([mid[i][0] + nx * t / 2, mid[i][1] + nz * t / 2]); Rr.push([mid[i][0] - nx * t / 2, mid[i][1] - nz * t / 2]);
  }
  const poly = [...L, ...Rr.reverse()];
  // Umlaufsinn prüfen (ExtrudeGeometry braucht keine bestimmte Richtung, aber keine Selbstüberschneidung)
  extrudeXZ(b, poly, y0, y1 - 0.07, mat, 0.035);
  const curve = new THREE.CatmullRomCurve3(mid.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const seg = Math.max(8, Math.round(curve.getLength() / 0.03));
  b.mesh(() => new THREE.TubeGeometry(curve, seg, 0.085, 16, false), mat, [0, y1 - 0.085, 0]);
  // Naht als feine Wulst auf der Vorderseite (zur Sitzfläche hin)
  const front = mid.map(([x, z], i) => { const [ax, az] = mid[Math.max(0, i - 1)], [bx, bz] = mid[Math.min(n - 1, i + 1)]; const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1; return new THREE.Vector3(x - (-dz / l) * -t / 2, 0, z - (dx / l) * -t / 2); });
  b.mesh(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(front), seg, 0.01, 6, false), mat, [0, y0 + (y1 - y0) * 0.45, 0]);
}

/** Mittellinie einer Ecke: hinten entlang, abgerundet in den seitlichen Rücken (cs = Seite) */
function cornerPath(hw: number, hd: number, t: number, cs: number, rf = 0.28): [number, number][] {
  const zb = -hd + t / 2, xs = cs * (hw - t / 2), pts: [number, number][] = [[-cs * hw, zb]];
  const cxp = xs - cs * rf, czp = zb + rf;
  for (let k = 0; k <= 8; k++) { const a = -Math.PI / 2 + (k / 8) * (Math.PI / 2); pts.push([cxp + cs * rf * Math.cos(a), czp + rf * Math.sin(a)]); }
  pts.push([xs, hd]);
  return pts;
}

export const sofaElement: FurnitureDef = {
  type: 'sofaElement',
  label: 'Sofa-Element',
  category: 'Wohnen',
  description: 'Einzelteil einer Polstergarnitur: Zweisitzer mit Rollarmlehne, Einzelsitz, Eckelement, Rundende (Armlehnen aus dem Rücken klappbar) oder Nierenhocker auf Rollen. Teile frei kombinieren.',
  defaultName: 'Sofa-Element',
  wallGap: 0.01,
  params: [
    { key: 'kind', label: 'Element', type: 'select', default: 'two', group: 'Form', options: [{ value: 'two', label: 'Zweisitzer' }, { value: 'single', label: 'Einzelsitz' }, { value: 'corner', label: 'Eckelement' }, { value: 'round', label: 'Rundende' }, { value: 'hocker', label: 'Nierenhocker' }] },
    { key: 'arm', label: 'Rollarmlehne', type: 'select', default: 'none', group: 'Form', options: [{ value: 'none', label: 'Keine' }, { value: 'left', label: 'Links' }, { value: 'right', label: 'Rechts' }] },
    { key: 'cornerSide', label: 'Ecke: zweiter Rücken', type: 'select', default: 'right', group: 'Form', options: [{ value: 'left', label: 'Links' }, { value: 'right', label: 'Rechts' }] },
    { key: 'endSide', label: 'Rundende: rundes Ende', type: 'select', default: 'right', group: 'Form', options: [{ value: 'left', label: 'Links' }, { value: 'right', label: 'Rechts' }] },
    { key: 'width', label: 'Breite (0 = Standard)', type: 'number', unit: 'cm', min: 0, max: 2.2, step: 0.01, default: 0, group: 'Maße' },
    { key: 'depth', label: 'Tiefe (0 = Standard)', type: 'number', unit: 'cm', min: 0, max: 1.3, step: 0.01, default: 0, group: 'Maße' },
    { key: 'seatHeight', label: 'Sitzhöhe', type: 'number', unit: 'cm', min: 0.38, max: 0.5, step: 0.01, default: 0.45, group: 'Maße' },
    { key: 'backHeight', label: 'Rückenhöhe (0 = Standard)', type: 'number', unit: 'cm', min: 0, max: 1.1, step: 0.01, default: 0, group: 'Maße' },
    { key: 'material', label: 'Bezug', type: 'select', default: 'leather_pistachio', group: 'Material', options: LEATHERS },
  ],
  build(p, b) {
    const kind = str(p, 'kind'), D0 = DEF[kind] ?? DEF.two;
    const W = num(p, 'width') || D0.w, D = num(p, 'depth') || D0.d, sh = num(p, 'seatHeight'), bh = num(p, 'backHeight') || D0.bh;
    const mat = str(p, 'material') as never;
    const hw = W / 2, hd = D / 2, bt = 0.24;
    if (kind === 'hocker') {
      // Hocker: hinten nach innen gewölbt mit dem Radius des Rundendes (dockt dort an), vorne außen rund
      const R0 = ROUND_R + 0.01, c = Math.sqrt(Math.max(0.0001, R0 * R0 - hw * hw)), th0 = Math.asin(Math.min(1, hw / R0));
      const pts: [number, number][] = [];
      for (let k = 0; k <= 24; k++) { const th = -th0 + (k / 24) * 2 * th0; pts.push([R0 * Math.sin(th), -hd - c + R0 * Math.cos(th)]); }
      for (let k = 1; k < 24; k++) { const a = (k / 24) * Math.PI; pts.push([hw * Math.cos(a), -hd + D * Math.sin(a)]); }
      pts.reverse();
      extrudeXZ(b, pts, 0.08, 0.43, mat, 0.04);
      for (const [x, z] of [[-hw + 0.1, -hd + 0.06], [hw - 0.1, -hd + 0.06], [-hw * 0.45, hd - 0.12], [hw * 0.45, hd - 0.12]] as [number, number][]) {
        b.cylinder([x, 0.035, z], 0.035, 0.03, 'blackPlastic', { collide: false, axis: 'x', seg: 14 });
        b.cylinder([x, 0.07, z], 0.012, 0.03, 'chrome', { collide: false, seg: 8 });
      }
      // Kollisionskörper innerhalb der Form (Einbuchtung bleibt frei, damit das Rundende hineinpasst)
      const inner = (x: number) => -hd - c + Math.sqrt(R0 * R0 - x * x);
      const xs = hw * 0.68;
      b.collider([-hw, 0, inner(xs)], [-xs, 0.43, hd * 0.6], 'Hocker');
      b.collider([xs, 0, inner(xs)], [hw, 0.43, hd * 0.6], 'Hocker');
      b.collider([-xs, 0, inner(0)], [xs, 0.43, hd], 'Hocker');
      return;
    }
    if (kind === 'round') {
      // Rundende: Sitz am freien Ende halbrund (Radius = halbe Tiefe) – dort KEINE Lehne, damit der Hocker andocken kann.
      // Rücken nur hinten gerade, gleiche Höhe wie die übrigen Elemente, endet über dem Kreismittelpunkt.
      const es = str(p, 'endSide') === 'left' ? -1 : 1, r = hd, cx = es * (hw - r);
      const outline = (inset: number): [number, number][] => {
        const pts: [number, number][] = [[-es * (hw - inset), -hd + inset]];
        for (let k = 0; k <= 28; k++) { const a = -Math.PI / 2 + (k / 28) * Math.PI; pts.push([cx + es * (r - inset) * Math.cos(a), (r - inset) * Math.sin(a)]); }
        pts.push([-es * (hw - inset), hd - inset]);
        return es < 0 ? pts.reverse() : pts;
      };
      extrudeXZ(b, outline(0.03), 0.08, sh - 0.13, mat, 0.03);
      extrudeXZ(b, outline(0.015), sh - 0.15, sh, mat, 0.05);
      b.collider([Math.min(-es * hw, cx), 0, -hd], [Math.max(-es * hw, cx), sh, hd], 'Sitzfläche');
      // Halbrund durch einbeschriebene Boxen angenähert (der angedockte Hocker greift außen herum)
      for (const f of [0.7, 0.3]) { const xr = cx + es * r * Math.sqrt(1 - f * f); b.collider([Math.min(cx, xr), 0, -r * f], [Math.max(cx, xr), sh, r * f], 'Sitzfläche'); }
      feet(b, [[-es * (hw - 0.08), -hd + 0.08], [-es * (hw - 0.08), hd - 0.08], [cx + es * r * 0.65, 0]]);
      const xe = cx + es * 0.06; // Rückenende knapp hinter dem Kreismittelpunkt, rund abgeschlossen
      bandBack(b, [[-es * hw, -hd + 0.1], [(xe - es * hw) / 2, -hd + 0.1], [xe, -hd + 0.1]], sh - 0.14, DEF.two.bh, mat, 0.2);
      b.cylinder([xe, (sh - 0.14 + DEF.two.bh - 0.085) / 2, -hd + 0.1], 0.1, DEF.two.bh - 0.085 - (sh - 0.14), mat, { collide: false, seg: 20 });
      const xc = xe + es * 0.1; b.collider([Math.min(-es * hw, xc), 0, -hd], [Math.max(-es * hw, xc), DEF.two.bh, -hd + 0.22], 'Rückenlehne');
      return;
    }
    const armSide = str(p, 'arm');
    const ax0 = armSide === 'left' ? -hw + 0.22 : -hw, ax1 = armSide === 'right' ? hw - 0.22 : hw;
    if (kind === 'corner') {
      const cs = str(p, 'cornerSide') === 'left' ? -1 : 1;
      const sx0 = cs < 0 ? -hw + bt : -hw, sx1 = cs > 0 ? hw - bt : hw;
      seatBlock(b, -hw, hw, -hd + bt, hd, sh, mat);
      b.box([-hw, 0.07, -hd], [hw, sh - 0.13, -hd + bt], mat, { collide: false, radius: 0.04 });
      bandBack(b, cornerPath(hw, hd, 0.2, cs), sh - 0.14, bh, mat, 0.2);
      b.collider([-hw, 0, -hd], [hw, bh, -hd + 0.22], 'Rückenlehne');
      b.collider([cs > 0 ? hw - 0.22 : -hw, 0, -hd], [cs > 0 ? hw : -hw + 0.22, bh, hd], 'Rückenlehne');
      void sx0; void sx1;
      feet(b, [[-hw + 0.08, -hd + 0.08], [hw - 0.08, -hd + 0.08], [-hw + 0.08, hd - 0.08], [hw - 0.08, hd - 0.08]]);
      return;
    }
    // Zweisitzer / Einzelsitz
    const n = kind === 'two' ? 2 : 1;
    b.box([ax0, 0.07, -hd], [ax1, sh - 0.13, hd], mat, { collide: false, radius: 0.04 });
    const cw = (ax1 - ax0) / n;
    for (let i = 0; i < n; i++) b.box([ax0 + i * cw + 0.006, sh - 0.15, -hd + bt - 0.02], [ax0 + (i + 1) * cw - 0.006, sh, hd - 0.005], mat, { collide: false, radius: 0.06, segments: 5 });
    b.collider([ax0, 0, -hd], [ax1, sh, hd], 'Sitzfläche');
    bandBack(b, [[ax0, -hd + 0.1], [(ax0 + ax1) / 2, -hd + 0.1], [ax1, -hd + 0.1]], sh - 0.14, bh, mat, 0.2);
    b.collider([ax0, 0, -hd], [ax1, bh, -hd + 0.22], 'Rückenlehne');
    for (let i = 1; i < n; i++) b.box([ax0 + i * cw - 0.004, sh, -hd + 0.19], [ax0 + i * cw + 0.004, bh - 0.12, -hd + 0.215], mat, { collide: false }); // Fuge zwischen den Rückenkissen
    if (armSide === 'left') rolledArm(b, -hw, -hd, hd, sh, mat, -1);
    if (armSide === 'right') rolledArm(b, hw - 0.22, -hd, hd, sh, mat, 1);
    if (kind === 'single') b.box([ax0 + 0.05, 0.1, hd - 0.01], [ax1 - 0.05, sh - 0.17, hd + 0.005], mat, { collide: false }); // Schubladenfront
    feet(b, [[-hw + 0.08, -hd + 0.08], [hw - 0.08, -hd + 0.08], [-hw + 0.08, hd - 0.08], [hw - 0.08, hd - 0.08]]);
  },
  anchors(p, ctx) {
    const kind = str(p, 'kind'), D0 = DEF[kind] ?? DEF.two;
    if (kind === 'hocker') return [];
    const W = num(p, 'width') || D0.w, D = num(p, 'depth') || D0.d, sh = num(p, 'seatHeight');
    const eyeY = sh + ctx.userHeight * 0.38, z = -D / 2 + Math.min(0.58, D * 0.55);
    const xs = kind === 'two' ? [-W / 4, W / 4] : [0];
    return xs.map((x, i): Anchor => ({ kind: 'viewer', label: `Sofa-Element Sitzplatz ${i + 1}`, eye: [x, eyeY, z] as V3, look: [0, -0.05, 1] as V3, ignoreOwnTags: 'all' }));
  },
};
