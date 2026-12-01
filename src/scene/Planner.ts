/**
 * Planner: verbindet Zustand, Szene, Analyse und Interaktion.
 */
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { FurnitureType, ItemState, Params, PlanState, Settings, ToolMode, V2, V3, ViewMode } from '../core/types';
import { add, dot, mul, norm, raySegment, rotFacing, rotY, sub } from '../core/math2d';
import { cloneRoomConfig, resolveRoom, type ResolvedRoom, type RoomConfig, type Segment } from '../config/room';
import { Emitter, History, mergeRoom, download, downloadDataURL, normalizePlan, storage, uid, EXPORT_FORMAT, type ExportFile, type SavedVariant } from '../core/store';
import { buildItem, collidersFor, getDef, withDefaults } from '../furniture/registry';
import type { BuildContext } from '../furniture/types';
import { analyzePlan, aimRotation, buildCtx, screenRect, type Report } from '../analysis/analysis';
import { allWorldBoxes, boxesOverlap, effectiveY, itemClearZones, itemWorldBoxes, leafFreeFraction, leafZone, localToWorld, localToWorld3 } from '../collision/collision';
import { convexOverlap } from '../core/math2d';
import { signedDistToPolygon, pointInPolygon } from '../core/math2d';
import { MaterialLibrary } from '../render/materials';
import { Viewport } from '../render/Viewport';
import { buildRoom, type RoomView } from '../room/RoomBuilder';
import { CameraRig, isTyping } from './CameraRig';
import { Overlays } from './Overlays';
import { PRESETS, getPreset } from '../layouts/presets';
import { maximizeCinema } from '../analysis/cinemaAssist';
import { animateFx, collectFx, fxAnimated, type ItemFx, type LightGate, type LightScene } from './LightFx';

export interface PlannerEvents extends Record<string, unknown> {
  plan: PlanState;
  selection: string | null;
  settings: Settings;
  room: ResolvedRoom;
  analysis: Report;
  view: ViewMode;
  tool: ToolMode;
  history: { canUndo: boolean; canRedo: boolean };
  variants: SavedVariant[];
  toast: { text: string; kind?: 'info' | 'error' | 'ok' };
  cursor: V2 | null;
  measure: number;
  /** Uhrzeit während des Zeitraffers (ohne komplettes Settings-Ereignis) */
  time: number;
}

interface ItemObject {
  root: THREE.Group;
  inner: THREE.Group;
  key: string;
  fx: ItemFx;
}

export class Planner extends Emitter<PlannerEvents> {
  readonly viewport: Viewport;
  readonly rig: CameraRig;
  readonly mats = new MaterialLibrary();
  readonly overlays = new Overlays();
  roomConfig: RoomConfig;
  room: ResolvedRoom;
  plan: PlanState;
  settings: Settings;
  selection: string | null = null;
  tool: ToolMode = 'select';
  report: Report | null = null;
  variants: SavedVariant[];
  measurements: { a: V3; b: V3 }[] = [];
  private measurePending: V3 | null = null;
  private history = new History();
  private roomView: RoomView | null = null;
  private items = new Map<string, ItemObject>();
  private itemsRoot = new THREE.Group();
  private gizmo: TransformControls;
  private selectionBox: THREE.LineSegments;
  private grid: THREE.Group;
  private raycaster = new THREE.Raycaster();
  private editSnapshot: { plan: string; room: string } | null = null;
  private drag: { id: string; offset: V2; plane: THREE.Plane; moved: boolean } | null = null;
  private pointerDown: { x: number; y: number; hit: string | null } | null = null;
  private analysisTimer = 0;
  private lastAnalysis = 0;
  private needsRender = true;
  private clock = new THREE.Clock();
  private persistTimer = 0;

