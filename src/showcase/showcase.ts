/**
 * Showcase-Renderer (nur Dev): wendet eine Shot-Definition an, rendert ohne UI in hoher
 * Auflösung und speichert über den Dev-Server nach ./showcase/renders.
 * Aufruf in der Konsole: await wgShowcase.render('B1') · await wgShowcase.renderAll()
 */
import * as THREE from 'three';
import type { Planner } from '../scene/Planner';
import type { Settings } from '../core/types';
import { isoToDay } from '../render/sun';
import { SHOTS, type Shot, type V3 } from './shots';

const W = 3840, H = 2160;
/** Hintergrund (linear, vor ACES) so gewählt, dass nach dem Tonemapping ca. #f0eeeb erscheint (Belichtung 1) */
let PAPER: [number, number, number] = [1.8, 1.62, 1.32];
export function setPaper(rgb: [number, number, number]) { PAPER = rgb; }

function lensToVFov(mm: number, aspect: number) {
  return (2 * Math.atan(18 / mm / aspect) * 180) / Math.PI;
}

export function makeCamera(shot: Shot, aspect = W / H): THREE.Camera {
  const c = shot.camera;
  if (c.type === 'ortho') {
    const hh = c.height / 2, hw = hh * aspect;
    const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 0.05, 80);
    cam.position.set(...c.eye);
    cam.up.set(...(c.up ?? [0, 1, 0]));
    cam.lookAt(...c.target);
    cam.updateMatrixWorld();
    return cam;
  }
  const cam = new THREE.PerspectiveCamera(lensToVFov(c.lens, aspect), aspect, 0.02, 400);
  cam.position.set(...c.eye);
  const t = new THREE.Vector3(...c.target);
  if (c.level) t.y = c.eye[1];
  cam.lookAt(t);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  if (c.shift) {
    cam.projectionMatrix.elements[9] = c.shift;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  return cam;
}

export class Showcase {
  private savedSettings: Settings | null = null;
  private overridden = new Map<string, Record<string, unknown>>();

  constructor(private p: Planner) {}

  get shots() { return SHOTS; }

