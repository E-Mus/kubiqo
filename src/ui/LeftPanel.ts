import type { Settings } from '../core/types';
import type { Planner } from '../scene/Planner';
import { SPECIAL_LIBRARY, UNIVERSAL_LIBRARY, getDef } from '../furniture/registry';
import { DEFAULT_EXTERIOR, DEFAULT_ROOM, FLOOR_FINISHES, ROOM_ASSUMPTIONS, ROOM_SURFACE_COLORS, cloneRoomConfig, isRoomColor, type FloorFinish, type RoomConfig, type RoomSurfaces } from '../config/room';
import { dayLabel, dayToISO, fmtHour, isoToDay, nowInZone, zoneFromLongitude, zoneLabel, zoneOf, type DstRule } from '../render/sun';
import { COMPASS, CUSTOM_REGION, DEFAULT_REGION, DST_OPTIONS, REGIONS, UTC_OFFSETS, regionById } from '../config/regions';
import { lightCategory } from '../scene/Planner';
import { LIGHT_SCENES, type LightScene } from '../scene/LightFx';
import { clear, h, icon, parseNum } from './dom';
import { numberField, section, selectField, toggleField } from './fields';
import { constructionControls } from './ConstructionControls';
import { FURNITURE_ICONS, I } from './icons';

type Tab = 'library' | 'scene' | 'variants' | 'room' | 'light';

export class LeftPanel {
  readonly el = h('div', { class: 'left' });
  private tabs = h('div', { class: 'tabs' });
  private body = h('div', { class: 'panel-body' });
  private tab: Tab = 'library';
  private libraryQuery = '';

  constructor(
    private p: Planner,
    private openCompare: () => void,
    private openSave: () => void,
    private editProjectRoom: () => void,
    private proposeVariants: () => void,
  ) {
    this.el.append(this.tabs, this.body);
    p.on('plan', () => (this.tab === 'scene' || this.tab === 'variants') && this.render());
    p.on('selection', () => this.tab === 'scene' && this.render());
    p.on('clipboard', () => this.tab === 'scene' && this.render());
    p.on('variants', () => this.tab === 'variants' && this.render());
    p.on('project', () => this.render());
    p.on('room', () => this.tab === 'room' && !this.editing() && this.render());
    p.on('settings', () => (this.tab === 'light' || this.tab === 'room') && !this.editing() && this.render());
    this.render();
  }

  private editing() {
    const a = document.activeElement as HTMLElement | null;
    return !!a && this.el.contains(a) && ['INPUT', 'SELECT', 'TEXTAREA'].includes(a.tagName);
  }

  setTab(t: Tab) {
    this.tab = t;
    this.render();
  }

  private render() {
    clear(this.tabs);
    const tabs: [Tab, string, string][] = [
      ['library', 'Möbel', I.plus],
      ['scene', 'Szene', I.layers],
      ['variants', 'Varianten', I.variants],
      ['room', 'Raum', I.home],
      ['light', 'Licht', I.sun],
    ];
    for (const [id, label, svg] of tabs) {
      this.tabs.append(h('button', {
        class: `tab ${this.tab === id ? 'active' : ''}`,
        onclick: () => this.setTab(id), title: label, 'aria-label': label, 'aria-pressed': String(this.tab === id),
      }, icon(svg), h('span', null, label)));
    }
    const scroll = this.body.scrollTop;
    clear(this.body);
    if (this.tab === 'library') this.renderLibrary();
    if (this.tab === 'scene') this.renderScene();
    if (this.tab === 'variants') this.renderVariants();
    if (this.tab === 'room') this.renderRoom();
    if (this.tab === 'light') this.renderLight();
    this.body.scrollTop = scroll;
  }

  // --- Bibliothek ---
  private renderLibrary() {
    const search = h('input', { class: 'txt big', type: 'search', placeholder: 'Möbel suchen …', value: this.libraryQuery, 'aria-label': 'Möbel suchen' });
    const results = h('div');
    const specialTypes = new Set(SPECIAL_LIBRARY.flatMap((group) => group.types));
    const usesSpecial = [this.p.plan, ...this.p.variants.map((variant) => variant.plan)]
      .some((plan) => plan.items.some((item) => specialTypes.has(item.type)));
    let specialOpen = usesSpecial;
    const refresh = () => {
      this.libraryQuery = search.value;
      const query = this.libraryQuery.trim().toLocaleLowerCase('de');
      const words = query ? query.split(/\s+/) : [];
      const groups = (list: typeof UNIVERSAL_LIBRARY) => list.flatMap(({ label, types }) => {
        const cards = types.flatMap((type) => {
          const d = getDef(type);
          const variants = d.variants?.map((v) => v.label) ?? [];
          const keywords = [label, d.label, d.defaultName, d.description, ...variants].join(' ').toLocaleLowerCase('de');
          if (!words.every((word) => keywords.includes(word))) return [];
          return [h('button', { class: 'lib-item', type: 'button', title: d.description, onclick: () => this.p.addItem(type) },
            icon(FURNITURE_ICONS[type] ?? I.box, 'ic lib-ic'),
            h('span', { class: 'lib-name' }, d.label),
          )];
        });
        return cards.length ? [section(label, [h('div', { class: 'lib-grid' }, cards)])] : [];
      });
      const main = groups(UNIVERSAL_LIBRARY);
      const additional = groups(SPECIAL_LIBRARY);
      clear(results);
      results.append(...main);
      if (additional.length) {
        const special = section('Spezial & WG', additional, { open: Boolean(query) || specialOpen });
        if (!query) special.addEventListener('toggle', () => { specialOpen = special.open; });
        results.append(special);
      }
      if (!main.length && !additional.length) results.append(h('p', { class: 'muted small pad' }, 'Keine Möbel gefunden.'));
    };
    search.addEventListener('input', refresh);
    this.body.append(h('div', { class: 'pad' }, search), results);
    refresh();
  }

