import type { PartBuilder } from '../builder';

/**
 * Kunststoff-Absperrschrankengitter (weiß, rot-weiße Reflexbänder oben und unten,
 * senkrechte Lamellen, Stahlstifte an den Füßen) – nach Foto des Bewohners.
 * Lokales System: x = Länge [-L/2, L/2], y = Höhe [-H/2, H/2] (inkl. Stifte), z = Dicke.
 */
export function barrierPanel(b: PartBuilder, L: number, H: number, tag = 'Absperrgitter') {
  const pin = Math.min(0.1, H * 0.1);
  const y0 = -H / 2 + pin, Hb = H - pin;
  const Y = (f: number) => y0 + Hb * f;
  const hl = L / 2;
  const t = 0.05; // Dicke
  const white = 'barrierWhite', band = 'barrierBand';
  b.collider([-hl, -H / 2, -t / 2 - 0.01], [hl, H / 2, t / 2 + 0.01], tag);
  const box = (x0: number, x1: number, ya: number, yb: number, mat: string, d = t) => b.box([x0, ya, -d / 2], [x1, yb, d / 2], mat, { collide: false, grain: 'x' });
  // Rahmen
  box(-hl + 0.03, hl - 0.03, Y(0), Y(0.035), white);
  box(-hl + 0.03, hl - 0.03, Y(0.035), Y(0.16), band, t * 0.9);
  box(-hl + 0.03, hl - 0.03, Y(0.16), Y(0.2), white);
  box(-hl + 0.03, hl - 0.03, Y(0.59), Y(0.63), white);
  box(-hl + 0.03, hl - 0.03, Y(0.63), Y(0.93), band, t * 1.1);
  box(-hl + 0.06, hl - 0.06, Y(0.93), Y(1.0), white, t * 0.7);
  // Lochleiste oben
  if (b.three) for (let x = -hl + 0.2; x < hl - 0.15; x += 0.16) b.cylinder([x, Y(0.965), 0], 0.012, t * 0.75, 'shadowGap', { axis: 'z', collide: false, seg: 12 });
  // Seitenrohre mit Kappen und Stahlstiften
  for (const sx of [-1, 1]) {
    const x = sx * (hl - 0.022);
    b.cylinder([x, Y(0.5), 0], 0.022, Hb, white, { collide: false, seg: 16 });
    b.cylinder([x, Y(1) + 0.012, 0], 0.017, 0.025, white, { collide: false, seg: 16 });
    b.cylinder([x, -H / 2 + pin / 2, 0], 0.012, pin, 'galvanized', { collide: false, seg: 12 });
  }
  // senkrechte Lamellen + H-Verbinder in der Mitte
  const ya = Y(0.2), yb = Y(0.59);
  const sw = 0.075, gap = 0.055;
  for (let x = -hl + 0.06; x + sw < hl - 0.05; x += sw + gap) {
    if (Math.abs(x + sw / 2) < 0.1) continue;
    box(x, x + sw, ya, yb, white, t * 0.55);
  }
  box(-0.075, -0.045, ya, yb, white, t * 0.7);
  box(0.045, 0.075, ya, yb, white, t * 0.7);
  box(-0.045, 0.045, ya + (yb - ya) * 0.42, ya + (yb - ya) * 0.58, white, t * 0.7);
}