  /** Shot anwenden (Einstellungen, Sichtbarkeit, Licht) und Kamera liefern */
  apply(shot: Shot) {
    const p = this.p;
    if (!this.savedSettings) this.savedSettings = JSON.parse(JSON.stringify(p.settings));
    const cam = makeCamera(shot);
    const eye = shot.eyeLevel ?? false;
    p.presentation = { active: true, exterior: shot.exterior ?? false, lightTime: shot.lightTime ?? 12.3 };
    const groups = { fairy: true, led: true, tunnel: true, chandelier: true, lamps: true, desk: true, ...(shot.light ? shot.light.groups ?? {} : {}) };
    p.setSettings({
      visualMode: shot.mode,
      year: 2026,
      dayOfYear: isoToDay(`2026-${String(shot.date[0]).padStart(2, '0')}-${String(shot.date[1]).padStart(2, '0')}`, 2026),
      hour: shot.hour,
      artificialLight: !!shot.light,
      lightScene: shot.light ? shot.light.scene : 'standard',
      lightGroups: groups,
      cinema: shot.cinema ?? false,
      exposure: shot.exposure ?? 1,
      shadows: true,
      ambientOcclusion: true,
      wallMode: 'auto',
      hiddenWalls: shot.hiddenWalls ?? [],
      ceiling: shot.ceiling ?? 'auto',
      openBalconyDoor: shot.open?.balconyDoor ?? false,
      openTransoms: shot.open?.transoms ?? false,
      openWindowInner: false,
      openWindowOuter: false,
      openEntryDoor: false,
      sectionEnabled: false,
      gridVisible: false,
    });
    // Möbelparameter nur für dieses Bild
    this.restoreParams();
    if (shot.params) {
      for (const [key, ovr] of Object.entries(shot.params)) {
        for (const it of p.plan.items.filter((i) => i.name.includes(key))) {
          this.overridden.set(it.id, it.params);
          it.params = { ...it.params, ...ovr } as typeof it.params;
        }
      }
      p.rebuildItems();
    }
    p.mats.setMonitorsOn(!!shot.monitors && !shot.cinema);
    const int = p.showcaseInternals();
    for (const h of int.helpers) h.visible = false;
    const bal = int.roomView?.group.getObjectByName('Balkon');
    if (bal) bal.visible = !shot.hideBalcony;
    for (const it of p.plan.items) {
      const o = int.items.get(it.id);
      if (!o) continue;
      let vis = it.visible;
      if (shot.onlyTypes && !shot.onlyTypes.includes(it.type)) vis = false;
      if (shot.hideNames?.some((n) => it.name.includes(n))) vis = false;
      if (shot.hideBalcony && it.type === 'balconyDecor') vis = false;
      o.root.visible = vis;
    }
    p.snapOpenings();
    p.refreshLights();
    p.applyVisibilityFor(cam, eye, shot.overlay === 'plan' || shot.overlay === 'zones');
    p.viewport.renderer.clippingPlanes = (shot.clip ?? []).map((c) => new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(...c.normal).normalize(), new THREE.Vector3(...c.point)));
    p.viewport.setShadowQuality(true);
    if (shot.paper) { const e = shot.exposure ?? 1; (p.viewport.scene.background as THREE.Color).setRGB(PAPER[0] / e, PAPER[1] / e, PAPER[2] / e); }
    return cam;
  }

  private restoreParams() {
    for (const [id, params] of this.overridden) { const it = this.p.plan.items.find((i) => i.id === id); if (it) it.params = params as typeof it.params; }
    if (this.overridden.size) this.p.rebuildItems();
    this.overridden.clear();
  }

  /** Shot rendern → Data-URL (PNG) */
  async renderShot(shot: Shot, o: { width?: number; height?: number } = {}) {
    const cam = this.apply(shot);
    const w = o.width ?? shot.size?.[0] ?? W, h = o.height ?? shot.size?.[1] ?? H;
    let dof: { focus: number; aperture: number; maxblur: number } | null = null;
    if (shot.dof && shot.camera.type === 'persp') {
      const c = shot.camera;
      const focus = shot.dof.focus ?? Math.hypot(c.target[0] - c.eye[0], c.target[1] - c.eye[1], c.target[2] - c.eye[2]);
      dof = { focus, aperture: shot.dof.aperture, maxblur: shot.dof.maxblur };
    }
    // zwei Durchläufe: Schattenkarten/Lichter stabilisieren
    this.p.viewport.renderShot(cam, 64, 36, { dof: null });
    let url = this.p.viewport.renderShot(cam, w, h, { dof });
    if (shot.overlay) url = await this.annotate(url, shot, cam, w, h);
    else url = await finish(url, w, h, shot.vignette ?? (shot.paper ? 0 : 0.2));
    return url;
  }

  async render(id: string, o: { save?: boolean; preview?: boolean } = {}) {
    const shot = SHOTS.find((s) => s.id === id);
    if (!shot) throw new Error(`Shot ${id} unbekannt`);
    const url = await this.renderShot(shot);
    if (o.save !== false) {
      await save(`renders/${shot.id}.png`, url);
      await save(`preview/${shot.id}.jpg`, await scaleJpeg(url, 1920));
    }
    return url;
  }

  async renderAll(ids?: string[]) {
    const list = ids ?? SHOTS.map((s) => s.id);
    const done: string[] = [];
    for (const id of list) {
      await this.render(id);
      done.push(id);
      await new Promise((r) => setTimeout(r, 30));
    }
    await save('shots.json', undefined, JSON.stringify(SHOTS.map(({ id, group, title, caption, mode, date, hour, light, cinema }) => ({ id, group, title, caption, mode, date, hour, light, cinema })), null, 2));
    return done;
  }

  /** Planer wieder in den Zustand vor den Renderings */
  end() {
    const p = this.p;
    p.viewport.renderer.clippingPlanes = [];
    p.viewport.setShadowQuality(false);
    const int = p.showcaseInternals();
    for (const it of p.plan.items) { const o = int.items.get(it.id); if (o) o.root.visible = it.visible; }
    this.restoreParams();
    p.rebuildItems();
    const bal = int.roomView?.group.getObjectByName('Balkon');
    if (bal) bal.visible = true;
    if (this.savedSettings) p.setSettings(this.savedSettings);
    this.savedSettings = null;
    p.endPresentation();
  }

  // ---------------------------------------------------------------------------
  // Beschriftung von Grundriss, Zonen und Schnitt
  // ---------------------------------------------------------------------------
  private async annotate(url: string, shot: Shot, cam: THREE.Camera, w: number, h: number) {
    const img = await loadImage(url);
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const P = (x: number, y: number, z: number): [number, number] => {
      const v = new THREE.Vector3(x, y, z).project(cam);
      return [(v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h];
    };
    const k = w / 3840;
    if (shot.overlay === 'plan') drawPlan(g, P, k, this.p, w, h);
    if (shot.overlay === 'zones') drawZones(g, P, k, w, h);
    if (shot.overlay === 'section') drawSection(g, P, k, w, h);
    return cv.toDataURL('image/png');
  }
}

