/**
 * Sechs Einrichtungskonzepte (A–F).
 * Koordinaten in ZENTIMETERN laut Skizze (x nach rechts, y nach unten = Richtung Tür),
 * jeweils Mittelpunkt der Grundfläche. Ausrichtung = Richtung, in die die Vorderseite zeigt:
 * N = zum Fenster/Balkon, S = zur Eingangsseite, E = zur rechten Wand, W = zur linken Wand.
 */
import type { FurnitureType, ItemState, Params, PlanState } from '../core/types';
import { getDef, withDefaults } from '../furniture/registry';

type Facing = 'N' | 'E' | 'S' | 'W' | number;

const ROT: Record<'N' | 'E' | 'S' | 'W', number> = { N: Math.PI, E: Math.PI / 2, S: 0, W: -Math.PI / 2 };

let counter = 0;
function I(type: FurnitureType, x: number, y: number, facing: Facing, params: Params = {}, name?: string, elevation = 0): ItemState {
  const def = getDef(type);
  return {
    id: `${type}-${++counter}`,
    type,
    name: name ?? def.defaultName,
    x: x / 100,
    z: y / 100,
    y: elevation / 100,
    rot: typeof facing === 'number' ? (facing * Math.PI) / 180 : ROT[facing],
    params: withDefaults(type, params),
    visible: true,
    locked: false,
  };
}

export interface Preset {
  id: string;
  letter: string;
  name: string;
  summary: string;
  rationale: string[];
  build(): PlanState;
}

const W = 357.4; // Raumbreite

