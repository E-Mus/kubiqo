import type { WorldBox } from '../collision/collision';
import type { Opening, ResolvedRoom } from '../config/room';
import { add, distPointSegment, dot, mul, norm, pointInPolygon, rotY, signedDistToPolygon, sub } from '../core/math2d';
import type { V2 } from '../core/types';
import { ceilingAt, ceilingProfile, fixtureCorners } from '../room/construction';
import type { ReportVariant } from './model';
import { ACCENT, INK, PAPER, RULE, SECONDARY, type ReportLayout } from './pdfLayout';
import { fixtureNumber, metres, openingNumber, scaleBar, scaleDenominator, type PlotBox } from './pdfPlan';

type Interval = [number, number];

interface SectionWall {
  span: Interval;
  height: number;
  opening?: { label: string; type: Opening['id']; sill: number; top: number };
}

interface SectionMember {
  span: Interval;
  base: number;
  top: number;
  number: number;
}

interface SectionFixture {
  span: Interval;
  base: number;
  top: number;
  label: string;
  solid: boolean;
}

export interface TechnicalSection {
  start: V2;
  end: V2;
  look: V2;
  height: number;
  ceilingRange: Interval;
  floor: Interval[];
  ceiling: V2[][];
  walls: SectionWall[];
  members: SectionMember[];
  fixtures: SectionFixture[];
  focus?: { number: number; name: string };
}

/** Abschnitte einer Geraden, die innerhalb eines Polygons liegen. */
function cutIntervals(polygon: V2[], origin: V2, axis: V2, normal: V2): Interval[] {
  const crossings: number[] = [];
  for (const [index, a] of polygon.entries()) {
    const b = polygon[(index + 1) % polygon.length];
    const localA = sub(a, origin), localB = sub(b, origin);
    const distanceA = dot(localA, normal), distanceB = dot(localB, normal);
    if (Math.abs(distanceA) < 1e-8) crossings.push(dot(localA, axis));
    if (distanceA * distanceB < 0 && Math.min(Math.abs(distanceA), Math.abs(distanceB)) >= 1e-8) {
      const ratio = distanceA / (distanceA - distanceB);
      crossings.push(dot(add(localA, mul(sub(localB, localA), ratio)), axis));
    }
  }
  crossings.sort((a, b) => a - b);
  const intervals: Interval[] = [];
  for (let index = 1; index < crossings.length; index++) {
    const left = crossings[index - 1], right = crossings[index];
    if (right - left < 1e-7) continue;
    const midpoint = add(origin, mul(axis, (left + right) / 2));
    if (signedDistToPolygon(midpoint, polygon) >= -1e-8) intervals.push([left, right]);
  }
  return intervals;
}

function principalBox(room: ResolvedRoom, boxes: readonly WorldBox[]) {
  for (const type of ['loftBed', 'bed', 'wardrobe', 'couch', 'writingDesk', 'desk']) {
    const candidates = boxes.filter((box) => box.type === type && pointInPolygon([box.cx, box.cz], room.polygon));
    if (candidates.length) return candidates.reduce((a, b) => b.hx * b.hz > a.hx * a.hz ? b : a);
  }
  return undefined;
}

function intersectedWall(
  room: ResolvedRoom, station: number, outward: number, origin: V2, axis: V2, look: V2,
): SectionWall | undefined {
  const point = add(origin, mul(axis, station));
  const adjacent = room.segments.filter((wall) => distPointSegment(point, wall.a, wall.b) < 1e-6);
  const matching = adjacent.filter((wall) => dot(wall.normal, axis) * outward < -1e-7);
  if (!matching.length) return undefined;
  const wall = matching.reduce((a, b) => Math.abs(dot(b.normal, axis)) > Math.abs(dot(a.normal, axis)) ? b : a);
  const outer = mul(wall.normal, -wall.thickness);
  const strip = [wall.a, wall.b, add(wall.b, outer), add(wall.a, outer)];
  const thickness = cutIntervals(strip, origin, axis, look).find(([left, right]) =>
    (outward < 0 ? Math.abs(right - station) : Math.abs(left - station)) < 1e-6,
  );
  if (!thickness) return undefined;
  const at = dot(sub(point, wall.a), wall.dir);
  const index = room.openings.findIndex((opening) => opening.segment === wall.index && at >= opening.start && at <= opening.end);
  const opening = room.openings[index];
  return {
    span: thickness,
    height: ceilingAt(room, point),
    opening: opening ? { label: openingNumber(opening, index), type: opening.id, sill: opening.sill, top: opening.top } : undefined,
  };
}

function sectionCeiling(room: ResolvedRoom, floor: Interval[], origin: V2, axis: V2) {
  return floor.map(([left, right]) => {
    const start = add(origin, mul(axis, left)), end = add(origin, mul(axis, right));
    return ceilingProfile(room, start, end).map(({ t, height }): V2 => [left + t * (right - left), height]);
  });
}

