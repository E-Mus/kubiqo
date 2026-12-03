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
