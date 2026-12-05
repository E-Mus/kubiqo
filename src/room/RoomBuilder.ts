/**
 * Baut Wände (mit Öffnungen), Boden, Decke, Fenster, Türen und Balkon aus der
 * aufgelösten Raumgeometrie.
 */
import * as THREE from 'three';
import { SITE_BUILDINGS } from '../config/siteData';
import type { V2 } from '../core/types';
import { add, mul, signedArea } from '../core/math2d';
import { DEFAULT_EXTERIOR, isConvexCorner, isRoomColor, miterPoint, type Leaf, type Opening, type ResolvedRoom, type Segment } from '../config/room';
import type { MaterialLibrary } from '../render/materials';
import { ceilingAt, ceilingPlanes, ceilingProfile, planeHeight, roofFacet, type ResolvedFixture } from './construction';

export interface WallView {
  index: number;
  segment: Segment;
  group: THREE.Group;
  material: THREE.MeshStandardMaterial;
  mode: 'solid' | 'ghost' | 'hidden';
}

export interface LeafView {
  leaf: Leaf;
  pivot: THREE.Object3D;
  closedRot: number;
  amount: number;
  target: number;
}

export function positionLeaf(view: LeafView, amount: number) {
  const { leaf, pivot, closedRot } = view;
  const dx = (leaf.slide?.[0] ?? 0) * amount;
  const dz = (leaf.slide?.[1] ?? 0) * amount;
  pivot.position.set(leaf.hinge[0] + dx, leaf.yMin, leaf.hinge[1] + dz);
  pivot.rotation.set((leaf.tiltAngle ?? 0) * amount, closedRot + leaf.sign * leaf.openAngle * amount, 0, 'YXZ');
}

export interface RoomView {
  group: THREE.Group;
  walls: WallView[];
  floor: THREE.Mesh;
  ceiling: THREE.Mesh;
  fixtures: THREE.Group;
  ground: THREE.Mesh;
  balcony: THREE.Group | null;
  /** Außenwelt (Fassade, Straße, Häuser) – nur aus Ich-Perspektiven sichtbar */
  exterior: THREE.Object3D | null;
  /** Gebäude der Umgebung als Prismen (für die Verschattung der direkten Sonne) */
  occluders: Occluder[];
  /** Balkondach, Seitenwände, Boden (Weltquader) */
  nearOccluders: THREE.Box3[];
  leaves: LeafView[];
  windowLights: { opening: Opening; center: THREE.Vector3; normal: THREE.Vector3; width: number; height: number }[];
  dispose(): void;
}

const shapeFromPlan = (pts: V2[]) => {
  const s = new THREE.Shape();
  pts.forEach((p, i) => (i ? s.lineTo(p[0], -p[1]) : s.moveTo(p[0], -p[1])));
  s.closePath();
  return s;
};