// ---------------------------------------------------------------------------
type Proj = (x: number, y: number, z: number) => [number, number];
const INK = '#1e1e1c', GREEN = '#56663a', AMBER = '#d8902f';
const FONT = (px: number, weight = 500) => `${weight} ${px}px "Inter", "Helvetica Neue", Helvetica, Arial, sans-serif`;
const MONO = (px: number) => `500 ${px}px "JetBrains Mono", "SF Mono", Menlo, monospace`;

function label(g: CanvasRenderingContext2D, text: string, x: number, y: number, k: number, o: { size?: number; color?: string; bg?: string; align?: CanvasTextAlign; mono?: boolean; weight?: number } = {}) {
  const size = (o.size ?? 34) * k;
  g.font = o.mono ? MONO(size) : FONT(size, o.weight ?? 600);
  g.textAlign = o.align ?? 'center';
  g.textBaseline = 'middle';
  if (o.bg) {
    const m = g.measureText(text);
    const pw = m.width + 22 * k, ph = size * 1.5;
    const x0 = o.align === 'left' ? x - 11 * k : o.align === 'right' ? x - pw + 11 * k : x - pw / 2;
    g.fillStyle = o.bg;
    g.beginPath(); g.roundRect(x0, y - ph / 2, pw, ph, 6 * k); g.fill();
  }
  g.fillStyle = o.color ?? INK;
  g.fillText(text, x, y + size * 0.04);
}

function dimLine(g: CanvasRenderingContext2D, a: [number, number], b: [number, number], text: string, k: number, offset: [number, number]) {
  const A: [number, number] = [a[0] + offset[0], a[1] + offset[1]], B: [number, number] = [b[0] + offset[0], b[1] + offset[1]];
  g.strokeStyle = INK; g.lineWidth = 2.2 * k;
  g.beginPath();
  g.moveTo(a[0] + offset[0] * 0.25, a[1] + offset[1] * 0.25); g.lineTo(A[0] + offset[0] * 0.15, A[1] + offset[1] * 0.15);
  g.moveTo(b[0] + offset[0] * 0.25, b[1] + offset[1] * 0.25); g.lineTo(B[0] + offset[0] * 0.15, B[1] + offset[1] * 0.15);
  g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]);
  g.stroke();
  for (const p of [A, B]) { g.beginPath(); g.moveTo(p[0] - 9 * k, p[1] + 9 * k); g.lineTo(p[0] + 9 * k, p[1] - 9 * k); g.lineWidth = 3.2 * k; g.stroke(); g.lineWidth = 2.2 * k; }
  const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
  g.save();
  g.translate(mx, my);
  const ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
  g.rotate(Math.abs(ang) > Math.PI / 2 ? ang + Math.PI : ang);
  label(g, text, 0, -24 * k, k, { size: 30, mono: true, bg: 'rgba(240,238,235,0.9)' });
  g.restore();
}

function titleBlock(g: CanvasRenderingContext2D, k: number, w: number, h: number, title: string, sub: string) {
  const x = w - 80 * k, y = h - 80 * k;
  g.fillStyle = 'rgba(240,238,235,0.94)';
  g.beginPath(); g.roundRect(x - 1040 * k, y - 150 * k, 1040 * k, 150 * k, 10 * k); g.fill();
  g.fillStyle = GREEN; g.fillRect(x - 1040 * k, y - 150 * k, 10 * k, 150 * k);
  label(g, title, x - 1000 * k, y - 100 * k, k, { size: 44, align: 'left', weight: 700 });
  label(g, sub, x - 1000 * k, y - 46 * k, k, { size: 26, align: 'left', mono: true, color: '#55534d' });
}

