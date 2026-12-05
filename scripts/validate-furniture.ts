/**
 * Baut jedes Möbel mit Standardwerten und mit jedem Maß an Minimum und Maximum.
 * Prüft, dass Geometrie und Kollisionskörper endlich sind und nicht weit auseinanderliegen,
 * und dass Regale, Schränke, Sideboards und Couches mitwachsen statt sich zu strecken.
 */
import * as THREE from 'three';
import { PartBuilder, type MaterialProvider } from '../src/furniture/builder';
import { DEFS, withDefaults } from '../src/furniture/registry';
import type { BuildContext } from '../src/furniture/types';
import type { FurnitureType, Params } from '../src/core/types';
import { bookshelfGrid, sideboardFronts, wardrobeDoors } from '../src/furniture/defs/storage';
import { cabinetSections } from '../src/furniture/defs/universal';
import { couchCushions, couchGeometry } from '../src/furniture/defs/seating';

const mat = new THREE.MeshBasicMaterial();
const mats: MaterialProvider = { get: () => mat };
const ctx: BuildContext = { ceiling: 2.6, userHeight: 1.8 };
const errors: string[] = [];
const notes: string[] = [];

function build(type: FurnitureType, params: Params, label: string) {
  const b = new PartBuilder(mats);
  try {
    DEFS[type].build(params, b, ctx);
  } catch (e) {
    errors.push(`${type} ${label}: Aufbau schlägt fehl (${(e as Error).message})`);
    return null;
  }
  const finite = (v: number[]) => v.every(Number.isFinite);
  for (const c of b.colliders) {
    if (!finite([...c.min, ...c.max])) errors.push(`${type} ${label}: Kollisionskörper „${c.tag}“ nicht endlich`);
    else if (c.min.some((v, i) => v > c.max[i] + 1e-6)) errors.push(`${type} ${label}: Kollisionskörper „${c.tag}“ verdreht`);
  }
  const box = new THREE.Box3().setFromObject(b.group!);
  if (!box.isEmpty() && !finite([...box.min.toArray(), ...box.max.toArray()])) errors.push(`${type} ${label}: Geometrie nicht endlich`);
  if (b.colliders.length && !box.isEmpty()) {
    const cb = new THREE.Box3();
    for (const c of b.colliders) cb.union(new THREE.Box3(new THREE.Vector3(...c.min), new THREE.Vector3(...c.max)));
    const over = Math.max(cb.min.x - box.min.x, box.max.x - cb.max.x, cb.min.z - box.min.z, box.max.z - cb.max.z);
    // Seile der Hängematte kollidieren bewusst nicht
    if (over > 0.6 && type !== 'hammock') notes.push(`${type} ${label}: Geometrie ragt ${Math.round(over * 100)} cm über die Kollisionskörper hinaus`);
  }
  return b;
}

let builds = 0;
for (const [type, def] of Object.entries(DEFS) as [FurnitureType, (typeof DEFS)[FurnitureType]][]) {
  const base = withDefaults(type, {});
  for (const companion of def.placement?.companions ?? []) {
    if (!Object.hasOwn(DEFS, companion.type) || !Number.isFinite(companion.gap) || companion.gap < 0) {
      errors.push(`${type}: ungültiger Möbelbegleiter ${companion.type}`);
    }
  }
  build(type, base, 'Standard'); builds++;
  for (const pd of def.params) {
    if (pd.type !== 'number' || pd.unit !== 'cm') continue;
    for (const v of [pd.min, pd.max]) { build(type, { ...base, [pd.key]: v }, `${pd.key}=${v}`); builds++; }
  }
}

// --- Mitwachsen statt Strecken ---
function expect(cond: boolean, msg: string) { if (!cond) errors.push(msg); }
const shelf = (p: Params) => bookshelfGrid(withDefaults('bookshelf', p));
expect(shelf({ height: 1.0 }).rows === 3 && shelf({ height: 2.2 }).rows === 6, `Bücherregal: Fächer folgen nicht der Höhe (${shelf({ height: 1.0 }).rows}/${shelf({ height: 2.2 }).rows})`);
expect(Math.abs(shelf({ height: 1.0 }).rowH - shelf({ height: 2.2 }).rowH) < 0.06, 'Bücherregal: Fachhöhe ändert sich stark mit der Höhe');
expect(shelf({ width: 0.8 }).cols === 1 && shelf({ width: 2.4 }).cols === 3, 'Bücherregal: Trennwände folgen nicht der Breite');
expect(shelf({ shelves: 2 }).rows === 3, 'Bücherregal: alte Pläne mit fester Bodenzahl verlieren ihre Einteilung');
const doors = (p: Params) => wardrobeDoors(withDefaults('wardrobe', p));
expect(doors({ width: 0.6 }) === 1 && doors({ width: 2.0 }) === 4, `Kleiderschrank: Türen folgen nicht der Breite (${doors({ width: 0.6 })}/${doors({ width: 2.0 })})`);
expect(doors({ width: 2.0, doors: 2 }) === 2, 'Kleiderschrank: feste Türzahl aus alten Plänen geht verloren');
expect(doors({ width: 2.0, doorType: 'sliding' }) === 2, 'Kleiderschrank: Schiebetüren zu schmal');
const fronts = (p: Params) => sideboardFronts(withDefaults('sideboard', p));
expect(fronts({ width: 0.8 }) === 1 && fronts({ width: 3.0 }) === 5, `Sideboard: Fronten folgen nicht der Breite (${fronts({ width: 0.8 })}/${fronts({ width: 3.0 })})`);
const sect = (p: Params) => cabinetSections(withDefaults('cabinet', p));
expect(sect({ front: 'drawers', height: 0.52 }) === 2 && sect({ front: 'drawers', height: 0.85 }) === 3, 'Kommode: Schubladen folgen nicht der Höhe');
expect(sect({ front: 'doors', width: 1.5 }) === 3, 'Schrank: Türen folgen nicht der Breite');
const couch = (w: number) => { const p = withDefaults('couch', { shape: 'straight', width: w }); const g = couchGeometry(p); return { n: couchCushions(g.seatX1 - g.seatX0, p), arm: g.armL, seat: g.seatX1 - g.seatX0 }; };
const c1 = couch(1.8), c2 = couch(3.2);
expect(c1.arm === c2.arm, 'Couch: Armlehnen werden beim Verlängern breiter');
expect(c2.n > c1.n && Math.abs(c1.seat / c1.n - c2.seat / c2.n) < 0.2, `Couch: Kissen werden gestreckt statt ergänzt (${c1.n} → ${c2.n})`);

for (const n of notes) console.log('  i ' + n);
for (const e of errors) console.log('  ✗ ' + e);
console.log(`${Object.keys(DEFS).length} Möbeltypen, ${builds} Aufbauten geprüft · ${errors.length} Fehler · ${notes.length} Hinweise`);
if (errors.length) throw new Error(`${errors.length} Möbelprüfungen fehlgeschlagen`);
