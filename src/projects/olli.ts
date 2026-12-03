/**
 * Zimmer Olli: Aufmaß, Möbelbestand und Einrichtungsvarianten.
 * Maße in ZENTIMETERN laut Skizze. Ursprung oben links an der Innenhofwand,
 * x nach rechts (zum Nachbarhaus), y nach unten (zum Gang). Positionen sind Mittelpunkte der Grundfläche.
 * Ausrichtung = Richtung der Vorderseite: N = zum Innenhof, S = zum Gang, E = zum Nachbarhaus, W = zur Küche.
 *
 * `npm run project:olli` schreibt daraus die Importdatei `projekte/zimmer-olli.json`.
 */
import { DEFAULT_ROOM } from '../config/room';
import { createProjectRoom, newProjectSettings, type ProjectSetup } from '../core/projects';
import { EXPORT_FORMAT, type ExportFile, type SavedVariant } from '../core/store';
import type { FurnitureType, ItemState, Params, PlanState } from '../core/types';
import { getDef, withDefaults } from '../furniture/registry';

// --- Aufmaß ---
const WIDTH = 390; // Innenhofwand
const KITCHEN = 405; // Küchenwand (links)
const NEIGHBOUR = 475; // Nachbarhauswand (rechts)
const CORRIDOR = 284; // Gangwand (unten)

/**
 * Fensterkette an der Innenhofwand von links: 54,5 · Fenster 120,5 · 79 · Fenster 121,5 · 23 = 398,5 cm.
 * Die Wand misst 390 cm. Die Fensterbreiten bleiben, die drei Wandstücke werden anteilig gekürzt.
 */
const CHAIN = { walls: [54.5, 79, 23], windows: [120.5, 121.5] };
const wallScale = (WIDTH - CHAIN.windows[0] - CHAIN.windows[1]) / CHAIN.walls.reduce((s, v) => s + v, 0);
const round1 = (v: number) => Math.round(v * 10) / 10;
const WINDOW_1 = round1(CHAIN.walls[0] * wallScale);
const WINDOW_2 = round1(WINDOW_1 + CHAIN.windows[0] + CHAIN.walls[1] * wallScale);
/** Wandstück zwischen den Fenstern */
const PIER = { from: WINDOW_1 + CHAIN.windows[0], to: WINDOW_2 };
const PIER_X = (PIER.from + PIER.to) / 2;

const SLANT = Math.hypot(WIDTH - CORRIDOR, NEIGHBOUR - KITCHEN);
const DOOR_WIDTH = 90.5;

export const OLLI_SETUP: ProjectSetup = {
  name: 'Plattenbude mit Schräge',
  width: WIDTH,
  length: NEIGHBOUR,
  // Annahme wie im WG-Zimmer (gleicher Altbau)
  height: 302,
  shape: 'chamfer',
  notchWidth: WIDTH - CORRIDOR,
  notchLength: NEIGHBOUR - KITCHEN,
  template: 'empty',
  openings: [
    // Fensterhöhe und Brüstung angenommen wie im WG-Zimmer
    { kind: 'window', wall: 0, offset: WINDOW_1, width: CHAIN.windows[0], height: 190, sill: 85, leaves: 2 },
    { kind: 'window', wall: 0, offset: WINDOW_2, width: CHAIN.windows[1], height: 190, sill: 85, leaves: 2 },
    // Tür mittig in der Schräge, Türband an der Gangseite (Skizze)
    { kind: 'door', wall: 3, offset: round1((SLANT - DOOR_WIDTH) / 2), width: DOOR_WIDTH, height: 210, sill: 0, hinge: 'start' },
  ],
};

// --- Möbel ---
type Facing = 'N' | 'E' | 'S' | 'W';
const ROT: Record<Facing, number> = { N: Math.PI, E: Math.PI / 2, S: 0, W: -Math.PI / 2 };

function plan(id: string, name: string, items: ItemState[]): PlanState {
  let n = 0;
  return { version: 1, name, origin: id, items: items.map((it) => ({ ...it, id: `${id}-${it.type}-${++n}` })) };
}

function I(type: FurnitureType, x: number, y: number, facing: Facing, params: Params = {}, name?: string, elevation = 0): ItemState {
  return {
    id: '', type, name: name ?? getDef(type).defaultName,
    x: x / 100, z: y / 100, y: elevation / 100, rot: ROT[facing],
    params: withDefaults(type, params), visible: true, locked: false,
  };
}

