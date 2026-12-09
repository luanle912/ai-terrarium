// The template file check (web/preset-schema.js; spec 2026-12-09-island-presets-foundation-design.md §1.1, contract
// v0.1 §1): what a shipped or saved template or kit must be.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWeb } from './web.mjs';

for (const c of ['office', 'pantry', 'outdoor', 'scenery', 'build', 'event']) loadWeb('catalog-' + c);
const { PresetSchema } = loadWeb('preset-schema');
const { LayoutDefault } = loadWeb('layout-default');

const small = () => LayoutDefault.make({ size: 's', events: [] });
const island = (o = {}) => ({ v: 1, kind: 'island', id: 'u-mine', name: 'Mine', sizes: { s: small() }, ...o });
const kit = (o = {}) => ({
  v: 1,
  kind: 'kit',
  id: 'u-kit',
  name: 'Kit',
  box: [3, 2],
  items: [{ id: 'a', d: 'desk', x: 0, y: 0 }],
  ...o,
});
const bad = (p, re, opt) => {
  const r = PresetSchema.check(p, opt);
  assert.equal(r.ok, false, JSON.stringify(p).slice(0, 80));
  assert.match(r.errors.join('\n'), re);
};

test('a good island and a good kit pass and come back as copies', () => {
  for (const p of [island(), kit()]) {
    const r = PresetSchema.check(p);
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    assert.notEqual(r.preset, p);
  }
});

test('v, kind and id are checked', () => {
  bad(island({ v: 2 }), /^v: /m);
  bad(island({ kind: 'tower' }), /^kind: /m);
  for (const id of ['', 'A', 'a.b', '../x', 'u-' + 'x'.repeat(39), 7]) bad(island({ id }), /^id: /m);
});

test('a saved template id starts with u-; only a shipped one may point at the island default', () => {
  bad(island({ id: 'mine' }), /^id: .*u-/m);
  bad(island({ id: 'u-x', sizes: 'default' }), /^sizes: /m);
  assert.equal(PresetSchema.check(island({ id: 'classic', sizes: 'default' }), { builtin: true }).ok, true);
  assert.equal(PresetSchema.check(island({ id: 'techlab' }), { builtin: true }).ok, true);
});

test('each size holds a clean layout of that size', () => {
  bad(island({ sizes: {} }), /^sizes: /m);
  bad(island({ sizes: [] }), /^sizes: /m);
  bad(island({ sizes: { xl: small() } }), /^sizes\.xl: /m);
  bad(island({ sizes: { m: small() } }), /^sizes\.m: size/m);
  const broken = { ...small(), items: [{ id: 'a', d: 'desk', x: 'one', y: 0 }] };
  bad(island({ sizes: { s: broken } }), /^sizes\.s\.items\[0\]\.x/m);
});

test('a kit keeps every cell inside its box and its ids unique', () => {
  bad(kit({ box: [0, 2] }), /^box: /m);
  bad(kit({ box: [25, 2] }), /^box: /m);
  bad(kit({ box: 'big' }), /^box: /m);
  bad(kit({ items: [{ id: 'a', d: 'desk', x: 3, y: 0 }] }), /^items\[0\]: outside/m);
  bad(kit({ items: [{ id: 'a', d: 'desk', x: -1, y: 0 }] }), /^items\[0\]: outside/m);
  bad(kit({ items: [{ id: 'a', d: 'desk', x: 0, y: 0 }, { id: 'a', d: 'pot', x: 2, y: 0 }] }), /^items\[1\]\.id/m);
  bad(kit({ items: 'none' }), /^items: /m);
  bad(kit({ items: [] }), /^items: /m);
});

test('a kit carries pieces only (contract v0.2): no floor, wall, path or cover, nothing hung on a wall', () => {
  for (const list of ['floors', 'walls', 'paths', 'cover'])
    bad(kit({ [list]: [{ y: 0, x: 0, n: 1, st: 'tile', lv: 0 }] }), /^kit: pieces only/m);
  assert.equal(PresetSchema.check(kit({ floors: [], walls: [] })).ok, true, 'empty lists are no lists');
  bad(kit({ items: [{ id: 'a', d: 'clock', at: '0,0,n', u: 0.5 }] }), /^items\[0\]: hung/m);
});

test('a kit piece on a host names a piece of the kit', () => {
  const desk = { id: 'a', d: 'desk', x: 0, y: 0 };
  assert.equal(PresetSchema.check(kit({ items: [desk, { id: 'b', d: 'lamp.desk', on: ['a'], slot: 0 }] })).ok, true);
  bad(kit({ items: [desk, { id: 'b', d: 'lamp.desk', on: ['zz'], slot: 0 }] }), /^items\[1\]\.on/m);
});

test('name and tags', () => {
  bad(island({ name: '' }), /^name: /m);
  bad(island({ name: 'x'.repeat(61) }), /^name: /m);
  bad(island({ tags: ['ok', 'Not Ok'] }), /^tags\[1\]: /m);
  bad(island({ tags: Array(9).fill('a') }), /^tags: /m);
  assert.equal(PresetSchema.check(island({ tags: ['work', 'cafe-2'] })).ok, true);
});

test('not an object, unknown keys kept, at most 20 errors', () => {
  for (const p of [null, [], 'x', 3]) bad(p, /JSON object/);
  const r = PresetSchema.check(island({ extra: { a: 1 } }));
  assert.deepEqual(r.preset.extra, { a: 1 });
  const items = Array.from({ length: 40 }, (_, i) => ({ id: 'i' + i, d: 'desk', x: 99, y: 0 }));
  assert.ok(PresetSchema.check(kit({ items })).errors.length <= 20);
});

test('bytesOf counts UTF-8 bytes; MAX_BYTES is 64 KiB', () => {
  assert.equal(PresetSchema.bytesOf('ầ'), 3);
  assert.equal(PresetSchema.MAX_BYTES, 65536);
});
