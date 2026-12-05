import { alignOffsets, copyObjects, distributeOffsets, type ItemFootprint } from '../src/core/editing';
import { normalizePlan } from '../src/core/store';
import type { ItemState } from '../src/core/types';

function check(test: unknown, message: string): asserts test {
  if (!test) throw new Error(message);
}

const footprints: ItemFootprint[] = [
  { id: 'a', minX: 0.1, maxX: 0.9, minZ: 0.2, maxZ: 1.0 },
  { id: 'b', minX: 1.0, maxX: 2.4, minZ: 0.1, maxZ: 0.8 },
  { id: 'c', minX: 3.9, maxX: 4.5, minZ: 0.7, maxZ: 1.2 },
];
const left = alignOffsets(footprints, 'x', 'min');
const middle = alignOffsets(footprints, 'z', 'center');
check(footprints.every((item) => Math.abs(item.minX + left.get(item.id)! - 0.1) < 1e-10), 'Die linke Möbelkante bleibt beim Ausrichten maßgeblich.');
check(footprints.every((item) => Math.abs((item.minZ + item.maxZ) / 2 + middle.get(item.id)! - 0.65) < 1e-10),
  'Die Mitte wird aus den Außenkanten gebildet.');
const gaps = distributeOffsets(footprints, 'x');
check(gaps && Math.abs(gaps.get('a')!) < 1e-10 && Math.abs(gaps.get('c')!) < 1e-10, 'Äußere Möbel bleiben beim Verteilen stehen.');
const leftGap = footprints[1].minX + gaps.get('b')! - footprints[0].maxX;
const rightGap = footprints[2].minX - footprints[1].maxX - gaps.get('b')!;
check(Math.abs(leftGap - rightGap) < 1e-10, 'Die Lücken zwischen verschieden breiten Möbeln müssen gleich groß sein.');
check(!distributeOffsets(footprints, 'z'), 'Ein überfüllter Abschnitt darf nicht mit negativen Lücken verteilt werden.');

const item = (id: string, x: number): ItemState => ({
  id, x, z: 1, y: 0, rot: 0.25, type: 'bed', name: 'Bett 140', params: { width: 1.4 },
  visible: true, locked: true, groupId: 'ursprung',
});
const source = [item('a', 1), item('b', 2)];
let next = 0;
const copies = copyObjects(source, [item('existing', 3)], [2, -0.5], (prefix) => `${prefix}-${++next}`);
check(copies[0].name === 'Bett 140 2' && copies[1].name === 'Bett 140 3', 'Die kopierten Namen müssen eindeutig sein und ihre Basis behalten.');
check(copies[0].x === 3 && copies[1].x === 4 && copies.every((copy) => copy.z === 0.5 && copy.rot === 0.25),
  'Eine Gruppe muss ihre Abstände, Höhe und Ausrichtung in einem anderen Projekt behalten.');
check(copies[0].groupId && copies[0].groupId === copies[1].groupId && copies[0].groupId !== 'ursprung'
  && source.every((entry) => entry.locked) && copies.every((copy) => !copy.locked), 'Die Kopien brauchen eine eigene Gruppe und das Original bleibt gesperrt.');
copies[0].params.width = 2;
check(source[0].params.width === 1.4, 'Parameter der Kopien dürfen die Quelle nicht verändern.');
const restored = normalizePlan(JSON.parse(JSON.stringify({ version: 1, name: 'Gruppen', items: copies })));
check(restored.items.every(({ groupId }, index) => groupId === copies[index].groupId), 'Gruppen müssen Import und Undo überstehen.');
console.log('Ausrichten, gleichmäßige Lücken, gruppiertes Kopieren und JSON-Übernahme geprüft.');
