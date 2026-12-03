/**
 * ZENTRALE RAUMKONFIGURATION
 * ==========================
 * Alle Aufmaße in ZENTIMETERN (so wie gemessen). Intern wird mit `resolveRoom()`
 * in Meter umgerechnet. Jede Zahl, die mit "ANNAHME" markiert ist, wurde nicht
 * gemessen und kann hier oder in der App (Seitenleiste „Raum“) korrigiert werden.
 */
import type { DstRule } from '../render/sun';
import type { V2 } from '../core/types';
import { add, cross, dist, dot, len, lineIntersect, mul, norm, signedArea, sub } from '../core/math2d';

export type ChainKind = 'wall' | 'window' | 'balconyDoor';
export interface ChainPart { kind: ChainKind; length: number }

export type ReconcileStrategy = 'scaleWalls' | 'scaleAll' | 'absorbLeft' | 'absorbRight';

export interface ProjectOpening {
  kind: 'door' | 'window';
  wall: number;
  offset: number;
  width: number;
  height: number;
  sill: number;
  hinge?: 'start' | 'end';
  /** Fenster: 2 = Flügel schlagen an beiden Seiten an (Standard 1) */
  leaves?: 1 | 2;
}

export interface RoomConfig {
  name: string;
  /** Exporte ohne Kennung verwenden das ursprüngliche WG-Aufmaß. */
  layout?: 'custom';
  shape?: 'rectangle' | 'lShape' | 'chamfer';
  projectOpenings?: ProjectOpening[];
  /** Innenkontur, Ursprung oben links an der Balkonseite, x nach rechts, y nach unten (cm) */
  polygon: V2[];
  wallLabels: string[];
  ceilingHeight: number;
  /** Indizes der Außenwand-Segmente */
  exteriorSegments: number[];
  /** ANNAHME: Wandstärken unbekannt, nur für die Darstellung */
  wallThickness: { exterior: number; interior: number };
  windowWall: {
    segment: number;
    /** Maßkette laut Skizze, von links nach rechts */
    chain: ChainPart[];
    reconcile: ReconcileStrategy;
  };
  window: {
    sillHeight: number; // ANNAHME
    height: number; // ANNAHME
    frameWidth: number; // ANNAHME
    leafCount: number;
    transomHeight: number; // ANNAHME (Oberlicht, 0 = keines)
    transomLeafCount: number; // Flügel im Oberlicht
    openAngle: number; // Grad
    /** Kastenfenster: Abstand innerer zu äußerer Flügelebene */
    boxDepth: number; // ANNAHME
    outerOpensOutward: boolean; // ANNAHME
  };
  balconyDoor: {
    height: number; // ANNAHME
    thresholdHeight: number; // ANNAHME
    frameWidth: number;
    leafCount: number;
    openAngle: number;
    transomHeight: number; // ANNAHME
    transomLeafCount: number;
    /** Kastendoppeltür: zweite Türebene außen */
    double: boolean;
    outerOpensOutward: boolean;
  };
  entryDoor: {
    segment: number;
    width: number; // ANNAHME
    height: number; // ANNAHME
    /** Abstand vom Segmentanfang (cm); null = mittig */
    offset: number | null;
    hinge: 'start' | 'end';
    /** Anschlagseite vor Ort geprüft (alte gespeicherte Räume werden einmalig umgestellt) */
    hingeMeasured?: boolean;
    /** Breite vor Ort gemessen (alte gespeicherte Räume werden einmalig auf 94 cm gesetzt) */
    widthMeasured?: boolean;
    openAngle: number;
  };
  balcony: { depth: number; railingHeight: number; overhang: number; fullWidth: boolean; roofed?: boolean; sideWalls?: boolean; white?: boolean }; // ANNAHME
  /** Außenwelt nach OSM (Schnellerstraße 62): Werte mit ANNAHME sind geschätzt und anpassbar */
  exterior?: {
    street: boolean;
    /** Fahrbahnbreite in cm (ANNAHME, aus Straßenmitte 12,6 m vor der Fassade abgeleitet) */
    streetWidth: number;
    /** Gehweg auf unserer Seite in cm (ANNAHME) */
    sidewalkNear: number;
    opposite: boolean;
    /** Lage der Zimmermitte entlang der Fassade von Nr. 62, ab Ostende, in cm (ANNAHME) */
    roomOffset: number;
    /** Geschosshöhe gegenüber in cm (ANNAHME, Altbau) */
    storeyHeight: number;
    /** Geschosse der Häuserzeile gegenüber (Angabe vor Ort: 5 + Dach; OSM nennt 3–4 + Dach) */
    oppositeLevels?: number;
    /** Zusätzliche Geschosse zu den OSM-Angaben für die Nachbarhäuser auf unserer Seite (ANNAHME) */
    extraLevels: number;
    /** Höhe des Dachgeschosses in cm (ANNAHME) */
    roofHeight: number;
  };
  /** Bodenbelag */
  floor: { finish: 'paintedRed' | 'oak'; wear: number };
  /** Bekannte Messwerte zum Abgleich mit der Polygonkontur */
  measured: { label: string; kind: 'segment' | 'depth' | 'width'; segment?: number; value: number }[];
  /**
   * Sonnenstand: Ausrichtung der oberen Wand (Außennormale) und Ort. Alles optional anpassbar,
   * `region` wählt einen ungefähren Ort, `utcOffset`/`dst` die Zeitzone (Standard MEZ/MESZ).
   */
  orientation: { balconyAzimuth: number; latitude: number; longitude?: number; region?: string; utcOffset?: number; dst?: DstRule };
  floorLevelAboveGround: number; // ANNAHME
}

