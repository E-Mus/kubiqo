/**
 * Regeln für das Möbel-Tetris im Ladebildschirm, ohne DOM.
 * Jede Bewegung prüft zuerst, ob alle Zielzellen frei sind; Steine können sich daher nie überlappen.
 */
import { PIECE_TYPES, shapeOf, type PieceType } from './pieces';

export const COLS = 10;
export const ROWS = 13;

/** Abgelegte Zelle: Stein, Drehung und Lage innerhalb der Grafik */
export interface Cell { type: PieceType; rot: number; sx: number; sy: number }
export interface Active { type: PieceType; rot: number; x: number; y: number }

export class Tetris {
  board: (Cell | null)[][] = [];
  piece: Active | null = null;
  lines = 0;
  private bag: PieceType[] = [];

  constructor(private readonly random: () => number = Math.random) {
    this.reset();
  }

  reset() {
    this.board = Array.from({ length: ROWS }, () => Array<Cell | null>(COLS).fill(null));
    this.piece = null;
    this.lines = 0;
  }

  /** Jeder Möbeltyp kommt einmal je Runde, in gemischter Reihenfolge */
  nextType(): PieceType {
    if (!this.bag.length) {
      this.bag = [...PIECE_TYPES];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.bag.pop()!;
  }

  fits(type: PieceType, rot: number, x: number, y: number, board = this.board): boolean {
    return shapeOf(type, rot).cells.every(([cx, cy]) => {
      const col = x + cx, row = y + cy;
      if (col < 0 || col >= COLS || row >= ROWS) return false;
      return row < 0 || !board[row][col];
    });
  }

  /** Neuer Stein oben in der Mitte; false, wenn kein Platz mehr ist */
  spawn(type = this.nextType()): boolean {
    const { w, h } = shapeOf(type, 0);
    const piece = { type, rot: 0, x: Math.floor((COLS - w) / 2), y: 1 - h };
    if (!this.fits(type, 0, piece.x, piece.y)) { this.piece = null; return false; }
    this.piece = piece;
    return true;
  }

  move(dx: number, dy: number): boolean {
    const p = this.piece;
    if (!p || !this.fits(p.type, p.rot, p.x + dx, p.y + dy)) return false;
    p.x += dx;
    p.y += dy;
    return true;
  }

  /** Dreht um die Mitte; stößt der Stein an, wird er seitlich oder nach oben versetzt */
  rotate(dir = 1): boolean {
    const p = this.piece;
    if (!p) return false;
    const a = shapeOf(p.type, p.rot), rot = (p.rot + dir + 4) % 4, b = shapeOf(p.type, rot);
    const x = p.x + Math.floor((a.w - b.w) / 2), y = p.y + Math.floor((a.h - b.h) / 2);
    for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [-1, -1], [1, -1]]) {
      if (this.fits(p.type, rot, x + dx, y + dy)) { p.rot = rot; p.x = x + dx; p.y = y + dy; return true; }
    }
    return false;
  }

  landingY(): number {
    const p = this.piece;
    if (!p) return 0;
    let y = p.y;
    while (this.fits(p.type, p.rot, p.x, y + 1)) y++;
    return y;
  }

  /** Legt den Stein ab. Gibt die vollen Reihen zurück oder null, wenn er oben übersteht. */
  lock(): number[] | null {
    const p = this.piece;
    if (!p) return [];
    this.piece = null;
    let overflow = false;
    for (const [cx, cy] of shapeOf(p.type, p.rot).cells) {
      const row = p.y + cy;
      if (row < 0) { overflow = true; continue; }
      this.board[row][p.x + cx] = { type: p.type, rot: p.rot, sx: cx, sy: cy };
    }
    if (overflow) return null;
    return this.board.flatMap((row, i) => (row.every(Boolean) ? [i] : []));
  }

  clearRows(rows: number[]) {
    if (!rows.length) return;
    const keep = this.board.filter((_, i) => !rows.includes(i));
    this.board = [...rows.map(() => Array<Cell | null>(COLS).fill(null)), ...keep];
    this.lines += rows.length;
  }

  height(): number {
    const top = this.board.findIndex((row) => row.some(Boolean));
    return top < 0 ? 0 : ROWS - top;
  }
}

/** Ziel für die Demo: Drehung und Spalte mit der besten Bewertung (Höhe, Löcher, Unebenheit, Reihen) */
export function choosePlacement(game: Tetris, random: () => number = Math.random): { rot: number; x: number } | null {
  const p = game.piece;
  if (!p) return null;
  const options: Array<{ rot: number; x: number; score: number }> = [];
  const seen = new Set<string>();
  for (let rot = 0; rot < 4; rot++) {
    const shape = shapeOf(p.type, rot);
    const key = shape.cells.map((c) => c.join(',')).sort().join(';');
    if (seen.has(key)) continue;
    seen.add(key);
    for (let x = 0; x + shape.w <= COLS; x++) {
      let y = -shape.h;
      if (!game.fits(p.type, rot, x, y)) continue;
      while (game.fits(p.type, rot, x, y + 1)) y++;
      const board = game.board.map((row) => row.map(Boolean));
      let overflow = false;
      for (const [cx, cy] of shape.cells) {
        if (y + cy < 0) overflow = true;
        else board[y + cy][x + cx] = true;
      }
      if (overflow) continue;
      options.push({ rot, x, score: evaluate(board) });
    }
  }
  if (!options.length) return null;
  options.sort((a, b) => b.score - a.score);
  // gelegentlich die zweitbeste Lage, damit die Demo nicht immer gleich aussieht
  const pick = options.length > 1 && random() < 0.2 && options[0].score - options[1].score < 0.6 ? options[1] : options[0];
  return { rot: pick.rot, x: pick.x };
}

function evaluate(board: boolean[][]): number {
  const full = board.filter((row) => row.every(Boolean)).length;
  const rows = board.filter((row) => !row.every(Boolean));
  while (rows.length < ROWS) rows.unshift(Array<boolean>(COLS).fill(false));
  const heights: number[] = [];
  let holes = 0;
  for (let x = 0; x < COLS; x++) {
    let top = -1;
    for (let y = 0; y < ROWS; y++) {
      if (rows[y][x]) { if (top < 0) top = y; }
      else if (top >= 0) holes++;
    }
    heights.push(top < 0 ? 0 : ROWS - top);
  }
  const total = heights.reduce((s, h) => s + h, 0);
  let bumps = 0;
  for (let x = 1; x < COLS; x++) bumps += Math.abs(heights[x] - heights[x - 1]);
  return 0.76 * full - 0.51 * total - 0.36 * holes - 0.18 * bumps;
}

/**
 * Ein Schritt der Demo: erst drehen, dann zur Zielspalte rücken, dabei langsam fallen.
 * Gibt false zurück, wenn der Stein aufliegt und abgelegt werden soll.
 */
export function pilotStep(game: Tetris, target: { rot: number; x: number }, tick: number): boolean {
  const p = game.piece;
  if (!p) return false;
  let acted = false;
  if (p.rot !== target.rot) acted = game.rotate();
  if (!acted && p.x !== target.x) acted = game.move(Math.sign(target.x - p.x), 0);
  const aligned = p.rot === target.rot && p.x === target.x;
  if (aligned || tick % 2 === 0 || !acted) return game.move(0, 1) || (!aligned && acted);
  return true;
}
