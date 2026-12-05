import { jsPDF } from 'jspdf';
import { FLOOR_FINISHES } from '../config/room';
import type { Severity } from '../core/types';
import type { ReportModel, ReportVariant } from './model';
import { ACCENT, CHAPTER_FONT, PAGE, PAPER, ReportLayout, SECONDARY } from './pdfLayout';
import { centimetres, drawClearanceLegend, drawDaylightLegend, drawGlazingLegend, drawPlan, fixtureNumber, getPlotBounds, metres, openingNumber, type PlotBounds, type PlotBox } from './pdfPlan';
import { buildTechnicalSection, drawTechnicalSection } from './pdfTechnical';
import { comparisonMatrix } from './comparison';

export interface ReportImages {
  /** Gegenüberliegende axonometrische Ansichten als JPEG-Data-URLs. */
  overview?: string;
  detail?: string;
  /** Innenperspektive und orthografische Draufsicht. */
  interior?: string;
  interiorLabel?: string;
  top?: string;
  viewpoints?: { label: string; data: string }[];
}

type ReportMode = 'comparison' | 'variant';
interface ReportSections {
  heatmap?: boolean;
  daylight?: boolean;
  appendix?: boolean;
}

const fontUrls = [
  new URL('./fonts/NotoSans-Regular.ttf', import.meta.url),
  new URL('./fonts/NotoSans-Bold.ttf', import.meta.url),
];

const STATUS: Record<Severity, string> = { error: 'Fehler', warn: 'Warnung', info: 'Hinweis', ok: 'OK' };
const DATE = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const DECIMAL = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
const MISSING = '–';
let fonts: Promise<string[]> | undefined;

async function loadFont(url: URL) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Die Schrift für den PDF-Export konnte nicht geladen werden.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += 0x8000) parts.push(String.fromCharCode(...bytes.subarray(i, i + 0x8000)));
  return btoa(parts.join(''));
}

async function embedFonts(pdf: jsPDF) {
  fonts ??= Promise.all(fontUrls.map(loadFont)).catch((error: unknown) => {
    fonts = undefined;
    throw error;
  });
  const [regular, bold] = await fonts;
  pdf.addFileToVFS('NotoSans-Regular.ttf', regular);
  pdf.addFont('NotoSans-Regular.ttf', CHAPTER_FONT, 'normal');
  pdf.addFileToVFS('NotoSans-Bold.ttf', bold);
  pdf.addFont('NotoSans-Bold.ttf', CHAPTER_FONT, 'bold');
}

const SOLAR_DATE = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const CAPTION = { size: 8.6, color: SECONDARY };
const DIVIDER = 7;
const HALF = (PAGE.inner - DIVIDER) / 2;

function area(value: number): string {
  return `${DECIMAL.format(value)} m²`;
}

function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function passage(variant: ReportVariant) {
  return variant.minPassage === undefined ? MISSING : centimetres(variant.minPassage);
}

function headline(layout: ReportLayout, title: string, lines = 2) {
  layout.y = layout.block(title, PAGE.left, layout.y, PAGE.inner, { size: 26, bold: true }, lines) + 2.5;
}

function figureCaption(layout: ReportLayout, box: PlotBox, caption: string) {
  return layout.block(caption, box.x, box.y + box.height + 2.2, box.width, CAPTION, 2);
}

function cardLabel(layout: ReportLayout, label: string, x: number, y: number, width: number) {
  layout.block(label, x, y, width, { size: 11, bold: true }, 2);
}

function keyFacts(layout: ReportLayout, facts: ReadonlyArray<[string, string]>, box: PlotBox) {
  const track = box.height / facts.length;
  for (const [index, [label, value]] of facts.entries()) {
    const y = box.y + index * track;
    layout.line(box.x, y, box.x + box.width, y);
    layout.text(label, box.x, y + 3, CAPTION);
    layout.block(value, box.x, y + 8.4, box.width, { size: 16, bold: true, color: ACCENT }, 1);
  }
}

function panel(x: number, y: number, width: number, height: number): PlotBox {
  return { x, y, width, height };
}

