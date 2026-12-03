import { EXAMPLE_PROJECTS } from '../projects/examples';
import { mapWallToShape, PROJECT_LIMITS, projectPolygon, projectWalls, validateProjectSetup, type ProjectOpening, type ProjectSetup, type ProjectSummary } from '../core/projects';
import { signedArea } from '../core/math2d';
import { clear, h, icon } from './dom';
import { I } from './icons';
import { ProjectPlanPreview } from './ProjectPlanPreview';
import { legalLinks } from './Legal';
import './projects.css';

export interface ProjectActions {
  list: () => ProjectSummary[];
  open: (id: string) => void | string;
  create: (setup: ProjectSetup) => void | string;
  duplicate: (id: string, name: string) => void | string;
  rename: (id: string, name: string) => void | string;
  editRoom: (id: string, setup: ProjectSetup) => void | string;
  getRoom: (id: string) => ProjectSetup | undefined;
  remove: (id: string) => void | string | Promise<void | string>;
  addExample: (exampleId: string) => void | string;
}

const STEPS = ['Grundriss', 'Türen & Fenster', 'Einrichtung'];
const TEMPLATES: { id: ProjectSetup['template']; label: string; details: string; glyph: string }[] = [
  { id: 'empty', label: 'Leerer Raum', details: 'Du fügst die Möbel selbst hinzu.', glyph: I.box },
  { id: 'bedroom', label: 'Schlafzimmer', details: 'Bett, Nachttisch und Kleiderschrank', glyph: I.bed },
  { id: 'living', label: 'Wohnzimmer', details: 'Sofa, Couchtisch und Stehleuchte', glyph: I.sofa },
  { id: 'office', label: 'Arbeitszimmer', details: 'Schreibtisch, Bürostuhl und Regal', glyph: I.desk },
];
const formatNumber = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const NAME_LENGTH = 80;

function glyph(svg: string) {
  const el = icon(svg);
  el.setAttribute('aria-hidden', 'true');
  return el;
}

function button(text: string, action: () => void, style = '', svg?: string) {
  return h('button', { type: 'button', class: `project-btn ${style}`, onclick: action }, svg && glyph(svg), text);
}

function openingName(kind: ProjectOpening['kind']) {
  return kind === 'door' ? 'Tür' : 'Fenster';
}

export class ProjectsUI {
  readonly el = h('button', {
    class: 'project-switch', type: 'button', 'aria-haspopup': 'dialog',
    onclick: () => this.show(),
  }, glyph(I.home), h('span', { class: 'project-switch__body' },
    h('span', { class: 'project-switch__label' }, 'Projekte'),
    h('span', { class: 'project-switch__name' }, 'Raumplaner'),
  ));

  private readonly dialog = h('dialog', { class: 'project-dialog', 'aria-labelledby': 'projects-title' });
  private readonly preview = new ProjectPlanPreview();
  private draft?: ProjectSetup;
  private editing?: string;
  private step = 0;
  private selectedOpening = -1;

  constructor(private readonly actions: ProjectActions) {
    // Keep global planner shortcuts from acting behind the modal.
    this.dialog.addEventListener('keydown', (event) => event.stopPropagation());
    this.dialog.addEventListener('click', (event) => { if (event.target === this.dialog) this.dialog.close(); });
    document.body.append(this.dialog);
    this.refresh();
  }

  refresh() {
    const active = this.actions.list().find((project) => project.active);
    this.el.querySelector('.project-switch__name')!.textContent = active?.name ?? 'Raumplaner';
    const label = active ? `Projekte öffnen · ${active.name}` : 'Projekte öffnen';
    this.el.setAttribute('aria-label', label);
    this.el.title = label;
  }

