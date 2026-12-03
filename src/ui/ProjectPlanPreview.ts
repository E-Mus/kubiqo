import { projectPolygon, type ProjectOpening, type ProjectSetup } from '../core/projects';
import type { V2 } from '../core/types';

const WIDTH = 420;
const HEIGHT = 318;
const SCALE = 2;
const format = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

/** Farben aus den Theme-Tokens in styles.css, beim Zeichnen gelesen */
interface PlanColors { floor: string; grid: string; wall: string; dim: string; label: string; window: string; swing: string; accent: string }

function planColors(el: Element): PlanColors {
  const css = getComputedStyle(el);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    floor: v('--plan-floor', '#2b251f'), grid: v('--plan-grid', '#383028'), wall: v('--plan-wall', '#d8cdbd'),
    dim: v('--plan-dim', '#8a7c6b'), label: v('--plan-label', '#cdbfac'), window: v('--plan-window', '#a9c1cc'),
    swing: v('--plan-swing', '#bdab8f'), accent: v('--accent-2', '#e8c79a'),
  };
}

export class ProjectPlanPreview {
  readonly canvas = document.createElement('canvas');

  constructor() {
    this.canvas.width = WIDTH * SCALE;
    this.canvas.height = HEIGHT * SCALE;
    this.canvas.setAttribute('aria-hidden', 'true');
  }

  draw(setup: ProjectSetup, selectedWall?: number) {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    const width = setup.width;
    const length = setup.length;
    if (!Number.isFinite(width) || !Number.isFinite(length) || width <= 0 || length <= 0) return;

    const scale = Math.min((WIDTH - 116) / width, (HEIGHT - 94) / length);
    const marginX = (WIDTH - width * scale) / 2;
    const marginY = (HEIGHT - length * scale) / 2;
    const room = projectPolygon(setup).map(([x, y]): V2 => [marginX + x * scale, marginY + y * scale]);
    if (room.some((point) => point.some((value) => !Number.isFinite(value)))) return;
    const c = planColors(this.canvas.isConnected ? this.canvas : document.documentElement);

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const outline = new Path2D();
    room.forEach(([x, y], i) => { if (i === 0) outline.moveTo(x, y); else outline.lineTo(x, y); });
    outline.closePath();
    ctx.fillStyle = c.floor;
    ctx.fill(outline);
    ctx.save();
    ctx.clip(outline);
    const spacing = Math.max(12, 25 * scale);
    for (let x = marginX + spacing; x < WIDTH - marginX; x += spacing) {
      line(ctx, [x, marginY], [x, HEIGHT - marginY], c.grid);
    }
    for (let y = marginY + spacing; y < HEIGHT - marginY; y += spacing) {
      line(ctx, [marginX, y], [WIDTH - marginX, y], c.grid);
    }
    ctx.restore();
    ctx.strokeStyle = c.wall;
    ctx.lineWidth = 3;
    ctx.stroke(outline);

    if (selectedWall !== undefined && room[selectedWall]) {
      const start = room[selectedWall];
      const end = room[(selectedWall + 1) % room.length];
      line(ctx, start, end, c.accent, 4);
      ctx.beginPath();
      ctx.arc(...start, 4, 0, Math.PI * 2);
      ctx.fillStyle = c.accent;
      ctx.fill();
    }
    setup.openings.forEach((op) => {
      if (room[op.wall]) drawOpening(ctx, op, room[op.wall], room[(op.wall + 1) % room.length], scale, c);
    });

    const right = WIDTH - marginX;
    const bottom = HEIGHT - marginY;
    label(ctx, [marginX, bottom + 19], [right, bottom + 19], `${format.format(width)} cm`, c);
    label(ctx, [marginX - 18, marginY], [marginX - 18, bottom], `${format.format(length)} cm`, c, true);
  }
}

function line(ctx: CanvasRenderingContext2D, a: V2, b: V2, color: string, width = 1) {
  ctx.beginPath();
  ctx.moveTo(...a);
  ctx.lineTo(...b);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function label(ctx: CanvasRenderingContext2D, a: V2, b: V2, text: string, c: PlanColors, vertical = false) {
  const delta: V2 = vertical ? [3, 0] : [0, 3];
  const color = c.dim;
  line(ctx, a, b, color);
  for (const [x, y] of [a, b]) line(ctx, [x - delta[0], y - delta[1]], [x + delta[0], y + delta[1]], color);
  ctx.save();
  ctx.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  if (vertical) ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = c.label;
  ctx.font = '500 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(text, 0, vertical ? -19 : 6);
  ctx.restore();
}

function drawOpening(ctx: CanvasRenderingContext2D, op: ProjectOpening, start: V2, end: V2, scale: number, c: PlanColors) {
  const wallLength = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const offset = op.offset * scale;
  const width = op.width * scale;
  if (!Number.isFinite(offset + width) || offset < 0 || width <= 0 || offset + width > wallLength + 1e-6) return;
  const direction: V2 = [(end[0] - start[0]) / wallLength, (end[1] - start[1]) / wallLength];
  const normal: V2 = [-direction[1], direction[0]];
  const a: V2 = [start[0] + offset * direction[0], start[1] + offset * direction[1]];
  const b: V2 = [a[0] + width * direction[0], a[1] + width * direction[1]];
  if (op.kind === 'window') {
    line(ctx, a, b, c.window, 5);
    return;
  }
  line(ctx, a, b, c.floor, 5);
  const hinge = op.hinge === 'end' ? b : a;
  const clearance: V2 = [hinge[0] + normal[0] * width, hinge[1] + normal[1] * width];
  const endHinge = op.hinge === 'end';
  const tangent = Math.atan2(direction[1], direction[0]) + (endHinge ? Math.PI : 0);
  const inner = tangent + (endHinge ? -1 : 1) * Math.PI / 2;
  line(ctx, hinge, clearance, c.accent, 2);
  ctx.beginPath();
  ctx.arc(...hinge, width, tangent, inner, endHinge);
  ctx.strokeStyle = c.swing;
  ctx.lineWidth = 1;
  ctx.stroke();
}
