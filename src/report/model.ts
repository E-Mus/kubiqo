import { analyzePlan, buildCtx, SEVERITY_ORDER, type AnalysisOptions } from '../analysis/analysis';
import { freeArea, type ClearanceGrid, type TargetResult } from '../analysis/clearance';
import { localToWorld, type WorldBox } from '../collision/collision';
import { PASSAGE } from '../config/defaults';
import type { ResolvedRoom } from '../config/room';
import { normalizeItemMetadata } from '../core/store';
import type { ItemMetadata, ItemState, PlanState, Severity, V2, Warning } from '../core/types';
import { screenGeometry } from '../furniture/defs/misc';
import { collidersFor, getDef } from '../furniture/registry';
import { num, type BuildContext, type FurnitureStorage } from '../furniture/types';
import { buildDaylightStudy, type DaylightStudy, type DaylightTiming } from './daylight';
import { compareFurniture } from './comparison';

export type ReportSettings = AnalysisOptions & DaylightTiming;

export interface ReportVariantInput {
  id: string;
  name: string;
  plan: PlanState;
}

export interface ReportMetric {
  id: string;
  label: string;
  value: string;
  severity?: Severity;
  sort?: number;
}

/** Modellmaße und Grundrisskoordinaten in Metern. */
export interface ReportItem {
  number: number;
  id: string;
  name: string;
  typeLabel: string;
  width?: number;
  depth?: number;
  height?: number;
  position: V2;
  footprints: V2[][];
  walkable: boolean;
  appearance?: string[];
  meta?: ItemMetadata;
  storage?: FurnitureStorage;
}

export interface ReportVariant {
  id: string;
  name: string;
  description?: string;
  items: ReportItem[];
  warnings: Warning[];
  metrics: ReportMetric[];
  targets: TargetResult[];
  blockedOpeningLabels: string[];
  errorCount: number;
  warningCount: number;
  freeArea: number;
  minPassage?: number;
  storageLiters: number;
  priceTotal?: number;
  pricedItemCount: number;
  clearance: ClearanceGrid;
  boxes: WorldBox[];
  daylight: DaylightStudy;
}

export interface ReportModel {
  projectName: string;
  date: Date;
  room: ResolvedRoom;
  variants: ReportVariant[];
  author?: string;
  baseVariant?: { name: string; changes: { name: string; items: ReturnType<typeof compareFurniture> }[] };
}

function rectangle(width: number, depth: number): V2[] {
  return [[-width / 2, -depth / 2], [width / 2, -depth / 2], [width / 2, depth / 2], [-width / 2, depth / 2]];
}

function rugOutline(item: ItemState): Pick<ReportItem, 'width' | 'depth' | 'footprints'> {
  const width = num(item.params, 'width');
  const circular = item.params.shape === 'round';
  const depth = circular ? width : num(item.params, 'depth');
  const outline = circular ? Array.from({ length: 32 }, (_, index): V2 => {
    const angle = index * Math.PI / 16;
    return [Math.cos(angle) * width / 2, Math.sin(angle) * width / 2];
  }) : rectangle(width, depth);
  return { width, depth, footprints: [outline.map((point) => localToWorld(item, point))] };
}

function modelItem(item: ItemState, index: number, ctx: BuildContext, boxes: readonly WorldBox[]): ReportItem {
  const definition = getDef(item.type);
  const footprints = [...new Map(boxes.map((box) => [JSON.stringify(box.corners), box.corners])).values()];
  const appearance = [...new Set(definition.params.flatMap((param) => {
    if ((param.group !== 'Material' && param.group !== 'Ausführung') || param.type !== 'select' ||
        (param.showIf && !param.showIf(item.params))) return [];
    const option = param.options.find(({ value }) => value !== 'same' && value === (item.params[param.key] ?? param.default));
    return option ? [option.label] : [];
  }))];
  const storage = definition.storage?.(item.params);
  const entry: ReportItem = {
    number: index + 1,
    id: item.id,
    name: item.name,
    typeLabel: definition.label,
    position: [item.x, item.z],
    footprints,
    walkable: definition.walkable === true,
    appearance: appearance.length ? appearance : undefined,
    meta: normalizeItemMetadata(item.meta),
    storage: storage && storage.liters > 0 ? storage : undefined,
  };
  if (item.type === 'rug') return { ...entry, ...rugOutline(item) };

  const colliders = collidersFor(item, ctx);
  if (!colliders.length && item.type === 'screen') {
    const { w: width, h: height, depth } = screenGeometry(item.params);
    return { ...entry, width, height, depth, footprints: [rectangle(width, depth).map((point) => localToWorld(item, point))] };
  }
  if (!colliders.length) return entry;
  const size = ([0, 1, 2] as const).map((axis) => (
    Math.max(...colliders.map((collider) => collider.max[axis])) - Math.min(...colliders.map((collider) => collider.min[axis]))
  ));
  const [width, height, depth] = size;
  return { ...entry, width, depth, height };
}