  private surfaceSection() {
    const { p } = this;
    const update = (patch: Partial<RoomSurfaces>) => {
      p.setRoomConfig({
        ...cloneRoomConfig(p.roomConfig),
        surfaces: { ...p.roomConfig.surfaces, ...patch },
      });
    };
    const colors = p.roomConfig.surfaces;
    const paint = (value: string | undefined, fallback: string) => isRoomColor(value) ? value : fallback;
    const colorField = (label: string, value: string, change: (value: string) => void) =>
      h('label', { class: 'surface-color' }, h('span', null, label), h('input', {
        type: 'color', value, onchange: (event: Event) => change((event.target as HTMLInputElement).value),
      }));

    const wear = numberField('Abnutzung des Lacks', p.roomConfig.floor.wear, '', { min: 0, max: 1, step: 0.05, slider: true,
      onChange: (value) => p.setRoomConfig({ ...cloneRoomConfig(p.roomConfig), floor: { ...p.roomConfig.floor, wear: value } }),
    });
    wear.classList.add('surface-wear');
    wear.hidden = p.roomConfig.floor.finish !== 'paintedRed';
    const floor = selectField('Bodenbelag', p.roomConfig.floor.finish, [...FLOOR_FINISHES], (value) => {
      const finish = value as FloorFinish;
      p.setRoomConfig({ ...cloneRoomConfig(p.roomConfig), floor: { ...p.roomConfig.floor, finish } });
      wear.hidden = finish !== 'paintedRed';
    });

    const wall = h('select', { class: 'sel', 'aria-label': 'Akzentwand' }, ...p.room.segments.map((seg) =>
      h('option', { value: String(seg.index) }, seg.label)));
    const accent = h('input', { type: 'color', onchange: (event: Event) => {
      const index = Number(wall.value);
      update({ wallAccents: { ...p.roomConfig.surfaces?.wallAccents, [index]: (event.target as HTMLInputElement).value } });
      refreshAccent();
    } });
    const clearAccent = h('button', { type: 'button', class: 'btn', onclick: () => {
      const wallAccents = { ...p.roomConfig.surfaces?.wallAccents };
      delete wallAccents[Number(wall.value)];
      accent.focus();
      update({ wallAccents });
      refreshAccent();
    } }, 'Akzentfarbe zurücksetzen');
    const refreshAccent = () => {
      const activeColor = p.roomConfig.surfaces?.wallAccents?.[Number(wall.value)];
      accent.value = paint(activeColor, paint(p.roomConfig.surfaces?.wallColor, ROOM_SURFACE_COLORS.wall));
      clearAccent.disabled = !isRoomColor(activeColor);
    };
    wall.addEventListener('change', refreshAccent);
    refreshAccent();
    return section('Oberflächen', [
      floor, wear,
      colorField('Wandfarbe', paint(colors?.wallColor, ROOM_SURFACE_COLORS.wall), (wallColor) => {
        update({ wallColor });
        refreshAccent();
      }),
      colorField('Deckenfarbe', paint(colors?.ceilingColor, ROOM_SURFACE_COLORS.ceiling), (ceilingColor) => update({ ceilingColor })),
      toggleField('Sockelleisten · 6 cm', !!colors?.baseboards, (baseboards) => update({ baseboards })),
      section('Akzentwand', [
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Wand'), wall),
        h('label', { class: 'surface-color' }, 'Akzentfarbe', accent),
        clearAccent,
      ], { open: false }),
    ]);
  }

  // --- Szenenübersicht ---
  private renderScene() {
    const r = this.p.report;
    const errIds = new Set((r?.warnings ?? []).filter((w) => w.severity === 'error').flatMap((w) => w.itemIds ?? []));
    const list = h('div', { class: 'outliner' });
    for (const it of this.p.plan.items) {
      const sel = this.p.selectionIds.includes(it.id);
      list.append(h('div', {
        class: `out-row ${sel ? 'selected' : ''} ${it.visible ? '' : 'hidden-item'}`,
        onclick: (event: MouseEvent) => this.p.select(it.id, event.shiftKey), ondblclick: () => this.p.focusItem(it.id),
      },
        icon(FURNITURE_ICONS[it.type] ?? I.box, 'ic out-ic'),
        h('button', { type: 'button', class: 'out-name', 'aria-pressed': String(sel) }, it.name),
        it.groupId ? h('span', { class: 'muted small', title: 'Teil einer Gruppe' }, icon(I.layers)) : null,
        errIds.has(it.id) ? h('span', { class: 'dot-err', title: 'Konflikt' }) : null,
        h('button', { class: 'mini', title: it.locked ? 'Entsperren' : 'Sperren', onclick: (e: Event) => { e.stopPropagation(); this.p.updateItem(it.id, { locked: !it.locked }); } }, icon(it.locked ? I.lock : I.unlock)),
        h('button', { class: 'mini', title: it.visible ? 'Ausblenden' : 'Einblenden', onclick: (e: Event) => { e.stopPropagation(); this.p.updateItem(it.id, { visible: !it.visible }); } }, icon(it.visible ? I.eye : I.eyeOff)),
      ));
    }
    this.body.append(section(`Objekte`, [
      h('div', { class: 'row-btns pad' },
        h('button', { class: 'btn', type: 'button', disabled: !this.p.selection, onclick: () => this.p.copySelection() }, 'Kopieren'),
        h('button', { class: 'btn', type: 'button', disabled: !this.p.canPasteObjects, onclick: () => this.p.pasteObjects() }, 'Einfügen'),
      ),
      list,
    ], { badge: String(this.p.plan.items.length) }));
    const m = this.p.measurements.length;
    this.body.append(section('Messungen', [
      h('p', { class: 'muted small' }, m ? `${m} Messung(en). Werkzeug „Messen“ (M): zwei Punkte anklicken, Shift = achsparallel.` : 'Werkzeug „Messen“ (M): zwei Punkte auf beliebigen Flächen anklicken, Shift = achsparallel.'),
      m ? h('button', { class: 'btn', onclick: () => this.p.clearMeasurements() }, 'Messungen löschen') : null,
    ], { open: false }));
  }

