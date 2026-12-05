import type { PlanState, Severity } from '../core/types';
import type { Planner } from '../scene/Planner';
import { analyzePlan, type Report } from '../analysis/analysis';
import { h, icon } from './dom';
import { I } from './icons';
import { openPdfReport } from './PdfReport';

import { planThumb } from '../report/preview';

const SEV_RANK: Record<Severity, number> = { error: 0, warn: 1, info: 2, ok: 3 };

export function openCompare(p: Planner) {
  const cols: { id: string; title: string; plan: PlanState; kind: 'saved' | 'current'; load: () => void }[] = [
    { id: 'current', title: 'Aktueller Stand', plan: p.plan, kind: 'current', load: () => {} },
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
    h('div', { class: 'modal-head compare-head' },
      h('h2', null, 'Varianten vergleichen'),
      h('span', { class: 'muted small' }, 'Alle Varianten werden mit derselben Raumgeometrie und Analyse geprüft. ★ = beste Variante je Kriterium.'),
      h('button', { class: 'btn', onclick: () => { close(); openPdfReport(p, 'comparison'); } }, icon(I.download), 'PDF-Bericht'),
      h('button', { class: 'icon-btn', 'aria-label': 'Schließen', onclick: close }, icon(I.x)),
    ),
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
