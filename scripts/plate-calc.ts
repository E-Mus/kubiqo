/**
 * Überschlägige Statik: „Hochebene“ über der Eingangstür als eine einzige Platte,
 * ohne (oder mit max. einer) Säule.
 *
 *   npx tsx scripts/plate-calc.ts
 *
 * Modell: Trägerrost (Grillage) aus Plattenstreifen im 4-cm-Raster mit Biege- und
 * Drillsteifigkeit, Balken 12 × 8 als zusätzliche Stäbe, Auflager als starre Federn.
 * Lasten nach DIN EN 1991-1-1 Kat. A (Wohnen): qk = 2,0 kN/m² (Spanne 1,5–2,0, hier oben),
 * Qk = 2,0 kN Einzellast – ungünstigste Stelle wird gesucht. Eigengewicht Platte + Matratze.
 * Kein Ersatz für eine Statik! Materialwerte konservativ angesetzt.
 */
type V2 = [number, number];

// Grundriss der Ebene in Weltkoordinaten (m), aus dem Raummodell
const POLY: V2[] = [[2.532, 3.6], [3.572, 3.6], [3.572, 4.35], [2.632, 5.22], [2.532, 5.22]];
const SLANT: [V2, V2] = [[3.574, 4.35], [2.63, 5.22]]; // Schrägwand mit Tür
const DOOR = { s0: 0.21, s1: 1.07 }; // Tür entlang der Schräge (m ab Ecke rechts)
const BED_POSTS_Z = [3.63, 5.18]; // Längsbalken-Enden / Fußsäulen des Hochbetts bei x = 2.53
const RIGHT_WALL_X = 3.572, RIGHT_WALL_ZMAX = 4.35;

interface Board { name: string; t: number; E: number; G: number; fmk: number; rho: number; price: string }
const BOARDS: Board[] = [
  { name: 'Birke-Multiplex 21 mm', t: 0.021, E: 7000, G: 600, fmk: 30, rho: 680, price: 'ca. 60–80 €/m²' },
  { name: 'Birke-Multiplex 27 mm', t: 0.027, E: 7000, G: 600, fmk: 30, rho: 680, price: 'ca. 75–100 €/m²' },
  { name: 'Birke-Multiplex 30 mm', t: 0.030, E: 7000, G: 600, fmk: 30, rho: 680, price: 'ca. 90–120 €/m²' },
  { name: 'OSB/3 25 mm', t: 0.025, E: 3500, G: 500, fmk: 14, rho: 620, price: 'ca. 15–25 €/m²' },
  { name: '3-Schicht Fichte 42 mm', t: 0.042, E: 6000, G: 450, fmk: 20, rho: 470, price: 'ca. 50–70 €/m²' },
];
const BEAM = { E: 11000, I: (0.08 * 0.12 ** 3) / 12, W: (0.08 * 0.12 ** 2) / 6, fmk: 24 }; // C24, 12 × 8 hochkant (vorne)
// Bettseitig nur 4 cm Platz zwischen Matratzenende und Säulen-Außenkante (sonst im Schwenkbereich der Tür): Kantholz 4 × 12 hochkant
const FOOT = { E: 11000, I: (0.04 * 0.12 ** 3) / 12, W: (0.04 * 0.12 ** 2) / 6, fmk: 24 };

interface Cfg { name: string; front: boolean; foot: boolean; slantLedgers: boolean; post: V2 | null; edgeBeam?: boolean }
const CFGS: Cfg[] = [
  { name: 'nur Platte (Bett-Ecken + Wandleisten)', front: false, foot: false, slantLedgers: true, post: null },
  { name: '+ Frontbalken 12×8 (Bettsäule → Wand)', front: true, foot: false, slantLedgers: true, post: null },
  { name: 'nur Kantholz 4×12 am Bett-Fußende (kein Frontbalken)', front: false, foot: true, slantLedgers: true, post: null },
  { name: '+ Frontbalken + Kantholz 4×12 am Bett-Fußende', front: true, foot: true, slantLedgers: true, post: null },
  { name: 'wie oben, ohne Leisten an der Schräge', front: true, foot: true, slantLedgers: false, post: null },
  { name: '+ Balken 12×8 OBEN auf der Platte entlang der Schräge (Lehne)', front: true, foot: true, slantLedgers: true, post: null, edgeBeam: true },
  { name: 'Querbalken + Lehne, ohne Frontbalken', front: false, foot: true, slantLedgers: true, post: null, edgeBeam: true },
  { name: '+ 1 Abhängung von der Decke (Gewindestange M10) über der Tür', front: true, foot: true, slantLedgers: true, post: [3.15, 4.70] },
];

