// The three island sizes built (docs/plans/2026-11-23-island-builder-gd4a-plan.md, Task 2, Q7, Q9): each size's
// frame (LayoutFrame.of, pinned; worked out again here by tests/frame-derive.mjs), the render scale it may take
// (LayoutFrame.kMax), LayoutBuild.build of the small and large islands as themselves, and LayoutDefault.blank(size):
// bare since GĐ4b Task 3 (Q11; GĐ4a's kept its land's scenery: tests/gd4a-docs.mjs oldBlank, still built here). The
// medium island stays GĐ3's: its frame and its kMax 4.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { landBox, marginOf, derive } from './frame-derive.mjs'
import { steady } from './timing.mjs'
import { oldBlank, oldLand } from './gd4a-docs.mjs'

loadI18n('vi')
const { LayoutFrame } = loadWeb('layout-frame')
const { IslandLand } = loadWeb('island-land')
const { BuildLand } = loadWeb('build-land')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutSchema } = loadWeb('layout-schema')
const { Catalog } = loadWeb('catalog')
const { LayoutShrink } = loadWeb('layout-shrink')

const SL = ['s', 'l']
// GĐ3's blank('m') (a134bbc), as it was
const BLANK_M = [
  { id: 'fish', d: 'fishing-chair', x: 28, y: 20, hide: true },
  { id: 'pavilion', d: 'pavilion', x: 35, y: 23 },
  { id: 'lake', d: 'scenery.lake.l', x: 28, y: 17 },
  { id: 'mountain', d: 'scenery.mountain.l', x: -5, y: -16 },
  { id: 'falls', d: 'scenery.falls', x: 41, y: 29 },
]

test("the medium frame is GĐ3's; MARGIN is its reach past the medium land's box", () => {
  assert.deepEqual(LayoutFrame.of('m'), { LW: 1104, LH: 931, OX: 368, OY: 202, FH: 834 })
  assert.deepEqual(LayoutFrame.MARGIN, marginOf(LayoutFrame.M, landBox(IslandLand.landOf('m'))))
  assert.deepEqual(derive(IslandLand.landOf('m')), LayoutFrame.M, 'the margin round the medium land is M')
  assert.ok(Object.isFrozen(LayoutFrame.MARGIN))
})

test('the small and large frames are their land with the margin round it, pinned', () => {
  for (const z of SL) {
    // (pinned round GĐ4a's land, its scenery where that land had it: the frame is the size's, never what stands on it)
    assert.deepEqual(LayoutFrame.of(z), derive(oldLand(z)), z)
    assert.notEqual(LayoutFrame.of(z), LayoutFrame.of(z), z + ' a fresh copy')
  }
  assert.ok(LayoutFrame.of('xs').LW < LayoutFrame.of('s').LW)
  assert.ok(LayoutFrame.of('xs').LH < LayoutFrame.of('s').LH)
  assert.ok(LayoutFrame.of('s').LW < 1104 && 1104 < LayoutFrame.of('l').LW)
  assert.ok(LayoutFrame.of('s').LH < 931 && 931 < LayoutFrame.of('l').LH)
  assert.throws(() => LayoutFrame.of('xl'), /unknown/)
  assert.throws(() => LayoutFrame.of('toString'), /unknown/)
})

test('every land cell of each size, its cliff too, lies inside its frame', () => {
  for (const z of ['xs', 's', 'm', 'l']) {
    const F = LayoutFrame.of(z), out = []
    for (const c of IslandLand.landOf(z).list) {
      const box = {
        x0: F.OX + (c.x - c.y - 1) * 16,
        x1: F.OX + (c.x - c.y + 1) * 16,
        y0: F.OY + (c.x + c.y) * 8,
        y1: F.OY + (c.x + c.y + 2) * 8 + c.d,
      }
      if (!LayoutFrame.fits(F, box)) out.push([c.x, c.y])
    }
    assert.deepEqual(out, [], z)
  }
})

