/**
 * Showcase-Elemente für Variante R: freie Lichterkette, Steuerterminal, Lichttunnel,
 * Kronleuchter mit Kronkorken und die Balkon-Einrichtung.
 */
import * as THREE from 'three';
import type { V3 } from '../../core/types';
import type { PartBuilder } from '../builder';
import type { FurnitureDef, LightPattern, LightSpec } from '../types';
import { bool, num, str } from '../types';
import { warnLamp } from './street';

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function parsePts(text: string): V3[] {
  return text.split(';').map((q) => q.split(',').map((v) => parseFloat(v) / 100)).filter((q) => q.length === 3 && q.every(Number.isFinite)) as V3[];
}

/** Punkte entlang eines Polygonzugs, optional mit Durchhang zwischen den Stützpunkten */
function alongPolyline(pts: V3[], step: number, sag: number): V3[] {
  const out: V3[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], c = pts[i + 1];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const n = Math.max(1, Math.round(len / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * Math.sin(Math.PI * t), a[2] + (c[2] - a[2]) * t]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

const WARM = 0xffc271;

// ---------------------------------------------------------------------------
/** Lichterkette entlang frei definierter Kanten (Punkte in cm relativ zum Objekt) */
export const fairyString: FurnitureDef = {
  type: 'fairyString',
  label: 'Lichterkette (frei)',
  category: 'Deko',
  description: 'Warmweiße Lichterkette entlang beliebiger Kanten – z. B. Wand- und Deckenkanten der Bettnische. Punkte als „x,y,z; …“ in cm.',
  defaultName: 'Lichterkette',
  wallGap: 0,
  params: [
    { key: 'points', label: 'Verlauf (cm, x,y,z; …)', type: 'text', default: '0,250,0; 100,250,0', group: 'Form' },
    { key: 'sag', label: 'Durchhang', type: 'number', unit: 'cm', min: 0, max: 0.2, step: 0.005, default: 0.01, group: 'Form' },
    { key: 'spacing', label: 'Abstand der Lämpchen', type: 'number', unit: 'cm', min: 0.03, max: 0.2, step: 0.005, default: 0.06, group: 'Form' },
    { key: 'brightness', label: 'Helligkeit', type: 'number', unit: '%', min: 0, max: 200, step: 5, default: 100, group: 'Licht' },
  ],
  build(p, b) {
    if (!b.three) return;
    // gehängt zwischen Clips (Durchhang je ~45 cm), Draht leicht verdrillt, Lämpchen am Draht
    const corners = parsePts(str(p, 'points', ''));
    if (corners.length < 2) return;
    const dense = alongPolyline(corners, 0.012, 0);
    if (dense.length < 2) return;
    const sag = Math.max(0.012, num(p, 'sag', 0.01) * 2.2), clip = 0.45, spacing = num(p, 'spacing', 0.06) * 1.15;
    let s0 = 0;
    const wire: THREE.Vector3[] = [];
    for (let i = 0; i < dense.length; i++) {
      if (i) s0 += Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1], dense[i][2] - dense[i - 1][2]);
      const u = (s0 % clip) / clip;
      const wob = Math.sin(s0 * 105) * 0.0035;
      wire.push(new THREE.Vector3(dense[i][0] + wob * 0.6, dense[i][1] - sag * Math.sin(Math.PI * u) + wob, dense[i][2] - wob * 0.6));
    }
    const curve = new THREE.CatmullRomCurve3(wire);
    const len = curve.getLength();
    b.mesh(() => new THREE.TubeGeometry(curve, Math.max(8, Math.round(len / 0.012)), 0.0011, 4, false), 'cableBlack', [0, 0, 0], [0, 0, 0], { cast: false });
    const n = Math.max(2, Math.round(len / spacing));
    const pts: V3[] = [];
    for (let i = 0; i < n; i++) { const q = curve.getPointAt((i + 0.5) / n); pts.push([q.x, q.y - 0.004, q.z]); }
    b.bulbs(pts, 0.0062, { id: 'fairy', colors: [WARM], pattern: 'steady', speed: 0 });
  },
  lights(p) {
    const pts = parsePts(str(p, 'points', ''));
    if (pts.length < 2) return [];
    const k = num(p, 'brightness', 100) / 100;
    const all = alongPolyline(pts, 0.5, 0);
    const n = Math.min(3, Math.max(1, Math.round(all.length / 3)));
    return Array.from({ length: n }, (_, i) => {
      const q = all[Math.floor(((i + 0.5) / n) * all.length)];
      return { pos: q, color: WARM, intensity: 0.35 * k, distance: 2.4, group: 'ambient', glow: 'fairy', anim: { pattern: 'steady' as LightPattern, speed: 0, phase: 0 } } as LightSpec;
    });
  },
};

