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
import { resolveConstruction, type CeilingPlane, type ResolvedFixture, type RoofSlope, type RoomFixture } from '../room/construction';

export type ChainKind = 'wall' | 'window' | 'balconyDoor';
export interface ChainPart { kind: ChainKind; length: number }

export type ReconcileStrategy = 'scaleWalls' | 'scaleAll' | 'absorbLeft' | 'absorbRight';

export interface ProjectOpening {
  kind: 'door' | 'window';
  style?: 'outward' | 'sliding' | 'passage' | 'tiltTurn';
  wall: number;
  offset: number;
  width: number;
  height: number;
  sill: number;
  hinge?: 'start' | 'end';
  /** Fenster: 2 = Flügel schlagen an beiden Seiten an (Standard 1) */
  leaves?: 1 | 2;
}

export const FLOOR_FINISHES = [
  { value: 'oak', label: 'Dielen geölt' },
  { value: 'paintedRed', label: 'Dielen rotbraun lackiert' },
  { value: 'herringbone', label: 'Eiche Fischgrät' },
  { value: 'laminate', label: 'Laminat grau' },
  { value: 'concrete', label: 'Vinyl in Betonoptik' },
  { value: 'tile', label: 'Fliesen 60 × 60 cm' },
  { value: 'carpet', label: 'Teppichboden' },
] as const;

export type FloorFinish = typeof FLOOR_FINISHES[number]['value'];

export interface RoomSurfaces {
  wallColor?: string;
  ceilingColor?: string;
  wallAccents?: Record<number, string>;
  baseboards?: boolean;
}

export const ROOM_SURFACE_COLORS = { wall: '#f1ece3', ceiling: '#f7f5f0' };

export function isRoomColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
}

export interface RoomConfig {
  name: string;
  /** Exporte ohne Kennung verwenden das ursprüngliche WG-Aufmaß. */
  layout?: 'custom';
  shape?: 'rectangle' | 'lShape' | 'chamfer' | 'polygon';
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
    /** Im Projekt bestätigte Anschlagseite, optional in älteren Exporten. */
    hingeMeasured?: boolean;
    /** Im Projekt bestätigte Türbreite, optional in älteren Exporten. */
    widthMeasured?: boolean;
    openAngle: number;
  };
  balcony: { depth: number; railingHeight: number; overhang: number; fullWidth: boolean; roofed?: boolean; sideWalls?: boolean; white?: boolean }; // ANNAHME
  /** Schematische Umgebung. Alle Werte sind anpassbar. */
  exterior?: {
    street: boolean;
    /** Fahrbahnbreite in cm */
    streetWidth: number;
    /** Gehweg auf unserer Seite in cm (ANNAHME) */
    sidewalkNear: number;
    opposite: boolean;
    /** Lage der Zimmermitte entlang der Fassade in cm */
    roomOffset: number;
    /** Geschosshöhe gegenüber in cm (ANNAHME, Altbau) */
    storeyHeight: number;
    /** Geschosse der Häuserzeile gegenüber */
    oppositeLevels?: number;
    /** Zusätzliche Geschosse für die Nachbarhäuser auf derselben Straßenseite */
    extraLevels: number;
    /** Höhe des Dachgeschosses in cm (ANNAHME) */
    roofHeight: number;
  };
  /** Bodenbelag */
  floor: { finish: FloorFinish; wear: number };
  surfaces?: RoomSurfaces;
  roofSlopes?: RoofSlope[];
  fixtures?: RoomFixture[];
  /** Bekannte Messwerte zum Abgleich mit der Polygonkontur */
  measured: { label: string; kind: 'segment' | 'depth' | 'width'; segment?: number; value: number }[];
  /**
   * Sonnenstand: Ausrichtung der oberen Wand (Außennormale) und Ort. Alles optional anpassbar,
   * `region` wählt einen ungefähren Ort, `utcOffset`/`dst` die Zeitzone (Standard MEZ/MESZ).
   */
  orientation: { balconyAzimuth: number; latitude: number; longitude?: number; region?: string; utcOffset?: number; dst?: DstRule };
  floorLevelAboveGround: number; // ANNAHME
}

export const DEFAULT_EXTERIOR: NonNullable<RoomConfig['exterior']> = {
  street: false, streetWidth: 1000, sidewalkNear: 350, opposite: true, roomOffset: 1200,
  storeyHeight: 300, oppositeLevels: 4, extraLevels: 0, roofHeight: 280,
};

