// The rules a layout must keep (web/layout-rules.js) and what people can walk to (web/layout-reach.js): each rule
// caught on the case it is for, the default and the heavy layout clean, deleting never cuts a way, and the check
// fast enough to run after every edit (docs/plans/2026-11-20-island-builder-gd2-plan.md, Task 10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWeb } from './web.mjs';
import { heavy } from '../tools/fixtures/heavy-layout.js';
import { steady, timed } from './timing.mjs';

const { LayoutRules } = loadWeb('layout-rules');
const { LayoutReach } = loadWeb('layout-reach');
const { LayoutBuild } = loadWeb('layout-build');
const { LayoutDefault } = loadWeb('layout-default');
const { LayoutOps } = loadWeb('layout-ops');
const { Catalog, resetCatalogForTest } = loadWeb('catalog');
const { item } = loadWeb('catalog-item');

const D = LayoutDefault.make();
const DB = LayoutBuild.build(D);
const H = heavy();
const HB = LayoutBuild.build(H, { own: true });
const with_ = (doc, ...items) => ({ ...doc, items: [...doc.items, ...items] });
const check = (doc, opts = {}, before = null) => LayoutRules.check(doc, LayoutBuild.build(doc, opts), { before });
const codes = list => list.map(i => i.code);
const of = (list, code) => list.filter(i => i.code === code);
const bad = list => list.filter(i => i.cls !== 'warn');
// The catalogue as it was loaded (every module's definitions, catalog-build's too, and the cover), put back whole
// after a test that registered a test definition and emptied it.
loadWeb('catalog-build');
const LOADED = { defs: Catalog.all(), cover: [...Catalog.COVER] };
const restoreCatalog = () => {
  resetCatalogForTest();
  Catalog.register(LOADED.defs);
  Catalog.registerCover(LOADED.cover);
};
const median = f => {
  for (let i = 0; i < 5; i++) f();
  const ts = [];
  for (let i = 0; i < 20; i++) {
    const t = performance.now();
    f();
    ts.push(performance.now() - t);
  }
  return ts.sort((a, b) => a - b)[10];
};

test('every code has its class: reject, pending or warn', () => {
  const want = {
    reject: ['fit.island', 'fit.frame', 'fit.ground', 'fit.overlap', 'fit.edge', 'fit.surface', 'event.fixed'],
    pending: ['reach.lost', 'build.failed', 'order.cycle'],
    warn: ['warn.unreached', 'warn.noDesk', 'warn.eventHidden', 'warn.bears'],
  };
  for (const [cls, list] of Object.entries(want)) for (const c of list) assert.equal(LayoutRules.RULES[c], cls, c);
  assert.equal(LayoutRules.RULES['reach.cut'], 'reject');
  for (const k of Object.keys(Catalog.LIMITS)) assert.equal(LayoutRules.RULES['limit.' + k], 'reject', k);
  for (const k of Object.keys(LayoutRules.ENTRIES)) assert.equal(LayoutRules.RULES['limit.' + k], 'reject', k);
  for (const [code, cls] of Object.entries(LayoutRules.RULES))
    assert.ok(['reject', 'pending', 'warn'].includes(cls), code);
});

test('the default and heavy() hold nothing to reject or mend, the event on or off', () => {
  for (const events of [[], ['christmas']]) {
    assert.deepEqual(check(D, { events }), [], `default ${events}`);
    assert.deepEqual(bad(check(H, { events, own: true })), [], `heavy ${events}`);
    assert.deepEqual(bad(check(H, { events })), [], `heavy (not own) ${events}`);
  }
});

test('an issue names its code, class, item, cells and tr() key', () => {
  const [i] = check(with_(D, { id: 't', d: 'tree', x: 10, y: 3 }));
  assert.deepEqual(i, {
    code: 'fit.ground',
    cls: 'reject',
    id: 't',
    key: 'rules.fit.ground',
    cells: [[10, 3]],
    args: { ground: 'grass' },
  });
});

test('fit.ground: a tree on the office floor', () => {
  assert.deepEqual(codes(check(with_(D, { id: 't', d: 'tree', x: 10, y: 3 }))), ['fit.ground']);
  assert.deepEqual(codes(LayoutRules.fits(DB, { d: 'tree', x: 10, y: 3 })), ['fit.ground']);
  // (a pot on the lawn fits since the fix wave's US-22: ground 'both', below)
  // a desk with its chair row on the lawn and its top on the floor: both, but not the same ground
  assert.ok(codes(LayoutRules.fits(DB, { d: 'desk', x: 3, y: 13 })).includes('fit.ground'));
  assert.deepEqual(LayoutRules.fits(DB, { d: 'desk', x: 3, y: 0 }), [], 'a desk on the floor');
  assert.deepEqual(LayoutRules.fits(DB, { d: 'desk', x: -4, y: 2 }), [], 'a desk on the lawn');
});

test('fit.island: a desk off the island, a tree in the lake', () => {
  // off the island it is off the frame too, and its seat is reached by nobody
  const off = check(with_(D, { id: 't', d: 'desk', x: -30, y: 0 }));
  assert.deepEqual(off[0], { ...off[0], code: 'fit.island', cls: 'reject', id: 't' });
  assert.deepEqual(codes(LayoutRules.fits(DB, { d: 'desk', x: -30, y: 0 })), ['fit.island', 'fit.frame']);
  const pond = [...DB.island.pond.cells].find(k => !DB.island.pond.spots.some(s => s.x + ',' + s.y === k));
  const [x, y] = pond.split(',').map(Number);
  assert.ok(codes(LayoutRules.fits(DB, { d: 'tree', x, y })).includes('fit.island'));
});

