// The town (tools/fixtures/town-layout.js; docs/plans/2026-11-20-island-builder-gd3-plan.md, Task 5): four buildings
// in four corners of the blank medium island, at every limit, for the shell's gates. It must be a document the game
// accepts, the same every time, small enough to inline in an --eval, and one the build takes whole: four buildings
// on their levels, five zones (two work zones in A, split by a glass wall with a two-edge gap), three a project's,
// the pantry in D, no issue in the build, its draw or its zones; LayoutRules.check finds nothing to reject or mend
// (GĐ3 Task 9: the shell's rules too), every seat reached.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { loadWeb } from './web.mjs';
import { town, evalSource, BOX } from '../tools/fixtures/town-layout.js';

const { LayoutSchema } = loadWeb('layout-schema');
const { LayoutBuild } = loadWeb('layout-build');
const { LayoutDefault } = loadWeb('layout-default');
const { LayoutRules } = loadWeb('layout-rules');
const { LayoutReach } = loadWeb('layout-reach');
const { Catalog } = loadWeb('catalog');

// as the page shows it (useLayout: the user's own), with and without the Christmas event, and as a document of the
// default's, with and without it: with it the build would place the default's event pieces on their spots, the
// church's under A and the big tree's on the lawn, off any floor; both are left out with a warning (event.blocked,
// web/build-event.js; GĐ3 Task 12), so no ring of the draw order reaches the frame (tests/church-item.test.mjs)
const OPTS = [{ own: true }, { own: true, events: ['christmas'] }, {}, { events: ['christmas'] }];
// what the build says of the town: nothing, but the default's event pieces it left out in a default's at Christmas
const left = opts =>
  !opts.own && opts.events
    ? [
        ['event.blocked', 'xmas-tree'],
        ['event.blocked', 'church'],
      ]
    : [];
// the building whose box is the fixture's for that letter
const building = (built, name) => {
  const b = built.buildings.find(q => q.box.join() === BOX[name].join());
  assert.ok(b, `no building with the box of ${name} ${BOX[name]}`);
  return b;
};
const inBox = ([x, y], [x0, y0, x1, y1]) => x >= x0 && y >= y0 && x < x1 && y < y1;

test('the town passes the schema, is the same every time and under 40 KB', () => {
  const r = LayoutSchema.clean(town());
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  const a = JSON.stringify(town());
  assert.equal(a, JSON.stringify(town()));
  assert.ok(a.length < 40 * 1024, `${a.length} bytes`);
  assert.equal(town().size, 'm');
});

test('four buildings: A and C raised, B and D flat', () => {
  const built = LayoutBuild.build(town(), { own: true });
  assert.equal(built.buildings.length, 4);
  for (const [name, lv] of [
    ['A', 1],
    ['B', 0],
    ['C', 1],
    ['D', 0],
  ])
    assert.equal(building(built, name).lv, lv, name);
});

test('the build takes it whole: no issue in the build, its draw or its zones', () => {
  for (const opts of OPTS) {
    const built = LayoutBuild.build(town(), opts);
    assert.deepEqual(
      built.issues.map(i => [i.code, i.id]),
      left(opts),
      JSON.stringify(opts),
    );
    assert.deepEqual(built.draw.issues, [], JSON.stringify(opts));
    assert.deepEqual(built.zoneIssues, [], JSON.stringify(opts));
  }
});

// The plan's "five zones (A 2, B 1, C 1, D 0 -> pantry)": five zones, four of them work zones, D's the pantry.
test('five zones: two work zones in A (the glass wall shut by its gap), one in B, one in C, the pantry D', () => {
  const built = LayoutBuild.build(town(), { own: true }),
    work = built.zones.filter(z => z.work);
  assert.equal(built.zones.length, 5);
  assert.equal(work.length, 4);
  const per = name => {
    const b = built.buildings.indexOf(building(built, name));
    return built.zones.filter(z => z.bld === b);
  };
  assert.equal(per('A').length, 2, 'A is two zones');
  assert.deepEqual(
    ['A', 'B', 'C', 'D'].map(n => per(n).filter(z => z.work).length),
    [2, 1, 1, 0],
  );
  for (const n of ['A', 'B', 'C']) assert.ok(per(n).every(z => z.work), n);
  // each work zone holds its desks: A 8 + 8, B 8, C 8
  assert.deepEqual(work.map(z => z.desks.length).sort(), [8, 8, 8, 8]);
  assert.equal(work.filter(z => z.project).length, 3);
  // D is the pantry (legacy zoning: a zone with no desk, its floor not all wood-light), every cell of it
  const L = built.legacy,
    Z = L.zoning,
    [x0, y0, x1, y1] = BOX.D;
  assert.equal(per('D').length, 1);
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) assert.equal(Z.cellZone[(y - Z.y0) * Z.w + (x - Z.x0)], L.ZONES.length, `${x},${y}`);
});

// What the island holds of the limits (the fixture's header): the desks, the plant group, the lamp group and the
// kennels at their limits; the lawn's own fillers that count only against the total (rocks, benches, zone signs) at
// their max, so the total stops at 324 of 400; two partitions of eight (no other floor has room for a 3 x 2 box).
test('the limits where there is room: 32 desks, 120 plants, 20 lamps, 3 kennels; 324 items, 2 partitions', () => {
  const doc = town(),
    counted = LayoutRules.counts(doc),
    n = d => doc.items.filter(it => it.d === d).length;
  for (const k of ['desk', 'plant', 'lamp', 'kennel']) assert.equal(counted[k], Catalog.LIMITS[k], k);
  for (const d of ['rock', 'bench', 'sign.zone']) assert.equal(n(d), Catalog.maxOf(d), d);
  assert.equal(counted.total, 324);
  assert.equal(n('partition'), 2);
  for (const it of doc.items) assert.ok(n(it.d) <= Catalog.maxOf(it.d), it.d);
  assert.deepEqual(doc.critters, { dogs: 3, bears: 2, birds: true });
  assert.equal(doc.zones.length, 3);
});

