/**
 * Visualisierung der Analyse im 3D-Raum: Kollisionen, Schwenkbereiche,
 * Laufweg-Heatmap, Wege, Lichtkegel, Sichtachsen, Bemaßung und Messwerkzeug.
 */
import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { PlanState, Settings, V2, V3 } from '../core/types';
import type { ResolvedRoom } from '../config/room';
import type { Report } from '../analysis/analysis';
import { itemClearZones, leafZone, type WorldBox } from '../collision/collision';
import { CELL } from '../analysis/clearance';
import { PASSAGE } from '../config/defaults';

const COL = {
  collision: 0xff3b30,
  zone: 0x3b82f6,
  zoneBad: 0xff3b30,
  beam: 0xfff1b8,
  ok: 0x34c759,
  warn: 0xff9f0a,
  bad: 0xff3b30,
  dim: 0x0a84ff,
  measure: 0xff2d92,
};

function lineMat(color: number, opacity = 1, depthTest = true) {
  return new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, depthTest });
}

export function makeLabel(text: string, cls = 'dim-label') {
  const el = document.createElement('div');
  el.className = cls;
  el.textContent = text;
  const o = new CSS2DObject(el);
  o.userData.noPick = true;
  return o;
}

function mark(o: THREE.Object3D) {
  o.traverse((c) => { c.userData.noPick = true; c.userData.noAO = true; c.castShadow = false; c.receiveShadow = false; });
  return o;
}

function disposeGroup(g: THREE.Group) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const materials = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const material of materials as THREE.MeshBasicMaterial[]) {
      material.map?.dispose();
      material.dispose();
    }
    if (o instanceof CSS2DObject) o.element.remove();
  });
  g.clear();
}

function prism(poly: V2[], y0: number, y1: number, color: number, opacity: number) {
  const s = new THREE.Shape();
  poly.forEach((p, i) => (i ? s.lineTo(p[0], -p[1]) : s.moveTo(p[0], -p[1])));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.005, y1 - y0), bevelEnabled: false });
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y0;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), lineMat(color, 0.7));
  edges.rotation.x = -Math.PI / 2;
  edges.position.y = y0;
  const g = new THREE.Group();
  g.add(mesh, edges);
  return g;
}

export function boxMesh(b: WorldBox, color: number, opacity: number) {
  const geo = new THREE.BoxGeometry(b.hx * 2 + 0.004, b.hy * 2 + 0.004, b.hz * 2 + 0.004);
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), lineMat(color, 0.95, false));
  g.add(m, e);
  g.position.set(b.cx, b.cy, b.cz);
  g.rotation.y = b.rot;
  return g;
}

function polyline(points: V3[], color: number, opacity = 1, depthTest = true) {
  const geo = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.Line(geo, lineMat(color, opacity, depthTest));
}

export class Overlays {
  readonly root = new THREE.Group();
  private collisions = new THREE.Group();
  private zones = new THREE.Group();
  private heat = new THREE.Group();
  private paths = new THREE.Group();
  private beam = new THREE.Group();
  private sight = new THREE.Group();
  readonly dims = new THREE.Group();
  readonly measure = new THREE.Group();
  readonly preview = new THREE.Group();

  /** In Ich-Perspektiven werden Analyse-Overlays ausgeblendet */
  private fp = false;
  private cinema = false;
  private transformPreview = false;

  setPerspectiveMode(fp: boolean, cinema: boolean) {
    if (fp === this.fp && cinema === this.cinema) return;
    this.fp = fp;
    this.cinema = cinema;
    this.applyHidden();
  }

  setTransformPreview(on: boolean) {
    if (this.transformPreview === on) return;
    this.transformPreview = on;
    this.applyHidden();
  }

  private applyHidden() {
    const hide = (g: THREE.Group, h: boolean) => {
      g.visible = !h;
      g.traverse((o) => { if (o instanceof CSS2DObject) o.visible = !h; });
    };
    for (const g of [this.collisions, this.zones, this.heat, this.paths, this.sight]) hide(g, this.fp || this.transformPreview);
    hide(this.dims, this.fp);
    hide(this.beam, this.transformPreview || (this.fp && !this.cinema));
    if (this.fp) this.beam.traverse((o) => { if (o instanceof CSS2DObject) o.visible = false; });
  }

  constructor() {
    this.root.name = 'Overlays';
    this.root.add(this.collisions, this.zones, this.heat, this.paths, this.beam, this.sight, this.dims, this.measure, this.preview);
    mark(this.root);
  }

