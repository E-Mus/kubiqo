import { DEFAULT_ROOM, resolveRoom } from '../src/config/room';
import { apartmentWorkspace, parseProjectBackup, restoreProjectBackup, serializeProjectBackup } from '../src/core/projectBackup';
import { makeProjectLink, readProjectLink } from '../src/core/projectShare';
import { createExampleProject, createProjectRoom, getProjectSetup, moveOpeningToContour, newProjectSettings, openProjectWorkspace, projectWalls, validateProjectSetup, writeProjectWorkspace, type ProjectSetup } from '../src/core/projects';
import { EXPORT_FORMAT, normalizePlan, storage, type ExportFile } from '../src/core/store';
import { analyzePlan, buildCtx } from '../src/analysis/analysis';
import { CELL } from '../src/analysis/clearance';
import { boxesOverlap, fixtureWorldBoxes, itemWorldBoxes } from '../src/collision/collision';
import type { ItemState } from '../src/core/types';
import { EXAMPLE_PROJECTS } from '../src/projects/examples';
import { buildStarterPlan } from '../src/layouts/starters';
import { placeItem } from '../src/layouts/placement';
import { withDefaults } from '../src/furniture/registry';
import { ceilingAt, ceilingProfile } from '../src/room/construction';
import { openWorkspaceStorage, type WorkspaceRecord } from '../src/core/workspaceStorage';

const { deepEqual, throws } = (await import('node:assert/strict' as string)) as {
  deepEqual(actual: unknown, expected: unknown, message: string): void;
  throws(operation: () => unknown, expected: RegExp, message: string): void;
};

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

const roofSetup: ProjectSetup = {
  name: 'Dachzimmer', width: 400, length: 500, height: 280, shape: 'rectangle', template: 'empty',
  openings: [{ kind: 'door', wall: 2, offset: 20, width: 90, sill: 0, height: 205 }],
};
const roofConfig = {
  ...createProjectRoom(roofSetup),
  roofSlopes: [{ wall: 0, kneeHeight: 110, angle: 45 }],
  fixtures: [
    { kind: 'column' as const, x: 200, z: 280, width: 36, depth: 36, y: 0, height: 250, angle: 0 },
    { kind: 'radiator' as const, x: 350, z: 370, width: 75, depth: 12, y: 15, height: 50, angle: 0 },
    { kind: 'niche' as const, x: 150, z: 500, width: 80, depth: 8, y: 40, height: 120, angle: 0 },
    { kind: 'ceilingOutlet' as const, x: 100, z: 75, width: 8, depth: 8, y: 0, height: 3, angle: 0 },
  ],
};
const roofRoom = resolveRoom(roofConfig);
check(!roofRoom.constructionErrors.length && roofRoom.fixtures.length === 4, 'Schrägen und feste Bauteile müssen räumlich aufgelöst werden.');
const profile = ceilingProfile(roofRoom, [2, 0], [2, 5]);
check(profile.length === 3 && Math.abs(profile[1].t - 0.34) < 1e-8 && ceilingAt(roofRoom, [2, 0]) === 1.1,
  'Die Dachschräge muss exakt am Kniestock beginnen und auf Höhe der flachen Decke enden.');
check(roofRoom.fixtures[2].recess?.wall === 2 && roofRoom.fixtures[2].z > 5 && roofRoom.fixtures[3].y < 1.9,
  'Nischen werden in der Wand ausgespart und Deckenauslässe sitzen auf der lokalen Höhe.');
const roofSettings = newProjectSettings();
const ctx = buildCtx(roofRoom, roofSettings.userHeight);
const roofWardrobe: ItemState = {
  id: 'schrank', type: 'wardrobe', name: 'Schrank', x: 2, z: 0.6, y: 0, rot: 0, visible: true, locked: false,
  params: withDefaults('wardrobe', { width: 1.2, depth: 0.55, height: 2.2 }),
};
const conflictPlan = { ...legacyPlan, items: [roofWardrobe, { ...roofWardrobe, id: 'an-stütze', x: 2, z: 2.8 }] };
const roofAnalysis = analyzePlan(conflictPlan, roofRoom, roofSettings);
check(roofAnalysis.collisions.some(({ kind, itemIds }) => kind === 'ceiling' && itemIds.includes('schrank')) &&
  roofAnalysis.collisions.some(({ kind, itemIds }) => kind === 'fixture' && itemIds.includes('an-stütze')),
  'Dachschrägen und feste Bauteile müssen eigenständig Kollisionen auslösen.');
