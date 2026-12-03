/**
 * Möbel-Steine für das Tetris im Ladebildschirm: Form (Zellen in Vorderansicht) und Grafik.
 * Die Grafik wird einmal je Drehung vorgerendert; abgelegte Zellen zeigen ihren Ausschnitt daraus,
 * damit Möbel auch nach gelöschten Reihen als Teilstücke stimmen.
 */
export type PieceType = 'shelf' | 'dresser' | 'bed' | 'tv' | 'desk' | 'sofa' | 'chair' | 'lamp' | 'plant';

export interface Shape {
  w: number;
  h: number;
  cells: ReadonlyArray<readonly [number, number]>;
}

type Draw = (g: Painter) => void;

interface PieceDef extends Shape {
  name: string;
  draw: Draw;
}

/** Farben aus dem kubiqo-Logo */
const C = {
  wood: '#d4a373',
  woodDark: '#a9774a',
  woodLight: '#e8c79a',
  cream: '#f3dfbd',
  terracotta: '#c8643c',
  sage: '#7f9c84',
  sageDark: '#5f7d66',
  sky: '#a9c1cc',
  ink: '#26262b',
  metal: '#9b9ba3',
};

/** Zeichnet in Zelleinheiten (1 = eine Zelle) */
export class Painter {
  constructor(private readonly ctx: CanvasRenderingContext2D, private readonly u: number) {}

  box(x: number, y: number, w: number, h: number, color: string, r = 0) {
    const { ctx, u } = this;
    ctx.fillStyle = color;
    ctx.beginPath();
    if (r > 0 && typeof ctx.roundRect === 'function') ctx.roundRect(x * u, y * u, w * u, h * u, r * u);
    else ctx.rect(x * u, y * u, w * u, h * u);
    ctx.fill();
  }

  poly(points: number[], color: string) {
    const { ctx, u } = this;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i] * u, points[i + 1] * u);
    ctx.closePath();
    ctx.fill();
  }

  circle(x: number, y: number, r: number, color: string) {
    const { ctx, u } = this;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x * u, y * u, r * u, 0, Math.PI * 2);
    ctx.fill();
  }

  ellipse(x: number, y: number, rx: number, ry: number, angle: number, color: string) {
    const { ctx, u } = this;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x * u, y * u, rx * u, ry * u, angle, 0, Math.PI * 2);
    ctx.fill();
  }

  line(points: number[], color: string, width: number) {
    const { ctx, u } = this;
    ctx.strokeStyle = color;
    ctx.lineWidth = width * u;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i] * u, points[i + 1] * u);
    ctx.stroke();
  }

  alpha(a: number, fn: () => void) {
    const prev = this.ctx.globalAlpha;
    this.ctx.globalAlpha = prev * a;
    fn();
    this.ctx.globalAlpha = prev;
  }
}

/** Kleiner Zufall mit festem Startwert, damit Bücher immer gleich aussehen */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
}

const books = (g: Painter, x0: number, x1: number, floor: number, seed: number) => {
  const rnd = seeded(seed);
  const colors = [C.terracotta, C.sage, C.cream, C.sky, C.woodLight, C.sageDark];
  let x = x0;
  while (x < x1 - 0.1) {
    const w = 0.09 + rnd() * 0.06;
    if (x + w > x1) break;
    const h = 0.48 + rnd() * 0.24;
    g.box(x, floor - h, w - 0.015, h, colors[Math.floor(rnd() * colors.length)], 0.015);
    x += w;
  }
  // ein schräg angelehntes Buch füllt die Lücke
  if (x1 - x > 0.05) g.poly([x, floor, x + 0.08, floor, x1, floor - 0.42, x1 - 0.08, floor - 0.42], C.terracotta);
};

