// PO 01/12/2026 ("con deer cho vô sự kiện nhé, user add mới xuất hiện"): the Christmas reindeer are an item the user
// places (event.reindeer, "Tuần lộc"), not three the game puts round the user's own island by itself. A placed one is
// a home: its reindeer grazes round it within EventCritters.RANGE and comes back, and looks up at a dog close by, as
// today's three do round theirs. It shows and can be placed while Christmas is on (its `when`); out of the event it
// stays in the document, hidden, holding its cell, and nothing is drawn. The untouched default keeps today's three; a
// Build opened on it at Christmas seeds them as reindeer items on today's cells (BuildEvent.reindeer), as R6 did for
// the snowmen.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }

const S = loadWeb('office-scene')
const { Catalog } = loadWeb('catalog')
const { ItemPaint } = loadWeb('item-paint')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutOps } = loadWeb('layout-ops')
const { EditInventory } = loadWeb('edit-inventory')
const { EventCritters: E } = loadWeb('event-critters')
const { BuildEvent } = loadWeb('build-event')
const { Theme } = loadWeb('theme')
const { Moment } = loadWeb('moment')
const { I18n } = loadWeb('i18n')
loadWeb('office-draw')
loadWeb('office-draw-critters')

const ID = 'event.reindeer'
const XMAS = ['christmas', 'winter']
const rejects = list => list.filter(q => q.cls === 'reject').map(q => q.code)
const mine = () => structuredClone(LayoutDefault.make())
const build = (doc, events, own = true) => LayoutBuild.build(doc, { events, own })
// today's three homes on the default (EventCritters.homes: furthest back, furthest east, furthest west and front)
const TODAY = [[8, -16], [40, 0], [2, 21]]
const LOOK = Theme.resolve(Moment.at({ date: new Date(2026, 11, 20, 12), now: new Date(2026, 11, 20, 12).getTime(),
  seasonChoice: 'auto', eventChoice: 'auto', df: 1, snow: 0.8 }))