// ---------------------------------------------------------------------------
/** Steuerterminal an der Wand: Lichtszene und Lichttunnel umschalten */
export const controlTerminal: FurnitureDef = {
  type: 'controlTerminal',
  label: 'Steuerterminal (Wand)',
  category: 'Deko',
  description: 'Kleines Wandpanel mit E-Paper-Anzeige (nur ein schwaches warmes Frontlicht, kein leuchtendes Display) und Tasten. Die Einstellungen (Lichtszene, Lichttunnel) gelten für den ganzen Raum; alle Lichter lassen sich auch per Handy oder PC steuern.',
  defaultName: 'Steuerterminal',
  wallGap: 0,
  variants: [
    { group: 'Szene', label: 'Gemütlich', params: { scene: 'cozy' } },
    { group: 'Szene', label: 'Kino', params: { scene: 'cinema' } },
    { group: 'Szene', label: 'Party', params: { scene: 'party' } },
    { group: 'Szene', label: 'Alles an', params: { scene: 'standard' } },
    { group: 'Szene', label: 'Nacht', params: { scene: 'night' } },
    { group: 'Tunnel', label: 'Startbahn', params: { tunnel: 'runway' } },
    { group: 'Tunnel', label: 'Statisch', params: { tunnel: 'steady' } },
    { group: 'Tunnel', label: 'Aus', params: { tunnel: 'off' } },
  ],
  params: [
    { key: 'scene', label: 'Lichtszene', type: 'select', default: 'cozy', group: 'Steuerung', options: [{ value: 'standard', label: 'Alles an' }, { value: 'cozy', label: 'Gemütlich' }, { value: 'cinema', label: 'Kino' }, { value: 'party', label: 'Baustellen-Party' }, { value: 'work', label: 'Arbeiten' }, { value: 'night', label: 'Nachtlicht' }] },
    { key: 'tunnel', label: 'Lichttunnel', type: 'select', default: 'runway', group: 'Steuerung', options: [{ value: 'runway', label: 'Startbahn (animiert)' }, { value: 'steady', label: 'Statisch' }, { value: 'off', label: 'Aus' }] },
  ],
  build(_p, b) {
    // Rückseite an der Wand (z = 0), Front zum Raum (+z)
    b.collider([-0.1, 0, 0], [0.1, 0.13, 0.025], 'Terminal');
    // flaches Gehäuse, E-Paper (papierweiß, nicht selbstleuchtend), vier Tasten darunter
    b.box([-0.1, 0, 0], [0.1, 0.13, 0.016], 'blackLacquer', { collide: false, radius: 0.005 });
    if (b.three) b.mesh(() => new THREE.PlaneGeometry(0.17, 0.0996), 'terminalEpaper', [0, 0.078, 0.0162], [0, 0, 0], { cast: false });
    for (let i = 0; i < 4; i++) b.box([-0.066 + i * 0.044, 0.008, 0.016], [-0.046 + i * 0.044, 0.02, 0.021], i === 0 ? 'ledWhite' : 'galvanized', { collide: false, radius: 0.002 });
  },
  lights() {
    // nur ein Hauch warmes Frontlicht, damit die Schlafebene displayfrei bleibt
    return [{ pos: [0, 0.07, 0.08], color: 0xffd9aa, intensity: 0.03, distance: 0.4, group: 'accent', lock: true, virtual: true, anim: { pattern: 'steady', speed: 0, phase: 0 } }];
  },
};