const PIECES: Record<PieceType, PieceDef> = {
  shelf: {
    name: 'Bücherregal',
    w: 1, h: 4,
    cells: [[0, 0], [0, 1], [0, 2], [0, 3]],
    draw: (g) => {
      g.box(0.06, 0.04, 0.88, 3.9, C.woodDark, 0.05);
      g.box(0.15, 0.12, 0.7, 3.7, '#5b4030');
      for (let i = 0; i < 4; i++) {
        const floor = i + 0.9;
        if (i === 2) {
          // ein Fach mit Pflanze statt Büchern
          g.poly([0.3, floor - 0.28, 0.62, floor - 0.28, 0.58, floor, 0.34, floor], C.terracotta);
          g.ellipse(0.38, floor - 0.42, 0.1, 0.18, -0.5, C.sage);
          g.ellipse(0.55, floor - 0.44, 0.1, 0.2, 0.5, C.sageDark);
          g.ellipse(0.47, floor - 0.52, 0.08, 0.2, 0, C.sage);
        } else {
          books(g, 0.18, 0.82, floor, 7 + i * 13);
        }
        g.box(0.1, floor, 0.8, 0.1, C.wood);
      }
      g.box(0.06, 3.88, 0.88, 0.08, C.woodDark);
    },
  },
  dresser: {
    name: 'Kommode',
    w: 2, h: 2,
    cells: [[0, 0], [1, 0], [0, 1], [1, 1]],
    draw: (g) => {
      // Tischleuchte und Bilderrahmen oben auf der Kommode
      g.poly([0.22, 0.14, 0.52, 0.14, 0.6, 0.42, 0.14, 0.42], C.woodLight);
      g.box(0.35, 0.42, 0.04, 0.12, C.metal);
      g.box(0.26, 0.52, 0.22, 0.05, C.metal, 0.02);
      g.box(1.35, 0.22, 0.42, 0.35, C.woodDark, 0.03);
      g.box(1.4, 0.27, 0.32, 0.25, C.sky);
      g.poly([1.4, 0.52, 1.55, 0.36, 1.72, 0.52], C.sage);
      g.box(0.06, 0.57, 1.88, 0.11, C.woodDark, 0.03);
      g.box(0.1, 0.68, 1.8, 1.18, C.wood, 0.03);
      for (let i = 0; i < 3; i++) {
        const y = 0.74 + i * 0.37;
        g.box(0.18, y, 1.64, 0.31, C.woodLight, 0.04);
        g.box(0.88, y + 0.12, 0.24, 0.07, C.woodDark, 0.03);
      }
      g.box(0.16, 1.86, 0.1, 0.12, C.woodDark);
      g.box(1.74, 1.86, 0.1, 0.12, C.woodDark);
    },
  },
  bed: {
    name: 'Bett',
    w: 3, h: 2,
    cells: [[0, 0], [0, 1], [1, 1], [2, 1]],
    draw: (g) => {
      g.box(0.1, 0.1, 0.42, 1.75, C.woodDark, 0.14);
      g.box(0.17, 0.2, 0.28, 0.85, C.wood, 0.1);
      g.box(0.1, 1.5, 2.84, 0.34, C.woodDark, 0.05);
      g.box(0.5, 1.12, 2.4, 0.42, C.cream, 0.1);
      g.box(0.56, 0.86, 0.42, 0.34, '#fbf1de', 0.12);
      g.box(1.12, 1.02, 1.8, 0.52, C.sky, 0.14);
      g.box(1.12, 1.02, 0.28, 0.52, '#c3d6de', 0.1);
      g.line([1.6, 1.16, 2.2, 1.2, 2.7, 1.14], '#8fabb8', 0.04);
      g.box(0.18, 1.84, 0.12, 0.14, C.woodDark);
      g.box(2.74, 1.84, 0.12, 0.14, C.woodDark);
    },
  },
  tv: {
    name: 'TV-Board',
    w: 3, h: 2,
    cells: [[1, 0], [0, 1], [1, 1], [2, 1]],
    draw: (g) => {
      g.box(1.06, 0.08, 0.88, 0.62, '#4a4a52', 0.05);
      g.box(1.11, 0.13, 0.78, 0.52, '#3d5566', 0.03);
      g.line([1.24, 0.5, 1.5, 0.24], '#6f8c9c', 0.04);
      g.box(1.45, 0.7, 0.1, 0.36, '#55555d');
      g.box(1.28, 1.04, 0.44, 0.08, '#55555d', 0.03);
      // Pflanze und Box auf dem Lowboard
      g.ellipse(0.26, 1.07, 0.05, 0.07, -0.6, C.sage);
      g.ellipse(0.36, 1.07, 0.05, 0.07, 0.6, C.sageDark);
      g.poly([0.2, 1.11, 0.42, 1.11, 0.39, 1.22, 0.23, 1.22], C.terracotta);
      g.box(2.38, 1.04, 0.36, 0.18, C.cream, 0.03);
      g.box(0.04, 1.22, 2.92, 0.14, C.woodDark, 0.04);
      g.box(0.08, 1.36, 2.84, 0.5, C.wood, 0.03);
      for (let i = 0; i < 3; i++) {
        g.box(0.14 + i * 0.94, 1.41, 0.86, 0.4, C.woodLight, 0.04);
        g.box(0.5 + i * 0.94, 1.58, 0.14, 0.06, C.woodDark, 0.03);
      }
      g.box(0.14, 1.86, 0.1, 0.12, C.woodDark);
      g.box(2.76, 1.86, 0.1, 0.12, C.woodDark);
    },
  },
  desk: {
    name: 'Schreibtisch',
    w: 3, h: 2,
    cells: [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1]],
    draw: (g) => {
      // Schreibtischlampe, Bildschirm und Becher mit Pflanze
      g.box(0.18, 0.66, 0.32, 0.08, C.metal, 0.03);
      g.line([0.34, 0.66, 0.52, 0.3, 0.78, 0.38], C.metal, 0.05);
      g.poly([0.7, 0.3, 0.92, 0.42, 0.82, 0.56, 0.62, 0.42], C.woodLight);
      g.box(1.08, 0.1, 0.84, 0.48, '#4a4a52', 0.04);
      g.box(1.13, 0.15, 0.74, 0.38, C.sky, 0.02);
      g.box(1.13, 0.15, 0.74, 0.1, '#c3d6de');
      g.box(1.45, 0.58, 0.1, 0.12, '#55555d');
      g.box(1.32, 0.66, 0.36, 0.06, '#55555d', 0.02);
      g.poly([2.5, 0.46, 2.78, 0.46, 2.74, 0.72, 2.54, 0.72], C.terracotta);
      g.ellipse(2.56, 0.36, 0.07, 0.14, -0.5, C.sage);
      g.ellipse(2.7, 0.34, 0.07, 0.15, 0.5, C.sageDark);
      g.box(0.02, 0.72, 2.96, 0.14, C.woodDark, 0.04);
      for (const x of [0.08, 2.08]) {
        g.box(x, 0.86, 0.84, 1.1, C.wood, 0.03);
        g.box(x + 0.06, 0.92, 0.72, 0.42, C.woodLight, 0.04);
        g.box(x + 0.06, 1.4, 0.72, 0.5, C.woodLight, 0.04);
        g.box(x + 0.3, 1.08, 0.24, 0.06, C.woodDark, 0.03);
        g.box(x + 0.3, 1.6, 0.24, 0.06, C.woodDark, 0.03);
      }
    },
  },
  sofa: {
    name: 'Sofa',
    w: 3, h: 1,
    cells: [[0, 0], [1, 0], [2, 0]],
    draw: (g) => {
      g.box(0.18, 0.08, 2.64, 0.5, C.sageDark, 0.14);
      for (let i = 0; i < 3; i++) g.box(0.32 + i * 0.8, 0.14, 0.76, 0.38, C.sage, 0.1);
      g.poly([0.42, 0.52, 0.5, 0.2, 0.8, 0.24, 0.76, 0.52], C.woodLight);
      for (let i = 0; i < 3; i++) g.box(0.32 + i * 0.8, 0.52, 0.76, 0.26, C.sage, 0.08);
      g.box(0.04, 0.32, 0.32, 0.52, C.sageDark, 0.12);
      g.box(2.64, 0.32, 0.32, 0.52, C.sageDark, 0.12);
      g.box(0.1, 0.76, 2.8, 0.1, '#4a5f4f', 0.03);
      g.box(0.26, 0.86, 0.08, 0.12, C.woodDark);
      g.box(2.66, 0.86, 0.08, 0.12, C.woodDark);
    },
  },
  chair: {
    name: 'Stuhl',
    w: 2, h: 2,
    cells: [[0, 0], [0, 1], [1, 1]],
    draw: (g) => {
      g.box(0.22, 0.12, 0.12, 1.84, C.woodDark, 0.04);
      g.box(0.3, 0.16, 0.34, 0.76, C.terracotta, 0.12);
      g.box(0.32, 1.02, 1.4, 0.16, C.terracotta, 0.08);
      g.box(0.22, 1.16, 1.56, 0.13, C.woodDark, 0.04);
      g.box(1.64, 1.26, 0.12, 0.7, C.woodDark, 0.04);
      g.box(0.3, 1.6, 1.4, 0.06, C.woodDark);
    },
  },
  lamp: {
    name: 'Stehlampe',
    w: 1, h: 2,
    cells: [[0, 0], [0, 1]],
    draw: (g) => {
      g.alpha(0.22, () => g.circle(0.5, 0.36, 0.44, '#f6d38c'));
      g.poly([0.3, 0.1, 0.7, 0.1, 0.84, 0.58, 0.16, 0.58], C.woodLight);
      g.box(0.16, 0.54, 0.68, 0.06, C.wood);
      g.box(0.46, 0.6, 0.08, 1.28, C.metal);
      g.box(0.24, 1.86, 0.52, 0.1, C.metal, 0.04);
    },
  },
  plant: {
    name: 'Pflanze',
    w: 1, h: 1,
    cells: [[0, 0]],
    draw: (g) => {
      g.ellipse(0.32, 0.36, 0.1, 0.26, -0.6, C.sage);
      g.ellipse(0.68, 0.34, 0.1, 0.27, 0.6, C.sageDark);
      g.ellipse(0.5, 0.26, 0.09, 0.26, 0, C.sage);
      g.ellipse(0.24, 0.52, 0.08, 0.18, -1.1, C.sageDark);
      g.ellipse(0.76, 0.52, 0.08, 0.18, 1.1, C.sage);
      g.poly([0.24, 0.58, 0.76, 0.58, 0.7, 0.96, 0.3, 0.96], C.terracotta);
      g.box(0.2, 0.56, 0.6, 0.08, '#b0532f', 0.03);
    },
  },
};

