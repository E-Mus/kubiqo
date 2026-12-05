/**
 * Zustand, Undo/Redo und Persistenz (LocalStorage, JSON).
 */
import type { ItemMetadata, PlanState, Settings } from './types';
import type { RoomConfig } from '../config/room';
import { DEFAULT_ROOM, cloneRoomConfig } from '../config/room';
import { DEFAULT_SETTINGS } from '../config/defaults';
import { withDefaults } from '../furniture/registry';

type Listener<T> = (v: T) => void;

export class Emitter<Events extends Record<string, unknown>> {
  private map = new Map<keyof Events, Set<Listener<never>>>();
  on<K extends keyof Events>(k: K, fn: Listener<Events[K]>) {
    if (!this.map.has(k)) this.map.set(k, new Set());
    this.map.get(k)!.add(fn as Listener<never>);
    return () => this.map.get(k)!.delete(fn as Listener<never>);
  }
  emit<K extends keyof Events>(k: K, v: Events[K]) {
    this.map.get(k)?.forEach((fn) => (fn as Listener<Events[K]>)(v));
  }
}

interface Snapshot { plan: string; room: string }

export class History {
  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];
  constructor(private limit = 120) {}
  push(s: Snapshot) {
    const top = this.undoStack[this.undoStack.length - 1];
    if (top && top.plan === s.plan && top.room === s.room) return;
    this.undoStack.push(s);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack.length = 0;
  }
  undo(current: Snapshot): Snapshot | null {
    const s = this.undoStack.pop();
    if (!s) return null;
    this.redoStack.push(current);
    return s;
  }
  redo(current: Snapshot): Snapshot | null {
    const s = this.redoStack.pop();
    if (!s) return null;
    this.undoStack.push(current);
    return s;
  }
  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
  clear() { this.undoStack = []; this.redoStack = []; }
}

const K = {
  plan: 'wgplanner.current.v3',
  room: 'wgplanner.room.v3',
  settings: 'wgplanner.settings.v1',
  variants: 'wgplanner.variants.v1',
};

function read<T>(key: string): T | null {
  try {
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch (e) {
    console.warn('LocalStorage nicht verfügbar', e);
  }
}

export interface SavedVariant {
  id: string;
  name: string;
  savedAt: string;
  plan: PlanState;
}

export const storage = {
  loadPlan: () => {
    const p = read<PlanState>(K.plan);
    return p ? normalizePlan(p) : null;
  },
  savePlan: (p: PlanState) => write(K.plan, p),
  loadRoom: (): RoomConfig => {
    const r = read<RoomConfig>(K.room);
    return r ? mergeRoom(r) : cloneRoomConfig(DEFAULT_ROOM);
  },
  saveRoom: (r: RoomConfig) => write(K.room, r),
  loadSettings: (): Settings => {
    const saved = read<Partial<Settings>>(K.settings) ?? {};
    return { ...DEFAULT_SETTINGS, ...saved, lightGroups: { ...DEFAULT_SETTINGS.lightGroups, ...(saved.lightGroups ?? {}) } };
  },
  saveSettings: (s: Settings) => write(K.settings, s),
  loadVariants: (): SavedVariant[] => (read<SavedVariant[]>(K.variants) ?? []).map((v) => ({ ...v, plan: normalizePlan(v.plan) })),
  saveVariants: (v: SavedVariant[]) => write(K.variants, v),
};

/** Gespeicherte/importierte Raumdaten mit neuen Standardfeldern auffüllen */
export function mergeRoom(r: Partial<RoomConfig>): RoomConfig {
  if (r.layout === 'custom') return cloneRoomConfig(r as RoomConfig);
  const d = cloneRoomConfig(DEFAULT_ROOM) as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(r)) {
    const dv = d[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && dv && typeof dv === 'object' && !Array.isArray(dv)) d[k] = { ...(dv as object), ...(v as object) };
    else if (v !== undefined) d[k] = v;
  }
  return d as unknown as RoomConfig;
}

