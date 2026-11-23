// GĐ4b Task 7 (docs/plans/2026-11-24-island-builder-gd4b-plan.md, Q9, Q14): the small lake and the small mountain are
// pieces like the large ones, drawn by the same painters from their stamps (web/scenery-stamp.js):
//   - on blank('s'), a small lake, a small mountain and an office of four desks: nothing refused; people bathe at the
//     lake's two baths, on its water; the mountain has one peak, no falls, no pool, and nobody walks its shadow
//   - a small lake that runs into the sea is lake.spill (pending) as a large one is; a falls on its lip ends it
//   - the builder's "Lakes & mountains" tab offers both, each with its note; put down from the tab, at its max (1)
//     the tool is Select again
//   - /assets: an entry each, pointing at its definition and back; Catalog.problems() is empty
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

loadI18n('en')
globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.document ??= { documentElement: {} }
const { Catalog } = loadWeb('catalog')
loadWeb('catalog-scenery')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutOps } = loadWeb('layout-ops')
const { LayoutRules } = loadWeb('layout-rules')
const { EditState } = loadWeb('edit-state')
const { EditInventory } = loadWeb('edit-inventory')
const { BuildGrid } = loadWeb('build-grid')

const one = r => (r && r.doc ? r.doc : r)
const key = (x, y) => x + ',' + y
const rejects = (doc, b) => LayoutRules.check(doc, b, {}).filter(q => q.cls === 'reject')
const LAKE_AT = [20, 12],
  MOUNTAIN_AT = [20, -4]
// blank('s') with a walled office of four desks, the small lake and the small mountain
function smallIsland() {
  let D = LayoutDefault.blank('s')
  D = LayoutOps.paintFloor(D, [5, 3, 12, 9], { st: 'wood-light', c: 0, lv: 0 })
  D = LayoutOps.drawWall(D, '5,3,n', 7, { k: 'wall', st: 'white', c: 0 })
  D = LayoutOps.drawWall(D, '5,3,w', 6, { k: 'wall', st: 'white', c: 0 })
  D = one(LayoutOps.addItem(D, { d: 'scenery.lake.s', x: LAKE_AT[0], y: LAKE_AT[1] }))
  D = one(LayoutOps.addItem(D, { d: 'scenery.mountain.s', x: MOUNTAIN_AT[0], y: MOUNTAIN_AT[1] }))
  for (const [x, y] of [[6, 4], [9, 4], [6, 7], [9, 7]]) D = one(LayoutOps.addItem(D, { d: 'desk', x, y }))
  return D
}

test('blank(\'s\'): a small lake, a small mountain and four desks: nothing refused; bathing on the lake\'s water', () => {
  const D = smallIsland(),
    b = LayoutBuild.build(D, { own: true })
  assert.deepEqual(b.issues, [])
  assert.deepEqual(rejects(D, b), [])
  assert.equal(b.seats.length, 4)
  const [lake] = b.island.lakes,
    [M] = b.island.mountains
  assert.equal(b.island.lakes.length, 1)
  assert.equal(lake.d, 'scenery.lake.s')
  const baths = b.spots.filter(s => s.act === 'bath')
  assert.equal(baths.length, 2)
  for (const s of baths) assert.ok(lake.cells.has(key(...s.tile)), 'a bath on the water: ' + s.tile)
  assert.deepEqual(baths.map(s => s.tile), [[LAKE_AT[0] + 1, LAKE_AT[1]], [LAKE_AT[0] + 1, LAKE_AT[1] + 1]])
  assert.ok(lake.lanes.length >= 1 && lake.lotus.length >= 3)
  // the mountain: one peak, no falls, no pool; its shadow on the land is nobody's to walk
  assert.equal(M.d, 'scenery.mountain.s')
  assert.equal(M.peaks.length, 1)
  assert.equal(M.gap, null)
  assert.equal(M.pool.cells.size, 0)
  assert.equal(b.island.falls.length, 0)
  const land = [...M.shadow].filter(k => b.island.cells.has(k))
  assert.ok(land.length > 0, 'some of its shadow is on the land')
  for (const k of land) {
    const [x, y] = k.split(',').map(Number)
    assert.ok(!b.grid.has(key(x, y), BuildGrid.PERSON), 'nobody walks the shadow: ' + k)
    assert.ok(b.island.occluded.has(k))
  }
  assert.equal(BuildGrid.PERSON, 1)
})

