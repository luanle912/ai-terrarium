// Automated verification for all 12 architectural island presets (3 themes x 4 sizes: xs, s, m, l).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWeb } from './web.mjs';
import { loadI18n } from './load-i18n.mjs';
import { loadPresets } from './load-presets.mjs';

loadI18n('vi');
const { Catalog } = loadWeb('catalog');
loadWeb('catalog-office');
loadWeb('catalog-pantry');
loadWeb('catalog-outdoor');
loadWeb('catalog-scenery');
loadWeb('catalog-build');
loadWeb('catalog-event');
const { LayoutPresets } = loadWeb('layout-presets');
const { PresetStore } = loadWeb('preset-store');
const { LayoutSeed } = loadWeb('layout-seed');
const { LayoutSchema } = loadWeb('layout-schema');
const { LayoutBuild } = loadWeb('layout-build');
const { LayoutRules } = loadWeb('layout-rules');
const { EditState } = loadWeb('edit-state');

const SIZES = ['xs', 's', 'm', 'l'];
loadPresets();

test('all 12 presets (xs/s/m/l x classic/techlab/cafe) pass LayoutSchema.clean & LayoutRules.check with 0 errors', () => {
  for (const sz of SIZES) {
    const lim = Catalog.limitsOf(sz);
    for (const preset of LayoutPresets.LIST()) {
      const doc = LayoutPresets.make(sz, preset);
      assert.equal(doc.size, sz, `${sz}/${preset} size mismatch`);
      const cl = LayoutSchema.clean(doc);
      assert.equal(cl.errors?.length || 0, 0, `${sz}/${preset} schema errors: ${JSON.stringify(cl.errors)}`);
      const built = LayoutBuild.build(doc);
      const issues = LayoutRules.check(doc, built);
      const hard = issues.filter(e => e.cls !== 'warn');
      const unreached = issues.filter(e => e.code === 'warn.unreached');
      assert.equal(hard.length, 0, `${sz}/${preset} hard errors: ${JSON.stringify(hard)}`);
      assert.equal(unreached.length, 0, `${sz}/${preset} unreached: ${JSON.stringify(unreached)}`);
      const counts = LayoutRules.counts(doc);
      assert.ok(counts.total <= lim.total, `${sz}/${preset} total ${counts.total} > ${lim.total}`);
      assert.ok(counts.desk <= lim.desk, `${sz}/${preset} desk ${counts.desk} > ${lim.desk}`);
      assert.ok(counts.desk >= 4, `${sz}/${preset} should have at least 4 desks`);
    }
  }
});

test('LayoutSeed.dflt supports all 4 sizes and all 3 presets and returns independent copies', () => {
  for (const sz of SIZES) {
    for (const preset of LayoutPresets.LIST()) {
      const a = LayoutSeed.dflt([], sz, preset);
      const b = LayoutSeed.dflt([], sz, preset);
      assert.equal(a.size, sz);
      assert.notEqual(a, b);
      assert.equal(a.items.length, b.items.length);
    }
  }
});

test('EditState switches to a preset via confirmYes and restores cleanly on undo', () => {
  const base = LayoutSeed.dflt([], 's', 'classic');
  const rebuild = doc => {
    const built = LayoutBuild.build(doc);
    return { built, issues: LayoutRules.check(doc, built) };
  };
  let s = EditState.init({ base, baseRev: 1, draft: null, events: [], rebuild });
  const beforeLen = s.draft.items.length;
  s = EditState.reduce(s, { type: 'reset', how: 'preset', preset: 'cafe' });
  assert.equal(s.confirm, 'preset');
  assert.equal(s.confirmPreset, 'cafe');
  s = EditState.reduce(s, { type: 'confirmYes' });
  assert.equal(s.confirm, null);
  assert.equal(s.draft.size, 's');
  assert.ok(s.draft.items.some(it => it.d === 'pastry-case'), 'cafe preset should include pastry-case');
  s = EditState.reduce(s, { type: 'undo' });
  assert.equal(s.draft.items.length, beforeLen);
});

