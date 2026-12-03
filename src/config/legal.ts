/**
 * Pflichtangaben für Impressum und Datenschutzerklärung der Webversion.
 * Diese Angaben sind öffentlich (Website und Repository).
 * `npm run check:legal` bricht ab, solange ein Feld leer ist; der Pages-Workflow führt das vor dem Deploy aus.
 */
export const LEGAL = {
  /** Vor- und Nachname */
  name: 'Erasmus Schmidt',
  /** Straße und Hausnummer */
  street: 'Schnellerstraße 62',
  /** Postleitzahl und Ort */
  city: '12439 Berlin',
  /** E-Mail-Adresse für Kontakt und Datenschutzanfragen */
  email: 'info@erasmus-schmidt.de',
  /** Stand der Texte */
  updated: 'Dezember 2026',
};

export function missingLegalFields(): string[] {
  return (['name', 'street', 'city', 'email'] as const).filter((key) => !LEGAL[key].trim());
}
