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
  assert.equal(s.placing.f, 0);
  // below the south gap: south-facing, and it fits
  s = run(s, { type: 'move', tile: T(1, 8), id: null, lock: null, slot: null, edge: null });
  assert.equal(s.placing.f, 1);
  assert.equal(s.placing.ok, true, s.placing.why && s.placing.why.code);
  // R turns it east (red there) and it stays turned while the pointer is on that cell
  s = run(s, { type: 'flip' });
  assert.equal(s.placing.f, 0);
  s = run(s, { type: 'move', tile: T(1, 8), id: null, lock: null, slot: null, edge: null });
  assert.equal(s.placing.f, 0);
  // east of L's open east side: east-facing, and it fits
  s = run(s, { type: 'move', tile: T(8, 0), id: null, lock: null, slot: null, edge: null });
  assert.equal(s.placing.f, 0);
  assert.equal(s.placing.ok, true, s.placing.why && s.placing.why.code);
  s = run(s, { type: 'move', tile: T(2, 8), id: null, lock: null, slot: null, edge: null });
  assert.equal(s.placing.f, 1);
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
  assert.equal(c.placing.f, 1);
  c = run(c, { type: 'move', tile: T(4, 5), id: null, lock: null, slot: null, edge: { e: '4,5,w', side: 'w', x: 4, y: 5 } });
  assert.equal(c.placing.f, 0);
});