// ---------------------------------------------------------------------------
/** Reihe Baustellenleuchten als Lichttunnel (Startbahn-Lauflicht oder statisch) */
export const tunnelLights: FurnitureDef = {
  type: 'tunnelLights',
  label: 'Lichttunnel (Baustellenleuchten)',
  category: 'Baustelle',
  description: 'Reihe Baustellen-Warnleuchten auf kleinen Füßen. Modus „Startbahn“: die Leuchten laufen nacheinander vom Eingang in den Raum. „Statisch“: alle leuchten ruhig. Linse zeigt nach +z.',
  defaultName: 'Lichttunnel',
  wallGap: 0,
  variants: [
    { group: 'Modus', label: 'Startbahn', params: { mode: 'runway' } },
    { group: 'Modus', label: 'Statisch', params: { mode: 'steady' } },
  ],
  params: [
    { key: 'count', label: 'Anzahl Leuchten', type: 'number', unit: '', min: 2, max: 10, step: 1, default: 5, group: 'Form' },
    { key: 'length', label: 'Länge der Reihe', type: 'number', unit: 'cm', min: 0.5, max: 4, step: 0.01, default: 1.8, group: 'Form' },
    { key: 'mount', label: 'Höhe', type: 'number', unit: 'cm', min: 0, max: 1.8, step: 0.01, default: 0.03, group: 'Form' },
    { key: 'bracketTo', label: 'Haltewinkel bis (Höhe)', type: 'number', unit: 'cm', min: 0, max: 2.2, step: 0.01, default: 0, group: 'Form', hint: 'z. B. Unterkante Lattenrost 1,88 m' },
    { key: 'mode', label: 'Modus', type: 'select', default: 'runway', group: 'Licht', options: [{ value: 'runway', label: 'Startbahn (Lauflicht)' }, { value: 'steady', label: 'Statisch' }, { value: 'off', label: 'Aus' }] },
    { key: 'speed', label: 'Tempo', type: 'number', unit: '', min: 0.1, max: 2, step: 0.05, default: 0.55, group: 'Licht' },
    { key: 'phaseStart', label: 'Phase Anfang', type: 'number', unit: '', min: 0, max: 1, step: 0.01, default: 0, group: 'Licht' },
    { key: 'phaseSpan', label: 'Phase Spanne', type: 'number', unit: '', min: -1, max: 1, step: 0.01, default: 1, group: 'Licht', hint: 'Damit zwei Reihen gemeinsam laufen' },
    { key: 'color', label: 'Farbe', type: 'select', default: 'amber', group: 'Licht', options: [{ value: 'amber', label: 'Bernstein' }, { value: 'warm', label: 'Warmweiß' }, { value: 'red', label: 'Rot' }] },
  ],
  build(p, b) {
    const n = Math.round(num(p, 'count')), L = num(p, 'length'), y = num(p, 'mount');
    for (let i = 0; i < n; i++) {
      const x = n === 1 ? 0 : -L / 2 + (L * i) / (n - 1);
      if (b.three && y < 0.06) b.box([x - 0.06, 0, -0.05], [x + 0.06, 0.03, 0.06], 'rubberBlack', { collide: false, radius: 0.01 });
      b.sub([x, Math.max(0.03, y), 0], 0, (s) => warnLamp(s, `t${i}`));
      // oben montiert: Haltewinkel nach oben bis unter den Lattenrost bzw. an den Balken
      const up = num(p, 'bracketTo');
      if (b.three && y >= 0.06 && up > y + 0.25) {
        b.box([x - 0.012, y + 0.24, -0.035], [x + 0.012, up, -0.015], 'blackMetal', { collide: false });
        b.box([x - 0.04, up - 0.01, -0.06], [x + 0.04, up, 0.02], 'blackMetal', { collide: false });
      }
    }
  },
  lights(p) {
    const n = Math.round(num(p, 'count')), L = num(p, 'length'), y = Math.max(0.03, num(p, 'mount'));
    const mode = str(p, 'mode', 'runway');
    const col = { amber: 0xffa000, warm: 0xffc271, red: 0xff3020 }[str(p, 'color', 'amber')] ?? 0xffa000;
    const out: LightSpec[] = [];
    for (let i = 0; i < n; i++) {
      const x = n === 1 ? 0 : -L / 2 + (L * i) / (n - 1);
      const phase = num(p, 'phaseStart') + (n === 1 ? 0 : (i / (n - 1)) * num(p, 'phaseSpan', 1));
      out.push({
        pos: [x, y + 0.15, 0.12], color: col, intensity: mode === 'off' ? 0 : 0.9, distance: 1.8, group: 'accent', glow: `t${i}`, lock: true,
        virtual: i % 2 === 1,
        anim: { pattern: mode === 'runway' ? 'runway' : 'steady', speed: num(p, 'speed', 0.55), phase },
      });
    }
    return out;
  },
};

