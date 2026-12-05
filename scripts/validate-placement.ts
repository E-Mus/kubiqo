import { analyzePlan, buildCtx } from '../src/analysis/analysis';
import { detectCollisions, localToWorld } from '../src/collision/collision';
import { resolveRoom } from '../src/config/room';
import { add, dist, dot, mul, normAngle, rotY, sub } from '../src/core/math2d';
import { createProjectRoom, newProjectSettings, type ProjectSetup } from '../src/core/projects';
import type { FurnitureType, ItemState, PlanState } from '../src/core/types';
import { getDef, withDefaults } from '../src/furniture/registry';
import { placeItem } from '../src/layouts/placement';
import { buildStarterPlan } from '../src/layouts/starters';

function check(value: unknown, detail: string): asserts value {
  if (!value) throw new Error(detail);
}

function item(type: FurnitureType): ItemState {
  return { id: type, type, name: getDef(type).defaultName, x: 0, z: 0, rot: 0, y: 0, visible: true, locked: false, params: withDefaults(type, {}) };
}

const settings = newProjectSettings();
const empty: PlanState = { version: 1, name: 'Entwurf', items: [] };
const base: ProjectSetup = { name: 'Platzierungstest', width: 480, length: 540, height: 270, openings: [], template: 'empty' };
const window = { kind: 'window', offset: 50, width: 135, height: 115, sill: 93 } as const;
const door = { kind: 'door', offset: 55, width: 90, height: 205, sill: 0 } as const;
const roomSetups: ProjectSetup[] = [
  base,
  { ...base, shape: 'rectangle', openings: [{ ...window, wall: 0 }, { ...door, wall: 2 }] },
  { ...base, shape: 'lShape', notchWidth: 165, notchLength: 150, openings: [{ ...window, wall: 0 }, { ...door, wall: 4 }] },
  { ...base, shape: 'chamfer', notchWidth: 165, notchLength: 150, openings: [{ ...window, offset: 20, width: 130, wall: 3 }, { ...door, wall: 1 }] },
];

const templates = [
  { template: 'bedroom', types: ['bed', 'wardrobe', 'nightstand'], companion: 'nightstand' },
  { template: 'living', types: ['couch', 'coffeeTable', 'floorLamp'], companion: 'coffeeTable' },
  { template: 'office', types: ['writingDesk', 'bookshelf', 'officeChair'], companion: 'officeChair' },
] as const;
for (const setup of roomSetups) {
  const room = resolveRoom(createProjectRoom(setup));
  for (const spec of templates) {
    const label = `${setup.shape ?? 'Rechteck ohne Öffnungen'} / ${spec.template}`;
    const { plan, skipped } = buildStarterPlan({ ...setup, template: spec.template }, room, settings);
    check(skipped.length === 0 && spec.types.every((type) => plan.items.some((placed) => placed.type === type)),
      `${label}: Möbel fehlen (${skipped.join(', ')}).`);
    const errors = analyzePlan(plan, room, settings).warnings.filter(({ severity }) => severity === 'error');
    check(!errors.length, `${label}: ${errors.map((error) => error.message).join(', ')}`);

    const parent = plan.items[0];
    const companion = plan.items.find((placed) => placed.type === spec.companion)!;
    const [side, forward] = rotY(sub([companion.x, companion.z], [parent.x, parent.z]), -parent.rot);
    const rot = normAngle(companion.rot - parent.rot);
    if (spec.template === 'bedroom') {
      check(Math.abs(forward) > 0.6 && forward < 0 && Math.abs(side) >= 0.8 && Math.abs(side) < 1.2 && Math.abs(rot) < 0.05,
        `${label}: der Nachttisch soll neben dem Kopfende stehen.`);
    } else {
      check(forward > 0.6 && (spec.template === 'office' ? Math.abs(side) < 0.25 && Math.abs(rot) > 3 : Math.abs(rot) < 0.05),
        `${label}: das Begleitmöbel soll passend vor seinem Hauptmöbel stehen.`);
    }
  }
}

const brightRoom = resolveRoom(createProjectRoom({
  ...base, openings: [0, 1, 2, 3].map((wall) => ({ ...window, wall, offset: 170, width: 140 })),
}));
const brightCtx = buildCtx(brightRoom, settings.userHeight);
const lowCabinet = item('cabinet');
const underSill = placeItem(lowCabinet, empty, brightRoom, brightCtx, [2.4, 0.25]);
check(underSill && Math.abs(underSill.x - 2.4) < 0.01 && underSill.z < 0.28,
  'Ein 85 cm hohes Möbel passt unter die 93 cm hohe Fensterbrüstung.');
const tallCabinet = item('wardrobe');
const besideSill = placeItem(tallCabinet, empty, brightRoom, brightCtx, [2.4, 0.25]);
check(besideSill && dist([besideSill.x, besideSill.z], [2.4, 0.25]) > 0.5,
  'Ein Hochschrank muss vom Fensterbereich weg ausweichen.');
for (const placed of [{ ...lowCabinet, ...underSill }, { ...tallCabinet, ...besideSill }]) {
  check(!detectCollisions({ ...empty, items: [placed] }, brightRoom, brightCtx).length,
    'Die Platzierung darf weder Raum noch Flügel verletzen.');
}

const chamferRoom = resolveRoom(createProjectRoom({ ...roomSetups[3], openings: [] }));
const diagonal = chamferRoom.segments[3];
const nearDiagonal = add(add(diagonal.a, mul(diagonal.dir, diagonal.length / 2)), mul(diagonal.normal, 0.2));
const bookshelf = item('bookshelf');
const onDiagonal = placeItem(bookshelf, empty, chamferRoom, buildCtx(chamferRoom, settings.userHeight), nearDiagonal);
check(onDiagonal && dot(rotY([0, 1], onDiagonal.rot), diagonal.normal) > 0.99
  && dist(localToWorld(onDiagonal, [0, 0]), nearDiagonal) < 0.1,
  'Das Regal soll sich an der Schräge ausrichten und in den Raum öffnen.');

const small = { ...base, width: 130, length: 130, template: 'bedroom' as const };
const smallRoom = resolveRoom(createProjectRoom(small));
check(!placeItem(item('bed'), empty, smallRoom, buildCtx(smallRoom, settings.userHeight)),
  'Ein zu großes Bett darf keinen Platzierungsvorschlag bekommen.');
const smallStarter = buildStarterPlan(small, smallRoom, settings);
check(smallStarter.skipped.includes('Bett') && smallStarter.skipped.includes('Nachttisch')
  && !smallStarter.plan.items.some(({ type }) => type === 'bed' || type === 'nightstand'),
  'Ein fehlendes Bett und sein fehlender Nachttisch müssen gemeldet werden.');

console.log('Platzierung an Wänden und Schrägen, Starteinrichtungen, Öffnungen und zu kleine Räume geprüft.');