  // --- Varianten ---
  private renderVariants() {
    const cur = this.p.plan.origin;
    this.body.append(h('div', { class: 'row-btns pad' },
      h('button', { class: 'btn primary', onclick: () => this.openSave() }, icon(I.save), 'Aktuellen Stand speichern'),
      h('button', { class: 'btn', onclick: () => this.openCompare() }, icon(I.columns), 'Vergleichen'),
      h('button', { class: 'btn', onclick: this.proposeVariants }, icon(I.plus), 'Varianten vorschlagen'),
    ));
    const saved = this.p.variants;
    this.body.append(section('Varianten', saved.length ? saved.map((v) => h('div', { class: `variant saved ${cur === v.id ? 'active' : ''}` },
      h('div', { class: 'v-head' },
        h('b', null, v.name),
        h('button', { class: 'btn small', onclick: () => this.p.loadVariant(v.id) }, 'Laden'),
        h('button', { class: 'mini', title: 'Mit aktuellem Stand überschreiben', onclick: () => this.p.overwriteVariant(v.id) }, icon(I.save)),
        h('button', { class: 'mini danger', title: 'Löschen', onclick: () => { if (confirm(`„${v.name}“ löschen?`)) this.p.deleteVariant(v.id); } }, icon(I.trash)),
      ),
      h('div', { class: 'muted small' }, new Date(v.savedAt).toLocaleString('de-DE'), ` · ${v.plan.items.length} Objekte`),
    )) : [h('p', { class: 'muted small' }, 'Noch nichts gespeichert. Gespeicherte Varianten liegen im Projektspeicher dieses Browsers und im JSON-Export.')]));
  }