// ---------------------------------------------------------------------------
/** Kleiner klassischer Kronleuchter, 5 Arme, viel Glas, unten Sternburg-Kronkorken */
export const chandelier: FurnitureDef = {
  type: 'chandelier',
  label: 'Kronleuchter',
  category: 'Deko',
  description: 'Kleiner Kronleuchter mit fünf Armen an kurzer Kette, zurückhaltend goldfarben, dominiert von Glasbehang. Die untersten Anhänger sind je zwei zusammengepresste Sternburg-Kronkorken.',
  defaultName: 'Kronleuchter',
  wallGap: 0,
  params: [
    { key: 'chain', label: 'Kettenlänge', type: 'number', unit: 'cm', min: 0.05, max: 0.8, step: 0.01, default: 0.14, group: 'Maße' },
    { key: 'radius', label: 'Armradius', type: 'number', unit: 'cm', min: 0.18, max: 0.5, step: 0.01, default: 0.3, group: 'Maße' },
    { key: 'caps', label: 'Sternburg-Kronkorken unten', type: 'boolean', default: true, group: 'Behang' },
    { key: 'brightness', label: 'Helligkeit', type: 'number', unit: '%', min: 0, max: 200, step: 5, default: 100, group: 'Licht' },
  ],
  build(p, b, ctx) {
    const ceil = ctx?.ceiling ?? 3.02;
    const chain = num(p, 'chain'), Rr = num(p, 'radius');
    const top = ceil - chain; // Oberkante Leuchterkörper
    const yArm = top - 0.22;
    b.collider([-Rr - 0.06, yArm - 0.3, -Rr - 0.06], [Rr + 0.06, ceil, Rr + 0.06], 'Kronleuchter');
    if (!b.three) return;
    const gold = 'goldSubtle', glass = 'crystal';
    // Baldachin + Kette (abwechselnd gedrehte Glieder)
    b.cylinder([0, ceil - 0.012, 0], 0.055, 0.024, gold, { collide: false, rTop: 0.035, seg: 24 });
    for (let y = ceil - 0.03, k = 0; y > top + 0.01; y -= 0.022, k++) {
      b.mesh(() => { const g = new THREE.TorusGeometry(0.009, 0.0022, 6, 12); if (k % 2) g.rotateY(Math.PI / 2); return g; }, gold, [0, y, 0]);
    }
    // Schaft: Glas dominiert (Glaskugel, Glasvase, Glasteller)
    b.cylinder([0, top - 0.01, 0], 0.012, 0.02, gold, { collide: false, seg: 12 });
    b.mesh(() => new THREE.SphereGeometry(0.045, 20, 14), glass, [0, top - 0.06, 0]);
    b.cylinder([0, top - 0.13, 0], 0.03, 0.08, glass, { collide: false, rTop: 0.05, seg: 20 });
    b.cylinder([0, yArm, 0], 0.11, 0.012, glass, { collide: false, rTop: 0.07, seg: 28 });
    b.cylinder([0, yArm - 0.06, 0], 0.018, 0.1, gold, { collide: false, rTop: 0.012, seg: 12 });
    b.mesh(() => new THREE.SphereGeometry(0.035, 20, 14), glass, [0, yArm - 0.13, 0]);
    // Krone oben: Ring mit Glasprismen
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      b.cylinder([Math.cos(a) * 0.075, top - 0.1, Math.sin(a) * 0.075], 0.006, 0.06, glass, { collide: false, rTop: 0.001, seg: 6 });
    }
    // 5 Arme (S-Bogen aus dünnem Rohr), Tüllen, Kerzen, Glühbirnen
    const armPts: V3[] = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 10;
      const ca = Math.cos(a), sa = Math.sin(a);
      const P = (r: number, y: number): V3 => [ca * r, y, sa * r];
      const seg: V3[] = [P(0.02, yArm - 0.04), P(Rr * 0.45, yArm - 0.09), P(Rr * 0.85, yArm - 0.05), P(Rr, yArm + 0.02)];
      for (let k = 0; k + 1 < seg.length; k++) b.beam(seg[k], seg[k + 1], 0.006, 0.006, gold, { collide: false });
      // Glasperlen auf dem Arm aufgefädelt
      for (let k = 0; k + 1 < seg.length; k++) for (let q = 1; q <= 2; q++) { const t = q / 3; b.mesh(() => new THREE.OctahedronGeometry(0.009), glass, [seg[k][0] + (seg[k + 1][0] - seg[k][0]) * t, seg[k][1] + (seg[k + 1][1] - seg[k][1]) * t + 0.006, seg[k][2] + (seg[k + 1][2] - seg[k][2]) * t]); }
      const tip = seg[seg.length - 1];
      armPts.push(tip);
      b.cylinder([tip[0], tip[1] + 0.01, tip[2]], 0.028, 0.008, glass, { collide: false, rTop: 0.04, seg: 16 }); // Glas-Tropfteller
      b.cylinder([tip[0], tip[1] + 0.025, tip[2]], 0.013, 0.025, gold, { collide: false, seg: 12 });
      b.cylinder([tip[0], tip[1] + 0.07, tip[2]], 0.011, 0.07, 'candleWhite', { collide: false, seg: 12 });
      b.mesh(() => { const g = new THREE.SphereGeometry(0.014, 12, 10); g.scale(1, 1.5, 1); return g; }, 'flameGlow', [tip[0], tip[1] + 0.12, tip[2]]);
      // Behang am Arm: Prismen an kurzen Ketten, ganz unten die Kronkorken
      const drop = P(Rr * 0.62, yArm - 0.075);
      for (let k = 0; k < 5; k++) b.mesh(() => new THREE.OctahedronGeometry(0.0095 - k * 0.0005), glass, [drop[0], drop[1] - 0.012 - k * 0.019, drop[2]]);
      // Kaskade unter der Tülle
      for (let k = 0; k < 4; k++) b.mesh(() => { const g = new THREE.OctahedronGeometry(0.009); g.scale(0.6, 1.6, 0.6); return g; }, glass, [tip[0] + Math.cos(a + k * 1.57) * 0.03, tip[1] - 0.02 - (k % 2) * 0.02, tip[2] + Math.sin(a + k * 1.57) * 0.03]);
      const low: V3 = [drop[0], drop[1] - 0.12, drop[2]];
      if (bool(p, 'caps')) capPair(b, low, a);
      else b.mesh(() => { const g = new THREE.OctahedronGeometry(0.02); g.scale(0.6, 1.6, 0.6); return g; }, glass, low);
    }
    // Girlanden aus Glasperlen zwischen den Armen
    for (let i = 0; i < 5; i++) {
      const a = armPts[i], c = armPts[(i + 1) % 5];
      const n = 15;
      for (const [sag, sz, inset] of [[0.07, 0.009, 1], [0.13, 0.008, 0.82]] as [number, number, number][]) for (let k = 1; k < n; k++) {
        const t = k / n;
        const x = (a[0] + (c[0] - a[0]) * t) * inset, z = (a[2] + (c[2] - a[2]) * t) * inset;
        const y = a[1] - 0.005 - sag * Math.sin(Math.PI * t);
        b.mesh(() => new THREE.OctahedronGeometry(sz), glass, [x, y, z]);
      }
      // Hängendes Prisma in der Girlandenmitte
      const xm = (a[0] + c[0]) / 2, zm = (a[2] + c[2]) / 2;
      b.mesh(() => { const g = new THREE.OctahedronGeometry(0.014); g.scale(0.5, 1.7, 0.5); return g; }, glass, [xm * 0.98, a[1] - 0.1, zm * 0.98]);
    }
    // Innerer Ring von Tropfen unter dem Glasteller
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      for (let k = 0; k < 3; k++) b.mesh(() => { const g = new THREE.OctahedronGeometry(0.011 - k * 0.002); g.scale(0.55, 1.8, 0.55); return g; }, glass, [Math.cos(a) * 0.1, yArm - 0.03 - k * 0.035, Math.sin(a) * 0.1]);
    }
    // ganz unten mittig: Kronkorken statt Glaszapfen
    const bottom: V3 = [0, yArm - 0.2, 0];
    b.cylinder([0, yArm - 0.17, 0], 0.0015, 0.04, gold, { collide: false, seg: 6 });
    if (bool(p, 'caps')) capPair(b, bottom, 0);
    else b.mesh(() => { const g = new THREE.OctahedronGeometry(0.025); g.scale(0.6, 1.7, 0.6); return g; }, glass, bottom);
  },
  lights(p, ctx) {
    const ceil = ctx?.ceiling ?? 3.02;
    const yArm = ceil - num(p, 'chain') - 0.22, Rr = num(p, 'radius');
    const k = num(p, 'brightness', 100) / 100;
    const out: LightSpec[] = [{ pos: [0, yArm + 0.1, 0], color: 0xffd9a0, intensity: 2.2 * k, distance: 6, group: 'lamp', glow: 'crystalFlame' }];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 10;
      out.push({ pos: [Math.cos(a) * Rr, yArm + 0.14, Math.sin(a) * Rr], color: 0xffd09a, intensity: 0.25 * k, distance: 2.5, group: 'lamp', glow: 'crystalFlame', virtual: true });
    }
    return out;
  },
};