export const DEFAULT_ROOM: RoomConfig = {
  name: 'WG-Zimmer',
  polygon: [
    [0, 0],
    [357.4, 0],
    [357.4, 435],
    [263, 522],
    [23, 522],
    [23, 457],
    [10, 457],
    [10, 431],
    [0, 431],
  ],
  wallLabels: [
    'Balkonwand (außen)',
    'Rechte lange Wand',
    'Eingangsschräge',
    'Untere kurze Wand',
    'Versatz 65',
    'Versatz 13',
    'Versatz 26',
    'Versatz 10',
    'Linke lange Wand',
  ],
  ceilingHeight: 302,
  exteriorSegments: [0],
  wallThickness: { exterior: 40, interior: 12 },
  windowWall: {
    segment: 0,
    chain: [
      { kind: 'wall', length: 20.5 },
      { kind: 'window', length: 119.5 },
      { kind: 'wall', length: 53.5 },
      { kind: 'balconyDoor', length: 127.5 },
      { kind: 'wall', length: 46.5 },
    ],
    reconcile: 'scaleWalls',
  },
  window: {
    sillHeight: 85,
    height: 190,
    frameWidth: 6,
    leafCount: 2,
    transomHeight: 45,
    transomLeafCount: 2,
    openAngle: 90,
    boxDepth: 22,
    outerOpensOutward: false,
  },
  balconyDoor: {
    height: 275,
    thresholdHeight: 4,
    frameWidth: 6,
    leafCount: 2,
    openAngle: 90,
    transomHeight: 50,
    transomLeafCount: 2,
    double: true,
    outerOpensOutward: false,
  },
  entryDoor: {
    segment: 2,
    // vor Ort gemessen (03.12.2026)
    width: 94,
    widthMeasured: true,
    height: 210,
    offset: null,
    // vor Ort geprüft: Türband an der unteren Wand, die Tür schlägt nach innen auf
    hinge: 'end',
    hingeMeasured: true,
    openAngle: 90,
  },
  balcony: { depth: 120, railingHeight: 100, overhang: 20, fullWidth: true, roofed: true, sideWalls: true, white: true },
  exterior: { street: true, streetWidth: 1300, sidewalkNear: 610, opposite: true, roomOffset: 1020, storeyHeight: 330, oppositeLevels: 5, extraLevels: 0, roofHeight: 350 },
  floor: { finish: 'paintedRed', wear: 0.35 },
  measured: [
    { label: 'Raumbreite Balkonseite', kind: 'segment', segment: 0, value: 357.4 },
    { label: 'Rechte lange Wand', kind: 'segment', segment: 1, value: 435 },
    { label: 'Abgeschrägter Eingangsbereich', kind: 'segment', segment: 2, value: 135 },
    { label: 'Untere kurze Wand', kind: 'segment', segment: 3, value: 240 },
    { label: 'Linker Versatz 65', kind: 'segment', segment: 4, value: 65 },
    { label: 'Linker Versatz 13', kind: 'segment', segment: 5, value: 13 },
    { label: 'Linker Versatz 26', kind: 'segment', segment: 6, value: 26 },
    { label: 'Linker Versatz 10', kind: 'segment', segment: 7, value: 10 },
    { label: 'Linke lange Wand', kind: 'segment', segment: 8, value: 431 },
    { label: 'Maximale Raumtiefe', kind: 'depth', value: 522 },
  ],
  // Schnellerstraße 62, 12439 Berlin (OSM): 52,4527° N, 13,5251° O, Straßenfassade zeigt nach 18,6° (NNO, Richtung Spree)
  orientation: { balconyAzimuth: 18.6, latitude: 52.4527, longitude: 13.5251 },
  floorLevelAboveGround: 1420, // 4. OG (ANNAHME: Hochparterre 0,6 m + 4 × 3,4 m)
};