  show() {
    this.draft = undefined;
    this.editing = undefined;
    const projects = this.actions.list();
    const error = this.errorBox();
    const head = this.head('Projekte', 'Öffne einen Raum oder lege ein neues Projekt an.');
    const cards = h('ul', { class: 'project-list', 'aria-label': 'Gespeicherte Projekte' });
    for (const project of projects) {
      const meta = `${formatNumber.format(project.area)} m² · ${project.itemCount} ${project.itemCount === 1 ? 'Objekt' : 'Objekte'}`;
      const open = button(project.active ? 'Weiter planen' : 'Öffnen', () => {
        const result = project.active ? undefined : this.actions.open(project.id);
        if (result) this.showErrors(error, [result]);
        else this.finish();
      }, project.active ? 'primary' : '');
      open.setAttribute('aria-label', `${project.active ? 'Weiter planen' : 'Öffnen'} · ${project.name}`);
      const manage = (label: string, action: () => void) => {
        const el = button(label, action, 'subtle');
        el.setAttribute('aria-label', `${label} · ${project.name}`);
        return el;
      };
      cards.append(h('li', { class: `project-card${project.active ? ' current' : ''}` },
        h('div', { class: 'project-card__mark' }, glyph(project.isLegacy ? I.home : I.iso)),
        h('div', { class: 'project-card__body' },
          h('h3', null, project.name),
          h('p', null, meta, project.isLegacy ? ' · WG-Grundriss' : ''),
          h('div', { class: 'project-card__actions' },
            manage('Umbenennen', () => this.showNameForm(project, 'rename')),
            manage('Duplizieren', () => this.showNameForm(project, 'duplicate')),
            !project.isLegacy && manage('Raum bearbeiten', () => this.editRoom(project.id)),
            projects.length > 1 && manage('Löschen', async () => {
              if (!confirm(`„${project.name}“ mit allen Varianten löschen? Das lässt sich nicht rückgängig machen.`)) return;
              const result = await this.actions.remove(project.id);
              if (result) this.showErrors(error, [result]);
              else if (this.dialog.open) this.show();
            }),
          ),
        ),
        open,
      ));
    }

    const examples = h('ul', { class: 'project-list project-examples', 'aria-label': 'Beispielprojekte' },
      ...EXAMPLE_PROJECTS.map((example) => {
        const add = button('Hinzufügen', () => {
          const result = this.actions.addExample(example.id);
          if (result) this.showErrors(error, [result]);
          else this.finish();
        }, '', I.plus);
        add.setAttribute('aria-label', `Hinzufügen · ${example.name}`);
        return h('li', { class: 'project-card example' },
          h('div', { class: 'project-card__mark' }, glyph(I.iso)),
          h('div', { class: 'project-card__body' }, h('h3', null, example.name), h('p', null, example.description)),
          add,
        );
      }));

    this.present(head,
      h('div', { class: 'project-scroll project-dashboard' }, cards, error,
        h('h3', { class: 'project-section-title' }, 'Beispielprojekte'),
        h('p', { class: 'project-guidance' }, 'Fügt eine neue Kopie hinzu. Deine Projekte bleiben unverändert.'),
        examples),
      h('div', { class: 'project-footer' }, button('Schließen', () => this.dialog.close(), 'subtle'),
        legalLinks('legal-links project-legal'),
        button('Neues Projekt', () => this.start(), 'primary', I.plus)),
    );
  }

  editActiveRoom() {
    const active = this.actions.list().find((project) => project.active);
    if (active && !active.isLegacy) this.editRoom(active.id);
  }

  private editRoom(id: string) {
    const setup = this.actions.getRoom(id);
    if (setup) this.start(setup, id);
  }

  private start(existing?: ProjectSetup, id?: string) {
    this.draft = existing ? structuredClone(existing) : {
      name: '', width: 400, length: 500, height: 260, shape: 'rectangle', template: 'empty', openings: [],
    };
    this.editing = id;
    this.step = 0;
    this.selectedOpening = -1;
    this.showStep();
  }

