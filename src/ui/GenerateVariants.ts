import type { ResolvedRoom } from '../config/room';
import type { GeneratedVariant, GeneratorRequest } from '../generator/generate';
import type { GeneratorWorkerMessage } from '../generator/worker';
import type { Planner } from '../scene/Planner';
import { planThumb } from '../report/preview';
import { openCompare } from './Compare';
import { h, icon } from './dom';
import { I } from './icons';
import './generateVariants.css';

const TEMPLATES: ReadonlyArray<[GeneratorRequest['template'], string]> = [
  ['current', 'Aktuelle Möbel'],
  ['bedroom', 'Schlafzimmer'],
  ['office', 'Arbeitszimmer'],
  ['living', 'Wohnzimmer'],
  ['shared', 'WG-Zimmer'],
];

function weightControl(label: string, value: number) {
  const input = h('input', { type: 'range', min: 0, max: 10, step: 1, value });
  const output = h('span', { 'aria-hidden': 'true', class: 'generate-weight__value' }, String(value));
  input.addEventListener('input', () => { output.textContent = input.value; });
  return { input, element: h('label', { class: 'generate-weight' }, h('span', null, label), input, output) };
}

function closeButton(action: () => void) {
  return h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Schließen', onclick: action }, icon(I.x));
}

function previewVariant(parent: HTMLDialogElement, variant: GeneratedVariant, room: ResolvedRoom) {
  const preview = h('dialog', { class: 'modal generate-preview', 'aria-labelledby': 'generate-preview-title' });
  preview.append(
    h('div', { class: 'modal-head' },
      h('h2', { id: 'generate-preview-title' }, variant.plan.name),
      closeButton(() => preview.close()),
    ),
    h('div', { class: 'modal-body' },
      h('div', {
        class: 'generate-preview__plan',
        role: 'img',
        'aria-label': `Draufsicht für ${variant.plan.name}`,
        html: planThumb(variant.plan, room, 385),
      }),
    ),
  );
  preview.addEventListener('keydown', (event) => event.stopPropagation());
  preview.addEventListener('close', () => preview.remove(), { once: true });
  parent.append(preview);
  preview.showModal();
}

function availableName(planner: Planner, base: string) {
  const used = new Set(planner.variants.map((variant) => variant.name));
  let name = base;
  for (let suffix = 2; used.has(name); suffix++) name = `${base} (${suffix})`;
  return name;
}