/** Liste aller Annahmen – wird in der App und in der Doku angezeigt. */
export const ROOM_ASSUMPTIONS: string[] = [
  'Wandstärken: Außenwand 40 cm, Innenwände 12 cm (nur Darstellung, keine Statik).',
  'Doppelkastenfenster: Brüstung 85 cm, Höhe 190 cm (Oberkante 275 cm), darin Oberlicht 45 cm; unten und oben je 2 Flügel pro Ebene, innen nach innen öffnend (90°).',
  'Kastenfenster und Kastendoppeltür: Flügelebenen 22 cm auseinander, beide Ebenen öffnen nach innen (die äußeren durch die geöffneten inneren).',
  'Balkontür: Doppelkasten, Höhe 275 cm (Oberkante wie Fenster) inkl. Oberlicht 50 cm, zweiflügelig, Schwelle 4 cm.',
  'Eingangstür: 86 cm breit, 210 cm hoch, mittig in der Schräge, Band an der rechten Wand, öffnet nach innen.',
  'Balkon: über die ganze Breite der Balkonseite, 120 cm tief. Ausrichtung der Balkonseite: Süden (180°), Breitengrad 51° N.',
  'Fußboden ca. 6 m über Gelände (nur für die Außendarstellung).',
];

// ---------------------------------------------------------------------------
// Aufgelöste Geometrie (Meter)
// ---------------------------------------------------------------------------

export interface Segment {
  index: number;
  label: string;
  a: V2;
  b: V2;
  dir: V2;
  /** Normale in den Raum hinein */
  normal: V2;
  length: number;
  thickness: number;
  exterior: boolean;
}

export interface Leaf {
  id: string;
  label: string;
  openingId: OpeningId;
  layer: 'inner' | 'outer';
  part: 'main' | 'transom';
  hinge: V2;
  closedDir: V2;
  /** +1/-1: Drehrichtung (three.js-Rotation um +Y) beim Öffnen */
  sign: number;
  width: number;
  yMin: number;
  yMax: number;
  openAngle: number; // rad
  /** Seite der Flügeldicke relativ zur Innennormalen (−1 = in der Laibung) */
  thicknessSide: number;
  /** Relevant für Möbelkollision */
  checkCollision: boolean;
}

export type OpeningId = 'window' | 'balconyDoor' | 'entryDoor';

export interface Opening {
  id: OpeningId;
  label: string;
  segment: number;
  start: number; // m entlang Segment
  end: number;
  sill: number;
  top: number;
  /** Mittelpunkt auf der Innenkante */
  center: V2;
  leaves: Leaf[];
  transom: number;
  singleWindow?: boolean;
}