/** Zwei Kronkorken, Innenseiten zusammengepresst – Motiv auf beiden Seiten */
function capPair(b: PartBuilder, c: V3, yaw: number) {
  b.cylinder([c[0], c[1] + 0.03, c[2]], 0.0015, 0.03, 'goldSubtle', { collide: false, seg: 6 });
  b.sub(c, yaw, (s) => {
    s.mesh(() => {
      const g = new THREE.CylinderGeometry(0.0145, 0.0145, 0.004, 32);
      g.rotateX(Math.PI / 2);
      return g;
    }, 'capSternburg', [0, 0, 0.0035]);
    s.mesh(() => {
      const g = new THREE.CylinderGeometry(0.0145, 0.0145, 0.004, 32);
      g.rotateX(-Math.PI / 2);
      return g;
    }, 'capSternburg', [0, 0, -0.0035]);
    // gezackter Rand (21 Zacken) zwischen den beiden Kappen
    s.mesh(() => {
      const g = new THREE.CylinderGeometry(0.0158, 0.0158, 0.004, 21, 1, true);
      g.rotateX(Math.PI / 2);
      return g;
    }, 'capRim', [0, 0, 0]);
    for (let i = 0; i < 21; i++) {
      const a = (i / 21) * Math.PI * 2;
      s.box([Math.cos(a) * 0.0158 - 0.0012, Math.sin(a) * 0.0158 - 0.0012, -0.0035], [Math.cos(a) * 0.0158 + 0.0012, Math.sin(a) * 0.0158 + 0.0012, 0.0035], 'capRim', { collide: false });
    }
  }, 'none');
}

