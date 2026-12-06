// GĐ5 fix wave FW2 (.superpowers/sdd/2026-11-24-island-builder-gd5-plan/po-fixwave.md, "FW2: buildings, stairs,
// floors"): the building panel pinned by a click or by the keyboard (R3a, B9), the stairs' refusal on a flat floor,
// stairs through a door (B2), the stairs' ghost facing the hovered edge (B6), a floor stroke over the shore margin
// (B7), a new floor at night (B10), the Build grid's bake key (M4) and the wall pieces' status line (B15).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWeb } from './web.mjs';
import { SHAPES, doc as shape } from './fixtures/shell-shapes.mjs';

const { LayoutRules } = loadWeb('layout-rules');
const { LayoutBuild } = loadWeb('layout-build');
const { LayoutOps } = loadWeb('layout-ops');

const OWN = { own: true };
const build = doc => LayoutBuild.build(doc, OWN);
const check = doc => LayoutRules.check(doc, build(doc), { before: null });
const codes = list => list.map(i => i.code);

// L raised, walled round, a plain door on its south wall at (1, 8): the flight below it goes through the door
const Ldoor = () => LayoutOps.addDoor(shape(SHAPES.L), { d: 'door.plain', at: '1,8,n' }).doc;

test('B2: a flight fits under a door (its outer cell is the flight top), and the door then has its stairs', () => {
  const D = Ldoor();
  assert.ok(codes(check(D)).includes('door.step'), 'no flight yet: the door warns');
  const ghost = LayoutRules.fits(build(D), { d: 'stairs', x: 1, y: 8, f: 1 });
  assert.deepEqual(
    ghost.filter(i => i.cls === 'reject').map(i => i.code),
    [],
  );
  const after = LayoutOps.addItem(D, { d: 'stairs', x: 1, y: 8, f: 1 }).doc,
    out = check(after);
  assert.deepEqual(
    out.filter(i => i.code === 'door.step' || i.code.startsWith('stairs.') || i.code === 'fit.overlap'),
    [],
  );
  // the door's other cell (inside) is still kept: nothing stands on it
  const inside = LayoutRules.fits(build(after), { d: 'stairs', x: 1, y: 7, f: 1 });
  assert.ok(codes(inside).includes('fit.overlap'));
  // a flight beside the door, not meeting it, still may not stand on its outer cell: a pot there is refused
  const pot = LayoutRules.fits(build(D), { d: 'pot', x: 1, y: 8 });
  assert.ok(codes(pot).includes('fit.overlap'), codes(pot).join());
});

const { EditState } = loadWeb('edit-state');
const { LayoutReach } = loadWeb('layout-reach');
const { EditText } = loadWeb('edit-text');
const { loadI18n } = await import('./load-i18n.mjs');
const LANGS = ['en', 'vi', 'es', 'ja', 'ko', 'th', 'zh'];
// a state on doc with the real rebuild (the page's: build, then check against the state before)
const rebuild = (doc, prev) => {
  const built = build(doc);
  return { built, issues: LayoutRules.check(doc, built, { before: prev ? LayoutReach.cached(prev.built) : null }) };
};
const start = doc => EditState.init({ base: doc, baseRev: 1, draft: null, events: [], rebuild });
const run = (s, ...actions) => actions.reduce(EditState.reduce, s);
const T = (x, y) => ({ x, y, z: 0 });

test('stairs on a flat floor: the refusal says how to raise it, in every language', () => {
  const flat = shape(SHAPES.flat2),
    ghost = LayoutRules.fits(build(flat), { d: 'stairs', x: 4, y: 0 }),
    q = ghost.find(i => i.code === 'stairs.edge');
  assert.equal(q && q.args && q.args.why, 'flat');
  // a raised floor's edge behind a wall still says the old line (no why)
  const shut = LayoutRules.fits(build(shape(SHAPES.L)), { d: 'stairs', x: 1, y: 8, f: 1 }).find(
    i => i.code === 'stairs.edge',
  );
  assert.equal(shut.args && shut.args.why, undefined);
  for (const lang of LANGS) {
    const tr = loadI18n(lang);
    const flatLine = EditText.issue(q),
      other = EditText.issue(shut);
    assert.notEqual(flatLine, other, lang);
    assert.notEqual(flatLine, 'build.stairs.flat', lang + ': the key has its line');
    void tr;
  }
  loadI18n('en');
  assert.match(EditText.issue(q), /Select/);
  assert.match(EditText.issue(q), /Raised floor/);
});

