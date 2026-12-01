/**
 * Hochebene / Podest – z. B. über der Eingangstür als Fortsetzung des Hochbetts.
 * Gleiche Konstruktion wie das Bett (Buche 12 × 8), Unterkante über der Tür,
 * optional abgeschrägte Ecke passend zur Eingangsschräge.
 */
import type { V2, V3 } from '../../core/types';
import type { PartBuilder } from '../builder';
import type { FurnitureDef } from '../types';
import { bool, num, str } from '../types';
import type { ClearZone } from '../types';
import type { Params } from '../../core/types';
import { CURTAIN_FABRICS, curtainRun } from './curtain';
import { barrierPanel } from './barrier';
import { decoRow } from './deco';

const CLOSET_OPTS = [
  { value: 'none', label: 'Kein Schrank' },
  { value: 'hang', label: 'Kleiderstange (Gerüstrohr)' },
  { value: 'hangCrates', label: 'Kleiderstange + Obstkisten unten' },
  { value: 'hangShelf', label: 'Halb Stange, halb Fächer' },
  { value: 'shelves', label: 'Nur Fächer' },
];
const PANEL_MATS = [
  { value: 'formwork', label: 'Schalungsplatte gelb' },
  { value: 'plywood', label: 'Sperrholz' },
  { value: 'weatheredWood', label: 'Gerüstbohle / Altholz' },
  { value: 'beech', label: 'Buche wie das Bett' },
  { value: 'blackLacquer', label: 'Schwarz lackiert' },
];

/** Verlängerung der Ebene durch einen vorgesetzten Schrank */
function closetExt(p: Record<string, unknown>) {
  const on = str(p as never, 'closet', 'none') !== 'none';
  return on && str(p as never, 'closetWhere', 'extend') === 'extend' ? num(p as never, 'closetDepth', 0.55) : 0;
}

const CORNERS = [
  { value: 'none', label: 'Keine' },
  { value: 'frontRight', label: 'Vorne rechts' },
  { value: 'frontLeft', label: 'Vorne links' },
  { value: 'backRight', label: 'Hinten rechts' },
  { value: 'backLeft', label: 'Hinten links' },
];

/** Grundriss der Ebene (lokal) */
export function platformOutline(p: Record<string, unknown>): V2[] {
  const W = num(p as never, 'width'), D = num(p as never, 'depth');
  const cx = Math.min(num(p as never, 'chamferX'), W - 0.1), cz = Math.min(num(p as never, 'chamferZ'), D - 0.1);
  const hw = W / 2, hd = D / 2;
  const c = str(p as never, 'chamfer', 'none');
  const pts: V2[] = [];
  const corner = (x: number, z: number, key: string, before: V2, after: V2) => {
    if (c === key) { pts.push(before, after); } else pts.push([x, z]);
  };
  corner(-hw, -hd, 'backLeft', [-hw, -hd + cz], [-hw + cx, -hd]);
  corner(hw, -hd, 'backRight', [hw - cx, -hd], [hw, -hd + cz]);
  corner(hw, hd, 'frontRight', [hw, hd - cz], [hw - cx, hd]);
  corner(-hw, hd, 'frontLeft', [-hw + cx, hd], [-hw, hd - cz]);
  return pts;
}

