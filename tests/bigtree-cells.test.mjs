// PO 01/12/2026: the Christmas big tree holds all 4 cells of its 2 x 2 for placement (mask ['##', '##']: nothing else
// is placed there; a document saved with a piece on the two cells in front of its trunk only warns in check(),
// warn.treeCells, web/layout-rules-tree.js), but it blocks nobody's way (block 'none'), on the default and on the
// user's own island alike: people walk through and behind it, drawn as its trunk's column (parts) so who walks over the
// presents is drawn in front. Nobody stops on its trunk (no place to stand, no spot: BuildEvent.trunkOff). Its gift
// spot is on the presents' cell again ([1, 1], pt [1.3, 1.4], x and y swapped flipped). The default's tree does not
// move; its art stands where it did (its foot in the middle of the trunk's column, BuildEvent.foot).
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
const { SkyLogic } = loadWeb('sky-logic')
const { SceneLayout } = loadWeb('scene-layout')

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
const dflt = (events = XMAS) => LayoutBuild.build(LayoutDefault.make(), { events })
const giftOf = B => B.legacy.EVENT_IDLE.spots.find(s => s.act === 'gift') || null
const route = (B, from, to) =>
  SkyLogic.cheapestPath(from, to, (c, n) => B.grid.canStep(c, n, to), B.grid.cost).map(key)
const BOX = ['9,6', '10,6', '9,7', '10,7']
// the builds with the tree standing: the default's, the user's own, the user's flipped (its trunk then 9,6 10,6)
function builds() {
  const flipped = userDoc()
  Object.assign(treeOf(flipped), { f: 1 })
  return {
    default: { B: dflt(), trunk: ['9,6', '9,7'] },
    own: { B: own(userDoc()), trunk: ['9,6', '9,7'] },
    flipped: { B: own(flipped), trunk: ['9,6', '10,6'] },
  }
}

test('the big tree: its box the 4 cells of its 2 x 2, blocking nobody, drawn as its trunk, its art where it was', () => {
  const def = Catalog.get(TREE)
  assert.deepEqual([def.mask, def.block, def.parts], [['##', '##'], 'none', [[0, 0, 1, 2]]])
  for (const f of [0, 1]) assert.equal(Catalog.footprint(def, f).cells.filter(c => c[2] === '#').length, 4)
  assert.deepEqual(EventLogic.TREE_ANCHOR, [9, 6], "the default's, not moved")
  assert.equal(EventLogic.TREE_CELLS, undefined, 'no cells reserved by name')
  assert.equal(EventLogic.block, undefined)
  // its foot: the trunk column's middle, today's TREE_AT for the default's (9, 6); x and y swapped flipped
  assert.deepEqual(BuildEvent.foot({ x: 9, y: 6 }), EventLogic.TREE_AT)
  assert.deepEqual(BuildEvent.foot({ x: 9, y: 6, f: 1 }), [10, 6.5])
  assert.deepEqual(BuildEvent.trunk({ x: 9, y: 6 }), ['9,6', '9,7'])
  assert.deepEqual(BuildEvent.trunk({ x: 9, y: 6, f: 1 }), ['9,6', '10,6'])
  const s = def.spots.find(q => q.act === 'gift')
  assert.deepEqual([s.tile, s.pt, s.front, s.event], [[1, 1], [1.3, 1.4], false, true])
  assert.equal(def.event, 'christmas', 'still the event\'s piece')
  for (const gone of ['DEFAULT_GIFT', 'cover']) assert.equal(BuildEvent[gone], undefined, gone)
})

test('nobody\'s way blocked on its 4 cells, on the default and the user\'s own (flipped too); its node the trunk', () => {
  const id = treeOf(userDoc()).id
  for (const [what, { B }] of Object.entries(builds())) {
    for (const k of BOX) {
      assert.ok(!B.legacy.BLOCK.has(k), `${what}: ${k} not blocked`)
      assert.ok(B.grid.has(k, BuildGrid.PERSON), `${what}: ${k} walked`)
    }
    assert.ok(B.draw.pos.has(id + '#0') && !B.draw.pos.has(id + '#1') && !B.draw.pos.has(id), `${what}: one part`)
    assert.deepEqual(B.draw.issues.filter(q => q.id === id), [], `${what}: no draw issue on the tree`)
    const ev = [...SceneLayout.eventCells(B.legacy)].filter(k => BOX.includes(k))
    assert.deepEqual(ev, [], `${what}: none of its cells the event's`)
  }
  // outside Christmas it is kept hidden: its 4 cells kept for the editor, walked over as before
  const off = own(userDoc(), [])
  assert.deepEqual([...off.hidden.find(h => h.d === TREE).cells].sort(), [...BOX].sort())
  for (const k of BOX) assert.ok(!off.legacy.BLOCK.has(k), 'off: ' + k)
})

