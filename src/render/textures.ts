/**
 * Prozedurale Texturen (Canvas) – keine externen Assets nötig.
 * Holztexturen repräsentieren 1 m × 1 m, die Maserung verläuft entlang u.
 */
import * as THREE from 'three';

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d')! };
}

function toTexture(c: HTMLCanvasElement, srgb = true, repeat = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Einfaches Value-Noise für organische Variation */
function noise1(seed: number) {
  const R = rng(seed);
  const n = 256;
  const v = Array.from({ length: n }, () => R());
  return (x: number) => {
    const i = Math.floor(x), f = x - i;
    const a = v[((i % n) + n) % n], b = v[(((i + 1) % n) + n) % n];
    const t = f * f * (3 - 2 * f);
    return a + (b - a) * t;
  };
}

export interface WoodStyle {
  base: string;
  dark: string;
  light: string;
  lines: number;
  contrast: number;
  pores: number;
  waviness: number;
  seed: number;
}

export const WOOD: Record<string, WoodStyle> = {
  beech: { base: '#d9b48c', dark: '#b98a62', light: '#ecd1ad', lines: 120, contrast: 0.32, pores: 2600, waviness: 0.6, seed: 11 },
  oak: { base: '#c79a68', dark: '#93673d', light: '#dfbb8c', lines: 75, contrast: 0.55, pores: 5200, waviness: 1.5, seed: 23 },
  walnut: { base: '#7a5236', dark: '#4e321f', light: '#9a6c4a', lines: 70, contrast: 0.55, pores: 4200, waviness: 1.3, seed: 37 },
  pine: { base: '#dcc195', dark: '#b8935e', light: '#ead6b0', lines: 70, contrast: 0.4, pores: 1200, waviness: 1.4, seed: 51 },
  weathered: { base: '#a99a85', dark: '#7c6e5c', light: '#c4b7a3', lines: 110, contrast: 0.6, pores: 4000, waviness: 0.8, seed: 61 },
  crate: { base: '#d8bf94', dark: '#a8875a', light: '#eedcb8', lines: 60, contrast: 0.45, pores: 2500, waviness: 1.8, seed: 71 },
  chest: { base: '#5d3d25', dark: '#38220f', light: '#7a5434', lines: 85, contrast: 0.6, pores: 4500, waviness: 1.2, seed: 81 },
  plywood: { base: '#cfb083', dark: '#a68456', light: '#e3c99f', lines: 50, contrast: 0.35, pores: 800, waviness: 2.2, seed: 91 },
  formwork: { base: '#e3b21e', dark: '#c2900c', light: '#f0c94a', lines: 45, contrast: 0.22, pores: 600, waviness: 2.6, seed: 97 },
  floor: { base: '#c9a57a', dark: '#a27d55', light: '#d8b88f', lines: 90, contrast: 0.32, pores: 2200, waviness: 0.9, seed: 41 },
};

export function woodCanvas(style: WoodStyle, size = 1024) {
  const { c, g } = canvas(size, size);
  const R = rng(style.seed);
  g.fillStyle = style.base;
  g.fillRect(0, 0, size, size);
  // breite Farbbänder
  const n1 = noise1(style.seed + 1);
  for (let y = 0; y < size; y++) {
    const v = n1(y / 40) * 0.5 + n1(y / 9) * 0.25;
    g.fillStyle = v > 0.45 ? style.light : style.dark;
    g.globalAlpha = Math.abs(v - 0.4) * style.contrast * 0.6;
    g.fillRect(0, y, size, 1);
  }
  // Maserlinien
  const n2 = noise1(style.seed + 2);
  for (let i = 0; i < style.lines; i++) {
    const y0 = R() * size;
    const amp = (4 + R() * 18) * style.waviness;
    const freq = 0.002 + R() * 0.006;
    const ph = R() * 100;
    g.strokeStyle = style.dark;
    g.globalAlpha = (0.08 + R() * 0.22) * style.contrast;
    g.lineWidth = 0.6 + R() * 1.8;
    g.beginPath();
    for (let x = -10; x <= size + 10; x += 8) {
      const y = y0 + Math.sin(x * freq + ph) * amp + (n2(x / 60 + i) - 0.5) * amp;
      if (x === -10) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  }
  // Poren / Markstrahlen
  for (let i = 0; i < style.pores; i++) {
    g.globalAlpha = 0.05 + R() * 0.12;
    g.fillStyle = R() > 0.5 ? style.dark : style.light;
    g.fillRect(R() * size, R() * size, 2 + R() * 9, 0.8 + R() * 1.2);
  }
  g.globalAlpha = 1;
  return c;
}

export function woodTexture(key: keyof typeof WOOD, repeat = 1) {
  return toTexture(woodCanvas(WOOD[key]), true, repeat);
}

/** Dielenboden: 2 m × 2 m Kachel, Dielen 18 cm breit, Längsrichtung entlang v */
export function floorTexture(laminate = false) {
  const size = 2048;
  const { c, g } = canvas(size, size);
  const R = rng(91);
  const grain = laminate
    ? { ...WOOD.floor, base: '#a39f9a', dark: '#797571', light: '#b8b5ae', contrast: 0.24 }
    : WOOD.floor;
  const wood = woodCanvas(grain, 1024);
  const cols = 11;
  const pw = size / cols;
  g.fillStyle = grain.base;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < cols; i++) {
    let y = -R() * size;
    const first = size * (0.52 + R() * 0.26);
    for (const length of [first, size - first]) {
      const sourceY = R() * 766;
      const tint = R() > 0.5 ? grain.light : grain.dark;
      const alpha = 0.013 + R() * 0.027;
      // Dieselbe Diele setzt sich beim Wiederholen der Textur an der Gegenseite fort.
      for (const top of [y, y + size]) {
        g.save();
        g.translate((i + 1) * pw, top);
        g.rotate(Math.PI / 2);
        g.drawImage(wood, 0, sourceY, 1024, 258, 0, 0, length, pw);
        g.globalAlpha = alpha;
        g.fillStyle = tint;
        g.fillRect(0, 0, length, pw);
        g.globalAlpha = 0.35;
        g.fillStyle = grain.dark;
        g.fillRect(0, 0, 2, pw);
        g.restore();
      }
      y += length;
    }
    g.globalAlpha = 0.43;
    g.fillStyle = grain.dark;
    g.fillRect(i * pw, 0, 2, size);
    g.globalAlpha = 1;
  }
  return toTexture(c, true, 0.5);
}

/** Fischgrät aus einzelnen Eichenstäben mit 60 × 12 cm. */
export function herringboneTexture() {
  const size = 1024;
  const { c, g } = canvas(size, size);
  const grain = WOOD.floor;
  const wood = woodCanvas(grain, 512);
  const ratio = 5;
  const width = size / (ratio * Math.SQRT2);
  const length = width * ratio;
  g.fillStyle = grain.base;
  g.fillRect(0, 0, size, size);
  g.translate(size / 2, size / 2);
  g.rotate(Math.PI / 4);
  for (let row = -13; row <= 13; row++) {
    const R = rng(10 + (row % ratio + ratio) % ratio);
    const sourceY = R() * 384;
    const tint = R() > 0.5 ? grain.light : grain.dark;
    for (let stripe = -3; stripe <= 3; stripe++) {
      const x = (row + stripe * 2 * ratio) * width;
      const y = row * width;
      g.drawImage(wood, 0, sourceY, 512, 128, x, y, length, width);
      g.save();
      g.translate(x + 2 * ratio * width, y);
      g.rotate(Math.PI / 2);
      g.drawImage(wood, 0, 384 - sourceY, 512, 128, 0, 0, length, width);
      g.restore();
      g.globalAlpha = 0.035;
      g.fillStyle = tint;
      g.fillRect(x, y, length, width);
      g.fillRect(x + (2 * ratio - 1) * width, y, width, length);
      g.globalAlpha = 0.5;
      g.lineWidth = 1.5;
      g.strokeStyle = grain.dark;
      g.strokeRect(x, y, length, width);
      g.strokeRect(x + (2 * ratio - 1) * width, y, width, length);
      g.globalAlpha = 1;
    }
  }
  return toTexture(c, true, 1 / (0.6 * Math.SQRT2));
}

export function mineralFloorTexture(tiled: boolean) {
  const size = 768;
  const { c, g } = canvas(size, size);
  const R = rng(tiled ? 41 : 49);
  g.fillStyle = tiled ? '#8e8d85' : '#b8b7b2';
  g.fillRect(0, 0, size, size);
  if (tiled) {
    const half = size / 2;
    ['#cecbc0', '#d2cfc5', '#d0cdc3', '#cac8be'].forEach((color, i) => {
      g.fillStyle = color;
      g.fillRect((i % 2) * half + 1.5, Math.floor(i / 2) * half + 1.5, half - 3, half - 3);
    });
  }
  for (let i = 0; i < 4200; i++) {
    g.globalAlpha = 0.025 + R() * 0.045;
    g.fillStyle = R() > 0.5 ? '#ffffff' : '#65635e';
    const span = 1 + R() * 7;
    g.fillRect(R() * size, R() * size, span, 1 + R() * 3);
  }
  return toTexture(c, true, tiled ? 1 / 1.2 : 0.5);
}

/** Stoffstruktur (Bouclé / Teddy / Fleece) als Bump- und Detailtextur */
export function fabricTexture(kind: 'boucle' | 'teddy' | 'fleece' | 'cord' | 'linen' | 'rug' | 'felt', seed = 3) {
  const size = 512;
  const { c, g } = canvas(size, size);
  const R = rng(seed + kind.length * 17);
  g.fillStyle = '#bdbdbd';
  g.fillRect(0, 0, size, size);
  if (kind === 'boucle') {
    for (let i = 0; i < 9000; i++) {
      const x = R() * size, y = R() * size, r = 1.5 + R() * 3.5;
      g.strokeStyle = R() > 0.5 ? '#ffffff' : '#7a7a7a';
      g.globalAlpha = 0.35 + R() * 0.4;
      g.lineWidth = 1 + R() * 1.4;
      g.beginPath();
      g.arc(x, y, r, R() * 6, R() * 6 + 3 + R() * 3);
      g.stroke();
    }
  } else if (kind === 'teddy' || kind === 'rug') {
    for (let i = 0; i < 16000; i++) {
      const x = R() * size, y = R() * size;
      g.fillStyle = R() > 0.5 ? '#ffffff' : '#808080';
      g.globalAlpha = 0.18 + R() * 0.3;
      const r = kind === 'rug' ? 1 + R() * 2.5 : 1.5 + R() * 3;
      g.beginPath();
      g.ellipse(x, y, r, r * (0.6 + R() * 0.6), R() * 3, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === 'cord') {
    for (let x = 0; x < size; x += 8) {
      const grd = g.createLinearGradient(x, 0, x + 8, 0);
      grd.addColorStop(0, '#8a8a8a'); grd.addColorStop(0.5, '#f0f0f0'); grd.addColorStop(1, '#8a8a8a');
      g.fillStyle = grd; g.globalAlpha = 0.9;
      g.fillRect(x, 0, 8, size);
    }
  } else {
    // Fleece / Leinen / Filz: feines Rauschen + Webstruktur
    const img = g.getImageData(0, 0, size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const px = (i / 4) % size, py = Math.floor(i / 4 / size);
      let v = 180 + (R() - 0.5) * (kind === 'felt' ? 50 : 70);
      if (kind === 'linen') v += (px % 4 < 2 ? 12 : -12) + (py % 4 < 2 ? 8 : -8);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    }
    g.putImageData(img, 0, 0);
  }
  g.globalAlpha = 1;
  return toTexture(c, false, 1);
}

/** Putzstruktur für Wände und Decke (sehr dezent) */
export function plasterTexture() {
  const size = 512;
  const { c, g } = canvas(size, size);
  const R = rng(5);
  g.fillStyle = '#c8c8c8';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 5000; i++) {
    g.globalAlpha = 0.04 + R() * 0.08;
    g.fillStyle = R() > 0.5 ? '#ffffff' : '#8c8c8c';
    const r = 1 + R() * 6;
    g.beginPath();
    g.arc(R() * size, R() * size, r, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  return toTexture(c, false, 1);
}

export function travertineTexture() {
  const size = 1024;
  const { c, g } = canvas(size, size);
  const R = rng(77);
  g.fillStyle = '#dccbb1';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i++) {
    const y = R() * size;
    g.globalAlpha = 0.05 + R() * 0.12;
    g.fillStyle = R() > 0.5 ? '#bfa882' : '#efe3cf';
    g.fillRect(0, y, size, 1 + R() * 6);
  }
  for (let i = 0; i < 900; i++) {
    g.globalAlpha = 0.25;
    g.fillStyle = '#a88f6a';
    g.beginPath();
    g.ellipse(R() * size, R() * size, 2 + R() * 10, 0.7 + R() * 1.6, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  return toTexture(c, true, 1);
}

/** Leinwandbild für den Kinomodus: Filmstandbild „Fluss bei Nacht“ im Breitwandformat (2,39:1) */
export function testPatternTexture() {
  const W = 1920, H = 1080;
  const { c, g } = canvas(W, H);
  const R = rng(4711);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const bar = Math.round((H - W / 2.39) / 2);
  const top = bar, bot = H - bar, ph = bot - top;
  g.save();
  g.beginPath(); g.rect(0, top, W, ph); g.clip();
  // Himmel: Dämmerung
  const sky = g.createLinearGradient(0, top, 0, top + ph * 0.62);
  sky.addColorStop(0, '#0b1433'); sky.addColorStop(0.45, '#3b2a5c'); sky.addColorStop(0.78, '#c4574a'); sky.addColorStop(1, '#f4a259');
  g.fillStyle = sky; g.fillRect(0, top, W, ph * 0.62);
  // Sterne
  for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(255,255,255,${0.25 + R() * 0.6})`; g.fillRect(R() * W, top + R() * ph * 0.3, 1.6, 1.6); }
  // Sonne knapp über dem Horizont
  const hz = top + ph * 0.62;
  const sx = W * 0.68, sy = hz - ph * 0.05;
  const glow = g.createRadialGradient(sx, sy, 0, sx, sy, ph * 0.5);
  glow.addColorStop(0, 'rgba(255,214,150,0.95)'); glow.addColorStop(0.08, 'rgba(255,170,90,0.6)'); glow.addColorStop(1, 'rgba(255,120,60,0)');
  g.fillStyle = glow; g.fillRect(0, top, W, ph);
  g.fillStyle = '#ffe2b0'; g.beginPath(); g.arc(sx, sy, ph * 0.045, 0, Math.PI * 2); g.fill();
  // Skyline in drei Ebenen
  const layer = (base: number, hMin: number, hMax: number, col: string, wMin: number, wMax: number, lit: number) => {
    let x = -20;
    while (x < W) {
      const w = wMin + R() * (wMax - wMin), h = hMin + R() * (hMax - hMin);
      g.fillStyle = col; g.fillRect(x, base - h, w, h + 2);
      if (lit > 0) for (let yy = base - h + 8; yy < base - 6; yy += 11) for (let xx = x + 5; xx < x + w - 6; xx += 9) if (R() < lit) { g.fillStyle = `rgba(255,${190 + R() * 50},${110 + R() * 60},${0.55 + R() * 0.4})`; g.fillRect(xx, yy, 4, 5); }
      x += w + R() * 6;
    }
  };
  layer(hz, ph * 0.05, ph * 0.16, '#2a1f3b', 60, 160, 0);
  // Fernsehturm
  const tx = W * 0.3;
  g.fillStyle = '#1a1426';
  g.fillRect(tx - 7, hz - ph * 0.5, 14, ph * 0.5);
  g.beginPath(); g.arc(tx, hz - ph * 0.42, ph * 0.045, 0, Math.PI * 2); g.fill();
  g.fillRect(tx - 2, hz - ph * 0.6, 4, ph * 0.12);
  g.fillStyle = '#ff4d4d'; g.beginPath(); g.arc(tx, hz - ph * 0.6, 3.5, 0, Math.PI * 2); g.fill();
  layer(hz, ph * 0.04, ph * 0.12, '#160f20', 80, 200, 0.18);
  // Brücke mit Bögen
  g.fillStyle = '#0d0912';
  g.fillRect(0, hz - 6, W, 14);
  for (let i = 0; i < 9; i++) { const bx = i * (W / 8); g.beginPath(); g.moveTo(bx - 70, hz + 8); g.quadraticCurveTo(bx, hz - 34, bx + 70, hz + 8); g.lineTo(bx + 70, hz + 14); g.lineTo(bx - 70, hz + 14); g.fill(); }
  for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(255,215,140,0.9)'; g.beginPath(); g.arc(30 + i * (W / 25), hz - 10, 2.6, 0, Math.PI * 2); g.fill(); }
  // Wasser mit Spiegelung
  const water = g.createLinearGradient(0, hz + 14, 0, bot);
  water.addColorStop(0, '#3a2440'); water.addColorStop(1, '#07060c');
  g.fillStyle = water; g.fillRect(0, hz + 14, W, bot - hz);
  for (let y = hz + 18; y < bot; y += 4) {
    const k = 1 - (y - hz) / (bot - hz);
    const span = 30 + (1 - k) * 260;
    g.fillStyle = `rgba(255,${170 + R() * 60},110,${0.08 + k * 0.5})`;
    g.fillRect(sx - span / 2 + (R() - 0.5) * 40, y, span * (0.4 + R() * 0.6), 2);
    if (R() < 0.5) { g.fillStyle = `rgba(255,210,140,${k * 0.35})`; g.fillRect(R() * W, y, 8 + R() * 40, 1.5); }
  }
  // Filmkorn und Vignette
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(255,255,255,${R() * 0.05})`; g.fillRect(R() * W, top + R() * ph, 1.5, 1.5); }
  const vg = g.createRadialGradient(W / 2, H / 2, ph * 0.3, W / 2, H / 2, W * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = vg; g.fillRect(0, top, W, ph);
  // Untertitel
  g.font = 'italic 500 40px Georgia, "Times New Roman", serif';
  g.textAlign = 'center';
  g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillText('Von hier oben sieht man die ganze Stadt atmen.', W / 2 + 2, bot - 52);
  g.fillStyle = '#f5f1e6'; g.fillText('Von hier oben sieht man die ganze Stadt atmen.', W / 2, bot - 54);
  g.restore();
  g.font = '600 20px -apple-system, Helvetica, Arial, sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.textAlign = 'left'; g.fillText('WG-KINO', 40, top - 22 > 20 ? top - 22 : 30);
  g.textAlign = 'right'; g.fillText('01:12:47', W - 40, top - 22 > 20 ? top - 22 : 30);
  return toTexture(c, true, 1);
}

/** Desktop-Inhalte der Monitore: 0 = Code-Editor, 1 = Raumplaner */
export function desktopTexture(variant: number) {
  const W = 1280, H = 720;
  const { c, g } = canvas(W, H);
  const R = rng(91 + variant * 13);
  const font = (px: number, w = 500, mono = false) => `${w} ${px}px ${mono ? 'Menlo, "SF Mono", monospace' : '-apple-system, Helvetica, Arial, sans-serif'}`;
  // Hintergrundbild (moosgrün)
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#2f3a22'); bg.addColorStop(1, '#55663a');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(20,20,18,0.85)'; g.fillRect(0, 0, W, 26);
  g.fillStyle = '#e8e6df'; g.font = font(14, 600); g.textAlign = 'left'; g.fillText(variant === 0 ? 'Code   Datei   Bearbeiten   Ansicht' : 'Planer   Datei   Ansicht   Licht', 14, 18);
  g.textAlign = 'right'; g.fillText('Fr 21:47', W - 14, 18);
  const win = (x: number, y: number, w: number, h: number, title: string, dark: boolean) => {
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 6, y + 8, w, h);
    g.fillStyle = dark ? '#1c1e21' : '#f3f2ee'; g.fillRect(x, y, w, h);
    g.fillStyle = dark ? '#2a2d31' : '#dedcd5'; g.fillRect(x, y, w, 28);
    ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(x + 16 + i * 18, y + 14, 6, 0, Math.PI * 2); g.fill(); });
    g.fillStyle = dark ? '#c9cbd0' : '#3a3833'; g.font = font(13, 600); g.textAlign = 'center'; g.fillText(title, x + w / 2, y + 19);
  };
  if (variant === 0) {
    win(60, 60, 820, 600, 'RoomBuilder.ts — WG-Zimmer', true);
    g.fillStyle = '#23262a'; g.fillRect(60, 88, 180, 572);
    g.font = font(13, 400, true); g.textAlign = 'left';
    ['src', '  config', '  render', '  room', '  scene', '  showcase', 'README.md'].forEach((t, i) => { g.fillStyle = i === 3 ? '#e7c27a' : '#9aa0a8'; g.fillText(t, 74, 114 + i * 22); });
    const cols = ['#c792ea', '#82aaff', '#c3e88d', '#f78c6c', '#89ddff', '#d6d6d6', '#676e95'];
    for (let i = 0; i < 26; i++) {
      g.fillStyle = '#4b5059'; g.fillText(String(i + 1).padStart(3, ' '), 252, 114 + i * 20);
      let x = 300 + (R() < 0.6 ? Math.floor(R() * 4) * 18 : 0);
      const n = 2 + Math.floor(R() * 5);
      for (let k = 0; k < n; k++) { const w = 30 + R() * 110; g.fillStyle = cols[Math.floor(R() * cols.length)]; g.fillRect(x, 105 + i * 20, w, 10); x += w + 10; if (x > 850) break; }
    }
    win(900, 380, 330, 280, 'Terminal', true);
    g.font = font(12, 400, true); g.fillStyle = '#7fd37f'; g.textAlign = 'left';
    ['$ npm run dev', '  VITE ready in 312 ms', '  ➜ Local: localhost:5183', '$ npx tsc --noEmit', '$ █'].forEach((t, i) => g.fillText(t, 914, 430 + i * 22));
    win(900, 90, 330, 260, 'Musik', false);
    const art = g.createLinearGradient(920, 130, 1060, 270); art.addColorStop(0, '#d8902f'); art.addColorStop(1, '#7a2f2a');
    g.fillStyle = art; g.fillRect(920, 130, 120, 120);
    g.fillStyle = '#1e1e1c'; g.font = font(16, 700); g.fillText('Late Night', 1056, 160); g.font = font(13, 400); g.fillStyle = '#67635b'; g.fillText('Studio Tapes', 1056, 182);
    g.fillStyle = '#d7d3cb'; g.fillRect(920, 290, 290, 4); g.fillStyle = '#56663a'; g.fillRect(920, 290, 170, 4);
  } else {
    win(70, 60, 1140, 610, 'WG-Zimmer Planer — Variante R', false);
    // Grundriss-Skizze
    const ox = 470, oy = 110, sc = 98;
    g.fillStyle = '#e9e7e1'; g.fillRect(90, 90, 300, 560);
    g.fillStyle = '#3a3833'; g.font = font(14, 700); g.textAlign = 'left'; g.fillText('Tageslicht', 110, 124);
    g.font = font(12, 400); g.fillStyle = '#67635b'; g.fillText('21. Juni · 21:47 MESZ', 110, 146);
    g.fillStyle = '#d7d3cb'; g.fillRect(110, 166, 260, 6); g.fillStyle = '#56663a'; g.fillRect(110, 166, 205, 6);
    ['Lichterketten', 'Baustellenlampen', 'Kronleuchter', 'Schreibtischlampe'].forEach((t, i) => { g.fillStyle = '#3a3833'; g.fillText(t, 110, 206 + i * 30); g.fillStyle = '#56663a'; g.beginPath(); g.roundRect(320, 194 + i * 30, 40, 18, 9); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(351, 203 + i * 30, 7, 0, Math.PI * 2); g.fill(); });
    g.strokeStyle = '#1e1e1c'; g.lineWidth = 6; g.strokeRect(ox, oy, 3.57 * sc, 5.22 * sc);
    const rect = (x: number, z: number, w: number, d: number, col: string) => { g.fillStyle = col; g.fillRect(ox + x * sc, oy + z * sc, w * sc, d * sc); };
    rect(0.23, 0.01, 1.6, 0.9, '#d8b98a'); rect(2.06, 0.84, 1.5, 2.3, '#56663a'); rect(1.21, 3.18, 2.36, 0.41, '#c94f8a'); rect(0.21, 3.57, 2.34, 1.65, 'rgba(122,90,122,0.45)'); rect(1.3, 0.8, 1.3, 1.9, 'rgba(240,238,235,0.9)');
    g.setLineDash([8, 6]); g.lineWidth = 2; g.strokeRect(ox + 0.21 * sc, oy + 3.57 * sc, 2.34 * sc, 1.65 * sc); g.setLineDash([]);
    g.fillStyle = '#1e1e1c'; g.font = font(13, 600); g.fillText('357 × 522 cm · 18,1 m²', ox, oy + 5.22 * sc + 28);
    g.fillStyle = '#e9e7e1'; g.fillRect(900, 90, 290, 560);
    g.fillStyle = '#3a3833'; g.font = font(14, 700); g.fillText('Analyse', 920, 124);
    ['Kollisionen: keine', 'Engste Stelle: 80 cm', 'Lüften: 3,4 m²', 'Sonne: 6–8 Uhr'].forEach((t, i) => { g.fillStyle = '#28a745'; g.beginPath(); g.arc(928, 156 + i * 30, 6, 0, Math.PI * 2); g.fill(); g.fillStyle = '#3a3833'; g.font = font(12, 400); g.fillText(t, 944, 160 + i * 30); });
  }
  return toTexture(c, true, 1);
}

export function skyGradient(top: string, bottom: string) {
  const { c, g } = canvas(4, 256);
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, top);
  grd.addColorStop(1, bottom);
  g.fillStyle = grd;
  g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------------------
// Rot lackierte Altbaudielen mit abblätterndem Lack (darunter grau)
// ---------------------------------------------------------------------------
function hash2(x: number, y: number, seed: number) {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x: number, y: number, seed: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, y: number, seed: number, oct = 5) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += amp * vnoise(x * f, y * f, seed + i * 17); amp *= 0.5; f *= 2.03; }
  return s;
}