const h = 0.04;
const inside = (q: V2) => {
  let ins = false;
  for (let i = 0, j = POLY.length - 1; i < POLY.length; j = i++) {
    const [xi, zi] = POLY[i], [xj, zj] = POLY[j];
    if (zi > q[1] !== zj > q[1] && q[0] < ((xj - xi) * (q[1] - zi)) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
};

function run(board: Board, cfg: Cfg) {
  const x0 = 2.532, z0 = 3.6;
  const nx = Math.round((3.572 - x0) / h), nz = Math.round((5.22 - z0) / h);
  const id = new Map<string, number>();
  const nodes: V2[] = [];
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
    const p: V2 = [x0 + i * h, z0 + k * h];
    const e = 1e-6;
    if (inside([Math.min(p[0], 3.572 - e) + (i === 0 ? e : 0), Math.min(p[1], 5.22 - e) + (k === 0 ? e : 0)])) { id.set(`${i},${k}`, nodes.length); nodes.push(p); }
  }
  const n = nodes.length * 3;
  // Bandmatrix (symmetrisch), Bandbreite aus Knotennummerierung
  let bw = 0;
  const elems: { a: number; b: number; L: number; EI: number; GJ: number; dir: 'x' | 'z'; plate: boolean; bwid: number }[] = [];
  const addBeam = (a: number, b: number, dir: 'x' | 'z', EI: number, GJ: number, plate: boolean, bwid: number) => { elems.push({ a, b, L: h, EI, GJ, dir, plate, bwid }); bw = Math.max(bw, Math.abs(a - b) * 3 + 3); };
  const E = board.E * 1e6, G = board.G * 1e6, t = board.t;
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
    const a = id.get(`${i},${k}`);
    if (a === undefined) continue;
    const r = id.get(`${i + 1},${k}`), d = id.get(`${i},${k + 1}`);
    // Streifenbreite: halbe Breite am Rand
    const wz = (id.has(`${i},${k - 1}`) && id.has(`${i},${k + 1}`) ? h : h / 2);
    const wx = (id.has(`${i - 1},${k}`) && id.has(`${i + 1},${k}`) ? h : h / 2);
    if (r !== undefined) addBeam(a, r, 'x', (E * wz * t ** 3) / 12, (G * wz * t ** 3) / 6, true, wz);
    if (d !== undefined) addBeam(a, d, 'z', (E * wx * t ** 3) / 12, (G * wx * t ** 3) / 6, true, wx);
  }
  const EIb = BEAM.E * 1e6 * BEAM.I;
  if (cfg.front) for (let i = 0; i < nx; i++) { const a = id.get(`${i},0`), b = id.get(`${i + 1},0`); if (a !== undefined && b !== undefined) addBeam(a, b, 'x', EIb, 0, false, 0); }
  if (cfg.foot) for (let k = 0; k < nz; k++) { const a = id.get(`0,${k}`), b = id.get(`0,${k + 1}`); if (a !== undefined && b !== undefined) addBeam(a, b, 'z', FOOT.E * 1e6 * FOOT.I, 0, false, -1); }

  const K = new Float64Array(n * bw); // K[i*bw + (j-i)] für j >= i
  const add = (i: number, j: number, v: number) => { if (j < i) [i, j] = [j, i]; K[i * bw + (j - i)] += v; };
  const dofs = (e: (typeof elems)[number]) => {
    const bend = e.dir === 'x' ? 1 : 2, tors = e.dir === 'x' ? 2 : 1;
    return { wA: e.a * 3, bA: e.a * 3 + bend, tA: e.a * 3 + tors, wB: e.b * 3, bB: e.b * 3 + bend, tB: e.b * 3 + tors };
  };
  for (const e of elems) {
    const { wA, bA, tA, wB, bB, tB } = dofs(e);
    const L = e.L, c = e.EI / L ** 3;
    const kb = [[12, 6 * L, -12, 6 * L], [6 * L, 4 * L * L, -6 * L, 2 * L * L], [-12, -6 * L, 12, -6 * L], [6 * L, 2 * L * L, -6 * L, 4 * L * L]];
    const ix = [wA, bA, wB, bB];
    for (let p = 0; p < 4; p++) for (let q = p; q < 4; q++) add(ix[p], ix[q], c * kb[p][q]);
    if (e.GJ > 0) { const g = e.GJ / L; add(tA, tA, g); add(tB, tB, g); add(tA, tB, -g); }
  }
  // Auflager (starre Federn auf w)
  const big = 1e12;
  const supported: number[] = [];
  const fix = (q: number) => { add(q * 3, q * 3, big); supported.push(q); };
  nodes.forEach(([x, z], q) => {
    if (Math.abs(x - RIGHT_WALL_X) < h * 0.6 && z <= RIGHT_WALL_ZMAX + 1e-6) fix(q); // Wandleiste rechts
    if (z > 5.22 - h * 0.6 && x < 2.632 + 1e-6) fix(q); // Rückwand-Stückchen
    if (Math.abs(x - 2.532) < 1e-6 && BED_POSTS_Z.some((pz) => Math.abs(z - pz) < h * 0.6)) fix(q); // Bett-Ecken
    if (!cfg.foot && Math.abs(x - 2.532) < 1e-6 && (z < 3.67 || z > 5.14)) fix(q); // auf den Längsbalken-Enden (8 cm breit)
    if (cfg.front && Math.abs(z - 3.6) < 1e-6 && Math.abs(x - 3.572) < 1e-6) fix(q);
    if (cfg.slantLedgers) {
      const [A, B] = SLANT;
      const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L;
      const s = (x - A[0]) * ux + (z - A[1]) * uz, dist = Math.abs((x - A[0]) * uz - (z - A[1]) * ux);
      if (dist < h * 1.1 && ((s >= 0 && s <= DOOR.s0 - 0.07) || (s >= DOOR.s1 + 0.07 && s <= L))) fix(q);
    }
    if (cfg.post && Math.hypot(x - cfg.post[0], z - cfg.post[1]) < h * 0.75) fix(q);
  });
  if (cfg.edgeBeam) {
    // Balken auf der Platte entlang der Schräge, an beiden Wandenden aufgelagert: als Federn an den Randknoten
    const [A, B] = SLANT;
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L;
    const edge = nodes.map(([x, z], q) => ({ q, s: (x - A[0]) * ux + (z - A[1]) * uz, d: Math.abs((x - A[0]) * uz - (z - A[1]) * ux) })).filter((e) => e.d < h * 1.1 && e.s > 0 && e.s < L);
    const EIb2 = BEAM.E * 1e6 * BEAM.I;
    for (const e of edge) {
      // Steifigkeit eines beidseitig gelenkig gelagerten Balkens an der Stelle s
      const a = e.s, b = L - e.s;
      const k = (3 * EIb2 * L) / (a * a * b * b) / Math.max(1, edge.length / 6);
      add(e.q * 3, e.q * 3, k);
    }
  }
  // Drehfreiheitsgrade an Knoten ohne Steifigkeit stabilisieren
  for (let i = 0; i < n; i++) if (K[i * bw] === 0) K[i * bw] = 1;

  // Band-Cholesky
  for (let i = 0; i < n; i++) {
    let d = K[i * bw];
    for (let k = Math.max(0, i - bw + 1); k < i; k++) { const l = K[k * bw + (i - k)]; d -= l * l; }
    if (d <= 0) throw new Error('nicht positiv definit');
    d = Math.sqrt(d);
    K[i * bw] = d;
    for (let j = i + 1; j < Math.min(n, i + bw); j++) {
      let s = K[i * bw + (j - i)];
      for (let k = Math.max(0, j - bw + 1); k < i; k++) s -= K[k * bw + (i - k)] * K[k * bw + (j - k)];
      K[i * bw + (j - i)] = s / d;
    }
  }
  const solve = (f: Float64Array) => {
    const y = Float64Array.from(f);
    for (let i = 0; i < n; i++) { let s = y[i]; for (let k = Math.max(0, i - bw + 1); k < i; k++) s -= K[k * bw + (i - k)] * y[k]; y[i] = s / K[i * bw]; }
    for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let j = i + 1; j < Math.min(n, i + bw); j++) s -= K[i * bw + (j - i)] * y[j]; y[i] = s / K[i * bw]; }
    return y;
  };
  const area = (q: number) => {
    const [x, z] = nodes[q];
    const i = Math.round((x - x0) / h), k = Math.round((z - z0) / h);
    const fx = id.has(`${i - 1},${k}`) && id.has(`${i + 1},${k}`) ? h : h / 2;
    const fz = id.has(`${i},${k - 1}`) && id.has(`${i},${k + 1}`) ? h : h / 2;
    return fx * fz;
  };
  // Plattenmoment je m Breite und Balkenmoment
  const stress = (u: Float64Array) => {
    let sP = 0, sB = 0;
    for (const e of elems) {
      const { wA, bA, wB, bB } = dofs(e);
      const L = e.L, c = e.EI / L ** 3;
      const mA = c * (6 * L * u[wA] + 4 * L * L * u[bA] - 6 * L * u[wB] + 2 * L * L * u[bB]);
      const mB = c * (6 * L * u[wA] + 2 * L * L * u[bA] - 6 * L * u[wB] + 4 * L * L * u[bB]);
      const M = Math.max(Math.abs(mA), Math.abs(mB));
      if (e.plate) sP = Math.max(sP, (6 * (M / e.bwid)) / t ** 2 / 1e6);
      else sB = Math.max(sB, M / (e.bwid < 0 ? FOOT.W : BEAM.W) / 1e6);
    }
    return { sP, sB };
  };
  const gk = (board.rho * 9.81 * t + 0.15e3 * 0 + 120) ; // Platte + Matratze/Kissen ≈ 0,12 kN/m²
  const qk = 2000;
  const fq = new Float64Array(n), fg = new Float64Array(n);
  nodes.forEach((_, q) => { const A = area(q); fq[q * 3] = qk * A; fg[q * 3] = gk * A; });
  const uq = solve(fq), ug = solve(fg);
  const wq = Math.max(...nodes.map((_, q) => uq[q * 3])), wg = Math.max(...nodes.map((_, q) => ug[q * 3]));
  // ULS Fläche
  const uU = new Float64Array(n);
  for (let i = 0; i < n; i++) uU[i] = 1.35 * ug[i] + 1.5 * uq[i];
  const sU = stress(uU);
  // Einzellast: ungünstigste Stelle (jede 2. Knoten reicht)
  let worst = { w: 0, at: [0, 0] as V2, sP: 0, sB: 0 };
  nodes.forEach((p, q) => {
    if (supported.includes(q)) return;
    const f = new Float64Array(n);
    const [px, pz] = p;
    const near = nodes.map((r, j) => [j, Math.max(Math.abs(r[0] - px), Math.abs(r[1] - pz))] as const).filter(([, d]) => d < h * 1.01);
    for (const [j] of near) f[j * 3] = 2000 / near.length;
    const u = solve(f);
    const w = u[q * 3];
    if (w > worst.w) {
      const uu = new Float64Array(n); for (let i = 0; i < n; i++) uu[i] = 1.35 * ug[i] + 1.5 * u[i];
      const s = stress(uu);
      worst = { w, at: p, sP: s.sP, sB: s.sB };
    }
  });
  const fmd = (0.8 * board.fmk) / 1.3, fbd = (0.8 * BEAM.fmk) / 1.3;
  return {
    nodes: nodes.length, wq: wq * 1000, wg: wg * 1000, wQ: worst.w * 1000, at: worst.at,
    etaArea: sU.sP / fmd, etaPoint: Math.max(worst.sP / fmd, 0), etaBeam: Math.max(sU.sB, worst.sB) / fbd,
  };
}