test('fit.overlap: an armchair on desk.0 chair row, a tree on another, a rug on the pantry rug', () => {
  const [o] = check(with_(D, { id: 't', d: 'pantry.armchair', x: 1, y: 2 }));
  assert.equal(o.code, 'fit.overlap');
  assert.deepEqual(o.args.with, ['desk.0']);
  const tree = D.items.find(it => it.d === 'tree' && it.x > 0);
  assert.deepEqual(codes(LayoutRules.fits(DB, { d: 'bush', x: tree.x, y: tree.y })), ['fit.overlap']);
  assert.deepEqual(codes(LayoutRules.fits(DB, { d: 'rug', x: 23, y: 6 })), ['fit.overlap'], 'flat on flat');
  // what is moved is not in its own way; moved onto another desk it is
  assert.deepEqual(LayoutRules.fits(DB, { id: 'desk.0', d: 'desk', x: 1, y: 1 }), []);
  assert.deepEqual(codes(LayoutRules.fits(DB, { id: 'desk.0', d: 'desk', x: 5, y: 1 })), ['fit.overlap']);
  // the default's pieces placed off the grid overlap as today (both nudged); one moved onto the grid does not pass
  const stool = D.items.find(it => it.id === 'pantry.stool.1');
  assert.deepEqual(codes(LayoutRules.fits(DB, { id: stool.id, d: stool.d, x: stool.x, y: stool.y })), ['fit.overlap']);
});

test('fit.overlap: the cells kept clear (a door, the stairs, a block way in, the gift spot, a hidden piece)', () => {
  const at = (d, x, y, b = DB) => codes(LayoutRules.fits(b, { d, x, y }));
  assert.deepEqual(at('tree', -1, 7), ['fit.overlap'], 'just outside the EXIT door');
  assert.deepEqual(at('pot', 0, 7), ['fit.overlap'], 'just inside it');
  assert.deepEqual(at('rock', 27, 7), ['fit.overlap'], 'the east stairs');
  assert.deepEqual(at('pot', 22, 14 - 1), [], 'beside the south stairs, on the floor');
  assert.deepEqual(at('rock', 22, 14), ['fit.overlap'], 'the south stairs');
  // the restroom's way in from the pantry and the smoking corner's
  assert.ok(at('pot', 27, 5).includes('fit.overlap'));
  assert.ok(at('rock', 34, 7).includes('fit.overlap'));
  // the user's own document with the big tree: its cells while the event is off, its gift spot beside it
  const own = with_(D, ...LayoutDefault.eventItems('christmas').map(it => ({ ...it })));
  const off = LayoutBuild.build(own, { own: true }),
    on = LayoutBuild.build(own, { own: true, events: ['christmas'] });
  assert.deepEqual(at('pot', 9, 6, off), ['fit.overlap'], 'a hidden piece keeps its cells');
  assert.deepEqual(at('pot', 9, 6, on), ['fit.overlap']);
  assert.deepEqual(at('pot', 10, 7, off), ['fit.overlap'], 'the gift spot');
  assert.deepEqual(at('pot', 10, 7, on), ['fit.overlap']);
  assert.deepEqual(at('pot', 10, 7), [], 'no tree in the document: the cell is free');
  assert.deepEqual(
    codes(check(own, { own: true })).filter(c => c !== 'warn.eventHidden'),
    [],
    'the pieces on their cells',
  );
});

test('fit.edge: the pantry island across the glass wall 8,4,w', () => {
  const [e] = check(with_(D, { id: 't', d: 'pantry.island', x: 7, y: 4 }));
  assert.equal(e.code, 'fit.edge');
  assert.deepEqual(e.cells, [
    [7, 4],
    [7, 5],
  ]);
  assert.deepEqual(LayoutRules.fits(DB, { d: 'pantry.island', x: 12, y: 6 }), [], 'in the corridor');
});

test('fit.surface: an espresso on a slot that holds one, past the slots, on what has no top', () => {
  const doc = with_(D, { id: 't', d: 'pantry.espresso', x: 22, y: 0, on: ['pantry.cabinet.0'], slot: 0 });
  const [s] = check(doc);
  assert.equal(s.code, 'fit.surface');
  assert.equal(s.args.with, 'pantry.espresso');
  const fit = cand => codes(LayoutRules.fits(DB, { d: 'pantry.espresso', x: 22, y: 0, ...cand }));
  assert.deepEqual(fit({ on: ['pantry.cabinet.0'], slot: 1 }), ['fit.surface'], "the grinder's");
  assert.deepEqual(fit({ on: ['pantry.cabinet.0'], slot: 2 }), ['fit.surface'], 'two slots');
  assert.deepEqual(fit({ on: ['pantry.fridge'], slot: 0 }), ['fit.surface'], 'a fridge has no surface');
  assert.deepEqual(fit({ on: ['pantry.espresso'], slot: 0 }), ['fit.surface'], 'one tier');
  assert.deepEqual(fit({ on: ['nothing'], slot: 0 }), ['fit.surface']);
  assert.deepEqual(fit({ on: ['pantry.island'], slot: 0 }), [], "the island's slot is free");
  assert.deepEqual(fit({ id: 'pantry.espresso', on: ['pantry.cabinet.0'], slot: 0 }), [], 'its own slot');
});

