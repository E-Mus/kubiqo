import type { PlanState, Severity } from '../core/types';
import type { Planner } from '../scene/Planner';
import { analyzePlan, type Report } from '../analysis/analysis';
import { allWorldBoxes } from '../collision/collision';
import { buildCtx } from '../analysis/analysis';
import type { ResolvedRoom } from '../config/room';
import { leafSweep } from '../config/room';
import { PRESETS } from '../layouts/presets';
import { h, icon } from './dom';
import { I } from './icons';

const TYPE_COLOR: Record<string, string> = {
  loftBed: '#d9b48c', desk: '#c79a68', officeChair: '#6b6b70', kallax: '#e9e7e2', couch: '#e7dccb', armchair: '#d8c3a2',
  coffeeTable: '#b08a5e', sideboard: '#a5805a', wardrobe: '#f2f0eb', bookshelf: '#c79a68', projector: '#ffffff', screen: '#ffffff',
  rug: '#f0ead9', floorLamp: '#ffcf9a', deskLamp: '#2a2a2c', hammock: '#b4552f', sofaElement: '#b9c3a2', plant: '#5f8f58',
  chest: '#6b4a2e', crateShelf: '#d8bf94', windowCurtain: '#eee6d6', trafficCone: '#ff5a14', cableDrum: '#cfb083', pallet: '#dcc195',
  beerCrate: '#c0221c', scaffoldShelf: '#a99a85', barrel: '#1d4f9c', roadSign: '#d71920', workLight: '#f0b400', streetBarrier: '#d71920', warningLight: '#ffb000', platform: '#d9b48c', ledStrip: '#b04dff',
};

