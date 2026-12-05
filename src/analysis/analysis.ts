/**
 * Raumplanungs-Analyse (rein geometrisch, läuft auch in Node).
 * Prüft Kollisionen, Laufwege, Fensterzugänglichkeit, Arbeitsplatzergonomie,
 * Projektion (Beamer, Hindernisse, Kopfschatten) und Sichtachsen.
 */
import type { ItemState, PlanState, Severity, V2, V3, Warning } from '../core/types';
import { add, cross, deg, dist, dot, len, mul, norm, pointInPolygon, raySegment, rotFacing, rotY, signedDistToPolygon, sub } from '../core/math2d';
import { hasEditableContour, type Opening, type ResolvedRoom } from '../config/room';
import { ERGO, PASSAGE } from '../config/defaults';
import {
  allWorldBoxes, boxesOverlap, detectCollisions, effectiveY, itemWorldBoxes, localDirToWorld, localToWorld, localToWorld3,
  segmentBlocked, type Collision, type WorldBox,
} from '../collision/collision';
import { getDef } from '../furniture/registry';
import type { BuildContext } from '../furniture/types';
import { num, str } from '../furniture/types';
import { deskMetrics } from '../furniture/defs/desk';
import { loftBedMetrics } from '../furniture/defs/loftBed';
import { allowedShiftH, projectorGeometry, screenGeometry } from '../furniture/defs/misc';
import { blocksClearance, buildClearance, evaluateTarget, freeArea, type ClearanceGrid, type TargetResult } from './clearance';
import { ceilingAt, minCeiling } from '../room/construction';

export interface ViewerResult {
  itemId: string;
  label: string;
  kind: 'viewer' | 'lying';
  eye: V3;
  distance: number;
  ratio: number;
  hAngle: number;
  offAxis: number;
  vAngle: number;
  visible: number;
  blockers: string[];
  severity: Severity;
  samples: { p: V3; ok: boolean }[];
}

export interface ImageRect {
  center: V3;
  normal: V3;
  right: V3;
  up: V3;
  w: number;
  h: number;
  corners: V3[];
}

export interface ProjectionResult {
  screenId: string;
  screenName: string;
  rect: ImageRect;
  projectorId?: string;
  lens?: V3;
  aimRot?: number;
  throwDistance?: number;
  throwNeeded?: number;
  distanceRange?: [number, number];
  fits?: 'ok' | 'tooFar' | 'tooClose';
  actual?: ImageRect;
  keystoneV?: number;
  keystoneH?: number;
  /** benötigter Lens Shift (Anteil Bildhöhe/-breite) und Grenzen */
  shiftV?: number;
  shiftH?: number;
  shiftVmax?: number;
  shiftHmax?: number;
  shiftOk?: boolean;
  /** größtmögliche Bildbreite bei aktuellem Abstand (Weitwinkel) */
  maxWidth?: number;
  blockedFraction: number;
  blockers: string[];
  samples: { p: V3; ok: boolean }[];
  wallInfo: string;
  wallOk: boolean;
  headShadows: string[];
}

export interface ErgoResult {
  deskId: string;
  deskName: string;
  standing: boolean;
  height: number;
  recommended: number;
  hasMonitor: boolean;
  monitorTop: number;
  eyeHeight: number;
  underBed: boolean;
  maxHeight: number;
  maxHeightLimiter: string;
  lightSide: 'links' | 'rechts' | 'vorne' | 'hinten' | '–';
  windowDistance: number;
  chairDepth: number;
}

export interface Check {
  id: string;
  label: string;
  value: string;
  severity: Severity;
  sort?: number;
}

export interface Report {
  collisions: Collision[];
  warnings: Warning[];
  targets: TargetResult[];
  grid: ClearanceGrid;
  projection?: ProjectionResult;
  viewers: ViewerResult[];
  ergo?: ErgoResult;
  checks: Check[];
  boxes: WorldBox[];
  doorStart: V2;
  durationMs: number;
}

export interface AnalysisOptions {
  userHeight: number;
  rightHanded: boolean;
}

