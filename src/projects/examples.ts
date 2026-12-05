import { DEFAULT_SETTINGS } from '../config/defaults';
import { DEFAULT_ROOM } from '../config/room';
import type { ProjectRecord } from '../core/projects';
import type { SavedVariant } from '../core/store';
import type { FurnitureType, ItemState, Params, PlanState } from '../core/types';
import { getDef, withDefaults } from '../furniture/registry';
import { buildRoomDemoExport } from './roomDemo';

export interface ExampleProject {
  id: string;
  name: string;
  description: string;
  build(): Omit<ProjectRecord, 'id'>;
}

const LOFT_NAME = 'Beispiel: Loft mit Balkon';
const DEMO_DATE = '2026-12-01T12:00:00.000Z';
const LEFT = Math.PI / 2;
const RIGHT = -Math.PI / 2;
const BACK = Math.PI;

function furniture(id: string, type: FurnitureType, x: number, z: number, rot: number, params: Params = {}): ItemState {
  return {
    id, type, name: getDef(type).defaultName, x, z, y: 0, rot,
    locked: false, visible: true, params: withDefaults(type, params),
  };
}

function loftExample(): Omit<ProjectRecord, 'id'> {
  const bed = (x: number, z: number, rot = LEFT) => furniture('sleep', 'loftBed', x, z, rot, {
    ladderStyle: 'ladder', ladderPos: 'middle', nightShelf: 'none',
  });
  const desk = (x: number, z: number, rot: number) => furniture('work', 'writingDesk', x, z, rot, {
    material: 'oak', width: 1.15,
  });
  const chair = (x: number, z: number, rot: number) => furniture('work-chair', 'officeChair', x, z, rot);
  const couch = (x: number, z: number, rot: number) => furniture('sofa', 'couch', x, z, rot, {
    shape: 'straight', width: 1.7, depth: 0.87, fabric: 'fabric_olive',
  });
  const wardrobe = (x: number, z: number, rot: number) => furniture('closet', 'wardrobe', x, z, rot, {
    width: 1.1, doorType: 'sliding', material: 'whiteLacquer',
  });
  const table = (x: number, z: number) => furniture('coffee-table', 'coffeeTable', x, z, 0, { width: 0.72, depth: 0.48 });
  const shelf = (x: number, z: number, rot: number) => furniture('books', 'bookshelf', x, z, rot, { width: 0.76, material: 'oak' });
  const plants = () => [
    furniture('plant', 'plant', 0.51, 0.44, 0, { height: 0.62, potDiameter: 0.25 }),
    furniture('light', 'floorLamp', 0.27, 3.1, 0),
  ];
  const configurations: [string, string, string, ItemState[]][] = [
    ['studio', 'Studio', 'Das Hochbett liegt an der ruhigen Rückwand. Der Arbeitsplatz am Fenster ist vom Sofa gegenüber abgesetzt.', [
      bed(0.88, 4.52), desk(4.24, 1.55, RIGHT), chair(3.47, 1.55, LEFT), couch(0.49, 1.98, LEFT),
      wardrobe(4.26, 3.37, RIGHT), table(1.59, 2), shelf(2.4, 5.7, BACK), ...plants(),
      furniture('rug', 'rug', 1.47, 2.04, 0, { width: 1.65, depth: 2.2 }),
    ]],
    ['storage', 'Begehbarer Kleiderschrank', 'Schrank und Regal bilden einen zusammenhängenden Stauraum an der rechten Wand.', [
      bed(0.88, 4.52), desk(0.36, 1.42, LEFT), chair(1.13, 1.42, RIGHT),
      couch(2.83, 2.54, BACK), wardrobe(4.26, 3.55, RIGHT), table(2.83, 1.44), shelf(4.41, 2.5, RIGHT),
      furniture('plant', 'plant', 0.51, 0.44, 0, { height: 0.66 }),
    ]],
    ['passage', 'Tunnel', 'Die Möbel stehen an beiden Längswänden. In der Mitte bleibt der Zugang zum Balkon offen.', [
      bed(0.88, 4.52), desk(0.36, 1.42, LEFT), chair(1.13, 1.42, RIGHT),
      couch(4.12, 2.77, RIGHT), wardrobe(0.34, 2.63, LEFT), table(3.07, 2.78),
      furniture('sideboard', 'sideboard', 2.42, 5.68, BACK, { width: 1.2 }),
    ]],
    ['window', 'Am Fenster', 'Der Arbeitsplatz befindet sich direkt am Fenster. Rechts liegt ein kleiner Sitzbereich.', [
      bed(0.88, 4.52), desk(1.39, 0.4, 0), chair(1.39, 1.2, BACK),
      couch(4.12, 2.22, RIGHT), wardrobe(4.26, 3.9, RIGHT), table(3.05, 2.24), shelf(0.19, 1.98, LEFT),
      furniture('light', 'floorLamp', 0.27, 2.66, 0),
    ]],
  ];
  const variants = configurations.map(([key, name, description, items]): SavedVariant => {
    const id = `demo-loft-${key}`;
    return { id, name, savedAt: DEMO_DATE, plan: { version: 1, name, description, origin: id, items } };
  });
  return {
    name: LOFT_NAME, room: structuredClone(DEFAULT_ROOM),
    plan: structuredClone(variants[0].plan), settings: structuredClone(DEFAULT_SETTINGS), variants,
  };
}

function presetFingerprint(plan: PlanState) {
  // IDs wurden für jede alte Demo-Kopie neu vergeben. Der Prüfwert enthält keine Aufmaßdaten.
  const source = JSON.stringify({ ...plan, items: plan.items.map(({ id, ...item }) => item) });
  let value = 0xcbf29ce484222325n;
  for (let index = 0; index < source.length; index++) {
    value = BigInt.asUintN(64, (value ^ BigInt(source.charCodeAt(index))) * 0x100000001b3n);
  }
  return value;
}

export function removeObsoleteWgExampleVariant(project: ProjectRecord): ProjectRecord {
  if (project.name !== 'Beispiel: Altbau-Loft mit Balkon' || project.room.layout) return project;
  const studio = project.variants.find((variant) => variant.id === 'wg-U1');
  const obsolete = project.variants.find((variant) => (
    variant.id === 'wg-C' && variant.name === 'Integriertes Büro' && variant.savedAt === '2026-12-03T12:00:00.000Z'
  ));
  if (!studio || !obsolete || presetFingerprint(obsolete.plan) !== 0xd52a26de1df3e75fn) return project;

  let plan = project.plan;
  if (plan.origin === obsolete.id) {
    plan = JSON.stringify(plan) === JSON.stringify(obsolete.plan)
      ? structuredClone({ ...studio.plan, origin: studio.id })
      : { ...plan, origin: undefined };
  }
  return { ...project, plan, variants: project.variants.filter((variant) => variant !== obsolete) };
}

function chamferExample(): Omit<ProjectRecord, 'id'> {
  const file = buildRoomDemoExport(DEMO_DATE);
  return { name: file.projectName!, room: file.room, plan: file.plan, settings: file.settings!, variants: file.variants! };
}

export const EXAMPLE_PROJECTS: ExampleProject[] = [
  {
    id: 'loft', name: LOFT_NAME,
    description: 'Fiktives Loft mit Balkon, Kastenfenster und vier Einrichtungskonzepten. Startet mit Studio.',
    build: loftExample,
  },
  {
    id: 'chamfer', name: 'Beispiel: Zimmer mit schräger Ecke',
    description: 'Fiktiver Grundriss mit zwei Fenstern, einer schrägen Ecke und vier Einrichtungsvarianten.',
    build: chamferExample,
  },
];