const LOFT_BED: Params = {
  // 230 × 160 cm wie das Hochbett im WG-Zimmer, Matratze 140 × 200 (Annahme)
  length: 2.3, width: 1.6, mattressWidth: 1.4,
  // Matratze auf 225 cm, darunter bleiben ca. 187 cm unter den Stirnbalken zum Stehen.
  // Mit 35 cm Sichtschutz oben ergibt das die angegebenen 260 cm Gesamthöhe.
  mattressTop: 2.25,
  // Straßenabsperrung (Absperrschrankengitter) hochkant als Leiter, wie ursprünglich im WG-Zimmer geplant.
  // Sie steht an der Stirnseite am Fußende zur Tür hin ('right' = Fußende, weil das Kopfende links liegt).
  ladderStyle: 'barrier', ladderSide: 'right', ladderPos: 'center',
};
const DESK: Params = { width: 1.8, depth: 0.8, height: 0.74 };
/** Regal 72,5 × 108 × 33: 2 × 3 Fächer à 33,9 cm mit 1,55 cm Wangen ergeben genau dieses Außenmaß */
const KALLAX: Params = { cols: 2, rows: 3, depth: 0.33, cell: 0.339, board: 0.0155, fill: 'full' };
/** Platten-Regal 72,5 × 70,5 × 33,5: 2 × 2 Fächer, als Raster 72,5 × 72,5 (2 cm höher) */
const RECORDS: Params = { cols: 2, rows: 2, depth: 0.335, cell: 0.335, board: 0.0195, fill: 'books', color: 'oak', seed: 7 };
const RECORDS_TOP = 72.5;
const KALLAX_TOP = 108;
/** Dasselbe Regal auf die Seite gelegt: 3 × 2 Fächer, 108 × 72,5 cm */
const KALLAX_LYING: Params = { ...KALLAX, cols: 3, rows: 2 };
const RECORDS_SMALL: Params = { width: 0.5, height: 0.7, depth: 0.3, front: 'open', fill: 'books', material: 'oak' };
const CUBE: Params = { width: 0.355, depth: 0.355, height: 0.355, front: 'open', autoSections: false, sections: 1, fill: 'deco', material: 'oak' };
const CAN_CABINET: Params = { width: 0.6, depth: 0.34, height: 0.8, front: 'open', fill: 'cans', material: 'whiteLacquer' };
const SARAH: Params = { width: 1.2, depth: 0.25, height: 0.6, front: 'doors', material: 'whiteLacquer' };
const SARAH_TOP = 60;
const W2_MID = WINDOW_2 + CHAIN.windows[1] / 2;
const WARDROBE: Params = { width: 0.51, depth: 0.38, height: 2.36 };
const RACK: Params = { width: 0.9, depth: 0.6, height: 1.5, color: 'blackMetal' };
const COUCH: Params = { shape: 'straight', width: 2.05, depth: 0.9, backHeight: 0.9 };
/** Zweite Couch: Maße wie Couch 1 angenommen, anderer Stoff zur Unterscheidung */
const COUCH_2: Params = { ...COUCH, fabric: 'fabric_cord_salbei' };
const CAN_SHELF: Params = { width: 2.2, height: 0.2, depth: 0.1, fill: 'cans' };
const MIRROR: Params = { width: 0.74, height: 0.74, depth: 0.02, bottom: 1.15 };
const TURNTABLE: Params = { width: 0.44, height: 0.24, depth: 0.36 };

/** Hochbett wie in der Skizze in der Ecke Nachbarhaus/Gang, Kopfende an der Nachbarhauswand, Leiter zur Tür */
const bed = () => I('loftBed', WIDTH - 116, NEIGHBOUR - 81, 'N', { ...LOFT_BED, headEnd: 'left' }, 'Hochbett');
/** Zwischen den Bettsäulen bleiben 206 cm: genug für Couch (205) oder Schreibtisch (180) */
const UNDER_BED_X = WIDTH - 116;
const couchUnderBed = () => I('couch', UNDER_BED_X, NEIGHBOUR - 46, 'N', COUCH_2, 'Couch 2');
const deskUnderBed = () => [
  I('desk', UNDER_BED_X, NEIGHBOUR - 41, 'N', DESK, 'Schreibtisch'),
  I('officeChair', UNDER_BED_X, 352, 'S'),
];
/**
 * Kleiderstange vor dem Fußende des Betts. Längs (Rücken zum Bett) bleibt hinter dem Schreibtisch an der Küchenwand Platz.
 * Quer (offen zur Küchenseite) bleibt rechts daneben der Weg zum Schreibtisch unter dem Bett frei.
 */
const rackBeforeBed = (across = true) => across
  ? I('clothesRack', 191, 268, 'W', RACK, 'Kleiderstange')
  : I('clothesRack', 205, 283, 'N', RACK, 'Kleiderstange');