  private showStep(focusSelector?: string) {
    const setup = this.draft!;
    const steps = this.editing ? STEPS.slice(0, 2) : STEPS;
    const current = steps[this.step];
    const error = this.errorBox();
    const head = this.editing ? this.head('Raum bearbeiten', setup.name) : this.head('Neues Projekt');
    const title = h('h3', { class: 'project-step-title', tabindex: '-1' }, current);
    const previewArea = h('span', { class: 'project-area' });
    const preview = h('aside', { class: 'project-preview', 'aria-label': 'Grundrissvorschau' },
      h('div', { class: 'project-preview__head' }, h('strong', null, 'Grundrissvorschau'), previewArea),
      this.preview.canvas,
      this.step === 1 && h('div', { class: 'project-preview__legend' },
        h('span', { class: 'legend-door' }, 'Tür'), h('span', { class: 'legend-window' }, 'Fenster')),
    );
    const updatePreview = () => {
      const selected = this.step === 1 ? setup.openings[this.selectedOpening] : undefined;
      this.preview.draw(setup, selected?.wall);
      const area = Math.abs(signedArea(projectPolygon(setup))) / 10_000;
      previewArea.textContent = Number.isFinite(area) && area > 0 ? `${formatNumber.format(area)} m²` : '–';
    };
    const fields = this.step === 0 ? this.roomFields(setup, updatePreview) :
      this.step === 1 ? this.openingFields(setup, updatePreview, error) : this.templateFields(setup);

    const form = h('form', { class: 'project-form', onsubmit: (event: Event) => {
      event.preventDefault();
      const request = { ...setup, name: setup.name.trim(), openings: this.step === 0 ? [] : setup.openings };
      const errors = validateProjectSetup(request);
      if (errors.length) {
        this.showErrors(error, errors);
        return;
      }
      if (this.step < steps.length - 1) {
        this.step++;
        this.showStep();
        return;
      }
      const result = this.editing ? this.actions.editRoom(this.editing, request) : this.actions.create(request);
      if (result) this.showErrors(error, [result]);
      else this.finish();
    } },
      h('ol', { class: 'project-steps', 'aria-label': 'Fortschritt' },
        ...steps.map((label, index) => h('li', { 'aria-current': index === this.step ? 'step' : undefined,
          class: index < this.step ? 'complete' : '' }, h('span', null, index + 1), label))),
      h('div', { class: 'project-scroll project-workflow' },
        h('section', { class: 'project-step' }, title, ...fields, error), preview),
      h('div', { class: 'project-footer' },
        button(this.step === 0 ? 'Projektübersicht' : 'Zurück', () => {
          if (this.step === 0) this.show();
          else { this.step--; this.showStep(); }
        }, 'subtle'),
        h('button', { type: 'submit', class: 'project-btn primary' },
          this.step < steps.length - 1 ? 'Weiter' : this.editing ? 'Raum aktualisieren' : 'Projekt anlegen'),
      ),
    );
    this.present(head, form);
    if (focusSelector) form.querySelector<HTMLElement>(focusSelector)?.focus();
    else title.focus();
    updatePreview();
  }

  private roomFields(setup: ProjectSetup, updatePreview: () => void) {
    const fields = [
      h('p', { class: 'project-guidance' }, 'Miss die Abstände zwischen den Innenwänden.'),
      ...(!this.editing ? [this.nameField(setup.name, (value) => { setup.name = value; })] : []),
      h('label', { class: 'project-field' }, 'Raumform',
        h('select', { name: 'shape', onchange: (event: Event) => {
          const value = (event.target as HTMLSelectElement).value as NonNullable<ProjectSetup['shape']>;
          if (value === setup.shape || (value === 'rectangle' && !setup.shape)) return;
          for (const opening of setup.openings) opening.wall = mapWallToShape(opening.wall, setup.shape, value);
          setup.shape = value;
          if (value !== 'rectangle') {
            setup.notchWidth = validNotch(setup.width);
            setup.notchLength = validNotch(setup.length);
          }
          this.showStep('select[name="shape"]');
        } },
          h('option', { value: 'rectangle', selected: !setup.shape || setup.shape === 'rectangle' }, 'Rechteckig'),
          h('option', { value: 'lShape', selected: setup.shape === 'lShape' }, 'L-förmig'),
          h('option', { value: 'chamfer', selected: setup.shape === 'chamfer' }, 'Mit schräger Ecke'),
        )),
      h('div', { class: 'project-fields three' },
        this.numberField('Breite', setup.width, PROJECT_LIMITS.minSide, PROJECT_LIMITS.maxSide, (value) => {
          setup.width = value;
          updatePreview();
        }),
        this.numberField('Tiefe', setup.length, PROJECT_LIMITS.minSide, PROJECT_LIMITS.maxSide, (value) => {
          setup.length = value;
          updatePreview();
        }),
        this.numberField('Höhe', setup.height, PROJECT_LIMITS.minHeight, PROJECT_LIMITS.maxHeight, (value) => {
          setup.height = value;
        }),
      ),
    ];
    if (setup.shape === 'chamfer') fields.push(
      h('p', { class: 'project-guidance' }, 'Breite und Tiefe sind die längsten Wände. Die schräge Wand liegt unten links und verbindet die untere mit der linken Wand.'),
      h('div', { class: 'project-fields' },
        this.numberField('Schräge entlang unten', setup.notchWidth ?? Number.NaN, 20, PROJECT_LIMITS.maxSide, (value) => {
          setup.notchWidth = value;
          updatePreview();
        }),
        this.numberField('Schräge entlang links', setup.notchLength ?? Number.NaN, 20, PROJECT_LIMITS.maxSide, (value) => {
          setup.notchLength = value;
          updatePreview();
        }),
      ),
    );
    if (setup.shape === 'lShape') fields.push(
      h('p', { class: 'project-guidance' }, 'Breite und Tiefe sind die Gesamtmaße der Innenfläche. Die Aussparung liegt oben rechts.'),
      h('div', { class: 'project-fields' },
        this.numberField('Breite der Aussparung', setup.notchWidth ?? Number.NaN, 50, PROJECT_LIMITS.maxSide, (value) => {
          setup.notchWidth = value;
          updatePreview();
        }),
        this.numberField('Tiefe der Aussparung', setup.notchLength ?? Number.NaN, 50, PROJECT_LIMITS.maxSide, (value) => {
          setup.notchLength = value;
          updatePreview();
        }),
      ),
    );
    return fields;
  }

