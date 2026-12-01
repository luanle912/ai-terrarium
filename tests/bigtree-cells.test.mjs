// PO 01/12/2026: the Christmas big tree takes all 4 cells of its 2 x 2. Its mask was ['#.', '#.']: the trunk's column
// taken, the two cells in front of it walkable holes where the presents lie and its 'gift' spot was. Now ['##', '##']:
// nobody walks or stands there and nothing else is placed there; its art stands where it did (its foot in the middle
// of the trunk's column, BuildEvent.foot). The gift spot moves out to the cell in front of the presents, the nearest
// free cell beside the tree when that one is taken (BuildEvent.gift). A document saved with a piece on one of the two
// newly taken cells only warns in check() (warn.treeCells, web/layout-rules-tree.js), so Done and the server take
// it; the ghost refuses it (fit.overlap), as warn.hiddenBare and warn.behind. The default's own tree (not the user's
// document) stays as it was, its trunk's two cells reserved by name, its spot on its presents' cell: closing its
// corridors' crossing is the PO's call (golden base-m).
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

loadI18n('vi')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutReach } = loadWeb('layout-reach')
const { BuildEvent } = loadWeb('build-event')
const { BuildGrid } = loadWeb('build-grid')
const { EventLogic } = loadWeb('event-logic')
const { Catalog } = loadWeb('catalog')
const { EditText } = loadWeb('edit-text')
const { I18n } = loadWeb('i18n')

const XMAS = ['christmas']
const TREE = 'event.big-tree'
const key = c => c[0] + ',' + c[1]
// the user's own island as the Christmas default: its big tree at the corridors' crossing, (9, 6)
const userDoc = (extra = []) => {
  const d = structuredClone(LayoutDefault.make({ events: XMAS }))
  extra.forEach(([dd, x, y], i) => d.items.push({ d: dd, id: 't.' + i, x, y }))
  return d
}
const treeOf = d => d.items.find(it => it.d === TREE)
const own = (d, events = XMAS) => LayoutBuild.build(d, { events, own: true })
const giftOf = B => B.legacy.EVENT_IDLE.spots.find(s => s.act === 'gift') || null
const BOX = ['9,6', '10,6', '9,7', '10,7']

test('the big tree takes the 4 cells of its 2 x 2, its art standing where it did', () => {
  const def = Catalog.get(TREE)
  assert.deepEqual(def.mask, ['##', '##'])
  assert.equal(Catalog.parts(def, 0), null, 'one piece, no holes')
  for (const f of [0, 1]) assert.equal(Catalog.footprint(def, f).cells.filter(c => c[2] === '#').length, 4)
  assert.deepEqual(EventLogic.TREE_CELLS, ['9,6', '9,7'], "the default's, reserved by name, as before")
  // its foot: the trunk column's middle, today's TREE_AT for the default's (9, 6); x and y swapped flipped
  assert.deepEqual(BuildEvent.foot({ x: 9, y: 6 }), EventLogic.TREE_AT)
  assert.deepEqual(BuildEvent.foot({ x: 9, y: 6, f: 1 }), [10, 6.5])
  assert.deepEqual(BuildEvent.trunk({ x: 9, y: 6 }), ['9,6', '9,7'])
  assert.deepEqual(BuildEvent.trunk({ x: 9, y: 6, f: 1 }), ['9,6', '10,6'])
  const s = def.spots.find(q => q.act === 'gift')
  assert.deepEqual([s.tile, s.pt, s.front, s.event], [[2, 1], [2.3, 1.4], false, true])
  assert.equal(def.event, 'christmas', 'still the event\'s piece')
})