test('kMax: 4 on the medium and small frames, about 3.6 on the large one (no canvas over 16.4 MP)', () => {
  const k = z => LayoutFrame.kMax(LayoutFrame.of(z))
  assert.equal(k('m'), 4)
  assert.equal(k('s'), 4)
  assert.equal(k('xs'), 4)
  assert.ok(k('l') > 3.5 && k('l') < 3.7, String(k('l')))
  const { LW, LH } = LayoutFrame.of('l'), px = (LW * k('l')) * (LH * k('l'))
  assert.ok(px <= 1104 * 4 * 931 * 4 + 1, String(px))
})

// GĐ4b Task 3 (Q11, US-L6): blank(size) is bare on every size, no lake, mountain, falls, pavilion or fishing chair.
// GĐ4a's (tests/gd4a-docs.mjs oldBlank) kept GĐ3's blank('m') items, on the small and large islands the medium ones
// moved whole by the land's old SHIFT (LayoutShrink.AT, frozen): still loaded as they are.
test("blank(size) is bare; GĐ4a's blank('m') was GĐ3's, its blank('s' | 'l') the same items moved whole (AT)", () => {
  for (const z of ['xs', 's', 'm', 'l']) {
    const b = LayoutDefault.blank(z)
    assert.deepEqual(b.items, [], z)
    assert.equal(LayoutSchema.clean(b).ok, true, z)
  }
  assert.deepEqual(oldBlank('m').items, BLANK_M)
  const SHIFT = { s: { lake: [-7, -7], mountain: [7, 7] }, l: { lake: [3, 3], mountain: [-3, -3] } }
  for (const z of SL) {
    const b = oldBlank(z)
    assert.equal(LayoutSchema.clean(b).ok, true, z)
    assert.deepEqual(b.items.map(it => it.id), BLANK_M.map(it => it.id), z + ' the same ids, in the same order')
    for (const it of b.items) {
      assert.deepEqual([it.x, it.y], LayoutShrink.AT[z][it.d], `${z} ${it.id}`)
      const m = BLANK_M.find(o => o.id === it.id),
        d = SHIFT[z][it.d === 'scenery.mountain.l' ? 'mountain' : 'lake']
      assert.deepEqual({ ...it, x: it.x - d[0], y: it.y - d[1] }, m, `${z} ${it.id}: the medium one moved whole`)
    }
  }
})

test('build makes the small and large islands as themselves: their frame, no issue, saved as they are', () => {
  for (const z of SL)
    for (const [name, doc] of [['blank', LayoutDefault.blank(z)], ['GĐ4a blank', oldBlank(z)]])
    for (const own of [true, false]) {
      let B
      assert.doesNotThrow(() => (B = LayoutBuild.build(doc, { own })), z)
      const at = `${name} ${z} own ${own}`
      assert.equal(B.size, z, at)
      assert.deepEqual(B.frame, LayoutFrame.of(z), at)
      for (const k of ['LW', 'LH', 'OX', 'OY', 'FH']) assert.equal(B.legacy[k], B.frame[k], at + ' ' + k)
      assert.equal(B.limits, Catalog.limitsOf(z), at)
      assert.deepEqual(B.island.cells, IslandLand.landOf(z).cells, at)
      assert.deepEqual(B.issues, [], at)
      const bad = LayoutRules.check(doc, B).filter(i => i.cls === 'reject' || i.cls === 'pending')
      assert.deepEqual(bad.map(i => i.code), [], at)
    }
  const m = LayoutBuild.build(LayoutDefault.make())
  assert.equal(m.size, 'm')
  assert.equal(m.limits, Catalog.LIMITS)
  assert.ok(!m.issues.some(i => i.code === 'size'))
})