  constructor(private container: HTMLElement) {
    super();
    this.viewport = new Viewport(container);
    this.settings = storage.loadSettings();
    this.roomConfig = storage.loadRoom();
    this.room = resolveRoom(this.roomConfig);
    this.variants = storage.loadVariants();
    this.plan = storage.loadPlan() ?? PRESETS[0].build();

    const scene = this.viewport.scene;
    this.itemsRoot.name = 'Möbel';
    scene.add(this.itemsRoot, this.overlays.root);

    this.rig = new CameraRig(this.viewport.canvas, () => this.room);
    this.rig.onChange = () => (this.needsRender = true);
    this.rig.eyeHeight = this.settings.userHeight * 0.935;

    this.gizmo = new TransformControls(this.rig.camera, this.viewport.canvas);
    this.gizmo.setSize(0.8);
    this.gizmo.addEventListener('dragging-changed', (e) => {
      const dragging = (e as unknown as { value: boolean }).value;
      if (this.rig.orbit) this.rig.orbit.enabled = !dragging;
      if (dragging) this.beginEdit(); else this.endEdit();
    });
    this.gizmo.addEventListener('objectChange', () => this.onGizmoChange());
    this.gizmo.addEventListener('change', () => (this.needsRender = true));
    const helper = this.gizmo.getHelper();
    helper.traverse((o) => { o.userData.noPick = true; o.userData.noAO = true; });
    scene.add(helper);
    this.rig.blockLook = () => this.gizmo.dragging || this.tool === 'measure';

    this.selectionBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x0a84ff, depthTest: false, transparent: true, opacity: 0.9 }));
    this.selectionBox.renderOrder = 10;
    this.selectionBox.visible = false;
    this.selectionBox.userData.noPick = true;
    this.selectionBox.userData.noAO = true;
    scene.add(this.selectionBox);

    this.grid = new THREE.Group();
    this.grid.userData.noPick = true;
    scene.add(this.grid);

    this.mats.setWhite(this.settings.visualMode === 'white');
    this.buildRoomView();
    this.syncItems();
    this.applySettings();
    this.rig.setMode('perspective');
    this.updateGizmoCamera();
    this.bindPointer();
    this.bindKeys();
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(container);
    this.resize();
    this.analyzeNow();
    this.loop();
  }

  // ---------------------------------------------------------------------------
  // Grundlagen
  // ---------------------------------------------------------------------------
  get ctx(): BuildContext {
    return buildCtx(this.room, this.settings.userHeight);
  }

  getItem(id: string | null) {
    return id ? this.plan.items.find((i) => i.id === id) ?? null : null;
  }

  private snapshot() {
    return { plan: JSON.stringify(this.plan), room: JSON.stringify(this.roomConfig) };
  }

  private restore(s: { plan: string; room: string }) {
    const roomChanged = s.room !== JSON.stringify(this.roomConfig);
    this.plan = normalizePlan(JSON.parse(s.plan));
    if (roomChanged) {
      this.roomConfig = JSON.parse(s.room);
      this.room = resolveRoom(this.roomConfig);
      this.buildRoomView();
      this.emit('room', this.room);
    }
    if (this.selection && !this.getItem(this.selection)) this.select(null);
    this.afterPlanChange();
  }

  beginEdit() {
    if (!this.editSnapshot) this.editSnapshot = this.snapshot();
  }

  endEdit() {
    if (!this.editSnapshot) return;
    const now = this.snapshot();
    if (now.plan !== this.editSnapshot.plan || now.room !== this.editSnapshot.room) {
      this.history.push(this.editSnapshot);
      this.emitHistory();
    }
    this.editSnapshot = null;
    this.persist();
    this.analyzeNow();
  }

  /** Änderung mit Undo-Eintrag */
  mutate(fn: () => void, opts: { live?: boolean } = {}) {
    if (opts.live) {
      this.beginEdit();
      fn();
      this.afterPlanChange(true);
      return;
    }
    const before = this.editSnapshot ?? this.snapshot();
    fn();
    if (!this.editSnapshot) {
      this.history.push(before);
      this.emitHistory();
    }
    this.afterPlanChange();
    this.persist();
  }

  private afterPlanChange(live = false) {
    this.syncItems();
    this.applyOpenings();
    this.updateSelectionBox();
    this.emit('plan', this.plan);
    if (live) this.analyzeSoon(70);
    else this.analyzeNow();
    this.needsRender = true;
  }

  private persist() {
    clearTimeout(this.persistTimer);
    this.persistTimer = window.setTimeout(() => {
      storage.savePlan(this.plan);
      storage.saveRoom(this.roomConfig);
    }, 150);
  }

  private emitHistory() {
    this.emit('history', { canUndo: this.history.canUndo, canRedo: this.history.canRedo });
  }

  undo() {
    const s = this.history.undo(this.snapshot());
    if (s) { this.restore(s); this.persist(); this.emitHistory(); this.emit('toast', { text: 'Rückgängig' }); }
  }

  redo() {
    const s = this.history.redo(this.snapshot());
    if (s) { this.restore(s); this.persist(); this.emitHistory(); this.emit('toast', { text: 'Wiederhergestellt' }); }
  }

  // ---------------------------------------------------------------------------
  // Raum
  // ---------------------------------------------------------------------------
  private buildRoomView() {
    if (this.roomView) {
      this.viewport.scene.remove(this.roomView.group);
      this.roomView.dispose();
    }
    this.roomView = buildRoom(this.room, this.mats);
    this.viewport.scene.add(this.roomView.group);
    this.viewport.setupWindowLights(this.roomView);
    this.applyOpenings(true);
    this.buildGrid();
    this.needsRender = true;
  }

  setRoomConfig(cfg: RoomConfig, opts: { live?: boolean } = {}) {
    const apply = () => {
      this.roomConfig = cloneRoomConfig(cfg);
      this.room = resolveRoom(this.roomConfig);
      this.buildRoomView();
      this.syncItems(true);
      this.emit('room', this.room);
    };
    if (opts.live) { this.beginEdit(); apply(); this.analyzeSoon(100); return; }
    this.mutate(apply);
  }

  resetRoom(def: RoomConfig) {
    this.setRoomConfig(def);
    this.emit('toast', { text: 'Raumgeometrie zurückgesetzt' });
  }

  private buildGrid() {
    this.grid.clear();
    const b = this.room.bounds;
    const pad = 0.5;
    const x0 = b.minX - pad, x1 = b.maxX + pad, z0 = b.minZ - pad, z1 = b.maxZ + pad;
    const minor: number[] = [], major: number[] = [];
    for (let x = Math.ceil(x0 * 10) / 10; x <= x1; x += 0.1) {
      const arr = Math.abs(x - Math.round(x)) < 1e-6 ? major : minor;
      arr.push(x, 0.004, z0, x, 0.004, z1);
    }
    for (let z = Math.ceil(z0 * 10) / 10; z <= z1; z += 0.1) {
      const arr = Math.abs(z - Math.round(z)) < 1e-6 ? major : minor;
      arr.push(x0, 0.004, z, x1, 0.004, z);
    }
    const mk = (pos: number[], color: number, opacity: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
      l.userData.noPick = true; l.userData.noAO = true;
      return l;
    };
    this.grid.add(mk(minor, 0x5a5a5a, 0.18), mk(major, 0x0a84ff, 0.45));
    this.grid.visible = this.settings.gridVisible;
  }

  // ---------------------------------------------------------------------------
  // Möbel ↔ Szene
  // ---------------------------------------------------------------------------
  private syncItems(force = false) {
    const ctx = this.ctx;
    const seen = new Set<string>();
    const screen = this.plan.items.find((i) => i.type === 'screen' && i.visible);
    const lightsOn = this.lightsOn();
    for (const it of this.plan.items) {
      seen.add(it.id);
      const key = it.type + JSON.stringify(it.params) + ctx.ceiling + ctx.userHeight + (lightsOn ? 'L' : '');
      let obj = this.items.get(it.id);
      if (!obj || obj.key !== key || force) {
        if (obj) { this.itemsRoot.remove(obj.root); disposeTree(obj.inner); }
        const built = buildItem(it, ctx, this.mats);
        const root = new THREE.Group();
        root.name = it.name;
        root.userData.itemId = it.id;
        root.add(built.group);
        built.group.traverse((o) => { o.userData.itemId = it.id; });
        const def = getDef(it.type);
        const fxParts = collectFx(built.group);
        const fx: ItemFx = { ...fxParts, lights: [], order: 0 };
        if (lightsOn && def.lights) {
          for (const l of def.lights(it.params, ctx)) {
            if (l.virtual) { fx.lights.push({ light: new THREE.PointLight(0, 0), spec: l }); continue; }
            const pl = new THREE.PointLight(l.color, l.intensity, l.distance, 2);
            pl.position.set(...l.pos);
            pl.castShadow = false;
            pl.userData.noPick = true;
            root.add(pl);
            fx.lights.push({ light: pl, spec: l });
          }
        } else if (def.lights) {
          // Lichter aus: nur Glas/Glühen registrieren (dunkel)
          for (const l of def.lights(it.params, ctx)) fx.lights.push({ light: new THREE.PointLight(0, 0), spec: l });
        }
        obj = { root, inner: built.group, key, fx };
        this.items.set(it.id, obj);
        this.itemsRoot.add(root);
      }
      obj.root.visible = it.visible;
      obj.root.position.set(it.x, effectiveY(it, ctx), it.z);
      let rot = it.rot;
      if (it.type === 'projector' && it.params.autoAim && screen) rot = aimRotation(it, screenRect(screen, ctx).center);
      obj.root.rotation.y = rot;
    }
    for (const [id, obj] of this.items) {
      if (seen.has(id)) continue;
      this.itemsRoot.remove(obj.root);
      disposeTree(obj.inner);
      this.items.delete(id);
    }
    this.updateLightOrder();
    this.animateLights(true);
    if (this.selection && this.gizmo.object && !this.items.get(this.selection)) this.gizmo.detach();
    this.attachGizmo();
    this.needsRender = true;
  }

  /** Reihenfolge der Warnleuchten im Uhrzeigersinn um die Raummitte (für das Lauflicht) */
  private updateLightOrder() {
    const b = this.room.bounds;
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const warn = this.plan.items.filter((i) => this.items.get(i.id)?.fx.lights.some((l) => l.spec.group === 'warning'));
    warn.sort((a, c) => Math.atan2(a.z - cz, a.x - cx) - Math.atan2(c.z - cz, c.x - cx));
    warn.forEach((it, i) => { const o = this.items.get(it.id); if (o) o.fx.order = i; });
    this.warningCount = warn.length;
  }
  private warningCount = 0;
  /** Kinomodus: alle Leuchten gedimmt an (Kronleuchter aus), unabhängig vom gewählten Lichtmodus */
  private effectiveScene(): LightScene { return this.settings.cinema ? 'cinema' : ((this.settings.lightScene ?? 'standard') as LightScene); }
  private lightsOn() { return this.settings.cinema || this.settings.artificialLight; }
  private animatedLights = false;

  private animateLights(force = false) {
    const s = this.settings;
    const scene = this.effectiveScene();
    const on = this.lightsOn();
    const t = this.presentation.lightTime ?? this.clock.elapsedTime;
    let any = false;
    const lg: Settings['lightGroups'] = Object.assign({ fairy: true, led: true, tunnel: true, chandelier: true, lamps: true, desk: true }, s.lightGroups);
    const types = new Map(this.plan.items.map((i) => [i.id, i.type]));
    for (const [id, o] of this.items) {
      if (!force && !fxAnimated(o.fx, scene)) continue;
      const type = types.get(id) ?? '';
      const cat = lightCategory(type);
      const gate: LightGate = {
        light: (spec) => (scene === 'cinema' && type === 'chandelier' ? false : lg[spec.glow === 'fairy' ? 'fairy' : spec.glow === 'under' ? 'led' : cat]),
        fairy: scene === 'cinema' && type === 'chandelier' ? false : lg[type === 'chandelier' ? 'chandelier' : 'fairy'],
      };
      animateFx(o.fx, t, scene, on, this.warningCount, gate);
      if (fxAnimated(o.fx, scene)) any = true;
    }
    this.animatedLights = any && on;
  }

  private nextName(base: string) {
    const names = new Set(this.plan.items.map((i) => i.name));
    if (!names.has(base)) return base;
    for (let n = 2; ; n++) if (!names.has(`${base} ${n}`)) return `${base} ${n}`;
  }

  addItem(type: FurnitureType, at?: V2) {
    const def = getDef(type);
    const it: ItemState = {
      id: uid(type),
      type,
      name: this.nextName(def.defaultName),
      x: 0, z: 0, y: 0, rot: 0,
      params: withDefaults(type, {}),
      visible: true,
      locked: false,
    };
    const spot = at ?? this.findFreeSpot(it);
    it.x = spot[0];
    it.z = spot[1];
    this.mutate(() => { this.plan.items.push(it); });
    this.select(it.id);
    this.emit('toast', { text: `${def.label} hinzugefügt` });
    return it.id;
  }

  /** sucht eine kollisionsfreie Position möglichst nahe der Raummitte */
  private findFreeSpot(it: ItemState): V2 {
    const ctx = this.ctx;
    const b = this.room.bounds;
    const c: V2 = [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2];
    if (getDef(it.type).walkable) return c;
    const others = allWorldBoxes(this.plan, ctx);
    // freizuhaltende Bereiche: Fenster-/Türflügel und Fronten anderer Möbel
    const zones = [
      ...this.room.openings.flatMap((o) => o.leaves.filter((l) => l.checkCollision).map((l) => leafZone(l))),
      ...this.plan.items.flatMap((o) => itemClearZones(o)),
    ];
    const cands: V2[] = [];
    for (let x = b.minX + 0.1; x <= b.maxX - 0.1; x += 0.1) for (let z = b.minZ + 0.1; z <= b.maxZ - 0.1; z += 0.1) cands.push([x, z]);
    cands.sort((p, q) => Math.hypot(p[0] - c[0], p[1] - c[1]) - Math.hypot(q[0] - c[0], q[1] - c[1]));
    for (const p of cands) {
      const test = { ...it, x: p[0], z: p[1] };
      const boxes = itemWorldBoxes(test, ctx);
      let ok = true;
      for (const bx of boxes) {
        for (const cn of bx.corners) if (signedDistToPolygon(cn, this.room.polygon) < 0.01) { ok = false; break; }
        if (!ok) break;
        for (const o of others) if (boxesOverlap(bx, o) > 0) { ok = false; break; }
        if (!ok) break;
        for (const z of zones) {
          if (Math.min(z.yMax, bx.yMax) - Math.max(z.yMin, bx.yMin) <= 0) continue;
          if (convexOverlap(z.polygon, bx.corners) > 0.002) { ok = false; break; }
        }
        if (!ok) break;
      }
      if (ok) return p;
    }
    return c;
  }

  duplicate(id: string | null = this.selection) {
    const src = this.getItem(id);
    if (!src) return;
    const copy: ItemState = { ...JSON.parse(JSON.stringify(src)), id: uid(src.type), name: this.nextName(src.name.replace(/ \d+$/, '')), locked: false };
    const off = rotY([0.25, 0.25], 0);
    copy.x += off[0];
    copy.z += off[1];
    this.mutate(() => { this.plan.items.push(copy); });
    this.select(copy.id);
  }

  remove(id: string | null = this.selection) {
    const it = this.getItem(id);
    if (!it) return;
    if (it.locked) { this.emit('toast', { text: `${it.name} ist gesperrt`, kind: 'error' }); return; }
    this.mutate(() => { this.plan.items = this.plan.items.filter((i) => i.id !== id); });
    if (this.selection === id) this.select(null);
    this.emit('toast', { text: `${it.name} entfernt` });
  }

  updateItem(id: string, patch: Partial<Omit<ItemState, 'params'>> & { params?: Params }, opts: { live?: boolean } = {}) {
    const it = this.getItem(id);
    if (!it) return;
    this.mutate(() => {
      const { params, ...rest } = patch;
      Object.assign(it, rest);
      if (params) it.params = { ...it.params, ...params };
      // Steuerterminal: Lichtszene und Lichttunnel für den ganzen Raum
      if (it.type === 'controlTerminal' && params) {
        if (typeof params.tunnel === 'string') for (const t of this.plan.items) if (t.type === 'tunnelLights') t.params = { ...t.params, mode: params.tunnel };
      }
    }, opts);
    if (it.type === 'controlTerminal' && patch.params && typeof patch.params.scene === 'string') {
      this.setSettings({ lightScene: patch.params.scene as Settings['lightScene'], artificialLight: true });
    }
  }

  rotateSelected(deltaDeg: number) {
    const it = this.getItem(this.selection);
    if (!it || it.locked) return;
    this.updateItem(it.id, { rot: normRot(it.rot + (deltaDeg * Math.PI) / 180) });
  }

  nudgeSelected(dx: number, dz: number) {
    const it = this.getItem(this.selection);
    if (!it || it.locked) return;
    this.updateItem(it.id, { x: it.x + dx, z: it.z + dz });
  }

  select(id: string | null) {
    if (this.selection === id) return;
    this.selection = id;
    this.attachGizmo();
    this.updateSelectionBox();
    this.updateDimensions();
    this.emit('selection', id);
    this.needsRender = true;
  }

  private attachGizmo() {
    const it = this.getItem(this.selection);
    const obj = it ? this.items.get(it.id) : undefined;
    if (!obj || !it || it.locked || this.rig.isFP || (this.tool !== 'move' && this.tool !== 'rotate')) {
      this.gizmo.detach();
      return;
    }
    if (this.gizmo.object !== obj.root) this.gizmo.attach(obj.root);
    this.gizmo.setMode(this.tool === 'rotate' ? 'rotate' : 'translate');
    this.gizmo.showX = this.tool === 'move';
    this.gizmo.showZ = this.tool === 'move';
    this.gizmo.showY = this.tool === 'rotate';
    this.gizmo.setSpace(this.tool === 'rotate' ? 'world' : 'local');
    this.gizmo.setRotationSnap(this.settings.gridSnap ? (5 * Math.PI) / 180 : null);
  }

  private onGizmoChange() {
    const it = this.getItem(this.selection);
    const obj = it ? this.items.get(it.id) : undefined;
    if (!it || !obj) return;
    let pos: V2 = [obj.root.position.x, obj.root.position.z];
    let rot = obj.root.rotation.y;
    if (this.tool === 'move') {
      const s = this.snapPosition(it, pos, rot, false);
      pos = s.pos; rot = s.rot;
    }
    this.beginEdit();
    it.x = pos[0];
    it.z = pos[1];
    it.rot = normRot(rot);
    this.afterPlanChange(true);
  }

  private updateGizmoCamera() {
    this.gizmo.camera = this.rig.camera;
  }

  // ---------------------------------------------------------------------------
  // Einrasten
  // ---------------------------------------------------------------------------
  private localExtent(it: ItemState) {
    const cs = collidersFor(it, this.ctx);
    if (!cs.length) {
      const w = (it.params.width as number) ?? 1, d = (it.params.depth as number) ?? 1;
      return { minX: -w / 2, maxX: w / 2, minZ: -d / 2, maxZ: d / 2, minY: 0, maxY: 0.02 };
    }
    const e = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, minY: Infinity, maxY: -Infinity };
    for (const c of cs) {
      e.minX = Math.min(e.minX, c.min[0]); e.maxX = Math.max(e.maxX, c.max[0]);
      e.minZ = Math.min(e.minZ, c.min[2]); e.maxZ = Math.max(e.maxZ, c.max[2]);
      e.minY = Math.min(e.minY, c.min[1]); e.maxY = Math.max(e.maxY, c.max[1]);
    }
    return e;
  }

  snapPosition(it: ItemState, pos: V2, rot: number, noSnap: boolean): { pos: V2; rot: number } {
    if (noSnap) return { pos, rot };
    let p: V2 = [...pos];
    let r = rot;
    if (this.settings.gridSnap) {
      const g = this.settings.gridSize;
      p = [Math.round(p[0] / g) * g, Math.round(p[1] / g) * g];
    }
    if (this.settings.wallSnap) {
      const e = this.localExtent(it);
      const gap = getDef(it.type).wallGap ?? 0;
      const corners = (pp: V2, rr: number): V2[] => [[e.minX, e.minZ], [e.maxX, e.minZ], [e.maxX, e.maxZ], [e.minX, e.maxZ]].map((c) => add(pp, rotY(c as V2, rr)));
      const thr = this.settings.wallSnapDistance;
      let best: { d: number; seg: Segment } | null = null;
      for (const seg of this.room.segments) {
        const cs = corners(p, r);
        const dists = cs.map((c) => dot(sub(c, seg.a), seg.normal));
        const along = cs.map((c) => dot(sub(c, seg.a), seg.dir));
        if (Math.max(...along) < 0.05 || Math.min(...along) > seg.length - 0.05) continue;
        const dmin = Math.min(...dists);
        if (dmin < -0.3) continue;
        const delta = Math.abs(dmin - gap);
        if (delta < thr && (!best || delta < best.d)) best = { d: delta, seg };
      }
      if (best) {
        const seg = best.seg;
        // Rückseite zur Wand ausrichten, wenn nahezu parallel
        const front = rotY([0, 1], r);
        const target = rotFacing(seg.normal);
        if (dot(front, seg.normal) > Math.cos((18 * Math.PI) / 180)) r = target;
        const cs = corners(p, r);
        const dmin = Math.min(...cs.map((c) => dot(sub(c, seg.a), seg.normal)));
        p = add(p, mul(seg.normal, gap - dmin));
      }
    }
    return { pos: p, rot: r };
  }

  // ---------------------------------------------------------------------------
  // Ansicht, Werkzeug, Einstellungen
  // ---------------------------------------------------------------------------
  setView(mode: ViewMode) {
    const ctx = this.ctx;
    let opts: Parameters<CameraRig['setMode']>[1] = {};
    const scr = this.plan.items.find((i) => i.type === 'screen' && i.visible);
    const screenCenter = scr ? screenRect(scr, ctx).center : null;
    if (mode === 'desk' || mode === 'couch' || mode === 'bed') {
      const type = mode === 'desk' ? 'desk' : mode === 'couch' ? 'couch' : 'loftBed';
      let it = this.plan.items.find((i) => i.type === type && i.visible);
      if (!it && mode === 'couch') it = this.plan.items.find((i) => i.type === 'armchair' && i.visible);
      if (!it) { this.emit('toast', { text: `Kein ${mode === 'desk' ? 'Schreibtisch' : mode === 'couch' ? 'Sitzmöbel' : 'Hochbett'} im Plan`, kind: 'error' }); return; }
      const anchors = getDef(it.type).anchors?.(it.params, ctx) ?? [];
      let a = anchors[0];
      if (mode === 'couch' && anchors.length) {
        const seats = anchors.filter((x) => x.label.startsWith('Couch') || it!.type === 'armchair');
        a = seats.length ? seats[Math.floor((seats.length - 1) / 2)] : anchors[0];
        if (screenCenter) {
          // Sitzplatz mit bester Ausrichtung zur Leinwand
          let bestScore = -Infinity;
          for (const s of anchors) {
            const e = localToWorld3(it, s.eye, ctx);
            const d = Math.hypot(screenCenter[0] - e[0], screenCenter[2] - e[2]);
            const look = rotY([s.look[0], s.look[2]], it.rot);
            const toS = norm([screenCenter[0] - e[0], screenCenter[2] - e[2]]);
            const score = dot(look, toS) * 2 - Math.abs(d - 2.6) * 0.2;
            if (score > bestScore) { bestScore = score; a = s; }
          }
        }
      }
      if (!a) return;
      const eye = localToWorld3(it, a.eye, ctx);
      const lookW = rotY([a.look[0], a.look[2]], it.rot);
      let target: V3 = [eye[0] + lookW[0], eye[1] + a.look[1], eye[2] + lookW[1]];
      if ((mode === 'couch' || mode === 'bed') && screenCenter) target = screenCenter;
      if (mode === 'desk') {
        const m = localToWorld3(it, [0, a.eye[1] + a.look[1], a.eye[2] + a.look[2]], ctx);
        target = m;
      }
      opts = { eye, target, fov: mode === 'bed' ? 72 : mode === 'couch' ? 64 : 60 };
    }
    if (mode === 'walk') {
      const entry = this.room.openings.find((o) => o.id === 'entryDoor');
      if (entry) {
        const seg = this.room.segments[entry.segment];
        const p = add(entry.center, mul(seg.normal, 0.55));
        const t = add(p, mul(seg.normal, 3));
        opts = { eye: [p[0], this.settings.userHeight * 0.935, p[1]], target: [t[0], 1.3, t[1]] };
      }
    }
    this.rig.eyeHeight = this.settings.userHeight * 0.935;
    this.rig.setMode(mode, opts);
    this.overlays.setPerspectiveMode(this.rig.isFP, this.settings.cinema);
    this.updateGizmoCamera();
    this.attachGizmo();
    this.applyVisibility();
    this.emit('view', mode);
  }

  setTool(tool: ToolMode) {
    this.tool = tool;
    if (tool !== 'measure') this.measurePending = null;
    this.attachGizmo();
    this.drawMeasure(null);
    this.viewport.canvas.style.cursor = tool === 'measure' ? 'crosshair' : '';
    this.emit('tool', tool);
  }

  clearMeasurements() {
    this.measurements = [];
    this.measurePending = null;
    this.drawMeasure(null);
    this.emit('measure', 0);
  }

  setSettings(patch: Partial<Settings>) {
    const prevLights = (this.settings.artificialLight !== patch.artificialLight && patch.artificialLight !== undefined) || (patch.lightScene !== undefined && patch.lightScene !== this.settings.lightScene);
    const prevCinema = patch.cinema !== undefined && patch.cinema !== this.settings.cinema;
    const userH = patch.userHeight !== undefined && patch.userHeight !== this.settings.userHeight;
    const visualChanged = patch.visualMode !== undefined && patch.visualMode !== this.settings.visualMode;
    this.settings = { ...this.settings, ...patch };
    storage.saveSettings(this.settings);
    if (visualChanged) {
      // gleiche Geometrie, nur andere Materialien: Raum und Möbel neu aufbauen, Zustand bleibt
      this.mats.setWhite(this.settings.visualMode === 'white');
      this.buildRoomView();
      this.syncItems(true);
    }
    if (prevLights || prevCinema || userH) this.syncItems();
    this.applySettings();
    this.animateLights(true);
    if (userH || patch.rightHanded !== undefined) this.analyzeNow();
    else if (this.report) this.overlays.update(this.report, this.settings, this.room, this.plan, new Map());
    this.updateDimensions();
    this.emit('settings', this.settings);
    this.needsRender = true;
  }

  private applySettings() {
    const s = this.settings;
    this.grid.visible = s.gridVisible;
    this.viewport.setAO(s.ambientOcclusion);
    this.viewport.updateLighting(s, this.room);
    this.mats.setCinema(s.cinema);
    this.mats.setMonitorsOn(!s.cinema);
    this.applyOpenings();
    this.applyVisibility();
    this.updateProjectorLight();
    this.overlays.setPerspectiveMode(this.rig.isFP, s.cinema);
    this.rig.eyeHeight = s.userHeight * 0.935;
  }

  private applyOpenings(immediate = false) {
    if (!this.roomView) return;
    // Flügel gehen nur so weit auf, wie Möbel es zulassen (nicht durch Objekte hindurch)
    let boxes: ReturnType<typeof allWorldBoxes> | null = null;
    for (const lv of this.roomView.leaves) {
      const s = this.settings;
      const l = lv.leaf;
      const open = l.part === 'transom' ? s.openTransoms
        : l.openingId === 'window' ? (l.layer === 'inner' ? s.openWindowInner : s.openWindowOuter)
        : l.openingId === 'balconyDoor' ? s.openBalconyDoor : s.openEntryDoor;
      let target = open ? 1 : 0;
      if (open && l.checkCollision) {
        boxes ??= allWorldBoxes(this.plan, this.ctx);
        target = leafFreeFraction(l, boxes);
      }
      lv.target = target;
      if (immediate) lv.amount = lv.target;
    }
    // Kastenfenster/-tür: der äußere Flügel öffnet nach innen und kommt nur so weit wie der innere vor ihm
    for (const lv of this.roomView.leaves) {
      if (lv.leaf.layer !== 'outer') continue;
      const inner = this.roomView.leaves.find((o) => o.leaf.layer === 'inner' && o.leaf.openingId === lv.leaf.openingId && o.leaf.part === lv.leaf.part && Math.abs(o.leaf.hinge[0] - lv.leaf.hinge[0]) + Math.abs(o.leaf.hinge[1] - lv.leaf.hinge[1]) < 0.6 && Math.sign(o.leaf.sign) === Math.sign(lv.leaf.sign));
      const outward = lv.leaf.openingId === 'window' ? this.roomConfig.window.outerOpensOutward : this.roomConfig.balconyDoor.outerOpensOutward;
      if (inner && !outward) {
        lv.target = Math.min(lv.target, inner.target);
        if (immediate) lv.amount = lv.target;
      }
    }
    this.needsRender = true;
  }

  /** Wände/Decke abhängig von Kamera ein-/ausblenden */
  private applyVisibility() {
    if (this.presentation.active) return;
    this.applyVisibilityFor(this.rig.camera, this.rig.isFP, this.rig.mode === 'top');
  }

  /** Sichtbarkeit von Wänden/Decke/Außenwelt für eine beliebige Kamera (auch Präsentations-Renderings) */
  applyVisibilityFor(cam: THREE.Camera, fp: boolean, top: boolean) {
    if (!this.roomView) return;
    const s = this.settings;
    const cp = cam.position;
    for (const w of this.roomView.walls) {
      let mode: 'solid' | 'ghost' | 'hidden' = 'solid';
      const outside = dot(sub([cp.x, cp.z], w.segment.a), w.segment.normal) < -0.05;
      if (!fp && !top && outside) mode = s.wallMode === 'auto' ? 'hidden' : s.wallMode === 'ghost' ? 'ghost' : 'solid';
      if (s.hiddenWalls.includes(w.index)) mode = 'hidden';
      if (w.mode !== mode) {
        w.mode = mode;
        const m = w.material;
        m.transparent = mode === 'ghost';
        m.opacity = mode === 'ghost' ? 0.16 : 1;
        m.depthWrite = mode === 'solid';
        m.colorWrite = mode !== 'hidden';
        m.needsUpdate = true;
        w.group.traverse((o) => { o.userData.noAO = mode !== 'solid'; o.userData.noPick = mode === 'hidden'; });
        // Fenster/Türen einer ausgeblendeten Wand ebenfalls ausblenden (Schnittansicht)
        for (const c of w.group.children) if (c.userData.opening) c.visible = mode !== 'hidden' || c.userData.opening === 'window';
      }
    }
    const ceilVisible = s.ceiling === 'show' || (s.ceiling === 'auto' && (fp || cp.y < this.room.height - 0.05));
    const cm = this.roomView.ceiling.material as THREE.Material;
    if (cm.colorWrite !== ceilVisible) { cm.colorWrite = ceilVisible; cm.depthWrite = ceilVisible; cm.needsUpdate = true; }
    this.roomView.ceiling.userData.noAO = !ceilVisible;
    this.roomView.ceiling.userData.noPick = !ceilVisible;
    this.roomView.ground.visible = fp;
    if (this.roomView.exterior) this.roomView.exterior.visible = this.presentation.exterior ?? fp;
    if (this.presentation.active) this.roomView.ground.visible = this.presentation.exterior ?? fp;
    if (this.presentation.active) return;
    this.viewport.renderer.clippingPlanes = top && s.sectionEnabled ? [new THREE.Plane(new THREE.Vector3(0, -1, 0), s.sectionHeight)] : [];
  }

  private updateProjectorLight() {
    const pl = this.viewport.projectorLight;
    const pr = this.report?.projection;
    if (!this.settings.cinema || !pr?.lens || !pr.actual) { pl.intensity = 0; return; }
    pl.position.set(...pr.lens);
    pl.target.position.set(...pr.actual.center);
    const d = Math.hypot(pr.actual.center[0] - pr.lens[0], pr.actual.center[1] - pr.lens[1], pr.actual.center[2] - pr.lens[2]);
    pl.angle = Math.atan(pr.actual.w / 2 / d) * 1.05;
    pl.penumbra = 0.7;
    pl.distance = d + 2.5;
    pl.intensity = 1.6;
    pl.color.set(0xf2f4ff);
  }

  // ---------------------------------------------------------------------------
  // Analyse
  // ---------------------------------------------------------------------------
  analyzeSoon(ms = 60) {
    const now = performance.now();
    if (now - this.lastAnalysis > ms * 2) { this.analyzeNow(); return; }
    clearTimeout(this.analysisTimer);
    this.analysisTimer = window.setTimeout(() => this.analyzeNow(), ms);
  }

  analyzeNow() {
    clearTimeout(this.analysisTimer);
    this.lastAnalysis = performance.now();
    this.report = analyzePlan(this.plan, this.room, { userHeight: this.settings.userHeight, rightHanded: this.settings.rightHanded });
    this.overlays.update(this.report, this.settings, this.room, this.plan, new Map());
    this.updateDimensions();
    this.updateProjectorLight();
    this.emit('analysis', this.report);
    this.needsRender = true;
  }

  // ---------------------------------------------------------------------------
  // Auswahl-Box und Bemaßung
  // ---------------------------------------------------------------------------
  private updateSelectionBox() {
    const it = this.getItem(this.selection);
    if (!it || !it.visible) { this.selectionBox.visible = false; return; }
    const e = this.localExtent(it);
    const minY = Math.min(e.minY, 0), maxY = Math.max(e.maxY, 0.02);
    this.selectionBox.visible = true;
    this.selectionBox.scale.set(e.maxX - e.minX + 0.01, maxY - minY + 0.01, e.maxZ - e.minZ + 0.01);
    const c = localToWorld(it, [(e.minX + e.maxX) / 2, (e.minZ + e.maxZ) / 2]);
    this.selectionBox.position.set(c[0], effectiveY(it, this.ctx) + (minY + maxY) / 2, c[1]);
    let rot = it.rot;
    const obj = this.items.get(it.id);
    if (obj) rot = obj.root.rotation.y;
    this.selectionBox.rotation.y = rot;
  }

  private updateDimensions() {
    const it = this.getItem(this.selection);
    if (!it || !this.settings.showDimensions || this.rig.isFP) { this.overlays.setDimensions([]); return; }
    const ctx = this.ctx;
    const e = this.localExtent(it);
    const y0 = effectiveY(it, ctx);
    const yMin = y0 + e.minY, yMax = y0 + e.maxY;
    const others = (this.report?.boxes ?? allWorldBoxes(this.plan, ctx)).filter((b) => b.itemId !== it.id && Math.min(b.yMax, yMax) - Math.max(b.yMin, yMin) > 0.01);
    const sides: { from: V2; dir: V2 }[] = [
      { from: [e.maxX, (e.minZ + e.maxZ) / 2], dir: [1, 0] },
      { from: [e.minX, (e.minZ + e.maxZ) / 2], dir: [-1, 0] },
      { from: [(e.minX + e.maxX) / 2, e.maxZ], dir: [0, 1] },
      { from: [(e.minX + e.maxX) / 2, e.minZ], dir: [0, -1] },
    ];
    const lines: { a: V3; b: V3; label: string }[] = [];
    const h = it.type === 'projector' ? yMin : Math.min(0.03, yMin + 0.01);
    for (const s of sides) {
      const o = localToWorld(it, s.from);
      const d = rotY(s.dir, it.rot);
      let best = Infinity;
      for (const seg of this.room.segments) {
        const t = raySegment(o, d, seg.a, seg.b);
        if (t !== null && t < best) best = t;
      }
      for (const b of others) for (let i = 0; i < 4; i++) {
        const t = raySegment(o, d, b.corners[i], b.corners[(i + 1) % 4]);
        if (t !== null && t > 0.0005 && t < best) best = t;
      }
      if (!Number.isFinite(best) || best > 4) continue;
      const p = add(o, mul(d, best));
      lines.push({ a: [o[0], h, o[1]], b: [p[0], h, p[1]], label: `${(best * 100).toFixed(1).replace('.', ',')} cm` });
    }
    this.overlays.setDimensions(lines);
    this.needsRender = true;
  }

  // ---------------------------------------------------------------------------
  // Zeiger-Interaktion
  // ---------------------------------------------------------------------------
  private ndc(e: PointerEvent | MouseEvent) {
    const r = this.viewport.canvas.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  private pickItem(e: PointerEvent | MouseEvent): { id: string; point: THREE.Vector3 } | null {
    this.raycaster.setFromCamera(this.ndc(e), this.rig.camera);
    const hits = this.raycaster.intersectObjects(this.itemsRoot.children, true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      if (o.userData.noPick) continue;
      while (o && !o.userData.itemId) o = o.parent;
      if (o?.userData.itemId) return { id: o.userData.itemId as string, point: h.point };
    }
    return null;
  }

  private pickSurface(e: PointerEvent | MouseEvent): THREE.Vector3 | null {
    this.raycaster.setFromCamera(this.ndc(e), this.rig.camera);
    const targets: THREE.Object3D[] = [...this.itemsRoot.children];
    if (this.roomView) targets.push(this.roomView.group);
    const hits = this.raycaster.intersectObjects(targets, true);
    for (const h of hits) {
      if (h.object.userData.noPick) continue;
      const m = (h.object as THREE.Mesh).material as THREE.Material;
      if (m && (!m.colorWrite || (m.transparent && m.opacity < 0.3))) continue;
      return h.point;
    }
    return null;
  }

  private floorPoint(e: PointerEvent | MouseEvent, y = 0): V2 | null {
    this.raycaster.setFromCamera(this.ndc(e), this.rig.camera);
    const p = new THREE.Vector3();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
    return this.raycaster.ray.intersectPlane(plane, p) ? [p.x, p.z] : null;
  }

  private bindPointer() {
    const el = this.viewport.canvas;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.gizmo.dragging || (this.gizmo as unknown as { axis: string | null }).axis) return;
      const hit = this.tool === 'measure' ? null : this.pickItem(e);
      this.pointerDown = { x: e.clientX, y: e.clientY, hit: hit?.id ?? null };
      if (this.tool === 'select' && hit && !this.rig.isFP) {
        const it = this.getItem(hit.id);
        if (it && !it.locked) {
          const fp = this.floorPoint(e, 0);
          if (fp) {
            this.drag = { id: it.id, offset: [it.x - fp[0], it.z - fp[1]], plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), moved: false };
            if (this.rig.orbit) this.rig.orbit.enabled = false;
          }
        }
        if (this.selection !== hit.id) this.select(hit.id);
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (e.target === el || this.drag) {
        const fp = this.floorPoint(e, 0);
        this.emit('cursor', fp);
      }
      if (this.tool === 'measure' && this.measurePending && e.target === el) {
        let p = this.pickSurface(e);
        if (p) this.drawMeasure(this.constrain(p, e.shiftKey));
      }
      if (!this.drag) return;
      const it = this.getItem(this.drag.id);
      const fp = this.floorPoint(e, 0);
      if (!it || !fp) return;
      if (!this.drag.moved && this.pointerDown && Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y) < 3) return;
      this.drag.moved = true;
      this.beginEdit(); // Schnappschuss VOR der ersten Änderung
      const s = this.snapPosition(it, [fp[0] + this.drag.offset[0], fp[1] + this.drag.offset[1]], it.rot, e.altKey);
      it.x = s.pos[0];
      it.z = s.pos[1];
      it.rot = s.rot;
      this.afterPlanChange(true);
      this.viewport.canvas.style.cursor = 'grabbing';
    });
    window.addEventListener('pointerup', (e) => {
      const pd = this.pointerDown;
      this.pointerDown = null;
      if (this.drag) {
        const moved = this.drag.moved;
        this.drag = null;
        if (this.rig.orbit) this.rig.orbit.enabled = true;
        this.viewport.canvas.style.cursor = this.tool === 'measure' ? 'crosshair' : '';
        if (moved) { this.endEdit(); return; }
      }
      if (!pd || e.target !== el) return;
      const click = Math.hypot(e.clientX - pd.x, e.clientY - pd.y) < 4 && !this.rig.wasLookDrag;
      if (!click) return;
      if (this.tool === 'measure') {
        const p = this.pickSurface(e);
        if (!p) return;
        const v = this.constrain(p, e.shiftKey);
        if (!this.measurePending) this.measurePending = v;
        else {
          this.measurements.push({ a: this.measurePending, b: v });
          this.measurePending = null;
          this.emit('measure', this.measurements.length);
        }
        this.drawMeasure(null);
        return;
      }
      if (this.rig.isFP) {
        const hit = this.pickItem(e);
        this.select(hit?.id ?? null);
        return;
      }
      if (!pd.hit) this.select(null);
    });
    el.addEventListener('dblclick', (e) => {
      const hit = this.pickItem(e);
      if (hit && !this.rig.isFP) this.focusItem(hit.id);
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private constrain(p: THREE.Vector3, axisLock: boolean): V3 {
    const v: V3 = [p.x, p.y, p.z];
    if (!axisLock || !this.measurePending) return v;
    const a = this.measurePending;
    const d = [v[0] - a[0], v[1] - a[1], v[2] - a[2]].map(Math.abs);
    const k = d.indexOf(Math.max(...d));
    return [k === 0 ? v[0] : a[0], k === 1 ? v[1] : a[1], k === 2 ? v[2] : a[2]];
  }

  private drawMeasure(cursor: V3 | null) {
    this.overlays.setMeasurements(this.measurements, this.measurePending, cursor);
    this.needsRender = true;
  }

  focusItem(id: string) {
    const it = this.getItem(id);
    if (!it || !this.rig.orbit) return;
    const e = this.localExtent(it);
    const c = localToWorld(it, [(e.minX + e.maxX) / 2, (e.minZ + e.maxZ) / 2]);
    const y = effectiveY(it, this.ctx) + (e.minY + e.maxY) / 2;
    const target = new THREE.Vector3(c[0], y, c[1]);
    const off = this.rig.camera.position.clone().sub(this.rig.orbit.target);
    const size = Math.max(e.maxX - e.minX, e.maxZ - e.minZ, e.maxY - e.minY);
    if (this.rig.mode === 'perspective') off.setLength(Math.max(1.6, size * 2.2));
    this.rig.orbit.target.copy(target);
    this.rig.camera.position.copy(target).add(off);
    this.rig.orbit.update();
    this.needsRender = true;
  }

  private bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (isTyping(e)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); return; }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); this.duplicate(); return; }
      if (mod) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { if (this.selection) { e.preventDefault(); this.remove(); } return; }
      if (e.key === 'Escape') { if (this.measurePending) { this.measurePending = null; this.drawMeasure(null); } else this.select(null); return; }
      if (this.rig.mode === 'walk' && ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) return;
      const k = e.key.toLowerCase();
      if (k === 'r' && this.selection) { this.rotateSelected(e.shiftKey ? 90 : 15); return; }
      if (k === 'v') this.setTool('select');
      if (k === 'g') this.setTool('move');
      if (k === 'e') this.setTool('rotate');
      if (k === 'm') this.setTool('measure');
      if (k === 'f' && this.selection) this.focusItem(this.selection);
      if (k === 'c' && !e.shiftKey) this.setSettings({ cinema: !this.settings.cinema });
      const views: ViewMode[] = ['perspective', 'top', 'iso', 'walk', 'desk', 'couch', 'bed'];
      if (/^[1-7]$/.test(e.key)) this.setView(views[Number(e.key) - 1]);
      if (this.selection && e.key.startsWith('Arrow') && this.rig.mode !== 'walk') {
        e.preventDefault();
        const step = e.shiftKey ? 0.1 : 0.01;
        const map: Record<string, V2> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        const d = map[e.key];
        if (d) this.nudgeSelected(d[0], d[1]);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Varianten, Import/Export
  // ---------------------------------------------------------------------------
  loadPlan(plan: PlanState, msg?: string) {
    this.mutate(() => { this.plan = normalizePlan(JSON.parse(JSON.stringify(plan))); });
    this.select(null);
    if (msg) this.emit('toast', { text: msg, kind: 'ok' });
  }

  /** Beamer an die Rückwand, größtmögliches Bild ohne Trapezkorrektur */
  maximizeCinema() {
    const r = maximizeCinema(this.plan, this.room, this.settings.userHeight);
    if (!r.ok) { this.emit('toast', { text: r.message, kind: 'error' }); return; }
    this.mutate(() => { this.plan = normalizePlan(r.plan); });
    this.emit('toast', { text: r.message, kind: 'ok' });
  }

  loadPreset(id: string) {
    const p = getPreset(id);
    if (p) this.loadPlan(p.build(), `Variante ${p.letter} geladen`);
  }

  saveVariant(name: string) {
    const v: SavedVariant = { id: uid('var'), name, savedAt: new Date().toISOString(), plan: JSON.parse(JSON.stringify({ ...this.plan, name })) };
    this.variants = [...this.variants, v];
    this.plan.name = name;
    this.plan.origin = v.id;
    storage.saveVariants(this.variants);
    this.persist();
    this.emit('variants', this.variants);
    this.emit('plan', this.plan);
    this.emit('toast', { text: `„${name}“ gespeichert`, kind: 'ok' });
  }

  overwriteVariant(id: string) {
    this.variants = this.variants.map((v) => (v.id === id ? { ...v, savedAt: new Date().toISOString(), plan: JSON.parse(JSON.stringify(this.plan)) } : v));
    storage.saveVariants(this.variants);
    this.emit('variants', this.variants);
    this.emit('toast', { text: 'Variante aktualisiert', kind: 'ok' });
  }

  loadVariant(id: string) {
    const v = this.variants.find((x) => x.id === id);
    if (v) this.loadPlan({ ...v.plan, origin: v.id }, `„${v.name}“ geladen`);
  }

  deleteVariant(id: string) {
    this.variants = this.variants.filter((v) => v.id !== id);
    storage.saveVariants(this.variants);
    this.emit('variants', this.variants);
  }

  exportJSON() {
    const data: ExportFile = { format: EXPORT_FORMAT, version: 1, exportedAt: new Date().toISOString(), room: this.roomConfig, plan: this.plan, variants: this.variants };
    download(`wg-zimmer-${slug(this.plan.name)}.json`, JSON.stringify(data, null, 2));
  }

  importJSON(text: string) {
    try {
      const data = JSON.parse(text);
      if (data.format === EXPORT_FORMAT) {
        const f = data as ExportFile;
        this.mutate(() => {
          if (f.room) { this.roomConfig = mergeRoom(f.room); this.room = resolveRoom(this.roomConfig); this.buildRoomView(); this.emit('room', this.room); }
          this.plan = normalizePlan(f.plan);
        });
        if (f.variants?.length) {
          const ids = new Set(this.variants.map((v) => v.id));
          this.variants = [...this.variants, ...f.variants.filter((v) => !ids.has(v.id))];
          storage.saveVariants(this.variants);
          this.emit('variants', this.variants);
        }
      } else if (Array.isArray(data.items)) {
        this.loadPlan(data as PlanState);
      } else throw new Error('Unbekanntes Format');
      this.select(null);
      this.emit('toast', { text: 'Import erfolgreich', kind: 'ok' });
    } catch (err) {
      this.emit('toast', { text: `Import fehlgeschlagen: ${(err as Error).message}`, kind: 'error' });
    }
  }

  screenshot() {
    const sel = this.selectionBox.visible;
    this.selectionBox.visible = false;
    this.gizmo.getHelper().visible = false;
    const url = this.viewport.screenshot(this.rig.camera);
    this.selectionBox.visible = sel;
    this.gizmo.getHelper().visible = true;
    downloadDataURL(`wg-zimmer-${slug(this.plan.name)}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.png`, url);
    this.emit('toast', { text: 'Screenshot gespeichert', kind: 'ok' });
  }

  // ---------------------------------------------------------------------------
  // Render-Schleife
  // ---------------------------------------------------------------------------
  private resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.viewport.resize();
    this.rig.resize(w, h);
    this.needsRender = true;
  }

  requestRender() {
    this.needsRender = true;
  }

  // --- Präsentation / Showcase-Renderings ---
  /** active: Planer-Schleife pausiert; exterior: Außenwelt erzwingen; lightTime: feste Zeit für Lichtanimationen */
  presentation: { active: boolean; exterior: boolean | null; lightTime: number | null } = { active: false, exterior: null, lightTime: null };
  showcaseInternals() {
    return {
      scene: this.viewport.scene,
      items: this.items,
      roomView: this.roomView,
      helpers: [this.overlays.root, this.grid, this.selectionBox, this.gizmo.getHelper()] as THREE.Object3D[],
    };
  }
  /** Fenster/Türen sofort auf Zielstellung bringen (ohne Animation) */
  snapOpenings() {
    this.applyOpenings(true);
    for (const lv of this.roomView?.leaves ?? []) {
      const e = lv.amount < 0.5 ? 2 * lv.amount * lv.amount : 1 - Math.pow(-2 * lv.amount + 2, 2) / 2;
      lv.pivot.rotation.y = lv.closedRot + lv.leaf.sign * lv.leaf.openAngle * e;
    }
  }
  refreshLights() { this.animateLights(true); }
  /** Möbel nach Parameteränderung (ohne Historie) neu aufbauen */
  rebuildItems() { this.syncItems(); }
  endPresentation() {
    this.presentation = { active: false, exterior: null, lightTime: null };
    for (const h of this.showcaseInternals().helpers) h.visible = true;
    this.selectionBox.visible = false;
    this.attachGizmo();
    this.applySettings();
    this.needsRender = true;
  }

  // --- Zeitraffer (Tageslauf) ---
  private timelapse = false;
  private timelapseEmit = 0;
  get timelapsePlaying() { return this.timelapse; }
  setTimelapse(on: boolean) {
    this.timelapse = on;
    if (!on) storage.saveSettings(this.settings);
    this.emit('time', this.settings.hour);
    this.needsRender = true;
  }

  private loop = () => {
    requestAnimationFrame(this.loop);
    if (this.presentation.active) { this.clock.getDelta(); return; }
    const rawDt = this.clock.getDelta();
    const dt = Math.min(0.05, rawDt);
    let changed = this.rig.update(dt);
    if (this.roomView) {
      for (const lv of this.roomView.leaves) {
        if (Math.abs(lv.amount - lv.target) > 1e-3) {
          lv.amount += Math.sign(lv.target - lv.amount) * Math.min(Math.abs(lv.target - lv.amount), dt * 0.9);
          const e = lv.amount < 0.5 ? 2 * lv.amount * lv.amount : 1 - Math.pow(-2 * lv.amount + 2, 2) / 2;
          lv.pivot.rotation.y = lv.closedRot + lv.leaf.sign * lv.leaf.openAngle * e;
          changed = true;
        }
      }
    }
    if (this.animatedLights) { this.animateLights(); changed = true; }
    if (this.timelapse) {
      const s = this.settings;
      let hour = s.hour + (Math.min(0.5, rawDt) * 24) / Math.max(5, s.timelapseSeconds || 60);
      if (hour >= 24) {
        if (s.timelapseLoop) hour -= 24;
        else { hour = 23.99; this.timelapse = false; storage.saveSettings(this.settings); }
      }
      this.settings = { ...s, hour };
      this.viewport.updateLighting(this.settings, this.room);
      const now = performance.now();
      if (now - this.timelapseEmit > 120 || !this.timelapse) { this.timelapseEmit = now; this.emit('time', hour); }
      changed = true;
    }
    if (changed) this.needsRender = true;
    if (!this.needsRender) return;
    this.needsRender = false;
    this.applyVisibility();
    this.updateSelectionBox();
    this.viewport.render(this.rig.camera);
  };
}

/** Kunstlicht-Gruppen für die Lichtsteuerung */
export function lightCategory(type: string): 'fairy' | 'led' | 'tunnel' | 'chandelier' | 'lamps' | 'desk' {
  if (type === 'deskLamp') return 'desk';
  if (['fairyString', 'balconyDecor', 'loftBed'].includes(type)) return 'fairy';
  if (type === 'ledStrip') return 'led';
  if (['tunnelLights', 'warningLight', 'trafficCone', 'workLight', 'streetBarrier'].includes(type)) return 'tunnel';
  if (type === 'chandelier') return 'chandelier';
  return 'lamps';
}

function disposeTree(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    m.geometry?.dispose();
  });
}

function normRot(r: number) {
  let a = r % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function slug(s: string) {
  return s.toLowerCase().replace(/[äöüß]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }[c] ?? c)).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'plan';
}

export { pointInPolygon };
