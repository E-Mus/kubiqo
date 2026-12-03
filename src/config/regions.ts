import type { DstRule } from '../render/sun';

/**
 * Ungefähre Orte für den Sonnenstand. Die Auswahl ist freiwillig: Ohne Angabe rechnet der
 * Planer mit Mitteleuropa. Alle Werte bleiben im Browser.
 */
export interface Region { id: string; label: string; lat: number; lon: number; utcOffset: number; dst: DstRule }

export const DEFAULT_REGION = 'central';
export const CUSTOM_REGION = 'custom';

export const REGIONS: Region[] = [
  { id: 'central', label: 'Mitteleuropa (ungefähr)', lat: 50, lon: 10, utcOffset: 1, dst: 'eu' },
  { id: 'de-north', label: 'Norddeutschland', lat: 53.5, lon: 10, utcOffset: 1, dst: 'eu' },
  { id: 'de-east', label: 'Ostdeutschland', lat: 52, lon: 13, utcOffset: 1, dst: 'eu' },
  { id: 'de-west', label: 'Westdeutschland', lat: 51, lon: 7, utcOffset: 1, dst: 'eu' },
  { id: 'de-south', label: 'Süddeutschland', lat: 48.5, lon: 10.5, utcOffset: 1, dst: 'eu' },
  { id: 'at', label: 'Österreich', lat: 47.5, lon: 14, utcOffset: 1, dst: 'eu' },
  { id: 'ch', label: 'Schweiz', lat: 47, lon: 8, utcOffset: 1, dst: 'eu' },
  { id: 'benelux', label: 'Benelux', lat: 51, lon: 5, utcOffset: 1, dst: 'eu' },
  { id: 'fr', label: 'Frankreich', lat: 47, lon: 2.5, utcOffset: 1, dst: 'eu' },
  { id: 'uk', label: 'Großbritannien & Irland', lat: 52.5, lon: -2, utcOffset: 0, dst: 'eu' },
  { id: 'iberia', label: 'Spanien', lat: 40, lon: -3.5, utcOffset: 1, dst: 'eu' },
  { id: 'pt', label: 'Portugal', lat: 39.5, lon: -8.5, utcOffset: 0, dst: 'eu' },
  { id: 'it', label: 'Italien', lat: 42.5, lon: 12.5, utcOffset: 1, dst: 'eu' },
  { id: 'nordic', label: 'Skandinavien', lat: 60, lon: 15, utcOffset: 1, dst: 'eu' },
  { id: 'fi', label: 'Finnland & Baltikum', lat: 59.5, lon: 25, utcOffset: 2, dst: 'eu' },
  { id: 'pl', label: 'Polen & Tschechien', lat: 51, lon: 18, utcOffset: 1, dst: 'eu' },
  { id: 'gr', label: 'Griechenland & Rumänien', lat: 41, lon: 24, utcOffset: 2, dst: 'eu' },
  { id: 'tr', label: 'Türkei', lat: 39.5, lon: 32, utcOffset: 3, dst: 'none' },
  { id: 'us-east', label: 'USA Ostküste', lat: 40.5, lon: -75, utcOffset: -5, dst: 'us' },
  { id: 'us-west', label: 'USA Westküste', lat: 37, lon: -121, utcOffset: -8, dst: 'us' },
  { id: 'jp', label: 'Japan', lat: 35.5, lon: 138, utcOffset: 9, dst: 'none' },
  { id: 'au-east', label: 'Australien Ostküste', lat: -33.5, lon: 151, utcOffset: 10, dst: 'south' },
];

export function regionById(id: string | undefined) {
  return REGIONS.find((r) => r.id === id);
}

export const DST_OPTIONS: { value: DstRule; label: string }[] = [
  { value: 'eu', label: 'Europa (Ende März bis Ende Oktober)' },
  { value: 'us', label: 'Nordamerika (März bis November)' },
  { value: 'south', label: 'Südhalbkugel (Oktober bis April)' },
  { value: 'none', label: 'Keine Sommerzeit' },
];

export const UTC_OFFSETS: number[] = [-10, -9, -8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 3.5, 4, 4.5, 5, 5.5, 5.75, 6, 6.5, 7, 8, 9, 9.5, 10, 11, 12, 13];

export const COMPASS = [
  { deg: 0, label: 'Norden' }, { deg: 45, label: 'Nordosten' }, { deg: 90, label: 'Osten' }, { deg: 135, label: 'Südosten' },
  { deg: 180, label: 'Süden' }, { deg: 225, label: 'Südwesten' }, { deg: 270, label: 'Westen' }, { deg: 315, label: 'Nordwesten' },
];
