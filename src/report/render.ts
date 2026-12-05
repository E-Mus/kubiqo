import * as THREE from 'three';
import { aimRotation, buildCtx, screenRect } from '../analysis/analysis';
import { effectiveY, leafFreeFraction, localToWorld3, segmentBlocked, type WorldBox } from '../collision/collision';
import type { Opening, ResolvedRoom } from '../config/room';
import { add, dist, mul, signedDistToPolygon } from '../core/math2d';
import type { FurnitureType, Settings, V2, V3 } from '../core/types';
import { buildItem, getDef, itemBuildContext } from '../furniture/registry';
import type { MaterialLibrary } from '../render/materials';
import type { Viewport } from '../render/Viewport';
import { buildRoom, positionLeaf } from '../room/RoomBuilder';
import { ceilingAt } from '../room/construction';
import type { BuildContext } from '../furniture/types';
import type { ReportModel, ReportVariantInput } from './model';
import type { ReportImages } from './pdf';

const VIEWPOINTS: ReadonlyArray<{ label: string; types: FurnitureType[]; viewAngle: number; towardScreen?: boolean }> = [
  { label: 'Blick am Arbeitsplatz', types: ['desk', 'writingDesk', 'childDesk'], viewAngle: 60 },
  { label: 'Blick vom Sitzplatz', types: ['couch', 'sofaElement', 'armchair', 'diningChair'], viewAngle: 64, towardScreen: true },
  { label: 'Blick vom Bett', types: ['loftBed', 'bed', 'childBed'], viewAngle: 72, towardScreen: true },
];

function furnitureViews(variant: ReportVariantInput, room: ResolvedRoom, ctx: BuildContext, aspect: number, screen?: V3) {
  const views: { label: string; camera: THREE.PerspectiveCamera }[] = [];
  for (const { label, types, viewAngle, towardScreen } of VIEWPOINTS) {
    const item = types.flatMap((type) => variant.plan.items.filter((entry) => entry.visible && entry.type === type))
      .find((entry) => getDef(entry.type).anchors?.(entry.params, itemBuildContext(entry, ctx)).length);
    if (!item) continue;
    const anchors = getDef(item.type).anchors?.(item.params, itemBuildContext(item, ctx)) ?? [];
    for (const anchor of anchors) {
      const eye = localToWorld3(item, anchor.eye, ctx);
      if (signedDistToPolygon([eye[0], eye[2]], room.polygon) < 0.06
        || eye[1] > ceilingAt(room, [eye[0], eye[2]]) - 0.05) continue;
      const look: V3 = [anchor.eye[0] + anchor.look[0], anchor.eye[1] + anchor.look[1], anchor.eye[2] + anchor.look[2]];
      const target = towardScreen && screen ? screen : localToWorld3(item, look, ctx);
      if (Math.hypot(...target.map((value, index) => value - eye[index])) < 0.15) continue;
      const camera = new THREE.PerspectiveCamera(viewAngle, aspect, 0.04, 100);
      camera.position.set(...eye);
      camera.lookAt(...target);
      views.push({ label, camera });
      break;
    }
  }
  return views;
}

function documentCamera(bounds: THREE.Box3, direction: THREE.Vector3, aspect: number) {
  const { min, max } = bounds;
  const center = bounds.getCenter(new THREE.Vector3());
  const span = min.distanceTo(max);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, span * 5);
  if (direction.x === 0 && direction.z === 0) camera.up.set(0, 0, -1);
  camera.position.copy(center).addScaledVector(direction.clone().normalize(), span * 2);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  let dx = 0, dy = 0;
  for (const x of [min.x - 0.2, max.x + 0.2]) {
    for (const y of [min.y, max.y]) {
      for (const z of [min.z - 0.2, max.z + 0.2]) {
        const corner = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse);
        dx = Math.max(dx, Math.abs(corner.x));
        dy = Math.max(dy, Math.abs(corner.y));
      }
    }
  }
  const halfHeight = Math.max(dx / aspect, dy) * 1.07;
  camera.left = -halfHeight * aspect;
  camera.right = halfHeight * aspect;
  camera.top = halfHeight;
  camera.bottom = -halfHeight;
  camera.updateProjectionMatrix();
  return camera;
}