  private openingFields(setup: ProjectSetup, updatePreview: () => void, error: HTMLElement) {
    const walls = projectWalls(setup);
    const points = projectPolygon(setup);
    if (this.selectedOpening < 0 && setup.openings.length) this.selectedOpening = 0;
    const selected = setup.openings[this.selectedOpening];
    const add = (kind: ProjectOpening['kind']) => {
      const opening = defaultOpening(setup, kind);
      if (!opening) {
        this.showErrors(error, [`Für ${kind === 'door' ? 'eine weitere Tür' : 'ein weiteres Fenster'} ist kein Platz frei. Passe bestehende Öffnungen an.`]);
        return;
      }
      setup.openings.push(opening);
      this.selectedOpening = setup.openings.length - 1;
      this.showStep('select[name="wall"]');
    };
    const openingList = h('div', { class: 'project-opening-list', 'aria-label': 'Öffnungen bearbeiten' },
      ...setup.openings.map((op, index) => {
        const item = button(`${openingName(op.kind)} ${index + 1}`, () => {
          this.selectedOpening = index;
          this.showStep('[aria-pressed="true"]');
        }, '', op.kind === 'door' ? I.home : I.window);
        item.setAttribute('aria-pressed', String(index === this.selectedOpening));
        return item;
      }),
    );
    const addDoor = button('Tür', () => add('door'), '', I.plus);
    addDoor.setAttribute('aria-label', 'Tür hinzufügen');
    const addWindow = button('Fenster', () => add('window'), '', I.plus);
    addWindow.setAttribute('aria-label', 'Fenster hinzufügen');
    addDoor.disabled = addWindow.disabled = setup.openings.length >= PROJECT_LIMITS.maxOpenings;

    const fields = [
      h('p', { class: 'project-guidance' }, this.editing
        ? 'Prüfe die Positionen von Türen und Fenstern, wenn du den Grundriss geändert hast.'
        : 'Füge Türen und Fenster hinzu. Du kannst diesen Schritt überspringen.'),
      h('div', { class: 'project-opening-actions' }, addDoor, addWindow),
      ...(addDoor.disabled ? [h('p', { class: 'project-guidance' }, `Du hast alle ${PROJECT_LIMITS.maxOpenings} Öffnungen belegt.`)] : []),
      openingList,
    ];
    if (selected) {
      const isDoor = selected.kind === 'door';
      fields.push(h('div', { class: 'project-opening-editor' },
        h('label', { class: 'project-field' }, 'Wand',
          h('select', { name: 'wall', onchange: (event: Event) => {
            selected.wall = Number((event.target as HTMLSelectElement).value);
            this.showStep('select[name="wall"]');
          } }, ...walls.map((wall, index) => {
            const [x, z] = points[index];
            const [nextX, nextZ] = points[(index + 1) % points.length];
            const start = x === nextX ? (z < nextZ ? 'oben' : 'unten') : (x < nextX ? 'links' : 'rechts');
            return h('option', { value: String(index), selected: index === selected.wall },
              `${wall.label}, von ${start} · ${formatNumber.format(wall.length)} cm`);
          })),
        ),
        h('div', { class: 'project-fields' },
          this.numberField('Abstand vom Wandanfang', selected.offset, PROJECT_LIMITS.openingEdge, PROJECT_LIMITS.maxSide, (value) => {
            selected.offset = value;
            updatePreview();
          }),
          this.numberField('Breite', selected.width, isDoor ? 50 : 30, PROJECT_LIMITS.maxSide, (value) => {
            selected.width = value;
            updatePreview();
          }),
          this.numberField('Höhe', selected.height, isDoor ? 160 : 30, PROJECT_LIMITS.maxHeight, (value) => {
            selected.height = value;
          }),
          isDoor
            ? h('label', { class: 'project-field' }, 'Türanschlag',
              h('select', { onchange: (event: Event) => {
                selected.hinge = (event.target as HTMLSelectElement).value === 'end' ? 'end' : 'start';
                updatePreview();
              } },
                h('option', { value: 'start', selected: selected.hinge !== 'end' }, 'Zum Wandanfang'),
                h('option', { value: 'end', selected: selected.hinge === 'end' }, 'Zum Wandende'),
              ))
            : this.numberField('Unterkante über Boden', selected.sill, 15, PROJECT_LIMITS.maxHeight, (value) => {
              selected.sill = value;
            }),
          isDoor ? null : h('label', { class: 'project-field' }, 'Flügel',
            h('select', { onchange: (event: Event) => {
              selected.leaves = (event.target as HTMLSelectElement).value === '2' ? 2 : 1;
              updatePreview();
            } },
              h('option', { value: '1', selected: selected.leaves !== 2 }, 'Einflügelig'),
              h('option', { value: '2', selected: selected.leaves === 2 }, 'Zweiflügelig'),
            )),
        ),
        h('div', { class: 'project-opening-note' },
          h('span', null, 'Der Punkt in der Vorschau markiert den Wandanfang.'),
          button('Entfernen', () => {
            setup.openings.splice(this.selectedOpening, 1);
            this.selectedOpening = Math.min(this.selectedOpening, setup.openings.length - 1);
            this.showStep(this.selectedOpening < 0 ? '[aria-label="Tür hinzufügen"]' : '[aria-pressed="true"]');
          }, 'subtle', I.trash),
        ),
      ));
    }
    return fields;
  }