/**
 * Kachel 2 m × 2 m, Dielen 20 cm breit (Längsrichtung entlang v).
 * wear 0…1: Anteil der abgeblätterten Stellen.
 */
export function paintedFloorTextures(wear: number) {
  const size = 1024; // ≈ 2 mm pro Pixel
  const pxPerM = size / 2;
  const plankW = 0.2 * pxPerM;
  const cols = Math.round(size / plankW);
  const pw = size / cols;
  const R = rng(311);
  // Dielenlängen und Stöße
  const joints: number[][] = [];
  for (let i = 0; i < cols; i++) {
    const js: number[] = [];
    let y = -R() * size;
    while (y < size) { js.push(y); y += size * (0.9 + R() * 0.9); }
    joints.push(js);
  }
  const plankTint = Array.from({ length: cols * 4 }, () => (R() - 0.5) * 0.12);
  const col = new Uint8ClampedArray(size * size * 4);
  const rough = new Uint8ClampedArray(size * size * 4);
  const bump = new Uint8ClampedArray(size * size * 4);
  // Ochsenblut: rot lackierte Dielen, eher braun als rot
  const red = [104, 40, 29], redDark = [74, 28, 21];
  const grey = [134, 131, 124], greyDark = [101, 99, 94];
  const thr = 0.8 - wear * 0.45; // Schwelle für Abplatzungen
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = Math.floor(x / pw);
      const lx = x - i * pw;
      const js = joints[i];
      let seg = 0;
      for (let k = 0; k < js.length; k++) if (y >= js[k]) seg = k;
      const ly = y - js[seg];
      const edge = Math.min(lx, pw - lx);
      const jointDist = Math.min(ly, (js[seg + 1] ?? size * 2) - y);
      const seam = edge < 1.2 || jointDist < 1.2;
      // Maserung schimmert durch den Lack
      const grain = vnoise(x * 0.9, y * 0.012 + i * 13, 5) * 0.6 + vnoise(x * 2.4, y * 0.03, 9) * 0.4;
      // Abnutzung: Rauschen + stärker an Kanten und Stößen + Laufspuren
      const n = fbm(x / 70, y / 110, 21) * 0.75 + fbm(x / 14, y / 22, 33, 3) * 0.25;
      const edgeBoost = Math.max(0, 1 - Math.min(edge, jointDist) / 9) * 0.22;
      const worn = n + edgeBoost > thr;
      const border = !worn && n + edgeBoost > thr - 0.025;
      const o = (y * size + x) * 4;
      let c: number[];
      if (seam) c = [42, 19, 14];
      else if (worn) {
        const g = grain * 0.5 + fbm(x / 6, y / 6, 77, 2) * 0.5;
        c = grey.map((v, k) => v + (greyDark[k] - v) * g);
      } else {
        const t = plankTint[i * 4 + (seg % 4)] + (grain - 0.5) * 0.1;
        const base = red.map((v, k) => v + (redDark[k] - v) * (fbm(x / 40, y / 60, 3, 3) * 0.6));
        c = base.map((v) => v * (1 + t));
        if (border) c = c.map((v) => v * 1.18 + 8);
      }
      col[o] = c[0]; col[o + 1] = c[1]; col[o + 2] = c[2]; col[o + 3] = 255;
      const r = seam ? 230 : worn ? 205 + grain * 30 : 95 + n * 40;
      rough[o] = rough[o + 1] = rough[o + 2] = r; rough[o + 3] = 255;
      const b = seam ? 20 : worn ? 120 + grain * 40 : 200 + grain * 25;
      bump[o] = bump[o + 1] = bump[o + 2] = b; bump[o + 3] = 255;
    }
  }
  const mk = (data: Uint8ClampedArray, srgb: boolean) => {
    const { c, g } = canvas(size, size);
    g.putImageData(new ImageData(data, size, size), 0, 0);
    return toTexture(c, srgb, 0.5);
  };
  return { map: mk(col, true), roughnessMap: mk(rough, false), bumpMap: mk(bump, false) };
}

