/**
 * Beispielprojekte für die Webversion: das WG-Zimmer mit den ausgewählten Einrichtungskonzepten
 * und Zimmer Olli. Beide erscheinen beim ersten Start und lassen sich jederzeit erneut hinzufügen.
 * Varianten sind gespeicherte Varianten, also umbenenn-, überschreib- und löschbar.
 */
import { DEFAULT_SETTINGS } from '../config/defaults';
import { DEFAULT_ROOM } from '../config/room';
import type { ProjectRecord } from '../core/projects';
import { mergeRoom, type SavedVariant } from '../core/store';
import { getPreset } from '../layouts/presets';
import { buildOlliExport } from './olli';

export interface ExampleProject {
  id: string;
  name: string;
  description: string;
  build(): Omit<ProjectRecord, 'id'>;
}

/** Einrichtungskonzepte des WG-Zimmers, die als Varianten im Beispiel bleiben: [Konzept, Name] */
const WG_VARIANTS: [string, string][] = [
  ['V', 'Begehbarer Kleiderschrank'],
  ['U1', 'Studio'],
  ['Q', 'Tunnel'],
  ['B', 'Am Fenster'],
];

function wgExample(): Omit<ProjectRecord, 'id'> {
  const savedAt = '2026-12-03T12:00:00.000Z';
  const variants: SavedVariant[] = WG_VARIANTS.map(([preset, name]) => {
    const p = getPreset(preset);
    if (!p) throw new Error(`Einrichtungskonzept ${preset} fehlt`);
    const id = `wg-${preset}`;
    return { id, name, savedAt, plan: { ...p.build(), name, origin: id } };
  });
  return {
    name: 'Beispiel: WG-Zimmer',
    room: mergeRoom(structuredClone(DEFAULT_ROOM)),
    plan: structuredClone(variants[0].plan),
    settings: structuredClone(DEFAULT_SETTINGS),
    variants,
  };
}

function olliExample(): Omit<ProjectRecord, 'id'> {
  const file = buildOlliExport('2026-12-03T12:00:00.000Z');
  return {
    name: 'Beispiel: Zimmer Olli',
    room: file.room, plan: file.plan, settings: file.settings!, variants: file.variants ?? [],
  };
}

export const EXAMPLE_PROJECTS: ExampleProject[] = [
  {
    id: 'wg',
    name: 'Beispiel: WG-Zimmer',
    description: 'Altbauzimmer mit Balkon und Hochbett. Varianten: Begehbarer Kleiderschrank, Studio, Tunnel, Am Fenster.',
    build: wgExample,
  },
  {
    id: 'olli',
    name: 'Beispiel: Zimmer Olli',
    description: 'Zimmer mit schräger Ecke, Hochbett und zwei Couches. Vier Varianten, zwei davon mit Schreibtisch unter dem Bett.',
    build: olliExample,
  },
];