test("A's 16 desks, B's 8 and C's 8 in their buildings; D holds the default's whole pantry and the toilet", () => {
  const doc = town(),
    built = LayoutBuild.build(doc, { own: true });
  const desks = doc.items.filter(it => it.d === 'desk');
  assert.deepEqual(
    ['A', 'B', 'C'].map(n => desks.filter(it => inBox([it.x, it.y], BOX[n])).length),
    [16, 8, 8],
  );
  // every pantry definition of the default, at least as many of each (a third cabinet holds the counter-tops' fifth
  // slot), all on D's floor (what hangs or stands on a counter too)
  const want = {};
  for (const it of LayoutDefault.make().items) if (it.d.startsWith('pantry.')) want[it.d] = (want[it.d] || 0) + 1;
  const have = {};
  for (const it of doc.items)
    if (it.d.startsWith('pantry.')) {
      have[it.d] = (have[it.d] || 0) + 1;
      assert.ok(inBox([it.x, it.y], BOX.D), `${it.id} outside D`);
    }
  assert.deepEqual(Object.keys(have).sort(), Object.keys(want).sort());
  for (const d of Object.keys(want)) assert.ok(have[d] >= want[d], `${d}: ${have[d]} of the default's ${want[d]}`);
  assert.equal(have['pantry.cabinet'], want['pantry.cabinet'] + 1);
  const wc = doc.items.find(it => it.d === 'block.restroom');
  assert.deepEqual([wc.x, wc.y], [22, 15]);
  assert.ok(built.byId.has(wc.id));
});

test('a stone path of tiles joins the four buildings', () => {
  const doc = town(),
    built = LayoutBuild.build(doc, { own: true }),
    tiles = new Set();
  for (const p of doc.paths) {
    assert.equal(p.k, 'tiles');
    for (let i = 0; i < p.n; i++) tiles.add(`${p.x + i},${p.y}`);
  }
  // one piece (4-connected)
  const [first] = tiles,
    seen = new Set([first]),
    queue = [first];
  while (queue.length) {
    const [x, y] = queue.pop().split(',').map(Number);
    for (const k of [`${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`])
      if (tiles.has(k) && !seen.has(k)) seen.add(k), queue.push(k);
  }
  assert.equal(seen.size, tiles.size, 'the path is one piece');
  // on the lawn, under no item, and beside each building's way in: A's and C's stairs, B's door, D's opening
  for (const k of tiles) {
    const [x, y] = k.split(',').map(Number);
    assert.ok(!built.grid.has(k, 16), `${k} on a floor`);
    for (const { it, def } of built.items)
      if (Number.isInteger(it.x) && !it.at && def.layer !== 'scenery')
        for (const [dx, dy] of Catalog.footprint(def, it.f).cells)
          assert.ok(it.x + dx !== x || it.y + dy !== y, `${it.id} on the path at ${k}`);
  }
  const near = ([x, y]) => [`${x},${y}`, `${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`].some(
    k => tiles.has(k),
  );
  const foot = s => (s.side === 'east' ? [s.x + 1, s.y] : [s.x, s.y + 1]);
  for (const s of built.shell.stairs) assert.ok(near(foot(s)), `the stairs ${s.id}`);
  const B = built.shell.doors.find(d => inBox(d.inner, BOX.B));
  assert.ok(near(B.outer), "B's door");
  assert.ok(near([BOX.D[0] - 1, 18]), "D's opening");
});

test('town-eval.js is current, and run as a plain script it shows town() and 32 simulated agents', async () => {
  const file = readFileSync(new URL('../tools/fixtures/town-eval.js', import.meta.url), 'utf8');
  assert.equal(file, evalSource(), 'run: node tools/fixtures/town-layout.js');
  const seen = {};
  const __office = { useLayout: d => (seen.doc = d), setState: s => (seen.state = s) };
  const ctx = vm.createContext({ window: { __office }, __office, setTimeout: f => f() });
  await vm.runInContext(file, ctx);
  assert.equal(JSON.stringify(seen.doc), JSON.stringify(town()));
  assert.equal(JSON.stringify(seen.state), JSON.stringify({ dataSource: 'sim', agentCount: 32 }));
  const bare = vm.createContext({ window: {}, setTimeout: f => f() });
  await assert.rejects(vm.runInContext(file, bare), /\?debug/);
});

// GĐ3 Task 9: nothing to reject or mend, the shell's rules too (web/layout-rules-shell.js); its 32 seats, every door
// and the restroom reached; what warns is the two doors on raised floors no flight meets (people appear at them).
test('the rules find nothing to reject or mend in it, and its 32 seats are reached', () => {
  const doc = town();
  for (const opts of OPTS) {
    const built = LayoutBuild.build(doc, opts),
      r = LayoutReach.of(built),
      out = LayoutRules.check(doc, built, { before: r });
    assert.deepEqual(
      out.filter(i => i.cls !== 'warn'),
      [],
      JSON.stringify(opts),
    );
    assert.equal(r.targets.filter(t => t.kind === 'seat').length, 32);
    assert.ok(
      r.targets.every(t => t.ok),
      JSON.stringify(r.targets.filter(t => !t.ok)),
    );
    if (opts.own)
      assert.deepEqual(
        out.filter(i => i.code.startsWith('door.')).map(i => [i.code, i.id]),
        [
          ['door.step', 'door.A'],
          ['door.step', 'door.C'],
        ],
      );
  }
});
