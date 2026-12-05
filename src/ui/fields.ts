import { h, parseNum } from './dom';

export type Unit = 'cm' | 'deg' | 'in' | '' | '%' | 'm' | 'h';

const factor = (u: Unit) => (u === 'cm' ? 100 : 1);
const suffix: Record<Unit, string> = { cm: 'cm', deg: '°', in: '″', '': '', '%': '%', m: 'm', h: 'Uhr' };

function decimals(step: number) {
  const s = String(step);
  return s.includes('.') ? s.split('.')[1].length : 0;
}

export interface NumberOpts {
  min?: number;
  max?: number;
  step?: number;
  slider?: boolean;
  assumption?: boolean;
  hint?: string;
  disabled?: boolean;
  format?: (v: number) => string;
  onInput?: (v: number) => void;
  onChange?: (v: number) => void;
}

/** Zahlenfeld: Werte intern in Metern (bei unit 'cm'), Anzeige in cm */
export function numberField(label: string, value: number, unit: Unit, o: NumberOpts = {}) {
  const f = factor(unit);
  const step = (o.step ?? 0.01) * f;
  const dec = Math.min(2, decimals(step));
  const show = (v: number) => (Math.round(v * f * 10 ** dec) / 10 ** dec).toFixed(dec).replace('.', ',');
  const input = h('input', { class: 'num', type: 'text', inputmode: 'decimal', value: show(value), disabled: o.disabled, title: o.hint ?? '' }) as HTMLInputElement;
  let slider: HTMLInputElement | null = null;
  const commit = (raw: number, final: boolean) => {
    if (!Number.isFinite(raw)) return;
    let v = raw / f;
    if (o.min !== undefined) v = Math.max(o.min, v);
    if (o.max !== undefined) v = Math.min(o.max, v);
    if (final) input.value = show(v);
    if (slider) slider.value = String(v);
    if (final) o.onChange?.(v); else o.onInput?.(v);
  };
  input.addEventListener('input', () => {
    const v = parseNum(input.value);
    if (Number.isFinite(v)) commit(v, false);
  });
  input.addEventListener('change', () => commit(parseNum(input.value), true));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { input.blur(); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const cur = parseNum(input.value);
      const m = e.shiftKey ? 10 : 1;
      const nv = cur + (e.key === 'ArrowUp' ? step : -step) * m;
      input.value = show(nv / f);
      commit(nv, true);
    }
  });
  // Ziehen am Label verändert den Wert (wie in Figma)
  const lab = h('label', { class: 'field-label' + (o.assumption ? ' assumption' : ''), title: (o.assumption ? 'Annahme – bitte nachmessen. ' : '') + (o.hint ?? '') }, label, o.assumption ? h('span', { class: 'badge-a' }, 'A') : null);
  lab.addEventListener('pointerdown', (e) => {
    if (o.disabled) return;
    const start = e.clientX, v0 = parseNum(input.value);
    lab.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const nv = v0 + Math.round((ev.clientX - start) / 3) * step;
      input.value = show(nv / f);
      commit(nv, false);
    };
    const up = () => {
      lab.removeEventListener('pointermove', move);
      lab.removeEventListener('pointerup', up);
      commit(parseNum(input.value), true);
    };
    lab.addEventListener('pointermove', move);
    lab.addEventListener('pointerup', up);
  });
  const wrap = h('div', { class: 'field' + (o.slider ? ' has-slider' : '') }, lab, h('div', { class: 'num-wrap' }, input, h('span', { class: 'unit' }, suffix[unit])));
  if (o.slider && o.min !== undefined && o.max !== undefined) {
    slider = h('input', { class: 'slider', type: 'range', min: String(o.min), max: String(o.max), step: String(o.step ?? 0.01), value: String(value), disabled: o.disabled }) as HTMLInputElement;
    slider.addEventListener('input', () => { const v = parseFloat(slider!.value); input.value = show(v); o.onInput?.(v); });
    slider.addEventListener('change', () => o.onChange?.(parseFloat(slider!.value)));
    wrap.append(slider);
  }
  (wrap as unknown as { setValue: (v: number) => void }).setValue = (v: number) => {
    if (document.activeElement === input) return;
    input.value = show(v);
    if (slider) slider.value = String(v);
  };
  return wrap as HTMLDivElement & { setValue: (v: number) => void };
}

export function selectField(label: string, value: string, options: { value: string; label: string }[], onChange: (v: string) => void, o: { assumption?: boolean; hint?: string } = {}) {
  const sel = h('select', { class: 'sel', 'aria-label': label, onchange: (e: Event) => onChange((e.target as HTMLSelectElement).value) }, ...options.map((op) => h('option', { value: op.value, selected: op.value === value }, op.label)));
  return h('div', { class: 'field' }, h('label', { class: 'field-label' + (o.assumption ? ' assumption' : ''), title: o.hint ?? '' }, label, o.assumption ? h('span', { class: 'badge-a' }, 'A') : null), sel);
}

export function toggleField(label: string, value: boolean, onChange: (v: boolean) => void, o: { hint?: string; assumption?: boolean } = {}) {
  const inp = h('input', { type: 'checkbox', checked: value, onchange: (e: Event) => onChange((e.target as HTMLInputElement).checked) });
  return h('label', { class: 'toggle-row', title: o.hint ?? '' }, h('span', { class: 'field-label' + (o.assumption ? ' assumption' : '') }, label, o.assumption ? h('span', { class: 'badge-a' }, 'A') : null), h('span', { class: 'switch' }, inp, h('span', { class: 'knob' })));
}

export function textField(label: string, value: string, onChange: (v: string) => void, o: { hint?: string } = {}) {
  const inp = h('input', { class: 'txt', type: 'text', value, onchange: (e: Event) => onChange((e.target as HTMLInputElement).value) });
  return h('div', { class: 'field' }, h('label', { class: 'field-label', title: o.hint ?? '' }, label), inp, o.hint ? h('div', { class: 'hint' }, o.hint) : null);
}

export function section(title: string, body: (Node | null)[], o: { open?: boolean; badge?: string; actions?: Node[] } = {}) {
  const det = h('details', { class: 'section', open: o.open !== false });
  det.append(h('summary', null, h('span', { class: 'sec-title' }, title), o.badge ? h('span', { class: 'sec-badge' }, o.badge) : null, ...(o.actions ?? [])));
  det.append(h('div', { class: 'sec-body' }, ...body));
  return det;
}