  update(report: Report, s: Settings, room: ResolvedRoom, plan: PlanState, leafAmounts: Map<string, number>) {
    for (const g of [this.collisions, this.zones, this.heat, this.paths, this.beam, this.sight]) disposeGroup(g);

    // Kollisionen
    if (s.showCollisions) {
      const seen = new Set<WorldBox>();
      for (const c of report.collisions) {
        for (const b of c.boxes) {
          if (seen.has(b)) continue;
          seen.add(b);
          this.collisions.add(boxMesh(b, COL.collision, c.kind === 'item' || c.kind === 'wall' || c.kind === 'ceiling' ? 0.28 : 0.18));
        }
      }
    }

    // Schwenkbereiche Fenster/Türen + Freiflächen der Möbel
    if (s.showSwingZones) {
      const blocked = new Set(report.collisions.filter((c) => c.zone).map((c) => c.zone!.label));
      for (const op of room.openings) {
        for (const leaf of op.leaves) {
          if (!leaf.checkCollision) continue;
          const z = leafZone(leaf);
          const bad = blocked.has(z.label);
          this.zones.add(prism(z.polygon, z.yMin, z.yMax, bad ? COL.zoneBad : COL.zone, bad ? 0.14 : 0.06));
          // Bodenprojektion
          this.zones.add(prism(z.polygon, 0.003, 0.006, bad ? COL.zoneBad : COL.zone, 0.22));
          void leafAmounts;
        }
      }
      for (const it of plan.items) {
        for (const z of itemClearZones(it)) {
          const bad = blocked.has(z.label);
          this.zones.add(prism(z.polygon, Math.max(0.004, z.yMin), z.yMax, bad ? COL.zoneBad : 0x8e8e93, bad ? 0.14 : 0.05));
        }
      }
    }

    // Laufweg-Heatmap
    if (s.showHeatmap) this.heat.add(this.heatmap(report));

    // Wege
    if (s.showPaths) {
      for (const t of report.targets) {
        if (t.path.length < 2) continue;
        const col = t.width >= PASSAGE.comfortable ? COL.ok : t.width >= (t.need ?? PASSAGE.tight) ? COL.warn : COL.bad;
        const pts: V3[] = t.path.filter((_, i) => i % 2 === 0 || i === t.path.length - 1).map((p) => [p[0], 0.02, p[1]]);
        this.paths.add(polyline(pts, col, 0.9));
        const end = t.path[t.path.length - 1];
        const lab = makeLabel(`${t.label} · ${Math.round(t.width * 100)} cm`, 'path-label');
        lab.position.set(end[0], 0.05, end[1]);
        this.paths.add(lab);
      }
      const start = makeLabel('Eingang', 'path-label');
      start.position.set(report.doorStart[0], 0.05, report.doorStart[1]);
      this.paths.add(start);
    }

    // Lichtkegel
    const pr = report.projection;
    if (pr && (s.showBeam || s.cinema) && pr.lens && pr.actual) {
      const L = new THREE.Vector3(...pr.lens);
      const cs = pr.actual.corners.map((c) => new THREE.Vector3(...c));
      const pos: number[] = [];
      for (let i = 0; i < 4; i++) {
        const a = cs[i], b = cs[(i + 1) % 4];
        pos.push(L.x, L.y, L.z, a.x, a.y, a.z, b.x, b.y, b.z);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.computeVertexNormals();
      const blockedAny = pr.blockedFraction > 0;
      const cone = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        color: blockedAny ? 0xff8a7a : s.cinema ? 0xb9c8ff : COL.beam, transparent: true, opacity: s.cinema ? 0.028 : 0.12, depthWrite: false, side: THREE.DoubleSide,
        blending: s.cinema ? THREE.AdditiveBlending : THREE.NormalBlending,
      }));
      this.beam.add(cone);
      if (!s.cinema) {
        const lines: V3[] = [];
        for (const c of cs) lines.push(pr.lens, [c.x, c.y, c.z]);
        const lg = new THREE.BufferGeometry().setFromPoints(lines.map((p) => new THREE.Vector3(...p)));
        this.beam.add(new THREE.LineSegments(lg, lineMat(blockedAny ? COL.bad : 0xd9b75a, 0.6)));
        this.beam.add(polyline([...pr.actual.corners, pr.actual.corners[0]], 0xd9b75a, 0.9));
      }
      if (!s.cinema) {
        for (const smp of pr.samples) {
          if (smp.ok) continue;
          const dot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), new THREE.MeshBasicMaterial({ color: COL.bad }));
          dot.position.set(...smp.p);
          this.beam.add(dot);
        }
      }
      if (pr.throwDistance && !s.cinema) {
        const lab = makeLabel(`Abstand ${Math.round(pr.throwDistance * 100)} cm · Bild ${Math.round(pr.actual.w * 100)} cm · TR ${pr.throwNeeded?.toFixed(2)}`, 'beam-label');
        lab.position.copy(L).lerp(new THREE.Vector3(...pr.actual.center), 0.5);
        this.beam.add(lab);
      }
    }

    // Sichtachsen
    if (s.showSightlines && pr) {
      for (const v of report.viewers) {
        const col = v.severity === 'ok' ? COL.ok : v.severity === 'info' ? 0x64d2ff : v.severity === 'warn' ? COL.warn : COL.bad;
        const eye = new THREE.Vector3(...v.eye);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), new THREE.MeshBasicMaterial({ color: col }));
        head.position.copy(eye);
        this.sight.add(head);
        for (const smp of v.samples) {
          this.sight.add(polyline([v.eye, smp.p], smp.ok ? col : COL.bad, smp.ok ? 0.45 : 0.85));
        }
        const lab = makeLabel(`${v.label}: ${Math.round(v.hAngle)}° · ${Math.round(v.offAxis)}° seitl. · ${Math.round(v.visible * 100)} %`, 'sight-label');
        lab.position.copy(eye).add(new THREE.Vector3(0, 0.14, 0));
        this.sight.add(lab);
      }
    }
    mark(this.root);
    this.applyHidden();
  }

  private heatmap(report: Report) {
    const g = report.grid;
    const c = document.createElement('canvas');
    c.width = g.nx;
    c.height = g.nz;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(g.nx, g.nz);
    for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
      const k = j * g.nx + i, o = k * 4;
      if (!g.inside[k]) continue;
      if (g.blocked[k]) { img.data[o] = 60; img.data[o + 1] = 60; img.data[o + 2] = 66; img.data[o + 3] = 120; continue; }
      const w = g.dist[k] * 2;
      const reach = g.reach[k] > 0.05;
      let col: [number, number, number];
      if (!reach) col = [175, 82, 222];
      else if (w < PASSAGE.minimal) col = [255, 59, 48];
      else if (w < PASSAGE.tight) col = [255, 159, 10];
      else if (w < PASSAGE.comfortable) col = [255, 214, 10];
      else col = [52, 199, 89];
      img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2];
      img.data[o + 3] = w >= PASSAGE.comfortable && reach ? 70 : 150;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    const w = g.nx * CELL, h = g.nz * CELL;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(g.x0 + w / 2, 0.012, g.z0 + h / 2);
    return plane;
  }

  // --- Bemaßung des gewählten Objekts ---
  setDimensions(lines: { a: V3; b: V3; label: string }[]) {
    disposeGroup(this.dims);
    for (const l of lines) {
      this.dims.add(polyline([l.a, l.b], COL.dim, 0.95, false));
      for (const p of [l.a, l.b]) {
        const tick = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: COL.dim, depthTest: false }));
        tick.position.set(...p);
        this.dims.add(tick);
      }
      const lab = makeLabel(l.label);
      lab.position.set((l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2, (l.a[2] + l.b[2]) / 2);
      this.dims.add(lab);
    }
    mark(this.dims);
    this.applyHidden();
  }

  setMeasurements(list: { a: V3; b: V3 }[], pending: V3 | null, cursor: V3 | null) {
    disposeGroup(this.measure);
    const draw = (a: V3, b: V3, live: boolean) => {
      this.measure.add(polyline([a, b], COL.measure, live ? 0.7 : 1, false));
      for (const p of [a, b]) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), new THREE.MeshBasicMaterial({ color: COL.measure, depthTest: false }));
        dot.position.set(...p);
        this.measure.add(dot);
      }
      const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const lab = makeLabel(`${(d * 100).toFixed(1).replace('.', ',')} cm`, 'measure-label');
      lab.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      this.measure.add(lab);
    };
    for (const m of list) draw(m.a, m.b, false);
    if (pending && cursor) draw(pending, cursor, true);
    else if (pending) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), new THREE.MeshBasicMaterial({ color: COL.measure, depthTest: false }));
      dot.position.set(...pending);
      this.measure.add(dot);
    }
    mark(this.measure);
  }

  clearPreview() {
    disposeGroup(this.preview);
  }
}
