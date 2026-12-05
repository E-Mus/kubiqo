import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { V2, V3, ViewMode } from '../core/types';
import { add, mul, pointInPolygon, signedDistToPolygon } from '../core/math2d';
import type { ResolvedRoom } from '../config/room';

const WALK_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);

/**
 * Kameras und Navigation: Orbit (perspektivisch), Draufsicht und Isometrie
 * (orthografisch), begehbare First-Person-Ansicht und fixe Sitz-/Liegeperspektiven.
 */
export class CameraRig {
  readonly persp = new THREE.PerspectiveCamera(48, 1, 0.03, 200);
  readonly ortho = new THREE.OrthographicCamera(-5, 5, 5, -5, -50, 200);
  mode: ViewMode = 'perspective';
  orbit: OrbitControls | null = null;
  private keys = new Set<string>();
  private yaw = 0;
  private pitch = 0;
  private dragging = false;
  private dragMoved = 0;
  private last = { x: 0, y: 0 };
  private aspect = 1;
  private orthoHeight = 7;
  private orthoWidth = 7;
  walkEnabled = false;
  eyeHeight = 1.65;
  onChange: () => void = () => {};
  /** Verhindert Look-Drag (z. B. wenn ein Gizmo aktiv ist) */
  blockLook = () => false;

