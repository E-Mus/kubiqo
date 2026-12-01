/**
 * Prüft alle Einrichtungsvarianten ohne Browser:
 *   npm run validate
 * Gibt Kollisionen, Laufweg-Engstellen, Heimkino- und Ergonomie-Hinweise aus.
 */
declare const process: { argv: string[] };
import { analyzePlan } from '../src/analysis/analysis';
import { DEFAULT_ROOM, resolveRoom } from '../src/config/room';
import { PRESETS } from '../src/layouts/presets';

const room = resolveRoom(DEFAULT_ROOM);
console.log(`Raum: ${room.area.toFixed(2)} m², Höhe ${room.height} m`);
for (const d of room.discrepancies) console.log(`  Abweichung: ${d.label}: gemessen ${d.measured.toFixed(1)} cm, Modell ${d.model.toFixed(1)} cm (Δ ${d.delta.toFixed(1)})`);
for (const o of room.openings) console.log(`  ${o.label}: ${(o.start * 100).toFixed(1)}–${(o.end * 100).toFixed(1)} cm auf Segment ${o.segment}`);

const filter = process.argv[2];
let errors = 0;
for (const p of PRESETS) {
  if (filter && !filter.includes(p.id)) continue;
  const plan = p.build();
  const r = analyzePlan(plan, room, { userHeight: 1.8, rightHanded: true });
  console.log(`\n=== ${plan.name} (${r.durationMs.toFixed(0)} ms) ===`);
  for (const c of r.checks) console.log(`  [${c.severity.padEnd(5)}] ${c.label}: ${c.value}`);
  for (const w of r.warnings) {
    if (w.severity === 'error') errors++;
    if (w.severity === 'info' && !process.argv.includes('-v')) continue;
    console.log(`   ${w.severity === 'error' ? '✗' : w.severity === 'warn' ? '!' : '·'} ${w.category}: ${w.message}`);
  }
  for (const t of r.targets) console.log(`    → ${t.label}: ${(t.width * 100).toFixed(0)} cm${t.reachable ? '' : ' (unerreichbar)'}`);
  if (r.projection) {
    const pr = r.projection;
    console.log(`    Beamer: Abstand ${((pr.throwDistance ?? 0) * 100).toFixed(0)} cm, TR ${pr.throwNeeded?.toFixed(2)}, ${pr.fits}, frei ${(100 - pr.blockedFraction * 100).toFixed(0)} %`);
  }
  for (const v of r.viewers) console.log(`    👁 ${v.label}: ${v.hAngle.toFixed(0)}° breit, ${v.offAxis.toFixed(0)}° seitlich, v ${v.vAngle.toFixed(0)}°, sichtbar ${(v.visible * 100).toFixed(0)} % ${v.blockers.join(',')}`);
}
console.log(`\n${errors} Fehler insgesamt`);
