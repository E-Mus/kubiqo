import { buildCtx } from '../src/analysis/analysis';
import { itemWorldBoxes } from '../src/collision/collision';
import { resolveRoom } from '../src/config/room';
import { DEFAULT_SETTINGS } from '../src/config/defaults';
import { pointInPolygon } from '../src/core/math2d';
import { createProjectRoom, type ProjectSetup } from '../src/core/projects';
import type { PlanState } from '../src/core/types';
import { getDef, withDefaults } from '../src/furniture/registry';
import { EXAMPLE_PROJECTS } from '../src/projects/examples';
import { buildDaylightStudy } from '../src/report/daylight';
import { buildReportModel } from '../src/report/model';
import { generateReportPdf } from '../src/report/pdf';
import { buildTechnicalSection } from '../src/report/pdfTechnical';
import { comparisonMatrix } from '../src/report/comparison';
import { planThumb } from '../src/report/preview';

const { readFile } = (await import('node:fs/promises' as string)) as {
  readFile(path: URL): Promise<Uint8Array<ArrayBuffer>>;
};
const browserFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => input instanceof URL && input.protocol === 'file:'
  ? new Response(await readFile(input), { headers: { 'Content-Type': 'font/ttf' } })
  : browserFetch(input, init);

function check(value: unknown, detail: string): asserts value {
  if (!value) throw new Error(detail);
}

async function checkPdf(pdf: Blob) {
  const content = new TextDecoder().decode(await pdf.arrayBuffer());
  check(pdf.type === 'application/pdf' && content.startsWith('%PDF'), 'Der Bericht muss als PDF vorliegen.');
  const pages = Array.from(content.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g));
  check(pages.length > 1 && pages.every(([, w, h]) => Math.abs(Number(w) - 595.28) < 0.1 && Math.abs(Number(h) - 841.89) < 0.1),
    'Alle Berichtsseiten müssen im A4-Hochformat vorliegen.');
  check(content.includes('/FontFile2'), 'Die Schrift muss im PDF eingebettet sein.');
  check(content.includes('/PrintScaling /None') && content.includes('/Outlines'), 'Druckmaßstab und PDF-Lesezeichen müssen gesetzt sein.');
}

for (const example of EXAMPLE_PROJECTS) {
  const project = example.build();
  const room = resolveRoom(project.room);
  const model = buildReportModel(project.name, room, project.settings, project.variants);
  check(model.variants.length === project.variants.length, 'Im Bericht fehlen Varianten.');
  for (const [index, variant] of model.variants.entries()) {
    const source = project.variants[index];
    check(!/NaN|undefined/.test(planThumb(source.plan, room)), 'Die SVG-Draufsicht darf nur gültige Koordinaten und Farben ausgeben.');
    check(variant.items.length === source.plan.items.filter((item) => item.visible).length, 'Die Möbelliste muss alle sichtbaren Möbel enthalten.');
    check(variant.items.every((item, position) => item.number === position + 1), 'Positionsnummern müssen eindeutig und fortlaufend sein.');
    check(variant.items.every((item) => item.footprints.every((outline) => outline.flat().every(Number.isFinite))),
      'Jeder Möbelumriss muss aus endlichen Koordinaten bestehen.');
    check(variant.metrics.some((metric) => metric.id === 'passage') && variant.metrics.some((metric) => metric.id === 'errors'),
      'Die Vergleichsmatrix muss Laufwege und Konflikte enthalten.');
    check(variant.clearance.inside.length === variant.clearance.nx * variant.clearance.nz,
      'Das Raster der Flächen-Heatmap muss zum Raum passen.');
    const section = buildTechnicalSection(room, variant);
    check(section.floor.length && section.members.length && section.height === room.height,
      'Der Schnitt muss Raumhöhe, Boden und geschnittene Möbel aus dem Modell übernehmen.');
    check(variant.daylight.samples.map(({ hour }) => hour).join(',') === '9,12,16',
      'Alle Varianten müssen zu denselben Ortszeiten untersucht werden.');
  }
  check(comparisonMatrix(model).every(({ cells }) => cells.length === project.variants.length),
    'Alle Varianten müssen in jeder Kennzahlzeile vorkommen.');
  check(model.baseVariant?.changes.length === project.variants.length - 1, 'Der Vergleich braucht Änderungen zu einer gemeinsamen Basis.');
  await checkPdf(await generateReportPdf(model, 'comparison'));
  await checkPdf(await generateReportPdf({ ...model, variants: model.variants.slice(0, 1) }, 'variant'));
}

const setup: ProjectSetup = {
  name: 'Licht-Referenzraum', shape: 'rectangle', width: 500, length: 500, height: 280, template: 'empty',
  openings: [{ kind: 'window', wall: 0, offset: 140, width: 175, height: 145, sill: 80 }],
};
const config = createProjectRoom(setup);
const orientation = { ...config.orientation, latitude: 52, longitude: 13, balconyAzimuth: 180 };
const issue = new Date('2026-12-05T12:00:00Z');
const timing = { dayOfYear: 105, year: 2026 };
const sunnyRoom = resolveRoom({ ...config, orientation });
const sunny = buildDaylightStudy(sunnyRoom, [], issue, timing);
const shaded = buildDaylightStudy(resolveRoom({ ...config, orientation: { ...orientation, balconyAzimuth: 0 } }), [], issue, timing);
check(sunny.date.toISOString().slice(0, 10) === '2026-04-15' && sunny.samples[1].coveredArea > 0,
  'Die Lichtstudie muss das gewählte Sonnendatum und direkten Einfall durch ein Süd-Fenster abbilden.');