test('fit.frame: what would rise past the frame', () => {
  Catalog.register([item({ id: 'test.tower', group: 'outdoor', height: 400 })]);
  try {
    assert.deepEqual(codes(LayoutRules.fits(DB, { d: 'test.tower', x: 20, y: -5 })), ['fit.frame']);
    assert.deepEqual(codes(LayoutRules.fits(DB, { d: 'tree', x: 20, y: -5 })), []);
  } finally {
    restoreCatalog();
  }
  assert.ok(Catalog.get('desk') && Catalog.get('event.big-tree') && !Catalog.get('test.tower'));
});

test('limits: the 401st item, the 33rd desk; fits() counts the ghost', () => {
  // a lawn cell heavy() leaves free: a rock there would break nothing but the limit
  const free = [...HB.island.list]
    .map(c => [c.x, c.y])
    .find(([x, y]) => codes(LayoutRules.fits(HB, { id: 'rock.probe', d: 'rock', x, y })).length === 0);
  // only the limit, beside heavy()'s own warning (its big tree kept hidden; its church, no event's since GĐ3 Task 12,
  // stands), never any other issue
  assert.deepEqual(codes(check(H, { own: true })), ['warn.eventHidden']);
  assert.deepEqual(codes(check(with_(H, { id: 't', d: 'rock', x: free[0], y: free[1] }), { own: true })), [
    'limit.total',
    'warn.eventHidden',
  ]);
  const desk = codes(check(with_(H, { id: 't', d: 'desk', x: free[0], y: free[1] }), { own: true }));
  assert.ok(desk.includes('limit.desk') && desk.includes('limit.total'), String(desk));
  assert.deepEqual(codes(LayoutRules.fits(HB, { d: 'rock', x: free[0], y: free[1] })), ['limit.total']);
  const rock = H.items.find(it => it.d === 'rock');
  assert.deepEqual(codes(LayoutRules.fits(HB, { id: rock.id, d: 'rock', x: free[0], y: free[1] })), [], 'a move');
  // the default is well inside: a blocker and a hidden item count nowhere
  const n = LayoutRules.counts(D);
  assert.equal(n.total, D.items.length - 3);
  assert.equal(n.desk, 16);
});

test("the document's lists are capped (ENTRIES), and a document at every cap builds within the budget", () => {
  const E = LayoutRules.ENTRIES;
  const runs = { ...D, walls: [...D.walls, ...Array.from({ length: E.walls }, (_, i) => wallAt(i, 1))] };
  assert.deepEqual(
    codes(check(runs)).filter(c => c.startsWith('limit.')),
    ['limit.walls'],
  );
  const long = { ...D, walls: [...D.walls, ...Array.from({ length: 12 }, (_, i) => wallAt(i, 128))] };
  assert.deepEqual(
    codes(check(long)).filter(c => c.startsWith('limit.')),
    ['limit.wallEdges'],
  );
  const cover = Array.from({ length: E.cover + 1 }, () => D.cover[0]);
  assert.ok(codes(check({ ...D, cover })).includes('limit.cover'));
  // at every cap: heavy() with wall runs (12 edges each, scattered over the island, across the floors) up to both
  // wall caps, floor runs, paths of tiles and flowers up to theirs
  const doc = { ...H, walls: [...H.walls], floors: [...H.floors], paths: [...H.paths], cover: [...H.cover] };
  const edges = () => doc.walls.reduce((n, w) => n + w.n, 0);
  for (let i = 0; doc.walls.length < E.walls && edges() + 12 <= E.wallEdges; i++) doc.walls.push(wallAt(i, 12));
  for (let i = 0; doc.floors.length < E.floors; i++)
    doc.floors.push({ y: -16 + (i % 45), x: -5, n: 48, st: 'tile', lv: i % 2 });
  for (let i = 0; doc.paths.length < E.paths; i++)
    doc.paths.push({ id: 'pp' + i, k: 'tiles', y: -16 + (i % 45), x: -5, n: 48, st: 'stone' });
  for (let i = 0; doc.cover.length < E.cover; i++)
    doc.cover.push({ x: -5 + (i % 48), y: -16 + Math.floor(i / 48), k: 'flower' });
  assert.ok(edges() > E.wallEdges - 12 && doc.walls.length > 140, `${doc.walls.length} runs, ${edges()} edges`);
  assert.equal(loadWeb('layout-schema').LayoutSchema.clean(doc).ok, true);
  assert.deepEqual(
    codes(check(doc, { own: true })).filter(c => c.startsWith('limit.')),
    [],
  );
  // read as the suite's timing gates read (tests/timing.mjs): the median of nine, up to three batches
  const g = steady(timed(() => LayoutBuild.build(doc, { own: true })), 70, { warm: 1 });
  assert.ok(g.ok, `the build at every cap takes ${g.said}`);
});
// Wall runs of n edges scattered over the island, both ways, every kind.
const wallAt = (i, n) =>
  i % 2
    ? { e: `${-5 + ((i * 7) % 40)},${-16 + (i % 45)},n`, n, k: ['wall', 'low', 'planter'][i % 3], st: 'white' }
    : { e: `${-5 + (i % 48)},${-16 + ((i * 5) % 40)},w`, n, k: ['wall', 'low', 'planter'][i % 3], st: 'brick' };