export const PRESETS: Preset[] = [
  {
    id: 'A',
    letter: 'A',
    name: 'Bestehende Einrichtung',
    summary: 'Wie heute: Hochbett direkt am Fenster an der linken Wand, Arbeitsplatz darunter, Couch weiter unten, Bild an der rechten Wand.',
    rationale: [
      'Referenz = aktueller Zustand: Das Hochbett steht ohne Abstand an der Fensterwand.',
      'Folge: Die unteren Fensterflügel lassen sich nicht öffnen. Gelüftet wird über die große Balkontür und die Oberlichter – die Oberlichter sind vom Bett aus erreichbar.',
      'Schreibtisch längs unter dem Bett zwischen den Säulen, Blick zur Wand, Tageslicht von rechts.',
      'Absperrschrankengitter hochkant als Leiter, Ablagebrett im Rahmen am Kopfende als Nachttisch.',
      'Rechts bleibt ein durchgehender, breiter Gang von der Tür zum Balkon; Obstkisten und Bild enden vor dem Türschwenk.',
    ],
    build: () => ({
      version: 1,
      name: 'A · Bestehende Einrichtung',
      origin: 'A',
      items: [
        I('loftBed', 81.5, 115, 'E', { ladderSide: 'front', ladderPos: 'foot', headEnd: 'left', lowerBack: 'shelf', shelfLevels: '150, 172', nightShelf: 'headInside' }),
        I('desk', 45.5, 115, 'E', { pc: 'deskLeft' }),
        I('officeChair', 124, 115, 'W'),
        I('couch', 72, 410, 'E', { shape: 'straight', width: 2.2, depth: 0.98 }),
        I('chest', 190, 410, 'E', { width: 1.0, depth: 0.55 }),
        I('rug', 185, 405, 'E', { width: 2.0, depth: 1.5 }),
        I('screen', W - 1.75, 310, 'W', { width: 2.3, bottomHeight: 0.7, style: 'frame' }),
        I('crateShelf', W - 21, 310, 'W', { cols: 4, rows: 2, crateLength: 0.44 }),
        I('projector', 22, 301, 'E', { mount: 'ceiling', ceilingDrop: 0.4 }),
        I('wardrobe', W - 31, 125, 'W'),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
  {
    id: 'B',
    letter: 'B',
    name: 'Arbeitsplatz am Fenster',
    summary: 'Schreibtisch direkt vor dem Fenster mit Blick nach draußen, Hochbett quer an der Rückwand, eigenständiger Wohnbereich mit Blick zur linken Wand.',
    rationale: [
      'Tisch steht direkt vor dem Fenster, Tischplatte (74 cm) unter der Brüstung (85 cm).',
      'Monitore bleiben an der Tischhinterkante – die unteren Fensterflügel bleiben zu, gelüftet wird über Oberlichter und Balkontür.',
      'Blick ins Freie; Nachteil: Gegenlicht auf den Bildschirmen tagsüber (Vorhang/Jalousie hilft).',
      'Hochbett quer an der unteren Wand (zwischen Versatz und Türbereich) – schläft „hinten“, unten Stauraum.',
      'Couch an der rechten Wand, Projektionsfläche gegenüber an der linken Wand, Obstkisten darunter.',
      'Kleiderschrank oben rechts neben der Balkontür, Weg zum Balkon zwischen Schreibtisch und Schrank.',
    ],
    build: () => ({
      version: 1,
      name: 'B · Arbeitsplatz am Fenster',
      origin: 'B',
      items: [
        I('desk', 80, 46.5, 'S', { pc: 'floorRight' }),
        I('officeChair', 80, 124, 'N'),
        I('loftBed', 138, 440.5, 'N', { ladderSide: 'front', ladderPos: 'custom', ladderOffset: -0.72, headEnd: 'left', nightShelf: 'crate' }),
        I('bookshelf', 120, 506, 'N', { width: 1.6, height: 1.3, depth: 0.3, shelves: 3 }, 'Regal unter dem Bett'),
        I('couch', W - 52, 284, 'W', { shape: 'straight', width: 2.0, depth: 1.0 }),
        I('rug', 205, 280, 'W', { width: 1.7, depth: 1.2 }),
        I('screen', 1.75, 251, 'E', { width: 2.3, bottomHeight: 1.2 }),
        I('crateShelf', 21, 275, 'E', { cols: 4, rows: 2, crateLength: 0.4, seed: 12 }),
        I('projector', 335.4, 260, 'W', { mount: 'ceiling', ceilingDrop: 0.15 }),
        I('wardrobe', W - 30, 112, 'W', { width: 1.0, depth: 0.58 }),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
  {
    id: 'C',
    letter: 'C',
    name: 'Integriertes Büro',
    summary: 'Hochbett parallel zur Fensterwand, Schreibtisch quer darunter mit Regalen zwischen den Säulen; großer Wohnbereich mit L-Couch.',
    rationale: [
      'Bett steht quer vor der Fensterwand (Längsachse parallel), 62 cm Abstand – Flügel schwenken frei.',
      'Schreibtisch quer zur Bettachse unter dem Bett: Fenster links vom Sitzplatz, Licht fällt seitlich unter das Bett.',
      'Regale an der Fensterseite und an der Stirnseite zwischen den Säulen, oberhalb der Monitore (145/172 cm).',
      'Ohne Geländer bleibt der Blick vom Bett zur Projektionsfläche frei; Ablage am Kopfende zur Wohnseite.',
      'Die gesamte untere Raumhälfte wird Wohnzimmer: L-Couch mit Ottomane, Militärkiste als Tisch, Bild an der rechten Wand.',
    ],
    build: () => ({
      version: 1,
      name: 'C · Integriertes Büro',
      origin: 'C',
      items: [
        I('loftBed', 115, 143.5, 'S', { ladderSide: 'front', ladderPos: 'custom', ladderOffset: 0.3, headEnd: 'right', lowerBack: 'shelf', lowerLeft: 'shelf', shelfLevels: '145, 172', nightShelf: 'beamCap' }),
        I('desk', 172.5, 143.5, 'W', { pc: 'deskRight' }),
        I('officeChair', 100, 143.5, 'E'),
        I('couch', 74, 397.5, 'E', { shape: 'L', width: 2.45, depth: 1.02, chaiseSide: 'left', chaiseLength: 1.6, chaiseWidth: 0.95 }),
        I('chest', 215, 362, 'E', { width: 0.95, depth: 0.52, style: 'army' }),
        I('rug', 195, 360, 'E', { width: 2.0, depth: 1.6, color: 'rug_sand' }),
        I('screen', W - 1.75, 310, 'W', { width: 2.3, bottomHeight: 0.99 }),
        I('crateShelf', W - 21, 310, 'W', { cols: 4, rows: 2, crateLength: 0.44, seed: 3 }),
        I('projector', 22, 301, 'E', { mount: 'ceiling', ceilingDrop: 0.15 }),
        I('wardrobe', W - 31, 120, 'W'),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
  {
    id: 'D',
    letter: 'D',
    name: 'Großzügige Lounge',
    summary: 'Maximale L-Couch (260 cm + Ottomane 175 cm) an der gestuften linken Wand, fast 2 m Bildbreite, zentraler Couchtisch, Arbeitsplatz kompakt unter dem Bett.',
    rationale: [
      'Die gestufte linke Wand wird zur Rückwand der Couch: Hauptteil 260 cm, Ottomane füllt die Nische am Versatz.',
      'Hochbett parallel zur Fensterwand gibt die gesamte untere Raumhälfte für die Lounge frei.',
      'Größtmögliches Bild für den Epson EH-TW4400: 232 cm breit (105″) direkt auf der rechten Wand, Beamer an der Decke über der Couch, Obstkisten darunter.',
      'Arbeitsplatz kompakt unter dem Hochbett (rechte Hälfte), Fenster links – der Bereich vor dem Fenster bleibt frei.',
      'Voile-Vorhang vor der Balkontür, Verkehrsschild über der Couch – Lounge mit Straßen-Charme.',
    ],
    build: () => ({
      version: 1,
      name: 'D · Großzügige Lounge',
      origin: 'D',
      items: [
        I('loftBed', 115, 143.5, 'S', { ladderSide: 'front', ladderPos: 'custom', ladderOffset: 0.3, headEnd: 'right', nightShelf: 'headInside', upperBack: 'boards', upperBoardStyle: 'slatted', fairyLights: 'frame', fairyColor: 'warm' }),
        I('desk', 172.5, 143.5, 'W', { pc: 'deskRight', monitorAngle: 18 }),
        I('officeChair', 100, 143.5, 'E'),
        I('couch', 74, 397.5, 'E', { shape: 'L', width: 2.45, depth: 1.02, chaiseSide: 'left', chaiseLength: 1.75, chaiseWidth: 1.0, fabric: 'fabric_teddy', accent: 'fabric_sage', arms: 'wide' }),
        I('chest', 215, 362, 'E', { width: 1.0, depth: 0.55 }),
        I('rug', 200, 360, 'E', { width: 2.4, depth: 1.8, color: 'rug_cream' }),
        I('screen', W - 0.3, 310, 'W', { width: 2.32, bottomHeight: 0.68, style: 'paint' }),
        I('crateShelf', W - 21, 310, 'W', { cols: 4, rows: 2, crateLength: 0.44, seed: 21 }),
        I('projector', 22, 301, 'E', { mount: 'ceiling', ceilingDrop: 0.4 }),
        I('wardrobe', W - 31, 120, 'W'),
        I('windowCurtain', 251, 10, 'S', { width: 1.4, fabric: 'curtain_sheer' }, 'Vorhang Balkontür'),
        I('roadSign', 1.0, 300, 'E', { mount: 'wall', sign: 'noEntry', signHeight: 1.7, size: 0.5 }, 'Schild über der Couch'),
      ],
    }),
  },
  {
    id: 'E',
    letter: 'E',
    name: 'Raumzonierung',
    summary: 'Hochbett als Raumteiler quer durch die Mitte: freie Fensterzone mit Balkonbezug, Arbeitszone unter dem Bett, Wohnzone zur Tür hin.',
    rationale: [
      'Das Bett trennt den Raum in drei Zonen – vom Wohnbereich aus sieht man Regale statt Bett.',
      'Regal an der Wohnseite zwischen den Säulen auf 120/150 cm bildet eine halbtransparente Trennwand.',
      'Schreibtisch quer unter dem Bett, Blick nach Osten, Fenster links-vorne.',
      'Wohnzone: Couch an der gestuften linken Wand, Bild an der rechten Wand, Beamer an der Decke.',
      'Fensterzone bleibt bewusst leer (Teppich, Leinenvorhang): Fenster und Balkontür sind direkt erreichbar, ein Sessel würde den Weg dorthin auf ~55 cm verengen.',
    ],
    build: () => ({
      version: 1,
      name: 'E · Raumzonierung',
      origin: 'E',
      items: [
        I('loftBed', 115, 231.5, 'S', { ladderSide: 'front', ladderPos: 'custom', ladderOffset: 0.5, headEnd: 'right', lowerFront: 'shelf', shelfLevels: '120, 150', shelfDepth: 0.2, nightShelf: 'headInside', fairyLights: 'canopy', fairyColor: 'cold', fairyPattern: 'twinkle' }),
        I('desk', 145.5, 232, 'W', { pc: 'deskLeft' }),
        I('officeChair', 72, 232, 'E'),
        I('couch', 72, 425, 'E', { shape: 'straight', width: 1.9, depth: 0.98, fabric: 'fabric_sage', accent: 'fabric_boucle' }),
        I('chest', 200, 445, 'E', { width: 0.8, depth: 0.5, style: 'tool' }, 'Werkzeugkiste'),
        I('rug', 190, 430, 'E', { shape: 'round', width: 1.7, color: 'rug_sand' }),
        I('screen', W - 1.75, 330, 'W', { width: 1.75, bottomHeight: 1.39 }),
        I('crateShelf', W - 21, 338, 'W', { cols: 4, rows: 2, crateLength: 0.4, seed: 33 }),
        I('projector', 92, 321, 'E', { mount: 'ceiling', ceilingDrop: 0.15 }),
        I('trafficCone', 330, 205, 'S', {}, 'Leitkegel mit Warnleuchte'),
        I('windowCurtain', 78.5, 10, 'S', { width: 1.5 }, 'Vorhang Fenster'),
        I('rug', 150, 95, 'S', { width: 1.6, depth: 0.9, color: 'rug_grey' }, 'Teppich Fensterzone'),
        I('wardrobe', W - 30, 120, 'W', { width: 1.0, depth: 0.58 }),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
  {
    id: 'F',
    letter: 'F',
    name: 'Lounge-Loft (experimentell)',
    summary: 'Hochbett mit „Arbeitshöhle“ an der Rückwand, das ganze Tageslichtdrittel wird Lounge mit Balkonbezug, Kino an der linken Wand.',
    rationale: [
      'Umkehr der üblichen Logik: Schlafen und konzentriertes Arbeiten hinten (dunkel, ruhig), Wohnen vorne im Licht.',
      'Unter dem Bett entsteht eine verbretterte Arbeitshöhle mit Baustellenschild – Monitore blicken zur Wand, keine Spiegelungen. Bauplane als Bettvorhang, Obstkiste als Nachttisch.',
      'L-Couch an der rechten Wand, Ottomane zum Balkon: Liegeplatz mit Blick nach draußen.',
      'Projektionsfläche direkt auf die linke Wand, Obstkisten darunter, Kabeltrommel als Couchtisch, Kistenhocker als Extra-Platz.',
      'Schrank im Fenstereck – der hohe Raum bleibt in der Mitte frei und wirkt großzügig.',
    ],
    build: () => ({
      version: 1,
      name: 'F · Lounge-Loft',
      origin: 'F',
      items: [
        I('loftBed', 138, 440.5, 'N', { ladderSide: 'front', ladderPos: 'custom', ladderOffset: -0.85, headEnd: 'left', upperFront: 'curtain', upperCurtainClosed: 0.3, upperCurtainFabric: 'curtain_tarpBlue', lowerBack: 'boards', lowerRight: 'boards', lowerBoardStyle: 'vertical', nightShelf: 'crate', fairyLights: 'under', fairyColor: 'baustelle', fairyPattern: 'chase', underGlow: 'warm' }),
        I('desk', 138, 466, 'N', { pc: 'floorLeft' }),
        I('officeChair', 138, 398, 'S'),
        I('couch', W - 52, 225, 'W', { shape: 'L', width: 2.6, depth: 1.0, chaiseSide: 'left', chaiseLength: 1.65, chaiseWidth: 0.9, fabric: 'fabric_boucle', accent: 'fabric_rust' }),
        I('cableDrum', 160, 240, 'W', { diameter: 0.6, height: 0.48 }, 'Kabeltrommel-Tisch'),
        I('rug', 200, 270, 'W', { width: 2.2, depth: 1.8, color: 'rug_cream' }),
        I('screen', 0.3, 271, 'E', { width: 1.95, bottomHeight: 0.78, style: 'paint' }),
        I('crateShelf', 21, 270, 'E', { cols: 3, rows: 2, crateLength: 0.5, seed: 44 }),
        I('projector', 305.4, 280, 'W', { mount: 'ceiling', ceilingDrop: 0.6 }),
        I('wardrobe', 31, 117, 'E', { width: 1.1 }),
        I('warningLight', 335, 72, 'W', { mount: 'bake', pattern: 'flash', speed: 0.7 }, 'Leitbake mit Warnleuchte'),
        I('warningLight', 31, 117, 'E', { mount: 'solo', pattern: 'blink', phase: 0.5 }, 'Warnleuchte auf dem Schrank', 220),
        I('roadSign', 138, 521.0, 'N', { mount: 'wall', sign: 'construction', signHeight: 1.5, size: 0.55 }, 'Baustellenschild in der Arbeitshöhle'),
        I('beerCrate', 75, 335, 'W', { count: 2, cushion: true }, 'Kistenhocker'),
        I('plant', 335, 395, 'S', { spread: 0.44, height: 1.1 }),
      ],
    }),
  },
  {
    id: 'G',
    letter: 'G',
    name: 'Hochebene & Ankleide',
    summary: 'Weiterentwicklung von B: Arbeitsplatz vor dem Fenster, Hochbett hinten quer, darüber setzt sich eine Hochebene über der Eingangstür fort. Regalwand neben der Absperrgitter-Leiter schließt den Bettblock, darunter eine Ankleide.',
    rationale: [
      'Die Hochebene (Oberkante 232 cm, Unterkante 218 cm) liegt 20 cm über dem Bett und über der 210 cm hohen Tür – die Tür geht frei auf.',
      'Sie deckt die Eingangsecke samt Schräge ab: 1,0 × 1,6 m Chill-Fläche mit Matratze und Kissen, getragen von zwei Säulen und Wandauflagern.',
      'Couch rückt Richtung Fenster, dadurch wird der Platz neben der Leiter frei: Die Vorderseite unter dem Bett wird zur Regalwand.',
      'Unter dem Bett entsteht eine Ankleide (Schrank 150 cm hoch, passt unter die Kopfbänder), erreichbar direkt vom Eingang unter der Hochebene.',
      'Monitore 63 cm von der Tischkante: auch die unteren Fensterflügel gehen über den Tisch auf.',
    ],
    build: () => ({
      version: 1,
      name: 'G · Hochebene & Ankleide',
      origin: 'G',
      items: [
        I('desk', 80, 46.5, 'S', { pc: 'floorRight', monitorDistance: 0.63 }),
        I('officeChair', 80, 124, 'N'),
        I('loftBed', 138, 440.5, 'N', { ladderSide: 'front', ladderPos: 'foot', headEnd: 'right', nightShelf: 'headInside', lowerFront: 'shelfBack', shelfCount: 4, shelfFrom: 0.3, shelfTo: 1.55, shelfDividers: 2, fairyLights: 'frame', fairyColor: 'warm' }),
        I('platform', 305.2, 441, 'S', { surface: 'chill', fairy: true }),
        I('wardrobe', 138, 491, 'N', { width: 1.2, depth: 0.6, height: 1.5 }, 'Kleiderschrank (Ankleide unter dem Bett)'),
        I('couch', W - 52, 195, 'W', { shape: 'straight', width: 2.0, depth: 1.0 }),
        I('chest', 185, 195, 'W', { width: 1.0, depth: 0.55 }),
        I('rug', 205, 200, 'W', { width: 1.9, depth: 1.3 }),
        I('screen', 0.3, 215, 'E', { width: 2.3, bottomHeight: 0.9, style: 'paint' }),
        I('crateShelf', 21, 215, 'E', { cols: 4, rows: 2, crateLength: 0.4, seed: 51 }),
        I('projector', 335, 215, 'W', { mount: 'ceiling', ceilingDrop: 0.25 }),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
  {
    id: 'H',
    letter: 'H',
    name: 'Hochebene & Durchgang',
    summary: 'Weiterentwicklung von B: Arbeitsplatz vor dem Fenster, Hochbett hinten quer, darüber eine Hochebene über der Eingangstür. Ein in die Hochebene eingebauter Schrank direkt vor der Tür schließt den Eingang ab – man geht einmal unter dem Hochbett durch und steht in der Lounge.',
    rationale: [
      'Die Hochebene (Oberkante 232 cm, Unterkante 218 cm) liegt 20 cm über dem Bett und über der 210 cm hohen Tür – die Tür geht frei auf.',
      'Einbauschrank als Teil der Hochebene: Die Ebene ist 55 cm länger, der Schrank sitzt darunter zwischen vier Säulen (12 × 8). Die Säulen sind die Schrankecken, die Ebene ist der Deckel, gelbe Schalungsplatten bilden Seiten und Rückwand.',
      'Der Schrank öffnet zum Raum: Gerüstrohr als Kleiderstange auf 200 cm, darunter Obstkisten, davor eine blaue Bauplane. Auf der Rückseite zur Diele ist ein flaches Regal für Schlüssel und Kram.',
      'Unter dem Bett ist Stauraum an allen Wandseiten: hinten und an der Kopfseite Regale mit 5 Böden, vorne hinter der Absperrgitter-Leiter (Fußende, 115 cm) ebenfalls.',
      'Weg in den Raum: vom Eingang unter dem Bett hindurch (lichte Höhe 186 cm) und vorne am Kopfende hinaus. Die Couch ist 30 cm Richtung Fenster gerückt, damit vor dem Schrank 50 cm Platz bleiben.',
      'Monitore bleiben an der Tischhinterkante; unten bleibt das Fenster zu, gelüftet wird über Oberlichter und Balkontür.',
    ],
    build: () => ({
      version: 1,
      name: 'H · Hochebene & Durchgang',
      origin: 'H',
      items: [
        I('desk', 80, 46.5, 'S', { pc: 'floorRight' }),
        I('officeChair', 80, 124, 'N'),
        I('loftBed', 138, 440.5, 'N', { ladderSide: 'front', ladderPos: 'foot', headEnd: 'right', nightShelf: 'headInside', fairyLights: 'frame', fairyColor: 'warm', lowerBack: 'shelf', lowerRight: 'shelf', lowerFront: 'shelf', lowerFrontSpan: 'foot', lowerSpanLen: 1.15, shelfCount: 5, shelfFrom: 0.3, shelfTo: 1.6, shelfFill: true }),
        I('platform', 305.2, 441, 'S', { surface: 'chill', fairy: true, closet: 'hangCrates', closetOpen: 'room', closetFront: 'curtain', closetFabric: 'curtain_tarpBlue', closetPanel: 'formwork' }, 'Hochebene mit Einbauschrank'),
        I('couch', W - 52, 160, 'W', { shape: 'straight', width: 1.9, depth: 1.0 }),
        I('chest', 185, 195, 'W', { width: 1.0, depth: 0.55 }),
        I('rug', 205, 200, 'W', { width: 1.9, depth: 1.3 }),
        I('screen', 0.3, 215, 'E', { width: 2.3, bottomHeight: 0.9, style: 'paint' }),
        I('crateShelf', 21, 215, 'E', { cols: 4, rows: 2, crateLength: 0.4, seed: 51 }),
        I('projector', 335, 215, 'W', { mount: 'ceiling', ceilingDrop: 0.25 }),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
  {
    id: 'I',
    letter: 'I',
    name: 'Schrankwand & Eckcouch',
    summary: 'Weiterentwicklung von H: Der Einbauschrank der Hochebene läuft als Schrankwand vor dem Hochbett weiter. Oben wird sie zur Brüstung (Geländer & Sichtschutz), am Ende ist eine Stufe mit dem Absperrgitter als Leiter davor. Die Eckcouch steht direkt unter der Brüstung – Absprung vom Bett oder von der Hochebene.',
    rationale: [
      'Schrankwand 55 cm tief, von der Wand rechts bis 150 cm vor das Bett: unter der Hochebene bis 218 cm, vor dem Bett bis 252 cm, also 40 cm Brüstung über der Matratze.',
      'Der Schrank öffnet zur Diele und zum Gang unter dem Bett: Man geht vom Eingang unter der Hochebene und dem Bett entlang an Stange und Obstkisten vorbei (begehbare Ankleide) und kommt am Kopfende vorne in den Raum.',
      'Über dem Zwischenboden auf Matratzenhöhe ist hinter der Brüstung ein zum Bett offenes Fach (Nachttisch, Bücher).',
      'Am linken Ende ist die Schrankwand 1 m breit nur matratzenhoch: eine Stufe zum Einsteigen, davor das Absperrgitter als Leiter.',
      'Eckcouch (230 + Ottomane 155) in der Ecke Wand rechts/Schrankwand: Die Ottomane liegt direkt unter Brüstung und Hochebene – Sprungkissen. Der lange Teil schaut zur Leinwand.',
      'Monitore bleiben an der Tischhinterkante; gelüftet wird über Oberlichter und Balkontür.',
    ],
    build: () => ({
      version: 1,
      name: 'I · Schrankwand & Eckcouch',
      origin: 'I',
      items: [
        I('desk', 80, 46.5, 'S', { pc: 'floorRight' }),
        I('officeChair', 80, 124, 'N'),
        I('loftBed', 138, 440.5, 'N', { ladderSide: 'front', ladderPos: 'foot', headEnd: 'right', nightShelf: 'headInside', fairyLights: 'frame', fairyColor: 'warm', ladderStyle: 'none', lowerBack: 'shelf', lowerRight: 'shelf', shelfCount: 5, shelfFrom: 0.3, shelfTo: 1.6, shelfFill: true }),
        I('platform', 305.2, 441, 'S', { surface: 'chill', fairy: true, closet: 'hangCrates', closetOpen: 'entry', closetFront: 'curtain', closetFabric: 'curtain_tarpBlue', closetPanel: 'formwork', closetBackShelf: false, closetExtend: 1.5, closetExtendSide: 'left', closetStepLen: 1.0, closetLadder: true, closetExtendHeight: 2.52 }, 'Hochebene mit Schrankwand'),
        I('couch', W - 50, 190, 'W', { shape: 'L', width: 2.3, depth: 1.0, chaiseSide: 'right', chaiseLength: 1.55, chaiseWidth: 0.95 }, 'Eckcouch (Sprungkissen)'),
        I('beerCrate', 150, 200, 'W', {}, 'Bierkiste als Beistelltisch'),
        I('rug', 205, 175, 'W', { width: 1.9, depth: 1.3 }),
        I('screen', 0.3, 198, 'E', { width: 2.3, bottomHeight: 0.9, style: 'paint' }),
        I('crateShelf', 21, 198, 'E', { cols: 4, rows: 2, crateLength: 0.4, seed: 51 }),
        I('projector', 335, 198, 'W', { mount: 'ceiling', ceilingDrop: 0.25 }),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
  {
    id: 'J',
    letter: 'J',
    name: 'Kaufmöbel: KLEPPSTAD & KALLAX',
    summary: 'Günstigste Kaufvariante (ca. 125 €): IKEA KLEPPSTAD (79 × 55 × 176) und ein KALLAX 1 × 4 vor dem Fußende des Hochbetts, zum Raum offen. Leiter an der Hochebene zwischen Schrank und Couch.',
    rationale: [
      'Einziger Eigenbau bleibt die Hochebene (Deck + 2 Säulen, wie das Bett). Alles andere sind Kaufmöbel, die in die nächste Wohnung mitkommen.',
      'Der Schrank steht vor dem Fußende des Betts und zeigt zum Raum. Daneben hängt das Absperrgitter als Leiter an der Hochebene, also zwischen Schrank und Couch. Über die Ebene geht es ins Bett.',
      'Zwischen den hinteren Säulen der Hochebene und vorne zwischen den Bettsäulen hinter dem Schrank stehen Deko-Bretter. Die sieht man, wenn man vom Eingang durch den Tunnel unter dem Bett geht, und durch das Gitter auch vom Raum aus.',
      'KLEPPSTAD 79 × 55 × 176 cm (ca. 69 €) mit 2 Türen, daneben ein KALLAX 1 × 4 (42 × 39 × 147 cm, ca. 55 €) ohne Boxen. KALLAX hat keine Rückwand, durch die Fächer sieht man auf die Deko-Bretter dahinter.',
      'Schrankwand 121 cm statt 150 cm. Der Ausgang aus dem Tunnel am Kopfende bleibt 97 cm breit.',
    ],
    build: () => ({
      version: 1,
      name: 'J · Kaufmöbel: KLEPPSTAD & KALLAX',
      origin: 'J',
      items: [
        I('desk', 80, 46.5, 'S', { pc: 'floorRight' }),
        I('officeChair', 80, 124, 'N'),
        I('loftBed', 138, 440.5, 'N', { ladderStyle: 'none', headEnd: 'right', nightShelf: 'headInside', fairyLights: 'frame', fairyColor: 'warm', lowerRight: 'shelf', lowerFront: 'shelf', lowerFrontSpan: 'foot', lowerSpanLen: 1.0, lowerFrontFill: 'deco', shelfCount: 5, shelfFrom: 0.3, shelfTo: 1.6, shelfFill: true, lowerBack: 'shelf' }),
        I('wardrobe', 213.5, 331, 'N', { width: 0.79, depth: 0.55, height: 1.76, doors: 2, doorType: 'swing', material: 'whiteLacquer' }, 'IKEA KLEPPSTAD 79 × 55 × 176'),
        I('kallax', 153, 339, 'N', { cols: 1, rows: 4, depth: 0.39, boxes: false, color: 'whiteLacquer' }, 'IKEA KALLAX 1 × 4'),
        I('platform', 305.2, 441, 'S', { surface: 'chill', fairy: true, ladder: 'back', postShelves: true }, 'Hochebene mit Leiter & Deko-Regal'),
        I('couch', W - 52, 153, 'W', { shape: 'straight', width: 1.75, depth: 1.0 }),
        I('chest', 185, 195, 'W', { width: 1.0, depth: 0.55 }),
        I('rug', 205, 200, 'W', { width: 1.9, depth: 1.3 }),
        I('screen', 0.3, 215, 'E', { width: 2.3, bottomHeight: 0.9, style: 'paint' }),
        I('crateShelf', 21, 215, 'E', { cols: 4, rows: 2, crateLength: 0.4, seed: 51 }),
        I('projector', 335, 215, 'W', { mount: 'ceiling', ceilingDrop: 0.25 }),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
  {
    id: 'K',
    letter: 'K',
    name: 'Kaufmöbel: PAX mit Vorhang',
    summary: 'IKEA PAX-Korpus 100 × 58 × 201 cm vor dem Fußende, statt Türen eine Bauplane davor. Er reicht bis knapp unter die Längsbalken und dient oben als Ablage neben dem Bett.',
    rationale: [
      'Einziger Eigenbau bleibt die Hochebene (Deck + 2 Säulen, wie das Bett). Alles andere sind Kaufmöbel, die in die nächste Wohnung mitkommen.',
      'Der Schrank steht vor dem Fußende des Betts und zeigt zum Raum. Daneben hängt das Absperrgitter als Leiter an der Hochebene, also zwischen Schrank und Couch. Über die Ebene geht es ins Bett.',
      'Zwischen den hinteren Säulen der Hochebene und vorne zwischen den Bettsäulen hinter dem Schrank stehen Deko-Bretter. Die sieht man, wenn man vom Eingang durch den Tunnel unter dem Bett geht, und durch das Gitter auch vom Raum aus.',
      'PAX-Korpus 100 × 58 × 201 cm (ca. 100 €, Kleiderstange und Böden extra). Statt Türen ein Vorhang an einer Stange, das spart die Türen und den Schwenkbereich vor dem Schrank.',
      'Mit 201 cm ist er 1 cm höher als die Unterkante der Längsbalken (200 cm), steht aber davor. Die Oberseite liegt 11 cm unter der Matratze und ist vom Bett aus eine Ablage.',
    ],
    build: () => ({
      version: 1,
      name: 'K · Kaufmöbel: PAX mit Vorhang',
      origin: 'K',
      items: [
        I('desk', 80, 46.5, 'S', { pc: 'floorRight' }),
        I('officeChair', 80, 124, 'N'),
        I('loftBed', 138, 440.5, 'N', { ladderStyle: 'none', headEnd: 'right', nightShelf: 'headInside', fairyLights: 'frame', fairyColor: 'warm', lowerRight: 'shelf', lowerFront: 'shelf', lowerFrontSpan: 'foot', lowerSpanLen: 1.0, lowerFrontFill: 'deco', shelfCount: 5, shelfFrom: 0.3, shelfTo: 1.6, shelfFill: true, lowerBack: 'shelf' }),
        I('wardrobe', 203, 329.5, 'N', { width: 1.0, depth: 0.58, height: 2.01, doors: 2, doorType: 'curtain', material: 'whiteLacquer' }, 'IKEA PAX 100 × 58 × 201 (Vorhang)'),
        I('platform', 305.2, 441, 'S', { surface: 'chill', fairy: true, ladder: 'back', postShelves: true }, 'Hochebene mit Leiter & Deko-Regal'),
        I('couch', W - 52, 153, 'W', { shape: 'straight', width: 1.75, depth: 1.0 }),
        I('chest', 185, 195, 'W', { width: 1.0, depth: 0.55 }),
        I('rug', 205, 200, 'W', { width: 1.9, depth: 1.3 }),
        I('screen', 0.3, 215, 'E', { width: 2.3, bottomHeight: 0.9, style: 'paint' }),
        I('crateShelf', 21, 215, 'E', { cols: 4, rows: 2, crateLength: 0.4, seed: 51 }),
        I('projector', 335, 215, 'W', { mount: 'ceiling', ceilingDrop: 0.25 }),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
  {
    id: 'L',
    letter: 'L',
    name: 'Kaufmöbel: Baumarkt & MULIG',
    summary: 'Billig und robust (ca. 65 €): verzinktes Schwerlastregal 90 × 45 × 180 vor dem Fußende, ein IKEA MULIG Kleiderständer im Tunnel unter dem Bett als begehbare Ankleide.',
    rationale: [
      'Einziger Eigenbau bleibt die Hochebene (Deck + 2 Säulen, wie das Bett). Alles andere sind Kaufmöbel, die in die nächste Wohnung mitkommen.',
      'Der Schrank steht vor dem Fußende des Betts und zeigt zum Raum. Daneben hängt das Absperrgitter als Leiter an der Hochebene, also zwischen Schrank und Couch. Über die Ebene geht es ins Bett.',
      'Zwischen den hinteren Säulen der Hochebene und vorne zwischen den Bettsäulen hinter dem Schrank stehen Deko-Bretter. Die sieht man, wenn man vom Eingang durch den Tunnel unter dem Bett geht, und durch das Gitter auch vom Raum aus.',
      'Schwerlastregal verzinkt 90 × 45 × 180 cm, 5 Böden (ca. 45–65 €), werkzeuglos gesteckt, mit Obstkisten und Deko. Offen nach beiden Seiten.',
      'Ein MULIG Kleiderständer 99 × 46 × 152 cm (ca. 10 €) steht hinten an der Wand unter dem Bett, mittig zwischen den Kopfbändern. Der Tunnel wird damit zur Ankleide und bleibt 87 cm breit.',
    ],
    build: () => ({
      version: 1,
      name: 'L · Kaufmöbel: Baumarkt & MULIG',
      origin: 'L',
      items: [
        I('desk', 80, 46.5, 'S', { pc: 'floorRight' }),
        I('officeChair', 80, 124, 'N'),
        I('loftBed', 138, 440.5, 'N', { ladderStyle: 'none', headEnd: 'right', nightShelf: 'headInside', fairyLights: 'frame', fairyColor: 'warm', lowerRight: 'shelf', lowerFront: 'shelf', lowerFrontSpan: 'foot', lowerSpanLen: 1.0, lowerFrontFill: 'deco', shelfCount: 5, shelfFrom: 0.3, shelfTo: 1.6, shelfFill: true }),
        I('heavyShelf', 208, 336, 'N', { width: 0.9, depth: 0.45, height: 1.8, levels: 5, fill: 'mixed' }, 'Schwerlastregal 90 × 45 × 180'),
        I('clothesRack', 138, 497, 'N', { width: 0.99, depth: 0.46, height: 1.52 }, 'IKEA MULIG'),
        I('platform', 305.2, 441, 'S', { surface: 'chill', fairy: true, ladder: 'back', postShelves: true }, 'Hochebene mit Leiter & Deko-Regal'),
        I('couch', W - 52, 153, 'W', { shape: 'straight', width: 1.75, depth: 1.0 }),
        I('chest', 185, 195, 'W', { width: 1.0, depth: 0.55 }),
        I('rug', 205, 200, 'W', { width: 1.9, depth: 1.3 }),
        I('screen', 0.3, 215, 'E', { width: 2.3, bottomHeight: 0.9, style: 'paint' }),
        I('crateShelf', 21, 215, 'E', { cols: 4, rows: 2, crateLength: 0.4, seed: 51 }),
        I('projector', 335, 215, 'W', { mount: 'ceiling', ceilingDrop: 0.25 }),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
  {
    id: 'M',
    letter: 'M',
    name: 'Kallax-Wand & Eckcouch',
    summary: 'Eine KALLAX-Wand (5 × 5 + 1 × 4) über die ganze Bettlänge, davor das Absperrgitter als Leiter, im Raum eine Eckcouch. Die Ecke über der Tür füllt eine einzige 42-mm-Platte auf Bettniveau, ohne Säule. Der Eingang ist offen, unter dem Bett liegt die Ankleide.',
    rationale: [
      'KALLAX 5 × 5 (182 × 39 × 182 cm) und 1 × 4 (42 × 39 × 147 cm) stehen vor dem Bett, zusammen 224 cm, also fast die ganze Bettlänge von 230 cm. Sie werden mit den Bettsäulen verschraubt und sind von beiden Seiten offen: Vorne zum Raum stehen Bücher und Deko, hinten im Tunnel erreicht man die Fächer von der Ankleide aus.',
      'Das Absperrgitter steht 44 cm vor dem Bett direkt vor der KALLAX-Wand. Man klettert hoch, tritt auf die KALLAX-Oberseite (182 cm, 30 cm unter der Matratze, zugleich Ablage am Bett) und steigt ins Bett.',
      'Über der Tür liegt eine 3-Schicht-Platte Fichte 42 mm, oberkantenbündig mit der Matratze (216 cm), Unterkante 212 cm über der 210 cm hohen Tür. Bett und Ebene bilden eine durchgehende Liegefläche von 3,3 m.',
      'Säulen braucht es keine. Die Platte liegt bettseitig auf einem neuen Querbalken 12 × 8, der außen an die beiden Fußsäulen des Betts geschraubt ist und hinten auf einer Wandleiste liegt. Vorne verlängert ein Balken 12 × 8 den Bett-Längsbalken bis zur Wand. Dazu kommen eine Wandleiste rechts und zwei kurze Leisten an der Schräge neben der Tür.',
      'Rechnung (npm run plate): 2 kN/m² ergeben 0,7 mm Durchbiegung, 2 kN Einzellast an der ungünstigsten Stelle über der Tür 2,9 mm, die Platte ist zu 85 % ausgenutzt. Mit 27 mm Multiplex braucht es zusätzlich eine Lehne oben an der Schräge oder eine Abhängung zur Decke (Varianten an der Ebene).',
      'Ohne Säule und Schrank vor der Diele geht man von der Tür direkt geradeaus in den Raum. Unter dem Bett wird der Tunnel zur Ankleide mit einem MULIG-Kleiderständer und der Rückseite der KALLAX-Fächer.',
      'Eckcouch (190 + Ottomane 150) an der rechten Wand mit Blick zur Leinwand. Die Ottomane zeigt zum Eingang, davor bleibt der Weg von der Diele frei.',
      'Wichtig vor dem Bauen: die Oberkante der Türzarge messen, die Platte braucht 2 cm Luft. Für die Wandleisten Dübel passend zur Wand wählen.',
    ],
    build: () => ({
      version: 1,
      name: 'M · Kallax-Wand & Eckcouch',
      origin: 'M',
      items: [
        I('desk', 80, 46.5, 'S', { pc: 'floorRight' }),
        I('officeChair', 80, 124, 'N'),
        I('loftBed', 138, 440.5, 'N', { ladderStyle: 'barrier', ladderSide: 'front', ladderPos: 'custom', ladderOffset: 0.48, ladderStandoff: 0.445, headEnd: 'right', nightShelf: 'headInside', fairyLights: 'frame', fairyColor: 'warm', lowerRight: 'shelf', lowerFront: 'open', lowerBack: 'open', shelfCount: 5, shelfFrom: 0.3, shelfTo: 1.6, shelfFill: true }),
        I('kallax', 162.2, 338.5, 'N', { cols: 5, rows: 5, depth: 0.39, boxes: true, color: 'whiteLacquer' }, 'IKEA KALLAX 5 × 5'),
        I('kallax', 50.6, 338.5, 'N', { cols: 1, rows: 4, depth: 0.39, boxes: false, color: 'whiteLacquer' }, 'IKEA KALLAX 1 × 4'),
        I('clothesRack', 138, 497, 'N', { width: 0.99, depth: 0.46, height: 1.52 }, 'IKEA MULIG (Ankleide unterm Bett)'),
        I('platform', 305.2, 441, 'S', { construction: 'plate', plateThickness: 0.042, plateMaterial: 'pine', topHeight: 2.162, plateRoomBeam: true, plateBedBeam: true, postBackLeft: false, postBackRight: false, surface: 'chill', fairy: true }, 'Platte über der Tür (42 mm)'),
        I('couch', W - 50, 160, 'W', { shape: 'L', width: 1.9, depth: 1.0, chaiseSide: 'right', chaiseLength: 1.5, chaiseWidth: 0.95 }, 'Eckcouch'),
        I('rug', 195, 175, 'W', { width: 1.9, depth: 1.3 }),
        I('screen', 0.3, 180, 'E', { width: 2.3, bottomHeight: 0.9, style: 'paint' }),
        I('crateShelf', 21, 180, 'E', { cols: 4, rows: 2, crateLength: 0.4, seed: 51 }),
        I('projector', 335, 180, 'W', { mount: 'ceiling', ceilingDrop: 0.25 }),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
  {
    id: 'N',
    letter: 'N',
    name: 'Kallax-Turm & Eckcouch',
    summary: 'KALLAX als Wand vor dem Bett: unten 4 × 4 und 2 × 4, oben 4 × 2 und 2 × 2. Zusammen 223 × 223 cm, 11 cm höher als die Matratze, also Geländer und Sichtschutz in einem. Davor die Leiter, im Raum die Eckcouch. Die Ecke über der Tür ist eine Platte ohne Säule.',
    rationale: [
      'KALLAX-Wand aus vier Teilen: unten 4 × 4 (147 × 147) und 2 × 4 (77 × 147), darauf 4 × 2 (das 2 × 4 liegend) und 2 × 2 (77 × 77). Zusammen 223 cm breit und 223 cm hoch, die Bettlänge ist 230 cm. Unten sind Boxen für Kram, oben offene Fächer, vom Bett aus erreichbar (Nachttisch, Bücher, Deko).',
      'Die obere Reihe ragt 11 cm über die Matratze und ist damit ein natürliches Geländer. Vom Raum aus sieht man nicht ins Bett. Hinten ist alles offen, im Tunnel unter dem Bett kommt man an die unteren Fächer.',
      'Stapeln: die oberen Regale mit Verbindern oder Winkeln auf die unteren schrauben und die ganze Wand an den Bettsäulen und an der Wand sichern. IKEA sieht das Stapeln nicht ausdrücklich vor, verschraubt ist es aber üblich und stabil.',
      'Das Absperrgitter steht 44 cm vor dem Bett vor dem 4 × 4. Man steigt bis zur obersten Sprosse und über die 223 cm hohe Kante ins Bett, die KALLAX-Oberseite (39 cm tief) ist der Einstiegsabsatz.',
      'Über der Tür liegt eine 3-Schicht-Platte Fichte 42 mm, oberkantenbündig mit der Matratze (216 cm), Unterkante 212 cm über der 210 cm hohen Tür. Bett und Ebene bilden eine durchgehende Liegefläche von 3,3 m.',
      'Säulen braucht es keine. Die Platte liegt bettseitig auf einem neuen Querbalken 12 × 8, der außen an die beiden Fußsäulen des Betts geschraubt ist und hinten auf einer Wandleiste liegt. Vorne verlängert ein Balken 12 × 8 den Bett-Längsbalken bis zur Wand. Dazu kommen eine Wandleiste rechts und zwei kurze Leisten an der Schräge neben der Tür.',
      'Rechnung (npm run plate): 2 kN/m² ergeben 0,7 mm Durchbiegung, 2 kN Einzellast an der ungünstigsten Stelle über der Tür 2,9 mm, die Platte ist zu 85 % ausgenutzt. Mit 27 mm Multiplex braucht es zusätzlich eine Lehne oben an der Schräge oder eine Abhängung zur Decke (Varianten an der Ebene).',
      'Ohne Säule und Schrank vor der Diele geht man von der Tür direkt geradeaus in den Raum. Unter dem Bett wird der Tunnel zur Ankleide mit einem MULIG-Kleiderständer und der Rückseite der KALLAX-Fächer.',
      'Eckcouch (190 + Ottomane 150) an der rechten Wand mit Blick zur Leinwand. Die Ottomane zeigt zum Eingang, davor bleibt der Weg von der Diele frei.',
      'Wichtig vor dem Bauen: die Oberkante der Türzarge messen, die Platte braucht 2 cm Luft. Für die Wandleisten Dübel passend zur Wand wählen.',
    ],
    build: () => ({
      version: 1,
      name: 'N · Kallax-Turm & Eckcouch',
      origin: 'N',
      items: [
        I('desk', 80, 46.5, 'S', { pc: 'floorRight' }),
        I('officeChair', 80, 124, 'N'),
        I('loftBed', 138, 440.5, 'N', { ladderStyle: 'barrier', ladderSide: 'front', ladderPos: 'custom', ladderOffset: 0.48, ladderStandoff: 0.445, headEnd: 'right', nightShelf: 'headInside', fairyLights: 'frame', fairyColor: 'warm', lowerRight: 'shelf', lowerFront: 'open', lowerBack: 'open', shelfCount: 5, shelfFrom: 0.3, shelfTo: 1.6, shelfFill: true }),
        I('kallax', 99.8, 338.5, 'N', { cols: 4, rows: 4, depth: 0.39, boxes: true, color: 'whiteLacquer' }, 'IKEA KALLAX 4 × 4'),
        I('kallax', 211.3, 338.5, 'N', { cols: 2, rows: 4, depth: 0.39, boxes: true, color: 'whiteLacquer' }, 'IKEA KALLAX 2 × 4'),
        I('kallax', 99.8, 338.5, 'N', { cols: 4, rows: 2, depth: 0.39, boxes: false, color: 'whiteLacquer' }, 'IKEA KALLAX 4 × 2 (oben)', 146.6),
        I('kallax', 211.3, 338.5, 'N', { cols: 2, rows: 2, depth: 0.39, boxes: false, color: 'whiteLacquer' }, 'IKEA KALLAX 2 × 2 (oben)', 146.6),
        I('clothesRack', 138, 497, 'N', { width: 0.99, depth: 0.46, height: 1.52 }, 'IKEA MULIG (Ankleide unterm Bett)'),
        I('platform', 305.2, 441, 'S', { construction: 'plate', plateThickness: 0.042, plateMaterial: 'pine', topHeight: 2.162, plateRoomBeam: true, plateBedBeam: true, postBackLeft: false, postBackRight: false, surface: 'chill', fairy: true }, 'Platte über der Tür (42 mm)'),
        I('couch', W - 50, 160, 'W', { shape: 'L', width: 1.9, depth: 1.0, chaiseSide: 'right', chaiseLength: 1.5, chaiseWidth: 0.95 }, 'Eckcouch'),
        I('rug', 195, 175, 'W', { width: 1.9, depth: 1.3 }),
        I('screen', 0.3, 180, 'E', { width: 2.3, bottomHeight: 0.9, style: 'paint' }),
        I('crateShelf', 21, 180, 'E', { cols: 4, rows: 2, crateLength: 0.4, seed: 51 }),
        I('projector', 335, 180, 'W', { mount: 'ceiling', ceilingDrop: 0.25 }),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
  {
    id: 'Q',
    letter: 'Q',
    name: 'Kallax-Turm & Tunnel',
    summary: 'Die ganze KALLAX-Wand (4 × 4 + 2 × 4, oben 4 × 2 + 2 × 2) schließt die Diele, in den Raum geht es nur durch den Tunnel unter dem Bett. Über der Tür hängt ein Loftnetz. Oben läuft ein Samtvorhang über die ganze Raumbreite vor Bett und Netz, ein zweiter hängt zwischen Bett und Netz. Große Eckcouch rechts.',
    rationale: [
      'Vorhänge an Deckenschienen (Samt, ochsenblut): 1. über die ganze Raumbreite (357 cm) direkt vor Bett und Netz, von der Decke bis 225 cm, also knapp über der KALLAX-Oberkante (223 cm). Zugezogen sind Bett und Netz vom Raum aus nicht einsehbar. 2. zwischen Bett und Netz (162 cm), von der Decke bis 214 cm, knapp über den Bett-Längsbalken. Bett und Netz lassen sich so einzeln abtrennen.',
      'Übernommen aus deinem Export: Eckcouch 250 × 110, Obstkisten weiter Richtung Bett (Mitte 272 cm), Netz statt Platte. Die Ottomane ist 130 statt 160 cm lang, sonst stößt sie an die Leiter. Mit 250 cm Couch bleiben zur Balkontür 50 cm, mit 230 cm wären es 60.',
      'KALLAX-Wand komplett: unten 4 × 4 (147 × 147) und 2 × 4 (77 × 147), darauf 4 × 2 und 2 × 2. 223 cm breit, 223 cm hoch, von der rechten Wand bis 1 m vor das Kopfende. Das 2 × 4 und das 2 × 2 stehen direkt vor der Diele und schließen sie zum Raum.',
      'Vor dem Bett ragt die obere Reihe 11 cm über die Matratze: Geländer und Sichtschutz. Am Kopfende bleibt das Bett offen, dort ist der Tunnelausgang (99 cm breit).',
      'Weg: Tür, Diele unter der Platte, unter dem Bett entlang (186 cm lichte Höhe, MULIG-Ankleide an der Rückwand), am Kopfende raus. Einen anderen Weg in den Raum gibt es nicht. Die KALLAX-Fächer sind hinten offen: Von der Diele aus sind die Fächer vor der Diele Schuh- und Schlüsselablage, aus dem Tunnel die vor dem Bett.',
      'Stapeln: die oberen Regale mit Verbindern oder Winkeln auf die unteren schrauben und die ganze Wand an den Bettsäulen und an der Wand sichern. IKEA sieht das Stapeln nicht ausdrücklich vor, verschraubt ist es aber üblich und stabil.',
      'Das Absperrgitter steht 44 cm vor dem Bett vor dem 4 × 4. Man steigt bis zur obersten Sprosse und über die 223 cm hohe Kante ins Bett, die KALLAX-Oberseite (39 cm tief) ist der Einstiegsabsatz.',
      'Über der Tür liegt eine 3-Schicht-Platte Fichte 42 mm, oberkantenbündig mit der Matratze (216 cm), Unterkante 212 cm über der 210 cm hohen Tür. Bett und Ebene bilden eine durchgehende Liegefläche von 3,3 m.',
      'Säulen braucht es keine. Die Platte liegt bettseitig auf einem neuen Querbalken 12 × 8, der außen an die beiden Fußsäulen des Betts geschraubt ist und hinten auf einer Wandleiste liegt. Vorne verlängert ein Balken 12 × 8 den Bett-Längsbalken bis zur Wand. Dazu kommen eine Wandleiste rechts und zwei kurze Leisten an der Schräge neben der Tür.',
      'Rechnung (npm run plate): 2 kN/m² ergeben 0,7 mm Durchbiegung, 2 kN Einzellast an der ungünstigsten Stelle über der Tür 2,9 mm, die Platte ist zu 85 % ausgenutzt. Mit 27 mm Multiplex braucht es zusätzlich eine Lehne oben an der Schräge oder eine Abhängung zur Decke (Varianten an der Ebene).',
      'Ohne Säule und Schrank vor der Diele geht man von der Tür direkt geradeaus in den Raum. Unter dem Bett wird der Tunnel zur Ankleide mit einem MULIG-Kleiderständer und der Rückseite der KALLAX-Fächer.',
      'Eckcouch (190 + Ottomane 150) an der rechten Wand mit Blick zur Leinwand. Die Ottomane zeigt zum Eingang, davor bleibt der Weg von der Diele frei.',
      'Wichtig vor dem Bauen: die Oberkante der Türzarge messen, die Platte braucht 2 cm Luft. Für die Wandleisten Dübel passend zur Wand wählen.',
    ],
    build: () => ({
      version: 1,
      name: 'Q · Kallax-Turm & Tunnel',
      origin: 'Q',
      items: [
        I('desk', 80, 46.5, 'S', { pc: 'floorRight' }),
        I('officeChair', 80, 124, 'N'),
        I('loftBed', 138, 440.5, 'N', { ladderStyle: 'barrier', ladderSide: 'front', ladderPos: 'custom', ladderOffset: -0.37, ladderStandoff: 0.445, headEnd: 'right', nightShelf: 'headInside', fairyLights: 'frame', fairyColor: 'warm', lowerRight: 'open', lowerFront: 'open', lowerBack: 'shelf', lowerBackSpan: 'head', lowerSpanLen: 0.5, shelfCount: 5, shelfFrom: 0.3, shelfTo: 1.6, shelfFill: true }),
        I('kallax', 207.2, 338.5, 'N', { cols: 4, rows: 4, depth: 0.39, boxes: true, color: 'whiteLacquer' }, 'IKEA KALLAX 4 × 4'),
        I('kallax', 318.7, 338.5, 'N', { cols: 2, rows: 4, depth: 0.39, boxes: true, color: 'whiteLacquer' }, 'IKEA KALLAX 2 × 4 (vor der Diele)'),
        I('kallax', 207.2, 338.5, 'N', { cols: 4, rows: 2, depth: 0.39, boxes: false, color: 'whiteLacquer' }, 'IKEA KALLAX 4 × 2 (oben)', 146.6),
        I('kallax', 318.7, 338.5, 'N', { cols: 2, rows: 2, depth: 0.39, boxes: false, color: 'whiteLacquer' }, 'IKEA KALLAX 2 × 2 (oben)', 146.6),
        I('clothesRack', 138, 497, 'N', { width: 0.99, depth: 0.46, height: 1.52 }, 'IKEA MULIG (Ankleide unterm Bett)'),
        I('platform', 305.2, 441, 'S', { construction: 'net', topHeight: 2.35, netSag: 0.06, netMesh: 0.1, netColor: 'cableBlack', postBackLeft: false, postBackRight: false, fairy: true }, 'Loftnetz über der Tür'),
        I('couch', 300.4, 189, 'W', { shape: 'L', width: 2.5, depth: 1.1, chaiseSide: 'right', chaiseLength: 1.3, chaiseWidth: 1.05 }, 'Eckcouch'),
        I('windowCurtain', 178.7, 355, 'S', { width: 3.57, rodHeight: 2.97, dropTo: 'custom', bottomHeight: 2.25, ceilingTrack: true, fabric: 'curtain_velvet', closed: 0.85, split: true }, 'Vorhang vor Bett & Netz (ganze Raumbreite)'),
        I('windowCurtain', 248.5, 441, 'E', { width: 1.62, rodHeight: 2.97, dropTo: 'custom', bottomHeight: 2.14, ceilingTrack: true, fabric: 'curtain_velvet', closed: 0.6, split: false }, 'Vorhang zwischen Bett & Netz'),
        I('rug', 195, 175, 'W', { width: 1.9, depth: 1.3 }),
        I('screen', 0.3, 180, 'E', { width: 2.3, bottomHeight: 0.9, style: 'paint' }),
        I('crateShelf', 22, 272, 'E', { cols: 4, rows: 2, crateLength: 0.4, seed: 51 }),
        I('projector', 335, 180, 'W', { mount: 'ceiling', ceilingDrop: 0.25 }),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
  {
    id: 'R',
    letter: 'R',
    name: 'Kallax-Treppe (Podest 189)',
    summary: 'Wie Q, aber statt Absperrgitter ist die KALLAX-Wand eine Treppe: 1 × 1 quer davor (42), dann 1 × 2 (77), 1 × 3 (112), 1 × 4 (147), 3 × 4 als Podest vor der Diele, darauf ein liegendes 1 × 3 (Stufe 191) und an der Wand ein 2 × 2 (bis 268). Von der 189er-Stufe geht es ins Bett, das 2 × 2 schirmt das Netz ab.',
    rationale: [
      'Absperrgitter als Garderobe: hochkant an der KALLAX-Rückseite in der Diele, mit S-Haken für Jacken, Tasche und Schlüssel, Schuhe darunter. Die Warnleuchte vorne oben glimmt ruhig als Dielenlicht.',
      'Technikregal links zwischen Wand und Schreibtisch: verzinktes Steckregal 90 × 22 × 180 cm (so breit, wie der Tisch tief ist, halb so tief wie ein KALLAX), Front zum Tisch. Unten der PC-Tower längs gedreht (unter der Tischplatte erreichbar), darüber Router und Drucker, dann Lautsprecher und Kabelbox, oben Boxen. Über der Tischplatte greift man vom Stuhl aus seitlich hinein. Der Schreibtisch rückt dafür 23 cm nach rechts, bis 4 cm vor den Schwenkbereich der Balkontür.',
      'Leinwand wieder 230 cm breit, nur Richtung Bett gerückt (Mitte 244 cm) und bündig vor der Ablage am Kopfende. Der Beamer steht auf dem Medienbrett mittig dazu.',
      'Statt Deckenhalterung: tiefes Eichenbrett (200 × 45 cm, 4 cm) auf Schwerlastkonsolen an der rechten Wand. Es ist oberkantenbündig mit dem KALLAX-Podest (190 cm) und schließt an die KALLAX-Wand an. Darauf stehen Beamer, PlayStation 5, Controller, Headset und Spiele, darunter ein LED-Streifen und gerahmte Bilder über der Couch. Die Leinwand sitzt 5 cm höher (Unterkante 95 cm), der Bürostuhl steht 8 cm näher am Tisch. So bleibt der Lichtkegel frei.',
      'KALLAX bunt besprüht (Sprühlack, außen und innen unterschiedlich: pink/gelb, mint/lila, orange/blau …) und voll: Bücher, Platten, Boxen, Türeinsätze, Schubladen, Körbe, Pflanzen, Deko. Die Stufen tragen Trittbretter aus 21-mm-Eiche mit Antirutschstreifen, dadurch liegen sie bei 44/79/114/149/191 cm.',
      'Haltestange aus Gerüstrohr Ø 48 mm vom Podest (191 cm) bis zur Decke, genau dort, wo man ins Bett steigt. Sie füllt die Lücke neben dem 2 × 2, dazu Lichterkette und Hängepflanze.',
      'Ablage am Kopfende bündig bis an die Wand: Eichenbrett nach der Wandkontur (Versatz 23 / 13 cm), oberkantenbündig mit der Matratze, mit Leselicht und Deko. Vom Bett fällt nichts mehr hinter das Kopfende.',
      'Eckcouch: IKEA FRIHETEN mit Schlaffunktion und Bettkasten, 230 cm breit, Ottomane 151 cm tief (Sitzteil ca. 88 cm angenommen, vor dem Kauf prüfen), ausgeklappt 140 × 204 cm. Bezug in Cord moosgrün mit rostroten Kissen.',
      'Große olivgrüne Leinengardinen an Deckenschienen auf 295 cm: an der Balkontür bodenlang, am Fenster bis knapp über die Tischplatte (80 cm), weil der Schreibtisch direkt davor steht. Beide sind einteilig und werden nach rechts gerafft. Links ist neben der Balkontür kein Platz wegen des Schreibtischs, und so bleiben die Türflügel beim Öffnen frei.',
      'Vorhänge an Deckenschienen (Samt, tannengrün): 1. über die ganze Raumbreite (357 cm) direkt vor Bett und Netz, von der Decke bis 225 cm, also knapp über der KALLAX-Oberkante (223 cm). Zugezogen sind Bett und Netz vom Raum aus nicht einsehbar. 2. zwischen Bett und Netz (162 cm), von der Decke bis 214 cm, knapp über den Bett-Längsbalken. Bett und Netz lassen sich so einzeln abtrennen.',
      'Übernommen aus deinem Export: Eckcouch 250 × 110, Obstkisten weiter Richtung Bett (Mitte 272 cm), Netz statt Platte. Die Ottomane ist 130 statt 160 cm lang, sonst stößt sie an die Leiter. Mit 250 cm Couch bleiben zur Balkontür 50 cm, mit 230 cm wären es 60.',
      'KALLAX-Treppe statt Leiter (Stufen 35 cm hoch, 39 cm tief): Die erste Stufe 1 × 1 steht quer vor dem 1 × 2. Gerade hintereinander wäre die Treppe 276 cm lang, und für den Tunnelausgang blieben nur 46 cm. So ist die Wand 238 cm lang und der Ausgang am Kopfende bleibt 86 cm breit.',
      'Oben auf dem 3 × 4 liegt ein 1 × 3 (112 × 42), darauf rechts an der Wand ein 2 × 2 (77 × 77, Oberkante 266 cm). Links bleiben 35 cm vom 1 × 3 als Stufe auf 189 cm frei, von dort sind es 23 cm ins Bett. Das 2 × 2 ragt 31 cm über das Netz und ist dort Sichtschutz und Regal. Der vordere Vorhang endet am 2 × 2 (280 cm breit).',
      'Alle Teile miteinander und mit Wand und Bettsäulen verschrauben, auf die Trittflächen rutschfeste Matten. KALLAX ist kein geprüftes Treppenbauteil, die Oberseite hält aber einiges. Im Zweifel ein 18-mm-Brett als Trittstufe auflegen, das verteilt die Last auf die Seitenwände.',
      'Weg: Tür, Diele unter der Platte, unter dem Bett entlang (186 cm lichte Höhe, MULIG-Ankleide an der Rückwand), am Kopfende raus. Einen anderen Weg in den Raum gibt es nicht. Die KALLAX-Fächer sind hinten offen: Von der Diele aus sind die Fächer vor der Diele Schuh- und Schlüsselablage, aus dem Tunnel die vor dem Bett.',
      'Stapeln: die oberen Regale mit Verbindern oder Winkeln auf die unteren schrauben und die ganze Wand an den Bettsäulen und an der Wand sichern. IKEA sieht das Stapeln nicht ausdrücklich vor, verschraubt ist es aber üblich und stabil.',
      'Über der Tür liegt eine 3-Schicht-Platte Fichte 42 mm, oberkantenbündig mit der Matratze (216 cm), Unterkante 212 cm über der 210 cm hohen Tür. Bett und Ebene bilden eine durchgehende Liegefläche von 3,3 m.',
      'Säulen braucht es keine. Die Platte liegt bettseitig auf einem neuen Querbalken 12 × 8, der außen an die beiden Fußsäulen des Betts geschraubt ist und hinten auf einer Wandleiste liegt. Vorne verlängert ein Balken 12 × 8 den Bett-Längsbalken bis zur Wand. Dazu kommen eine Wandleiste rechts und zwei kurze Leisten an der Schräge neben der Tür.',
      'Rechnung (npm run plate): 2 kN/m² ergeben 0,7 mm Durchbiegung, 2 kN Einzellast an der ungünstigsten Stelle über der Tür 2,9 mm, die Platte ist zu 85 % ausgenutzt. Mit 27 mm Multiplex braucht es zusätzlich eine Lehne oben an der Schräge oder eine Abhängung zur Decke (Varianten an der Ebene).',
      'Ohne Säule und Schrank vor der Diele geht man von der Tür direkt geradeaus in den Raum. Unter dem Bett wird der Tunnel zur Ankleide mit einem MULIG-Kleiderständer und der Rückseite der KALLAX-Fächer.',
      'Eckcouch (190 + Ottomane 150) an der rechten Wand mit Blick zur Leinwand. Die Ottomane zeigt zum Eingang, davor bleibt der Weg von der Diele frei.',
      'Wichtig vor dem Bauen: die Oberkante der Türzarge messen, die Platte braucht 2 cm Luft. Für die Wandleisten Dübel passend zur Wand wählen.',
    ],
    build: () => ({
      version: 1,
      name: 'R · Kallax-Treppe (Podest 189)',
      origin: 'R',
      items: [
        I('heavyShelf', 11.5, 46, 'E', { width: 0.9, depth: 0.22, height: 1.8, levels: 4, fill: 'tech' }, 'Technikregal links neben dem Schreibtisch (PC, Router, Drucker)'),
        I('desk', 103, 46.5, 'S', { pc: 'none' }),
        // Arm nach vorne über die freie rechte Tischfläche, nicht in den rechten Monitor.
        I('deskLamp', 174, 22, 'S', { turn: 0, reach: 0.38, height: 0.6 }, 'Schreibtischlampe', 74),
        I('officeChair', 103, 116, 'N'),
        I('loftBed', 138, 440.5, 'N', { upperCurtainFabric: 'curtain_moss', lowerCurtainFabric: 'curtain_moss', ladderStyle: 'none', headEnd: 'right', nightShelf: 'headInside', nightDecor: false, fairyLights: 'structure', fairyColor: 'warm', fairyPattern: 'steady', fairyBrightness: 110, lowerRight: 'open', lowerFront: 'open', lowerBack: 'shelf', lowerBackSpan: 'head', lowerSpanLen: 0.5, shelfCount: 5, shelfFrom: 0.3, shelfTo: 1.6, shelfFill: true }),
        I('kallax', 301.15, 338.5, 'N', { cols: 3, rows: 4, depth: 0.39, color: 'graffiti_1', innerColor: 'graffiti_4', fill: 'full', seed: 3 }, 'KALLAX 3 × 4 (vor der Diele)'),
        I('kallax', 301.15, 338.5, 'N', { cols: 3, rows: 1, depth: 0.39, color: 'graffiti_2', innerColor: 'graffiti_5', fill: 'full', seed: 5, tread: true }, 'KALLAX 1 × 3 liegend (Podest 191)', 146.6),
        I('kallax', 318.7, 338.5, 'N', { cols: 2, rows: 2, depth: 0.39, color: 'graffiti_3', innerColor: 'graffiti_8', fill: 'deco', seed: 7, handle: 'right' }, 'KALLAX 2 × 2 ganz oben (bis 268, mit Griff)', 190.0),
        I('kallax', 224.75, 338.5, 'N', { cols: 1, rows: 4, depth: 0.39, color: 'graffiti_6', innerColor: 'graffiti_2', fill: 'books', seed: 9, tread: true }, 'KALLAX 1 × 4 (Stufe 149)'),
        I('kallax', 183.45, 338.5, 'N', { cols: 1, rows: 3, depth: 0.39, color: 'graffiti_7', innerColor: 'graffiti_1', fill: 'full', seed: 11, tread: true }, 'KALLAX 1 × 3 (Stufe 114)'),
        I('kallax', 142.15, 338.5, 'N', { cols: 1, rows: 2, depth: 0.39, color: 'graffiti_4', innerColor: 'graffiti_3', fill: 'full', seed: 13, tread: true }, 'KALLAX 1 × 2 (Stufe 79)'),
        I('kallax', 142.15, 299, 'N', { cols: 1, rows: 1, depth: 0.39, color: 'graffiti_5', innerColor: 'graffiti_7', fill: 'boxes', seed: 15, tread: true }, 'KALLAX 1 × 1 (erste Stufe 44, quer davor)'),
        I('contourBoard', 0, 0, 'S', { points: '0.3,359.5; 23,359.5; 23,367; 24,367; 24,456.5; 10.3,456.5; 10.3,430.6; 0.3,430.6', height: 2.12, thickness: 0.027, material: 'oak', decor: true, decorTo: 4.28, lamp: false, extraLevels: '38, 80, 122, 162', extraPoints: '0.3,359.5; 22.8,359.5; 22.8,456.5; 10.3,456.5; 10.3,430.6; 0.3,430.6', extraDecor: 'mannequins' }, 'Regal am Kopfende (Ablage + 4 Böden, bis an die Wand)'),
        I('contourBoard', 0, 0, 'S', { points: '249,367; 262,367; 262,514; 249,514', height: 2.135, thickness: 0.025, material: 'beech', ledger: false, decor: false, lamp: false, extraLevels: '' }, 'Brett zwischen Matratze und Netz'),
        I('controlTerminal', 0.3, 405, 'E', { scene: 'cozy', tunnel: 'runway' }, 'Steuerterminal am Bett', 232),
        I('fairyString', 0, 0, 'S', { points: '1.5,216,360; 1.5,298,360; 1.5,298,429.5; 8.5,298,429.5; 8.5,298,455.5; 21.5,298,455.5; 21.5,298,520.5; 252,298,520.5', sag: 0.008 }, 'Lichterkette Bettnische (Wand- und Deckenkanten)'),
        I('fairyString', 0, 0, 'S', { points: '21.5,298,520.5; 21.5,216,520.5', sag: 0 }, 'Lichterkette Ecke Bettnische'),
        I('tunnelLights', 163.5, 509, 'N', { count: 5, length: 1.3, mount: 1.6, bracketTo: 1.88, mode: 'runway', speed: 0.55, phaseStart: 0, phaseSpan: 0.7, color: 'amber' }, 'Lichttunnel an der Wandseite (oben unterm Bett)'),
        I('clothesRack', 138, 497, 'N', { width: 0.99, depth: 0.46, height: 1.52 }, 'IKEA MULIG (Ankleide unterm Bett)'),
        I('platform', 305.2, 441, 'S', { construction: 'net', topHeight: 2.35, netSag: 0.08, netMesh: 0.1, netColor: 'cableBlack', netFrame: false, postBackLeft: false, postBackRight: false, fairy: true }, 'Netz-Ablage über der Tür (nur Kissen)'),
        I('couch', 312.9, 199, 'W', { shape: 'L', width: 2.3, depth: 0.88, seatHeight: 0.45, backHeight: 0.66, chaiseSide: 'right', chaiseLength: 1.51, chaiseWidth: 0.9, fabric: 'fabric_moss', accent: 'fabric_rust' }, 'IKEA FRIHETEN Ecksofa mit Schlaffunktion (moosgrün)'),
        I('windowCurtain', 98, 10, 'N', { width: 1.54, rodHeight: 2.95, dropTo: 'custom', bottomHeight: 0.8, ceilingTrack: true, fabric: 'curtain_moss', closed: 0.2, split: false }, 'Gardine Fenster (bis über den Tisch, nach rechts gerafft)'),
        I('windowCurtain', 269, 10, 'N', { width: 1.66, rodHeight: 2.95, dropTo: 'floor', ceilingTrack: true, fabric: 'curtain_moss', closed: 0.2, split: false }, 'Gardine Balkontür (bodenlang, nach rechts gerafft)'),
        I('windowCurtain', 140, 355, 'S', { width: 2.8, rodHeight: 2.97, dropTo: 'custom', bottomHeight: 2.25, ceilingTrack: true, fabric: 'curtain_moss', closed: 0.85, split: false }, 'Vorhang vor Bett & Netz (Öffnung am Einstieg)'),
        I('windowCurtain', 248.5, 441, 'E', { width: 1.62, rodHeight: 2.97, dropTo: 'custom', bottomHeight: 2.14, ceilingTrack: true, fabric: 'curtain_moss', closed: 0.6, split: false }, 'Vorhang zwischen Bett & Netz'),
        I('rug', 195, 175, 'W', { width: 1.9, depth: 1.3 }),
        I('chandelier', 178.7, 261, 'S', { chain: 0.14, radius: 0.3, caps: true }, 'Kronleuchter (5 Arme, Sternburg-Kronkorken)'),
        I('screen', 0.3, 243.5, 'E', { width: 2.3, bottomHeight: 0.95, style: 'paint' }),
        I('crateShelf', 22, 272, 'E', { cols: 4, rows: 2, crateLength: 0.4, seed: 51 }),
        I('streetBarrier', 304, 359.5, 'S', { style: 'gitter', mount: 'wall', length: 2.0, height: 1.0, wallBottom: 0.12, coats: true, shoes: false, lamps: 1, beaconColor: 'amber', pattern: 'pulse', speed: 0.4 }, 'Absperrgitter-Garderobe (Diele, an der KALLAX-Rückseite)'),
        I('mediaShelf', 334.9, 219, 'W', { length: 2.0, depth: 0.45, height: 1.9, thickness: 0.04, material: 'oak', console: 'ps5', consoleAt: -0.99, accessories: true, ledStrip: true, gallery: true, galleryFrom: 0.9, gallerySeed: 4 }, 'Medienbrett (Beamer, PS5, Bilder)'),
        I('projector', 334.9, 243.5, 'W', { mount: 'free' }, 'Beamer Epson EH-TW4400 (auf dem Brett)', 190),
        I('plant', 340, 48, 'S', { spread: 0.35, height: 1.2 }),
        I('balconyDecor', 0, 0, 'S', { x0: -0.12, x1: 3.69, z0: -0.4, depth: 1.2, roof: 3.02, railing: 1.0, bench: 'cornerLeft', fairy: true }, 'Balkon (Kästen, Eckbank, Lichterkette)'),
      ],
    }),
  },
  {
    id: 'S',
    letter: 'S',
    name: 'Kallax-Treppe (Brüstung 224)',
    summary: 'Wie Q, aber statt Absperrgitter ist die KALLAX-Wand eine Treppe: 1 × 1 quer davor (42), dann 1 × 2 (77), 1 × 3 (112), 1 × 4 (147), 3 × 4 vor der Diele und darauf ein 2 × 3 (224). Oben steigt man ins Netz (11 cm höher) und von dort ins Bett. Das 2 × 3 ist zugleich Brüstung vor dem Netz.',
    rationale: [
      'Vorhänge an Deckenschienen (Samt, ochsenblut): 1. über die ganze Raumbreite (357 cm) direkt vor Bett und Netz, von der Decke bis 225 cm, also knapp über der KALLAX-Oberkante (223 cm). Zugezogen sind Bett und Netz vom Raum aus nicht einsehbar. 2. zwischen Bett und Netz (162 cm), von der Decke bis 214 cm, knapp über den Bett-Längsbalken. Bett und Netz lassen sich so einzeln abtrennen.',
      'Übernommen aus deinem Export: Eckcouch 250 × 110, Obstkisten weiter Richtung Bett (Mitte 272 cm), Netz statt Platte. Die Ottomane ist 130 statt 160 cm lang, sonst stößt sie an die Leiter. Mit 250 cm Couch bleiben zur Balkontür 50 cm, mit 230 cm wären es 60.',
      'KALLAX-Treppe statt Leiter (Stufen 35 cm hoch, 39 cm tief): Die erste Stufe 1 × 1 steht quer vor dem 1 × 2. Gerade hintereinander wäre die Treppe 276 cm lang, und für den Tunnelausgang blieben nur 46 cm. So ist die Wand 238 cm lang und der Ausgang am Kopfende bleibt 86 cm breit.',
      'Oben auf dem 3 × 4 steht ein 2 × 3 (112 × 77): Oberkante 224 cm, 11 cm unter dem Netz (235), also ein bequemer Einstieg ins Netz und von dort ins Bett. Vom 1 × 4 (147) aufs 2 × 3 (224) sind es 77 cm. Dazwischen tritt man in ein frei gelassenes unteres Fach des 2 × 3 (auf 151 cm), wie auf eine Sprosse. Die Wand vor der Diele ist 224 hoch und dient als Sichtschutz.',
      'Alle Teile miteinander und mit Wand und Bettsäulen verschrauben, auf die Trittflächen rutschfeste Matten. KALLAX ist kein geprüftes Treppenbauteil, die Oberseite hält aber einiges. Im Zweifel ein 18-mm-Brett als Trittstufe auflegen, das verteilt die Last auf die Seitenwände.',
      'Weg: Tür, Diele unter der Platte, unter dem Bett entlang (186 cm lichte Höhe, MULIG-Ankleide an der Rückwand), am Kopfende raus. Einen anderen Weg in den Raum gibt es nicht. Die KALLAX-Fächer sind hinten offen: Von der Diele aus sind die Fächer vor der Diele Schuh- und Schlüsselablage, aus dem Tunnel die vor dem Bett.',
      'Stapeln: die oberen Regale mit Verbindern oder Winkeln auf die unteren schrauben und die ganze Wand an den Bettsäulen und an der Wand sichern. IKEA sieht das Stapeln nicht ausdrücklich vor, verschraubt ist es aber üblich und stabil.',
      'Über der Tür liegt eine 3-Schicht-Platte Fichte 42 mm, oberkantenbündig mit der Matratze (216 cm), Unterkante 212 cm über der 210 cm hohen Tür. Bett und Ebene bilden eine durchgehende Liegefläche von 3,3 m.',
      'Säulen braucht es keine. Die Platte liegt bettseitig auf einem neuen Querbalken 12 × 8, der außen an die beiden Fußsäulen des Betts geschraubt ist und hinten auf einer Wandleiste liegt. Vorne verlängert ein Balken 12 × 8 den Bett-Längsbalken bis zur Wand. Dazu kommen eine Wandleiste rechts und zwei kurze Leisten an der Schräge neben der Tür.',
      'Rechnung (npm run plate): 2 kN/m² ergeben 0,7 mm Durchbiegung, 2 kN Einzellast an der ungünstigsten Stelle über der Tür 2,9 mm, die Platte ist zu 85 % ausgenutzt. Mit 27 mm Multiplex braucht es zusätzlich eine Lehne oben an der Schräge oder eine Abhängung zur Decke (Varianten an der Ebene).',
      'Ohne Säule und Schrank vor der Diele geht man von der Tür direkt geradeaus in den Raum. Unter dem Bett wird der Tunnel zur Ankleide mit einem MULIG-Kleiderständer und der Rückseite der KALLAX-Fächer.',
      'Eckcouch (190 + Ottomane 150) an der rechten Wand mit Blick zur Leinwand. Die Ottomane zeigt zum Eingang, davor bleibt der Weg von der Diele frei.',
      'Wichtig vor dem Bauen: die Oberkante der Türzarge messen, die Platte braucht 2 cm Luft. Für die Wandleisten Dübel passend zur Wand wählen.',
    ],
    build: () => ({
      version: 1,
      name: 'S · Kallax-Treppe (Brüstung 224)',
      origin: 'S',
      items: [
        I('desk', 80, 46.5, 'S', { pc: 'floorRight' }),
        I('officeChair', 80, 124, 'N'),
        I('loftBed', 138, 440.5, 'N', { ladderStyle: 'none', headEnd: 'right', nightShelf: 'headInside', fairyLights: 'frame', fairyColor: 'warm', lowerRight: 'open', lowerFront: 'open', lowerBack: 'shelf', lowerBackSpan: 'head', lowerSpanLen: 0.5, shelfCount: 5, shelfFrom: 0.3, shelfTo: 1.6, shelfFill: true }),
        I('kallax', 301.15, 338.5, 'N', { cols: 3, rows: 4, depth: 0.39, boxes: true, color: 'whiteLacquer' }, 'KALLAX 3 × 4 (Treppe oben, vor der Diele)'),
        I('kallax', 301.15, 338.5, 'N', { cols: 3, rows: 2, depth: 0.39, boxes: false, color: 'whiteLacquer' }, 'KALLAX 2 × 3 oben (Brüstung 224)', 146.6),
        I('kallax', 224.75, 338.5, 'N', { cols: 1, rows: 4, depth: 0.39, boxes: false, color: 'whiteLacquer' }, 'KALLAX 1 × 4 (Stufe 147)'),
        I('kallax', 183.45, 338.5, 'N', { cols: 1, rows: 3, depth: 0.39, boxes: false, color: 'whiteLacquer' }, 'KALLAX 1 × 3 (Stufe 112)'),
        I('kallax', 142.15, 338.5, 'N', { cols: 1, rows: 2, depth: 0.39, boxes: false, color: 'whiteLacquer' }, 'KALLAX 1 × 2 (Stufe 77)'),
        I('kallax', 142.15, 299, 'N', { cols: 1, rows: 1, depth: 0.39, boxes: false, color: 'whiteLacquer' }, 'KALLAX 1 × 1 (erste Stufe 42, quer davor)'),
        I('clothesRack', 138, 497, 'N', { width: 0.99, depth: 0.46, height: 1.52 }, 'IKEA MULIG (Ankleide unterm Bett)'),
        I('platform', 305.2, 441, 'S', { construction: 'net', topHeight: 2.35, netSag: 0.06, netMesh: 0.1, netColor: 'cableBlack', postBackLeft: false, postBackRight: false, fairy: true }, 'Loftnetz über der Tür'),
        I('couch', 300.4, 189, 'W', { shape: 'L', width: 2.5, depth: 1.1, chaiseSide: 'right', chaiseLength: 1.3, chaiseWidth: 1.05 }, 'Eckcouch'),
        I('windowCurtain', 178.7, 355, 'S', { width: 3.57, rodHeight: 2.97, dropTo: 'custom', bottomHeight: 2.25, ceilingTrack: true, fabric: 'curtain_velvet', closed: 0.85, split: true }, 'Vorhang vor Bett & Netz (ganze Raumbreite)'),
        I('windowCurtain', 248.5, 441, 'E', { width: 1.62, rodHeight: 2.97, dropTo: 'custom', bottomHeight: 2.14, ceilingTrack: true, fabric: 'curtain_velvet', closed: 0.6, split: false }, 'Vorhang zwischen Bett & Netz'),
        I('rug', 195, 175, 'W', { width: 1.9, depth: 1.3 }),
        I('screen', 0.3, 180, 'E', { width: 2.3, bottomHeight: 0.9, style: 'paint' }),
        I('crateShelf', 22, 272, 'E', { cols: 4, rows: 2, crateLength: 0.4, seed: 51 }),
        I('projector', 335, 180, 'W', { mount: 'ceiling', ceilingDrop: 0.25 }),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
  {
    id: 'O',
    letter: 'O',
    name: 'Kallax-Turm, Couch links',
    summary: 'Wie N, aber gespiegelt: Die Eckcouch steht links in der Ecke an der KALLAX-Wand, die Ottomane direkt vor den Regalen, sodass man vom Bett auf die Couch kommt. Leinwand und Obstkisten sind an der rechten Wand, der Beamer hängt über der Couch, die Leiter steht vor dem 2 × 4 am Fußende.',
    rationale: [
      'KALLAX-Wand aus vier Teilen: unten 4 × 4 (147 × 147) und 2 × 4 (77 × 147), darauf 4 × 2 (das 2 × 4 liegend) und 2 × 2 (77 × 77). Zusammen 223 cm breit und 223 cm hoch, die Bettlänge ist 230 cm. Unten sind Boxen für Kram, oben offene Fächer, vom Bett aus erreichbar (Nachttisch, Bücher, Deko).',
      'Die obere Reihe ragt 11 cm über die Matratze und ist damit ein natürliches Geländer. Vom Raum aus sieht man nicht ins Bett. Hinten ist alles offen, im Tunnel unter dem Bett kommt man an die unteren Fächer.',
      'Stapeln: die oberen Regale mit Verbindern oder Winkeln auf die unteren schrauben und die ganze Wand an den Bettsäulen und an der Wand sichern. IKEA sieht das Stapeln nicht ausdrücklich vor, verschraubt ist es aber üblich und stabil.',
      'Das Absperrgitter steht vor dem 2 × 4 am Fußende, gleich neben der Ottomane. Man steigt über die 223 cm hohe KALLAX-Kante ins Bett, die 39 cm tiefe Oberseite ist der Absatz.',
      'Eckcouch links in der Ecke Wand/KALLAX: 150 cm an der linken Wand mit Blick zur Leinwand rechts, die Ottomane (145 cm) liegt vor den unteren KALLAX-Fächern. Vom Bett über die Brüstung auf die Ottomane, das ist das Sprungkissen. Die Truhe dient als Couchtisch.',
      'Kino gespiegelt: Leinwand 230 cm an der rechten Wand über den Obstkisten, Beamer an der Decke über der Couch, etwa 3,2 m Projektionsabstand.',
      'Über der Tür liegt eine 3-Schicht-Platte Fichte 42 mm, oberkantenbündig mit der Matratze (216 cm), Unterkante 212 cm über der 210 cm hohen Tür. Bett und Ebene bilden eine durchgehende Liegefläche von 3,3 m.',
      'Säulen braucht es keine. Die Platte liegt bettseitig auf einem neuen Querbalken 12 × 8, der außen an die beiden Fußsäulen des Betts geschraubt ist und hinten auf einer Wandleiste liegt. Vorne verlängert ein Balken 12 × 8 den Bett-Längsbalken bis zur Wand. Dazu kommen eine Wandleiste rechts und zwei kurze Leisten an der Schräge neben der Tür.',
      'Rechnung (npm run plate): 2 kN/m² ergeben 0,7 mm Durchbiegung, 2 kN Einzellast an der ungünstigsten Stelle über der Tür 2,9 mm, die Platte ist zu 85 % ausgenutzt. Mit 27 mm Multiplex braucht es zusätzlich eine Lehne oben an der Schräge oder eine Abhängung zur Decke (Varianten an der Ebene).',
      'Ohne Säule und Schrank vor der Diele geht man von der Tür direkt geradeaus in den Raum. Unter dem Bett wird der Tunnel zur Ankleide mit einem MULIG-Kleiderständer und der Rückseite der KALLAX-Fächer.',
      'Wichtig vor dem Bauen: die Oberkante der Türzarge messen, die Platte braucht 2 cm Luft. Für die Wandleisten Dübel passend zur Wand wählen.',
    ],
    build: () => ({
      version: 1,
      name: 'O · Kallax-Turm, Couch links',
      origin: 'O',
      items: [
        I('desk', 80, 46.5, 'S', { pc: 'floorRight' }),
        I('officeChair', 80, 124, 'N'),
        I('loftBed', 138, 440.5, 'N', { ladderStyle: 'barrier', ladderSide: 'front', ladderPos: 'custom', ladderOffset: -0.62, ladderStandoff: 0.445, headEnd: 'right', nightShelf: 'headInside', fairyLights: 'frame', fairyColor: 'warm', lowerRight: 'shelf', lowerFront: 'open', lowerBack: 'open', shelfCount: 5, shelfFrom: 0.3, shelfTo: 1.6, shelfFill: true }),
        I('kallax', 99.8, 338.5, 'N', { cols: 4, rows: 4, depth: 0.39, boxes: true, color: 'whiteLacquer' }, 'IKEA KALLAX 4 × 4'),
        I('kallax', 211.3, 338.5, 'N', { cols: 2, rows: 4, depth: 0.39, boxes: true, color: 'whiteLacquer' }, 'IKEA KALLAX 2 × 4'),
        I('kallax', 99.8, 338.5, 'N', { cols: 4, rows: 2, depth: 0.39, boxes: false, color: 'whiteLacquer' }, 'IKEA KALLAX 4 × 2 (oben)', 146.6),
        I('kallax', 211.3, 338.5, 'N', { cols: 2, rows: 2, depth: 0.39, boxes: false, color: 'whiteLacquer' }, 'IKEA KALLAX 2 × 2 (oben)', 146.6),
        I('clothesRack', 138, 497, 'N', { width: 0.99, depth: 0.46, height: 1.52 }, 'IKEA MULIG (Ankleide unterm Bett)'),
        I('platform', 305.2, 441, 'S', { construction: 'plate', plateThickness: 0.042, plateMaterial: 'pine', topHeight: 2.162, plateRoomBeam: true, plateBedBeam: true, postBackLeft: false, postBackRight: false, surface: 'chill', fairy: true }, 'Platte über der Tür (42 mm)'),
        I('couch', 50, 244, 'E', { shape: 'L', width: 1.5, depth: 1.0, chaiseSide: 'left', chaiseLength: 1.45, chaiseWidth: 0.95 }, 'Eckcouch (neben der KALLAX-Wand)'),
        I('rug', 175, 200, 'E', { width: 1.9, depth: 1.3 }),
        I('chest', 230, 170, 'N', { width: 0.8, depth: 0.45 }),
        I('screen', W - 0.3, 180, 'W', { width: 2.3, bottomHeight: 0.9, style: 'paint' }),
        I('crateShelf', W - 21, 180, 'W', { cols: 4, rows: 2, crateLength: 0.4, seed: 51 }),
        I('projector', 18, 180, 'E', { mount: 'ceiling', ceilingDrop: 0.25 }),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
  {
    id: 'P',
    letter: 'P',
    name: 'Kallax-Turm mit Netz',
    summary: 'Wie O, aber über der Tür ist statt der Platte ein Loftnetz gespannt, schwarz mit Rautenmaschen, auf 235 cm. Darunter bleibt alles luftig, von der Diele sieht man durch das Netz nach oben.',
    rationale: [
      'Netz statt Platte: Loftnetz (Maschen 10 cm) mit Randseil an Augenschrauben in der Wand. Vorne und an der Bettseite hängt es an einem Rahmen aus Balken 12 × 8 auf Klötzen über den Bettsäulen, alles über 222 cm, also über der Tür.',
      'Rechnung (npm run plate): Randzug 0,9–1,4 kN/m. Fällt eine Person hinein (1 kN × 2,5), sind es 2,2–2,7 kN, also ca. 0,9 kN je Augenschraube (diese ≥ 3 kN, mit Injektionsmörtel). Ohne Rahmen würde das Randseil die Bettsäulen mit 5 kN ziehen, das geht nicht. Unter einer Person hängt das Netz auf ca. 214 cm, über der Tür (210 cm).',
      'Vom Bett (212 cm) steigt man 23 cm hoch ins Netz.',
      'KALLAX-Wand aus vier Teilen: unten 4 × 4 (147 × 147) und 2 × 4 (77 × 147), darauf 4 × 2 (das 2 × 4 liegend) und 2 × 2 (77 × 77). Zusammen 223 cm breit und 223 cm hoch, die Bettlänge ist 230 cm. Unten sind Boxen für Kram, oben offene Fächer, vom Bett aus erreichbar (Nachttisch, Bücher, Deko).',
      'Die obere Reihe ragt 11 cm über die Matratze und ist damit ein natürliches Geländer. Vom Raum aus sieht man nicht ins Bett. Hinten ist alles offen, im Tunnel unter dem Bett kommt man an die unteren Fächer.',
      'Stapeln: die oberen Regale mit Verbindern oder Winkeln auf die unteren schrauben und die ganze Wand an den Bettsäulen und an der Wand sichern. IKEA sieht das Stapeln nicht ausdrücklich vor, verschraubt ist es aber üblich und stabil.',
      'Das Absperrgitter steht vor dem 2 × 4 am Fußende, gleich neben der Ottomane. Man steigt über die 223 cm hohe KALLAX-Kante ins Bett, die 39 cm tiefe Oberseite ist der Absatz.',
      'Eckcouch links in der Ecke Wand/KALLAX: 150 cm an der linken Wand mit Blick zur Leinwand rechts, die Ottomane (145 cm) liegt vor den unteren KALLAX-Fächern. Vom Bett über die Brüstung auf die Ottomane, das ist das Sprungkissen. Die Truhe dient als Couchtisch.',
      'Kino gespiegelt: Leinwand 230 cm an der rechten Wand über den Obstkisten, Beamer an der Decke über der Couch, etwa 3,2 m Projektionsabstand.',
      'Über der Tür liegt eine 3-Schicht-Platte Fichte 42 mm, oberkantenbündig mit der Matratze (216 cm), Unterkante 212 cm über der 210 cm hohen Tür. Bett und Ebene bilden eine durchgehende Liegefläche von 3,3 m.',
      'Säulen braucht es keine. Die Platte liegt bettseitig auf einem neuen Querbalken 12 × 8, der außen an die beiden Fußsäulen des Betts geschraubt ist und hinten auf einer Wandleiste liegt. Vorne verlängert ein Balken 12 × 8 den Bett-Längsbalken bis zur Wand. Dazu kommen eine Wandleiste rechts und zwei kurze Leisten an der Schräge neben der Tür.',
      'Rechnung (npm run plate): 2 kN/m² ergeben 0,7 mm Durchbiegung, 2 kN Einzellast an der ungünstigsten Stelle über der Tür 2,9 mm, die Platte ist zu 85 % ausgenutzt. Mit 27 mm Multiplex braucht es zusätzlich eine Lehne oben an der Schräge oder eine Abhängung zur Decke (Varianten an der Ebene).',
      'Ohne Säule und Schrank vor der Diele geht man von der Tür direkt geradeaus in den Raum. Unter dem Bett wird der Tunnel zur Ankleide mit einem MULIG-Kleiderständer und der Rückseite der KALLAX-Fächer.',
      'Wichtig vor dem Bauen: die Oberkante der Türzarge messen, die Platte braucht 2 cm Luft. Für die Wandleisten Dübel passend zur Wand wählen.',
    ],
    build: () => ({
      version: 1,
      name: 'P · Kallax-Turm mit Netz',
      origin: 'P',
      items: [
        I('desk', 80, 46.5, 'S', { pc: 'floorRight' }),
        I('officeChair', 80, 124, 'N'),
        I('loftBed', 138, 440.5, 'N', { ladderStyle: 'barrier', ladderSide: 'front', ladderPos: 'custom', ladderOffset: -0.62, ladderStandoff: 0.445, headEnd: 'right', nightShelf: 'headInside', fairyLights: 'frame', fairyColor: 'warm', lowerRight: 'shelf', lowerFront: 'open', lowerBack: 'open', shelfCount: 5, shelfFrom: 0.3, shelfTo: 1.6, shelfFill: true }),
        I('kallax', 99.8, 338.5, 'N', { cols: 4, rows: 4, depth: 0.39, boxes: true, color: 'whiteLacquer' }, 'IKEA KALLAX 4 × 4'),
        I('kallax', 211.3, 338.5, 'N', { cols: 2, rows: 4, depth: 0.39, boxes: true, color: 'whiteLacquer' }, 'IKEA KALLAX 2 × 4'),
        I('kallax', 99.8, 338.5, 'N', { cols: 4, rows: 2, depth: 0.39, boxes: false, color: 'whiteLacquer' }, 'IKEA KALLAX 4 × 2 (oben)', 146.6),
        I('kallax', 211.3, 338.5, 'N', { cols: 2, rows: 2, depth: 0.39, boxes: false, color: 'whiteLacquer' }, 'IKEA KALLAX 2 × 2 (oben)', 146.6),
        I('clothesRack', 138, 497, 'N', { width: 0.99, depth: 0.46, height: 1.52 }, 'IKEA MULIG (Ankleide unterm Bett)'),
        I('platform', 305.2, 441, 'S', { construction: 'net', topHeight: 2.35, netSag: 0.06, netMesh: 0.1, netColor: 'cableBlack', postBackLeft: false, postBackRight: false, fairy: true }, 'Loftnetz über der Tür'),
        I('couch', 50, 244, 'E', { shape: 'L', width: 1.5, depth: 1.0, chaiseSide: 'left', chaiseLength: 1.45, chaiseWidth: 0.95 }, 'Eckcouch (neben der KALLAX-Wand)'),
        I('rug', 175, 200, 'E', { width: 1.9, depth: 1.3 }),
        I('chest', 230, 170, 'N', { width: 0.8, depth: 0.45 }),
        I('screen', W - 0.3, 180, 'W', { width: 2.3, bottomHeight: 0.9, style: 'paint' }),
        I('crateShelf', W - 21, 180, 'W', { cols: 4, rows: 2, crateLength: 0.4, seed: 51 }),
        I('projector', 18, 180, 'E', { mount: 'ceiling', ceilingDrop: 0.25 }),
        I('plant', 335, 30, 'S', { spread: 0.45, height: 1.2 }),
      ],
    }),
  },
];

/* ---------- R mit Hängematte: Abwandlungen für einen fünften Schlafplatz ---------- */
const HAMMOCK_SAFETY = 'Haken nur in tragfähiges Mauerwerk (Vollziegel/Beton) mit Schwerlastdübel oder Injektionsmörtel, je Haken mind. 2,5 kN. Nicht in Gipskarton, Rabitz oder an die Bettsäulen. Seilwinkel etwa 30°.';
function rWithHammock(id: string, letter: string, name: string, summary: string, rationale: string[], add: () => ItemState[], tweak?: (items: ItemState[]) => void): Preset {
  return {
    id, letter, name, summary,
    rationale: [...rationale, HAMMOCK_SAFETY, 'Alles Übrige wie R (KALLAX-Treppe, Hochbett, FRIHETEN, Kino).'],
    build: () => {
      const base = PRESETS.find((x) => x.id === 'R')!.build();
      const items = [...base.items, ...add()];
      tweak?.(items);
      return { ...base, name: `${letter} · ${name}`, origin: id, items };
    },
  };
}
const R_HAMMOCKS: Preset[] = [
  rWithHammock('R1', 'R1', 'Hängematte diagonal links',
    'R plus Hängematte vom Fensterpfeiler (zwischen Fenster und Balkontür) zur linken Wand kurz vor der Bettnische. Bleibt neben der ausgeklappten FRIHETEN frei: zwei im Bett, zwei auf der Couch, eine in der Hängematte.',
    ['Haken 1 im Fensterpfeiler (49 cm Mauerwerk) auf 210 cm, Haken 2 in der linken Wand kurz vor der Bettnische auf 235 cm (über der Leinwand-Oberkante); Abstand 3,82 m.',
     'Die Matte hängt links vom Teppich über Stuhlplatz und Obstkisten, tiefster Punkt 48 cm. Die rechte Raumhälfte mit Couch bleibt frei.',
     'Die Obstkisten werden einreihig (4 statt 8 Kisten), sonst stößt die Matte an. Die vier übrigen Kisten passen oben auf das Medienbrett oder in den Durchgang.',
     'Der Bürostuhl steht für die Nacht vor der KALLAX-Treppe, Haken am Pfeiler auf 210 cm, damit das Tuch über dem Schreibtisch frei bleibt.'],
    () => [I('hammock', 81.5, 172.5, 64.71, { span: 3.816, hookLeft: 2.35, hookRight: 2.1, fabric: 2.2, shift: -0.2, low: 0.48, rise: 0.6, color: 'fabric_rust' }, 'Hängematte (Fensterpfeiler → linke Wand)')],
    (items) => { const c = items.find((i) => i.type === 'officeChair'); if (c) { c.x = 1.55; c.z = 2.35; c.rot = Math.PI / 2; } const k = items.find((i) => i.type === 'crateShelf'); if (k) k.params = { ...k.params, rows: 1 }; }),
  rWithHammock('R2', 'R2', 'Hängematte diagonal durch den Raum',
    'R plus Hängematte über die Raumdiagonale: linke Wand zwischen Technikregal und Leinwand → rechte Wand unter dem Medienbrett. 4,1 m Abstand, ideal für eine 3-m-Hängematte, aber über der Couch.',
    ['Haken 1 links auf 190 cm (zwischen Technikregal und Leinwand), Haken 2 rechts auf 175 cm direkt unter dem Medienbrett; Abstand 4,10 m.',
     'Tiefster Punkt über dem Teppich unter dem Kronleuchter. Zum rechten Ende hin liegt die Matte über der Couch: mit ausgeklappter FRIHETEN nicht gleichzeitig nutzbar.',
     'Der Bürostuhl steht für die Nacht neben den Obstkisten vor der Bettnische.'],
    () => [I('hammock', 178.7, 210, -29.23, { span: 4.096, hookLeft: 1.9, hookRight: 1.75, fabric: 2.9, low: 0.48, rise: 0.6, color: 'fabric_olive' }, 'Hängematte (Raumdiagonale)')],
    (items) => { const c = items.find((i) => i.type === 'officeChair'); if (c) { c.x = 0.8; c.z = 2.95; c.rot = Math.PI / 2; } }),
  rWithHammock('R3', 'R3', 'Hängematte auf dem Balkon',
    'R plus Hängematte auf dem überdachten Balkon zwischen den Seitenwänden (3,8 m). Stört drinnen nichts, nutzbar in warmen Nächten.',
    ['Haken in den Balkon-Seitenwänden auf 190 cm, Abstand 3,81 m, Matte parallel zur Fassade.',
     'Direkt an der Straße: nur für warme, ruhige Nächte. Tagsüber eingerollt als Hängesessel-Ersatz.'],
    () => [I('hammock', 178.5, -90, 'S', { span: 3.81, hookLeft: 1.9, hookRight: 1.9, fabric: 2.8, low: 0.5, rise: 0.55, spread: 0.9, color: 'fabric_moss', outdoor: true }, 'Hängematte (Balkon)')]),
];
const R_U: Preset = {
  id: 'R4', letter: 'R4', name: 'Große U-Couch',
  summary: 'R mit einer U-Couch an der rechten Wand statt der FRIHETEN: Ottomanen auf beiden Seiten, 250 cm breit; hinten an der KALLAX-Wand 160 cm tief, vorne zum Fenster 125 cm, damit der Weg zur Balkontür frei bleibt. Mehr Liegeplätze zum Filmschauen, die Pflanze am Fenster entfällt.',
  rationale: [
    'Die Couch nutzt die ganze Wand zwischen dem Schwenkbereich der Balkontür (bis ca. 64 cm vor dem Fenster) und der KALLAX-Wand: 250 cm.',
    'Zwei Ottomanen à 90 cm Breite: hinten 160 cm lang (vor der KALLAX-Wand), vorne 125 cm (neben dem Balkonweg). Dazwischen ein 70 cm breiter Sitzplatz mit Blick zur Leinwand. Mit zwei gleich langen Ottomanen bliebe zur Balkontür nur ein 14-cm-Spalt; so sind es ca. 40 cm zwischen Schreibtischecke und Ottomane (seitlich durchgehen).',
    'Zum Schlafen: Die hintere Ottomane ist 160 cm lang, quer über Mitte und Ottomane sind es 250 cm entlang der Wand. Eine echte Schlaffunktion wie bei der FRIHETEN hat eine U-Couch selten.',
    'Die Pflanze rechts am Fenster muss weichen. Alles Übrige wie R.',
  ],
  build: () => {
    const base = PRESETS.find((x) => x.id === 'R')!.build();
    const items = base.items.filter((i) => i.type !== 'plant');
    const c = items.find((i) => i.type === 'couch');
    if (c) { c.params = { ...c.params, shape: 'U', width: 2.5, depth: 0.88, chaiseLength: 1.6, chaiseLength2: 1.25, chaiseWidth: 0.9 }; c.z = 1.915; c.name = 'Große U-Couch (Ottomanen beidseitig)'; }
    return { ...base, name: 'R4 · Große U-Couch', origin: 'R4', items };
  },
};
const R_KA: Preset = {
  id: 'R5', letter: 'R5', name: 'Cord-Ecksofa 310 × 220 (Kleinanzeigen)',
  summary: 'Prüfvariante: das graue Cord-Ecksofa aus der Kleinanzeige (Höffner, 310 × 220 cm, Sitztiefe 140 cm, Sitzhöhe 40 cm) an Stelle der FRIHETEN an der rechten Wand, Ecke wie bei R zur KALLAX-Treppe.',
  rationale: [
    'Maße laut Zettel in der Anzeige: 3,10 / 2,20 / 1,40 / 0,40 m, gelesen als Länge × Schenkel × Sitztiefe × Sitzhöhe. Modell nicht bestätigt.',
    'Die rechte Wand ist zwischen Fenster und KALLAX nur 3,19 m lang; die Couch steht deshalb ganz vorne am Fenster. Die Pflanze entfällt.',
    'Ergebnis der Prüfung siehe Analyse: Schwenkbereich der Balkontür und KALLAX-Treppe werden berührt.',
  ],
  build: () => {
    const base = PRESETS.find((x) => x.id === 'R')!.build();
    const items = base.items.filter((i) => i.type !== 'plant');
    const c = items.find((i) => i.type === 'couch');
    if (c) { c.params = { ...c.params, shape: 'L', width: 3.1, depth: 1.4, seatHeight: 0.4, backHeight: 0.72, chaiseLength: 2.2, chaiseWidth: 1.1, chaiseSide: 'right', fabric: 'fabric_charcoal', accent: 'fabric_charcoal', arms: 'wide' }; c.x = 3.574 - 0.7 - 0.005; c.z = 1.6; c.name = 'Cord-Ecksofa 310 × 220 (Kleinanzeige)'; }
    return { ...base, name: 'R5 · Cord-Ecksofa 310 × 220', origin: 'R5', items };
  },
};
const R_SENF: Preset = {
  id: 'R6', letter: 'R6', name: 'Breitcord-Ecksofa senf (Kleinanzeige)',
  summary: 'R mit dem Breitcord-Ecksofa in Beige-Senf aus der Kleinanzeige (Lichtenberg, 150 € VB) statt der FRIHETEN: 240 × 150 cm, Récamiere rechts, ausziehbar. Steht wie die FRIHETEN mit der Récamiere an der KALLAX-Wand.',
  rationale: [
    'Maße laut Anzeige: 240 × 150 cm, Récamiere rechts. Sitztiefe (95 cm), Sitzhöhe (42 cm) und Rückenhöhe (78 cm) nach Fotos geschätzt.',
    'Flach auf Sockel, dicke niedrige Armlehnen, zwei große Rückenkissen, Bezug Breitcord. Auf einem Foto ist der Sitz nach vorn zur Liegefläche ausgezogen.',
    'Die Couch endet wie die FRIHETEN 5 cm vor der KALLAX-Wand und beginnt 74 cm vor dem Fenster, also hinter dem Schwenkbereich der Balkontür. Die 1×1-Stufe bleibt stehen.',
    'Laut Anzeige ca. 2 Jahre alt; Gebrauchsspuren, stellenweise aufgeraut, vereinzelt Fäden. Nur Selbstabholung.',
  ],
  build: () => {
    const base = PRESETS.find((x) => x.id === 'R')!.build();
    const c = base.items.find((i) => i.type === 'couch');
    if (c) { c.params = { ...c.params, shape: 'L', width: 2.4, depth: 0.95, seatHeight: 0.42, backHeight: 0.78, chaiseLength: 1.5, chaiseWidth: 0.95, chaiseSide: 'right', arms: 'wide', fabric: 'fabric_mustard', accent: 'fabric_mustard' }; c.x = 3.574 - 0.475 - 0.005; c.z = 1.94; c.name = 'Breitcord-Ecksofa senf 240 × 150 (Kleinanzeige)'; }
    return { ...base, name: 'R6 · Breitcord-Ecksofa senf', origin: 'R6', items: base.items };
  },
};
/* ---------- Büffelleder-Rundeckgarnitur (Kleinanzeige Pankow, 450 €) ---------- */
const WALL_X = 3.574;
const BUFFEL_NOTE = 'Garnitur laut Anzeige: Büffelleder pistazie, 230 × 250 cm, Hocker auf Rollen, Chromfüße. Aufbau nach Fotos: langer Schenkel = Ecke + Einzelsitz (mit Schublade) + Rundende (ca. 2,50 m), kurzer Schenkel = Rollarmlehne + Zweisitzer + Ecke (ca. 2,30 m); 230 × 250 ohne Hocker. Das Rundende ist am freien Ende halbrund und hat dort KEINE Lehne – der Rücken läuft nur hinten gerade (gleiche Höhe wie überall) und endet über dem Kreismittelpunkt. Der Hocker hat auf einer Seite dieselbe Rundung (nach innen) und dockt dort an; die Ecke hat einen abgerundeten Rückenübergang. Sitztiefe ca. 95 cm, Sitzhöhe 45 cm – Elementbreiten geschätzt.';
function rBuffel(id: string, name: string, summary: string, rationale: string[], parts: () => ItemState[], removeFirstStep = false): Preset {
  return {
    id, letter: id, name, summary, rationale: [BUFFEL_NOTE, ...rationale],
    build: () => {
      const base = PRESETS.find((x) => x.id === 'R')!.build();
      const items = base.items.filter((i) => i.type !== 'couch' && !(removeFirstStep && i.type === 'kallax' && /1 × 1/.test(i.name)));
      return { ...base, name: `${id} · ${name}`, origin: id, items: [...items, ...parts()] };
    },
  };
}
const SE = (kind: string, xcm: number, zcm: number, facing: Facing, extra: Params, name: string) => I('sofaElement', xcm, zcm, facing, { kind, material: 'leather_pistachio', ...extra }, name);
const D_SOFA = 0.95, X_WALL = (WALL_X - D_SOFA / 2 - 0.005) * 100, Z_LEG2 = (3.185 - D_SOFA / 2) * 100;
// Langer Schenkel (250): Rundende (zum Fenster) + Einzelsitz + Ecke an der rechten Wand
const buffelLong = () => [
  SE('round', X_WALL, (0.685 + 0.4) * 100, 'W', { endSide: 'left' }, 'Rundende'),
  SE('single', X_WALL, (1.485 + 0.375) * 100, 'W', {}, 'Einzelsitz (Schublade)'),
  SE('corner', X_WALL, (2.235 + 0.475) * 100, 'W', { cornerSide: 'right' }, 'Eckelement'),
];
// Hocker angedockt: Mittelpunkt seiner Innenrundung = Mittelpunkt des Halbrunds am Rundende
// (Rundende 0,80 breit, Radius 0,475 → Kreismittelpunkt 0,075 hinter der Elementmitte; Hocker 0,62 tief, Innenradius 0,485)
const HOCKER_DOCK_Z = ((0.685 + 0.4 + 0.075) - (0.31 + Math.sqrt(0.485 ** 2 - 0.44 ** 2))) * 100;
// Kurzer Schenkel (230 mit Ecke): Zweisitzer mit Rollarmlehne vor der KALLAX-Wand
const buffelShort = () => [SE('two', (X_WALL / 100 - D_SOFA / 2 - 0.004 - 0.675) * 100, Z_LEG2, 'N', { arm: 'right' }, 'Zweisitzer mit Rollarmlehne')];
const R_BUFFEL: Preset[] = [
  rBuffel('R7', 'Büffelleder-Rundecke komplett',
    'Die ganze Garnitur wie auf dem Hauptfoto (Rücken überall gleich hoch, ohne Sesselfunktion): langer Schenkel (250 cm: Rundende, Einzelsitz, Ecke) an der rechten Wand mit dem Rundende zum Fenster, kurzer Schenkel (Zweisitzer mit Rollarmlehne) vor der KALLAX-Wand. Die 1×1-Stufe entfällt. Hocker frei.',
    ['Das Rundende endet 69 cm vor dem Fenster, knapp außerhalb des Schwenkbereichs der Balkontür (4 cm Luft).', 'Achtung Treppe: Der Zweisitzer steht vor der 1×2-Stufe; sein Rücken (86 cm) ist höher als die Stufe (79 cm). Aufstieg nur über Sitz und Rücken – unpraktisch.'],
    () => [...buffelLong(), ...buffelShort(), SE('hocker', 190, 190, 'S', {}, 'Nierenhocker auf Rollen')], true),
  rBuffel('R8', 'Büffelleder-Rundecke: nur langer Schenkel',
    'Nur der lange Schenkel (Rundende zum Fenster, Einzelsitz, Ecke an der KALLAX-Wand) – sieht aus wie eine normale Couch mit rundem Ende. Die Treppe mit 1×1-Stufe bleibt frei. Der Zweisitzer bleibt übrig, der Hocker steht frei.',
    ['Zweisitzer mit Rollarmlehne (135 cm) passt sonst nirgends ohne die Treppe zu verstellen.'],
    () => [...buffelLong(), SE('hocker', 190, 190, 'S', {}, 'Nierenhocker auf Rollen')]),
  rBuffel('R9', 'Büffelleder-Rundecke wie Foto (Hocker angedockt)',
    'Aufbau wie auf dem Anzeigenfoto: Hocker mit seiner Gegenrundung am Rundende angedockt. Zum Anschauen der Form – im Zimmer steht der Hocker dann im Schwenkbereich der Balkontür.',
    ['Angedockt reicht die Garnitur bis 34 cm vor das Fenster: die Balkontür geht nicht mehr auf. Im Alltag den Hocker deshalb frei stellen (R7/R8) und nur zum Liegen andocken.'],
    () => [...buffelLong(), ...buffelShort(), SE('hocker', X_WALL, HOCKER_DOCK_Z, 'N', {}, 'Nierenhocker (angedockt)')], true),
];
const R_RUDOW: Preset = {
  id: 'R10', letter: 'R10', name: 'Schlaf-Ecksofa anthrazit (Kleinanzeige Rudow, 95 €)',
  summary: 'R mit dem Ecksofa aus der Kleinanzeige in Rudow statt der FRIHETEN: 225 cm breit, Ottomane 105 × 187 cm rechts (J-Form, an der KALLAX-Wand), Mikrofaser-Velours anthrazit, ausziehbar zur Liegefläche ca. 195 × 180 cm.',
  rationale: [
    'Maße vom Nutzer nachgemessen: Sitzfläche 195 cm breit, Armlehne links 17 cm, Rücken und rechte Seite je 11 cm → Gesamtlänge 17 + 195 + 11 = 223 cm.',
    'Maße laut Anzeige: linker Teil ca. 120 × 104 cm, Ottomanenteil ca. 105 × 187 cm, Höhe ca. 66 cm plus Holzfüße 8 cm; Ausziehelement 99 × 81 × 40 cm; Liegefläche laut Foto ca. 195 × 180 cm.',
    'Die Ottomane endet 7 cm vor der 1×1-Stufe – die Treppe bleibt wie sie ist. Die Couch beginnt 93 cm vor dem Fenster, also hinter dem Schwenkbereich der Balkontür.',
    'Ausgezogen ragt die Liegefläche ca. 80 cm weiter in den Raum: dann ist der Weg zur Balkontür zu (nur nachts zum Schlafen).',
    'Lässt sich in zwei Hauptteile zerlegen; Couchtisch (weiß) wird mitverkauft. Abholung in Rudow, am besten am 6.12.',
  ],
  build: () => {
    const base = PRESETS.find((x) => x.id === 'R')!.build();
    const c = base.items.find((i) => i.type === 'couch');
    if (c) { c.params = { ...c.params, shape: 'L', width: 2.23, depth: 1.04, seatHeight: 0.44, backHeight: 0.74, chaiseLength: 1.87, chaiseWidth: 1.05, chaiseSide: 'right', arms: 'custom', armLeft: 0.17, armRight: 0.11, backDepth: 0.11, fabric: 'fabric_microfaser_anthrazit', accent: 'fabric_microfaser_anthrazit' }; c.x = 3.574 - 0.52 - 0.005; c.z = 0.93 + 1.115; c.name = 'Schlaf-Ecksofa anthrazit 223 × 187 (Kleinanzeige Rudow)'; }
    return { ...base, name: 'R10 · Schlaf-Ecksofa anthrazit', origin: 'R10', items: base.items };
  },
};
/* ---------- Neue grüne Cord-Ecksofas bis 800 € (Stand 01.12.2026, Preise bei BAUR/OTTO) ---------- */
function rNeu(id: string, name: string, summary: string, rationale: string[], params: Params, w: number, d: number, label: string): Preset {
  return {
    id, letter: id, name, summary, rationale,
    build: () => {
      const base = PRESETS.find((x) => x.id === 'R')!.build();
      const c = base.items.find((i) => i.type === 'couch');
      // an der rechten Wand, Ottomane rechts (KALLAX-Seite), so weit wie möglich zum KALLAX geschoben → mehr Abstand zur Balkontür
      if (c) { c.params = { ...c.params, shape: 'L', chaiseSide: 'right', arms: 'custom', accent: params.fabric, ...params, width: w, depth: d }; c.x = 3.574 - d / 2 - 0.005; c.z = 3.18 - w / 2; c.name = label; }
      return { ...base, name: `${id} · ${name}`, origin: id, items: base.items };
    },
  };
}
const R_NEU_CORD: Preset[] = [
  rNeu('R11', 'Elmau L, Cord salbeigrün (589 €)',
    'Jockenhöfer Elmau, Ottomane L: 235 × 169 cm, Cord salbeigrün, Schlaffunktion (Liegefläche 122 × 191) und Bettkasten, Ottomane links oder rechts montierbar. Neu 589,99 € (Black-Friday-Preis, UVP höher), Lieferung ca. 6 Wochen.',
    ['Maße laut Shop: Breite 235, Tiefe 90 cm, Ottomane vorne 82 cm breit und 169 cm tief, Armlehne 21 cm, Sitzhöhe 43 cm, Sitztiefe 50–75 cm.', 'Rücken-/Armhöhe im Modell geschätzt.'],
    { depth: 0.9, seatHeight: 0.43, backHeight: 0.88, chaiseLength: 1.69, chaiseWidth: 0.82, armLeft: 0.21, armRight: 0, backDepth: 0.18, fabric: 'fabric_cord_salbei' }, 2.35, 0.9, 'Ecksofa Elmau L, Cord salbeigrün 235 × 169'),
  rNeu('R12', 'Sara, Cord grün (661 €)',
    'COLLECTION AB Sara: 236 × 163 cm, Cord grün, Schlaffunktion (116 × 190) und Bettkasten, Bonell-Federkern. Neu 660,79 €, Lieferung ca. 7 Wochen.',
    ['Maße laut Shop: Breite 236, Tiefe 163 cm, Sitzfläche 190 × 76 cm, Armlehnen 23 cm, Rückenlehne 16 cm tief, Sitzhöhe 42 cm.', 'Laut Shop „gleichschenklig“ (Ecksofa, kein Récamiere) – der kurze Schenkel hat dann auch eine Lehne. Im Modell als Ottomane dargestellt; Seite vor dem Kauf prüfen.'],
    { depth: 0.91, seatHeight: 0.42, backHeight: 0.85, chaiseLength: 1.63, chaiseWidth: 0.91, armLeft: 0.23, armRight: 0.23, backDepth: 0.16, fabric: 'fabric_cord_gruen' }, 2.36, 0.91, 'Ecksofa Sara, Cord grün 236 × 163'),
  rNeu('R13', 'Genua, Cord grün (775 €)',
    'Jockenhöfer Genua: 250 × 179 cm, Cord grün (100 % Polyester), große Lounge-/Schlaffläche 210 × 160, Ottomane links oder rechts montierbar, Nosagfederung. Neu 774,99 €, Lieferung ca. 6 Wochen.',
    ['Maße laut Shop: Breite 250, Hauptelement 96 cm tief, Ottomane vorne 106 cm breit und 179 cm tief, Sitzhöhe 48 cm, Höhe 92 cm.', 'Mit 250 cm genau an der Grenze der rechten Wand (252 cm frei bis zum Türschwenk).'],
    { depth: 0.96, seatHeight: 0.48, backHeight: 0.92, chaiseLength: 1.79, chaiseWidth: 1.06, armLeft: 0.2, armRight: 0, backDepth: 0.2, fabric: 'fabric_cord_gruen' }, 2.5, 0.96, 'Ecksofa Genua, Cord grün 250 × 179'),
  rNeu('R14', 'Dein Sofa24 „Ecksofa Cord Berlin“, grün (649 €, vorrätig)',
    'Neues Cord-Ecksofa dunkelgrün aus dem Berliner Outlet Dein Sofa24: 240 × 140 cm, Schlaffunktion 140 × 200, zwei Bettkästen, Federkern, Ottomane links oder rechts montierbar. 649 €, 1 Stück vorrätig, Selbstabholung oder Lieferung in Berlin ab 40 €.',
    ['Maße laut Shop nur 240 × 140 cm – Tiefe Hauptteil, Ottomanenbreite und Armlehnen sind aus dem Foto geschätzt.', 'No-Name-Ware, Besichtigung nach Terminabsprache.'],
    { depth: 0.9, seatHeight: 0.45, backHeight: 0.88, chaiseLength: 1.4, chaiseWidth: 0.85, armLeft: 0.2, armRight: 0, backDepth: 0.2, fabric: 'fabric_cord_gruen' }, 2.4, 0.9, 'Ecksofa Cord Berlin (Dein Sofa24) 240 × 140'),
  rNeu('R15', 'Höffner Henna, Cord olivgrün (619 €)',
    'Höffner Henna: 247 × 145 cm, grober Cord olivgrün, Schlaffunktion 130 × 200, Bettkasten, Ottomane seitenverkehrt montierbar. 619 € inkl. Versand, Lieferung bis zu 5 Werktage. In Berlin-Lichtenberg, Schöneberg und Pankstraße in anderer Variante zum Probesitzen ausgestellt.',
    ['Maße laut Shop: Breite 247, Tiefe 145, Höhe 82, Sitzhöhe 40, Sitztiefe 52 cm, Sitzbreite je Teil 100 cm. Tiefe Hauptteil geschätzt.'],
    { depth: 0.88, seatHeight: 0.4, backHeight: 0.82, chaiseLength: 1.45, chaiseWidth: 1.0, armLeft: 0.2, armRight: 0, backDepth: 0.2, fabric: 'fabric_olive' }, 2.47, 0.88, 'Ecksofa Henna (Höffner), Cord olivgrün 247 × 145'),
];
PRESETS.splice(PRESETS.findIndex((x) => x.id === 'R') + 1, 0, ...R_HAMMOCKS, R_U, R_KA, R_SENF, ...R_BUFFEL, R_RUDOW, ...R_NEU_CORD);

/* ---------- T: R umgekehrt – Treppe gespiegelt, direkter Eingang ---------- */
const T_STAIR_FRONT = 3.185; // Vorderkante der KALLAX-Wand (Raumseite)
/** R mit gespiegelter KALLAX-Treppe: Podest links an der Wand, von der Tür geht es direkt ins Zimmer */
function buildT(couch: (base: ItemState) => ItemState[] | ItemState, name: string, origin: string, opts: { dropFirstStep?: boolean } = {}): PlanState {
  const base = PRESETS.find((x) => x.id === 'R')!.build();
  const items: ItemState[] = [];
  for (const it of base.items) {
    const n = { ...it, params: { ...it.params } };
    if (opts.dropFirstStep && it.type === 'kallax' && /1 × 1/.test(it.name)) continue;
    switch (it.type) {
      case 'kallax':
        n.x = WALL_X - it.x;
        if (n.params.handle === 'right') n.params.handle = 'left';
        n.name = it.name.replace('(vor der Diele)', '(Podest an der linken Wand)');
        break;
      case 'couch': {
        const c = couch(n);
        items.push(...(Array.isArray(c) ? c : [c]));
        continue;
      }
      case 'screen': n.x = WALL_X - 0.003; n.rot = ROT.W; break;
      case 'crateShelf': n.x = WALL_X - it.x; n.z = 2.35; n.rot = ROT.W; break; // Abstand zur Bettsäule an der Diele
      case 'mediaShelf': n.x = WALL_X - it.x; n.rot = ROT.E; n.params.consoleAt = 0; break;
      case 'projector': n.x = WALL_X - it.x; n.rot = ROT.E; break;
      case 'rug': n.x = WALL_X - it.x; break;
      case 'streetBarrier':
        // Garderobe an der Rückseite der 1 × 2- und 1 × 3-Stufe, gleich links neben der Diele
        n.x = 1.80; n.params.height = 0.8; n.params.length = 1.3; // unter Bettrahmen und Kopfbändern (ab 147 cm)
        n.name = 'Absperrgitter-Garderobe (Rückseite der Treppe, an der Diele)';
        break;
      case 'windowCurtain':
        if (/vor Bett/.test(it.name)) { n.x = 0.77 + 1.4; n.name = 'Vorhang vor Bett & Netz (Öffnung am Podest links)'; }
        break;
    }
    items.push(n);
  }
  return { ...base, name, origin, items };
}
/** Ecksofa an der linken Wand, Ottomane zur Treppe (von vorne gesehen links) */
function tCouch(params: Params, w: number, d: number, label: string, zEnd = T_STAIR_FRONT - 0.005) {
  return (c: ItemState): ItemState => ({
    ...c,
    x: d / 2 + 0.005, z: zEnd - w / 2, rot: ROT.E,
    params: { ...c.params, shape: 'L', ...params, chaiseSide: 'left', width: w, depth: d },
    name: label,
  });
}
const T_COMMON = [
  'Die KALLAX-Treppe ist gespiegelt: Das Podest (3 × 4 mit liegendem 1 × 3, Stufe 191) steht links an der Wand vor dem Kopfende, das 2 × 2 darauf an der linken Wand. Die Stufen steigen von rechts nach links: 1 × 1 quer davor (44), 1 × 2 (79), 1 × 3 (114), 1 × 4 (149), Podest (191). Vom Podest geht es links ins Bett.',
  'Rechts neben der niedrigsten Stufe bleibt die Diele offen: Von der Tür geht man direkt ins Zimmer, nicht mehr durch den Tunnel unter dem Bett. Unter dem Bett bleibt die Ankleide (MULIG), erreichbar von der Diele aus.',
  'Die Garderobe (Absperrgitter hochkant) hängt wie in R an der Rückseite der Treppe, jetzt an der 1 × 2- und 1 × 3-Stufe gleich links neben der Diele.',
  'Bild und Obstkisten wechseln an die rechte Wand (Obstkisten 37 cm weiter zum Fenster, damit an der Bettsäule 80 cm Weg bleiben), Medienbrett und Beamer an die linke Wand über die Couch. Schreibtisch, Bett, Netz über der Tür und Vorhänge bleiben wie in R; der vordere Vorhang endet jetzt am 2 × 2 links.',
  'Die Eingangstür hat ihr Band an der unteren Wand und stößt bei etwa 60° an den Bettrahmen (wie in R): Türstopper oder Puffer am Bettbalken vorsehen.',
];
// Hinter dem Schreibtisch bleiben 80 cm für den Stuhl: an der linken Wand ist ab z = 1,72 m Platz
const T_WALL_LEN = T_STAIR_FRONT - 0.005 - 1.72;
const T_VARIANTS: Preset[] = [
  {
    id: 'T', letter: 'T', name: 'R umgekehrt: Treppe links, direkter Eingang',
    summary: 'Wie R, aber die KALLAX-Treppe ist gespiegelt: Podest links an der Wand, die Stufen steigen nach links. Rechts bleibt die Diele offen, man kommt von der Tür direkt ins Zimmer. Links neben der Treppe ein J-Ecksofa (Rücken 146 cm an der Wand, Récamiere 190 cm vor der Treppe), Bild an der rechten Wand.',
    rationale: [...T_COMMON,
      'Couch: J-Ecksofa an der linken Wand, Récamiere vor der Treppe (von vorne gesehen links). Die Wand ist zwischen Schreibtischstuhl (80 cm Bewegungsfläche) und Treppe nur 146 cm frei, deshalb liegt die Länge in der Récamiere: 190 cm, das reicht zum Liegen.',
      'Die 1 × 1-Stufe bleibt; zwischen Récamiere und Stufe bleiben 5 cm.'],
    build: () => buildT(tCouch({ depth: 0.88, seatHeight: 0.45, backHeight: 0.66, chaiseLength: 1.9, chaiseWidth: 0.9, fabric: 'fabric_moss', accent: 'fabric_rust' }, T_WALL_LEN, 0.88, 'J-Ecksofa 146 × 190 (moosgrün)'), 'T · R umgekehrt', 'T'),
  },
  {
    id: 'T1', letter: 'T1', name: 'Récamiere als erste Stufe',
    summary: 'Wie T, aber ohne 1 × 1-Stufe: Die Récamiere reicht 230 cm weit bis unter die 1 × 2-Stufe und ist selbst die erste Stufe (Sitz 45 cm → 79 cm). Liegefläche 230 cm, Cord senf.',
    rationale: [...T_COMMON,
      'Couch: J-Ecksofa mit langer Récamiere (230 cm) vor der Treppe. Die 1 × 1-Stufe entfällt, man steigt vom Sitz (45 cm) auf die 1 × 2-Stufe (79 cm).',
      'Die Récamiere endet unter der 1 × 2-Stufe; daneben bleibt der Weg von der Diele ins Zimmer über 1 m breit.'],
    build: () => buildT(tCouch({ depth: 0.95, seatHeight: 0.45, backHeight: 0.78, chaiseLength: 2.3, chaiseWidth: 0.95, arms: 'wide', fabric: 'fabric_mustard', accent: 'fabric_mustard' }, T_WALL_LEN, 0.95, 'J-Ecksofa 146 × 230, Breitcord senf'), 'T1 · Récamiere als erste Stufe', 'T1', { dropFirstStep: true }),
  },
];
PRESETS.push(...T_VARIANTS);

/* ---------- U: Büro unterm Hochbett, Riesencouch an der Fensterseite ---------- */
const U_VARIANT: Preset = {
  id: 'U', letter: 'U', name: 'Büro unterm Bett, Riesencouch',
  summary: 'Treppe und Eingang wie T, aber der Schreibtisch steht unter dem Hochbett an der linken Wand. Von der Diele führt ein Gang unter dem Bett bis zum Tisch. Die ganze linke Wand vom Fenster bis zur Treppe gehört einer großen Eckcouch (248 cm, Récamiere 230 cm als erste Stufe).',
  rationale: [
    ...T_COMMON.filter((t) => !t.startsWith('Bild und Obstkisten')),
    'Büro: Schreibtisch 140 × 75 cm unter dem Bett an der linken Wand, Blick zur Wand, Regal am Kopfende dahinter bleibt. Unter dem Bett sind 186 cm frei, Stehen am Tisch geht. Tageslicht gibt es dort kaum, dafür ist es der ruhigste Platz im Zimmer.',
    'Gang: von der Diele unter dem Bett entlang zum Tisch, rund 1 m breit zwischen Garderobe (Rückseite der Treppe) und MULIG-Ankleide an der Rückwand. Die KALLAX-Fächer sind hinten offen: Router, Drucker und Ordner stehen in den Fächern am Gang, das Technikregal entfällt.',
    'Couch: Die Fensterseite ist frei, deshalb eine große Eckcouch an der linken Wand, 208 cm bis zur Treppe, 100 cm tief. Sie beginnt 110 cm vor dem Fenster, damit man zum Öffnen noch vor das Fenster treten kann. Die Récamiere (230 × 105 cm) liegt vor der Treppe und ist die erste Stufe (Sitz 45 → 79 cm), die 1 × 1-Stufe entfällt.',
    'Bild und Obstkisten an der rechten Wand, Medienbrett mit Beamer über der Couch wie in T. Die Fenstergardine geht bis zum Boden, weil kein Tisch mehr davor steht.',
  ],
  build: () => {
    const plan = buildT(tCouch({ depth: 1.0, seatHeight: 0.44, backHeight: 0.85, chaiseLength: 2.3, chaiseWidth: 1.05, arms: 'custom', armLeft: 0, armRight: 0.22, backDepth: 0.2, fabric: 'fabric_cord_gruen', accent: 'fabric_mustard' }, T_STAIR_FRONT - 0.005 - 1.1, 1.0, 'Große Eckcouch 208 × 230, Cord grün'), 'U · Büro unterm Bett, Riesencouch', 'U', { dropFirstStep: true });
    const items = plan.items.filter((i) => !['heavyShelf', 'desk', 'officeChair', 'deskLamp'].includes(i.type));
    for (const it of items) {
      if (it.type === 'clothesRack') { it.x = 1.62; it.z = 4.97; }
      // Regal hinten unterm Bett weicht dem Schreibtisch
      if (it.type === 'loftBed') it.params = { ...it.params, lowerBack: 'open' };
      if (it.type === 'windowCurtain' && /über den Tisch/.test(it.name)) { it.params = { ...it.params, dropTo: 'floor' }; it.name = 'Gardine Fenster (bodenlang, nach rechts gerafft)'; }
    }
    items.push(
      // 10 cm Abstand zur Wand: Monitore bleiben vor den Kopfbändern des Betts, Tisch lässt sich auf Stehhöhe fahren
      I('desk', 34 + 37.5, 440, 'E', { width: 1.4, depth: 0.75, pc: 'deskRight' }, 'Schreibtisch unterm Bett (linke Wand)'),
      I('deskLamp', 44, 502, 'E', { turn: 60, reach: 0.3, height: 0.55 }, 'Schreibtischlampe', 74),
      I('officeChair', 145, 440, 'W'),
    );
    return { ...plan, items };
  },
};
PRESETS.push(U_VARIANT);

/* ---------- U1: wie U, mit U-Wohnlandschaft vom Fenster bis zur Treppe ---------- */
const U1_VARIANT: Preset = {
  id: 'U1', letter: 'U1', name: 'Büro unterm Bett, U-Wohnlandschaft',
  summary: 'Wie U (Bett und Treppe an der Wand, Büro unterm Bett), aber mit einer U-Wohnlandschaft über die ganze linke Wand vom Fenster bis zur Treppe: 315 cm breit, Récamieren 160 cm (Treppe) und 150 cm (Fenster), dazwischen 139 cm Sitzfläche.',
  rationale: [
    ...U_VARIANT.rationale.filter((t) => !t.startsWith('Couch:') && !t.startsWith('Die Garderobe') && !t.startsWith('Gang:')),
    'Gang: von der Diele unter dem Bett zum Tisch, ohne Garderobe und Ankleide. Die Absperrgitter-Garderobe entfällt, Jacken hängen am Kleiderständer neben der Balkontür.',
    'Couch: U-Wohnlandschaft in handelsüblichen Proportionen (z. B. 289–320 cm breit, Récamieren 140–165 cm tief und ca. 90 cm breit, Sitztiefe 55–62 cm): 315 cm von der Fensterwand bis zur Treppe, Rücken 80 cm hoch (unter der Fensterbrüstung von 85 cm). Récamiere vor der Treppe 160 × 88 cm, Récamiere unter dem Fenster 150 × 88 cm, dazwischen 139 cm Sitzfläche mit Blick zum Bild. Die 1 × 1-Stufe bleibt vor der Treppe.',
    'Fenster: Die unteren Flügel öffnet man über die Récamiere hinweg (sie liegt unter der Brüstung). Die Balkontür bleibt frei (Récamiere endet 37 cm vor ihrem Schwenkbereich). Die Gardine endet über der Récamiere.',
    'Bei offener Tür (gestoppt bei 60°) bleibt der Weg ins Zimmer gut 80 cm breit; in den Gang zum Schreibtisch kommt man um die Türkante herum mit ca. 60 cm, mit geschlossener Tür 110 cm.',
    'Kleiderständer (MULIG, 70 cm, 135 cm hoch) an der rechten Wand neben der Balkontür statt unter dem Bett: Unter dem Bett bleibt nur das Studio. Das Bild rückt dafür 17 cm Richtung Treppe.',
    'Fenster: Mit der Récamiere unter dem Fenster kommt man leichter ans Oberlicht.',
  ],
  build: () => {
    const plan = U_VARIANT.build();
    // Die U-Couch reicht nur 160 cm in den Raum: die 1 × 1-Stufe kommt zurück (wie in T)
    const step = buildT((c) => c, '', '').items.find((i) => i.type === 'kallax' && /1 × 1/.test(i.name));
    if (step) plan.items.push(step);
    // Absperrgitter-Garderobe raus: der Gang unter dem Bett gehört ganz dem Studio
    plan.items = plan.items.filter((i) => i.type !== 'streetBarrier');
    // Couch von der Fensterwand bis zur Treppe
    const zEnd = T_STAIR_FRONT - 0.005, zStart = 0.03, w = zEnd - zStart;
    const items = plan.items.map((it) => {
      const n = { ...it, params: { ...it.params } };
      if (it.type === 'windowCurtain' && /Gardine Fenster/.test(it.name)) { n.params.dropTo = 'custom'; n.params.bottomHeight = 0.88; n.name = 'Gardine Fenster (bis zur Fensterbank, nach rechts gerafft)'; }
      // Kleiderständer raus aus dem Studio: rechte Wand zwischen Balkontür-Schwenk und Bild; das Bild rückt 17 cm zur Treppe
      if (it.type === 'clothesRack') { n.x = WALL_X - 0.235; n.z = 0.70 + 0.35; n.rot = ROT.W; n.params.width = 0.7; n.params.height = 1.35; n.name = 'IKEA MULIG 70 cm (rechte Wand neben der Balkontür)'; }
      if (it.type === 'screen' || it.type === 'projector') n.z = it.z + 0.165;
      if (it.type === 'couch') {
        n.x = 0.475; n.z = zEnd - w / 2;
        n.params = { ...n.params, shape: 'U', width: w, depth: 0.95, seatHeight: 0.44, backHeight: 0.8, backDepth: 0.2, chaiseLength: 1.6, chaiseLength2: 1.5, chaiseWidth: 0.88, chaiseSide: 'left', arms: 'custom', armLeft: 0, armRight: 0 };
        n.name = `U-Wohnlandschaft ${Math.round(w * 100)} × 160 / 150, Cord grün`;
      }
      return n;
    });
    return { ...plan, name: 'U1 · Büro unterm Bett, U-Wohnlandschaft', origin: 'U1', items };
  },
};
PRESETS.push(U1_VARIANT);

/* ---------- V: wie T, unter dem Bett eine begehbare Ankleide ---------- */
const V_VARIANT: Preset = {
  id: 'V', letter: 'V', name: 'Begehbare Ankleide unterm Bett',
  summary: 'Treppe und Eingang wie T, Schreibtisch am Fenster. Unter dem Bett eine begehbare Ankleide: von der Diele ein Gang an einer 136-cm-Kleiderstange an der Rückwand entlang, gegenüber die offenen KALLAX-Rückseiten als Schuh- und Wäschefächer, am Kopfende Regalböden für Gefaltetes.',
  rationale: [
    ...T_COMMON,
    'Ankleide (Idee aus den Varianten I und L): Kleiderstange 136 cm breit, 145 cm hoch, an der Rückwand unter dem Bett (unter den Kopfbändern ab 149 cm), daneben am Kopfende das Bettregal (50 cm) und an der Wand die vier Regalböden (38, 80, 122, 162 cm) für Gefaltetes. Gegenüber die hinten offenen KALLAX-Fächer der Treppe für Schuhe, Taschen und Wäsche.',
    'Gang zwischen Stange und Garderobe rund 1 m breit, mit Lichtleiste unter dem Bett. Zugang von der Diele; bei offener Tür (gestoppt bei 60°) bleiben ca. 60 cm um die Türkante herum.',
    'Couch: J-Ecksofa wie T an der linken Wand (Rücken 146 cm, Récamiere 190 cm), Schreibtisch mit Tageslicht am Fenster.',
  ],
  build: () => {
    const plan = PRESETS.find((x) => x.id === 'T')!.build();
    const items = plan.items.map((it) => {
      if (it.type !== 'clothesRack') return it;
      // lange Kleiderstange an der Rückwand, neben dem Bettregal am Kopfende
      return { ...it, x: 1.535, z: 4.95, params: { ...it.params, width: 1.36, height: 1.45 }, name: 'Kleiderstange 136 cm (Ankleide unterm Bett)' };
    });
    return { ...plan, name: 'V · Begehbare Ankleide unterm Bett', origin: 'V', items };
  },
};
PRESETS.push(V_VARIANT);

export function getPreset(id: string) {
  return PRESETS.find((p) => p.id === id);
}