function slopedCeiling(room: ResolvedRoom) {
  const contour = room.polygon.map(([x, z]) => new THREE.Vector2(x, z));
  const indices = THREE.ShapeUtils.triangulateShape(contour, []);
  const planes = ceilingPlanes(room);
  const positions: number[] = [];
  for (const triangle of indices) {
    const footprint = triangle.map((index) => room.polygon[index]);
    for (const plane of planes) {
      const patch = roofFacet(footprint, plane, planes);
      if (Math.abs(signedArea(patch)) < 1e-8) continue;
      if (signedArea(patch) < 0) patch.reverse();
      for (let index = 1; index < patch.length - 1; index++) {
        for (const point of [patch[0], patch[index], patch[index + 1]]) {
          positions.push(point[0], planeHeight(plane, point), point[1]);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function buildRoom(room: ResolvedRoom, mats: MaterialLibrary): RoomView {
  const group = new THREE.Group();
  group.name = 'Raum';
  const H = room.height;
  const surfaces = room.config.surfaces;

  // --- Boden ---
  const floorGeo = new THREE.ShapeGeometry(shapeFromPlan(room.polygon));
  const floor = new THREE.Mesh(floorGeo, mats.floorMaterial(room.config.floor?.finish ?? 'paintedRed', room.config.floor?.wear ?? 0.35));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.name = 'Boden';
  floor.userData.surface = 'floor';
  group.add(floor);

  // --- Decke ---
  const ceilShape = new THREE.Shape();
  room.polygon.forEach((p, i) => (i ? ceilShape.lineTo(p[0], p[1]) : ceilShape.moveTo(p[0], p[1])));
  const ceilingMaterial = (mats.get('ceiling') as THREE.MeshStandardMaterial).clone();
  if (!mats.white && isRoomColor(surfaces?.ceilingColor)) ceilingMaterial.color.set(surfaces.ceilingColor);
  const ceiling = new THREE.Mesh(room.roofPlanes.length ? slopedCeiling(room) : new THREE.ShapeGeometry(ceilShape), ceilingMaterial);
  if (!room.roofPlanes.length) {
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = H;
  }
  ceiling.receiveShadow = true;
  ceiling.name = 'Decke';
  ceiling.userData.surface = 'ceiling';
  group.add(ceiling);

  // Unsichtbarer Schattenwerfer über der Decke (verhindert Lichtlecks)
  const b = room.bounds;
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(b.maxX - b.minX + 2, 0.3, b.maxZ - b.minZ + 2),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
  );
  roof.position.set((b.minX + b.maxX) / 2, H + 0.16, (b.minZ + b.maxZ) / 2);
  roof.castShadow = true;
  roof.userData.noAO = true;
  roof.userData.noPick = true;
  group.add(roof);

  // --- Wände ---
  const walls: WallView[] = [];
  const leaves: LeafView[] = [];
  const windowLights: RoomView['windowLights'] = [];
  const baseWall = mats.get('wall') as THREE.MeshStandardMaterial;
  room.segments.forEach((seg, i) => {
    const wg = new THREE.Group();
    wg.name = `Wand ${i + 1}: ${seg.label}`;
    const mat = baseWall.clone();
    if (!mats.white) {
      const accent = surfaces?.wallAccents?.[i];
      const color = isRoomColor(accent) ? accent : surfaces?.wallColor;
      if (isRoomColor(color)) mat.color.set(color);
    }
    const ops = room.openings.filter((o) => o.segment === i);
    const recesses = room.fixtures.filter((fixture) => fixture.recess?.wall === i);
    const cutouts = [...ops, ...recesses.map(({ recess, y, height }) => ({
      start: recess!.start, end: recess!.end, sill: y, top: y + height,
    }))];
    const mesh = new THREE.Mesh(wallGeometry(seg, room, cutouts), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.surface = 'wall';
    mesh.userData.wall = i;
    wg.add(mesh);
    if (surfaces?.baseboards) addBaseboards(wg, seg, cutouts, mat);
    for (const fixture of recesses) {
      const { recess, y, height, depth } = fixture;
      const back = wallBox(seg, recess!.start, recess!.end, y, y + height, -seg.thickness, -depth, mat);
      back.name = fixture.label;
      back.userData.surface = 'wall';
      back.userData.wall = i;
      wg.add(back);
    }

    // Gehrungsfüller an konvexen Ecken (am Segmentanfang)
    const prev = room.segments[(i - 1 + room.segments.length) % room.segments.length];
    if (isConvexCorner(prev, seg)) {
      const m = miterPoint(prev, seg);
      if (m) {
        const pts: V2[] = [seg.a, add(seg.a, mul(prev.normal, -prev.thickness)), m, add(seg.a, mul(seg.normal, -seg.thickness))];
        const geo = new THREE.ExtrudeGeometry(shapeFromPlan(pts), { depth: ceilingAt(room, seg.a), bevelEnabled: false });
        const filler = new THREE.Mesh(geo, mat);
        filler.rotation.x = -Math.PI / 2;
        filler.castShadow = true;
        filler.receiveShadow = true;
        filler.userData.wall = i;
        wg.add(filler);
      }
    }
    group.add(wg);
    walls.push({ index: i, segment: seg, group: wg, material: mat, mode: 'solid' });

    for (const op of ops) {
      const og = buildOpening(op, seg, mats, leaves);
      og.userData.opening = op.id;
      wg.add(og);
      if (op.id !== 'entryDoor') {
        const along = (op.start + op.end) / 2;
        const c = add(seg.a, mul(seg.dir, along));
        windowLights.push({
          opening: op,
          center: new THREE.Vector3(c[0], (op.sill + op.top) / 2, c[1]),
          normal: new THREE.Vector3(seg.normal[0], 0, seg.normal[1]),
          width: op.end - op.start,
          height: op.top - op.sill,
        });
      }
    }
  });

  const fixtures = new THREE.Group();
  fixtures.name = 'Feste Bauteile';
  for (const fixture of room.fixtures) {
    if (!fixture.recess) fixtures.add(buildFixture(fixture, mats));
  }
  group.add(fixtures);

  // --- Balkon ---
  const bal = buildBalcony(room, mats);
  if (bal) group.add(bal);
  // Balkondach, Seitenwände, Boden als Quader für die Himmelsverschattung
  const nearOccluders: THREE.Box3[] = [];
  if (bal) {
    bal.updateMatrixWorld(true);
    bal.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const bx = new THREE.Box3().setFromObject(o);
      const sz = bx.getSize(new THREE.Vector3());
      const dims = [sz.x, sz.y, sz.z].sort((a, c) => c - a);
      if (dims[1] > 0.3) nearOccluders.push(bx);
    });
  }

  // --- Außenwelt: Fassade, Straße, Häuser gegenüber ---
  const ext = buildExterior(room, mats);
  if (ext) group.add(ext);

  // --- Gelände (nur aus dem Raum heraus sichtbar) ---
  const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 48), mats.get('ground'));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((b.minX + b.maxX) / 2, -room.config.floorLevelAboveGround / 100, (b.minZ + b.maxZ) / 2);
  ground.receiveShadow = false;
  ground.userData.noPick = true;
  ground.userData.noAO = true;
  group.add(ground);

  return {
    group,
    walls,
    floor,
    ceiling,
    fixtures,
    ground,
    balcony: bal,
    exterior: ext,
    occluders: (ext?.userData.occluders as Occluder[] | undefined) ?? [],
    nearOccluders,
    leaves,
    windowLights,
    dispose() {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      for (const w of walls) w.material.dispose();
      ceilingMaterial.dispose();
      roof.material.dispose();
    },
  };
}

type WallCutout = Pick<Opening, 'sill' | 'start' | 'end' | 'top'> & Partial<Pick<Opening, 'id'>>;

function addBaseboards(group: THREE.Group, seg: Segment, openings: WallCutout[], material: THREE.Material) {
  const height = 0.06;
  const floorOpenings = openings.filter((opening) => opening.sill < height)
    .sort((a, b) => a.start - b.start);
  const addLength = (start: number, end: number) => {
    if (end - start < 0.005) return;
    const piece = wallBox(seg, start, end, 0, height, 0, 0.015, material);
    piece.name = 'Sockelleiste';
    piece.userData.surface = 'wall';
    piece.userData.wall = seg.index;
    group.add(piece);
  };
  let start = 0;
  for (const opening of floorOpenings) {
    const casing = opening.id === 'entryDoor' ? 0.06 : 0;
    addLength(start, Math.max(start, opening.start - casing));
    start = Math.min(seg.length, Math.max(start, opening.end + casing));
  }
  addLength(start, seg.length);
}

/** Wand als extrudierte Kontur mit Aussparungen. Lokales System: x entlang Wand, y hoch, z = Innennormale */
function wallGeometry(seg: Segment, room: ResolvedRoom, ops: WallCutout[]) {
  const L = seg.length;
  const floorOps = ops.filter((o) => o.sill <= 0.001).sort((a, b) => a.start - b.start);
  const raised = ops.filter((o) => o.sill > 0.001);
  const outline = new THREE.Shape();
  outline.moveTo(0, 0);
  for (const o of floorOps) {
    outline.lineTo(o.start, 0);
    outline.lineTo(o.start, o.top);
    outline.lineTo(o.end, o.top);
    outline.lineTo(o.end, 0);
  }
  outline.lineTo(L, 0);
  for (const { t, height } of ceilingProfile(room, seg.a, seg.b).reverse()) outline.lineTo(t * L, height);
  outline.closePath();
  for (const o of raised) {
    const h = new THREE.Path();
    h.moveTo(o.start, o.sill);
    h.lineTo(o.start, o.top);
    h.lineTo(o.end, o.top);
    h.lineTo(o.end, o.sill);
    h.closePath();
    outline.holes.push(h);
  }
  const geo = new THREE.ExtrudeGeometry(outline, { depth: seg.thickness, bevelEnabled: false });
  geo.translate(0, 0, -seg.thickness);
  const m = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(seg.dir[0], 0, seg.dir[1]),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(seg.normal[0], 0, seg.normal[1]),
  );
  m.setPosition(seg.a[0], 0, seg.a[1]);
  geo.applyMatrix4(m);
  return geo;
}