// ---------------------------------------------------------------------------
/** Balkon-Einrichtung (außerhalb des Raums, ohne Kollisionskörper): Balkonkästen, Eckbank, Lichterkette */
export const balconyDecor: FurnitureDef = {
  type: 'balconyDecor',
  label: 'Balkon-Einrichtung',
  category: 'Deko',
  description: 'Balkonkästen mit Pflanzen am Geländer, Eckbank mit Kissen, Lichterkette entlang Geländer und oberer Kanten. Liegt außerhalb des Raums (Objekt am Raumursprung).',
  defaultName: 'Balkon',
  wallGap: 0,
  params: [
    { key: 'x0', label: 'Balkon von x', type: 'number', unit: 'cm', min: -1, max: 1, step: 0.01, default: -0.12, group: 'Lage' },
    { key: 'x1', label: 'Balkon bis x', type: 'number', unit: 'cm', min: 1, max: 6, step: 0.01, default: 3.69, group: 'Lage' },
    { key: 'z0', label: 'Fassade (z)', type: 'number', unit: 'cm', min: -1, max: 0, step: 0.01, default: -0.4, group: 'Lage' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.6, max: 2, step: 0.01, default: 1.2, group: 'Lage' },
    { key: 'roof', label: 'Höhe Decke', type: 'number', unit: 'cm', min: 2.2, max: 3.4, step: 0.01, default: 3.02, group: 'Lage' },
    { key: 'railing', label: 'Höhe Geländer', type: 'number', unit: 'cm', min: 0.8, max: 1.2, step: 0.01, default: 1.0, group: 'Lage' },
    { key: 'bench', label: 'Sitzplatz', type: 'select', default: 'cornerLeft', group: 'Einrichtung', options: [{ value: 'cornerLeft', label: 'Eckbank links' }, { value: 'twoCorners', label: 'Zwei Eckbänke' }, { value: 'bench', label: 'Bank an der Fassade' }, { value: 'none', label: 'Keine' }] },
    { key: 'fairy', label: 'Lichterkette', type: 'boolean', default: true, group: 'Einrichtung' },
  ],
  build(p, b) {
    if (!b.three) return;
    const x0 = num(p, 'x0'), x1 = num(p, 'x1'), zf = num(p, 'z0'), d = num(p, 'depth');
    const zr = zf - d; // Geländer-Innenkante
    const rh = num(p, 'railing'), roof = num(p, 'roof');
    const R = rng(77);
    // Balkonkästen innen am Geländer
    const boxLen = 0.8;
    for (let x = x0 + 0.1; x + boxLen <= x1 - 0.05; x += boxLen + 0.06) {
      b.box([x, rh - 0.2, zr + 0.04], [x + boxLen, rh - 0.02, zr + 0.22], 'whiteLacquer', { collide: false, radius: 0.01 });
      b.box([x + 0.02, rh - 0.04, zr + 0.06], [x + boxLen - 0.02, rh - 0.02, zr + 0.2], 'treeTrunk', { collide: false });
      for (let k = 0; k < 9; k++) {
        const px = x + 0.06 + k * ((boxLen - 0.12) / 8), pz = zr + 0.13 + (R() - 0.5) * 0.06;
        const h = 0.12 + R() * 0.28;
        b.cylinder([px, rh - 0.02 + h / 2, pz], 0.045 + R() * 0.03, h, R() < 0.5 ? 'leaf' : 'leafDark', { collide: false, rTop: 0.01 + R() * 0.04, seg: 7 });
        if (R() < 0.35) b.cylinder([px + 0.01, rh - 0.02 + h + 0.015, pz], 0.018, 0.02, R() < 0.5 ? 'spray_pink' : 'spray_yellow', { collide: false, seg: 8 });
        if (R() < 0.4) b.box([px - 0.01, rh - 0.32, pz + 0.07], [px + 0.01, rh - 0.02, pz + 0.09], 'leaf', { collide: false });
      }
    }
    // Sitzplätze
    const benchSeat = (ax0: number, az0: number, ax1: number, az1: number) => {
      b.box([ax0, 0, az0], [ax1, 0.4, az1], 'weatheredWood', { collide: false, radius: 0.005 });
      b.box([ax0 + 0.02, 0.4, az0 + 0.02], [ax1 - 0.02, 0.48, az1 - 0.02], 'fabric_moss', { collide: false, radius: 0.025, segments: 3 });
    };
    const corner = (left: boolean) => {
      const xs = left ? x0 + 0.02 : x1 - 0.02, dir = left ? 1 : -1;
      // Schenkel an der Seitenwand
      const a0 = xs, a1 = xs + dir * 0.45;
      benchSeat(Math.min(a0, a1), zr + 0.02, Math.max(a0, a1), zf - 0.05);
      // Schenkel am Geländer
      const c1 = xs + dir * 1.25;
      benchSeat(Math.min(a1, c1), zr + 0.24, Math.max(a1, c1), zr + 0.68);
      // Rückenkissen
      for (let k = 0; k < 3; k++) {
        const kx = xs + dir * (0.6 + k * 0.32);
        b.box([kx - 0.15, 0.48, zr + 0.24], [kx + 0.15, 0.8, zr + 0.34], ['fabric_rust', 'linen_sand', 'fabric_teddy'][k], { collide: false, radius: 0.05, segments: 3 });
      }
      b.box([xs + dir * 0.05 - 0.15, 0.48, zf - 0.55], [xs + dir * 0.05 + 0.15, 0.8, zf - 0.25], 'fabric_rust', { collide: false, radius: 0.05, segments: 3 });
      // kleiner Tisch aus Bierkiste + Brett
      const tx = xs + dir * 0.9, tz = zr + 0.95;
      b.box([tx - 0.2, 0, tz - 0.15], [tx + 0.2, 0.3, tz + 0.15], 'crate_green', { collide: false, radius: 0.004 });
      b.box([tx - 0.25, 0.3, tz - 0.2], [tx + 0.25, 0.33, tz + 0.2], 'weatheredWood', { collide: false });
      b.cylinder([tx + 0.1, 0.33 + 0.1, tz], 0.03, 0.2, 'bottleBrown', { collide: false, seg: 10 });
      b.cylinder([tx - 0.08, 0.33 + 0.04, tz + 0.05], 0.04, 0.08, 'candleWhite', { collide: false, seg: 12 });
    };
    const bench = str(p, 'bench', 'cornerLeft');
    if (bench === 'cornerLeft' || bench === 'twoCorners') corner(true);
    if (bench === 'twoCorners') corner(false);
    if (bench === 'bench') benchSeat(x0 + 0.1, zf - 0.47, x0 + 1.6, zf - 0.03);
    // große Topfpflanzen in der rechten Ecke
    if (bench !== 'twoCorners') {
      for (const [dx, dz, h] of [[-0.25, 0.3, 1.3], [-0.2, 0.75, 0.9]] as [number, number, number][]) {
        const x = x1 + dx, z = zr + dz;
        b.cylinder([x, 0.2, z], 0.17, 0.4, 'concreteBlock', { collide: false, rTop: 0.2, seg: 16 });
        b.cylinder([x, 0.4 + h / 2, z], 0.22, h, 'leaf', { collide: false, rTop: 0.06, seg: 9 });
        b.cylinder([x + 0.05, 0.4 + h * 0.7, z - 0.04], 0.16, h * 0.5, 'leafDark', { collide: false, rTop: 0.02, seg: 7 });
      }
    }
    // Lichterkette: Geländer + obere Kanten einmal ringsum
    if (bool(p, 'fairy')) {
      const ring: V3[] = [
        [x0 + 0.03, rh + 0.02, zf - 0.02], [x0 + 0.03, rh + 0.02, zr + 0.02], [x1 - 0.03, rh + 0.02, zr + 0.02], [x1 - 0.03, rh + 0.02, zf - 0.02],
      ];
      const top: V3[] = [
        [x0 + 0.03, roof - 0.04, zf - 0.02], [x0 + 0.03, roof - 0.04, zr + 0.02], [x1 - 0.03, roof - 0.04, zr + 0.02], [x1 - 0.03, roof - 0.04, zf - 0.02], [x0 + 0.03, roof - 0.04, zf - 0.02],
      ];
      const pts = [...alongPolyline(ring, 0.06, 0.03), ...alongPolyline(top, 0.06, 0.04)];
      b.bulbs(pts, 0.0075, { id: 'fairy', colors: [WARM], pattern: 'steady', speed: 0 });
    }
  },
  lights(p) {
    if (!bool(p, 'fairy')) return [];
    const x0 = num(p, 'x0'), x1 = num(p, 'x1'), zf = num(p, 'z0'), d = num(p, 'depth');
    const zr = zf - d, roof = num(p, 'roof');
    return [x0 + (x1 - x0) * 0.2, x0 + (x1 - x0) * 0.8].map((x) => ({ pos: [x, roof - 0.25, (zf + zr) / 2] as V3, color: WARM, intensity: 0.8, distance: 3, group: 'ambient' as const, glow: 'fairy', anim: { pattern: 'steady' as LightPattern, speed: 0, phase: 0 } }));
  },
};