export interface Discrepancy {
  label: string;
  measured: number; // cm
  model: number; // cm
  delta: number; // cm
  note: string;
}

export interface ResolvedRoom {
  config: RoomConfig;
  polygon: V2[];
  height: number;
  segments: Segment[];
  openings: Opening[];
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
  area: number;
  discrepancies: Discrepancy[];
  errors: string[];
  chainResolved: { kind: ChainKind; start: number; end: number; measured: number; model: number }[];
}

const M = 0.01;

export function resolveRoom(config: RoomConfig): ResolvedRoom {
  const errors: string[] = [];
  const polygon: V2[] = config.polygon.map(([x, y]) => [x * M, y * M]);
  const area = signedArea(polygon);
  if (area < 0) errors.push('Die Polygonkontur muss im Uhrzeigersinn (Draufsicht) angegeben werden.');
  const orient = area >= 0 ? 1 : -1;

  const segments: Segment[] = polygon.map((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    const d = norm(sub(b, a));
    // d × up = (-dz, dx); für positive Fläche zeigt diese Normale in den Raum
    const n: V2 = [-d[1] * orient, d[0] * orient];
    const exterior = config.exteriorSegments.includes(i);
    return {
      index: i,
      label: config.wallLabels[i] ?? `Wand ${i + 1}`,
      a,
      b,
      dir: d,
      normal: n,
      length: dist(a, b),
      thickness: (exterior ? config.wallThickness.exterior : config.wallThickness.interior) * M,
      exterior,
    };
  });

  const discrepancies: Discrepancy[] = [];
  const xs = polygon.map((p) => p[0]), zs = polygon.map((p) => p[1]);
  const bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
  for (const m of config.measured) {
    let model = NaN;
    if (m.kind === 'segment' && m.segment !== undefined && segments[m.segment]) model = segments[m.segment].length / M;
    if (m.kind === 'depth') model = (bounds.maxZ - bounds.minZ) / M;
    if (m.kind === 'width') model = (bounds.maxX - bounds.minX) / M;
    if (!Number.isFinite(model)) continue;
    const delta = model - m.value;
    if (Math.abs(delta) > 0.5) {
      discrepancies.push({
        label: m.label,
        measured: m.value,
        model,
        delta,
        note:
          m.kind === 'segment' && m.segment === 2
            ? 'Die Schräge ergibt sich aus den Eckpunkten. Zum Korrigieren die Koordinaten (357,4|435) bzw. (263|522) anpassen.'
            : 'Messwert weicht von der Polygonkontur ab.',
      });
    }
  }

  // --- Maßkette Fensterwand ---
  const ww = config.windowWall;
  const seg = segments[ww.segment];
  const chainResolved: ResolvedRoom['chainResolved'] = [];
  const openings: Opening[] = [];
  if (config.layout === 'custom') {
    (config.projectOpenings ?? []).forEach((opening, index) => {
      const wall = segments[opening.wall];
      if (!wall) {
        errors.push(`Wand für Öffnung ${index + 1} fehlt.`);
        return;
      }
      openings.push(buildProjectOpening(opening, index, wall));
    });
  } else if (seg) {
    const L = seg.length / M;
    const S = ww.chain.reduce((s, p) => s + p.length, 0);
    const W = ww.chain.filter((p) => p.kind === 'wall').reduce((s, p) => s + p.length, 0);
    const diff = L - S;
    if (Math.abs(diff) > 0.5) {
      const strategyText: Record<ReconcileStrategy, string> = {
        scaleWalls: `Vorläufig werden nur die Wandstücke skaliert (Faktor ${((W + diff) / W).toFixed(3)}), Fenster- und Türbreiten bleiben wie gemessen.`,
        scaleAll: `Vorläufig wird die gesamte Maßkette skaliert (Faktor ${(L / S).toFixed(3)}).`,
        absorbLeft: 'Vorläufig gleicht das linke Wandstück die Differenz aus.',
        absorbRight: 'Vorläufig gleicht das rechte Wandstück die Differenz aus.',
      };
      discrepancies.push({
        label: 'Maßkette Fensterwand (Summe)',
        measured: S,
        model: L,
        delta: diff,
        note: `Summe der Maßkette ${S.toFixed(1)} cm ≠ Raumbreite ${L.toFixed(1)} cm. ${strategyText[ww.reconcile]}`,
      });
    }
    const lengths = ww.chain.map((p) => {
      switch (ww.reconcile) {
        case 'scaleAll':
          return (p.length * L) / S;
        case 'scaleWalls':
          return p.kind === 'wall' && W > 0 ? (p.length * (W + diff)) / W : p.length;
        default:
          return p.length;
      }
    });
    if (ww.reconcile === 'absorbLeft') lengths[0] += diff;
    if (ww.reconcile === 'absorbRight') lengths[lengths.length - 1] += diff;
    let pos = 0;
    ww.chain.forEach((p, i) => {
      chainResolved.push({ kind: p.kind, start: pos * M, end: (pos + lengths[i]) * M, measured: p.length, model: lengths[i] });
      pos += lengths[i];
    });

    for (const part of chainResolved) {
      if (part.kind === 'window') openings.push(buildWindow(config, seg, part.start, part.end));
      if (part.kind === 'balconyDoor') openings.push(buildBalconyDoor(config, seg, part.start, part.end));
    }
  } else errors.push('Segment der Fensterwand existiert nicht.');

  // --- Eingangstür ---
  const ed = config.entryDoor;
  const dseg = segments[ed.segment];
  if (config.layout !== 'custom' && dseg) {
    const w = ed.width * M;
    if (w > dseg.length) errors.push('Die Eingangstür ist breiter als die Schräge.');
    const start = ed.offset === null ? (dseg.length - w) / 2 : ed.offset * M;
    openings.push(buildEntryDoor(config, dseg, start, start + w));
  } else if (config.layout !== 'custom') errors.push('Segment der Eingangstür existiert nicht.');

  return {
    config,
    polygon,
    height: config.ceilingHeight * M,
    segments,
    openings,
    bounds,
    area: Math.abs(area),
    discrepancies,
    errors,
    chainResolved,
  };
}

