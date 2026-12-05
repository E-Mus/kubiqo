import { analyzePlan } from '../src/analysis/analysis';
import { PASSAGE } from '../src/config/defaults';
import { resolveRoom } from '../src/config/room';
import { createProjectRoom, newProjectSettings, projectWalls, type ProjectSetup } from '../src/core/projects';
import type { FurnitureType, ItemState, PlanState } from '../src/core/types';
import { getDef, withDefaults } from '../src/furniture/registry';
import { generateVariants, type GeneratorRequest } from '../src/generator/generate';
import { evaluateCandidate } from '../src/generator/score';

const { deepEqual } = (await import('node:assert/strict' as string)) as {
  deepEqual(actual: unknown, expected: unknown, message: string): void;
};

function check(value: unknown, reason: string): asserts value {
  if (!value) throw new Error(reason);
}

function fixtureRoom(setup: Partial<ProjectSetup>) {
  return resolveRoom(createProjectRoom({
    name: 'Generatorprüfung', width: 540, length: 560, height: 270, template: 'empty', openings: [], ...setup,
  }));
}

function furniture(type: FurnitureType, x: number, z: number, overrides: Partial<ItemState> = {}): ItemState {
  return {
    id: type, type, name: getDef(type).defaultName, x, z, y: 0, rot: 0, visible: true, locked: false,
    params: withDefaults(type, {}), ...overrides,
  };
}

const settings = newProjectSettings();
const emptyPlan: PlanState = { version: 1, name: 'Entwurf', items: [] };
const locked = furniture('cabinet', 0.65, 0.65, { locked: true });
const hidden = furniture('floorLamp', -2, -2, { visible: false });
const office: PlanState = {
  ...emptyPlan,
  items: [locked, hidden, furniture('writingDesk', 2.2, 1.7), furniture('officeChair', 2.2, 2.5, { rot: Math.PI }), furniture('bookshelf', 4.5, 1)],
};
const options = { settings, seed: 479, count: 3, weights: { space: 3, daylight: 2, seating: 1 } };
const cases: { label: string; input: GeneratorRequest; required: FurnitureType[] }[] = [
  {
    label: 'Rechteck mit Tür und Fenster',
    input: {
      ...options, plan: office, template: 'current',
      room: fixtureRoom({
        shape: 'rectangle', openings: [
          { kind: 'door', wall: 2, offset: 120, width: 90, sill: 0, height: 205 },
          { kind: 'window', wall: 0, offset: 145, width: 135, sill: 100, height: 115 },
        ],
      }),
    },
    required: ['cabinet', 'writingDesk', 'officeChair', 'bookshelf'],
  },
  {
    label: 'L-Grundriss mit Tür und Fenster',
    input: {
      ...options, plan: emptyPlan, template: 'bedroom',
      room: fixtureRoom({
        shape: 'lShape', width: 590, notchWidth: 140, notchLength: 145, openings: [
          { kind: 'door', wall: 4, offset: 110, width: 90, sill: 0, height: 205 },
          { kind: 'window', wall: 0, offset: 135, width: 125, sill: 95, height: 120 },
        ],
      }),
    },
    required: ['bed', 'wardrobe', 'nightstand'],
  },
  {
    label: 'Schräge ohne Öffnungen',
    input: {
      ...options, plan: emptyPlan, template: 'living',
      room: fixtureRoom({ shape: 'chamfer', notchWidth: 120, notchLength: 75 }),
    },
    required: ['couch', 'coffeeTable', 'floorLamp'],
  },
];

const warmupStart = performance.now();
generateVariants({ ...cases[0].input, count: 1 });
console.log(`Aufwärmlauf ${Math.round(performance.now() - warmupStart)} ms`);