function buildFixture(fixture: ResolvedFixture, mats: MaterialLibrary) {
  const { kind, width, depth, height, x, y, z, rot } = fixture;
  const group = new THREE.Group();
  group.name = fixture.label;
  group.position.set(x, y, z);
  group.rotation.y = rot;
  const part = (w: number, h: number, d: number, material: string, dx: number, dy: number, dz = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.get(material));
    mesh.position.set(dx, dy, dz);
    mesh.castShadow = fixture.solid;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  if (kind === 'radiator') {
    const sections = Math.min(20, Math.max(2, Math.round(width / 0.06)));
    const pitch = width / sections;
    part(width, height * 0.8, depth * 0.52, 'whiteMetal', 0, height / 2);
    for (let index = 0; index < sections; index++) {
      part(pitch * 0.7, height, depth, 'whiteMetal', pitch * (index + 0.5) - width / 2, height / 2);
    }
  } else {
    part(width, height, depth, fixture.solid ? 'wall' : 'ceramic', 0, height / 2);
    if (kind === 'socket') {
      for (const offset of [-0.12, 0.12]) part(width * 0.09, height * 0.09, 0.001, 'blackMetal', offset * width, height / 2, depth / 2);
    } else if (kind === 'switch') {
      part(width * 0.6, height * 0.65, 0.006, 'whiteMetal', 0, height / 2, depth / 2);
    }
  }
  group.userData.noPick = true;
  return group;
}