  constructor(private dom: HTMLElement, private getRoom: () => ResolvedRoom) {
    this.persp.position.set(4.6, 5.6, 8.6);
    window.addEventListener('keydown', (e) => {
      if (isTyping(e)) return;
      const start = this.walkEnabled && WALK_KEYS.has(e.code) && !this.keys.has(e.code);
      this.keys.add(e.code);
      if (start) this.onChange();
    });
    window.addEventListener('keyup', (e) => {
      if (this.keys.delete(e.code) && this.walkEnabled && WALK_KEYS.has(e.code)) this.onChange();
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.dragging = false;
    });
    dom.addEventListener('pointerdown', (e) => {
      if (!this.isFP || e.button !== 0 || this.blockLook()) return;
      this.dragging = true;
      this.dragMoved = 0;
      this.last = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.last.x, dy = e.clientY - this.last.y;
      this.dragMoved += Math.abs(dx) + Math.abs(dy);
      this.last = { x: e.clientX, y: e.clientY };
      this.yaw -= dx * 0.0042;
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * 0.0042));
      this.applyLook();
    });
    window.addEventListener('pointerup', () => { this.dragging = false; });
    window.addEventListener('pointercancel', () => { this.dragging = false; });
    dom.addEventListener('wheel', (e) => {
      if (!this.isFP) return;
      e.preventDefault();
      this.persp.fov = Math.max(25, Math.min(95, this.persp.fov + e.deltaY * 0.03));
      this.persp.updateProjectionMatrix();
      this.onChange();
    }, { passive: false });
  }

  get isFP() {
    return this.mode === 'walk' || this.mode === 'desk' || this.mode === 'couch' || this.mode === 'bed';
  }

  get wasLookDrag() {
    return this.dragMoved > 4;
  }

  get camera(): THREE.Camera {
    return this.mode === 'top' || this.mode === 'iso' ? this.ortho : this.persp;
  }

  resize(w: number, h: number) {
    this.aspect = w / Math.max(1, h);
    this.persp.aspect = this.aspect;
    this.persp.updateProjectionMatrix();
    this.updateOrtho();
  }

  private updateOrtho() {
    const h = Math.max(this.orthoHeight, this.orthoWidth / this.aspect);
    const hh = h / 2;
    this.ortho.left = -hh * this.aspect;
    this.ortho.right = hh * this.aspect;
    this.ortho.top = hh;
    this.ortho.bottom = -hh;
    this.ortho.updateProjectionMatrix();
  }

  private center(): THREE.Vector3 {
    const room = this.getRoom();
    const b = room.bounds;
    return new THREE.Vector3((b.minX + b.maxX) / 2, room.height * 0.35, (b.minZ + b.maxZ) / 2);
  }

  private makeOrbit(cam: THREE.Camera, target: THREE.Vector3, rotate: boolean) {
    this.orbit?.dispose();
    const o = new OrbitControls(cam, this.dom);
    o.target.copy(target);
    o.enableDamping = true;
    o.dampingFactor = 0.12;
    o.enableRotate = rotate;
    o.screenSpacePanning = true;
    o.maxPolarAngle = Math.PI * 0.495;
    o.minDistance = 0.4;
    o.maxDistance = Math.max(30, cam.position.distanceTo(target) * 2.5);
    o.zoomToCursor = true;
    o.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    if (!rotate) o.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    o.addEventListener('change', () => this.onChange());
    o.update();
    this.orbit = o;
  }

  setMode(mode: ViewMode, opts: { eye?: V3; target?: V3; fov?: number } = {}) {
    const prev = this.mode;
    this.mode = mode;
    this.walkEnabled = mode === 'walk';
    const c = this.center();
    const room = this.getRoom();
    const b = room.bounds;
    const width = b.maxX - b.minX, depth = b.maxZ - b.minZ;
    if (mode === 'perspective') {
      this.persp.fov = 48;
      this.persp.updateProjectionMatrix();
      if (opts.eye) this.persp.position.set(...opts.eye);
      else if (prev !== 'perspective' || this.persp.position.lengthSq() === 0) {
        const radius = Math.hypot(width, depth, room.height * 1.3) / 2;
        const tan = Math.tan(24 * Math.PI / 180) * Math.max(0.25, Math.min(1, this.aspect));
        const offset = new THREE.Vector3(0.55, 0.85, 1).setLength(radius / tan * 1.06);
        this.persp.position.copy(c).add(offset);
      }
      this.persp.up.set(0, 1, 0);
      this.makeOrbit(this.persp, opts.target ? new THREE.Vector3(...opts.target) : c, true);
    } else if (mode === 'top') {
      this.ortho.up.set(0, 0, -1);
      this.ortho.position.set(c.x, 20, c.z);
      this.ortho.lookAt(c.x, 0, c.z);
      this.orthoHeight = depth * 1.18;
      this.orthoWidth = width * 1.18;
      this.ortho.zoom = 1;
      this.updateOrtho();
      this.makeOrbit(this.ortho, new THREE.Vector3(c.x, 0, c.z), false);
    } else if (mode === 'iso') {
      this.ortho.up.set(0, 1, 0);
      const d = new THREE.Vector3(1, 0.95, 1.15).normalize().multiplyScalar(20);
      this.ortho.position.copy(c).add(d);
      this.ortho.lookAt(c);
      this.orthoHeight = ((width + depth) * 0.42 + room.height * 0.82) * 1.18;
      this.orthoWidth = (width + depth) * 0.78 * 1.18;
      this.ortho.zoom = 1;
      this.updateOrtho();
      this.makeOrbit(this.ortho, c, true);
      if (this.orbit) this.orbit.maxPolarAngle = Math.PI * 0.49;
    } else {
      // First-Person
      this.orbit?.dispose();
      this.orbit = null;
      this.persp.up.set(0, 1, 0);
      const entry = room.openings.find((opening) => opening.id === 'entryDoor');
      const start = entry ? add(entry.center, mul(room.segments[entry.segment].normal, 0.5)) : [c.x, c.z] as V2;
      const inside = signedDistToPolygon(start, room.polygon) > 0.18 ? start
        : room.segments.map((seg) => add(add(seg.a, mul(seg.dir, seg.length / 2)), mul(seg.normal, 0.3)))
          .find((point) => signedDistToPolygon(point, room.polygon) > 0.18) ?? start;
      const eye = opts.eye ?? [inside[0], this.eyeHeight, inside[1]];
      const target = opts.target ?? [c.x, 1.2, Math.abs(inside[1] - c.z) > 0.1 ? c.z : b.minZ];
      this.persp.position.set(...eye);
      this.persp.fov = opts.fov ?? (mode === 'bed' ? 70 : 62);
      this.persp.updateProjectionMatrix();
      const dir = new THREE.Vector3(target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]).normalize();
      this.yaw = Math.atan2(-dir.x, -dir.z);
      this.pitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));
      this.applyLook();
    }
    this.onChange();
  }

  private applyLook() {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    this.persp.quaternion.copy(q);
    this.onChange();
  }

  /** pro Frame; gibt true zurück, wenn sich die Kamera bewegt hat */
  update(dt: number): boolean {
    if (this.orbit) return this.orbit.update();
    if (!this.walkEnabled) return false;
    const f = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const r = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    if (!f && !r) return false;
    const speed = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 2.4 : 1.2) * dt;
    const { x, z } = this.persp.position;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const nextX = x + (r * cos - f * sin) * speed;
    const nextZ = z - (f * cos + r * sin) * speed;
    const room = this.getRoom();
    const ok = (p: V2) => pointInPolygon(p, room.polygon) && signedDistToPolygon(p, room.polygon) > 0.18;
    if (ok([nextX, nextZ])) this.persp.position.set(nextX, this.eyeHeight, nextZ);
    else if (nextX !== x && ok([nextX, z])) this.persp.position.set(nextX, this.eyeHeight, z);
    else if (nextZ !== z && ok([x, nextZ])) this.persp.position.set(x, this.eyeHeight, nextZ);
    else return false;
    this.onChange();
    return true;
  }

  /** Orthografischer Zoom für Labels */
  get orthoScale() {
    return (this.ortho.top - this.ortho.bottom) / this.ortho.zoom;
  }
}

export function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}
