/**
 * Einstellungen der App (gerätebezogen, nicht je Projekt). Bisher: Erscheinungsbild.
 */
import { h, icon } from './dom';
import { I } from './icons';
import { THEME_OPTIONS, setThemeChoice, themeChoice } from './theme';

export function openSettings() {
  const overlay = h('div', { class: 'modal-backdrop', onclick: (e: Event) => { if (e.target === overlay) close(); } });
  const close = () => { overlay.remove(); window.removeEventListener('keydown', esc, true); };
  const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  window.addEventListener('keydown', esc, true);

  const current = themeChoice();
  const options = THEME_OPTIONS.map((opt) => {
    const input = h('input', { type: 'radio', name: 'theme', value: opt.id, id: `theme-${opt.id}`, checked: opt.id === current });
    input.addEventListener('change', () => { if (input.checked) setThemeChoice(opt.id); });
    return h('label', { class: 'theme-option', for: `theme-${opt.id}` },
      input,
      h('span', { class: `theme-swatch ${opt.id}`, 'aria-hidden': 'true' }, ...opt.swatches.map((c) => h('i', { style: { background: c } }))),
      h('span', { class: 'theme-text' }, h('strong', null, opt.label), h('small', null, opt.description)),
    );
  });

  overlay.append(h('div', { class: 'modal settings', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'settings-title' },
    h('div', { class: 'modal-head' }, h('h2', { id: 'settings-title' }, 'Einstellungen'), h('button', { class: 'icon-btn', 'aria-label': 'Schließen', onclick: close }, icon(I.x))),
    h('div', { class: 'modal-body' },
      h('fieldset', { class: 'theme-options' }, h('legend', null, 'Erscheinungsbild'), ...options),
      h('p', { class: 'hint' }, 'Gilt für dieses Gerät und alle Projekte. Die 3D-Ansicht behält ihr Tageslicht.'),
    ),
  ));
  document.body.append(overlay);
  (overlay.querySelector('input:checked') as HTMLInputElement | null)?.focus();
}
