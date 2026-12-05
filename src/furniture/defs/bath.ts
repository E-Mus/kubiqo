import type { PartBuilder } from '../builder';
import { num, storageLiters, str, type FurnitureDef } from '../types';
import { frontAccess, frontClearance } from './kitchen';
import { dimension, finish } from './universal';

const atWall = { zone: 'wall', backToWall: true } as const;

function ceramicRim(b: PartBuilder, w: number, d: number, top: number, base: number, rim: number) {
  for (const x of [-w, w - rim]) b.box([x, base, -d], [x + rim, top, d], 'ceramic', { radius: 0.008, collide: false });
  for (const z of [-d, d - rim]) b.box([-w + rim, base, z], [w - rim, top, z + rim], 'ceramic', { radius: 0.008, collide: false });
}

function faucet(b: PartBuilder, y: number, z: number) {
  b.cylinder([0, y + 0.045, z], 0.015, 0.09, 'chrome', { collide: false });
  b.cylinder([0, y + 0.089, z + 0.036], 0.011, 0.072, 'chrome', { axis: 'z', collide: false });
  b.cylinder([0, y + 0.076, z + 0.069], 0.011, 0.025, 'chrome', { collide: false });
}

export const toilet: FurnitureDef = {
  type: 'toilet', label: 'WC', defaultName: 'WC', category: 'Bad',
  description: 'Kompaktes Stand-WC mit Spülkasten.', placement: atWall,
  params: [dimension('width', 'Breite', 0.39, 0.34, 0.55), dimension('depth', 'Tiefe', 0.67, 0.49, 0.83),
    dimension('height', 'Höhe mit Spülkasten', 0.79, 0.58, 1.05), dimension('seatHeight', 'Sitzhöhe', 0.43, 0.35, 0.53)],
  build(p, b) {
    const w = num(p, 'width') / 2, d = num(p, 'depth') / 2, h = num(p, 'height');
    const seat = num(p, 'seatHeight');
    b.box([-w, seat - 0.06, -d], [w, h, -d * 0.38], 'ceramic', { tag: 'Spülkasten', radius: 0.035 });
    b.cylinder([0, h + 0.002, -d * 0.66], 0.022, 0.005, 'chrome', { collide: false });
    b.box([-w * 0.57, 0, -d * 0.53], [w * 0.57, seat - 0.10, d * 0.47], 'ceramic', { tag: 'WC-Fuß', radius: 0.04 });
    b.box([-w, seat - 0.16, -d * 0.52], [w, seat, d], 'ceramic', { tag: 'WC-Becken', radius: 0.07 });
    b.box([-w * 0.69, seat + 0.001, -d * 0.2], [w * 0.69, seat + 0.006, d * 0.75], 'shadowGap', { collide: false, radius: 0.055 });
  },
  accessPoints(p) { return frontAccess(p, 'Zugang zum WC', 0.48); },
};

export const vanity: FurnitureDef = {
  type: 'vanity', label: 'Waschtisch', defaultName: 'Waschtisch', category: 'Bad',
  description: 'Waschtischunterschrank mit Keramikbecken, Armatur und zwei Auszügen.', placement: atWall,
  params: [dimension('width', 'Breite', 0.8, 0.45, 1.5), dimension('depth', 'Tiefe', 0.48, 0.33, 0.7),
    dimension('height', 'Oberkante Waschtisch', 0.86, 0.7, 1.05), finish('whiteLacquer')],
  build(p, b) {
    const w = num(p, 'width') / 2, d = num(p, 'depth') / 2, h = num(p, 'height');
    const mat = str(p, 'material');
    b.box([-w, 0.075, -d], [w, h - 0.12, d], mat, { tag: 'Unterschrank', radius: 0.007 });
    for (const y of [0.075 + (h - 0.20) * 0.5, h - 0.12]) {
      b.box([-w + 0.003, y - 0.022, d - 0.005], [w - 0.003, y - 0.003, d + 0.008], 'shadowGap', { collide: false });
      b.box([-0.065, y - 0.043, d], [0.065, y - 0.035, d + 0.019], 'chrome', { collide: false });
    }
    b.box([-w, h - 0.12, -d], [w, h - 0.095, d], 'ceramic', { tag: 'Waschbecken', radius: 0.01 });
    b.box([-w, h - 0.095, -d], [w, h, -d + 0.11], 'ceramic', { tag: 'Armaturenbank' });
    ceramicRim(b, w, d, h, h - 0.095, 0.045);
    b.cylinder([0, h - 0.092, 0.025], 0.022, 0.005, 'chrome', { collide: false });
    faucet(b, h, -d + 0.055);
  },
  storage(p) {
    return { kind: 'drawer', liters: storageLiters(num(p, 'width') - 0.06, num(p, 'depth') - 0.07, num(p, 'height') - 0.30) * 0.82 };
  },
  clearZones(p) { return frontClearance(p, 'Waschtischauszug', num(p, 'depth') * 0.83, 0.075, num(p, 'height') - 0.12); },
  accessPoints(p) { return frontAccess(p, 'Zugang zum Waschtisch', 0.45); },
};