function comparisonPairs(variants: ReportVariant[]) {
  const pairs: ReportVariant[][] = [];
  for (let index = 0; index < variants.length; index += 2) {
    // Bleibt eine Variante übrig, bleibt der letzte Entwurf als Bezug auf ihrer Seite.
    const start = index + 1 === variants.length ? index - 1 : index;
    pairs.push(variants.slice(start, index + 2));
  }
  return pairs;
}

function compareConcepts(
  layout: ReportLayout, model: ReportModel, pair: ReportVariant[], bounds: PlotBounds,
  images: ReadonlyMap<string, ReportImages> | undefined, first: boolean, withImages: boolean,
) {
  const { room, variants } = model;
  if (first) layout.start('Konzeptvergleich');
  else layout.chapter('Konzepte im Vergleich');
  if (first) {
    headline(layout, 'Variantenvergleich');
    layout.y = layout.block(model.projectName, PAGE.left, layout.y, PAGE.inner, { size: 13, bold: true }, 2) + 2;
  }
  const meta = `${variants.length} Varianten · ${area(room.area)} Innenfläche · ${metres(room.height)} Raumhöhe`;
  layout.paragraph(meta, CAPTION);
  const x = (index: number) => PAGE.left + index * (HALF + DIVIDER);
  const namesY = layout.y + 2;
  const figuresY = namesY + 13;
  const planHeight = withImages ? 78 : 138;
  const imageHeight = 59;
  const planY = figuresY + (withImages ? imageHeight + 9 : 0);
  const factsY = planY + planHeight + 10;
  for (const [index, variant] of pair.entries()) {
    const left = x(index);
    const number = variants.indexOf(variant) + 1;
    cardLabel(layout, `${number}. ${variant.name}`, left, namesY, HALF);
    if (withImages) {
      const box = panel(left, figuresY, HALF, imageHeight);
      const overview = images?.get(variant.id)?.overview;
      if (overview) {
        layout.image(overview, box.x, box.y, box.width, box.height);
        figureCaption(layout, box, 'Axonometrie');
      } else {
        layout.fill(box.x, box.y, box.width, box.height, PAPER);
        layout.text('Keine 3D-Ansicht im Bericht', box.x + 4, box.y + 4, CAPTION);
      }
    }
    const plot = panel(left, planY, HALF, planHeight);
    drawPlan(layout, room, variant, plot, bounds, 'overview');
    figureCaption(layout, plot, 'Möblierter Grundriss · gleicher Maßstab');
    layout.line(left, factsY, left + HALF, factsY);
    const columns = HALF / 3;
    const values = [
      ['Freie Fläche', area(variant.freeArea)],
      ['Engste Wegstelle', passage(variant)],
      ['Fehler / Warnungen', `${variant.errorCount} / ${variant.warningCount}`],
    ];
    values.forEach(([label, value], i) => {
      layout.text(label, left + columns * i, factsY + 2.2, { size: 7.7, color: SECONDARY });
      layout.text(value, left + columns * i, factsY + 6.8, { size: 12, bold: true, color: ACCENT });
    });
    const issue = variant.warnings.find(({ severity }) => severity === 'error' || severity === 'warn');
    const note = issue ? `${STATUS[issue.severity]} · ${issue.message}` : variant.description?.trim() || 'Keine Fehler oder Warnungen in der Modellanalyse.';
    layout.block(note, left, factsY + 14, HALF, CAPTION, Math.min(3, Math.max(1, Math.floor((PAGE.bottom - factsY - 14) / 3.9))));
  }
}

function daylightStatus(status: ReportVariant['daylight']['samples'][number]['status']) {
  switch (status) {
    case 'below-horizon': return 'Sonne unter dem Horizont';
    case 'no-apertures': return 'Keine verglasten Öffnungen erfasst';
    case 'no-direct-entry': return 'Keine direkte Sonne auf dem Boden';
    case 'direct-entry': return 'Direkte Sonne auf dem Boden';
  }
}

function comparisonSunSample(variants: ReportVariant[]) {
  const areas = variants[0].daylight.samples.map((_, index) =>
    variants.reduce((sum, variant) => sum + variant.daylight.samples[index].coveredArea, 0));
  const strongest = Math.max(...areas);
  return strongest > 0 ? areas.indexOf(strongest) : undefined;
}