check(shaded.samples.every(({ coveredArea }) => coveredArea === 0),
  'Ein Nord-Fenster darf beim gewählten Sonnenstand keine direkte Sonne auf den Boden zeichnen.');
check(sunny.glazing.patches.length > 0 && JSON.stringify(sunny.glazing.patches) === JSON.stringify(shaded.glazing.patches),
  'Die Sicht zur Verglasung muss auch beim Nord-Fenster sichtbar und unabhängig vom Sonnenstand sein.');

const wardrobe = itemWorldBoxes({
  id: 'licht-schrank', type: 'wardrobe', name: 'Schrank', x: 2.5, z: 0.65, y: 0, rot: 0, visible: true, locked: false,
  params: withDefaults('wardrobe', { width: 2.5, height: 2.55, depth: 0.65 }),
}, buildCtx(sunnyRoom, 1.8));
const behindWardrobe = buildDaylightStudy(sunnyRoom, wardrobe, issue, timing);
const seesGlazingAtRear = (study: typeof sunny) => study.glazing.patches.some((patch) => pointInPolygon([2.51, 3.81], patch.points));
check(seesGlazingAtRear(sunny) && !seesGlazingAtRear(behindWardrobe) && behindWardrobe.samples[1].coveredArea < sunny.samples[1].coveredArea,
  'Ein hoher Schrank am Fenster muss am hinteren Prüfpunkt die Sicht zur Verglasung versperren und die besonnte Fläche verkleinern.');

const emptyRoom = resolveRoom(createProjectRoom({ ...setup, openings: [] }));
const empty: PlanState = { version: 1, name: 'Leer', items: [] };
const emptyModel = buildReportModel(setup.name, emptyRoom, DEFAULT_SETTINGS, [{ id: 'empty', name: 'Leer', plan: empty }], issue);
check(emptyModel.variants[0].daylight.samples.every(({ status }) => status === 'no-apertures'),
  'Ein Raum ohne Verglasung muss in der Lichtstudie als solcher erkennbar sein.');
check(emptyModel.variants[0].daylight.glazing.patches.length === 0,
  'Ein Raum ohne Fenster darf keine Fensterwirkung zeigen.');
await checkPdf(await generateReportPdf(emptyModel, 'variant'));

for (const type of ['wardrobe', 'cabinet', 'bookshelf', 'kallax', 'sideboard', 'chest', 'crateShelf'] as const) {
  const capacity = getDef(type).storage?.(withDefaults(type, {}));
  check(capacity && Number.isFinite(capacity.liters) && capacity.liters > 0, `Das Möbel ${type} braucht eine realistische Stauraumschätzung.`);
}
const smallKallax = getDef('kallax').storage!(withDefaults('kallax', { rows: 1, cols: 1 })).liters;
const largeKallax = getDef('kallax').storage!(withDefaults('kallax', { rows: 2, cols: 3 })).liters;
check(Math.abs(largeKallax - 6 * smallKallax) < 1e-8, 'Das Volumen des KALLAX muss der Zahl der Fächer folgen.');
const couch = getDef('couch');
check(couch.storage!(withDefaults('couch', { chaiseStorage: true })).liters > 0 && couch.storage!(withDefaults('couch', {})).liters === 0,
  'Bettkästen zählen nur bei entsprechend ausgestatteten Sofas zum Stauraum.');
const linkedProduct = 'https://example.com/produkt?a=1';
const costPlan: PlanState = { ...empty, items: [0, 1, 2, 3].map((index) => ({
  id: `stauraum-${index}`, name: `Regal ${index + 1}`, type: 'kallax', params: withDefaults('kallax', { rows: 1, cols: 1 }),
  x: 1 + index, z: 2.5, y: 0, rot: 0, visible: index !== 3, locked: false,
  meta: index === 0 ? { price: 19.95, url: linkedProduct, note: 'Testnotiz' } : index !== 2 ? { price: index === 1 ? 0 : 25 } : undefined,
})) };
const costModel = buildReportModel('Produktdaten', emptyRoom, DEFAULT_SETTINGS, [{ id: 'products', name: 'Kosten', plan: costPlan }], issue);
const costVariant = costModel.variants[0];
check(costVariant.priceTotal === 19.95 && costVariant.pricedItemCount === 2,
  'Preise und Nullwerte sichtbarer Möbel müssen zählen, ausgeblendete und preislose Positionen bleiben außen vor.');
check(Math.abs(costVariant.storageLiters - 3 * smallKallax) < 1e-8 && costVariant.metrics.find(({ id }) => id === 'storage')?.sort === costVariant.storageLiters,
  'Der Stauraum muss in Variantenbilanz und Vergleichskennzahl gleich ausgewertet werden.');
check(costVariant.items[0].appearance?.includes('Weiß') && costVariant.items[0].meta?.note === 'Testnotiz',
  'Die Möbelliste muss Material und Produktdaten abbilden.');
const productsPdf = await generateReportPdf(costModel, 'variant');
await checkPdf(productsPdf);
const productsBytes = new TextDecoder().decode(await productsPdf.arrayBuffer());
check(productsBytes.includes('/Subtype /Link') && productsBytes.includes(`/URI (${linkedProduct})`),
  'Produktlinks müssen als nutzbare PDF-Linkannotation vorliegen.');

console.log('Vergleich und Dossiers geprüft · A4 hoch, eingebettete Schrift, Flächen-Heatmap, Schnitt und Lichtstudie mit und ohne Fenster.');
