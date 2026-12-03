/**
 * Kleinere Einrichtung für Wand und Ablagen: Spiegel, Wandregal (z. B. für Sprühdosen), Plattenspieler.
 * Spiegel und Wandregal bringen ihre Montagehöhe als Parameter mit, der Plattenspieler steht
 * über „Höhe über Boden“ auf einem anderen Möbel.
 */
import type { FurnitureDef } from '../types';
import { num, str } from '../types';
import { fillCompartment, FILL_OPTIONS, rng, type FillKind } from '../fill';

const FRAMES = [
  { value: 'none', label: 'Ohne Rahmen' },
  { value: 'oak', label: 'Eiche' },
  { value: 'blackMetal', label: 'Schwarz' },
  { value: 'brass', label: 'Messing' },
];

export const mirror: FurnitureDef = {
  type: 'mirror',
  label: 'Spiegel',
  category: 'Deko',
  description: 'Wandspiegel mit optionalem Rahmen. Die Unterkante legt die Hängehöhe fest.',
  defaultName: 'Spiegel',
  wallGap: 0,
  params: [
    { key: 'width', label: 'Breite', type: 'number', unit: 'cm', min: 0.2, max: 2.0, step: 0.01, default: 0.74, group: 'Maße' },
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 0.2, max: 2.2, step: 0.01, default: 0.74, group: 'Maße' },
    { key: 'depth', label: 'Stärke', type: 'number', unit: 'cm', min: 0.005, max: 0.08, step: 0.005, default: 0.02, group: 'Maße' },
    { key: 'bottom', label: 'Unterkante', type: 'number', unit: 'cm', min: 0, max: 2.4, step: 0.01, default: 1.1, group: 'Montage', hint: '0 = am Boden angelehnt' },
    { key: 'frame', label: 'Rahmen', type: 'select', default: 'none', group: 'Material', options: FRAMES },
  ],
  variants: [
    { group: 'Montage', label: 'Augenhöhe', params: { bottom: 1.1 } },
    { group: 'Montage', label: 'Ganzkörper', params: { width: 0.6, height: 1.6, bottom: 0.3 } },
  ],
  build(p, b) {
    const hw = num(p, 'width') / 2, h = num(p, 'height'), d = num(p, 'depth'), y0 = num(p, 'bottom');
    const frame = str(p, 'frame', 'none');
    const hd = d / 2;
    b.collider([-hw, y0, -hd], [hw, y0 + h, hd], 'Spiegel');
    if (frame === 'none') {
      b.box([-hw, y0, -hd], [hw, y0 + h, hd - 0.004], 'blackPlastic', { collide: false });
      b.box([-hw + 0.002, y0 + 0.002, hd - 0.004], [hw - 0.002, y0 + h - 0.002, hd], 'mirror', { collide: false });
      return;
    }
    const f = Math.min(0.04, hw / 3, h / 6);
    for (const [a, e] of [
      [[-hw, y0, -hd], [hw, y0 + f, hd]], [[-hw, y0 + h - f, -hd], [hw, y0 + h, hd]],
      [[-hw, y0 + f, -hd], [-hw + f, y0 + h - f, hd]], [[hw - f, y0 + f, -hd], [hw, y0 + h - f, hd]],
    ] as [[number, number, number], [number, number, number]][]) b.box(a, e, frame, { collide: false });
    b.box([-hw + f, y0 + f, -hd], [hw - f, y0 + h - f, hd - 0.006], 'mirror', { collide: false });
  },
};