function compareStudies(layout: ReportLayout, model: ReportModel, pair: ReportVariant[], bounds: PlotBounds, sections: ReportSections, sunSample?: number) {
  const { room } = model;
  const heat = sections.heatmap !== false;
  const withLight = sections.daylight !== false && pair.some((variant) => variant.daylight.apertures.length > 0);
  if (!heat && !withLight) return;
  layout.chapter(heat ? withLight ? 'Flächen-Heatmap und Licht' : 'Flächen-Heatmap' : 'Licht im Vergleich');
  const column = (index: number) => PAGE.left + index * (HALF + DIVIDER);
  const plotY = layout.y + 13;
  const heatHeight = withLight ? 88 : 139;
  for (const [index, variant] of pair.entries()) {
    const x = column(index);
    cardLabel(layout, variant.name, x, layout.y, HALF);
    if (!heat) continue;
    const box = panel(x, plotY, HALF, heatHeight);
    drawPlan(layout, room, variant, box, bounds, 'access', { compact: true });
    const reached = variant.targets.filter((target) => target.reachable).length;
    figureCaption(layout, box, variant.targets.length
      ? `${reached} von ${variant.targets.length} Wegzielen erreichbar · Engste Stelle ${passage(variant)}`
      : 'Keine Wegziele im Modell');
  }
  const clearanceLegendY = heat ? plotY + heatHeight + 10 : layout.y;
  if (heat) drawClearanceLegend(layout, panel(PAGE.left, clearanceLegendY, PAGE.inner, 12));
  if (!withLight) return;
  const firstStudy = pair[0].daylight;
  const comparedHour = sunSample === undefined ? 12 : firstStudy.samples[sunSample].hour;
  const lightY = clearanceLegendY + (heat ? 19 : 12);
  layout.text(sunSample === undefined ? 'Sicht zur Verglasung' : 'Direkte Sonne auf dem Boden', PAGE.left, lightY, { size: 12, bold: true });
  const metadata = sunSample === undefined
    ? `Geometrische Einstufung auf ${centimetres(firstStudy.glazing.height)} Höhe · Weiß: kein Sichtsignal`
    : `${SOLAR_DATE.format(firstStudy.date)} · ${hourLabel(comparedHour)} · ${firstStudy.timeZoneLabel}`;
  layout.text(sunSample !== undefined && firstStudy.orientationAssumed ? `${metadata} · Ausrichtung angenommen` : metadata, PAGE.left, lightY + 6, CAPTION);
  const lightHeight = heat ? 58 : 131;
  for (const [index, variant] of pair.entries()) {
    const box = panel(column(index), lightY + 12, HALF, lightHeight);
    if (sunSample === undefined) {
      drawPlan(layout, room, variant, box, bounds, 'glazing', { compact: true });
      figureCaption(layout, box, variant.daylight.apertures.length ? variant.name : 'Keine Verglasung eingetragen');
    } else {
      drawPlan(layout, room, variant, box, bounds, 'daylight', { daylightSample: sunSample, compact: true });
      figureCaption(layout, box, daylightStatus(variant.daylight.samples[sunSample].status));
    }
  }
  const legend = panel(PAGE.left, lightY + lightHeight + 22, PAGE.inner, 11);
  if (sunSample === undefined) drawGlazingLegend(layout, legend, firstStudy.glazing);
  else drawDaylightLegend(layout, legend);
}

