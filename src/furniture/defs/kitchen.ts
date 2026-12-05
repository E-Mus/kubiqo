import type { Params, V2 } from '../../core/types';
import { autoCount } from '../fill';
import { num, str, type FurnitureDef, type ParamDef } from '../types';
import { dimension, finish, kitchenUnit } from './universal';

const atWall = { zone: 'wall' } as const;

export function frontAccess(p: Params, label: string, clearance: number) {
  return [{ label, pos: [0, num(p, 'depth') / 2 + clearance] as V2 }];
}

export function frontClearance(p: Params, label: string, gap: number, yMin = 0.06, yMax = num(p, 'height')) {
  const w = num(p, 'width') / 2, d = num(p, 'depth') / 2;
  const polygon: V2[] = [[-w, d], [w, d], [w, d + gap], [-w, d + gap]];
  return [{ label, polygon, yMin, yMax }];
}

function moduleParams(width: number): ParamDef[] {
  return kitchenUnit.params.flatMap((param) => {
    if (param.key === 'fixture') return [];
    if (param.key === 'width' && param.type === 'number') return [{ ...param, default: width }];
    return [param];
  });
}

export const kitchenBaseCabinet: FurnitureDef = {
  ...kitchenUnit,
  type: 'kitchenBaseCabinet',
  label: 'Küchenunterschrank',
  defaultName: 'Küchenunterschrank',
  description: 'Unterschrank mit Arbeitsplatte und Türen. Die Anzahl der Türen folgt der Schrankbreite.',
  placement: atWall,
  params: moduleParams(0.6),
  variants: [
    { group: 'Modulbreite', label: '60 cm', params: { width: 0.6 } },
    { group: 'Modulbreite', label: '80 cm', params: { width: 0.8 } },
    { group: 'Modulbreite', label: '120 cm', params: { width: 1.2 } },
  ],
  build(p, b, ctx) { kitchenUnit.build({ ...p, fixture: 'plain' }, b, ctx); },
};

export const kitchenSink: FurnitureDef = {
  ...kitchenUnit,
  type: 'kitchenSink',
  label: 'Küchenspüle',
  defaultName: 'Küchenspüle',
  description: 'Einbauspüle mit Edelstahlbecken und Armatur auf einem Unterschrank.',
  placement: atWall,
  params: moduleParams(0.8),
  variants: [
    { group: 'Modulbreite', label: '60 cm', params: { width: 0.6 } },
    { group: 'Modulbreite', label: '80 cm', params: { width: 0.8 } },
  ],
  build(p, b, ctx) { kitchenUnit.build({ ...p, fixture: 'sink' }, b, ctx); },
};

export const kitchenWallCabinet: FurnitureDef = {
  type: 'kitchenWallCabinet', label: 'Küchenoberschrank', defaultName: 'Küchenoberschrank', category: 'Küche',
  description: 'Hängeschrank mit einstellbarer Montagehöhe. Größere Breiten ergänzen weitere Türen.',
  placement: atWall,
  params: [
    dimension('width', 'Breite', 0.6, 0.3, 1.8), dimension('depth', 'Tiefe', 0.35, 0.25, 0.6),
    dimension('height', 'Korpushöhe', 0.72, 0.3, 1.2), dimension('mountHeight', 'Unterkante über Boden', 1.45, 0.8, 2.4), finish('whiteLacquer'),
  ],
  resolveY(p) { return num(p, 'mountHeight'); },
  build(p, b) {
    const w = num(p, 'width') / 2, d = num(p, 'depth') / 2, h = num(p, 'height');
    const mat = str(p, 'material');
    b.box([-w, 0, -d], [w, h, d - 0.022], mat, { tag: 'Korpus' });
    const doors = autoCount(w * 2, 0.45, 1, 5);
    const doorWidth = w * 2 / doors;
    for (let i = 0; i < doors; i++) {
      const x = -w + i * doorWidth;
      b.box([x + 0.002, 0.004, d - 0.022], [x + doorWidth - 0.002, h - 0.004, d], mat, { tag: 'Tür' });
      const handleX = x + doorWidth - 0.038;
      b.box([handleX - 0.005, 0.04, d], [handleX + 0.005, 0.122, d + 0.018], 'blackMetal', { collide: false });
    }
  },
  clearZones(p) { return frontClearance(p, 'Oberschranktür', num(p, 'width') / autoCount(num(p, 'width'), 0.45, 1, 5), 0.01); },
};