/** x-Bereich der (konvexen) Ebene in einem z-Streifen, konservativ nach innen */
function xRange(poly: V2[], z0: number, z1: number): [number, number] {
  let lo = -Infinity, hi = Infinity;
  for (const z of [z0, z1]) {
    const xs: number[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if ((a[1] - z) * (b[1] - z) <= 0 && a[1] !== b[1]) xs.push(a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      else if (a[1] === z) xs.push(a[0]);
    }
    if (xs.length) { lo = Math.max(lo, Math.min(...xs)); hi = Math.min(hi, Math.max(...xs)); }
  }
  return [lo, hi];
}

export const platform: FurnitureDef = {
  type: 'platform',
  label: 'Hochebene',
  category: 'Stauraum',
  description: 'Zweite Ebene, z. B. über der Eingangstür als Fortsetzung des Hochbetts – zum Chillen oder Ablegen. Buche 12 × 8, Unterkante über der Tür, Ecke abschrägbar.',
  defaultName: 'Hochebene über der Tür',
  wallGap: 0,
  variants: [
    { group: 'Nutzung', label: 'Chill-Ebene', params: { surface: 'chill' } },
    { group: 'Nutzung', label: 'Ablage', params: { surface: 'storage' } },
    { group: 'Nutzung', label: 'Leer', params: { surface: 'boards' } },
    { group: 'Höhe', label: 'Über der Tür (232)', params: { topHeight: 2.32 } },
    { group: 'Höhe', label: 'Wie das Bett (212)', params: { topHeight: 2.12 } },
    { group: 'Schrank', label: 'Ohne', params: { closet: 'none' } },
    { group: 'Schrank', label: 'Bauplane + Gerüstrohr', params: { closet: 'hangCrates', closetFront: 'curtain', closetFabric: 'curtain_tarpBlue', closetPanel: 'formwork' } },
    { group: 'Schrank', label: 'Schalungsplatten-Türen', params: { closet: 'hangCrates', closetFront: 'doors', closetPanel: 'formwork' } },
    { group: 'Schrank', label: 'Offene Garderobe', params: { closet: 'hang', closetFront: 'open', closetPanel: 'weatheredWood' } },
    { group: 'Schrank', label: 'Halb hängen, halb Fächer', params: { closet: 'hangShelf', closetFront: 'curtain', closetFabric: 'curtain_linen', closetPanel: 'plywood' } },
    { group: 'Schrank', label: 'Nur Fächer', params: { closet: 'shelves', closetFront: 'open', closetPanel: 'plywood' } },
    { group: 'Schrankwand', label: 'Keine', params: { closetExtend: 0 } },
    { group: 'Schrankwand', label: 'Vor dem Bett + Stufe & Leiter', description: 'Schrank läuft vor dem Hochbett weiter, oben 40 cm Brüstung; am Ende eine Stufe mit Absperrgitter-Leiter', params: { closetExtend: 1.5, closetStepLen: 1.0, closetLadder: true, closetExtendHeight: 2.52 } },
    { group: 'Schrankwand', label: 'Vor dem Bett, durchgehend', params: { closetExtend: 1.5, closetStepLen: 0, closetExtendHeight: 2.52 } },
    { group: 'Schrankwand', label: 'Hoher Sichtschutz', params: { closetExtend: 1.5, closetStepLen: 1.0, closetLadder: true, closetExtendHeight: 2.75 } },
    { group: 'Bauweise', label: 'Rahmen mit Säulen', params: { construction: 'frame', topHeight: 2.32, postBackLeft: true, postBackRight: true } },
    { group: 'Bauweise', label: 'Platte 42 mm, keine Säule', description: '3-Schicht Fichte 42 mm, Querbalken am Bett + Balken vorne + Wandleisten. Rechnung: 2,9 mm unter 2 kN, 85 % Ausnutzung', params: { construction: 'plate', plateThickness: 0.042, plateMaterial: 'pine', topHeight: 2.162, plateRoomBeam: true, plateBedBeam: true, plateBackrest: false, plateHanger: false, postBackLeft: false, postBackRight: false, postFrontLeft: false, postFrontRight: false } },
    { group: 'Bauweise', label: 'Platte 27 mm + Lehne', description: 'Birke-Multiplex 27 mm, Balken 12 × 8 oben entlang der Schräge als Rückenlehne. Rechnung: 3,2 mm, 41 %', params: { construction: 'plate', plateThickness: 0.027, plateMaterial: 'plywood', topHeight: 2.147, plateRoomBeam: true, plateBedBeam: true, plateBackrest: true, plateHanger: false, postBackLeft: false, postBackRight: false, postFrontLeft: false, postFrontRight: false } },
    { group: 'Bauweise', label: 'Netz', description: 'Loftnetz an Augenschrauben in der Wand und an einem Rahmen aus Balken 12 × 8 vorne und an der Bettseite. Aufhängung auf 235 cm, damit es unter einer Person über der Tür bleibt (Rechnung: npm run plate)', params: { construction: 'net', topHeight: 2.35, netSag: 0.06, postBackLeft: false, postBackRight: false, postFrontLeft: false, postFrontRight: false } },
    { group: 'Bauweise', label: 'Netz-Ablage (Kissen)', description: 'Netz ohne Holzrahmen, Randseil an KALLAX, Wand und Bettrahmen – nur für Kissen und leichte Dinge', params: { construction: 'net', topHeight: 2.35, netSag: 0.08, netFrame: false, postBackLeft: false, postBackRight: false, postFrontLeft: false, postFrontRight: false } },
    { group: 'Bauweise', label: 'Platte 27 mm + 1 Abhängung', description: 'Birke-Multiplex 27 mm, eine Gewindestange M10 zur Decke über der Tür. Rechnung: 3,0 mm, 71 %', params: { construction: 'plate', plateThickness: 0.027, plateMaterial: 'plywood', topHeight: 2.147, plateRoomBeam: true, plateBedBeam: true, plateBackrest: false, plateHanger: true, postBackLeft: false, postBackRight: false, postFrontLeft: false, postFrontRight: false } },
    { group: 'Licht', label: 'Lichterkette', params: { fairy: true } },
    { group: 'Licht', label: 'Ohne', params: { fairy: false } },
  ],
  params: [
    { key: 'width', label: 'Breite', type: 'number', unit: 'cm', min: 0.6, max: 3.5, step: 0.01, default: 1.04, group: 'Maße' },
    { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.6, max: 3.5, step: 0.01, default: 1.62, group: 'Maße' },
    { key: 'topHeight', label: 'Oberkante Ebene', type: 'number', unit: 'cm', min: 1.6, max: 2.7, step: 0.01, default: 2.32, group: 'Maße', hint: 'Unterkante = Oberkante − Brett − Balken; Tür ist 210 cm hoch' },
    { key: 'chamfer', label: 'Abgeschrägte Ecke', type: 'select', default: 'frontRight', group: 'Form', options: CORNERS },
    { key: 'chamferX', label: 'Schräge in x', type: 'number', unit: 'cm', min: 0, max: 3, step: 0.01, default: 0.94, group: 'Form' },
    { key: 'chamferZ', label: 'Schräge in z', type: 'number', unit: 'cm', min: 0, max: 3, step: 0.01, default: 0.87, group: 'Form' },
    { key: 'postBackLeft', label: 'Säule hinten links', type: 'boolean', default: true, group: 'Stützen' },
    { key: 'postBackRight', label: 'Säule hinten rechts', type: 'boolean', default: true, group: 'Stützen' },
    { key: 'postFrontLeft', label: 'Säule vorne links', type: 'boolean', default: false, group: 'Stützen' },
    { key: 'postFrontRight', label: 'Säule vorne rechts', type: 'boolean', default: false, group: 'Stützen' },
    { key: 'braces', label: 'Kopfbänder an den Säulen', type: 'boolean', default: true, group: 'Stützen' },
    { key: 'ledgers', label: 'Wandauflager (rechts/vorne/Schräge)', type: 'boolean', default: true, group: 'Stützen', hint: 'Balken an der Wand verschraubt' },
    { key: 'surface', label: 'Nutzung', type: 'select', default: 'chill', group: 'Nutzung', options: [{ value: 'chill', label: 'Chill-Ebene (Matratze + Kissen)' }, { value: 'storage', label: 'Ablage (Kisten & Kram)' }, { value: 'boards', label: 'Leer' }] },
    { key: 'fairy', label: 'Lichterkette an der Kante', type: 'boolean', default: false, group: 'Nutzung' },
    { key: 'construction', label: 'Bauweise', type: 'select', default: 'frame', group: 'Bauweise', options: [{ value: 'frame', label: 'Rahmen aus Balken 12 × 8 mit Säulen' }, { value: 'plate', label: 'Eine Platte (ohne Säulen, auf Bett + Wand)' }, { value: 'net', label: 'Netz (Loftnetz, an Wand und Bett gespannt)' }], hint: 'Platte: Statik mit npm run plate prüfen' },
    { key: 'netSag', label: 'Netz-Durchhang (leer)', type: 'number', unit: 'cm', min: 0.02, max: 0.2, step: 0.01, default: 0.06, group: 'Bauweise', hint: 'Unter einer Person hängt es zusätzlich 10–15 cm durch' },
    { key: 'netFrame', label: 'Holzrahmen vorne/bettseitig', type: 'boolean', default: true, group: 'Bauweise', hint: 'Ohne Rahmen: Randseil direkt an KALLAX, Wand und Bettrahmen – nur als Ablage für Kissen u. Ä., nicht zum Draufliegen' },
    { key: 'netMesh', label: 'Maschenweite', type: 'number', unit: 'cm', min: 0.04, max: 0.2, step: 0.01, default: 0.1, group: 'Bauweise' },
    { key: 'netColor', label: 'Netzfarbe', type: 'select', default: 'cableBlack', group: 'Bauweise', options: [{ value: 'cableBlack', label: 'Schwarz' }, { value: 'linen_white', label: 'Weiß' }, { value: 'cableOrange', label: 'Orange (Baustelle)' }, { value: 'fabric_sage', label: 'Olivgrün' }] },
    { key: 'plateThickness', label: 'Plattenstärke', type: 'number', unit: 'cm', min: 0.018, max: 0.06, step: 0.001, default: 0.042, group: 'Bauweise' },
    { key: 'plateMaterial', label: 'Plattenmaterial', type: 'select', default: 'pine', group: 'Bauweise', options: [{ value: 'pine', label: '3-Schicht Fichte' }, { value: 'plywood', label: 'Birke-Multiplex' }, { value: 'formwork', label: 'Schalungsplatte gelb' }, { value: 'weatheredWood', label: 'Altholz' }] },
    { key: 'plateOverlap', label: 'Überstand aufs Bett', type: 'number', unit: 'cm', min: 0, max: 0.12, step: 0.01, default: 0, group: 'Bauweise' },
    { key: 'plateRoomBeam', label: 'Balken vorne (verlängert den Bett-Längsbalken bis zur Wand)', type: 'boolean', default: true, group: 'Bauweise' },
    { key: 'plateBedBeam', label: 'Kantholz 4 × 12 am Bett-Fußende (zwischen den Bettsäulen)', type: 'boolean', default: true, group: 'Bauweise', hint: 'Laut Rechnung nötig – trägt die bettseitige Kante' },
    { key: 'plateBackrest', label: 'Balken oben an der Schräge (Lehne, steift die Kante über der Tür aus)', type: 'boolean', default: false, group: 'Bauweise' },
    { key: 'plateHanger', label: 'Abhängung von der Decke über der Tür', type: 'boolean', default: false, group: 'Bauweise' },
    { key: 'ladder', label: 'Absperrgitter als Leiter', type: 'select', default: 'none', group: 'Zugang', options: [{ value: 'none', label: 'Keine' }, { value: 'back', label: 'Hochkant an der Hinterkante' }], hint: 'Einstieg über die Ebene, von dort ins Bett' },
    { key: 'ladderX', label: 'Leiter seitlich versetzt', type: 'number', unit: 'cm', min: -1.5, max: 1.5, step: 0.01, default: 0, group: 'Zugang' },
    { key: 'postShelves', label: 'Bretter zwischen den hinteren Säulen', type: 'boolean', default: false, group: 'Deko-Regal', hint: 'Offene Bretter für Deko – sichtbar vom Eingang und durch das Gitter' },
    { key: 'postShelfLevels', label: 'Höhen (cm)', type: 'text', default: '40, 80, 120, 155', group: 'Deko-Regal' },
    { key: 'postShelfDepth', label: 'Tiefe', type: 'number', unit: 'cm', min: 0.1, max: 0.4, step: 0.01, default: 0.2, group: 'Deko-Regal' },
    { key: 'postShelfMaterial', label: 'Material', type: 'select', default: 'weatheredWood', group: 'Deko-Regal', options: PANEL_MATS },
    { key: 'closet', label: 'Eingebauter Schrank', type: 'select', default: 'none', group: 'Schrank', options: CLOSET_OPTS, hint: 'Schrank als Teil der Konstruktion: Säulen = Schrankecken, Ebene = Schrankdeckel' },
    { key: 'closetWhere', label: 'Lage', type: 'select', default: 'extend', group: 'Schrank', options: [{ value: 'extend', label: 'Vor der Ebene (Ebene wird um die Schranktiefe länger)' }, { value: 'under', label: 'Unter der Ebene (an der Hinterkante)' }] },
    { key: 'closetDepth', label: 'Schranktiefe', type: 'number', unit: 'cm', min: 0.3, max: 0.7, step: 0.01, default: 0.55, group: 'Schrank', hint: 'Kleiderbügel brauchen ca. 50–55 cm' },
    { key: 'closetOpen', label: 'Öffnung zur', type: 'select', default: 'entry', group: 'Schrank', options: [{ value: 'entry', label: 'Eingangsseite (Diele)' }, { value: 'room', label: 'Raumseite' }] },
    { key: 'closetFront', label: 'Front', type: 'select', default: 'curtain', group: 'Schrank', options: [{ value: 'curtain', label: 'Vorhang / Plane' }, { value: 'doors', label: 'Drehtüren (Schalungsplatte)' }, { value: 'open', label: 'Offen' }] },
    { key: 'closetFabric', label: 'Vorhangstoff', type: 'select', default: 'curtain_tarpBlue', group: 'Schrank', options: CURTAIN_FABRICS },
    { key: 'closetClosed', label: 'Vorhang zugezogen', type: 'number', unit: '', min: 0, max: 1, step: 0.05, default: 0.85, group: 'Schrank', slider: true },
    { key: 'closetPanel', label: 'Seiten & Rückwand', type: 'select', default: 'formwork', group: 'Schrank', options: PANEL_MATS },
    { key: 'closetBackShelf', label: 'Rückwand außen als Regal', type: 'boolean', default: true, group: 'Schrank', hint: 'Flache Bretter auf der Außenseite der Rückwand (Bücher, Deko)' },
    { key: 'closetFill', label: 'Kleidung zeigen', type: 'boolean', default: true, group: 'Schrank' },
    { key: 'closetExtend', label: 'Schrankwand verlängern', type: 'number', unit: 'cm', min: 0, max: 2.3, step: 0.01, default: 0, group: 'Schrankwand vor dem Bett', hint: 'Schrank läuft seitlich weiter, z. B. vor dem Hochbett entlang – oben als Brüstung (Geländer & Sichtschutz)' },
    { key: 'closetExtendSide', label: 'Richtung', type: 'select', default: 'left', group: 'Schrankwand vor dem Bett', options: [{ value: 'left', label: 'Links' }, { value: 'right', label: 'Rechts' }] },
    { key: 'closetExtendHeight', label: 'Höhe Brüstung', type: 'number', unit: 'cm', min: 1.0, max: 2.9, step: 0.01, default: 2.52, group: 'Schrankwand vor dem Bett', hint: 'Matratzenoberkante 212 cm → 252 cm = 40 cm Geländer' },
    { key: 'closetStepLen', label: 'Stufe am Ende (Breite)', type: 'number', unit: 'cm', min: 0, max: 1.5, step: 0.01, default: 0, group: 'Schrankwand vor dem Bett', hint: 'Niedrigerer Abschnitt zum Einsteigen ins Bett' },
    { key: 'closetStepHeight', label: 'Höhe Stufe', type: 'number', unit: 'cm', min: 1.0, max: 2.5, step: 0.01, default: 2.12, group: 'Schrankwand vor dem Bett' },
    { key: 'closetLadder', label: 'Absperrgitter als Leiter vor der Stufe', type: 'boolean', default: true, group: 'Schrankwand vor dem Bett' },
  ],
  build(p, b, ctx) {
    const ext = closetExt(p);
    if (ext > 0) b.sub([0, 0, -ext / 2], 0, (s) => buildPlatform({ ...p, depth: num(p, 'depth') + ext }, s, ctx?.ceiling));
    else buildPlatform(p, b, ctx?.ceiling);
  },
  clearZones(p) {
    const ext = closetExt(p);
    const pe = { ...p, depth: num(p, 'depth') + ext };
    return closetZones(pe).map((z) => ({ ...z, polygon: z.polygon.map(([x, zz]) => [x, zz - ext / 2] as V2) }));
  },
  accessPoints(p) {
    const lad: { label: string; pos: V2 }[] = [];
    if (str(p, 'ladder', 'none') === 'back') {
      const hd0 = (num(p, 'depth') + closetExt(p)) / 2;
      lad.push({ label: 'Leiter Hochebene', pos: [num(p, 'ladderX'), -hd0 - 0.6 - closetExt(p) / 2] });
    }
    if (str(p, 'closet', 'none') === 'none') return lad;
    const ext = closetExt(p);
    const hd = (num(p, 'depth') + ext) / 2, cd = num(p, 'closetDepth');
    const z = str(p, 'closetOpen') === 'room' ? -hd - 0.5 : -hd + cd + 0.45;
    const out: { label: string; pos: V2 }[] = [{ label: 'Schrank (Hochebene)', pos: [0, z - ext / 2] }];
    const e = closetExtGeom({ ...p, depth: num(p, 'depth') + ext });
    if (e && e.stepLen > 0.05 && bool(p, 'closetLadder')) out.push({ label: 'Leiter (Schrankwand)', pos: [(e.xs + e.xo) / 2, e.zRoom + e.roomDir * 0.6 - ext / 2] });
    return [...lad, ...out];
  },
  lights(p) {
    if (!bool(p, 'fairy')) return [];
    const top = num(p, 'topHeight');
    return [{ pos: [0, top - 0.3, -closetExt(p) / 2], color: 0xffc271, intensity: 0.6, distance: 2.6, group: 'ambient', glow: 'fairy', anim: { pattern: 'pulse', speed: 0.3, phase: 0 } }];
  },
};

function buildPlatform(p: Params, b: PartBuilder, ceiling = 3.02) {
    const top = num(p, 'topHeight');
    const plate = str(p, 'construction', 'frame') === 'plate';
    const net = str(p, 'construction', 'frame') === 'net';
    const bt = 0.08, bh = 0.12, boardT = plate ? num(p, 'plateThickness', 0.042) : net ? 0 : 0.022;
    const beamTop = top - boardT, beamBot = plate ? beamTop : net ? top - num(p, 'netSag', 0.06) - 0.03 : beamTop - bh;
    const poly = platformOutline(p);
    const W = num(p, 'width'), D = num(p, 'depth');
    const hw = W / 2, hd = D / 2;
    // Platte liegt auf der Bettseite ein Stück auf dem Querbalken auf
    const ov = plate ? num(p, 'plateOverlap', 0.08) : 0;
    const deckPoly: V2[] = ov > 0 ? poly.map(([x, z]) => [x <= -hw + 1e-6 ? x - ov : x, z] as V2) : poly;

    // Kollision: Deck in Streifen (Schräge konservativ)
    const strips = 6;
    for (let i = 0; i < strips; i++) {
      const z0 = -hd + (D * i) / strips, z1 = -hd + (D * (i + 1)) / strips;
      const [x0, x1] = xRange(poly, z0 + 1e-4, z1 - 1e-4);
      if (x1 > x0) b.collider([x0, beamBot, z0], [x1, top, z1], 'Hochebene');
    }
    // Brettlage bzw. eine durchgehende Platte (beim Netz keine)
    if (!net) b.mesh(() => {
      return extrudePoly(deckPoly, boardT);
    }, plate ? str(p, 'plateMaterial', 'pine') : 'plywood', [0, beamTop, 0], [-Math.PI / 2, 0, 0]);
    if (plate) buildPlateParts(p, b, poly, beamTop, top, ceiling);
    if (net) buildNetParts(p, b, poly, top);
    // Randbalken entlang der Kontur (nach innen versetzt)
    for (let i = 0; i < (plate || net ? 0 : poly.length); i++) {
      const a = poly[i], c = poly[(i + 1) % poly.length];
      const dx = c[0] - a[0], dz = c[1] - a[1];
      const L = Math.hypot(dx, dz);
      if (L < 0.05) continue;
      const n: V2 = [-dz / L, dx / L]; // links der Kante = innen (Kontur gegen den Uhrzeigersinn in x/z)
      const off = bt / 2;
      const p0: V3 = [a[0] + n[0] * off, (beamTop + beamBot) / 2, a[1] + n[1] * off];
      const p1: V3 = [c[0] + n[0] * off, (beamTop + beamBot) / 2, c[1] + n[1] * off];
      b.beam(p0, p1, bt, bh, 'beech', { tag: 'Balken', collide: false });
    }
    // Querbalken (Lager für die Bretter)
    for (let x = -hw + 0.4; x < (plate || net ? -hw : hw - 0.2); x += 0.4) {
      const [z0, z1] = zRange(poly, x);
      if (z1 - z0 > 0.2) b.box([x - 0.03, beamBot + 0.02, z0 + bt], [x + 0.03, beamTop, z1 - bt], 'beech', { collide: false, grain: 'z' });
    }
    // Säulen 12 × 8 und Kopfbänder
    const posts: [string, number, number][] = [['postBackLeft', -1, -1], ['postBackRight', 1, -1], ['postFrontLeft', -1, 1], ['postFrontRight', 1, 1]];
    for (const [k, sx, sz] of posts) {
      if (!bool(p, k)) continue;
      const x0 = sx < 0 ? -hw : hw - 0.12, z0 = sz < 0 ? -hd : hd - 0.08;
      b.box([x0, 0, z0], [x0 + 0.12, beamBot, z0 + 0.08], 'beech', { tag: 'Säule', grain: 'y', radius: 0.004 });
      if (bool(p, 'braces') && !plate && !net && !(sz < 0 && str(p, 'closet', 'none') !== 'none')) {
        const bl = 0.4;
        const xc = sx * (hw - 0.06), zc = sz * (hd - 0.04);
        b.beam([xc - sx * 0.06, beamBot - bl, zc], [xc - sx * (bl + 0.06), beamBot + 0.01, zc], 0.08, 0.12, 'beech', { tag: 'Kopfband' });
        b.beam([xc, beamBot - bl, zc - sz * 0.04], [xc, beamBot + 0.01, zc - sz * (bl + 0.04)], 0.08, 0.12, 'beech', { tag: 'Kopfband' });
      }
    }
    // Deko-Bretter zwischen den hinteren Säulen
    if (bool(p, 'postShelves') && str(p, 'closet', 'none') === 'none') {
      const lv = str(p, 'postShelfLevels', '').split(/[,;\s]+/).map((v) => parseFloat(v) / 100).filter((v) => v > 0.05 && v < beamBot - 0.15).sort((a, c) => a - c);
      const sd = num(p, 'postShelfDepth', 0.2), sm = str(p, 'postShelfMaterial', 'weatheredWood');
      const x0 = -hw + 0.12, x1 = hw - 0.12, z0 = -hd, z1 = -hd + sd;
      const braceLow = bool(p, 'braces') && !plate && !net ? beamBot - 0.44 : beamBot - 0.04;
      const R = rng(53);
      lv.forEach((y, i) => {
        b.box([x0, y, z0], [x1, y + 0.025, z1], sm, { tag: 'Regal', grain: 'x' });
        const next = i < lv.length - 1 ? lv[i + 1] : braceLow;
        decoRow(b, 'x', x0, x1, (z0 + z1) / 2, sd, y + 0.025, next - y - 0.03, R);
      });
      // Leisten an den Säulen als Auflager
      if (b.three) for (const x of [x0, x1 - 0.02]) for (const y of lv) b.box([x, y - 0.03, z0 + 0.01], [x + 0.02, y, z1 - 0.01], 'beech', { collide: false });
    }
    // Absperrgitter als Leiter an der Hinterkante
    if (str(p, 'ladder', 'none') === 'back') {
      const BL = 2.0, BH = 1.0;
      b.subRot([num(p, 'ladderX'), BL / 2, -hd - 0.035], [0, 0, Math.PI / 2], (s) => barrierPanel(s, BL, BH, 'Leiter'));
    }
    // Wandauflager (sichtbar, unter dem Randbalken an Wänden)
    if (bool(p, 'ledgers') && b.three && !plate && !net) {
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], c = poly[(i + 1) % poly.length];
        const mid: V2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
        // nur Kanten rechts, vorne oder Schräge (typisch an der Wand)
        if (!(mid[0] > hw * 0.5 || mid[1] > hd * 0.5)) continue;
        const dx = c[0] - a[0], dz = c[1] - a[1];
        const L = Math.hypot(dx, dz);
        if (L < 0.1) continue;
        const n: V2 = [-dz / L, dx / L];
        b.beam([a[0] + n[0] * 0.03, beamBot - 0.05, a[1] + n[1] * 0.03], [c[0] + n[0] * 0.03, beamBot - 0.05, c[1] + n[1] * 0.03], 0.05, 0.1, 'beech', { collide: false });
      }
    }
    // Nutzung
    const surf = net ? 'net' : str(p, 'surface', 'chill');
    if (b.three && surf === 'chill') {
      const inset = 0.06;
      b.mesh(() => extrudePoly(shrink(poly, inset), 0.12, 0.04), 'fabric_charcoal', [0, top, 0], [-Math.PI / 2, 0, 0]);
      const R = rng(7);
      const pillows = ['fabric_rust', 'fabric_boucle', 'fabric_sage', 'fabric_teddy'];
      for (let i = 0; i < 4; i++) {
        const x = -hw + 0.25 + R() * (W - 0.6), z = -hd + 0.25 + i * (D - 0.5) / 3;
        if (!insidePoly([x, z], shrink(poly, 0.2))) continue;
        b.box([x - 0.22, top + 0.12, z - 0.18], [x + 0.22, top + 0.3, z + 0.18], pillows[i % pillows.length], { collide: false, radius: 0.06, segments: 4 });
      }
    } else if (b.three && surf === 'storage') {
      const R = rng(11);
      for (let i = 0; i < 6; i++) {
        const x = -hw + 0.2 + R() * (W - 0.4), z = -hd + 0.2 + R() * (D - 0.4);
        if (!insidePoly([x, z], shrink(poly, 0.2))) continue;
        const w = 0.3 + R() * 0.15, h = 0.2 + R() * 0.15;
        b.box([x - w / 2, top, z - 0.18], [x + w / 2, top + h, z + 0.18], R() < 0.5 ? 'crateWood' : 'fabric_charcoal', { collide: false, radius: 0.005 });
      }
    }
    if (bool(p, 'fairy') && b.three) {
      const pts: V3[] = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], c = poly[(i + 1) % poly.length];
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
        const n = Math.max(2, Math.round(L / 0.06));
        for (let k = 0; k < n; k++) {
          const t = k / n;
          pts.push([a[0] + (c[0] - a[0]) * t, beamBot - 0.05 * Math.sin(Math.PI * ((t * L) % 0.5) / 0.5), a[1] + (c[1] - a[1]) * t]);
        }
      }
      b.bulbs(pts, 0.0075, { id: 'fairy', colors: [0xffc271], pattern: 'twinkle', speed: 0.6 });
    }
    buildCloset(p, b, beamBot);
    buildClosetExt(p, b);
}

