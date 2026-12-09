// Kits (web/layout-stamp.js, the gallery's kitPlace in web/edit-gallery-state.js; spec 2026-12-09 §4:
// v0.2): a kit's pieces put down at once on the first spot near the island's middle where each fits, as one command,
// selected so the group can be dragged where wanted; Ctrl+Z takes the whole kit back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWeb } from './web.mjs';
import { loadPresets, readPreset } from './load-presets.mjs';

for (const c of ['office', 'pantry', 'outdoor', 'scenery', 'build', 'event']) loadWeb('catalog-' + c);
const { LayoutStamp } = loadWeb('layout-stamp');
const { EditState } = loadWeb('edit-state');
const { LayoutSeed } = loadWeb('layout-seed');
const { LayoutBuild } = loadWeb('layout-build');
const { LayoutRules } = loadWeb('layout-rules');
const { PresetStore } = loadWeb('preset-store');
loadPresets();
const SIZES = ['xs', 's', 'm', 'l'];
const KITS = readPreset('index').kits;
const rebuild = doc => {
  const built = LayoutBuild.build(doc);
  return { built, issues: LayoutRules.check(doc, built) };
};
const start = (size, preset = 'techlab', tier = 'shell') =>
  EditState.init({ base: LayoutSeed.dflt([], size, preset, tier), baseRev: 1, draft: null, events: [], rebuild });
const hard = s => s.issues.filter(q => q.cls === 'reject' || q.cls === 'pending');

test('add() puts every piece of the kit in, new ids, hosts named anew, shifted by the offset', () => {
  const doc = LayoutSeed.dflt([], 'm');
  const kit = PresetStore.get('kit-dev-bay');
  const out = LayoutStamp.add(doc, kit, 10, 20);
  assert.equal(out.ids.length, kit.items.length);
  const added = out.doc.items.slice(doc.items.length);
  assert.deepEqual(added.map(it => it.id), out.ids);
  assert.equal(new Set([...doc.items.map(it => it.id), ...out.ids]).size, doc.items.length + out.ids.length);
  const desk = added.find(it => it.d === 'desk');
  assert.deepEqual([desk.x, desk.y], [10, 20]);
  const lamp = added.find(it => it.d === 'lamp.desk');
  assert.ok(out.ids.includes(lamp.on[0]), 'the lamp stands on a desk of this kit');
  assert.equal(lamp.x, undefined);
  assert.ok(out.doc.nextId > doc.nextId);
  assert.equal(doc.items.length, LayoutSeed.dflt([], 'm').items.length, 'the document given is untouched');
});

test('every shipped kit goes down on the empty building of every size, selected, with no hard error', () => {
  for (const sz of SIZES)
    for (const id of KITS) {
      const s = start(sz);
      const out = EditState.reduce(s, { type: 'kitPlace', kit: id });
      const at = `${id}@${sz}`;
      assert.notEqual(out.draft, s.draft, `${at}: ${JSON.stringify(out.status)}`);
      assert.equal(out.sel.length, PresetStore.get(id).items.length, at);
      assert.deepEqual(hard(out).map(q => q.code), [], at);
      assert.equal(out.past.length, s.past.length + 1, `${at}: one command`);
    }
});

test('Ctrl+Z takes the whole kit back in one step; twice placed, two sets of ids', () => {
  const s = start('m');
  const one = EditState.reduce(s, { type: 'kitPlace', kit: 'kit-garden' });
  const two = EditState.reduce(one, { type: 'kitPlace', kit: 'kit-garden' });
  assert.equal(two.draft.items.length, s.draft.items.length + 14);
  assert.equal(new Set(two.draft.items.map(it => it.id)).size, two.draft.items.length);
  assert.equal(EditState.reduce(two, { type: 'undo' }).draft, one.draft);
  assert.equal(EditState.reduce(one, { type: 'undo' }).draft, s.draft);
});

