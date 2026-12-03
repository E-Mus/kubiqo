import { DEFAULT_ROOM, resolveRoom } from '../src/config/room';
import { createExampleProject, createProjectRoom, getProjectSetup, newProjectSettings, openProjectWorkspace, projectWalls, validateProjectSetup, writeProjectWorkspace, type ProjectSetup } from '../src/core/projects';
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
const slanted: ProjectSetup = {
  name: 'Schräge', width: 390, length: 475, height: 302, shape: 'chamfer', notchWidth: 106, notchLength: 70, template: 'empty',
  openings: [
    { kind: 'window', wall: 0, offset: 50, width: 120, height: 190, sill: 85, leaves: 2 },
    { kind: 'door', wall: 3, offset: 18, width: 90, height: 210, sill: 0, hinge: 'start' },
  ],
};
check(validateProjectSetup(slanted).length === 0, 'Der Grundriss mit Schräge muss gültig sein.');
check(projectWalls(slanted).map((w) => Math.round(w.length)).join(',') === '390,475,284,127,405', 'Die Wandlängen mit Schräge müssen den Maßen entsprechen.');
const slantedRoom = resolveRoom(createProjectRoom(slanted));
check(Math.abs(slantedRoom.area - (3.9 * 4.75 - 1.06 * 0.7 / 2)) < 1e-6 && slantedRoom.segments.length === 5, 'Die Schräge muss die Fläche um das Eckdreieck verkleinern.');
check(slantedRoom.openings[0].leaves.length === 2 && slantedRoom.openings[1].segment === 3, 'Zweiflügelige Fenster und Türen in der Schräge müssen aufgelöst werden.');
check(JSON.stringify(getProjectSetup('Schräge', createProjectRoom(slanted))?.notchWidth) === '106', 'Die Schräge muss im Assistenten erneut bearbeitbar sein.');
check(validateProjectSetup({ ...slanted, notchWidth: 360 }).some((e) => e.includes('Schräge')), 'Eine zu große Schräge muss abgewiesen werden.');

saved.clear();
const fresh = openProjectWorkspace();
check(fresh.welcome && fresh.workspace.projects.map((p) => p.name).join('|') === 'Beispiel: Altbau-Loft mit Balkon|Beispiel: Plattenbude mit Schräge', 'Beim ersten Start müssen die benannten Beispielprojekte angelegt werden.');
const [wgExample, olliExample] = fresh.workspace.projects;
check(wgExample.variants.map((v) => v.name).join('|') === 'Begehbarer Kleiderschrank|Studio|Tunnel|Am Fenster' && wgExample.plan.origin === wgExample.variants[0].id, 'Das WG-Beispiel muss genau die ausgewählten Varianten enthalten.');
check(olliExample.variants.length === 4 && olliExample.room.shape === 'chamfer', 'Das Olli-Beispiel muss Schräge und Varianten enthalten.');
for (const project of fresh.workspace.projects) {
  const room = resolveRoom(project.room);
  for (const v of project.variants) {
    const r = analyzePlan(v.plan, room, settings);
    check(r.collisions.length === 0 || project.room.layout !== 'custom', `${project.name} · ${v.name}: ${r.collisions.length} Kollisionen`);
  }
}
check(createExampleProject('olli')!.id !== olliExample.id && !createExampleProject('fehlt'), 'Beispiele müssen als neue Kopie hinzugefügt werden.');

console.log('WG-Migration, Beispielprojekte, Projektspeicher, L-Grundriss, Schräge, Öffnungen, Starteinrichtung und JSON geprüft.');
