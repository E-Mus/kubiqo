import type { FurnitureType, Params, ParamValue, V2, V3 } from '../core/types';
import type { PartBuilder } from './builder';

export type ParamDef =
  | {
      key: string;
      label: string;
      type: 'number';
      /** 'cm': intern Meter, Anzeige in cm. 'deg': intern Grad. '': unitlos */
      unit: 'cm' | 'deg' | 'in' | '' | '%';
      min: number;
      max: number;
      step: number;
      default: number;
      group?: string;
      assumption?: boolean;
      slider?: boolean;
      hint?: string;
      showIf?: (p: Params) => boolean;
    }
  | { key: string; label: string; type: 'select'; options: { value: string; label: string }[]; default: string; group?: string; assumption?: boolean; hint?: string; showIf?: (p: Params) => boolean }
  | { key: string; label: string; type: 'boolean'; default: boolean; group?: string; assumption?: boolean; hint?: string; showIf?: (p: Params) => boolean }
  | { key: string; label: string; type: 'text'; default: string; group?: string; assumption?: boolean; hint?: string; showIf?: (p: Params) => boolean };

/** Achsparalleler Kollisionskörper im lokalen Möbelkoordinatensystem */
export interface Collider {
  min: V3;
  max: V3;
  tag: string;
}

/** Freizuhaltender Bereich (z. B. Schranktür-Schwenkbereich), lokal */
export interface ClearZone {
  label: string;
  polygon: V2[];
  yMin: number;
  yMax: number;
}

export interface Anchor {
  kind: 'viewer' | 'desk' | 'lying';
  label: string;
  /** Augposition lokal */
  eye: V3;
  /** Blickrichtung lokal (Standard) */
  look: V3;
  /** Kollisionskörper des eigenen Möbels, die Sichtstrahlen ignorieren */
  ignoreOwnTags?: string[] | 'all';
}

export interface AccessPoint {
  label: string;
  pos: V2;
  /** benötigte lichte Breite (m), Standard 0,6 */
  need?: number;
}

export type LightGroup = 'lamp' | 'ambient' | 'accent' | 'warning' | 'work';
export type LightPattern = 'steady' | 'blink' | 'flash' | 'pulse' | 'chase' | 'random' | 'twinkle' | 'rainbow' | 'runway';
export interface LightAnim { pattern: LightPattern; speed: number; phase: number }

export interface LightSpec {
  pos: V3;
  color: number;
  intensity: number;
  distance: number;
  /** Lichtgruppe für Lichtkonzepte (Standard: lamp) */
  group?: LightGroup;
  anim?: LightAnim;
  /** Kennung der leuchtenden Teile (Glas, Schirm), die mit dem Licht animiert werden */
  glow?: string;
  /** Muster nicht durch Lichtszenen überschreiben (z. B. Lichttunnel) */
  lock?: boolean;
  /** Nur Glühen, keine echte Punktlichtquelle (spart Leistung) */
  virtual?: boolean;
}

export interface BuildContext {
  ceiling: number;
  ceilingAt?: (point: V2) => number;
  userHeight: number;
}

export interface FurnitureStorage {
  liters: number;
  kind: 'hang' | 'shelf' | 'drawer' | 'closed';
}

export interface PlacementRule {
  zone: 'wall' | 'corner' | 'free' | 'companion';
  backToWall?: boolean;
  wallGap?: number;
  avoid?: ('window' | 'door' | 'doorSwing' | 'radiator')[];
  prefer?: ('nearWindow' | 'farFromDoor' | 'facingDoor' | 'sideToWindow')[];
  companions?: { type: FurnitureType; anchor: 'headLeft' | 'headRight' | 'front' | 'frontCenter' | 'side'; gap: number; optional?: boolean }[];
  frontClearance?: number;
  priority?: number;
}

export interface FurnitureDef {
  type: FurnitureType;
  label: string;
  category: 'Bestand' | 'Wohnen' | 'Stauraum' | 'Heimkino' | 'Deko' | 'Baustelle' | 'Schlafen' | 'Arbeiten' | 'Essen' | 'Küche' | 'Bad' | 'Kinderzimmer';
  description: string;
  defaultName: string;
  params: ParamDef[];
  /** Erzeugt Geometrie (falls builder.three) UND Kollisionskörper */
  build(p: Params, b: PartBuilder, ctx: BuildContext): void;
  anchors?(p: Params, ctx: BuildContext): Anchor[];
  accessPoints?(p: Params): AccessPoint[];
  clearZones?(p: Params): ClearZone[];
  lights?(p: Params, ctx?: BuildContext): LightSpec[];
  /** Automatische Höhe (z. B. Deckenmontage) */
  resolveY?(p: Params, ctx: BuildContext): number | null;
  /** Begehbar (Teppich) – blockiert keine Wege */
  walkable?: boolean;
  /** Standard-Abstand zur Wand beim Einrasten (m) */
  wallGap?: number;
  /** Bevorzugte Ausrichtung bei automatischer Platzierung, Vorderseite ist lokal +z. */
  placement?: PlacementRule;
  /** Möbel, die laut Aufgabe schon vorhanden sind */
  owned?: boolean;
  /** Zusätzliche Änderungen, wenn ein Parameter umgestellt wird (z. B. Automatik aus → aktuelle Anzahl übernehmen) */
  onParamChange?(key: string, value: Params[string], p: Params): Params;
  /** Abgeleitete Werte für das Eigenschaften-Panel, z. B. „5 Fächer à 36 cm“ */
  summary?(p: Params): string[];
  /** Geschätztes nutzbares Innenvolumen trotz vereinfachter Möbeldarstellung. */
  storage?(p: Params): FurnitureStorage;
  /** Schnellwahl-Varianten (Parameter-Sätze) für das Eigenschaften-Panel */
  variants?: { group: string; label: string; description?: string; params: Params; when?: (p: Params) => boolean }[];
}

export function storageLiters(width: number, depth: number, height: number) {
  const liters = Math.max(0, width) * Math.max(0, depth) * Math.max(0, height) * 1000;
  return Number.isFinite(liters) ? liters : 0;
}

export function defaults(def: FurnitureDef): Params {
  const p: Params = {};
  for (const d of def.params) p[d.key] = d.default as ParamValue;
  return p;
}

export function num(p: Params, k: string, fallback = 0): number {
  const v = p[k];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}
export function str(p: Params, k: string, fallback = ''): string {
  const v = p[k];
  return typeof v === 'string' ? v : fallback;
}
export function bool(p: Params, k: string, fallback = false): boolean {
  const v = p[k];
  return typeof v === 'boolean' ? v : fallback;
}