  private templateFields(setup: ProjectSetup) {
    return [
      h('p', { class: 'project-guidance' }, 'Wähle die Einrichtung, mit der du anfangen möchtest. Die Möbel lassen sich danach ändern oder entfernen.'),
      h('fieldset', { class: 'project-templates' },
        h('legend', { class: 'project-visually-hidden' }, 'Starteinrichtung'),
        ...TEMPLATES.map((template) => h('label', { class: 'project-template' },
          h('input', { type: 'radio', name: 'template', value: template.id, checked: setup.template === template.id,
            onchange: () => { setup.template = template.id; } }),
          glyph(template.glyph),
          h('span', null, h('strong', null, template.label), h('small', null, template.details)),
        ))),
    ];
  }

  private showNameForm(project: ProjectSummary, mode: 'rename' | 'duplicate') {
    const duplicate = mode === 'duplicate';
    const title = duplicate ? 'Projekt duplizieren' : 'Projekt umbenennen';
    const error = this.errorBox();
    let name = duplicate ? `${project.name.slice(0, NAME_LENGTH - 8)} (Kopie)` : project.name;
    const form = h('form', { class: 'project-form', onsubmit: (event: Event) => {
      event.preventDefault();
      const cleaned = name.trim();
      if (!cleaned) {
        this.showErrors(error, ['Gib dem Projekt einen Namen.']);
        return;
      }
      const result = this.actions[mode](project.id, cleaned);
      if (result) this.showErrors(error, [result]);
      else { this.refresh(); this.show(); }
    } },
      h('div', { class: 'project-scroll project-name-form' }, this.nameField(name, (value) => { name = value; }), error),
      h('div', { class: 'project-footer' }, button('Projektübersicht', () => this.show(), 'subtle'),
        h('button', { type: 'submit', class: 'project-btn primary' }, duplicate ? 'Kopie anlegen' : 'Speichern')),
    );
    this.present(this.head(title, project.name), form);
    const input = form.querySelector('input')!;
    input.focus();
    input.select();
  }