function comparison(layout: ReportLayout, model: ReportModel, sections: ReportSections, images?: ReadonlyMap<string, ReportImages>) {
  const bounds = getPlotBounds(model.room, model.variants);
  const pairs = comparisonPairs(model.variants);
  const withImages = model.variants.some((variant) => images?.get(variant.id)?.overview);
  const sunSample = comparisonSunSample(model.variants);
  pairs.forEach((pair, index) => compareConcepts(layout, model, pair, bounds, images, index === 0, withImages));
  pairs.forEach((pair) => compareStudies(layout, model, pair, bounds, sections, sunSample));
  if (sections.appendix === false) return;
  layout.chapter('Anhang');
  const matrix = comparisonMatrix(model);
  for (let current = 0; current < model.variants.length; current += 4) {
    const group = model.variants.slice(current, current + 4);
    const columns = [{ label: 'Kriterium', width: 44 }, ...group.map(({ name }) => ({ label: name, width: 136 / group.length }))];
    layout.table(columns, matrix.map(({ label, cells }) => [label, ...cells.slice(current, current + group.length).map(({ text }) => text)]), {
      title: 'Kennzahlen im Vergleich',
      cellFill: (row, column) => {
        const rating = column ? matrix[row].cells[current + column - 1].rating : undefined;
        return rating === 'best' ? '#e2efe7' : rating === 'weak' ? '#faece3' : undefined;
      },
    });
  }
  const evaluations = model.variants.map((variant, index) => {
    const scores = matrix.filter(({ label }) => label !== 'Fehler').map(({ label, cells }) => ({ label, ...cells[index] }));
    const mainIssue = variant.warnings.find(({ severity }) => severity === 'error')?.message;
    const strengths = scores.filter(({ advantage }) => advantage > 0.02).sort((a, b) => b.advantage - a.advantage).slice(0, 3);
    const weaknesses = scores.filter(({ advantage }) => advantage < -0.02).sort((a, b) => a.advantage - b.advantage).slice(0, mainIssue ? 2 : 3);
    const describe = ({ label, text }: { label: string; text: string }) => `${label} ${text}`;
    return [variant.name, strengths.map(describe).join(' · ') || MISSING,
      [mainIssue, ...weaknesses.map(describe)].filter(Boolean).join(' · ') || MISSING];
  });
  layout.table([{ label: 'Variante', width: 43 }, { label: 'Stärken', width: 56 }, { label: 'Befunde und Schwächen', width: 81 }],
    evaluations, { title: 'Einschätzung aus der Modellanalyse' });
  if (model.baseVariant) {
    const changes = model.baseVariant.changes.flatMap(({ name, items }) => ([
      ['Hinzugefügt', items.added],
      ['Entfernt', items.removed],
      ['Geändert', items.changed],
    ] as const).flatMap(([label, entries]) => entries.length ? [[name, label, entries.join(' · ')]] : []));
    layout.table([{ label: 'Variante', width: 43 }, { label: 'Änderung', width: 24 }, { label: 'Möbel', width: 113 }], changes,
      { title: `Unterschiede zu ${model.baseVariant.name}`, empty: 'Die sichtbaren Möbel stimmen mit der gewählten Basisvariante überein.' });
  }
  layout.paragraph('Die Laufwegbreiten sind Schätzwerte aus dem 5-cm-Raster. Die Lichtgrafiken zeigen direkte Einstrahlung oder geometrische Sicht zur Verglasung.', CAPTION);
  const study = model.variants[0].daylight;
  if (sections.daylight !== false && sunSample === undefined && study.apertures.length) {
    const hours = study.samples.map(({ hour }) => hourLabel(hour)).join(', ');
    layout.paragraph(`Am ${SOLAR_DATE.format(study.date)} zeigt keine der Stichproben um ${hours} Uhr (${study.timeZoneLabel}) direkte Sonne am Boden. Die Diagramme vergleichen die Sicht zur Verglasung auf ${centimetres(study.glazing.height)} Höhe.`, CAPTION);
  }
  layout.paragraph('Maßstabszeichnungen bei 100 % oder „Tatsächliche Größe“ drucken.', CAPTION);
}

