// The heavy layout (tools/fixtures/heavy-layout.js): the island at every limit, for the performance gates. It must be
// a document the game accepts, as large as the catalogue allows, the same every time, small enough to inline in an
// --eval, and one the build takes whole, with nothing refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { loadWeb } from './web.mjs';
import { heavy, evalSource } from '../tools/fixtures/heavy-layout.js';

const { LayoutSchema } = loadWeb('layout-schema');
const { LayoutBuild } = loadWeb('layout-build');
const { Catalog } = loadWeb('catalog');

const byLimit = doc => {
  const n = {};
  for (const it of doc.items) n[Catalog.get(it.d).limit] = (n[Catalog.get(it.d).limit] || 0) + 1;
  return n;
};

test('the heavy layout passes the schema', () => {
  const r = LayoutSchema.clean(heavy());
  assert.equal(r.ok, true, JSON.stringify(r.errors));
});

test('it holds exactly the limits: 400 items, 32 desks, 120 plants, 20 lamps, 3 kennels', () => {
  const doc = heavy(),
    n = byLimit(doc);
  assert.equal(doc.items.length, Catalog.LIMITS.total);
  for (const k of ['desk', 'plant', 'lamp', 'kennel']) assert.equal(n[k], Catalog.LIMITS[k], k);
  for (const k of Object.keys(n)) if (k !== 'total') assert.ok(n[k] <= Catalog.LIMITS[k], k);
  assert.deepEqual(doc.critters, { dogs: 3, bears: 2, birds: true });
  assert.equal(doc.size, 'm');
});

test('all the default pantry stays, and 16 desks stand on the grass', () => {
  const doc = heavy(),
    base = doc.items.filter(it => it.id.startsWith('pantry.') || it.d === 'pot' || it.d === 'pantry.potplant');
  assert.ok(base.length >= 30, `the pantry has ${base.length} items`);
  assert.ok(doc.items.some(it => it.d === 'pantry.potplant'));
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
  assert.deepEqual(LayoutBuild.build(heavy()).issues, []);
  assert.deepEqual(LayoutBuild.build(heavy(), { events: ['christmas'] }).issues, []);
});

test('every added item stands on its own free cell', () => {
  const doc = heavy(),
    seen = new Set();
  for (const it of doc.items) {
    if (it.x === undefined) continue;
    for (const [dx, dy] of Catalog.footprint(Catalog.get(it.d), it.f).cells) {
      const k = `${it.x + dx},${it.y + dy}`;
      if (['rock', 'lamp', 'tree', 'bush', 'mushroom', 'desk'].includes(it.d))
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