  private head(title: string, description?: string) {
    const close = button('', () => this.dialog.close(), 'project-close', I.x);
    close.setAttribute('aria-label', 'Schließen');
    return h('header', { class: 'project-dialog__head' },
      h('div', null, h('h2', { id: 'projects-title', tabindex: '-1' }, title), description && h('p', null, description)),
      close,
    );
  }

  private nameField(value: string, update: (value: string) => void) {
    return h('label', { class: 'project-field' }, 'Projektname',
      h('input', { name: 'projectName', type: 'text', value, maxlength: NAME_LENGTH, required: true,
        placeholder: 'z. B. Wohnzimmer', oninput: (event: Event) => update((event.target as HTMLInputElement).value) }),
    );
  }

  private numberField(label: string, value: number, min: number, max: number, update: (value: number) => void) {
    return h('label', { class: 'project-field' }, label,
      h('span', { class: 'project-field__unit' },
        h('input', { type: 'number', inputmode: 'decimal', required: true, min, max, step: 'any',
          value: Number.isFinite(value) ? String(value) : '', oninput: (event: Event) => update((event.target as HTMLInputElement).valueAsNumber) }),
        h('span', null, 'cm'),
      ),
    );
  }

  private present(...children: HTMLElement[]) {
    clear(this.dialog);
    this.dialog.append(...children);
    if (!this.dialog.open) this.dialog.showModal();
    this.dialog.querySelector<HTMLElement>('#projects-title')?.focus();
  }

  private finish() {
    this.refresh();
    this.dialog.close();
  }

  private errorBox() {
    return h('div', { class: 'project-errors', role: 'alert', tabindex: '-1', hidden: true });
  }

  private showErrors(box: HTMLElement, messages: string[]) {
    box.hidden = false;
    box.replaceChildren(...messages.map((message) => h('p', null, message)));
    box.focus();
  }
}

function validNotch(side: number) {
  return Math.round((Number.isFinite(side) ? side : 400) / 3);
}

function defaultOpening(setup: ProjectSetup, kind: ProjectOpening['kind']): ProjectOpening | undefined {
  const door = kind === 'door';
  const top = setup.height - PROJECT_LIMITS.minHeadroom;
  const min = door ? 50 : 30;
  const target = door ? 90 : 120;
  const walls = projectWalls(setup);
  const preferred = door ? walls.length - 2 : 0;
  const candidates = walls.map((wall, index) => ({ ...wall, index })).sort((a, b) => Number(b.index === preferred) - Number(a.index === preferred));
  for (const width of [target, min]) {
    for (const wall of candidates) {
      const offset = findOpeningOffset(setup.openings, wall.index, wall.length, width);
      if (offset === undefined) continue;
      return {
        kind, wall: wall.index, width, offset,
        height: Math.min(door ? 205 : 120, door ? top : top - 90),
        sill: door ? 0 : 90,
        ...(door && { hinge: 'start' }),
      };
    }
  }
}

function findOpeningOffset(openings: ProjectOpening[], wall: number, length: number, width: number) {
  const edge = PROJECT_LIMITS.openingEdge;
  const gap = PROJECT_LIMITS.minOpeningGap;
  const fixed = openings.filter((op) => op.wall === wall).sort((a, b) => a.offset - b.offset);
  let start = edge;
  for (const op of fixed) {
    const end = op.offset - gap;
    if (end - start >= width) return centeredOffset(start, end - width);
    start = Math.max(start, op.offset + op.width + gap);
  }
  const end = length - edge;
  if (end - start >= width) return centeredOffset(start, end - width);
}

function centeredOffset(start: number, end: number) {
  const center = Math.round((start + end) * 5) / 10;
  return Math.min(end, Math.max(start, center));
}