/** Rot-weiße Warnstreifen (Absperrung), Kachel = 1 m, 4 Felder */
export function stripeTexture(a = '#d71920', b = '#f4f4f0', fields = 4, diagonal = false) {
  const { c, g } = canvas(512, 128);
  const w = 512 / fields;
  for (let i = 0; i < fields; i++) {
    g.fillStyle = i % 2 ? b : a;
    if (diagonal) {
      g.beginPath();
      g.moveTo(i * w, 0); g.lineTo(i * w + w, 0); g.lineTo(i * w + w - 64, 128); g.lineTo(i * w - 64, 128); g.closePath(); g.fill();
      g.beginPath();
      g.moveTo(i * w + 512, 0); g.lineTo(i * w + w + 512, 0); g.lineTo(i * w + w - 64 + 512, 128); g.lineTo(i * w - 64 + 512, 128); g.closePath(); g.fill();
    } else g.fillRect(i * w, 0, w + 1, 128);
  }
  // leichte Gebrauchsspuren
  const R = rng(fields * 7);
  for (let i = 0; i < 260; i++) { g.globalAlpha = 0.08 + R() * 0.12; g.fillStyle = R() > 0.5 ? '#3a3a3a' : '#ffffff'; g.fillRect(R() * 512, R() * 128, 1 + R() * 6, 1 + R() * 2); }
  g.globalAlpha = 1;
  const t = toTexture(c, true, 1);
  t.repeat.set(1, 1);
  return t;
}

