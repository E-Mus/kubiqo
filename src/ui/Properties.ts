import type { ItemMetadata, ItemState, Params } from '../core/types';
import { ITEM_META_LIMITS, normalizeItemMetadata } from '../core/store';
import type { GapSide, Planner } from '../scene/Planner';
import { getDef } from '../furniture/registry';
import type { ParamDef } from '../furniture/types';
import { effectiveY } from '../collision/collision';
import { clear, h, icon } from './dom';
import { numberField, section, selectField, textField, toggleField } from './fields';
import { FURNITURE_ICONS, I } from './icons';
import { SEVERITY_ICON } from './AnalysisPanel';

/** Rechte Seitenleiste: Eigenschaften des gewählten Objekts */
export class PropertiesPanel {
  readonly el = h('div', { class: 'props' });
  private current: string | null = null;
  private transform: { x?: ReturnType<typeof numberField>; z?: ReturnType<typeof numberField>; y?: ReturnType<typeof numberField>; r?: ReturnType<typeof numberField> } = {};
  private gapFields = new Map<GapSide, ReturnType<typeof numberField>>();
  private metadataInputs?: Record<keyof ItemMetadata, HTMLInputElement | HTMLTextAreaElement>;
  private issues = h('div', { class: 'item-issues' });

  constructor(private p: Planner) {
    p.on('selection', () => this.render());
    p.on('plan', () => this.refreshValues());
    p.on('analysis', () => {
      this.renderIssues();
      if (this.gapFields.size) for (const gap of this.p.selectionDistances()) this.gapFields.get(gap.side)?.setValue(gap.metres);
    });
    this.render();
  }

