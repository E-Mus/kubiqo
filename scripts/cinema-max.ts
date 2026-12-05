/** Größtmögliches Bild je Variante für den Epson EH-TW4400:  npx tsx scripts/cinema-max.ts */
import { maximizeCinema } from '../src/analysis/cinemaAssist';
import { analyzePlan } from '../src/analysis/analysis';
import { resolveRoom } from '../src/config/room';
import { DEFAULT_SETTINGS } from '../src/config/defaults';
import { EXPORT_FORMAT, normalizePlan, type ExportFile } from '../src/core/store';

declare const process: { argv: string[] };
const { readFileSync } = (await import('node:fs' as string)) as { readFileSync(path: string, encoding: 'utf8'): string };
const path = process.argv[2];
if (!path) throw new Error('Gib eine lokale Projekt-JSON an: npx tsx scripts/cinema-max.ts DATEI.json');
const project = JSON.parse(readFileSync(path, 'utf8')) as ExportFile;
if (project.format !== EXPORT_FORMAT || project.version !== 1 || !project.room || !Array.isArray(project.plan?.items)) {
  throw new Error('Die Datei muss ein einzelnes Kubiqo-Projekt enthalten.');
}
const room = resolveRoom(project.room);
const settings = { ...DEFAULT_SETTINGS, ...project.settings };
for (const p of project.variants?.length ? project.variants : [{ id: 'current', plan: project.plan }]) {
  const t0 = Date.now();
  const r = maximizeCinema(normalizePlan(p.plan), room, settings.userHeight);
  const scr = r.plan.items.find((i) => i.type === 'screen');
  const pr = r.plan.items.find((i) => i.type === 'projector');
  const rep = analyzePlan(r.plan, room, settings);
  console.log(`${p.id}: ${r.message} (${Date.now() - t0} ms)`);
  if (scr && pr) console.log(`   Leinwand x ${(scr.x * 100).toFixed(1)} z ${(scr.z * 100).toFixed(1)} w ${scr.params.width} bottom ${scr.params.bottomHeight} · Beamer x ${(pr.x * 100).toFixed(1)} z ${(pr.z * 100).toFixed(1)} drop ${pr.params.ceilingDrop}`);
  for (const w of rep.warnings.filter((w) => w.severity === 'error' || w.category === 'Heimkino' || w.category === 'Sichtachsen')) console.log(`   ${w.severity}: ${w.message}`);
}
