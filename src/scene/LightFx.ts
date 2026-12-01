/**
 * Lichtprogramme: Lichtkonzepte (Szenen), Animationsmuster für Warnleuchten,
 * Lichterketten und LED-Streifen.
 */
import * as THREE from 'three';
import type { LightGroup, LightPattern, LightSpec } from '../furniture/types';

export type LightScene = 'standard' | 'cozy' | 'cinema' | 'party' | 'work' | 'night';

export const LIGHT_SCENES: Record<LightScene, { label: string; desc: string; f: Record<LightGroup | 'ceiling', number>; warning?: LightPattern; fairy?: string }> = {
  standard: { label: 'Alles an', desc: 'Alle Leuchten wie eingestellt', f: { ceiling: 1, lamp: 1, ambient: 1, accent: 1, warning: 1, work: 1 } },
  cozy: { label: 'Gemütlich', desc: 'Lichterkette, Stehleuchte gedimmt, Warnleuchten als ruhiges Glimmen, kein Deckenlicht', f: { ceiling: 0, lamp: 0.7, ambient: 1, accent: 0.8, warning: 0.35, work: 0 }, warning: 'pulse' },
  cinema: { label: 'Kino', desc: 'Alle Leuchten gedimmt, Kronleuchter und Deckenlicht aus – die Leinwand übernimmt', f: { ceiling: 0, lamp: 0.22, ambient: 0.3, accent: 0.45, warning: 0.18, work: 0.15 } },
  party: { label: 'Baustellen-Party', desc: 'Warnleuchten im Lauflicht rund durch den Raum, Lichterketten jagen, LEDs im Regenbogen', f: { ceiling: 0, lamp: 0.15, ambient: 1, accent: 1, warning: 1, work: 0 }, warning: 'chase', fairy: 'chase' },
  work: { label: 'Arbeiten', desc: 'Deckenlicht, Baustrahler und Leselampen voll, Effekte aus', f: { ceiling: 1, lamp: 1, ambient: 0.3, accent: 0.5, warning: 0, work: 1 } },
  night: { label: 'Nachtlicht', desc: 'Nur ein Hauch Lichterkette und Warnleuchte', f: { ceiling: 0, lamp: 0, ambient: 0.25, accent: 0.15, warning: 0.15, work: 0 }, warning: 'pulse' },
};

const frac = (x: number) => x - Math.floor(x);
function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Helligkeitsfaktor 0…1 eines Musters */
export function patternValue(p: LightPattern, t: number, speed: number, phase: number, seed = 0): number {
  const x = t * speed + phase;
  switch (p) {
    case 'blink': return frac(x) < 0.5 ? 1 : 0.04;
    case 'flash': { const f = frac(x); return f < 0.07 || (f > 0.16 && f < 0.23) ? 1 : 0.03; }
    case 'pulse': return 0.12 + 0.88 * (0.5 + 0.5 * Math.sin(2 * Math.PI * x));
    case 'chase': return frac(t * speed - phase) < 0.22 ? 1 : 0.05;
    case 'random': return hash(Math.floor(x * 3) + seed * 17) > 0.45 ? 1 : 0.05;
    case 'runway': {
      // Startbahn: Lichtpunkt läuft vom Eingang in den Raum, mit kurzem Nachglühen
      const d = frac(t * speed) * 1.35 - phase;
      if (d < 0) return 0.05;
      if (d < 0.1) return 1;
      return Math.max(0.05, 1 - (d - 0.1) * 3.5);
    }
    case 'twinkle': return 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (x * 1.7 + hash(seed) * 6)));
    default: return 1;
  }
}

export interface ItemFx {
  lights: { light: THREE.PointLight; spec: LightSpec }[];
  glows: Map<string, THREE.MeshStandardMaterial[]>;
  fairies: THREE.InstancedMesh[];
  /** für das Party-Lauflicht: Position im Raum */
  order: number;
}

/** Leuchtende Teile pro Möbel klonen, damit jede Leuchte einzeln animiert werden kann */
export function collectFx(group: THREE.Object3D): Omit<ItemFx, 'lights' | 'order'> {
  const glows = new Map<string, THREE.MeshStandardMaterial[]>();
  const fairies: THREE.InstancedMesh[] = [];
  const cloned = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  group.traverse((o) => {
    if ((o as THREE.InstancedMesh).isInstancedMesh && o.userData.fairy) { fairies.push(o as THREE.InstancedMesh); return; }
    const m = o as THREE.Mesh;
    const id = o.userData.glow as string | undefined;
    if (!id || !m.material) return;
    const src = m.material as THREE.MeshStandardMaterial;
    let c = cloned.get(src);
    if (!c) { c = src.clone(); cloned.set(src, c); }
    m.material = c;
    if (!glows.has(id)) glows.set(id, []);
    if (!glows.get(id)!.includes(c)) glows.get(id)!.push(c);
  });
  return { glows, fairies };
}