function northArrow(g: CanvasRenderingContext2D, P: Proj, k: number, x: number, y: number) {
  // Fassadennormale (−z) zeigt nach 18,6° → Norden liegt 18,6° gegen den Uhrzeigersinn von −z
  const a = (-18.6 * Math.PI) / 180;
  const dir = [Math.sin(a), -Math.cos(a)]; // Welt (x, z)
  const o = P(0, 0, 0), e = P(dir[0], 0, dir[1]);
  const vx = e[0] - o[0], vy = e[1] - o[1], l = Math.hypot(vx, vy);
  const ux = vx / l, uy = vy / l;
  const r = 70 * k;
  g.strokeStyle = INK; g.lineWidth = 2.5 * k;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(x + ux * r * 0.85, y + uy * r * 0.85);
  g.lineTo(x - uy * r * 0.28 - ux * r * 0.5, y + ux * r * 0.28 - uy * r * 0.5);
  g.lineTo(x + uy * r * 0.28 - ux * r * 0.5, y - ux * r * 0.28 - uy * r * 0.5);
  g.closePath(); g.fill();
  label(g, 'N', x + ux * r * 1.4, y + uy * r * 1.4, k, { size: 34, weight: 700 });
}

function scaleBar(g: CanvasRenderingContext2D, P: Proj, k: number, x: number, y: number) {
  const a = P(0, 0, 0), b = P(1, 0, 0);
  const m = Math.abs(b[0] - a[0]);
  for (let i = 0; i < 2; i++) { g.fillStyle = i % 2 ? '#f0eeeb' : INK; g.fillRect(x + i * m, y, m, 12 * k); }
  g.strokeStyle = INK; g.lineWidth = 2 * k; g.strokeRect(x, y, 2 * m, 12 * k);
  label(g, '0', x, y + 40 * k, k, { size: 26, mono: true });
  label(g, '1', x + m, y + 40 * k, k, { size: 26, mono: true });
  label(g, '2 m', x + 2 * m, y + 40 * k, k, { size: 26, mono: true });
}

function dashedRect(g: CanvasRenderingContext2D, P: Proj, k: number, x0: number, z0: number, x1: number, z1: number, color = INK) {
  const a = P(x0, 0, z0), b = P(x1, 0, z1);
  g.save();
  g.setLineDash([18 * k, 12 * k]);
  g.strokeStyle = color; g.lineWidth = 3 * k;
  g.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
  g.restore();
}