const loftBed: ItemState = {
  ...roofWardrobe, type: 'loftBed', id: 'hochbett-dach', name: 'Hochbett', z: 1.6,
  params: withDefaults('loftBed', {}),
};
const loftReport = analyzePlan({ ...legacyPlan, items: [loftBed] }, roofRoom, roofSettings);
check(loftReport.checks.some(({ id, severity }) => id === 'headroom-hochbett-dach' && severity !== 'ok'),
  'Die Analyse muss die niedrigste Höhe über der Hochbettmatratze erkennen.');
const { grid } = roofAnalysis;
const blockedAt = (x: number, z: number) => grid.blocked[Math.floor((x - grid.x0) / CELL) + grid.nx * Math.floor((z - grid.z0) / CELL)];
check(blockedAt(0.7, 0.4) === 1 && blockedAt(0.7, 3) === 0 && blockedAt(2, 2.8) === 1,
  'Das Laufwegraster muss sowohl fehlende Kopfhöhe als auch feste Hindernisse berücksichtigen.');
const safe = placeItem(roofWardrobe, legacyPlan, roofRoom, ctx, [3.7, 3.6], { checkRoutes: false });
check(safe, 'Der Schrank soll trotz Dachschräge und Einbauten einen Platz finden.');
const safeBoxes = itemWorldBoxes({ ...roofWardrobe, ...safe }, ctx);
check(safeBoxes.every((box) => box.corners.every((point) => roofRoom.roofPlanes.length > 0 && ceilingAt(roofRoom, point) + 0.003 >= box.yMax) &&
  fixtureWorldBoxes(roofRoom, 'radiator').every((radiator) => boxesOverlap(box, radiator) === 0)),
  'Die automatische Platzierung muss unter die Dachschräge passen und Abstand zum Heizkörper lassen.');
const roofBackup = { version: 1 as const, activeId: 'dach', projects: [{
  id: 'dach', room: roofConfig, name: roofSetup.name, settings: roofSettings, plan: legacyPlan, variants: [],
}] };
deepEqual(parseProjectBackup(serializeProjectBackup(roofBackup)).projects[0].room.fixtures, roofConfig.fixtures,
  'Sicherungen müssen feste Bauteile verlustfrei erhalten.');
