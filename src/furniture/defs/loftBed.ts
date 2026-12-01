import * as THREE from 'three';
import type { Params, V3 } from '../../core/types';
import type { PartBuilder } from '../builder';
import type { FurnitureDef, LightPattern, LightSpec } from '../types';
import { bool, num, str } from '../types';
import { CURTAIN_FABRICS, curtainRun } from './curtain';
import { barrierPanel } from './barrier';
import { decoRow } from './deco';

export function parseLevels(s: string): number[] {
  return s
    .split(/[,;\s]+/)
    .map((x) => parseFloat(x.replace(',', '.')))
    .filter((x) => Number.isFinite(x) && x > 0)
    .map((x) => x / 100);
}

/**
 * Aufbau (laut Bewohner):
 *  - Säulen, Balken und Kopfbänder 12 × 8 cm
 *  - Die Längsbalken sind die obersten Bauteile und liegen auf den Säulen auf.
 *    Ihre Oberseite ist plan mit der Oberseite der Matratze.
 *  - Die Stirnbalken sitzen tiefer an den Säulen; darauf liegen Bretter → Lattenrost → Matratze.
 *  - Kein Geländer.
 */
export function loftBedMetrics(p: Params) {
  const mattressTop = num(p, 'mattressTop', 2.12);
  const mattressThickness = num(p, 'mattressThickness', 0.18);
  const slatH = num(p, 'slatHeight', 0.06);
  const boardT = num(p, 'boardThickness', 0.022);
  const beamH = num(p, 'beamHeight', 0.12);
  const slatTop = mattressTop - mattressThickness;
  const boardTop = slatTop - slatH;
  const shortTop = boardTop - boardT;
  const shortBottom = shortTop - beamH;
  const longBottom = mattressTop - beamH;
  const postTop = longBottom; // Längsbalken liegen auf
  return { mattressTop, slatTop, boardTop, shortTop, shortBottom, longBottom, railTop: mattressTop, postTop, clear: shortTop };
}

type Side = 'front' | 'back' | 'left' | 'right';
const SIDES: Side[] = ['front', 'back', 'left', 'right'];
const SIDE_LABEL: Record<Side, string> = { front: 'vorne', back: 'hinten', left: 'links', right: 'rechts' };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Position der Leiter entlang ihrer Seite (lokal) */
export function ladderU(p: Params) {
  const L = num(p, 'length'), W = num(p, 'width');
  const side = str(p, 'ladderSide', 'front') as Side;
  const style = str(p, 'ladderStyle', 'barrier');
  const lw = style === 'barrier' ? num(p, 'barrierHeight', 1) : num(p, 'ladderWidth', 0.45);
  const long = side === 'front' || side === 'back';
  const half = Math.max(0, (long ? L / 2 : W / 2) - lw / 2);
  const head = str(p, 'headEnd') === 'left' ? -1 : 1;
  const pos = str(p, 'ladderPos', 'head');
  let u = 0;
  if (pos === 'custom') u = Math.max(-half, Math.min(half, num(p, 'ladderOffset')));
  else if (pos === 'center') u = 0;
  else {
    const toHead = pos === 'head' ? 1 : -1;
    // Längsseiten: zum Kopf-/Fußende; Stirnseiten: Kopf = vorne
    u = long ? (side === 'back' ? -1 : 1) * head * toHead * half : toHead * (side === 'left' ? -1 : 1) * half;
  }
  return { side, u, lw, style, long };
}

function sidePoint(side: Side, L: number, W: number, u: number, out: number, y: number): V3 {
  const hx = L / 2, hz = W / 2;
  if (side === 'front') return [u, y, hz + out];
  if (side === 'back') return [-u, y, -hz - out];
  if (side === 'left') return [-hx - out, y, -u];
  return [hx + out, y, u];
}

const BOARD_MATS = [
  { value: 'beech', label: 'Buche (wie Bett)' },
  { value: 'pine', label: 'Kiefer roh' },
  { value: 'weatheredWood', label: 'Altholz / Gerüstbohle' },
  { value: 'plywood', label: 'Sperrholz' },
  { value: 'crate_red', label: 'Rot lackiert' },
  { value: 'blackLacquer', label: 'Schwarz lackiert' },
];

const LOWER_OPTS = [{ value: 'open', label: 'Offen' }, { value: 'shelf', label: 'Regalbretter' }, { value: 'shelfBack', label: 'Regal mit Rückwand' }, { value: 'boards', label: 'Bretter (Sichtschutz)' }, { value: 'curtain', label: 'Vorhang' }];
const BOARD_STYLES = [{ value: 'horizontal', label: 'Waagrecht mit Fugen' }, { value: 'vertical', label: 'Senkrecht dicht' }, { value: 'slatted', label: 'Latten mit Lücken' }, { value: 'panel', label: 'Geschlossene Platte' }];
const FAIRY_COLORS: Record<string, number[]> = {
  warm: [0xffc271], amber: [0xffa23a], cold: [0xdcecff],
  multi: [0xff4a4a, 0x52ff6e, 0x4f8cff, 0xffd84a, 0xff6af0], baustelle: [0xffa000, 0xff2a00],
};
const LED_COLORS: Record<string, number> = { warm: 0xffb36b, neutral: 0xfff1df, cold: 0xdbe8ff, red: 0xff2a2a, blue: 0x3d6bff, purple: 0xb04dff, green: 0x3dff7a, rgb: 0xffffff };
const SPAN_OPTS = [{ value: 'full', label: 'Ganze Seite' }, { value: 'foot', label: 'Fußende' }, { value: 'head', label: 'Kopfende' }];
const UPPER_OPTS = [{ value: 'open', label: 'Offen' }, { value: 'boards', label: 'Bretter (Sichtschutz)' }, { value: 'curtain', label: 'Vorhang' }];

/** Verkleidung aus Brettern in einer senkrechten Ebene */
function boardWall(b: PartBuilder, axis: 'x' | 'z', fixed: number, th: number, u0: number, u1: number, y0: number, y1: number, style: string, mat: string, tag: string, skip?: [number, number]) {
  const ranges: [number, number][] = [];
  if (skip && skip[1] > u0 && skip[0] < u1) {
    if (skip[0] - u0 > 0.06) ranges.push([u0, skip[0]]);
    if (u1 - skip[1] > 0.06) ranges.push([skip[1], u1]);
  } else ranges.push([u0, u1]);
  const mk = (a0: number, a1: number, b0: number, b1: number, grain: 'x' | 'y' | 'z') => {
    if (axis === 'z') b.box([a0, b0, fixed - th / 2], [a1, b1, fixed + th / 2], mat, { collide: false, grain });
    else b.box([fixed - th / 2, b0, a0], [fixed + th / 2, b1, a1], mat, { collide: false, grain });
  };
  for (const [a, c] of ranges) {
    if (axis === 'z') b.collider([a, y0, fixed - th / 2], [c, y1, fixed + th / 2], tag);
    else b.collider([fixed - th / 2, y0, a], [fixed + th / 2, y1, c], tag);
    if (!b.three) continue;
    const along = axis === 'z' ? 'x' : 'z';
    if (style === 'panel') mk(a, c, y0, y1, along);
    else if (style === 'horizontal') {
      const n = Math.max(1, Math.round((y1 - y0) / 0.13));
      const h = (y1 - y0) / n;
      for (let i = 0; i < n; i++) mk(a, c, y0 + i * h + 0.006, y0 + (i + 1) * h - 0.006, along);
    } else {
      const bw = style === 'slatted' ? 0.05 : 0.1, gap = style === 'slatted' ? 0.05 : 0.012;
      for (let x = a; x < c - 0.01; x += bw + gap) mk(x, Math.min(c, x + bw), y0, y1, 'y');
    }
  }
}

