import * as THREE from 'three';
import type { PartBuilder } from '../builder';
import type { V3 } from '../../core/types';

export const CURTAIN_FABRICS = [
  { value: 'curtain_linen', label: 'Leinen natur' },
  { value: 'curtain_sheer', label: 'Voile (transparent)' },
  { value: 'curtain_velvet', label: 'Samt ochsenblut' },
  { value: 'curtain_greenLinen', label: 'Leinen olivgrün' },
  { value: 'curtain_moss', label: 'Moosgrün (wie die Couch)' },
  { value: 'curtain_greenVelvet', label: 'Samt tannengrün' },
  { value: 'curtain_black', label: 'Molton schwarz (Verdunklung)' },
  { value: 'curtain_tarpBlue', label: 'Bauplane blau' },
  { value: 'curtain_tarpGreen', label: 'Bauplane grün' },
  { value: 'curtain_netOrange', label: 'Absperrnetz orange' },
];

/** Gefaltete Vorhangbahn in der lokalen x/y-Ebene (x von 0 bis w, y von 0 bis -h) */
export function pleatGeometry(w: number, h: number, gathered: number) {
  const segX = Math.max(8, Math.round(w / 0.02));
  const geo = new THREE.PlaneGeometry(w, h, segX, 2);
  geo.translate(w / 2, -h / 2, 0);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  // stärker gerafft = engere, tiefere Falten
  const pitch = 0.16 - 0.08 * gathered;
  const amp = 0.018 + 0.03 * gathered;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const sway = Math.sin(y * 3.1 + x * 0.7) * 0.004;
    pos.setZ(i, Math.sin((x / pitch) * Math.PI * 2) * amp + sway);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Baut eine Vorhangbahn zwischen a und b (Grundriss, lokale Koordinaten) mit Stange.
 * closed: 0 = ganz offen (zur Seite gerafft), 1 = ganz zugezogen. Zwei Schals von den Enden aus.
 */
export function curtainRun(b: PartBuilder, a: V3, c: V3, top: number, bottom: number, closed: number, mat: string, o: { rod?: boolean; tag?: string; split?: boolean } = {}) {
  const dx = c[0] - a[0], dz = c[2] - a[2];
  const L = Math.hypot(dx, dz);
  if (L < 0.05) return;
  const rot = Math.atan2(-dz, dx);
  const h = top - bottom;
  const halves = o.split === false ? [{ from: 0, dir: 1 }] : [{ from: 0, dir: 1 }, { from: L, dir: -1 }];
  const share = L / halves.length;
  const minW = 0.1;
  const w = Math.max(minW, share * Math.min(1, Math.max(0, closed)));
  const gathered = 1 - Math.min(1, w / share);
  b.sub([a[0], 0, a[2]], rot, (s) => {
    if (o.rod !== false) s.cylinder([L / 2, top + 0.02, 0], 0.01, L, 'blackMetal', { axis: 'x', collide: false });
    for (const hv of halves) {
      const x0 = hv.dir > 0 ? hv.from : hv.from - w;
      s.mesh(() => pleatGeometry(w, h, gathered), mat, [x0, top, 0], [0, 0, 0], { cast: !mat.includes('sheer') && !mat.includes('net') });
      s.collider([x0, bottom, -0.04], [x0 + w, top, 0.04], o.tag ?? 'Vorhang');
    }
  });
}