const tmpColor = new THREE.Color();

/** Ein Frame: Intensitäten, Glühen und Lichterketten-Farben setzen */
export interface LightGate { light: (spec: LightSpec) => boolean; fairy: boolean }

function lightPattern(spec: LightSpec, scene: LightScene): LightPattern {
  const pattern = spec.anim?.pattern ?? 'steady';
  if (spec.lock) return pattern;
  if (spec.group === 'warning') return LIGHT_SCENES[scene]?.warning ?? pattern;
  if (spec.group === 'accent' && scene === 'party' && pattern === 'steady') return 'rainbow';
  return pattern;
}

export function animateFx(fx: ItemFx, t: number, scene: LightScene, on: boolean, chaseCount: number, gate?: LightGate) {
  const sc = LIGHT_SCENES[scene] ?? LIGHT_SCENES.standard;
  const glowLevel = new Map<string, { v: number; color: number }>();
  const allOn = on;
  for (const { light, spec } of fx.lights) {
    on = allOn && (gate ? gate.light(spec) : true);
    const g = spec.group ?? 'lamp';
    const pat = lightPattern(spec, scene);
    let phase = spec.anim?.phase ?? 0;
    let speed = spec.anim?.speed ?? 1;
    if (g === 'warning' && sc.warning === 'chase' && !spec.lock) {
      phase = fx.order / Math.max(1, chaseCount);
      speed = 0.5;
    }
    let v = on ? sc.f[g] * patternValue(pat, t, speed, phase, fx.order) : 0;
    let col = spec.color;
    if (pat === 'rainbow') {
      tmpColor.setHSL(frac(t * (spec.anim?.speed ?? 0.08) * (scene === 'party' ? 3 : 1) + phase), 0.9, 0.55);
      col = tmpColor.getHex();
      v = on ? sc.f[g] : 0;
    }
    light.color.setHex(col);
    light.intensity = spec.intensity * v;
    if (spec.glow) {
      const cur = glowLevel.get(spec.glow);
      if (!cur || v > cur.v) glowLevel.set(spec.glow, { v, color: col });
    }
  }
  for (const [id, mats] of fx.glows) {
    const lv = glowLevel.get(id);
    for (const m of mats) {
      if (!lv) { m.emissive.setHex(0x000000); m.emissiveIntensity = 0; continue; }
      m.emissive.setHex(lv.color);
      m.emissiveIntensity = lv.v * (id === 'fairy' ? 0 : id.startsWith('crystal') ? 0.6 : 2.2);
    }
  }
  for (const im of fx.fairies) {
    const f = im.userData.fairy as { pattern: string; speed: number; base: number[] };
    on = allOn && (gate ? gate.fairy : true);
    const level = on ? sc.f.ambient : 0;
    const pat = (sc.fairy && scene === 'party' ? sc.fairy : f.pattern) as string;
    const n = f.base.length;
    for (let i = 0; i < n; i++) {
      let k = 1;
      if (pat === 'twinkle') k = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * f.speed * 3 + hash(i) * 40));
      else if (pat === 'pulse') k = 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(2 * Math.PI * t * f.speed));
      else if (pat === 'chase') k = frac(t * f.speed - (i / n) * 6) < 0.3 ? 1 : 0.12;
      else if (pat === 'blink') k = (Math.floor(t * f.speed * 2) + i) % 2 === 0 ? 1 : 0.1;
      const v = on ? Math.max(0.06, k * level) : 0.06;
      tmpColor.setHex(f.base[i]).multiplyScalar(on ? 0.4 + 1.6 * v : 0.12);
      im.setColorAt(i, tmpColor);
    }
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
}

export function fxAnimated(fx: ItemFx, scene: LightScene, gate: LightGate) {
  const sc = LIGHT_SCENES[scene] ?? LIGHT_SCENES.standard;
  const fairiesAnimate = gate.fairy && sc.f.ambient > 0 && fx.fairies.some((mesh) =>
    ['twinkle', 'pulse', 'chase', 'blink'].includes(sc.fairy ?? mesh.userData.fairy.pattern));
  return fairiesAnimate || fx.lights.some(({ spec }) =>
    gate.light(spec) && sc.f[spec.group ?? 'lamp'] > 0 && lightPattern(spec, scene) !== 'steady');
}