// L raised, its south wall open over (1..2, 8) (Lstairs without its flight): the flight's ghost below the gap faces
// south by itself; on L's east side (x 8, y 0..3, its east wall opened) it faces east
const Lopen = () => {
  const L = shape(SHAPES.Lstairs);
  return { ...L, items: [], walls: L.walls.filter(w => w.e !== '8,0,w').concat([{ e: '8,2,w', n: 2, k: 'wall', st: 'white' }]) };
};

test('B6: the stairs ghost faces the hovered edge (south or east) by itself; R still turns it', () => {
  let s = run(start(Lopen()), { type: 'pick', d: 'stairs' });
  assert.equal(s.placing.r, 0);
  // below the south gap: south-facing, and it fits
  s = run(s, { type: 'move', tile: T(1, 8), id: null, lock: null, slot: null, edge: null });
  assert.equal(s.placing.r, 1);
  assert.equal(s.placing.ok, true, s.placing.why && s.placing.why.code);
  // R turns it east (red there) and it stays turned while the pointer is on that cell
  s = run(s, { type: 'rotate', step: 1 });
  assert.equal(s.placing.r, 0);
  s = run(s, { type: 'move', tile: T(1, 8), id: null, lock: null, slot: null, edge: null });
  assert.equal(s.placing.r, 0);
  // east of L's open east side: east-facing, and it fits
  s = run(s, { type: 'move', tile: T(8, 0), id: null, lock: null, slot: null, edge: null });
  assert.equal(s.placing.r, 0);
  assert.equal(s.placing.ok, true, s.placing.why && s.placing.why.code);
  s = run(s, { type: 'move', tile: T(2, 8), id: null, lock: null, slot: null, edge: null });
  assert.equal(s.placing.r, 1);
  // a tap with no move first (touch): the down faces it too and places it
  let t = run(start(Lopen()), { type: 'pick', d: 'stairs' }, { type: 'down', tile: T(1, 8), id: null });
  const st = t.draft.items.find(it => it.d === 'stairs');
  assert.ok(st, t.status && t.status.code);
  assert.equal(st.f, 1);
  // undo takes it away, redo puts it back
  t = run(t, { type: 'undo' });
  assert.equal(t.draft.items.some(it => it.d === 'stairs'), false);
  t = run(t, { type: 'redo' });
  assert.equal(t.draft.items.some(it => it.d === 'stairs'), true);
  // a corner cell with a raised floor west and north: the edge under the pointer says which
  const C = { ...shape(SHAPES.L), walls: [] };
  let c = run(start(C), { type: 'pick', d: 'stairs' });
  c = run(c, { type: 'move', tile: T(4, 4), id: null, lock: null, slot: null, edge: { e: '4,4,n', side: 'n', x: 4, y: 4 } });
  assert.equal(c.placing.r, 1);
  c = run(c, { type: 'move', tile: T(4, 5), id: null, lock: null, slot: null, edge: { e: '4,5,w', side: 'w', x: 4, y: 5 } });
  assert.equal(c.placing.r, 0);
});

// ---- R3a, B9: the building panel pinned ----
globalThis.React ??= { createElement: () => null, Component: class {} };
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) });
const { EditShellPanels } = loadWeb('edit-shell-panels');
const { EditKeys } = loadWeb('edit-keys');
const at = (x, y, more = {}) => ({ tile: T(x, y), id: null, lock: null, slot: null, edge: null, ...more });
const nodes = (el, pred, out = []) => {
  if (!el || typeof el !== 'object') return out;
  if (Array.isArray(el)) return (el.forEach(n => nodes(n, pred, out)), out);
  if (el.props && pred(el.props)) out.push(el);
  (el.kids || []).forEach(n => nodes(n, pred, out));
  return out;
};
// flat2: two flat floors, A [0, 0, 4, 3) and B [10, -3, 13, 0), no walls
const kOf = (s, x, y) => s.built.shell.bld[s.built.grid.idx(x, y)];
const twoFloors = () => start(shape(SHAPES.flat2));

