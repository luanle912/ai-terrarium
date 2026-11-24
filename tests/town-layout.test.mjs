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
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { steady, timed } from './timing.mjs';
import { town, evalSource, BOX, BOXES } from '../tools/fixtures/town-layout.js';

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
// (on the medium island only: a small or large default gets none of them, GĐ4b D9)
const left = (opts, size = 'm') =>
  !opts.own && opts.events && size === 'm'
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
// the sha-256 of JSON.stringify(town()) at a134bbc (GĐ3's head)
const GD3_TOWN = '5a612bfed8d9f12dc2c35dd1818b73d4f4fa2e1c9ca762da2f4cedca819ebbc5';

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

// ---- GĐ4a Task 4: town(size), at each size's limits (docs/plans/2026-11-23-island-builder-gd4a-plan.md) ----

// town() is GĐ3's to the byte: the sha-256 of its JSON at a134bbc (the GĐ3 head), and town('m') is town()
test("town() is GĐ3's town, byte for byte; town('m') is town()", () => {
  const json = JSON.stringify(town());
  assert.equal(createHash('sha256').update(json).digest('hex'), GD3_TOWN);
  assert.equal(json.length, 20723);
  assert.deepEqual(town('m'), town());
  assert.throws(() => town('xl'), /no island size xl/);
});