function modelVariant(source: ReportVariantInput, room: ResolvedRoom, settings: ReportSettings, date: Date): ReportVariant {
  const { id, name, plan } = source;
  const analysis = analyzePlan(plan, room, settings);
  const ctx = buildCtx(room, settings.userHeight);
  const boxesByItem = new Map<string, WorldBox[]>();
  for (const box of analysis.boxes) {
    const boxes = boxesByItem.get(box.itemId);
    if (boxes) boxes.push(box);
    else boxesByItem.set(box.itemId, [box]);
  }
  const items = plan.items.filter((item) => item.visible).map((item, index) => modelItem(item, index, ctx, boxesByItem.get(item.id) ?? []));
  const warnings = [...analysis.warnings].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  const { targets } = analysis;
  const reachable = targets.filter((target) => target.reachable).length;
  const primaryTargets = targets.filter((target) => (target.need ?? PASSAGE.tight) >= PASSAGE.tight);
  const minPassage = primaryTargets.length ? Math.min(...primaryTargets.map((target) => target.width)) : undefined;
  const errorCount = warnings.filter((warning) => warning.severity === 'error').length;
  const warningCount = warnings.filter((warning) => warning.severity === 'warn').length;
  const storageLiters = items.reduce((liters, item) => liters + (item.storage?.liters ?? 0), 0);
  const prices = items.flatMap((item) => item.meta?.price === undefined ? [] : [Math.round(item.meta.price * 100)]);
  const priceTotal = prices.length ? prices.reduce((sum, price) => sum + price, 0) / 100 : undefined;
  const blockedOpeningLabels = [...new Set(analysis.collisions.flatMap((collision) => (
    collision.kind === 'opening' && collision.zone ? [collision.zone.label] : []
  )))];
  const metrics: ReportMetric[] = [
    { id: 'errors', label: 'Fehler', value: String(errorCount), severity: errorCount ? 'error' : 'ok' },
    { id: 'warnings', label: 'Warnungen', value: String(warningCount), severity: warningCount ? 'warn' : 'ok' },
    {
      id: 'targets', label: 'Erreichbare Ziele',
      value: targets.length ? `${reachable} / ${targets.length}` : 'Keine Wegziele',
      severity: targets.length === 0 ? 'info' : reachable < targets.length ? 'error' : 'ok',
    },
    { id: 'storage', label: 'Stauraum (geschätzt)', value: `${Math.round(storageLiters).toLocaleString('de-DE')} l`, sort: storageLiters },
    ...analysis.checks.map(({ id, label, value, severity, sort }) => ({ id, label, value, severity, sort })),
  ];
  return {
    id, name, description: plan.description, items, warnings, metrics, targets, blockedOpeningLabels,
    errorCount, warningCount, freeArea: freeArea(analysis.grid), minPassage,
    storageLiters, priceTotal, pricedItemCount: prices.length,
    clearance: analysis.grid, boxes: analysis.boxes,
    daylight: buildDaylightStudy(room, analysis.boxes, date, settings),
  };
}

export function buildReportModel(
  projectName: string,
  room: ResolvedRoom,
  settings: ReportSettings,
  variants: readonly ReportVariantInput[],
  date = new Date(),
  options: { author?: string; baseId?: string } = {},
): ReportModel {
  const base = variants.find(({ id }) => id === options.baseId) ?? variants[0];
  const baseVariant = base && variants.length > 1 ? {
    name: base.name,
    changes: variants.filter(({ id }) => id !== base.id)
      .map((variant) => ({ name: variant.name, items: compareFurniture(base, variant) })),
  } : undefined;
  return {
    projectName, room, date, author: options.author?.trim().slice(0, 100), baseVariant,
    variants: variants.map((variant) => modelVariant(variant, room, settings, date)),
  };
}