function dossierCover(layout: ReportLayout, model: ReportModel, variant: ReportVariant, bounds: PlotBounds, images?: ReportImages) {
  layout.start('Einrichtungskonzept');
  headline(layout, variant.name, 3);
  layout.y = layout.block(model.projectName, PAGE.left, layout.y, PAGE.inner, { size: 12, color: ACCENT, bold: true }, 2) + 3;
  const hero = images?.interior ?? images?.overview;
  if (hero) {
    const box = panel(PAGE.left, layout.y, PAGE.inner, Math.min(105, PAGE.bottom - layout.y - 109));
    layout.image(hero, box.x, box.y, box.width, box.height);
    layout.y = figureCaption(layout, box, images?.interior ? images.interiorLabel ?? 'Innenperspektive' : 'Axonometrie') + 6;
  } else {
    layout.y += 10;
  }
  const plot = panel(PAGE.left, layout.y, hero ? 109 : 121, Math.min(hero ? 91 : 153, PAGE.bottom - layout.y - 7));
  drawPlan(layout, model.room, variant, plot, bounds, 'overview');
  figureCaption(layout, plot, 'Möblierter Grundriss');
  const x = plot.x + plot.width + DIVIDER;
  const width = PAGE.inner - plot.width - DIVIDER;
  const facts: Array<[string, string]> = [
    ['Raumfläche', area(model.room.area)], ['Raumhöhe', metres(model.room.height)],
    ['Möbelpositionen', String(variant.items.length)], ['Fehler / Warnungen', `${variant.errorCount} / ${variant.warningCount}`],
  ];
  keyFacts(layout, facts, panel(x, plot.y, width, 79));
  const floor = FLOOR_FINISHES.find(({ value }) => value === model.room.config.floor.finish)?.label ?? 'Bodenbelag';
  layout.text('Bodenbelag im Modell', x, plot.y + 82, CAPTION);
  layout.block(floor, x, plot.y + 86.5, width, { size: 9.5, bold: true }, 2);
  if (!hero && variant.description?.trim()) {
    layout.block(variant.description, x, plot.y + 105, width, CAPTION, 9);
  }
}

function gallery(layout: ReportLayout, images?: ReportImages) {
  if (!images) return;
  const figures = [
    ...(images.interior && images.overview ? [{ data: images.overview, label: 'Axonometrie · Ansicht 1' }] : []),
    ...(images.detail ? [{ data: images.detail, label: 'Axonometrie · Gegenansicht' }] : []),
    ...(images.top ? [{ data: images.top, label: 'Orthografische 3D-Draufsicht' }] : []),
  ];
  if (!figures.length) return;
  layout.chapter('Raumansichten');
  if (figures.length === 2) {
    figures.forEach(({ data, label }, index) => {
      const box = panel(PAGE.left, layout.y + index * 111, PAGE.inner, 102);
      layout.image(data, box.x, box.y, box.width, box.height);
      figureCaption(layout, box, label);
    });
  } else {
    const [first, ...others] = figures;
    const large = panel(PAGE.left, layout.y, PAGE.inner, 104);
    layout.image(first.data, large.x, large.y, large.width, large.height);
    figureCaption(layout, large, first.label);
    others.forEach(({ data, label }, index) => {
      const box = panel(PAGE.left + index * (HALF + DIVIDER), layout.y + 118, HALF, 85);
      layout.image(data, box.x, box.y, box.width, box.height);
      figureCaption(layout, box, label);
    });
  }
  if (!images.viewpoints?.length) return;
  layout.chapter('Blickpunkte im Raum');
  images.viewpoints.forEach(({ label, data }, index) => {
    const width = index === 0 || images.viewpoints?.length === 2 ? PAGE.inner : HALF;
    const x = index === 2 ? PAGE.left + HALF + DIVIDER : PAGE.left;
    const box = panel(x, layout.y + (index === 0 ? 0 : 112), width, width === PAGE.inner ? 102 : 82);
    layout.image(data, box.x, box.y, box.width, box.height);
    figureCaption(layout, box, label);
  });
}