// the size, the bytes (the large one may take 60 KB: 38 desks, 144 plants and five buildings; it holds about 25),
// what the limits count, and the most that fits where a cap is not reached (the fixture's header). GĐ4a Task 12: the
// small and large islands a fifth smaller, their caps a fifth lower (Task 4's towns: s desk 20, plant 80, lamp 12,
// bench 8, total 202, rocks 17; l 48, 180, 30, 18, 452, 90). GĐ4b Task 3: the small mountain's shadow on the land
// (10..12, -10) is no lawn for anything (fit.shadow): s total 161 -> 159, zone signs 8 -> 6
const SIZES = {
  s: { bytes: 40, desk: 16, plant: 64, lamp: 10, bench: 6, total: 159, rock: 0, sign: 6, buildings: 1 + 1 },
  l: { bytes: 60, desk: 38, plant: 144, lamp: 24, bench: 14, total: 384, rock: 72, sign: 8, buildings: 5 },
};
for (const [z, want] of Object.entries(SIZES)) {
  test(`town('${z}') passes the schema, is the same every time and under ${want.bytes} KB`, () => {
    const doc = town(z),
      r = LayoutSchema.clean(doc);
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    assert.equal(doc.size, z);
    const a = JSON.stringify(doc);
    assert.equal(a, JSON.stringify(town(z)));
    assert.ok(a.length < want.bytes * 1024, `${a.length} bytes`);
  });

  const caps = `desk ${want.desk}, plant ${want.plant}, lamp ${want.lamp}, bench ${want.bench}`;
  test(`town('${z}') at its limits: ${caps}; the total ${want.total}`, () => {
    const doc = town(z),
      counted = LayoutRules.counts(doc),
      L = Catalog.limitsOf(z),
      n = d => doc.items.filter(it => it.d === d).length;
    assert.deepEqual(
      [counted.desk, counted.plant, counted.lamp, n('bench')],
      [want.desk, want.plant, want.lamp, want.bench],
    );
    for (const k of ['desk', 'plant', 'lamp', 'kennel']) assert.equal(counted[k], L[k], k);
    assert.equal(n('bench'), Catalog.maxOf('bench', z));
    // the total: not reached, the most that fits (the header): on the small island the lawn's free cells run out
    // (rocks 0 of 30); on the large one what counts only against the total is at its max (rocks 72, signs 8)
    assert.equal(counted.total, want.total);
    assert.ok(counted.total < L.total);
    assert.deepEqual([n('rock'), n('sign.zone')], [want.rock, want.sign]);
    if (z === 'l') assert.equal(n('rock'), Catalog.maxOf('rock', z));
    for (const it of doc.items) assert.ok(n(it.d) <= Catalog.maxOf(it.d, z), it.d);
    assert.deepEqual(doc.critters, { dogs: 3, bears: 2, birds: true });
  });

  test(`town('${z}'): built whole, nothing to reject or mend, its ${want.desk} seats reached`, () => {
    const doc = town(z);
    for (const opts of OPTS) {
      const built = LayoutBuild.build(doc, opts),
        r = LayoutReach.of(built),
        out = LayoutRules.check(doc, built, { before: r });
      assert.deepEqual(
        built.issues.map(i => [i.code, i.id]),
        left(opts, z),
        JSON.stringify(opts),
      );
      assert.deepEqual(built.draw.issues, [], JSON.stringify(opts));
      assert.deepEqual(built.zoneIssues, [], JSON.stringify(opts));
      assert.deepEqual(
        out.filter(i => i.cls !== 'warn'),
        [],
        JSON.stringify(opts),
      );
      // what warns: the raised buildings' doors no flight meets (A and C on the large island, as on the medium one),
      // the event's pieces left out; no piece unreached
      assert.deepEqual(
        out.filter(i => i.code === 'warn.unreached'),
        [],
        JSON.stringify(opts),
      );
      assert.equal(r.targets.filter(t => t.kind === 'seat').length, want.desk);
      assert.ok(
        r.targets.every(t => t.ok),
        JSON.stringify(r.targets.filter(t => !t.ok)),
      );
      assert.equal(built.buildings.length, want.buildings);
    }
  });

  test(`town('${z}'): a stone path of tiles in one piece joins every building's way in`, () => {
    const doc = town(z),
      built = LayoutBuild.build(doc, { own: true }),
      tiles = new Set();
    for (const p of doc.paths) for (let i = 0; i < p.n; i++) tiles.add(`${p.x + i},${p.y}`);
    const [first] = tiles,
      seen = new Set([first]),
      queue = [first];
    while (queue.length) {
      const [x, y] = queue.pop().split(',').map(Number);
      for (const k of [`${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`])
        if (tiles.has(k) && !seen.has(k)) seen.add(k), queue.push(k);
    }
    assert.equal(seen.size, tiles.size, 'the path is one piece');
    for (const k of tiles) assert.ok(!built.grid.has(k, 16), `${k} on a floor`);
    const near = ([x, y]) =>
      [`${x},${y}`, `${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`].some(k => tiles.has(k));
    const foot = s => (s.side === 'east' ? [s.x + 1, s.y] : [s.x, s.y + 1]);
    for (const s of built.shell.stairs) assert.ok(near(foot(s)), `the stairs ${s.id}`);
    // every door of a flat building (a raised one's is reached by its stairs: A's and C's on the large island)
    const flat = built.buildings.filter(b => b.lv === 0).map(b => b.box);
    for (const d of built.shell.doors)
      if (flat.some(box => inBox(d.inner, box))) assert.ok(near(d.outer), `door ${d.id}`);
    assert.ok(near([BOXES[z].D[0] - 1, BOXES[z].D[1] + 3]), "the pantry's opening");
  });
}

