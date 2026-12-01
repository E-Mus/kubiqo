/**
 * Showcase-Bildserie (Präsentation des Raumkonzepts, Variante R).
 * Jede Einstellung ist vollständig beschrieben: Kamera, Darstellung, Datum/Uhrzeit, Kunstlicht.
 * Dieselben Definitionen dienen später als Schlüsselbilder der Videofahrten.
 * Koordinaten in Metern: x = rechts (Fenster im Rücken links → rechts), z = vom Fenster in den Raum, y = hoch.
 */
import type { LightScene } from '../scene/LightFx';

export type V3 = [number, number, number];
export type LightGroups = { fairy: boolean; led: boolean; tunnel: boolean; chandelier: boolean; lamps: boolean; desk: boolean };

export interface PerspCam { type: 'persp'; eye: V3; target: V3; /** Brennweite Kleinbild (mm, horizontal 36 mm) */ lens: number; /** vertikaler Shift (Architekturkorrektur), Anteil der halben Bildhöhe */ shift?: number; /** Kamera waagerecht halten (Ziel auf Augenhöhe) */ level?: boolean }
export interface OrthoCam { type: 'ortho'; eye: V3; target: V3; up?: V3; /** sichtbare Höhe in m */ height: number }

export interface Shot {
  id: string;
  group: 'A' | 'B' | 'C' | 'D';
  title: string;
  caption: string;
  camera: PerspCam | OrthoCam;
  mode: 'color' | 'white';
  /** Datum (Monat, Tag) 2026 und Ortszeit */
  date: [number, number];
  hour: number;
  /** Kunstlicht: aus oder Lichtmodus + Gruppen */
  light: false | { scene: LightScene; groups?: Partial<LightGroups> };
  cinema?: boolean;
  exposure?: number;
  /** Außenwelt (Straße, Häuser) einblenden */
  exterior?: boolean;
  /** Augenhöhe-Logik für Wände/Decke (true = alle Wände sichtbar) */
  eyeLevel?: boolean;
  hiddenWalls?: number[];
  ceiling?: 'auto' | 'show' | 'hide';
  /** Schnittebenen: Normale zeigt zur behaltenen Seite, Punkt auf der Ebene */
  clip?: { normal: V3; point: V3 }[];
  open?: { balconyDoor?: boolean; transoms?: boolean };
  /** nur diese Möbeltypen zeigen */
  onlyTypes?: string[];
  hideNames?: string[];
  /** Zeitpunkt der Lichtanimation (s) – z. B. Moment der Startbahn */
  lightTime?: number;
  dof?: { focus?: number; aperture: number; maxblur: number };
  overlay?: 'plan' | 'zones' | 'section';
  /** Papierhintergrund statt Himmel (Pläne, Isometrien) */
  paper?: boolean;
  hideBalcony?: boolean;
  /** Möbelparameter nur für dieses Bild (Name enthält Schlüssel) */
  params?: Record<string, Record<string, unknown>>;
  /** Monitore am Schreibtisch eingeschaltet (Desktop-Inhalt) */
  monitors?: boolean;
  /** Nachbearbeitung: Vignette (0 = aus) */
  vignette?: number;
  size?: [number, number];
}

const NIGHT = { scene: 'cozy' as LightScene };
/** nur die Schreibtischlampe (tagsüber am Arbeitsplatz) */
const DESK = { scene: 'cozy' as LightScene, groups: { fairy: false, led: false, tunnel: false, chandelier: false, lamps: false, desk: true } };

