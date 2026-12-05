/**
 * Showcase-Bildserie für einen fiktiven Raum.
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

const date: [number, number] = [6, 21];
const target: V3 = [2.4, 1.1, 2.8];

export const SHOTS: Shot[] = [
  { id: 'A1', group: 'A', title: 'Struktur', caption: 'Der Grundriss mit den modellierten Öffnungen.',
    camera: { type: 'ortho', eye: [2.4, 14, 2.8], target, up: [0, 0, -1], height: 7 }, mode: 'white',
    date, hour: 12, light: false, paper: true, ceiling: 'hide', overlay: 'plan' },
  { id: 'B1', group: 'B', title: 'Raumübersicht', caption: 'Möblierte Axonometrie in Materialfarben.',
    camera: { type: 'ortho', eye: [9, 8, 10], target, height: 7 }, mode: 'color',
    date, hour: 12, light: false, ceiling: 'hide' },
];
