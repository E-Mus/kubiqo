import { analyzePlan, type AnalysisOptions, type Report } from '../analysis/analysis';
import { CELL, type ClearanceGrid } from '../analysis/clearance';
import { PASSAGE } from '../config/defaults';
import type { ResolvedRoom } from '../config/room';
import type { PlanState } from '../core/types';
import { dot, normAngle, rotY, sub } from '../core/math2d';
import { getDef } from '../furniture/registry';

export interface GeneratorWeights {
  space: number;
  daylight: number;
  seating: number;
}

interface Assessment {
  value: number;
  reasons: string[];
}

function fraction(value: number) {
  return Math.min(1, Math.max(0, value));
}

function centimeters(length: number) {
  return `${Math.round(length * 100)} cm`;
}

function largestFreeArea(grid: ClearanceGrid) {
  const { nx, blocked } = grid;
  const visited = new Uint8Array(blocked.length);
  let largest = 0;
  for (let first = 0; first < blocked.length; first++) {
    if (visited[first] || blocked[first]) continue;
    visited[first] = 1;
    const stack = [first];
    let size = 0;
    while (stack.length) {
      const cell = stack.pop()!;
      size++;
      const column = cell % nx;
      const neighbors = [cell - nx, cell + nx, column > 0 ? cell - 1 : -1, column < nx - 1 ? cell + 1 : -1];
      for (const neighbor of neighbors) {
        if (blocked[neighbor] !== 0 || visited[neighbor]) continue;
        visited[neighbor] = 1;
        stack.push(neighbor);
      }
    }
    largest = Math.max(largest, size);
  }
  return largest * CELL * CELL;
}

function assessSpace(report: Report, room: ResolvedRoom): Assessment {
  const area = largestFreeArea(report.grid);
  const reasons = [`${area.toFixed(1).replace('.', ',')} m² zusammenhängende freie Bodenfläche.`];
  const areaFraction = fraction(area / room.area);
  const passages = report.targets.filter((target) => (target.need ?? PASSAGE.tight) >= PASSAGE.tight);
  if (!passages.length) return { value: areaFraction, reasons };

  const narrowest = Math.min(...passages.map((target) => target.width));
  reasons.push(`Engste Stelle auf den Hauptwegen ${centimeters(narrowest)}.`);
  return { value: (areaFraction + fraction(narrowest / PASSAGE.comfortable)) / 2, reasons };
}

function assessBed(plan: PlanState, room: ResolvedRoom): Assessment | undefined {
  const door = room.openings.find((opening) => opening.id === 'entryDoor');
  const bed = plan.items.find((item) => item.visible && (item.type === 'bed' || item.type === 'loftBed'));
  if (!door || !bed) return undefined;
  const wall = room.segments[door.segment];
  const distance = Math.abs(dot(sub([bed.x, bed.z], door.center), wall.dir));
  const value = fraction((distance - (door.end - door.start) / 2) / 0.9);
  return { value, reasons: [value >= 0.5 ? 'Bett liegt seitlich zur Achse der Eingangstür.' : 'Bett steht nahe an der Achse der Eingangstür.'] };
}

function assessAlignment(plan: PlanState, room: ResolvedRoom): Assessment | undefined {
  const wallItems = plan.items.filter((item) => item.visible && getDef(item.type).placement?.backToWall);
  if (!wallItems.length) return undefined;
  const score = wallItems.reduce((sum, item) => {
    const front = rotY([0, 1], item.rot);
    const angle = Math.atan2(front[1], front[0]);
    const alignment = Math.min(...room.segments.map((seg) =>
      Math.abs(normAngle(angle - Math.atan2(seg.normal[1], seg.normal[0])))));
    return sum + fraction(1 - alignment / (Math.PI / 4));
  }, 0) / wallItems.length;
  return { value: score, reasons: [score > 0.9 ? 'Wandmöbel sind an den Raumwänden ausgerichtet.' : 'Einige Wandmöbel stehen schräg zu den Raumwänden.'] };
}