/** Fiktiver Raum zum Ausprobieren. Dabei sind alle Maße und Standortwerte frei gewählt. */
export const DEFAULT_ROOM: RoomConfig = {
  name: 'Beispiel-Loft',
  polygon: [[0, 0], [460, 0], [460, 480], [350, 590], [0, 590]],
  wallLabels: ['Fassade', 'Rechte Wand', 'Eingangsschräge', 'Untere Wand', 'Linke Wand'],
  ceilingHeight: 320,
  exteriorSegments: [0],
  wallThickness: { exterior: 32, interior: 14 },
  windowWall: {
    segment: 0,
    chain: [
      { kind: 'wall', length: 60 },
      { kind: 'window', length: 160 },
      { kind: 'wall', length: 55 },
      { kind: 'balconyDoor', length: 145 },
      { kind: 'wall', length: 40 },
    ],
    reconcile: 'scaleWalls',
  },
  window: {
    sillHeight: 85, height: 170, frameWidth: 6, leafCount: 2,
    transomHeight: 40, transomLeafCount: 2, openAngle: 90, boxDepth: 18, outerOpensOutward: false,
  },
  balconyDoor: {
    height: 255, thresholdHeight: 3, frameWidth: 6, leafCount: 2,
    openAngle: 90, transomHeight: 40, transomLeafCount: 2, double: true, outerOpensOutward: false,
  },
  entryDoor: { segment: 2, width: 90, height: 210, offset: null, hinge: 'end', openAngle: 90 },
  balcony: { depth: 145, railingHeight: 105, overhang: 20, fullWidth: true, roofed: false, sideWalls: false, white: true },
  exterior: { ...DEFAULT_EXTERIOR },
  floor: { finish: 'oak', wear: 0.1 },
  measured: [],
  orientation: { balconyAzimuth: 170, latitude: 50, longitude: 10, region: 'central', utcOffset: 1, dst: 'eu' },
  floorLevelAboveGround: 780,
};

/** Allgemeine Angaben für die Aufnahme eines Raums. */
export const ROOM_ASSUMPTIONS: string[] = [
  'Maße der Beispielprojekte dienen zur Demonstration der App.',
  'Wandstärken, Brüstung, lichte Türbreiten und Öffnungsrichtung vor Ort prüfen.',
  'Die Umgebung und die Ausrichtung beeinflussen die berechnete Sonneneinstrahlung.',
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
  slide?: V2;
  tiltAngle?: number;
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
  frameWidth: number;
  frameOffsets: number[];
  threshold: number;
  muntin: boolean;
  style?: ProjectOpening['style'];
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
  roofPlanes: CeilingPlane[];
  fixtures: ResolvedFixture[];
  constructionErrors: string[];
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
  area: number;
  discrepancies: Discrepancy[];
  errors: string[];
  chainResolved: { kind: ChainKind; start: number; end: number; measured: number; model: number }[];
}

const M = 0.01;

/** Der Assistent bearbeitet explizite Öffnungen. Ältere Aufmaße behalten ihre Maßkette. */
export function hasEditableContour(config: RoomConfig): boolean {
  return Array.isArray(config.projectOpenings) || config.layout === 'custom';
}