/** Verkehrszeichen als Textur */
export function signTexture(kind: string) {
  const S = 512;
  const { c, g } = canvas(S, S);
  g.clearRect(0, 0, S, S);
  const circle = (r: number, fill: string) => { g.beginPath(); g.arc(S / 2, S / 2, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); };
  if (kind === 'noEntry') {
    circle(250, '#ffffff'); circle(236, '#c8102e');
    g.fillStyle = '#ffffff'; g.fillRect(70, 205, S - 140, 102);
  } else if (kind === 'noStopping') {
    circle(250, '#ffffff'); circle(236, '#c8102e'); circle(176, '#0b4ea2');
    g.strokeStyle = '#c8102e'; g.lineWidth = 46; g.beginPath();
    g.moveTo(130, 130); g.lineTo(382, 382); g.moveTo(382, 130); g.lineTo(130, 382); g.stroke();
  } else if (kind === 'danger' || kind === 'construction') {
    const tri = (inset: number, fill: string) => { g.beginPath(); g.moveTo(S / 2, 22 + inset); g.lineTo(S - 14 - inset * 1.7, S - 60 - inset); g.lineTo(14 + inset * 1.7, S - 60 - inset); g.closePath(); g.fillStyle = fill; g.fill(); };
    tri(0, '#ffffff'); tri(14, '#c8102e'); tri(52, '#ffffff');
    g.fillStyle = '#111';
    if (kind === 'danger') {
      g.fillRect(S / 2 - 17, 170, 34, 150); g.beginPath(); g.arc(S / 2, 352, 20, 0, Math.PI * 2); g.fill();
    } else {
      // stilisierter Bauarbeiter mit Schaufel
      g.beginPath(); g.arc(250, 200, 22, 0, Math.PI * 2); g.fill();
      g.lineWidth = 22; g.strokeStyle = '#111'; g.lineCap = 'round';
      g.beginPath(); g.moveTo(240, 228); g.lineTo(215, 310); g.lineTo(185, 370); g.moveTo(215, 310); g.lineTo(255, 370);
      g.moveTo(235, 250); g.lineTo(290, 285); g.stroke();
      g.lineWidth = 12; g.beginPath(); g.moveTo(290, 285); g.lineTo(330, 360); g.stroke();
      g.beginPath(); g.moveTo(300, 360); g.lineTo(355, 370); g.lineTo(345, 390); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(320, 380); g.lineTo(370, 330); g.lineTo(395, 380); g.closePath(); g.fill();
    }
  } else if (kind === 'oneWay') {
    g.fillStyle = '#0b4ea2'; g.fillRect(6, 150, S - 12, 212);
    g.fillStyle = '#ffffff';
    g.fillRect(70, 230, 280, 52);
    g.beginPath(); g.moveTo(350, 185); g.lineTo(450, 256); g.lineTo(350, 327); g.closePath(); g.fill();
  } else if (kind === 'deadEnd') {
    g.fillStyle = '#ffffff'; g.fillRect(16, 16, S - 32, S - 32);
    g.fillStyle = '#0b4ea2'; g.fillRect(30, 30, S - 60, S - 60);
    g.fillStyle = '#ffffff'; g.fillRect(S / 2 - 40, 190, 80, 260);
    g.fillStyle = '#c8102e'; g.fillRect(120, 120, S - 240, 70);
  }
  return toTexture(c, true, 1);
}

