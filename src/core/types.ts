/**
 * Gemeinsame Datentypen.
 * Einheit intern: Meter. Grundriss-Koordinaten (x, z) entsprechen der Skizze:
 * Ursprung oben links an der Balkonseite, x nach rechts, z (= Skizzen-y) nach unten.
 */

export type V2 = [number, number];
export type V3 = [number, number, number];

export type ParamValue = number | string | boolean;
export type Params = Record<string, ParamValue>;

export type FurnitureType =
  | 'bed'
  | 'table'
  | 'writingDesk'
  | 'diningChair'
  | 'cabinet'
  | 'kitchenUnit'
  | 'kitchenBaseCabinet'
  | 'kitchenWallCabinet'
  | 'kitchenSink'
  | 'stove'
  | 'refrigerator'
  | 'toilet'
  | 'vanity'
  | 'shower'
  | 'bathtub'
  | 'ceilingLight'
  | 'nightstand'
  | 'childBed'
  | 'childDesk'
  | 'toyShelf'
  | 'loftBed'
  | 'clothesRack'
  | 'pipeRail'
  | 'fairyString'
  | 'controlTerminal'
  | 'tunnelLights'
  | 'chandelier'
  | 'deskLamp'
  | 'hammock'
  | 'sofaElement'
  | 'balconyDecor'
  | 'mirror'
  | 'wallShelf'
  | 'turntable'
  | 'mediaShelf'
  | 'contourBoard'
  | 'heavyShelf'
  | 'desk'
  | 'officeChair'
  | 'kallax'
  | 'couch'
  | 'armchair'
  | 'coffeeTable'
  | 'sideboard'
  | 'wardrobe'
  | 'bookshelf'
  | 'projector'
  | 'screen'
  | 'rug'
  | 'floorLamp'
  | 'plant'
  | 'chest'
  | 'crateShelf'
  | 'windowCurtain'
  | 'trafficCone'
  | 'cableDrum'
  | 'pallet'
  | 'beerCrate'
  | 'scaffoldShelf'
  | 'barrel'
  | 'roadSign'
  | 'workLight'
  | 'streetBarrier'
  | 'warningLight'
  | 'ledStrip'
  | 'platform';

export interface ItemMetadata {
  price?: number;
  url?: string;
  note?: string;
}

export interface ItemState {
  id: string;
  type: FurnitureType;
  name: string;
  /** Mittelpunkt der Grundfläche (m) */
  x: number;
  z: number;
  /** Unterkante über Boden (m) */
  y: number;
  /** Drehung um die Hochachse (rad). 0 = Vorderseite zeigt nach +z (zur Eingangsseite). */
  rot: number;
  params: Params;
  visible: boolean;
  locked: boolean;
  meta?: ItemMetadata;
  /** Möbel mit derselben Gruppenkennung werden gemeinsam ausgewählt und verschoben. */
  groupId?: string;
}

export interface PlanState {
  version: 1;
  name: string;
  description?: string;
  /** Kennung des Ursprungs (Preset-ID oder gespeicherte Variante) */
  origin?: string;
  items: ItemState[];
}

export type ViewMode = 'perspective' | 'top' | 'iso' | 'walk' | 'desk' | 'couch' | 'bed';
export type ToolMode = 'select' | 'move' | 'rotate' | 'measure';
export type WallVisibility = 'auto' | 'solid' | 'ghost';

export interface Settings {
  gridVisible: boolean;
  gridSnap: boolean;
  gridSize: number; // m
  wallSnap: boolean;
  wallSnapDistance: number; // m
  showCollisions: boolean;
  showDimensions: boolean;
  showSwingZones: boolean;
  showBeam: boolean;
  showSightlines: boolean;
  showHeatmap: boolean;
  showPaths: boolean;
  cinema: boolean;
  wallMode: WallVisibility;
  hiddenWalls: number[];
  ceiling: 'auto' | 'show' | 'hide';
  sectionEnabled: boolean;
  sectionHeight: number; // m
  // Licht
  /** Ortszeit (MEZ/MESZ, automatisch) in Stunden */
  hour: number;
  dayOfYear: number;
  year: number;
  artificialLight: boolean;
  /** Kunstlicht je Gruppe, unabhängig von der Tageszeit */
  lightGroups: { fairy: boolean; led: boolean; tunnel: boolean; chandelier: boolean; lamps: boolean; desk: boolean };
  /** Zeitraffer: Sekunden für 24 Stunden, Schleife */
  timelapseSeconds: number;
  timelapseLoop: boolean;
  lightScene: 'standard' | 'cozy' | 'cinema' | 'party' | 'work' | 'night';
  ambientOcclusion: boolean;
  shadows: boolean;
  exposure: number;
  /** Darstellung: farbig oder weißes Architekturmodell */
  visualMode: 'color' | 'white';
  // Öffnungen (0 = zu, 1 = offen)
  openWindowInner: boolean;
  openWindowOuter: boolean;
  openBalconyDoor: boolean;
  openTransoms: boolean;
  openEntryDoor: boolean;
  // Ergonomie
  userHeight: number; // m
  rightHanded: boolean;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
}

export type Severity = 'error' | 'warn' | 'info' | 'ok';

export interface Warning {
  severity: Severity;
  category: string;
  message: string;
  itemIds?: string[];
}