// A strip of bookshelves across the corridor's two rows just in front of the EXIT door (0,7,w): the door's inside
// cell is closed in.
const DOOR_STRIP = [1, 3, 5].flatMap(x => [6, 7].map(y => ({ id: `bs.${x}.${y}`, d: 'bookshelf', x, y })));
// Bookshelves across zone 0's two ways out (the gap in the glass at 3..4,6 and the one at 8,3): its four desks closed
// in.
const ZONE_SEAL = [
  { id: 'bs.a', d: 'bookshelf', x: 3, y: 5 },
  { id: 'bs.b', d: 'bookshelf', x: 6, y: 3 },
];
const BEFORE = LayoutReach.of(DB);

test('reach.cut: the bookshelves in front of the EXIT door cut the way to it', () => {
  const doc = with_(D, ...DOOR_STRIP);
  const out = check(doc, {}, BEFORE);
  assert.deepEqual(codes(out), ['reach.cut']);
  assert.deepEqual(out[0].args, { ids: ['exit'], kinds: ['door'] });
  assert.deepEqual(out[0].cells, [[0, 7]]);
});

test('reach.cut lists the desks a strip of bookshelves closes in', () => {
  const out = check(with_(D, ...ZONE_SEAL), {}, BEFORE);
  assert.deepEqual(codes(out), ['reach.cut']);
  assert.deepEqual(out[0].args.ids, ['desk.0', 'desk.1', 'desk.2', 'desk.3']);
  assert.equal(out[0].id, 'desk.0');
  assert.equal(out[0].cls, 'reject');
  // the flood: nothing inside zone 0 reached, the rest of the office is
  const r = LayoutReach.of(LayoutBuild.build(with_(D, ...ZONE_SEAL)));
  assert.equal(r.seen[DB.grid.idx(2, 2)], 0);
  assert.equal(r.seen[DB.grid.idx(9, 3)], 1);
  assert.deepEqual(
    r.targets.filter(t => !t.ok).map(t => t.id),
    ['desk.0', 'desk.1', 'desk.2', 'desk.3'],
  );
});

test('reach.lost (pending): a document that came so; a new desk where nobody reaches is reach.cut', () => {
  const sealed = with_(D, ...ZONE_SEAL);
  const loaded = check(sealed);
  assert.deepEqual(codes(loaded), ['reach.lost']);
  assert.equal(loaded[0].cls, 'pending');
  const was = LayoutReach.of(LayoutBuild.build(sealed));
  // an edit elsewhere: still lost, not cut
  assert.deepEqual(codes(check(with_(sealed, { id: 'p', d: 'pot', x: 10, y: 0 }), {}, was)), ['reach.lost']);
  // a desk placed inside: that one is cut, the others stay lost
  const out = check(with_(sealed, { id: 'nd', d: 'desk', x: 3, y: 0 }), {}, was);
  assert.deepEqual(codes(out), ['reach.cut', 'reach.lost']);
  assert.deepEqual(of(out, 'reach.cut')[0].args.ids, ['nd']);
  // mended: nothing
  assert.deepEqual(check(D, {}, was), []);
});

// Deleting is an edit of the user's own document (built own: no stand-in from the land for a place it lacks).
test('deleting any item of the default never cuts a way; a deleted bench, smoking corner or igloo is a warning', () => {
  const before = LayoutReach.of(LayoutBuild.build(D, { own: true }));
  assert.deepEqual(check(D, { own: true }, before), []);
  let n = 0;
  const warned = {};
  for (const it of D.items) {
    let doc;
    try {
      doc = LayoutOps.removeItems(D, [it.id]);
    } catch (e) {
      if (!(e instanceof LayoutOps.OpError)) throw e;
      continue;
    }
    n++;
    const built = LayoutBuild.build(doc, { own: true });
    assert.deepEqual(built.issues, [], it.id);
    const out = LayoutRules.check(doc, built, { before });
    // (the falls since GĐ4b Task 5: its lake then spills, pending till a falls is put back, tests/falls-item.test.mjs)
    if (it.d === 'scenery.falls') {
      assert.deepEqual(bad(out).map(i => i.code + ':' + i.id + ':' + i.cls), ['lake.spill:lake:pending'], it.id);
      continue;
    }
    assert.deepEqual(bad(out), [], it.id);
    for (const i of out) warned[i.code] = [...(warned[i.code] || []), it.d];
  }
  assert.ok(n >= 140, `${n} items deleted`);
  assert.deepEqual(warned, { 'warn.noBench': ['bench'], 'warn.noSmoking': ['block.smoking'], 'warn.bears': ['igloo'] });
  // the restroom goes like any block since GĐ3 Task 11 (it stayed in phase 2, def.fixed): deleted above, with nothing
  // to reject or mend, and its island has no restroom spot (tests/restroom-move.test.mjs: nobody goes there)
  const noWc = LayoutBuild.build(LayoutOps.removeItems(D, ['wc']), { own: true });
  assert.ok(!noWc.spots.some(s => s.act === 'wc'));
  assert.equal(noWc.legacy.WC.none, true);
});