test('R3a: a click on a floor with Select pins its panel; the pointer may go elsewhere (the panel), it stays', () => {
  let s = twoFloors();
  const A = kOf(s, 1, 1),
    B = kOf(s, 11, -2);
  s = run(s, { type: 'move', ...at(1, 1) });
  assert.equal(EditShellPanels.focus(s), A, 'hover shows it, as before');
  s = run(s, { type: 'down', ...at(1, 1), shift: false }, { type: 'up', shift: false });
  // the pointer leaves the island for the panel: no hover at all
  s = run(s, { type: 'move', tile: null, id: null, lock: null, slot: null, edge: null });
  assert.equal(EditShellPanels.focus(s), A, 'pinned');
  // hover over another building: the pinned one wins
  s = run(s, { type: 'move', ...at(11, -2) });
  assert.equal(EditShellPanels.focus(s), A);
  // Raised floor acts on the pinned building, not the hovered one
  s = run(s, { type: 'level', lv: 1 });
  assert.equal(s.built.shell.buildings[kOf(s, 1, 1)].lv, 1);
  assert.equal(s.built.shell.buildings[kOf(s, 11, -2)].lv, 0);
  assert.equal(EditShellPanels.building(s).lv, 1);
  // undo and redo cover it; the pin stays (it is no action)
  s = run(s, { type: 'undo' });
  assert.equal(EditShellPanels.building(s).lv, 0);
  s = run(s, { type: 'redo' });
  assert.equal(EditShellPanels.building(s).lv, 1);
  assert.equal(s.past.length, 1);
  // a click on B moves the pin there
  s = run(s, { type: 'down', ...at(11, -2), shift: false }, { type: 'up', shift: false }, { type: 'move', ...at(1, 1) });
  assert.equal(EditShellPanels.focus(s), kOf(s, 11, -2));
  void B;
});

test('R3a: unpinned by Esc, a click on the lawn or water, a tool change, the building deleted', () => {
  const pinned = () => run(twoFloors(), { type: 'down', ...at(1, 1), shift: false }, { type: 'up', shift: false });
  const off = s => run(s, { type: 'move', tile: null, id: null, lock: null, slot: null, edge: null });
  assert.ok(EditShellPanels.focus(off(pinned())) >= 0);
  assert.equal(EditShellPanels.focus(off(run(pinned(), { type: 'esc' }))), -1, 'Esc');
  assert.equal(
    EditShellPanels.focus(off(run(pinned(), { type: 'down', ...at(6, 6), shift: false }, { type: 'up', shift: false }))),
    -1,
    'the lawn',
  );
  assert.equal(EditShellPanels.focus(off(run(pinned(), { type: 'tool', tool: 'floor' }))), -1, 'a tool change');
  assert.equal(EditShellPanels.focus(off(run(pinned(), { type: 'tool', tool: 'select' }))) >= 0, true, 'the same tool');
  // the building erased (Floor, Erase, a stroke over it): unpinned, and undo does not pin it again
  let s = run(pinned(), { type: 'tool', tool: 'floor' }, { type: 'down', ...at(1, 1), shift: false });
  assert.ok(s.pin && EditShellPanels.focus(s) >= 0, 'a click with Floor pins too');
  s = run(s, { type: 'up' }, { type: 'erase', on: true });
  s = run(s, { type: 'down', ...at(0, 0), shift: false, erase: false }, { type: 'move', ...at(3, 2) }, { type: 'up' });
  assert.equal(s.built.shell.bld[s.built.grid.idx(1, 1)], -1, JSON.stringify(s.status));
  assert.equal(s.pin, null);
  s = run(s, { type: 'undo' });
  assert.equal(EditShellPanels.focus(off(s)), -1);
});

test('B9: the keyboard cursor on a floor and Enter pin the building panel; the panel shows with no pointer', () => {
  let s = twoFloors();
  const press = (st, key) => {
    const r = EditKeys.actions(st, key, EditKeys.cursorOf(st) || T(1, 1));
    return r.actions.reduce(EditState.reduce, st);
  };
  s = press(s, 'Enter'); // the cursor shown at (1, 1)
  assert.equal(EditShellPanels.focus(s), -1, 'no pointer, nothing pinned yet');
  s = press(s, 'Enter');
  assert.equal(EditShellPanels.focus(s), kOf(s, 1, 1));
  const host = { edit: s, buildDo(a) { host.edit = EditState.reduce(host.edit, a); } };
  loadI18n('en');
  const p = EditShellPanels.panel(host, {});
  assert.equal(p && p.props['data-section'], 'building');
  const box = nodes(p, q => q['data-action'] === 'raised')[0];
  box.props.onChange();
  assert.equal(EditShellPanels.building(host.edit).lv, 1);
  // the cursor on the lawn and Enter: unpinned
  s = press(press(host.edit, 'ArrowDown'), 'ArrowDown');
  s = press(press(s, 'ArrowDown'), 'Enter');
  assert.equal(EditShellPanels.focus(s), -1);
});

