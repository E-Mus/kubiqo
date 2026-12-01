const RAD = Math.PI / 180;

/** Letzter Sonntag eines Monats (UTC-Tag des Jahres, 1-basiert) */
function lastSunday(year: number, month: number) {
  const d = new Date(Date.UTC(year, month + 1, 0));
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return Math.round((d.getTime() - Date.UTC(year, 0, 1)) / 86400000) + 1;
}

/** Mitteleuropäische Sommerzeit aktiv? (letzter So im März 2:00 MEZ bis letzter So im Oktober 3:00 MESZ) */
export function isDST(dayOfYear: number, hourLocal: number, year = 2026) {
  const a = lastSunday(year, 2), b = lastSunday(year, 9);
  if (dayOfYear > a && dayOfYear < b) return true;
  if (dayOfYear === a) return hourLocal >= 2;
  if (dayOfYear === b) return hourLocal < 3;
  return false;
}

/**
 * Sonnenstand nach NOAA (Genauigkeit ~0,1°), für Ort, Datum und Ortszeit (MEZ/MESZ).
 * Azimut 0° = Nord, im Uhrzeigersinn; Höhe in Grad inkl. Refraktion.
 */
export function sunPositionAt(dayOfYear: number, hourLocal: number, latDeg: number, lonDeg = 13.4, year = 2026) {
  const tz = isDST(dayOfYear, hourLocal, year) ? 2 : 1;
  const utc = hourLocal - tz;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const g = ((2 * Math.PI) / (leap ? 366 : 365)) * (dayOfYear - 1 + (utc - 12) / 24);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const tst = utc * 60 + eqt + 4 * lonDeg;
  const ha = (tst / 4 - 180) * RAD;
  const lat = latDeg * RAD;
  const cosZ = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
  const zen = Math.acos(Math.max(-1, Math.min(1, cosZ)));
  let alt = 90 - zen / RAD;
  // Refraktion (Bennett)
  if (alt > -1) alt += 1.02 / Math.tan((alt + 10.3 / (alt + 5.11)) * RAD) / 60;
  const az = (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) / RAD + 180 + 360) % 360;
  // Auf- und Untergang (Ortszeit), Dämmerungsgrenzen
  const hourAngle = (z: number) => {
    const c = Math.cos(z * RAD) / (Math.cos(lat) * Math.cos(decl)) - Math.tan(lat) * Math.tan(decl);
    return c < -1 || c > 1 ? null : Math.acos(c) / RAD;
  };
  const events = (z: number) => {
    const h = hourAngle(z);
    if (h === null) return null;
    const noon = (720 - 4 * lonDeg - eqt) / 60 + tz;
    return { rise: noon - h / 15, set: noon + h / 15, noon };
  };
  return { azimuth: az, altitude: alt, tz, sun: events(90.833), civil: events(96), declination: decl / RAD };
}

/** Kompatibel zur alten Signatur */
export function sunPosition(dayOfYear: number, hour: number, latitudeDeg: number, lonDeg = 13.4) {
  const r = sunPositionAt(dayOfYear, hour, latitudeDeg, lonDeg);
  return { azimuth: r.azimuth, altitude: r.altitude };
}

export function fmtHour(h: number) {
  const t = ((h % 24) + 24) % 24;
  const hh = Math.floor(t), mm = Math.round((t - hh) * 60);
  return `${String(mm === 60 ? hh + 1 : hh).padStart(2, '0')}:${String(mm === 60 ? 0 : mm).padStart(2, '0')}`;
}

export function dayToISO(day: number, year = 2026) {
  const d = new Date(Date.UTC(year, 0, day));
  return d.toISOString().slice(0, 10);
}

export function isoToDay(iso: string, year = 2026) {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round((Date.UTC(y || year, (m || 1) - 1, d || 1) - Date.UTC(y || year, 0, 1)) / 86400000) + 1;
}

/**
 * Wandelt einen Kompass-Azimut in eine Welt-Richtung um.
 * Die Außennormale der Balkonwand (−z) zeigt nach `balconyAzimuth`.
 */
export function compassToWorld(azimuthDeg: number, balconyAzimuth: number): [number, number] {
  const a = ((azimuthDeg - balconyAzimuth) * Math.PI) / 180;
  return [Math.sin(a), -Math.cos(a)];
}

export function dayLabel(day: number) {
  const d = new Date(2026, 0, 1);
  d.setDate(day);
  return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
}