export const ITEM_META_LIMITS = { url: 2048, note: 800, price: Number.MAX_SAFE_INTEGER / 100 };

export function normalizeItemMetadata(value: unknown, strict = false): ItemMetadata | undefined {
  if (value === undefined) return;
  const invalid = () => { if (strict) throw new Error('Preis, Produktlink oder Notiz sind ungültig.'); };
  if (!value || typeof value !== 'object' || Array.isArray(value)) { invalid(); return; }
  const { price, url, note } = value as ItemMetadata;
  const meta: ItemMetadata = {};
  if (price !== undefined) {
    if (typeof price === 'number' && Number.isFinite(price) && price >= 0 && price <= ITEM_META_LIMITS.price) {
      meta.price = Math.round(price * 100) / 100;
    } else invalid();
  }
  if (url !== undefined) {
    if (typeof url === 'string' && url.length <= ITEM_META_LIMITS.url) {
      const trimmed = url.trim();
      if (trimmed) {
        const parsed = /^https?:\/\//i.test(trimmed) && URL.canParse(trimmed) ? new URL(trimmed) : undefined;
        if (parsed && !parsed.username && !parsed.password && parsed.href.length <= ITEM_META_LIMITS.url) meta.url = parsed.href;
        else invalid();
      }
    } else invalid();
  }
  if (note !== undefined) {
    if (typeof note === 'string' && note.length <= ITEM_META_LIMITS.note) {
      if (note.trim()) meta.note = note.trim();
    } else invalid();
  }
  return Object.keys(meta).length ? meta : undefined;
}

export function normalizePlan(p: PlanState, strictMetadata = false): PlanState {
  return {
    version: 1,
    name: p.name ?? 'Unbenannt',
    description: p.description,
    origin: p.origin,
    items: (p.items ?? []).map((it) => {
      const meta = normalizeItemMetadata(it.meta, strictMetadata);
      return {
        id: it.id ?? uid(it.type),
        type: it.type,
        name: it.name ?? it.type,
        x: Number(it.x) || 0,
        z: Number(it.z) || 0,
        y: Number(it.y) || 0,
        rot: Number(it.rot) || 0,
        params: withDefaults(it.type, migrateParams(it.type, it.params ?? {})),
        visible: it.visible !== false,
        locked: !!it.locked,
        ...(meta ? { meta } : {}),
        ...(typeof it.groupId === 'string' && it.groupId ? { groupId: it.groupId } : {}),
      };
    }),
  };
}

/** Ältere Parameternamen auf neue abbilden */
function migrateParams(type: string, p: Record<string, unknown>) {
  const q = { ...p };
  if (type === 'loftBed') {
    const copy = (from: string, to: string[]) => { if (from in q) for (const t of to) if (!(t in q)) q[t] = q[from]; };
    copy('boardStyle', ['upperBoardStyle', 'lowerBoardStyle']);
    copy('boardMaterial', ['upperBoardMaterial', 'lowerBoardMaterial']);
    copy('curtainFabric', ['upperCurtainFabric', 'lowerCurtainFabric']);
    copy('curtainClosed', ['upperCurtainClosed', 'lowerCurtainClosed']);
  }
  return q as PlanState['items'][number]['params'];
}

let uidCounter = 0;
export function uid(prefix = 'id') {
  uidCounter++;
  return `${prefix}-${Date.now().toString(36)}-${uidCounter.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

export const EXPORT_FORMAT = 'wg-zimmer-planner';

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: 1;
  exportedAt: string;
  projectName?: string;
  room: RoomConfig;
  plan: PlanState;
  variants?: SavedVariant[];
  settings?: Settings;
}

export function download(filename: string, data: string | Blob, mime = 'application/json') {
  const blob = typeof data === 'string' ? new Blob([data], { type: mime }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadDataURL(filename: string, dataUrl: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