  // --- Raum ---
  private renderRoom() {
    const p = this.p;
    if (p.canEditContour) {
      const update = (patch: Partial<RoomConfig>) => p.setRoomConfig({ ...cloneRoomConfig(p.roomConfig), ...patch });
      this.body.append(section('Grundriss', [
        h('div', { class: 'kv' },
          h('span', null, 'Fläche'), h('b', null, `${p.room.area.toLocaleString('de-DE', { maximumFractionDigits: 2 })} m²`),
          h('span', null, 'Deckenhöhe'), h('b', null, `${p.roomConfig.ceilingHeight} cm`),
          h('span', null, 'Türen und Fenster'), h('b', null, p.room.openings.length),
        ),
        h('button', { class: 'btn primary', onclick: this.editProjectRoom }, 'Raum bearbeiten'),
      ]));
      this.body.append(this.surfaceSection(), constructionControls(p));
      if (p.room.openings.length) this.body.append(section('Fenster & Türen', [
        p.room.openings.some((op) => op.id === 'window') ? toggleField('Fenster öffnen', p.settings.openWindowInner, (v) => p.setSettings({ openWindowInner: v })) : null,
        p.room.openings.some((op) => op.id === 'entryDoor') ? toggleField('Türen öffnen', p.settings.openEntryDoor, (v) => p.setSettings({ openEntryDoor: v })) : null,
        toggleField('Öffnungsbereiche anzeigen', p.settings.showSwingZones, (v) => p.setSettings({ showSwingZones: v })),
      ]));
      this.body.append(this.locationSection(update));
      return;
    }
    const cfg = cloneRoomConfig(p.roomConfig);
    const set = (fn: (c: RoomConfig) => void, live = false) => {
      const c = cloneRoomConfig(p.roomConfig);
      fn(c);
      p.setRoomConfig(c, { live });
    };
    const cmField = (label: string, get: (c: RoomConfig) => number, put: (c: RoomConfig, v: number) => void, o: { min?: number; max?: number; step?: number; assumption?: boolean; hint?: string } = {}) =>
      numberField(label, get(cfg) / 100, 'cm', {
        ...o, step: o.step ?? 0.005,
        onInput: (v) => set((c) => put(c, Math.round(v * 1000) / 10), true),
        onChange: (v) => { set((c) => put(c, Math.round(v * 1000) / 10), true); p.endEdit(); },
      });

    // Abweichungen
    const room = p.room;
    const disc = room.discrepancies.map((d) => h('div', { class: 'issue warn' }, icon(I.warn), h('div', null, h('b', null, d.label), h('div', { class: 'small' }, `Gemessen ${d.measured.toFixed(1).replace('.', ',')} cm · Modell ${d.model.toFixed(1).replace('.', ',')} cm · Δ ${d.delta > 0 ? '+' : ''}${d.delta.toFixed(1).replace('.', ',')} cm`), h('div', { class: 'small muted' }, d.note))));
    for (const e of room.errors) disc.push(h('div', { class: 'issue error' }, icon(I.error), h('span', null, e)));
    this.body.append(section('Abweichungen im Aufmaß', disc.length ? disc : [h('div', { class: 'issue ok' }, icon(I.check), h('span', null, 'Alle Messwerte stimmen mit der Kontur überein.'))], { badge: String(disc.length) }));

    // Kontur
    const pts = h('div', { class: 'poly' });
    cfg.polygon.forEach((pt, i) => {
      const inp = (k: 0 | 1) => h('input', {
        class: 'num', value: String(pt[k]).replace('.', ','), onchange: (e: Event) => {
          const v = parseNum((e.target as HTMLInputElement).value);
          if (Number.isFinite(v)) set((c) => { c.polygon[i][k] = v; });
        },
      });
      const seg = room.segments[i];
      pts.append(h('div', { class: 'poly-row' }, h('span', { class: 'muted' }, `P${i + 1}`), inp(0), inp(1), h('span', { class: 'muted small', title: seg?.label }, seg ? `→ ${(seg.length * 100).toFixed(1).replace('.', ',')}` : '')));
    });
    this.body.append(section('Raumkontur (cm)', [
      h('p', { class: 'muted small' }, 'Ursprung oben links an der Balkonseite. x nach rechts, y nach unten. Rechts die resultierende Wandlänge zum nächsten Punkt.'),
      h('div', { class: 'poly-row head' }, h('span'), h('span', { class: 'muted small' }, 'x'), h('span', { class: 'muted small' }, 'y'), h('span', { class: 'muted small' }, 'Wand')),
      pts,
      cmField('Deckenhöhe', (c) => c.ceilingHeight, (c, v) => { c.ceilingHeight = v; }, { min: 2, max: 4 }),
      h('div', { class: 'grid2' },
        cmField('Außenwand', (c) => c.wallThickness.exterior, (c, v) => { c.wallThickness.exterior = v; }, { min: 0.05, max: 0.8, assumption: true }),
        cmField('Innenwand', (c) => c.wallThickness.interior, (c, v) => { c.wallThickness.interior = v; }, { min: 0.05, max: 0.5, assumption: true }),
      ),
      cfg.name === DEFAULT_ROOM.name ? h('button', { class: 'btn', onclick: () => { if (confirm('Geometrie auf den Beispielgrundriss zurücksetzen?')) p.resetRoom(cloneRoomConfig(DEFAULT_ROOM)); } }, 'Beispielgeometrie zurücksetzen') : null,
    ], { open: false }));
    this.body.append(this.surfaceSection(), constructionControls(p));

    // Fensterwand
    const kindLabel = { wall: 'Wand', window: 'Fenster', balconyDoor: 'Balkontür' } as const;
    const chain = cfg.windowWall.chain.map((part, i) => {
      const res = room.chainResolved[i];
      return h('div', { class: 'chain-row' },
        h('span', null, kindLabel[part.kind]),
        h('input', { class: 'num', value: String(part.length).replace('.', ','), onchange: (e: Event) => { const v = parseNum((e.target as HTMLInputElement).value); if (Number.isFinite(v)) set((c) => { c.windowWall.chain[i].length = v; }); } }),
        h('span', { class: 'muted small' }, res ? `→ ${res.model.toFixed(1).replace('.', ',')}` : ''),
      );
    });
    this.body.append(section('Maßkette Fensterwand', [
      h('div', { class: 'chain' }, ...chain),
      selectField('Abweichung ausgleichen', cfg.windowWall.reconcile, [
        { value: 'scaleWalls', label: 'Nur Wandstücke skalieren' },
        { value: 'scaleAll', label: 'Gesamte Kette skalieren' },
        { value: 'absorbLeft', label: 'Linkes Wandstück anpassen' },
        { value: 'absorbRight', label: 'Rechtes Wandstück anpassen' },
      ], (v) => set((c) => { c.windowWall.reconcile = v as RoomConfig['windowWall']['reconcile']; })),
    ], { open: false }));

    // Öffnungen
    const w = cfg.window, bd = cfg.balconyDoor, ed = cfg.entryDoor;
    this.body.append(section('Fenster & Türen', [
      h('div', { class: 'row-btns' },
        toggleBtn('Fenster innen', p.settings.openWindowInner, (v) => p.setSettings({ openWindowInner: v })),
        toggleBtn('Fenster außen', p.settings.openWindowOuter, (v) => p.setSettings({ openWindowOuter: v })),
        toggleBtn('Oberlichter', p.settings.openTransoms, (v) => p.setSettings({ openTransoms: v })),
        toggleBtn('Balkontür', p.settings.openBalconyDoor, (v) => p.setSettings({ openBalconyDoor: v })),
        toggleBtn('Eingangstür', p.settings.openEntryDoor, (v) => p.setSettings({ openEntryDoor: v })),
      ),
      toggleField('Öffnungsbereiche anzeigen', p.settings.showSwingZones, (v) => p.setSettings({ showSwingZones: v })),
      h('div', { class: 'cat' }, 'Doppelkastenfenster'),
      h('div', { class: 'grid2' },
        cmField('Brüstungshöhe', (c) => c.window.sillHeight, (c, v) => { c.window.sillHeight = v; }, { min: 0.2, max: 1.5, assumption: true }),
        cmField('Fensterhöhe', (c) => c.window.height, (c, v) => { c.window.height = v; }, { min: 0.6, max: 2.8, assumption: true }),
        cmField('Oberlicht', (c) => c.window.transomHeight, (c, v) => { c.window.transomHeight = v; }, { min: 0, max: 0.8, assumption: true }),
        cmField('Kastentiefe', (c) => c.window.boxDepth, (c, v) => { c.window.boxDepth = v; }, { min: 0.05, max: 0.4, assumption: true }),
        cmField('Rahmenbreite', (c) => c.window.frameWidth, (c, v) => { c.window.frameWidth = v; }, { min: 0.02, max: 0.15, assumption: true }),
        numberField('Öffnungswinkel', w.openAngle, 'deg', { min: 30, max: 175, step: 5, onChange: (v) => set((c) => { c.window.openAngle = v; }) }),
        numberField('Flügel je Ebene', w.leafCount, '', { min: 1, max: 3, step: 1, onChange: (v) => set((c) => { c.window.leafCount = Math.round(v); }) }),
        numberField('Oberlicht-Flügel', w.transomLeafCount, '', { min: 1, max: 3, step: 1, onChange: (v) => set((c) => { c.window.transomLeafCount = Math.round(v); }) }),
      ),
      toggleField('Äußere Fensterflügel öffnen nach außen', w.outerOpensOutward, (v) => set((c) => { c.window.outerOpensOutward = v; }), { assumption: true }),
      h('div', { class: 'cat' }, 'Balkontür'),
      h('div', { class: 'grid2' },
        cmField('Höhe', (c) => c.balconyDoor.height, (c, v) => { c.balconyDoor.height = v; }, { min: 1.8, max: 2.9, assumption: true }),
        cmField('Schwelle', (c) => c.balconyDoor.thresholdHeight, (c, v) => { c.balconyDoor.thresholdHeight = v; }, { min: 0, max: 0.3, assumption: true }),
        cmField('Oberlicht', (c) => c.balconyDoor.transomHeight, (c, v) => { c.balconyDoor.transomHeight = v; }, { min: 0, max: 0.8, assumption: true }),
        numberField('Flügel', bd.leafCount, '', { min: 1, max: 2, step: 1, onChange: (v) => set((c) => { c.balconyDoor.leafCount = Math.round(v); }) }),
        numberField('Öffnungswinkel', bd.openAngle, 'deg', { min: 30, max: 175, step: 5, onChange: (v) => set((c) => { c.balconyDoor.openAngle = v; }) }),
        cmField('Balkontiefe', (c) => c.balcony.depth, (c, v) => { c.balcony.depth = v; }, { min: 0.4, max: 3, assumption: true }),
      ),
      toggleField('Kastendoppeltür (zweite Türebene)', bd.double, (v) => set((c) => { c.balconyDoor.double = v; })),
      toggleField('Balkon über die ganze Breite', cfg.balcony.fullWidth, (v) => set((c) => { c.balcony.fullWidth = v; })),
      h('div', { class: 'cat' }, 'Eingangstür (in der Schräge)'),
      h('div', { class: 'grid2' },
        cmField('Breite', (c) => c.entryDoor.width, (c, v) => { c.entryDoor.width = v; c.entryDoor.widthMeasured = true; }, { min: 0.6, max: 1.2 }),
        cmField('Höhe', (c) => c.entryDoor.height, (c, v) => { c.entryDoor.height = v; }, { min: 1.8, max: 2.6, assumption: true }),
        numberField('Öffnungswinkel', ed.openAngle, 'deg', { min: 30, max: 175, step: 5, onChange: (v) => set((c) => { c.entryDoor.openAngle = v; }) }),
        cmField('Versatz vom Rand', (c) => c.entryDoor.offset ?? Math.round(((room.segments[c.entryDoor.segment]?.length ?? 1) * 100 - c.entryDoor.width) / 2 * 10) / 10, (c, v) => { c.entryDoor.offset = v; }, { min: 0, max: 1.4, assumption: true, hint: 'vom oberen Ende der Schräge' }),
      ),
      selectField('Türband', ed.hinge, [{ value: 'start', label: 'An der rechten Wand' }, { value: 'end', label: 'An der unteren Wand' }], (v) => set((c) => { c.entryDoor.hinge = v as 'start' | 'end'; c.entryDoor.hingeMeasured = true; })),
      h('button', { class: 'btn small', onclick: () => set((c) => { c.entryDoor.offset = null; }) }, 'Tür mittig setzen'),
    ]));

    // Wände
    const s = p.settings;
    this.body.append(section('Wände & Decke', [
      selectField('Wände vor der Kamera', s.wallMode, [{ value: 'auto', label: 'Automatisch ausblenden' }, { value: 'ghost', label: 'Transparent' }, { value: 'solid', label: 'Immer sichtbar' }], (v) => p.setSettings({ wallMode: v as typeof s.wallMode })),
      selectField('Decke', s.ceiling, [{ value: 'auto', label: 'Automatisch' }, { value: 'show', label: 'Immer sichtbar' }, { value: 'hide', label: 'Ausblenden' }], (v) => p.setSettings({ ceiling: v as typeof s.ceiling })),
      h('div', { class: 'walls' }, ...room.segments.map((seg) => toggleField(`${seg.index + 1}. ${seg.label}`, !s.hiddenWalls.includes(seg.index), (vis) => p.setSettings({ hiddenWalls: vis ? s.hiddenWalls.filter((x) => x !== seg.index) : [...s.hiddenWalls, seg.index] })))),
      toggleField('Horizontalschnitt (Draufsicht)', s.sectionEnabled, (v) => p.setSettings({ sectionEnabled: v })),
      numberField('Schnitthöhe', s.sectionHeight, 'cm', { min: 0.2, max: 3, step: 0.01, slider: true, onInput: (v) => p.setSettings({ sectionHeight: v }), onChange: (v) => p.setSettings({ sectionHeight: v }) }),
    ], { open: false }));

    // Standort und modellierte Umgebung
    const ex = { ...DEFAULT_EXTERIOR, ...cfg.exterior };
    const setEx = (k: keyof typeof ex, v: number | boolean) => set((c) => { c.exterior = { ...ex, ...(c.exterior ?? {}), [k]: v }; });
    this.body.append(section('Standort & Umgebung', [
      h('p', { class: 'muted small' }, 'Die modellierte Umgebung veranschaulicht die Verschattung. Mit A markierte Werte sind Annahmen.'),
      numberField('Balkonseite zeigt nach', cfg.orientation.balconyAzimuth, 'deg', { min: 0, max: 359, step: 0.1, onChange: (v) => set((c) => { c.orientation.balconyAzimuth = v; }) }),
      numberField('Breitengrad', cfg.orientation.latitude, 'deg', { min: 35, max: 60, step: 0.0001, onChange: (v) => set((c) => { c.orientation.latitude = v; }) }),
      numberField('Längengrad', cfg.orientation.longitude ?? 10, 'deg', { min: -180, max: 180, step: 0.0001, onChange: (v) => set((c) => { c.orientation.longitude = v; }) }),
      numberField('Fußboden über Straße', cfg.floorLevelAboveGround / 100, 'cm', { min: 0, max: 40, step: 0.1, assumption: true, onChange: (v) => set((c) => { c.floorLevelAboveGround = Math.round(v * 100); }) }),
      numberField('Zimmermitte ab Fassadenkante', ex.roomOffset / 100, 'cm', { min: 0, max: 24, step: 0.1, assumption: true, onChange: (v) => setEx('roomOffset', Math.round(v * 100)) }),
      numberField('Geschosse gegenüber', ex.oppositeLevels ?? 4, '', { min: 1, max: 10, step: 1, assumption: true, onChange: (v) => setEx('oppositeLevels', Math.round(v)) }),
      numberField('Geschosshöhe (Umgebung)', ex.storeyHeight / 100, 'cm', { min: 2.5, max: 4.5, step: 0.05, assumption: true, onChange: (v) => setEx('storeyHeight', Math.round(v * 100)) }),
      numberField('Dachgeschoss-Höhe', ex.roofHeight / 100, 'cm', { min: 0, max: 8, step: 0.1, assumption: true, onChange: (v) => setEx('roofHeight', Math.round(v * 100)) }),
      numberField('Zusatzgeschosse Nachbarhäuser', ex.extraLevels, '', { min: 0, max: 4, step: 1, assumption: true, onChange: (v) => setEx('extraLevels', Math.round(v)) }),
      numberField('Gehweg (unsere Seite)', ex.sidewalkNear / 100, 'cm', { min: 1, max: 12, step: 0.1, assumption: true, onChange: (v) => setEx('sidewalkNear', Math.round(v * 100)) }),
      numberField('Fahrbahn inkl. Parkstreifen', ex.streetWidth / 100, 'cm', { min: 4, max: 25, step: 0.1, assumption: true, onChange: (v) => setEx('streetWidth', Math.round(v * 100)) }),
      toggleField('Außenwelt anzeigen', ex.street, (v) => setEx('street', v)),
    ], { open: false }));

    this.body.append(section('Annahmen', [h('ul', { class: 'small assumptions' }, ...ROOM_ASSUMPTIONS.map((a) => h('li', null, a)))], { open: false }));
  }