/** Couch 1 an der Nachbarhauswand bis an die Bettsäule; oben bleibt der Platz vor dem rechten Fenster frei */
const couchRight = () => [
  I('couch', WIDTH - 46, 210.5, 'W', COUCH, 'Couch 1'),
  ...[1.3, 1.62].map((bottom, i) => I('wallShelf', WIDTH - 6, 200, 'W', { ...CAN_SHELF, bottom }, `Dosenregal ${i + 1}`)),
];
/** Ecke rechts oben, zwischen Fensterflügel und Couch 1 (ca. 52 cm) */
const TOP_RIGHT_Z = 81;

const wardrobes = () => [
  I('wardrobe', 20, 27, 'E', WARDROBE, 'Kleiderschrank 1'),
  I('wardrobe', 20, 79, 'E', WARDROBE, 'Kleiderschrank 2'),
];
/** Couch an der Küchenwand unter den Schränken */
const couchLeft = (name: string, params: Params) => I('couch', 46, 207.5, 'E', params, name);
/** Dosenschrank an der Küchenwand, ein Holzwürfel obendrauf */
const canCabinetLeft = (z: number) => [
  I('cabinet', 18, z, 'E', CAN_CABINET, 'Dosenschrank'),
  I('cabinet', 19, z, 'E', CUBE, 'Holzwürfel 3', 80),
];

/** KALLAX 2 stehend an der Küchenwand zur Tür hin, Holzwürfel obendrauf */
const kallaxLeft = (cubes: 1 | 2) => [
  I('kallax', 17.5, 348.5, 'E', { ...KALLAX, seed: 4 }, 'KALLAX 2'),
  ...Array.from({ length: cubes }, (_, i) => I('cabinet', 19, 348.5, 'E', CUBE, `Holzwürfel ${cubes === 2 ? i + 2 : i + 1}`, KALLAX_TOP + i * 35.5)),
];

/** Unter dem linken Fenster (rechts vom Schwenkbereich der Schranktür): 81 cm Platz, max. 85 cm hoch */
const UNDER_W1_X = 131.5;
/** Unter dem rechten Fenster: zwei gestapelte Holzwürfel und KALLAX liegend (108 × 72,5) */
const underWindow2 = () => [
  I('cabinet', 264.1, 19, 'S', CUBE, 'Holzwürfel 1'),
  I('cabinet', 264.1, 19, 'S', CUBE, 'Holzwürfel 2', 35.5),
  I('kallax', 335.9, 18, 'S', { ...KALLAX_LYING, seed: 4 }, 'KALLAX 2 (liegend)'),
];
/** Zwischen den Fenstern: KALLAX stehend, Spiegel darüber, optional Plattenspieler obenauf */
const kallaxPier = (top: 'turntable' | 'cube') => [
  I('kallax', PIER_X, 18, 'S', KALLAX, 'KALLAX 1'),
  top === 'turntable'
    ? I('turntable', PIER_X, 20, 'S', TURNTABLE, undefined, KALLAX_TOP)
    : I('cabinet', PIER_X, 19, 'S', CUBE, 'Holzwürfel 1', KALLAX_TOP),
  I('mirror', PIER_X, 1, 'S', { ...MIRROR, bottom: top === 'turntable' ? 1.36 : 1.48 }),
];
/** Zwischen den Fenstern: Platten-Regal mit Plattenspieler, Spiegel darüber */
const recordPier = () => [
  I('kallax', PIER_X, 18, 'S', RECORDS, 'Platten-Regal'),
  I('turntable', PIER_X, 20, 'S', TURNTABLE, undefined, RECORDS_TOP),
  I('mirror', PIER_X, 1, 'S', MIRROR),
];

export interface OlliVariant {
  id: string;
  name: string;
  summary: string;
  build(): PlanState;
}