export const loftBed: FurnitureDef = {
  type: 'loftBed',
  label: 'Hochbett',
  category: 'Bestand',
  owned: true,
  description: 'Buchengestell, alles 12 × 8 cm. Längsbalken liegen oben auf den Säulen, plan mit der Matratzenoberkante; Stirnbalken tiefer tragen Bretter, Lattenrost und Matratze. Kein Geländer. Gestaltung je Seite: Regal, Bretter, Vorhang.',
  defaultName: 'Hochbett (Buche)',
  wallGap: 0,
  params: [
    { key: 'length', label: 'Länge (außen)', type: 'number', unit: 'cm', min: 1.9, max: 2.5, step: 0.01, default: 2.3, group: 'Maße' },
    { key: 'width', label: 'Breite (außen)', type: 'number', unit: 'cm', min: 0.9, max: 2.1, step: 0.01, default: 1.63, group: 'Maße' },
    { key: 'mattressTop', label: 'Matratzenoberkante', type: 'number', unit: 'cm', min: 1.4, max: 2.4, step: 0.01, default: 2.12, group: 'Maße', hint: '= Oberseite der Längsbalken' },
    { key: 'mattressThickness', label: 'Matratzenhöhe', type: 'number', unit: 'cm', min: 0.08, max: 0.3, step: 0.01, default: 0.18, group: 'Maße', assumption: true },
    { key: 'slatHeight', label: 'Lattenrost-Höhe', type: 'number', unit: 'cm', min: 0, max: 0.15, step: 0.005, default: 0.06, group: 'Maße', assumption: true },
    { key: 'boardThickness', label: 'Bretter auf Stirnbalken', type: 'number', unit: 'cm', min: 0, max: 0.05, step: 0.002, default: 0.022, group: 'Maße', assumption: true },
    { key: 'mattressLength', label: 'Matratze Länge', type: 'number', unit: 'cm', min: 1.8, max: 2.2, step: 0.01, default: 2.0, group: 'Maße', assumption: true },
    { key: 'mattressWidth', label: 'Matratze Breite', type: 'number', unit: 'cm', min: 0.8, max: 2.0, step: 0.01, default: 1.4, group: 'Maße', assumption: true },
    { key: 'postWidth', label: 'Säule (entlang Länge)', type: 'number', unit: 'cm', min: 0.05, max: 0.2, step: 0.005, default: 0.12, group: 'Konstruktion 12 × 8' },
    { key: 'postDepth', label: 'Säule (entlang Breite)', type: 'number', unit: 'cm', min: 0.05, max: 0.2, step: 0.005, default: 0.08, group: 'Konstruktion 12 × 8' },
    { key: 'beamHeight', label: 'Balkenhöhe', type: 'number', unit: 'cm', min: 0.05, max: 0.2, step: 0.005, default: 0.12, group: 'Konstruktion 12 × 8' },
    { key: 'beamThickness', label: 'Balkenstärke', type: 'number', unit: 'cm', min: 0.03, max: 0.15, step: 0.005, default: 0.08, group: 'Konstruktion 12 × 8' },
    { key: 'braceLength', label: 'Kopfband Schenkellänge', type: 'number', unit: 'cm', min: 0.15, max: 0.8, step: 0.01, default: 0.45, group: 'Konstruktion 12 × 8', assumption: true },
    { key: 'bracesLong', label: 'Kopfbänder Längsseiten', type: 'boolean', default: true, group: 'Konstruktion 12 × 8' },
    { key: 'bracesShort', label: 'Kopfbänder Stirnseiten', type: 'boolean', default: true, group: 'Konstruktion 12 × 8' },

    { key: 'ladderStyle', label: 'Art', type: 'select', default: 'barrier', group: 'Leiter', options: [{ value: 'barrier', label: 'Absperrschrankengitter (hochkant)' }, { value: 'wood', label: 'Holzleiter (angelehnt)' }, { value: 'none', label: 'Keine' }] },
    { key: 'ladderSide', label: 'Seite', type: 'select', default: 'front', group: 'Leiter', options: [{ value: 'front', label: 'Vorne (Längsseite)' }, { value: 'back', label: 'Hinten (Längsseite)' }, { value: 'left', label: 'Links (Stirnseite)' }, { value: 'right', label: 'Rechts (Stirnseite)' }] },
    { key: 'ladderPos', label: 'Position', type: 'select', default: 'foot', group: 'Leiter', options: [{ value: 'head', label: 'Am Kopfende' }, { value: 'center', label: 'Mitte' }, { value: 'foot', label: 'Am Fußende' }, { value: 'custom', label: 'Frei (Versatz)' }] },
    { key: 'ladderOffset', label: 'Versatz (frei)', type: 'number', unit: 'cm', min: -1.2, max: 1.2, step: 0.01, default: 0, group: 'Leiter' },
    { key: 'ladderStandoff', label: 'Abstand vom Bett', type: 'number', unit: 'cm', min: 0.02, max: 0.8, step: 0.01, default: 0.035, group: 'Leiter', hint: 'z. B. 43 cm, wenn ein Regal (KALLAX 39 cm) davor steht' },
    { key: 'barrierLength', label: 'Gitter Länge (= Höhe)', type: 'number', unit: 'cm', min: 1.5, max: 2.5, step: 0.01, default: 2.0, group: 'Leiter', assumption: true },
    { key: 'barrierHeight', label: 'Gitter Höhe (= Breite)', type: 'number', unit: 'cm', min: 0.6, max: 1.2, step: 0.01, default: 1.0, group: 'Leiter', assumption: true },
    { key: 'ladderWidth', label: 'Holzleiter Breite', type: 'number', unit: 'cm', min: 0.3, max: 0.7, step: 0.01, default: 0.45, group: 'Leiter' },
    { key: 'ladderAngle', label: 'Holzleiter Neigung', type: 'number', unit: 'deg', min: 0, max: 25, step: 1, default: 12, group: 'Leiter' },

    {
      key: 'nightShelf', label: 'Art', type: 'select', default: 'headInside', group: 'Ablage oben (Nachttisch)',
      options: [
        { value: 'none', label: 'Keine' },
        { value: 'headInside', label: 'Brett im Rahmen am Kopfende' },
        { value: 'crate', label: 'Obstkiste am Kopfende' },
        { value: 'headOver', label: 'Brett quer über die Längsbalken' },
        { value: 'beamCap', label: 'Bord längs auf dem vorderen Balken' },
        { value: 'sideHang', label: 'Hängeablage außen vorne' },
        { value: 'backHang', label: 'Hängeablage außen hinten' },
      ],
    },
    { key: 'nightShelfDepth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.12, max: 0.4, step: 0.01, default: 0.25, group: 'Ablage oben (Nachttisch)' },
    { key: 'nightShelfOverhang', label: 'Überstand außen', type: 'number', unit: 'cm', min: 0, max: 0.3, step: 0.01, default: 0.08, group: 'Ablage oben (Nachttisch)', hint: 'nur „quer über die Längsbalken“' },
    { key: 'nightDecor', label: 'Leselampe & Kram', type: 'boolean', default: true, group: 'Ablage oben (Nachttisch)' },

    // --- oben (über der Matratze) ---
    ...SIDES.map((s) => ({ key: `upper${cap(s)}`, label: `${cap(SIDE_LABEL[s])}`, type: 'select' as const, default: 'open', group: 'Oben (über der Matratze)', options: UPPER_OPTS })),
    { key: 'upperBoardStyle', label: 'Bretter', type: 'select', default: 'horizontal', group: 'Oben (über der Matratze)', options: BOARD_STYLES },
    { key: 'upperBoardMaterial', label: 'Bretter-Material', type: 'select', default: 'beech', group: 'Oben (über der Matratze)', options: BOARD_MATS },
    { key: 'privacyHeight', label: 'Sichtschutz-Höhe', type: 'number', unit: 'cm', min: 0.1, max: 0.8, step: 0.01, default: 0.35, group: 'Oben (über der Matratze)' },
    { key: 'upperCurtainFabric', label: 'Vorhangstoff', type: 'select', default: 'curtain_linen', group: 'Oben (über der Matratze)', options: CURTAIN_FABRICS },
    { key: 'upperCurtainClosed', label: 'Vorhang zugezogen', type: 'number', unit: '', min: 0, max: 1, step: 0.05, default: 0.5, group: 'Oben (über der Matratze)', slider: true, hint: '0 = offen, 1 = ganz zu' },
    // --- unten (unter dem Bett) ---
    ...SIDES.map((s) => ({ key: `lower${cap(s)}`, label: `${cap(SIDE_LABEL[s])}`, type: 'select' as const, default: 'open', group: 'Unten (unter dem Bett)', options: LOWER_OPTS })),
    { key: 'lowerBoardStyle', label: 'Bretter', type: 'select', default: 'vertical', group: 'Unten (unter dem Bett)', options: BOARD_STYLES },
    { key: 'lowerBoardMaterial', label: 'Bretter-Material', type: 'select', default: 'weatheredWood', group: 'Unten (unter dem Bett)', options: BOARD_MATS },
    { key: 'lowerCurtainFabric', label: 'Vorhangstoff', type: 'select', default: 'curtain_velvet', group: 'Unten (unter dem Bett)', options: CURTAIN_FABRICS },
    { key: 'lowerCurtainClosed', label: 'Vorhang zugezogen', type: 'number', unit: '', min: 0, max: 1, step: 0.05, default: 0.4, group: 'Unten (unter dem Bett)', slider: true, hint: '0 = offen, 1 = ganz zu' },
    // --- Regalbretter (Stauraum) ---
    { key: 'shelfCount', label: 'Anzahl Böden', type: 'number', unit: '', min: 1, max: 10, step: 1, default: 3, group: 'Regalbretter zwischen den Säulen', slider: true },
    { key: 'shelfFrom', label: 'Unterster Boden', type: 'number', unit: 'cm', min: 0.05, max: 1.5, step: 0.01, default: 0.35, group: 'Regalbretter zwischen den Säulen' },
    { key: 'shelfTo', label: 'Oberster Boden', type: 'number', unit: 'cm', min: 0.3, max: 1.95, step: 0.01, default: 1.45, group: 'Regalbretter zwischen den Säulen', hint: 'wird an Kopfbändern/Balken automatisch gekürzt' },
    { key: 'shelfLevels', label: 'Eigene Höhen (cm)', type: 'text', default: '', group: 'Regalbretter zwischen den Säulen', hint: 'Optional, kommagetrennt – überschreibt Anzahl und Bereich' },
    { key: 'lowerFrontSpan', label: 'Vorne unten nur Teilbereich', type: 'select', default: 'full', group: 'Unten (unter dem Bett)', options: SPAN_OPTS, hint: 'z. B. Regal nur hinter der Leiter, Rest bleibt Durchgang' },
    { key: 'lowerBackSpan', label: 'Hinten unten nur Teilbereich', type: 'select', default: 'full', group: 'Unten (unter dem Bett)', options: SPAN_OPTS },
    { key: 'lowerSpanLen', label: 'Länge Teilbereich', type: 'number', unit: 'cm', min: 0.4, max: 2.2, step: 0.01, default: 1.2, group: 'Unten (unter dem Bett)' },
    { key: 'shelfDepth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.12, max: 0.5, step: 0.01, default: 0.28, group: 'Regalbretter zwischen den Säulen' },
    { key: 'shelfDividers', label: 'Senkrechte Trennwände', type: 'number', unit: '', min: 0, max: 6, step: 1, default: 0, group: 'Regalbretter zwischen den Säulen' },
    { key: 'shelfMaterial', label: 'Material', type: 'select', default: 'beech', group: 'Regalbretter zwischen den Säulen', options: BOARD_MATS },
    { key: 'shelfFill', label: 'Bücher & Kram', type: 'boolean', default: true, group: 'Regalbretter zwischen den Säulen' },
    { key: 'shelfFillStyle', label: 'Bestückung', type: 'select', default: 'books', group: 'Regalbretter zwischen den Säulen', options: [{ value: 'books', label: 'Bücher & Kisten' }, { value: 'deco', label: 'Deko-Objekte' }, { value: 'mixed', label: 'Abwechselnd' }] },
    { key: 'lowerFrontFill', label: 'Bestückung vorne', type: 'select', default: 'same', group: 'Regalbretter zwischen den Säulen', options: [{ value: 'same', label: 'Wie oben' }, { value: 'books', label: 'Bücher & Kisten' }, { value: 'deco', label: 'Deko-Objekte' }], hint: 'z. B. Deko vorne, die man durch den Eingangstunnel sieht' },
    // --- Licht am Bett ---
    { key: 'fairyLights', label: 'Lichterkette', type: 'select', default: 'none', group: 'Licht am Bett', options: [{ value: 'none', label: 'Keine' }, { value: 'frame', label: 'Rund um den Rahmen (gehängt)' }, { value: 'posts', label: 'Um die Säulen gewickelt' }, { value: 'canopy', label: 'Himmel unter der Decke' }, { value: 'under', label: 'Unter den Längsbalken' }, { value: 'structure', label: 'Entlang aller Säulen, Balken & Kopfbänder' }, { value: 'all', label: 'Alles' }] },
    { key: 'fairyColor', label: 'Farbe', type: 'select', default: 'warm', group: 'Licht am Bett', options: [{ value: 'warm', label: 'Warmweiß' }, { value: 'amber', label: 'Bernstein' }, { value: 'cold', label: 'Kaltweiß' }, { value: 'multi', label: 'Bunt' }, { value: 'baustelle', label: 'Baustelle (orange/rot)' }] },
    { key: 'fairyPattern', label: 'Programm', type: 'select', default: 'steady', group: 'Licht am Bett', options: [{ value: 'steady', label: 'Dauerlicht' }, { value: 'twinkle', label: 'Funkeln' }, { value: 'pulse', label: 'Atmen' }, { value: 'chase', label: 'Lauflicht' }, { value: 'blink', label: 'Blinken' }] },
    { key: 'fairySpeed', label: 'Tempo', type: 'number', unit: '', min: 0.1, max: 4, step: 0.1, default: 0.6, group: 'Licht am Bett' },
    { key: 'fairyBrightness', label: 'Helligkeit', type: 'number', unit: '%', min: 0, max: 200, step: 5, default: 100, group: 'Licht am Bett' },
    { key: 'underGlow', label: 'LED-Streifen unter dem Bett', type: 'select', default: 'none', group: 'Licht am Bett', options: [{ value: 'none', label: 'Keiner' }, { value: 'warm', label: 'Warmweiß (Arbeitslicht)' }, { value: 'neutral', label: 'Neutralweiß' }, { value: 'purple', label: 'Lila' }, { value: 'blue', label: 'Blau' }, { value: 'rgb', label: 'Regenbogen' }] },
    { key: 'underGlowBrightness', label: 'LED Helligkeit', type: 'number', unit: '%', min: 0, max: 200, step: 5, default: 100, group: 'Licht am Bett' },

    { key: 'headEnd', label: 'Kopfende', type: 'select', default: 'right', group: 'Liegen', options: [{ value: 'left', label: 'Links (von vorne)' }, { value: 'right', label: 'Rechts (von vorne)' }] },
    {
      key: 'bedding', label: 'Bettwäsche', type: 'select', default: 'linen_white', group: 'Liegen',
      options: [{ value: 'linen_white', label: 'Leinen weiß' }, { value: 'linen_sand', label: 'Leinen sand' }, { value: 'linen_sage', label: 'Leinen salbei' }, { value: 'linen_grey', label: 'Leinen grau' }, { value: 'linen_rust', label: 'Leinen rost' }],
    },
  ],

  variants: [
    { group: 'Oben', label: 'Offen', params: { ...upperAll('open') } },
    { group: 'Oben', label: 'Vorhang vorne', params: { ...upperAll('open'), upperFront: 'curtain' } },
    { group: 'Oben', label: 'Koje (3-seitig)', params: { ...upperAll('open'), upperFront: 'curtain', upperLeft: 'curtain', upperRight: 'curtain', upperCurtainClosed: 0.55 } },
    { group: 'Oben', label: 'Holzkoje', params: { ...upperAll('open'), upperFront: 'boards', upperLeft: 'boards', upperRight: 'boards', upperBoardStyle: 'horizontal', privacyHeight: 0.35 } },
    { group: 'Oben', label: 'Bauplane', params: { ...upperAll('open'), upperFront: 'curtain', upperCurtainFabric: 'curtain_tarpBlue', upperCurtainClosed: 0.35 } },
    { group: 'Oben', label: 'Rundum Samt', params: { ...upperAll('curtain'), upperCurtainFabric: 'curtain_velvet', upperCurtainClosed: 0.7 } },
    { group: 'Unten', label: 'Offen', params: { ...lowerAll('open') } },
    { group: 'Unten', label: 'Bücherwand hinten', params: { ...lowerAll('open'), lowerBack: 'shelfBack', shelfFill: true } },
    { group: 'Unten', label: 'Regale rundum', description: 'Hinten und an beiden Stirnseiten', params: { ...lowerAll('open'), lowerBack: 'shelf', lowerLeft: 'shelf', lowerRight: 'shelf' } },
    { group: 'Unten', label: 'Regale + Durchgang', description: 'Regal hinten, an der Kopfseite und vorne hinter der Leiter (Fußende); Fußseite und vorderes Kopfende bleiben als Durchgang frei', params: { ...lowerAll('open'), lowerBack: 'shelf', lowerFront: 'shelf', lowerFrontSpan: 'foot', lowerSpanLen: 1.15, lowerRight: 'shelf', shelfCount: 5, shelfFrom: 0.3, shelfTo: 1.6 }, when: (p) => str(p, 'headEnd') === 'right' },
    { group: 'Unten', label: 'Regale + Durchgang', description: 'Regal hinten, an der Kopfseite und vorne hinter der Leiter (Fußende); Fußseite und vorderes Kopfende bleiben als Durchgang frei', params: { ...lowerAll('open'), lowerBack: 'shelf', lowerFront: 'shelf', lowerFrontSpan: 'foot', lowerSpanLen: 1.15, lowerLeft: 'shelf', shelfCount: 5, shelfFrom: 0.3, shelfTo: 1.6 }, when: (p) => str(p, 'headEnd') === 'left' },
    { group: 'Unten', label: 'Hinter der Leiter', description: 'Nur vorne am Fußende ein Regal', params: { lowerFront: 'shelf', lowerFrontSpan: 'foot', lowerSpanLen: 1.15 } },
    { group: 'Unten', label: 'Fächerwand', description: 'Regal mit Rückwand und Trennwänden', params: { ...lowerAll('open'), lowerBack: 'shelfBack', shelfDividers: 3, shelfCount: 4 } },
    { group: 'Unten', label: 'Höhle', description: 'Bretter hinten/seitlich, Samtvorhang vorne', params: { ...lowerAll('boards'), lowerFront: 'curtain', lowerCurtainFabric: 'curtain_velvet' } },
    { group: 'Unten', label: 'Lattenwand', params: { ...lowerAll('boards'), lowerFront: 'open', lowerBoardStyle: 'slatted', lowerBoardMaterial: 'beech' } },
    { group: 'Unten', label: 'Absperrnetz vorne', params: { ...lowerAll('open'), lowerFront: 'curtain', lowerCurtainFabric: 'curtain_netOrange', lowerCurtainClosed: 0.6 } },
    { group: 'Stauraum', label: '3 Böden', params: { shelfCount: 3, shelfFrom: 0.35, shelfTo: 1.45, shelfLevels: '' } },
    { group: 'Stauraum', label: '5 Böden', params: { shelfCount: 5, shelfFrom: 0.3, shelfTo: 1.5, shelfLevels: '' } },
    { group: 'Stauraum', label: '7 Böden bis oben', params: { shelfCount: 7, shelfFrom: 0.25, shelfTo: 1.7, shelfLevels: '' } },
    { group: 'Stauraum', label: 'Nur über Kopf', description: 'Böden nur über Schreibtisch und Monitoren', params: { shelfCount: 2, shelfFrom: 1.45, shelfTo: 1.7, shelfLevels: '' } },
    { group: 'Stauraum', label: 'Tief (40 cm)', params: { shelfDepth: 0.4 } },
    { group: 'Stauraum', label: 'Mit Fächern', params: { shelfDividers: 3 } },
    { group: 'Licht', label: 'Lichterkette Rahmen', params: { fairyLights: 'frame', fairyColor: 'warm', fairyPattern: 'steady' } },
    { group: 'Licht', label: 'Säulen umwickelt', params: { fairyLights: 'posts', fairyColor: 'warm', fairyPattern: 'twinkle' } },
    { group: 'Licht', label: 'Sternenhimmel', params: { fairyLights: 'canopy', fairyColor: 'cold', fairyPattern: 'twinkle' } },
    { group: 'Licht', label: 'Bunt & Lauflicht', params: { fairyLights: 'all', fairyColor: 'multi', fairyPattern: 'chase', fairySpeed: 1 } },
    { group: 'Licht', label: 'LED unter dem Bett', params: { underGlow: 'warm' } },
    { group: 'Licht', label: 'Kein Licht', params: { fairyLights: 'none', underGlow: 'none' } },
    { group: 'Leiter', label: 'Vorne · Fußende', params: { ladderSide: 'front', ladderPos: 'foot' } },
    { group: 'Leiter', label: 'Vorne · Mitte', params: { ladderSide: 'front', ladderPos: 'center' } },
    { group: 'Leiter', label: 'Vorne · Kopfende', params: { ladderSide: 'front', ladderPos: 'head' } },
    { group: 'Leiter', label: 'Stirnseite Fuß', params: { ladderSide: 'left', ladderPos: 'center' }, when: (p) => str(p, 'headEnd') === 'right' },
    { group: 'Leiter', label: 'Stirnseite Fuß', params: { ladderSide: 'right', ladderPos: 'center' }, when: (p) => str(p, 'headEnd') === 'left' },
    { group: 'Leiter', label: 'Stirnseite Kopf', params: { ladderSide: 'right', ladderPos: 'center' }, when: (p) => str(p, 'headEnd') === 'right' },
    { group: 'Leiter', label: 'Stirnseite Kopf', params: { ladderSide: 'left', ladderPos: 'center' }, when: (p) => str(p, 'headEnd') === 'left' },
    { group: 'Leiter', label: 'Hinten · Mitte', params: { ladderSide: 'back', ladderPos: 'center' } },
    { group: 'Ablage', label: 'Brett im Rahmen', params: { nightShelf: 'headInside' } },
    { group: 'Ablage', label: 'Obstkiste', params: { nightShelf: 'crate' } },
    { group: 'Ablage', label: 'Quer über Balken', params: { nightShelf: 'headOver' } },
    { group: 'Ablage', label: 'Bord auf Balken', params: { nightShelf: 'beamCap' } },
    { group: 'Ablage', label: 'Hängeablage', params: { nightShelf: 'sideHang' } },
  ],

  build(p, b, ctx) {
    const L = num(p, 'length'), W = num(p, 'width');
    const pw = num(p, 'postWidth'), pd = num(p, 'postDepth');
    const bh = num(p, 'beamHeight'), bt = num(p, 'beamThickness');
    const bl = num(p, 'braceLength');
    const m = loftBedMetrics(p);
    const hx = L / 2, hz = W / 2;
    const wood = 'beech';
    const head = str(p, 'headEnd') === 'left' ? -1 : 1;
    const shelf = str(p, 'nightShelf', 'headInside');
    const dS = num(p, 'nightShelfDepth');

    // --- Säulen (enden unter den Längsbalken) ---
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x0 = sx < 0 ? -hx : hx - pw, z0 = sz < 0 ? -hz : hz - pd;
      b.box([x0, 0, z0], [x0 + pw, m.postTop, z0 + pd], wood, { tag: 'Säule', grain: 'y', radius: 0.004 });
    }
    // --- Längsbalken: oberste Bauteile, liegen auf den Säulen, Oberseite = Matratzenoberkante ---
    for (const sz of [-1, 1]) {
      const z0 = sz < 0 ? -hz : hz - bt;
      b.box([-hx, m.longBottom, z0], [hx, m.mattressTop, z0 + bt], wood, { tag: 'Längsbalken', grain: 'x', radius: 0.003 });
    }
    // --- Stirnbalken tiefer zwischen den Säulen ---
    for (const sx of [-1, 1]) {
      const x0 = sx < 0 ? -hx : hx - bt;
      b.box([x0, m.shortBottom, -hz + pd], [x0 + bt, m.shortTop, hz - pd], wood, { tag: 'Stirnbalken', grain: 'z', radius: 0.003 });
    }
    // --- Bretter längs auf den Stirnbalken ---
    const innerZ0 = -hz + bt, innerZ1 = hz - bt;
    const bdT = num(p, 'boardThickness');
    if (bdT > 0.001) {
      b.collider([-hx, m.shortTop, innerZ0], [hx, m.boardTop, innerZ1], 'Bretter');
      if (b.three) {
        const nB = Math.max(3, Math.round((innerZ1 - innerZ0) / 0.2));
        const w = (innerZ1 - innerZ0) / nB;
        for (let i = 0; i < nB; i++) b.box([-hx + 0.005, m.shortTop, innerZ0 + i * w + 0.004], [hx - 0.005, m.boardTop, innerZ0 + (i + 1) * w - 0.004], 'pine', { collide: false, grain: 'x' });
      }
    }

    // --- Matratze (rückt zum Fußende, wenn am Kopfende eine Ablage im Rahmen liegt) ---
    const mL = Math.min(num(p, 'mattressLength'), L - 0.02);
    const mW = Math.min(num(p, 'mattressWidth'), innerZ1 - innerZ0 - 0.005);
    const reserve = shelf === 'headInside' ? dS : shelf === 'crate' ? 0.3 : shelf === 'headOver' ? Math.max(0, dS - num(p, 'nightShelfOverhang')) : 0;
    const maxShift = Math.max(0, hx - 0.01 - mL / 2);
    const shift = -head * Math.min(maxShift, Math.max(0, reserve - (hx - 0.01 - mL / 2)));
    const mx0 = shift - mL / 2, mx1 = shift + mL / 2;
    const sH = num(p, 'slatHeight');
    if (sH > 0.005) {
      b.collider([mx0, m.boardTop, -mW / 2], [mx1, m.slatTop, mW / 2], 'Lattenrost');
      if (b.three) {
        for (const sz of [-1, 1]) b.box([mx0, m.boardTop, sz > 0 ? mW / 2 - 0.05 : -mW / 2], [mx1, m.slatTop - 0.01, sz > 0 ? mW / 2 : -mW / 2 + 0.05], 'beech', { collide: false, grain: 'x' });
        const n = Math.floor(mL / 0.075);
        for (let i = 0; i < n; i++) {
          const x = mx0 + (i + 0.5) * (mL / n);
          b.box([x - 0.026, m.slatTop - 0.012, -mW / 2 + 0.02], [x + 0.026, m.slatTop, mW / 2 - 0.02], 'beech', { collide: false, grain: 'z' });
        }
      }
    }
    b.box([mx0, m.slatTop, -mW / 2], [mx1, m.mattressTop, mW / 2], 'mattress', { tag: 'Matratze', radius: 0.035, segments: 4 });
    const bed = str(p, 'bedding', 'linen_white');
    const headX = shift + head * mL / 2;
    const duvetEnd = headX - head * 0.55, duvetFoot = shift - head * (mL / 2 + 0.02);
    b.box([Math.min(duvetEnd, duvetFoot), m.mattressTop - 0.04, -mW / 2 - 0.01], [Math.max(duvetEnd, duvetFoot), m.mattressTop + 0.07, mW / 2 + 0.01], bed, { tag: 'Bettzeug', radius: 0.04, segments: 4, collide: false });
    const px = headX - head * 0.27;
    for (const pz of mW > 1.2 ? [-mW / 4, mW / 4] : [0]) b.box([px - 0.2, m.mattressTop - 0.01, pz - 0.32], [px + 0.2, m.mattressTop + 0.12, pz + 0.32], bed, { collide: false, radius: 0.06, segments: 4 });

    // --- Kopfbänder 12 × 8 ---
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      if (bool(p, 'bracesLong')) {
        const zc = sz * (hz - bt / 2), xf = sx * (hx - pw);
        b.beam([xf + sx * 0.015, m.longBottom - bl - 0.015, zc], [xf - sx * (bl + 0.015), m.longBottom + 0.015, zc], bt, bh, wood, { tag: 'Kopfband' });
      }
      if (bool(p, 'bracesShort')) {
        const xc = sx * (hx - bt / 2), zf = sz * (hz - pd);
        b.beam([xc, m.shortBottom - bl - 0.015, zf + sz * 0.015], [xc, m.shortBottom + 0.015, zf - sz * (bl + 0.015)], bt, bh, wood, { tag: 'Kopfband' });
      }
    }

    // --- Leiter ---
    const lad = ladderU(p);
    if (lad.style === 'barrier') {
      const BL = num(p, 'barrierLength'), BH = num(p, 'barrierHeight');
      const t = 0.035;
      const ry = { front: 0, back: Math.PI, right: Math.PI / 2, left: -Math.PI / 2 }[lad.side];
      const c = sidePoint(lad.side, L, W, lad.u, Math.max(t, num(p, 'ladderStandoff', t)), BL / 2);
      // hochkant: Länge des Gitters wird senkrecht, die Lamellen werden zu Sprossen
      b.subRot(c, [0, ry, Math.PI / 2], (s) => barrierPanel(s, BL, BH, 'Leiter'));
    } else if (lad.style === 'wood') {
      const lw = lad.lw, ang = (num(p, 'ladderAngle') * Math.PI) / 180;
      const topY = m.railTop + 0.1, out = (m.railTop + 0.02) * Math.tan(ang);
      const wAt = (y: number) => out + 0.02 - out * Math.min(1, y / (m.railTop + 0.02));
      for (const su of [-1, 1]) {
        const u = lad.u + su * (lw / 2 - 0.022);
        b.beam(sidePoint(lad.side, L, W, u, wAt(0), 0), sidePoint(lad.side, L, W, u, wAt(topY), topY), 0.032, 0.045, wood, { collide: false });
      }
      const axis = lad.side === 'front' || lad.side === 'back' ? 'x' : 'z';
      for (let y = 0.28; y < topY - 0.1; y += 0.28) b.cylinder(sidePoint(lad.side, L, W, lad.u, wAt(y), y), 0.016, lw - 0.045, wood, { axis, collide: false });
      for (let i = 0; i < 3; i++) {
        const ya = (topY * i) / 3, yb = (topY * (i + 1)) / 3;
        const pa = sidePoint(lad.side, L, W, lad.u - lw / 2, 0, ya), pb = sidePoint(lad.side, L, W, lad.u + lw / 2, wAt(ya) + 0.04, yb);
        b.collider([Math.min(pa[0], pb[0]), ya, Math.min(pa[2], pb[2])], [Math.max(pa[0], pb[0]), yb, Math.max(pa[2], pb[2])], 'Leiter');
      }
    }
    // Öffnung im oberen Sichtschutz an der Leiter (lokale u-Koordinate je Seite)
    const ladderGap = (side: Side): [number, number] | undefined => {
      if (lad.style === 'none' || lad.side !== side) return undefined;
      const toAxis = side === 'back' || side === 'left' ? -lad.u : lad.u;
      return [toAxis - lad.lw / 2 - 0.05, toAxis + lad.lw / 2 + 0.05];
    };

    // --- Gestaltung je Seite (oben und unten getrennt) ---
    const uStyle = str(p, 'upperBoardStyle', 'horizontal'), uMat = str(p, 'upperBoardMaterial', 'beech');
    const lStyle = str(p, 'lowerBoardStyle', 'vertical'), lMat = str(p, 'lowerBoardMaterial', 'weatheredWood');
    const uFab = str(p, 'upperCurtainFabric', 'curtain_linen'), uClosed = num(p, 'upperCurtainClosed');
    const lFab = str(p, 'lowerCurtainFabric', 'curtain_velvet'), lClosed = num(p, 'lowerCurtainClosed');
    const levels = shelfLevelsOf(p);
    const sd = num(p, 'shelfDepth');
    const sMat = str(p, 'shelfMaterial', 'beech');
    const nDiv = Math.round(num(p, 'shelfDividers'));
    const ceilTop = ctx.ceiling - 0.04;
    const co = 0.03; // Vorhang außerhalb des Gestells
    const R = rand(Math.round(L * 1000 + W * 100));
    for (const side of SIDES) {
      const long = side === 'front' || side === 'back';
      const sgn = side === 'front' || side === 'right' ? 1 : -1;
      const lower = str(p, `lower${cap(side)}`, 'open');
      const upper = str(p, `upper${cap(side)}`, 'open');
      const beamBottom = long ? m.longBottom : m.shortBottom;
      const half = long ? hz : hx;
      // Teilbereich der Seite (nur Längsseiten): zum Fuß- oder Kopfende hin
      const spanSel = long ? str(p, `lower${cap(side)}Span`, 'full') : 'full';
      const spanOf = (a: number, c: number): [number, number] => {
        if (spanSel === 'full') return [a, c];
        const len = num(p, 'lowerSpanLen', 1.2);
        const endX = (spanSel === 'foot' ? -head : head) * (side === 'back' ? 1 : 1);
        return endX > 0 ? [Math.max(a, c - len), c] : [a, Math.min(c, a + len)];
      };
      if (lower === 'boards') {
        const [sa, sb] = spanOf(-hx + pw, hx - pw);
        if (long) boardWall(b, 'z', sgn * (hz - pd - 0.011), 0.02, sa, sb, 0.03, beamBottom, lStyle, lMat, 'Verkleidung');
        else boardWall(b, 'x', sgn * (hx - pw - 0.011), 0.02, -hz + pd, hz - pd, 0.03, beamBottom, lStyle, lMat, 'Verkleidung');
      } else if (lower === 'shelf' || lower === 'shelfBack') {
        const th = 0.022;
        const braceOn = long ? bool(p, 'bracesLong') : bool(p, 'bracesShort');
        const braceLow = beamBottom - bl - 0.04;
        const w0 = sgn > 0 ? half - sd : -half, w1 = sgn > 0 ? half : -half + sd;
        const used: number[] = [];
        const fillStyle = side === 'front' && str(p, 'lowerFrontFill', 'same') !== 'same' ? str(p, 'lowerFrontFill') : str(p, 'shelfFillStyle', 'books');
        for (let li = 0; li < levels.length; li++) {
          const y = levels[li];
          const nextY = Math.min(li < levels.length - 1 ? levels[li + 1] : beamBottom, beamBottom);
          if (y > beamBottom - 0.05) continue;
          used.push(y);
          const cut = braceOn && y + th > braceLow ? bl + 0.04 : 0;
          const [sa, sb] = spanOf(long ? -hx + pw : -hz + pd, long ? hx - pw : hz - pd);
          const u0 = Math.max(sa, (long ? -hx + pw : -hz + pd) + cut), u1 = Math.min(sb, (long ? hx - pw : hz - pd) - cut);
          if (u1 - u0 < 0.15) continue;
          if (long) b.box([u0, y, w0], [u1, y + th, w1], sMat, { tag: 'Regal', grain: 'x' });
          else b.box([w0, y, u0], [w1, y + th, u1], sMat, { tag: 'Regal', grain: 'z' });
          if (bool(p, 'shelfFill') && b.three && y + th + 0.16 < beamBottom) {
            const st = fillStyle === 'mixed' ? (li % 2 === 0 ? 'books' : 'deco') : fillStyle;
            if (st === 'deco') decoRow(b, long ? 'x' : 'z', u0, u1, (w0 + w1) / 2, Math.abs(w1 - w0), y + th, nextY - y - th - 0.02, R);
            else fillShelf(b, long, u0, u1, w0, w1, y + th, R);
          }
        }
        if (used.length) {
          const yBot = Math.min(...used), yTop = Math.max(...used) + th;
          const [u0, u1] = spanOf(long ? -hx + pw : -hz + pd, long ? hx - pw : hz - pd);
          // freies Ende im Teilbereich: senkrechte Wange als Abschluss
          if (spanSel !== 'full' && long) {
            const free = u0 > -hx + pw + 0.01 ? u0 : u1 < hx - pw - 0.01 ? u1 - 0.018 : null;
            if (free !== null) b.box([free, 0.02, w0], [free + 0.018, Math.min(yTop + 0.2, beamBottom - 0.02), w1], sMat, { tag: 'Regal', grain: 'y' });
          }
          if (lower === 'shelfBack') {
            const outer = sgn * (half - 0.008);
            const yb = Math.min(yTop + 0.25, braceOn ? braceLow : beamBottom - 0.02);
            if (long) b.box([u0, Math.max(0.02, yBot - 0.05), outer - 0.008], [u1, yb, outer + 0.008], sMat, { tag: 'Rückwand', grain: 'x' });
            else b.box([outer - 0.008, Math.max(0.02, yBot - 0.05), u0], [outer + 0.008, yb, u1], sMat, { tag: 'Rückwand', grain: 'z' });
          }
          for (let k = 1; k <= nDiv; k++) {
            const u = u0 + ((u1 - u0) * k) / (nDiv + 1);
            if (long) b.box([u - 0.009, yBot, w0], [u + 0.009, yTop - th, w1], sMat, { collide: false, grain: 'y' });
            else b.box([w0, yBot, u - 0.009], [w1, yTop - th, u + 0.009], sMat, { collide: false, grain: 'y' });
          }
        }
      } else if (lower === 'curtain') {
        const [ca, cb] = spanOf(-hx, hx);
        if (long) curtainRun(b, [ca, 0, sgn * (hz + co)], [cb, 0, sgn * (hz + co)], beamBottom - 0.01, 0.02, lClosed, lFab);
        else curtainRun(b, [sgn * (hx + co), 0, -hz], [sgn * (hx + co), 0, hz], beamBottom - 0.01, 0.02, lClosed, lFab);
      }
      if (upper === 'boards') {
        const top = m.mattressTop + num(p, 'privacyHeight');
        if (long) boardWall(b, 'z', sgn * (hz - bt - 0.011), 0.02, -hx + 0.02, hx - 0.02, m.longBottom + 0.02, top, uStyle, uMat, 'Sichtschutz', ladderGap(side));
        else boardWall(b, 'x', sgn * (hx - 0.022), 0.02, -hz + bt + 0.005, hz - bt - 0.005, m.shortTop, top, uStyle, uMat, 'Sichtschutz', ladderGap(side));
        if (b.three && long) for (const x of [-hx + 0.04, hx - 0.04]) b.box([x - 0.02, m.longBottom, sgn * (hz - bt - 0.03) - 0.015], [x + 0.02, top, sgn * (hz - bt - 0.03) + 0.015], uMat, { collide: false, grain: 'y' });
      } else if (upper === 'curtain') {
        const bottom = long ? m.longBottom - 0.02 : m.mattressTop - 0.15;
        if (long) curtainRun(b, [-hx, 0, sgn * (hz + co)], [hx, 0, sgn * (hz + co)], ceilTop, bottom, uClosed, uFab);
        else curtainRun(b, [sgn * (hx + co), 0, -hz], [sgn * (hx + co), 0, hz], ceilTop, bottom, uClosed, uFab, { split: false });
      }
    }

    // --- Lichterkette & LED-Streifen ---
    const fairy = str(p, 'fairyLights', 'none');
    if (fairy === 'structure' && b.three) {
      // echte Lichterkette: Draht in Spiralen um Säulen, Balken und Kopfbänder gewickelt, Lämpchen am Draht
      const strands = fairyStrands(L, W, pw, pd, m, { bl, bt, longOn: bool(p, 'bracesLong'), shortOn: bool(p, 'bracesShort') });
      const bulbsAt: V3[] = [];
      for (const st of strands) {
        const curve = new THREE.CatmullRomCurve3(st.map((q) => new THREE.Vector3(...q)));
        const len = curve.getLength();
        b.mesh(() => new THREE.TubeGeometry(curve, Math.max(8, Math.round(len / 0.012)), 0.0011, 4, false), 'cableBlack', [0, 0, 0], [0, 0, 0], { cast: false });
        const n = Math.max(1, Math.round(len / 0.075));
        for (let i = 0; i < n; i++) { const q = curve.getPointAt((i + 0.5) / n); bulbsAt.push([q.x, q.y, q.z]); }
      }
      b.bulbs(bulbsAt, 0.0062, { id: 'fairy', colors: FAIRY_COLORS[str(p, 'fairyColor', 'warm')] ?? FAIRY_COLORS.warm, pattern: str(p, 'fairyPattern', 'steady'), speed: num(p, 'fairySpeed', 0.6) });
    } else if (fairy !== 'none' && b.three) {
      const pts = fairyPath(fairy, L, W, pw, pd, m, ctx.ceiling, { bl, bt, longOn: bool(p, 'bracesLong'), shortOn: bool(p, 'bracesShort') });
      b.bulbs(pts, 0.0075, { id: 'fairy', colors: FAIRY_COLORS[str(p, 'fairyColor', 'warm')] ?? FAIRY_COLORS.warm, pattern: str(p, 'fairyPattern', 'steady'), speed: num(p, 'fairySpeed', 0.6) });
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], c = pts[i + 1];
        if (Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) > 0.2) continue;
        b.beam(a, c, 0.003, 0.003, 'cableBlack', { collide: false });
      }
    }
    if (str(p, 'underGlow', 'none') !== 'none') {
      for (const sz of [-1, 1]) {
        const z0 = sz > 0 ? hz - bt - 0.02 : -hz + bt, z1 = z0 + 0.02;
        b.box([-hx + pw + 0.05, m.longBottom - 0.012, z0], [hx - pw - 0.05, m.longBottom - 0.002, z1], 'ledDiffuser', { collide: false, glow: 'under', cast: false });
      }
    }

    // --- Ablage oben ---
    let deco: V3 | null = null;
    const hEdge = head * hx;
    if (shelf === 'headInside') {
      const x0 = hEdge - head * 0.012, x1 = hEdge - head * (0.012 + dS - 0.01);
      const y1 = m.mattressTop, y0 = y1 - 0.025;
      b.box([Math.min(x0, x1), y0, innerZ0 + 0.003], [Math.max(x0, x1), y1, innerZ1 - 0.003], 'oak', { tag: 'Ablage', grain: 'z', radius: 0.003 });
      for (const z of [innerZ0 + 0.05, innerZ1 - 0.05]) b.box([Math.min(x0, x1) + 0.02, m.boardTop, z - 0.03], [Math.max(x0, x1) - 0.02, y0, z + 0.03], 'pine', { collide: false });
      deco = [(x0 + x1) / 2, y1, mW * 0.3];
    } else if (shelf === 'crate') {
      const cw = Math.min(0.5, innerZ1 - innerZ0 - 0.02), cd = 0.29, ch = 0.4;
      const x0 = hEdge - head * 0.015, x1 = x0 - head * cd;
      const z0 = innerZ1 - 0.01 - cw, z1 = innerZ1 - 0.01;
      b.collider([Math.min(x0, x1), m.boardTop, z0], [Math.max(x0, x1), m.boardTop + ch, z1], 'Ablage');
      if (b.three) {
        const xa = Math.min(x0, x1), xb = Math.max(x0, x1), y0 = m.boardTop;
        b.box([xa, y0, z0], [xb, y0 + ch, z0 + 0.016], 'crateWood', { collide: false });
        b.box([xa, y0, z1 - 0.016], [xb, y0 + ch, z1], 'crateWood', { collide: false });
        for (let k = 0; k < 3; k++) b.box([xa, y0 + 0.01 + k * 0.13, z0 + 0.016], [xb, y0 + 0.1 + k * 0.13, z0 + 0.03], 'crateWood', { collide: false });
        const backX = head > 0 ? xb : xa;
        for (let k = 0; k < 3; k++) b.box([backX - (head > 0 ? 0.01 : 0), y0 + 0.01 + k * 0.13, z0 + 0.016], [backX + (head > 0 ? 0 : 0.01), y0 + 0.1 + k * 0.13, z1 - 0.016], 'crateWood', { collide: false });
        b.box([xa, y0 + ch - 0.012, z0], [xb, y0 + ch, z1], 'crateWood', { collide: false });
        b.box([xa, y0 + 0.19, z0 + 0.016], [xb, y0 + 0.205, z1 - 0.016], 'crateWood', { collide: false });
        b.box([xa + 0.03, y0 + 0.205, z0 + 0.06], [xb - 0.03, y0 + 0.235, z0 + 0.2], 'book_b', { collide: false });
      }
      deco = [(x0 + x1) / 2, m.boardTop + ch, (z0 + z1) / 2];
    } else if (shelf === 'headOver') {
      const ov = num(p, 'nightShelfOverhang');
      const xo = hEdge + head * ov, xi = hEdge + head * ov - head * dS;
      b.box([Math.min(xo, xi), m.mattressTop, -hz - 0.01], [Math.max(xo, xi), m.mattressTop + 0.025, hz + 0.01], 'oak', { tag: 'Ablage', grain: 'z', radius: 0.003 });
      deco = [(xo + xi) / 2, m.mattressTop + 0.025, hz * 0.45];
    } else if (shelf === 'beamCap') {
      b.box([-hx, m.mattressTop, hz - bt], [hx, m.mattressTop + 0.025, hz + dS - bt], 'oak', { tag: 'Ablage', grain: 'x', radius: 0.003 });
      deco = [headX - head * 0.35, m.mattressTop + 0.025, hz + (dS - bt) / 2 - bt / 2];
    } else if (shelf === 'sideHang' || shelf === 'backHang') {
      const sz = shelf === 'sideHang' ? 1 : -1;
      const xa = headX - head * 0.7, xb = headX - head * 0.1;
      const z0 = sz * hz, z1 = sz * (hz + dS);
      const y1 = m.mattressTop - 0.02, y0 = y1 - 0.022;
      b.box([Math.min(xa, xb), y0, Math.min(z0, z1)], [Math.max(xa, xb), y1, Math.max(z0, z1)], 'oak', { tag: 'Ablage', grain: 'x', radius: 0.003 });
      b.box([Math.min(xa, xb), y0 - 0.12, Math.min(z0, z1)], [Math.max(xa, xb), y0, Math.min(z0, z1) + 0.02 * sz + (sz < 0 ? 0 : 0)], 'blackMetal', { collide: false });
      for (const x of [Math.min(xa, xb) + 0.05, Math.max(xa, xb) - 0.05]) b.box([x - 0.012, y0 - 0.12, Math.min(z0, z1)], [x + 0.012, m.mattressTop + 0.01, Math.max(z0, z1)], 'blackMetal', { collide: false });
      deco = [(xa + xb) / 2, y1, sz * (hz + dS / 2)];
    }
    if (deco && bool(p, 'nightDecor') && b.three) {
      const [dx, dy, dz] = deco;
      b.cylinder([dx, dy + 0.01, dz], 0.05, 0.02, 'blackMetal', { collide: false });
      b.cylinder([dx, dy + 0.12, dz], 0.006, 0.22, 'brass', { collide: false });
      b.cylinder([dx, dy + 0.25, dz], 0.075, 0.1, 'lampShade', { rTop: 0.05, collide: false, glow: 'reading' });
      const bz = dz - Math.sign(dz || 1) * 0.2;
      b.box([dx - 0.06, dy, bz - 0.09], [dx + 0.06, dy + 0.05, bz + 0.09], 'book_a', { collide: false });
      b.cylinder([dx + 0.02, dy + 0.045, bz - Math.sign(dz || 1) * 0.18], 0.035, 0.09, 'ceramic', { collide: false });
    }
  },

  anchors(p) {
    const m = loftBedMetrics(p);
    const mL = num(p, 'mattressLength');
    const head = str(p, 'headEnd') === 'left' ? -1 : 1;
    const L = num(p, 'length');
    const shelf = str(p, 'nightShelf');
    const dS = num(p, 'nightShelfDepth');
    const reserve = shelf === 'headInside' ? dS : shelf === 'crate' ? 0.3 : 0;
    const shift = -head * Math.max(0, reserve - (L / 2 - 0.01 - mL / 2));
    return [{
      kind: 'lying',
      label: 'Hochbett (halb sitzend)',
      eye: [shift + head * (mL / 2 - 0.32), m.mattressTop + 0.5, Math.min(0.3, num(p, 'mattressWidth') / 2 - 0.35)],
      look: [-head, -0.18, 0],
      ignoreOwnTags: ['Bettzeug', 'Ablage'],
    }];
  },

  lights(p, ctx): LightSpec[] {
    const out: LightSpec[] = [];
    const m = loftBedMetrics(p);
    const head = str(p, 'headEnd') === 'left' ? -1 : 1;
    const L = num(p, 'length'), W = num(p, 'width'), hx = L / 2, hz = W / 2;
    if (str(p, 'nightShelf') !== 'none' && bool(p, 'nightDecor'))
      out.push({ pos: [head * (hx - 0.15), m.mattressTop + 0.3, 0.3], color: 0xffc58a, intensity: 1.6, distance: 3.5, group: 'lamp', glow: 'reading' });
    const fairy = str(p, 'fairyLights', 'none');
    if (fairy !== 'none') {
      const colors = FAIRY_COLORS[str(p, 'fairyColor', 'warm')] ?? FAIRY_COLORS.warm;
      const k = num(p, 'fairyBrightness', 100) / 100;
      const pat = str(p, 'fairyPattern', 'steady') as LightPattern;
      const y = fairy === 'canopy' ? (ctx?.ceiling ?? 3.02) - 0.25 : fairy === 'under' || fairy === 'posts' || fairy === 'structure' ? m.longBottom - 0.4 : m.mattressTop;
      const spots: V3[] = [[-hx * 0.6, y, hz * 0.6], [hx * 0.6, y, hz * 0.6], [-hx * 0.6, y, -hz * 0.6], [hx * 0.6, y, -hz * 0.6]];
      spots.forEach((pos, i) => out.push({ pos, color: colors[i % colors.length], intensity: 0.45 * k, distance: 2.6, group: 'ambient', glow: 'fairy', anim: { pattern: pat === 'chase' || pat === 'twinkle' ? 'pulse' : pat, speed: num(p, 'fairySpeed', 0.6), phase: i / 4 } }));
    }
    const ug = str(p, 'underGlow', 'none');
    if (ug !== 'none') {
      const k = num(p, 'underGlowBrightness', 100) / 100;
      [-hx * 0.5, 0, hx * 0.5].forEach((x, i) => out.push({ pos: [x, m.longBottom - 0.08, 0], color: LED_COLORS[ug] ?? 0xffffff, intensity: 0.8 * k, distance: 2.6, group: 'accent', glow: 'under', anim: ug === 'rgb' ? { pattern: 'rainbow', speed: 0.08, phase: i / 3 } : undefined }));
    }
    return out;
  },

  accessPoints(p) {
    const lad = ladderU(p);
    if (lad.style === 'none') return [];
    const s = sidePoint(lad.side, num(p, 'length'), num(p, 'width'), lad.u, 0.565 + num(p, 'ladderStandoff', 0.035), 0);
    return [{ label: 'Leiter Hochbett', pos: [s[0], s[2]] }];
  },
};