test('an island without its bench, smoking corner or igloo: nothing of it is built, nothing stands in', () => {
  const without = d => ({ ...D, items: D.items.filter(it => it.d !== d) });
  const bench = LayoutBuild.build(without('bench'), { own: true });
  assert.equal(bench.island.rest.bench, null);
  assert.equal(bench.legacy.DOG_PLACES.rest, null);
  assert.ok(!bench.spots.some(sp => sp.act === 'bench'));
  const smoke = LayoutBuild.build(without('block.smoking'), { own: true });
  assert.equal(smoke.legacy.SMOKE.x, null);
  assert.deepEqual(smoke.legacy.SMOKE.spots, []);
  assert.ok(!smoke.spots.some(sp => sp.act === 'smoke'));
  assert.equal(smoke.legacy.PAVED.size, 0);
  const igloo = LayoutBuild.build(without('igloo'), { own: true });
  assert.equal(igloo.legacy.BEARS.igloo, null);
  assert.deepEqual(loadWeb('polar-bears').PolarBears.create(igloo.legacy.BEARS), []);
  // the default (not own) keeps the land's own, as before
  assert.ok(LayoutBuild.build(without('bench')).island.rest.bench);
  // a document without a restroom has no restroom target (the build's stands in, phase 2)
  const noWc = { ...D, items: D.items.filter(it => it.d !== 'block.restroom') };
  assert.deepEqual(
    LayoutReach.of(LayoutBuild.build(noWc, { own: true })).targets.filter(t => t.kind === 'wc'),
    [],
  );
});

test('deleting any desk, bench or tree of heavy() never cuts a way', () => {
  const before = LayoutReach.of(HB);
  const ids = H.items.filter(it => ['desk', 'bench', 'lamp'].includes(it.d)).map(it => it.id);
  for (const id of ids.filter((_, i) => i % 4 === 0))
    assert.deepEqual(of(check(LayoutOps.removeItems(H, [id]), { own: true }, before), 'reach.cut'), [], id);
});

// GĐ3 Task 12: the big tree, the one event's piece of the catalogue, is movable: event.fixed holds no movable piece
// (the rule stays for an event's piece that is not)
test("event.fixed and event.twice: a movable event's piece anywhere, one of each", () => {
  const tree = LayoutDefault.eventItems('christmas').find(it => it.d === 'event.big-tree');
  const moved = with_(D, { ...tree, x: 14, y: 6 });
  assert.ok(Catalog.get(tree.d).movable);
  assert.ok(!codes(check(moved, { own: true })).includes('event.fixed'));
  assert.ok(!codes(check(moved, { own: true, events: ['christmas'] })).includes('event.fixed'));
  const two = with_(D, { ...tree }, { ...tree, id: 'xmas-tree.2' });
  assert.ok(codes(check(two, { own: true })).includes('event.twice'));
  const on = LayoutBuild.build(with_(D, { ...tree }), { own: true, events: ['christmas'] });
  assert.ok(codes(LayoutRules.fits(on, { d: tree.d, x: tree.x, y: tree.y })).includes('event.twice'));
  assert.deepEqual(codes(LayoutRules.fits(DB, { d: tree.d, x: 14, y: 6 })), []);
  assert.deepEqual(codes(LayoutRules.fits(DB, { d: tree.d, x: tree.x, y: tree.y })), []);
});

// The rule still holds an event's piece that is not movable to its fixed cell: the big tree as it was before GĐ3
// Task 12 (its definition with movable: false, the catalogue put back after)
test("event.fixed: an event's piece that does not move stays on its fixed cell, unflipped", () => {
  const tree = LayoutDefault.eventItems('christmas').find(it => it.d === 'event.big-tree');
  resetCatalogForTest();
  Catalog.register(LOADED.defs.map(d => (d.id === tree.d ? { ...d, movable: false } : d)));
  Catalog.registerCover(LOADED.cover);
  try {
    assert.equal(Catalog.get(tree.d).movable, false);
    const moved = with_(D, { ...tree, x: 14, y: 6 });
    assert.ok(codes(check(moved, { own: true })).includes('event.fixed'), 'kept hidden, moved');
    assert.ok(codes(check(moved, { own: true, events: ['christmas'] })).includes('event.fixed'), 'standing, moved');
    assert.deepEqual(codes(LayoutRules.fits(DB, { d: tree.d, x: 14, y: 6 })), ['event.fixed']);
    assert.deepEqual(codes(LayoutRules.fits(DB, { d: tree.d, x: tree.x, y: tree.y })), []);
    assert.ok(!codes(check(with_(D, { ...tree }), { own: true })).includes('event.fixed'), 'on its own cell');
  } finally {
    restoreCatalog();
  }
  assert.equal(Catalog.get(tree.d).movable, true);
});

test('pending: what the build could not build, a ring in the drawing order', () => {
  const out = check(with_(D, { id: 't', d: 'no.such', x: 3, y: 0 }));
  assert.deepEqual(codes(out), ['build.failed']);
  assert.equal(out[0].cls, 'pending');
  assert.equal(out[0].args.code, 'item.def');
  const ring = LayoutRules.check(D, { ...DB, issues: [{ code: 'order.cycle', ids: ['a', 'b'], id: null }] }, {});
  assert.deepEqual(
    ring.map(i => [i.code, i.cls]),
    [['order.cycle', 'pending']],
  );
});

