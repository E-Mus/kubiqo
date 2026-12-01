/**
 * Heimkino-Assistent: größtmögliches Bild für den vorhandenen Beamer.
 * Schiebt den Beamer an die gegenüberliegende Wand (Decke), sucht die größte
 * Bildbreite und die passende Höhe, bei der Zoom und Lens Shift ohne
 * Trapezkorrektur reichen und nichts kollidiert.
 */
import type { ItemState, PlanState, V2 } from '../core/types';
import { add, dot, mul, raySegment, rotFacing, signedDistToPolygon, sub } from '../core/math2d';
import type { ResolvedRoom } from '../config/room';
import { allWorldBoxes, boxesOverlap, itemWorldBoxes, localDirToWorld, segmentBlocked } from '../collision/collision';
import { getDef, withDefaults } from '../furniture/registry';
import { num, str } from '../furniture/types';
import { allowedShiftH, projectorGeometry, screenGeometry } from '../furniture/defs/misc';
import { aimRotation, buildCtx, projectorLens, screenRect } from './analysis';

export interface CinemaResult {
  plan: PlanState;
  ok: boolean;
  width: number;
  height: number;
  diagonalInch: number;
  throwDistance: number;
  bottom: number;
  shiftV: number;
  message: string;
}

export function maximizeCinema(src: PlanState, room: ResolvedRoom, userHeight: number): CinemaResult {
  const plan: PlanState = JSON.parse(JSON.stringify(src));
  const ctx = buildCtx(room, userHeight);
  const scr = plan.items.find((i) => i.type === 'screen' && i.visible);
  const fail = (message: string): CinemaResult => ({ plan: src, ok: false, width: 0, height: 0, diagonalInch: 0, throwDistance: 0, bottom: 0, shiftV: 0, message });
  if (!scr) return fail('Keine Projektionsfläche im Plan.');
  let proj = plan.items.find((i) => i.type === 'projector' && i.visible);
  if (!proj) {
    proj = { id: `projector-${Date.now().toString(36)}`, type: 'projector', name: getDef('projector').defaultName, x: scr.x, z: scr.z, y: 0, rot: 0, params: withDefaults('projector', {}), visible: true, locked: false };
    plan.items.push(proj);
  }
  proj.params.mount = 'ceiling';
  proj.params.autoAim = true;
  const g = screenGeometry(scr.params);
  const ar = g.w / g.h;
  const pg = projectorGeometry(proj.params);
  const trMin = num(proj.params, 'throwMin');
  const sv = num(proj.params, 'lensShiftV', 96) / 100;

  // Wand der Leinwand
  const n2 = ((): V2 => { const d = localDirToWorld(scr, [0, 0, 1]); return [d[0], d[2]]; })();
  const right = ((): V2 => { const d = localDirToWorld(scr, [1, 0, 0]); return [d[0], d[2]]; })();
  let seg = room.segments[0], segDist = Infinity;
  for (const s of room.segments) {
    if (dot(n2, s.normal) < 0.98) continue;
    const d = Math.abs(dot(sub([scr.x, scr.z], s.a), s.normal));
    if (d < segDist) { segDist = d; seg = s; }
  }
  const along0 = dot(sub([scr.x, scr.z], seg.a), seg.dir);
  const others = () => allWorldBoxes({ ...plan, items: plan.items.filter((i) => i.id !== scr.id && i.id !== proj!.id) }, ctx);
  const otherBoxes = others();

  // niedrige Möbel vor der Wand (Obstkisten, Sideboard …) begrenzen die Bildunterkante
  const lowTopNear = (centerAlong: number, w: number) => {
    let top = 0;
    for (const b of otherBoxes) {
      if (b.yMax > 1.4) continue;
      const rel = sub([b.cx, b.cz], seg.a);
      const front = dot(rel, seg.normal);
      const lat = Math.abs(dot(rel, seg.dir) - centerAlong);
      if (front < 0.7 && lat < w / 2 + Math.max(b.hx, b.hz)) top = Math.max(top, b.yMax);
    }
    return top;
  };

  type Pose = { x: number; z: number; rot: number; drop: number };
  const poseCache = new Map<number, Pose[]>();
  const drops = [0.15, 0.25, 0.4, 0.6];
  /** alle kollisionsfreien Beamer-Positionen (Abstand zur Rückwand × Abhängung) für eine Bildmitte */
  const poses = (centerAlong: number): Pose[] => {
    const key = Math.round(centerAlong * 1000);
    const hit = poseCache.get(key);
    if (hit) return hit;
    const c: V2 = add(seg.a, mul(seg.dir, centerAlong));
    let t = Infinity;
    for (const s of room.segments) { const r = raySegment(c, n2, s.a, s.b); if (r !== null && r > 0.3) t = Math.min(t, r); }
    const out: Pose[] = [];
    if (Number.isFinite(t)) {
      for (let back = 0.04; back < t - 1.2; back += 0.1) for (const drop of drops) {
        proj!.params.ceilingDrop = drop;
        const p = add(c, mul(n2, t - back - pg.D / 2));
        proj!.x = p[0]; proj!.z = p[1];
        proj!.rot = rotFacing(mul(n2, -1));
        const lens = projectorLens(proj!, ctx, proj!.rot);
        const off = dot(sub([lens[0], lens[2]], c), right);
        proj!.x -= right[0] * off; proj!.z -= right[1] * off;
        const pb = itemWorldBoxes(proj!, ctx);
        const bad = pb.some((q) => otherBoxes.some((o) => boxesOverlap(q, o) > 0)) || pb.some((q) => q.corners.some((v) => signedDistToPolygon(v, room.polygon) < 0.005));
        if (!bad) out.push({ x: proj!.x, z: proj!.z, rot: proj!.rot, drop });
      }
    }
    poseCache.set(key, out);
    return out;
  };
  const place = (centerAlong: number, w: number, pose: Pose) => {
    const c: V2 = add(seg.a, mul(seg.dir, centerAlong));
    scr.x = c[0] + n2[0] * g.depth / 2;
    scr.z = c[1] + n2[1] * g.depth / 2;
    scr.params.width = w;
    proj!.x = pose.x; proj!.z = pose.z; proj!.params.ceilingDrop = pose.drop;
    proj!.rot = aimRotation(proj!, [scr.x, 1.4, scr.z]);
  };

  /** Prüft Breite w bei Mitte centerAlong und setzt die beste Höhe. */
  const tryFit = (centerAlong: number, w: number) => {
    for (const pose of poses(centerAlong)) if (tryPose(centerAlong, w, pose)) return true;
    return false;
  };
  const tryPose = (centerAlong: number, w: number, pose: Pose) => {
    const h = w / ar;
    const fr = g.style === 'frame' ? 0.065 : g.style === 'rollo' ? 0.09 : 0.01;
    if (centerAlong - w / 2 - fr < 0.01 || centerAlong + w / 2 + fr > seg.length - 0.01) return false;
    for (const op of room.openings) if (op.segment === seg.index && centerAlong + w / 2 + fr > op.start - 0.02 && centerAlong - w / 2 - fr < op.end + 0.02) return false;
    place(centerAlong, w, pose);
    const lens = projectorLens(proj!, ctx, proj!.rot);
    const rectNow = screenRect(scr, ctx);
    const dPerp = dot(sub([rectNow.center[0], rectNow.center[2]], [lens[0], lens[2]]), n2) * -1;
    if (dPerp / w < trMin - 1e-3) return false;
    // Höhe: so tief wie es der Lens Shift erlaubt, aber über den niedrigen Möbeln
    const minCenter = Math.max(lowTopNear(centerAlong, w) + 0.04, 0.45) + h / 2;
    const maxCenter = room.height - 0.05 - (g.style === 'frame' ? 0.06 : 0) - h / 2;
    const shiftCenter = lens[1] - sv * h * 0.97;
    const cy = Math.max(minCenter, shiftCenter);
    if (cy > maxCenter) return false;
    if (Math.abs(lens[1] - cy) / h > sv) return false;
    scr.params.bottomHeight = Math.round((cy - h / 2) * 100) / 100;
    const latRel = dot(sub([lens[0], lens[2]], [rectNow.center[0], rectNow.center[2]]), right) / w;
    if (Math.abs(latRel) > allowedShiftH(proj!.params, (lens[1] - cy) / h)) return false;
    // Leinwand darf nichts treffen
    const sb = itemWorldBoxes(scr, ctx);
    if (sb.some((a) => otherBoxes.some((b) => boxesOverlap(a, b) > 0))) return false;
    if (sb.some((a) => a.corners.some((q) => signedDistToPolygon(q, room.polygon) < -0.002))) return false;
    // Lichtkegel frei? (Ecken, Kantenmitten, Mitte)
    const r = screenRect(scr, ctx);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) {
      const u = (-1 + (2 * i) / 8) * 0.98, v = (-1 + (2 * j) / 4) * 0.98;
      const q: [number, number, number] = [0, 1, 2].map((k) => r.center[k] + r.right[k] * (u * r.w) / 2 + r.up[k] * (v * r.h) / 2) as [number, number, number];
      if (segmentBlocked(lens, q, otherBoxes, () => false, 0.03)) return false;
    }
    return true;
  };

  // Suche: Breite von groß nach klein, Mitte nahe der bisherigen Position
  const centers: number[] = [];
  for (let c = 0.4; c <= seg.length - 0.4; c += 0.1) centers.push(Math.round(c * 100) / 100);
  centers.sort((a, b) => Math.abs(a - along0) - Math.abs(b - along0));
  let best: { w: number; c: number } | null = null;
  for (const c of centers) {
    if (!tryFit(c, 0.8)) continue;
    let lo = 0.8, hi = Math.min(3.4, seg.length);
    while (hi - lo > 0.005) {
      const mid = (lo + hi) / 2;
      if (tryFit(c, mid)) lo = mid; else hi = mid;
    }
    const w = Math.floor(lo * 100) / 100;
    if (!best || w > best.w + 0.005) best = { w, c };
  }
  if (!best) return fail('Keine passende Position gefunden.');
  // unter den passenden Beamer-Positionen die mit der tiefsten (bequemsten) Bildlage wählen
  let bestPose: Pose | null = null, bestBottom = Infinity;
  for (const pose of poses(best.c)) {
    if (pose.drop > 0.45) continue;
    if (tryPose(best.c, best.w, pose) && num(scr.params, 'bottomHeight') < bestBottom - 0.005) { bestBottom = num(scr.params, 'bottomHeight'); bestPose = pose; }
  }
  if (bestPose) tryPose(best.c, best.w, bestPose); else tryFit(best.c, best.w);
  const lens = projectorLens(proj, ctx, proj.rot);
  const rect = screenRect(scr, ctx);
  const dPerp = -dot(sub([rect.center[0], rect.center[2]], [lens[0], lens[2]]), n2);
  const h = best.w / ar;
  const inch = Math.hypot(best.w, h) / 0.0254;
  const shiftV = (lens[1] - rect.center[1]) / h;
  void str;
  return {
    plan, ok: true, width: best.w, height: h, diagonalInch: inch, throwDistance: dPerp, bottom: num(scr.params, 'bottomHeight'), shiftV,
    message: `Größtes Bild: ${Math.round(best.w * 100)} × ${Math.round(h * 100)} cm (${Math.round(inch)}″) · Projektionsabstand ${Math.round(dPerp * 100)} cm · Unterkante ${Math.round(num(scr.params, 'bottomHeight') * 100)} cm · Lens Shift ${Math.round(shiftV * 100)} %`,
  };
}

export type { ItemState };