test('a route through the corridors\' crossing passes over the tree\'s cells', () => {
  // the default's crossing: along the corridor at y 6 and down the one at x 9..10, the straight way is through it
  for (const [what, { B }] of Object.entries(builds())) {
    const across = route(B, [8, 6], [11, 6]),
      down = route(B, [9, 4], [9, 9])
    assert.ok(across.length && across.some(k => BOX.includes(k)), `${what} across: ${across.join(' ')}`)
    assert.ok(down.length && down.some(k => BOX.includes(k)), `${what} down: ${down.join(' ')}`)
    assert.ok(down.includes('9,6') && down.includes('9,7'), `${what}: over the trunk, ${down.join(' ')}`)
  }
})

test('no goal on the trunk: no place to stand or work, no spot, nobody left there', () => {
  for (const [what, { B, trunk }] of Object.entries(builds())) {
    const L = B.legacy,
      on = c => trunk.includes(key(c))
    for (const s of [...B.spots, ...L.IDLE_SPOTS, ...L.EVENT_IDLE.spots])
      assert.ok(!on(s.tile), `${what}: a spot (${s.act || s.key}) on ${key(s.tile)}`)
    for (const p of B.places.stand) assert.ok(!on(p.tile), `${what}: a place to stand on ${key(p.tile)}`)
    for (const k of trunk) assert.ok(B.standParts.off.includes(k), `${what}: ${k} off the spare cells too`)
    for (const c of SceneLayout.spareOf(L)) assert.ok(!on(c), `${what}: a spare cell on ${key(c)}`)
  }
  // a late spot on the trunk is dropped (BuildSpots off)
  const { BuildSpots } = loadWeb('build-spots')
  const B = dflt(),
    r = BuildSpots.spots([], {
      blocks: { SMOKE: { spots: [] }, WC: { spots: [] }, extra: new Set() },
      island: B.legacy.ISLAND,
      eventIdle: { spots: [{ act: 'x', tile: [9, 6], pt: [9.5, 6.5] }, { act: 'y', tile: [10, 6], pt: [10.5, 6.5] }] },
      off: new Set(['9,6', '9,7']),
    })
  assert.deepEqual(r.idle.filter(s => s.act === 'x' || s.act === 'y').map(s => s.act), ['y'])
})

test('the gift spot is back on the presents\' cell, in the box (flipped turned); the default\'s where it was', () => {
  for (const f of [0, 1]) {
    const d = userDoc()
    if (f) treeOf(d).f = 1
    const B = own(d),
      g = giftOf(B)
    assert.deepEqual([g.tile, g.pt], f ? [[10, 7], [10.4, 7.3]] : [[10, 7], [10.3, 7.4]], 'f ' + f)
    assert.ok(B.grid.has(key(g.tile), BuildGrid.PERSON), 'a person may stand there')
    assert.ok(LayoutReach.ok(B, LayoutReach.of(B), g.tile), 'reached')
  }
  // the same spot outside Christmas (the tree kept hidden); the default's as before 7986461
  assert.deepEqual(giftOf(own(userDoc(), [])).tile, [10, 7])
  const D = giftOf(dflt())
  assert.deepEqual([D.tile, D.pt], [[10, 7], [10.3, 7.4]])
  // the spot's cell is the tree's own: placing there is refused, nothing ever takes it
  assert.equal(LayoutRules.fits(own(userDoc()), { d: 'pot', x: 10, y: 7, f: 0 })[0]?.cls, 'reject')
})

test('reach on the Christmas default: every spot and place reached, nothing lost', () => {
  const B = dflt(),
    R = LayoutReach.of(B)
  for (const s of B.legacy.EVENT_IDLE.spots) assert.ok(LayoutReach.ok(B, R, s.tile), `${s.act} ${key(s.tile)}`)
  for (const s of B.legacy.IDLE_SPOTS) assert.ok(LayoutReach.ok(B, R, s.tile), `${s.act} ${key(s.tile)}`)
  assert.deepEqual(LayoutRules.check(LayoutDefault.make(), B).filter(q => q.code === 'reach.lost'), [])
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

test('placing a piece on any of its 4 cells, or the tree onto one, is refused (fit.overlap)', () => {
  for (const events of [[], XMAS]) {
    const B = own(userDoc(), events)
    for (const [x, y] of [[10, 6], [10, 7], [9, 6], [9, 7]]) {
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