/** Kleine Draufsicht als SVG */
export function planThumb(plan: PlanState, room: ResolvedRoom, w = 180) {
  const b = room.bounds;
  const pad = 0.08;
  const sx = (b.maxX - b.minX) + 2 * pad, sz = (b.maxZ - b.minZ) + 2 * pad;
  const hgt = (w * sz) / sx;
  const X = (x: number) => ((x - b.minX + pad) / sx) * w;
  const Z = (z: number) => ((z - b.minZ + pad) / sz) * hgt;
  const poly = room.polygon.map((p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`).join(' ');
  const ctx = buildCtx(room, 1.8);
  const parts: string[] = [`<polygon points="${poly}" fill="#2a2a2d" stroke="#d0cbc2" stroke-width="2.2"/>`];
  for (const op of room.openings) {
    const s = room.segments[op.segment];
    const a = [s.a[0] + s.dir[0] * op.start, s.a[1] + s.dir[1] * op.start], e = [s.a[0] + s.dir[0] * op.end, s.a[1] + s.dir[1] * op.end];
    parts.push(`<line x1="${X(a[0])}" y1="${Z(a[1])}" x2="${X(e[0])}" y2="${Z(e[1])}" stroke="${op.id === 'entryDoor' ? '#8e8e93' : '#64d2ff'}" stroke-width="3.2"/>`);
    for (const l of op.leaves) {
      if (!l.checkCollision) continue;
      const sw = leafSweep(l, 6).map((p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`).join(' ');
      parts.push(`<polygon points="${sw}" fill="#64d2ff" fill-opacity=".12" stroke="#64d2ff" stroke-opacity=".4" stroke-width=".6"/>`);
    }
  }
  const items = [...plan.items].sort((a, c) => (a.type === 'rug' ? -1 : c.type === 'rug' ? 1 : 0));
  for (const it of items) {
    if (!it.visible) continue;
    const boxes = it.type === 'rug' ? [] : allWorldBoxes({ ...plan, items: [it] }, ctx);
    if (it.type === 'rug') {
      const W = (it.params.width as number) / 2, D = (it.params.shape === 'round' ? (it.params.width as number) : (it.params.depth as number)) / 2;
      const c = Math.cos(it.rot), s2 = Math.sin(it.rot);
      const pts = [[-W, -D], [W, -D], [W, D], [-W, D]].map(([x, z]) => [it.x + x * c + z * s2, it.z - x * s2 + z * c]);
      parts.push(`<polygon points="${pts.map((p) => `${X(p[0])},${Z(p[1])}`).join(' ')}" fill="${TYPE_COLOR.rug}" fill-opacity=".18"/>`);
      continue;
    }
    for (const bx of boxes) {
      if (bx.yMin > 2.6) continue;
      const pts = bx.corners.map((p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`).join(' ');
      const col = TYPE_COLOR[it.type] ?? '#aaa';
      const op = it.type === 'loftBed' ? (bx.tag === 'Matratze' || bx.tag === 'Lattenrost' ? 0.12 : 0.85) : 0.75;
      parts.push(`<polygon points="${pts}" fill="${col}" fill-opacity="${op}" stroke="#111" stroke-opacity=".35" stroke-width=".4"/>`);
    }
  }
  return `<svg viewBox="0 0 ${w} ${hgt.toFixed(0)}" width="${w}" height="${hgt.toFixed(0)}" xmlns="http://www.w3.org/2000/svg">${parts.join('')}</svg>`;
}

const SEV_RANK: Record<Severity, number> = { error: 0, warn: 1, info: 2, ok: 3 };

export function openCompare(p: Planner) {
  const cols: { id: string; title: string; plan: PlanState; kind: 'preset' | 'saved' | 'current'; load: () => void }[] = [
    { id: 'current', title: 'Aktueller Stand', plan: p.plan, kind: 'current', load: () => {} },
    ...(p.isCustomProject ? [] : PRESETS.map((pr) => ({ id: pr.id, title: `${pr.letter} · ${pr.name}`, plan: pr.build(), kind: 'preset' as const, load: () => p.loadPreset(pr.id) }))),
    ...p.variants.map((v) => ({ id: v.id, title: v.name, plan: v.plan, kind: 'saved' as const, load: () => p.loadVariant(v.id) })),
  ];
  const reports: Report[] = cols.map((c) => analyzePlan(c.plan, p.room, { userHeight: p.settings.userHeight, rightHanded: p.settings.rightHanded }));
  const checkIds: { id: string; label: string }[] = [];
  for (const r of reports) for (const c of r.checks) if (!checkIds.find((x) => x.id === c.id)) checkIds.push({ id: c.id, label: c.label });

  const overlay = h('div', { class: 'modal-backdrop', onclick: (e: Event) => { if (e.target === overlay) close(); } });
  const close = () => { overlay.remove(); window.removeEventListener('keydown', esc); };
  const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  window.addEventListener('keydown', esc);

  const table = h('table', { class: 'compare' });
  const head = h('tr', null, h('th', { class: 'sticky' }, ''), ...cols.map((c, i) => {
    const errs = reports[i].warnings.filter((w) => w.severity === 'error').length;
    const warns = reports[i].warnings.filter((w) => w.severity === 'warn').length;
    return h('th', null,
      h('div', { class: 'cmp-title' }, c.title),
      h('div', { class: 'cmp-thumb', html: planThumb(c.plan, p.room, 170) }),
      h('div', { class: 'cmp-meta' }, h('span', { class: errs ? 'tag error' : 'tag ok' }, `${errs} Konflikte`), h('span', { class: warns ? 'tag warn' : 'tag ok' }, `${warns} Hinweise`)),
      c.kind !== 'current' ? h('button', { class: 'btn small', onclick: () => { c.load(); close(); } }, 'Laden') : h('span', { class: 'muted small' }, 'geöffnet'),
    );
  }));
  table.append(h('thead', null, head));
  const body = h('tbody');
  for (const ck of checkIds) {
    const cells = reports.map((r) => r.checks.find((c) => c.id === ck.id));
    // beste Variante je Zeile hervorheben
    let best = -1, bestScore = -Infinity;
    cells.forEach((c, i) => {
      if (!c) return;
      const score = (3 - SEV_RANK[c.severity]) * 1000 + (c.sort ?? 0);
      if (i > 0 && score > bestScore) { bestScore = score; best = i; }
    });
    body.append(h('tr', null, h('td', { class: 'sticky rowlabel' }, ck.label), ...cells.map((c, i) => h('td', { class: `cell ${c?.severity ?? ''} ${i === best ? 'best' : ''}` }, c ? c.value : '–'))));
  }
  table.append(body);

  const modal = h('div', { class: 'modal wide' },
    h('div', { class: 'modal-head' }, h('h2', null, 'Varianten vergleichen'), h('span', { class: 'muted small' }, 'Alle Varianten werden mit derselben Raumgeometrie und Analyse geprüft. ★ = beste Variante je Kriterium.'), h('button', { class: 'icon-btn', onclick: close }, icon(I.x))),
    h('div', { class: 'modal-body scroll-x' }, table),
  );
  overlay.append(modal);
  document.body.append(overlay);
}

export function openSaveDialog(p: Planner) {
  const overlay = h('div', { class: 'modal-backdrop' });
  const input = h('input', { class: 'txt big', value: p.plan.origin && p.variants.find((v) => v.id === p.plan.origin) ? `${p.plan.name} (Kopie)` : `Meine Variante ${p.variants.length + 1}` }) as HTMLInputElement;
  const close = () => overlay.remove();
  const save = () => { const n = input.value.trim(); if (n) { p.saveVariant(n); close(); } };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') close(); });
  overlay.append(h('div', { class: 'modal' },
    h('div', { class: 'modal-head' }, h('h2', null, 'Variante speichern'), h('button', { class: 'icon-btn', onclick: close }, icon(I.x))),
    h('div', { class: 'modal-body' },
      h('label', { class: 'field-label' }, 'Name'), input,
      h('p', { class: 'muted small' }, 'Gespeichert im LocalStorage dieses Browsers. Für Backups: JSON-Export in der Toolbar.'),
      h('div', { class: 'row-btns end' }, h('button', { class: 'btn', onclick: close }, 'Abbrechen'), h('button', { class: 'btn primary', onclick: save }, 'Speichern')),
    ),
  ));
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
  setTimeout(() => { input.focus(); input.select(); }, 10);
}