/** Rostig/lackiertes Metall für Fässer */
export function drumTexture(color: string, rust: number, seed = 1) {
  const S = 512;
  const { c, g } = canvas(S, S);
  g.fillStyle = color; g.fillRect(0, 0, S, S);
  const R = rng(seed);
  for (let i = 0; i < 1400 * rust; i++) {
    g.globalAlpha = 0.15 + R() * 0.5;
    g.fillStyle = R() > 0.4 ? '#7a3b16' : '#4a2a12';
    const r = 1 + R() * 9 * rust;
    g.beginPath(); g.ellipse(R() * S, R() * S, r, r * (0.4 + R()), R() * 3, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 40; i++) { g.globalAlpha = 0.12; g.fillStyle = '#000'; g.fillRect(R() * S, 0, 1 + R() * 2, S); }
  g.globalAlpha = 1;
  return toTexture(c, true, 1);
}

/** Sprühlack: Grundfarbe mit weichen Nebelwolken, Sprühpunkten und ein paar Läufern */
export function sprayTexture(base: string, mist: string, seed = 1) {
  const S = 256;
  const { c, g } = canvas(S, S);
  const R = rng(seed * 97 + 13);
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 14; i++) {
    const x = R() * S, y = R() * S, r = 30 + R() * 90;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, mist);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.12 + R() * 0.18;
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
  }
  for (let i = 0; i < 1600; i++) {
    g.globalAlpha = 0.15 + R() * 0.35;
    g.fillStyle = R() < 0.6 ? mist : '#ffffff';
    const r = R() * 1.2;
    g.beginPath(); g.arc(R() * S, R() * S, r, 0, Math.PI * 2); g.fill();
  }
  // Läufer
  for (let i = 0; i < 4; i++) {
    const x = R() * S, y = R() * S * 0.6, l = 20 + R() * 60;
    g.globalAlpha = 0.25;
    g.fillStyle = base;
    g.fillRect(x, y, 2, l);
    g.beginPath(); g.arc(x + 1, y + l, 2.2, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  return toTexture(c, true, 1);
}

// ---------------------------------------------------------------------------
// Graffiti & Sticker (für die KALLAX), Terminal-Display, Kronkorken, Fassaden
// ---------------------------------------------------------------------------
const TAG_WORDS = ['WG', 'PUNX', 'KIEZ', 'RAVE', 'ACAB', 'NO FUTURE', 'OI!', 'DIY', 'LOVE', 'CREW', 'ZOMBIE', 'ANTI', 'KAOS', 'BAUSTELLE', 'HOME', '4. OG', 'STRAIGHT EDGE', 'SKATE', 'FUCK OFF', 'NACHTSCHICHT'];
const STICKER_WORDS = ['FCK', 'NO NAZIS', 'PUNK', 'VEGAN', 'BIER', 'TECHNO', 'HC', 'SKA', 'KEINE MACHT', 'REFUGEES WELCOME', 'GLITTER', 'SOLIDARITÄT', '0815', 'ROTZ', 'KRACH', 'DIY OR DIE', 'BERLIN', 'LÄRM', 'MOSH', 'XXX'];

export function graffitiTexture(seed: number, base = '#2b2b2e') {
  const S = 512;
  const { c, g } = canvas(S, S);
  const R = rng(seed * 131 + 7);
  const pick = <T,>(a: T[]) => a[Math.floor(R() * a.length)];
  const neon = ['#ff2d95', '#ffe600', '#00e5ff', '#7cff00', '#ff6a00', '#b26bff', '#ffffff', '#ff3b3b', '#00ffa2'];
  // Grund: alter Anstrich, ausgeblichen, mit Overspray
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 10; i++) {
    const x = R() * S, y = R() * S, r = 60 + R() * 160;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, pick(neon)); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.18 + R() * 0.22; g.fillStyle = gr; g.fillRect(0, 0, S, S);
  }
  g.globalAlpha = 1;
  // Throw-ups / Bubble Letters
  for (let i = 0; i < 3 + Math.floor(R() * 3); i++) {
    const word = pick(TAG_WORDS);
    const size = 60 + R() * 90;
    g.save();
    g.translate(R() * S * 0.8 + 20, R() * S * 0.8 + size);
    g.rotate((R() - 0.5) * 0.5);
    g.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
    g.lineJoin = 'round';
    g.lineWidth = size * 0.22; g.strokeStyle = '#111'; g.strokeText(word, 0, 0);
    g.lineWidth = size * 0.1; g.strokeStyle = pick(neon); g.strokeText(word, 0, 0);
    g.fillStyle = pick(neon); g.fillText(word, 0, 0);
    // Glanzpunkte
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(R() * size * word.length * 0.5, -R() * size * 0.7, 2 + R() * 4, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }
  // Tags (dünne, schnelle Handstyles) mit Läufern
  for (let i = 0; i < 10; i++) {
    g.save();
    g.translate(R() * S, R() * S);
    g.rotate((R() - 0.5) * 0.9);
    g.strokeStyle = pick(neon); g.lineWidth = 2 + R() * 5; g.lineCap = 'round';
    g.beginPath();
    let x = 0, y = 0;
    g.moveTo(x, y);
    for (let k = 0; k < 9; k++) { x += 10 + R() * 22; y += (R() - 0.5) * 34; g.quadraticCurveTo(x - 12, y - 22 * R(), x, y); }
    g.stroke();
    for (let k = 0; k < 2; k++) { const dx = R() * x; g.lineWidth = 1.5; g.beginPath(); g.moveTo(dx, 0); g.lineTo(dx, 10 + R() * 50); g.stroke(); }
    g.restore();
  }
  // Sticker: viele, überlappend, schräg, mit weißem Rand
  for (let i = 0; i < 34; i++) {
    g.save();
    g.translate(R() * S, R() * S);
    g.rotate((R() - 0.5) * 1.6);
    const w = 40 + R() * 90, h = 22 + R() * 50;
    const shape = R();
    const bg = pick(['#ffffff', '#111111', '#ffe600', '#ff2d95', '#00a3ff', '#e10600', '#1db954', '#f2e6cc']);
    g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 3; g.shadowOffsetY = 1;
    g.fillStyle = '#fafafa';
    if (shape < 0.25) { g.beginPath(); g.arc(0, 0, h * 0.75 + 3, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0; g.fillStyle = bg; g.beginPath(); g.arc(0, 0, h * 0.75, 0, Math.PI * 2); g.fill(); }
    else { g.fillRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6); g.shadowBlur = 0; g.fillStyle = bg; g.fillRect(-w / 2, -h / 2, w, h); }
    g.shadowColor = 'transparent';
    const txt = pick(STICKER_WORDS);
    const dark = bg === '#ffffff' || bg === '#ffe600' || bg === '#f2e6cc';
    g.fillStyle = dark ? pick(['#111', '#e10600', '#0047ff']) : pick(['#fff', '#ffe600']);
    g.font = `800 ${Math.max(9, Math.min(h * 0.55, (w / txt.length) * 1.6))}px "Arial Black", Impact, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(txt, 0, 0);
    if (R() < 0.35) { g.strokeStyle = g.fillStyle as string; g.lineWidth = 2; g.strokeRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8); }
    // abgerissene Ecke
    if (R() < 0.3) { g.fillStyle = base; g.beginPath(); g.moveTo(w / 2, -h / 2); g.lineTo(w / 2 - 14, -h / 2); g.lineTo(w / 2, -h / 2 + 12); g.fill(); }
    g.restore();
  }
  // Kratzer, Staub
  for (let i = 0; i < 900; i++) { g.globalAlpha = 0.1 + R() * 0.2; g.fillStyle = R() < 0.5 ? '#000' : '#fff'; g.fillRect(R() * S, R() * S, 1 + R() * 3, 1); }
  g.globalAlpha = 1;
  return toTexture(c, true, 1);
}

/** E-Paper-Anzeige des Steuerterminals: Papierweiß, schwarze Schrift, keine Hintergrundbeleuchtung */
export function epaperTexture() {
  const W = 512, H = 300;
  const { c, g } = canvas(W, H);
  g.fillStyle = '#e4e1d6'; g.fillRect(0, 0, W, H);
  const R = rng(7);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(80,70,50,${R() * 0.05})`; g.fillRect(R() * W, R() * H, 1.5, 1.5); }
  const ink = '#26251f';
  g.fillStyle = ink; g.font = '700 26px Helvetica, Arial, sans-serif'; g.fillText('Licht', 24, 44);
  g.font = '500 18px Helvetica, Arial, sans-serif'; g.textAlign = 'right'; g.fillText('23:04', W - 24, 42); g.textAlign = 'left';
  g.fillRect(24, 58, W - 48, 2);
  const items: [string, boolean][] = [['Gemütlich', true], ['Kino', false], ['Nachtlicht', false], ['Alles an', false]];
  items.forEach(([t, on], i) => {
    const y = 96 + i * 42;
    g.lineWidth = 3; g.strokeStyle = ink;
    g.beginPath(); g.arc(40, y - 7, 10, 0, Math.PI * 2); g.stroke();
    if (on) { g.beginPath(); g.arc(40, y - 7, 5, 0, Math.PI * 2); g.fill(); }
    g.font = `${on ? 700 : 500} 22px Helvetica, Arial, sans-serif`; g.fillText(t, 64, y);
  });
  g.font = '500 17px Helvetica, Arial, sans-serif';
  g.fillText('Lichttunnel', 300, 96); g.font = '700 20px Helvetica, Arial, sans-serif'; g.fillText('Startbahn', 300, 122);
  g.font = '500 17px Helvetica, Arial, sans-serif'; g.fillText('Steuerung auch', 300, 174); g.fillText('per Handy / PC', 300, 196);
  // Funk- und Batteriesymbol
  g.strokeStyle = ink; g.lineWidth = 2.5; g.strokeRect(W - 70, 260, 34, 16); g.fillRect(W - 66, 264, 22, 8); g.fillRect(W - 36, 265, 4, 6);
  for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(W - 110, 278, 6 + i * 6, -Math.PI * 0.75, -Math.PI * 0.25); g.stroke(); }
  const t = toTexture(c, true, 1);
  return t;
}