// ---------------------------------------------------------------------------
// Eingebauter Schrank: die Säulen der Ebene sind die Schrankecken, die Ebene ist der Deckel
// ---------------------------------------------------------------------------
/** Netz-Bauweise: Loftnetz mit Randseil, an Augenschrauben (Wand) und den Bett-Fußsäulen gespannt */
function buildNetParts(p: Params, b: PartBuilder, poly: V2[], top: number) {
  const sag = num(p, 'netSag', 0.06), mesh = Math.max(0.04, num(p, 'netMesh', 0.1));
  const col = str(p, 'netColor', 'cableBlack');
  const xs = poly.map((q) => q[0]), zs = poly.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const yAt = (x: number, z: number) => {
    const u = (x - x0) / (x1 - x0), v = (z - z0) / (z1 - z0);
    return top - sag * 16 * u * (1 - u) * v * (1 - v);
  };
  // Netzfäden diagonal (Rautenmaschen)
  if (b.three) {
    for (const dir of [1, -1]) {
      for (let c = -3; c <= 3; c += mesh) {
        // Linie z = dir * x + c, Schnitt mit dem (konvexen) Polygon
        const ts: number[] = [];
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i], e = poly[(i + 1) % poly.length];
          const fa = a[1] - dir * a[0] - c, fe = e[1] - dir * e[0] - c;
          if (fa * fe <= 0 && fa !== fe) ts.push(a[0] + (e[0] - a[0]) * (fa / (fa - fe)));
        }
        if (ts.length < 2) continue;
        const xa = Math.min(...ts), xb = Math.max(...ts);
        const n = Math.max(1, Math.round(((xb - xa) * Math.SQRT2) / 0.1));
        let prev: V3 | null = null;
        for (let k = 0; k <= n; k++) {
          const x = xa + ((xb - xa) * k) / n, z = dir * x + c;
          const pt: V3 = [x, yAt(x, z), z];
          if (prev) b.beam(prev, pt, 0.006, 0.006, col, { collide: false });
          prev = pt;
        }
      }
    }
    // Randseil und Augenschrauben
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], e = poly[(i + 1) % poly.length];
      const L = Math.hypot(e[0] - a[0], e[1] - a[1]);
      if (L < 0.03) continue;
      b.beam([a[0], top, a[1]], [e[0], top, e[1]], 0.016, 0.016, col, { collide: false });
      const n = Math.max(1, Math.round(L / 0.3));
      for (let k = 0; k <= n; k++) {
        const x = a[0] + ((e[0] - a[0]) * k) / n, z = a[1] + ((e[1] - a[1]) * k) / n;
        b.box([x - 0.015, top - 0.015, z - 0.015], [x + 0.015, top + 0.015, z + 0.015], 'galvanized', { collide: false, radius: 0.006 });
      }
    }
    // Rahmen an den freien Seiten (über der Tür, Unterkante 2,22 m): vorne bis zur Wand und an der Bettseite zwischen den Fußsäulen
  }
  if (bool(p, 'netFrame')) {
    const W = num(p, 'width'), D = num(p, 'depth'), hw = W / 2, hd = D / 2;
    b.box([-hw, top - 0.08, -hd], [hw, top, -hd + 0.12], 'beech', { tag: 'Netzrahmen', grain: 'x', radius: 0.003 });
    b.box([-hw, top - 0.08, -hd], [-hw + 0.12, top, hd - 0.03], 'beech', { tag: 'Netzrahmen', grain: 'z', radius: 0.003 });
    if (b.three) for (const z of [-hd + 0.04, hd - 0.12]) b.box([-hw, 2.12, z], [-hw + 0.12, top - 0.08, z + 0.08], 'beech', { collide: false, grain: 'y' });
  }
  if (b.three) {
    // Ein paar Kissen im Netz
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (const [dx, dz, m] of [[-0.15, -0.25, 'fabric_rust'], [0.12, 0.15, 'fabric_teddy']] as [number, number, string][]) {
      const x = cx + dx, z = cz + dz;
      b.box([x - 0.22, yAt(x, z), z - 0.18], [x + 0.22, yAt(x, z) + 0.16, z + 0.18], m, { collide: false, radius: 0.06, segments: 4 });
    }
  }
}