test('R3a: the panel says how to keep it (not pinned) and that it is pinned', () => {
  loadI18n('en');
  const texts = el => nodes(el, () => true).flatMap(n => (n.kids || []).filter(k => typeof k === 'string'));
  let s = run(twoFloors(), { type: 'move', ...at(1, 1) });
  const host = { edit: s, buildDo() {} };
  assert.ok(texts(EditShellPanels.panel(host, {})).includes('Click the floor to keep this panel open'));
  host.edit = run(s, { type: 'down', ...at(1, 1), shift: false }, { type: 'up', shift: false });
  assert.ok(texts(EditShellPanels.panel(host, {})).some(t => /^Pinned/.test(t)));
});

// ---- M4: the Build grid's bake key holds the shell's levels ----
test('M4: the grid baked for an island is stale once a raised floor is painted on it (no door: W, H stay 0)', () => {
  const { EditOverlay } = loadWeb('edit-overlay');
  const { LayoutDefault } = loadWeb('layout-default');
  const bare = LayoutDefault.blank('m'),
    b0 = LayoutBuild.build(bare, OWN),
    b1 = LayoutBuild.build(LayoutOps.paintFloor(bare, [10, 6, 14, 9], { st: 'wood-light', lv: 1 }), { ...OWN, prev: b0 }),
    b2 = LayoutBuild.build(LayoutOps.paintFloor(bare, [10, 6, 14, 9], { st: 'wood-light', lv: 0 }), { ...OWN, prev: b1 });
  assert.equal(b0.island.cells, b1.island.cells, 'the land is shared');
  assert.equal(b1.legacy.W, 0);
  const g = EditOverlay.gridMark(null, b0, 2, false);
  assert.equal(EditOverlay.gridSame(g, b0, 2, false), true);
  assert.equal(EditOverlay.gridSame(g, b1, 2, false), false, 'a raised floor: baked again');
  const g1 = EditOverlay.gridMark(null, b1, 2, false);
  assert.equal(EditOverlay.gridSame(g1, b2, 2, false), false, 'the floor set flat: baked again');
  assert.equal(EditOverlay.gridSame(g1, b1, 3, false), false, 'another zoom');
  assert.equal(EditOverlay.gridSame(g1, b1, 2, true), false, 'another light');
  // the same document built again (an undo): the same grid
  const b1b = LayoutBuild.build(LayoutOps.paintFloor(bare, [10, 6, 14, 9], { st: 'wood-light', lv: 1 }), { ...OWN, prev: b2 });
  assert.equal(EditOverlay.gridSame(g1, b1b, 2, false), true);
});