export function terminalTexture() {
  const W = 256, H = 160;
  const { c, g } = canvas(W, H);
  g.fillStyle = '#0b0f14'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffb347'; g.font = '700 16px Menlo, monospace'; g.fillText('WG-ZIMMER · LICHT', 12, 24);
  const items = ['GEMÜTLICH', 'KINO', 'PARTY', 'ARBEITEN', 'NACHT', 'TUNNEL ▶'];
  items.forEach((t, i) => {
    const x = 12 + (i % 2) * 120, y = 40 + Math.floor(i / 2) * 36;
    g.fillStyle = i === 0 ? '#ffb347' : '#1b2633'; g.fillRect(x, y, 110, 28);
    g.fillStyle = i === 0 ? '#0b0f14' : '#cfe3ff'; g.font = '700 12px Menlo, monospace'; g.fillText(t, x + 8, y + 18);
  });
  g.fillStyle = '#3cff8b'; g.fillRect(12, 150, 60 + Math.random() * 0, 3);
  return toTexture(c, true, 1);
}

export function capTexture() {
  // Kronkorken-Motiv (vereinfacht): roter Grund, weißer Ring, Schriftzug, Stern
  const S = 256;
  const { c, g } = canvas(S, S);
  g.fillStyle = '#c8c3b4'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#c4161c'; g.beginPath(); g.arc(S / 2, S / 2, S * 0.46, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#f5f1e6'; g.lineWidth = 10; g.beginPath(); g.arc(S / 2, S / 2, S * 0.38, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#f5f1e6'; g.font = 'italic 900 40px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('Sternburg', S / 2, S / 2 + 6);
  // Stern
  g.fillStyle = '#e8c46a';
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 9 : 22; g.lineTo(S / 2 + Math.cos(a) * r, S / 2 - 46 + Math.sin(a) * r); }
  g.closePath(); g.fill();
  g.font = '700 16px Arial, sans-serif'; g.fillStyle = '#f5f1e6'; g.fillText('EXPORT', S / 2, S / 2 + 48);
  return toTexture(c, true, 1);
}

