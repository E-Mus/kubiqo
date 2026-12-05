/**
 * Tiefes Wandbrett für Beamer, Konsole und Zubehör – darunter eine Bilderwand.
 * Lokal: x = Länge, z = Tiefe (−z an der Wand, +z zum Raum).
 */
import type { V3 } from '../../core/types';
import type { PartBuilder } from '../builder';
import type { FurnitureDef } from '../types';
import { bool, num, str } from '../types';

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const PICS = ['spray_pink', 'spray_yellow', 'spray_mint', 'spray_blue', 'spray_orange', 'linen_sand', 'fabric_rust', 'fabric_forest', 'spray_purple', 'stripeRWdiag', 'book_b', 'spray_black'];

function ps5(b: PartBuilder, x: number, y: number, z: number) {
  // PS5 Slim liegend: 35,8 × 9,6 × 21,6 cm – weiße Seitenschalen, schwarzer Kern
  const W = 0.358, H = 0.096, D = 0.216;
  b.box([x, y, z - D / 2], [x + W, y + 0.012, z + D / 2], 'whiteLacquer', { collide: false, radius: 0.004 });
  b.box([x + 0.01, y + 0.012, z - D / 2 + 0.01], [x + W - 0.01, y + H - 0.012, z + D / 2 - 0.01], 'blackLacquer', { collide: false, radius: 0.004 });
  b.box([x, y + H - 0.012, z - D / 2], [x + W, y + H, z + D / 2], 'whiteLacquer', { collide: false, radius: 0.004 });
  b.box([x + W - 0.06, y + H * 0.45, z + D / 2], [x + W - 0.02, y + H * 0.55, z + D / 2 + 0.002], 'ledWhite', { collide: false, glow: 'status' });
}

function controller(b: PartBuilder, x: number, y: number, z: number, mat: string) {
  b.box([x - 0.08, y, z - 0.05], [x + 0.08, y + 0.045, z + 0.03], mat, { collide: false, radius: 0.018, segments: 3 });
  for (const sx of [-1, 1]) b.box([x + sx * 0.075 - 0.025, y, z + 0.01], [x + sx * 0.075 + 0.025, y + 0.04, z + 0.06], mat, { collide: false, radius: 0.018, segments: 3 });
  b.box([x - 0.03, y + 0.045, z - 0.03], [x + 0.03, y + 0.047, z], 'ledWhite', { collide: false });
}