/** Zusätzliche Teile der Platten-Bauweise: Balken, Wandleisten, Lehne, Abhängung */
function buildPlateParts(p: Params, b: PartBuilder, poly: V2[], bot: number, top: number, ceiling: number) {
  const W = num(p, 'width'), D = num(p, 'depth');
  const hw = W / 2, hd = D / 2;
  const cx = Math.min(num(p, 'chamferX'), W - 0.1), cz = Math.min(num(p, 'chamferZ'), D - 0.1);
  // Balken vorne: verlängert den Längsbalken des Betts bis zur Wand (Balkenschuh an der Wand)
  if (bool(p, 'plateRoomBeam')) {
    b.box([-hw, bot - 0.12, -hd], [hw, bot, -hd + 0.08], 'beech', { tag: 'Balken', grain: 'x', radius: 0.003 });
    if (b.three) b.box([hw - 0.005, bot - 0.13, -hd - 0.01], [hw, bot + 0.01, -hd + 0.09], 'galvanized', { collide: false });
  }
  // Kantholz 4 × 12 zwischen den Fußsäulen des Betts (Balkenschuhe an den Säulen), bündig mit der Säulen-Außenkante.
  // Mehr Platz gibt es nicht: innen liegt die Matratze, außen beginnt der Schwenkbereich der Eingangstür.
  if (bool(p, 'plateBedBeam')) b.box([-hw - 0.04, bot - 0.12, -hd + 0.07], [-hw, bot, hd - 0.08], 'beech', { tag: 'Balken', grain: 'z', radius: 0.002 });
  if (!b.three) return;
  // Wandleisten: rechte Wand und zwei kurze Stücke an der Schräge neben der Tür
  b.box([hw - 0.05, bot - 0.08, -hd + 0.08], [hw, bot, hd - cz], 'beech', { collide: false, grain: 'z' });
  const A: V2 = [hw, hd - cz], B: V2 = [hw - cx, hd];
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
  const u: V2 = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], n: V2 = [-u[1], u[0]];
  const on = (s: number, off: number): V3 => [A[0] + u[0] * s - n[0] * off, 0, A[1] + u[1] * s - n[1] * off];
  for (const [s0, s1] of [[0.02, 0.14], [L - 0.14, L - 0.02]]) {
    const a = on(s0, 0.025), c = on(s1, 0.025);
    b.beam([a[0], bot - 0.04, a[2]], [c[0], bot - 0.04, c[2]], 0.04, 0.08, 'beech', { collide: false });
  }
  // Lehne: Balken 12 × 8 hochkant oben auf der Platte entlang der Schräge
  if (bool(p, 'plateBackrest')) {
    const a = on(0.02, 0.07), c = on(L - 0.02, 0.07);
    b.beam([a[0], top + 0.06, a[2]], [c[0], top + 0.06, c[2]], 0.08, 0.12, 'beech', { tag: 'Lehne' });
    const m = on(L / 2, 0.2);
    b.beam([m[0] - u[0] * 0.4, top + 0.2, m[2] - u[1] * 0.4], [m[0] + u[0] * 0.4, top + 0.2, m[2] + u[1] * 0.4], 0.16, 0.3, 'fabric_rust', { collide: false });
  }
  // Abhängung: Gewindestange M10 von der Decke an die Kante über der Tür
  if (bool(p, 'plateHanger')) {
    const m = on(L / 2, 0.06);
    b.cylinder([m[0], (top + ceiling) / 2, m[2]], 0.005, ceiling - top, 'galvanized', { collide: false, seg: 10 });
    b.box([m[0] - 0.05, top, m[2] - 0.05], [m[0] + 0.05, top + 0.008, m[2] + 0.05], 'galvanized', { collide: false });
    b.box([m[0] - 0.05, ceiling - 0.008, m[2] - 0.05], [m[0] + 0.05, ceiling, m[2] + 0.05], 'galvanized', { collide: false });
  }
  void poly;
}