export function openGenerateVariants(planner: Planner) {
  const existing = document.querySelector<HTMLDialogElement>('.generate-variants-dialog[open]');
  if (existing) return;
  const dialog = h('dialog', { class: 'modal generate-variants-dialog', 'aria-labelledby': 'generate-variants-title' });
  const source = h('select', { id: 'generate-variants-source', class: 'sel' }, ...TEMPLATES.map(([value, name]) => h('option', { value }, name)));
  const count = h('select', { id: 'generate-variants-count', class: 'sel' }, ...[2, 3, 4, 5, 6].map((value) => h('option', { value: String(value), selected: value === 4 }, value)));
  const space = weightControl('Freie Fläche', 5);
  const daylight = weightControl('Fensternaher Arbeitsplatz', 5);
  const seating = weightControl('Sitzplätze', 5);
  const constraints = h('p', { class: 'generate-note muted' });
  const resume = h('button', { type: 'submit', class: 'btn primary' }, 'Vorschläge suchen');
  const cancel = h('button', { type: 'button', class: 'btn', hidden: true, onclick: abort }, 'Suche abbrechen');
  const compare = h('button', {
    type: 'button',
    class: 'btn',
    hidden: true,
    onclick: () => {
      dialog.close();
      openCompare(planner);
    },
  }, icon(I.columns), 'Gespeicherte Varianten vergleichen');
  const status = h('p', { class: 'generate-status', role: 'status' });
  const progress = h('progress', { class: 'generate-progress', max: 1, value: 0, hidden: true, 'aria-label': 'Fortschritt der Variantensuche' });
  const results = h('div', { class: 'generate-results', 'aria-label': 'Vorgeschlagene Varianten', role: 'region' });
  const controls = h('fieldset', { class: 'generate-controls' },
    h('legend', null, 'Ausgangslage'),
    h('div', { class: 'generate-source' },
      h('div', { class: 'generate-field' }, h('label', { for: source.id }, 'Möblierung'), source),
      h('div', { class: 'generate-field' }, h('label', { for: count.id }, 'Anzahl Vorschläge'), count),
    ),
    constraints,
    h('div', { class: 'generate-weights', role: 'group', 'aria-label': 'Schwerpunkte' }, space.element, daylight.element, seating.element),
  );
  const form = h('form', { class: 'modal-body', onsubmit: (event: Event) => { event.preventDefault(); start(); } },
    controls, progress, status,
    h('div', { class: 'generate-actions' }, resume, cancel, compare),
    results,
  );
  dialog.append(
    h('div', { class: 'modal-head' },
      h('h2', { id: 'generate-variants-title' }, 'Varianten vorschlagen'),
      closeButton(() => dialog.close()),
    ),
    form,
  );

  let worker: Worker | undefined;
  let roomForResults: ResolvedRoom | undefined;
  const stopProjectListener = planner.on('project', () => dialog.close());
  const stopRoomListener = planner.on('room', () => dialog.close());
  dialog.addEventListener('keydown', (event) => event.stopPropagation());
  dialog.addEventListener('close', () => {
    terminate();
    stopProjectListener();
    stopRoomListener();
    dialog.remove();
  }, { once: true });

  function terminate() {
    worker?.terminate();
    worker = undefined;
  }

  function updateControls() {
    const visible = planner.plan.items.filter((item) => item.visible);
    const locked = visible.filter((item) => item.locked).length;
    const usesCurrent = source.value === 'current';
    const noMovableFurniture = usesCurrent && visible.length === locked;
    const lockedText = locked === 1 ? '1 gesperrtes Möbel bleibt an seinem Platz.'
      : locked > 1 ? `${locked} gesperrte Möbel bleiben an ihrem Platz.` : '';
    const emptyText = noMovableFurniture ? 'Wähle eine Vorlage oder stelle bewegliche Möbel bereit.' : '';
    constraints.textContent = [lockedText, emptyText].filter(Boolean).join(' ');
    constraints.hidden = !constraints.textContent;
    controls.disabled = !!worker;
    resume.disabled = !!worker || noMovableFurniture;
    cancel.hidden = !worker;
    progress.hidden = !worker;
    results.setAttribute('aria-busy', String(!!worker));
  }

  function abort() {
    terminate();
    status.textContent = 'Suche abgebrochen.';
    updateControls();
    resume.focus();
  }

  function showResult(variant: GeneratedVariant, room: ResolvedRoom) {
    const title = h('h3', null, variant.plan.name);
    let savedId: string | undefined;
    const load = h('button', { class: 'btn', type: 'button', hidden: true, onclick: () => {
      if (!savedId || planner.room !== roomForResults) return;
      dialog.close();
      planner.loadVariant(savedId);
    } }, 'Laden');
    const save = h('button', { class: 'btn primary', type: 'button', onclick: () => {
      if (savedId || planner.room !== roomForResults) return;
      const name = availableName(planner, variant.plan.name);
      savedId = planner.saveVariant(name, variant.plan);
      title.textContent = name;
      save.textContent = 'Gespeichert';
      save.disabled = true;
      load.hidden = false;
      load.setAttribute('aria-label', `${name} laden`);
      compare.hidden = false;
      status.textContent = `„${name}“ wurde als Variante gespeichert.`;
      load.focus();
    }, 'aria-label': `${variant.plan.name} als Variante speichern` }, icon(I.save), 'Speichern');
    const thumb = h('button', {
      class: 'generate-result__thumb', type: 'button', 'aria-label': `Grundriss für ${variant.plan.name} vergrößern`,
      onclick: () => previewVariant(dialog, variant, room),
      html: planThumb(variant.plan, room, 210),
    });
    return h('article', { class: 'generate-result' },
      h('div', { class: 'generate-result__title' }, title, h('span', { class: 'generate-result__score' }, `${Math.round(variant.score)} / 100 Punkte`)),
      thumb,
      h('ul', { class: 'generate-result__reasons' }, ...variant.reasons.map((reason) => h('li', null, reason))),
      h('div', { class: 'generate-result__actions' }, save, load),
    );
  }

  function fail(error: unknown) {
    console.error('Die Variantensuche ist fehlgeschlagen.', error);
    terminate();
    status.textContent = 'Die Suche konnte nicht abgeschlossen werden. Starte sie erneut.';
    updateControls();
    resume.focus();
  }

  function start() {
    if (worker || resume.disabled) return;
    const room = planner.room;
    const template = source.value as GeneratorRequest['template'];
    const request: GeneratorRequest = {
      room,
      plan: planner.plan,
      settings: { userHeight: planner.settings.userHeight, rightHanded: planner.settings.rightHanded },
      template,
      count: Number(count.value),
      weights: { space: space.input.valueAsNumber, daylight: daylight.input.valueAsNumber, seating: seating.input.valueAsNumber },
      seed: crypto.getRandomValues(new Uint32Array(1))[0],
    };
    roomForResults = room;
    results.replaceChildren();
    status.textContent = 'Passende Anordnungen werden gesucht …';
    progress.value = 0;
    try {
      const operation = new Worker(new URL('../generator/worker.ts', import.meta.url), { type: 'module' });
      worker = operation;
      operation.onmessage = ({ data }: MessageEvent<GeneratorWorkerMessage>) => {
        if (worker !== operation) return;
        if (data.type === 'progress') {
          progress.value = data.progress;
          return;
        }
        if (data.type === 'error') {
          fail(data.message);
          return;
        }
        terminate();
        if (data.variants.length) {
          results.append(...data.variants.map((variant) => showResult(variant, room)));
          status.textContent = data.variants.length === 1 ? '1 Vorschlag gefunden.'
            : `${data.variants.length} Vorschläge gefunden.`;
          if (data.variants.length < request.count) status.textContent += ' Weitere ausreichend unterschiedliche Anordnungen wurden in dieser Suche nicht gefunden.';
        } else {
          status.textContent = 'Für diese Auswahl wurde keine konfliktfreie, ausreichend andere Anordnung gefunden. Wähle eine andere Vorlage oder prüfe Platzbedarf und gesperrte Möbel.';
        }
        updateControls();
        if (document.activeElement === cancel || document.activeElement === document.body) {
          (results.querySelector('button') ?? resume).focus();
        }
      };
      operation.onerror = (error) => { if (worker === operation) fail(error.message); };
      operation.onmessageerror = () => { if (worker === operation) fail('Die Antwort des Web Workers konnte nicht gelesen werden.'); };
      operation.postMessage(request);
      updateControls();
      cancel.focus();
    } catch (error) {
      fail(error);
    }
  }

  source.addEventListener('change', updateControls);
  document.body.append(dialog);
  updateControls();
  dialog.showModal();
  source.focus();
}
