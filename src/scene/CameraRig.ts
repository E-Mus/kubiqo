import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { V2, V3, ViewMode } from '../core/types';
import { pointInPolygon, signedDistToPolygon } from '../core/math2d';
import type { ResolvedRoom } from '../config/room';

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
  walkEnabled = false;
  eyeHeight = 1.65;
  onChange: () => void = () => {};
  /** Verhindert Look-Drag (z. B. wenn ein Gizmo aktiv ist) */
  blockLook = () => false;

  constructor(private dom: HTMLElement, private getRoom: () => ResolvedRoom) {
    this.persp.position.set(4.6, 5.6, 8.6);
    window.addEventListener('keydown', (e) => {
      if (isTyping(e)) return;
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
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
    const hh = this.orthoHeight / 2;
    this.ortho.left = -hh * this.aspect;
    this.ortho.right = hh * this.aspect;
    this.ortho.top = hh;
    this.ortho.bottom = -hh;
    this.ortho.updateProjectionMatrix();
  }

  private center(): THREE.Vector3 {
    const b = this.getRoom().bounds;
    return new THREE.Vector3((b.minX + b.maxX) / 2, 0.9, (b.minZ + b.maxZ) / 2);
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
    o.maxDistance = 30;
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
    const c = this.center();
    const b = this.getRoom().bounds;
    const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
    if (mode === 'perspective') {
      this.persp.fov = 48;
      this.persp.updateProjectionMatrix();
      if (prev !== 'perspective' || opts.eye) {
        if (opts.eye) this.persp.position.set(...opts.eye);
        else this.persp.position.set(c.x + 2.9, 5.4, c.z + 6.3);
      }
      this.persp.up.set(0, 1, 0);
      this.makeOrbit(this.persp, opts.target ? new THREE.Vector3(...opts.target) : c, true);
    } else if (mode === 'top') {
      this.ortho.up.set(0, 0, -1);
      this.ortho.position.set(c.x, 20, c.z);
      this.ortho.lookAt(c.x, 0, c.z);
      this.orthoHeight = span * 1.18;
      this.ortho.zoom = 1;
      this.updateOrtho();
      this.makeOrbit(this.ortho, new THREE.Vector3(c.x, 0, c.z), false);
    } else if (mode === 'iso') {
      this.ortho.up.set(0, 1, 0);
      const d = new THREE.Vector3(1, 0.95, 1.15).normalize().multiplyScalar(20);
      this.ortho.position.copy(c).add(d);
      this.ortho.lookAt(c);
      this.orthoHeight = span * 1.25;
      this.ortho.zoom = 1;
      this.updateOrtho();
      this.makeOrbit(this.ortho, c, true);
      if (this.orbit) this.orbit.maxPolarAngle = Math.PI * 0.49;
    } else {
      // First-Person
      this.orbit?.dispose();
      this.orbit = null;
      this.persp.up.set(0, 1, 0);
      this.walkEnabled = mode === 'walk';
      const eye = opts.eye ?? [c.x, this.eyeHeight, b.maxZ - 0.9];
      const target = opts.target ?? [c.x, 1.2, b.minZ];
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
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const next = this.persp.position.clone().addScaledVector(fwd, f * speed).addScaledVector(right, r * speed);
    const room = this.getRoom();
    const ok = (p: V2) => pointInPolygon(p, room.polygon) && signedDistToPolygon(p, room.polygon) > 0.18;
    if (ok([next.x, next.z])) this.persp.position.copy(next);
    else {
      // an der Wand entlang gleiten
      const nx = this.persp.position.clone(); nx.x = next.x;
      const nz = this.persp.position.clone(); nz.z = next.z;
      if (ok([nx.x, nx.z])) this.persp.position.copy(nx);
      else if (ok([nz.x, nz.z])) this.persp.position.copy(nz);
    }
    this.persp.position.y = this.eyeHeight;
    this.onChange();
    return true;
  }

  /** Orthografischer Zoom für Labels */
  get orthoScale() {
    return this.orthoHeight / this.ortho.zoom;
  }
}

export function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}
