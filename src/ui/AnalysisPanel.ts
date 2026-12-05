import type { Severity } from '../core/types';
import type { Planner } from '../scene/Planner';
import type { Report } from '../analysis/analysis';
import { SEVERITY_ORDER } from '../analysis/analysis';
import { clear, h, icon } from './dom';
import { section, toggleField } from './fields';
import { I } from './icons';

export const SEVERITY_ICON: Record<Severity, string> = { error: I.error, warn: I.warn, info: I.info, ok: I.check };

const cm = (m: number) => `${Math.round(m * 100)} cm`;

/** Analyse-Tab: Prüfliste, Warnungen, Heimkino, Ergonomie, Laufwege */
export class AnalysisPanel {
  readonly el = h('div', { class: 'analysis' });

  constructor(private p: Planner) {
    p.on('analysis', (r) => this.render(r));
    p.on('settings', () => p.report && this.render(p.report));
  }

  private render(r: Report) {
    const scroll = this.el.scrollTop;
    clear(this.el);
    const s = this.p.settings;
    const errors = r.warnings.filter((w) => w.severity === 'error').length;
    const warns = r.warnings.filter((w) => w.severity === 'warn').length;
    this.el.append(h('div', { class: 'summary' },
      h('div', { class: `sum-box ${errors ? 'error' : 'ok'}` }, h('b', null, String(errors)), h('span', null, 'Konflikte')),
      h('div', { class: `sum-box ${warns ? 'warn' : 'ok'}` }, h('b', null, String(warns)), h('span', null, 'Hinweise')),
      h('div', { class: 'sum-box' }, h('b', null, `${r.durationMs.toFixed(0)}`), h('span', null, 'ms Analyse')),
    ));

    // Prüfliste
    this.el.append(section('Prüfliste', [h('div', { class: 'checks' }, ...r.checks.map((c) => h('div', { class: `check ${c.severity}` }, icon(SEVERITY_ICON[c.severity]), h('span', { class: 'c-label' }, c.label), h('span', { class: 'c-value' }, c.value))))]));

    // Warnungen
    const sorted = [...r.warnings].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
    const byCat = new Map<string, typeof sorted>();
    for (const w of sorted) {
      if (!byCat.has(w.category)) byCat.set(w.category, []);
      byCat.get(w.category)!.push(w);
    }
    const warnBody: Node[] = [];
    for (const [cat, list] of byCat) {
      warnBody.push(h('div', { class: 'cat' }, cat));
      for (const w of list) {
        warnBody.push(h('button', {
          class: `issue ${w.severity} clickable`,
          onclick: () => { if (w.itemIds?.[0]) { this.p.select(w.itemIds[0]); } },
          title: w.itemIds?.length ? 'Objekt auswählen' : '',
        }, icon(SEVERITY_ICON[w.severity]), h('span', null, w.message)));
      }
    }
    if (!warnBody.length) warnBody.push(h('div', { class: 'issue ok' }, icon(I.check), h('span', null, 'Keine Konflikte gefunden.')));
    this.el.append(section('Konflikte & Hinweise', warnBody, { badge: String(r.warnings.length) }));

    // Heimkino
    const pr = r.projection;
    const cinema: Node[] = [];
    if (pr) {
      const rows: [string, string][] = [
        ['Projektionsfläche', `${cm(pr.rect.w)} × ${cm(pr.rect.h)} · ${pr.wallInfo}`],
      ];
      if (pr.lens) {
        rows.push(['Projektionsabstand', `${cm(pr.throwDistance ?? 0)} · benötigt ${pr.distanceRange ? `${cm(pr.distanceRange[0])}–${cm(pr.distanceRange[1])}` : '–'}`]);
        rows.push(['Projektionsverhältnis', `${pr.throwNeeded?.toFixed(2).replace('.', ',')} ${pr.fits === 'ok' ? '✓ im Zoombereich' : pr.fits === 'tooClose' ? '– zu nah' : '– zu weit'}`]);
        if (pr.actual) rows.push(['Tatsächliches Bild', `${cm(pr.actual.w)} × ${cm(pr.actual.h)}`]);
        if (pr.shiftV !== undefined) rows.push(['Lens Shift benötigt', `${Math.round((pr.shiftV ?? 0) * 100)} % V / ${Math.round((pr.shiftH ?? 0) * 100)} % H ${pr.shiftOk ? '✓' : '✗'} (max. ±${Math.round((pr.shiftVmax ?? 0) * 100)} % / ±${Math.round((pr.shiftHmax ?? 0) * 100)} %)`]);
        if (pr.maxWidth) rows.push(['Größtes Bild hier', `${cm(pr.maxWidth)} breit ≈ ${Math.round(pr.maxWidth / 0.8716 / 0.0254)}″ (16:9, Weitwinkel)`]);
        rows.push(['Lichtkegel', pr.blockedFraction > 0 ? `${Math.round(pr.blockedFraction * 100)} % verdeckt (${pr.blockers.join(', ')})` : 'frei']);
        if (pr.headShadows.length) rows.push(['Kopfschatten', pr.headShadows.join(', ')]);
      } else rows.push(['Beamer', 'nicht platziert']);
      cinema.push(table(rows));
      if (r.viewers.length) {
        cinema.push(h('div', { class: 'cat' }, 'Sichtachsen'));
        for (const v of r.viewers) {
          cinema.push(h('button', { class: `viewer ${v.severity} clickable`, onclick: () => this.p.select(v.itemId) },
            icon(SEVERITY_ICON[v.severity]),
            h('div', null,
              h('div', { class: 'v-title' }, v.label),
              h('div', { class: 'muted small' }, `${cm(v.distance)} Abstand · ${Math.round(v.hAngle)}° Sehwinkel · ${Math.round(v.offAxis)}° seitlich · ${Math.round(v.vAngle)}° vertikal · ${Math.round(v.visible * 100)} % sichtbar${v.blockers.length ? ` · verdeckt: ${v.blockers.join(', ')}` : ''}`),
            )));
        }
        cinema.push(h('p', { class: 'muted small' }, 'Richtwerte: Sehwinkel 30–40° (SMPTE/THX), seitlich < 20° ideal, < 35° akzeptabel.'));
      }
    } else cinema.push(h('p', { class: 'muted' }, 'Noch keine Projektionsfläche im Plan.'));
    cinema.push(h('div', { class: 'row-btns' }, h('button', { class: 'btn primary small', title: 'Beamer an die gegenüberliegende Wand, Bild so groß wie Zoom (TR 1,35) und Lens Shift (±96 %) es zulassen – ohne Kollisionen und mit freiem Lichtkegel', onclick: () => this.p.maximizeCinema() }, 'Bild maximieren')));
    cinema.push(h('p', { class: 'muted small' }, 'Epson EH-TW4400 laut Anleitung: 100″ (221 × 125 cm) bei 298–636 cm, Projektionsverhältnis 1,35–2,87, Lens Shift ±96 % vertikal / ±47 % horizontal.'));
    cinema.push(toggleField('Lichtkegel anzeigen', s.showBeam, (v) => this.p.setSettings({ showBeam: v })));
    cinema.push(toggleField('Sichtachsen anzeigen', s.showSightlines, (v) => this.p.setSettings({ showSightlines: v })));
    if (pr || this.p.plan.items.some((item) => item.visible && item.type === 'projector')) this.el.append(section('Heimkino', cinema));

    // Ergonomie
    const e = r.ergo;
    if (e) {
      const rows: [string, string][] = [
        ['Modus', e.standing ? 'Stehen' : 'Sitzen'],
        ['Tischhöhe', `${cm(e.height)} (empfohlen ≈ ${cm(e.recommended)})`],
      ];
      if (e.hasMonitor) rows.push(['Monitor-Oberkante', `${cm(e.monitorTop)} · Augenhöhe ≈ ${cm(e.eyeHeight)}`]);
      if (e.maxHeight > e.height || e.maxHeightLimiter) rows.push(['Max. Tischhöhe', `${cm(e.maxHeight)}${e.maxHeightLimiter ? ` – ${e.maxHeightLimiter}` : ''}`]);
      if (e.underBed) rows.push(['Unter dem Hochbett', e.underBed ? 'ja' : 'nein']);
      if (Number.isFinite(e.windowDistance)) rows.push(['Tageslicht', `${e.lightSide} · ${cm(e.windowDistance)} zum Fenster`]);
      rows.push(['Bewegungsfläche', cm(e.chairDepth)]);
      this.el.append(section('Arbeitsplatz', [table(rows)], { open: false }));
    }

    // Laufwege
    const paths: Node[] = [table(r.targets.map((t) => [t.label, t.reachable ? `${cm(t.width)}${t.need && t.width < t.need ? ' ⚠︎' : ''}` : 'nicht erreichbar']))];
    paths.push(toggleField('Laufweg-Heatmap', s.showHeatmap, (v) => this.p.setSettings({ showHeatmap: v })));
    paths.push(toggleField('Laufwege einblenden', s.showPaths, (v) => this.p.setSettings({ showPaths: v })));
    paths.push(h('p', { class: 'muted small' }, 'Die Breite gibt die engste Stelle auf dem jeweils breitesten Weg an. Hindernisse sind Bauteile unter 1 m Höhe. Grün ≥ 80 cm, gelb 60–80, orange 45–60, rot < 45, lila = nicht erreichbar.'));
    this.el.append(section('Laufwege', paths, { open: false }));
    this.el.scrollTop = scroll;
  }
}

function table(rows: [string, string][]) {
  return h('div', { class: 'kv' }, ...rows.flatMap(([k, v]) => [h('span', { class: 'k' }, k), h('span', { class: 'v' }, v)]));
}