function closetGeom(p: Params) {
  const W = num(p, 'width'), D = num(p, 'depth');
  const hw = W / 2, hd = D / 2;
  const cd = Math.min(num(p, 'closetDepth', 0.55), D - 0.2);
  const room = str(p, 'closetOpen', 'entry') === 'room';
  const zA = -hd, zB = -hd + cd;
  const top = num(p, 'topHeight');
  const beamBot = top - 0.022 - 0.12;
  return { hw, hd, cd, zA, zB, zOpen: room ? zA : zB, zBack: room ? zB : zA, dir: room ? -1 : 1, beamBot };
}

function closetZones(p: Params): ClearZone[] {
  if (str(p, 'closet', 'none') === 'none' || str(p, 'closetFront') !== 'doors') return [];
  const g = closetGeom(p);
  const fw = g.hw - 0.12;
  const zones: ClearZone[] = [];
  for (const sx of [-1, 1]) {
    const hx = sx * (g.hw - 0.12);
    const poly: V2[] = [[hx, g.zOpen]];
    for (let k = 0; k <= 8; k++) {
      const a = (k / 8) * (Math.PI / 2);
      poly.push([hx - sx * Math.cos(a) * fw, g.zOpen + g.dir * Math.sin(a) * fw]);
    }
    zones.push({ label: `Schranktür ${sx < 0 ? 'links' : 'rechts'}`, polygon: poly, yMin: 0.06, yMax: g.beamBot - 0.02 });
  }
  return zones;
}