function technicalSheet(layout: ReportLayout, model: ReportModel, variant: ReportVariant, bounds: PlotBounds, sections: ReportSections) {
  const { room } = model;
  const section = buildTechnicalSection(room, variant);
  layout.chapter('Bemaßter Grundriss');
  const floorPlan = panel(PAGE.left, layout.y, PAGE.inner, 174);
  drawPlan(layout, room, variant, floorPlan, bounds, 'dimensioned', { section });
  figureCaption(layout, floorPlan, sections.appendix === false ? 'Maßstäblich bei 100 % Druckgröße.'
    : 'Maßstäblich bei 100 % Druckgröße. Wand-, Öffnungs- und Möbelpositionen sind im Anhang aufgeführt.');
  const facts = [
    { label: 'Raumfläche', value: area(room.area) },
    { label: 'Höchste Deckenhöhe', value: metres(room.height) },
    { label: 'Erfasste Öffnungen', value: String(room.openings.length) },
  ];
  const factWidth = (PAGE.inner - 2 * DIVIDER) / 3;
  const factsY = floorPlan.y + floorPlan.height + 13;
  facts.forEach(({ label, value }, i) => keyFacts(layout, [[label, value]],
    panel(PAGE.left + i * (factWidth + DIVIDER), factsY, factWidth, 20)));

  layout.chapter('Schnitt A-A');
  const box = panel(PAGE.left, layout.y, PAGE.inner, 133);
  drawTechnicalSection(layout, section, box);
  figureCaption(layout, box, 'Vertikalschnitt durch die getroffenen Raum- und Möbelkörper.');
  const reference = panel(PAGE.left, box.y + box.height + 13, 105, 72);
  drawPlan(layout, room, variant, reference, bounds, 'overview', { section });
  figureCaption(layout, reference, 'Schnittlinie und Blickrichtung im Grundriss');
  const references = panel(reference.x + reference.width + DIVIDER, reference.y, PAGE.inner - reference.width - DIVIDER, 20);
  const [low, high] = section.ceilingRange;
  const clearance = high - low > 0.01 ? `${DECIMAL.format(low)}–${metres(high)}` : metres(high);
  keyFacts(layout, [['Lichte Höhe im Schnitt', clearance]], references);
  if (section.focus) {
    layout.text(`Möbelposition ${section.focus.number}`, references.x, references.y + 26, CAPTION);
    layout.block(section.focus.name, references.x, references.y + 32, references.width, { size: 11, bold: true }, 3);
  }
}

function clearanceSheet(layout: ReportLayout, model: ReportModel, variant: ReportVariant, bounds: PlotBounds) {
  layout.chapter('Flächen-Heatmap');
  const box = panel(PAGE.left, layout.y, PAGE.inner, 161);
  drawPlan(layout, model.room, variant, box, bounds, 'access', { compact: true });
  drawClearanceLegend(layout, panel(PAGE.left, box.y + box.height + 6, PAGE.inner, 12));
  const reaches = variant.targets.filter((target) => target.reachable).length;
  keyFacts(layout, [
    ['Engste Wegstelle', passage(variant)],
  ], panel(PAGE.left, box.y + box.height + 25, HALF, 20));
  keyFacts(layout, [
    ['Erreichbare Wegziele', variant.targets.length ? `${reaches} von ${variant.targets.length}` : MISSING],
  ], panel(PAGE.left + HALF + DIVIDER, box.y + box.height + 25, HALF, 20));
  layout.block('Wegziele und gemessene Breiten stehen im Anhang.', PAGE.left, box.y + box.height + 49, PAGE.inner, CAPTION);
}

function daylightSheet(layout: ReportLayout, model: ReportModel, variant: ReportVariant, bounds: PlotBounds) {
  const study = variant.daylight;
  if (!study.apertures.length) return;
  layout.chapter('Tageslicht');
  const glazing = study.glazing;
  const visibilityY = layout.y + 6;
  const plot = panel(PAGE.left, visibilityY + 8, 116, 87);
  layout.text('Sicht zur Verglasung', PAGE.left, visibilityY, { size: 12, bold: true });
  drawPlan(layout, model.room, variant, plot, bounds, 'glazing', { compact: true });
  const asideX = plot.x + plot.width + DIVIDER;
  const asideWidth = PAGE.inner - plot.width - DIVIDER;
  layout.block(`Rasterhöhe ${centimetres(glazing.height)}`, asideX, plot.y + 3, asideWidth, { size: 11, bold: true });
  drawGlazingLegend(layout, panel(asideX, plot.y + 16, asideWidth, 24), glazing);
  layout.block('Die Schattierung zeigt die geometrische Sicht auf die Modellverglasung. Weiße Zellen haben kein Sichtsignal.', asideX, plot.y + 49, asideWidth, CAPTION, 6);

  const sunlightY = plot.y + plot.height + 9;
  layout.text('Direkte Sonne auf dem Boden', PAGE.left, sunlightY, { size: 12, bold: true });
  const date = `${SOLAR_DATE.format(study.date)} · ${study.timeZoneLabel}`;
  layout.text(study.orientationAssumed ? `${date} · Ausrichtung angenommen` : date, PAGE.left, sunlightY + 6, CAPTION);
  const width = (PAGE.inner - 2 * DIVIDER) / 3;
  for (const [index, sample] of study.samples.entries()) {
    const x = PAGE.left + index * (width + DIVIDER);
    const timeLabelY = sunlightY + 12;
    cardLabel(layout, `${hourLabel(sample.hour)} Uhr`, x, timeLabelY, width);
    const box = panel(x, timeLabelY + 7, width, 59);
    drawPlan(layout, model.room, variant, box, bounds, 'daylight', { daylightSample: index, compact: true });
    figureCaption(layout, box, daylightStatus(sample.status));
  }
  drawDaylightLegend(layout, panel(PAGE.left, sunlightY + 89, PAGE.inner, 11));
  layout.block(study.limits.join(' '), PAGE.left, sunlightY + 101, PAGE.inner, { size: 8.2, color: SECONDARY }, 5);
}