export const stove: FurnitureDef = {
  type: 'stove', label: 'Herd mit Backofen', defaultName: 'Herd', category: 'Küche',
  description: 'Standherd mit vier Kochzonen, Backofentür und Bedienleiste.',
  placement: atWall,
  params: [dimension('width', 'Breite', 0.6, 0.45, 0.95), dimension('depth', 'Tiefe', 0.6, 0.45, 0.85), dimension('height', 'Höhe', 0.9, 0.75, 1.1)],
  build(p, b) {
    const w = num(p, 'width') / 2, d = num(p, 'depth') / 2, h = num(p, 'height');
    b.box([-w, 0, -d], [w, h - 0.016, d - 0.024], 'greyMetal', { tag: 'Herdkorpus' });
    b.box([-w, h - 0.016, -d], [w, h, d], 'blackPlastic', { tag: 'Kochfeld' });
    for (const x of [-w * 0.52, w * 0.52]) for (const z of [-d * 0.53, d * 0.53]) {
      b.cylinder([x, h + 0.0015, z], Math.min(w, d) * (x * z > 0 ? 0.41 : 0.31), 0.003, 'greyMetal', { collide: false });
    }
    b.box([-w + 0.008, h - 0.105, d - 0.024], [w - 0.008, h - 0.018, d], 'greyMetal', { tag: 'Bedienfeld' });
    for (const x of [-0.62, -0.31, 0, 0.31, 0.62]) {
      b.cylinder([x * w, h - 0.059, d + 0.006], 0.015, 0.012, 'blackMetal', { axis: 'z', collide: false, seg: 12 });
    }
    b.box([-w + 0.008, 0.09, d - 0.024], [w - 0.008, h - 0.111, d], 'blackLacquer', { tag: 'Backofentür' });
    b.box([-w + 0.052, 0.17, d], [w - 0.052, h - 0.235, d + 0.004], 'glass', { collide: false });
    b.box([-w + 0.048, h - 0.164, d], [w - 0.048, h - 0.143, d + 0.035], 'chrome', { tag: 'Backofengriff' });
  },
  clearZones(p) { return frontClearance(p, 'Geöffnete Backofentür', 0.5, 0.08, 0.15); },
  accessPoints(p) { return frontAccess(p, 'Zugang zum Herd', 0.46); },
};

export const refrigerator: FurnitureDef = {
  type: 'refrigerator', label: 'Kühlschrank', defaultName: 'Kühlschrank', category: 'Küche',
  description: 'Freistehender Kühlschrank mit optionalem Gefrierteil und verstellbaren Außenmaßen.',
  wallGap: 0.04, placement: atWall,
  params: [
    dimension('width', 'Breite', 0.6, 0.45, 0.95), dimension('depth', 'Tiefe', 0.67, 0.48, 0.9), dimension('height', 'Höhe', 1.85, 0.75, 2.15),
    { key: 'freezer', label: 'Gefrierteil', type: 'boolean', default: true, group: 'Ausführung' },
    { key: 'material', label: 'Oberfläche', type: 'select', default: 'whiteLacquer', options: [
      { value: 'whiteLacquer', label: 'Weiß' }, { value: 'greyMetal', label: 'Edelstahl' }, { value: 'blackLacquer', label: 'Schwarz' },
    ] },
  ],
  variants: [
    { group: 'Größe', label: 'Unterbau · 85 cm', params: { height: 0.85, freezer: false } },
    { group: 'Größe', label: 'Kühl-Gefrier-Kombi · 185 cm', params: { height: 1.85, freezer: true } },
  ],
  build(p, b) {
    const w = num(p, 'width') / 2, d = num(p, 'depth') / 2, h = num(p, 'height');
    const freezer = p.freezer === true;
    const front = str(p, 'material');
    b.box([-w, 0.018, -d], [w, h, d - 0.055], front, { tag: 'Kühlkorpus', radius: 0.012, segments: 2 });
    const sections = freezer ? [[0.025, h * 0.36 - 0.006], [h * 0.36, h - 0.006]] : [[0.025, h - 0.006]];
    for (const [bottom, top] of sections) {
      b.box([-w + 0.003, bottom, d - 0.058], [w - 0.003, top, d], front, { tag: 'Kühlschranktür', radius: 0.014, segments: 2 });
      const y = bottom + (top - bottom) * (freezer && bottom < 0.03 ? 0.77 : 0.35);
      b.box([w - 0.074, y - 0.074, d], [w - 0.058, y + 0.074, d + 0.027], 'blackMetal', { tag: 'Türgriff' });
    }
  },
  clearZones(p) { return frontClearance(p, 'Kühlschranktür', num(p, 'width')); },
  accessPoints(p) { return frontAccess(p, 'Zugang zum Kühlschrank', 0.52); },
};
