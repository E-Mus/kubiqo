import { CELL, type ClearanceGrid } from '../analysis/clearance';
import { PASSAGE } from '../config/defaults';
import { leafSweep, type Opening, type ResolvedRoom } from '../config/room';
import { add, dist, dot, lerp2, mul, norm, pointInPolygon, rotY, sub } from '../core/math2d';
import type { V2 } from '../core/types';
import { compassToWorld } from '../render/sun';
import { ceilingPlanes, fixtureCorners, planeHeight, type ResolvedFixture } from '../room/construction';
import type { ReportVariant } from './model';
import { ACCENT, INK, PAPER, RULE, SECONDARY, type ReportLayout } from './pdfLayout';
import type { TechnicalSection } from './pdfTechnical';

export interface PlotBounds {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

export interface PlotBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PlotOptions {
  daylightSample?: number;
  section?: TechnicalSection;
  compact?: boolean;
}

export function getPlotBounds(room: ResolvedRoom, variants: readonly ReportVariant[]): PlotBounds {
  const bounds = { ...room.bounds };
  for (const variant of variants) {
    for (const item of variant.items) {
      for (const outline of item.footprints) {
        for (const [x, z] of outline) {
          bounds.minX = Math.min(bounds.minX, x);
          bounds.maxX = Math.max(bounds.maxX, x);
          bounds.minZ = Math.min(bounds.minZ, z);
          bounds.maxZ = Math.max(bounds.maxZ, z);
        }
      }
    }
  }
  return bounds;
}

export function openingNumber(opening: Opening, index: number): string {
  const prefix = opening.id === 'entryDoor' ? 'T' : opening.id === 'balconyDoor' ? 'B' : 'F';
  return prefix + (index + 1);
}

export function fixtureNumber(fixture: ResolvedFixture) {
  return 'B' + fixture.id.slice('bauteil-'.length);
}

export function metres(value: number, precision = 2): string {
  return value.toLocaleString('de-DE', { maximumFractionDigits: precision }) + ' m';
}

export function centimetres(value: number): string {
  return Math.round(value * 100).toLocaleString('de-DE') + ' cm';
}

function vectorPath(layout: ReportLayout, points: readonly V2[], style: 'S' | 'FD' | 'F' | null, closed: boolean) {
  if (points.length < 2) return;
  const [[x, y]] = points;
  const segments = points.slice(1).map(([nextX, nextY], index) => [nextX - points[index][0], nextY - points[index][1]]);
  layout.pdf.lines(segments, x, y, [1, 1], style, closed);
}

function path(layout: ReportLayout, points: readonly V2[], color: string, width: number, closed = false, fill?: string) {
  const { pdf } = layout;
  pdf.setDrawColor(color).setLineWidth(width);
  if (fill) pdf.setFillColor(fill);
  vectorPath(layout, points, fill ? 'FD' : 'S', closed);
}

export function scaleDenominator(fit: number) {
  const minimum = 1000 / Math.max(0.01, fit);
  return [20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200].find((candidate) => candidate >= minimum)
    ?? Math.ceil(minimum / 10) * 10;
}

export function scaleBar(layout: ReportLayout, x: number, y: number, maxWidth: number, denominator: number) {
  const maxMetres = maxWidth * denominator / 1000;
  const length = [5, 2, 1, 0.5, 0.25, 0.1].find((candidate) => candidate <= maxMetres);
  const style = { size: 7.6, color: SECONDARY };
  if (length) {
    const width = length * 1000 / denominator;
    const block = width / 2;
    layout.fill(x, y + 2.2, block, 1.1, INK);
    layout.fill(x + block, y + 2.2, block, 1.1, '#ffffff');
    layout.line(x, y + 2.2, x + width, y + 2.2, INK, 0.16);
    layout.line(x, y + 3.3, x + width, y + 3.3, INK, 0.16);
    layout.line(x + width, y + 2.2, x + width, y + 3.3, INK, 0.16);
    layout.text(metres(length), x + width + 1.4, y, style);
  }
  layout.text(`1:${denominator}`, x + maxWidth + 18, y, { ...style, align: 'right' });
}

const clearanceColors = ['#364440', '#76658c', '#ba7d70', '#e2af85', '#ecdfb0', '#f4f8ef'];
const clearanceLabels = [
  'Hindernis', 'Nicht erreichbar',
  `unter ${centimetres(PASSAGE.minimal)}`,
  `${Math.round(PASSAGE.minimal * 100)} bis unter ${centimetres(PASSAGE.tight)}`,
  `${Math.round(PASSAGE.tight * 100)} bis unter ${centimetres(PASSAGE.comfortable)}`,
  `ab ${centimetres(PASSAGE.comfortable)}`,
];
const SUN_PATCH = '#f1cf75';
const SUN_LINE = '#8d5b22';
const GLAZING_COLORS = { low: '#e1e9f1', medium: '#a7bdce', high: '#627f97' };

function legendChip(layout: ReportLayout, x: number, y: number, color: string, label: string) {
  layout.pdf.setDrawColor(SECONDARY).setFillColor(color).setLineWidth(0.15).rect(x, y + 0.1, 3.1, 2.45, 'FD');
  layout.text(label, x + 4.4, y, { size: 7.3, color: SECONDARY });
}

export function drawClearanceLegend(layout: ReportLayout, box: PlotBox) {
  const { x, y, width } = box;
  const columns = width >= 150 ? 6 : 2;
  layout.text('Geschätzte lokale Wegbreite · 5-cm-Raster', x, y, { size: 8, color: INK, bold: true });
  clearanceLabels.forEach((label, index) => {
    legendChip(layout, x + (index % columns) * width / columns, y + 5.2 + Math.floor(index / columns) * 4.8, clearanceColors[index], label);
  });
}

export function drawDaylightLegend(layout: ReportLayout, box: PlotBox) {
  const { x, y, width } = box;
  const compact = width < 130;
  const next = (index: number): V2 => compact ? [x, y + index * 5] : [x + index * width / 3, y];
  legendChip(layout, ...next(0), SUN_PATCH, 'Direkte Sonne am Boden');
  const opening = next(1);
  layout.line(opening[0], opening[1] + 1.5, opening[0] + 3.1, opening[1] + 1.5, SUN_LINE, 0.85);
  layout.text('Lichte Öffnung', opening[0] + 4.4, opening[1], { size: 7.3, color: SECONDARY });
  const direction = next(2);
  arrow(layout, [direction[0], direction[1] + 1.5], [direction[0] + 3.2, direction[1] + 1.5], SUN_LINE, 0.32, 1.3);
  layout.text('Richtung zur Sonne', direction[0] + 4.4, direction[1], { size: 7.3, color: SECONDARY });
}

export function drawGlazingLegend(layout: ReportLayout, box: PlotBox, glazing: ReportVariant['daylight']['glazing']) {
  const { x, y, width } = box;
  const narrow = width < 130;
  const step = width / glazing.bands.length;
  const headingStyle = { size: 8, color: INK, bold: true };
  const heading = layout.wrap('Relative Sicht zur Verglasung', width, headingStyle);
  heading.forEach((line, index) => layout.text(line, x, y + index * 3.9, headingStyle));
  glazing.bands.forEach(({ id, label }, index) =>
    legendChip(layout, x + (narrow ? 0 : index * step), y + heading.length * 3.9 + 1 + (narrow ? index * 4.2 : 0), GLAZING_COLORS[id], label),
  );
}

function clearanceClass(grid: ClearanceGrid, cell: number) {
  if (!grid.inside[cell]) return -1;
  if (grid.blocked[cell]) return 0;
  if (grid.reach[cell] <= 0.05) return 1;
  const width = grid.dist[cell] * 2;
  if (width < PASSAGE.minimal) return 2;
  if (width < PASSAGE.tight) return 3;
  if (width < PASSAGE.comfortable) return 4;
  return 5;
}

function clearancePatches(layout: ReportLayout, grid: ClearanceGrid, toPage: (point: V2) => V2, scale: number) {
  const size = CELL * scale;
  for (let row = 0; row < grid.nz; row++) {
    for (let column = 0; column < grid.nx;) {
      const band = clearanceClass(grid, row * grid.nx + column);
      let end = column + 1;
      while (end < grid.nx && clearanceClass(grid, row * grid.nx + end) === band) end++;
      if (band >= 0) {
        const [x, y] = toPage([grid.x0 + column * CELL, grid.z0 + row * CELL]);
        layout.fill(x, y, (end - column) * size + 0.012, size + 0.012, clearanceColors[band]);
      }
      column = end;
    }
  }
}

function arrow(layout: ReportLayout, start: V2, end: V2, color: string, width: number, head: number) {
  const dir = norm(sub(end, start));
  path(layout, [start, end], color, width);
  path(layout, [add(end, mul(rotY(dir, Math.PI * 0.8), head)), end, add(end, mul(rotY(dir, -Math.PI * 0.8), head))], color, width);
}

function sectionLine(layout: ReportLayout, section: TechnicalSection, toPage: (point: V2) => V2) {
  const start = toPage(section.start), end = toPage(section.end);
  if (dist(start, end) < 1) return [];
  const axis = norm(sub(end, start));
  const points: V2[] = [add(start, mul(axis, -2.7)), add(end, mul(axis, 2.7))];
  layout.pdf.setLineDashPattern([3, 1.4, 0.6, 1.4], 0);
  path(layout, points, INK, 0.32);
  layout.pdf.setLineDashPattern([], 0);
  for (const point of points) {
    const tip = add(point, mul(section.look, 4));
    arrow(layout, point, tip, INK, 0.35, 1.7);
    layout.text('A', point[0] - section.look[0] * 5, point[1] - section.look[1] * 5 - 1.4,
      { size: 8.3, bold: true, align: 'center' });
  }
  return points.flatMap((point) => [point, add(point, mul(section.look, 4)), add(point, mul(section.look, -5))]);
}

function drawRoofBreaks(layout: ReportLayout, room: ResolvedRoom, toPage: (point: V2) => V2) {
  const planes = ceilingPlanes(room);
  layout.pdf.setLineDashPattern([1.7, 1], 0);
  for (const [index, a] of planes.entries()) {
    for (const b of planes.slice(index + 1)) {
      const gradient = sub(a.gradient, b.gradient);
      if (Math.hypot(...gradient) < 1e-8) continue;
      const axis = rotY(norm(gradient), Math.PI / 2);
      const crossings: V2[] = [];
      for (const { a: start, b: end } of room.segments) {
        const from = planeHeight(a, start) - planeHeight(b, start);
        const to = planeHeight(a, end) - planeHeight(b, end);
        if (Math.abs(from) < 1e-8) crossings.push(start);
        if (from * to < 0 && Math.min(Math.abs(from), Math.abs(to)) >= 1e-8) {
          crossings.push(lerp2(start, end, from / (from - to)));
        }
      }
      crossings.sort((left, right) => dot(left, axis) - dot(right, axis));
      for (let i = 1; i < crossings.length; i++) {
        const start = crossings[i - 1], end = crossings[i];
        if (!pointInPolygon(lerp2(start, end, 0.5), room.polygon)) continue;
        let low = 0, high = 1;
        for (const other of planes) {
          const from = planeHeight(other, start) - planeHeight(a, start);
          const to = planeHeight(other, end) - planeHeight(a, end);
          if (Math.max(from, to) < -1e-8) {
            high = low;
            break;
          }
          if (from < -1e-8) low = Math.max(low, from / (from - to));
          if (to < -1e-8) high = Math.min(high, from / (from - to));
        }
        if (high - low > 1e-7 && dist(start, end) > 0.03) {
          path(layout, [toPage(lerp2(start, end, low)), toPage(lerp2(start, end, high))], '#79543d', 0.25);
        }
      }
    }
  }
  layout.pdf.setLineDashPattern([], 0);
}

export function drawPlan(
  layout: ReportLayout,
  room: ResolvedRoom,
  variant: ReportVariant,
  box: PlotBox,
  bounds: PlotBounds,
  layer: 'overview' | 'dimensioned' | 'access' | 'daylight' | 'glazing',
  options: PlotOptions = {},
) {
  const { pdf } = layout;
  const { x, y, width, height } = box;
  const analysisLayer = layer === 'access' || layer === 'daylight' || layer === 'glazing';
  const detailed = layer !== 'overview' && !options.compact;
  const margin = layer === 'dimensioned' ? 15 : detailed ? 10 : 5;
  const legendHeight = layer === 'access' && detailed ? (width >= 150 ? 12 : 23) : 0;
  const scaleSpace = 10 + legendHeight;
  const modelWidth = Math.max(0.01, bounds.maxX - bounds.minX);
  const modelHeight = Math.max(0.01, bounds.maxZ - bounds.minZ);
  const fit = Math.min((width - 2 * margin) / modelWidth, (height - 2 * margin - scaleSpace) / modelHeight);
  const denominator = scaleDenominator(fit);
  const scale = 1000 / denominator;
  const originX = x + (width - modelWidth * scale) / 2;
  const originY = y + (height - scaleSpace - modelHeight * scale) / 2;
  const toPage = ([wx, wz]: V2): V2 => [originX + (wx - bounds.minX) * scale, originY + (wz - bounds.minZ) * scale];
  const floor = room.polygon.map(toPage);
  const onWall = (opening: Opening, offset: number): V2 => {
    const wall = room.segments[opening.segment];
    return [wall.a[0] + wall.dir[0] * offset, wall.a[1] + wall.dir[1] * offset];
  };

  layout.fill(x, y, width, height, PAPER);
  pdf.setFillColor('#ffffff');
  vectorPath(layout, floor, 'F', true);
  const daylight = layer === 'daylight' ? variant.daylight.samples[options.daylightSample ?? 0] : undefined;
  const glazing = layer === 'glazing' ? variant.daylight.glazing : undefined;
  if (analysisLayer) {
    pdf.saveGraphicsState();
    vectorPath(layout, floor, null, true);
    pdf.clip().discardPath();
    if (layer === 'access') clearancePatches(layout, variant.clearance, toPage, scale);
    if (daylight) {
      pdf.setFillColor(SUN_PATCH);
      for (const patch of daylight.patches) vectorPath(layout, patch.points.map(toPage), 'F', true);
    }
    if (glazing) {
      for (const band of glazing.bands) {
        pdf.setFillColor(GLAZING_COLORS[band.id]);
        for (const patch of glazing.patches) if (patch.band === band.id) vectorPath(layout, patch.points.map(toPage), 'F', true);
      }
    }
    pdf.restoreGraphicsState();
  }
  path(layout, floor, INK, 0.58, true);
  const drawingOrder = [...variant.items].sort((a, b) => Number(b.walkable) - Number(a.walkable));
  for (const item of drawingOrder) {
    if (analysisLayer && item.walkable) continue;
    for (const outline of item.footprints) {
      path(layout, outline.map(toPage), analysisLayer ? '#596c62' : '#83958f', 0.16, true, analysisLayer ? undefined : '#dae5e0');
    }
  }
  for (const fixture of room.fixtures) {
    if (analysisLayer && !fixture.solid) continue;
    if (!fixture.solid) pdf.setLineDashPattern([1.2, 0.7], 0);
    path(layout, fixtureCorners(fixture).map(toPage), '#79543d', 0.25, true,
      fixture.solid && !analysisLayer ? '#eee4d9' : undefined);
    pdf.setLineDashPattern([], 0);
  }
  for (const [index, opening] of room.openings.entries()) {
    const start = toPage(onWall(opening, opening.start));
    const end = toPage(onWall(opening, opening.end));
    const blockedOpening = variant.blockedOpeningLabels.includes(opening.label)
      || opening.leaves.some((leaf) => variant.blockedOpeningLabels.includes(leaf.label));
    path(layout, [start, end], '#ffffff', 1.25);
    path(layout, [start, end], blockedOpening && layer === 'access' ? INK : ACCENT, blockedOpening && layer === 'access' ? 0.75 : 0.32);
    if (layer === 'access' && detailed) {
      for (const leaf of opening.leaves) {
        if (!leaf.checkCollision) continue;
        const blocked = variant.blockedOpeningLabels.includes(leaf.label) || variant.blockedOpeningLabels.includes(opening.label);
        if (blocked) pdf.setLineDashPattern([1.3, 0.9], 0);
        path(layout, leafSweep(leaf, 18).map(toPage), blocked ? INK : SECONDARY, blocked ? 0.39 : 0.2, true);
        pdf.setLineDashPattern([], 0);
      }
    }
    if (detailed) {
      const { normal } = room.segments[opening.segment];
      const labelX = (start[0] + end[0]) / 2 - normal[0] * 4.5;
      const labelY = (start[1] + end[1]) / 2 - normal[1] * 4.5;
      layout.text(openingNumber(opening, index), labelX, labelY - 1.3, { size: 7.5, bold: true, color: ACCENT, align: 'center' });
    }
  }
  if (daylight || glazing) {
    for (const opening of variant.daylight.apertures) {
      path(layout, [toPage(opening.from), toPage(opening.to)], glazing ? '#35566f' : SUN_LINE, 0.65);
    }
    if (daylight && daylight.sunAltitude > 0) {
      const start: V2 = [x + 5.3, y + 5.3];
      arrow(layout, start, add(start, mul(daylight.sunDirection, 4)), SUN_LINE, 0.35, 1.55);
    }
  }
  if (layer === 'dimensioned') {
    if (room.roofPlanes.length) drawRoofBreaks(layout, room, toPage);
    const north = compassToWorld(0, room.config.orientation.balconyAzimuth);
    const compass: V2 = [x + 9.5, y + 11];
    const tip = add(compass, mul(north, 4));
    arrow(layout, add(compass, mul(north, -2.7)), tip, INK, 0.32, 1.6);
    const label = add(compass, mul(north, 6.2));
    layout.text('N', label[0], label[1] - 1.4, { size: 7.6, bold: true, align: 'center' });
    for (const wall of room.segments) {
      const a = toPage(wall.a), b = toPage(wall.b);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 22) continue;
      const [nx, nz] = wall.normal;
      const o1: V2 = [a[0] - nx * 9, a[1] - nz * 9];
      const o2: V2 = [b[0] - nx * 9, b[1] - nz * 9];
      path(layout, [a, o1], RULE, 0.18);
      path(layout, [b, o2], RULE, 0.18);
      path(layout, [o1, o2], SECONDARY, 0.25);
      for (const [tx, ty] of [o1, o2]) {
        layout.line(tx - 0.9, ty + 1.1, tx + 0.9, ty - 1.1, SECONDARY);
      }
      let angle = -Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
      if (angle > 90) angle -= 180;
      if (angle < -90) angle += 180;
      const centreX = (o1[0] + o2[0]) / 2 - nx * 2.6;
      const centreY = (o1[1] + o2[1]) / 2 - nz * 2.6;
      layout.text(`W${wall.index + 1}  ${metres(wall.length)}`, centreX, centreY, { size: 8, color: SECONDARY, align: 'center', angle });
    }
  }
  if (layer === 'access' && detailed) {
    for (const target of variant.targets) {
      if (!target.reachable || target.path.length < 2) continue;
      pdf.setLineDashPattern([1.3, 0.75], 0);
      path(layout, target.path.map(toPage), ACCENT, 0.32);
      pdf.setLineDashPattern([], 0);
      if (target.bottleneck) {
        const [bx, by] = toPage(target.bottleneck);
        path(layout, [[bx, by - 1.4], [bx + 1.4, by], [bx, by + 1.4], [bx - 1.4, by]], INK, 0.21, true, '#ffffff');
      }
    }
  }
  const sectionMarks = (layer === 'dimensioned' || layer === 'overview') && options.section
    ? sectionLine(layout, options.section, toPage) : [];
  if (detailed && layer !== 'daylight' && layer !== 'glazing') {
    const occupied: V2[] = [...sectionMarks];
    const positions = layer === 'access'
      ? variant.targets.map((target, index) => ({ label: `L${index + 1}`, point: target.pos, warning: !target.reachable, fixture: false }))
      : [
        ...room.fixtures.map((fixture) => ({ label: fixtureNumber(fixture), point: [fixture.x, fixture.z] as V2, warning: false, fixture: true })),
        ...variant.items.filter((item) => item.footprints.length).map((item) => ({
          label: String(item.number), point: item.position, warning: false, fixture: false,
        })),
      ];
    for (const position of positions) {
      const source = toPage(position.point);
      let label = source;
      const fits = ([lx, ly]: V2) => lx >= x + 3.5 && lx <= x + width - 3.5 && ly >= y + 3.5 && ly <= y + height - 12 - legendHeight
        && occupied.every(([ox, oy]) => Math.hypot(ox - lx, oy - ly) > 5.7);
      for (let radius = 3.8; radius <= 34 && !fits(label); radius += 3.8) {
        for (let angle = 0; angle < 8; angle++) {
          const point: V2 = [source[0] + radius * Math.cos(angle * Math.PI / 4), source[1] + radius * Math.sin(angle * Math.PI / 4)];
          if (fits(point)) {
            label = point;
            break;
          }
        }
      }
      if (!fits(label)) continue;
      occupied.push(label);
      if (label !== source) path(layout, [source, label], SECONDARY, 0.18);
      const color = position.fixture ? '#79543d' : INK;
      pdf.setFillColor(position.warning ? INK : '#ffffff').setDrawColor(color).setLineWidth(0.24);
      pdf.circle(label[0], label[1], 2.45, 'FD');
      layout.text(position.label, label[0], label[1] - 1.27, { size: 6.9, color: position.warning ? '#ffffff' : color, bold: true, align: 'center' });
    }
  }
  scaleBar(layout, x + 3, y + height - 6 - legendHeight, Math.min(37, width - 23), denominator);
  if (legendHeight) drawClearanceLegend(layout, { x: x + 3, y: y + height - legendHeight, width: width - 6, height: legendHeight });
}