function dossierAppendix(layout: ReportLayout, model: ReportModel, variant: ReportVariant) {
  const { room } = model;
  layout.chapter('Anhang');
  layout.paragraph('Die Maße stammen aus dem Modell. Maßstabszeichnungen bei 100 % oder „Tatsächliche Größe“ drucken.', CAPTION);
  if (variant.description?.trim()) layout.paragraph(variant.description);
  layout.table([{ label: 'Plan', width: 18 }, { label: 'Wand', width: 121 }, { label: 'Innenlänge', width: 41, align: 'right' }],
    room.segments.map((wall) => [`W${wall.index + 1}`, wall.label, centimetres(wall.length)]), { title: 'Wandmaße' });
  layout.table([
    { label: 'Plan', width: 14 }, { label: 'Öffnung', width: 45 }, { label: 'Wand', width: 15 },
    { label: 'Ab Wandanfang', width: 31 }, { label: 'Breite', width: 23 }, { label: 'Unterkante', width: 26 }, { label: 'Oberkante', width: 26 },
  ], room.openings.map((opening, index) => [
    openingNumber(opening, index), opening.label, `W${opening.segment + 1}`, centimetres(opening.start), centimetres(opening.end - opening.start),
    centimetres(opening.sill), centimetres(opening.top),
  ]), { title: 'Fenster und Türen' });
  layout.table([
    { label: 'Plan', width: 15 }, { label: 'Bauteil', width: 69 }, { label: 'B × T × H [cm]', width: 55 },
    { label: 'Unterkante', width: 41 },
  ], room.fixtures.map((fixture) => [
    fixtureNumber(fixture), fixture.label, [fixture.width, fixture.depth, fixture.height].map((v) => Math.round(v * 100)).join(' × '),
    centimetres(fixture.y),
  ]), { title: 'Feste Bauteile' });
  layout.table([{ label: 'Aufmaß', width: 62 }, { label: 'Gemessen', width: 23 }, { label: 'Modell', width: 23 }, { label: 'Anmerkung', width: 72 }],
    room.discrepancies.map((difference) => [difference.label, `${DECIMAL.format(difference.measured)} cm`, `${DECIMAL.format(difference.model)} cm`, difference.note]),
    { title: 'Abweichungen im Aufmaß' });
  layout.table([
    { label: 'Plan', width: 15 }, { label: 'Wegziel', width: 89 }, { label: 'Engste Stelle', width: 28 }, { label: 'Bedarf', width: 24 }, { label: 'Erreichbar', width: 24 },
  ], variant.targets.map((target, index) => [
    `L${index + 1}`, target.label, target.reachable ? centimetres(target.width) : MISSING,
    target.need === undefined ? MISSING : centimetres(target.need), target.reachable ? 'Ja' : 'Nein',
  ]), { title: 'Wegziele' });
  const modelMeasure = (value: number | undefined) => value === undefined ? MISSING : DECIMAL.format(Math.round(value * 100));
  const euros = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
  const hasPrices = variant.priceTotal !== undefined;
  layout.table([
    { label: 'Pos.', width: 13 }, { label: 'Möbel', width: hasPrices ? 50 : 57 }, { label: 'Typ', width: 28 },
    { label: 'B × T × H [cm]', width: 32 }, { label: 'Material und Ausführung', width: hasPrices ? 33 : 50 },
    ...(hasPrices ? [{ label: 'Preis', width: 24, align: 'right' as const }] : []),
  ], variant.items.map((item) => [
    String(item.number), item.name, item.typeLabel, [item.width, item.depth, item.height].map(modelMeasure).join(' × '),
    item.appearance?.join(', ') ?? MISSING,
    ...(hasPrices ? [item.meta?.price === undefined ? MISSING : euros.format(item.meta.price)] : []),
  ]), { title: 'Möbelliste', empty: 'Keine sichtbaren Möbel.' });
  if (variant.priceTotal !== undefined) {
    layout.paragraph(`Summe der erfassten Preise für ${variant.pricedItemCount} von ${variant.items.length} Positionen · ${euros.format(variant.priceTotal)}`, CAPTION);
  }
  if (variant.storageLiters > 0) {
    layout.paragraph(`Geschätzter Stauraum · ${DECIMAL.format(Math.round(variant.storageLiters))} l. Basis sind die nutzbaren Innenmaße der erfassten Möbel.`, CAPTION);
  }
  const productDetails = variant.items.filter(({ meta }) => meta?.url || meta?.note);
  layout.table([
    { label: 'Pos.', width: 13 }, { label: 'Möbel', width: 47 }, { label: 'Produktlink', width: 42 }, { label: 'Notiz', width: 78 },
  ], productDetails.map(({ number, name, meta }) => [
    String(number), name, meta?.url ? new URL(meta.url).hostname : MISSING, meta?.note ?? MISSING,
  ]), { title: 'Produktdetails', cellLink: (row, column) => column === 2 ? productDetails[row].meta?.url : undefined });
  const numbers = new Map(variant.items.map((item) => [item.id, item.number]));
  layout.table([{ label: 'Status', width: 21 }, { label: 'Bereich', width: 33 }, { label: 'Befund', width: 126 }],
    variant.warnings.map((warning) => {
      const positions = (warning.itemIds ?? []).flatMap((id) => numbers.get(id) ?? []);
      return [STATUS[warning.severity], warning.category,
        positions.length ? `${warning.message} (Pos. ${positions.join(', ')})` : warning.message];
    }), { title: 'Befunde aus der Modellanalyse' });
}

