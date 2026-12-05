/**
 * Schreibt das Projekt mit einer schrägen Ecke als Importdatei und prüft jede Variante.
 * Bricht ab, wenn eine Variante Kollisionen enthält oder Ziele unerreichbar sind.
 */
import { resolveRoom } from '../src/config/room';
import { analyzePlan } from '../src/analysis/analysis';
import { validateProjectSetup } from '../src/core/projects';
import { ROOM_DEMO_SETUP, buildRoomDemoExport } from '../src/projects/roomDemo';

// Das Projekt bindet keine Node-Typen ein (siehe validate-layouts.ts)
declare const process: { exitCode?: number };
const { mkdirSync, writeFileSync } = (await import('node:fs' as string)) as { mkdirSync(path: string, opts: { recursive: boolean }): void; writeFileSync(path: string, data: string): void };

const issues = validateProjectSetup(ROOM_DEMO_SETUP);
if (issues.length) throw new Error(issues.join('\n'));
const file = buildRoomDemoExport('2026-12-03T12:00:00.000Z');
const room = resolveRoom(file.room);
console.log(`Raum: ${room.area.toFixed(2)} m², Höhe ${room.height} m, ${room.segments.length} Wände`);
for (const o of room.openings) console.log(`  ${o.label}: ${(o.start * 100).toFixed(1)}–${(o.end * 100).toFixed(1)} cm auf Wand ${o.segment + 1}`);

let errors = 0;
for (const v of file.variants ?? []) {
  const r = analyzePlan(v.plan, room, { userHeight: file.settings!.userHeight, rightHanded: true });
  console.log(`\n=== ${v.name} ===`);
  for (const c of r.checks) console.log(`  [${c.severity.padEnd(5)}] ${c.label}: ${c.value}`);
  for (const w of r.warnings) console.log(`   ${w.severity === 'error' ? '✗' : w.severity === 'warn' ? '!' : '·'} ${w.category}: ${w.message}`);
  for (const t of r.targets) console.log(`    → ${t.label}: ${(t.width * 100).toFixed(0)} cm${t.reachable ? '' : ' (unerreichbar)'}`);
  errors += r.collisions.length + r.targets.filter((t) => !t.reachable).length;
}
mkdirSync('projekte', { recursive: true });
writeFileSync('projekte/zimmer-demo.json', JSON.stringify(file, null, 2) + '\n');
console.log(`\nprojekte/zimmer-demo.json geschrieben · ${errors} Kollisionen/unerreichbare Ziele`);
if (errors) process.exitCode = 1;