const GARMENTS = ['fabric_charcoal', 'linen_sand', 'fabric_rust', 'linen_white', 'fabric_sage', 'armyGreen', 'linen_grey', 'curtain_black', 'fabric_teddy', 'linen_rust'];

function buildCloset(p: Params, b: PartBuilder, beamBot: number) {
  const kind = str(p, 'closet', 'none');
  if (kind === 'none') return;
  const g = closetGeom(p);
  const { hw, zA, zB, zOpen, zBack, dir } = g;
  const mat = str(p, 'closetPanel', 'formwork');
  const pt = 0.018;
  const R = rng(29);

  // Ganzer Schrankkörper als ein Hindernis
  b.collider([-hw, 0, zA], [hw, beamBot, zB], 'Schrank');

  // Ecksäulen 12 × 8 (die hinteren Säulen der Ebene sind die äußeren Ecken)
  for (const sx of [-1, 1]) {
    const x0 = sx < 0 ? -hw : hw - 0.12;
    b.box([x0, 0, zB - 0.08], [x0 + 0.12, beamBot, zB], 'beech', { tag: 'Säule', grain: 'y', radius: 0.004, collide: false });
    const k = sx < 0 ? 'postBackLeft' : 'postBackRight';
    if (!bool(p, k)) b.box([x0, 0, zA], [x0 + 0.12, beamBot, zA + 0.08], 'beech', { tag: 'Säule', grain: 'y', radius: 0.004, collide: false });
    // Seitenwand zwischen den Säulen
    b.box([sx < 0 ? -hw : hw - pt, 0, zA + 0.08], [sx < 0 ? -hw + pt : hw, beamBot, zB - 0.08], mat, { collide: false, grain: 'y' });
  }
  // Rückwand und Boden
  const bz0 = zBack === zA ? zA : zB - pt;
  b.box([-hw + 0.12, 0, bz0], [hw - 0.12, beamBot, bz0 + pt], mat, { collide: false, grain: 'y' });
  b.box([-hw + pt, 0, zA + 0.02], [hw - pt, 0.025, zB - 0.02], mat, { collide: false, grain: 'x' });

  // Innenleben
  const zc = (zA + zB) / 2;
  const railY = beamBot - 0.17;
  const inner0 = -hw + pt, inner1 = hw - pt;
  const shelfAt = (u0: number, u1: number, levels: number[]) => {
    for (const y of levels) {
      if (y > beamBot - 0.06) continue;
      b.box([u0, y, zA + 0.03], [u1, y + 0.022, zB - 0.03], mat, { collide: false, grain: 'x' });
      if (b.three && bool(p, 'closetFill')) {
        // gefaltete Stapel
        let u = u0 + 0.03;
        while (u < u1 - 0.3) {
          const w = 0.26 + R() * 0.06, h = 0.08 + R() * 0.14;
          b.box([u, y + 0.022, zc - 0.15], [u + w, y + 0.022 + h, zc + 0.15], GARMENTS[Math.floor(R() * GARMENTS.length)], { collide: false, radius: 0.012, segments: 2 });
          u += w + 0.04 + R() * 0.05;
        }
      }
    }
  };
  const rail = (u0: number, u1: number, minY: number) => {
    b.cylinder([(u0 + u1) / 2, railY, zc], 0.0165, u1 - u0, 'galvanized', { axis: 'x', collide: false });
    for (const u of [u0, u1]) b.box([u - 0.02, railY - 0.03, zc - 0.03], [u + 0.02, railY + 0.03, zc + 0.03], 'galvanized', { collide: false });
    if (!b.three || !bool(p, 'closetFill')) return;
    let u = u0 + 0.05;
    while (u < u1 - 0.05) {
      const th = 0.025 + R() * 0.04;
      const len = Math.min(railY - 0.08 - minY, 0.55 + R() * 0.6);
      b.box([u - 0.004, railY - 0.06, zc - 0.002], [u + 0.004, railY + 0.02, zc + 0.002], 'blackMetal', { collide: false });
      b.box([u - th / 2, railY - 0.06 - len, zc - 0.21], [u + th / 2, railY - 0.05, zc + 0.21], GARMENTS[Math.floor(R() * GARMENTS.length)], { collide: false, radius: 0.01, segments: 2 });
      u += th + 0.012 + R() * 0.03;
    }
  };
  if (kind === 'hang') rail(inner0, inner1, 0.15);
  else if (kind === 'hangCrates') {
    rail(inner0, inner1, 0.66);
    // Obstkisten unten, zwei nebeneinander, zwei hoch
    const cw = (inner1 - inner0 - 0.04) / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const x0 = inner0 + 0.01 + i * (cw + 0.02), y0 = 0.025 + j * 0.31;
      b.box([x0, y0, zA + 0.1], [x0 + cw, y0 + 0.3, zB - 0.1], 'crateWood', { collide: false, radius: 0.004 });
    }
  } else if (kind === 'hangShelf') {
    const split = inner0 + (inner1 - inner0) * 0.55;
    rail(inner0, split - pt, 0.15);
    b.box([split - pt, 0.025, zA + 0.02], [split, beamBot, zB - 0.02], mat, { collide: false, grain: 'y' });
    shelfAt(split, inner1, [0.38, 0.76, 1.14, 1.52, 1.9]);
  } else if (kind === 'shelves') {
    shelfAt(inner0, inner1, [0.4, 0.8, 1.2, 1.6, 2.0]);
  }

  // Front
  const front = str(p, 'closetFront', 'curtain');
  if (front === 'curtain') {
    const zf = zOpen + dir * 0.035;
    curtainRun(b, [-hw + 0.02, 0, zf], [hw - 0.02, 0, zf], beamBot - 0.04, 0.04, num(p, 'closetClosed', 0.85), str(p, 'closetFabric', 'curtain_tarpBlue'), { tag: 'Vorhang' });
  } else if (front === 'doors') {
    const fw = hw - 0.12 - 0.003;
    const z0 = dir > 0 ? zOpen : zOpen - pt, z1 = z0 + pt;
    for (const sx of [-1, 1]) {
      const xa = sx < 0 ? -hw + 0.12 : 0.003, xb = xa + fw;
      b.box([xa, 0.04, z0], [xb, beamBot - 0.02, z1], mat, { collide: false, grain: 'y', radius: 0.002 });
      const hx = sx < 0 ? xb - 0.04 : xa + 0.04;
      b.box([hx - 0.008, 0.95, dir > 0 ? z1 : z0 - 0.03], [hx + 0.008, 1.15, dir > 0 ? z1 + 0.03 : z0], 'blackMetal', { collide: false });
    }
  }

  // Außenseite der Rückwand: flaches Regal
  if (bool(p, 'closetBackShelf')) {
    const out = -dir;
    const zw = zBack === zA ? zA : zB;
    const sd = 0.11;
    const za = out < 0 ? zw - sd : zw, zb = out < 0 ? zw : zw + sd;
    for (const y of [1.1, 1.45, 1.8]) {
      b.box([-hw + 0.14, y, za], [hw - 0.14, y + 0.02, zb], mat === 'formwork' ? 'weatheredWood' : mat, { tag: 'Regal', grain: 'x' });
      if (!b.three) continue;
      let u = -hw + 0.17;
      while (u < hw - 0.2) {
        if (R() < 0.15) { u += 0.1; continue; }
        const bw = 0.02 + R() * 0.03, bh = 0.15 + R() * 0.12;
        b.box([u, y + 0.02, za + 0.01], [u + bw, y + 0.02 + bh, zb - 0.01], `book_${'abcde'[Math.floor(R() * 5)]}`, { collide: false });
        u += bw + 0.003;
      }
    }
  }
}

