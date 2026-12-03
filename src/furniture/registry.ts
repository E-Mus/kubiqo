import type { FurnitureType, ItemState, Params } from '../core/types';
import { PartBuilder, type MaterialProvider } from './builder';
import { desk } from './defs/desk';
import { loftBed } from './defs/loftBed';
import { coffeeTable, floorLamp, plant, projector, rug, screen } from './defs/misc';
import { armchair, couch, officeChair } from './defs/seating';
import { bookshelf, kallax, sideboard, wardrobe } from './defs/storage';
import { STREET_DEFS } from './defs/street';
import { platform } from './defs/platform';
import { clothesRack, heavyShelf } from './defs/buy';
import { contourBoard, pipeRail } from './defs/fixtures';
import { mediaShelf } from './defs/media';
import { balconyDecor, chandelier, controlTerminal, deskLamp, fairyString, tunnelLights } from './defs/showcase';
import { hammock } from './defs/hammock';
import { sofaElement } from './defs/elementSofa';
import { mirror, turntable, wallShelf } from './defs/accessories';
import { bed, cabinet, diningChair, kitchenUnit, table, writingDesk } from './defs/universal';
import type { BuildContext, Collider, FurnitureDef } from './types';
import { defaults } from './types';

export const DEFS: Record<FurnitureType, FurnitureDef> = {
  bed,
  table,
  writingDesk,
  diningChair,
  cabinet,
  kitchenUnit,
  loftBed,
  desk,
  officeChair,
  kallax,
  couch,
  armchair,
  coffeeTable,
  sideboard,
  wardrobe,
  bookshelf,
  projector,
  screen,
  rug,
  floorLamp,
  plant,
  ...STREET_DEFS,
  platform,
  clothesRack,
  heavyShelf,
  pipeRail,
  contourBoard,
  mediaShelf,
  fairyString,
  controlTerminal,
  tunnelLights,
  chandelier,
  deskLamp,
  hammock,
  sofaElement,
  balconyDecor,
  mirror,
  wallShelf,
  turntable,
};

export const UNIVERSAL_LIBRARY: ReadonlyArray<{ label: string; types: readonly FurnitureType[] }> = [
  { label: 'Wohnen', types: ['couch', 'armchair', 'coffeeTable', 'turntable'] },
  { label: 'Schlafen', types: ['bed', 'wardrobe'] },
  { label: 'Arbeiten', types: ['writingDesk', 'officeChair'] },
  { label: 'Essen & Küche', types: ['table', 'diningChair', 'kitchenUnit'] },
  { label: 'Stauraum', types: ['cabinet', 'bookshelf', 'kallax', 'wallShelf', 'sideboard', 'clothesRack'] },
  { label: 'Licht & Deko', types: ['floorLamp', 'deskLamp', 'mirror', 'rug', 'plant'] },
];

export const LIBRARY_ORDER: FurnitureType[] = [
  'loftBed', 'desk', 'officeChair', 'kallax',
  'couch', 'sofaElement', 'armchair', 'hammock', 'chest', 'coffeeTable', 'rug',
  'crateShelf', 'sideboard', 'screen', 'projector',
  'mediaShelf', 'turntable', 'wallShelf', 'mirror', 'wardrobe', 'clothesRack', 'heavyShelf', 'bookshelf', 'platform', 'contourBoard', 'pipeRail', 'chandelier', 'controlTerminal', 'tunnelLights', 'fairyString', 'balconyDecor',
  'trafficCone', 'cableDrum', 'pallet', 'beerCrate', 'scaffoldShelf', 'barrel', 'roadSign', 'workLight', 'streetBarrier', 'warningLight',
  'windowCurtain', 'ledStrip', 'floorLamp', 'deskLamp', 'plant',
];

export function getDef(type: FurnitureType): FurnitureDef {
  const d = DEFS[type];
  if (!d) throw new Error(`Unbekannter Möbeltyp: ${type}`);
  return d;
}

/**
 * Automatiken, die nachträglich eingeführt wurden: [Automatik-Schalter, feste Anzahl].
 * Wer die Anzahl ausdrücklich setzt (gespeicherte Pläne, Vorlagen), behält sie.
 */
const AUTO_COUNTS: Partial<Record<FurnitureType, [string, string][]>> = {
  bookshelf: [['autoShelves', 'shelves']],
  wardrobe: [['autoDoors', 'doors']],
  sideboard: [['autoFronts', 'fronts']],
  cabinet: [['autoSections', 'sections']],
};

/** Parameter mit Standardwerten auffüllen (z. B. beim Laden alter Dateien) */
export function withDefaults(type: FurnitureType, params: Params): Params {
  const q: Params = { ...params };
  for (const [auto, count] of AUTO_COUNTS[type] ?? []) if (!(auto in q) && count in q) q[auto] = false;
  if (type === 'bookshelf' && !('fill' in q) && 'books' in q) q.fill = q.books === false ? 'none' : 'books';
  return { ...defaults(getDef(type)), ...q };
}

const colliderCache = new Map<string, Collider[]>();

/** Kollisionskörper ohne Geometrie (Cache nach Parametern) */
export function collidersFor(item: Pick<ItemState, 'type' | 'params'>, ctx: BuildContext): Collider[] {
  const key = item.type + JSON.stringify(item.params) + ctx.ceiling + ctx.userHeight;
  const hit = colliderCache.get(key);
  if (hit) return hit;
  const b = new PartBuilder(null);
  getDef(item.type).build(item.params, b, ctx);
  if (colliderCache.size > 500) colliderCache.clear();
  colliderCache.set(key, b.colliders);
  return b.colliders;
}

export function buildItem(item: Pick<ItemState, 'type' | 'params'>, ctx: BuildContext, mats: MaterialProvider) {
  const b = new PartBuilder(mats);
  getDef(item.type).build(item.params, b, ctx);
  return { group: b.group!, colliders: b.colliders };
}
