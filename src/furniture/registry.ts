import type { FurnitureType, ItemState, Params, V2 } from '../core/types';
import { add, rotY } from '../core/math2d';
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
import { kitchenBaseCabinet, kitchenWallCabinet, kitchenSink, stove, refrigerator } from './defs/kitchen';
import { bathtub, shower, toilet, vanity } from './defs/bath';
import { ceilingLight, childBed, childDesk, nightstand, toyShelf } from './defs/domestic';
import type { BuildContext, Collider, FurnitureDef } from './types';
import { defaults, num } from './types';

export const DEFS: Record<FurnitureType, FurnitureDef> = {
  bed,
  table,
  writingDesk,
  diningChair,
  cabinet,
  kitchenUnit,
  kitchenBaseCabinet,
  kitchenWallCabinet,
  kitchenSink,
  stove,
  refrigerator,
  toilet,
  vanity,
  shower,
  bathtub,
  ceilingLight,
  nightstand,
  childBed,
  childDesk,
  toyShelf,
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
  { label: 'Schlafen', types: ['bed', 'wardrobe', 'nightstand'] },
  { label: 'Arbeiten', types: ['writingDesk', 'officeChair'] },
  { label: 'Essen & Küche', types: ['table', 'diningChair', 'kitchenUnit', 'kitchenBaseCabinet', 'kitchenWallCabinet', 'kitchenSink', 'stove', 'refrigerator'] },
  { label: 'Bad', types: ['toilet', 'vanity', 'shower', 'bathtub'] },
  { label: 'Kinderzimmer', types: ['childBed', 'childDesk', 'toyShelf'] },
  { label: 'Stauraum', types: ['cabinet', 'bookshelf', 'kallax', 'wallShelf', 'sideboard', 'clothesRack'] },
  { label: 'Licht & Deko', types: ['ceilingLight', 'floorLamp', 'deskLamp', 'mirror', 'rug', 'plant'] },
];

const SPECIAL_ORDER: FurnitureType[] = [
  'loftBed', 'desk', 'officeChair', 'kallax',
  'couch', 'sofaElement', 'armchair', 'hammock', 'chest', 'coffeeTable', 'rug',
  'crateShelf', 'sideboard', 'screen', 'projector',
  'mediaShelf', 'turntable', 'wallShelf', 'mirror', 'wardrobe', 'clothesRack', 'heavyShelf', 'bookshelf', 'platform', 'contourBoard', 'pipeRail', 'chandelier', 'controlTerminal', 'tunnelLights', 'fairyString', 'balconyDecor',
  'trafficCone', 'cableDrum', 'pallet', 'beerCrate', 'scaffoldShelf', 'barrel', 'roadSign', 'workLight', 'streetBarrier', 'warningLight',
  'windowCurtain', 'ledStrip', 'floorLamp', 'deskLamp', 'plant',
];

export const LIBRARY_ORDER = SPECIAL_ORDER;

const universalTypes = new Set(UNIVERSAL_LIBRARY.flatMap((group) => group.types));
const specialCategories = [
  ['Bestand', 'WG & Bestand'],
  ['Wohnen', 'Wohnen'],
  ['Heimkino', 'Heimkino'],
  ['Stauraum', 'Stauraum'],
  ['Baustelle', 'Baustelle & Straße'],
  ['Deko', 'Deko, Licht & Vorhänge'],
] as const;

export const SPECIAL_LIBRARY = specialCategories.map(([category, label]) => ({
  label,
  types: SPECIAL_ORDER.filter((type) => !universalTypes.has(type) && DEFS[type].category === category),
}));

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
  toyShelf: [['autoShelves', 'shelves']],
};

/** Parameter mit Standardwerten auffüllen (z. B. beim Laden alter Dateien) */
export function withDefaults(type: FurnitureType, params: Params): Params {
  const q: Params = { ...params };
  for (const [auto, count] of AUTO_COUNTS[type] ?? []) if (!(auto in q) && count in q) q[auto] = false;
  if (type === 'bookshelf' && !('fill' in q) && 'books' in q) q.fill = q.books === false ? 'none' : 'books';
  return { ...defaults(getDef(type)), ...q };
}

const colliderCache = new Map<string, Collider[]>();

type BuildItemInput = Pick<ItemState, 'type' | 'params'> & Partial<Pick<ItemState, 'x' | 'z' | 'rot' | 'y'>>;

/** Lokale Raumhöhe am Montagepunkt bzw. über der Liegefläche eines Hochbetts. */
export function itemBuildContext(item: BuildItemInput, ctx: BuildContext): BuildContext {
  if (!ctx.ceilingAt || item.x === undefined || item.z === undefined) return ctx;
  const center: V2 = [item.x, item.z];
  if (item.type === 'loftBed') {
    const h = num(item.params, 'length') / 2, w = num(item.params, 'width') / 2;
    const corners: V2[] = [[-h, -w], [h, -w], [h, w], [-h, w]];
    const ceiling = Math.min(...corners.map((corner) => ctx.ceilingAt!(add(center, rotY(corner, item.rot ?? 0)))));
    return { ceiling: Math.max(0, ceiling - (item.y ?? 0)), userHeight: ctx.userHeight };
  }
  return { ceiling: ctx.ceilingAt(center), userHeight: ctx.userHeight };
}

/** Kollisionskörper ohne Geometrie (Cache nach Parametern). */
export function collidersFor(item: BuildItemInput, context: BuildContext): Collider[] {
  const ctx = itemBuildContext(item, context);
  const key = item.type + JSON.stringify(item.params) + ctx.ceiling + ctx.userHeight;
  const hit = colliderCache.get(key);
  if (hit) return hit;
  const b = new PartBuilder(null);
  getDef(item.type).build(item.params, b, ctx);
  if (colliderCache.size > 500) colliderCache.clear();
  colliderCache.set(key, b.colliders);
  return b.colliders;
}

export function buildItem(item: BuildItemInput, ctx: BuildContext, mats: MaterialProvider) {
  const b = new PartBuilder(mats);
  getDef(item.type).build(item.params, b, itemBuildContext(item, ctx));
  return { group: b.group!, colliders: b.colliders };
}