function interiorCamera(room: ResolvedRoom, boxes: WorldBox[], userHeight: number, aspect: number) {
  const { minX, maxX, minZ, maxZ } = room.bounds;
  const center: V2 = [(minX + maxX) / 2, (minZ + maxZ) / 2];
  const eyeHeight = Math.min(userHeight * 0.9, room.height - 0.25);
  const eyeClearance = 0.16;
  const eyeObstacles = boxes.filter((box) => box.yMin < eyeHeight + eyeClearance && box.yMax > eyeHeight - eyeClearance);
  const fits = (point: V2) => signedDistToPolygon(point, room.polygon) > 0.19
    && ceilingAt(room, point) > eyeHeight + eyeClearance
    && eyeObstacles.every((box) => signedDistToPolygon(point, box.corners) < -eyeClearance);
  let position: V2 | undefined;
  let entrance: Opening | undefined;
  for (const opening of room.openings.filter((opening) => opening.id === 'entryDoor')) {
    const inward = room.segments[opening.segment].normal;
    position = [0.35, 0.55, 0.8].map((offset) => add(opening.center, mul(inward, offset))).find(fits);
    if (position) {
      entrance = opening;
      break;
    }
  }

  const points: V2[] = [];
  for (const x of [0.13, 0.28, 0.5, 0.72, 0.87]) {
    for (const z of [0.13, 0.28, 0.5, 0.72, 0.87]) {
      const point: V2 = [minX + (maxX - minX) * x, minZ + (maxZ - minZ) * z];
      if (signedDistToPolygon(point, room.polygon) > 0.19) points.push(point);
    }
  }
  position ??= points.filter(fits).sort((a, b) => dist(b, center) - dist(a, center))[0];
  if (!position) return undefined;
  const from = position;
  const eye: V3 = [from[0], eyeHeight, from[1]];
  const lookHeight = Math.max(0.65, eyeHeight - 0.23);
  const candidates = points.filter((point) => dist(point, from) > 0.65 && [0.25, 0.5, 0.75].every((t) =>
    signedDistToPolygon([from[0] + (point[0] - from[0]) * t, from[1] + (point[1] - from[1]) * t], room.polygon) > 0,
  ));
  const target = candidates.map((point) => ({
    point,
    score: dist(point, from) - dist(point, center) * 0.6
      - (segmentBlocked(eye, [point[0], lookHeight, point[1]], eyeObstacles, () => false, 0.15) ? 4 : 0),
  })).sort((a, b) => b.score - a.score)[0]?.point;
  if (!target) return undefined;
  const camera = new THREE.PerspectiveCamera(69, aspect, 0.04, 100);
  camera.position.set(...eye);
  camera.lookAt(target[0], lookHeight, target[1]);
  return { camera, entrance };
}