function pointOn(seg: Segment, t: number, inward = 0): V2 {
  return add(add(seg.a, mul(seg.dir, t)), mul(seg.normal, inward));
}

/** Ermittelt die Drehrichtung, mit der closedDir in Richtung target dreht */
function rotSign(closedDir: V2, target: V2): number {
  // three.js-Rotation um +90°: (x, z) -> (z, -x)
  const r: V2 = [closedDir[1], -closedDir[0]];
  return dot(r, target) > 0 ? 1 : -1;
}

function buildProjectOpening(o: ProjectOpening, index: number, seg: Segment): Opening {
  const start = o.offset * M;
  const end = (o.offset + o.width) * M;
  const window = o.kind === 'window';
  const sill = window ? o.sill * M : 0;
  const top = sill + o.height * M;
  const id = window ? 'window' : 'entryDoor';
  const label = `${window ? 'Fenster' : 'Tür'} ${index + 1}`;
  const inset = window ? 0.045 : 0;
  const pair = window && o.leaves === 2;
  const width = (end - start - 2 * inset) / (pair ? 2 : 1);
  const leaf = (atEnd: boolean, suffix: string, name: string): Leaf => {
    const closedDir = atEnd ? mul(seg.dir, -1) : seg.dir;
    return {
      id: `project-opening-${index}${suffix}`, label: window ? `Fensterflügel ${index + 1}${name}` : label,
      openingId: id, layer: 'inner', part: 'main',
      hinge: pointOn(seg, atEnd ? end - inset : start + inset, window ? -0.03 : 0),
      closedDir, sign: rotSign(closedDir, seg.normal), width,
      yMin: sill + inset, yMax: top - inset, openAngle: Math.PI / 2,
      thicknessSide: -1, checkCollision: true,
    };
  };
  return {
    id, label, segment: seg.index, start, end, sill, top, transom: 0,
    center: pointOn(seg, (start + end) / 2),
    singleWindow: window,
    leaves: pair ? [leaf(false, '', ' links'), leaf(true, '-2', ' rechts')] : [leaf(o.hinge === 'end', '', '')],
  };
}

