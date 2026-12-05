import { EXAMPLE_PROJECTS } from '../projects/examples';
import { mapWallToShape, moveOpeningToContour, PROJECT_LIMITS, projectPolygon, projectWalls, validateProjectSetup, type ApartmentRecord, type ProjectOpening, type ProjectSetup, type ProjectSummary } from '../core/projects';
import { add, bbox, dist, dot, lerp2, mul, norm, signedArea, sub } from '../core/math2d';
import type { V2 } from '../core/types';
import { clear, h, icon } from './dom';
import { I } from './icons';
import { ProjectPlanPreview } from './ProjectPlanPreview';
import { legalLinks } from './Legal';
import './projects.css';

export interface ProjectActions {
  list: () => ProjectSummary[];
  listApartments: () => ApartmentRecord[];
  open: (id: string) => void | string;
  create: (setup: ProjectSetup, apartmentId?: string) => void | string;
  duplicate: (id: string, name: string) => void | string;
  rename: (id: string, name: string) => void | string;
  editRoom: (id: string, setup: ProjectSetup) => void | string;
  getRoom: (id: string) => ProjectSetup | undefined;
  remove: (id: string) => void | string | Promise<void | string>;
  addExample: (exampleId: string) => void | string;
  exportBackup: () => void;
  importBackup: (text: string) => Promise<void | string>;
  createApartment: (name: string) => void | string;
  renameApartment: (id: string, name: string) => void | string;
  dissolveApartment: (id: string) => void;
  assignRoom: (projectId: string, apartmentId?: string) => void | string;
  exportApartment: (id: string) => void | string;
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

function openingName(opening: ProjectOpening) {
  if (opening.style === 'passage') return 'Durchgang';
  if (opening.style === 'sliding') return 'Schiebetür';
  if (opening.style === 'tiltTurn') return 'Drehkippfenster';
  return opening.kind === 'door' ? 'Tür' : 'Fenster';
}

export class ProjectsUI {
  readonly el = h('button', {
    class: 'project-switch', type: 'button', 'aria-haspopup': 'dialog',
    onclick: () => this.show(),
  }, glyph(I.home), h('span', { class: 'project-switch__body' },
    h('span', { class: 'project-switch__label' }, 'Projekte'),
    h('span', { class: 'project-switch__name' }, 'kubiqo'),
  ));

  private readonly dialog = h('dialog', { class: 'project-dialog', 'aria-labelledby': 'projects-title' });
  private readonly preview = new ProjectPlanPreview();
  private draft?: ProjectSetup;
  private editing?: string;
  private draftApartmentId?: string;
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
    const apartment = active && this.actions.listApartments().find((entry) => entry.roomIds.includes(active.id));
    const projectPath = [apartment?.name, active?.name].filter(Boolean).join(' · ');
    this.el.querySelector('.project-switch__label')!.textContent = apartment?.name ?? 'Projekte';
    this.el.querySelector('.project-switch__name')!.textContent = active?.name ?? 'kubiqo';
    const label = projectPath ? `Projekte öffnen · ${projectPath}` : 'Projekte öffnen';
    this.el.setAttribute('aria-label', label);
    this.el.title = label;
  }

