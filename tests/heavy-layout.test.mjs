// The heavy layout (tools/fixtures/heavy-layout.js): the island at every limit, for the performance gates. It must be
// a document the game accepts, as large as the catalogue allows, the same every time, small enough to inline in an
// --eval, and one the build takes whole, with nothing refused: the rules (web/layout-rules.js) find nothing to reject
// or mend in it, and every desk's seat is reached. Heavy per frame: what it adds draws in every frame.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { loadWeb } from './web.mjs';
import { heavy, evalSource } from '../tools/fixtures/heavy-layout.js';

const { LayoutSchema } = loadWeb('layout-schema');
const { LayoutBuild } = loadWeb('layout-build');
const { Catalog } = loadWeb('catalog');
const { LayoutRules } = loadWeb('layout-rules');
const { LayoutReach } = loadWeb('layout-reach');
const { LayoutDefault } = loadWeb('layout-default');

const byLimit = doc => {
  const n = {};
  for (const it of doc.items) n[Catalog.get(it.d).limit] = (n[Catalog.get(it.d).limit] || 0) + 1;
  return n;
};

test('the heavy layout passes the schema', () => {
  const r = LayoutSchema.clean(heavy());
  assert.equal(r.ok, true, JSON.stringify(r.errors));
});

// GĐ2 Task 10: the limits count every item but the blockers and a hidden one (LayoutRules.counts), so the document
// holds 403 items (the default's two blockers and its hidden fishing chair) for 400 counted.
test('it holds exactly the limits: 400 items, 32 desks, 120 plants, 20 lamps, 3 kennels, the church', () => {
  const doc = heavy(),
    n = byLimit(doc),
    counted = LayoutRules.counts(doc);
  assert.equal(counted.total, Catalog.LIMITS.total);
  assert.equal(doc.items.length, Catalog.LIMITS.total + 3);
  for (const k of ['desk', 'plant', 'lamp', 'kennel', 'church']) {
    assert.equal(n[k], Catalog.LIMITS[k], k);
    assert.equal(counted[k], Catalog.LIMITS[k], k);
  }
  for (const k of Object.keys(n)) if (k !== 'total') assert.ok(n[k] <= Catalog.LIMITS[k], k);
  assert.deepEqual(doc.critters, { dogs: 3, bears: 2, birds: true });
  assert.equal(doc.size, 'm');
});

test('all the default pantry stays, and 16 desks stand on the grass', () => {
  const doc = heavy(),
    pantry = LayoutDefault.make().items.filter(it => it.id.startsWith('pantry.'));
  assert.ok(pantry.length >= 30, `the default's pantry has ${pantry.length} items`);
  for (const it of pantry)
    assert.deepEqual(
      doc.items.find(q => q.id === it.id),
      it,
      it.id,
    );
  const built = LayoutBuild.build(doc);
  const grass = built.legacy.DESKS.filter(d => !built.grid.has(d.gx + ',' + d.gy, 16));
  assert.equal(grass.length, 16, 'desks on a cell that is not floor');
});

test('it is the same document every time, under 40 KB', () => {
  const a = JSON.stringify(heavy());
  assert.equal(a, JSON.stringify(heavy()));
  assert.ok(a.length < 40 * 1024, `${a.length} bytes`);
});

test('the build takes it whole: no issues, with and without the Christmas event', () => {
  for (const opts of [{}, { events: ['christmas'] }, { own: true }, { own: true, events: ['christmas'] }]) {
    const built = LayoutBuild.build(heavy(), opts);
    assert.deepEqual(built.issues, [], JSON.stringify(opts));
    assert.deepEqual(built.draw.issues, [], JSON.stringify(opts));
  }
});

// GĐ3 Task 5 (C13): eight glass partitions stand on the office floor, each drawn as its two parts with nothing in its
// holes: the draw order puts no piece between them (order.parts) and no walked cell inside one (order.inside).
test('eight partitions stand on the office floor, and the draw takes them whole', () => {
  const doc = heavy(),
    parts = doc.items.filter(it => it.d === 'partition');
  assert.equal(parts.length, 8);
  const built = LayoutBuild.build(doc, { own: true, events: ['christmas'] });
  for (const it of parts)
    for (const [dx, dy] of Catalog.footprint(Catalog.get('partition'), it.f).cells)
      assert.ok(built.grid.has(`${it.x + dx},${it.y + dy}`, 16), `${it.id} off the office floor`);
  const codes = built.draw.issues.map(i => i.code);
  assert.ok(!codes.includes('order.parts') && !codes.includes('order.inside'), codes.join());
});

test('every added item stands on its own free cell', () => {
  const doc = heavy(),
    seen = new Set();
  for (const it of doc.items) {
    if (it.x === undefined) continue;
    for (const [dx, dy] of Catalog.footprint(Catalog.get(it.d), it.f).cells) {
      const k = `${it.x + dx},${it.y + dy}`;
      if (['rock', 'lamp', 'tree', 'bush', 'mushroom', 'desk', 'bench', 'sign.zone'].includes(it.d))
        assert.ok(!seen.has(k), `${it.id} overlaps another at ${k}`);
      seen.add(k);
    }
  }
});