function makeLeaves(
  openingId: OpeningId,
  labelBase: string,
  seg: Segment,
  start: number,
  end: number,
  count: number,
  frame: number,
  yMin: number,
  yMax: number,
  openAngleDeg: number,
  layer: 'inner' | 'outer',
  inwardOffset: number,
  opensInward: boolean,
  part: 'main' | 'transom' = 'main',
): Leaf[] {
  const leaves: Leaf[] = [];
  const clear = end - start - 2 * frame;
  const w = clear / count;
  const target = opensInward ? seg.normal : mul(seg.normal, -1);
  for (let i = 0; i < count; i++) {
    // Flügel links schlägt links an, rechts rechts (bei 2 Flügeln). Bei 1 Flügel: links.
    const leftHinged = count === 1 ? true : i < count / 2;
    const s0 = start + frame + i * w;
    const hingeT = leftHinged ? s0 : s0 + w;
    const closedDir = leftHinged ? seg.dir : mul(seg.dir, -1);
    const hinge = pointOn(seg, hingeT, inwardOffset);
    const name = count === 1 ? '' : leftHinged ? ' links' : ' rechts';
    leaves.push({
      id: `${openingId}-${part}-${layer}-${i}`,
      label: `${labelBase}${name}${layer === 'outer' ? ' (außen)' : ''}`,
      openingId,
      layer,
      part,
      hinge,
      closedDir,
      sign: rotSign(closedDir, target),
      width: w,
      yMin,
      yMax,
      openAngle: (openAngleDeg * Math.PI) / 180,
      thicknessSide: opensInward ? -1 : 1,
      checkCollision: layer === 'inner' && opensInward,
    });
  }
  return leaves;
}

function buildWindow(c: RoomConfig, seg: Segment, start: number, end: number): Opening {
  const w = c.window;
  const sill = w.sillHeight * M;
  const top = (w.sillHeight + w.height) * M;
  const tr = w.transomHeight * M;
  const frame = w.frameWidth * M;
  const leafTop = top - tr - (tr > 0 ? frame * 0.5 : 0);
  const outerOffset = -(0.03 + w.boxDepth * M);
  const leaves: Leaf[] = [];
  leaves.push(...makeLeaves('window', 'Fensterflügel', seg, start, end, w.leafCount, frame, sill + frame, leafTop, w.openAngle, 'inner', -0.03, true));
  leaves.push(...makeLeaves('window', 'Fensterflügel', seg, start, end, w.leafCount, frame, sill + frame, leafTop, w.openAngle, 'outer', outerOffset, !w.outerOpensOutward));
  if (tr > 0) {
    const t0 = top - tr + frame * 0.5, t1 = top - frame;
    leaves.push(...makeLeaves('window', 'Oberlicht Fenster', seg, start, end, Math.max(1, w.transomLeafCount), frame, t0, t1, w.openAngle, 'inner', -0.03, true, 'transom'));
    leaves.push(...makeLeaves('window', 'Oberlicht Fenster', seg, start, end, Math.max(1, w.transomLeafCount), frame, t0, t1, w.openAngle, 'outer', outerOffset, !w.outerOpensOutward, 'transom'));
  }
  return {
    id: 'window',
    label: 'Doppelkastenfenster',
    segment: seg.index,
    start,
    end,
    sill,
    top,
    center: pointOn(seg, (start + end) / 2),
    leaves,
    transom: tr,
  };
}