test('nobody stands on its 4 cells: the user\'s own island, flipped too; the default\'s as before', () => {
  const builds = { own: own(userDoc()) }
  const flipped = userDoc()
  Object.assign(treeOf(flipped), { f: 1 })
  builds.flipped = own(flipped)
  for (const [what, B] of Object.entries(builds)) {
    const L = B.legacy
    for (const k of BOX) {
      assert.ok(L.BLOCK.has(k), `${what}: ${k} blocked`)
      assert.ok(!B.grid.has(k, BuildGrid.PERSON), `${what}: nobody stands on ${k}`)
    }
    const on = c => BOX.includes(key(c))
    for (const s of [...B.spots, ...L.IDLE_SPOTS, ...L.EVENT_IDLE.spots])
      assert.ok(!on(s.tile), `${what}: a spot (${s.act || s.key}) on ${key(s.tile)}`)
    for (const p of L.stand?.cells || []) assert.ok(!on(p), `${what}: a stand place on ${key(p)}`)
  }
  // the default's (not the user's document): its trunk's cells only, drawn as before (the trunk a part, BuildEvent.cover)
  const D = LayoutBuild.build(LayoutDefault.make(), { events: XMAS })
  for (const k of BOX) assert.equal(D.legacy.BLOCK.has(k), EventLogic.TREE_CELLS.includes(k), 'default: ' + k)
  assert.ok(D.draw.pos.has(treeOf(userDoc()).id + '#0'), 'the default\'s tree drawn as its trunk\'s part')
  assert.ok(builds.own.draw.pos.has(treeOf(userDoc()).id), 'the user\'s one node, its 2 x 2')
  // outside Christmas it is kept hidden: its 4 cells walked over, kept for the editor
  const off = own(userDoc(), [])
  assert.deepEqual([...off.hidden.find(h => h.d === TREE).cells].sort(), [...BOX].sort())
  for (const k of BOX) assert.ok(!off.legacy.BLOCK.has(k), 'off: ' + k)
})

test('the gift spot: on the cell in front of the presents, out of its box, reached; flipped the same turned', () => {
  for (const f of [0, 1]) {
    const d = userDoc()
    if (f) treeOf(d).f = 1
    const B = own(d),
      g = giftOf(B),
      want = f ? { tile: [10, 8], pt: [10.4, 8.3] } : { tile: [11, 7], pt: [11.3, 7.4] }
    assert.deepEqual([g.tile, g.pt], [want.tile, want.pt], 'f ' + f)
    assert.ok(!BOX.includes(key(g.tile)), 'out of its box')
    assert.ok(B.grid.has(key(g.tile), BuildGrid.PERSON), 'a person may stand there')
    assert.ok(LayoutReach.ok(B, LayoutReach.of(B), g.tile), 'reached')
  }
  // the same spot outside Christmas (the tree kept hidden); the default's tree keeps its own on its presents' cell
  assert.deepEqual(giftOf(own(userDoc(), [])).tile, [11, 7])
  const D = giftOf(LayoutBuild.build(LayoutDefault.make(), { events: XMAS }))
  assert.deepEqual([D.tile, D.pt], [[10, 7], [10.3, 7.4]])
})