function upperAll(v: string): Params {
  const o: Params = {};
  for (const s of SIDES) o[`upper${cap(s)}`] = v;
  return o;
}
function lowerAll(v: string): Params {
  const o: Params = {};
  for (const s of SIDES) o[`lower${cap(s)}`] = v;
  return o;
}

/** Regalhöhen: eigene Liste oder gleichmäßig verteilt */
export function shelfLevelsOf(p: Params): number[] {
  const custom = parseLevels(str(p, 'shelfLevels'));
  if (custom.length) return custom;
  const n = Math.max(1, Math.round(num(p, 'shelfCount', 3)));
  const a = num(p, 'shelfFrom', 0.35), c = Math.max(a, num(p, 'shelfTo', 1.45));
  return n === 1 ? [a] : Array.from({ length: n }, (_, i) => a + ((c - a) * i) / (n - 1));
}

function rand(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Bücher, Kisten und Kram auf einem Regalboden */
function fillShelf(b: PartBuilder, long: boolean, u0: number, u1: number, w0: number, w1: number, y: number, R: () => number) {
  const books = ['book_a', 'book_b', 'book_c', 'book_d', 'book_e'];
  const boxes = ['crateWood', 'fabric_charcoal', 'crate_red'];
  let u = u0 + 0.03;
  const d = Math.abs(w1 - w0);
  const wc = (w0 + w1) / 2;
  const put = (a: number, c: number, h: number, dd: number, mat: string, radius = 0) => {
    if (long) b.box([a, y, wc - dd / 2], [c, y + h, wc + dd / 2], mat, { collide: false, radius });
    else b.box([wc - dd / 2, y, a], [wc + dd / 2, y + h, c], mat, { collide: false, radius });
  };
  while (u < u1 - 0.04) {
    const r = R();
    if (r < 0.12) { u += 0.08 + R() * 0.12; continue; }
    if (r < 0.2) {
      const bw = 0.22 + R() * 0.1, bh = 0.14 + R() * 0.06;
      if (u + bw > u1) break;
      put(u, u + bw, bh, Math.min(d - 0.03, 0.25), boxes[Math.floor(R() * boxes.length)], 0.004);
      u += bw + 0.02;
      continue;
    }
    const bw = 0.018 + R() * 0.03, bh = 0.16 + R() * 0.08;
    if (u + bw > u1) break;
    put(u, u + bw, bh, Math.min(d - 0.03, 0.15 + R() * 0.07), books[Math.floor(R() * books.length)]);
    u += bw + 0.002;
  }
}

/** Punkte der Lichterkette */
/** Lichterkette um die tragenden Teile, eng an der rechteckigen Außenkontur:
 *  Säulen und Kopfbänder rundum gewickelt, Balken nur über die freie Außenseite (nicht durch Lattenrost/Matratze). */
function fairyStrands(L: number, W: number, pw: number, pd: number, m: ReturnType<typeof loftBedMetrics>, st: { bl: number; bt: number; longOn: boolean; shortOn: boolean }): V3[][] {
  const hx = L / 2, hz = W / 2, beamH = m.mattressTop - m.longBottom, gap = 0.0045, pitch = 0.3;
  const out: V3[][] = [];
  let phase = 0;
  const rectPt = (th: number, A: number, B: number): [number, number] => {
    const c = Math.cos(th), s = Math.sin(th), k = 1 / Math.max(Math.abs(c) / A, Math.abs(s) / B, 1e-6);
    return [c * k, s * k];
  };
  /** full = rundum; sonst Pendeln über die Außenseite (u = nach außen, v = oben) */
  const wrap = (a: V3, c: V3, u: V3, v: V3, ru: number, rv: number, full: boolean, trim = 0) => {
    const len0 = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const t0 = trim / len0, t1 = 1 - trim / len0, len = len0 * (t1 - t0);
    if (len <= 0.05) return;
    const n = Math.max(12, Math.round(len / 0.008));
    const pts: V3[] = [];
    for (let i = 0; i <= n; i++) {
      const t = t0 + (t1 - t0) * (i / n), sArc = (i / n) * len;
      const th = full ? phase + (2 * Math.PI * sArc) / pitch : (Math.PI * 0.46) * Math.sin(phase + (2 * Math.PI * sArc) / pitch);
      const [cu, cv] = rectPt(th, ru + gap, rv + gap);
      pts.push([a[0] + (c[0] - a[0]) * t + u[0] * cu + v[0] * cv, a[1] + (c[1] - a[1]) * t + u[1] * cu + v[1] * cv, a[2] + (c[2] - a[2]) * t + u[2] * cu + v[2] * cv]);
    }
    phase += 1.3;
    out.push(pts);
  };
  const X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1];
  // Säulen (unterhalb der Balken), rundum
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cx = sx * (hx - pw / 2), cz = sz * (hz - pd / 2);
    wrap([cx, 0.3, cz], [cx, m.longBottom - 0.02, cz], X, Z, pw / 2, pd / 2, true);
  }
  // Längsbalken: über die Außenseite pendelnd
  for (const sz of [-1, 1]) { const zc = sz * (hz - st.bt / 2), yc = m.mattressTop - beamH / 2; wrap([-hx, yc, zc], [hx, yc, zc], [0, 0, sz], Y, st.bt / 2, beamH / 2, false, 0.02); }
  // Stirnbalken
  for (const sx of [-1, 1]) { const xc = sx * (hx - st.bt / 2), yc = m.shortTop - beamH / 2; wrap([xc, yc, -hz + pd], [xc, yc, hz - pd], [sx, 0, 0], Y, st.bt / 2, beamH / 2, false, 0.02); }
  // Kopfbänder 12 × 8 rundum (Enden an Säule/Balken ausgespart)
  const bh = beamH;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    if (st.longOn) {
      const zc = sz * (hz - st.bt / 2), xf = sx * (hx - pw);
      const a: V3 = [xf + sx * 0.015, m.longBottom - st.bl - 0.015, zc], c: V3 = [xf - sx * (st.bl + 0.015), m.longBottom + 0.015, zc];
      const d = [c[0] - a[0], c[1] - a[1]], dl = Math.hypot(d[0], d[1]);
      wrap(a, c, [-d[1] / dl, d[0] / dl, 0], Z, bh / 2, st.bt / 2, true, 0.09);
    }
    if (st.shortOn) {
      const xc = sx * (hx - st.bt / 2), zf = sz * (hz - pd);
      const a: V3 = [xc, m.shortBottom - st.bl - 0.015, zf + sz * 0.015], c: V3 = [xc, m.shortBottom + 0.015, zf - sz * (st.bl + 0.015)];
      const d = [c[1] - a[1], c[2] - a[2]], dl = Math.hypot(d[0], d[1]);
      wrap(a, c, [0, -d[1] / dl, d[0] / dl], X, bh / 2, st.bt / 2, true, 0.09);
    }
  }
  return out;
}