function drawPlan(g: CanvasRenderingContext2D, P: Proj, k: number, p: Planner, w: number, h: number) {
  // oberhalb der Schnittebene (gestrichelt)
  dashedRect(g, P, k, 0.21, 3.57, 2.55, 5.22);
  dashedRect(g, P, k, 2.52, 3.59, 3.574, 5.22);
  dashedRect(g, P, k, 3.12, 1.19, 3.574, 3.19);
  label(g, 'Hochbett darüber (Liegefläche ca. 1,90 m)', ...P(1.38, 0, 5.0), k, { size: 28, bg: 'rgba(240,238,235,0.85)' });
  label(g, 'Netz-Ablage darüber', ...P(3.05, 0, 5.02), k, { size: 26, bg: 'rgba(240,238,235,0.85)' });
  // Maßketten
  dimLine(g, P(0, 0, 5.22), P(3.574, 0, 5.22), '357', k, [0, 120 * k]);
  dimLine(g, P(0, 0, 0), P(0, 0, 5.22), '522', k, [-150 * k, 0]);
  dimLine(g, P(0, 0, -0.4), P(0, 0, -1.6), '120', k, [-150 * k, 0]);
  // Legende (nummeriert)
  const items: [string, number, number][] = [
    ['Schreibtisch', 1.03, 0.55], ['Technikregal', 0.12, 0.5], ['FRIHETEN', 2.8, 1.9], ['Leinwand', 0.1, 2.45],
    ['Kallax-Treppe', 2.4, 3.38], ['Lichttunnel', 1.55, 4.3], ['MULIG', 1.38, 4.98], ['Diele', 3.05, 4.25],
    ['Medienbrett', 3.35, 2.2], ['Kronleuchter', 1.79, 2.64], ['Balkon', 1.79, -1.0], ['Obstkisten', 0.22, 3.1],
  ];
  items.forEach(([, x, z], i) => {
    const [px, py] = P(x, 0, z);
    g.fillStyle = INK; g.beginPath(); g.arc(px, py, 24 * k, 0, Math.PI * 2); g.fill();
    label(g, String(i + 1), px, py, k, { size: 26, color: '#f0eeeb', weight: 700 });
  });
  const lx = 90 * k, ly = 150 * k;
  g.fillStyle = 'rgba(240,238,235,0.94)';
  g.beginPath(); g.roundRect(lx - 30 * k, ly - 60 * k, 560 * k, (items.length * 54 + 90) * k, 10 * k); g.fill();
  label(g, 'Legende', lx, ly - 18 * k, k, { size: 34, align: 'left', weight: 700 });
  items.forEach(([n], i) => {
    const y = ly + 40 * k + i * 54 * k;
    g.fillStyle = INK; g.beginPath(); g.arc(lx + 18 * k, y, 19 * k, 0, Math.PI * 2); g.fill();
    label(g, String(i + 1), lx + 18 * k, y, k, { size: 22, color: '#f0eeeb', weight: 700 });
    label(g, n, lx + 56 * k, y, k, { size: 30, align: 'left', weight: 500 });
  });
  northArrow(g, P, k, w - 170 * k, 190 * k);
  scaleBar(g, P, k, w - 1120 * k, h - 300 * k);
  titleBlock(g, k, w, h, 'Grundriss · Variante R', 'Schnellerstr. 62 · 4. OG · 18,1 m² · Schnitt 1,20 m');
  void p;
}

function poly(g: CanvasRenderingContext2D, P: Proj, pts: [number, number][], fill: string, stroke: string, k: number, hatch = false) {
  g.beginPath();
  pts.forEach(([x, z], i) => { const [px, py] = P(x, 0, z); if (i) g.lineTo(px, py); else g.moveTo(px, py); });
  g.closePath();
  if (hatch) {
    g.save(); g.clip();
    g.strokeStyle = stroke; g.globalAlpha = 0.5; g.lineWidth = 3 * k;
    for (let i = -h0; i < 6000; i += 36 * k) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i - 3000, 3000); g.stroke(); }
    g.restore();
  } else { g.fillStyle = fill; g.fill(); }
  g.strokeStyle = stroke; g.lineWidth = 4 * k; g.stroke();
}
const h0 = 0;

function drawZones(g: CanvasRenderingContext2D, P: Proj, k: number, w: number, h: number) {
  const Z: { name: string; sub: string; pts: [number, number][]; c: string; at: [number, number]; hatch?: boolean }[] = [
    { name: 'Arbeiten', sub: 'Schreibtisch, Technikregal', pts: [[0, 0], [1.85, 0], [1.85, 1.55], [0, 1.55]], c: '#6a7f99', at: [0.92, 1.05] },
    { name: 'Wohnen & Kino', sub: 'FRIHETEN, Leinwand 2,30 m', pts: [[0, 1.55], [2.0, 1.55], [2.0, 0.8], [3.574, 0.8], [3.574, 3.17], [0, 3.17]], c: GREEN, at: [1.6, 2.2] },
    { name: 'Kallax-Treppe', sub: 'Aufstieg & Stauraum', pts: [[1.21, 2.78], [1.63, 2.78], [1.63, 3.17], [3.574, 3.17], [3.574, 3.59], [1.21, 3.59]], c: '#b8613f', at: [2.6, 3.38] },
    { name: 'Ankleide & Lichttunnel', sub: 'unter dem Bett · Durchgang 1,60 m', pts: [[0.25, 3.59], [2.52, 3.59], [2.52, 5.22], [0.25, 5.22]], c: AMBER, at: [1.38, 4.4] },
    { name: 'Diele', sub: 'Garderobe · Netz darüber', pts: [[2.52, 3.59], [3.574, 3.59], [3.574, 4.35], [2.63, 5.22], [2.52, 5.22]], c: '#8b8170', at: [3.0, 4.2] },
    { name: 'Balkon', sub: 'überdacht · Eckbank', pts: [[-0.12, -0.4], [3.69, -0.4], [3.69, -1.6], [-0.12, -1.6]], c: '#7f9a6e', at: [1.79, -1.0] },
  ];
  for (const z of Z) poly(g, P, z.pts, hexA(z.c, 0.28), z.c, k);
  // Schlafen: oben, schraffiert über Ankleide
  poly(g, P, [[0.21, 3.57], [2.55, 3.57], [2.55, 5.22], [0.21, 5.22]], 'transparent', '#7a5a7a', k, true);
  for (const z of Z) {
    const [x, y] = P(z.at[0], 0, z.at[1]);
    label(g, z.name, x, y - 22 * k, k, { size: 40, weight: 700, color: '#1e1e1c', bg: 'rgba(240,238,235,0.88)' });
    label(g, z.sub, x, y + 34 * k, k, { size: 24, mono: true, color: '#3c3a35' });
  }
  const [sx, sy] = P(1.38, 0, 5.0);
  label(g, 'Schlafen oben (Hochbett)', sx, sy, k, { size: 30, weight: 700, color: '#f0eeeb', bg: '#7a5a7a' });
  northArrow(g, P, k, w - 170 * k, 190 * k);
  titleBlock(g, k, w, h, 'Funktionszonen', '6 Zonen + Schlafebene · 18,1 m² + Balkon 4,6 m²');
}