test('warnings: no desk, spots nobody reaches, an event piece kept hidden, bears with no igloo', () => {
  const none = { ...D, items: D.items.filter(it => it.d !== 'desk') };
  assert.deepEqual(codes(check(none)), ['warn.noDesk']);
  const sealed = with_(D, ...ZONE_SEAL, { id: 'dt', d: 'table.dining', x: 3, y: 2 });
  const out = check(sealed, {}, LayoutReach.of(LayoutBuild.build(with_(D, ...ZONE_SEAL))));
  assert.deepEqual(
    of(out, 'warn.unreached').map(i => i.id),
    ['dt'],
  );
  // (the church is no event's since GĐ3 Task 12: it stands all year, never kept hidden)
  const own = with_(D, ...LayoutDefault.eventItems('christmas').map(it => ({ ...it })));
  assert.deepEqual(
    of(check(own, { own: true }), 'warn.eventHidden')
      .map(i => i.id)
      .sort(),
    ['xmas-tree'],
  );
  assert.deepEqual(of(check(own, { own: true, events: ['christmas'] }), 'warn.eventHidden'), []);
  const bears = { ...D, items: D.items.filter(it => it.d !== 'igloo') };
  assert.ok(codes(check(bears)).includes('warn.bears'));
});

// GĐ3 Task 9: the flood starts at the landing (built.landing, the cell outside the EXIT door), the doors' inner cells
// and the stairs; the doors are targets of the part from the landing and the stairs (web/layout-reach.js)
test('the flood starts at the landing, the door and the stairs; the targets: seats, doors, the restroom', () => {
  assert.deepEqual(DB.landing, [-1, 7]);
  assert.deepEqual(LayoutReach.seeds(DB), [
    [-1, 7],
    [0, 7],
    [27, 7],
    [27, 8],
    [22, 14],
    [23, 14],
  ]);
  const r = LayoutReach.of(DB);
  assert.equal(r.targets.filter(t => t.kind === 'seat').length, 16);
  assert.deepEqual(
    r.targets.filter(t => t.kind !== 'seat'),
    [
      { kind: 'door', id: 'exit', key: 'door:exit', cell: [0, 7], ok: true },
      { kind: 'wc', id: 'wc', key: 'wc:wc', cell: [27, 5], ok: true },
    ],
  );
  assert.ok(r.seen instanceof Uint8Array && r.seen.length === DB.grid.w * DB.grid.h);
  // the restroom's way in closed by a pot on the pantry's cell in front of it: reach.cut on the wc
  const shut = check(with_(D, { id: 'p', d: 'pot', x: 26, y: 5 }), {}, BEFORE);
  assert.deepEqual(of(shut, 'reach.cut')[0]?.args.kinds, ['wc']);
});

test('fast: check() within 2 ms and fits() within 0.2 ms on heavy() (median of 20)', () => {
  const c = median(() => LayoutRules.check(H, { ...HB }, { before: BEFORE }));
  const f = median(() => LayoutRules.fits(HB, { d: 'desk', x: -4, y: 1 }));
  const r = median(() => LayoutReach.of(HB));
  assert.ok(c <= 2, `check ${c} ms`);
  assert.ok(f <= 0.2, `fits ${f} ms`);
  assert.ok(r <= 1, `reach ${r} ms`);
});

test("fit.overlap: only the default's own pieces where it places them overlap; any other nudged pair does not", () => {
  const desk = (id, nudge) => ({ id, d: 'desk', x: -4, y: 2, nudge });
  const two = check(with_(D, desk('a', [0, 0]), desk('b', [0, 0])));
  assert.deepEqual(
    of(two, 'fit.overlap').map(i => i.id),
    ['b'],
  );
  assert.ok(codes(check(with_(D, desk('a', [0.2, 0]), desk('b', [0.3, 0])))).includes('fit.overlap'));
  // the default's stool.1 with its own nudge but one cell along: on the island's counter, refused
  const stool = D.items.find(it => it.id === 'pantry.stool.1');
  const moved = { ...D, items: D.items.map(it => (it === stool ? { ...it, x: it.x + 1 } : it)) };
  assert.ok(of(check(moved), 'fit.overlap').some(i => i.id === stool.id));
});

test("fits(): a ghost's own way in or spot on something solid is refused, as check() refuses it", () => {
  const smoke = D.items.find(it => it.d === 'block.smoking');
  // a smoking corner moved where its entry row (dy 3) lands on something solid, nothing else in the way
  let hit = null;
  for (const c of DB.island.list) {
    const cand = { id: smoke.id, d: smoke.d, x: c.x, y: c.y },
      out = LayoutRules.fits(DB, cand),
      entry = [JSON.stringify([c.x, c.y + 3]), JSON.stringify([c.x + 1, c.y + 3])];
    if (
      out.length === 1 &&
      out[0].code === 'fit.overlap' &&
      out[0].cells.every(q => entry.includes(JSON.stringify(q)))
    ) {
      const [x, y] = out[0].cells[0];
      hit = { cand, t: D.items.find(it => it.x === x && it.y === y) };
      break;
    }
  }
  assert.ok(hit && hit.t, 'a free 4 x 3 of lawn with something solid in front of it');
  const moved = { ...D, items: D.items.map(it => (it === smoke ? { ...it, ...hit.cand } : it)) };
  assert.ok(of(check(moved, { own: true }), 'fit.overlap').some(i => i.id === hit.t.id));
  // the big tree's gift spot on a pot standing there
  const potted = with_(D, { id: 'p', d: 'pot', x: 10, y: 7 });
  const tree = LayoutDefault.eventItems('christmas').find(it => it.d === 'event.big-tree');
  const out = LayoutRules.fits(LayoutBuild.build(potted), { d: tree.d, x: tree.x, y: tree.y });
  assert.deepEqual(codes(out), ['fit.overlap']);
  assert.deepEqual(out[0].cells, [[10, 7]]);
});

