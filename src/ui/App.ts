import type { Settings, ToolMode, ViewMode } from '../core/types';
import { Planner } from '../scene/Planner';
import { clear, h, icon } from './dom';
import { I } from './icons';
import { LeftPanel } from './LeftPanel';
import { PropertiesPanel } from './Properties';
import { AnalysisPanel } from './AnalysisPanel';
import { openCompare, openSaveDialog } from './Compare';
import { ProjectsUI } from './Projects';
import { Loader } from './Loader';
import { legalLinks } from './Legal';
import { MARK_SVG, WORDMARK_SVG } from './logo';
import { RoomTrailer } from './RoomTrailer';
import { openSettings } from './Settings';
import { openPdfReport } from './PdfReport';
import { hasProjectLink } from '../core/projectShare';
import type { openWorkspaceStorage } from '../core/workspaceStorage';

export class App {
  planner!: Planner;
  private root: HTMLElement;
  private projectBar = h('header', { class: 'project-bar' });
  private toolbar = h('nav', { class: 'toolbar', 'aria-label': 'Planungswerkzeuge' });
  private status = h('footer', { class: 'statusbar' });
  private viewportEl = h('div', { class: 'viewport' });
  private leftWrap = h('aside', { class: 'sidebar left-side' });
  private rightWrap = h('aside', { class: 'sidebar right-side' });
  private rightTabs = h('div', { class: 'tabs' });
  private rightBody = h('div', { class: 'panel-body' });
  private rightTab: 'props' | 'analysis' = 'analysis';
  private toastEl = h('div', { class: 'toasts', role: 'status' });
  private viewButtons = new Map<ViewMode, HTMLButtonElement>();
  private toolButtons = new Map<ToolMode, HTMLButtonElement>();
  private toggleButtons: { key: keyof Settings; el: HTMLButtonElement }[] = [];
  private variantSelect = h('select', { class: 'variant-select', title: 'Einrichtungsvariante laden' }) as HTMLSelectElement;
  private undoBtn!: HTMLButtonElement;
  private redoBtn!: HTMLButtonElement;
  private cursorEl = h('span', { class: 'st-cursor' }, '–');
  private selEl = h('span', { class: 'st-sel' });
  private sumEl = h('span', { class: 'st-sum' });
  private hintEl = h('span', { class: 'st-hint' });
  private viewHud = h('div', { class: 'view-hud' });
  private projects: ProjectsUI;
  private trailer: RoomTrailer;

