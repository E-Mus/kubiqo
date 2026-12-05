import { cloneRoomConfig, resolveRoom, type RoomConfig, type Segment } from '../config/room';
import { add, distPointSegment, dot, mul, sub } from '../core/math2d';
import type { V2 } from '../core/types';
import { ceilingAt, FIXTURES, supportsRoofSlope, type FixtureKind, type RoofSlope, type RoomFixture } from '../room/construction';
import type { Planner } from '../scene/Planner';
import { h } from './dom';
import { numberField, section, selectField } from './fields';

const button = (label: string, onclick: () => void, className = 'btn small') => h('button', { type: 'button', class: className, onclick }, label);
const centimeters = (value: number) => Math.round(value * 1000) / 10;

function measure(label: string, value: number, update: (value: number) => void, limits?: { min?: number; max?: number }) {
  const field = numberField(label, value / 100, 'cm', { ...limits, onChange: (metres) => update(centimeters(metres)) });
  field.querySelector('input')?.setAttribute('aria-label', label);
  return field;
}

function editDialog(title: string, content: HTMLElement, commit: () => string | undefined) {
  const dialog = h('dialog', { class: 'modal construction-dialog', 'aria-label': title });
  const error = h('p', { class: 'issue error', role: 'alert', hidden: true });
  const close = () => dialog.close();
  const save = button('Übernehmen', () => {
    const message = commit();
    if (!message) close();
    else {
      error.hidden = false;
      error.textContent = message;
    }
  }, 'btn primary');
  dialog.append(
    h('div', { class: 'modal-head' }, h('h2', null, title)),
    h('div', { class: 'modal-body' }, content, error,
      h('div', { class: 'row-btns end' }, button('Abbrechen', close), save)),
  );
  dialog.addEventListener('keydown', (event) => event.stopPropagation());
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

function apply(planner: Planner, patch: Pick<Partial<RoomConfig>, 'roofSlopes' | 'fixtures'>) {
  const config = { ...cloneRoomConfig(planner.roomConfig), ...patch };
  const [issue] = resolveRoom(config).constructionErrors;
  if (issue) return issue;
  planner.setRoomConfig(config);
}

function slopeEditor(planner: Planner, index: number) {
  const slopes = planner.roomConfig.roofSlopes ?? [];
  const room = planner.room;
  const walls = room.segments.filter((wall) => supportsRoofSlope(wall, room.polygon)
    && !slopes.some((slope, position) => position !== index && slope.wall === wall.index));
  if (!walls.length) return;
  const wall = walls.find((segment) => room.openings.every((opening) => opening.segment !== segment.index)) ?? walls[0];
  const draft: RoofSlope = slopes[index] ? { ...slopes[index] }
    : { wall: wall.index, kneeHeight: Math.min(110, planner.roomConfig.ceilingHeight - 10), angle: 42 };
  const angle = numberField('Neigung zur Waagerechten', draft.angle, 'deg', {
    min: 5, max: 75, step: 0.1, onChange: (value) => { draft.angle = value; },
  });
  angle.querySelector('input')?.setAttribute('aria-label', 'Neigung zur Waagerechten');
  editDialog('Dachschräge bearbeiten', h('div', null,
    selectField('Wand am Kniestock', String(draft.wall), walls.map(({ index, label }) => ({ value: String(index), label })),
      (value) => { draft.wall = Number(value); }),
    h('div', { class: 'grid2' },
      measure('Kniestockhöhe', draft.kneeHeight, (value) => { draft.kneeHeight = value; }, { min: 0.2, max: room.height - 0.01 }), angle),
  ), () => {
    const updated = [...slopes];
    updated[index] = draft;
    return apply(planner, { roofSlopes: updated });
  });
}

function setWallCenter(draft: RoomFixture, wall: Segment, offset: number) {
  const center = add(wall.a, mul(wall.dir, Math.min(wall.length - 0.01, Math.max(offset, 0.01))));
  draft.x = centimeters(center[0]);
  draft.z = centimeters(center[1]);
}

function wallForFixture(draft: RoomFixture, planner: Planner) {
  const center: V2 = [draft.x / 100, draft.z / 100];
  return planner.room.segments.reduce((nearest, wall) =>
    distPointSegment(center, wall.a, wall.b) < distPointSegment(center, nearest.a, nearest.b) ? wall : nearest);
}

function defaultFixture(kind: FixtureKind, planner: Planner): RoomFixture {
  const { bounds, segments, openings } = planner.room;
  const center: V2 = [(bounds.minX + bounds.maxX) / 2, (bounds.minZ + bounds.maxZ) / 2];
  const [width, depth, height] = FIXTURES[kind].size;
  const belowCeiling = Math.max(1, centimeters(ceilingAt(planner.room, center)) - FIXTURES[kind].y - 1);
  const draft: RoomFixture = {
    kind, x: centimeters(center[0]), z: centimeters(center[1]), y: FIXTURES[kind].y,
    width, depth, height: Math.min(height, belowCeiling), angle: 0,
  };
  if (kind === 'niche') {
    const wall = segments.find((segment) => segment.length >= width / 100 + 0.02
      && !openings.some((opening) => opening.segment === segment.index)) ?? segments[0];
    setWallCenter(draft, wall, wall.length / 2);
    draft.depth = Math.min(draft.depth, centimeters(wall.thickness) - 2);
  }
  return draft;
}

function fixtureEditor(planner: Planner, index: number) {
  const fixtures = planner.roomConfig.fixtures ?? [];
  let draft = fixtures[index] ? { ...fixtures[index] } : defaultFixture('column', planner);
  const fields = h('div');
  const render = () => {
    const position: Node[] = [];
    if (draft.kind === 'niche') {
      const wall = wallForFixture(draft, planner);
      const offset = dot(sub([draft.x / 100, draft.z / 100], wall.a), wall.dir);
      position.push(
        selectField('Wand der Nische', String(wall.index), planner.room.segments.map(({ index, label }) => ({ value: String(index), label })),
          (value) => {
            const target = planner.room.segments[Number(value)];
            setWallCenter(draft, target, target.length / 2);
            render();
          }),
        measure('Mitte ab Wandanfang', centimeters(offset), (value) => setWallCenter(draft, wall, value / 100),
          { min: 0.01, max: wall.length - 0.01 }),
      );
    } else {
      const angle = numberField('Drehung', draft.angle, 'deg', {
        min: -360, max: 360, step: 0.5, onChange: (value) => { draft.angle = value; },
      });
      angle.querySelector('input')?.setAttribute('aria-label', 'Drehung des Bauteils');
      position.push(h('div', { class: 'grid2' },
        measure('Mitte X im Grundriss', draft.x, (value) => { draft.x = value; }),
        measure('Mitte Z im Grundriss', draft.z, (value) => { draft.z = value; }), angle,
      ));
    }
    const size = (label: string, key: 'width' | 'depth' | 'height' | 'y', min?: number) =>
      measure(label, draft[key], (value) => { draft[key] = value; }, { min });
    fields.replaceChildren(
      selectField('Bauteiltyp', draft.kind, Object.entries(FIXTURES).map(([value, { label }]) => ({ value, label })),
        (value) => { draft = defaultFixture(value as FixtureKind, planner); render(); }),
      ...position,
      h('div', { class: 'grid2' },
        size('Breite', 'width', 0.01), size('Tiefe', 'depth', 0.01), size('Höhe', 'height', 0.01),
        draft.kind !== 'ceilingOutlet' ? size('Unterkante über Boden', 'y', 0) : null,
      ),
    );
  };
  render();
  editDialog('Festes Bauteil bearbeiten', fields, () => {
    const updated = [...fixtures];
    updated[index] = draft;
    return apply(planner, { fixtures: updated });
  });
}

export function constructionControls(planner: Planner) {
  const slopes = planner.roomConfig.roofSlopes ?? [];
  const fixtures = planner.roomConfig.fixtures ?? [];
  const row = (label: string, edit: () => void, remove: () => void) => h('div', { class: 'row-btns' },
    h('span', { class: 'small' }, label), button('Bearbeiten', edit), button('Entfernen', remove));
  const edit = (patch: Pick<Partial<RoomConfig>, 'roofSlopes' | 'fixtures'>) =>
    planner.setRoomConfig({ ...cloneRoomConfig(planner.roomConfig), ...patch });
  const room = planner.room;
  const available = room.segments.some((wall) => supportsRoofSlope(wall, room.polygon) && !slopes.some((slope) => slope.wall === wall.index));
  return section('Dachschrägen & feste Bauteile', [
    ...room.constructionErrors.map((issue) => h('p', { class: 'issue error' }, issue)),
    ...slopes.map((slope, index) => row(
      `${room.segments[slope.wall]?.label ?? `Wand ${slope.wall + 1}`} · ${slope.kneeHeight} cm · ${slope.angle}°`,
      () => slopeEditor(planner, index), () => edit({ roofSlopes: slopes.filter((_, n) => n !== index) }),
    )),
    available ? button('Dachschräge hinzufügen', () => slopeEditor(planner, slopes.length)) : null,
    ...fixtures.map((fixture, index) => row(`B${index + 1} · ${FIXTURES[fixture.kind].label}`,
      () => fixtureEditor(planner, index), () => edit({ fixtures: fixtures.filter((_, n) => n !== index) }))),
    fixtures.length < 64 ? button('Bauteil hinzufügen', () => fixtureEditor(planner, fixtures.length)) : null,
  ], { open: slopes.length > 0 || fixtures.length > 0 });
}