test("town('l'): the medium town's four buildings, and E: west, flat, 6 desks, wooden walls, a door", () => {
  const doc = town('l'),
    built = LayoutBuild.build(doc, { own: true }),
    B = BOXES.l;
  for (const [name, lv] of [
    ['A', 1],
    ['B', 0],
    ['C', 1],
    ['D', 0],
    ['E', 0],
  ]) {
    const b = built.buildings.find(q => q.box.join() === B[name].join());
    assert.ok(b, name);
    assert.equal(b.lv, lv, name);
  }
  for (const n of ['A', 'B', 'C', 'D']) assert.deepEqual(B[n], BOX[n], `${n} not moved`);
  const desks = doc.items.filter(it => it.d === 'desk');
  assert.deepEqual(
    ['A', 'B', 'C', 'E'].map(n => desks.filter(it => inBox([it.x, it.y], B[n])).length),
    [16, 8, 8, 6],
  );
  // E west of A, B and D, north of C; its walls wood, one door (on its south wall, the path at its outer cell)
  assert.ok(['A', 'B', 'D'].every(n => B.E[2] <= B[n][0]));
  assert.ok(B.E[3] <= B.C[1]);
  const inE = w => {
    const [x, y] = w.e.split(',').map(Number);
    return x >= B.E[0] && x <= B.E[2] && y >= B.E[1] && y <= B.E[3];
  };
  const walls = doc.walls.filter(inE);
  assert.ok(walls.length && walls.every(w => w.k === 'wall' && w.st === 'wood'));
  const doors = built.shell.doors.filter(d => inBox(d.inner, B.E));
  assert.equal(doors.length, 1);
  // one work zone of 6 desks in E
  const e = built.buildings.findIndex(q => q.box.join() === B.E.join());
  assert.deepEqual(
    built.zones.filter(z => z.bld === e).map(z => [z.work, z.desks.length]),
    [[true, 6]],
  );
  // the medium town's walls, floors and paths are all there
  const m = town();
  for (const k of ['walls', 'paths'])
    for (const w of m[k])
      assert.ok(
        doc[k].some(v => JSON.stringify(v) === JSON.stringify(w)),
        k,
      );
});

test("town('s'): A' raised, 12 desks, stairs; D' the pantry, the toilet east; 4 desks on the lawn", () => {
  const doc = town('s'),
    built = LayoutBuild.build(doc, { own: true }),
    B = BOXES.s;
  const bld = n => built.buildings.find(q => q.box.join() === B[n].join());
  assert.equal(bld('A').lv, 1);
  assert.equal(bld('D').lv, 0);
  const desks = doc.items.filter(it => it.d === 'desk');
  assert.equal(desks.filter(it => inBox([it.x, it.y], B.A)).length, 12);
  const lawn = desks.filter(it => !built.grid.has(`${it.x},${it.y}`, 16));
  assert.equal(lawn.length, 4, 'the outdoor office');
  assert.equal(built.shell.stairs.length, 1);
  const wc = doc.items.find(it => it.d === 'block.restroom');
  assert.deepEqual([wc.x, wc.y], [B.D[2], B.D[1]], "against D''s east edge");
  for (const it of doc.items)
    if (it.d.startsWith('pantry.')) assert.ok(inBox([it.x, it.y], B.D), `${it.id} outside D'`);
  const have = new Set(doc.items.filter(it => it.d.startsWith('pantry.')).map(it => it.d)),
    want = new Set(
      LayoutDefault.make()
        .items.filter(it => it.d.startsWith('pantry.'))
        .map(it => it.d),
    );
  assert.deepEqual([...have].sort(), [...want].sort(), "the default's whole pantry");
});

test('the size evals are current; run, they show their town and its agents (48 on the large island)', async () => {
  for (const [file, size, agents, cam] of [
    ['town-s', 's', 32, null],
    ['town-l', 'l', 48, null],
    ['town-l-fit', 'l', 48, { z: 1, tx: 0, ty: 0 }],
  ]) {
    const src = readFileSync(new URL(`../tools/fixtures/${file}-eval.js`, import.meta.url), 'utf8');
    assert.equal(src, evalSource(file), 'run: node tools/fixtures/town-layout.js');
    const seen = {};
    const __office = {
      useLayout: d => (seen.doc = d),
      setState: s => (seen.state = s),
      setCam: c => (seen.cam = c),
    };
    const ctx = vm.createContext({ window: { __office }, __office, setTimeout: f => f() });
    assert.equal(await vm.runInContext(src, ctx), `${file} layout shown, ${agents} agents`);
    assert.equal(JSON.stringify(seen.doc), JSON.stringify(town(size)));
    assert.equal(JSON.stringify(seen.state), JSON.stringify({ dataSource: 'sim', agentCount: agents }));
    assert.equal(JSON.stringify(seen.cam), JSON.stringify(cam ?? undefined), `${file}: the camera`);
  }
});