test('a small lake that runs into the sea is lake.spill (pending); a falls on its lip ends it', () => {
  let D = LayoutDefault.blank('s')
  // its tail (row 6 of its mask) on the island's bottom row (22)
  D = one(LayoutOps.addItem(D, { d: 'scenery.lake.s', x: 20, y: 16 }))
  let b = LayoutBuild.build(D, { own: true })
  const q = LayoutRules.check(D, b, {})
  assert.deepEqual(q.filter(i => i.cls === 'reject'), [])
  assert.deepEqual(q.filter(i => i.cls === 'pending').map(i => i.code), ['lake.spill'])
  const lip = [...b.island.lakes[0].cells].map(k => k.split(',').map(Number)).find(([x, y]) =>
    !b.island.cells.has(key(x, y + 1)))
  D = one(LayoutOps.addItem(D, { d: 'scenery.falls', x: lip[0], y: lip[1] }))
  b = LayoutBuild.build(D, { own: true })
  assert.deepEqual(LayoutRules.check(D, b, {}).filter(i => i.cls === 'reject' || i.cls === 'pending'), [])
  assert.equal(b.island.falls.length, 1)
})

test('the "Lakes & mountains" tab: both small ones with their notes; put down, at the cap (mountain 1) Select', () => {
  const rebuild = doc => {
    const built = LayoutBuild.build(doc, { own: true })
    return { built, issues: LayoutRules.check(doc, built, {}) }
  }
  const tile = (x, y) => ({ x, y, z: 0 })
  const reduce = (s, ...as) => as.reduce((q, a) => EditState.reduce(q, a), s)
  let s = EditState.init({ base: LayoutDefault.blank('s'), baseRev: 0, rebuild })
  const tab = EditInventory.groups({ doc: s.draft, events: [] }).find(g => g.id === 'scenery')
  for (const d of ['scenery.lake.s', 'scenery.mountain.s']) {
    const c = tab.items.find(i => i.def.id === d)
    assert.ok(c && c.note && !c.off, d)
  }
  for (const [d, at] of [['scenery.lake.s', LAKE_AT], ['scenery.mountain.s', MOUNTAIN_AT]]) {
    s = reduce(s, { type: 'pick', d }, { type: 'move', tile: tile(...at) })
    assert.equal(s.placing.ok, true, d + ': ' + (s.placing.why && s.placing.why.code))
    s = reduce(s, { type: 'down', tile: tile(...at) })
    const again = EditInventory.groups({ doc: s.draft, events: [] }).find(g => g.id === 'scenery')
    // (GĐ4b Task 8: the small island holds two lakes, one mountain: the lake leaves place on, the mountain is at the
    // island's cap, its group's limit greying the card)
    if (d === 'scenery.lake.s') {
      assert.equal(s.tool, 'place', d + ': 1 of 2, still placing')
      assert.equal(again.items.find(i => i.def.id === d).off, false)
      continue
    }
    assert.equal(s.tool, 'select', d + ': at its max, back to Select')
    assert.equal(s.placing, null)
    assert.equal(again.items.find(i => i.def.id === d).why.code, 'limit.mountain')
  }
  assert.equal(s.past.length, 2)
  assert.equal(s.built.island.lakes.length, 1)
  assert.equal(s.built.island.mountains.length, 1)
  assert.equal(s.built.spots.filter(p => p.act === 'bath').length, 2)
})

// (that each entry draws in every variant without throwing, and inside its card: tests/assets-registry.test.mjs; the
// builder's cards: tests/edit-inventory.test.mjs, tests/placed-drawn.test.mjs)
test('/assets: an entry each for the small lake and mountain, pointing at its definition and back', () => {
  const { AssetsRegistry: R } = loadWeb('assets-registry')
  assert.deepEqual(Catalog.problems(), [])
  for (const [id, d] of [['island.lake-small', 'scenery.lake.s'], ['island.mountain-small', 'scenery.mountain.s']]) {
    const e = R.byId(id)
    assert.ok(e, id)
    assert.equal(e.def, d)
    assert.equal(Catalog.get(d).asset, id)
    assert.equal(typeof e.name(), 'string')
  }
})
