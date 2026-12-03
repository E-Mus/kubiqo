/**
 * Möbel-Tetris im Ladebildschirm. Ohne Eingabe spielt eine Demo; Antippen übernimmt die Steuerung.
 * Läuft nur, solange der Ladebildschirm sichtbar ist (start/stop über den Loader).
 */
import { renderPiece, shapeOf, type PieceType } from './pieces';
import { COLS, ROWS, Tetris, choosePlacement, pilotStep } from './tetris';

const CELL = 18;
const DEMO_TICK = 70;
const CLEAR_MS = 260;

type Mode = 'demo' | 'play' | 'over';

export class BootGame {
  /** Wird aufgerufen, wenn der Nutzer das Spiel per Esc oder Schaltfläche verlässt */
  onExit: () => void = () => {};
  /** Wird aufgerufen, wenn der Modus wechselt (Demo ↔ selbst spielen) */
  onModeChange: (playing: boolean) => void = () => {};

  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly game = new Tetris();
  private readonly art = new Map<PieceType, HTMLCanvasElement[]>();
  private readonly coarse = matchMedia('(pointer: coarse)').matches;
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private mode: Mode = 'demo';
  private running = false;
  private frame = 0;
  private last = 0;
  private acc = 0;
  private tick = 0;
  private target: { rot: number; x: number } | null = null;
  private clearing: { rows: number[]; until: number } | null = null;
  private fade = 1;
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

  get playing() { return this.mode !== 'demo'; }

  start() {
    if (this.running) return;
    this.running = true;
    this.resize();
    if (this.mode === 'demo') this.restartDemo();
    this.last = performance.now();
    if (this.still && this.mode === 'demo') { this.draw(); return; }
    this.frame = requestAnimationFrame(this.loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frame);
    if (this.mode !== 'demo') this.setMode('demo');
  }

  private setMode(mode: Mode) {
    const was = this.playing;
    this.mode = mode;
    this.setHint();
    if (was !== this.playing) this.onModeChange(this.playing);
  }

  private setHint() {
    if (!this.hint) return;
    this.hint.textContent = this.mode === 'demo'
      ? (this.coarse ? 'Antippen und selbst spielen' : 'Anklicken und selbst spielen')
      : this.mode === 'over'
        ? 'Voll! Antippen für eine neue Runde'
        : this.coarse
          ? 'Wischen zum Schieben · Tippen dreht · nach unten wischen lässt fallen'
          : '← → schieben · ↑ drehen · Leertaste fallen lassen · Esc beenden';
  }

  private resize() {
    this.dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    const w = COLS * CELL, h = ROWS * CELL;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.art.clear();
  }

  private sprite(type: PieceType, rot: number) {
    let set = this.art.get(type);
    if (!set) { set = renderPiece(type, Math.round(CELL * this.dpr)); this.art.set(type, set); }
    return set[rot];
  }

  // ---------- Ablauf ----------

  private restartDemo() {
    this.game.reset();
    this.clearing = null;
    this.target = null;
    this.fade = 1;
    if (this.still) {
      // ohne Bewegung: ein paar Steine fertig gestapelt zeigen
      for (let i = 0; i < 7 && this.spawnNext(); i++) {
        const t = this.target!;
        while (pilotStep(this.game, t, 0));
        this.settle();
      }
    }
  }

  private startPlay() {
    this.game.reset();
    this.clearing = null;
    this.target = null;
    this.fade = 1;
    this.acc = 0;
    this.setMode('play');
    this.spawnNext();
    if (this.still && this.running) this.frame = requestAnimationFrame(this.loop);
  }

  private spawnNext(): boolean {
    if (!this.game.spawn()) return false;
    this.target = this.mode === 'demo' ? choosePlacement(this.game) : null;
    this.tick = 0;
    return true;
  }

  /** Stein ablegen, volle Reihen markieren, nächsten Stein holen */
  private settle() {
    const full = this.game.lock();
    if (full === null) { this.gameOver(); return; }
    if (full.length) { this.clearing = { rows: full, until: performance.now() + CLEAR_MS }; return; }
    this.afterLock();
  }

  private afterLock() {
    if (this.mode === 'demo' && this.game.height() > ROWS - 5) { this.fade = 0.999; return; }
    if (!this.spawnNext()) this.gameOver();
  }

  private gameOver() {
    if (this.mode === 'demo') { this.fade = 0.999; return; }
    this.game.piece = null;
    this.setMode('over');
  }

  private gravity() {
    return Math.max(110, 620 - this.game.lines * 18);
  }