function fairyPath(kind: string, L: number, W: number, pw: number, pd: number, m: ReturnType<typeof loftBedMetrics>, ceiling: number, st: { bl: number; bt: number; longOn: boolean; shortOn: boolean } = { bl: 0.45, bt: 0.08, longOn: true, shortOn: true }): V3[] {
  const hx = L / 2, hz = W / 2;
  const pts: V3[] = [];
  const swag = (a: V3, c: V3, sag: number, step = 0.06) => {
    const len = Math.hypot(c[0] - a[0], c[2] - a[2]);
    const n = Math.max(2, Math.round(len / step));
    for (let i = 0; i < n; i++) {
      const t = i / n;
      pts.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * Math.sin(Math.PI * t), a[2] + (c[2] - a[2]) * t]);
    }
  };
  const loop = (y: number, sag: number, o: number) => {
    const corners: V3[] = [[-hx - o, y, hz + o], [hx + o, y, hz + o], [hx + o, y, -hz - o], [-hx - o, y, -hz - o]];
    for (let i = 0; i < 4; i++) {
      const a = corners[i], c = corners[(i + 1) % 4];
      const len = Math.hypot(c[0] - a[0], c[2] - a[2]);
      const spans = Math.max(1, Math.round(len / 0.55));
      for (let k = 0; k < spans; k++) {
        const t0 = k / spans, t1 = (k + 1) / spans;
        swag([a[0] + (c[0] - a[0]) * t0, y, a[2] + (c[2] - a[2]) * t0], [a[0] + (c[0] - a[0]) * t1, y, a[2] + (c[2] - a[2]) * t1], sag);
      }
    }
  };
  if (kind === 'structure') {
    // straff entlang aller Säulen, Balken und Kopfbänder (an der Außenfläche geführt)
    const o = 0.012;
    const line = (a: V3, c: V3, step = 0.055) => {
      const len = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
      const n = Math.max(1, Math.round(len / step));
      for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t]); }
    };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) line([sx * (hx + o), 0.25, sz * (hz + o)], [sx * (hx + o), m.postTop - 0.02, sz * (hz + o)]);
    for (const sz of [-1, 1]) line([-hx, m.mattressTop - 0.06, sz * (hz + o)], [hx, m.mattressTop - 0.06, sz * (hz + o)]);
    for (const sx of [-1, 1]) line([sx * (hx + o), m.shortTop - 0.06, -hz + pd], [sx * (hx + o), m.shortTop - 0.06, hz - pd]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      if (st.longOn) {
        const zc = sz * (hz + o), xf = sx * (hx - pw);
        line([xf, m.longBottom - st.bl, zc], [xf - sx * st.bl, m.longBottom, zc]);
      }
      if (st.shortOn) {
        const xc = sx * (hx + o), zf = sz * (hz - pd);
        line([xc, m.shortBottom - st.bl, zf], [xc, m.shortBottom, zf - sz * st.bl]);
      }
    }
  }
  if (kind === 'frame' || kind === 'all') loop(m.mattressTop - 0.005, 0.07, 0.02);
  if (kind === 'under') loop(m.longBottom - 0.01, 0.05, -0.04);
  if (kind === 'posts' || kind === 'all') {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const cx = sx * (hx - pw / 2), cz = sz * (hz - pd / 2);
      const rx = pw / 2 + 0.012, rz = pd / 2 + 0.012;
      for (let y = 0.25; y < m.postTop - 0.02; y += 0.012) {
        const a = y * 9;
        pts.push([cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz]);
      }
    }
  }
  if (kind === 'canopy' || kind === 'all') {
    const y = ceiling - 0.03;
    const n = Math.max(3, Math.round(L / 0.35));
    for (let i = 0; i <= n; i++) {
      const x = -hx + (L * i) / n;
      swag([x, y, -hz], [x, y, hz], 0.22, 0.05);
    }
  }
  return pts;
}