console.log('Hochebene als Platte über der Tür – Trägerrost-Rechnung (4-cm-Raster)');
console.log('Lasten: qk = 2,0 kN/m² + Eigengewicht, Qk = 2,0 kN auf 12 × 12 cm an der ungünstigsten Stelle; γG = 1,35, γQ = 1,5; kmod = 0,8, γM = 1,3\n');
for (const cfg of CFGS) {
  console.log(`== ${cfg.name}`);
  for (const bd of BOARDS) {
    const r = run(bd, cfg);
    const ok = r.wQ <= 6 && r.etaArea <= 1 && r.etaPoint <= 1 && r.etaBeam <= 1;
    console.log(`  ${bd.name.padEnd(24)} w(2 kN/m²) ${r.wq.toFixed(1).padStart(5)} mm · w(2 kN Punkt) ${r.wQ.toFixed(1).padStart(5)} mm bei x ${(r.at[0] * 100).toFixed(0)} z ${(r.at[1] * 100).toFixed(0)} · Ausnutzung Platte ${(Math.max(r.etaArea, r.etaPoint) * 100).toFixed(0).padStart(3)} %${cfg.front || cfg.foot ? ` · Balken ${(r.etaBeam * 100).toFixed(0)} %` : ''} ${ok ? '✓' : '✗'}`);
  }
}

