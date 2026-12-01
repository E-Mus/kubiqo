import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { V3 } from '../core/types';
import type { Collider } from './types';

/** Materialschlüssel – werden im Browser auf PBR-Materialien abgebildet */
export type MatKey = string;

export interface MaterialProvider {
  get(key: MatKey): THREE.Material;
}

export type Grain = 'x' | 'y' | 'z';

interface BoxOpts {
  /** leuchtendes Teil – wird vom Lichtsystem pro Möbel animiert */
  glow?: string;
  tag?: string;
  collide?: boolean;
  grain?: Grain;
  radius?: number;
  segments?: number;
  cast?: boolean;
  receive?: boolean;
  name?: string;
}

/**
 * Baut Möbel parametrisch. Im Browser entstehen Meshes UND Kollisionskörper,
 * in Node (Validierung) nur die Kollisionskörper.
 */
export class PartBuilder {
  readonly group: THREE.Group | null;
  readonly colliders: Collider[] = [];
  constructor(private mats: MaterialProvider | null) {
    this.group = mats ? new THREE.Group() : null;
  }

  get three() {
    return this.mats !== null;
  }

  collider(min: V3, max: V3, tag: string) {
    this.colliders.push({ min: [...min] as V3, max: [...max] as V3, tag });
  }

  /** Quader über Min/Max-Ecken */
  box(min: V3, max: V3, mat: MatKey, o: BoxOpts = {}): THREE.Mesh | null {
    const w = Math.max(1e-4, max[0] - min[0]);
    const h = Math.max(1e-4, max[1] - min[1]);
    const d = Math.max(1e-4, max[2] - min[2]);
    if (o.collide !== false) this.collider(min, max, o.tag ?? 'Korpus');
    if (!this.mats || !this.group) return null;
    let geo: THREE.BufferGeometry;
    if (o.radius && o.radius > 0) {
      const r = Math.min(o.radius, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
      geo = new RoundedBoxGeometry(w, h, d, o.segments ?? 3, Math.max(0.0005, r));
    } else {
      geo = new THREE.BoxGeometry(w, h, d);
    }
    scaleBoxUV(geo, w, h, d, o.grain ?? longest(w, h, d));
    const mesh = new THREE.Mesh(geo, this.mats.get(mat));
    mesh.position.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    mesh.castShadow = o.cast ?? true;
    mesh.receiveShadow = o.receive ?? true;
    if (o.name) mesh.name = o.name;
    if (o.glow) { mesh.userData.glow = o.glow; mesh.castShadow = false; }
    this.group.add(mesh);
    return mesh;
  }

  /** Viele kleine Leuchtpunkte (Lichterkette) als InstancedMesh mit Einzelfarben */
  bulbs(points: V3[], radius: number, fairy: { id: string; colors: number[]; pattern: string; speed: number }) {
    if (!this.mats || !this.group || !points.length) return null;
    const geo = new THREE.SphereGeometry(radius, 8, 6);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const im = new THREE.InstancedMesh(geo, mat, points.length);
    const m4 = new THREE.Matrix4();
    const col = new THREE.Color();
    points.forEach((p, i) => {
      m4.makeTranslation(p[0], p[1], p[2]);
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col.set(fairy.colors[i % fairy.colors.length]));
    });
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = false;
    im.receiveShadow = false;
    im.userData.fairy = { ...fairy, base: points.map((_, i) => fairy.colors[i % fairy.colors.length]) };
    im.userData.noAO = true;
    this.group.add(im);
    return im;
  }