export const wallShelf: FurnitureDef = {
  type: 'wallShelf',
  label: 'Wandregal',
  category: 'Stauraum',
  description: 'Schmales Wandregal mit Boden, Deckel und Vorderkante, z. B. für Sprühdosen. Die Dosen werden mit der Länge mehr.',
  defaultName: 'Wandregal',
  wallGap: 0,
  params: [
    { key: 'width', label: 'Länge', type: 'number', unit: 'cm', min: 0.3, max: 3.0, step: 0.01, default: 1.0, group: 'Maße' },
    { key: 'height', label: 'Höhe', type: 'number', unit: 'cm', min: 0.08, max: 0.5, step: 0.01, default: 0.2, group: 'Maße' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.06, max: 0.4, step: 0.01, default: 0.1, group: 'Maße' },
    { key: 'bottom', label: 'Unterkante', type: 'number', unit: 'cm', min: 0, max: 2.6, step: 0.01, default: 1.4, group: 'Montage' },
    { key: 'fill', label: 'Inhalt', type: 'select', default: 'cans', group: 'Inhalt', options: FILL_OPTIONS },
    { key: 'material', label: 'Material', type: 'select', default: 'pine', group: 'Material', options: [
      { value: 'pine', label: 'Kiefer' }, { value: 'oak', label: 'Eiche' }, { value: 'whiteLacquer', label: 'Weiß' }, { value: 'blackLacquer', label: 'Schwarz' },
    ] },
  ],
  variants: [
    { group: 'Inhalt', label: 'Sprühdosen', params: { fill: 'cans' } },
    { group: 'Inhalt', label: 'Bücher', params: { fill: 'books', depth: 0.22, height: 0.3 } },
    { group: 'Inhalt', label: 'Leer', params: { fill: 'none' } },
  ],
  build(p, b) {
    const hw = num(p, 'width') / 2, h = num(p, 'height'), d = num(p, 'depth'), y0 = num(p, 'bottom');
    const mat = str(p, 'material', 'pine'), t = 0.012;
    const hd = d / 2;
    b.collider([-hw, y0, -hd], [hw, y0 + h, hd], 'Wandregal');
    b.box([-hw, y0, -hd], [hw, y0 + t, hd], mat, { collide: false, grain: 'x' });
    b.box([-hw, y0 + h - t, -hd], [hw, y0 + h, hd], mat, { collide: false, grain: 'x' });
    b.box([-hw, y0 + t, -hd], [-hw + t, y0 + h - t, hd], mat, { collide: false });
    b.box([hw - t, y0 + t, -hd], [hw, y0 + h - t, hd], mat, { collide: false });
    b.box([-hw + t, y0 + t, hd - t], [hw - t, y0 + t + 0.02, hd], mat, { collide: false, grain: 'x' });
    fillCompartment(b, str(p, 'fill', 'cans') as FillKind, -hw + t, hw - t, y0 + t, h - 2 * t, hd - t, d - t, rng(Math.round(hw * 1000)));
  },
};

export const turntable: FurnitureDef = {
  type: 'turntable',
  label: 'Plattenspieler',
  category: 'Wohnen',
  description: 'Plattenspieler mit Haube. Zum Aufstellen auf ein Regal die Höhe über Boden auf dessen Oberkante setzen.',
  defaultName: 'Plattenspieler',
  wallGap: 0.03,
  params: [
    { key: 'width', label: 'Breite', type: 'number', unit: 'cm', min: 0.35, max: 0.6, step: 0.01, default: 0.44, group: 'Maße' },
    { key: 'height', label: 'Höhe mit Haube', type: 'number', unit: 'cm', min: 0.08, max: 0.4, step: 0.01, default: 0.24, group: 'Maße' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.3, max: 0.5, step: 0.01, default: 0.36, group: 'Maße' },
    { key: 'material', label: 'Zarge', type: 'select', default: 'walnut', group: 'Material', options: [
      { value: 'walnut', label: 'Nussbaum' }, { value: 'blackLacquer', label: 'Schwarz' }, { value: 'whiteLacquer', label: 'Weiß' }, { value: 'oak', label: 'Eiche' },
    ] },
  ],
  build(p, b) {
    const hw = num(p, 'width') / 2, h = num(p, 'height'), hd = num(p, 'depth') / 2;
    const plinth = Math.min(0.1, h * 0.45);
    b.collider([-hw, 0, -hd], [hw, h, hd], 'Plattenspieler');
    for (const x of [-hw + 0.04, hw - 0.04]) for (const z of [-hd + 0.04, hd - 0.04]) {
      b.cylinder([x, 0.008, z], 0.022, 0.016, 'rubberBlack', { collide: false, seg: 12 });
    }
    b.box([-hw, 0.016, -hd], [hw, plinth, hd], str(p, 'material', 'walnut'), { collide: false, grain: 'x', radius: 0.004 });
    const r = Math.min(0.15, hw - 0.07, hd - 0.03), cx = -hw + r + 0.035;
    b.cylinder([cx, plinth + 0.012, 0], r, 0.024, 'greyMetal', { collide: false, seg: 36 });
    b.cylinder([cx, plinth + 0.026, 0], r - 0.002, 0.003, 'blackPlastic', { collide: false, seg: 36 });
    b.cylinder([cx, plinth + 0.028, 0], 0.045, 0.002, 'spray_red', { collide: false, seg: 20 });
    const ax = hw - 0.05;
    b.cylinder([ax, plinth + 0.03, -hd + 0.09], 0.018, 0.06, 'chrome', { collide: false, seg: 14 });
    b.box([cx + r * 0.25, plinth + 0.05, -hd + 0.085], [ax, plinth + 0.058, -hd + 0.095], 'chrome', { collide: false });
    if (h > plinth + 0.06) b.box([-hw + 0.003, plinth, -hd + 0.003], [hw - 0.003, h, hd - 0.003], 'glass', { collide: false, cast: false });
  },
};