  /** Standort & Ausrichtung für eigene Projekte: alles freiwillig, Standard Mitteleuropa */
  private locationSection(update: (patch: Partial<RoomConfig>) => void) {
    const o = this.p.roomConfig.orientation;
    const setO = (patch: Partial<RoomConfig['orientation']>) => update({ orientation: { ...this.p.roomConfig.orientation, ...patch } });
    const regionId = o.region ?? (o.latitude === 50 && (o.longitude ?? 10) === 10 ? DEFAULT_REGION : CUSTOM_REGION);
    const custom = regionId === CUSTOM_REGION;
    const zone = zoneOf(o);
    const exact = COMPASS.find((c) => Math.abs(c.deg - o.balconyAzimuth) < 0.05);
    const offsets = UTC_OFFSETS.includes(zone.utcOffset) ? UTC_OFFSETS : [...UTC_OFFSETS, zone.utcOffset].sort((x, y) => x - y);
    return section('Standort & Ausrichtung (optional)', [
      h('p', { class: 'muted small' }, 'Nur für den Sonnenstand. Ohne Angabe rechnet der Planer mit Mitteleuropa. Eine ungefähre Region reicht, die Angaben bleiben in deinem Browser.'),
      selectField('Region', regionId, [
        ...REGIONS.map((r) => ({ value: r.id, label: r.label })),
        { value: CUSTOM_REGION, label: 'Eigene Koordinaten …' },
      ], (v) => {
        const r = regionById(v);
        if (r) setO({ region: r.id, latitude: r.lat, longitude: r.lon, utcOffset: r.utcOffset, dst: r.dst });
        else setO({ region: CUSTOM_REGION });
      }),
      custom ? numberField('Breitengrad', o.latitude, 'deg', { min: -89, max: 89, step: 0.1, onChange: (v) => setO({ latitude: v }) }) : null,
      custom ? numberField('Längengrad', o.longitude ?? 10, 'deg', { min: -180, max: 180, step: 0.1, onChange: (v) => setO({ longitude: v }) }) : null,
      custom ? selectField('Zeitzone', String(zone.utcOffset), offsets.map((x) => ({ value: String(x), label: zoneLabel({ utcOffset: x, dst: 'none' }, x) })), (v) => setO({ utcOffset: Number(v) })) : null,
      custom ? selectField('Sommerzeit', zone.dst, DST_OPTIONS, (v) => setO({ dst: v as DstRule })) : null,
      custom ? h('button', { class: 'btn small', onclick: () => setO(zoneFromLongitude(o.longitude ?? 10)) }, 'Zeitzone aus dem Längengrad schätzen') : null,
      selectField('Obere Wand zeigt nach', exact ? String(exact.deg) : 'exact', [
        ...COMPASS.map((c) => ({ value: String(c.deg), label: c.label })),
        ...(exact ? [] : [{ value: 'exact', label: `${o.balconyAzimuth.toLocaleString('de-DE')}° (eigener Winkel)` }]),
      ], (v) => { if (v !== 'exact') setO({ balconyAzimuth: Number(v) }); }, { hint: 'Richtung, in die man durch die obere Wand nach draußen schaut' }),
      numberField('Genauer Winkel', o.balconyAzimuth, 'deg', { min: 0, max: 359.9, step: 0.1, hint: '0° = Norden, 90° = Osten', onChange: (v) => setO({ balconyAzimuth: v }) }),
    ], { open: false });
  }