  /** Balken zwischen zwei Punkten (z. B. Kopfband). Kollision wird gestuft angenähert. */
  beam(p0: V3, p1: V3, w: number, h: number, mat: MatKey, o: { tag?: string; collide?: boolean; steps?: number; up?: V3 } = {}) {
    const steps = o.steps ?? 4;
    if (o.collide !== false) {
      // exakte AABB je Teilstück: Länge entlang dir, h in der Ebene (yAxis), w senkrecht (zAxis)
      const d: V3 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
      const dl = Math.hypot(d[0], d[1], d[2]) || 1;
      const dir: V3 = [d[0] / dl, d[1] / dl, d[2] / dl];
      const up = o.up ?? [0, 1, 0];
      let zA: V3 = [dir[1] * up[2] - dir[2] * up[1], dir[2] * up[0] - dir[0] * up[2], dir[0] * up[1] - dir[1] * up[0]];
      const zl = Math.hypot(zA[0], zA[1], zA[2]);
      zA = zl < 1e-6 ? [0, 0, 1] : [zA[0] / zl, zA[1] / zl, zA[2] / zl];
      const yA: V3 = [zA[1] * dir[2] - zA[2] * dir[1], zA[2] * dir[0] - zA[0] * dir[2], zA[0] * dir[1] - zA[1] * dir[0]];
      for (let i = 0; i < steps; i++) {
        const a = lerp3(p0, p1, i / steps), b = lerp3(p0, p1, (i + 1) / steps);
        const ext = [0, 1, 2].map((k) => Math.abs(yA[k]) * h / 2 + Math.abs(zA[k]) * w / 2);
        this.collider(
          [Math.min(a[0], b[0]) - ext[0], Math.min(a[1], b[1]) - ext[1], Math.min(a[2], b[2]) - ext[2]],
          [Math.max(a[0], b[0]) + ext[0], Math.max(a[1], b[1]) + ext[1], Math.max(a[2], b[2]) + ext[2]],
          o.tag ?? 'Balken',
        );
      }
    }
    if (!this.mats || !this.group) return null;
    const v0 = new THREE.Vector3(...p0), v1 = new THREE.Vector3(...p1);
    const L = v0.distanceTo(v1);
    const geo = new THREE.BoxGeometry(L, h, w);
    scaleBoxUV(geo, L, h, w, 'x');
    const mesh = new THREE.Mesh(geo, this.mats.get(mat));
    mesh.position.copy(v0).add(v1).multiplyScalar(0.5);
    const dir = v1.clone().sub(v0).normalize();
    const up = new THREE.Vector3(...(o.up ?? [0, 1, 0]));
    // Basis: X = Balkenrichtung, Z = senkrecht zu X und up
    let zAxis = new THREE.Vector3().crossVectors(dir, up);
    if (zAxis.lengthSq() < 1e-8) zAxis = new THREE.Vector3(0, 0, 1);
    zAxis.normalize();
    const yAxis = new THREE.Vector3().crossVectors(zAxis, dir).normalize();
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir, yAxis, zAxis));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  cylinder(center: V3, r: number, h: number, mat: MatKey, o: BoxOpts & { rTop?: number; axis?: Grain; seg?: number } = {}) {
    if (o.collide !== false) {
      const ax = o.axis ?? 'y';
      const half: V3 = ax === 'y' ? [r, h / 2, r] : ax === 'x' ? [h / 2, r, r] : [r, r, h / 2];
      this.collider(
        [center[0] - half[0], center[1] - half[1], center[2] - half[2]],
        [center[0] + half[0], center[1] + half[1], center[2] + half[2]],
        o.tag ?? 'Zylinder',
      );
    }
    if (!this.mats || !this.group) return null;
    const geo = new THREE.CylinderGeometry(o.rTop ?? r, r, h, o.seg ?? 24);
    const mesh = new THREE.Mesh(geo, this.mats.get(mat));
    mesh.position.set(...center);
    if (o.axis === 'x') mesh.rotation.z = Math.PI / 2;
    if (o.axis === 'z') mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = o.cast ?? true;
    mesh.receiveShadow = o.receive ?? true;
    if (o.glow) { mesh.userData.glow = o.glow; mesh.castShadow = false; }
    this.group.add(mesh);
    return mesh;
  }

  /** Beliebige Geometrie ohne Kollision (Deko). Geometrie wird nur im Browser erzeugt. */
  mesh(make: () => THREE.BufferGeometry, mat: MatKey, pos: V3, rot: V3 = [0, 0, 0], o: { cast?: boolean; receive?: boolean; scale?: V3 } = {}) {
    if (!this.mats || !this.group) return null;
    const mesh = new THREE.Mesh(make(), this.mats.get(mat));
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    if (o.scale) mesh.scale.set(...o.scale);
    mesh.castShadow = o.cast ?? true;
    mesh.receiveShadow = o.receive ?? true;
    this.group.add(mesh);
    return mesh;
  }

  /** Untergruppe mit eigener Transformation */
  sub(pos: V3, rotY: number, fn: (b: PartBuilder) => void, colliderMode: 'aabb' | 'none' = 'aabb') {
    const child = new PartBuilder(this.mats);
    fn(child);
    if (colliderMode === 'aabb') {
      for (const c of child.colliders) {
        const pts: V3[] = [];
        for (const x of [c.min[0], c.max[0]]) for (const z of [c.min[2], c.max[2]]) {
          const cs = Math.cos(rotY), sn = Math.sin(rotY);
          pts.push([pos[0] + x * cs + z * sn, 0, pos[2] - x * sn + z * cs]);
        }
        this.collider(
          [Math.min(...pts.map((p) => p[0])), c.min[1] + pos[1], Math.min(...pts.map((p) => p[2]))],
          [Math.max(...pts.map((p) => p[0])), c.max[1] + pos[1], Math.max(...pts.map((p) => p[2]))],
          c.tag,
        );
      }
    }
    if (child.group && this.group) {
      child.group.position.set(...pos);
      child.group.rotation.y = rotY;
      this.group.add(child.group);
    }
    return child.group;
  }

  /** Untergruppe mit beliebiger Drehung (Euler, Reihenfolge YZX). Kollisionen als umschließende AABB. */
  subRot(pos: V3, rot: V3, fn: (b: PartBuilder) => void) {
    const child = new PartBuilder(this.mats);
    fn(child);
    const [rx, ry, rz] = rot;
    // Matrix R = Ry · Rz · Rx
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    const Rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
    const Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
    const Rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
    const mm = (A: number[][], B: number[][]) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
    const R = mm(mm(Ry, Rz), Rx);
    for (const c of child.colliders) {
      const mn: V3 = [Infinity, Infinity, Infinity], mx: V3 = [-Infinity, -Infinity, -Infinity];
      for (const x of [c.min[0], c.max[0]]) for (const y of [c.min[1], c.max[1]]) for (const z of [c.min[2], c.max[2]]) {
        for (let k = 0; k < 3; k++) {
          const v = R[k][0] * x + R[k][1] * y + R[k][2] * z + pos[k];
          mn[k] = Math.min(mn[k], v); mx[k] = Math.max(mx[k], v);
        }
      }
      this.collider(mn, mx, c.tag);
    }
    if (child.group && this.group) {
      child.group.position.set(...pos);
      child.group.rotation.set(rx, ry, rz, 'YZX');
      this.group.add(child.group);
    }
    return child.group;
  }
}

