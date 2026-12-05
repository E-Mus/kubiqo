import type { ItemState, V2 } from './types';

export type EditAxis = 'x' | 'z';
export type EditEdge = 'min' | 'center' | 'max';

export interface ItemFootprint {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function axisExtent(item: ItemFootprint, axis: EditAxis): V2 {
  return axis === 'x' ? [item.minX, item.maxX] : [item.minZ, item.maxZ];
}

export function alignOffsets(items: readonly ItemFootprint[], axis: EditAxis, edge: EditEdge) {
  const extents = items.map((item) => axisExtent(item, axis));
  const low = Math.min(...extents.map(([min]) => min));
  const high = Math.max(...extents.map(([, max]) => max));
  const edgeValue = ([min, max]: V2) => edge === 'min' ? min : edge === 'max' ? max : (min + max) / 2;
  return new Map(items.map(({ id }, index) => [id, edgeValue([low, high]) - edgeValue(extents[index])]));
}

/** Gleich große freie Lücken bei unveränderten äußeren Objekten. */
export function distributeOffsets(items: readonly ItemFootprint[], axis: EditAxis) {
  if (items.length < 3) return undefined;
  const sorted = items.map((item) => ({ id: item.id, extent: axisExtent(item, axis) }))
    .sort((a, b) => (a.extent[0] + a.extent[1]) - (b.extent[0] + b.extent[1]));
  const span = sorted.at(-1)!.extent[1] - sorted[0].extent[0];
  const widths = sorted.map(({ extent: [min, max] }) => max - min);
  const gap = (span - widths.reduce((sum, width) => sum + width, 0)) / (sorted.length - 1);
  if (gap < -1e-8) return undefined;
  let next = sorted[0].extent[0];
  return new Map(sorted.map(({ id, extent }, index) => {
    const offset = next - extent[0];
    next += widths[index] + gap;
    return [id, offset];
  }));
}

export function namedCopy(base: string, used: ReadonlySet<string>) {
  let name = base;
  for (let suffix = 2; used.has(name); suffix++) name = `${base} ${suffix}`;
  return name;
}

/** Eine Auswahl in einen neuen Plan kopieren. Gruppen- und Objektkennungen sind dort eigenständig. */
export function copyObjects(
  items: readonly ItemState[], existing: readonly ItemState[], offset: V2, idFor: (prefix: string) => string,
): ItemState[] {
  const names = new Set(existing.map(({ name }) => name));
  const groupCounts = new Map<string, number>();
  const groups = new Map<string, string>();
  for (const { groupId } of items) {
    if (groupId) groupCounts.set(groupId, (groupCounts.get(groupId) ?? 0) + 1);
  }
  return items.map((item) => {
    const { groupId, ...source } = structuredClone(item);
    if (groupId && (groupCounts.get(groupId) ?? 0) > 1 && !groups.has(groupId)) groups.set(groupId, idFor('group'));
    const name = namedCopy(item.name, names);
    names.add(name);
    const copyGroup = groupId ? groups.get(groupId) : undefined;
    return {
      ...source, id: idFor(item.type), name, locked: false, x: item.x + offset[0], z: item.z + offset[1],
      ...(copyGroup ? { groupId: copyGroup } : {}),
    };
  });
}