/** Geometrie der seitlichen Schrankverlängerung (Schrankwand vor dem Bett) */
export function closetExtGeom(p: Params) {
  const ext = str(p, 'closet', 'none') === 'none' ? 0 : num(p, 'closetExtend', 0);
  if (ext < 0.2) return null;
  const g = closetGeom(p);
  const sx = str(p, 'closetExtendSide', 'left') === 'left' ? -1 : 1;
  const xi = sx * g.hw, xo = sx * (g.hw + ext);
  const stepLen = Math.min(ext - 0.2, num(p, 'closetStepLen', 0));
  const zB2 = g.zB - 0.02; // etwas Luft zum Bettgestell dahinter
  const zRoom = g.dir > 0 ? g.zA : zB2, roomDir = -g.dir;
  return { ...g, ext, sx, xi, xo, stepLen, zB2, zRoom, roomDir, h1: num(p, 'closetExtendHeight', 2.52), h2: num(p, 'closetStepHeight', 2.12), xs: xo - sx * stepLen };
}

function buildClosetExt(p: Params, b: PartBuilder) {
  const e = closetExtGeom(p);
  if (!e) return;
  const { sx, xi, xo, xs, zA, zB2, h1, h2, stepLen } = e;
  const mat = str(p, 'closetPanel', 'formwork');
  const pt = 0.018;
  const R = rng(41);
  const lo = (a: number, c: number) => Math.min(a, c), hi = (a: number, c: number) => Math.max(a, c);
  const kind = str(p, 'closet');
  // Abschnitte: Brüstung (hoch) und Stufe (Höhe Matratze) am äußeren Ende
  const sections: { a: number; c: number; h: number; tag: string }[] = [{ a: lo(xi, xs), c: hi(xi, xs), h: h1, tag: 'Schrankwand' }];
  if (stepLen > 0.05) sections.push({ a: lo(xs, xo), c: hi(xs, xo), h: h2, tag: 'Stufe' });
  for (const s of sections) {
    b.collider([s.a, 0, zA], [s.c, s.h, zB2], s.tag);
    // Deckel aus Gerüstbohle
    b.box([s.a, s.h - 0.03, zA], [s.c, s.h, zB2], 'weatheredWood', { collide: false, grain: 'x', radius: 0.003 });
    // Rückwand zum Raum (bzw. zur Öffnungs-Gegenseite)
    const zb0 = e.dir > 0 ? zA : zB2 - pt;
    b.box([s.a, 0, zb0], [s.c, s.h - 0.03, zb0 + pt], mat, { collide: false, grain: 'y' });
    // Boden
    b.box([s.a, 0, zA + 0.02], [s.c, 0.025, zB2 - 0.02], mat, { collide: false, grain: 'x' });
  }
  // Säulen 12 × 8: am äußeren Ende und am Übergang zur Stufe
  const postAt = (x: number, h: number) => {
    const x0 = sx < 0 ? x : x - 0.12;
    for (const z0 of [zA, zB2 - 0.08]) b.box([x0, 0, z0], [x0 + 0.12, h, z0 + 0.08], 'beech', { tag: 'Säule', grain: 'y', radius: 0.004, collide: false });
  };
  postAt(xo, stepLen > 0.05 ? h2 - 0.03 : h1 - 0.03);
  if (stepLen > 0.05) postAt(xs + (sx < 0 ? -0.12 : 0.12) * 0, h1 - 0.03);
  // Seitenwand außen
  b.box([sx < 0 ? xo : xo - pt, 0, zA + 0.08], [sx < 0 ? xo + pt : xo, (stepLen > 0.05 ? h2 : h1) - 0.03, zB2 - 0.08], mat, { collide: false, grain: 'y' });

  // Innen: Kleiderstange / Fächer unten, darüber ein Zwischenboden auf Matratzenhöhe
  const railY = Math.min(h2, h1) - 0.2;
  const zc = (zA + zB2) / 2;
  const u0 = lo(xi, xo) + 0.02, u1 = hi(xi, xo) - 0.02;
  const mid = Math.min(h2, h1) - 0.06;
  b.box([u0, mid - 0.022, zA + pt], [u1, mid, zB2 - 0.01], mat, { collide: false, grain: 'x' });
  if (kind === 'shelves') {
    for (const y of [0.4, 0.8, 1.2, 1.6]) b.box([u0, y, zA + 0.03], [u1, y + 0.022, zB2 - 0.03], mat, { collide: false, grain: 'x' });
  } else {
    b.cylinder([(u0 + u1) / 2, railY, zc], 0.0165, u1 - u0, 'galvanized', { axis: 'x', collide: false });
    const minY = kind === 'hangCrates' ? 0.66 : 0.15;
    if (kind === 'hangCrates') {
      const n = Math.max(1, Math.floor((u1 - u0) / 0.42));
      const cw = (u1 - u0 - 0.02 * (n + 1)) / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
        const x0 = u0 + 0.02 + i * (cw + 0.02), y0 = 0.025 + j * 0.31;
        b.box([x0, y0, zA + 0.08], [x0 + cw, y0 + 0.3, zB2 - 0.08], 'crateWood', { collide: false, radius: 0.004 });
      }
    }
    if (b.three && bool(p, 'closetFill')) {
      let u = u0 + 0.05;
      while (u < u1 - 0.05) {
        const th = 0.025 + R() * 0.04;
        const len = Math.min(railY - 0.08 - minY, 0.55 + R() * 0.6);
        b.box([u - 0.004, railY - 0.06, zc - 0.002], [u + 0.004, railY + 0.02, zc + 0.002], 'blackMetal', { collide: false });
        b.box([u - th / 2, railY - 0.06 - len, zc - 0.2], [u + th / 2, railY - 0.05, zc + 0.2], GARMENTS[Math.floor(R() * GARMENTS.length)], { collide: false, radius: 0.01, segments: 2 });
        u += th + 0.012 + R() * 0.03;
      }
    }
  }
  // Fach über dem Zwischenboden (Brüstungsbereich): zum Bett hin offen – Nachttisch, Bücher
  if (b.three && h1 > mid + 0.2) {
    let u = lo(xi, xs) + 0.05;
    while (u < hi(xi, xs) - 0.1) {
      if (R() < 0.25) { u += 0.12; continue; }
      const bw = 0.02 + R() * 0.03, bh = 0.15 + R() * 0.1;
      b.box([u, mid, zA + 0.05], [u + bw, mid + bh, zA + 0.22], `book_${'abcde'[Math.floor(R() * 5)]}`, { collide: false });
      u += bw + 0.004;
    }
  }
  // Vorhang vor dem unteren Teil (nur wenn der Schrank zum Raum öffnet)
  if (e.dir < 0 && str(p, 'closetFront') === 'curtain') {
    const zf = zA - 0.035;
    curtainRun(b, [lo(xi, xo), 0, zf], [hi(xi, xo), 0, zf], mid - 0.05, 0.04, num(p, 'closetClosed', 0.85), str(p, 'closetFabric', 'curtain_tarpBlue'), { tag: 'Vorhang' });
  }
  // Absperrgitter als Leiter vor der Stufe
  if (bool(p, 'closetLadder') && stepLen > 0.05) {
    const BL = 2.0, BH = Math.min(1.0, stepLen - 0.04);
    const cx = (xs + xo) / 2;
    b.subRot([cx, BL / 2, e.zRoom + e.roomDir * 0.035], [0, 0, Math.PI / 2], (s) => barrierPanel(s, BL, BH, 'Leiter'));
  }
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function zRange(poly: V2[], x: number): [number, number] {
  const zs: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) zs.push(a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]));
  }
  return zs.length ? [Math.min(...zs), Math.max(...zs)] : [0, 0];
}

function insidePoly(q: V2, poly: V2[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if (zi > q[1] !== zj > q[1] && q[0] < ((xj - xi) * (q[1] - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Polygon nach innen versetzen (einfach, für konvexe Konturen) */
function shrink(poly: V2[], d: number): V2[] {
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cz = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  return poly.map(([x, z]) => {
    const vx = x - cx, vz = z - cz;
    const l = Math.hypot(vx, vz) || 1;
    return [x - (vx / l) * d * 1.2, z - (vz / l) * d * 1.2] as V2;
  });
}

import * as THREE from 'three';
function extrudePoly(poly: V2[], depth: number, bevel = 0) {
  const s = new THREE.Shape();
  poly.forEach((p, i) => (i ? s.lineTo(p[0], -p[1]) : s.moveTo(p[0], -p[1])));
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 });
}

export type { PartBuilder };
