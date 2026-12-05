/**
 * Planner: verbindet Zustand, Szene, Analyse und Interaktion.
 */
import * as THREE from 'three';
import { nextFrame } from '../ui/Loader';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { FurnitureType, ItemState, Params, PlanState, Settings, ToolMode, V2, V3, ViewMode } from '../core/types';
import { add, dot, mul, norm, raySegment, rotFacing, rotY, sub } from '../core/math2d';
import { cloneRoomConfig, hasEditableContour, resolveRoom, type ResolvedRoom, type RoomConfig, type Segment } from '../config/room';
import { Emitter, History, mergeRoom, download, downloadDataURL, normalizePlan, uid, EXPORT_FORMAT, type ExportFile, type SavedVariant } from '../core/store';
import { createExampleProject, createProjectRoom, getProjectSetup, newProjectSettings, projectSummaries, validateProjectSetup, type ProjectRecord, type ProjectSetup, type ProjectWorkspace } from '../core/projects';
import { apartmentWorkspace, parseProjectBackup, restoreProjectBackup, serializeProjectBackup } from '../core/projectBackup';
import type { openWorkspaceStorage, WorkspaceStorage, WorkspaceStorageStatus } from '../core/workspaceStorage';
import { alignOffsets, copyObjects, distributeOffsets, namedCopy, type EditAxis, type EditEdge, type ItemFootprint } from '../core/editing';
import { findFreeSpot, placeItem } from '../layouts/placement';
import { buildStarterPlan } from '../layouts/starters';
import { buildItem, collidersFor, getDef, itemBuildContext, withDefaults } from '../furniture/registry';
import type { BuildContext } from '../furniture/types';
import { analyzePlan, aimRotation, buildCtx, screenRect, type Report } from '../analysis/analysis';
import { allWorldBoxes, effectiveY, itemWorldBoxes, leafFreeFraction, localToWorld, localToWorld3 } from '../collision/collision';
import { pointInPolygon } from '../core/math2d';
import { MaterialLibrary } from '../render/materials';
import { Viewport } from '../render/Viewport';
import { buildRoom, positionLeaf, type LeafView, type RoomView } from '../room/RoomBuilder';
import { CameraRig, isTyping } from './CameraRig';
import { Overlays } from './Overlays';
import { maximizeCinema } from '../analysis/cinemaAssist';
import { animateFx, collectFx, fxAnimated, type ItemFx, type LightGate, type LightScene } from './LightFx';

export interface PlannerEvents extends Record<string, unknown> {
  plan: PlanState;
  project: string;
  selection: string | null;
  settings: Settings;
  room: ResolvedRoom;
  analysis: Report;
  view: ViewMode;
  tool: ToolMode;
  history: { canUndo: boolean; canRedo: boolean };
  clipboard: boolean;
  variants: SavedVariant[];
  storage: WorkspaceStorageStatus;
  toast: { text: string; kind?: 'info' | 'error' | 'ok' };
  cursor: V2 | null;
  measure: number;
  /** Uhrzeit während des Zeitraffers (ohne komplettes Settings-Ereignis) */
  time: number;
}

interface ItemObject {
  root: THREE.Group;
  inner: THREE.Group;
  type: FurnitureType;
  key: string;
  fx: ItemFx;
}

export type GapSide = 'left' | 'right' | 'front' | 'back';

interface SelectionGap {
  side: GapSide;
  from: V2;
  direction: V2;
  metres: number;
  height: number;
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
  private selectedIds: string[] = [];
  get selection() { return this.selectedIds.at(-1) ?? null; }
  get selectionIds(): readonly string[] { return this.selectedIds; }
  tool: ToolMode = 'select';
  report: Report | null = null;
  variants: SavedVariant[];
  readonly showProjectWelcome: boolean;
  private workspace: ProjectWorkspace;
  private readonly workspaceStore: WorkspaceStorage;
  measurements: { a: V3; b: V3 }[] = [];
  private measurePending: V3 | null = null;
  private history = new History();
  private projectHistories = new Map<string, History>();
  private roomView: RoomView | null = null;
  private items = new Map<string, ItemObject>();
  private itemsRoot = new THREE.Group();
  private gizmo: TransformControls;
  private selectionBox = new THREE.Group();
  private selectionOutline: THREE.LineSegments;
  private objectClipboard: { projectId: string; items: ItemState[] } | null = null;
  private grid: THREE.Group;
  private raycaster = new THREE.Raycaster();
  private editSnapshot: { plan: string; room: string } | null = null;
  private drag: { id: string; offset: V2; moved: boolean } | null = null;
  private pointerDown: { pointerId: number; x: number; y: number; hit: string | null } | null = null;
  private marquee: HTMLDivElement | null = null;
  private pointerMove: PointerEvent | null = null;
  private transformActive = false;
  private analysisTimer = 0;
  private needsRender = true;
  private frame = 0;
  private frameTime: number | null = null;
  private cameraChangedAt = -Infinity;
  private qualityPending = false;
  private qualityTimer = 0;
  private startedAt = performance.now();
  private lastLightFrame = -Infinity;
  private persistTimer = 0;
  private pendingEdit = false;
  private restoringBackup = false;

