import { DEFAULT_ROOM, resolveRoom } from '../src/config/room';
import { createProjectRoom, getProjectSetup, newProjectSettings, openProjectWorkspace, projectWalls, validateProjectSetup, writeProjectWorkspace, type ProjectSetup } from '../src/core/projects';
import { EXPORT_FORMAT, normalizePlan, storage, type ExportFile } from '../src/core/store';
import { analyzePlan } from '../src/analysis/analysis';
import { buildStarterPlan } from '../src/layouts/starters';

function check(value: unknown, detail: string): asserts value {
  if (!value) throw new Error(detail);
}

const saved = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) },
});

const legacyPlan = { version: 1 as const, name: 'Alter Entwurf', items: [] };
storage.savePlan(legacyPlan);
storage.saveRoom({ ...DEFAULT_ROOM, ceilingHeight: 310 });
storage.saveVariants([{ id: 'legacy', name: 'Alte Variante', savedAt: '2026-01-01', plan: legacyPlan }]);
const { workspace, welcome } = openProjectWorkspace();
const wg = workspace.projects[0];
check(!welcome && wg.plan.name === legacyPlan.name && wg.room.ceilingHeight === 310 && wg.variants[0].id === 'legacy', 'Vorhandene WG-Daten müssen vollständig migriert werden.');

const setup: ProjectSetup = {
  name: 'Arbeitsraum', width: 440, length: 510, height: 260,
  shape: 'lShape', notchWidth: 140, notchLength: 150, template: 'office',
  openings: [
    { kind: 'door', wall: 4, offset: 30, width: 90, height: 205, sill: 0 },
    { kind: 'window', wall: 0, offset: 30, width: 120, height: 115, sill: 90 },
    { kind: 'window', wall: 0, offset: 165, width: 105, height: 115, sill: 90, hinge: 'end' },
  ],
};
check(validateProjectSetup(setup).length === 0, 'Der L-Grundriss muss gültig sein.');
check(projectWalls(setup).map((w) => w.length).join(',') === '300,150,140,360,440,510', 'Die Wandlängen müssen den Maßen entsprechen.');
const overlap = { ...setup, openings: [...setup.openings, { ...setup.openings[2], offset: 155 }] };
check(validateProjectSetup(overlap).some((error) => error.includes('anderen Öffnungen')), 'Überlappende Öffnungen müssen abgewiesen werden.');
const room = createProjectRoom(setup);
const resolved = resolveRoom(room);
check(Math.abs(resolved.area - 20.34) < 1e-8 && resolved.segments.length === 6 && resolved.openings.length === 3, 'Die aufgelöste Geometrie muss Maße und alle Öffnungen enthalten.');
check(new Set(resolved.openings.flatMap((op) => op.leaves.map((leaf) => leaf.id))).size === 3, 'Öffnungsflügel brauchen eindeutige IDs.');
check(JSON.stringify(getProjectSetup(setup.name, room)?.openings) === JSON.stringify(setup.openings), 'Geometrie und Öffnungen müssen im Assistenten erneut bearbeitbar sein.');

const settings = newProjectSettings();
const { plan, skipped } = buildStarterPlan(setup, resolved, settings);
check(skipped.length === 0 && plan.items.length === 3, 'Die gewählte Starteinrichtung muss eingerichtet werden.');
const report = analyzePlan(plan, resolved, settings);
check(report.ergo && report.checks.filter((c) => c.label.startsWith('Fenster')).length === 2, 'Eigene Fenster und Arbeitsplätze müssen analysiert werden.');

workspace.projects.push({ id: 'office', name: setup.name, room, plan, settings, variants: [] });
workspace.activeId = 'office';
check(writeProjectWorkspace(workspace), 'Projekte müssen gespeichert werden.');
const loaded = openProjectWorkspace().workspace;
check(loaded.projects.length === 2 && loaded.activeId === 'office' && loaded.projects[0].plan.name === legacyPlan.name, 'Speicherung und Neuladen müssen Projekte unabhängig erhalten.');
const file: ExportFile = { format: EXPORT_FORMAT, version: 1, exportedAt: '2026-01-01', projectName: setup.name, room, plan, settings };
const parsed = JSON.parse(JSON.stringify(file)) as ExportFile;
check(resolveRoom(parsed.room).openings.length === 3 && normalizePlan(parsed.plan).items[0].type === 'writingDesk', 'Geometrie und neue Möbeltypen müssen JSON-kompatibel sein.');
console.log('WG-Migration, Projektspeicher, L-Grundriss, Öffnungen, Starteinrichtung und JSON geprüft.');
