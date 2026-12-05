import type { Params } from '../../core/types';
import { num, str, type FurnitureDef, type ParamDef } from '../types';
import { frontAccess } from './kitchen';
import { bookshelf } from './storage';
import { bed, cabinet, dimension, finish, writingDesk } from './universal';

const withoutBodySize = (params: ParamDef[]) => params.filter(({ key }) => !['width', 'depth', 'height'].includes(key));

export const ceilingLight: FurnitureDef = {
  type: 'ceilingLight', label: 'Deckenleuchte', defaultName: 'Deckenleuchte', category: 'Deko',
  description: 'Flache Leuchte mit Diffusor, automatisch unter der Decke montiert.',
  params: [
    dimension('diameter', 'Durchmesser', 0.39, 0.16, 0.74), dimension('height', 'Bauhöhe', 0.075, 0.035, 0.22),
    finish('whiteLacquer'),
    { key: 'light', label: 'Lichtfarbe', type: 'select', default: 'warm', group: 'Licht', options: [
      { value: 'warm', label: 'Warmweiß' }, { value: 'neutral', label: 'Neutralweiß' },
    ] },
  ],
  resolveY(p, ctx) { return ctx.ceiling - num(p, 'height'); },
  build(p, b) {
    const r = num(p, 'diameter') / 2, h = num(p, 'height');
    b.cylinder([0, h * 0.76, 0], r, h * 0.48, str(p, 'material'), { tag: 'Leuchtengehäuse', seg: 32 });
    b.cylinder([0, h * 0.28, 0], r * 0.95, h * 0.56, 'lampShade', { tag: 'Diffusor', seg: 32 });
  },
  lights(p) {
    return [{ pos: [0, -0.035, 0], color: str(p, 'light') === 'neutral' ? 0xfff1de : 0xffd49f,
      intensity: 30, distance: 7, group: 'lamp' }];
  },
};

function nightstandCabinet(p: Params): Params {
  return { ...p, front: 'drawers', autoSections: false, sections: num(p, 'drawers') };
}

export const nightstand: FurnitureDef = {
  type: 'nightstand', label: 'Nachttisch', defaultName: 'Nachttisch', category: 'Schlafen',
  description: 'Kompakter Nachttisch mit einer oder zwei Schubladen.',
  placement: { zone: 'wall', backToWall: true, priority: 40 },
  params: [
    dimension('width', 'Breite', 0.45, 0.28, 0.68), dimension('depth', 'Tiefe', 0.4, 0.27, 0.55),
    dimension('height', 'Höhe', 0.52, 0.33, 0.74), finish(),
    { key: 'drawers', label: 'Schubladen', type: 'number', unit: '', min: 1, max: 2, step: 1, default: 2, group: 'Ausführung' },
  ],
  build(p, b, ctx) { cabinet.build(nightstandCabinet(p), b, ctx); },
  storage(p) { return cabinet.storage!(nightstandCabinet(p)); },
  clearZones(p) { return cabinet.clearZones!(nightstandCabinet(p)); },
  accessPoints(p) { return frontAccess(p, 'Zugang zum Nachttisch', 0.33); },
};

export const childBed: FurnitureDef = {
  ...bed,
  type: 'childBed', label: 'Kinderbett', defaultName: 'Kinderbett', category: 'Kinderzimmer',
  description: 'Niedriges Kinderbett mit verstellbarer Länge, Kopfteil und Bettwäsche.',
  placement: { zone: 'wall', backToWall: true, avoid: ['window', 'doorSwing', 'radiator'], priority: 95 },
  params: [
    dimension('width', 'Außenbreite', 0.8, 0.65, 1.15), dimension('depth', 'Außenlänge', 1.6, 1.3, 2.15),
    dimension('height', 'Liegehöhe', 0.35, 0.26, 0.54), ...withoutBodySize(bed.params),
  ],
  variants: [
    { group: 'Außenmaß', label: '70 × 140 cm', params: { width: 0.7, depth: 1.4, headHeight: 0.63 } },
    { group: 'Außenmaß', label: '80 × 160 cm', params: { width: 0.8, depth: 1.6, headHeight: 0.68 } },
    { group: 'Außenmaß', label: '90 × 200 cm', params: { width: 0.9, depth: 2.0, headHeight: 0.75 } },
  ],
};

export const childDesk: FurnitureDef = {
  ...writingDesk,
  type: 'childDesk', label: 'Kinderschreibtisch', defaultName: 'Kinderschreibtisch', category: 'Kinderzimmer',
  description: 'Kompakter Schreibtisch mit einstellbarer Arbeitsplattenhöhe.',
  placement: { zone: 'wall', backToWall: true, prefer: ['nearWindow', 'sideToWindow'], frontClearance: 0.75, priority: 62 },
  params: [
    dimension('width', 'Breite', 0.95, 0.65, 1.4), dimension('depth', 'Tiefe', 0.55, 0.38, 0.78),
    dimension('height', 'Höhe', 0.60, 0.42, 0.78), ...withoutBodySize(writingDesk.params),
  ],
  variants: [
    { group: 'Arbeitshöhe', label: '55 cm', params: { height: 0.55 } },
    { group: 'Arbeitshöhe', label: '64 cm', params: { height: 0.64 } },
    { group: 'Arbeitshöhe', label: '72 cm', params: { height: 0.72 } },
  ],
};

export const toyShelf: FurnitureDef = {
  ...bookshelf,
  type: 'toyShelf', label: 'Spielzeugregal', defaultName: 'Spielzeugregal', category: 'Kinderzimmer',
  description: 'Niedriges Spielzeugregal mit offenen Fächern und Boxen.',
  params: [
    dimension('width', 'Breite', 1.2, 0.6, 2.0), dimension('depth', 'Tiefe', 0.34, 0.24, 0.52),
    dimension('height', 'Höhe', 0.76, 0.36, 1.24),
    ...withoutBodySize(bookshelf.params).map((param): ParamDef =>
      param.type === 'select' && param.key === 'fill' ? { ...param, default: 'boxes' } : param),
  ],
  variants: undefined,
};