// Wiederkehrende Kameras
export const CAM = {
  /** Raumdiagonale vom Tunnelausgang (Zimmereingang) Richtung Fenster und Balkon */
  diag: { type: 'persp', eye: [0.72, 1.58, 3.42], target: [2.15, 1.58, 0], lens: 17, shift: 0.02, level: true } as PerspCam,
  /** Fensterecke: Wand über dem Technikregal (Morgensonne), Schreibtisch, Kastenfenster */
  window: { type: 'persp', eye: [2.2, 1.5, 2.2], target: [0.6, 1.0, 0.3], lens: 18 } as PerspCam,
  /** Gegenrichtung: vom Balkontür-Eck auf Bett, Kallax-Treppe und Leinwand */
  back: { type: 'persp', eye: [2.62, 1.58, 0.42], target: [0.9, 1.58, 4.6], lens: 16, shift: 0.12, level: true } as PerspCam,
  isoEntry: { type: 'ortho', eye: [1.79 + 11.5, 11.3, 2.6 + 13.2], target: [1.79, 1.15, 2.0], height: 7.0 } as OrthoCam,
  isoBalcony: { type: 'ortho', eye: [1.79 - 11.8, 11.0, 2.6 - 12.6], target: [1.79, 1.2, 2.75], height: 6.6 } as OrthoCam,
  plan: { type: 'ortho', eye: [1.79, 20, 1.85], target: [1.79, 0, 1.85], up: [0, 0, -1], height: 7.75 } as OrthoCam,
};

const PLAN_CLIP = [{ normal: [0, -1, 0] as V3, point: [0, 1.2, 0] as V3 }];