function assessStorage(report: Report, plan: PlanState): Assessment | undefined {
  const storage = plan.items.filter((item) => item.visible && ['wardrobe', 'cabinet', 'kallax', 'chest', 'bookshelf', 'sideboard'].includes(item.type));
  const routes = report.targets.filter((target) => storage.some(({ id }) => target.itemId === id));
  if (!routes.length) return undefined;
  const width = Math.min(...routes.map(({ width }) => width));
  return { value: fraction(width / PASSAGE.comfortable), reasons: [`Stauraumzugang an der engsten Stelle ${centimeters(width)}.`] };
}

function assessWindow(report: Report): Assessment | undefined {
  const desk = report.ergo;
  if (!desk || desk.lightSide === '–' || !Number.isFinite(desk.windowDistance)) return undefined;

  const sideOn = desk.lightSide === 'links' || desk.lightSide === 'rechts';
  // Dies ist eine Bewertung der Fensterlage, keine Beleuchtungsstärke.
  const proximity = 1 / (1 + desk.windowDistance / 2);
  return {
    value: (proximity + (sideOn ? 1 : 0)) / 2,
    reasons: [`Nächstes Fenster ${desk.lightSide} vom Arbeitsplatz, ${centimeters(desk.windowDistance)} Abstand.`],
  };
}

function assessSeating(report: Report, plan: PlanState): Assessment | undefined {
  const seatingIds = new Set(plan.items.filter((item) => item.visible && (
    item.type === 'couch' || item.type === 'armchair' || item.type === 'sofaElement' || item.type === 'diningChair'
  )).map((item) => item.id));
  if (!seatingIds.size) return undefined;

  const seats = report.viewers.filter((viewer) => viewer.kind === 'viewer' && seatingIds.has(viewer.itemId));
  if (report.projection) {
    const best = seats.reduce<(typeof seats)[number] | undefined>((pick, seat) => {
      const viewingScore = (candidate: typeof seat) => candidate.visible * fraction(1 - candidate.offAxis / 75);
      return !pick || viewingScore(seat) > viewingScore(pick) ? seat : pick;
    }, undefined);
    if (!best) return { value: 0, reasons: ['Kein Sitzplatz auf die Projektionsfläche ausgerichtet.'] };
    return {
      value: best.visible * fraction(1 - best.offAxis / 75),
      reasons: [`${Math.round(best.visible * 100)} % der Projektionsfläche sichtbar, ${Math.round(best.offAxis)}° seitlicher Blickwinkel (${best.label}).`],
    };
  }

  const approaches = report.targets.filter((target) => target.itemId && seatingIds.has(target.itemId));
  if (!approaches.length) return undefined;
  const width = Math.min(...approaches.map((target) => target.width));
  return { value: fraction(width / PASSAGE.comfortable), reasons: [`Engste Stelle auf den Wegen zum Sitzbereich ${centimeters(width)}.`] };
}

export function evaluateCandidate(
  plan: PlanState,
  room: ResolvedRoom,
  settings: AnalysisOptions,
  weights: GeneratorWeights,
): { score: number; reasons: string[] } | undefined {
  if (room.area <= 0 || room.errors.length) return undefined;
  const report = analyzePlan(plan, room, settings);
  if (report.collisions.length || report.warnings.some((warning) => warning.severity === 'error')) return undefined;

  const space = assessSpace(report, room);
  const assessments = [
    { weight: weights.space, assessment: space },
    { weight: weights.daylight, assessment: assessWindow(report) },
    { weight: weights.seating, assessment: assessSeating(report, plan) },
    { weight: 0.35, assessment: assessBed(plan, room) },
    { weight: 0.35, assessment: assessAlignment(plan, room) },
    { weight: 0.5, assessment: assessStorage(report, plan) },
  ];
  let totalWeight = 0;
  let weightedValue = 0;
  const reasons: string[] = [];
  for (const { weight, assessment } of assessments) {
    if (!assessment || !Number.isFinite(weight) || weight <= 0) continue;
    totalWeight += weight;
    weightedValue += weight * assessment.value;
    reasons.push(...assessment.reasons);
  }
  if (!totalWeight) return { score: Math.round(space.value * 1000) / 10, reasons: space.reasons };
  return { score: Math.round(weightedValue / totalWeight * 1000) / 10, reasons };
}