export const PIECE_TYPES = Object.keys(PIECES) as PieceType[];

/** Form nach `rot` Vierteldrehungen im Uhrzeigersinn */
export function shapeOf(type: PieceType, rot: number): Shape {
  let { w, h, cells } = PIECES[type];
  let out: Array<readonly [number, number]> = cells.map(([x, y]) => [x, y] as const);
  for (let i = 0; i < ((rot % 4) + 4) % 4; i++) {
    out = out.map(([x, y]) => [h - 1 - y, x] as const);
    [w, h] = [h, w];
  }
  return { w, h, cells: out };
}

export const pieceName = (type: PieceType) => PIECES[type].name;

/** Grafik eines Steins in allen vier Drehungen, Zellgröße `cell` in Gerätepixeln */
export function renderPiece(type: PieceType, cell: number): HTMLCanvasElement[] {
  const def = PIECES[type];
  const base = document.createElement('canvas');
  base.width = def.w * cell;
  base.height = def.h * cell;
  const ctx = base.getContext('2d');
  if (ctx) def.draw(new Painter(ctx, cell));
  const out = [base];
  for (let r = 1; r < 4; r++) {
    const prev = out[r - 1];
    const next = document.createElement('canvas');
    next.width = prev.height;
    next.height = prev.width;
    const c = next.getContext('2d');
    if (c) {
      c.translate(next.width, 0);
      c.rotate(Math.PI / 2);
      c.drawImage(prev, 0, 0);
    }
    out.push(next);
  }
  return out;
}
