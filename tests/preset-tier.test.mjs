// The three tiers of a template (web/preset-tier.js; spec 2026-12-09-island-presets-foundation-design.md §2, D10):
// land (the island bare: scenery and greenery), shell (the building empty: floors, walls, doors, stairs, the outdoor
// blocks, and the whole garden), full (the template as it is).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWeb } from './web.mjs';
import { loadPresets } from './load-presets.mjs';

for (const c of ['office', 'pantry', 'outdoor', 'scenery', 'build', 'event']) loadWeb('catalog-' + c);
const { Catalog } = loadWeb('catalog');
const { PresetTier } = loadWeb('preset-tier');
const { LayoutPresets } = loadWeb('layout-presets');
const { LayoutSeed } = loadWeb('layout-seed');
const { LayoutSchema } = loadWeb('layout-schema');
const { LayoutBuild } = loadWeb('layout-build');
const { LayoutRules } = loadWeb('layout-rules');
loadPresets();
const SIZES = ['xs', 's', 'm', 'l'];
const def = it => Catalog.get(it.d);
const ids = doc => doc.items.map(it => it.d);

test('every template × size × tier is a clean layout with no hard error and nobody unreached (TC6)', () => {
  const bad = [];
  for (const preset of LayoutPresets.LIST())
    for (const sz of SIZES)
      for (const tier of PresetTier.TIERS) {
        const doc = PresetTier.of(LayoutPresets.make(sz, preset), tier);
        const at = `${preset}/${sz}/${tier}`;
        const cl = LayoutSchema.clean(doc);
        if (!cl.ok) bad.push(`${at} schema: ${cl.errors[0]}`);
        const issues = LayoutRules.check(doc, LayoutBuild.build(doc));
        // the one known gap: a medium island with no restroom waits for one (as Clear all does on main); the
        // restroom hangs on a building, which land has none of
        const known = q => tier === 'land' && sz === 'm' && q.code === 'build.failed' && /block\.restroom/.test(q.args.why);
        for (const q of issues)
          if ((q.cls !== 'warn' || q.code === 'warn.unreached') && !known(q))
            bad.push(`${at} ${q.cls} ${q.code} ${(q.args && (q.args.code || q.args.why)) || q.id || ''}`);
      }
  assert.deepEqual(bad, []);
});

test('full is the template itself, and no tier touches what it is given', () => {
  const doc = LayoutPresets.make('m', 'techlab');
  const copy = structuredClone(doc);
  assert.deepEqual(PresetTier.of(doc, 'full'), doc);
  assert.notEqual(PresetTier.of(doc, 'full'), doc);
  PresetTier.of(doc, 'shell');
  PresetTier.of(doc, 'land');
  assert.deepEqual(doc, copy);
});

test('shell: the building stays empty — floors, walls, the exit, stairs and the blocks; no desk, no pantry (TC4)', () => {
  const full = LayoutPresets.make('l', 'techlab');
  const doc = PresetTier.of(full, 'shell');
  assert.deepEqual(doc.floors, full.floors);
  assert.deepEqual(doc.walls, full.walls);
  assert.ok(ids(doc).includes('door.exit'), 'the way out');
  assert.ok(ids(doc).includes('stairs'));
  assert.ok(ids(doc).some(d => d.startsWith('block.')), 'restroom, smoking corner or kennel');
  assert.equal(doc.items.filter(it => /desk/.test(it.d)).length, 0);
  assert.equal(doc.items.filter(it => def(it) && def(it).group === 'pantry').length, 0);
  assert.equal(doc.items.filter(it => def(it) && def(it).layer === 'flat' && def(it).ground === 'floor').length, 0, 'no rug');
});

test('shell keeps the garden (D10): every piece on grass of the template stays', () => {
  for (const preset of LayoutPresets.LIST()) {
    const full = LayoutPresets.make('m', preset);
    const kept = new Set(ids(PresetTier.of(full, 'shell')));
    for (const it of full.items) if (def(it) && def(it).ground === 'grass') assert.ok(kept.has(it.d), `${preset}: ${it.d}`);
  }
});

test('land: only the island — no floor, wall or path; scenery and greenery stay (TC5)', () => {
  const full = LayoutPresets.make('xs', 'cafe');
  const doc = PresetTier.of(full, 'land');
  assert.deepEqual([doc.floors.length, doc.walls.length, doc.paths.length], [0, 0, 0]);
  assert.ok(ids(doc).some(d => d.startsWith('scenery.')));
  assert.ok(ids(doc).some(d => d === 'tree' || d === 'bush'));
  const allowed = it => def(it).group === 'scenery' || PresetTier.GREENERY.includes(it.d) || PresetTier.AMENITIES.includes(it.d);
  for (const it of doc.items) assert.ok(allowed(it) || it.d === 'blocker', it.d);
  assert.equal(doc.items.filter(it => /desk|door|stairs|kennel/.test(it.d)).length, 0);
  assert.deepEqual(doc.cover, full.cover);
});

test('a medium land waits for a restroom before Done, as Clear all on main does; other sizes do not', () => {
  for (const sz of SIZES) {
    const doc = PresetTier.of(LayoutPresets.make(sz, 'cafe'), 'land');
    const pending = LayoutRules.check(doc, LayoutBuild.build(doc)).filter(q => q.cls === 'pending');
    assert.equal(pending.length > 0, sz === 'm', sz);
  }
});

test('the greenery list names real pieces only', () => {
  for (const d of [...PresetTier.GREENERY, ...PresetTier.AMENITIES]) assert.ok(Catalog.get(d), d);
});

test('a piece on a dropped host goes with it; an unknown tier is full', () => {
  const doc = LayoutPresets.make('m', 'classic');
  const shell = PresetTier.of(doc, 'shell');
  const kept = new Set(shell.items.map(it => it.id));
  for (const it of shell.items) for (const h of it.on || []) assert.ok(kept.has(h), `${it.id} on ${h}`);
  // a garden piece set on an indoor host (a hand-edited or saved file may say so) goes with its host
  const desk = doc.items.find(it => it.d === 'desk');
  const odd = { ...doc, items: [...doc.items, { id: 'odd', d: 'flower-bed', on: [desk.id] }] };
  assert.equal(PresetTier.of(odd, 'shell').items.some(it => it.id === 'odd'), false);
  assert.deepEqual(PresetTier.of(doc, 'tower'), doc);
});

test('LayoutSeed.dflt takes a tier: the template seeded, then cut to the tier', () => {
  assert.deepEqual(LayoutSeed.dflt([], 'm', 'techlab', 'shell'), PresetTier.of(LayoutSeed.dflt([], 'm', 'techlab'), 'shell'));
  assert.deepEqual(LayoutSeed.dflt([], 's', 'cafe', 'full'), LayoutSeed.dflt([], 's', 'cafe'));
  assert.deepEqual(LayoutSeed.dflt([], 's', 'cafe', 'nope'), LayoutSeed.dflt([], 's', 'cafe'));
});