// Timings (the plan's gates, GĐ4a Q5, Q11): a build of town(size) cold, as the page meets it (after its boot: the
// default built; the controller's ruling on the Task 2 review), the size's land not made yet, as the user's own: the
// lowest of up to ten processes (tests/layout-sizes.test.mjs); with prev (the editor's: one rock moved and back, each
// build over the one before) at most 20 ms; check at most 2 ms (medians of nine, tests/timing.mjs). The cold limit
// grows with the land (the controller's ruling on Task 4): 70 ms on the small and the medium island, 110 on the large
// one (70 x its area over the medium one's, about 1.59).
const COLD_LIMIT = { s: 70, m: 70, l: 110 };
const COLD = `
const doc = JSON.parse(process.argv[1])
const { LayoutDefault } = require(process.argv[2] + 'layout-default.js')
const { LayoutBuild } = require(process.argv[2] + 'layout-build.js')
LayoutBuild.build(LayoutDefault.make())
const t0 = performance.now()
LayoutBuild.build(doc, { own: true })
process.stdout.write(String(performance.now() - t0))
`;
// one rock moved by a cell: the editor's command, built over the build before
const withPrev = doc => {
  const rock = doc.items.findIndex(it => it.d === 'rock'),
    moved = { ...doc, items: doc.items.map((it, i) => (i === rock ? { ...it, x: it.x + 1 } : it)) };
  let B = LayoutBuild.build(doc, { own: true }),
    flip = 0;
  return steady(() => {
    const t0 = performance.now();
    B = LayoutBuild.build(flip++ % 2 ? doc : moved, { own: true, prev: B });
    return performance.now() - t0;
  }, 20);
};

// check: at most 2 ms on every size (a test of its own, so the build gates' result never hides it)
for (const z of ['s', 'm', 'l'])
  test(`check() on town('${z}') takes at most 2 ms (median of nine)`, t => {
    const doc = town(z),
      built = LayoutBuild.build(doc, { own: true }),
      before = LayoutReach.of(built);
    const c = steady(
      timed(() => LayoutRules.check(doc, { ...built }, { before })),
      2,
    );
    t.diagnostic('check: ' + c.said);
    assert.ok(c.ok, 'check: ' + c.said);
  });

test("town('s') builds in at most 20 ms with prev (median of nine)", t => {
  const p = withPrev(town('s'));
  t.diagnostic('with prev: ' + p.said);
  assert.ok(p.ok, 'with prev: ' + p.said);
});

// The cold build of each size (GĐ4a Task 7 made the large island's a gate again, and added the small and the medium)
const cold = (doc, limit) => {
  const web = new URL('../web/', import.meta.url).pathname,
    ms = [];
  while (ms.length < 10 && !(Math.min(...ms) <= limit))
    ms.push(Number(execFileSync(process.execPath, ['-e', COLD, JSON.stringify(doc), web])));
  return { ok: Math.min(...ms) <= limit, said: `cold: ${ms.map(v => v.toFixed(1)).join(', ')} ms` };
};
for (const z of ['s', 'm', 'l'])
  test(`town('${z}') builds cold in at most ${COLD_LIMIT[z]} ms (the lowest of up to ten processes)`, t => {
    const c = cold(town(z), COLD_LIMIT[z]);
    t.diagnostic(c.said);
    assert.ok(c.ok, c.said);
  });

test("town('l') builds in at most 20 ms with prev (median of nine)", t => {
  const p = withPrev(town('l'));
  t.diagnostic('with prev: ' + p.said);
  assert.ok(p.ok, 'with prev: ' + p.said);
});
