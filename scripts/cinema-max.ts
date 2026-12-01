/** Größtmögliches Bild je Variante für den Epson EH-TW4400:  npx tsx scripts/cinema-max.ts */
import { maximizeCinema } from '../src/analysis/cinemaAssist';
import { analyzePlan } from '../src/analysis/analysis';
import { DEFAULT_ROOM, resolveRoom } from '../src/config/room';
import { PRESETS } from '../src/layouts/presets';
const room = resolveRoom(DEFAULT_ROOM);
for (const p of PRESETS) {
  const t0 = Date.now();
  const r = maximizeCinema(p.build(), room, 1.8);
  const scr = r.plan.items.find((i) => i.type === 'screen')!;
  const pr = r.plan.items.find((i) => i.type === 'projector')!;
  const rep = analyzePlan(r.plan, room, { userHeight: 1.8, rightHanded: true });
  console.log(`${p.id}: ${r.message} (${Date.now() - t0} ms)`);
  console.log(`   Leinwand x ${(scr.x * 100).toFixed(1)} z ${(scr.z * 100).toFixed(1)} w ${scr.params.width} bottom ${scr.params.bottomHeight} · Beamer x ${(pr.x * 100).toFixed(1)} z ${(pr.z * 100).toFixed(1)} drop ${pr.params.ceilingDrop}`);
  for (const w of rep.warnings.filter((w) => w.severity === 'error' || w.category === 'Heimkino' || w.category === 'Sichtachsen')) console.log(`   ${w.severity}: ${w.message}`);
}