function lerp3(a: V3, b: V3, t: number): V3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function longest(w: number, h: number, d: number): Grain {
  if (w >= h && w >= d) return 'x';
  if (h >= w && h >= d) return 'y';
  return 'z';
}

/**
 * Skaliert die UVs eines Quaders auf Meter, damit Texturen (Holzmaserung)
 * unabhängig von der Bauteilgröße gleich groß erscheinen.
 * Die Maserung verläuft in der Textur entlang u – `grain` legt die Bauteilachse fest.
 */
export function scaleBoxUV(geo: THREE.BufferGeometry, w: number, h: number, d: number, grain: Grain) {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const nrm = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!uv || !nrm || !pos) return;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)), nz = Math.abs(nrm.getZ(i));
    const px = pos.getX(i) + w / 2, py = pos.getY(i) + h / 2, pz = pos.getZ(i) + d / 2;
    // Die zwei Achsen der Fläche bestimmen
    let a: Grain, b: Grain;
    if (nx >= ny && nx >= nz) { a = 'z'; b = 'y'; }
    else if (ny >= nx && ny >= nz) { a = 'x'; b = 'z'; }
    else { a = 'x'; b = 'y'; }
    const val = (ax: Grain) => (ax === 'x' ? px : ax === 'y' ? py : pz);
    let u: number, v: number;
    if (b === grain) { u = val(b); v = val(a); }
    else { u = val(a); v = val(b); }
    if (a !== grain && b !== grain) { u = val(a); v = val(b); }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}