function buildBalconyDoor(c: RoomConfig, seg: Segment, start: number, end: number): Opening {
  const d = c.balconyDoor;
  const sill = d.thresholdHeight * M;
  const top = d.height * M;
  const frame = d.frameWidth * M;
  const tr = d.transomHeight * M;
  const leafTop = top - tr - (tr > 0 ? frame * 0.5 : 0);
  const outerOffset = -(0.03 + c.window.boxDepth * M);
  const leaves: Leaf[] = [];
  leaves.push(...makeLeaves('balconyDoor', 'Balkontür', seg, start, end, d.leafCount, frame, sill, leafTop, d.openAngle, 'inner', -0.03, true));
  if (d.double) leaves.push(...makeLeaves('balconyDoor', 'Balkontür', seg, start, end, d.leafCount, frame, sill, leafTop, d.openAngle, 'outer', outerOffset, !d.outerOpensOutward));
  if (tr > 0) {
    const t0 = top - tr + frame * 0.5, t1 = top - frame;
    const n = Math.max(1, d.transomLeafCount);
    leaves.push(...makeLeaves('balconyDoor', 'Oberlicht Balkontür', seg, start, end, n, frame, t0, t1, d.openAngle, 'inner', -0.03, true, 'transom'));
    if (d.double) leaves.push(...makeLeaves('balconyDoor', 'Oberlicht Balkontür', seg, start, end, n, frame, t0, t1, d.openAngle, 'outer', outerOffset, !d.outerOpensOutward, 'transom'));
  }
  return {
    id: 'balconyDoor',
    label: 'Balkontür (Kastendoppeltür)',
    segment: seg.index,
    start,
    end,
    sill: 0,
    top,
    center: pointOn(seg, (start + end) / 2),
    leaves,
    transom: tr,
  };
}

function buildEntryDoor(c: RoomConfig, seg: Segment, start: number, end: number): Opening {
  const d = c.entryDoor;
  const w = end - start;
  const hingeStart = d.hinge === 'start';
  const hinge = pointOn(seg, hingeStart ? start : end, 0);
  const closedDir = hingeStart ? seg.dir : mul(seg.dir, -1);
  return {
    id: 'entryDoor',
    label: 'Eingangstür',
    segment: seg.index,
    start,
    end,
    sill: 0,
    top: d.height * M,
    center: pointOn(seg, (start + end) / 2),
    transom: 0,
    leaves: [
      {
        id: 'entryDoor-inner-0',
        label: 'Eingangstür',
        openingId: 'entryDoor',
        layer: 'inner',
        part: 'main',
        hinge,
        closedDir,
        sign: rotSign(closedDir, seg.normal),
        width: w,
        yMin: 0,
        yMax: d.height * M,
        openAngle: (d.openAngle * Math.PI) / 180,
        thicknessSide: -1,
        checkCollision: true,
      },
    ],
  };
}

/** Schwenkbereich eines Flügels als konvexes Polygon (Grundriss) */
export function leafSweep(leaf: Leaf, steps = 10): V2[] {
  const pts: V2[] = [leaf.hinge];
  for (let i = 0; i <= steps; i++) {
    const a = leaf.sign * leaf.openAngle * (i / steps);
    const c = Math.cos(a), s = Math.sin(a);
    const d: V2 = [leaf.closedDir[0] * c + leaf.closedDir[1] * s, -leaf.closedDir[0] * s + leaf.closedDir[1] * c];
    pts.push(add(leaf.hinge, mul(d, leaf.width)));
  }
  // Bei Winkeln > 180° wäre das Polygon nicht mehr konvex – auf 180° begrenzen
  return pts;
}

/** Äußere Wandkontur-Ecke (Gehrung) für die Darstellung */
export function miterPoint(prev: Segment, next: Segment): V2 | null {
  const p = add(prev.b, mul(prev.normal, -prev.thickness));
  const q = add(next.a, mul(next.normal, -next.thickness));
  return lineIntersect(p, prev.dir, q, next.dir);
}

export function isConvexCorner(prev: Segment, next: Segment): boolean {
  return cross(prev.dir, next.dir) > 0;
}

export function cloneRoomConfig(c: RoomConfig): RoomConfig {
  return JSON.parse(JSON.stringify(c));
}