export function facadeTexture(seed: number, wall: string, cols = 6, rows = 6) {
  const W = 512, H = 512;
  const { c, g } = canvas(W, H);
  const R = rng(seed * 17 + 3);
  g.fillStyle = wall; g.fillRect(0, 0, W, H);
  const night = canvas(W, H);
  night.g.fillStyle = '#000'; night.g.fillRect(0, 0, W, H);
  const cw = W / cols, rh = H / rows;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const x = k * cw + cw * 0.22, y = r * rh + rh * 0.2, w = cw * 0.56, h = rh * 0.58;
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x - 3, y - 3, w + 6, h + 8);
    const lit = R() < 0.25;
    g.fillStyle = `rgb(${60 + R() * 30},${80 + R() * 30},${100 + R() * 30})`;
    g.fillRect(x, y, w, h);
    if (lit) { night.g.fillStyle = `rgb(${230 + R() * 25},${170 + R() * 50},${90 + R() * 50})`; night.g.fillRect(x, y, w, h); }
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(x + w / 2 - 1.5, y, 3, h); g.fillRect(x, y + h * 0.35, w, 3);
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(x - 4, y + h, w + 8, 4);
  }
  const t = toTexture(c, true, 1);
  t.userData.night = toTexture(night.c, true, 1);
  return t;
}