  constructor(root: HTMLElement, opened: Awaited<ReturnType<typeof openWorkspaceStorage>>, private readonly loader = new Loader()) {
    this.root = root;
    root.append(
      this.projectBar,
      this.toolbar,
      h('main', { class: 'workspace' }, this.leftWrap, h('section', { class: 'center' }, this.viewportEl, this.viewHud), this.rightWrap),
      this.status,
      this.toastEl,
    );
    this.planner = new Planner(this.viewportEl, opened);
    const p = this.planner;
    (window as unknown as { planner: Planner }).planner = p; // für die Browser-Konsole
    this.projects = new ProjectsUI({
      list: () => p.listProjects(),
      listApartments: () => p.listApartments(),
      open: (id) => this.behindLoader('Projekt wird geöffnet …', () => p.openProject(id)),
      create: (setup, apartmentId) => this.behindLoader('Projekt wird angelegt …', () => p.createProject(setup, apartmentId)),
      duplicate: (id, name) => this.behindLoader('Projekt wird dupliziert …', () => p.duplicateProject(id, name)),
      rename: (id, name) => p.renameProject(id, name),
      editRoom: (id, setup) => p.editProjectRoom(id, setup),
      getRoom: (id) => p.getProjectRoom(id),
      remove: (id) => p.listProjects().find((x) => x.active)?.id === id
        ? this.loader.run('Projekt wird gelöscht …', () => p.deleteProject(id), () => p.prepareView())
        : p.deleteProject(id),
      addExample: (exampleId) => this.behindLoader('Beispielprojekt wird geladen …', () => p.addExampleProject(exampleId)),
      exportBackup: () => p.exportBackup(),
      importBackup: (text) => p.importBackup(text),
      createApartment: (name) => p.createApartment(name),
      renameApartment: (id, name) => p.renameApartment(id, name),
      dissolveApartment: (id) => p.dissolveApartment(id),
      assignRoom: (projectId, apartmentId) => p.assignRoomToApartment(projectId, apartmentId),
      exportApartment: (id) => p.exportApartment(id),
    });
    this.trailer = new RoomTrailer(p, root, this.viewportEl);
    const left = new LeftPanel(p, () => openCompare(p), () => openSaveDialog(p), () => this.projects.editActiveRoom(), () => this.proposeVariants());
    this.leftWrap.append(left.el);
    const props = new PropertiesPanel(p);
    const analysis = new AnalysisPanel(p);
    this.rightWrap.append(this.rightTabs, this.rightBody);
    const renderRight = () => {
      clear(this.rightTabs);
      const errs = p.report?.warnings.filter((w) => w.severity === 'error').length ?? 0;
      this.rightTabs.append(
        h('button', { class: `tab ${this.rightTab === 'props' ? 'active' : ''}`, onclick: () => { this.rightTab = 'props'; renderRight(); } }, icon(I.sliders), h('span', null, 'Eigenschaften')),
        h('button', { class: `tab ${this.rightTab === 'analysis' ? 'active' : ''}`, onclick: () => { this.rightTab = 'analysis'; renderRight(); } }, icon(I.check), h('span', null, 'Analyse'), errs ? h('span', { class: 'tab-badge' }, String(errs)) : null),
      );
      clear(this.rightBody);
      this.rightBody.append(this.rightTab === 'props' ? props.el : analysis.el);
    };
    p.on('selection', (id) => { if (id) { this.rightTab = 'props'; renderRight(); } });
    p.on('analysis', () => renderRight());
    renderRight();

    this.buildToolbar();
    this.bindStatus();
    p.on('toast', (t) => this.toast(t.text, t.kind));
    p.on('view', () => this.syncToolbar());
    p.on('tool', () => this.syncToolbar());
    p.on('settings', () => this.syncToolbar());
    p.on('room', () => this.syncToolbar());
    p.on('history', (hs) => { this.undoBtn.disabled = !hs.canUndo; this.redoBtn.disabled = !hs.canRedo; });
    p.on('plan', () => { this.syncVariantSelect(); this.syncToolbar(); });
    p.on('variants', () => this.syncVariantSelect());
    p.on('project', () => {
      this.projects.refresh();
      this.syncVariantSelect();
      this.syncToolbar();
      delete this.root.dataset.mobilePanel;
      this.applyCollapse();
    });
    this.syncToolbar();
    this.undoBtn.disabled = true;
    this.redoBtn.disabled = true;
    this.syncVariantSelect();
    this.applyCollapse();
    if (p.report) p.emit('analysis', p.report);
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === '?') this.showHelp();
    });
  }

  /** Nach dem Ladebildschirm: beim ersten Besuch die Projektübersicht zeigen */
  welcome() {
    window.addEventListener('hashchange', () => this.openShareFromUrl());
    if (!this.openShareFromUrl() && this.planner.showProjectWelcome) this.projects.show();
  }

  private openShareFromUrl() {
    const hash = location.hash;
    if (!hasProjectLink(hash)) return false;
    void import('./ProjectShare').then(({ importSharedProject }) => {
      if (location.hash !== hash) return;
      return importSharedProject(
        (text) => this.behindLoader('Geteiltes Projekt wird importiert …', () => this.planner.importJSON(text)),
        (message) => this.planner.emit('toast', { text: message, kind: 'error' }),
      );
    }).catch(() => this.planner.emit('toast', { text: 'Der Projektlink konnte nicht geöffnet werden.', kind: 'error' }));
    return true;
  }

  /** Umbau hinter dem Ladebildschirm; Fehler erscheinen als Hinweis */
  private behindLoader(label: string, work: () => void | string) {
    void this.loader.run(label, work, () => this.planner.prepareView()).then((result) => {
      if (typeof result === 'string') this.planner.emit('toast', { text: result, kind: 'error' });
    });
  }

  private proposeVariants() {
    void import('./GenerateVariants').then(({ openGenerateVariants }) => openGenerateVariants(this.planner)).catch((error: unknown) => {
      console.error('Die Variantensuche konnte nicht geöffnet werden.', error);
      this.planner.emit('toast', { text: 'Die Variantensuche konnte nicht geöffnet werden.', kind: 'error' });
    });
  }

  private buildToolbar() {
    const p = this.planner;
    const tb = this.toolbar;
    const btn = (svg: string, title: string, on: () => void, cls = '') => h('button', { class: `tb-btn ${cls}`, title, 'aria-label': title, onclick: on }, icon(svg));
    const group = (...els: Node[]) => h('div', { class: 'tb-group' }, ...els);

    // Das Logo öffnet das Möbel-Tetris aus dem Ladebildschirm
    const playGame = () => this.loader.openGame();
    const brand = h('div', {
      class: 'brand', role: 'button', tabindex: '0', title: 'Möbel-Tetris spielen', 'aria-label': 'kubiqo – Möbel-Tetris spielen',
      style: { cursor: 'pointer' }, onclick: playGame,
      onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); playGame(); } },
    }, h('span', { class: 'brand-mark', html: MARK_SVG }), h('span', { class: 'brand-word', html: WORDMARK_SVG }));

    this.variantSelect.addEventListener('change', () => {
      const v = this.variantSelect.value;
      if (v.startsWith('saved:')) p.loadVariant(v.slice(6));
    });
    const variants = group(
      this.variantSelect,
      btn(I.save, 'Variante speichern', () => openSaveDialog(p)),
      btn(I.columns, 'Varianten vergleichen', () => openCompare(p)),
      btn(I.plus, 'Varianten vorschlagen', () => this.proposeVariants()),
    );
    variants.classList.add('project-variant-actions');

    const views: [ViewMode, string, string][] = [
      ['perspective', I.persp, 'Perspektive / Orbit (1)'],
      ['top', I.top, 'Draufsicht orthografisch (2)'],
      ['iso', I.iso, 'Isometrische Architekturansicht (3)'],
      ['walk', I.walk, 'Begehen: WASD + Maus ziehen (4)'],
      ['desk', I.desk, 'Sitzperspektive Schreibtisch (5) · erneut für den nächsten Tisch'],
      ['couch', I.sofa, 'Sitzperspektive (6) · erneut für den nächsten Platz'],
      ['bed', I.bed, 'Liegeperspektive Bett (7) · erneut für das nächste Bett'],
    ];
    const viewGroup = group(...views.map(([m, svg, t]) => {
      const b = btn(svg, t, () => p.setView(m));
      this.viewButtons.set(m, b);
      return b;
    }));

    const tools: [ToolMode, string, string][] = [
      ['select', I.cursor, 'Auswählen & Ziehen (V)'],
      ['move', I.move, 'Verschieben mit Gizmo (G)'],
      ['rotate', I.rotate, 'Drehen mit Gizmo (E) · R = 15°'],
      ['measure', I.ruler, 'Messen (M) · Shift = achsparallel'],
    ];
    const toolGroup = group(...tools.map(([m, svg, t]) => {
      const b = btn(svg, t, () => p.setTool(m));
      this.toolButtons.set(m, b);
      return b;
    }));

    const toggles: [keyof Settings, string, string][] = [
      ['gridVisible', I.grid, 'Zentimeterraster'],
      ['wallSnap', I.magnet, 'An Wänden einrasten'],
      ['showDimensions', I.dims, 'Abstände zu Wänden/Möbeln'],
      ['showCollisions', I.box, 'Kollisionen hervorheben'],
      ['showSwingZones', I.zones, 'Öffnungsbereiche Fenster/Türen/Schrank'],
      ['showBeam', I.beam, 'Projektionskegel'],
      ['showSightlines', I.eye, 'Sichtachsen zum Bild'],
      ['showHeatmap', I.heat, 'Laufweg-Heatmap'],
      ['showPaths', I.path, 'Laufwege einblenden'],
    ];
    const toggleGroup = group(...toggles.map(([k, svg, t]) => {
      const b = btn(svg, t, () => p.setSettings({ [k]: !p.settings[k] } as Partial<Settings>));
      this.toggleButtons.push({ key: k, el: b });
      return b;
    }));
    const openAll = btn(I.window, 'Fenster & Türen öffnen/schließen', () => {
      const open = !this.allOpeningsOpen();
      p.setSettings({ openWindowInner: open, openWindowOuter: open, openBalconyDoor: open, openEntryDoor: open, openTransoms: open });
    });
    const cinema = btn(I.film, 'Kinomodus (C)', () => p.setSettings({ cinema: !p.settings.cinema }));
    const light = btn(I.bulb, 'Raumbeleuchtung', () => p.setSettings({ artificialLight: !p.settings.artificialLight }));
    const whiteBtn = btn(I.model, 'White Model ⇄ Farbe', () => p.setSettings({ visualMode: p.settings.visualMode === 'white' ? 'color' : 'white' }));
    this.whiteBtn = whiteBtn as HTMLButtonElement;
    this.toggleButtons.push({ key: 'cinema', el: cinema }, { key: 'artificialLight', el: light });
    (openAll as HTMLButtonElement).dataset.k = 'openAll';

    this.undoBtn = btn(I.undo, 'Rückgängig (⌘Z)', () => p.undo());
    this.redoBtn = btn(I.redo, 'Wiederholen (⇧⌘Z)', () => p.redo());

    const file = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } }) as HTMLInputElement;
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (f) {
        const text = await f.text();
        this.behindLoader('Datei wird importiert …', () => p.importJSON(text));
      }
      file.value = '';
    });

    this.projectBar.append(
      brand,
      this.projects.el,
      variants,
      h('div', { class: 'tb-spacer' }),
      group(
        btn(I.upload, 'JSON als Projekt importieren', () => file.click()),
        btn(I.download, 'Projekt als JSON exportieren', () => p.exportJSON()),
        btn(I.copy, 'Projekt teilen und 3D exportieren', () => {
          void import('./ProjectShare').then(({ openProjectShare }) => openProjectShare(p))
            .catch(() => p.emit('toast', { text: 'Teilen konnte nicht geöffnet werden.', kind: 'error' }));
        }),
        h('button', { type: 'button', class: 'tb-btn tb-pdf', title: 'PDF-Bericht erstellen', 'aria-label': 'PDF-Bericht erstellen', onclick: () => openPdfReport(p) }, 'PDF'),
        btn(I.camera, 'Screenshot (PNG)', () => p.screenshot()),
        btn(I.film, 'Automatische Kamerafahrt und Video', () => this.trailer.open()),
        btn(I.info, 'Tastenkürzel (?)', () => this.showHelp(), 'desktop-help'),
        btn(I.gear, 'Einstellungen', () => openSettings(p.storageStatus())),
        file,
      ),
      group(
        btn(I.panelLeft, 'Möbel und Raum', () => this.toggleSide('left'), 'side-left'),
        btn(I.panelRight, 'Eigenschaften und Analyse', () => this.toggleSide('right'), 'side-right'),
      ),
    );
    tb.append(
      viewGroup,
      toolGroup,
      toggleGroup,
      group(openAll, light, cinema, whiteBtn),
      group(this.undoBtn, this.redoBtn),
    );
    this.openAllBtn = openAll;
  }
  private openAllBtn!: HTMLButtonElement;
  private whiteBtn!: HTMLButtonElement;

  private syncToolbar() {
    const p = this.planner;
    for (const [m, b] of this.viewButtons) {
      b.classList.toggle('active', p.rig.mode === m);
      b.style.display = p.viewAvailable(m) ? '' : 'none';
    }
    // Werkzeuge, die nur mit passenden Möbeln etwas zeigen
    const has = (...types: string[]) => p.plan.items.some((i) => i.visible && types.includes(i.type));
    const relevant: Partial<Record<keyof Settings, boolean>> = {
      showBeam: has('projector'),
      showSightlines: has('screen'),
      cinema: has('screen', 'projector') || p.settings.cinema,
    };
    for (const { key, el } of this.toggleButtons) if (key in relevant) el.style.display = relevant[key] ? '' : 'none';
    for (const [m, b] of this.toolButtons) b.classList.toggle('active', p.tool === m);
    for (const { key, el } of this.toggleButtons) el.classList.toggle('active', !!p.settings[key]);
    const s = p.settings;
    this.openAllBtn.disabled = !p.room.openings.length;
    this.openAllBtn.classList.toggle('active', this.allOpeningsOpen());
    this.root.classList.toggle('cinema', s.cinema);
    this.whiteBtn?.classList.toggle('active', s.visualMode === 'white');
    this.updateHud();
    this.updateHint();
  }

  private allOpeningsOpen() {
    const { room, settings: s } = this.planner;
    return room.openings.length > 0 && room.openings.every((op) => op.leaves.every((leaf) => {
      if (leaf.part === 'transom') return s.openTransoms;
      if (op.id === 'entryDoor') return s.openEntryDoor;
      if (op.id === 'balconyDoor') return s.openBalconyDoor;
      return leaf.layer === 'inner' ? s.openWindowInner : s.openWindowOuter;
    }));
  }

  private syncVariantSelect() {
    const p = this.planner;
    clear(this.variantSelect);
    const og2 = h('optgroup', { label: 'Varianten' }, ...p.variants.map((v) => h('option', { value: `saved:${v.id}` }, v.name)));
    const cur = h('option', { value: 'current', disabled: true }, `● ${p.plan.name}`);
    this.variantSelect.append(cur);
    if (p.variants.length) this.variantSelect.append(og2);
    this.variantSelect.value = 'current';
  }

  private updateHud() {
    const p = this.planner;
    const labels: Record<ViewMode, string> = {
      perspective: 'Perspektive · Linke Maus drehen · Rechte Maus verschieben · Rad zoomen',
      top: 'Draufsicht · Ziehen verschiebt die Ansicht · Rad zoomt',
      iso: 'Isometrie · Linke Maus drehen · Rechte Maus verschieben',
      walk: 'Begehen · WASD/Pfeile laufen · Shift schneller · Maus ziehen = umsehen',
      desk: 'Am Schreibtisch · Maus ziehen = umsehen · Rad = Brennweite',
      couch: 'Auf der Couch · Maus ziehen = umsehen · Rad = Brennweite',
      bed: 'Im Bett · Maus ziehen = umsehen · Rad = Brennweite',
    };
    clear(this.viewHud);
    this.viewHud.append(h('span', null, labels[p.rig.mode]));
    if (p.rig.mode === 'top') {
      const s = p.settings;
      this.viewHud.append(h('label', { class: 'hud-toggle' }, h('input', { type: 'checkbox', checked: s.sectionEnabled, onchange: (e: Event) => p.setSettings({ sectionEnabled: (e.target as HTMLInputElement).checked }) }), 'Schnitt'));
      if (s.sectionEnabled) {
        const r = h('input', { type: 'range', min: '0.2', max: '3', step: '0.01', value: String(s.sectionHeight), oninput: (e: Event) => p.setSettings({ sectionHeight: parseFloat((e.target as HTMLInputElement).value) }) });
        this.viewHud.append(r, h('span', { class: 'mono' }, `${Math.round(s.sectionHeight * 100)} cm`));
      }
    }
  }

  private updateHint() {
    const p = this.planner;
    const t: Record<ToolMode, string> = {
      select: 'Klicken = auswählen · ⇧-Klick oder ⇧-Rahmen = Auswahl erweitern · Ziehen = verschieben',
      move: 'Gizmo-Pfeile ziehen · Einrasten an Raster und Wand aktiv',
      rotate: 'Gizmo-Ring ziehen · 5°-Raster beim Einrasten',
      measure: 'Zwei Punkte anklicken · ⇧ achsparallel · Esc abbrechen',
    };
    this.hintEl.textContent = p.selectionIds.length > 1 && (p.tool === 'move' || p.tool === 'rotate')
      ? 'Mehrfachauswahl im Auswahlwerkzeug ziehen · R dreht gemeinsam · Pfeile verschieben'
      : t[p.tool];
  }

  private bindStatus() {
    const p = this.planner;
    const backup = h('button', { type: 'button', class: 'st-backup', onclick: () => p.exportBackup() }, 'Sicherung empfohlen');
    const storage = () => {
      const state = p.storageStatus();
      backup.hidden = !state.backupSuggested && !state.problem;
      backup.textContent = state.problem ? 'Projekte sichern' : 'Sicherung empfohlen';
      backup.title = state.problem ? 'Der Arbeitsstand konnte nicht gespeichert werden. Als JSON sichern.'
        : 'Alle Projekte als JSON sichern';
    };
    p.on('storage', storage);
    storage();
    this.status.append(this.cursorEl, backup, this.selEl, this.sumEl, h('span', { class: 'st-flex' }), this.hintEl, legalLinks('legal-links st-legal'));
    p.on('cursor', (c) => {
      this.cursorEl.textContent = c ? `x ${(c[0] * 100).toFixed(1).replace('.', ',')} · y ${(c[1] * 100).toFixed(1).replace('.', ',')} cm` : '–';
    });
    const sel = () => {
      const it = p.getItem(p.selection);
      this.selEl.textContent = p.selectionIds.length > 1 ? `${p.selectionIds.length} Objekte ausgewählt`
        : it ? `${it.name} · ${Math.round((it.rot * 180) / Math.PI)}°` : `${p.plan.items.length} Objekte`;
      this.updateHint();
    };
    p.on('selection', sel);
    p.on('plan', sel);
    sel();
    p.on('analysis', (r) => {
      const e = r.warnings.filter((w) => w.severity === 'error').length;
      const w = r.warnings.filter((x) => x.severity === 'warn').length;
      clear(this.sumEl);
      this.sumEl.append(
        h('span', { class: e ? 'pill error' : 'pill ok' }, e ? `${e} Konflikte` : 'keine Konflikte'),
        h('span', { class: w ? 'pill warn' : 'pill ok' }, `${w} Hinweise`),
        h('span', { class: 'muted' }, `${p.room.area.toFixed(1).replace('.', ',')} m² · ${p.plan.name}`),
      );
    });
  }

  private toggleSide(side: 'left' | 'right') {
    if (matchMedia('(max-width: 760px)').matches) {
      this.root.dataset.mobilePanel = this.root.dataset.mobilePanel === side ? '' : side;
      return;
    }
    const p = this.planner;
    if (side === 'left') p.setSettings({ leftCollapsed: !p.settings.leftCollapsed });
    else p.setSettings({ rightCollapsed: !p.settings.rightCollapsed });
    this.applyCollapse();
  }

  private applyCollapse() {
    const s = this.planner.settings;
    this.root.classList.toggle('left-collapsed', s.leftCollapsed);
    this.root.classList.toggle('right-collapsed', s.rightCollapsed);
    setTimeout(() => this.planner.requestRender(), 220);
  }

  toast(text: string, kind: 'info' | 'error' | 'ok' = 'info') {
    const el = h('div', { class: `toast ${kind}` }, text);
    this.toastEl.append(el);
    setTimeout(() => el.classList.add('out'), 2200);
    setTimeout(() => el.remove(), 2600);
  }

  private showHelp() {
    const rows: [string, string][] = [
      ['1–7', 'Perspektive, Draufsicht, Isometrie, Begehen, Schreibtisch, Sitzmöbel, Bett'],
      ['V / G / E / M', 'Werkzeug: Auswählen, Verschieben, Drehen, Messen'],
      ['⇧-Klick / ⇧-Rahmen', 'Weitere Objekte zur Auswahl hinzufügen'],
      ['Ziehen', 'Möbel verschieben (rastet an Raster und Wänden ein, Alt = frei)'],
      ['R / ⇧R', 'Auswahl um 15° / 90° drehen'],
      ['Pfeiltasten', 'Auswahl um 1 cm verschieben (⇧ = 10 cm)'],
      ['⌘D', 'Duplizieren'],
      ['⌘C / ⌘V', 'Möbel kopieren und in diesem oder einem anderen Projekt einfügen'],
      ['Entf', 'Entfernen'],
      ['⌘Z / ⇧⌘Z', 'Rückgängig / Wiederholen'],
      ['F / Doppelklick', 'Auf Auswahl fokussieren'],
      ['C', 'Kinomodus'],
      ['WASD', 'Laufen in der Begehen-Ansicht'],
      ['Labels ziehen', 'Zahlenwerte in der Seitenleiste per Ziehen am Feldnamen ändern'],
    ];
    const overlay = h('div', { class: 'modal-backdrop', onclick: (e: Event) => { if (e.target === overlay) overlay.remove(); } });
    overlay.append(h('div', { class: 'modal' },
      h('div', { class: 'modal-head' }, h('h2', null, 'Tastenkürzel'), h('button', { class: 'icon-btn', onclick: () => overlay.remove() }, icon(I.x))),
      h('div', { class: 'modal-body' }, h('div', { class: 'kv keys' }, ...rows.flatMap(([k, v]) => [h('span', { class: 'k' }, h('kbd', null, k)), h('span', { class: 'v' }, v)]))),
    ));
    document.body.append(overlay);
  }
}