for (const [index, { label, input, required }] of cases.entries()) {
  const original = structuredClone(input.plan);
  let latestProgress = -1;
  let finished = false;
  const start = performance.now();
  const variants = generateVariants(input, (completed, total) => {
    check(completed >= latestProgress && completed <= total, `${label}: ungültiger Fortschritt.`);
    latestProgress = completed;
    finished = completed === total;
  });
  const duration = Math.round(performance.now() - start);
  check(finished, `${label}: die Fortschrittsanzeige muss den Abschluss erreichen.`);
  check(variants.length === input.count, `${label}: erwartet ${input.count} Vorschläge, erhalten ${variants.length}.`);
  check(new Set(variants.map((variant) => variant.signature)).size === variants.length, `${label}: Signaturen müssen unterschiedlich sein.`);
  const geometry = new Set(variants.map(({ plan }) => JSON.stringify(plan.items.filter((item) => item.visible).map((item) => (
    [item.type, item.x, item.z, item.rot]
  )))));
  check(geometry.size === variants.length, `${label}: die Vorschläge sollen sich räumlich unterscheiden.`);
  for (const [position, { plan, score, reasons }] of variants.entries()) {
    check(score >= 0 && score <= 100 && reasons.length > 0, `${label}: jeder Vorschlag braucht eine Wertung und Begründung.`);
    check(position === 0 || variants[position - 1].score >= score, `${label}: Vorschläge müssen nach Wertung sortiert sein.`);
    check(required.every((type) => plan.items.some((item) => item.visible && item.type === type)), `${label}: Ein Vorschlag lässt ein erforderliches Möbel aus.`);
    for (const item of original.items.filter((entry) => entry.locked || !entry.visible)) {
      deepEqual(plan.items.find((candidate) => candidate.id === item.id), item, `${label}: gesperrte und ausgeblendete Möbel müssen identisch bleiben.`);
    }
    const analysis = analyzePlan(plan, input.room, input.settings);
    check(analysis.collisions.length === 0, `${label}: Kollisionsfreigabe fehlgeschlagen.`);
    check(!analysis.warnings.some((warning) => warning.severity === 'error'), `${label}: Vorschlag hat einen Analysefehler.`);
    check(analysis.targets.every((target) => target.reachable && target.width >= 0.75 * (target.need ?? PASSAGE.tight)), `${label}: Zugänge müssen erreichbar bleiben.`);
  }
  deepEqual(input.plan, original, `${label}: der Generator darf den Ausgangsplan nicht verändern.`);
  console.log(`${label}, ${variants.length} Vorschläge in ${duration} ms`);
  if (index === 0) {
    deepEqual(generateVariants(input), variants, 'Der gleiche Seed muss in demselben Raum dieselben Vorschläge liefern.');
  }
}

const noSpace = fixtureRoom({ width: 100, length: 100 });
check(generateVariants({ ...options, room: noSpace, plan: emptyPlan, template: 'bedroom' }).length === 0, 'Ein 1-m²-Raum hat keinen vollständigen Schlafzimmerentwurf.');
const collisionPlan: PlanState = { ...office, items: [locked, { ...locked, id: 'cabinet-collision' }] };
check(!evaluateCandidate(collisionPlan, cases[0].input.room, settings, options.weights), 'Ein kollidierender Vorschlag muss vor der Bewertung ausscheiden.');
const roomWithoutWindow = cases[2].input.room;
deepEqual(
  evaluateCandidate(emptyPlan, roomWithoutWindow, settings, { space: 0, daylight: 1, seating: 1 }),
  evaluateCandidate(emptyPlan, roomWithoutWindow, settings, { space: 1, daylight: 0, seating: 0 }),
  'Ohne messbaren Fensterbezug oder Sitzplatz muss die Bewertung auf die freie Fläche zurückfallen.',
);
console.log('Seed, Kollisionen, Laufwege, gesperrte und ausgeblendete Möbel sowie unlösbare Räume geprüft.');

const forms = [
  { shape: 'rectangle' },
  { shape: 'lShape', notchWidth: 165, notchLength: 150 },
  { shape: 'chamfer', notchWidth: 130, notchLength: 100 },
] as const;
let combinations = 0, slowest = 0;
for (const form of forms) {
  const setup: ProjectSetup = { name: 'Generatorprüfung', width: 530, length: 550, height: 270, openings: [], template: 'empty', ...form };
  const walls = projectWalls(setup);
  const glass = { kind: 'window', height: 110, sill: 90, width: 92 } as const;
  const openings: ProjectSetup['openings'][] = [
    [],
    [{ ...glass, wall: 0, offset: 75 }, { kind: 'door', wall: form.shape === 'lShape' ? 4 : 2, offset: 46, width: 90, height: 205, sill: 0 }],
    walls.map(({ length }, wall) => ({ ...glass, wall, offset: (length - glass.width) / 2 })),
  ];
  for (const [openingSet, set] of openings.entries()) {
    const room = fixtureRoom({ ...setup, openings: set });
    for (const template of ['bedroom', 'living', 'office', 'shared'] as const) {
      const start = performance.now();
      const result = generateVariants({ ...options, plan: emptyPlan, room, template });
      const elapsed = performance.now() - start;
      const label = `${form.shape}, Öffnungssatz ${openingSet + 1}, ${template}`;
      check(result.length === 3 && new Set(result.map(({ signature }) => signature)).size === 3,
        `${label}: erwartet 3 verschiedene Vorschläge, erhalten ${result.length}.`);
      check(elapsed < 5000, `${label}: Zeitgrenze überschritten (${Math.round(elapsed)} ms).`);
      check(result.every(({ plan }) => !analyzePlan(plan, room, settings).warnings.some(({ severity }) => severity === 'error')),
        `${label}: Vorschlag mit Analysefehler.`);
      combinations++;
      slowest = Math.max(slowest, elapsed);
    }
  }
}
console.log(`${combinations} Raum-/Öffnungs-/Vorlagen-Kombinationen · längster Fall ${Math.round(slowest)} ms`);
