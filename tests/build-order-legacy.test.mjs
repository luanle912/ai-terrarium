// BuildOrder.legacyZ (web/build-order.js): the priority of each item in the draw-order graph is the depth z phase 1's
// frame pushes for it. Pinned here against the page's own loops on the default (and the Christmas build for the event
// items): the desks (deskItems), the pots and the shelf (their nodes' own pieces, staticDraw), the island's sprites (renderProps:
// trees, bushes, lamps, the bench, the pavilion), the pantry (pantryItems, PantryItems.depths), the kennels
// (doghouseItems), the igloo (bearItems), and for the smoking corner and the restroom the first and smallest z of the
// many their loops push. What no loop pushes has none (null): the stairs, the blockers, the low decor, the scenery,
// what hangs on a wall, a hidden item.
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

loadI18n('vi')
globalThis.React ??= { createElement: () => null, Component: class {} }
// a canvas that takes every call and answers each with itself
const nop = new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4) : nop),
  apply: () => nop,
  set: () => true,
})
globalThis.document ??= {
  documentElement: {},
  addEventListener() {},
  createElement: () => ({ width: 0, height: 0, getContext: () => nop }),
}

const S = loadWeb('office-scene')
const { ClaudeOffice } = loadWeb('office')
for (const f of ['office-draw', 'office-draw-furniture', 'office-draw-doghouse', 'office-draw-smoking',
  'office-draw-restroom', 'office-draw-bears'])
  loadWeb(f)
const { sceneItems } = loadWeb('office-draw-items')
const { staticDraw, OWN } = loadWeb('office-draw-static')
const { officeG } = loadWeb('office-util')
const { renderProps } = loadWeb('sky-island')
const { AssetsStage } = loadWeb('assets-stage')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { BuildOrder } = loadWeb('build-order')
const { EventLogic } = loadWeb('event-logic')
const { EventLandmark } = loadWeb('event-landmark')

const B = LayoutBuild.build(LayoutDefault.make())
const zOf = BuildOrder.legacyZ(B.items)
const of = id => zOf(B.byId.get(id))
const office = () =>
  Object.assign(Object.create(ClaudeOffice.prototype), {
    agents: [],
    dogs: [],
    propLit: null,
    bears: [{ away: true }],
    bearWorld: { igloo: true },
  })
const G = () => Object.assign(officeG(nop, S.P, S.THEMES.day), { ctx: nop, th: S.THEMES.day, t: 1.5, df: 1 })
const pushed = run => {
  const items = []
  run(items)
  return items.map(i => i.z)
}

test('legacyZ is the z the frame pushes for every item of the default', () => {
  S.adopt(B.legacy)
  const by = d => B.items.filter(p => p.def.id === d && !p.it.hide)
  const seen = new Set()
  const pin = (p, z, what) => {
    assert.equal(zOf(p), z, `${p.it.id} (${what})`)
    seen.add(p.it.id)
  }
  // the desks, in desk order
  pushed(it => office().deskItems(G(), it)).forEach((z, i) => pin(by('desk')[i], z, 'deskItems'))
  // the pots and the shelf, as staticDraw gives their nodes their own pieces (the z phase 1's static list sorted
  // them by: a pot at its cell's middle, the shelf at its cell)
  const none = { items: B.items, desks: [], pots: [], shelves: [], houses: [] }
  const st = staticDraw(B.draw, B.grid, [], [], () => false, none).own.flatMap(l => l || [])
  const pots = st.filter(e => e.g === OWN.POT), shelves = st.filter(e => e.g === OWN.SHELF)
  for (const p of by('pot')) pin(p, pots.find(e => e.o.x === p.it.x + 0.5 && e.o.y === p.it.y + 0.5).z, 'pots')
  shelves.forEach((e, i) => pin(by('shelf')[i], e.z, 'shelf'))
  // the island's sprites: each at its item's cell
  const env = { ...AssetsStage.envOf({ light: 'day' }), block: { W: B.legacy.W, H: B.legacy.H } }
  const props = renderProps(B.island, B.frame, 1, env)
  for (const d of ['tree', 'bush', 'lamp', 'bench', 'pavilion'])
    for (const p of by(d)) {
      const s = props.filter(q => q.x === p.it.x && q.y === p.it.y)
      assert.equal(s.length, 1, p.it.id)
      pin(p, s[0].z, 'renderProps')
    }
  // the pantry: pantryItems pushes the pieces it has art for, in sceneItems' order
  const zs = pushed(it => office().pantryItems(G(), it))
  // (sceneItems' pieces are the document's pantry items, in order; each has art in the default)
  const pantry = B.items.filter(p => p.def.id.startsWith('pantry.') && !p.it.hide)
  assert.ok(sceneItems().pantry.every(q => q.it))
  assert.equal(zs.length, pantry.length)
  pantry.forEach((p, i) => pin(p, zs[i], 'pantryItems'))
  // the kennels (doghouseItems pushes them first, in order), the igloo, and the smallest of the corner's pushes
  const dog = pushed(it => office().doghouseItems(G(), it, 0, 10, 0))
  by('block.kennel').forEach((p, i) => pin(p, dog[i], 'doghouseItems'))
  const igloo = pushed(it => office().bearItems(G(), it, 10))
  pin(by('igloo')[0], igloo[0], 'bearItems')
  pin(by('block.smoking')[0], Math.min(...pushed(it => office().smokingItems(G(), it, 0))), 'smokingItems')
  pin(by('block.restroom')[0], Math.min(...pushed(it => office().restroomItems(G(), it, 0))), 'restroomItems')
  // and nothing else has one
  for (const p of B.items) if (!seen.has(p.it.id)) assert.equal(zOf(p), null, `${p.it.id} is in no sorted list today`)
})

test("the Christmas event's items: the big tree at TREE_AT, the cathedral at its site's z", () => {
  const X = LayoutBuild.build(LayoutDefault.make(), { events: ['christmas'] })
  const z = BuildOrder.legacyZ(X.items)
  assert.equal(z(X.byId.get('xmas-tree')), EventLogic.TREE_AT[0] + EventLogic.TREE_AT[1] + 0.02)
  assert.equal(z(X.byId.get('church')), EventLandmark.SITE.z)
  assert.equal(of('stairs.east'), null)
})

test('the restroom and the smoking corner: a node per entry their loops push, with that z, in that order', () => {
  S.adopt(B.legacy)
  const tiles = id => B.draw.nodes.filter(n => n.id.startsWith(id + '#')).sort((a, b) => a.ins - b.ins).map(n => n.z)
  assert.deepEqual(tiles('wc'), pushed(it => office().restroomItems(G(), it, 0)))
  assert.deepEqual(tiles('smoke'), pushed(it => office().smokingItems(G(), it, 0)))
  assert.equal(tiles('wc').length, 40)
  assert.equal(tiles('smoke').length, 12)
})
