import { download } from '../core/store';
import type { ReportVariantInput } from '../report/model';
import type { Planner } from '../scene/Planner';
import { h, icon } from './dom';
import { I } from './icons';

type ReportMode = 'comparison' | 'variant';

export function openPdfReport(planner: Planner, initialMode: ReportMode = 'variant') {
  const projectName = planner.projectName;
  const current: ReportVariantInput = { id: 'current', name: `Aktueller Stand · ${planner.plan.name}`, plan: planner.plan };
  const saved = planner.variants.map((variant) => ({ id: `saved:${variant.id}`, name: variant.name, plan: variant.plan }));
  const choices = [current, ...saved];
  const origin = planner.variants.find((variant) => variant.id === planner.plan.origin);
  const sameAsSaved = origin && JSON.stringify(origin.plan.items) === JSON.stringify(current.plan.items);
  let running: AbortController | undefined;

  const dialog = h('dialog', { class: 'modal pdf-dialog', 'aria-labelledby': 'pdf-report-title' });
  const mode = h('select', { id: 'pdf-document', class: 'sel' },
    h('option', { value: 'variant', selected: initialMode === 'variant' || choices.length < 2 }, 'Variantendossier'),
    h('option', { value: 'comparison', selected: initialMode === 'comparison' && choices.length >= 2, disabled: choices.length < 2 }, 'Variantenvergleich'),
  );
  const variant = h('select', { id: 'pdf-variant', class: 'sel' }, ...choices.map((choice) =>
    h('option', { value: choice.id }, choice.name)));
  if (sameAsSaved) variant.value = `saved:${origin.id}`;
  const single = h('div', { class: 'pdf-field' }, h('label', { for: variant.id }, 'Variante'), variant);
  const checks = choices.map((choice) => ({
    choice,
    input: h('input', { type: 'checkbox', checked: choice.id !== current.id || !sameAsSaved }),
  }));
  const comparison = h('fieldset', { class: 'pdf-choices' },
    h('legend', null, 'Varianten auswählen'),
    ...checks.map(({ choice, input }) => h('label', { class: 'pdf-check' }, input, h('span', null, choice.name))),
  );
  const base = h('select', { id: 'pdf-base-variant', class: 'sel' }, ...choices.map((choice) =>
    h('option', { value: choice.id }, choice.name)));
  if (sameAsSaved) base.value = `saved:${origin.id}`;
  const baseField = h('div', { class: 'pdf-field' }, h('label', { for: base.id }, 'Basis für Änderungen'), base);
  const author = h('input', { id: 'pdf-author', class: 'sel', maxlength: 100, type: 'text' });
  const withImages = h('input', { type: 'checkbox', checked: true });
  const heatmap = h('input', { type: 'checkbox', checked: true });
  const daylight = h('input', { type: 'checkbox', checked: true });
  const appendix = h('input', { type: 'checkbox', checked: true });
  const sections = h('fieldset', { class: 'pdf-choices' }, h('legend', null, 'Abschnitte'),
    h('label', { class: 'pdf-check' }, withImages, '3D-Ansichten einbetten'),
    h('label', { class: 'pdf-check' }, heatmap, 'Flächen-Heatmaps'),
    h('label', { class: 'pdf-check' }, daylight, 'Tageslichtstudie'),
    h('label', { class: 'pdf-check' }, appendix, 'Kennzahlen und Detailtabellen'),
  );
  const status = h('p', { class: 'small pdf-status', role: 'status' });
  const error = h('p', { class: 'small pdf-error', role: 'alert', hidden: true });
  const close = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Schließen', onclick: () => dialog.close() }, icon(I.x));
  const submit = h('button', { type: 'submit', class: 'btn primary' }, icon(I.download), 'PDF herunterladen');
  const cancel = h('button', { type: 'button', class: 'btn', onclick: () => {
    if (running) running.abort();
    else dialog.close();
  } }, 'Schließen');
  const update = () => {
    const comparing = mode.value === 'comparison';
    const busy = running !== undefined;
    comparison.hidden = !comparing;
    comparison.disabled = busy;
    baseField.hidden = !comparing;
    base.disabled = busy;
    Array.from(base.options).forEach((option, index) => { option.disabled = !checks[index].input.checked; });
    if (base.selectedOptions[0]?.disabled) base.value = checks.find(({ input }) => input.checked)?.choice.id ?? '';
    single.hidden = comparing;
    variant.disabled = busy;
    mode.disabled = busy;
    author.disabled = busy;
    sections.disabled = busy;
    submit.disabled = busy || (comparing && checks.filter(({ input }) => input.checked).length < 2);
    cancel.textContent = busy ? 'Abbrechen' : 'Schließen';
  };
  mode.addEventListener('change', update);
  comparison.addEventListener('change', update);
  dialog.addEventListener('keydown', (event) => event.stopPropagation());
  dialog.addEventListener('close', () => {
    running?.abort();
    dialog.remove();
  });

  async function exportPdf() {
    if (running || submit.disabled) return;
    const reportMode = mode.value as ReportMode;
    const selected = reportMode === 'comparison'
      ? checks.filter(({ input }) => input.checked).map(({ choice }) => choice)
      : choices.filter((choice) => choice.id === variant.value);
    const includeImages = withImages.checked;
    const reportSections = { heatmap: heatmap.checked, daylight: daylight.checked, appendix: appendix.checked };
    const controller = new AbortController();
    const { signal } = controller;
    running = controller;
    error.hidden = true;
    status.textContent = 'Bericht wird vorbereitet …';
    update();

    try {
      const room = structuredClone(planner.room);
      const { userHeight, rightHanded, dayOfYear, year } = planner.settings;
      const settings = { userHeight, rightHanded, dayOfYear, year };
      const variants = structuredClone(selected);
      const [modelModule, pdfModule] = await Promise.all([import('../report/model'), import('../report/pdf')]);
      signal.throwIfAborted();
      const model = modelModule.buildReportModel(projectName, room, settings, variants, new Date(), {
        author: author.value, baseId: base.value,
      });
      let renderings;
      if (includeImages) {
        const { renderReportImages } = await import('../report/render');
        renderings = await renderReportImages(
          planner.viewport, planner.mats, model, settings, variants, reportMode === 'variant', signal,
          (done, total) => {
            status.textContent = `3D-Ansichten erstellt · ${done} von ${total}`;
            planner.requestRender();
          },
        );
      }
      signal.throwIfAborted();
      status.textContent = 'PDF wird gesetzt …';
      const pdf = await pdfModule.generateReportPdf(model, reportMode, renderings, reportSections);
      signal.throwIfAborted();
      const title = reportMode === 'comparison' ? 'Variantenvergleich' : `Dossier-${variants[0].name}`;
      const filename = `${projectName}-${title}`.replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 144);
      download(`${filename}-${model.date.toISOString().slice(0, 10)}.pdf`, pdf, 'application/pdf');
      planner.emit('toast', { text: 'PDF erstellt', kind: 'ok' });
      dialog.close();
    } catch (reason) {
      if (signal.aborted) {
        status.textContent = 'PDF-Erzeugung abgebrochen.';
      } else {
        console.error('PDF konnte nicht erstellt werden', reason);
        status.textContent = '';
        error.hidden = false;
        error.textContent = 'Das PDF konnte nicht erstellt werden.';
      }
    } finally {
      running = undefined;
      update();
      planner.requestRender();
    }
  }

  const form = h('form', { class: 'modal-body', onsubmit: (event: Event) => {
    event.preventDefault();
    void exportPdf();
  } },
    h('div', { class: 'pdf-field' }, h('label', { for: mode.id }, 'Dokument'), mode),
    single, comparison, baseField, sections,
    h('div', { class: 'pdf-field' }, h('label', { for: author.id }, 'Bearbeitet von (optional)'), author),
    h('p', { class: 'small muted pdf-status' }, 'A4 Hochformat · Maßstabszeichnungen bei 100 % drucken.'),
    status, error,
    h('div', { class: 'row-btns end' }, cancel, submit),
  );
  dialog.append(h('div', { class: 'modal-head' },
    h('h2', { id: 'pdf-report-title' }, 'PDF-Bericht'), close,
  ), form);
  document.body.append(dialog);
  update();
  dialog.showModal();
}