// ---------------------------------------------------------------------------
// Alternative: Netz (Loftnetz) – Seilnetz-Überschlag
// ---------------------------------------------------------------------------
{
  const hA = 235; // Aufhängehöhe in cm
  console.log(`\n== Alternative Netz (Loftnetz), Aufhängung ${hA} cm`);
  const Lx = 1.04, Lz = 1.3; // Spannweiten (Bett → Wand, Front → Schräge, gemittelt)
  const f = 0.15; // Durchhang unter Last (zusätzlich zum Leer-Durchhang)
  const q = 2.0; // kN/m² Fläche, je Richtung die Hälfte
  const Hx = ((q / 2) * Lx * Lx) / (8 * f), Hz = ((q / 2) * Lz * Lz) / (8 * f); // kN/m Randzug
  const P = 1.0 * 2.5; // Person 1 kN × Stoßfaktor 2,5 (Reinplumpsen)
  const HxP = ((P / 2) * Lx) / (4 * f), HzP = ((P / 2) * Lz) / (4 * f);
  console.log(`  Randzug aus Fläche 2 kN/m²: ${Hx.toFixed(2)} kN/m an Bettseite/Wand rechts, ${Hz.toFixed(2)} kN/m an Front/Schräge`);
  console.log(`  Einzellast 1 kN × 2,5 (Reinfallen), Durchhang ${f * 100} cm: ${HxP.toFixed(1)} kN bzw. ${HzP.toFixed(1)} kN Zug, verteilt auf ~3 Augenschrauben → je ~${(Math.max(HxP, HzP) / 3).toFixed(1)} kN`);
  const Te = (Hx * 1.55 ** 2) / (8 * 0.05);
  console.log(`  NUR Randseil an der Bettseite (1,55 m, 5 cm Stich): ${Te.toFixed(1)} kN Zug an jeder Bett-Fußsäule in 2,35 m Höhe → zu viel für eine 12×8-Säule`);
  const M = (Hx * 1.55 ** 2) / 8, sig = (M * 1e6) / ((80 * 120 ** 2) / 6);
  console.log(`  Mit Rahmenbalken 12×8 liegend an Bettseite und Front: Biegung ${sig.toFixed(1)} N/mm² (C24 ~14,8 zulässig), Auflagerkräfte ~${((Hx * 1.55) / 2).toFixed(1)} kN → Frontbalken leitet sie in die Wand ✓`);
  const low = hA - 6 - f * 100;
  console.log(`  Unterkante unter einer Person ≈ ${hA} − 6 − ${f * 100} = ${low.toFixed(0)} cm ${low > 210 ? '> Tür 210 cm ✓' : '≤ Tür 210 cm ✗ – höher hängen'}`);
  console.log('  Fazit: geht, braucht aber Rahmen an den freien Seiten + Augenschrauben (≥ 3 kN, Injektionsmörtel) – leichter und luftiger, aber nicht weniger Eigenbau als die Platte.');
}