// The season's snowmen and reindeer join a template as its own (LayoutSeed.seed): one on a piece or in a mountain's
// shadow is left out, so no template opens with a hard error in winter or at Christmas (07/12/2026: the Small
// default's snowman on a piece, the Tiny one's behind the mountain, the cafe's on the ice-cream cart).
test('every template in winter and at Christmas: the seeded snowmen and reindeer leave no hard error', () => {
  for (const events of [['winter'], ['christmas'], ['christmas', 'winter']]) {
    for (const sz of SIZES) {
      for (const preset of LayoutPresets.LIST()) {
        const doc = LayoutSeed.dflt(events, sz, preset);
        const built = LayoutBuild.build(doc, { events });
        const hard = LayoutRules.check(doc, built, {}).filter(q => q.cls === 'reject');
        assert.deepEqual(hard, [], `${events}/${sz}/${preset}`);
      }
    }
  }
  // the seeded ones still come where they fit (the Medium default keeps its snowmen)
  assert.ok(LayoutSeed.dflt(['winter'], 'm', 'classic').items.some(it => it.d === 'event.snowman'));
});

test('a template not loaded (or unknown) falls back to classic, and Build cannot ask for it', () => {
  PresetStore.reset();
  assert.equal(LayoutPresets.has('techlab'), false);
  assert.deepEqual(LayoutSeed.dflt([], 'm', 'techlab'), LayoutSeed.dflt([], 'm', 'classic'));
  assert.deepEqual(LayoutPresets.make('m', 'nope'), LayoutPresets.make('m', 'classic'));
  const rebuild = doc => {
    const built = LayoutBuild.build(doc);
    return { built, issues: LayoutRules.check(doc, built) };
  };
  const s = EditState.init({ base: LayoutSeed.dflt([], 's'), baseRev: 1, draft: null, events: [], rebuild });
  assert.equal(EditState.reduce(s, { type: 'reset', how: 'preset', preset: 'techlab' }), s);
  PresetStore.use({ v: 1, islands: ['u-small'], kits: [] }, [
    { v: 1, kind: 'island', id: 'u-small', name: 'Small only', sizes: { s: LayoutPresets.make('s', 'classic') } },
  ]);
  assert.equal(LayoutPresets.has('u-small'), true);
  assert.equal(LayoutPresets.has('u-small', 'm'), false, 'no Medium layout');
  assert.deepEqual(LayoutSeed.dflt([], 'm', 'u-small'), LayoutSeed.dflt([], 'm', 'classic'));
  loadPresets();
  assert.equal(LayoutPresets.has('techlab'), true);
  assert.notDeepEqual(LayoutSeed.dflt([], 'm', 'techlab'), LayoutSeed.dflt([], 'm', 'classic'));
});

test('applying a template carries its tier: shell gives the building with no desk, undone in one step', () => {
  loadPresets();
  const rebuild = doc => {
    const built = LayoutBuild.build(doc);
    return { built, issues: LayoutRules.check(doc, built) };
  };
  let s = EditState.init({ base: LayoutSeed.dflt([], 's', 'classic'), baseRev: 1, draft: null, events: [], rebuild });
  const before = s.draft;
  s = EditState.reduce(s, { type: 'reset', how: 'preset', preset: 'techlab', tier: 'shell' });
  assert.equal(s.confirmTier, 'shell');
  s = EditState.reduce(s, { type: 'confirmYes' });
  assert.equal(s.draft.items.filter(it => /desk/.test(it.d)).length, 0);
  assert.ok(s.draft.floors.length > 0);
  s = EditState.reduce(s, { type: 'undo' });
  assert.deepEqual(s.draft, before);
  s = EditState.reduce(s, { type: 'reset', how: 'preset', preset: 'techlab' });
  assert.equal(s.confirmTier, 'full', 'no tier: full, as before');
});

test('a saved template put in again under its id: Try lays out the new one, not the one seeded before', () => {
  loadPresets();
  const big = LayoutPresets.make('s', 'cafe');
  const small = { ...big, items: big.items.slice(0, big.items.length - 8) };
  PresetStore.addMine({ v: 1, kind: 'island', id: 'u-again', name: 'Again', sizes: { s: big } });
  assert.equal(LayoutSeed.dflt([], 's', 'u-again').items.length, big.items.length);
  PresetStore.addMine({ v: 1, kind: 'island', id: 'u-again', name: 'Again', sizes: { s: small } });
  assert.equal(LayoutSeed.dflt([], 's', 'u-again').items.length, small.items.length);
  PresetStore.dropMine('u-again');
  assert.deepEqual(LayoutSeed.dflt([], 's', 'u-again'), LayoutSeed.dflt([], 's', 'classic'));
});