/** Hilfsfunktion: Quader im Wand-Koordinatensystem (u entlang Wand, y, w = Innennormale) */
function wallBox(seg: Segment, u0: number, u1: number, y0: number, y1: number, w0: number, w1: number, mat: THREE.Material) {
  const geo = new THREE.BoxGeometry(Math.max(1e-3, u1 - u0), Math.max(1e-3, y1 - y0), Math.max(1e-3, w1 - w0));
  const mesh = new THREE.Mesh(geo, mat);
  const uc = (u0 + u1) / 2, wc = (w0 + w1) / 2;
  const p = add(add(seg.a, mul(seg.dir, uc)), mul(seg.normal, wc));
  mesh.position.set(p[0], (y0 + y1) / 2, p[1]);
  mesh.rotation.y = Math.atan2(-seg.dir[1], seg.dir[0]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildOpening(op: Opening, seg: Segment, mats: MaterialLibrary, leaves: LeafView[]) {
  const g = new THREE.Group();
  g.name = op.label;
  const frameMat = mats.get(op.id === 'entryDoor' ? 'doorLeaf' : 'windowFrame');
  const fw = op.frameWidth;

  if (op.id === 'entryDoor') {
    // Zarge mit Bekleidung
    const z0 = -seg.thickness - 0.005, z1 = 0.012;
    g.add(wallBox(seg, op.start - fw, op.start, 0, op.top + fw, z0, z1, frameMat));
    g.add(wallBox(seg, op.end, op.end + fw, 0, op.top + fw, z0, z1, frameMat));
    g.add(wallBox(seg, op.start, op.end, op.top, op.top + fw, z0, z1, frameMat));
  } else {
    // Fensterbank innen
    if (op.id === 'window') g.add(wallBox(seg, op.start - 0.03, op.end + 0.03, op.sill - 0.025, op.sill, -0.12, 0.035, mats.get('windowFrame')));
    if (op.threshold > 0) g.add(wallBox(seg, op.start, op.end, 0, op.threshold, -0.2, -0.02, mats.get('windowFrame')));
    for (const off of op.frameOffsets) {
      const z0 = off - 0.07, z1 = off;
      const y0 = op.sill + op.threshold;
      g.add(wallBox(seg, op.start, op.start + fw, y0, op.top, z0, z1, frameMat));
      g.add(wallBox(seg, op.end - fw, op.end, y0, op.top, z0, z1, frameMat));
      g.add(wallBox(seg, op.start, op.end, op.top - fw, op.top, z0, z1, frameMat));
      g.add(wallBox(seg, op.start, op.end, y0, y0 + fw, z0, z1, frameMat));
      if (op.transom > 0) {
        const ty = op.top - op.transom - fw * 0.5;
        // Kämpfer zwischen unterem Teil und Oberlicht (Oberlichtflügel siehe unten)
        g.add(wallBox(seg, op.start, op.end, ty, ty + fw, z0, z1, frameMat));
      }
    }
  }

  // Flügel
  for (const leaf of op.leaves) {
    const pivot = new THREE.Group();
    pivot.position.set(leaf.hinge[0], leaf.yMin, leaf.hinge[1]);
    const closedRot = Math.atan2(-leaf.closedDir[1], leaf.closedDir[0]);
    pivot.rotation.y = closedRot;
    const localZ: V2 = [Math.sin(closedRot), Math.cos(closedRot)];
    const zSign = (localZ[0] * seg.normal[0] + localZ[1] * seg.normal[1]) * leaf.thicknessSide;
    const th = op.id === 'entryDoor' ? 0.04 : 0.05;
    const leafGroup = buildLeaf(op, leaf, th, mats);
    leafGroup.position.z = zSign * (th / 2 + 0.001);
    pivot.add(leafGroup);
    g.add(pivot);
    leaves.push({ leaf, pivot, closedRot, amount: 0, target: 0 });
  }
  return g;
}

function buildLeaf(op: Opening, leaf: Leaf, th: number, mats: MaterialLibrary) {
  const g = new THREE.Group();
  const w = leaf.width, h = leaf.yMax - leaf.yMin;
  const box = (x0: number, x1: number, y0: number, y1: number, mat: THREE.Material, d = th) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, d), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  if (op.id === 'entryDoor') {
    box(0.003, w - 0.003, 0.008, h - 0.003, mats.get('doorLeaf'));
    // Kassetten-Andeutung
    for (const [y0, y1] of [[0.18, 0.95], [1.1, h - 0.18]] as const) {
      const p = box(0.12, w - 0.12, y0, y1, mats.get('doorLeaf'), th + 0.006);
      p.scale.z = 1;
    }
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.02, 0.02), mats.get('doorHandle'));
    handle.position.set(w - 0.09, 1.05, th / 2 + 0.03);
    const handle2 = handle.clone();
    handle2.position.z = -(th / 2 + 0.03);
    g.add(handle, handle2);
    return g;
  }
  const p = 0.05; // Profilbreite
  const fm = mats.get('windowFrame');
  box(0, p, 0, h, fm);
  box(w - p, w, 0, h, fm);
  box(0, w, 0, p, fm);
  box(0, w, h - p, h, fm);
  const panel = op.id === 'balconyDoor' && leaf.part === 'main' ? 0.45 : 0;
  if (panel > 0) {
    box(p, w - p, p, panel, fm, th * 0.6);
    box(0, w, panel, panel + p * 0.8, fm);
  }
  // Sprosse (Altbau)
  const glassY0 = panel > 0 ? panel + p * 0.8 : p;
  const midY = (glassY0 + h - p) / 2;
  if (leaf.part === 'main' && op.muntin) box(p, w - p, midY - 0.015, midY + 0.015, fm, th * 0.7);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * p, h - p - glassY0), mats.get('glass'));
  glass.position.set(w / 2, (glassY0 + h - p) / 2, 0);
  glass.castShadow = false;
  glass.userData.noAO = true;
  g.add(glass);
  // Griff (Olive)
  if (leaf.label.includes('rechts') || !leaf.label.includes('links')) {
    const hm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.11, 0.02), mats.get('doorHandle'));
    hm.position.set(w - 0.03, leaf.part === 'transom' ? h - 0.08 : h * 0.5, 0.04);
    g.add(hm);
  }
  return g;
}