export const shower: FurnitureDef = {
  type: 'shower', label: 'Dusche', defaultName: 'Dusche', category: 'Bad',
  description: 'Duschwanne mit Glasabtrennung und offenem Einstieg zum Raum.', placement: { zone: 'corner', backToWall: true },
  params: [dimension('width', 'Breite', 0.9, 0.75, 1.6), dimension('depth', 'Tiefe', 0.9, 0.68, 1.45),
    dimension('height', 'Höhe Glasabtrennung', 2, 1.75, 2.25)],
  build(p, b) {
    const w = num(p, 'width') / 2, d = num(p, 'depth') / 2, h = num(p, 'height');
    const tray = 0.035;
    b.box([-w, 0, -d], [w, tray, d], 'ceramic', { tag: 'Duschwanne', radius: 0.01 });
    b.cylinder([w * 0.35, tray + 0.002, -d * 0.44], 0.034, 0.004, 'chrome', { collide: false });
    b.box([w - 0.009, tray, -d], [w, h, d], 'glass', { tag: 'Seitliche Glaswand' });
    b.box([w * 0.34, tray, d - 0.009], [w, h, d], 'glass', { tag: 'Glasfront' });
    b.box([w - 0.012, tray, d - 0.013], [w + 0.002, h, d + 0.002], 'chrome', { collide: false });
    b.box([-0.009, 0.7, -d], [0.009, h - 0.085, -d + 0.022], 'chrome', { collide: false });
    b.cylinder([0, h - 0.15, -d + 0.17], 0.068, 0.022, 'chrome', { collide: false });
  },
  accessPoints(p) { return [{ label: 'Einstieg zur Dusche', pos: [-num(p, 'width') * 0.16, num(p, 'depth') / 2 + 0.36], need: 0.52 }]; },
};

export const bathtub: FurnitureDef = {
  type: 'bathtub', label: 'Badewanne', defaultName: 'Badewanne', category: 'Bad',
  description: 'Längs an der Wand installierte Badewanne mit Armatur.', placement: atWall,
  params: [dimension('width', 'Länge', 1.7, 1.1, 2.1), dimension('depth', 'Tiefe', 0.75, 0.64, 1.07),
    dimension('height', 'Höhe', 0.54, 0.42, 0.75)],
  build(p, b) {
    const w = num(p, 'width') / 2, d = num(p, 'depth') / 2, h = num(p, 'height');
    b.collider([-w, 0, -d], [w, h, d], 'Badewanne');
    b.box([-w, 0.03, -d], [w, 0.14, d], 'ceramic', { collide: false, radius: 0.008 });
    ceramicRim(b, w, d, h, 0.14, 0.075);
    b.cylinder([w - 0.20, 0.143, 0], 0.027, 0.006, 'chrome', { collide: false });
    b.sub([w - 0.05, h, 0], -Math.PI / 2, (part) => faucet(part, 0, 0), 'none');
  },
  accessPoints(p) { return frontAccess(p, 'Zugang zur Badewanne', 0.44); },
};
