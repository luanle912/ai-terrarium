// The template store (web/preset-store.js; spec 2026-12-09-island-presets-foundation-design.md §1.2): the files of
// web/presets/ held once, read synchronously; classic, the island default, never waits for a file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWeb } from './web.mjs';
import { loadPresets, readPreset } from './load-presets.mjs';

for (const c of ['office', 'pantry', 'outdoor', 'scenery', 'build', 'event']) loadWeb('catalog-' + c);
const { PresetStore } = loadWeb('preset-store');
const { LayoutDefault } = loadWeb('layout-default');
const SIZES = ['xs', 's', 'm', 'l'];

test('the shipped templates load in index order; classic is the island default', () => {
  loadPresets();
  assert.equal(PresetStore.status(), 'ready');
  assert.deepEqual(PresetStore.list('island').map(p => p.id), readPreset('index').islands);
  for (const s of SIZES) assert.deepEqual(PresetStore.layout('classic', s), LayoutDefault.make({ size: s, events: [] }));
  for (const s of SIZES) assert.deepEqual(PresetStore.layout('techlab', s), readPreset('techlab').sizes[s]);
});

test('layout() hands out a fresh copy each time, and null for an id, a kind or a size it lacks', () => {
  loadPresets();
  const a = PresetStore.layout('cafe', 's');
  assert.notEqual(a, PresetStore.layout('cafe', 's'));
  a.items.length = 0;
  assert.ok(PresetStore.layout('cafe', 's').items.length > 0, 'the store keeps its own');
  assert.equal(PresetStore.layout('nope', 's'), null);
  PresetStore.use({ v: 1, islands: ['u-small'], kits: [] }, [{ ...readPreset('cafe'), id: 'u-small', sizes: { s: a } }]);
  assert.equal(PresetStore.layout('u-small', 'l'), null);
});

test('a broken or misnamed file is left out with its reason; the others load', () => {
  PresetStore.use({ v: 1, islands: ['classic', 'broken', 'cafe', 'other'], kits: [] }, [
    readPreset('classic'),
    { v: 1, kind: 'tower' },
    readPreset('cafe'),
    readPreset('techlab'),
  ]);
  assert.deepEqual(PresetStore.list('island').map(p => p.id), ['classic', 'cafe']);
  assert.match(PresetStore.errors().join('\n'), /^broken: kind/m);
  assert.match(PresetStore.errors().join('\n'), /^other: id is techlab/m);
});

test('classic is there before anything loads, and stays first when an index leaves it out', () => {
  PresetStore.reset();
  assert.equal(PresetStore.status(), 'idle');
  assert.deepEqual(PresetStore.list('island').map(p => p.id), ['classic']);
  assert.ok(PresetStore.layout('classic', 'm'));
  PresetStore.use({ v: 1, islands: ['cafe'], kits: [] }, [readPreset('cafe')]);
  assert.deepEqual(PresetStore.list('island').map(p => p.id), ['classic', 'cafe']);
});

test('load() asks for the index, then each file, once; a failed index: failed, classic still works', async () => {
  PresetStore.reset();
  const asked = [];
  const fetchJson = async n => {
    asked.push(n);
    return readPreset(n.replace(/\.json$/, ''));
  };
  const p1 = PresetStore.load({ fetchJson });
  assert.equal(PresetStore.status(), 'loading');
  assert.equal(PresetStore.load({ fetchJson }), p1, 'one load');
  await p1;
  const index = readPreset('index');
  assert.deepEqual(asked, ['index.json', ...[...index.islands, ...index.kits].map(n => n + '.json')]);
  assert.equal(PresetStore.status(), 'ready');
  PresetStore.reset();
  await PresetStore.load({ fetchJson: async () => Promise.reject(new Error('offline')) });
  assert.equal(PresetStore.status(), 'failed');
  assert.ok(PresetStore.layout('classic', 'm'), 'classic never needs the files');
});

test('one file that fails to fetch is left out; the rest load', async () => {
  PresetStore.reset();
  await PresetStore.load({
    fetchJson: async n => (n === 'techlab.json' ? Promise.reject(new Error('404')) : readPreset(n.replace(/\.json$/, ''))),
  });
  assert.equal(PresetStore.status(), 'ready');
  assert.equal(PresetStore.get('techlab'), null);
  assert.ok(PresetStore.get('cafe'));
  assert.match(PresetStore.errors().join('\n'), /^techlab: not loaded/m);
  loadPresets();
});

test('a failed index is tried again at the next load; a loaded one is not fetched again', async () => {
  PresetStore.reset();
  await PresetStore.load({ fetchJson: async () => Promise.reject(new Error('offline')) });
  assert.equal(PresetStore.status(), 'failed');
  let asked = 0;
  const fetchJson = async n => (asked++, readPreset(n.replace(/\.json$/, '')));
  await PresetStore.load({ fetchJson });
  assert.equal(PresetStore.status(), 'ready');
  const n = asked;
  await PresetStore.load({ fetchJson });
  assert.equal(asked, n, 'loaded once');
  loadPresets();
});
