import type { ItemState, Params } from '../core/types';
import type { Planner } from '../scene/Planner';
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
  private issues = h('div', { class: 'item-issues' });

  constructor(private p: Planner) {
    p.on('selection', () => this.render());
    p.on('plan', () => this.refreshValues());
    p.on('analysis', () => this.renderIssues());
    this.render();
  }

  private render() {
    clear(this.el);
    this.current = this.p.selection;
    const it = this.p.getItem(this.current);
    if (!it) {
      this.el.append(h('div', { class: 'empty' },
        icon(I.cursor, 'ic big'),
        h('p', null, 'Kein Objekt ausgewählt.'),
        h('p', { class: 'muted' }, 'Klicke ein Möbel im Raum oder in der Szene an. Ziehen verschiebt, R dreht um 15°, Shift+R um 90°, ⌘D dupliziert.'),
      ));
      return;
    }
    const def = getDef(it.type);
    const ctx = this.p.ctx;
    const custom = this.p.roomConfig.layout === 'custom';
    const head = h('div', { class: 'props-head' },
      icon(FURNITURE_ICONS[it.type] ?? I.box, 'ic type-ic'),
      h('div', { class: 'props-title' },
        h('input', { class: 'name-input', value: it.name, onchange: (e: Event) => this.p.updateItem(it.id, { name: (e.target as HTMLInputElement).value || def.defaultName }) }),
        h('div', { class: 'muted small' }, def.label, custom ? null : def.owned ? ' · vorhanden' : ' · geplant'),
      ),
    );
    const actions = h('div', { class: 'props-actions' },
      btn(I.rotL, 'Um 90° drehen (Shift+R)', () => this.p.rotateSelected(90)),
      btn(I.focus, 'Fokussieren (F, Doppelklick)', () => this.p.focusItem(it.id)),
      btn(I.copy, 'Duplizieren (⌘D)', () => this.p.duplicate(it.id)),
      btn(it.visible ? I.eye : I.eyeOff, it.visible ? 'Ausblenden' : 'Einblenden', () => this.p.updateItem(it.id, { visible: !it.visible }), it.visible ? '' : 'on'),
      btn(it.locked ? I.lock : I.unlock, it.locked ? 'Entsperren' : 'Sperren', () => { this.p.updateItem(it.id, { locked: !it.locked }); this.render(); }, it.locked ? 'on' : ''),
      btn(I.trash, 'Entfernen (Entf)', () => this.p.remove(it.id), 'danger'),
    );
    this.el.append(head, actions, this.issues);

    const autoY = def.resolveY?.(it.params, ctx) ?? null;
    const live = (patch: Partial<ItemState>) => this.p.updateItem(it.id, patch, { live: true });
    const done = () => this.p.endEdit();
    const tx = numberField('X (von links)', it.x, 'cm', { step: 0.005, onInput: (v) => live({ x: v }), onChange: (v) => { live({ x: v }); done(); }, disabled: it.locked });
    const tz = numberField(custom ? 'Z (von oben)' : 'Y (vom Fenster)', it.z, 'cm', { step: 0.005, onInput: (v) => live({ z: v }), onChange: (v) => { live({ z: v }); done(); }, disabled: it.locked });
    const ty = numberField(autoY !== null ? 'Höhe (automatisch)' : 'Höhe über Boden', effectiveY(it, ctx), 'cm', { step: 0.005, min: 0, max: 3, disabled: autoY !== null || it.locked, onInput: (v) => live({ y: v }), onChange: (v) => { live({ y: v }); done(); } });
    const tr = numberField('Drehung', (it.rot * 180) / Math.PI, 'deg', { step: 1, disabled: it.locked || (it.type === 'projector' && !!it.params.autoAim), onInput: (v) => live({ rot: (v * Math.PI) / 180 }), onChange: (v) => { live({ rot: (v * Math.PI) / 180 }); done(); } });
    this.transform = { x: tx, z: tz, y: ty, r: tr };
    this.el.append(section('Position', [h('div', { class: 'grid2' }, tx, tz, ty, tr)]));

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
    const it = this.p.getItem(this.current);
    if (!it) { if (this.current) this.render(); return; }
    this.transform.x?.setValue(it.x);
    this.transform.z?.setValue(it.z);
    this.transform.y?.setValue(effectiveY(it, this.p.ctx));
    this.transform.r?.setValue((it.rot * 180) / Math.PI);
  }

  private renderIssues() {
    clear(this.issues);
    const r = this.p.report;
    const id = this.current;
    if (!r || !id) return;
    const list = r.warnings.filter((w) => w.itemIds?.includes(id) && w.severity !== 'ok');
    if (!list.length) {
      this.issues.append(h('div', { class: 'issue ok' }, icon(I.check), h('span', null, 'Keine Konflikte für dieses Objekt.')));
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