function dossier(layout: ReportLayout, model: ReportModel, sections: ReportSections, images?: ReportImages) {
  const [variant] = model.variants;
  const bounds = getPlotBounds(model.room, [variant]);
  dossierCover(layout, model, variant, bounds, images);
  layout.pdf.outline.add(null, 'Einrichtungskonzept', { pageNumber: 1 });
  technicalSheet(layout, model, variant, bounds, sections);
  gallery(layout, images);
  if (sections.heatmap !== false) clearanceSheet(layout, model, variant, bounds);
  if (sections.daylight !== false) daylightSheet(layout, model, variant, bounds);
  if (sections.appendix !== false) dossierAppendix(layout, model, variant);
}

export async function generateReportPdf(
  model: ReportModel,
  mode: ReportMode,
  renderings?: ReadonlyMap<string, ReportImages>,
  sections: ReportSections = {},
): Promise<Blob> {
  if (mode === 'comparison' && model.variants.length < 2) throw new Error('Wähle mindestens zwei Varianten für den Vergleich.');
  if (mode === 'variant' && model.variants.length !== 1) throw new Error('Wähle genau eine Variante für das Dossier.');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', putOnlyUsedFonts: true, compress: true });
  await embedFonts(pdf);
  const label = mode === 'comparison' ? 'Variantenvergleich' : 'Variantendossier';
  const title = mode === 'comparison' ? model.projectName : `${model.projectName} · ${model.variants[0].name}`;
  pdf.setProperties({ title: `${title} · ${label}`, subject: label, creator: 'kubiqo', author: model.author ?? '' });
  pdf.viewerPreferences({ PrintScaling: 'None' });
  const layout = new ReportLayout(pdf, model.projectName, DATE.format(model.date), model.author);
  if (mode === 'comparison') comparison(layout, model, sections, renderings);
  else dossier(layout, model, sections, renderings?.get(model.variants[0].id));
  layout.footers();
  return pdf.output('blob');
}