// ---- B15: the status line while a wall piece is placed ----
test("B15: placing a wall piece, the status line says to click a wall's edge, in every language", () => {
  const { EditPanel } = loadWeb('edit-panel');
  for (const lang of LANGS) {
    loadI18n(lang);
    const s = run(twoFloors(), { type: 'pick', d: 'wall.window' }),
      [line] = EditPanel.status({ edit: s }),
      cell = EditPanel.status({ edit: run(twoFloors(), { type: 'pick', d: 'pot' }) })[0];
    assert.notEqual(line, cell, lang);
    assert.doesNotMatch(line, /build\./, lang);
  }
  loadI18n('en');
  assert.match(EditPanel.status({ edit: run(twoFloors(), { type: 'pick', d: 'door.plain' }) })[0], /a wall's edge/);
});

// ---- B7: a floor stroke over the shore margin keeps its valid cells ----
test('B7: a floor box touching the shore margin lays its valid cells; the status line names what it left out', () => {
  const { EditPanel } = loadWeb('edit-panel');
  const { LayoutDefault } = loadWeb('layout-default');
  const { LayoutRuns } = loadWeb('layout-runs');
  loadI18n('en');
  const margin = EditText.issue({ code: 'floor.margin' });
  let s = run(start(LayoutDefault.blank('m')), { type: 'tool', tool: 'floor' });
  s = run(s, { type: 'down', ...at(-2, -6), shift: false }, { type: 'move', ...at(24, 20) });
  assert.equal(s.drag.ok, true, 'the stroke is not refused whole');
  assert.equal(s.drag.drop.length, 8, 'the 8 margin cells dropped');
  // while dragging the status line says why cells are left out
  assert.ok(EditPanel.status({ edit: s })[0].includes(margin), EditPanel.status({ edit: s })[0]);
  s = run(s, { type: 'up' });
  const cells = LayoutRuns.cells(s.draft.floors);
  assert.equal(cells.size ?? cells.length, 27 * 27 - 8);
  assert.equal(s.past.length, 2 - 1, 'one command');
  assert.ok(EditPanel.status({ edit: s })[0].includes(margin), 'after the drop too');
  assert.deepEqual(
    s.issues.filter(q => q.code === 'floor.margin'),
    [],
  );
  s = run(s, { type: 'undo' });
  assert.equal(s.draft.floors.length, 0);
  s = run(s, { type: 'redo' });
  assert.equal((LayoutRuns.cells(s.draft.floors).size ?? LayoutRuns.cells(s.draft.floors).length), 27 * 27 - 8);
  // wholly off free land (out at sea): refused, the reason shown while dragging
  let w = run(start(LayoutDefault.blank('m')), { type: 'tool', tool: 'floor' });
  w = run(w, { type: 'down', ...at(-40, -40), shift: false }, { type: 'move', ...at(-37, -37) });
  assert.equal(w.drag.ok, false);
  assert.ok(EditPanel.status({ edit: w })[0].includes(margin));
  w = run(w, { type: 'up' });
  assert.equal(w.draft.floors.length, 0);
});

// ---- B10: a new floor with no walls at night is lit as the lawn is, not the office's night floor ----
test('B10: a wall-less floor at night is baked as outdoors (its day boards under the night), a walled one as before', () => {
  const nop = new Proxy(function () {}, {
    get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4) : nop),
    apply: () => nop,
    set: () => true,
  });
  globalThis.document ??= { documentElement: {}, addEventListener() {}, createElement: () => ({ width: 0, height: 0, getContext: () => nop }) };
  const { ShellPaint } = loadWeb('shell-paint');
  // (a pantry tile painter of the test's own: the page's needs the office's look)
  loadWeb('paint').Paint.variant('floor.pantry', 'checker-red', () => '#aaaaaa');
  const { THEMES, lerpTheme } = loadWeb('office-scene');
  // the colours filled, in order
  const filled = df => {
    const out = [];
    let fs = null;
    const ctx = new Proxy(
      {},
      {
        get: (t, k) => (k === 'fill' ? () => out.push(fs) : k === 'fillStyle' ? fs : k === 'createPattern' ? () => null : () => nop),
        set: (t, k, v) => ((k === 'fillStyle' ? (fs = v) : null), true),
      },
    );
    return (doc, th) => {
      out.length = 0;
      const B = build(doc);
      try {
        ShellPaint.bake(ctx, (x, y, z = 0) => [x, y - z], B, th, { of: () => 'checker-red' }, df, 0);
      } catch (e) {
        // (a painter wanting more of a page than node has: what was filled before counts)
        if (process.env.FW2_DEBUG) console.log(e);
      }
      return out.slice();
    };
  };
  const night = { _day: 0, ...THEMES.night };
  const open = filled(0)(shape(SHAPES.flat2), night),
    walled = filled(0)(shape(SHAPES.ring), night);
  assert.ok(open.length > 0);
  // the open floor: none of the office's night boards (#1b2233, #1f2740, nor the corridor's darkened mix)
  assert.equal(open.filter(c => /^#1b2233$|^#1f2740$/i.test(String(c))).length, 0, open.slice(0, 6).join());
  // its day boards, then the night's veil over them (as the lawn's: '#0d1322' at (1 - df) 0.6)
  assert.ok(open.some(c => /rgba\(13, ?19, ?34, ?0\.6\)/.test(String(c))), open.slice(0, 6).join());
  // a walled room keeps the office's night floor
  assert.ok(walled.some(c => /^#1b2233$|^#1f2740$/i.test(String(c))), walled.slice(0, 6).join());
  // by day nothing changes for either: no veil
  const day = { _day: 1, ...THEMES.day };
  assert.equal(filled(1)(shape(SHAPES.flat2), day).filter(c => /rgba\(13, ?19, ?34/.test(String(c))).length, 0);
  void lerpTheme;
});

test('R3a: with Select, the pinned building panel shows in the builder panel (over the inventory); not by hover alone', () => {
  const { EditPanel } = loadWeb('edit-panel');
  loadI18n('en');
  const hostOf = s => {
    const host = {
      building: true,
      agents: [],
      asked: [],
      edit: s,
      buildDo(a) {
        host.edit = EditState.reduce(host.edit, a);
      },
      buildAnswer() {},
      buildUi() {},
      leaveBuild() {},
      buildSay() {},
    };
    return host;
  };
  const sections = host => nodes(EditPanel.panel(host), q => q['data-section'] === 'building').length;
  const hovered = hostOf(run(twoFloors(), { type: 'move', ...at(1, 1) }));
  assert.equal(sections(hovered), 0, 'hover alone: the inventory as before');
  const pinned = hostOf(run(twoFloors(), { type: 'down', ...at(1, 1), shift: false }, { type: 'up', shift: false }));
  assert.equal(sections(pinned), 1);
  const box = nodes(EditPanel.panel(pinned), q => q['data-action'] === 'raised')[0];
  box.props.onChange();
  assert.equal(EditShellPanels.building(pinned.edit).lv, 1);
});

test('B10: the island image is baked again when walls go up round an open floor (its night look follows them)', () => {
  const { imageKey } = loadWeb('office-draw');
  const open = shape(SHAPES.flat2),
    walled = { ...open, walls: [{ e: '0,0,n', n: 4, k: 'wall', st: 'white' }] },
    b0 = build(open),
    b1 = LayoutBuild.build(walled, { ...OWN, prev: b0 });
  assert.equal(b0.rev.shell, b1.rev.shell, 'the walls are not in rev.shell');
  assert.notEqual(imageKey(b0), imageKey(b1));
  // a wall moved along a walled building's side: the same image
  const moved = { ...open, walls: [{ e: '1,0,n', n: 3, k: 'wall', st: 'white' }] };
  assert.equal(imageKey(LayoutBuild.build(moved, { ...OWN, prev: b1 })), imageKey(b1));
});

// ---- FW2 fix round 1 (fw2-review.md) ----
test('review 3: a flight through one door at an inner corner may not cover a second door\'s outer cell', () => {
  // L (raised, walled): door A on the upper arm's south wall at 4,4,n; door B on the lower arm's east wall at 4,4,w.
  // A south flight at (4, 4) goes through A, but (4, 4) is also B's outer cell: refused, as before FW2
  let D = LayoutOps.addDoor(shape(SHAPES.L), { d: 'door.plain', at: '4,4,n' }).doc;
  D = LayoutOps.addDoor(D, { d: 'door.plain', at: '4,4,w' }).doc;
  const ghost = LayoutRules.fits(build(D), { d: 'stairs', x: 4, y: 4, f: 1 });
  assert.ok(codes(ghost).includes('fit.overlap'), codes(ghost).join());
  // A alone: allowed (B2)
  const one = LayoutOps.addDoor(shape(SHAPES.L), { d: 'door.plain', at: '4,4,n' }).doc;
  assert.equal(
    LayoutRules.fits(build(one), { d: 'stairs', x: 4, y: 4, f: 1 }).filter(i => i.code === 'fit.overlap').length,
    0,
  );
});

test('review 5: nudging a selected piece with the arrows neither moves nor clears the pin', () => {
  const doc = { ...shape(SHAPES.flat2), items: [{ id: 'p1', d: 'pot', x: 6, y: 5 }] };
  let s = run(start(doc), { type: 'down', ...at(1, 1), shift: false }, { type: 'up', shift: false });
  const pin = s.pin;
  assert.ok(pin);
  s = run(s, { type: 'select', ids: ['p1'] });
  for (const key of ['ArrowRight', 'Enter']) {
    const r = EditKeys.actions(s, key, EditKeys.cursorOf(s));
    s = r.actions.reduce(EditState.reduce, s);
  }
  assert.equal(s.draft.items.find(it => it.id === 'p1').x, 7, 'the pot moved');
  assert.deepEqual(s.pin, pin, 'the pin stayed');
  s = run(s, { type: 'esc' });
  assert.equal(EditShellPanels.pinned(s), kOf(s, 1, 1), 'the selection dropped: the pinned panel again');
});
