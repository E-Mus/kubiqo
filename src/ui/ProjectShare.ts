import { makeProjectLink, readProjectLink } from '../core/projectShare';
import type { Planner } from '../scene/Planner';
import { h } from './dom';

function shareDialog(title: string, ...content: HTMLElement[]) {
  const dialog = h('dialog', { class: 'modal share-dialog', 'aria-labelledby': 'share-dialog-title' },
    h('div', { class: 'modal-head' }, h('h2', { id: 'share-dialog-title' }, title)),
    h('div', { class: 'modal-body' }, ...content),
  );
  dialog.addEventListener('keydown', (event) => event.stopPropagation());
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

export async function openProjectShare(planner: Planner) {
  const status = h('p', { class: 'small muted', role: 'status' }, 'Projektlink wird vorbereitet …');
  const link = h('input', { class: 'txt', readonly: true, 'aria-label': 'Projektlink', hidden: true });
  const copy = h('button', { type: 'button', class: 'btn', disabled: true, onclick: async () => {
    try {
      await navigator.clipboard.writeText(link.value);
      status.textContent = 'Projektlink kopiert.';
    } catch {
      link.select();
      status.textContent = 'Der Projektlink ist markiert und kann kopiert werden.';
    }
  } }, 'Link kopieren');
  const model = h('button', { type: 'button', class: 'btn', onclick: async () => {
    model.disabled = true;
    status.textContent = '3D-Modell wird exportiert …';
    try {
      await planner.exportGlb();
      status.textContent = '3D-Modell exportiert.';
    } catch (error) {
      console.error('GLB konnte nicht exportiert werden.', error);
      status.textContent = 'Das 3D-Modell konnte nicht exportiert werden.';
    } finally { model.disabled = false; }
  } }, '3D-Modell als GLB');
  const close = h('button', { type: 'button', class: 'btn', onclick: () => dialog.close() }, 'Schließen');
  const dialog = shareDialog('Projekt teilen und exportieren',
    h('p', { class: 'small muted' }, 'Der Link enthält den Grundriss, die Einrichtung und die Varianten dieses Projekts.'),
    link, status, h('div', { class: 'row-btns end' }, close, model, copy),
  );
  try {
    link.value = await makeProjectLink(planner.projectExport(), location.href);
    link.hidden = false;
    copy.disabled = false;
    status.textContent = '';
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Der Projektlink konnte nicht erstellt werden.';
  }
}

export async function importSharedProject(importProject: (text: string) => void, showError: (message: string) => void) {
  const hash = location.hash;
  const previous = document.querySelector<HTMLDialogElement>('dialog[data-share-import][open]');
  if (previous?.dataset.shareImport === hash) return;
  previous?.close();
  const clearLink = () => {
    if (location.hash === hash) history.replaceState(history.state, '', location.pathname + location.search);
  };
  try {
    const { project, text } = await readProjectLink(hash);
    if (location.hash !== hash) return;
    const dismiss = h('button', { type: 'button', class: 'btn', onclick: () => dialog.close() }, 'Schließen');
    const accept = h('button', { type: 'button', class: 'btn primary', onclick: () => {
      dialog.close();
      importProject(text);
    } }, 'Als Projekt importieren');
    const name = project.projectName || project.plan.name || 'Geteiltes Projekt';
    const dialog = shareDialog('Geteiltes Projekt',
      h('p', { class: 'small' }, `„${name}“ als eigenes Projekt hinzufügen?`),
      h('div', { class: 'row-btns end' }, dismiss, accept),
    );
    dialog.dataset.shareImport = hash;
    dialog.addEventListener('close', clearLink, { once: true });
  } catch {
    showError('Der Projektlink konnte nicht gelesen werden.');
    clearLink();
  }
}