function chooseAxis(room: ResolvedRoom, origin: V2, preferred: V2) {
  let axis = preferred, range = 0;
  for (const direction of [preferred, ...room.roofPlanes.map(({ gradient }) => norm(gradient))]) {
    const floor = cutIntervals(room.polygon, origin, direction, rotY(direction, Math.PI / 2));
    const heights = sectionCeiling(room, floor, origin, direction).flatMap((profile) => profile.map(([, height]) => height));
    const change = heights.length ? Math.max(...heights) - Math.min(...heights) : 0;
    if (change > range + 1e-7) {
      range = change;
      axis = direction;
    }
  }
  return axis;
}

export function buildTechnicalSection(room: ResolvedRoom, variant: ReportVariant): TechnicalSection {
  const main = principalBox(room, variant.boxes);
  const { minX, minZ, maxX, maxZ } = room.bounds;
  const center: V2 = [(minX + maxX) / 2, (minZ + maxZ) / 2];
  const fallback: V2 = pointInPolygon(center, room.polygon)
    ? center
    : add(room.segments[0].a, add(mul(room.segments[0].dir, room.segments[0].length / 2), mul(room.segments[0].normal, 0.05)));
  const origin: V2 = main ? [main.cx, main.cz] : fallback;
  let axis: V2 = main ? rotY(main.hx >= main.hz ? [1, 0] : [0, 1], main.rot) : maxX - minX >= maxZ - minZ ? [1, 0] : [0, 1];
  if (room.roofPlanes.length) axis = chooseAxis(room, origin, axis);
  if (axis[0] < -1e-8 || (Math.abs(axis[0]) <= 1e-8 && axis[1] < 0)) axis = mul(axis, -1);
  const look = rotY(axis, Math.PI / 2);
  const floor = cutIntervals(room.polygon, origin, axis, look);
  const ceiling = sectionCeiling(room, floor, origin, axis);
  const heights = ceiling.flatMap((profile) => profile.map(([, height]) => height));
  const ceilingRange: Interval = heights.length ? [Math.min(...heights), Math.max(...heights)] : [room.height, room.height];
  const start = add(origin, mul(axis, floor[0]?.[0] ?? 0));
  const end = add(origin, mul(axis, floor.at(-1)?.[1] ?? 0));
  const walls = floor.flatMap(([left, right]) => [
    intersectedWall(room, left, -1, origin, axis, look),
    intersectedWall(room, right, 1, origin, axis, look),
  ]).filter((wall) => wall !== undefined);
  const items = new Map(variant.items.map((item) => [item.id, item]));
  const mainItem = main ? items.get(main.itemId) : undefined;
  const focus = mainItem ? { number: mainItem.number, name: mainItem.name } : undefined;
  const members: SectionMember[] = [];
  for (const box of variant.boxes) {
    const item = items.get(box.itemId);
    if (!item || box.yMax - box.yMin < 1e-7) continue;
    for (const [left, right] of cutIntervals(box.corners, origin, axis, look)) {
      for (const [floorLeft, floorRight] of floor) {
        const span: Interval = [Math.max(left, floorLeft), Math.min(right, floorRight)];
        if (span[1] - span[0] > 1e-7) members.push({ span, base: box.yMin, top: box.yMax, number: item.number });
      }
    }
  }
  const fixtures = room.fixtures.flatMap((fixture) => cutIntervals(fixtureCorners(fixture), origin, axis, look).map((span) => ({
    span, base: fixture.y, top: fixture.y + fixture.height, label: fixtureNumber(fixture), solid: fixture.solid,
  })));
  return { start, end, look, height: room.height, ceilingRange, floor, ceiling, walls, members, fixtures, focus };
}

function wallSlice(layout: ReportLayout, wall: SectionWall, toX: (x: number) => number, toY: (y: number) => number) {
  const left = toX(wall.span[0]);
  const width = toX(wall.span[1]) - left;
  const fill = (base: number, top: number) => {
    if (top <= base) return;
    layout.pdf.setDrawColor(SECONDARY).setFillColor('#dce2df').setLineWidth(0.24);
    layout.pdf.rect(left, toY(top), width, toY(base) - toY(top), 'FD');
  };
  if (!wall.opening) {
    fill(0, wall.height);
    return;
  }
  const { sill, top, label, type } = wall.opening;
  fill(0, sill);
  fill(top, wall.height);
  const center = left + width / 2;
  if (type !== 'entryDoor') layout.line(center, toY(top), center, toY(sill), ACCENT, 0.25);
  layout.text(label, center, (toY(top) + toY(sill)) / 2 - 1.4, { color: ACCENT, align: 'center', size: 7.5, bold: true });
}