  // --- Tageslicht: Uhrzeit, Datum, Sonnenstand, Verschattung, Zeitraffer ---
  private daylightSection() {
    const p = this.p;
    const s = p.settings;
    const clock = h('div', { class: 'daylight-clock' });
    const slider = h('input', { type: 'range', class: 'slider daylight-slider', min: '0', max: '1439', step: '1', value: String(Math.round(s.hour * 60)) }) as HTMLInputElement;
    slider.addEventListener('input', () => { if (p.timelapsePlaying) p.setTimelapse(false); p.setSettings({ hour: Number(slider.value) / 60 }); refresh(); });
    const date = h('input', { type: 'date', class: 'txt', value: dayToISO(s.dayOfYear, s.year), min: '2000-01-01', max: '2100-12-31' }) as HTMLInputElement;
    date.addEventListener('change', () => {
      const [y] = date.value.split('-').map(Number);
      if (!y) return;
      p.setSettings({ year: y, dayOfYear: isoToDay(date.value, y) });
      refresh();
    });
    const info = h('div', { class: 'daylight-info small' });
    const playBtn = h('button', { class: 'btn small primary' }) as HTMLButtonElement;
    playBtn.onclick = () => { p.setTimelapse(!p.timelapsePlaying); refresh(); };
    const refresh = () => {
      const st = p.settings;
      const si = p.viewport.sunInfo;
      const zone = zoneLabel(zoneOf(p.roomConfig.orientation), si.tz);
      clock.textContent = `${fmtHour(st.hour)} ${zone} · ${dayLabel(st.dayOfYear)} ${st.year}`;
      if (document.activeElement !== slider) slider.value = String(Math.round(st.hour * 60));
      playBtn.textContent = p.timelapsePlaying ? '❚❚ Pause' : '▶ Tageslauf abspielen';
      const t = (x: number | null) => (x === null ? '–' : fmtHour(x));
      let direct: string;
      if (si.altitude <= 0) direct = 'keine – Sonne unter dem Horizont';
      else if (si.facing <= 0.01) direct = 'keine direkte Einstrahlung durch die Fenster';
      else if (si.direct <= 0.001) direct = 'keine – verdeckt durch die Häuser gegenüber / nebenan';
      else if (si.inside <= 0.001) direct = 'keine – Sonne erreicht die Fassade, Balkon-Seitenwand / -dach verschatten die Fenster';
      else if (si.inside < 0.999) direct = `teilweise – ${Math.round(si.inside * 100)} % der Fensterfläche${si.direct < 0.999 ? ' (Rest: Häuser gegenüber/nebenan' + (si.inside < si.direct ? ', Balkon' : '') + ')' : ' (Rest: Balkon)'}`;
      else direct = 'ja, auf die ganze Fensterfläche';
      clear(info);
      info.append(
        h('div', { class: 'kv' }, h('span', null, 'Phase'), h('b', null, si.phase)),
        h('div', { class: 'kv' }, h('span', null, 'Sonne'), h('b', null, `Azimut ${Math.round(si.azimuth)}° · Höhe ${si.altitude.toFixed(1)}°`)),
        h('div', { class: 'kv' }, h('span', null, 'Aufgang / Untergang'), h('b', null, `${t(si.rise)} / ${t(si.set)}`)),
        h('div', { class: 'kv' }, h('span', null, 'Bürgerl. Dämmerung'), h('b', null, `${t(si.dawn)} / ${t(si.dusk)}`)),
        h('div', { class: 'kv' }, h('span', null, 'Direkte Sonne im Zimmer'), h('b', null, direct)),
        h('div', { class: 'kv' }, h('span', null, 'Sichtbarer Himmel'), h('b', null, `${Math.round(si.skyView * 100)} %${p.roomConfig.exterior || p.roomConfig.balcony.roofed ? ' (Außenbebauung und Balkon)' : ''}`)),
      );
    };
    this.timeUnsub?.();
    this.timeUnsub = p.on('time', () => refresh());
    const go = (patch: Partial<Settings>) => { if (p.timelapsePlaying) p.setTimelapse(false); p.setSettings(patch); date.value = dayToISO(p.settings.dayOfYear, p.settings.year); refresh(); };
    const si = p.viewport.sunInfo;
    const jump = (label: string, hour: number | null) => h('button', { class: 'btn small', disabled: hour === null, onclick: () => hour !== null && go({ hour }) }, label);
    const day = (m: number, d: number) => isoToDay(`${s.year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, s.year);
    const preset = (label: string, m: number, d: number, hour: number) => h('button', { class: 'chip', onclick: () => go({ dayOfYear: day(m, d), hour }) }, label);
    const speeds = [['20', '20 s'], ['60', '1 min'], ['180', '3 min'], ['600', '10 min']];
    refresh();
    return section('Tageslicht', [
      clock,
      slider,
      h('div', { class: 'field' }, h('label', { class: 'field-label' }, 'Datum'), date),
      h('div', { class: 'row-btns' },
        jump('Aufgang', si.rise), jump('Mittag', si.noon), jump('Untergang', si.set), jump('Nacht', 23),
        h('button', { class: 'btn small', onclick: () => go(nowInZone(zoneOf(p.roomConfig.orientation))) }, 'Jetzt'),
      ),
      h('div', { class: 'variant-chips' },
        preset('Sommermorgen', 6, 21, 7.5), preset('Sommerabend', 6, 21, 20.75), preset('Herbstnachmittag', 10, 15, 16),
        preset('Wintermittag', 12, 21, 12.5), preset('Winterabend', 12, 21, 16.5), preset('Frühlingsmorgen', 4, 15, 8),
      ),
      info,
      h('div', { class: 'row-btns' }, playBtn),
      selectField('Zeitraffer: 24 Stunden in', String(s.timelapseSeconds), speeds.map(([v, l]) => ({ value: v, label: l })), (v) => p.setSettings({ timelapseSeconds: Number(v) })),
      toggleField('Zeitraffer in Schleife', s.timelapseLoop, (v) => p.setSettings({ timelapseLoop: v })),
      h('p', { class: 'muted small' }, 'Region, Zeitzone und Ausrichtung stellst du im Bereich Raum ein. Eingetragene Nachbargebäude und Balkone beeinflussen die Verschattung.'),
    ]);
  }
  private timeUnsub: (() => void) | null = null;

  // --- Licht ---
  private renderLight() {
    const p = this.p;
    const s = p.settings;
    this.body.append(this.daylightSection());
    const lg = s.lightGroups;
    const grp = (k: keyof Settings['lightGroups'], label: string) => toggleField(label, lg[k], (v) => p.setSettings({ lightGroups: { ...p.settings.lightGroups, [k]: v } }));
    const ctx = p.ctx;
    const glows = (i: (typeof p.plan.items)[number]) => (getDef(i.type).lights?.(i.params, ctx) ?? []).length > 0;
    const count = (cat: string) => p.plan.items.filter((i) => i.visible && lightCategory(i.type) === cat && glows(i)).length;
    // Nur Gruppen und Szenen zeigen, für die es Leuchten im Plan gibt
    const grpIf = (k: keyof Settings['lightGroups'], label: string, cat: string) => { const n = count(cat); return n ? grp(k, `${label} (${n})`) : null; };
    const hasWarning = p.plan.items.some((i) => i.visible && lightCategory(i.type) === 'tunnel' && glows(i));
    const hasScreen = p.plan.items.some((i) => i.visible && (i.type === 'screen' || i.type === 'projector'));
    const anyLight = p.plan.items.some((i) => i.visible && glows(i));
    const scenes = (Object.keys(LIGHT_SCENES) as LightScene[]).filter((k) => (k !== 'party' || hasWarning || s.lightScene === 'party') && (k !== 'cinema' || hasScreen || s.lightScene === 'cinema')).map((k) => h('button', {
      class: `chip ${s.artificialLight && s.lightScene === k ? 'on' : ''}`,
      title: LIGHT_SCENES[k].desc,
      onclick: () => { p.setSettings({ lightScene: k, artificialLight: true, cinema: k === 'cinema' }); this.render(); },
    }, LIGHT_SCENES[k].label));
    this.body.append(section('Kunstlicht', [
      toggleField('Kunstlicht an', s.artificialLight, (v) => { p.setSettings({ artificialLight: v, ...(v ? {} : { cinema: false }) }); this.render(); }),
      h('div', { class: 'variant-chips' }, ...scenes),
      h('p', { class: 'muted small' }, s.artificialLight ? LIGHT_SCENES[s.lightScene ?? 'standard'].desc : 'Kunstlicht ist aus. Ein Lichtmodus schaltet es ein – die Uhrzeit bleibt, Modi lassen sich mit jeder Tageszeit kombinieren.'),
      grpIf('fairy', 'Lichterketten', 'fairy'),
      grpIf('led', 'LED-Streifen', 'led'),
      grpIf('tunnel', 'Warn- und Baustellenleuchten', 'tunnel'),
      grpIf('chandelier', 'Kronleuchter', 'chandelier'),
      grpIf('desk', 'Schreibtischlampen', 'desk'),
      grpIf('lamps', 'Steh- und Deckenleuchten', 'lamps'),
      anyLight ? null : h('p', { class: 'muted small' }, 'Noch keine Leuchten im Plan. Steh- und Schreibtischleuchten findest du im Katalog unter „Licht & Deko“.'),
      hasScreen || s.cinema ? toggleField('Kinomodus (Leinwand an, Leuchten gedimmt)', s.cinema, (v) => p.setSettings({ cinema: v })) : null,
    ]));
    this.body.append(section('Darstellung', [
      toggleField('Weiche Schatten', s.shadows, (v) => p.setSettings({ shadows: v })),
      toggleField('Ambient Occlusion (GTAO)', s.ambientOcclusion, (v) => p.setSettings({ ambientOcclusion: v })),
      numberField('Belichtung', s.exposure, '', { min: 0.3, max: 2.5, step: 0.05, slider: true, onInput: (v) => p.setSettings({ exposure: v }), onChange: (v) => p.setSettings({ exposure: v }) }),
    ]));
    this.body.append(section('Ergonomie', [
      numberField('Körpergröße', s.userHeight, 'cm', { min: 1.4, max: 2.1, step: 0.01, onChange: (v) => p.setSettings({ userHeight: v }) }),
      toggleField('Rechtshänder', s.rightHanded, (v) => p.setSettings({ rightHanded: v })),
    ], { open: false }));
    this.body.append(section('Raster & Einrasten', [
      toggleField('Zentimeterraster anzeigen', s.gridVisible, (v) => p.setSettings({ gridVisible: v })),
      toggleField('Am Raster einrasten', s.gridSnap, (v) => p.setSettings({ gridSnap: v })),
      selectField('Rasterweite', String(s.gridSize), [{ value: '0.01', label: '1 cm' }, { value: '0.05', label: '5 cm' }, { value: '0.1', label: '10 cm' }], (v) => p.setSettings({ gridSize: parseFloat(v) })),
      toggleField('An Wänden einrasten', s.wallSnap, (v) => p.setSettings({ wallSnap: v })),
      h('p', { class: 'muted small' }, 'Alt beim Ziehen gedrückt halten, um das Einrasten kurz zu deaktivieren.'),
    ], { open: false }));
  }
}

function toggleBtn(label: string, on: boolean, set: (v: boolean) => void) {
  return h('button', { class: `btn small ${on ? 'on' : ''}`, onclick: () => set(!on) }, label);
}