  private loop = (now: number) => {
    if (!this.running) return;
    const dt = Math.min(250, now - this.last);
    this.last = now;
    if (this.fade < 1) {
      // Demo voll: ausblenden und neu anfangen
      this.fade -= dt / 400;
      if (this.fade <= 0) { this.restartDemo(); this.spawnNext(); }
    } else if (this.clearing) {
      if (now >= this.clearing.until) {
        this.game.clearRows(this.clearing.rows);
        this.clearing = null;
        this.afterLock();
      }
    } else if (this.mode === 'demo') {
      if (!this.game.piece && !this.spawnNext()) this.fade = 0.999;
      this.acc += dt;
      while (this.acc >= DEMO_TICK && this.game.piece && !this.clearing) {
        this.acc -= DEMO_TICK;
        if (!pilotStep(this.game, this.target ?? { rot: 0, x: 0 }, this.tick++)) this.settle();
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
    if (this.still) this.draw();
  }

  private visible() {
    return this.running && this.canvas.isConnected && getComputedStyle(this.canvas).visibility !== 'hidden';
  }

  private onKey = (e: KeyboardEvent) => {
    if (!this.visible()) return;
    const map: Record<string, 'left' | 'right' | 'rotate' | 'down' | 'drop'> = {
      ArrowLeft: 'left', a: 'left', A: 'left',
      ArrowRight: 'right', d: 'right', D: 'right',
      ArrowUp: 'rotate', w: 'rotate', W: 'rotate', x: 'rotate', X: 'rotate',
      ArrowDown: 'down', s: 'down', S: 'down',
      ' ': 'drop',
    };
    if (this.mode === 'demo') {
      if ((e.key === 'Enter' || e.key === ' ') && document.activeElement === this.canvas) { e.preventDefault(); this.startPlay(); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.setMode('demo'); this.restartDemo(); this.onExit(); return; }
    if (this.mode === 'over') {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); this.startPlay(); }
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
    if (this.mode === 'demo' || this.mode === 'over') { if (Math.hypot(totalX, totalY) < 12) this.startPlay(); return; }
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
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#212125';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < COLS; x++) { ctx.moveTo(Math.round(x * s) + 0.5, 0); ctx.lineTo(Math.round(x * s) + 0.5, H); }
    for (let y = 1; y < ROWS; y++) { ctx.moveTo(0, Math.round(y * s) + 0.5); ctx.lineTo(W, Math.round(y * s) + 0.5); }
    ctx.stroke();

    ctx.globalAlpha = Math.max(0, this.fade);
    const cs = Math.round(s);
    this.game.board.forEach((row, y) => row.forEach((cell, x) => {
      if (!cell) return;
      ctx.drawImage(this.sprite(cell.type, cell.rot), cell.sx * cs, cell.sy * cs, cs, cs, x * s, y * s, s, s);
    }));

    const p = this.game.piece;
    if (p) {
      const img = this.sprite(p.type, p.rot);
      const shape = shapeOf(p.type, p.rot);
      if (this.mode === 'play') {
        // Schatten zeigt, wo der Stein landet
        const gy = this.game.landingY();
        if (gy !== p.y) {
          ctx.globalAlpha = 0.18;
          ctx.drawImage(img, p.x * s, gy * s, shape.w * s, shape.h * s);
        }
      }
      ctx.globalAlpha = Math.max(0, this.fade);
      ctx.drawImage(img, p.x * s, p.y * s, shape.w * s, shape.h * s);
    }

    if (this.clearing) {
      const t = 1 - Math.max(0, (this.clearing.until - performance.now()) / CLEAR_MS);
      ctx.globalAlpha = 0.55 * Math.abs(Math.sin(t * Math.PI * 2.5));
      ctx.fillStyle = '#f3dfbd';
      for (const r of this.clearing.rows) ctx.fillRect(0, r * s, W, s);
    }
    ctx.globalAlpha = 1;

    if (this.mode !== 'demo') {
      ctx.font = `${11 * this.dpr}px Inter, -apple-system, system-ui, sans-serif`;
      ctx.fillStyle = '#9b9ba3';
      ctx.textBaseline = 'top';
      const lines = this.game.lines;
      ctx.fillText(`${lines} ${lines === 1 ? 'Reihe' : 'Reihen'}`, 6 * this.dpr, 5 * this.dpr);
    }
    if (this.mode === 'over') {
      ctx.fillStyle = 'rgba(18, 18, 20, .72)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ececf0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 ${14 * this.dpr}px Inter, -apple-system, system-ui, sans-serif`;
      ctx.fillText('Zimmer voll', W / 2, H / 2 - 10 * this.dpr);
      ctx.font = `${12 * this.dpr}px Inter, -apple-system, system-ui, sans-serif`;
      ctx.fillStyle = '#9b9ba3';
      ctx.fillText(`${this.game.lines} ${this.game.lines === 1 ? 'Reihe' : 'Reihen'} geschafft`, W / 2, H / 2 + 10 * this.dpr);
      ctx.textAlign = 'start';
    }
  }
}