const badRoof = { ...roofConfig, roofSlopes: [{ wall: 2, kneeHeight: 110, angle: 45 }] };
check(resolveRoom(badRoof).constructionErrors.some((issue) => issue.includes('schneidet die Öffnung')),
  'Eine Dachschräge darf sich nicht mit einer Tür überschneiden.');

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
const link = new URL(await makeProjectLink(file, 'https://example.test/planer/?ansicht=1#alter-link'));
check(link.search === '?ansicht=1' && /^#p=[\w-]+$/.test(link.hash), 'Projektlinks sollen nur das URL-Fragment belegen.');
deepEqual((await readProjectLink(link.hash)).project, parsed, 'Der Projektlink muss Raum, Varianten und Einrichtung verlustfrei übertragen.');
let invalidLinkRejected = false;
try { await readProjectLink('#p=ungültig!'); } catch { invalidLinkRejected = true; }
check(invalidLinkRejected, 'Beschädigte Fragmente müssen abgewiesen werden.');

const freeOutline: ProjectSetup = {
  name: 'Freier Grundriss', width: 440, length: 510, height: 260, shape: 'polygon', template: 'empty',
  polygon: [[0, 0], [440, 0], [440, 510], [170, 510], [170, 365], [0, 365]],
  openings: [
    { kind: 'door', style: 'sliding', wall: 1, offset: 140, width: 95, height: 205, sill: 0 },
    { kind: 'window', style: 'tiltTurn', wall: 0, offset: 130, width: 100, height: 120, sill: 90, leaves: 2 },
    { kind: 'door', style: 'outward', wall: 2, offset: 30, width: 90, height: 205, sill: 0 },
    { kind: 'door', style: 'passage', wall: 5, offset: 30, width: 100, height: 205, sill: 0 },
  ],
};
const freeRoom = createProjectRoom(freeOutline);
const freeModel = resolveRoom(freeRoom);
deepEqual(getProjectSetup(freeOutline.name, freeRoom)?.polygon, freeOutline.polygon, 'Ein freier konkaver Grundriss muss bearbeitbar bleiben.');
check(Math.abs(freeModel.area - 19.975) < 1e-8, 'Die Innenfläche muss die Aussparung berücksichtigen.');
const [sliding, tiltTurn, outward, passage] = freeModel.openings;
check(sliding.leaves[0].slide?.[1] === -0.95 && sliding.leaves[0].openAngle === 0, 'Das Schiebetürblatt muss parallel zur Wand laufen.');
check(tiltTurn.leaves.length === 2 && tiltTurn.leaves.every((leaf) => leaf.tiltAngle), 'Ein zweiflügeliges Drehkippfenster benötigt zwei gekippte Flügel.');
check(!outward.leaves[0].checkCollision && outward.leaves[0].openAngle > 0 && passage.leaves.length === 0, 'Außenanschlag und offener Durchgang brauchen passende Flügelmodelle.');
check(validateProjectSetup({ ...freeOutline, polygon: [[0, 0], [440, 510], [440, 0], [0, 510]] }).length > 0, 'Eine sich kreuzende Kontur muss abgewiesen werden.');
const shortenedContour: ProjectSetup = { ...freeOutline, polygon: [[0, 0], [440, 0], [440, 510], [0, 510]], openings: [] };
const reattached = moveOpeningToContour(freeOutline.openings[3], freeRoom.polygon, shortenedContour.polygon!);
check(reattached.wall === 3 && reattached.offset > freeOutline.openings[3].offset, 'Eine Öffnung soll bei geänderter Kontur möglichst nah an ihrem bisherigen Mittelpunkt bleiben.');
const movedRoom = createProjectRoom(shortenedContour, { ...freeRoom, surfaces: { wallAccents: { 5: '#285445' } } });
check(movedRoom.surfaces?.wallAccents?.[3] === '#285445', 'Eine Akzentwand soll nach dem Umzeichnen an der nächstgelegenen Wand bleiben.');
const slanted: ProjectSetup = {
  name: 'Schräge', width: 480, length: 560, height: 285, shape: 'chamfer', notchWidth: 140, notchLength: 105, template: 'empty',
  openings: [
    { kind: 'window', wall: 0, offset: 50, width: 120, height: 190, sill: 85, leaves: 2 },
    { kind: 'door', wall: 3, offset: 18, width: 90, height: 210, sill: 0, hinge: 'start' },
  ],
};
check(validateProjectSetup(slanted).length === 0, 'Der Grundriss mit Schräge muss gültig sein.');
check(projectWalls(slanted).map((w) => Math.round(w.length)).join(',') === '480,560,340,175,455', 'Die Wandlängen mit Schräge müssen den Maßen entsprechen.');
const slantedRoom = resolveRoom(createProjectRoom(slanted));
check(Math.abs(slantedRoom.area - (4.8 * 5.6 - 1.4 * 1.05 / 2)) < 1e-6 && slantedRoom.segments.length === 5, 'Die Schräge muss die Fläche um das Eckdreieck verkleinern.');
check(slantedRoom.openings[0].leaves.length === 2 && slantedRoom.openings[1].segment === 3, 'Zweiflügelige Fenster und Türen in der Schräge müssen aufgelöst werden.');
check(JSON.stringify(getProjectSetup('Schräge', createProjectRoom(slanted))?.notchWidth) === '140', 'Die Schräge muss im Assistenten erneut bearbeitbar sein.');
check(validateProjectSetup({ ...slanted, notchWidth: 460 }).some((e) => e.includes('Schräge')), 'Eine zu große Schräge muss abgewiesen werden.');

saved.clear();
const fresh = openProjectWorkspace();
check(fresh.welcome && fresh.workspace.projects.map((p) => p.name).join('|') === EXAMPLE_PROJECTS.map(({ name }) => name).join('|'), 'Beim ersten Start müssen die benannten Beispielprojekte angelegt werden.');
const [wgExample, olliExample] = fresh.workspace.projects;
check(wgExample.variants.length === 4 && wgExample.variants[0].name === 'Studio', 'Die Studio-Demo muss vier Varianten enthalten.');
check(wgExample.plan.origin === wgExample.variants[0].id && wgExample.plan.name === 'Studio', 'Das Beispiel muss mit Studio öffnen.');
check(olliExample.variants.length === 4 && olliExample.room.shape === 'chamfer', 'Das zweite Beispiel muss eine schräge Ecke und vier Varianten enthalten.');
for (const project of fresh.workspace.projects) {
  const room = resolveRoom(project.room);
  for (const v of project.variants) {
    const r = analyzePlan(v.plan, room, settings);
    check(r.collisions.length === 0 || project.room.layout !== 'custom', `${project.name} · ${v.name}: ${r.collisions.length} Kollisionen`);
  }
}
const [studio, wardrobe, tunnel, window] = wgExample.variants;
const previousWgVariants = [wardrobe, studio, tunnel, window];
const previousWgPlan = wardrobe.plan;
check(writeProjectWorkspace({
  ...fresh.workspace,
  projects: [{ ...wgExample, plan: previousWgPlan, variants: previousWgVariants }, olliExample],
}), 'Das bisherige WG-Beispiel muss gespeichert werden.');
const reopenedWg = openProjectWorkspace().workspace.projects[0];
check(reopenedWg.plan.origin === previousWgPlan.origin && reopenedWg.variants.map((v) => v.id).join('|') === previousWgVariants.map(({ id }) => id).join('|'), 'Beim Neuladen müssen der gespeicherte Entwurf und seine Varianten erhalten bleiben.');
const newWg = createExampleProject(EXAMPLE_PROJECTS[0].id);
check(newWg && newWg.id !== wgExample.id && newWg.plan.name === 'Studio', 'Eine nachträglich hinzugefügte WG-Kopie muss mit Studio öffnen.');
check(createExampleProject(EXAMPLE_PROJECTS[1].id)!.id !== olliExample.id && !createExampleProject('fehlt'), 'Beispiele müssen als neue Kopie hinzugefügt werden.');

const archivedUserPlan = { ...structuredClone(previousWgPlan), origin: 'user-saved', name: 'Älterer Entwurf' };
const archivedUserVariant = { id: 'user-saved', name: archivedUserPlan.name, savedAt: '2026-01-02T12:00:00.000Z', plan: archivedUserPlan };
check(writeProjectWorkspace({
  ...fresh.workspace,
  projects: [{ ...wgExample, plan: archivedUserPlan, variants: [...previousWgVariants, archivedUserVariant] }, olliExample],
}), 'Benutzerentwürfe müssen gespeichert werden.');
const preserved = openProjectWorkspace().workspace.projects[0];
check(preserved.plan.origin === archivedUserVariant.id && preserved.variants.some(({ id }) => id === archivedUserVariant.id),
  'Bereits gespeicherte Benutzerentwürfe müssen beim Wechsel auf öffentliche Beispiele erhalten bleiben.');

const backupWorkspace = { ...fresh.workspace, activeId: olliExample.id };
const backupText = serializeProjectBackup(backupWorkspace);
const backup = parseProjectBackup(backupText);
deepEqual(JSON.parse(serializeProjectBackup(backup)), JSON.parse(backupText), 'Die Sicherung muss Räume, Einrichtungsstände, Varianten und Einstellungen erhalten.');

const damagedBackup = JSON.parse(backupText);
damagedBackup.workspace.projects[1].variants[1].plan.items[0].type = 'unbekanntes-moebel';
const beforeImport = [...saved];
throws(() => parseProjectBackup(JSON.stringify(damagedBackup)), /Projekt 2, Variante 2/, 'Auch jede Nebenvariante muss vor der Wiederherstellung geprüft werden.');
deepEqual([...saved], beforeImport, 'Eine ungültige Sicherung darf den Speicherstand nicht verändern.');

const productBackup = structuredClone(backup);
const product = productBackup.projects[1].variants[0].plan.items[0];
product.meta = { price: 99.95, url: 'https://example.com/produkt?a=1', note: 'Mustertext' };
deepEqual(parseProjectBackup(serializeProjectBackup(productBackup)).projects[1].variants[0].plan.items[0].meta,
  product.meta, 'Die Sicherung muss Produktdaten auch in gespeicherten Varianten behalten.');
for (const badMeta of [{ price: -1 }, { url: 'javascript:alert(1)' }, { note: 'x'.repeat(801) }]) {
  product.meta = badMeta;
  throws(() => parseProjectBackup(serializeProjectBackup(productBackup)), /Projekt 2, Variante 1.*Produktlink/,
    'Ungültige Produktdaten müssen im Sicherungsimport abgelehnt werden.');
  throws(() => normalizePlan(productBackup.projects[1].variants[0].plan, true), /Produktlink/,
    'Ungültige Produktdaten müssen im Projektimport abgelehnt werden.');
  check(!normalizePlan(productBackup.projects[1].variants[0].plan).items[0].meta,
    'Fehlerhafte Produktdaten aus älteren Browserständen dürfen das Laden des Plans nicht verhindern.');
}

const restored = restoreProjectBackup(fresh.workspace, backup);
const { projects: restoredProjects, activeId: restoredId } = restored.workspace;
check(restored.restoredCount === 2 && restoredProjects.length === 4 && new Set(restoredProjects.map((p) => p.id)).size === 4, 'Die Wiederherstellung muss alle Projekte mit eindeutigen Kennungen hinzufügen.');
deepEqual(restoredProjects.slice(0, 2), fresh.workspace.projects, 'Vorhandene Projekte müssen beim Wiederherstellen erhalten bleiben.');
const restoredActive = restoredProjects.find((p) => p.id === restoredId);
check(restoredActive && restoredActive.id !== olliExample.id, 'Das aktive Projekt der Sicherung muss auf die neue Kopie zeigen.');
deepEqual({ ...restoredActive, id: olliExample.id }, backup.projects[1], 'Varianten und Einstellungen müssen auch bei einem Konflikt der Projektkennung erhalten bleiben.');
check(writeProjectWorkspace(restored.workspace), 'Wiederhergestellte Projekte müssen gespeichert werden.');
const reopenedBackup = openProjectWorkspace().workspace;
check(reopenedBackup.activeId === restoredId && reopenedBackup.projects.length === 4, 'Wiederhergestellte Projekte und das aktive Projekt müssen nach dem Neuladen erhalten bleiben.');

const apartment = { id: 'wohnung-test', name: 'Testwohnung', roomIds: [wgExample.id, olliExample.id] };
const withApartment = { ...restored.workspace, apartments: [apartment] };
const selection = apartmentWorkspace(withApartment, apartment.id);
check(selection && selection.activeId === wgExample.id && selection.projects.length === 2,
  'Die Wohnungssicherung muss nur ihre Räume enthalten und einen davon öffnen.');
const parsedApartment = parseProjectBackup(serializeProjectBackup(selection));
deepEqual(JSON.parse(serializeProjectBackup(parsedApartment)), JSON.parse(serializeProjectBackup(selection)),
  'Eine Wohnungssicherung muss Raumzuordnungen und alle Varianten erhalten.');
const importedApartment = restoreProjectBackup(withApartment, parsedApartment).workspace;
deepEqual(importedApartment.apartments?.[0], apartment, 'Die vorhandene Wohnung muss beim Import erhalten bleiben.');
const apartmentCopy = importedApartment.apartments?.[1];
check(apartmentCopy && apartmentCopy.id !== apartment.id && apartmentCopy.roomIds[0] === importedApartment.activeId,
  'Der Wohnungsimport muss Wohnung und Räume mit neuen Kennungen verknüpfen.');
deepEqual(apartmentCopy.roomIds, importedApartment.projects.slice(-2).map((project) => project.id),
  'Die importierte Wohnung darf nur die importierten Räume enthalten.');
deepEqual(importedApartment.projects.at(-1)?.variants, parsedApartment.projects[1].variants,
  'Varianten des zweiten Raums müssen beim Wohnungsimport erhalten bleiben.');
for (const roomId of ['fehlt', apartment.roomIds[0]]) {
  const invalidApartment = { ...apartment, roomIds: [...apartment.roomIds, roomId] };
  throws(() => parseProjectBackup(serializeProjectBackup({ ...selection, apartments: [invalidApartment] })),
    /Wohnung 1.*Raum fehlt oder wurde mehrfach zugeordnet/, 'Fehlende oder doppelt zugeordnete Räume müssen abgelehnt werden.');
}

const recoveryMap = new Map<string, string>();
const recovery = {
  getItem: (key: string) => recoveryMap.get(key) ?? null,
  setItem: (key: string, value: string) => { recoveryMap.set(key, value); },
  removeItem: (key: string) => { recoveryMap.delete(key); },
};
const revision = (record: WorkspaceRecord | undefined) => record ? `${record.writer}/${record.sequence}` : null;
let nativeRecord: WorkspaceRecord | undefined;
let writeBlocked = false;
let requestsForPersistence = 0;
const database = {
  read: async () => structuredClone(nativeRecord),
  write: async (record: WorkspaceRecord, expected: string | null) => {
    if (writeBlocked) throw new Error('Test: IndexedDB ist schreibgeschützt');
    if (revision(nativeRecord) !== expected) return false;
    nativeRecord = structuredClone(record);
    return true;
  },
};
const storeOptions = {
  database: async () => database,
  recovery,
  storageManager: { persisted: async () => false, persist: async () => { requestsForPersistence++; return true; } },
};

const oldLocalProjects = [...saved];
const firstOpen = await openWorkspaceStorage(storeOptions);
check(firstOpen.store.status().backend === 'indexedDB' && firstOpen.workspace.activeId === restoredId,
  'IndexedDB muss die aktuelle Projektauswahl samt bisherigem Inhalt übernehmen.');
deepEqual([...saved], oldLocalProjects, 'Die Migration darf den bisherigen lokalen Speicher nicht löschen.');

const secondTab = await openWorkspaceStorage(storeOptions);
const changed = structuredClone(firstOpen.workspace);
changed.projects[0].name = 'In IndexedDB gespeichert';
changed.apartments = [apartment];
check(await firstOpen.store.save(changed, 'change'), 'Änderungen müssen in IndexedDB gespeichert werden.');
check(requestsForPersistence === 1 && firstOpen.store.status(Date.now() + 15 * 86400000).backupSuggested,
  'Die App fragt dauerhaften Speicher einmal an und erinnert nach 14 Tagen mit ungesicherten Änderungen.');
check(await firstOpen.store.save(changed, 'backup') && !firstOpen.store.status(Date.now() + 15 * 86400000).backupSuggested,
  'Eine aktuelle Sicherung muss den Hinweis zurücksetzen.');
check(!await secondTab.store.save(secondTab.workspace, 'change') && secondTab.store.status().problem === 'conflict',
  'Ein später schreibender Tab darf einen neueren Projektstand nicht überschreiben.');

writeBlocked = true;
changed.projects[0].name = 'Im Ersatzspeicher gespeichert';
check(await firstOpen.store.save(changed, 'change') && firstOpen.store.status().backend === 'localStorage',
  'Bei gesperrtem IndexedDB muss der lokale Ersatzspeicher übernehmen.');
const offline = await openWorkspaceStorage({ ...storeOptions, database: async () => undefined });
check(offline.workspace.projects[0].name === changed.projects[0].name && offline.store.status().backend === 'localStorage',
  'Der Ersatzspeicher muss nach einem Neuladen lesbar bleiben.');
writeBlocked = false;
const recovered = await openWorkspaceStorage(storeOptions);
check(recovered.workspace.projects[0].name === changed.projects[0].name && recovered.store.status().backend === 'indexedDB',
  'Der zuletzt gespeicherte Ersatzstand muss beim Wiederöffnen in IndexedDB übernommen werden.');
deepEqual(recovered.workspace.apartments, [apartment], 'Wohnungen müssen Migration und Wiederherstellung unverändert überstehen.');

let finishWrite!: () => void;
const writeBarrier = new Promise<void>((complete) => { finishWrite = complete; });
const closingTab = await openWorkspaceStorage({
  ...storeOptions,
  database: async () => ({ ...database, write: async (record, expected) => {
    await writeBarrier;
    return database.write(record, expected);
  } }),
});
const onClose = structuredClone(closingTab.workspace);
onClose.projects[0].name = 'Beim Verlassen gesichert';
const unfinished = closingTab.store.save(onClose, 'change');
closingTab.store.preservePending();
const afterClose = await openWorkspaceStorage(storeOptions);
finishWrite();
check(afterClose.workspace.projects[0].name === onClose.projects[0].name && !await unfinished,
  'Beim Verlassen muss ein noch laufender Schreibauftrag wiederherstellbar bleiben und darf keinen neueren Stand ersetzen.');
check(requestsForPersistence === 1, 'Die Anfrage für dauerhaften Speicher muss auch beim Neuladen einmalig bleiben.');

console.log('WG-Migration, Beispielprojekte, Projektspeicher, L-Grundriss, Schräge, Öffnungen, Starteinrichtung, JSON, Projektsicherung und Wohnungen geprüft.');