test('over a limit: nothing put down, the status says which', () => {
  let s = start('xs', 'classic', 'full');
  s = EditState.reduce(s, { type: 'kitPlace', kit: 'kit-dev-bay' });
  const full = s.draft;
  s = EditState.reduce(s, { type: 'kitPlace', kit: 'kit-dev-bay' });
  assert.equal(s.draft, full);
  // said as the kit's, not as the island's own count ("Lamps: 6 / 5 — remove 1" read as if it were over already)
  assert.equal(s.status.code, 'kit.limit');
  assert.match(s.status.issue.args.code, /^limit\./);
  const { EditText } = loadWeb('edit-text');
  const { I18n } = loadWeb('i18n');
  I18n.setLang('en', { persist: false });
  assert.match(EditText.issue(s.status.issue), /^This kit would go over the limit of .+ \(\d+ at most\)/);
});

test('no room anywhere: nothing put down, the status says so', () => {
  const s = EditState.init({ base: LayoutSeed.dflt([], 'xs', 'classic', 'land'), baseRev: 1, events: [], rebuild });
  const out = EditState.reduce(s, { type: 'kitPlace', kit: 'kit-nap' });
  assert.equal(out.draft, s.draft, 'a bedroom needs a floor; land has none');
  assert.equal(out.status.code, 'kit.room');
});

test('an unknown kit, or a template asked as a kit, changes nothing', () => {
  const s = start('m');
  assert.equal(EditState.reduce(s, { type: 'kitPlace', kit: 'nope' }), s);
  assert.equal(EditState.reduce(s, { type: 'kitPlace', kit: 'techlab' }), s);
});

test("over a piece's own max: refused before any spot is tried, the status says so", () => {
  let s = start('xs', 'techlab', 'shell');
  s = EditState.reduce(s, { type: 'kitPlace', kit: 'kit-garden' });
  const once = s.draft;
  s = EditState.reduce(s, { type: 'kitPlace', kit: 'kit-garden' });
  assert.equal(s.draft, once);
  assert.equal(s.status.code, 'limit.item');
});

test('near(): the spots in front of the middle (toward the viewer) come before those behind at a like distance', () => {
  const doc = LayoutSeed.dflt([], 'm')
  const kit = PresetStore.get('kit-garden')
  const out = LayoutStamp.near(doc, kit)
  const [ox, oy] = out[0]
  const rank = ([x, y]) => out.findIndex(([a, b]) => a === x && b === y)
  // one step behind (north-west) waits for the steps in front (south-east) a few rings out
  assert.ok(rank([ox - 1, oy - 1]) > rank([ox + 3, oy + 3]))
  assert.ok(rank([ox + 1, oy + 1]) < rank([ox - 1, oy - 1]))
  assert.equal(new Set(out.map(p => p.join(','))).size, out.length, 'each spot once')
})

test('on the medium default the garden kit lands in front of the building, not hidden behind its back wall', () => {
  const s = EditState.init({ base: LayoutSeed.dflt([], 'm'), baseRev: 1, events: [], rebuild })
  const o = EditState.reduce(s, { type: 'kitPlace', kit: 'kit-garden' })
  const ys = o.draft.items.filter(it => o.sel.includes(it.id) && it.x !== undefined).map(it => it.y)
  assert.ok(Math.min(...ys) >= 0, `y ${ys}`)
})

test('a kit piece turned in its file is tried turned: the spot checks ask with its own turn', () => {
  const s = start('m')
  const turned = { v: 1, kind: 'kit', id: 'u-turned', name: 'Turned', box: [3, 3], items: [{ id: 'a', d: 'pantry.sofa', x: 0, y: 0, r: 1 }] }
  PresetStore.addMine(turned)
  const asked = []
  const spy = { ...s, fits: (built, cand) => (asked.push(cand.r), s.fits(built, cand)) }
  EditState.reduce(spy, { type: 'kitPlace', kit: 'u-turned' })
  assert.ok(asked.length > 0 && asked.every(r => r === 1), `asked with ${[...new Set(asked)]}`)
  PresetStore.dropMine('u-turned')
})