// GĐ4b D9: the event's pieces the default places itself (LayoutDefault.eventItems) stand on the medium island's spots;
// a small or large island not the user's own gets none (no church, no big tree at the medium's cells), nor their gift
// spot; the medium default still does
test("build(blank('s' | 'l'), { events: ['christmas'], own: false }): no church or big tree at medium cells", () => {
  const { BuildEvent } = loadWeb('build-event')
  const ev = LayoutDefault.eventItems('christmas')
  assert.ok(ev.length >= 2)
  for (const z of SL)
    for (const doc of [LayoutDefault.blank(z), oldBlank(z)]) {
      const B = LayoutBuild.build(doc, { events: ['christmas'], own: false })
      for (const e of ev)
        assert.ok(!B.items.some(p => p.def.id === e.d || (p.it.x === e.x && p.it.y === e.y && p.def.event)), z + e.d)
      assert.equal(B.items.length, LayoutBuild.build(doc, { events: [], own: false }).items.length, z)
      assert.deepEqual(B.issues.filter(i => i.code === 'event.blocked'), [], z)
      assert.ok(!B.spots.some(q => q.act === 'gift'), z + ' gift')
      assert.deepEqual(LayoutBuild.eventAdds(doc.items, ['christmas'], z), [], z)
      assert.deepEqual(BuildEvent.adds(doc.items, ['christmas'], z), [], z)
    }
  const m = LayoutBuild.build(LayoutDefault.make(), { events: ['christmas'], own: false })
  for (const e of ev) assert.ok(m.items.some(p => p.def.id === e.d && p.it.x === e.x && p.it.y === e.y), 'm ' + e.d)
  assert.equal(LayoutBuild.eventAdds(LayoutDefault.make().items, ['christmas']).length, ev.length, 'm by default')
})

// PO: a place people act at is there only once placed. A blank small or large island has no bench, restroom, smoking
// corner or desk, so no spot of theirs (the land stands none in, as it does on the medium island's default); since
// GĐ4b Task 3 no lake or fishing chair either, so no bathing or fishing; GĐ4a's blank island (its lake and fishing
// chair its items) has those two. The snow's play (EventIdle: event true, on only while it snows) is the land's and
// the season's, not an item's, and stays.
test("blank('s' | 'l'): no item's spot (GĐ4a's: the lake's); people stand to work, the way in the dock", () => {
  for (const z of SL)
    for (const [name, doc, want] of [['blank', LayoutDefault.blank(z), []], ['GĐ4a', oldBlank(z), ['bath', 'fish']]])
    for (const own of [true, false]) {
      const B = LayoutBuild.build(doc, { own }), at = `${name} ${z} own ${own}`
      const acts = new Set(B.spots.filter(s => !s.event).map(s => s.act))
      assert.deepEqual([...acts].sort(), want, at)
      assert.ok(B.spots.every(s => !s.key.startsWith('free.')), at)
      assert.ok(B.places.stand.length > 0, at)
      // (GĐ5 Task 3: an island with no door has its way in at the landing, the boat dock)
      assert.deepEqual(B.legacy.DOOR.tile, BuildLand.LANDING[z], at)
      assert.deepEqual(B.landing, BuildLand.LANDING[z], at)
      assert.ok(B.legacy.WC.none, at + ' no restroom')
      assert.deepEqual(B.legacy.SMOKE.spots, [], at + ' no smoking corner')
      assert.equal(B.island.rest.bench, null, at + ' no bench')
      assert.equal(B.critters.bears, 0, at)
    }
})

// GĐ4a Task 2 review I1: today's free spots (the arcades', the lounge's: their pieces' own since GĐ5 Task 6) only
// while their owner piece stands, on the medium island too: a blank island offers no arcade on bare lawn; the default
// keeps them.
test("blank('m'): no arcade or lounge spot on bare lawn; an arcade placed brings the arcade's back", () => {
  // (GĐ4b Task 3: blank('m') has no lake or fishing chair, so no bathing or fishing; GĐ4a's had both)
  for (const [doc, lake] of [[LayoutDefault.blank('m'), []], [oldBlank('m'), ['bath', 'fish']]])
    for (const own of [true, false]) {
      const B = LayoutBuild.build(doc, { own }), at = 'own ' + own + ' ' + lake
      const acts = new Set(B.spots.filter(s => !s.event).map(s => s.act))
      assert.deepEqual([...acts].sort(), own ? lake : [...lake, 'smoke', 'wc'], at)
      assert.ok(B.spots.every(s => !s.key.startsWith('free.')), at)
    }
  const doc = LayoutDefault.blank('m')
  doc.items.push({ id: 'arcade.0', d: 'pantry.arcade', x: 25, y: 10 })
  // (GĐ5 Task 6: the arcade's own late spot, one player per cabinet; before, the two of today's game corner)
  const late = /^(arcade\.0|pantry\.(arcade|sofa))/
  const keys = LayoutBuild.build(doc, { own: true }).spots.map(s => s.key).filter(k => late.test(k))
  assert.deepEqual(keys, ['arcade.0#0'])
  const D = LayoutBuild.build(LayoutDefault.make()).spots.map(s => s.key).filter(k => late.test(k))
  assert.deepEqual(D, ['pantry.arcade.0#0', 'pantry.arcade.1#0', ...[0, 1, 2, 3].map(i => 'pantry.sofa#' + i)],
    'the default')
})