function buildBalcony(room: ResolvedRoom, mats: MaterialLibrary) {
  const door = room.openings.find((o) => o.id === 'balconyDoor');
  if (!door) return null;
  const seg = room.segments[door.segment];
  const c = room.config.balcony;
  const depth = c.depth / 100, over = c.overhang / 100;
  const g = new THREE.Group();
  g.name = 'Balkon';
  const prev = room.segments[(seg.index - 1 + room.segments.length) % room.segments.length];
  const next = room.segments[(seg.index + 1) % room.segments.length];
  // über die gesamte Länge der Balkonseite (bis zur Außenkante der Nachbarwände)
  const u0 = c.fullWidth ? -prev.thickness : Math.max(-0.2, door.start - over - 0.5);
  const u1 = c.fullWidth ? seg.length + next.thickness : Math.min(seg.length + 0.2, door.end + over + 0.5);
  const w0 = -seg.thickness - depth, w1 = -seg.thickness;
  g.add(wallBox(seg, u0, u1, -0.16, -0.02, w0, w1, mats.get('balconyFloor')));
  const rh = c.railingHeight / 100;
  const white = c.white ?? true;
  const rail = mats.get(white ? 'whiteMetal' : 'railing');
  const wall = mats.get('balconyWhite');
  const H = room.height;
  if (white) (g.children[0] as THREE.Mesh).material = wall;
  // Geländer (vorne; seitlich nur ohne Seitenwände)
  g.add(wallBox(seg, u0, u1, rh - 0.03, rh, w0, w0 + 0.04, rail));
  if (!(c.sideWalls ?? true)) {
    g.add(wallBox(seg, u0, u0 + 0.04, -0.02, rh, w0, w1, rail));
    g.add(wallBox(seg, u1 - 0.04, u1, -0.02, rh, w0, w1, rail));
    g.add(wallBox(seg, u0, u0 + 0.04, rh - 0.03, rh, w0, w1, rail));
    g.add(wallBox(seg, u1 - 0.04, u1, rh - 0.03, rh, w0, w1, rail));
  } else {
    // geschlossene Seitenwände bis zur Decke
    g.add(wallBox(seg, u0 - 0.12, u0, -0.16, H + 0.22, w0, w1, wall));
    g.add(wallBox(seg, u1, u1 + 0.12, -0.16, H + 0.22, w0, w1, wall));
  }
  if (c.roofed ?? true) g.add(wallBox(seg, u0 - 0.12, u1 + 0.12, H, H + 0.22, w0, w1, wall));
  for (let u = u0 + 0.12; u < u1 - 0.08; u += 0.12) g.add(wallBox(seg, u, u + 0.014, 0, rh - 0.03, w0 + 0.013, w0 + 0.027, rail));
  // Brüstungsfuß
  g.add(wallBox(seg, u0, u1, -0.02, 0.08, w0, w0 + 0.05, white ? wall : rail));
  g.traverse((o) => { o.userData.noPick = true; });
  return g;
}