interface GlazedOpeningSpec {
  id: 'window' | 'balconyDoor';
  label: string;
  leafLabel: string;
  sill: number;
  top: number;
  threshold: number;
  frameWidth: number;
  count: number;
  transom: number;
  transomCount: number;
  openAngle: number;
  boxDepth?: number;
  outerOpensOutward: boolean;
}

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
          'Messwert weicht von der Polygonkontur ab.',
      });
    }
  }

  // --- Maßkette Fensterwand ---
  const ww = config.windowWall;
  const seg = segments[ww.segment];
  const chainResolved: ResolvedRoom['chainResolved'] = [];
  const openings: Opening[] = [];
  const explicitOpenings = hasEditableContour(config);
  if (explicitOpenings) {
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
      if (part.kind !== 'wall') openings.push(buildGlazedOpening(glazingFromMeasurements(config, part.kind), seg, part.start, part.end));
    }
  } else errors.push('Segment der Fensterwand existiert nicht.');

  // --- Eingangstür ---
  const ed = config.entryDoor;
  const dseg = segments[ed.segment];
  if (!explicitOpenings && dseg) {
    const w = ed.width * M;
    if (w > dseg.length) errors.push('Die Eingangstür ist breiter als die Schräge.');
    const start = ed.offset === null ? (dseg.length - w) / 2 : ed.offset * M;
    openings.push(buildEntryDoor(config, dseg, start, start + w));
  } else if (!explicitOpenings) errors.push('Segment der Eingangstür existiert nicht.');

  const height = config.ceilingHeight * M;
  const construction = resolveConstruction(config, { polygon, segments, openings, height });
  return {
    config,
    polygon,
    height,
    segments,
    openings,
    ...construction,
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
  const typeLabel = o.style === 'outward' ? 'Tür nach außen' : o.style === 'sliding' ? 'Schiebetür'
    : o.style === 'passage' ? 'Durchgang' : o.style === 'tiltTurn' ? 'Drehkippfenster' : window ? 'Fenster' : 'Tür';
  const label = `${typeLabel} ${index + 1}`;
  const inset = window ? 0.045 : 0;
  const pair = window && o.leaves === 2;
  const width = (end - start - 2 * inset) / (pair ? 2 : 1);
  const leaf = (atEnd: boolean, suffix: string, name: string): Leaf => {
    const closedDir = atEnd ? mul(seg.dir, -1) : seg.dir;
    const inward = o.style === 'outward' ? mul(seg.normal, -1) : seg.normal;
    const sliding = o.style === 'sliding', tilt = o.style === 'tiltTurn';
    return {
      id: `project-opening-${index}${suffix}`, label: window ? `Fensterflügel ${index + 1}${name}` : label,
      openingId: id, layer: 'inner', part: 'main',
      hinge: pointOn(seg, atEnd ? end - inset : start + inset, window ? -0.03 : sliding ? 0.065 : 0),
      closedDir, sign: rotSign(closedDir, inward), width,
      yMin: sill + inset, yMax: top - inset, openAngle: sliding || tilt ? 0 : Math.PI / 2,
      slide: sliding ? mul(closedDir, -width) : undefined,
      tiltAngle: tilt ? (atEnd ? -1 : 1) * Math.PI / 15 : undefined,
      thicknessSide: -1, checkCollision: o.style !== 'outward',
    };
  };
  return {
    id, label, segment: seg.index, start, end, sill, top, transom: 0,
    center: pointOn(seg, (start + end) / 2),
    frameWidth: window ? 0.045 : 0.06,
    frameOffsets: window ? [-0.03] : [],
    threshold: 0,
    muntin: false,
    style: o.style,
    leaves: o.style === 'passage' ? [] : pair ? [leaf(false, '', ' links'), leaf(true, '-2', ' rechts')] : [leaf(o.hinge === 'end', '', '')],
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

function glazingFromMeasurements(c: RoomConfig, id: GlazedOpeningSpec['id']): GlazedOpeningSpec {
  const boxDepth = c.window.boxDepth * M;
  if (id === 'window') {
    const w = c.window;
    return {
      id, label: 'Doppelkastenfenster', leafLabel: 'Fensterflügel',
      sill: w.sillHeight * M, top: (w.sillHeight + w.height) * M, threshold: 0,
      frameWidth: w.frameWidth * M, count: w.leafCount, transom: w.transomHeight * M,
      transomCount: w.transomLeafCount, openAngle: w.openAngle, boxDepth, outerOpensOutward: w.outerOpensOutward,
    };
  }
  const d = c.balconyDoor;
  return {
    id, label: 'Balkontür (Kastendoppeltür)', leafLabel: 'Balkontür',
    sill: 0, top: d.height * M, threshold: d.thresholdHeight * M,
    frameWidth: d.frameWidth * M, count: d.leafCount, transom: d.transomHeight * M,
    transomCount: d.transomLeafCount, openAngle: d.openAngle, boxDepth: d.double ? boxDepth : undefined,
    outerOpensOutward: d.outerOpensOutward,
  };
}

function buildGlazedOpening(spec: GlazedOpeningSpec, seg: Segment, start: number, end: number): Opening {
  const { id, sill, top, threshold, transom, frameWidth, count, openAngle, boxDepth } = spec;
  const leafBottom = id === 'window' ? sill + frameWidth : threshold;
  const leafTop = top - transom - (transom > 0 ? frameWidth * 0.5 : 0);
  const frameOffsets = boxDepth === undefined ? [-0.03] : [-0.03, -(0.03 + boxDepth)];
  const leaves: Leaf[] = [];
  const layers = frameOffsets.map((offset, index) => ({
    offset, layer: index === 0 ? 'inner' as const : 'outer' as const,
    inward: index === 0 || !spec.outerOpensOutward,
  }));
  for (const { offset, layer, inward } of layers) {
    leaves.push(...makeLeaves(id, spec.leafLabel, seg, start, end, count, frameWidth, leafBottom, leafTop, openAngle, layer, offset, inward));
  }
  if (transom > 0) {
    const label = id === 'window' ? 'Oberlicht Fenster' : 'Oberlicht Balkontür';
    for (const { offset, layer, inward } of layers) {
      leaves.push(...makeLeaves(id, label, seg, start, end, Math.max(1, spec.transomCount), frameWidth,
        top - transom + frameWidth * 0.5, top - frameWidth, openAngle, layer, offset, inward, 'transom'));
    }
  }
  return {
    id, label: spec.label, segment: seg.index, start, end, sill, top,
    center: pointOn(seg, (start + end) / 2),
    leaves, transom, frameWidth, frameOffsets, threshold, muntin: true,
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
    frameWidth: 0.06,
    frameOffsets: [],
    threshold: 0,
    muntin: false,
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
  if (leaf.slide || leaf.tiltAngle) {
    const hinge = leaf.slide ? add(leaf.hinge, leaf.slide) : leaf.hinge;
    const tip = add(leaf.hinge, mul(leaf.closedDir, leaf.width));
    const depth = leaf.slide ? 0.04 : Math.abs(Math.sin(leaf.tiltAngle ?? 0)) * (leaf.yMax - leaf.yMin);
    const shift: V2 = [-leaf.closedDir[1] * depth, leaf.closedDir[0] * depth];
    return [sub(hinge, shift), sub(tip, shift), add(tip, shift), add(hinge, shift)];
  }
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

