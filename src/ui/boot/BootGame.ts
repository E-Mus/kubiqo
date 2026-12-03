/**
 * Möbel-Tetris im Ladebildschirm. Normal zeigt der Ladebildschirm nur das Logo;
 * ein Klick darauf startet das Spiel (play), der Loader beendet es mit stop().
 */
import { renderPiece, shapeOf, type PieceType } from './pieces';
import { COLS, ROWS, Tetris } from './tetris';

const CELL = 18;
const CLEAR_MS = 260;

type Mode = 'idle' | 'play' | 'over';

export class BootGame {
  /** Esc: das Spiel verlassen */
  onExit: () => void = () => {};

  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly game = new Tetris();
  private readonly art = new Map<PieceType, HTMLCanvasElement[]>();
  private readonly coarse = matchMedia('(pointer: coarse)').matches;
  private mode: Mode = 'idle';
  private frame = 0;
  private last = 0;
  private acc = 0;
  private clearing: { rows: number[]; until: number } | null = null;
  private pointer: { id: number; x: number; y: number; sx: number; sy: number; piece: object | null; t: number; moved: boolean; dx: number; dy: number } | null = null;
  private dpr = 1;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly hint: HTMLElement | null) {
    this.ctx = canvas.getContext('2d');
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', () => { this.pointer = null; });
    window.addEventListener('keydown', this.onKey, true);
    this.setHint();
  }

  get playing() { return this.mode !== 'idle'; }

  /** Neue Runde starten */
  play() {
    this.resize();
    this.game.reset();
    this.clearing = null;
    this.acc = 0;
    this.setMode('play');
    this.game.spawn();
    cancelAnimationFrame(this.frame);
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.loop);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.pointer = null;
    this.setMode('idle');
  }

  private setMode(mode: Mode) {
    this.mode = mode;
    this.setHint();
  }

  private setHint() {
    if (!this.hint) return;
    this.hint.textContent = this.mode === 'idle'
      ? (this.coarse ? 'Tipp aufs Logo für eine Runde Möbel-Tetris' : 'Klick aufs Logo für eine Runde Möbel-Tetris')
      : this.mode === 'over'
        ? 'Antippen für eine neue Runde'
        : this.coarse
          ? 'Wischen zum Schieben · Tippen dreht · nach unten wischen lässt fallen'
          : '← → schieben · ↑ drehen · Leertaste fallen lassen · Esc beenden';
  }

  private resize() {
    const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    if (dpr === this.dpr && this.canvas.width === Math.round(COLS * CELL * dpr)) return;
    this.dpr = dpr;
    this.canvas.width = Math.round(COLS * CELL * dpr);
    this.canvas.height = Math.round(ROWS * CELL * dpr);
    this.art.clear();
  }

  private sprite(type: PieceType, rot: number) {
    let set = this.art.get(type);
    if (!set) { set = renderPiece(type, Math.round(CELL * this.dpr)); this.art.set(type, set); }
    return set[rot];
  }

  // ---------- Ablauf ----------

  /** Stein ablegen, volle Reihen markieren, nächsten Stein holen */
  private settle() {
    const full = this.game.lock();
    if (full === null) { this.gameOver(); return; }
    if (full.length) { this.clearing = { rows: full, until: performance.now() + CLEAR_MS }; return; }
    if (!this.game.spawn()) this.gameOver();
  }

  private gameOver() {
    this.game.piece = null;
    this.setMode('over');
  }

  private gravity() {
    return Math.max(110, 620 - this.game.lines * 18);
  }

  private loop = (now: number) => {
    if (this.mode === 'idle') return;
    const dt = Math.min(250, now - this.last);
    this.last = now;
    if (this.clearing) {
      if (now >= this.clearing.until) {
        this.game.clearRows(this.clearing.rows);
        this.clearing = null;
        if (!this.game.spawn()) this.gameOver();
      }
    } else if (this.mode === 'play' && this.game.piece) {
      this.acc += dt;
      const step = this.gravity();
      while (this.acc >= step && this.game.piece && !this.clearing) {
        this.acc -= step;
        if (!this.game.move(0, 1)) this.settle();
      }
    }
    this.draw();
    this.frame = requestAnimationFrame(this.loop);
  };

  // ---------- Steuerung ----------

  private act(action: 'left' | 'right' | 'rotate' | 'down' | 'drop') {
    if (this.mode !== 'play' || !this.game.piece || this.clearing) return;
    if (action === 'left') this.game.move(-1, 0);
    else if (action === 'right') this.game.move(1, 0);
    else if (action === 'rotate') this.game.rotate();
    else if (action === 'down') { if (!this.game.move(0, 1)) this.settle(); this.acc = 0; }
    else {
      while (this.game.move(0, 1));
      this.settle();
      this.acc = 0;
    }
  }

  private onKey = (e: KeyboardEvent) => {
    if (this.mode === 'idle') return;
    const map: Record<string, 'left' | 'right' | 'rotate' | 'down' | 'drop'> = {
      ArrowLeft: 'left', a: 'left', A: 'left',
      ArrowRight: 'right', d: 'right', D: 'right',
      ArrowUp: 'rotate', w: 'rotate', W: 'rotate', x: 'rotate', X: 'rotate',
      ArrowDown: 'down', s: 'down', S: 'down',
      ' ': 'drop',
    };
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.onExit(); return; }
    if (this.mode === 'over') {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); this.play(); }
      return;
    }
    const action = map[e.key];
    if (!action) return;
    // Tasten gehören dem Spiel, solange es läuft, nicht dem Planer dahinter
    e.preventDefault();
    e.stopPropagation();
    this.act(action);
  };

  private onPointerDown = (e: PointerEvent) => {
    e.preventDefault();
    this.canvas.setPointerCapture(e.pointerId);
    this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, piece: this.game.piece, t: performance.now(), moved: false, dx: 0, dy: 0 };
  };

  private onPointerMove = (e: PointerEvent) => {
    const p = this.pointer;
    if (!p || p.id !== e.pointerId || this.mode !== 'play' || p.piece !== this.game.piece) return;
    const scale = this.canvas.getBoundingClientRect().width / (COLS * CELL) || 1;
    const cell = CELL * scale;
    p.dx += e.clientX - p.x;
    p.dy += e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    while (Math.abs(p.dx) >= cell) {
      this.act(p.dx > 0 ? 'right' : 'left');
      p.dx -= Math.sign(p.dx) * cell;
      p.moved = true;
    }
    while (p.dy >= cell) {
      this.act('down');
      p.dy -= cell;
      p.moved = true;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const p = this.pointer;
    this.pointer = null;
    if (!p || p.id !== e.pointerId) return;
    const quick = performance.now() - p.t < 280;
    const totalX = e.clientX - p.sx, totalY = e.clientY - p.sy;
    if (this.mode === 'over') { if (Math.hypot(totalX, totalY) < 12) this.play(); return; }
    if (p.piece !== this.game.piece) return;
    if (!p.moved && quick && Math.hypot(totalX, totalY) < 12) this.act('rotate');
    // schnell nach unten gewischt: ganz fallen lassen
    else if (quick && totalY > 30 && Math.abs(totalX) < totalY / 2) this.act('drop');
  };

  // ---------- Zeichnen ----------

  private draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    const s = CELL * this.dpr;
    const W = this.canvas.width, H = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#1d1915';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#28221c';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < COLS; x++) { ctx.moveTo(Math.round(x * s) + 0.5, 0); ctx.lineTo(Math.round(x * s) + 0.5, H); }
    for (let y = 1; y < ROWS; y++) { ctx.moveTo(0, Math.round(y * s) + 0.5); ctx.lineTo(W, Math.round(y * s) + 0.5); }
    ctx.stroke();

    const cs = Math.round(s);
    this.game.board.forEach((row, y) => row.forEach((cell, x) => {
      if (!cell) return;
      ctx.drawImage(this.sprite(cell.type, cell.rot), cell.sx * cs, cell.sy * cs, cs, cs, x * s, y * s, s, s);
    }));

    const p = this.game.piece;
    if (p) {
      const img = this.sprite(p.type, p.rot);
      const shape = shapeOf(p.type, p.rot);
      // Schatten zeigt, wo der Stein landet
      const gy = this.game.landingY();
      if (gy !== p.y) {
        ctx.globalAlpha = 0.18;
        ctx.drawImage(img, p.x * s, gy * s, shape.w * s, shape.h * s);
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(img, p.x * s, p.y * s, shape.w * s, shape.h * s);
    }

    if (this.clearing) {
      const t = 1 - Math.max(0, (this.clearing.until - performance.now()) / CLEAR_MS);
      ctx.globalAlpha = 0.55 * Math.abs(Math.sin(t * Math.PI * 2.5));
      ctx.fillStyle = '#f3dfbd';
      for (const r of this.clearing.rows) ctx.fillRect(0, r * s, W, s);
    }
    ctx.globalAlpha = 1;

    {
      ctx.font = `${11 * this.dpr}px Inter, -apple-system, system-ui, sans-serif`;
      ctx.fillStyle = '#b3a593';
      ctx.textBaseline = 'top';
      const lines = this.game.lines;
      ctx.fillText(`${lines} ${lines === 1 ? 'Reihe' : 'Reihen'}`, 6 * this.dpr, 5 * this.dpr);
    }
    if (this.mode === 'over') {
      ctx.fillStyle = 'rgba(21, 18, 15, .72)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f1e9de';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 ${14 * this.dpr}px Inter, -apple-system, system-ui, sans-serif`;
      ctx.fillText('Zimmer voll', W / 2, H / 2 - 10 * this.dpr);
      ctx.font = `${12 * this.dpr}px Inter, -apple-system, system-ui, sans-serif`;
      ctx.fillStyle = '#b3a593';
      ctx.fillText(`${this.game.lines} ${this.game.lines === 1 ? 'Reihe' : 'Reihen'} geschafft`, W / 2, H / 2 + 10 * this.dpr);
      ctx.textAlign = 'start';
    }
  }
}
