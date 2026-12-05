import { createProjectRoom, newProjectSettings, type ProjectSetup } from '../core/projects';
import { EXPORT_FORMAT, type ExportFile, type SavedVariant } from '../core/store';
import type { FurnitureType, ItemState, Params } from '../core/types';
import { getDef, withDefaults } from '../furniture/registry';

export const ROOM_DEMO_SETUP: ProjectSetup = {
  name: 'Beispiel: Zimmer mit schräger Ecke',
  width: 620, length: 460, height: 280, shape: 'chamfer', notchWidth: 140, notchLength: 100,
  openings: [
    { kind: 'window', wall: 0, offset: 75, width: 140, height: 130, sill: 90, leaves: 2 },
    { kind: 'window', wall: 0, offset: 345, width: 160, height: 130, sill: 90, leaves: 2 },
    { kind: 'door', wall: 2, offset: 80, width: 90, height: 210, sill: 0 },
  ],
  template: 'empty',
};

type Placement = [string, FurnitureType, number, number, number, Params?];
const LEFT = Math.PI / 2, RIGHT = -Math.PI / 2, BACK = Math.PI;
const layouts: [string, string, string, Placement[]][] = [
  ['reading', 'Lesewohnzimmer', 'Eine Sitzgruppe mit Regal und eine großzügige Fläche in der Raummitte.', [
    ['sofa', 'couch', 5.72, 1.65, RIGHT, { shape: 'straight', width: 2.2, depth: 0.9 }],
    ['chair', 'armchair', 4.4, 2.95, BACK],
    ['table', 'coffeeTable', 4.6, 1.75, 0],
    ['rug', 'rug', 4.67, 1.85, 0, { width: 2.5, depth: 2.1 }],
    ['shelf', 'bookshelf', 0.21, 1.55, LEFT, { width: 1.4 }],
    ['desk', 'writingDesk', 0.39, 2.96, LEFT],
    ['desk-chair', 'officeChair', 1.13, 2.96, RIGHT],
    ['lamp', 'floorLamp', 5.84, 0.37, 0],
    ['plant', 'plant', 0.78, 0.48, 0, { height: 0.7 }],
  ]],
  ['office', 'Atelier', 'Zwei Arbeitstische lassen Platz für eine Leseecke an der schrägen Wand.', [
    ['desk', 'writingDesk', 1.55, 0.38, 0, { width: 1.42 }],
    ['desk-chair', 'officeChair', 1.55, 1.11, BACK],
    ['work-table', 'table', 4.3, 1.45, 0, { width: 1.4, depth: 0.8 }],
    ['work-chair', 'diningChair', 4.3, 2.12, BACK],
    ['shelf', 'bookshelf', 0.2, 1.76, LEFT, { width: 1.22 }],
    ['chair', 'armchair', 1.63, 3.64, -Math.PI / 4],
    ['lamp', 'floorLamp', 2.33, 3.85, 0],
    ['sideboard', 'sideboard', 5.97, 2.82, RIGHT, { width: 1.25 }],
  ]],
  ['guest', 'Gästezimmer', 'Ein Bett an der Seitenwand und ein kleiner Arbeitsplatz am Fenster.', [
    ['bed', 'bed', 1.05, 1.62, -LEFT, { width: 1.4 }],
    ['nightstand', 'nightstand', 0.3, 2.67, LEFT],
    ['desk', 'writingDesk', 4.37, 0.38, 0],
    ['desk-chair', 'officeChair', 4.37, 1.11, BACK],
    ['closet', 'wardrobe', 5.84, 2.54, RIGHT, { width: 1.05, doorType: 'sliding' }],
    ['chair', 'armchair', 2.03, 3.38, 0.7],
    ['lamp', 'floorLamp', 2.75, 4.0, 0],
  ]],
  ['social', 'Wohnküche', 'Die Küchenzeile und der Esstisch lassen die Fensterseite frei.', [
    ['kitchen', 'kitchenUnit', 5.83, 2.05, RIGHT, { width: 2.22 }],
    ['dining', 'table', 2.76, 2.05, 0, { width: 1.45, depth: 0.85 }],
    ['chair-a', 'diningChair', 2.76, 1.35, 0],
    ['chair-b', 'diningChair', 2.76, 2.75, BACK],
    ['cabinet', 'cabinet', 0.27, 1.75, LEFT],
    ['chair', 'armchair', 0.92, 3.12, LEFT],
    ['plant', 'plant', 0.48, 0.48, 0, { height: 0.53 }],
  ]],
];

function furnish([id, type, x, z, rot, params]: Placement): ItemState {
  return { id, type, name: getDef(type).defaultName, x, z, y: 0, rot, locked: false, visible: true, params: withDefaults(type, params ?? {}) };
}

export function buildRoomDemoExport(savedAt = new Date().toISOString()): ExportFile {
  const variants = layouts.map(([key, name, description, items]): SavedVariant => {
    const id = `demo-chamfer-${key}`;
    return { id, name, savedAt, plan: { version: 1, name, description, origin: id, items: items.map(furnish) } };
  });
  return {
    format: EXPORT_FORMAT, version: 1, exportedAt: savedAt, projectName: ROOM_DEMO_SETUP.name,
    room: createProjectRoom(ROOM_DEMO_SETUP), plan: structuredClone(variants[0].plan), variants, settings: newProjectSettings(),
  };
}