  constructor(private container: HTMLElement, opened: Awaited<ReturnType<typeof openWorkspaceStorage>>) {
    super();
    this.viewport = new Viewport(container);
    const { workspace, welcome, store } = opened;
    this.workspace = workspace;
    this.workspaceStore = store;
    this.showProjectWelcome = welcome;
    const project = workspace.projects.find((p) => p.id === workspace.activeId)!;
    this.settings = project.settings;
    this.roomConfig = project.room;
    this.room = resolveRoom(this.roomConfig);
    this.variants = project.variants;
    this.plan = project.plan;
    const checkpoint = () => {
      if (this.persistTimer) this.flushProject();
      this.workspaceStore.preservePending();
    };
    window.addEventListener('pagehide', checkpoint);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') checkpoint();
    });
    let problem: WorkspaceStorageStatus['problem'];
    store.on('status', (status) => {
      this.emit('storage', status);
      if (status.problem && status.problem !== problem) {
        this.emit('toast', { text: status.problem === 'conflict'
          ? 'Ein anderer Tab hat Projekte gespeichert. Sichere deinen Arbeitsstand vor dem Neuladen.'
          : 'Der Browserspeicher konnte nicht schreiben. Sichere deine Projekte als JSON.', kind: 'error' });
      }
      problem = status.problem;
    });

    const scene = this.viewport.scene;
    this.itemsRoot.name = 'Möbel';
    scene.add(this.itemsRoot, this.overlays.root);

    this.rig = new CameraRig(this.viewport.canvas, () => this.room);
    this.rig.onChange = () => {
      this.cameraChangedAt = performance.now();
      this.requestRender();
    };
    this.rig.eyeHeight = this.settings.userHeight * 0.935;

    this.gizmo = new TransformControls(this.rig.camera, this.viewport.canvas);
    this.gizmo.setSize(0.8);
    this.gizmo.addEventListener('dragging-changed', (e) => {
      const dragging = (e as unknown as { value: boolean }).value;
      if (this.rig.orbit) this.rig.orbit.enabled = !dragging;
      if (dragging) this.beginEdit(); else this.endEdit();
    });
    this.gizmo.addEventListener('objectChange', () => this.onGizmoChange());
    this.gizmo.addEventListener('change', () => this.requestRender());
    const helper = this.gizmo.getHelper();
    helper.traverse((o) => { o.userData.noPick = true; o.userData.noAO = true; });
    scene.add(helper);
    this.rig.blockLook = () => this.gizmo.dragging || this.tool === 'measure';

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    this.selectionOutline = new THREE.LineSegments(new THREE.EdgesGeometry(unitBox), new THREE.LineBasicMaterial({ color: 0x0a84ff, depthTest: false, transparent: true, opacity: 0.9 }));
    unitBox.dispose();
    this.selectionOutline.renderOrder = 10;
    this.selectionOutline.userData.noPick = true;
    this.selectionOutline.userData.noAO = true;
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
    this.rig.setMode(this.canEditContour ? 'top' : 'perspective');
    this.updateGizmoCamera();
    this.bindPointer();
    this.bindKeys();
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(container);
    this.resize();
    this.analyzeNow();
    this.requestRender();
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
    this.replaceSelection(this.selectedIds.filter((id) => this.getItem(id)));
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
    if (this.transformActive) {
      this.transformActive = false;
      this.overlays.setTransformPreview(false);
      this.syncItems();
      this.applyOpenings();
      this.emit('plan', this.plan);
    }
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
    this.emit('plan', this.plan);
    if (live) this.analyzeSoon(70);
    else this.analyzeNow();
    this.requestRender();
  }

  private persist() {
    this.pendingEdit = true;
    clearTimeout(this.persistTimer);
    this.persistTimer = window.setTimeout(() => this.flushProject(), 150);
  }

  private flushProject(edited = false) {
    clearTimeout(this.persistTimer);
    this.persistTimer = 0;
    if (this.restoringBackup) return;
    const p = this.activeProject;
    Object.assign(p, { plan: this.plan, room: this.roomConfig, variants: this.variants, settings: this.settings });
    const purpose = edited || this.pendingEdit ? 'change' : 'checkpoint';
    this.pendingEdit = false;
    void this.workspaceStore.save(this.workspace, purpose);
  }

  storageStatus() { return this.workspaceStore.status(); }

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
  // Projekte
  // ---------------------------------------------------------------------------
  private get activeProject() {
    return this.workspace.projects.find((project) => project.id === this.workspace.activeId)!;
  }

  get canEditContour() { return hasEditableContour(this.roomConfig); }
  get projectName() { return this.activeProject.name; }

  private workspaceSnapshot() {
    const projects = this.workspace.projects.map((p) => p.id === this.workspace.activeId
      ? { ...p, room: this.roomConfig, plan: this.plan, settings: this.settings, variants: this.variants }
      : p);
    return { ...this.workspace, projects };
  }

  listProjects() {
    return projectSummaries(this.workspaceSnapshot());
  }

  listApartments() {
    return (this.workspace.apartments ?? []).map(({ id, name, roomIds }) => ({ id, name, roomIds: [...roomIds] }));
  }

  createApartment(name: string) {
    name = name.trim();
    if (!name || name.length > 80) return 'Gib der Wohnung einen Namen mit höchstens 80 Zeichen.';
    (this.workspace.apartments ??= []).push({ id: uid('wohnung'), name, roomIds: [] });
    this.apartmentsChanged();
  }

  renameApartment(id: string, name: string) {
    name = name.trim();
    if (!name || name.length > 80) return 'Gib der Wohnung einen Namen mit höchstens 80 Zeichen.';
    const apartment = this.workspace.apartments?.find((entry) => entry.id === id);
    if (!apartment) return 'Diese Wohnung gibt es nicht mehr.';
    if (apartment.name === name) return;
    apartment.name = name;
    this.apartmentsChanged();
  }

  dissolveApartment(id: string) {
    this.workspace.apartments = this.workspace.apartments?.filter((entry) => entry.id !== id);
    this.apartmentsChanged();
  }

  assignRoomToApartment(projectId: string, apartmentId?: string) {
    if (!this.workspace.projects.some((project) => project.id === projectId)) return 'Dieses Projekt gibt es nicht mehr.';
    const apartments = this.workspace.apartments ?? [];
    const target = apartments.find((entry) => entry.id === apartmentId);
    if (apartmentId && !target) return 'Diese Wohnung gibt es nicht mehr.';
    const previous = apartments.find((entry) => entry.roomIds.includes(projectId));
    if (previous === target) return;
    if (previous) previous.roomIds = previous.roomIds.filter((id) => id !== projectId);
    target?.roomIds.push(projectId);
    this.apartmentsChanged();
  }

  private apartmentsChanged() {
    this.flushProject(true);
    this.emit('project', this.workspace.activeId);
  }

  getProjectRoom(id: string) {
    const p = this.workspace.projects.find((project) => project.id === id);
    if (p) return getProjectSetup(p.name, p.id === this.workspace.activeId ? this.roomConfig : p.room);
  }

  createProject(setup: ProjectSetup, apartmentId?: string) {
    if (apartmentId && !this.workspace.apartments?.some((apartment) => apartment.id === apartmentId)) {
      return 'Diese Wohnung gibt es nicht mehr.';
    }
    const room = createProjectRoom(setup);
    const settings = newProjectSettings();
    const { plan, skipped } = buildStarterPlan(setup, resolveRoom(room), settings);
    this.addProject({ id: uid('project'), name: setup.name.trim(), room, plan, settings, variants: [] }, apartmentId);
    if (skipped.length) this.emit('toast', { text: `Kein freier Platz für ${skipped.join(', ')}` });
  }

  /** Beispielprojekt als neues Projekt hinzufügen und öffnen */
  addExampleProject(exampleId: string) {
    this.flushProject();
    const project = createExampleProject(exampleId);
    if (!project) return 'Dieses Beispielprojekt gibt es nicht.';
    this.addProject(project);
  }

  /** Projekt mit Varianten endgültig löschen. Das letzte Projekt bleibt erhalten. */
  deleteProject(id: string) {
    const index = this.workspace.projects.findIndex((p) => p.id === id);
    if (index < 0) return 'Dieses Projekt gibt es nicht mehr.';
    if (this.workspace.projects.length === 1) return 'Das letzte Projekt kann nicht gelöscht werden. Lege vorher ein anderes an.';
    const name = this.workspace.projects[index].name;
    if (id === this.workspace.activeId) {
      const next = this.workspace.projects[index + 1] ?? this.workspace.projects[index - 1];
      this.openProject(next.id);
    }
    this.workspace.projects = this.workspace.projects.filter((p) => p.id !== id);
    const apartment = this.workspace.apartments?.find((entry) => entry.roomIds.includes(id));
    if (apartment) apartment.roomIds = apartment.roomIds.filter((roomId) => roomId !== id);
    this.projectHistories.delete(id);
    this.flushProject(true);
    this.emit('project', this.workspace.activeId);
    this.emit('toast', { text: `„${name}“ gelöscht`, kind: 'ok' });
  }

  duplicateProject(id: string, name: string) {
    this.flushProject();
    const project = this.workspace.projects.find((p) => p.id === id);
    const apartmentId = this.workspace.apartments?.find((entry) => entry.roomIds.includes(id))?.id;
    if (project) this.addProject({ ...structuredClone(project), id: uid('project'), name: name.trim() }, apartmentId);
  }

  renameProject(id: string, name: string) {
    const project = this.workspace.projects.find((p) => p.id === id);
    if (!project || !name.trim()) return;
    project.name = name.trim();
    this.flushProject(true);
    this.emit('project', this.workspace.activeId);
  }

  editProjectRoom(id: string, setup: ProjectSetup) {
    const project = this.workspace.projects.find((p) => p.id === id);
    if (!project || !hasEditableContour(id === this.workspace.activeId ? this.roomConfig : project.room)) return;
    const room = createProjectRoom({ ...setup, name: project.name }, id === this.workspace.activeId ? this.roomConfig : project.room);
    const [constructionIssue] = resolveRoom(room).constructionErrors;
    if (constructionIssue) return constructionIssue;
    if (id === this.workspace.activeId) this.setRoomConfig(room);
    else project.room = room;
    this.flushProject(true);
    this.emit('project', this.workspace.activeId);
  }

  private addProject(project: ProjectRecord, apartmentId?: string) {
    this.workspace.projects.push(project);
    this.workspace.apartments?.find((entry) => entry.id === apartmentId)?.roomIds.push(project.id);
    this.pendingEdit = true;
    this.openProject(project.id);
  }

  openProject(id: string) {
    if (id === this.workspace.activeId) return;
    const next = this.workspace.projects.find((p) => p.id === id);
    if (!next) return;
    this.finishInteraction();
    this.flushProject();
    this.activateProject(next);
    this.flushProject();
    this.emit('project', id);
  }

  private activateProject(next: ProjectRecord, workspace = this.workspace) {
    this.projectHistories.set(this.workspace.activeId, this.history);
    this.history = this.projectHistories.get(next.id) ?? new History();
    this.workspace = workspace;
    this.workspace.activeId = next.id;
    this.timelapse = false;
    this.measurePending = null;
    this.measurements = [];
    this.drawMeasure(null);
    this.select(null);
    this.roomConfig = next.room;
    this.room = resolveRoom(next.room);
    this.plan = next.plan;
    this.variants = next.variants;
    this.settings = next.settings;
    this.mats.setWhite(this.settings.visualMode === 'white');
    this.buildRoomView();
    this.syncItems(true);
    this.applySettings();
    if (this.canEditContour) this.setView('top');
    else {
      this.rig.setMode('perspective', { eye: [4.6, 5.4, 8.9] });
      this.setView('perspective');
    }
    this.setTool('select');
    this.emit('room', this.room);
    this.emit('settings', this.settings);
    this.emit('variants', this.variants);
    this.emit('plan', this.plan);
    this.emitHistory();
    this.analyzeNow();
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
    this.viewport.updateLighting(this.settings, this.room);
    this.applyOpenings(true);
    this.buildGrid();
    this.requestRender();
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
    for (const line of this.grid.children as THREE.LineSegments[]) {
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    }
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
    const screenCenter = screen ? screenRect(screen, ctx).center : null;
    const lightsOn = this.lightsOn();
    for (const it of this.plan.items) {
      seen.add(it.id);
      const localContext = itemBuildContext(it, ctx);
      const key = it.type + JSON.stringify(it.params) + localContext.ceiling + ctx.userHeight + (lightsOn ? 'L' : '');
      let obj = this.items.get(it.id);
      if (!obj || obj.key !== key || force) {
        if (obj) this.disposeItem(obj);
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
          for (const l of def.lights(it.params, localContext)) {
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
          for (const l of def.lights(it.params, localContext)) fx.lights.push({ light: new THREE.PointLight(0, 0), spec: l });
        }
        obj = { root, inner: built.group, type: it.type, key, fx };
        this.items.set(it.id, obj);
        this.itemsRoot.add(root);
      }
      obj.root.name = it.name;
      obj.root.visible = it.visible;
      this.syncItemPosition(it, obj, ctx, screenCenter);
    }
    for (const [id, obj] of this.items) {
      if (seen.has(id)) continue;
      this.disposeItem(obj);
      this.items.delete(id);
    }
    this.updateLightOrder();
    this.animateLights(true);
    if (this.selection && this.gizmo.object && !this.items.get(this.selection)) this.gizmo.detach();
    this.attachGizmo();
    this.updateSelectionBox();
    this.viewport.invalidateShadows();
    this.requestRender();
  }

  private syncItemPosition(it: ItemState, obj: ItemObject, ctx: BuildContext, screenCenter: V3 | null) {
    obj.root.position.set(it.x, effectiveY(it, ctx), it.z);
    obj.root.rotation.y = it.type === 'projector' && it.params.autoAim && screenCenter ? aimRotation(it, screenCenter) : it.rot;
  }

  private disposeItem(obj: ItemObject) {
    this.itemsRoot.remove(obj.root);
    obj.inner.traverse((child) => {
      const mesh = child as THREE.InstancedMesh;
      if (mesh.isInstancedMesh) mesh.dispose();
      mesh.geometry?.dispose();
    });
    const materials = new Set([...obj.fx.glows.values()].flat());
    for (const mat of materials) mat.dispose();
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
  private animatedLights: { fx: ItemFx; gate: LightGate }[] = [];

  private animateLights(force = false) {
    const s = this.settings;
    const scene = this.effectiveScene();
    const on = this.lightsOn();
    const t = this.presentation.lightTime ?? (performance.now() - this.startedAt) / 1000;
    if (!force) {
      for (const { fx, gate } of this.animatedLights) animateFx(fx, t, scene, true, this.warningCount, gate);
      return;
    }
    this.animatedLights = [];
    const lg: Settings['lightGroups'] = Object.assign({ fairy: true, led: true, tunnel: true, chandelier: true, lamps: true, desk: true }, s.lightGroups);
    for (const { root, type, fx } of this.items.values()) {
      if (!fx.lights.length && !fx.fairies.length && !fx.glows.size) continue;
      const cat = lightCategory(type);
      const gate: LightGate = {
        light: (spec) => (scene === 'cinema' && type === 'chandelier' ? false : lg[spec.glow === 'fairy' ? 'fairy' : spec.glow === 'under' ? 'led' : cat]),
        fairy: scene === 'cinema' && type === 'chandelier' ? false : lg[type === 'chandelier' ? 'chandelier' : 'fairy'],
      };
      animateFx(fx, t, scene, on, this.warningCount, gate);
      if (on && root.visible && fxAnimated(fx, scene, gate)) this.animatedLights.push({ fx, gate });
    }
  }

  private nextName(base: string) {
    return namedCopy(base, new Set(this.plan.items.map(({ name }) => name)));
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
    let free = at;
    if (!free && this.canEditContour) {
      const placement = placeItem(it, this.plan, this.room, this.ctx);
      if (placement) {
        free = [placement.x, placement.z];
        it.rot = placement.rot;
      }
    } else if (!free) {
      free = findFreeSpot(it, this.plan, this.room, this.ctx);
    }
    if (!free && this.canEditContour) {
      this.emit('toast', { text: `Kein freier Platz für ${def.label}`, kind: 'error' });
      return null;
    }
    const b = this.room.bounds;
    const spot = free ?? [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2];
    it.x = spot[0];
    it.z = spot[1];
    this.mutate(() => { this.plan.items.push(it); });
    this.select(it.id);
    this.emit('toast', { text: `${def.label} hinzugefügt` });
    return it.id;
  }

  private selectedItems() {
    return this.selectedIds.flatMap((id) => {
      const item = this.getItem(id);
      return item ? [item] : [];
    });
  }

  private copyIntoPlan(items: readonly ItemState[], offset: V2) {
    if (!items.length) return;
    const copies = copyObjects(items, this.plan.items, offset, uid);
    this.mutate(() => { this.plan.items.push(...copies); });
    this.replaceSelection(copies.map(({ id }) => id));
  }

  duplicate(id?: string | null) {
    const item = id ? this.getItem(id) : null;
    const items = id === undefined ? this.selectedItems() : item ? [item] : [];
    this.copyIntoPlan(items.map((source) => ({ ...source, name: source.name.replace(/ \d+$/, '') })), [0.25, 0.25]);
  }

  copySelection() {
    const items = this.selectedItems();
    if (!items.length) return false;
    this.objectClipboard = { projectId: this.activeProject.id, items: structuredClone(items) };
    this.emit('clipboard', true);
    this.emit('toast', { text: items.length === 1 ? 'Objekt kopiert' : `${items.length} Objekte kopiert`, kind: 'ok' });
    return true;
  }

  get canPasteObjects() { return this.objectClipboard !== null; }

  pasteObjects() {
    const clipboard = this.objectClipboard;
    if (!clipboard) return false;
    const { items, projectId } = clipboard;
    const offset: V2 = [0.25, 0.25];
    if (projectId !== this.activeProject.id) {
      const { minX, minZ, maxX, maxZ } = this.room.bounds;
      const center = this.selectionCenter(items);
      offset[0] = (minX + maxX) / 2 - center[0];
      offset[1] = (minZ + maxZ) / 2 - center[1];
    }
    this.copyIntoPlan(items, offset);
    this.emit('toast', { text: items.length === 1 ? 'Objekt eingefügt' : `${items.length} Objekte eingefügt`, kind: 'ok' });
    return true;
  }

  remove(id?: string | null) {
    const individual = id ? this.getItem(id) : null;
    const items = id === undefined ? this.selectedItems() : individual ? [individual] : [];
    if (!items.length) return;
    const locked = items.find((item) => item.locked);
    if (locked) { this.emit('toast', { text: `${locked.name} ist gesperrt`, kind: 'error' }); return; }
    const ids = new Set(items.map((item) => item.id));
    this.mutate(() => { this.plan.items = this.plan.items.filter((item) => !ids.has(item.id)); });
    this.replaceSelection(this.selectedIds.filter((id) => !ids.has(id)));
    this.emit('toast', { text: items.length === 1 ? `${items[0].name} entfernt` : `${items.length} Objekte entfernt` });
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
    const items = this.selectedItems();
    if (!items.length || items.some((item) => item.locked)) return;
    const pivot = this.selectionCenter(items);
    const radians = (deltaDeg * Math.PI) / 180;
    this.mutate(() => {
      for (const item of items) {
        [item.x, item.z] = add(pivot, rotY(sub([item.x, item.z], pivot), radians));
        item.rot = normRot(item.rot + radians);
      }
    });
  }

  nudgeSelected(dx: number, dz: number) {
    const items = this.selectedItems();
    if (!items.length || items.some((item) => item.locked)) return;
    this.mutate(() => {
      for (const item of items) { item.x += dx; item.z += dz; }
    });
  }

  private selectionCenter(items: readonly ItemState[]): V2 {
    return mul(items.reduce<V2>((sum, item) => add(sum, [item.x, item.z]), [0, 0]), 1 / items.length);
  }

  private groupMembers(id: string) {
    const item = this.getItem(id);
    if (!item) return [];
    return item.groupId ? this.plan.items.filter((candidate) => candidate.groupId === item.groupId).map(({ id }) => id) : [id];
  }

  select(id: string | null, toggle = false) {
    if (!id) { if (!toggle) this.replaceSelection([]); return; }
    const group = this.groupMembers(id);
    if (!group.length) return;
    if (toggle && group.every((member) => this.selectedIds.includes(member))) {
      this.replaceSelection(this.selectedIds.filter((selected) => !group.includes(selected)));
    } else {
      this.replaceSelection([...(toggle ? this.selectedIds : []), ...group.filter((member) => member !== id), id]);
    }
  }

  private replaceSelection(ids: readonly string[]) {
    const selected = [...new Set(ids)];
    if (this.selectedIds.length === selected.length && this.selectedIds.every((id, i) => id === selected[i])) return;
    this.selectedIds = selected;
    this.attachGizmo();
    this.updateSelectionBox();
    this.updateDimensions();
    this.emit('selection', this.selection);
    this.requestRender();
  }

  groupSelected() {
    const items = this.selectedItems();
    const previous = items[0]?.groupId;
    if (items.length < 2 || (previous && items.every((item) => item.groupId === previous))) return;
    const groupId = uid('group');
    this.mutate(() => { for (const item of items) item.groupId = groupId; });
  }

  ungroupSelected() {
    const items = this.selectedItems().filter((item) => item.groupId);
    if (items.length) this.mutate(() => { for (const item of items) delete item.groupId; });
  }

  private arrangementUnits(items: readonly ItemState[]) {
    const units = new Map<string, ItemState[]>();
    for (const item of items) {
      const key = item.groupId ? `group:${item.groupId}` : `item:${item.id}`;
      const unit = units.get(key);
      if (unit) unit.push(item);
      else units.set(key, [item]);
    }
    return units;
  }

  get arrangementCount() { return this.arrangementUnits(this.selectedItems()).size; }

  arrangeSelected(axis: EditAxis, operation: EditEdge | 'distribute') {
    const items = this.selectedItems();
    if (items.length < 2 || items.some((item) => item.locked)) return;
    const units = this.arrangementUnits(items);
    if (units.size < (operation === 'distribute' ? 3 : 2)) return;
    const footprints = [...units].map(([id, members]) => {
      const bounds = members.map((item) => this.projectedFootprint(item));
      return {
        id,
        minX: Math.min(...bounds.map((bound) => bound.minX)), maxX: Math.max(...bounds.map((bound) => bound.maxX)),
        minZ: Math.min(...bounds.map((bound) => bound.minZ)), maxZ: Math.max(...bounds.map((bound) => bound.maxZ)),
      };
    });
    const offsets = operation === 'distribute' ? distributeOffsets(footprints, axis) : alignOffsets(footprints, axis, operation);
    if (!offsets) {
      this.emit('toast', { text: 'Zwischen den äußeren Objekten ist zu wenig Platz für gleiche Abstände.', kind: 'info' });
      return;
    }
    if ([...offsets.values()].every((offset) => Math.abs(offset) < 1e-8)) return;
    this.mutate(() => {
      for (const [id, members] of units) for (const item of members) item[axis] += offsets.get(id) ?? 0;
    });
  }

  private attachGizmo() {
    const it = this.getItem(this.selection);
    const obj = it ? this.items.get(it.id) : undefined;
    if (this.selectedIds.length !== 1 || !obj || !it || it.locked || this.rig.isFP || (this.tool !== 'move' && this.tool !== 'rotate')) {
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
    this.moveItem(it, pos, rot);
  }

  private moveItem(it: ItemState, pos: V2, rotation: number) {
    this.previewMove([{ item: it, pos, rotation }]);
  }

  private previewMove(moves: { item: ItemState; pos: V2; rotation: number }[]) {
    this.beginEdit();
    for (const { item, pos, rotation } of moves) {
      [item.x, item.z] = pos;
      item.rot = normRot(rotation);
    }
    const ctx = this.ctx;
    const screen = this.plan.items.find((i) => i.type === 'screen' && i.visible);
    const screenCenter = screen ? screenRect(screen, ctx).center : null;
    for (const { item } of moves) {
      const object = this.items.get(item.id);
      if (object) this.syncItemPosition(item, object, ctx, screenCenter);
    }
    if (moves.some(({ item }) => item.id === screen?.id)) {
      for (const projector of this.plan.items) {
        const projectorObj = this.items.get(projector.id);
        if (projector.type === 'projector' && projector.params.autoAim && projectorObj) {
          this.syncItemPosition(projector, projectorObj, ctx, screenCenter);
        }
      }
    }
    if (!this.transformActive) {
      this.transformActive = true;
      this.overlays.setTransformPreview(true);
    }
    this.updateSelectionBox();
    this.updateDimensions();
    this.viewport.invalidateShadows();
    this.requestRender();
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

  private projectedFootprint(item: ItemState): ItemFootprint {
    const e = this.localExtent(item);
    const corners: V2[] = [[e.minX, e.minZ], [e.maxX, e.minZ], [e.maxX, e.maxZ], [e.minX, e.maxZ]];
    const rot = this.items.get(item.id)?.root.rotation.y ?? item.rot;
    const positions = corners.map((corner) => add([item.x, item.z], rotY(corner, rot)));
    const x = positions.map(([x]) => x), z = positions.map(([, z]) => z);
    return { id: item.id, minX: Math.min(...x), maxX: Math.max(...x), minZ: Math.min(...z), maxZ: Math.max(...z) };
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
  /** Möbeltypen, von denen aus die Augenpunkt-Ansichten möglich sind */
  static readonly VIEW_TYPES: Record<'desk' | 'couch' | 'bed', string[]> = {
    desk: ['desk', 'writingDesk'],
    couch: ['couch', 'sofaElement', 'armchair', 'diningChair', 'officeChair', 'hammock'],
    bed: ['loftBed', 'bed'],
  };
  private viewIndex: Partial<Record<ViewMode, number>> = {};

  /** Sichtbare Möbel mit Augenpunkt für die Ansicht, in Typ-Reihenfolge */
  viewCandidates(mode: 'desk' | 'couch' | 'bed') {
    const ctx = this.ctx;
    return Planner.VIEW_TYPES[mode].flatMap((type) => this.plan.items.filter((i) =>
      i.type === type && i.visible && (getDef(i.type).anchors?.(i.params, ctx) ?? []).length > 0));
  }

  /** Ist die Ansicht mit dem aktuellen Plan sinnvoll? */
  viewAvailable(mode: ViewMode) {
    if (mode === 'desk' || mode === 'couch' || mode === 'bed') return this.viewCandidates(mode).length > 0;
    return true;
  }

  setView(mode: ViewMode) {
    const ctx = this.ctx;
    let opts: Parameters<CameraRig['setMode']>[1] = {};
    const scr = this.plan.items.find((i) => i.type === 'screen' && i.visible);
    const screenCenter = scr ? screenRect(scr, ctx).center : null;
    if (mode === 'desk' || mode === 'couch' || mode === 'bed') {
      const list = this.viewCandidates(mode);
      if (!list.length) { this.emit('toast', { text: `Kein ${mode === 'desk' ? 'Schreibtisch' : mode === 'couch' ? 'Sitzmöbel' : 'Bett'} im Plan`, kind: 'error' }); return; }
      // Erneutes Wählen derselben Ansicht springt zum nächsten passenden Möbel
      const idx = this.rig.mode === mode ? ((this.viewIndex[mode] ?? 0) + 1) % list.length : 0;
      this.viewIndex[mode] = idx;
      const it = list[idx];
      if (list.length > 1) this.emit('toast', { text: `Blick von ${it.name} (${idx + 1}/${list.length}) · erneut wählen für den nächsten Platz` });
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
    const previous = this.settings;
    const lightsWereOn = this.lightsOn();
    const userH = patch.userHeight !== undefined && patch.userHeight !== this.settings.userHeight;
    const visualChanged = patch.visualMode !== undefined && patch.visualMode !== this.settings.visualMode;
    this.settings = { ...this.settings, ...patch };
    this.persist();
    if (visualChanged) {
      // gleiche Geometrie, nur andere Materialien: Raum und Möbel neu aufbauen, Zustand bleibt
      this.mats.setWhite(this.settings.visualMode === 'white');
      this.buildRoomView();
      this.syncItems(true);
    }
    if (!visualChanged && (lightsWereOn !== this.lightsOn() || userH)) this.syncItems();
    else if (!visualChanged && (previous.cinema !== this.settings.cinema || previous.lightScene !== this.settings.lightScene || previous.lightGroups !== this.settings.lightGroups)) this.animateLights(true);
    this.applySettings();
    if (userH || patch.rightHanded !== undefined) this.analyzeNow();
    else if (this.report && overlaySettings.some((key) => previous[key] !== this.settings[key])) this.overlays.update(this.report, this.settings, this.room, this.plan, new Map());
    this.updateDimensions();
    this.emit('settings', this.settings);
    this.requestRender();
  }

  private applySettings() {
    const s = this.settings;
    this.grid.visible = s.gridVisible;
    this.viewport.setAO(s.ambientOcclusion);
    this.viewport.updateLighting(s, this.room, this.presentation.active);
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
        boxes ??= allWorldBoxes(this.plan, this.ctx, this.room);
        target = leafFreeFraction(l, boxes);
      }
      lv.target = target;
    }
    // Kastenfenster/-tür: der äußere Flügel öffnet nach innen und kommt nur so weit wie der innere vor ihm
    for (const lv of this.roomView.leaves) {
      if (lv.leaf.layer !== 'outer') continue;
      const inner = this.roomView.leaves.find((o) => o.leaf.layer === 'inner' && o.leaf.openingId === lv.leaf.openingId && o.leaf.part === lv.leaf.part && Math.abs(o.leaf.hinge[0] - lv.leaf.hinge[0]) + Math.abs(o.leaf.hinge[1] - lv.leaf.hinge[1]) < 0.6 && Math.sign(o.leaf.sign) === Math.sign(lv.leaf.sign));
      const outward = lv.leaf.openingId === 'window' ? this.roomConfig.window.outerOpensOutward : this.roomConfig.balconyDoor.outerOpensOutward;
      if (inner && !outward) {
        lv.target = Math.min(lv.target, inner.target);
      }
    }
    if (immediate) {
      for (const lv of this.roomView.leaves) {
        lv.amount = lv.target;
        placeLeaf(lv);
      }
      this.viewport.invalidateShadows();
    }
    this.requestRender();
  }

  /** Wände/Decke abhängig von Kamera ein-/ausblenden */
  private applyVisibility() {
    if (this.presentation.active) return;
    this.applyVisibilityFor(this.rig.camera, this.rig.isFP, this.rig.mode === 'top');
  }

  /** Sichtbarkeit von Wänden/Decke/Außenwelt für eine beliebige Kamera (auch Präsentations-Renderings) */
  applyVisibilityFor(cam: THREE.Camera, fp: boolean, top: boolean, cutaway = false) {
    if (!this.roomView) return;
    const s = this.settings;
    const cp = cam.position;
    let shadowsChanged = false;
    for (const w of this.roomView.walls) {
      let mode: 'solid' | 'ghost' | 'hidden' = 'solid';
      const outside = dot(sub([cp.x, cp.z], w.segment.a), w.segment.normal) < -0.05;
      if (!fp && !top && outside) mode = cutaway || s.wallMode === 'auto' ? 'hidden' : s.wallMode === 'ghost' ? 'ghost' : 'solid';
      if (s.hiddenWalls.includes(w.index)) mode = 'hidden';
      if (w.mode !== mode) {
        shadowsChanged = true;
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
    const ceilVisible = !cutaway && (s.ceiling === 'show' || (s.ceiling === 'auto' && (fp || cp.y < this.room.height - 0.05)));
    const cm = this.roomView.ceiling.material as THREE.Material;
    if (cm.colorWrite !== ceilVisible) { cm.colorWrite = ceilVisible; cm.depthWrite = ceilVisible; cm.needsUpdate = true; }
    this.roomView.ceiling.userData.noAO = !ceilVisible;
    this.roomView.ceiling.userData.noPick = !ceilVisible;
    const exterior = this.presentation.exterior ?? fp;
    if (this.roomView.ground.visible !== exterior || (this.roomView.exterior && this.roomView.exterior.visible !== exterior)) shadowsChanged = true;
    this.roomView.ground.visible = exterior;
    if (this.roomView.exterior) this.roomView.exterior.visible = exterior;
    if (shadowsChanged) this.viewport.invalidateShadows();
    if (this.presentation.active) return;
    const clipping = this.viewport.renderer.clippingPlanes;
    if (top && s.sectionEnabled) {
      if (!clipping.length || clipping[0].constant !== s.sectionHeight) {
        this.viewport.renderer.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), s.sectionHeight)];
      }
    } else if (clipping.length) this.viewport.renderer.clippingPlanes = [];
  }

  private updateProjectorLight() {
    const pl = this.viewport.projectorLight;
    const pr = this.report?.projection;
    if (!this.settings.cinema || !pr?.lens || !pr.actual) { pl.intensity = 0; pl.castShadow = false; return; }
    pl.position.set(...pr.lens);
    pl.target.position.set(...pr.actual.center);
    const d = Math.hypot(pr.actual.center[0] - pr.lens[0], pr.actual.center[1] - pr.lens[1], pr.actual.center[2] - pr.lens[2]);
    pl.angle = Math.atan(pr.actual.w / 2 / d) * 1.05;
    pl.penumbra = 0.7;
    pl.distance = d + 2.5;
    pl.intensity = 1.6;
    pl.castShadow = this.settings.shadows;
    pl.color.set(0xf2f4ff);
    this.viewport.invalidateShadows();
  }

  // ---------------------------------------------------------------------------
  // Analyse
  // ---------------------------------------------------------------------------
  analyzeSoon(ms = 60) {
    clearTimeout(this.analysisTimer);
    this.analysisTimer = window.setTimeout(() => this.analyzeNow(), ms);
  }

  analyzeNow() {
    clearTimeout(this.analysisTimer);
    this.report = analyzePlan(this.plan, this.room, { userHeight: this.settings.userHeight, rightHanded: this.settings.rightHanded });
    this.overlays.update(this.report, this.settings, this.room, this.plan, new Map());
    this.updateDimensions();
    this.updateProjectorLight();
    this.emit('analysis', this.report);
    this.requestRender();
  }

  // ---------------------------------------------------------------------------
  // Auswahl-Box und Bemaßung
  // ---------------------------------------------------------------------------
  private updateSelectionBox() {
    const selected = this.selectedItems().filter((item) => item.visible);
    this.selectionBox.visible = selected.length > 0;
    while (this.selectionBox.children.length < selected.length) this.selectionBox.add(this.selectionOutline.clone());
    while (this.selectionBox.children.length > selected.length) this.selectionBox.children.at(-1)!.removeFromParent();
    for (const [index, item] of selected.entries()) {
      const outline = this.selectionBox.children[index];
      const e = this.localExtent(item);
      const minY = Math.min(e.minY, 0), maxY = Math.max(e.maxY, 0.02);
      const rot = this.items.get(item.id)?.root.rotation.y ?? item.rot;
      const center = add([item.x, item.z], rotY([(e.minX + e.maxX) / 2, (e.minZ + e.maxZ) / 2], rot));
      outline.scale.set(e.maxX - e.minX + 0.01, maxY - minY + 0.01, e.maxZ - e.minZ + 0.01);
      outline.position.set(center[0], effectiveY(item, this.ctx) + (minY + maxY) / 2, center[1]);
      outline.rotation.y = rot;
    }
  }

  selectionDistances(): SelectionGap[] {
    const it = this.getItem(this.selection);
    if (!it || !it.visible || this.selectedIds.length !== 1) return [];
    const ctx = this.ctx;
    const e = this.localExtent(it);
    const y0 = effectiveY(it, ctx);
    const yMin = y0 + e.minY, yMax = y0 + e.maxY;
    const others = (this.report?.boxes ?? allWorldBoxes(this.plan, ctx, this.room)).filter((b) => b.itemId !== it.id && Math.min(b.yMax, yMax) - Math.max(b.yMin, yMin) > 0.01);
    const sides: { side: GapSide; from: V2; dir: V2 }[] = [
      { side: 'left', from: [e.minX, (e.minZ + e.maxZ) / 2], dir: [-1, 0] },
      { side: 'right', from: [e.maxX, (e.minZ + e.maxZ) / 2], dir: [1, 0] },
      { side: 'front', from: [(e.minX + e.maxX) / 2, e.maxZ], dir: [0, 1] },
      { side: 'back', from: [(e.minX + e.maxX) / 2, e.minZ], dir: [0, -1] },
    ];
    const gaps: SelectionGap[] = [];
    const rotation = this.items.get(it.id)?.root.rotation.y ?? it.rot;
    const height = it.type === 'projector' ? yMin : Math.min(0.03, yMin + 0.01);
    for (const s of sides) {
      const o = add([it.x, it.z], rotY(s.from, rotation));
      const d = rotY(s.dir, rotation);
      let best = Infinity;
      for (const seg of this.room.segments) {
        const t = raySegment(o, d, seg.a, seg.b);
        if (t !== null && t < best) best = t;
      }
      for (const b of others) {
        if (pointInPolygon(o, b.corners)) best = 0;
        for (let i = 0; i < b.corners.length; i++) {
          const t = raySegment(o, d, b.corners[i], b.corners[(i + 1) % b.corners.length]);
          if (t !== null && t >= 0 && t < best) best = t;
        }
      }
      if (Number.isFinite(best)) gaps.push({ side: s.side, from: o, direction: d, metres: best, height });
    }
    return gaps;
  }

  setSelectionDistance(side: GapSide, metres: number) {
    const it = this.getItem(this.selection);
    if (!it || it.locked || !Number.isFinite(metres) || metres < 0) return;
    const gap = this.selectionDistances().find((candidate) => candidate.side === side);
    if (!gap || Math.abs(gap.metres - metres) < 1e-8) return;
    const position = add([it.x, it.z], mul(gap.direction, gap.metres - metres));
    this.updateItem(it.id, { x: position[0], z: position[1] });
  }

  private updateDimensions() {
    const gaps = !this.rig.isFP && (this.settings.showDimensions || this.transformActive) ? this.selectionDistances() : [];
    const lines = gaps.filter(({ metres }) => metres > 0.005 && metres <= 4).map(({ from, direction, metres, height }) => {
      const p = add(from, mul(direction, metres));
      return {
        a: [from[0], height, from[1]] as V3, b: [p[0], height, p[1]] as V3,
        label: `${(metres * 100).toFixed(1).replace('.', ',')} cm`,
      };
    });
    this.overlays.setDimensions(lines);
    this.requestRender();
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
    const hits = this.raycaster.intersectObjects(this.itemsRoot.children.filter((item) => item.visible), true);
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
    const targets = this.itemsRoot.children.filter((item) => item.visible);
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

  private updateMarquee(event: PointerEvent) {
    const frame = this.marquee, start = this.pointerDown;
    if (!frame || !start) return;
    const rect = this.viewport.canvas.getBoundingClientRect();
    const x = Math.max(rect.left, Math.min(rect.right, event.clientX));
    const y = Math.max(rect.top, Math.min(rect.bottom, event.clientY));
    frame.style.left = `${Math.min(start.x, x) - rect.left}px`;
    frame.style.top = `${Math.min(start.y, y) - rect.top}px`;
    frame.style.width = `${Math.abs(x - start.x)}px`;
    frame.style.height = `${Math.abs(y - start.y)}px`;
  }

  private selectFrame(start: { x: number; y: number }, event: PointerEvent) {
    const rect = this.viewport.canvas.getBoundingClientRect();
    const left = Math.min(start.x, event.clientX), right = Math.max(start.x, event.clientX);
    const top = Math.min(start.y, event.clientY), bottom = Math.max(start.y, event.clientY);
    const selected = new Set(this.selectedIds);
    const camera = this.rig.camera;
    camera.updateMatrixWorld();
    for (const item of this.plan.items.filter(({ visible }) => visible)) {
      const e = this.localExtent(item);
      const rot = this.items.get(item.id)?.root.rotation.y ?? item.rot;
      const y0 = effectiveY(item, this.ctx);
      const points: V2[] = [];
      for (const x of [e.minX, e.maxX]) for (const z of [e.minZ, e.maxZ]) {
        const [worldX, worldZ] = add([item.x, item.z], rotY([x, z], rot));
        for (const y of [e.minY, e.maxY]) {
          const p = new THREE.Vector3(worldX, y0 + y, worldZ).project(camera);
          if (p.z >= -1 && p.z <= 1) points.push([rect.left + (p.x + 1) * rect.width / 2, rect.top + (1 - p.y) * rect.height / 2]);
        }
      }
      if (!points.length) continue;
      const x = points.map(([x]) => x), y = points.map(([, y]) => y);
      if (Math.max(...x) >= left && Math.min(...x) <= right && Math.max(...y) >= top && Math.min(...y) <= bottom) {
        for (const id of this.groupMembers(item.id)) selected.add(id);
      }
    }
    this.replaceSelection([...selected]);
  }

  private bindPointer() {
    const el = this.viewport.canvas;
    el.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0 || this.gizmo.dragging || this.gizmo.axis) return;
      const hit = this.tool === 'measure' ? null : this.pickItem(e);
      if (e.shiftKey && this.tool === 'select' && !this.rig.isFP) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (hit) this.select(hit.id, true);
        else {
          this.pointerDown = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, hit: null };
          this.marquee = document.createElement('div');
          this.marquee.className = 'selection-marquee';
          this.marquee.setAttribute('aria-hidden', 'true');
          this.container.append(this.marquee);
          this.updateMarquee(e);
        }
        return;
      }
      this.pointerDown = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, hit: hit?.id ?? null };
      if (this.tool === 'select' && hit && !this.rig.isFP) {
        if (!this.selectedIds.includes(hit.id)) this.select(hit.id);
        const it = this.getItem(hit.id);
        if (it && !this.selectedItems().some((item) => item.locked)) {
          const fp = this.floorPoint(e, 0);
          if (fp) {
            this.drag = { id: it.id, offset: [it.x - fp[0], it.z - fp[1]], moved: false };
            if (this.rig.orbit) this.rig.orbit.enabled = false;
          }
        }
      }
    }, { capture: true });
    window.addEventListener('pointermove', (e) => {
      if (!e.isPrimary || (e.target !== el && !this.drag && !this.marquee)) return;
      this.pointerMove = e;
      this.scheduleFrame();
    });
    const release = (e: PointerEvent) => {
      const pd = this.pointerDown;
      if (!pd || pd.pointerId !== e.pointerId) return;
      this.flushPointerMove();
      if (this.marquee) {
        if (e.type !== 'pointercancel' && Math.hypot(e.clientX - pd.x, e.clientY - pd.y) >= 4) this.selectFrame(pd, e);
        this.finishInteraction();
        return;
      }
      this.pointerDown = null;
      if (this.drag) {
        const moved = this.drag.moved;
        this.finishInteraction();
        if (moved) return;
      }
      if (e.type === 'pointercancel' || e.target !== el) return;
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
      this.select(pd.hit);
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', () => this.finishInteraction());
    el.addEventListener('dblclick', (e) => {
      const hit = this.pickItem(e);
      if (hit && !this.rig.isFP) this.focusItem(hit.id);
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private flushPointerMove() {
    const event = this.pointerMove;
    this.pointerMove = null;
    if (!event) return;
    if (this.marquee && this.pointerDown?.pointerId === event.pointerId) {
      this.updateMarquee(event);
      return;
    }
    const overCanvas = event.target === this.viewport.canvas;
    const fp = this.floorPoint(event);
    this.emit('cursor', fp);
    if (this.tool === 'measure' && this.measurePending && overCanvas) {
      const p = this.pickSurface(event);
      if (p) this.drawMeasure(this.constrain(p, event.shiftKey));
    }
    const drag = this.drag;
    const down = this.pointerDown;
    if (!drag || !down || !fp || event.pointerId !== down.pointerId) return;
    const it = this.getItem(drag.id);
    const selected = this.selectedItems();
    if (!it || !this.selectedIds.includes(drag.id) || selected.some((item) => item.locked)) return;
    if (!drag.moved && Math.hypot(event.clientX - down.x, event.clientY - down.y) < 3) return;
    drag.moved = true;
    const snap = this.snapPosition(it, [fp[0] + drag.offset[0], fp[1] + drag.offset[1]], it.rot, event.altKey);
    if (it.x !== snap.pos[0] || it.z !== snap.pos[1] || it.rot !== snap.rot) {
      const anchor: V2 = [it.x, it.z];
      const turn = snap.rot - it.rot;
      this.previewMove(selected.map((item) => ({
        item, pos: add(snap.pos, rotY(sub([item.x, item.z], anchor), turn)), rotation: item.rot + turn,
      })));
    }
    this.viewport.canvas.style.cursor = 'grabbing';
  }

  finishInteraction() {
    this.flushPointerMove();
    this.pointerDown = null;
    this.drag = null;
    this.marquee?.remove();
    this.marquee = null;
    if (this.gizmo.dragging) this.gizmo.pointerUp(null);
    if (this.rig.orbit) this.rig.orbit.enabled = true;
    this.viewport.canvas.style.cursor = this.tool === 'measure' ? 'crosshair' : '';
    this.endEdit();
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
    this.requestRender();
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
    this.requestRender();
  }

  private bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (this.restoringBackup || isTyping(e)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); return; }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); this.duplicate(); return; }
      if (mod && e.key.toLowerCase() === 'c' && this.copySelection()) { e.preventDefault(); return; }
      if (mod && e.key.toLowerCase() === 'v' && this.pasteObjects()) { e.preventDefault(); return; }
      if (mod) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { if (this.selection) { e.preventDefault(); this.remove(); } return; }
      if (e.key === 'Escape') {
        if (this.marquee) this.finishInteraction();
        else if (this.measurePending) { this.measurePending = null; this.drawMeasure(null); }
        else this.select(null);
        return;
      }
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

  saveVariant(name: string, proposal?: PlanState) {
    const v: SavedVariant = {
      id: uid('var'), name, savedAt: new Date().toISOString(),
      plan: JSON.parse(JSON.stringify({ ...(proposal ?? this.plan), name })),
    };
    this.variants = [...this.variants, v];
    if (!proposal) {
      this.plan.name = name;
      this.plan.origin = v.id;
    }
    this.persist();
    this.emit('variants', this.variants);
    if (!proposal) this.emit('plan', this.plan);
    this.emit('toast', { text: `„${name}“ gespeichert`, kind: 'ok' });
    return v.id;
  }

  overwriteVariant(id: string) {
    this.variants = this.variants.map((v) => (v.id === id ? { ...v, savedAt: new Date().toISOString(), plan: JSON.parse(JSON.stringify(this.plan)) } : v));
    this.persist();
    this.emit('variants', this.variants);
    this.emit('toast', { text: 'Variante aktualisiert', kind: 'ok' });
  }

  loadVariant(id: string) {
    const v = this.variants.find((x) => x.id === id);
    if (v) this.loadPlan({ ...v.plan, origin: v.id }, `„${v.name}“ geladen`);
  }

  deleteVariant(id: string) {
    const name = this.variants.find((v) => v.id === id)?.name;
    this.variants = this.variants.filter((v) => v.id !== id);
    if (this.plan.origin === id) this.plan.origin = undefined;
    this.persist();
    this.emit('variants', this.variants);
    if (name) this.emit('toast', { text: `„${name}“ gelöscht`, kind: 'ok' });
  }

  projectExport(): ExportFile {
    return {
      format: EXPORT_FORMAT, version: 1, exportedAt: new Date().toISOString(), projectName: this.activeProject.name,
      room: this.roomConfig, plan: this.plan, variants: this.variants, settings: this.settings,
    };
  }

  exportJSON() {
    download(`raumplaner-${slug(this.activeProject.name)}.json`, JSON.stringify(this.projectExport(), null, 2));
  }

  async exportGlb() {
    const name = this.activeProject.name;
    const scene = new THREE.Scene();
    scene.name = name;
    if (this.roomView) {
      // Vollständige Innenhülle, ohne Hilfsobjekte, Gelände oder Nachbarbebauung.
      const { floor, ceiling, walls, balcony, fixtures } = this.roomView;
      for (const object of [floor, ceiling, fixtures, ...(balcony ? [balcony] : []), ...walls.map((wall) => wall.group)]) {
        const copy = object.clone(true);
        copy.visible = true;
        scene.add(copy);
      }
    }
    scene.add(this.itemsRoot.clone(true));
    const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
    const data = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: true, maxTextureSize: 2048 });
    if (!(data instanceof ArrayBuffer)) throw new Error('Das 3D-Modell konnte nicht als GLB erzeugt werden.');
    download(`raumplaner-${slug(name)}.glb`, new Blob([data], { type: 'model/gltf-binary' }));
  }

  exportBackup() {
    this.finishInteraction();
    const date = new Date().toISOString().slice(0, 10);
    const snapshot = this.workspaceSnapshot();
    download(`raumplaner-sicherung-${date}.json`, serializeProjectBackup(snapshot));
    clearTimeout(this.persistTimer);
    this.persistTimer = 0;
    this.pendingEdit = false;
    void this.workspaceStore.save(snapshot, 'backup');
  }

  exportApartment(id: string) {
    this.finishInteraction();
    const snapshot = apartmentWorkspace(this.workspaceSnapshot(), id);
    if (!snapshot) return 'Füge der Wohnung zum Exportieren einen Raum hinzu.';
    download(`raumplaner-wohnung-${slug(snapshot.apartments![0].name)}.json`, serializeProjectBackup(snapshot));
  }

  async importBackup(text: string): Promise<string | void> {
    if (this.restoringBackup) return 'Eine Sicherung wird bereits eingelesen.';
    let backup: ReturnType<typeof parseProjectBackup>;
    try {
      backup = parseProjectBackup(text);
    } catch (error) {
      return error instanceof Error ? error.message : 'Die Sicherung konnte nicht gelesen werden.';
    }

    this.finishInteraction();
    this.flushProject();
    this.restoringBackup = true;
    try {
      const { workspace, restoredCount } = restoreProjectBackup(this.workspaceSnapshot(), backup);
      const next = workspace.projects.find((project) => project.id === workspace.activeId)!;
      if (!await this.workspaceStore.save(workspace, 'change', false)) {
        return 'Die Sicherung konnte nicht im Browserspeicher abgelegt werden.';
      }
      this.activateProject(next, workspace);
      this.emit('project', next.id);
      this.emit('toast', { text: restoredCount === 1 ? '1 Projekt wiederhergestellt' : `${restoredCount} Projekte wiederhergestellt`, kind: 'ok' });
    } finally {
      this.restoringBackup = false;
    }
  }

  importJSON(text: string) {
    try {
      const data = JSON.parse(text);
      if (data?.format === EXPORT_FORMAT && data.version === 1) {
        const f = data as ExportFile;
        if (!Array.isArray(f.plan?.items)) throw new Error('Der Möbelliste fehlen Daten.');
        const room = f.room ? mergeRoom(f.room) : cloneRoomConfig(this.roomConfig);
        const name = (typeof f.projectName === 'string' && f.projectName.trim()) || f.plan.name || room.name || 'Importiertes Projekt';
        const setup = getProjectSetup(name.slice(0, 80), room);
        if (setup) {
          const issues = validateProjectSetup(setup);
          if (issues.length) throw new Error(issues[0]);
        }
        const [constructionIssue] = resolveRoom(room).constructionErrors;
        if (constructionIssue) throw new Error(constructionIssue);
        const defaults = newProjectSettings();
        const settings = { ...defaults, ...f.settings, lightGroups: { ...defaults.lightGroups, ...f.settings?.lightGroups } };
        this.addProject({
          id: uid('project'), name: name.slice(0, 80), room, plan: normalizePlan(f.plan, true), settings,
          variants: (f.variants ?? []).map((v) => ({ ...v, plan: normalizePlan(v.plan, true) })),
        });
      } else if (Array.isArray(data?.items)) {
        this.loadPlan(normalizePlan(data as PlanState, true));
      } else throw new Error('Unbekanntes Format');
      this.select(null);
      this.emit('toast', { text: 'Import erfolgreich', kind: 'ok' });
    } catch (err) {
      this.emit('toast', { text: `Import fehlgeschlagen: ${(err as Error).message}`, kind: 'error' });
    }
  }

  screenshot() {
    const sel = this.selectionBox.visible;
    const helper = this.gizmo.getHelper();
    const gizmoVisible = helper.visible;
    this.selectionBox.visible = false;
    helper.visible = false;
    try {
      const url = this.viewport.screenshot(this.rig.camera);
      downloadDataURL(`raumplaner-${slug(this.activeProject.name)}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.png`, url);
      this.emit('toast', { text: 'Screenshot gespeichert', kind: 'ok' });
    } finally {
      this.selectionBox.visible = sel;
      helper.visible = gizmoVisible;
      this.requestRender();
    }
  }

  // ---------------------------------------------------------------------------
  // Render-Schleife
  // ---------------------------------------------------------------------------
  private resize() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.viewport.resize();
    this.rig.resize(w, h);
    this.requestRender();
  }

  requestRender() {
    this.needsRender = true;
    this.scheduleFrame();
  }

  /** Für den Ladebildschirm: Shader kompilieren, Schatten neu berechnen und das erste Bild zeichnen */
  async prepareView() {
    const { renderer, scene } = this.viewport;
    try {
      await renderer.compileAsync(scene, this.rig.camera);
    } catch (error) {
      console.warn('Shader konnten nicht vorab kompiliert werden', error);
    }
    this.viewport.invalidateShadows();
    this.requestRender();
    await nextFrame();
    await nextFrame();
  }

  private scheduleFrame() {
    if (!this.frame && !this.presentation.active) this.frame = requestAnimationFrame(this.loop);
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
  }
  refreshLights() { this.animateLights(true); }
  /** Möbel nach Parameteränderung (ohne Historie) neu aufbauen */
  rebuildItems() { this.syncItems(); }
  endPresentation() {
    this.presentation = { active: false, exterior: null, lightTime: null };
    for (const h of this.showcaseInternals().helpers) h.visible = true;
    this.updateSelectionBox();
    this.attachGizmo();
    this.viewport.updateLighting(this.settings, this.room, true);
    this.applySettings();
    this.requestRender();
  }

  // --- Zeitraffer (Tageslauf) ---
  private timelapse = false;
  private timelapseEmit = 0;
  private timelapseStepAt: number | null = null;
  get timelapsePlaying() { return this.timelapse; }
  setTimelapse(on: boolean) {
    this.timelapse = on;
    this.timelapseStepAt = null;
    if (!on) this.persist();
    this.emit('time', this.settings.hour);
    this.requestRender();
  }

  private loop = (now: number) => {
    if (this.presentation.active) {
      this.frame = 0;
      this.frameTime = null;
      return;
    }
    const dt = this.frameTime === null ? 1 / 60 : Math.min(0.05, (now - this.frameTime) / 1000);
    this.frameTime = now;
    this.flushPointerMove();
    const cameraMoving = this.rig.update(dt);
    let openingsMoving = false;
    for (const lv of this.roomView?.leaves ?? []) {
      const delta = lv.target - lv.amount;
      if (Math.abs(delta) > 1e-3) {
        lv.amount += Math.sign(delta) * Math.min(Math.abs(delta), dt * 0.9);
        placeLeaf(lv);
        openingsMoving = true;
      }
    }
    if (openingsMoving) this.viewport.invalidateShadows();
    const lightsAnimating = this.animatedLights.length > 0;
    const updateLights = lightsAnimating && now - this.lastLightFrame >= 1000 / 30;
    if (updateLights) {
      this.lastLightFrame = now;
      this.animateLights();
    }
    const advanceTime = this.timelapse && (this.timelapseStepAt === null || now - this.timelapseStepAt >= 1000 / 30);
    if (advanceTime) {
      const elapsed = this.timelapseStepAt === null ? dt : Math.min(0.5, (now - this.timelapseStepAt) / 1000);
      this.timelapseStepAt = now;
      const s = this.settings;
      let hour = s.hour + (elapsed * 24) / Math.max(5, s.timelapseSeconds || 60);
      if (hour >= 24) {
        if (s.timelapseLoop) hour -= 24;
        else { hour = 23.99; this.timelapse = false; }
      }
      this.settings = { ...s, hour };
      this.viewport.updateLighting(this.settings, this.room);
      if (!this.timelapse) this.persist();
      if (now - this.timelapseEmit > 120 || !this.timelapse) { this.timelapseEmit = now; this.emit('time', hour); }
    }
    const settleIn = this.cameraChangedAt + 100 - now;
    const interactive = cameraMoving || settleIn > 0 || this.transformActive || openingsMoving || lightsAnimating || this.timelapse;
    if (this.needsRender || cameraMoving || openingsMoving || updateLights || advanceTime || (this.qualityPending && !interactive)) {
      this.needsRender = false;
      this.qualityPending = interactive;
      this.applyVisibility();
      this.viewport.render(this.rig.camera, interactive);
    }
    this.frame = 0;
    if (cameraMoving || openingsMoving || lightsAnimating || this.timelapse || this.pointerMove) this.scheduleFrame();
    else {
      this.frameTime = null;
      if (settleIn > 0 && this.qualityPending && !this.transformActive) {
        clearTimeout(this.qualityTimer);
        this.qualityTimer = window.setTimeout(() => this.scheduleFrame(), settleIn);
      }
    }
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

const overlaySettings = ['showCollisions', 'showSwingZones', 'showHeatmap', 'showPaths', 'showBeam', 'showSightlines', 'cinema'] as const;

function placeLeaf(lv: LeafView) {
  const amount = lv.amount;
  const eased = amount < 0.5 ? 2 * amount * amount : 1 - Math.pow(-2 * amount + 2, 2) / 2;
  positionLeaf(lv, eased);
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