  private render() {
    clear(this.el);
    this.current = this.p.selection;
    this.transform = {};
    this.metadataInputs = undefined;
    this.gapFields.clear();
    if (this.p.selectionIds.length > 1) {
      this.renderMultiple();
      return;
    }
    const it = this.p.getItem(this.current);
    if (!it) {
      this.el.append(h('div', { class: 'empty' },
        icon(I.cursor, 'ic big'),
        h('p', null, 'Kein Objekt ausgewählt.'),
        h('p', { class: 'muted' }, 'Wähle Möbel im Raum oder in der Szene. Mit ⇧ und einem Klick oder Ziehen auf freier Fläche erweiterst du die Auswahl.'),
      ));
      return;
    }
    const def = getDef(it.type);
    const ctx = this.p.ctx;
    const head = h('div', { class: 'props-head' },
      icon(FURNITURE_ICONS[it.type] ?? I.box, 'ic type-ic'),
      h('div', { class: 'props-title' },
        h('input', { class: 'name-input', value: it.name, onchange: (e: Event) => this.p.updateItem(it.id, { name: (e.target as HTMLInputElement).value || def.defaultName }) }),
        h('div', { class: 'muted small' }, def.label),
      ),
    );
    const actions = h('div', { class: 'props-actions' },
      btn(I.rotL, 'Um 90° drehen (Shift+R)', () => this.p.rotateSelected(90)),
      btn(I.focus, 'Fokussieren (F, Doppelklick)', () => this.p.focusItem(it.id)),
      btn(I.copy, 'Duplizieren (⌘D)', () => this.p.duplicate(it.id)),
      h('button', { class: 'btn small', type: 'button', onclick: () => this.p.copySelection() }, 'Kopieren'),
      btn(it.visible ? I.eye : I.eyeOff, it.visible ? 'Ausblenden' : 'Einblenden', () => this.p.updateItem(it.id, { visible: !it.visible }), it.visible ? '' : 'on'),
      btn(it.locked ? I.lock : I.unlock, it.locked ? 'Entsperren' : 'Sperren', () => { this.p.updateItem(it.id, { locked: !it.locked }); this.render(); }, it.locked ? 'on' : ''),
      btn(I.trash, 'Entfernen (Entf)', () => this.p.remove(it.id), 'danger'),
    );
    this.el.append(head, actions, this.issues);
    this.el.append(this.metadataSection(it));

    const autoY = def.resolveY?.(it.params, ctx) ?? null;
    const live = (patch: Partial<ItemState>) => this.p.updateItem(it.id, patch, { live: true });
    const done = () => this.p.endEdit();
    const tx = numberField('X (von links)', it.x, 'cm', { step: 0.005, onInput: (v) => live({ x: v }), onChange: (v) => { live({ x: v }); done(); }, disabled: it.locked });
    const tz = numberField('Z (nach unten im Grundriss)', it.z, 'cm', { step: 0.005, onInput: (v) => live({ z: v }), onChange: (v) => { live({ z: v }); done(); }, disabled: it.locked });
    const ty = numberField(autoY !== null ? 'Höhe (automatisch)' : 'Höhe über Boden', effectiveY(it, ctx), 'cm', { step: 0.005, min: 0, max: 3, disabled: autoY !== null || it.locked, onInput: (v) => live({ y: v }), onChange: (v) => { live({ y: v }); done(); } });
    const tr = numberField('Drehung', (it.rot * 180) / Math.PI, 'deg', { step: 1, disabled: it.locked || (it.type === 'projector' && !!it.params.autoAim), onInput: (v) => live({ rot: (v * Math.PI) / 180 }), onChange: (v) => { live({ rot: (v * Math.PI) / 180 }); done(); } });
    this.transform = { x: tx, z: tz, y: ty, r: tr };
    this.el.append(section('Position', [h('div', { class: 'grid2' }, tx, tz, ty, tr)]));
    const gapNames: Record<GapSide, string> = { left: 'Links', right: 'Rechts', front: 'Vor dem Möbel', back: 'Hinter dem Möbel' };
    for (const gap of this.p.selectionDistances()) {
      const field = numberField(gapNames[gap.side], gap.metres, 'cm', {
        step: 0.001, min: 0, disabled: it.locked, onChange: (value) => this.p.setSelectionDistance(gap.side, value),
      });
      this.gapFields.set(gap.side, field);
    }
    if (this.gapFields.size) this.el.append(section('Abstände am Möbel', [
      h('div', { class: 'grid2' }, ...this.gapFields.values()),
    ], { open: false }));

    // Schnellwahl-Varianten
    if (def.variants?.length) {
      const groups = new Map<string, typeof def.variants>();
      for (const v of def.variants) {
        if (v.when && !v.when(it.params)) continue;
        if (!groups.has(v.group)) groups.set(v.group, []);
        groups.get(v.group)!.push(v);
      }
      const body: Node[] = [];
      for (const [g, list] of groups) {
        body.push(h('div', { class: 'cat' }, g));
        body.push(h('div', { class: 'variant-chips' }, ...list.map((v) => {
          const active = Object.entries(v.params).every(([k, val]) => it.params[k] === val);
          return h('button', { class: `chip ${active ? 'on' : ''}`, title: v.description ?? '', onclick: () => { this.p.updateItem(it.id, { params: v.params }); this.render(); } }, v.label);
        })));
      }
      this.el.append(section('Varianten', body));
    }

    // Parametergruppen
    const groups = new Map<string, ParamDef[]>();
    for (const pd of def.params) {
      if (pd.showIf && !pd.showIf(it.params)) continue;
      const g = pd.group ?? 'Parameter';
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g)!.push(pd);
    }
    const summary = def.summary?.(it.params) ?? [];
    if (summary.length) this.el.append(h('div', { class: 'props-summary small' }, ...summary.map((line) => h('div', null, line))));
    for (const [g, list] of groups) {
      const fields = list.map((pd) => this.paramField(it, pd));
      this.el.append(section(g, [h('div', { class: list.every((x) => x.type === 'number' && !(x as { slider?: boolean }).slider) ? 'grid2' : 'stack' }, ...fields)], { open: g !== 'Konstruktion' && g !== 'Absturzsicherung' }));
    }
    this.el.append(h('p', { class: 'muted small desc' }, def.description));
    if (def.params.some((param) => param.assumption)) {
      this.el.append(h('p', { class: 'muted small desc' }, h('span', { class: 'badge-a' }, 'A'), ' = Annahme, noch nicht gemessen.'));
    }
    this.renderIssues();
  }

  private metadataSection(item: ItemState) {
    const price = h('input', { class: 'txt', type: 'text', inputmode: 'decimal', maxlength: 18 });
    const url = h('input', { class: 'txt', type: 'url', maxlength: ITEM_META_LIMITS.url, placeholder: 'https://' });
    const note = h('textarea', { class: 'txt item-note', maxlength: ITEM_META_LIMITS.note, rows: 3 });
    const inputs = { price, url, note };
    this.metadataInputs = inputs;
    this.refreshMetadata(item);
    for (const key of ['price', 'url', 'note'] as const) {
      const input = inputs[key];
      input.addEventListener('input', () => input.setCustomValidity(''));
      input.addEventListener('change', () => {
        const raw = input.value.trim();
        const value = key === 'price' && raw ? (/^\d+(?:[,.]\d{1,2})?$/.test(raw) ? Number(raw.replace(',', '.')) : NaN) : raw || undefined;
        try {
          const current = this.p.getItem(item.id);
          if (!current) return;
          const meta = normalizeItemMetadata({ ...current.meta, [key]: value }, true);
          this.p.updateItem(item.id, { meta });
        } catch {
          input.setCustomValidity(key === 'url' ? 'Gib eine vollständige Adresse mit http:// oder https:// ein.' : 'Gib einen gültigen Preis in Euro ein.');
          input.reportValidity();
        }
      });
    }
    const field = (label: string, input: HTMLInputElement | HTMLTextAreaElement) => h('label', { class: 'field' },
      h('span', { class: 'field-label' }, label), input);
    return section('Produktdaten', [h('div', { class: 'stack' },
      field('Preis (€)', price), field('Produktlink', url), field('Notiz', note)),
    ], { open: Boolean(item.meta) });
  }

  private refreshMetadata(item: ItemState) {
    if (!this.metadataInputs) return;
    const { price, url, note } = this.metadataInputs;
    if (document.activeElement !== price) price.value = item.meta?.price?.toString().replace('.', ',') ?? '';
    if (document.activeElement !== url) url.value = item.meta?.url ?? '';
    if (document.activeElement !== note) note.value = item.meta?.note ?? '';
  }

  private renderMultiple() {
    const items = this.p.selectionIds.flatMap((id) => {
      const item = this.p.getItem(id);
      return item ? [item] : [];
    });
    const locked = items.some((item) => item.locked);
    const groups = new Set(items.flatMap(({ groupId }) => groupId ? [groupId] : []));
    const alreadyGrouped = groups.size === 1 && items.every((item) => item.groupId === items[0].groupId);
    const canAlign = !locked && this.p.arrangementCount >= 2;
    const canDistribute = !locked && this.p.arrangementCount >= 3;
    const command = (label: string, onclick: () => void, disabled = false) => h('button', {
      type: 'button', class: 'btn small', onclick, disabled,
    }, label);
    this.el.append(h('div', { class: 'props-head' }, icon(I.layers, 'ic type-ic'),
      h('strong', null, alreadyGrouped ? `Gruppe · ${items.length} Objekte` : `${items.length} Objekte ausgewählt`)),
    h('div', { class: 'props-actions multi-actions' },
      command('Gruppieren', () => this.p.groupSelected(), alreadyGrouped),
      command('Gruppe lösen', () => this.p.ungroupSelected(), !groups.size),
      command('Kopieren', () => this.p.copySelection()),
      command('Duplizieren', () => this.p.duplicate()),
      command('Entfernen', () => this.p.remove(), locked),
    ), this.issues);
    this.el.append(section('Ausrichten und verteilen', [
      h('div', { class: 'row-btns' },
        command('Links', () => this.p.arrangeSelected('x', 'min'), !canAlign),
        command('X-Mitte', () => this.p.arrangeSelected('x', 'center'), !canAlign),
        command('Rechts', () => this.p.arrangeSelected('x', 'max'), !canAlign)),
      h('div', { class: 'row-btns' },
        command('Oben', () => this.p.arrangeSelected('z', 'min'), !canAlign),
        command('Z-Mitte', () => this.p.arrangeSelected('z', 'center'), !canAlign),
        command('Unten', () => this.p.arrangeSelected('z', 'max'), !canAlign)),
      h('div', { class: 'row-btns' },
        command('Gleichmäßig in X', () => this.p.arrangeSelected('x', 'distribute'), !canDistribute),
        command('Gleichmäßig in Z', () => this.p.arrangeSelected('z', 'distribute'), !canDistribute)),
      locked ? h('p', { class: 'muted small' }, 'Entsperre die Möbel in der Szenenübersicht, um die Auswahl zu verschieben.') : null,
    ]));
    this.renderIssues();
  }

  private paramField(it: ItemState, pd: ParamDef) {
    const def = getDef(it.type);
    // Abhängige Felder (showIf) und die Zusammenfassung nach diskreten Änderungen neu aufbauen
    const dependent = def.params.some((x) => x.showIf) || !!def.summary;
    const set = (v: Params[string], live = false) => {
      const extra = live ? {} : def.onParamChange?.(pd.key, v, it.params) ?? {};
      this.p.updateItem(it.id, { params: { ...extra, [pd.key]: v } }, { live });
      if (dependent && !live) this.render();
    };
    const v = it.params[pd.key];
    switch (pd.type) {
      case 'number':
        return numberField(pd.label, v as number, pd.unit, {
          min: pd.min, max: pd.max, step: pd.step, slider: pd.slider, assumption: pd.assumption, hint: pd.hint, disabled: it.locked,
          onInput: (x) => set(pd.unit === '' ? Math.round(x / pd.step) * pd.step : x, true),
          onChange: (x) => { set(pd.unit === '' ? Math.round(x / pd.step) * pd.step : x, true); this.p.endEdit(); if (def.summary) this.updateSummary(it.id); },
        });
      case 'select':
        return selectField(pd.label, v as string, pd.options, (x) => set(x), { assumption: pd.assumption, hint: pd.hint });
      case 'boolean':
        return toggleField(pd.label, v as boolean, (x) => set(x), { hint: pd.hint, assumption: pd.assumption });
      case 'text':
        return textField(pd.label, v as string, (x) => set(x), { hint: pd.hint });
    }
  }

  /** Zusammenfassung nach Zahlenänderungen aktualisieren, ohne das Panel neu aufzubauen (Fokus bleibt) */
  private updateSummary(id: string) {
    const it = this.p.getItem(id);
    const el = this.el.querySelector('.props-summary');
    if (!it || !el) return;
    clear(el as HTMLElement);
    for (const line of getDef(it.type).summary?.(it.params) ?? []) el.append(h('div', null, line));
  }

  private refreshValues() {
    if (this.p.selectionIds.length > 1) { this.render(); return; }
    const it = this.p.getItem(this.current);
    if (!it) { if (this.current) this.render(); return; }
    this.transform.x?.setValue(it.x);
    this.transform.z?.setValue(it.z);
    this.transform.y?.setValue(effectiveY(it, this.p.ctx));
    this.transform.r?.setValue((it.rot * 180) / Math.PI);
    this.refreshMetadata(it);
  }

  private renderIssues() {
    clear(this.issues);
    const r = this.p.report;
    const ids = new Set(this.p.selectionIds);
    if (!r || !ids.size) return;
    const list = r.warnings.filter((w) => w.itemIds?.some((id) => ids.has(id)) && w.severity !== 'ok');
    if (!list.length) {
      this.issues.append(h('div', { class: 'issue ok' }, icon(I.check), h('span', null, ids.size === 1 ? 'Keine Konflikte für dieses Objekt.' : 'Keine Konflikte in der Auswahl.')));
      return;
    }
    for (const w of list.slice(0, 8)) {
      this.issues.append(h('div', { class: `issue ${w.severity}` }, icon(SEVERITY_ICON[w.severity]), h('span', null, w.message)));
    }
  }
}

function btn(svg: string, title: string, on: () => void, cls = '') {
  return h('button', { class: `icon-btn ${cls}`, title, onclick: on }, icon(svg));
}