const seeded = (a = 7) => () => {
  a = (a + 0x6d2b79f5) | 0
  let t = Math.imul(a ^ (a >>> 15), 1 | a)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const world = (places, over) =>
  ({ ...places, look: LOOK, frozen: true, calm: false, now: 0, rand: seeded(), dogs: [], ...over })
const deerOf = list => list.filter(c => c.kind === 'reindeer')
// the lawn cells the rules take a reindeer on, scanning from (x0, y0), at least `gap` apart
function lawnCells(doc, n = 1, gap = 6, x0 = -10, y0 = 14) {
  const b = build(doc, XMAS), out = []
  for (let y = y0; y < y0 + 30 && out.length < n; y++)
    for (let x = x0; x < x0 + 40 && out.length < n; x++)
      if (!LayoutRules.fits(b, { d: ID, x, y }).length && out.every(([a, c]) => Math.hypot(a - x, c - y) >= gap))
        out.push([x, y])
  if (out.length < n) throw new Error('no lawn for a reindeer')
  return out
}
const withDeer = (doc, cells) => {
  const ids = []
  for (const [x, y] of cells) {
    const r = LayoutOps.addItem(doc, { d: ID, x, y })
    doc = r.doc
    ids.push(r.id)
  }
  return { doc, ids }
}
const cardOf = (gs, d) => gs.flatMap(g => g.items.map(c => ({ ...c, g: g.id }))).find(c => c.def.id === d)

test('the definition: one lawn cell off the paths, movable, in the event group, up to three, Christmas only', () => {
  const d = Catalog.get(ID)
  assert.ok(d, 'registered')
  assert.deepEqual([d.size, d.mask, d.ground, d.layer], [[1, 1], ['#'], 'grass', 'stand'])
  assert.equal(d.block, 'none', 'it blocks nobody\'s way: a home on the lawn')
  assert.deepEqual(d.rules, ['off-path'])
  assert.equal(d.movable, true)
  assert.equal(d.group, 'event')
  assert.equal(d.event, null, 'the game never places it')
  assert.deepEqual(d.when, ['christmas'])
  assert.equal(d.max, 3)
  assert.equal(d.asset, 'animals.reindeer')
  assert.ok(ItemPaint.get(ID), 'its painter: the inventory card\'s picture')
  assert.deepEqual(Catalog.problems(), [])
  assert.equal(Catalog.shownIn(d, ['christmas']), true)
  assert.equal(Catalog.shownIn(d, ['winter']), false, 'winter alone is no Christmas')
  assert.equal(Catalog.shownIn(d, []), false)
})

test('its name in the 7 tables', () => {
  const { CatalogNames } = loadWeb('catalog-names')
  const want = { vi: 'Tuần lộc', en: 'Reindeer', es: 'Reno', ja: 'トナカイ', ko: '순록', zh: '驯鹿', th: 'กวางเรนเดียร์' }
  try {
    for (const [lang, name] of Object.entries(want)) {
      I18n.setLang(lang, { persist: false })
      assert.equal(CatalogNames.name(ID), name, lang)
    }
  } finally {
    I18n.setLang('en', { persist: false })
  }
})

test('the inventory: in the Event tab at Christmas, with a picture; not in summer; held out of it, greyed', () => {
  const doc = mine()
  const xmas = cardOf(EditInventory.groups({ doc, events: XMAS }), ID)
  assert.equal(xmas.g, 'event')
  assert.equal(xmas.why, null)
  assert.equal(xmas.max, 3)
  const winter = cardOf(EditInventory.groups({ doc, events: ['winter'] }), ID)
  assert.equal(winter.why.code, 'event.hidden', 'winter without the event: hidden until Christmas')
  const summer = EditInventory.groups({ doc, events: [] })
  assert.ok(!summer.some(g => g.id === 'event'), 'no Event tab in summer for an island with no event piece')
  const held = withDeer(doc, lawnCells(doc)).doc
  const c = cardOf(EditInventory.groups({ doc: held, events: [] }), ID)
  assert.deepEqual(c.why, { code: 'event.hidden', args: { event: 'christmas' } })
  assert.equal(c.n, 1)
})

test('EventCritters drives the reindeer from the item homes: each grazes round its own and comes back', () => {
  const homes = [[3, 20], [12, 22]]
  const w = world(S.CRITTER_PLACES, { only: 'reindeer', deer: homes })
  assert.deepEqual(E.homes(w), homes)
  assert.equal(E.wanted(w).reindeer, 2)
  const list = E.create(w)
  assert.deepEqual(deerOf(list).map(c => c.home), homes)
  assert.deepEqual(deerOf(list).map(c => c.red), [true, false], 'the first has the red nose')
  const far = [0, 0]
  for (let i = 0; i < 4000; i++) {
    E.step(list, w, 0.1)
    for (const c of deerOf(list)) {
      const d = Math.hypot(c.x - 0.5 - c.home[0], c.y - 0.5 - c.home[1])
      far[c.id] = Math.max(far[c.id], d)
      assert.ok(d <= E.RANGE + 0.75, 'never strays past RANGE')
    }
  }
  assert.ok(far.every(d => d > 0.5), 'each walked off its home: ' + far)
  // a dog close by: it looks up at it
  const c = deerOf(list)[0]
  w.dogs = [{ x: c.x + 1, y: c.y }]
  E.step(list, w, 0.1)
  assert.equal(c.act, 'look')
  w.dogs = []
  // more than three: the first three
  assert.equal(E.homes({ ...w, deer: [[1, 1], [2, 2], [3, 3], [4, 4]] }).length, 3)
  // the items moved: the reindeer go to their new homes
  w.deer = [[12, 22]]
  E.step(list, w, 0.1)
  assert.deepEqual(deerOf(list).map(c => c.home), [[12, 22]])
})

test('a user\'s own island with no reindeer item has no reindeer at 12-20, in the island and the world views', () => {
  for (const doc of [mine(), LayoutDefault.blank('s'), LayoutDefault.blank('l')]) {
    const pl = build(doc, XMAS).legacy.CRITTER_PLACES
    assert.deepEqual(pl.deer, [], doc.size)
    assert.equal(E.wanted(world(pl)).reindeer, 0, doc.size)
    assert.equal(E.wanted(world(pl, { only: 'reindeer' })).reindeer, 0, doc.size + ' (another island of the world)')
    assert.deepEqual(deerOf(E.create(world(pl))), [])
  }
})

test('the untouched default keeps today\'s three at 12-20', () => {
  const b = build(LayoutDefault.make(), XMAS, false)
  assert.ok(!('deer' in b.legacy.CRITTER_PLACES), 'no homes given: the game picks them')
  assert.deepEqual(E.homes({ ...b.legacy.CRITTER_PLACES }), TODAY)
  assert.deepEqual(E.homes({ ...S.CRITTER_PLACES }), TODAY, 'the page\'s scene')
  const list = E.create(world(S.CRITTER_PLACES))
  assert.deepEqual(deerOf(list).map(c => c.home), TODAY)
  assert.ok(!LayoutDefault.make().items.some(it => it.d === ID), 'no reindeer item in the default document')
})

test('placed at Christmas: built, its reindeer there; out of it kept hidden in the document, none about', () => {
  const doc0 = mine(), cells = lawnCells(doc0, 2)
  const before = build(doc0, XMAS)
  const { doc, ids } = withDeer(doc0, cells)
  const b = build(doc, XMAS)
  assert.deepEqual(ids.map(id => !!b.items.find(p => p.it.id === id)), [true, true], 'built')
  assert.deepEqual(rejects(LayoutRules.check(doc, b, {})), [])
  assert.deepEqual(b.legacy.CRITTER_PLACES.deer, cells)
  assert.deepEqual([...b.legacy.LAWN_WALK].sort(), [...before.legacy.LAWN_WALK].sort(), 'blocks nobody\'s way')
  assert.deepEqual(deerOf(E.create(world(b.legacy.CRITTER_PLACES))).map(c => c.home), cells)
  // winter with no event, and summer: hidden, still in the document, none about
  for (const ev of [['winter'], []]) {
    const h = build(doc, ev)
    assert.deepEqual(h.hidden.map(q => q.id).sort(), [...ids].sort(), ev.join())
    assert.ok(!h.items.some(p => p.def.id === ID))
    assert.deepEqual(h.legacy.CRITTER_PLACES.deer, [])
    assert.ok(!h.draw.nodes.some(n => n.ref && n.ref.it && n.ref.it.d === ID), 'not drawn')
  }
  assert.equal(doc.items.filter(it => it.d === ID).length, 2)
})

test('placement: refused on water, a floor, a trail and another item, and a fourth one', () => {
  const doc = mine(), b = build(doc, XMAS)
  const f = b.legacy.shell.floors[0]
  assert.deepEqual(rejects(LayoutRules.fits(b, { d: ID, x: f.x, y: f.y })), ['fit.ground'], 'a floor')
  const path = [...b.island.paths.cells].map(k => k.split(',').map(Number))
    .find(([x, y]) => !rejects(LayoutRules.fits(b, { d: 'bush', x, y })).length)
  assert.deepEqual(rejects(LayoutRules.fits(b, { d: ID, x: path[0], y: path[1] })), ['fit.ground'], 'a path')
  const bush = doc.items.find(it => it.d === 'bush')
  assert.ok(rejects(LayoutRules.fits(b, { d: ID, x: bush.x, y: bush.y })).includes('fit.overlap'), 'another item')
  const cells = lawnCells(doc, 4, 3)
  const three = withDeer(doc, cells.slice(0, 3)).doc
  const [x, y] = cells[3]
  assert.ok(rejects(LayoutRules.fits(build(three, XMAS), { d: ID, x, y })).includes('limit.item'), 'a fourth')
})

test('a hidden reindeer holds its cell: no floor, path tile or item over it out of the event', () => {
  const doc0 = mine(), [[x, y]] = lawnCells(doc0)
  const { doc, ids: [id] } = withDeer(doc0, [[x, y]])
  const b = build(doc, ['winter'])
  assert.deepEqual(b.hidden.map(h => h.id), [id])
  const shell = (kind, rect) => LayoutRules.fitsShell(b, { kind, rect }).filter(q => q.code === 'fit.hidden')
  assert.deepEqual(shell('floor', [x - 1, y - 1, x + 2, y + 2]).map(q => q.cells), [[[x, y]]], 'a floor over it')
  assert.equal(shell('path', [x - 1, y, x + 2, y + 1]).length, 1, 'a path over it')
  assert.deepEqual(shell('path', [x + 1, y, x + 3, y + 1]), [], 'beside it')
  assert.ok(rejects(LayoutRules.fits(b, { d: 'bush', x, y })).includes('fit.overlap'), 'an item on it')
  const tiles = { ...doc, paths: [...doc.paths, { id: 'pz', k: 'tiles', y, x: x - 1, n: 3, st: 'stone' }] }
  const off = LayoutRules.check(tiles, build(tiles, []), {}).filter(q => q.code === 'fit.hidden')
  assert.deepEqual(off.map(q => [q.cls, q.id, q.cells]), [['reject', id, [[x, y]]]])
})

test('BuildEvent.reindeer: the default\'s three as items on today\'s cells at 12-20; none at 07-20', () => {
  const b = build(LayoutDefault.make(), XMAS, false)
  const deer = BuildEvent.reindeer(b, XMAS)
  assert.deepEqual(deer.map(it => [it.d, it.x, it.y]), TODAY.map(c => [ID, ...c]))
  assert.equal(new Set(deer.map(it => it.id)).size, 3)
  assert.ok(deer.every(it => !LayoutDefault.make().items.some(q => q.id === it.id)), 'ids of their own')
  assert.deepEqual(BuildEvent.reindeer(build(LayoutDefault.make(), [], false), []), [], '07-20: none')
  assert.deepEqual(BuildEvent.reindeer(b, ['winter']), [], 'winter without the event: none')
  // on the user's own copy they pass the rules and the reindeer live on the same homes
  const doc = { ...LayoutDefault.make(), items: [...LayoutDefault.make().items, ...deer] }
  const own = build(doc, XMAS)
  assert.deepEqual(rejects(LayoutRules.check(doc, own, {})), [])
  assert.deepEqual(own.legacy.CRITTER_PLACES.deer, TODAY)
  assert.deepEqual(deerOf(E.create(world(own.legacy.CRITTER_PLACES))).map(c => c.home), TODAY)
})