test('limit.item: every placeable definition has its own max; the 13th bench is refused by the rules and the ops', () => {
  for (const d of Catalog.all().filter(Catalog.placeable)) assert.ok(Number.isInteger(d.max) && d.max >= 1, d.id);
  assert.equal(Catalog.maxOf('bench'), 12);
  assert.equal(Catalog.maxOf(Catalog.get('desk')), 32);
  assert.equal(Catalog.maxOf('blocker'), Infinity);
  // the default and the Christmas default are within every max
  assert.deepEqual(codes(check(D, { events: ['christmas'] })), []);
  const benches = Array.from({ length: 11 }, (_, i) => ({ id: 'b' + i, d: 'bench', x: -4, y: -4 + 2 * i }));
  const twelve = with_(D, ...benches);
  assert.deepEqual(of(check(twelve, { own: true }), 'limit.item'), []);
  const thirteen = with_(twelve, { id: 'b13', d: 'bench', x: -2, y: 2 });
  const [i] = of(check(thirteen, { own: true }), 'limit.item');
  assert.deepEqual(i, {
    code: 'limit.item',
    cls: 'reject',
    id: 'b13',
    key: 'rules.limit.item',
    // how many the document holds and how many over (GĐ4a Task 12 M1: the refusal says how many to take away)
    args: { d: 'bench', max: 12, n: 13, over: 1 },
  });
  assert.equal(i.args.max, Catalog.maxOf('bench'), 'the max it is counted against');
  const built = LayoutBuild.build(twelve, { own: true });
  assert.deepEqual(codes(LayoutRules.fits(built, { d: 'bench', x: -2, y: 2 })), ['limit.item']);
  assert.deepEqual(codes(LayoutRules.fits(built, { id: 'b0', d: 'bench', x: -2, y: 2 })), [], 'a move');
  assert.throws(
    () => LayoutOps.addItem(twelve, { d: 'bench', x: -2, y: 2 }),
    e => e.code === 'limit.item',
  );
  assert.throws(
    () => LayoutOps.duplicate(twelve, ['b0']),
    e => e.code === 'limit.item',
  );
  assert.doesNotThrow(() => LayoutOps.duplicate(D, ['bench']));
  // a placeable definition without a max is a catalogue problem
  Catalog.register([item({ id: 'test.nomax', group: 'outdoor' })]);
  try {
    assert.ok(Catalog.problems().some(p => p.startsWith('test.nomax') && /max/.test(p)));
  } finally {
    restoreCatalog();
  }
  assert.ok(Catalog.get('desk') && !Catalog.get('test.nomax'));
  assert.ok(Catalog.get('door.plain') && Catalog.COVER.has('flower'), "catalog-build's definitions and the cover too");
  assert.deepEqual(Catalog.all(), LOADED.defs, 'the catalogue as it was loaded');
});

// GD3 Task 4 fix round 1: a piece drawn as parts (the partition) is drawn whole at its first part, so nothing may
// stand in its holes and no wall on an edge inside its box: fit.overlap and fit.edge refuse them; a document that
// still holds one builds with order.parts (warn), the build's safety net.
test("a partition's holes and box: a wall under it, a pot or another partition in its hole are refused", () => {
  const floors = Array.from({ length: 14 }, (_, y) => ({ y, x: 0, n: 20, st: 'wood-light', lv: 0 }));
  const P = { id: 'p', d: 'partition', x: 12, y: 10 };
  const room = (walls, items) => ({ ...LayoutDefault.blank('m'), floors, walls, items });
  const fit = list => list.filter(i => /^fit\./.test(i.code)).map(i => [i.code, i.id]);
  const parts = list => of(list, 'order.parts').map(i => [i.id, i.cls, i.args.by, i.cells]);
  assert.deepEqual(fit(check(room([], [P]), { own: true })), [], 'alone it fits');
  // (a) a wall on its inner edges 12,11,n and 13,11,n
  const a = check(room([{ e: '12,11,n', n: 2, k: 'wall', st: 'white' }], [P]), { own: true });
  assert.deepEqual(fit(a), [['fit.edge', 'p']]);
  assert.deepEqual(of(a, 'fit.edge')[0].cells, [[12, 10], [13, 10]]);
  assert.deepEqual(parts(a), [['p', 'warn', 'wall:12,11,n', [[14, 11]]]]);
  // (b) a pot in its hole 13,11
  const b = check(room([], [P, { id: 'q', d: 'pot', x: 13, y: 11 }]), { own: true });
  assert.deepEqual(fit(b), [['fit.overlap', 'q']]);
  assert.deepEqual(of(b, 'fit.overlap')[0].args.with, ['p']);
  assert.deepEqual(parts(b), [['p', 'warn', 'q', [[14, 11]]]]);
  // (c) a second partition, turned, its '#' cell 13,11 in the first's hole
  const c = check(room([], [P, { id: 'b', d: 'partition', x: 13, y: 11, f: 1 }]), { own: true });
  assert.deepEqual(fit(c), [['fit.overlap', 'b']]);
  assert.deepEqual(parts(c), [['p', 'warn', 'b#0', [[14, 11]]]]);
  // the ghost too, and a wall along its box's outer edge is fine (the piece is ordered as a whole)
  const base = LayoutBuild.build(room([], [P]), { own: true });
  assert.deepEqual(codes(LayoutRules.fits(base, { d: 'pot', x: 12, y: 11 })), ['fit.overlap']);
  assert.deepEqual(codes(LayoutRules.fits(base, { d: 'pot', x: 11, y: 11 })), []);
  const edge = check(room([{ e: '12,12,w', n: 2, k: 'wall', st: 'white' }], [{ ...P, f: 1 }]), { own: true });
  assert.deepEqual([fit(edge), parts(edge)], [[], []]);
  assert.equal(LayoutRules.RULES['order.parts'], 'warn');
});