const cm = (m: number) => `${Math.round(m * 100)} cm`;
const v3 = {
  sub: (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: (a: V3) => Math.hypot(a[0], a[1], a[2]),
  norm: (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  angle: (a: V3, b: V3) => Math.acos(Math.max(-1, Math.min(1, v3.dot(v3.norm(a), v3.norm(b))))),
};

export function buildCtx(room: ResolvedRoom, userHeight: number): BuildContext {
  return {
    ceiling: room.height, userHeight,
    ceilingAt: room.roofPlanes.length ? (point) => ceilingAt(room, point) : undefined,
  };
}

/** Ausrichtung des Beamers auf die Projektionsfläche (Gierwinkel) */
export function aimRotation(projector: ItemState, target: V3): number {
  return rotFacing([target[0] - projector.x, target[2] - projector.z]);
}

export function screenRect(s: ItemState, ctx: BuildContext, widthOverride?: number, heightOverride?: number): ImageRect {
  const g = screenGeometry(s.params);
  const w = widthOverride ?? g.w, h = heightOverride ?? g.h;
  const center = localToWorld3(s, [0, g.centerY, g.faceZ], ctx);
  const normal = localDirToWorld(s, [0, 0, 1]);
  const right = localDirToWorld(s, [1, 0, 0]);
  const up: V3 = [0, 1, 0];
  const c = (sx: number, sy: number) => v3.add(v3.add(center, v3.mul(right, (sx * w) / 2)), v3.mul(up, (sy * h) / 2));
  return { center, normal, right, up, w, h, corners: [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)] };
}

function rectPoint(r: ImageRect, u: number, v: number): V3 {
  // u, v ∈ [-1, 1]
  return v3.add(v3.add(r.center, v3.mul(r.right, (u * r.w) / 2)), v3.mul(r.up, (v * r.h) / 2));
}

export function projectorLens(p: ItemState, ctx: BuildContext, rot?: number): V3 {
  const g = projectorGeometry(p.params);
  return localToWorld3({ ...p, rot: rot ?? p.rot }, g.lens, ctx);
}

export function analyzePlan(plan: PlanState, room: ResolvedRoom, opts: AnalysisOptions): Report {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const ctx = buildCtx(room, opts.userHeight);
  const warnings: Warning[] = [];
  const checks: Check[] = [];
  const items = plan.items.filter((i) => i.visible);
  // Die historischen WG-Vergleiche behalten ihre angepassten Kriterien.
  const generalCriteria = hasEditableContour(room.config);

  // Beamer mit Auto-Ausrichtung vorab drehen, damit Kollisionen/Strahlen stimmen
  const screenItem = items.find((i) => i.type === 'screen');
  const planEff: PlanState = { ...plan, items: plan.items.map((it) => {
    if (it.type === 'projector' && screenItem && it.params.autoAim) {
      const r = screenRect(screenItem, ctx);
      return { ...it, rot: aimRotation(it, r.center) };
    }
    return it;
  }) };
  const effItems = planEff.items.filter((i) => i.visible);
  const boxes = allWorldBoxes(planEff, ctx, room);
  const collisions = detectCollisions(planEff, room, ctx, boxes);

  // --- Fenster / Türen: welche Flügel lassen sich öffnen? ---
  const opColl = collisions.filter((c) => c.kind === 'opening');
  const blockedLabels = new Set(opColl.map((c) => c.zone?.label ?? ''));
  const innerLeaves = room.openings.flatMap((o) => o.leaves.filter((l) => l.checkCollision));
  const isBlocked = (pred: (l: (typeof innerLeaves)[number]) => boolean) => innerLeaves.some((l) => pred(l) && blockedLabels.has(l.label));
  const openingBlocked = (opening: Opening) => opening.leaves.some((leaf) => leaf.checkCollision && blockedLabels.has(leaf.label));
  const winMainBlocked = isBlocked((l) => l.openingId === 'window' && l.part === 'main');
  const winTransomBlocked = isBlocked((l) => l.openingId === 'window' && l.part === 'transom');
  const balBlocked = isBlocked((l) => l.openingId === 'balconyDoor' && l.part === 'main');
  const balTransomBlocked = isBlocked((l) => l.openingId === 'balconyDoor' && l.part === 'transom');
  const doorBlocked = isBlocked((l) => l.openingId === 'entryDoor');

  for (const c of collisions) {
    const lbl = c.zone?.label ?? '';
    // Blockierte Fensterflügel sind ein Kompromiss (Lüften über Oberlichter/Balkontür), keine harte Kollision
    const soft = c.kind === 'opening' && (lbl.startsWith('Fensterflügel') || lbl.startsWith('Oberlicht'));
    warnings.push({
      severity: soft ? 'warn' : 'error',
      category: c.kind === 'opening' ? 'Fenster & Türen' : c.kind === 'zone' ? 'Öffnungsbereiche' : c.kind === 'item' ? 'Kollision' : 'Wände & Decke',
      message: c.message,
      itemIds: c.itemIds,
    });
  }

  // --- Laufwege ---
  const entries = room.openings.filter((o) => o.id === 'entryDoor');
  const entry = generalCriteria ? entries.find((o) => !openingBlocked(o)) ?? entries[0] : entries[0];
  const seg = entry ? room.segments[entry.segment] : room.segments[0];
  const doorStart: V2 = entry ? add(entry.center, mul(seg.normal, 0.45)) : [room.bounds.minX + 0.5, room.bounds.maxZ - 0.5];
  const grid = buildClearance(room, boxes, doorStart, opts.userHeight);
  const targets: TargetResult[] = [];
  const openingTargets = new Map<Opening, TargetResult>();
  for (const op of room.openings) {
    // Wenn die unteren Fensterflügel ohnehin blockiert sind, muss man nicht vor das Fenster treten können
    if (generalCriteria ? op === entry || openingBlocked(op) : op.id === 'entryDoor' || (op.id === 'window' && winMainBlocked)) continue;
    const s = room.segments[op.segment];
    const lw = Math.max(...op.leaves.filter((l) => l.layer === 'inner' && l.part === 'main').map((l) => l.width), 0.3);
    const approach = generalCriteria ? op.id === 'entryDoor' ? 0.45 : Math.min(lw + 0.22, 0.75) : lw + 0.22;
    let pt = add(op.center, mul(s.normal, approach));
    let label = generalCriteria ? op.label : op.id === 'window' ? 'Fenster' : 'Balkontür';
    if (op.id === 'window') {
      // Steht ein niedriges Möbel (unter der Brüstung) davor, wird über den Tisch hinweg geöffnet
      const lowAt = (q: V2) => boxes.find((bx) => bx.yMin < 1 && bx.yMax <= op.sill + 0.05 && bx.type !== 'officeChair' && pointInBoxPlan(q, bx));
      let lowItem = lowAt(pt);
      let d = approach;
      while (lowItem && d < 1.4) { d += 0.05; pt = add(op.center, mul(s.normal, d)); const n = lowAt(pt); if (!n) { label += ` (über ${lowItem.itemName})`; break; } lowItem = n; }
    }
    const t = evaluateTarget(grid, label, pt, 0.3);
    t.need = PASSAGE.tight;
    targets.push(t);
    openingTargets.set(op, t);
  }
  for (const it of effItems) {
    const def = getDef(it.type);
    for (const ap of def.accessPoints?.(it.params) ?? []) {
      const t = evaluateTarget(grid, it.name === def.defaultName ? ap.label : `${ap.label} (${it.name})`, localToWorld(it, ap.pos), 0.32, it.id);
      t.need = ap.need ?? PASSAGE.tight;
      targets.push(t);
    }
  }
  const obstacles = boxes.filter(blocksClearance);
  for (const t of targets) {
    const w = cm(t.width);
    const need = t.need ?? PASSAGE.tight;
    if (t.reachable && t.width >= need && (t.width >= PASSAGE.comfortable || need < PASSAGE.tight)) continue;
    const ids = new Set(t.itemId ? [t.itemId] : []);
    const point = t.bottleneck ?? t.pos;
    const radius = t.width / 2 + 0.075;
    for (const obstacle of obstacles) {
      if (signedDistToPolygon(point, obstacle.corners) >= -radius) ids.add(obstacle.itemId);
    }
    const itemIds = ids.size ? [...ids] : undefined;
    if (!t.reachable) warnings.push({ severity: 'error', category: 'Laufwege', message: `${t.label}: nicht erreichbar`, itemIds });
    else if (t.width < need * 0.75) warnings.push({ severity: 'error', category: 'Laufwege', message: `${t.label}: Engstelle nur ${w} breit (benötigt ≥ ${cm(need)})`, itemIds });
    else if (t.width < need) warnings.push({ severity: 'warn', category: 'Laufwege', message: `${t.label}: sehr eng (${w}, benötigt ≥ ${cm(need)})`, itemIds });
    else warnings.push({ severity: 'info', category: 'Laufwege', message: `${t.label}: Durchgang ${w} (knapp, < 80 cm)`, itemIds });
  }

  if (generalCriteria) {
    for (const [index, opening] of room.openings.entries()) {
      const blocked = openingBlocked(opening);
      const route = openingTargets.get(opening);
      const blockedSeverity = opening.id === 'entryDoor' ? 'error' : 'warn';
      checks.push({
        id: `opening-${index}`, label: opening.label,
        value: blocked ? 'blockiert' : route && !route.reachable ? 'nicht erreichbar' : route ? `frei · Weg ${cm(route.width)}` : 'frei',
        severity: blocked ? blockedSeverity : route && (!route.reachable || route.width < PASSAGE.tight) ? 'warn' : 'ok',
      });
    }
  } else {
    const winT = targets.find((t) => t.label.startsWith('Fenster'));
    const balT = targets.find((t) => t.label === 'Balkontür');
    checks.push({
      id: 'window', label: 'Fenster öffnen',
      value: winMainBlocked ? (winTransomBlocked ? 'unten und Oberlicht blockiert' : 'unten blockiert · Oberlicht frei') : winT && winT.width < PASSAGE.minimal ? 'schwer erreichbar' : 'frei',
      severity: winMainBlocked ? (winTransomBlocked ? 'error' : 'warn') : winT && winT.width < PASSAGE.minimal ? 'warn' : 'ok',
    });
    checks.push({ id: 'balcony', label: 'Balkontür', value: balBlocked ? 'blockiert' : balT ? `frei · Weg ${cm(balT.width)}` : 'frei', severity: balBlocked ? 'error' : balT && balT.width < PASSAGE.tight ? 'warn' : 'ok' });
    checks.push({ id: 'door', label: 'Eingangstür', value: doorBlocked ? 'blockiert' : 'frei', severity: doorBlocked ? 'error' : 'ok' });
  }

  // --- Lüften ---
  const area = (pred: (l: (typeof innerLeaves)[number]) => boolean) => innerLeaves.filter((l) => pred(l) && !blockedLabels.has(l.label)).reduce((sum, l) => sum + l.width * (l.yMax - l.yMin), 0);
  const aBal = area((l) => l.openingId === 'balconyDoor' && l.part === 'main');
  const aTr = area((l) => l.part === 'transom');
  const aWin = area((l) => l.openingId === 'window' && l.part === 'main');
  const free = aBal + aTr + aWin;
  const target = room.area / 20;
  const parts = [aBal > 0 && `Balkontür ${aBal.toFixed(1).replace('.', ',')}`, aTr > 0 && `Oberlichter ${aTr.toFixed(2).replace('.', ',')}`, aWin > 0 && `Fenster ${aWin.toFixed(1).replace('.', ',')}`].filter(Boolean).join(' · ');
  if (!generalCriteria || room.openings.some((o) => o.id === 'window')) {
    checks.push({ id: 'vent', label: 'Lüften (frei öffenbar)', value: `${free.toFixed(1).replace('.', ',')} m²${!generalCriteria && parts ? ` (${parts})` : ''} · Richtwert ≥ ${target.toFixed(1).replace('.', ',')} m²`, severity: free >= target * 2 ? 'ok' : free >= target ? 'info' : 'warn', sort: free });
  }
  if (!generalCriteria && winMainBlocked) {
    const tr = room.openings.find((o) => o.id === 'window');
    let reach = '';
    if (tr && tr.transom > 0) {
      const handle = tr.top - 0.08;
      const fromBed = effItems.some((b2) => {
        if (b2.type !== 'loftBed') return false;
        const L = num(b2.params, 'length'), W = num(b2.params, 'width');
        const poly: V2[] = ([[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]] as V2[]).map((q) => localToWorld(b2, q));
        return poly.some((q) => dist(q, tr.center) < 1.0) || pointInPolygon(tr.center, poly);
      });
      reach = fromBed ? 'Die Oberlichter sind vom Hochbett aus gut erreichbar.' : handle > opts.userHeight * 1.25 ? `Oberlicht-Griff auf ca. ${cm(handle)} – zum Öffnen ist ein Tritt nötig.` : '';
    }
    warnings.push({
      severity: free >= target ? 'info' : 'warn', category: 'Fenster & Türen',
      message: `Untere Fensterflügel blockiert. Gelüftet wird über ${aBal > 0 ? 'die Balkontür' : ''}${aBal > 0 && aTr > 0 ? ' und ' : ''}${aTr > 0 ? 'die Oberlichter' : ''} (${free.toFixed(1).replace('.', ',')} m² frei öffenbar, Richtwert ≥ ${target.toFixed(1).replace('.', ',')} m²). ${reach} Beim Kastenfenster müssen innere und äußere Oberlichter geöffnet werden.`,
    });
  }
  if (!generalCriteria && balTransomBlocked) warnings.push({ severity: 'info', category: 'Fenster & Türen', message: 'Oberlicht der Balkontür ist blockiert.' });
  const nColl = collisions.filter((c) => c.kind === 'item' || c.kind === 'wall' || c.kind === 'ceiling' || c.kind === 'fixture').length;
  checks.push({ id: 'collisions', label: 'Kollisionen', value: nColl === 0 ? 'keine' : `${nColl}`, severity: nColl ? 'error' : 'ok', sort: nColl });
  const primary = targets.filter((t) => (t.need ?? PASSAGE.tight) >= PASSAGE.tight);
  const minT = primary.length ? primary.reduce((a, b) => (a.width < b.width ? a : b)) : undefined;
  const minPrimary = minT?.width ?? 0;
  checks.push({ id: 'passage', label: 'Engste Wegstelle', value: minT ? `${cm(minPrimary)} (${minT.label})` : generalCriteria ? 'Keine Wegziele' : '–', severity: generalCriteria && !minT ? 'info' : minPrimary >= PASSAGE.comfortable ? 'ok' : minPrimary >= PASSAGE.tight ? 'info' : minPrimary >= PASSAGE.minimal ? 'warn' : 'error', sort: minPrimary });
  const fa = freeArea(grid);
  checks.push({ id: 'free', label: 'Freie Bodenfläche', value: `${fa.toFixed(1).replace('.', ',')} m² von ${room.area.toFixed(1).replace('.', ',')} m²`, severity: 'info', sort: fa });
  for (const item of room.roofPlanes.length ? effItems.filter(({ type }) => type === 'loftBed') : []) {
    const halfLength = num(item.params, 'length') / 2, halfWidth = num(item.params, 'width') / 2;
    const footprint: V2[] = [[-halfLength, -halfWidth], [halfLength, -halfWidth], [halfLength, halfWidth], [-halfLength, halfWidth]];
    const headroom = minCeiling(room, footprint.map((point) => localToWorld(item, point)))
      - effectiveY(item, ctx) - loftBedMetrics(item.params).mattressTop;
    checks.push({
      id: `headroom-${item.id}`, label: `Kopffreiheit · ${item.name}`, value: cm(headroom),
      severity: headroom >= opts.userHeight * 0.48 ? 'ok' : headroom > 0 ? 'warn' : 'error', sort: headroom,
    });
    if (headroom < opts.userHeight * 0.48) warnings.push({
      severity: headroom > 0 ? 'warn' : 'error', category: 'Ergonomie',
      message: `${item.name}: geringste Kopffreiheit über der Matratze ${cm(headroom)}.`, itemIds: [item.id],
    });
  }
  for (const message of room.constructionErrors) warnings.push({ severity: 'error', category: 'Raumaufmaß', message });

  // --- Ergonomie ---
  const ergo = analyzeDesk(effItems, boxes, room, ctx, opts, warnings);
  if (ergo) {
    const far = ergo.windowDistance > 3.2;
    if (!generalCriteria || Number.isFinite(ergo.windowDistance)) {
      checks.push({ id: 'daylight', label: 'Tageslicht am Schreibtisch', value: far ? `kaum · ${cm(ergo.windowDistance)} zum Fenster` : `${ergo.lightSide} · ${cm(ergo.windowDistance)} zum Fenster`, severity: far ? 'info' : ergo.lightSide === (opts.rightHanded ? 'links' : 'rechts') && ergo.windowDistance < 2.2 ? 'ok' : ergo.lightSide === 'links' || ergo.lightSide === 'rechts' ? 'info' : 'warn', sort: -ergo.windowDistance });
    }
    checks.push({ id: 'deskmax', label: 'Max. Tischhöhe', value: `${cm(ergo.maxHeight)}${ergo.maxHeightLimiter ? ` (${ergo.maxHeightLimiter})` : ''}`, severity: ergo.maxHeight >= ERGO.standDeskFactor * opts.userHeight ? 'ok' : 'warn', sort: ergo.maxHeight });
    checks.push({ id: 'chair', label: 'Platz hinter dem Tisch', value: cm(ergo.chairDepth), severity: ergo.chairDepth >= ERGO.minChairDepth ? 'ok' : ergo.chairDepth >= 0.6 ? 'warn' : 'error', sort: ergo.chairDepth });
  }

  // --- Projektion & Sichtachsen ---
  let projection: ProjectionResult | undefined;
  const viewers: ViewerResult[] = [];
  const scr = effItems.find((i) => i.type === 'screen');
  if (scr) {
    projection = analyzeProjection(scr, effItems, boxes, room, ctx, warnings);
    const rect = projection.actual ?? projection.rect;
    for (const it of effItems) {
      if (!generalCriteria && !['couch', 'sofaElement', 'armchair', 'loftBed', 'bed', 'diningChair'].includes(it.type)) continue;
      const def = getDef(it.type);
      for (const a of def.anchors?.(it.params, ctx) ?? []) {
        if (a.kind === 'desk') continue;
        const eye = localToWorld3(it, a.eye, ctx);
        const look = localDirToWorld(it, a.look);
        const toScreen = v3.sub(rect.center, eye);
        // Sitzplätze, die vom Bild weg schauen (z. B. Lesesessel am Fenster), nicht bewerten
        if (a.kind === 'viewer' && deg(v3.angle([look[0], 0, look[2]], [toScreen[0], 0, toScreen[2]])) > 75) continue;
        viewers.push(evaluateViewer(it, a.label, a.kind === 'lying' ? 'lying' : 'viewer', eye, a.ignoreOwnTags, rect, scr.id, boxes));
      }
    }
    // Kopfschatten
    if (projection.lens && projection.actual) {
      for (const v of viewers) {
        if (headInBeam(v.eye, projection.lens, projection.actual)) projection.headShadows.push(v.label);
      }
      for (const h of projection.headShadows) warnings.push({ severity: 'warn', category: 'Heimkino', message: `Kopfschatten: ${h} ragt in den Lichtkegel` });
    }
    for (const v of viewers) {
      if (v.severity === 'error' || v.severity === 'warn') {
        const why: string[] = [];
        if (v.visible < 0.999) why.push(`${Math.round((1 - v.visible) * 100)} % verdeckt${v.blockers.length ? ` durch ${v.blockers.join(', ')}` : ''}`);
        if (v.offAxis > 35) why.push(`${Math.round(v.offAxis)}° seitlich`);
        if (v.hAngle < 22) why.push(`Bild wirkt klein (${Math.round(v.hAngle)}°)`);
        if (v.hAngle > 52) why.push(`sehr nah (${Math.round(v.hAngle)}°)`);
        if (v.kind === 'viewer' && (v.vAngle < -15 || v.vAngle > 18)) why.push(`Blickwinkel vertikal ${Math.round(v.vAngle)}°`);
        if (v.kind === 'lying' && (v.vAngle < -35 || v.vAngle > 10)) why.push(`Blickwinkel vertikal ${Math.round(v.vAngle)}°`);
        warnings.push({ severity: v.severity, category: 'Sichtachsen', message: `${v.label}: ${why.join(' · ') || 'eingeschränkt'}`, itemIds: [v.itemId] });
      }
    }
    const seats = viewers.filter((v) => v.kind === 'viewer' && (generalCriteria || v.label.startsWith('Couch') || v.label.startsWith('Sofa-Element')));
    const best = seats.length ? seats.reduce((a, b) => (scoreViewer(a) > scoreViewer(b) ? a : b)) : undefined;
    checks.push({ id: 'image', label: 'Bild', value: `${cm(rect.w)} breit${projection.fits && projection.fits !== 'ok' ? ' (Beamer passt nicht)' : ''}`, severity: projection.fits && projection.fits !== 'ok' ? 'warn' : projection.wallOk ? 'ok' : 'warn', sort: rect.w });
    checks.push({ id: 'beam', label: 'Lichtkegel frei', value: projection.lens ? `${Math.round((1 - projection.blockedFraction) * 100)} %` : 'kein Beamer', severity: !projection.lens ? 'info' : projection.blockedFraction > 0.01 ? 'error' : projection.headShadows.length ? 'warn' : 'ok', sort: 1 - projection.blockedFraction });
    if (best) checks.push({ id: 'couchview', label: generalCriteria ? 'Sitzplatz → Bild' : 'Couch → Bild', value: `${Math.round(best.hAngle)}° Sehwinkel · ${Math.round(best.offAxis)}° seitlich · ${Math.round(best.visible * 100)} % sichtbar`, severity: best.severity, sort: scoreViewer(best) });
    else if (!generalCriteria) checks.push({ id: 'couchview', label: 'Couch → Bild', value: 'keine Couch', severity: 'warn' });
    const bedV = viewers.find((v) => v.kind === 'lying');
    if (bedV) checks.push({ id: 'bedview', label: generalCriteria || items.find((it) => it.id === bedV.itemId)?.type === 'bed' ? 'Bett → Bild' : 'Hochbett → Bild', value: `${Math.round(bedV.visible * 100)} % sichtbar · ${Math.round(bedV.offAxis)}° seitlich`, severity: bedV.severity, sort: scoreViewer(bedV) });
  } else if (!generalCriteria || items.some((it) => it.type === 'projector')) {
    warnings.push({ severity: 'info', category: 'Heimkino', message: 'Keine Projektionsfläche platziert.' });
  }
  const seatCount = effItems.reduce((n, it) => {
    if (!generalCriteria && !['couch', 'sofaElement', 'armchair'].includes(it.type)) return n;
    const anchors = getDef(it.type).anchors?.(it.params, ctx) ?? [];
    return n + anchors.filter((anchor) => anchor.kind === 'viewer').length;
  }, 0);
  if (!generalCriteria || seatCount > 0) {
    checks.push({ id: 'seats', label: generalCriteria ? 'Sitzplätze' : 'Sitzplätze (Couch/Sessel)', value: `${seatCount}`, severity: generalCriteria ? 'info' : seatCount >= 3 ? 'ok' : seatCount >= 2 ? 'info' : 'warn', sort: seatCount });
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return { collisions, warnings, targets, grid, projection, viewers, ergo, checks, boxes, doorStart, durationMs: t1 - t0 };
}

function pointInBoxPlan(q: V2, b: WorldBox) {
  const l = rotY([q[0] - b.cx, q[1] - b.cz], -b.rot);
  return Math.abs(l[0]) <= b.hx && Math.abs(l[1]) <= b.hz;
}

function scoreViewer(v: ViewerResult) {
  return v.visible * 100 - Math.max(0, v.offAxis - 15) - Math.abs(v.hAngle - 36) * 0.8;
}

function headInBeam(eye: V3, lens: V3, r: ImageRect): boolean {
  const toC = v3.sub(r.center, lens);
  const nIn = v3.mul(r.normal, -1);
  const den = v3.dot(toC, nIn);
  if (den <= 0) return false;
  const rel = v3.sub(eye, lens);
  const t = v3.dot(rel, nIn) / den; // 0 = Linse, 1 = Bildebene
  if (t <= 0.05 || t >= 1) return false;
  const onPlane = v3.add(lens, v3.mul(rel, 1 / t));
  const d = v3.sub(onPlane, r.center);
  const margin = 0.12 / t; // Kopfradius auf Bildebene projiziert
  return Math.abs(v3.dot(d, r.right)) < r.w / 2 + margin && Math.abs(v3.dot(d, r.up)) < r.h / 2 + margin && Math.abs(v3.dot(d, r.up)) > -1;
}

function evaluateViewer(it: ItemState, label: string, kind: 'viewer' | 'lying', eye: V3, ignore: string[] | 'all' | undefined, r: ImageRect, screenId: string, boxes: WorldBox[]): ViewerResult {
  const toC = v3.sub(r.center, eye);
  const distance = v3.len(toC);
  const left = rectPoint(r, -1, 0), right = rectPoint(r, 1, 0);
  const hAngle = deg(v3.angle(v3.sub(left, eye), v3.sub(right, eye)));
  const fromC: V2 = [eye[0] - r.center[0], eye[2] - r.center[2]];
  const offAxis = deg(Math.acos(Math.max(-1, Math.min(1, dot(norm(fromC), norm([r.normal[0], r.normal[2]]))))));
  const horiz = Math.hypot(toC[0], toC[2]);
  const vAngle = deg(Math.atan2(toC[1], horiz));
  const samples: { p: V3; ok: boolean }[] = [];
  const blockers = new Set<string>();
  const skip = (b: WorldBox) => b.itemId === screenId || (b.itemId === it.id && (ignore === 'all' || (ignore ?? []).includes(b.tag)));
  for (const u of [-0.9, 0, 0.9]) for (const v of [-0.85, 0, 0.85]) {
    const p = rectPoint(r, u, v);
    const hit = segmentBlocked(eye, p, boxes, skip, 0.03);
    samples.push({ p, ok: !hit });
    if (hit) blockers.add(hit.itemId === it.id ? `${hit.tag}` : `${hit.itemName}`);
  }
  const front = dot(norm(fromC), norm([r.normal[0], r.normal[2]])) > 0;
  const visible = front ? samples.filter((s) => s.ok).length / samples.length : 0;
  let severity: Severity = 'ok';
  const vBad = kind === 'viewer' ? vAngle < -15 || vAngle > 18 : vAngle < -35 || vAngle > 10;
  if (visible < 0.7 || !front) severity = 'error';
  else if (visible < 0.999 || offAxis > 35 || hAngle < 22 || hAngle > 52 || vBad) severity = 'warn';
  else if (offAxis > 20 || hAngle < 28) severity = 'info';
  return { itemId: it.id, label, kind, eye, distance, ratio: distance / r.w, hAngle, offAxis, vAngle, visible, blockers: [...blockers], severity, samples };
}

function analyzeProjection(scr: ItemState, items: ItemState[], boxes: WorldBox[], room: ResolvedRoom, ctx: BuildContext, warnings: Warning[]): ProjectionResult {
  const rect = screenRect(scr, ctx);
  const res: ProjectionResult = { screenId: scr.id, screenName: scr.name, rect, blockedFraction: 0, blockers: [], samples: [], wallInfo: '', wallOk: true, headShadows: [] };

  // Wandbezug
  const n2: V2 = [rect.normal[0], rect.normal[2]];
  const backPt: V2 = sub([rect.center[0], rect.center[2]], mul(n2, screenGeometry(scr.params).faceZ + screenGeometry(scr.params).depth / 2));
  let wallSeg = -1, wallDist = Infinity;
  for (const s of room.segments) {
    if (dot(n2, s.normal) < 0.98) continue;
    const d = Math.abs(dot(sub(backPt, s.a), s.normal));
    if (d < wallDist) { wallDist = d; wallSeg = s.index; }
  }
  if (wallSeg < 0 || wallDist > 0.08) {
    res.wallInfo = 'Projektionsfläche steht frei im Raum (nicht an einer Wand).';
    res.wallOk = true;
  } else {
    const s = room.segments[wallSeg];
    const l = [rect.corners[0], rect.corners[1]].map((c) => dot(sub([c[0], c[2]], s.a), s.dir));
    const t0 = Math.min(...l), t1 = Math.max(...l);
    res.wallInfo = `An „${s.label}“`;
    if (t0 < -0.005 || t1 > s.length + 0.005) {
      res.wallOk = false;
      warnings.push({ severity: 'error', category: 'Heimkino', message: `Bild ragt über das Ende der Wand „${s.label}“ hinaus (${cm(Math.max(-t0, t1 - s.length))}).`, itemIds: [scr.id] });
    }
    for (const op of room.openings.filter((o) => o.segment === wallSeg)) {
      if (t1 > op.start && t0 < op.end && rect.corners[0][1] < op.top &&
        (op.muntin || rect.corners[2][1] > op.sill)) {
        res.wallOk = false;
        warnings.push({ severity: 'error', category: 'Heimkino', message: `Bild überdeckt ${op.label}.`, itemIds: [scr.id] });
      }
    }
  }
  if (rect.corners[2][1] > room.height) warnings.push({ severity: 'error', category: 'Heimkino', message: 'Bild ragt über die Decke.', itemIds: [scr.id] });

  // Sideboard unter dem Bild
  for (const sb of items.filter((i) => ['sideboard', 'crateShelf', 'chest', 'kallax', 'pallet', 'beerCrate', 'scaffoldShelf'].includes(i.type))) {
    const ext = itemWorldBoxes(sb, ctx);
    if (!ext.length) continue;
    const top = Math.max(...ext.map((e) => e.yMax));
    const c: V2 = [sb.x, sb.z];
    const rel = sub(c, [rect.center[0], rect.center[2]]);
    const lateral = Math.abs(dot(rel, [rect.right[0], rect.right[2]]));
    const front = dot(rel, n2);
    const halfW = Math.max(...ext.map((e) => Math.hypot(e.cx - sb.x, e.cz - sb.z) + Math.max(e.hx, e.hz)));
    if (front > -0.05 && front < 0.8 && lateral < rect.w / 2 + halfW) {
      if (top > rect.corners[0][1] - 0.02) warnings.push({ severity: 'error', category: 'Heimkino', message: `${sb.name} ragt ins Bild (Oberkante ${cm(top)}, Bildunterkante ${cm(rect.corners[0][1])}).`, itemIds: [sb.id, scr.id] });
      else if (rect.corners[0][1] - top > 0.45) warnings.push({ severity: 'info', category: 'Heimkino', message: `Großer Abstand Sideboard ↔ Bildunterkante (${cm(rect.corners[0][1] - top)}).`, itemIds: [sb.id] });
    }
  }

  // Beamer
  const proj = items.find((i) => i.type === 'projector');
  if (!proj) return res;
  res.projectorId = proj.id;
  const aimRot = proj.params.autoAim ? aimRotation(proj, rect.center) : proj.rot;
  res.aimRot = aimRot;
  const lens = projectorLens(proj, ctx, aimRot);
  res.lens = lens;
  const nIn = v3.mul(rect.normal, -1);
  const dPerp = v3.dot(v3.sub(rect.center, lens), nIn);
  if (dPerp <= 0.1) {
    warnings.push({ severity: 'error', category: 'Heimkino', message: 'Beamer steht hinter oder an der Projektionsfläche.', itemIds: [proj.id] });
    return res;
  }
  const trMin = num(proj.params, 'throwMin'), trMax = Math.max(trMin, num(proj.params, 'throwMax'));
  res.throwDistance = dPerp;
  res.throwNeeded = dPerp / rect.w;
  res.distanceRange = [rect.w * trMin, rect.w * trMax];
  let w = rect.w;
  if (res.throwNeeded < trMin) { res.fits = 'tooClose'; w = dPerp / trMin; }
  else if (res.throwNeeded > trMax) { res.fits = 'tooFar'; w = dPerp / trMax; }
  else res.fits = 'ok';
  const g = screenGeometry(scr.params);
  const h = w * (g.h / g.w);
  res.actual = screenRect(scr, ctx, w, h);
  if (res.fits === 'tooClose') warnings.push({ severity: 'warn', category: 'Heimkino', message: `Beamer zu nah: Bild max. ${cm(w)} statt ${cm(rect.w)}. Abstand ${cm(dPerp)}, nötig ${cm(res.distanceRange[0])}–${cm(res.distanceRange[1])}.`, itemIds: [proj.id] });
  if (res.fits === 'tooFar') warnings.push({ severity: 'warn', category: 'Heimkino', message: `Beamer zu weit weg: Bild mind. ${cm(w)} statt ${cm(rect.w)}. Abstand ${cm(dPerp)}, nötig ${cm(res.distanceRange[0])}–${cm(res.distanceRange[1])}.`, itemIds: [proj.id] });
  const rel = v3.sub(lens, res.actual.center);
  res.keystoneV = deg(Math.atan2(rel[1], dPerp));
  res.keystoneH = deg(Math.atan2(v3.dot(rel, rect.right), dPerp));
  res.maxWidth = dPerp / trMin;
  // Lens Shift: Objektivmitte relativ zur Bildmitte
  res.shiftV = rel[1] / res.actual.h;
  res.shiftH = v3.dot(rel, rect.right) / res.actual.w;
  res.shiftVmax = num(proj.params, 'lensShiftV', 96) / 100;
  res.shiftHmax = allowedShiftH(proj.params, res.shiftV);
  res.shiftOk = Math.abs(res.shiftV) <= res.shiftVmax + 1e-3 && Math.abs(res.shiftH) <= res.shiftHmax + 1e-3;
  if (!res.shiftOk) {
    const vTxt = `${Math.round(Math.abs(res.shiftV) * 100)} % vertikal (max. ${Math.round(res.shiftVmax * 100)} %)`;
    const hTxt = `${Math.round(Math.abs(res.shiftH) * 100)} % horizontal (max. ${Math.round(res.shiftHmax * 100)} %)`;
    const lensAboveTop = rel[1] - res.actual.h / 2;
    const hint = Math.abs(res.shiftV) > res.shiftVmax ? (res.shiftV > 0 ? ` Bild höher hängen (Objektiv höchstens ${cm(res.shiftVmax * res.actual.h - res.actual.h / 2)} über Bildoberkante, aktuell ${cm(lensAboveTop)}) oder Beamer tiefer abhängen.` : ' Bild tiefer setzen oder Beamer höher montieren.') : ' Beamer seitlich näher zur Bildmitte setzen.';
    warnings.push({ severity: 'warn', category: 'Heimkino', message: `Lens Shift reicht nicht: benötigt ${vTxt}, ${hTxt}. Ohne Trapezkorrektur kein rechteckiges Bild.${hint}`, itemIds: [proj.id, scr.id] });
  }

  // Lichtkegel abtasten
  const blockers = new Set<string>();
  const nu = 9, nv = 5;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const u = -1 + (2 * i) / (nu - 1), v = -1 + (2 * j) / (nv - 1);
    const p = rectPoint(res.actual, u * 0.98, v * 0.98);
    const hit = segmentBlocked(lens, p, boxes, (b) => b.itemId === proj.id || b.itemId === scr.id, 0.03);
    // Wände im Strahl (z. B. Beamer hinter einem Mauervorsprung)
    const o: V2 = [lens[0], lens[2]];
    const d2: V2 = [p[0] - lens[0], p[2] - lens[2]];
    const L = len(d2);
    let wallHit = false;
    for (const sg of room.segments) {
      const t = raySegment(o, norm(d2), sg.a, sg.b);
      if (t !== null && t > 0.02 && t < L - 0.05) wallHit = true;
    }
    res.samples.push({ p, ok: !hit && !wallHit });
    if (hit) blockers.add(`${hit.itemName} (${hit.tag})`);
    if (wallHit) blockers.add('Wand');
  }
  res.blockedFraction = res.samples.filter((s) => !s.ok).length / res.samples.length;
  res.blockers = [...blockers];
  if (res.blockedFraction > 0) warnings.push({ severity: 'error', category: 'Heimkino', message: `Lichtkegel zu ${Math.round(res.blockedFraction * 100)} % verdeckt durch ${res.blockers.join(', ')}.`, itemIds: [proj.id] });
  return res;
}

function analyzeDesk(items: ItemState[], boxes: WorldBox[], room: ResolvedRoom, ctx: BuildContext, opts: AnalysisOptions, warnings: Warning[]): ErgoResult | undefined {
  const d = items.find((i) => i.type === 'desk' || i.type === 'writingDesk');
  if (!d) return undefined;
  const writingDesk = d.type === 'writingDesk';
  const height = num(d.params, 'height');
  const m = writingDesk ? { height, standing: height >= ERGO.standingThreshold, monitorTop: 0 } : deskMetrics(d.params);
  const hasMonitor = !writingDesk && num(d.params, 'monitors') > 0;
  const H = opts.userHeight;
  const recommended = m.standing ? ERGO.standDeskFactor * H : ERGO.sitDeskFactor * H;
  const eyeHeight = m.standing ? ERGO.standEyeFactor * H : ERGO.sitEyeFactor * H;
  if (Math.abs(m.height - recommended) > 0.04)
    warnings.push({ severity: 'info', category: 'Ergonomie', message: `Tischhöhe ${cm(m.height)} – empfohlen ${m.standing ? 'stehend' : 'sitzend'} ca. ${cm(recommended)} (Körpergröße ${cm(H)}).`, itemIds: [d.id] });
  if (hasMonitor) {
    const diff = m.monitorTop - eyeHeight;
    if (diff > 0.04) warnings.push({ severity: 'info', category: 'Ergonomie', message: `Monitor-Oberkante ${cm(diff)} über Augenhöhe – Nacken wird überstreckt.`, itemIds: [d.id] });
    if (diff < -0.15) warnings.push({ severity: 'info', category: 'Ergonomie', message: `Monitore sitzen ${cm(-diff)} unter Augenhöhe.`, itemIds: [d.id] });
  }

  // Unter dem Hochbett?
  let underBed = false;
  let bedClear = Infinity;
  const center: V2 = [d.x, d.z];
  for (const bed of items.filter((i) => i.type === 'loftBed')) {
    const L = num(bed.params, 'length'), W = num(bed.params, 'width');
    const poly: V2[] = [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]].map((p) => localToWorld(bed, p as V2));
    if (pointInPolygon(center, poly)) { underBed = true; bedClear = Math.min(bedClear, loftBedMetrics(bed.params).clear + effectiveY(bed, ctx)); }
  }
  if (underBed && m.standing && bedClear < H + 0.05)
    warnings.push({ severity: 'error', category: 'Ergonomie', message: `Stehend arbeiten unter dem Hochbett nicht möglich: lichte Höhe ${cm(bedClear)}, Körpergröße ${cm(H)}.`, itemIds: [d.id] });
  else if (underBed && bedClear < H + 0.05)
    warnings.push({ severity: 'info', category: 'Ergonomie', message: `Arbeitsplatz unter dem Hochbett: Aufstehen erst nach dem Zurückrollen (lichte Höhe ${cm(bedClear)}).`, itemIds: [d.id] });

  // Maximale Tischhöhe ohne neue Kollision
  const others = boxes.filter((b) => b.itemId !== d.id && b.type !== 'deskLamp'); // Tischlampe fährt mit hoch
  const hitAt = (h: number) => {
    const test: ItemState = { ...d, params: { ...d.params, height: h } };
    const bx = itemWorldBoxes(test, ctx);
    for (const a of bx) for (const b of others) if (boxesOverlap(a, b) > 0) return `${b.itemName}: ${b.tag}`;
    for (const a of bx) if (a.yMax > room.height) return 'Decke';
    return '';
  };
  const minDeskHeight = writingDesk ? 0.55 : 0.62;
  const maxDeskHeight = writingDesk ? 1.3 : 1.27;
  const base = hitAt(minDeskHeight);
  let maxHeight = maxDeskHeight, limiter = '';
  if (!base) {
    for (let h = minDeskHeight; h <= maxDeskHeight + 0.0001; h += 0.01) {
      const r = hitAt(h);
      if (r) { maxHeight = Math.round((h - 0.01) * 100) / 100; limiter = r; break; }
    }
  } else { maxHeight = minDeskHeight; limiter = base; }
  if (maxHeight < ERGO.standDeskFactor * H - 0.02 && limiter)
    warnings.push({ severity: 'info', category: 'Ergonomie', message: writingDesk
      ? `Tischhöhe auf ${cm(maxHeight)} begrenzt durch ${limiter}.`
      : `Tisch nur bis ${cm(maxHeight)} hochfahrbar – begrenzt durch ${limiter}.`, itemIds: [d.id] });

  // Tageslicht
  const windows = room.openings.filter((o) => o.id === 'window');
  const win = windows.length
    ? windows.reduce((nearest, opening) => dist(center, opening.center) < dist(center, nearest.center) ? opening : nearest)
    : windows[0];
  const facing = localDirToWorld(d, [0, 0, -1]);
  const f: V2 = [facing[0], facing[2]];
  const eye2 = localToWorld(d, [0, num(d.params, 'depth') / 2 + 0.4]);
  let lightSide: ErgoResult['lightSide'] = '–';
  let windowDistance = Infinity;
  if (win) {
    const v = sub(win.center, eye2);
    windowDistance = dist(center, win.center);
    const a = deg(Math.atan2(cross(f, v), dot(f, v)));
    if (Math.abs(a) < 40) lightSide = 'vorne';
    else if (Math.abs(a) > 140) lightSide = 'hinten';
    else lightSide = a < 0 ? 'links' : 'rechts';
    if (lightSide === 'vorne' && windowDistance < 3.2) warnings.push({ severity: 'warn', category: 'Ergonomie', message: 'Blick direkt zum Fenster: Gegenlicht/Blendung am Arbeitsplatz.', itemIds: [d.id] });
    if (lightSide === 'hinten' && windowDistance < 3.2 && (!writingDesk || hasMonitor)) warnings.push({ severity: 'warn', category: 'Ergonomie', message: 'Fenster im Rücken: Spiegelungen auf den Monitoren.', itemIds: [d.id] });
    if (lightSide === (opts.rightHanded ? 'rechts' : 'links') && windowDistance < 2.5) warnings.push({ severity: 'info', category: 'Ergonomie', message: `Tageslicht von ${lightSide} – für ${opts.rightHanded ? 'Rechtshänder' : 'Linkshänder'} wirft die Hand Schatten.`, itemIds: [d.id] });
  }

  // Bewegungsfläche hinter der Tischkante
  const frontCenter = localToWorld(d, [0, num(d.params, 'depth') / 2]);
  const dirBack = norm(rotY([0, 1], d.rot));
  let chairDepth = 2;
  for (const s of room.segments) {
    const t = raySegment(frontCenter, dirBack, s.a, s.b);
    if (t !== null) chairDepth = Math.min(chairDepth, t);
  }
  for (const b of boxes) {
    if (b.itemId === d.id || b.type === 'officeChair' || b.yMin > 0.9) continue;
    for (let i = 0; i < 4; i++) {
      for (const off of [-0.3, 0, 0.3]) {
        const o = add(frontCenter, mul(rotY([1, 0], d.rot), off));
        const t = raySegment(o, dirBack, b.corners[i], b.corners[(i + 1) % 4]);
        if (t !== null) chairDepth = Math.min(chairDepth, t);
      }
    }
  }
  if (chairDepth < ERGO.minChairDepth)
    warnings.push({ severity: chairDepth < 0.6 ? 'error' : 'warn', category: 'Ergonomie', message: `Nur ${cm(chairDepth)} Bewegungsfläche hinter dem Schreibtisch (empfohlen ≥ 80–100 cm).`, itemIds: [d.id] });

  return {
    deskId: d.id,
    deskName: d.name,
    standing: m.standing,
    height: m.height,
    recommended,
    hasMonitor,
    monitorTop: m.monitorTop,
    eyeHeight,
    underBed,
    maxHeight,
    maxHeightLimiter: limiter,
    lightSide,
    windowDistance,
    chairDepth,
  };
}

export const SEVERITY_ORDER: Record<Severity, number> = { error: 0, warn: 1, info: 2, ok: 3 };
export { str };