/** Separate Szene für den Bericht. Geometrie aus denselben Möbeldefinitionen wie im Editor. */
export async function renderReportImages(
  viewport: Viewport,
  materials: MaterialLibrary,
  model: ReportModel,
  settings: Pick<Settings, 'userHeight'>,
  variants: readonly ReportVariantInput[],
  detail: boolean,
  signal: AbortSignal,
  onProgress: (done: number, total: number) => void,
): Promise<ReadonlyMap<string, ReportImages>> {
  signal.throwIfAborted();
  const { room } = model;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf1f0eb);
  scene.environment = viewport.scene.environment;
  scene.environmentIntensity = 0.46;
  const key = new THREE.DirectionalLight(0xfff1de, 2.5);
  const bounds = room.bounds;
  const size = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ, room.height);
  key.target.position.set((bounds.minX + bounds.maxX) / 2, 0, (bounds.minZ + bounds.maxZ) / 2);
  key.position.copy(key.target.position).add(new THREE.Vector3(-size * 0.6, size * 1.4, size * 0.6));
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = key.shadow.camera.bottom = -size;
  key.shadow.camera.right = key.shadow.camera.top = size;
  key.shadow.camera.near = 0.1;
  key.shadow.camera.far = size * 4;
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = 0.02;
  key.shadow.bias = -0.0004;
  const fill = new THREE.HemisphereLight(0xe9efff, 0xa69783, 1.7);
  scene.add(key, key.target, fill);

  const roomView = buildRoom(room, materials);
  const frame = new THREE.Box3(
    new THREE.Vector3(bounds.minX, 0, bounds.minZ),
    new THREE.Vector3(bounds.maxX, room.height, bounds.maxZ),
  );
  const roomInterior = new Set<THREE.Object3D>([roomView.floor, roomView.fixtures, ...roomView.walls.map((wall) => wall.group)]);
  if (roomView.balcony) {
    roomInterior.add(roomView.balcony);
    const railingTop = room.config.balcony.railingHeight / 100 + 0.01;
    for (const part of roomView.balcony.children) {
      const box = new THREE.Box3().setFromObject(part);
      part.visible = box.max.y <= railingTop;
      if (part.visible) frame.union(box);
    }
  }
  for (const object of roomView.group.children) object.visible = roomInterior.has(object);
  scene.add(roomView.group);
  const furniture = new THREE.Group();
  scene.add(furniture);

  const images = new Map<string, ReportImages>();
  const ctx = buildCtx(room, settings.userHeight);
  const width = detail ? 2400 : 1600;
  const height = detail ? 1500 : 1000;
  const overviewDirection = new THREE.Vector3(1, 1.12, 1.2);
  const detailDirection = new THREE.Vector3(-1, 0.78, -1.12);
  const overviewCamera = documentCamera(frame, overviewDirection, width / height);
  const detailCamera = detail ? documentCamera(frame, detailDirection, width / height) : undefined;
  const topCamera = detail ? documentCamera(frame, new THREE.Vector3(0, 1, 0), width / height) : undefined;
  const take = (camera: THREE.Camera, direction?: THREE.Vector3, inside = false) => {
    roomView.ceiling.visible = inside;
    for (const wall of roomView.walls) {
      wall.group.visible = !direction || wall.segment.normal[0] * direction.x + wall.segment.normal[1] * direction.z > 0;
    }
    return viewport.renderShot(camera, width, height, {
      scene, samples: 2, ao: false, exposure: 1, type: 'image/jpeg', quality: 0.88,
    });
  };
  const clearFurniture = () => {
    furniture.traverse((object) => (object as THREE.Mesh).geometry?.dispose());
    furniture.clear();
  };
  const total = variants.length * (detail ? 4 + VIEWPOINTS.length : 1);
  let done = 0;
  const pause = async () => {
    onProgress(done, total);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    signal.throwIfAborted();
  };

  try {
    const reports = new Map(model.variants.map((variant) => [variant.id, variant]));
    for (const variant of variants) {
      await pause();
      const screen = variant.plan.items.find((item) => item.visible && item.type === 'screen');
      const screenCenter = screen ? screenRect(screen, ctx).center : undefined;
      for (const item of variant.plan.items) {
        if (!item.visible) continue;
        const object = buildItem(item, ctx, materials).group;
        object.position.set(item.x, effectiveY(item, ctx), item.z);
        object.rotation.y = item.type === 'projector' && item.params.autoAim && screenCenter
          ? aimRotation(item, screenCenter) : item.rot;
        furniture.add(object);
      }
      const result: ReportImages = { overview: take(overviewCamera, overviewDirection) };
      done++;
      if (detailCamera && topCamera) {
        await pause();
        result.detail = take(detailCamera, detailDirection);
        done++;
        await pause();
        result.top = take(topCamera);
        done++;
        const boxes = reports.get(variant.id)?.boxes ?? [];
        const interior = interiorCamera(room, boxes, settings.userHeight, width / height);
        if (interior) {
          await pause();
          const entryLeaves = new Set(interior.entrance?.leaves.map((leaf) => leaf.id) ?? []);
          const leaves = roomView.leaves.filter(({ leaf }) => entryLeaves.has(leaf.id));
          try {
            for (const view of leaves) {
              positionLeaf(view, view.leaf.checkCollision ? leafFreeFraction(view.leaf, boxes) : 1);
            }
            result.interior = take(interior.camera, undefined, true);
            result.interiorLabel = interior.entrance ? 'Blick vom Eingang' : 'Innenperspektive';
          } finally {
            for (const view of leaves) positionLeaf(view, 0);
          }
        }
        done++;
        const viewpoints = furnitureViews(variant, room, ctx, width / height, screenCenter);
        result.viewpoints = [];
        for (const { label, camera } of viewpoints) {
          await pause();
          result.viewpoints.push({ label, data: take(camera, undefined, true) });
          done++;
        }
        done += VIEWPOINTS.length - viewpoints.length;
      }
      images.set(variant.id, result);
      clearFurniture();
    }
    onProgress(done, total);
    return images;
  } finally {
    clearFurniture();
    roomView.dispose();
    key.shadow.dispose();
  }
}