// Fix round 2: a piece hung on the wall a partition's part stands against is drawn after that part, as after any
// piece standing there: not order.parts (the turned partition at (10, 9) with a clock or wall cabinet on 10,11,w).
test('a piece hung on the wall a partition stands against is no order.parts', () => {
  const floors = Array.from({ length: 14 }, (_, y) => ({ y, x: 0, n: 20, st: 'wood-light', lv: 0 }));
  for (const d of ['pantry.wallcab', 'clock']) {
    const doc = {
        ...LayoutDefault.blank('m'),
        floors,
        walls: [{ e: '10,11,w', n: 3, k: 'wall', st: 'white' }],
        items: [{ id: 'p', d: 'partition', x: 10, y: 9, f: 1 }, { id: 'm', d, at: '10,11,w', u: 0.5 }],
      },
      b = LayoutBuild.build(doc, { own: true }),
      at = id => b.draw.pos.get(id);
    assert.ok(at('p#0') < at('m') && at('m') < at('p#1'), d);
    assert.deepEqual(b.draw.issues, [], d);
    assert.deepEqual(check(doc, { own: true }).filter(i => /^(fit|order)\./.test(i.code)), [], d);
  }
});

// C12, C20 (GĐ3 Task 9): the default's own overlapping pairs pass only where it places them, on one building's floor
// with no wall between them; moved, or cut by a wall, each is checked as any other item.
test('C20: the pantry island moved overlaps its stools as any item; a wall between a pair ends it', () => {
  const pairs = ['pantry.stool.1', 'pantry.stool.2', 'pantry.stool.3'];
  // one cell east: the island's place is no longer the default's, the stools under it overlap it
  const moved = LayoutOps.moveItems(D, ['pantry.island'], 1, 0);
  const hit = of(check(moved), 'fit.overlap');
  assert.ok(hit.length > 0, 'fit.overlap');
  assert.ok(
    hit.every(i => i.cls === 'reject'),
    JSON.stringify(hit),
  );
  assert.ok(hit.some(i => pairs.includes(i.id) || i.args.with.some(w => pairs.includes(w))), JSON.stringify(hit));
  // the same overlap by an item of no default place (a stool's copy): the same refusal
  const copy = with_(D, { id: 'stool.copy', d: 'pantry.stool', x: 24, y: 3 });
  assert.deepEqual(of(check(copy), 'fit.overlap').map(i => i.args.with), [['pantry.island', 'pantry.stool.3']]);
  // a glass wall drawn between the planters 0 and 1 (each where the default places it): the pair is checked
  const before = of(check(D), 'fit.overlap');
  assert.deepEqual(before, []);
  const cut = LayoutOps.drawWall(D, '20,3,n', 1, { k: 'low', st: 'glass' });
  const after = of(check(cut), 'fit.overlap');
  assert.deepEqual(
    after.map(i => [i.id, i.args.with]),
    [['pantry.planter.1', ['pantry.planter.0']]],
  );
  // the same wall elsewhere on the floor ends no pair
  assert.deepEqual(of(check(LayoutOps.drawWall(D, '14,3,n', 1, { k: 'low', st: 'glass' })), 'fit.overlap'), []);
});

test('the zone assignments are capped (ENTRIES.zones): one over is a limit.zones reject, at the cap none', () => {
  const E = LayoutRules.ENTRIES;
  assert.equal(E.zones, 256);
  const seeds = n => Array.from({ length: n }, (_, i) => ({ cell: [i % 60, (i / 60) | 0], project: 'p' + i }));
  assert.ok(!codes(check({ ...D, zones: seeds(E.zones) })).includes('limit.zones'));
  const over = check({ ...D, zones: seeds(E.zones + 1) }).find(i => i.code === 'limit.zones');
  assert.ok(over, 'limit.zones');
  assert.equal(over.cls, 'reject');
  assert.deepEqual(over.args, { n: E.zones + 1, max: E.zones });
});

// US-22 (GĐ4a fix wave): a pot plant stands on the floor or the lawn (ground 'both', as desks)
test('fit.ground: a pot on the lawn fits; on the floor too', () => {
  assert.equal(Catalog.get('pot').ground, 'both');
  assert.deepEqual(codes(LayoutRules.fits(DB, { d: 'pot', x: -2, y: 3 })), [], 'on the lawn');
  assert.deepEqual(codes(LayoutRules.fits(DB, { d: 'pot', x: 10, y: 3 })), [], 'on the floor');
  assert.deepEqual(codes(check(with_(D, { id: 'p', d: 'pot', x: -2, y: 3 }))), []);
});