/** Schaufensterpuppenkopf (für Regale) */
export function mannequinHead(b: PartBuilder, x: number, y: number, z: number, mat: string, yaw = 0) {
  b.cylinder([x, y + 0.01, z], 0.05, 0.02, 'blackMetal', { collide: false, seg: 16 });
  b.cylinder([x, y + 0.06, z], 0.032, 0.08, mat, { collide: false, rTop: 0.028, seg: 16 });
  b.mesh(() => { const g = new THREE.SphereGeometry(0.075, 24, 18); g.scale(0.82, 1.05, 0.9); return g; }, mat, [x, y + 0.17, z]);
  b.mesh(() => { const g = new THREE.SphereGeometry(0.03, 12, 10); g.scale(0.7, 1, 0.9); return g; }, mat, [x + Math.sin(yaw) * 0.065, y + 0.16, z + Math.cos(yaw) * 0.065]);
}

/** Schreibtischlampe: schwarze Architektenleuchte mit warmem Licht, steht auf der Tischplatte */
export const deskLamp: FurnitureDef = {
  type: 'deskLamp',
  label: 'Schreibtischlampe',
  category: 'Deko',
  description: 'Architektenleuchte für den Schreibtisch (Elevation = Tischhöhe). Leuchtet mit dem Kunstlicht, Gruppe „Schreibtischlampe“.',
  defaultName: 'Schreibtischlampe',
  params: [
    { key: 'turn', label: 'Arm drehen', type: 'number', unit: 'deg', min: -180, max: 180, step: 1, default: -50, group: 'Form' },
    { key: 'reach', label: 'Ausladung', type: 'number', unit: 'cm', min: 0.2, max: 0.6, step: 0.01, default: 0.38, group: 'Form' },
    { key: 'height', label: 'Höhe Gelenk', type: 'number', unit: 'cm', min: 0.25, max: 0.6, step: 0.01, default: 0.42, group: 'Form' },
    { key: 'intensity', label: 'Helligkeit', type: 'number', unit: '%', min: 0, max: 200, step: 5, default: 100, group: 'Licht' },
  ],
  build(p, b) {
    const turn = (num(p, 'turn') * Math.PI) / 180, R = num(p, 'reach'), Hj = num(p, 'height');
    b.collider([-0.08, 0, -0.08], [0.08, 0.04, 0.08], 'Fuß');
    b.sub([0, 0, 0], turn, (s) => {
      s.cylinder([0, 0.012, 0], 0.075, 0.024, 'blackMetal', { collide: false, seg: 32 });
      s.cylinder([0, 0.04, 0], 0.018, 0.03, 'blackMetal', { collide: false });
      const j1: V3 = [0, 0.05, -0.01], j2: V3 = [0, Hj, -0.03], j3: V3 = [0, Hj + 0.05, R - 0.06];
      s.beam(j1, j2, 0.012, 0.012, 'blackMetal', { collide: false });
      s.beam(j2, j3, 0.012, 0.012, 'blackMetal', { collide: false });
      s.cylinder(j2, 0.016, 0.03, 'brass', { collide: false, axis: 'x' });
      s.cylinder(j1, 0.014, 0.03, 'brass', { collide: false, axis: 'x' });
      // Schirm nach vorn unten geneigt
      s.subRot([j3[0], j3[1] - 0.06, j3[2] + 0.04], [0.55, 0, 0], (h) => {
        h.cylinder([0, 0, 0], 0.075, 0.13, 'blackMetal', { rTop: 0.032, collide: false, seg: 32 });
        h.cylinder([0, -0.062, 0], 0.07, 0.004, 'lampShade', { collide: false, seg: 32, glow: 'deskLamp' });
        h.cylinder([0, -0.03, 0], 0.024, 0.05, 'lampShade', { collide: false, glow: 'deskLamp' });
      });
    }, 'none');
    b.collider([-0.05, 0.04, -0.05], [0.05, Hj + 0.04, 0.05], 'Arm');
  },
  lights(p) {
    const turn = (num(p, 'turn') * Math.PI) / 180, R = num(p, 'reach'), Hj = num(p, 'height');
    const z = R + 0.02, y = Hj - 0.06;
    return [{ pos: [Math.sin(turn) * z, y, Math.cos(turn) * z], color: 0xffcf96, intensity: 3.2 * (num(p, 'intensity') / 100), distance: 2.4, group: 'lamp', glow: 'deskLamp' }];
  },
};
