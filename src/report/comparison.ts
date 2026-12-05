import { dist, normAngle } from '../core/math2d';
import type { ItemState } from '../core/types';
import type { ReportModel, ReportVariant, ReportVariantInput } from './model';

type Rating = 'best' | 'ok' | 'weak';
interface ComparisonValue { text: string; number: number }
interface ComparisonCriterion {
  label: string;
  ascending?: boolean;
  value: (variant: ReportVariant) => ComparisonValue | undefined;
}

const decimals = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
const display = (number: number, unit = '') => ({ number, text: decimals.format(number) + unit });
const metric = (id: string, unit: string) => (variant: ReportVariant) => {
  const number = variant.metrics.find((entry) => entry.id === id)?.sort;
  return number === undefined || !Number.isFinite(number) ? undefined : display(number, unit);
};
const criteria: ComparisonCriterion[] = [
  { label: 'Fehler', ascending: true, value: (v) => display(v.errorCount) },
  { label: 'Warnungen', ascending: true, value: (v) => display(v.warningCount) },
  { label: 'Freie Bodenfläche', value: (v) => display(v.freeArea, ' m²') },
  { label: 'Engste Stelle', value: (v) => v.minPassage === undefined ? undefined : display(Math.round(v.minPassage * 100), ' cm') },
  { label: 'Erreichbare Ziele', value: (v) => {
    if (!v.targets.length) return undefined;
    const reached = v.targets.filter((t) => t.reachable).length;
    return { number: reached / v.targets.length, text: `${reached} / ${v.targets.length}` };
  } },
  { label: 'Lüftungsfläche', value: metric('vent', ' m²') },
  { label: 'Sitzplätze', value: metric('seats', '') },
  { label: 'Stauraum (ca.)', value: metric('storage', ' l') },
];

export function comparisonMatrix(model: ReportModel) {
  return criteria.flatMap(({ label, ascending, value }) => {
    const values = model.variants.map(value);
    const numbers = values.flatMap((cell) => cell ? [cell.number] : []);
    if (numbers.length === 0) return [];
    const min = Math.min(...numbers), max = Math.max(...numbers);
    const mean = numbers.reduce((sum, number) => sum + number, 0) / numbers.length;
    const cells = values.map((entry) => {
      if (!entry || max - min < 1e-8) return { text: entry?.text ?? '–', rating: 'ok' as Rating, advantage: 0 };
      const direction = ascending ? -1 : 1;
      const advantage = direction * (entry.number - mean) / (max - min);
      const equal = (number: number) => Math.abs(entry.number - number) < 1e-8;
      const rating: Rating = equal(ascending ? min : max) ? 'best' : equal(ascending ? max : min) ? 'weak' : 'ok';
      return { text: entry.text, rating, advantage };
    });
    return [{ label, cells }];
  });
}

function itemKey(item: ItemState) {
  return `${item.type}|${item.name.trim().toLocaleLowerCase('de-DE')}`;
}

export function compareFurniture(base: ReportVariantInput, variant: ReportVariantInput) {
  const original = base.plan.items.filter((item) => item.visible);
  const current = variant.plan.items.filter((item) => item.visible);
  const used = new Set<string>();
  const byId = new Map(current.map((item) => [item.id, item]));
  const pairs = original.map((item) => {
    const match = byId.get(item.id);
    if (match?.type !== item.type) return { item, match: undefined as ItemState | undefined };
    used.add(match.id);
    return { item, match };
  });
  const removed: string[] = [], changed: string[] = [];
  for (const { item, match } of pairs) {
    const other = match ?? current.find((candidate) => !used.has(candidate.id) && itemKey(candidate) === itemKey(item));
    if (!other) {
      removed.push(item.name);
      continue;
    }
    used.add(other.id);
    const moved = Math.hypot(dist([item.x, item.z], [other.x, other.z]), item.y - other.y) > 0.05 + 1e-8
      || Math.abs(normAngle(item.rot - other.rot)) > 5 * Math.PI / 180 + 1e-8;
    const params = new Set([...Object.keys(item.params), ...Object.keys(other.params)]);
    const resized = [...params].some((key) => item.params[key] !== other.params[key]);
    if (moved || resized) changed.push(`${other.name} (${moved && resized ? 'Position und Parameter' : moved ? 'Position' : 'Parameter'})`);
  }
  const added = current.filter((item) => !used.has(item.id)).map((item) => item.name);
  return { added, removed, changed };
}