/** UVs einer Box so skalieren, dass die Textur sich im Meter-Raster wiederholt */
function tiledBox(w: number, h: number, d: number, mat: THREE.Material, tileW: number, tileH: number) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / tileW), uv.getY(i) * (h / tileH));
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = false;
  m.receiveShadow = false;
  m.userData.noPick = true;
  m.userData.noAO = true;
  return m;
}

export interface Occluder { poly: [number, number][]; y0: number; y1: number }

function extrudeFootprint(poly: [number, number][], y0: number, h: number, mat: THREE.Material) {
  const shape = new THREE.Shape();
  poly.forEach((p, i) => (i ? shape.lineTo(p[0], -p[1]) : shape.moveTo(p[0], -p[1])));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y0;
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

function insetPoly(poly: [number, number][], d: number): [number, number][] {
  const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cz = poly.reduce((a, p) => a + p[1], 0) / poly.length;
  return poly.map(([x, z]) => {
    const vx = x - cx, vz = z - cz, l = Math.hypot(vx, vz) || 1;
    const k = Math.max(0.2, (l - d) / l);
    return [cx + vx * k, cz + vz * k];
  });
}

/** Fassadenmaterial mit Fenstertextur, Raster = Geschosshöhe (UVs der Extrusion sind in Metern) */
function facadeMat(mats: MaterialLibrary, key: string, storey: number) {
  const base = mats.get(`facade_${key}`) as THREE.MeshStandardMaterial;
  const m = base.clone();
  if (base.map) {
    m.map = base.map.clone();
    m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping;
    m.map.repeat.set(1 / 14.4, 1 / (6 * storey));
    m.map.needsUpdate = true;
    const night = base.map.userData.night as THREE.Texture | undefined;
    if (night) {
      m.emissiveMap = night.clone();
      m.emissiveMap.wrapS = m.emissiveMap.wrapT = THREE.RepeatWrapping;
      m.emissiveMap.repeat.copy(m.map.repeat);
      m.emissiveMap.needsUpdate = true;
      m.emissive = new THREE.Color(0xffd9a0);
      m.emissiveIntensity = 0;
    }
  }
  return m;
}

function buildExterior(room: ResolvedRoom, mats: MaterialLibrary) {
  const cfg = { ...DEFAULT_EXTERIOR, ...room.config.exterior };
  const door = room.openings.find((o) => o.id === 'balconyDoor');
  if (!door || !cfg.street) return null;
  const seg = room.segments[door.segment];
  const g = new THREE.Group();
  g.name = 'Außenwelt';
  const occluders: Occluder[] = [];
  const L = room.config.floorLevelAboveGround / 100;
  const H = room.height;
  const zf = -seg.thickness; // Außenkante der Fassade
  const cx = seg.length / 2, S0 = cfg.roomOffset / 100;
  // Fassadenkoordinaten (s entlang der Fassade, t nach außen) → Welt
  const W = (s: number, t: number): [number, number] => [cx + (S0 - s), zf - t];
  const sh = Math.max(0.5, cfg.storeyHeight / 100), roofH = cfg.roofHeight / 100;
  const yG = -L;
  const add = (m: THREE.Mesh, x = m.position.x, y = m.position.y, z = m.position.z) => { m.position.set(x, y, z); g.add(m); return m; };
  const keys = ['a', 'b', 'c', 'd', 'f', 'e'];
  const nightMats: THREE.MeshStandardMaterial[] = [];
  const fmat = (k: string) => { const m = facadeMat(mats, k, sh); if (m.emissiveMap) nightMats.push(m); return m; };

  // Nachbarhäuser im schematischen Straßenprofil
  SITE_BUILDINGS.forEach((bd, i) => {
    const poly = bd.pts.map(([s, t]) => W(s, t));
    const opposite = Math.min(...bd.pts.map((p) => p[1])) > 10;
    if (opposite && !cfg.opposite) return;
    const levels = opposite ? Math.max(bd.levels, cfg.oppositeLevels ?? DEFAULT_EXTERIOR.oppositeLevels ?? 4) : bd.levels + cfg.extraLevels;
    const h = 0.6 + levels * sh;
    add(extrudeFootprint(poly, yG, h, fmat(keys[i % keys.length])));
    occluders.push({ poly, y0: yG, y1: yG + h });
    // Traufgesims
    add(extrudeFootprint(insetPoly(poly, -0.15), yG + h, 0.25, mats.get('sidewalk')));
    if (bd.roof) {
      const rp = insetPoly(poly, 1.4);
      add(extrudeFootprint(rp, yG + h + 0.25, roofH, mats.get('roofDark')));
      occluders.push({ poly: rp, y0: yG + h, y1: yG + h + 0.25 + roofH });
    } else occluders.push({ poly, y0: yG + h, y1: yG + h + 0.25 });
  });

  // Gebäudehülle rund um den modellierten Raum
  const own: [number, number][] = [[0, 0], [24, 0], [24, -14], [0, -14]].map(([s, t]) => W(s, t));
  const ownTop = H + 0.4;
  add(extrudeFootprint(own, yG, L - 0.3, fmat('e')));
  add(extrudeFootprint(insetPoly(own, 1.2), ownTop + 0.3, roofH, mats.get('roofDark')));
  const xL = Math.min(own[0][0], own[1][0]), xR = Math.max(own[0][0], own[1][0]);
  const u0 = -0.24, u1 = seg.length + 0.24;
  const ownMat = fmat('e');
  ownMat.map?.repeat.set(1, 1);
  ownMat.emissiveMap?.repeat.set(1, 1);
  const facadeBox = (x0: number, x1: number, y0: number, y1: number) => {
    if (x1 - x0 < 0.05) return;
    const m = tiledBox(x1 - x0, y1 - y0, 0.3, ownMat, 14.4, 6 * sh);
    add(m, (x0 + x1) / 2, (y0 + y1) / 2, zf + 0.15);
  };
  facadeBox(xL, u0, -0.3, ownTop + 0.3);
  facadeBox(u1, xR, -0.3, ownTop + 0.3);
  facadeBox(u0, u1, H + 0.22, ownTop + 0.3);
  // Nachbarbalkone unter uns (gleiche Achse)
  const dep = room.config.balcony.depth / 100;
  for (let level = 1; level <= 4; level++) {
    const y = -level * sh;
    if (y < yG + 2.5) break;
    add(tiledBox(seg.length + 0.48, 0.16, dep, mats.get('balconyWhite'), 4, 4), seg.length / 2, y - 0.08, zf - dep / 2);
    add(tiledBox(seg.length + 0.48, 0.95, 0.05, mats.get('balconyWhite'), 4, 4), seg.length / 2, y + 0.4, zf - dep);
  }

  // Schematisches Straßenprofil mit Gehwegen und Nachbarbebauung.
  const swN = cfg.sidewalkNear / 100, road = cfg.streetWidth / 100;
  const strip = (t0: number, t1: number, y: number, hgt: number, mat: string) => {
    const a = W(150, t0), b = W(-150, t1);
    add(tiledBox(Math.abs(b[0] - a[0]), hgt, Math.abs(t1 - t0), mats.get(mat), 2, 2), (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2);
  };
  strip(0, swN, yG + 0.07, 0.14, 'sidewalk');
  strip(swN, swN + road, yG + 0.01, 0.02, 'asphalt');
  strip(swN + road, 26, yG + 0.07, 0.14, 'sidewalk');
  const tc = swN + road / 2;
  for (let s = -140; s < 140; s += 6) { const [x, z] = W(s, tc); add(tiledBox(3, 0.005, 0.15, mats.get('laneWhite'), 1, 1), x, yG + 0.025, z); }
  for (const t of [swN + 0.25, swN + road - 0.25]) { const [x, z] = W(0, t); add(tiledBox(300, 0.005, 0.12, mats.get('laneWhite'), 1, 1), x, yG + 0.025, z); }
  // parkende Autos und Bäume
  const R = (() => { let st = 99; return () => ((st = (st * 1664525 + 1013904223) >>> 0) / 4294967296); })();
  for (const t of [swN + 1.2, swN + road - 1.2]) for (let s = -40; s < 45; s += 5.5 + R() * 3) {
    if (R() < 0.3) continue;
    const [x, z] = W(s, t);
    add(tiledBox(4.2, 0.75, 1.8, mats.get('carPaint'), 4, 1), x, yG + 0.5, z);
    add(tiledBox(2.3, 0.6, 1.6, mats.get('carPaint'), 4, 1), x + 0.2, yG + 1.15, z);
  }
  for (const t of [1.2, swN + road + 1.4]) for (let s = -45; s <= 50; s += 11) {
    const [x, z] = W(s, t);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 3.4, 8), mats.get('treeTrunk'));
    trunk.position.set(x, yG + 1.7, z);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(2.1, 14, 10), mats.get('treeCrown'));
    crown.scale.set(1, 1.2, 1);
    crown.position.set(x, yG + 5.6, z);
    for (const m of [trunk, crown]) g.add(m);
  }
  g.traverse((o) => { o.userData.noPick = true; o.userData.noAO = true; });
  g.userData.occluders = occluders;
  g.userData.nightMats = nightMats;
  return g;
}