export const mediaShelf: FurnitureDef = {
  type: 'mediaShelf',
  label: 'Medienbrett (Beamer & Konsole)',
  category: 'Heimkino',
  description: 'Tiefes Wandbrett auf Schwerlastkonsolen für Beamer, Konsole und Zubehör. Ersetzt die Deckenhalterung. Darunter optional eine Bilderwand und ein LED-Streifen.',
  defaultName: 'Medienbrett',
  wallGap: 0,
  placement: { zone: 'wall', backToWall: true, priority: 50 },
  variants: [
    { group: 'Material', label: 'Eiche Leimholz', params: { material: 'oak' } },
    { group: 'Material', label: 'Gerüstbohle', params: { material: 'weatheredWood' } },
    { group: 'Material', label: 'Sprühlack mint', params: { material: 'spray_mint' } },
    { group: 'Bilder', label: 'Bilderwand', params: { gallery: true } },
    { group: 'Bilder', label: 'Ohne', params: { gallery: false } },
  ],
  params: [
    { key: 'length', label: 'Länge', type: 'number', unit: 'cm', min: 0.6, max: 3.5, step: 0.01, default: 2.0, group: 'Maße' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.25, max: 0.6, step: 0.01, default: 0.45, group: 'Maße', hint: 'TW4400 ist 36 cm tief – mit Kabeln 45 cm' },
    { key: 'height', label: 'Oberkante', type: 'number', unit: 'cm', min: 0.6, max: 2.8, step: 0.005, default: 1.9, group: 'Maße' },
    { key: 'thickness', label: 'Stärke', type: 'number', unit: 'cm', min: 0.018, max: 0.06, step: 0.001, default: 0.04, group: 'Maße' },
    { key: 'material', label: 'Material', type: 'select', default: 'oak', group: 'Material', options: [{ value: 'oak', label: 'Eiche Leimholz' }, { value: 'pine', label: 'Kiefer' }, { value: 'weatheredWood', label: 'Gerüstbohle / Altholz' }, { value: 'plywood', label: 'Multiplex' }, { value: 'spray_mint', label: 'Sprühlack mint' }, { value: 'spray_pink', label: 'Sprühlack pink' }, { value: 'spray_black', label: 'Sprühlack schwarz' }] },
    { key: 'console', label: 'Konsole', type: 'select', default: 'ps5', group: 'Technik', options: [{ value: 'ps5', label: 'PlayStation 5 (liegend)' }, { value: 'none', label: 'Keine' }] },
    { key: 'consoleAt', label: 'Konsole Position', type: 'number', unit: 'cm', min: -1.7, max: 1.7, step: 0.01, default: 0.1, group: 'Technik', hint: 'Linke Kante der Konsole ab Brettmitte; Spiele, Controller und Headset folgen rechts daneben (ca. 1 m)' },
    { key: 'accessories', label: 'Controller, Headset, Spiele', type: 'boolean', default: true, group: 'Technik' },
    { key: 'ledStrip', label: 'LED-Streifen unter dem Brett', type: 'boolean', default: true, group: 'Technik' },
    { key: 'gallery', label: 'Gerahmte Bilder darunter', type: 'boolean', default: true, group: 'Bilder' },
    { key: 'galleryFrom', label: 'Bilder ab Höhe', type: 'number', unit: 'cm', min: 0.3, max: 2.2, step: 0.01, default: 0.9, group: 'Bilder', hint: 'Über der Rückenlehne der Couch' },
    { key: 'gallerySeed', label: 'Anordnung', type: 'number', unit: '', min: 1, max: 99, step: 1, default: 4, group: 'Bilder' },
  ],
  build(p, b) {
    const L = num(p, 'length'), D = num(p, 'depth'), top = num(p, 'height'), t = num(p, 'thickness');
    const hl = L / 2, hd = D / 2;
    const mat = str(p, 'material', 'oak');
    b.collider([-hl, top - t, -hd], [hl, top, hd], 'Brett');
    b.box([-hl, top - t, -hd], [hl, top, hd], mat, { collide: false, grain: 'x', radius: 0.003 });
    // Schwerlastkonsolen (Winkel, schwarz)
    const n = Math.max(2, Math.round(L / 0.6) + 1);
    for (let i = 0; i < n; i++) {
      const x = -hl + 0.08 + ((L - 0.16) * i) / (n - 1);
      b.box([x - 0.015, top - t - 0.006, -hd], [x + 0.015, top - t, hd - 0.04], 'blackMetal', { collide: false });
      b.box([x - 0.015, top - t - D * 0.75, -hd], [x + 0.015, top - t, -hd + 0.006], 'blackMetal', { collide: false });
      b.beam([x, top - t - D * 0.7, -hd + 0.01], [x, top - t - 0.01, -hd + D * 0.7], 0.012, 0.03, 'blackMetal', { collide: false });
    }
    if (!b.three) return;
    const y = top;
    // Konsole & Zubehör
    if (str(p, 'console', 'ps5') === 'ps5') {
      // Konsole und Zubehör bleiben auf dem Brett, auch wenn es kürzer wird
      const L = num(p, 'length'), need = bool(p, 'accessories') ? 1.0 : 0.25;
      const cx = Math.max(-L / 2 + 0.005, Math.min(num(p, 'consoleAt'), L / 2 - need));
      ps5(b, cx, y, 0);
      // Kabelbündel nach hinten
      b.beam([cx + 0.05, y + 0.04, -0.11], [cx + 0.05, y + 0.005, -hd + 0.01], 0.012, 0.012, 'cableBlack', { collide: false });
      if (bool(p, 'accessories')) {
        controller(b, cx + 0.65, y, 0.05, 'whiteLacquer');
        controller(b, cx + 0.65, y, -0.1, 'spray_black');
        // Headset auf Ständer
        const hx = cx + 0.9;
        b.cylinder([hx, y + 0.006, -0.05], 0.06, 0.012, 'blackMetal', { collide: false });
        b.cylinder([hx, y + 0.13, -0.05], 0.008, 0.24, 'blackMetal', { collide: false });
        b.beam([hx - 0.085, y + 0.2, -0.05], [hx, y + 0.275, -0.05], 0.03, 0.03, 'blackLacquer', { collide: false });
        b.beam([hx, y + 0.275, -0.05], [hx + 0.085, y + 0.2, -0.05], 0.03, 0.03, 'blackLacquer', { collide: false });
        for (const sx of [-1, 1]) b.box([hx + sx * 0.09 - 0.025, y + 0.12, -0.1], [hx + sx * 0.09 + 0.025, y + 0.21, 0], 'fabric_charcoal', { collide: false, radius: 0.02, segments: 3 });
        // Spielehüllen gestapelt + Ladestation
        const R = rng(23);
        let yy = y;
        for (let k = 0; k < 6; k++) {
          const th = 0.014;
          b.box([cx + 0.38, yy, -0.12], [cx + 0.515, yy + th, 0.05], k % 2 ? 'book_b' : 'blackLacquer', { collide: false });
          yy += th + (R() < 0.2 ? 0.002 : 0);
        }
        b.box([cx + 0.6, y, 0.12], [cx + 0.7, y + 0.03, 0.18], 'blackLacquer', { collide: false, radius: 0.006 });
      }
    }
    // LED-Streifen unter der Vorderkante
    if (bool(p, 'ledStrip')) b.box([-hl + 0.05, top - t - 0.01, hd - 0.05], [hl - 0.05, top - t, hd - 0.035], 'ledDiffuser', { collide: false, glow: 'shelfLed', cast: false });
    // Bilderwand darunter
    if (bool(p, 'gallery')) {
      const R = rng(num(p, 'gallerySeed', 4) * 13 + 7);
      const y0 = num(p, 'galleryFrom'), y1 = top - t - 0.12;
      const z0 = -hd + 0.003;
      const sizes: [number, number][] = [[0.3, 0.4], [0.4, 0.5], [0.5, 0.7], [0.21, 0.3], [0.3, 0.3], [0.4, 0.3], [0.5, 0.4]];
      const frames = ['blackMetal', 'oak', 'whiteLacquer', 'blackMetal', 'brass'];
      let x = -hl + 0.06;
      while (x < hl - 0.2) {
        // ein oder zwei Bilder übereinander pro Spalte
        const col: [number, number][] = [];
        let used = 0;
        for (let k = 0; k < 2; k++) {
          const s = sizes[Math.floor(R() * sizes.length)];
          const w = s[R() < 0.5 ? 0 : 1], h = w === s[0] ? s[1] : s[0];
          if (used + h + 0.06 > y1 - y0) break;
          col.push([w, h]);
          used += h + 0.06;
        }
        if (!col.length) break;
        const cw = Math.max(...col.map((c) => c[0]));
        if (x + cw > hl - 0.04) break;
        let yy = y0 + (y1 - y0 - used + 0.06) * (0.3 + R() * 0.4);
        for (const [w, h] of col) {
          const fx = x + (cw - w) / 2 + (R() - 0.5) * 0.03;
          const fm = frames[Math.floor(R() * frames.length)];
          const fr = 0.022;
          b.box([fx, yy, z0], [fx + w, yy + h, z0 + 0.02], fm, { collide: false });
          b.box([fx + fr, yy + fr, z0 + 0.02], [fx + w - fr, yy + h - fr, z0 + 0.021], 'linen_white', { collide: false });
          b.box([fx + fr + w * 0.08, yy + fr + h * 0.08, z0 + 0.021], [fx + w - fr - w * 0.08, yy + h - fr - h * 0.08, z0 + 0.022], PICS[Math.floor(R() * PICS.length)], { collide: false });
          yy += h + 0.06;
        }
        x += cw + 0.06 + R() * 0.05;
      }
    }
    void ([] as V3[]);
  },
  lights(p) {
    if (!bool(p, 'ledStrip')) return [];
    const L = num(p, 'length'), D = num(p, 'depth'), top = num(p, 'height'), t = num(p, 'thickness');
    return [-L / 3, 0, L / 3].map((x, i) => ({ pos: [x, top - t - 0.06, D / 2 - 0.1] as V3, color: 0xffb36b, intensity: 0.7, distance: 2.2, group: 'accent' as const, glow: 'shelfLed', lock: true, anim: { pattern: 'steady' as const, speed: 1, phase: i / 3 } }));
  },
};