export const SHOTS: Shot[] = [
  // --- A · Raumplanung & Architektur ---
  { id: 'A1', group: 'A', title: 'Grundriss', caption: 'Grundriss, Schnitt auf 1,20 m. Bett, Netz und Kallax-Oberteile oberhalb der Schnittebene gestrichelt.', camera: CAM.plan, mode: 'color', date: [4, 15], hour: 13, light: false, clip: PLAN_CLIP, paper: true, overlay: 'plan', exposure: 1.05 },
  { id: 'A2', group: 'A', title: 'Funktionszonen', caption: 'Sechs Zonen auf 18,1 m²: Arbeiten am Fenster, Wohnen & Kino in der Mitte, Kallax-Treppe als Raumteiler, Schlafen oben, Ankleide und Lichttunnel darunter, Diele mit Netz-Ablage.', camera: CAM.plan, mode: 'white', date: [4, 15], hour: 13, light: false, clip: PLAN_CLIP, paper: true, overlay: 'zones', exposure: 1.0 },
  { id: 'A3', group: 'A', title: 'Isometrie vom Eingang · White Model', caption: 'Blick von der Dielenseite: Fensterwand mit Kastenfenster und Balkontür, davor Arbeits- und Wohnbereich.', camera: CAM.isoEntry, mode: 'white', date: [4, 15], hour: 13, light: false, paper: true, exposure: 1.0 },
  { id: 'A4', group: 'A', title: 'Isometrie vom Eingang · Farbe', caption: 'Dieselbe Kamera im Farbmodus: moosgrüne Vorhänge und FRIHETEN, punkige Kallax-Treppe, Kronleuchter über dem Teppich.', camera: CAM.isoEntry, monitors: true, mode: 'color', date: [4, 15], hour: 13, light: false, paper: true, exposure: 1.05 },
  { id: 'A5', group: 'A', title: 'Isometrie vom Balkon · White Model', caption: 'Von der Fensterseite: Hochbett-Nische, Kallax-Treppe mit sechs Stufen bis 2,68 m, Netz über der Tür.', camera: CAM.isoBalcony, mode: 'white', date: [4, 15], hour: 13, light: false, paper: true, hideBalcony: true, exposure: 1.0 },
  { id: 'A6', group: 'A', title: 'Hochbett & Kallax-Treppe', caption: 'Die Konstruktion freigestellt: Buchen-Hochbett mit Kopfbändern, Kallax-Treppe als Aufstieg, Kopfende-Regal und Netz-Ablage.', camera: { type: 'persp', eye: [-0.9, 2.25, 0.35], target: [1.55, 1.35, 4.1], lens: 24 }, mode: 'white', date: [4, 15], hour: 13, light: false, onlyTypes: ['loftBed', 'kallax', 'contourBoard', 'platform', 'controlTerminal', 'tunnelLights', 'clothesRack'], hiddenWalls: [0, 1, 8], ceiling: 'hide', paper: true, exposure: 1.0 },
  { id: 'A7', group: 'A', title: 'Längsschnitt durch das Hochbett', caption: 'Schnitt auf Höhe der Bettmitte: Lichttunnel mit 1,60 m Durchgang unter der Liegefläche, MULIG-Ankleide, Lichterkette in der Nische, Netz über der Diele.', camera: { type: 'ortho', eye: [1.79, 1.52, -4], target: [1.79, 1.52, 4], height: 3.75 }, mode: 'white', date: [4, 15], hour: 13, light: { scene: 'cozy', groups: { chandelier: false, lamps: false } }, clip: [{ normal: [0, 0, 1], point: [0, 0, 4.12] }], overlay: 'section', paper: true, exposure: 1.05 },
  { id: 'A8', group: 'A', title: 'Raumdiagonale · White Model', caption: 'Augenhöhe am Zimmereingang (Tunnelausgang). Ohne Farbe treten Proportionen, Licht und Schatten in den Vordergrund.', camera: CAM.diag, mode: 'white', date: [4, 15], hour: 15.5, light: false, exterior: true, eyeLevel: true, exposure: 1.1 },

  // --- B · Einrichtung & Atmosphäre ---
  { id: 'B1', group: 'B', title: 'Ankommen', caption: 'Hero-Ansicht vom Zimmereingang: Arbeitsplatz am Kastenfenster, FRIHETEN in Moosgrün, Medienbrett mit Beamer.', camera: CAM.diag, mode: 'color', date: [10, 15], hour: 15.5, light: DESK, monitors: true, exterior: true, eyeLevel: true, exposure: 1.15 },
  { id: 'B2', group: 'B', title: 'Durch den Lichttunnel', caption: 'Der einzige Weg ins Zimmer führt unter dem Hochbett hindurch: Baustellenlampen an der Wandseite, MULIG-Ankleide rechts.', camera: { type: 'persp', eye: [2.95, 1.5, 4.32], target: [0.4, 1.3, 3.7], lens: 18, level: false }, mode: 'color', date: [10, 15], hour: 19.5, light: { scene: 'cozy', groups: { tunnel: true } }, lightTime: 2.0, eyeLevel: true, exposure: 1.1 },
  { id: 'B3', group: 'B', title: 'Aus dem Hochbett', caption: 'Halb sitzend im Bett: Blick über die Bettkante auf Leinwand, Schreibtisch und Kronleuchter.', camera: { type: 'persp', eye: [1.25, 2.66, 4.05], target: [0.55, 1.72, 1.7], lens: 20 }, mode: 'color', date: [10, 15], hour: 20.5, light: NIGHT, params: { 'Vorhang vor Bett': { closed: 0.12 } }, exterior: true, eyeLevel: true, exposure: 1.35 },
  { id: 'B4', group: 'B', title: 'Am Schreibtisch', caption: 'Arbeitsplatz am Kastenfenster: Schreibtischlampe und Monitore an, Technikregal links, gegenüber die Häuserfront der Schnellerstraße.', camera: { type: 'persp', eye: [1.62, 1.32, 1.78], target: [0.7, 1.02, 0.1], lens: 22 }, mode: 'color', date: [10, 15], hour: 10.5, light: DESK, monitors: true, exterior: true, eyeLevel: true, exposure: 1.1 },
  { id: 'B5', group: 'B', title: 'Vom Sofa', caption: 'Sitzplatz im FRIHETEN: 2,30 m Leinwand an der Wand gegenüber, links das Fenster, rechts die Kallax-Treppe.', camera: { type: 'persp', eye: [3.12, 1.02, 2.4], target: [0.0, 1.45, 2.3], lens: 18 }, mode: 'color', date: [10, 15], hour: 14, light: false, exterior: true, eyeLevel: true, exposure: 1.15 },
  { id: 'B6', group: 'B', title: 'Blick zum Balkon', caption: 'Durch die offene Balkontür: überdachter weißer Balkon mit Eckbank und Kästen, gegenüber die Häuserzeile (OSM-Grundrisse, 5 + Dach).', camera: { type: 'persp', eye: [2.15, 1.55, 1.55], target: [2.75, 1.85, -6], lens: 22 }, mode: 'color', date: [6, 21], hour: 11, light: false, exterior: true, eyeLevel: true, open: { balconyDoor: true }, exposure: 1.0 },
  { id: 'B7', group: 'B', title: 'Vom Balkon zurück', caption: 'Von der Brüstung zurück ins Zimmer: Kronleuchter, Sofa und Kallax-Treppe hinter dem Türrahmen.', camera: { type: 'persp', eye: [2.51, 1.5, -1.42], target: [2.35, 1.5, 3.5], lens: 16, level: true, shift: 0.05 }, mode: 'color', date: [6, 21], hour: 11, light: false, exterior: true, eyeLevel: true, open: { balconyDoor: true }, exposure: 1.35 },
  { id: 'B8', group: 'B', title: 'Blaue Stunde', caption: 'Dieselbe Position zur bürgerlichen Dämmerung: innen warmes Licht, außen blauer Himmel und die ersten erleuchteten Fenster.', camera: { type: 'persp', eye: [2.51, 1.5, -1.42], target: [2.35, 1.5, 3.5], lens: 16, level: true, shift: 0.05 }, mode: 'color', date: [10, 15], hour: 18.85, light: NIGHT, exterior: true, eyeLevel: true, open: { balconyDoor: true }, exposure: 1.2 },

  // --- C · Details ---
  { id: 'C1', group: 'C', title: 'Kallax-Treppe', caption: 'Sechs Kallax-Module als Treppe – besprüht, bemalt, übersät mit Stickern.', camera: { type: 'persp', eye: [1.05, 1.0, 1.75], target: [2.35, 1.1, 3.3], lens: 32 }, mode: 'color', date: [10, 15], hour: 14, light: false, eyeLevel: true, exposure: 1.2, dof: { aperture: 0.012, maxblur: 0.006 } },
  { id: 'C2', group: 'C', title: 'Sticker & Griff', caption: 'Ganz oben: der Griff am 2×2 zum Hochziehen, Sticker über Sticker.', camera: { type: 'persp', eye: [2.6, 2.05, 2.55], target: [3.3, 2.3, 3.18], lens: 50 }, mode: 'color', date: [10, 15], hour: 14, light: false, eyeLevel: true, exposure: 1.2, dof: { aperture: 0.02, maxblur: 0.008 } },
  { id: 'C3', group: 'C', title: 'Säule, Balken, Kopfband', caption: 'Der Knoten des Hochbetts: Buchensäule, Längsbalken und Kopfband im 45°-Winkel.', camera: { type: 'persp', eye: [1.0, 1.45, 2.6], target: [0.28, 1.95, 3.62], lens: 35 }, mode: 'color', date: [10, 15], hour: 14, light: false, eyeLevel: true, exposure: 1.2, dof: { aperture: 0.015, maxblur: 0.007 } },
  { id: 'C4', group: 'C', title: 'Lichterkette an der Konstruktion', caption: 'Warmweiße Lichterkette entlang Säulen, Balken und Kopfbänder – statisch, ohne Blinken.', camera: { type: 'persp', eye: [1.0, 1.45, 2.6], target: [0.28, 1.95, 3.62], lens: 35 }, mode: 'color', date: [10, 15], hour: 22, light: { scene: 'cozy', groups: { chandelier: false, lamps: false, tunnel: false } }, eyeLevel: true, exposure: 1.6, dof: { aperture: 0.015, maxblur: 0.007 } },
  { id: 'C5', group: 'C', title: 'In der Bettnische', caption: 'Die Lichterkette läuft an Wand- und Deckenkanten der Nische entlang.', camera: { type: 'persp', eye: [2.05, 2.55, 4.05], target: [0.3, 2.62, 4.9], lens: 20 }, mode: 'color', date: [10, 15], hour: 22.5, light: { scene: 'cozy', groups: { chandelier: false, lamps: false, tunnel: false } }, eyeLevel: true, exposure: 1.2 },
  { id: 'C6', group: 'C', title: 'Steuerterminal', caption: 'Am Kopfende in Griffweite: Terminal für Lichtmodi und Lichttunnel.', camera: { type: 'persp', eye: [0.82, 2.48, 3.72], target: [0.02, 2.55, 4.05], lens: 35 }, mode: 'color', date: [10, 15], hour: 21.5, light: NIGHT, params: { 'Vorhang vor Bett': { closed: 0.12 } }, eyeLevel: true, exposure: 1.2, dof: { aperture: 0.02, maxblur: 0.008 } },
  { id: 'C7', group: 'C', title: 'Netz-Ablage', caption: 'Über der Diele: das Netz – rahmenlos zwischen Kallax, Wand und Bettrahmen gespannt, nur für Kissen.', camera: { type: 'persp', eye: [3.25, 1.35, 4.25], target: [2.95, 2.35, 4.45], lens: 20 }, mode: 'color', date: [10, 15], hour: 14, light: false, eyeLevel: true, exposure: 1.25 },
  { id: 'C8', group: 'C', title: 'Regal mit Puppenköpfen', caption: 'Das Regal am schmalen Bettende: fünf Böden bis an die Wand, bewacht von Puppenköpfen.', camera: { type: 'persp', eye: [1.0, 1.35, 3.05], target: [0.12, 1.3, 4.05], lens: 30 }, mode: 'color', date: [10, 15], hour: 14, light: false, eyeLevel: true, exposure: 1.25, dof: { aperture: 0.012, maxblur: 0.006 } },
  { id: 'C9', group: 'C', title: 'Kronleuchter', caption: 'Fünf Arme in dezentem Gold, viel Glas, Kerzen – und ganz unten paarweise gepresste Sternburg-Kronkorken.', camera: { type: 'persp', eye: [1.15, 1.3, 1.85], target: [1.79, 2.68, 2.64], lens: 35 }, mode: 'color', date: [10, 15], hour: 21.5, light: { scene: 'cozy' }, eyeLevel: true, exposure: 1.15, dof: { aperture: 0.01, maxblur: 0.006 } },
  { id: 'C10', group: 'C', title: 'Sternburg-Kronkorken', caption: 'Zwei Kronkorken, zusammengepresst – die untersten Anhänger des Kronleuchters.', camera: { type: 'persp', eye: [1.5, 2.28, 2.2], target: [1.74, 2.5, 2.62], lens: 85 }, mode: 'color', date: [10, 15], hour: 21.5, light: { scene: 'cozy' }, eyeLevel: true, exposure: 1.2, dof: { aperture: 0.03, maxblur: 0.01 } },
  { id: 'C11', group: 'C', title: 'Startbahn', caption: 'Die Baustellenlampen unter dem Bett im Startbahn-Modus: das Licht läuft von der Diele zum Zimmer.', camera: { type: 'persp', eye: [0.7, 1.28, 3.55], target: [2.6, 1.62, 4.75], lens: 22 }, mode: 'color', date: [10, 15], hour: 22, light: { scene: 'cozy', groups: { chandelier: false, lamps: false } }, lightTime: 1.15, eyeLevel: true, exposure: 1.2 },
  { id: 'C12', group: 'C', title: 'Balkon am Abend', caption: 'Überdachter Balkon mit Eckbank, Kästen und Lichterkette entlang Geländer und Dachkante.', camera: { type: 'persp', eye: [3.35, 1.45, -0.7], target: [0.3, 0.75, -1.25], lens: 18 }, mode: 'color', date: [6, 21], hour: 22.15, light: { scene: 'cozy' }, exterior: true, eyeLevel: true, open: { balconyDoor: true }, exposure: 1.2 },

  // --- D · Lichtstudien (gleiche Kamera) ---
  { id: 'D1', group: 'D', title: '21. Juni · 06:30', caption: 'Sommermorgen: die einzige Zeit, in der die Sonne direkt ins Zimmer fällt – Sonnenflecken in Fensterform an der Wand über dem Technikregal.', camera: CAM.window, monitors: true, mode: 'color', date: [6, 21], hour: 6.5, light: false, exterior: true, eyeLevel: true, exposure: 1.1 },
  { id: 'D2', group: 'D', title: '21. Juni · 13:00', caption: 'Mittag, gleiche Kamera wie D3–D5: Sonne hinter dem Haus, weiches Himmelslicht von NNO.', camera: CAM.diag, monitors: true, mode: 'color', date: [6, 21], hour: 13, light: false, exterior: true, eyeLevel: true, exposure: 1.1 },
  { id: 'D3', group: 'D', title: '21. Juni · 21:50', caption: 'Dämmerung: der Himmel wird blau, Lichterketten und Kronleuchter übernehmen.', camera: CAM.diag, monitors: true, mode: 'color', date: [6, 21], hour: 21.85, light: NIGHT, exterior: true, eyeLevel: true, exposure: 1.15 },
  { id: 'D4', group: 'D', title: 'Nacht · Gemütlich', caption: 'Warme Nachtbeleuchtung: Lichterketten, Kronleuchter, Baustellenlampen statisch.', camera: CAM.diag, mode: 'color', date: [6, 21], hour: 23.5, light: NIGHT, exterior: true, eyeLevel: true, exposure: 1.15 },
  { id: 'D5', group: 'D', title: 'Nacht · Nachtlicht', caption: 'Nachtmodus: nur ein Hauch Orientierungslicht.', camera: CAM.diag, mode: 'color', date: [6, 21], hour: 1.5, light: { scene: 'night' }, exterior: true, eyeLevel: true, exposure: 1.3 },
  { id: 'D6', group: 'D', title: 'Lichtmodus · Standard', caption: 'Standard: Deckenlicht und alle Leuchten.', camera: CAM.back, mode: 'color', date: [10, 15], hour: 22, light: { scene: 'standard' }, eyeLevel: true, exposure: 1.0 },
  { id: 'D7', group: 'D', title: 'Lichtmodus · Party', caption: 'Party: farbige LED-Akzente und Lauflicht.', camera: CAM.back, mode: 'color', date: [10, 15], hour: 22, light: { scene: 'party' }, lightTime: 3.3, eyeLevel: true, exposure: 1.15 },
  { id: 'D8', group: 'D', title: 'Lichtmodus · Gemütlich', caption: 'Gemütlich: nur warme Quellen, kein Deckenlicht.', camera: CAM.back, mode: 'color', date: [10, 15], hour: 22, light: { scene: 'cozy' }, eyeLevel: true, exposure: 1.15 },
  { id: 'D9', group: 'D', title: 'Kino', caption: 'Kinomodus: Kronleuchter aus, alle anderen Leuchten gedimmt, die Leinwand zeigt ein Standbild „Spree bei Nacht“.', camera: { type: 'persp', eye: [3.12, 1.02, 2.4], target: [0.0, 1.45, 2.3], lens: 18 }, mode: 'color', date: [10, 15], hour: 22, light: false, cinema: true, eyeLevel: true, exposure: 1.0 },
  { id: 'D10', group: 'D', title: 'White Model · Morgensonne', caption: '21. Juni, 06:30 – die Sonnenflecken über dem Technikregal, ohne Farbe.', camera: CAM.window, mode: 'white', date: [6, 21], hour: 6.5, light: false, exterior: true, eyeLevel: true, exposure: 1.05 },
  { id: 'D11', group: 'D', title: 'White Model · Mittag', caption: '21. Juni, 13:00 – diffuses Himmelslicht auf Bett, Treppe und Medienbrett.', camera: CAM.back, mode: 'white', date: [6, 21], hour: 13, light: false, exterior: true, eyeLevel: true, exposure: 1.05 },
  { id: 'D12', group: 'D', title: 'White Model · Nacht', caption: 'Nacht – die Lichtquellen leuchten auch im weißen Modell.', camera: CAM.back, mode: 'white', date: [6, 21], hour: 23.5, light: NIGHT, exterior: true, eyeLevel: true, exposure: 1.15 },
  { id: 'D13', group: 'D', title: 'Sommer · Winter', caption: '21. Juni 06:30 gegen 21. Dezember 12:00: im Winter erreicht die Sonne die NNO-Fassade nie.', camera: CAM.window, monitors: true, mode: 'color', date: [12, 21], hour: 12, light: false, exterior: true, eyeLevel: true, exposure: 1.15 },
  { id: 'D13s', group: 'D', title: 'Sommer · Winter (Sommer)', caption: 'Gegenstück zu D13: 21. Juni 06:30.', camera: CAM.window, monitors: true, mode: 'color', date: [6, 21], hour: 6.5, light: false, exterior: true, eyeLevel: true, exposure: 1.15 },
];