  show() {
    this.draft = undefined;
    this.editing = undefined;
    const projects = this.actions.list();
    const apartments = this.actions.listApartments();
    const error = this.errorBox();
    const head = this.head('Projekte');
    const backup = this.backupActions(error);
    const cards = h('ul', { class: 'project-list', 'aria-label': 'Einzelräume' });
    const roomApartments = new Map<string, string>();
    const grouped = new Map(apartments.map((apartment) => {
      for (const id of apartment.roomIds) roomApartments.set(id, apartment.id);
      return [apartment.id, h('ul', { class: 'project-list', 'aria-label': `Räume · ${apartment.name}` })];
    }));
    for (const project of projects) {
      const currentApartment = roomApartments.get(project.id);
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
      const list = (currentApartment && grouped.get(currentApartment)) || cards;
      list.append(h('li', { class: `project-card${project.active ? ' current' : ''}` },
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
          apartments.length > 0 && h('label', { class: 'project-room-assignment' }, 'Wohnung',
            h('select', { 'aria-label': `Wohnung · ${project.name}`, 'data-room-id': project.id,
              onchange: (event: Event) => {
                const select = event.target as HTMLSelectElement;
                const result = this.actions.assignRoom(project.id, select.value || undefined);
                if (result) {
                  select.value = currentApartment ?? '';
                  this.showErrors(error, [result]);
                } else {
                  this.show();
                  [...this.dialog.querySelectorAll<HTMLSelectElement>('[data-room-id]')]
                    .find((entry) => entry.dataset.roomId === project.id)?.focus();
                }
              } },
              h('option', { value: '', selected: !currentApartment }, 'Einzelraum'),
              ...apartments.map((apartment) => h('option', { value: apartment.id, selected: apartment.id === currentApartment }, apartment.name)),
            ),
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

    const areas = new Map(projects.map((project) => [project.id, project.area]));
    const apartmentCards = apartments.map((apartment) => {
      const count = apartment.roomIds.length;
      const area = apartment.roomIds.reduce((total, id) => total + (areas.get(id) ?? 0), 0);
      const exportButton = button('Exportieren', () => {
        const result = this.actions.exportApartment(apartment.id);
        if (result) this.showErrors(error, [result]);
      }, 'subtle', I.download);
      exportButton.disabled = count === 0;
      exportButton.setAttribute('aria-label', `Wohnung exportieren · ${apartment.name}`);
      const dissolve = button('Auflösen', () => { this.actions.dissolveApartment(apartment.id); this.show(); }, 'subtle');
      dissolve.title = 'Wohnung auflösen und ihre Räume als Einzelräume weiterführen';
      return h('section', { class: 'project-apartment', 'aria-label': `Wohnung · ${apartment.name}` },
        h('div', { class: 'project-apartment__head' }, h('div', null,
          h('h4', null, apartment.name), h('p', null, `${count} ${count === 1 ? 'Raum' : 'Räume'} · ${formatNumber.format(area)} m²`)),
          button('Raum hinzufügen', () => this.start(undefined, undefined, apartment.id), '', I.plus)),
        grouped.get(apartment.id),
        h('div', { class: 'project-card__actions' },
          button('Umbenennen', () => this.showApartmentForm(apartment), 'subtle'), exportButton, dissolve),
      );
    });
    this.present(head,
      h('div', { class: 'project-scroll project-dashboard' }, backup, error,
        h('div', { class: 'project-apartment__head' }, h('h3', { class: 'project-section-title' }, 'Wohnungen'),
          button('Neue Wohnung', () => this.showApartmentForm(), '', I.plus)),
        ...apartmentCards,
        cards.childElementCount > 0 && h('h3', { class: 'project-section-title' }, 'Einzelräume'), cards,
        h('h3', { class: 'project-section-title' }, 'Beispielprojekte'),
        examples),
      h('div', { class: 'project-footer' }, button('Schließen', () => this.dialog.close(), 'subtle'),
        legalLinks('legal-links project-legal'),
        button('Neues Projekt', () => this.start(), 'primary', I.plus)),
    );
  }

  private backupActions(error: HTMLElement) {
    const picker = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    const restore = button('Sicherung importieren', () => picker.click(), '', I.upload);
    picker.addEventListener('change', async () => {
      const file = picker.files?.[0];
      picker.value = '';
      if (!file) return;
      restore.disabled = true;
      error.hidden = true;
      try {
        const text = await file.text();
        if (!this.dialog.open || !picker.isConnected) return;
        this.dialog.inert = true;
        const preventCancel = (event: Event) => event.preventDefault();
        this.dialog.addEventListener('cancel', preventCancel);
        let result;
        try {
          result = await this.actions.importBackup(text);
        } finally {
          this.dialog.inert = false;
          this.dialog.removeEventListener('cancel', preventCancel);
        }
        if (result) this.showErrors(error, [result]);
        else this.finish();
      } catch {
        if (this.dialog.open && picker.isConnected) this.showErrors(error, ['Die Sicherung konnte nicht importiert werden.']);
      } finally {
        restore.disabled = false;
      }
    });
    return h('div', { class: 'project-backup' },
      h('div', { class: 'project-backup__actions' },
        button('Alle Projekte exportieren', () => this.actions.exportBackup(), '', I.download),
        restore,
        picker,
      ),
      h('p', { class: 'project-guidance' }, 'Der Import fügt die gesicherten Projekte als Kopien hinzu.'),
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

  private start(existing?: ProjectSetup, id?: string, apartmentId?: string) {
    this.draft = existing ? structuredClone(existing) : {
      name: '', width: 400, length: 500, height: 260, shape: 'rectangle', template: 'empty', openings: [],
    };
    this.editing = id;
    this.draftApartmentId = apartmentId;
    this.step = 0;
    this.selectedOpening = -1;
    this.showStep();
  }

  private showStep(focusSelector?: string) {
    const setup = this.draft!;
    const steps = this.editing ? STEPS.slice(0, 2) : STEPS;
    const current = steps[this.step];
    const error = this.errorBox();
    const apartment = this.draftApartmentId && this.actions.listApartments().find((entry) => entry.id === this.draftApartmentId);
    const head = this.editing ? this.head('Raum bearbeiten', setup.name)
      : apartment ? this.head('Neuer Raum', apartment.name) : this.head('Neues Projekt');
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
      this.preview.draw(setup, selected?.wall, this.step === 0 && setup.shape === 'polygon');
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
      const result = this.editing ? this.actions.editRoom(this.editing, request) : this.actions.create(request, this.draftApartmentId);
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
          this.step < steps.length - 1 ? 'Weiter' : this.editing ? 'Raum aktualisieren' : apartment ? 'Raum anlegen' : 'Projekt anlegen'),
      ),
    );
    this.present(head, form);
    this.bindPreviewDrag(setup, form, updatePreview);
    if (focusSelector) form.querySelector<HTMLElement>(focusSelector)?.focus();
    else title.focus();
    updatePreview();
  }

  private roomFields(setup: ProjectSetup, updatePreview: () => void) {
    const free = setup.shape === 'polygon';
    const fields = [
      h('p', { class: 'project-guidance' }, 'Miss die Abstände zwischen den Innenwänden.'),
      ...(!this.editing ? [this.nameField(setup.name, (value) => { setup.name = value; })] : []),
      h('label', { class: 'project-field' }, 'Raumform',
        h('select', { name: 'shape', onchange: (event: Event) => {
          const value = (event.target as HTMLSelectElement).value as NonNullable<ProjectSetup['shape']>;
          if (value === setup.shape || (value === 'rectangle' && !setup.shape)) return;
          const before = projectPolygon(setup);
          const oldShape = setup.shape;
          if (value === 'polygon') setup.polygon = structuredClone(before);
          if (free) {
            const bounds = bbox(before);
            setup.width = bounds.maxX - bounds.minX;
            setup.length = bounds.maxZ - bounds.minZ;
          }
          setup.shape = value;
          if (value === 'lShape' || value === 'chamfer') {
            setup.notchWidth = validNotch(setup.width);
            setup.notchLength = validNotch(setup.length);
          }
          if (free) setup.openings = setup.openings.map((opening) => moveOpeningToContour(opening, before, projectPolygon(setup)));
          else if (value !== 'polygon') {
            for (const opening of setup.openings) opening.wall = mapWallToShape(opening.wall, oldShape, value);
          }
          this.showStep('select[name="shape"]');
        } },
          h('option', { value: 'rectangle', selected: !setup.shape || setup.shape === 'rectangle' }, 'Rechteckig'),
          h('option', { value: 'lShape', selected: setup.shape === 'lShape' }, 'L-förmig'),
          h('option', { value: 'chamfer', selected: setup.shape === 'chamfer' }, 'Mit schräger Ecke'),
          h('option', { value: 'polygon', selected: free }, 'Freier Grundriss'),
        )),
      h('div', { class: 'project-fields three' },
        !free && this.numberField('Breite', setup.width, PROJECT_LIMITS.minSide, PROJECT_LIMITS.maxSide, (value) => {
          setup.width = value;
          updatePreview();
        }),
        !free && this.numberField('Tiefe', setup.length, PROJECT_LIMITS.minSide, PROJECT_LIMITS.maxSide, (value) => {
          setup.length = value;
          updatePreview();
        }),
        this.numberField('Höhe', setup.height, PROJECT_LIMITS.minHeight, PROJECT_LIMITS.maxHeight, (value) => {
          setup.height = value;
        }),
      ),
    ];
    if (free) fields.push(...this.cornerFields(setup, updatePreview));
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

  private cornerFields(setup: ProjectSetup, updatePreview: () => void) {
    const corners = setup.polygon ?? [];
    const topology = (points: V2[]) => {
      setup.openings = setup.openings.map((opening) => moveOpeningToContour(opening, corners, points));
      setup.polygon = points;
      this.showStep();
    };
    return [
      h('p', { class: 'project-guidance' }, 'Ziehe die Ecken in der Vorschau oder gib ihre Koordinaten im Uhrzeigersinn ein. Jede Wand beginnt an der gleich nummerierten Ecke.'),
      h('div', { class: 'project-corners' }, ...corners.map((point, index) => h('fieldset', { class: 'project-corner' },
        h('legend', null, `Ecke ${index + 1}`),
        h('div', { class: 'project-fields' },
          this.numberField('X', point[0], -10000, 10000, (value) => { point[0] = value; updatePreview(); }, `corner-x-${index}`),
          this.numberField('Z', point[1], -10000, 10000, (value) => { point[1] = value; updatePreview(); }, `corner-z-${index}`),
        ),
        h('div', { class: 'project-opening-actions' },
          corners.length < 64 && button('Ecke danach einfügen', () => {
            const added = lerp2(point, corners[(index + 1) % corners.length], 0.5);
            topology([...corners.slice(0, index + 1), added, ...corners.slice(index + 1)]);
          }, 'subtle', I.plus),
          corners.length > 3 && button('Entfernen', () => topology(corners.filter((_, n) => n !== index)), 'subtle', I.trash),
        ),
      ))),
    ];
  }

  private bindPreviewDrag(setup: ProjectSetup, form: HTMLElement, updatePreview: () => void) {
    const canvas = this.preview.canvas;
    const corners = this.step === 0 && setup.shape === 'polygon' ? setup.polygon : undefined;
    const opening = this.step === 1 ? setup.openings[this.selectedOpening] : undefined;
    canvas.style.touchAction = corners || opening ? 'none' : '';
    canvas.style.cursor = corners || opening ? 'grab' : '';
    let update: ((event: PointerEvent) => void) | undefined;
    const setInput = (name: string, value: number) => {
      const input = form.querySelector<HTMLInputElement>(`input[name="${name}"]`);
      if (input) input.value = String(value);
    };
    canvas.onpointerdown = (event) => {
      if (event.button !== 0) return;
      const geometry = this.preview.pointerGeometry();
      if (!geometry) return;
      const origin = geometry.toWorld(event);
      const corner = corners?.findIndex((point) => dist(origin, point) <= geometry.tolerance) ?? -1;
      if (corner >= 0 && corners) {
        const point = corners[corner];
        const initial = [...point] as V2;
        update = (move) => {
          const target = add(initial, sub(geometry.toWorld(move), origin));
          point[0] = Math.round(target[0]);
          point[1] = Math.round(target[1]);
          setInput(`corner-x-${corner}`, point[0]);
          setInput(`corner-z-${corner}`, point[1]);
        };
      } else if (opening) {
        const points = projectPolygon(setup);
        const start = points[opening.wall];
        if (!start) return;
        const edge = sub(points[(opening.wall + 1) % points.length], start);
        const direction = norm(edge);
        const center = add(start, mul(direction, opening.offset + opening.width / 2));
        if (dist(center, origin) > Math.max(geometry.tolerance, opening.width / 2)) return;
        const initial = opening.offset;
        update = (move) => {
          const offset = Math.round(initial + dot(sub(geometry.toWorld(move), origin), direction));
          opening.offset = Math.max(PROJECT_LIMITS.openingEdge, Math.min(Math.floor(Math.hypot(...edge) - opening.width - PROJECT_LIMITS.openingEdge), offset));
          setInput('opening-offset', opening.offset);
        };
      }
      if (!update) return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
    };
    canvas.onpointermove = (event) => {
      if (!update) return;
      update(event);
      updatePreview();
    };
    canvas.onlostpointercapture = () => {
      update = undefined;
      canvas.style.cursor = 'grab';
    };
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
        const item = button(`${openingName(op)} ${index + 1}`, () => {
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
      const styles: Array<[ProjectOpening['style'] | '', string]> = isDoor
        ? [['', 'Nach innen'], ['outward', 'Nach außen'], ['sliding', 'Schiebetür'], ['passage', 'Durchgang ohne Tür']]
        : [['', 'Drehfenster'], ['tiltTurn', 'Drehkippfenster']];
      fields.push(h('div', { class: 'project-opening-editor' },
        h('label', { class: 'project-field' }, 'Öffnungsart',
          h('select', { name: 'opening-style', onchange: (event: Event) => {
            const value = (event.target as HTMLSelectElement).value as ProjectOpening['style'] | '';
            selected.style = value || undefined;
            this.showStep('select[name="opening-style"]');
          } }, ...styles.map(([value, name]) =>
            h('option', { value, selected: (selected.style ?? '') === value }, name))),
        ),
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
          }, 'opening-offset'),
          this.numberField('Breite', selected.width, isDoor ? 50 : 30, PROJECT_LIMITS.maxSide, (value) => {
            selected.width = value;
            updatePreview();
          }),
          this.numberField('Höhe', selected.height, isDoor ? 160 : 30, PROJECT_LIMITS.maxHeight, (value) => {
            selected.height = value;
          }),
          isDoor
            ? selected.style !== 'passage' && h('label', { class: 'project-field' }, selected.style === 'sliding' ? 'Schieberichtung' : 'Türanschlag',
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

  private showApartmentForm(apartment?: ApartmentRecord) {
    const error = this.errorBox();
    let name = apartment?.name ?? '';
    const form = h('form', { class: 'project-form', onsubmit: (event: Event) => {
      event.preventDefault();
      const result = apartment ? this.actions.renameApartment(apartment.id, name) : this.actions.createApartment(name);
      if (result) this.showErrors(error, [result]);
      else this.show();
    } },
      h('div', { class: 'project-scroll project-name-form' },
        h('label', { class: 'project-field' }, 'Wohnungsname',
          h('input', { type: 'text', value: name, maxlength: NAME_LENGTH, required: true,
            oninput: (event: Event) => { name = (event.target as HTMLInputElement).value; } })),
        error),
      h('div', { class: 'project-footer' }, button('Projektübersicht', () => this.show(), 'subtle'),
        h('button', { type: 'submit', class: 'project-btn primary' }, apartment ? 'Speichern' : 'Wohnung anlegen')),
    );
    this.present(this.head(apartment ? 'Wohnung umbenennen' : 'Neue Wohnung'), form);
    const input = form.querySelector('input')!;
    input.focus();
    input.select();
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

  private numberField(label: string, value: number, min: number, max: number, update: (value: number) => void, name?: string) {
    return h('label', { class: 'project-field' }, label,
      h('span', { class: 'project-field__unit' },
        h('input', { type: 'number', inputmode: 'decimal', name, required: true, min, max, step: 'any',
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