// Task 1 review M4 (Task 2 review m3): the land's freeze walks into an object that was frozen already
test('freeze reaches what an object frozen already holds', () => {
  const inner = { a: [1, { b: 2 }] }, outer = Object.freeze({ inner }), top = { outer, m: new Map([['k', { c: 3 }]]) }
  assert.equal(IslandLand.freeze(top), top)
  for (const v of [top, outer, inner, inner.a, inner.a[1], top.m.get('k')]) assert.ok(Object.isFrozen(v))
  const L = IslandLand.landOf('l')
  for (const v of [L, L.pond, L.pond.spots[0], L.mountain, L.mountain.peaks[0], L.list[0]])
    assert.ok(Object.isFrozen(v))
})

// Cold, as the page meets it (the controller's ruling on the Task 2 review, m1; GĐ4a Q5: a change of size is one
// build with no prev), as the user's own document (own: true, as the editor and a saved island build it): a fresh node
// process each, which first boots as the page does (the default built: the medium land made, the build's code run
// once), then builds blank('l') with the large land not made yet (IslandLand.landOf('l') inside the timing). About
// 43 ms on this machine at GĐ4a Task 2; a process cold through and through (nothing built before, the medium land made inside the
// timing too) about 68.
// Load only adds time, so the lowest of up to ten processes is read, stopping at the first under the limit
// (tests/timing.mjs lowest: code really slower is slower in every one). With prev: the editor's, one build per command
// over the build before (tests/timing.mjs steady: medians of nine).
const COLD = `
const doc = JSON.parse(process.argv[1])
const { LayoutDefault } = require(process.argv[2] + 'layout-default.js')
const { LayoutBuild } = require(process.argv[2] + 'layout-build.js')
LayoutBuild.build(LayoutDefault.make())
const t0 = performance.now()
LayoutBuild.build(doc, { own: true })
process.stdout.write(String(performance.now() - t0))
`
// The limit grows with the land (the controller's ruling on Task 4, GĐ4a Task 7): 70 ms on the medium island, 110 on
// the large one (70 x its area over the medium one's, about 1.59), as tests/town-layout.test.mjs's.
const COLD_L = 110
test("build(blank('l')) cold, its land made too, under 110 ms", t => {
  const doc = JSON.stringify(LayoutDefault.blank('l')),
    web = new URL('../web/', import.meta.url).pathname
  const cold = []
  while (cold.length < 10 && !(Math.min(...cold) <= COLD_L))
    cold.push(Number(execFileSync(process.execPath, ['-e', COLD, doc, web])))
  const said = `cold: ${cold.map(v => v.toFixed(1)).join(', ')} ms`
  t.diagnostic(said)
  assert.ok(Math.min(...cold) <= COLD_L, said)
})
// With prev (the review's M3, GĐ4a Task 7): the suite runs its files side by side, so a batch can read a loaded
// moment; more warm-up and up to six batches of nine (the lowest batch under the limit passes, as the cold gates read
// the lowest process). Code really slower than 20 ms is slower in every batch and still fails.
test("build(blank('l')) with prev under 20 ms (median of nine, up to six batches)", t => {
  const d = LayoutDefault.blank('l')
  let B = LayoutBuild.build(d, { own: true })
  const r = steady(
    () => {
      const t0 = performance.now()
      B = LayoutBuild.build(d, { own: true, prev: B })
      return performance.now() - t0
    },
    20,
    { warm: 4, batches: 6 },
  )
  t.diagnostic('with prev: ' + r.said)
  assert.ok(r.ok, 'with prev: ' + r.said)
})