test('its cell taken: the nearest free cell beside the tree; placing there is not refused for the spot', () => {
  // a pot on (11, 7): the spot goes to (11, 6), beside the box and nearest; nothing refuses the pot
  const B0 = own(userDoc())
  assert.deepEqual(
    LayoutRules.fits(B0, { d: 'pot', x: 11, y: 7, f: 0 }).filter(q => q.cls === 'reject'),
    [],
    'the spot\'s cell is not kept',
  )
  const B = own(userDoc([['pot', 11, 7]])),
    g = giftOf(B)
  assert.deepEqual([g.tile, g.pt], [[11, 6], [11.3, 6.4]])
  assert.ok(LayoutReach.ok(B, LayoutReach.of(B), g.tile))
  // that one too: (10, 8), then (9, 8) ... each a 4-neighbour of the box a person may stand on
  const B2 = own(userDoc([['pot', 11, 7], ['pot', 11, 6]]))
  assert.deepEqual(giftOf(B2).tile, [10, 8])
  // every cell round it taken: no spot
  const ring = [[11, 7], [11, 6], [10, 8], [9, 8], [8, 7], [8, 6], [9, 5], [10, 5]]
  const C = BuildEvent.gift(
    [{ it: { id: 'x', d: TREE, x: 9, y: 6 }, def: Catalog.get(TREE) }],
    [],
    true,
    { size: 'm' },
    c => !ring.some(r => r[0] === c[0] && r[1] === c[1]),
  )
  assert.equal(C, null)
  // a wall between the box and the cell: not that one (a person could not come to it from the tree)
  const W = BuildEvent.gift(
    [{ it: { id: 'x', d: TREE, x: 9, y: 6 }, def: Catalog.get(TREE) }],
    [],
    true,
    { size: 'm' },
    (c, from) => !(c[0] === 11 && c[1] === 7 && from[0] === 10 && from[1] === 7),
  )
  assert.deepEqual(W.tile, [11, 6])
})

test('a piece saved on one of the two newly taken cells: warn.treeCells, no reject; the server takes it', async () => {
  // (saved in November on the hidden tree's walkable hole (10, 6); and the same with Christmas on, the tree standing)
  const d = userDoc([['pot', 10, 6]])
  for (const events of [[], XMAS]) {
    const B = own(d, events),
      all = LayoutRules.check(d, B),
      w = all.filter(q => q.code === 'warn.treeCells')
    assert.deepEqual(all.filter(q => q.cls === 'reject'), [], `${events}: nothing refused ${JSON.stringify(all)}`)
    assert.equal(w.length, 1, JSON.stringify(w))
    assert.deepEqual([w[0].cls, w[0].cells], ['warn', [[10, 6]]])
    assert.ok([w[0].id, ...w[0].args.with].includes('t.0'), JSON.stringify(w[0]))
  }
  assert.equal(LayoutRules.RULES['warn.treeCells'], 'warn')
  assert.equal(EditText.issue({ code: 'warn.treeCells' }), I18n.tr('rules.warn.treeCells'))
  assert.notEqual(I18n.tr('rules.warn.treeCells'), 'rules.warn.treeCells')
  const { createRequire } = await import('node:module')
  const fs = await import('node:fs'),
    os = await import('node:os'),
    path = await import('node:path')
  const { createLayoutStore } = createRequire(import.meta.url)('../lib/layout-store.js')
  const s = await createLayoutStore(fs.mkdtempSync(path.join(os.tmpdir(), 'terr-bigtree-')))
  const draft = await s.putDraft(d, { tab: 'A', baseRev: 0 })
  assert.equal(draft.ok, true, 'the draft taken: ' + JSON.stringify(draft))
  const put = await s.put(d, 0, { tab: 'A' })
  assert.equal(put.ok, true, 'Done saves it: ' + JSON.stringify(put))
})

test('placing a piece there, or the tree onto one, is refused (fit.overlap); on its trunk as before', () => {
  for (const events of [[], XMAS]) {
    const B = own(userDoc(), events)
    for (const [x, y] of [[10, 6], [10, 7], [9, 6]]) {
      const q = LayoutRules.fits(B, { d: 'pot', x, y, f: 0 }).filter(i => i.code === 'fit.overlap')
      assert.deepEqual(q.map(i => [i.cls, i.cells]), [['reject', [[x, y]]]], `${events} ${x},${y}`)
    }
  }
  // the tree dragged so its front cells land on a pot at (14, 7): refused
  const B = own(userDoc([['pot', 14, 7]])),
    id = treeOf(userDoc()).id,
    q = LayoutRules.fits(B, { id, d: TREE, x: 13, y: 6, f: 0 }).filter(i => i.code === 'fit.overlap')
  assert.equal(q.length, 1, JSON.stringify(q))
  assert.equal(q[0].cls, 'reject')
})
