/**
 * Deko-Bestückung für Regalbretter: Vasen, Pflanzen, Mini-Leitkegel, Kerzen,
 * Flaschen, Bilderrahmen, eine kleine Warnleuchte … locker verteilt, damit man
 * die Objekte z. B. durch den Eingangstunnel unter dem Hochbett sieht.
 */
import type { PartBuilder } from '../builder';

type Put = (a: number, c: number, y0: number, y1: number, d: number, mat: string, o?: { radius?: number }) => void;

/**
 * Eine Reihe Deko auf einem Brett.
 * along: Richtung des Bretts (x oder z), u0…u1 Länge, wc Mitte quer, d Tiefe, y Oberkante Brett, maxH lichte Höhe.
 */
export function decoRow(b: PartBuilder, along: 'x' | 'z', u0: number, u1: number, wc: number, d: number, y: number, maxH: number, R: () => number) {
  if (!b.three) return;
  const box: Put = (a, c, y0, y1, dd, mat, o = {}) => {
    if (along === 'x') b.box([a, y0, wc - dd / 2], [c, y1, wc + dd / 2], mat, { collide: false, radius: o.radius ?? 0 });
    else b.box([wc - dd / 2, y0, a], [wc + dd / 2, y1, c], mat, { collide: false, radius: o.radius ?? 0 });
  };
  const cyl = (u: number, r: number, h: number, mat: string, rTop?: number, y0 = y) => {
    const c: [number, number, number] = along === 'x' ? [u, y0 + h / 2, wc] : [wc, y0 + h / 2, u];
    b.cylinder(c, r, h, mat, { collide: false, rTop, seg: 20 });
  };
  const H = Math.max(0.08, maxH - 0.03);
  let u = u0 + 0.06 + R() * 0.08;
  while (u < u1 - 0.08) {
    const r = R();
    const gap = 0.1 + R() * 0.16;
    if (r < 0.16) {
      // Vase
      const h = Math.min(H, 0.16 + R() * 0.14), rad = 0.04 + R() * 0.03;
      cyl(u + rad, rad, h * 0.75, R() < 0.5 ? 'ceramic' : 'sageLacquer', rad * 0.7);
      cyl(u + rad, rad * 0.55, h * 0.25, R() < 0.5 ? 'ceramic' : 'sageLacquer', rad * 0.75, y + h * 0.75);
      u += rad * 2 + gap;
    } else if (r < 0.32) {
      // Topfpflanze
      const rad = 0.05 + R() * 0.03, ph = Math.min(H - 0.08, 0.12 + R() * 0.16);
      cyl(u + rad, rad, 0.09, 'concreteBlock', rad * 1.15);
      cyl(u + rad, rad * 1.6, Math.max(0.05, ph), R() < 0.5 ? 'leaf' : 'leafDark', rad * 0.3, y + 0.09);
      u += rad * 2 + gap;
    } else if (r < 0.44) {
      // Mini-Leitkegel
      const h = Math.min(H, 0.18 + R() * 0.08);
      box(u, u + 0.12, y, y + 0.012, 0.12, 'rubberBlack');
      cyl(u + 0.06, 0.05, h, 'coneOrange', 0.008, y + 0.012);
      cyl(u + 0.06, 0.036, h * 0.12, 'reflectWhite', 0.03, y + 0.012 + h * 0.45);
      u += 0.12 + gap;
    } else if (r < 0.54) {
      // Kerzen im Glas
      for (let k = 0; k < 1 + Math.floor(R() * 3); k++) {
        const h = 0.06 + R() * 0.08;
        cyl(u + 0.03, 0.03, h, 'ceramic');
        u += 0.07;
      }
      u += gap;
    } else if (r < 0.64) {
      // Flaschen
      for (let k = 0; k < 1 + Math.floor(R() * 3); k++) {
        const h = Math.min(H, 0.22 + R() * 0.08);
        cyl(u + 0.035, 0.035, h * 0.7, 'bottleBrown');
        cyl(u + 0.035, 0.013, h * 0.3, 'bottleBrown', 0.012, y + h * 0.7);
        u += 0.08;
      }
      u += gap;
    } else if (r < 0.74) {
      // Bilderrahmen schräg an der Rückseite
      const w = 0.16 + R() * 0.12, h = Math.min(H, 0.2 + R() * 0.1);
      box(u, u + w, y, y + h, 0.02, R() < 0.5 ? 'blackMetal' : 'oak');
      box(u + 0.02, u + w - 0.02, y + 0.02, y + h - 0.02, 0.022, R() < 0.5 ? 'linen_sand' : 'fabric_rust');
      u += w + gap;
    } else if (r < 0.82) {
      // kleine Baustellen-Warnleuchte
      box(u, u + 0.1, y, y + 0.06, 0.1, 'rubberBlack', { radius: 0.01 });
      cyl(u + 0.05, 0.045, Math.min(H - 0.06, 0.09), 'beaconAmber', 0.04, y + 0.06);
      u += 0.1 + gap;
    } else if (r < 0.9) {
      // Bücherstapel liegend mit Deko obendrauf
      let yy = y;
      for (let k = 0; k < 2 + Math.floor(R() * 3) && yy - y < H - 0.1; k++) {
        const th = 0.025 + R() * 0.025;
        box(u, u + 0.2 + R() * 0.04, yy, yy + th, 0.15, `book_${'abcde'[Math.floor(R() * 5)]}`);
        yy += th;
      }
      if (yy - y < H - 0.1) cyl(u + 0.1, 0.035, 0.07, 'brass', 0.02, yy);
      u += 0.24 + gap;
    } else {
      // Stein / Ziegelstück
      box(u, u + 0.11, y, y + 0.065, Math.min(d - 0.02, 0.11), R() < 0.5 ? 'brickRed' : 'concreteBlock', { radius: 0.005 });
      u += 0.11 + gap;
    }
  }
}
