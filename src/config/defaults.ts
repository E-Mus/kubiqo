import type { Settings } from '../core/types';

export const DEFAULT_SETTINGS: Settings = {
  gridVisible: false,
  gridSnap: true,
  gridSize: 0.01,
  wallSnap: true,
  wallSnapDistance: 0.08,
  showCollisions: true,
  showDimensions: true,
  showSwingZones: true,
  showBeam: true,
  showSightlines: false,
  showHeatmap: false,
  showPaths: false,
  cinema: false,
  wallMode: 'auto',
  hiddenWalls: [],
  ceiling: 'auto',
  sectionEnabled: false,
  sectionHeight: 1.6,
  hour: 14,
  dayOfYear: 105,
  year: 2026,
  artificialLight: false,
  lightGroups: { fairy: true, led: true, tunnel: true, chandelier: true, lamps: true, desk: true },
  timelapseSeconds: 60,
  timelapseLoop: true,
  lightScene: 'standard',
  ambientOcclusion: true,
  shadows: true,
  exposure: 1.0,
  visualMode: 'color',
  openWindowInner: false,
  openWindowOuter: false,
  openBalconyDoor: false,
  openTransoms: false,
  openEntryDoor: false,
  userHeight: 1.8,
  rightHanded: true,
  leftCollapsed: false,
  rightCollapsed: false,
};

/** Ergonomie-Richtwerte (Anteile der Körpergröße), vereinfachte Faustformeln */
export const ERGO = {
  sitDeskFactor: 0.405, // Sitz-Tischhöhe ≈ 0,405 × Körpergröße (180 cm → 73 cm)
  standDeskFactor: 0.6, // Steh-Tischhöhe ≈ 0,6 × Körpergröße (180 cm → 108 cm)
  sitEyeFactor: 0.68, // Augenhöhe sitzend über Boden
  standEyeFactor: 0.935, // Augenhöhe stehend
  standingThreshold: 0.95, // ab dieser Tischhöhe gilt „Stehen“
  minChairDepth: 0.8, // Bewegungsfläche hinter der Tischkante
};

export const PASSAGE = {
  comfortable: 0.8,
  tight: 0.6,
  minimal: 0.45,
};