export const OLLI_VARIANTS: OlliVariant[] = [
  {
    id: 'olli-A',
    name: 'A · Skizze, Couch 2 unter dem Bett',
    summary: 'Schreibtisch an der Küchenwand wie in der Skizze, Couch 1 am Nachbarhaus. Die zweite Couch steht unter dem Hochbett, die Kleiderstange davor. Platten-Regal unter dem linken Fenster, KALLAX zwischen und unter den Fenstern.',
    build: () => plan('olli-A', 'A · Skizze, Couch 2 unter dem Bett', [
      bed(),
      couchUnderBed(),
      rackBeforeBed(false),
      ...wardrobes(),
      I('desk', 41, 195, 'E', DESK, 'Schreibtisch'),
      I('officeChair', 122, 195, 'W'),
      ...canCabinetLeft(318),
      ...couchRight(),
      I('cabinet', WIDTH - 16, TOP_RIGHT_Z, 'W', RECORDS_SMALL, 'Platten-Regal klein'),
      I('kallax', UNDER_W1_X, 18, 'S', RECORDS, 'Platten-Regal'),
      ...kallaxPier('turntable'),
      ...underWindow2(),
    ]),
  },
  {
    id: 'olli-B',
    name: 'B · Tisch unter dem Bett, Sarah-Schrank',
    summary: 'Schreibtisch unter dem Hochbett an der Gangwand, die Kleiderstange davor. Die Couches stehen sich an Küchen- und Nachbarhauswand gegenüber. Der Sarah-Schrank unter dem rechten Fenster trägt den Plattenspieler, KALLAX 2 steht an der Küchenwand.',
    build: () => plan('olli-B', 'B · Tisch unter dem Bett, Sarah-Schrank', [
      bed(),
      ...deskUnderBed(),
      rackBeforeBed(),
      ...wardrobes(),
      couchLeft('Couch 2', COUCH_2),
      ...kallaxLeft(2),
      ...couchRight(),
      I('cabinet', UNDER_W1_X, 18, 'S', CAN_CABINET, 'Dosenschrank'),
      ...kallaxPier('cube'),
      I('cabinet', W2_MID, 14, 'S', SARAH, 'Sarah-Schrank'),
      I('turntable', W2_MID + 25, 20, 'S', TURNTABLE, undefined, SARAH_TOP),
    ]),
  },
  {
    id: 'olli-C',
    name: 'C · Tisch unter dem Bett, Platten-Regal',
    summary: 'Schreibtisch unter dem Hochbett, Couch 2 an der Küchenwand statt des Schreibtischs. Sonst wie A: Platten-Regal unter dem linken Fenster, KALLAX zwischen und unter den Fenstern, das kleine Platten-Regal oben rechts.',
    build: () => plan('olli-C', 'C · Tisch unter dem Bett, Platten-Regal', [
      bed(),
      ...deskUnderBed(),
      rackBeforeBed(),
      ...wardrobes(),
      couchLeft('Couch 2', COUCH_2),
      ...canCabinetLeft(342),
      ...couchRight(),
      I('cabinet', WIDTH - 16, TOP_RIGHT_Z, 'W', RECORDS_SMALL, 'Platten-Regal klein'),
      I('kallax', UNDER_W1_X, 18, 'S', RECORDS, 'Platten-Regal'),
      ...kallaxPier('turntable'),
      ...underWindow2(),
    ]),
  },
  {
    id: 'olli-D',
    name: 'D · Tisch am Nachbarhaus, Couch 2 unter dem Bett',
    summary: 'Schreibtisch an der Nachbarhauswand mit den Dosenregalen darüber, KALLAX 1 daneben. Couch 1 an der Küchenwand, die zweite Couch unter dem Hochbett. Platten-Regal mit Plattenspieler zwischen den Fenstern.',
    build: () => plan('olli-D', 'D · Tisch am Nachbarhaus, Couch 2 unter dem Bett', [
      bed(),
      couchUnderBed(),
      rackBeforeBed(),
      ...wardrobes(),
      couchLeft('Couch 1', COUCH),
      ...kallaxLeft(1),
      I('desk', WIDTH - 41, 145, 'W', DESK, 'Schreibtisch'),
      I('officeChair', WIDTH - 122, 145, 'E'),
      ...[1.65, 1.95].map((bottom, i) => I('wallShelf', WIDTH - 6, 145, 'W', { ...CAN_SHELF, bottom }, `Dosenregal ${i + 1}`)),
      I('kallax', WIDTH - 17.5, 275, 'W', KALLAX, 'KALLAX 1'),
      I('cabinet', WIDTH - 19, 275, 'W', CUBE, 'Holzwürfel 3', KALLAX_TOP),
      I('cabinet', UNDER_W1_X, 16, 'S', RECORDS_SMALL, 'Platten-Regal klein'),
      ...recordPier(),
      I('cabinet', WINDOW_2 + 31, 18, 'S', CAN_CABINET, 'Dosenschrank'),
    ]),
  },
];

/** Importdatei im Format des JSON-Exports, mit allen Varianten als gespeicherte Varianten */
export function buildOlliExport(savedAt = new Date().toISOString()): ExportFile {
  const variants: SavedVariant[] = OLLI_VARIANTS.map((v) => ({ id: v.id, name: v.name, savedAt, plan: v.build() }));
  return {
    format: EXPORT_FORMAT, version: 1, exportedAt: savedAt, projectName: OLLI_SETUP.name,
    // Gleicher Boden wie im WG-Zimmer (rot-braun lackierte Dielen)
    room: { ...createProjectRoom(OLLI_SETUP), floor: structuredClone(DEFAULT_ROOM.floor) }, plan: structuredClone(variants[0].plan), variants,
    settings: { ...newProjectSettings(), showSwingZones: true },
  };
}