export function drawTechnicalSection(layout: ReportLayout, section: TechnicalSection, box: PlotBox) {
  const { x, y, width, height } = box;
  layout.fill(x, y, width, height, PAPER);
  if (!section.floor.length) {
    layout.text('Für diese Kontur liegt kein Schnitt vor.', x + 5, y + 5, { color: SECONDARY });
    return;
  }
  const lowest = Math.min(0, ...section.members.map(({ base }) => base));
  const highest = Math.max(section.ceilingRange[1], ...section.members.map(({ top }) => top));
  const left = Math.min(section.floor[0][0], ...section.walls.map(({ span }) => span[0]));
  const right = Math.max(section.floor.at(-1)![1], ...section.walls.map(({ span }) => span[1]));
  const denominator = scaleDenominator(Math.min((width - 28) / (right - left), (height - 29) / (highest - lowest)));
  const scale = 1000 / denominator;
  const toX = (value: number) => x + (width - (right - left) * scale) / 2 + (value - left) * scale;
  const toY = (value: number) => y + (height - 9 - (highest - lowest) * scale) / 2 + (highest - value) * scale;
  const floorY = toY(0);
  const text = { size: 7.6, color: SECONDARY, align: 'center' } as const;

  for (const [index, [start, end]] of section.floor.entries()) {
    const x1 = toX(start), x2 = toX(end);
    const profile = section.ceiling[index].map(([station, h]): V2 => [toX(station), toY(h)]);
    const interior: V2[] = [[x1, floorY], ...profile, [x2, floorY]];
    const offsets = interior.slice(1).map(([px, py], i) => [px - interior[i][0], py - interior[i][1]]);
    layout.pdf.setFillColor('#ffffff').lines(offsets, x1, floorY, [1, 1], 'F', true);
    layout.line(x1, floorY, x2, floorY, INK, 0.56);
    for (let i = 1; i < profile.length; i++) layout.line(...profile[i - 1], ...profile[i], INK, 0.56);
    if (x2 - x1 < 13) continue;
    const dimY = Math.max(toY(lowest), floorY) + 4;
    layout.line(x1, dimY, x2, dimY, SECONDARY);
    for (const station of [x1, x2]) layout.line(station - 0.75, dimY + 1, station + 0.75, dimY - 1, SECONDARY);
    layout.text(metres(end - start), (x1 + x2) / 2, dimY + 1.2, text);
  }
  for (const wall of section.walls) wallSlice(layout, wall, toX, toY);

  const positions = new Map<string, { x: number; top: number; fixture?: boolean }>();
  for (const { span, base, top, label, solid } of section.fixtures) {
    const x1 = toX(span[0]), x2 = toX(span[1]), y1 = toY(top), y2 = toY(base);
    layout.pdf.setDrawColor('#79543d').setFillColor('#eee4d9').setLineWidth(0.25);
    if (!solid) layout.pdf.setLineDashPattern([1.2, 0.75], 0);
    layout.pdf.rect(x1, y1, x2 - x1, y2 - y1, solid ? 'FD' : 'S');
    layout.pdf.setLineDashPattern([], 0);
    positions.set(label, { x: (x1 + x2) / 2, top: y1, fixture: true });
  }
  for (const { span, base, top, number } of section.members) {
    const x1 = toX(span[0]), x2 = toX(span[1]), y1 = toY(top), y2 = toY(base);
    layout.pdf.setDrawColor('#63736a').setFillColor('#dee9e3').setLineWidth(0.18);
    layout.pdf.rect(x1, y1, x2 - x1, y2 - y1, 'FD');
    const label = String(number);
    const previous = positions.get(label);
    if (!previous || y1 < previous.top) positions.set(label, { x: (x1 + x2) / 2, top: y1 });
  }
  const occupied: number[] = [];
  const mainLabel = String(section.focus?.number ?? '');
  for (const [label, point] of [...positions].sort(([a], [b]) =>
    Number(b === mainLabel) - Number(a === mainLabel),
  )) {
    const labelX = [0, -6.5, 6.5, -13, 13].map((offset) => point.x + offset).find((candidate) =>
      candidate >= x + 10 && candidate <= x + width - 10 && occupied.every((other) => Math.abs(other - candidate) > 5.5),
    );
    if (labelX === undefined) continue;
    occupied.push(labelX);
    const labelY = toY(highest) - 4.7;
    layout.line(point.x, point.top, labelX, labelY + 1.2, RULE);
    const color = point.fixture ? '#79543d' : INK;
    layout.pdf.setFillColor('#ffffff').setDrawColor(color).setLineWidth(0.23).circle(labelX, labelY, 2.45, 'FD');
    layout.text(label, labelX, labelY - 1.26, { size: 6.9, bold: true, color, align: 'center' });
  }
  const leftHeight = section.ceiling[0][0][1], rightHeight = section.ceiling.at(-1)!.at(-1)![1];
  const heightDimension = (dimX: number, height: number) => {
    const ceilingY = toY(height);
    layout.line(dimX, floorY, dimX, ceilingY, SECONDARY);
    for (const station of [floorY, ceilingY]) layout.line(dimX - 0.75, station + 1, dimX + 0.75, station - 1, SECONDARY);
    layout.text(metres(height), dimX - 1.1, (floorY + ceilingY) / 2 + 0.5, { ...text, angle: 90 });
  };
  heightDimension(toX(left) - 5, leftHeight);
  if (Math.abs(rightHeight - leftHeight) > 0.025) heightDimension(toX(right) + 7, rightHeight);
  scaleBar(layout, x + 3, y + height - 6, Math.min(37, width - 23), denominator);
}