test('heavy-eval.js is current, and run as a plain script it shows heavy() and 32 simulated agents', async () => {
  const file = readFileSync(new URL('../tools/fixtures/heavy-eval.js', import.meta.url), 'utf8');
  assert.equal(file, evalSource(), 'run: node tools/fixtures/heavy-layout.js');
  const seen = {};
  const __office = { useLayout: d => (seen.doc = d), setState: s => (seen.state = s) };
  const ctx = vm.createContext({ window: { __office }, __office, setTimeout: f => f() });
  await vm.runInContext(file, ctx);
  assert.equal(JSON.stringify(seen.doc), JSON.stringify(heavy()));
  assert.equal(JSON.stringify(seen.state), JSON.stringify({ dataSource: 'sim', agentCount: 32 }));
  const bare = vm.createContext({ window: {}, setTimeout: f => f() });
  await assert.rejects(vm.runInContext(file, bare), /\?debug/);
});

// GĐ2 Task 10: a layout the game accepts, by its rules: nothing to reject or mend (the event's pieces wait for their
// event: a warning only), with the event on and off, built as the user's own (as __office.useLayout shows it) and as
// a document of the default's; its 32 desks' seats, the door and the restroom reached from where people come in. Since
// GĐ3 Task 9 the rules hold the shell's too (web/layout-rules-shell.js: floors, walls, what hangs, the stairs, rooms).
test('the rules find nothing to reject or mend in it, and its 32 seats are reached', () => {
  const doc = heavy();
  for (const events of [[], ['christmas']])
    for (const own of [true, false]) {
      const built = LayoutBuild.build(doc, { events, own });
      const bad = LayoutRules.check(doc, built, { before: null }).filter(i => i.cls !== 'warn');
      assert.deepEqual(bad, [], `${events} own ${own}`);
      const r = LayoutReach.of(built);
      assert.equal(r.targets.filter(t => t.kind === 'seat').length, 32);
      assert.ok(
        r.targets.every(t => t.ok),
        JSON.stringify(r.targets.filter(t => !t.ok)),
      );
      assert.deepEqual(r.targets.filter(t => t.kind !== 'seat').map(t => t.kind).sort(), ['door', 'wc']);
    }
});

test("it holds the Christmas event's pieces on their fixed cells, and they stand while the event is on", () => {
  const doc = heavy();
  for (const it of LayoutDefault.eventItems('christmas')) assert.deepEqual(doc.items.find(q => q.d === it.d), it);
  const on = LayoutBuild.build(doc, { events: ['christmas'], own: true });
  assert.ok(on.byId.has('xmas-tree') && on.byId.has('church'));
  // with the event off the big tree is kept hidden; the church (no event's since GĐ3 Task 12) stands all year
  const off = LayoutBuild.build(doc, { own: true });
  assert.deepEqual(off.hidden.map(h => h.id).sort(), ['xmas-tree']);
  assert.ok(off.byId.has('church'));
});

// Heavy per frame (the controller's ruling on Task 1's fixture) and at every item's own max (the product owner's,
// Task 10 fix round 1): each placeable definition up to Catalog.maxOf where the island has room for it, so its frame
// draws about twice the default's canvas calls (tests/heavy-calls.mjs; the page's numbers are in tools/README.md).
test('every definition at its own max where there is room, and it draws twice the default a frame', async () => {
  const { calls } = await import('./heavy-calls.mjs');
  const doc = heavy(),
    n = {};
  for (const it of doc.items) n[it.d] = (n[it.d] || 0) + 1;
  for (const [d, k] of Object.entries(n)) assert.ok(k <= Catalog.maxOf(d), `${d}: ${k}`);
  // under their max: what the plant group (120), the lamp group (20) or the total (400) leaves no room for, what hangs
  // on a wall (the editor places none yet), and what the eight partitions (GĐ3 Task 5, C13) take the office floor's
  // room from: the second kitchen island and the office's pot plants (no placement of eight partitions leaves room
  // for both: tools/fixtures/heavy-layout.js PARTITIONS); and the shell's fixed pieces made items in GĐ3 Task 6 (the
  // left wall's ledges and books, the aisles' lines and the pantry's word: the default's, the editor places none yet);
  // the stairs (6 on the medium island since the GĐ4a fix wave, US-13): the fixture keeps the office's two flights,
  // more need more raised buildings, which it does not build; the pavilion and the fishing chair (GĐ4b Task 6: their
  // max is the size's lake cap, Q3: one pavilion a lake, its chair the default's); the lake, the mountain and the falls
  // (GĐ4b Task 8: their max is the medium island's cap, 3, 2, 2: heavy() keeps the default's one of each, the scenery
  // at its caps is tools/fixtures/terrain-layout.js's terrain(size))
  const under = Object.keys(n)
    .filter(d => n[d] < Catalog.maxOf(d))
    .sort();
  assert.deepEqual(under, [
    'blocker',
    'bush',
    'clock',
    'fishing-chair',
    'floor.aisle',
    'floor.word',
    'mushroom',
    'pantry.island',
    'pantry.neon',
    'pantry.wallcab',
    'pavilion',
    'plants',
    'pot',
    'rock',
    'scenery.falls',
    'scenery.lake.l',
    'scenery.mountain.l',
    'stairs',
    'tree',
    'wall.books',
    'wall.ledges',
    'wall.window',
  ]);
  assert.equal(n.partition, Catalog.maxOf('partition'));
  for (const d of ['desk', 'bench', 'pantry.stool', 'pantry.cabinet', 'table.dining', 'sign.zone', 'block.kennel'])
    assert.equal(n[d], Catalog.maxOf(d), d);
  const at = '2026-07-20T12:00:00',
    [a, b] = await Promise.all([calls(doc, at, 0), calls(LayoutDefault.make(), at, 0)]);
  assert.ok(a >= 1.8 * b, `heavy ${a} calls a frame, the default ${b}`);
});