function drawSection(g: CanvasRenderingContext2D, P: Proj, k: number, w: number, h: number) {
  const z = 4.12;
  const lines: [number, string][] = [[0, '±0,00 Boden'], [1.6, '1,60 Lichttunnel (Lampen)'], [1.88, '1,88 Unterkante Bett'], [2.24, '2,24 Oberkante Bettrahmen'], [3.02, '3,02 Decke']];
  const xr = 3.574;
  for (const [y, t] of lines) {
    const [x0, py] = P(xr + 0.12, y, z);
    g.strokeStyle = INK; g.lineWidth = 2 * k;
    g.beginPath(); g.moveTo(x0, py); g.lineTo(x0 + 70 * k, py); g.stroke();
    g.beginPath(); g.moveTo(x0 + 70 * k, py); g.lineTo(x0 + 58 * k, py - 12 * k); g.lineTo(x0 + 82 * k, py - 12 * k); g.closePath(); g.fillStyle = INK; g.fill();
    label(g, t, x0 + 100 * k, py, k, { size: 28, mono: true, align: 'left' });
  }
  titleBlock(g, k, w, h, 'Längsschnitt · Hochbett', 'Schnitt bei 4,12 m ab Fensterwand · Blick zur Rückwand');
}

/** Nachbearbeitung: leichter Kontrast, Sättigung und Vignette */
async function finish(url: string, w: number, h: number, vignette: number) {
  const img = await loadImage(url);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  g.filter = vignette > 0 ? 'contrast(1.05) saturate(1.05)' : 'none';
  g.drawImage(img, 0, 0);
  g.filter = 'none';
  if (vignette > 0) {
    const r = Math.hypot(w, h) / 2;
    const grd = g.createRadialGradient(w / 2, h / 2, r * 0.45, w / 2, h / 2, r);
    grd.addColorStop(0, 'rgba(0,0,0,0)');
    grd.addColorStop(1, `rgba(0,0,0,${vignette})`);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  }
  return cv.toDataURL('image/png');
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
}

async function scaleJpeg(url: string, width: number) {
  const img = await loadImage(url);
  const cv = document.createElement('canvas');
  cv.width = width; cv.height = Math.round((img.height / img.width) * width);
  const g = cv.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', 0.88);
}

async function save(path: string, data?: string, text?: string) {
  const r = await fetch('/__showcase-save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path, data, text }) });
  if (!r.ok) throw new Error(`Speichern fehlgeschlagen: ${await r.text()}`);
}

export function install(p: Planner) {
  const sc = new Showcase(p);
  (window as unknown as { wgShowcase: Showcase }).wgShowcase = sc;
  (window as unknown as { wgSetPaper: typeof setPaper }).wgSetPaper = setPaper;
  return sc;
}
export type { V3 };
