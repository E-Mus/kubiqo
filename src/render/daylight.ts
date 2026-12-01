import * as THREE from 'three';
import type { Occluder, RoomView } from '../room/RoomBuilder';

/**
 * Verschattung des Tageslichts durch die Umgebung.
 * - Fern: Gebäude als Prismen (OSM-Grundriss × Höhe). Ein Strahl vom Fenster Richtung Sonne
 *   steigt nur an (Sonne über dem Horizont) und kann ein Prisma daher nur durch eine Seitenwand
 *   treffen → exakter Kantentest in der Ebene + Höhe am Treffpunkt.
 * - Nah: Balkondach, Seitenwände, Boden als Quader (für den Himmelsanteil). Der direkte
 *   Schatten von Dach und Seitenwänden kommt zusätzlich über die Schattenkarte.
 */
export interface DaylightSite {
  samples: THREE.Vector3[][]; // je Fenster 3×3 Messpunkte auf der Außenebene
  outward: THREE.Vector3[]; // Außennormale je Fenster
  occluders: Occluder[];
  near: THREE.Box3[];
  skyView: number; // 0..1 sichtbarer Himmelsanteil (kosinusgewichtet, relativ zu freier Sicht)
}

const tmpRay = new THREE.Ray();
const tmpHit = new THREE.Vector3();

/** Trifft der Strahl von p in Richtung d (normiert, d.y ≥ 0) ein Gebäude? */
export function blockedFar(p: THREE.Vector3, d: THREE.Vector3, occ: Occluder[], maxDist = 400) {
  const hl = Math.hypot(d.x, d.z);
  if (hl < 1e-6) return false; // senkrecht nach oben
  const ux = d.x / hl, uz = d.z / hl, slope = d.y / hl;
  for (const o of occ) {
    const P = o.poly;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      const ex = b[0] - a[0], ez = b[1] - a[1];
      const den = ux * ez - uz * ex;
      if (Math.abs(den) < 1e-9) continue;
      const wx = a[0] - p.x, wz = a[1] - p.z;
      const t = (wx * ez - wz * ex) / den; // Horizontaldistanz entlang des Strahls
      const s = (wx * uz - wz * ux) / den; // Lage auf der Kante
      if (t <= 0.02 || t > maxDist || s < 0 || s > 1) continue;
      const y = p.y + t * slope;
      if (y >= o.y0 && y <= o.y1) return true;
    }
  }
  return false;
}

export function blockedNear(p: THREE.Vector3, d: THREE.Vector3, near: THREE.Box3[]) {
  tmpRay.origin.copy(p);
  tmpRay.direction.copy(d);
  for (const b of near) {
    if (b.containsPoint(p)) continue;
    const hit = tmpRay.intersectBox(b, tmpHit);
    if (hit && hit.distanceTo(p) > 0.01) return true;
  }
  return false;
}

export function buildDaylightSite(view: RoomView): DaylightSite {
  const samples: THREE.Vector3[][] = [];
  const outward: THREE.Vector3[] = [];
  for (const w of view.windowLights) {
    const out = w.normal.clone().multiplyScalar(-1).normalize();
    const along = new THREE.Vector3(-out.z, 0, out.x);
    const pts: THREE.Vector3[] = [];
    for (const fu of [-1 / 3, 0, 1 / 3]) for (const fv of [-1 / 3, 0, 1 / 3]) {
      pts.push(w.center.clone().addScaledVector(out, 0.42).addScaledVector(along, fu * w.width).add(new THREE.Vector3(0, fv * w.height, 0)));
    }
    samples.push(pts);
    outward.push(out);
  }
  const site: DaylightSite = { samples, outward, occluders: view.occluders, near: view.nearOccluders, skyView: 1 };
  site.skyView = skyViewFactor(site);
  return site;
}

/** Kosinusgewichteter Himmelsanteil vor den Fenstern (1 = freie Halbkugel bis zum Horizont) */
function skyViewFactor(site: DaylightSite) {
  let vis = 0, tot = 0;
  const d = new THREE.Vector3();
  site.samples.forEach((pts, wi) => {
    const out = site.outward[wi];
    const baseAz = Math.atan2(out.x, out.z);
    const p = pts[4];
    for (let i = 0; i < 24; i++) {
      const phi = baseAz + (-0.5 + (i + 0.5) / 24) * Math.PI;
      for (let j = 0; j < 10; j++) {
        const th = ((j + 0.5) / 10) * (Math.PI / 2);
        d.set(Math.sin(phi) * Math.cos(th), Math.sin(th), Math.cos(phi) * Math.cos(th));
        const w = Math.max(0, d.dot(out)) * Math.cos(th);
        if (w <= 0) continue;
        tot += w;
        if (!blockedFar(p, d, site.occluders) && !blockedNear(p, d, site.near)) vis += w;
      }
    }
  });
  return tot > 0 ? vis / tot : 1;
}

/**
 * Anteil der Fensterflächen, die die Sonnenscheibe direkt sehen (0..1).
 * Nur Gebäude der Umgebung und die eigene Fassade; Balkon über die Schattenkarte.
 */
export function sunVisibility(site: DaylightSite, dir: THREE.Vector3) {
  if (dir.y <= 0) return { fraction: 0, inside: 0, facing: 0, perWindow: site.samples.map(() => 0) };
  let n = 0, k = 0, kin = 0, facing = 0;
  const perWindow = site.samples.map((pts, wi) => {
    const f = dir.x * site.outward[wi].x + dir.z * site.outward[wi].z;
    facing = Math.max(facing, f);
    if (f <= 0.01) { n += pts.length; return 0; }
    let v = 0;
    for (const p of pts) {
      n++;
      if (blockedFar(p, dir, site.occluders)) continue;
      k++;
      if (!blockedNear(p, dir, site.near)) { v++; kin++; }
    }
    return v / pts.length;
  });
  /** fraction: Sonne erreicht die Fassade (Gebäude frei); inside: zusätzlich nicht vom Balkon verschattet */
  return { fraction: n ? k / n : 0, inside: n ? kin / n : 0, facing, perWindow };
}
