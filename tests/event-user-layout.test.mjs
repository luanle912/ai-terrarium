// The event in a user's own layout (docs/plans/2026-11-20-island-builder-gd2-plan.md, Task 7; spec 10 and 12.2): the
// untouched default (layout null) keeps today's event, the game placing the big tree and the cathedral itself and
// taking their cells by name; a user's own document gets nothing by itself. An event item it holds stands, and blocks
// its own mask, only while its event is on; while it is off the item is in built.hidden and its cells are walked over.
// Also B13 (tests/event-landmark.test.mjs: its bfs ran over the scene's grid, which reserve() never touches): routes
// over a build show the reserved cells crossed with the event off and gone round with it on.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadSkyLogic } from './load-sky-logic.mjs'

const SkyLogic = loadSkyLogic()
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { SceneLayout } = loadWeb('scene-layout')
const { EventLandmark } = loadWeb('event-landmark')
const { Catalog } = loadWeb('catalog')

const XMAS = ['christmas']
const key = c => c[0] + ',' + c[1]
// a route over a build's own grid, as bfs() paths over the adopted scene's (web/office-util.js)
const route = (B, from, to) =>
  SkyLogic.cheapestPath(from, to, (c, n) => B.grid.canStep(c, n, to), B.grid.cost).map(key)
// the cathedral's foot and bed
const SITE_CELLS = [...EventLandmark.WALK_OFF]
// the event's pieces: the big tree, and the church the game places in the default while the event is on (no event's
// since GĐ3 Task 12: a user's own stands all year, tests/church-item.test.mjs)
const piece = d => !!Catalog.get(d).event || d === 'block.church'
const isEvent = p => piece(p.def.id)
const sets = L =>
  Object.fromEntries(
    ['BLOCK', 'LAWN_WALK', 'LAWN_WALK_ALL', 'DOG_ROAM', 'DOG_ROAM_WINTER'].map(k => [k, [...L[k]].sort()]),
  )
const userDoc = (events = []) => structuredClone(LayoutDefault.make({ events }))
// a route across the tree's cells (corridor crossing) and one across the cathedral's foot (back lawn)
// the default's big tree's trunk (EventLogic.treeTrunk at TREE_ANCHOR): walked through since PO 01/12/2026
const TRUNK = ['9,6', '9,7']
const TREE_WAY = [[8, 6], [11, 6]],
  SITE_WAY = [[18, -9], [23, -9]]

test('"back to default" holds no event item; the Christmas default holds the two the game places', () => {
  assert.equal(LayoutDefault.make().items.filter(it => piece(it.d)).length, 0)
  assert.deepEqual(
    userDoc(XMAS).items.filter(it => piece(it.d)).map(it => it.d).sort(),
    ['block.church', 'event.big-tree'],
  )
})

test('layout null, Christmas on: as today, the big tree and the cathedral stand and take their cells by name', () => {
  SceneLayout.sceneFor(SceneLayout.build().legacy, XMAS)
  const { built, why } = SceneLayout.take(null)
  assert.equal(why, null)
  assert.equal(SceneLayout.own(), false)
  const L = built.legacy
  assert.deepEqual(built.items.filter(isEvent).map(p => p.def.id).sort(), ['block.church', 'event.big-tree'])
  assert.deepEqual(built.hidden, [])
  for (const k of TRUNK) assert.ok(!L.BLOCK.has(k), k + ': the tree blocks nobody')
  for (const k of EventLandmark.WALK_OFF) assert.ok(!L.LAWN_WALK.has(k), k)
  for (const k of EventLandmark.ROAM_OFF) assert.ok(!L.DOG_ROAM.has(k), k)
  assert.ok(L.EVENT_IDLE.spots.some(s => s.act === 'gift'), 'the spot by the tree')
  assert.ok(SceneLayout.stands(built, 'event.big-tree') && SceneLayout.stands(built, 'block.church'))
  assert.deepEqual([...SceneLayout.eventCells(built)].sort(), [...SITE_CELLS].sort())
  // the very build the default always had
  assert.deepEqual(sets(L), sets(LayoutBuild.build(LayoutDefault.make(), { events: XMAS }).legacy))
  SceneLayout.sceneFor(L, [])
})

test("a user's own layout with no event item, Christmas on: no big tree, no cathedral, no cell blocked more", () => {
  const off = LayoutBuild.build(userDoc(), { own: true }),
    on = LayoutBuild.build(userDoc(), { events: XMAS, own: true })
  assert.deepEqual(on.items.filter(isEvent), [])
  assert.deepEqual(on.hidden, [])
  assert.deepEqual(sets(on.legacy), sets(off.legacy), 'the same cells walked, blocked and roamed')
  for (const k of TRUNK) assert.ok(!on.legacy.BLOCK.has(k), k)
  for (const k of EventLandmark.WALK_OFF) assert.ok(on.legacy.LAWN_WALK.has(k), k)
  assert.ok(route(on, ...TREE_WAY).includes('9,6'), 'people walk where the tree would be')
  assert.ok(route(on, ...SITE_WAY).some(k => EventLandmark.WALK_OFF.has(k)), 'and over the cathedral\'s ground')
  // the spot by the big tree is the tree's: gone with it; the event's other spots stay, last
  assert.deepEqual(on.legacy.EVENT_IDLE.spots.map(s => s.act), ['snowball', 'snowball', 'snowman', 'skate'])
  assert.deepEqual(on.spots.slice(-4).map(s => s.key), ['event#0', 'event#1', 'event#2', 'event#3'])
  assert.equal(SceneLayout.stands(on, 'event.big-tree'), false)
  assert.equal(SceneLayout.stands(on, 'block.church'), false)
  assert.equal(SceneLayout.eventCells(on).size, 0)
})

// (GĐ3 Task 12: the church is no event's, it stands while the event is off too; the big tree is hidden then)
test("a user's own layout holding the event's items: hidden and walked over while it is off, standing while on", () => {
  const doc = userDoc(XMAS),
    off = LayoutBuild.build(doc, { own: true }),
    on = LayoutBuild.build(doc, { events: XMAS, own: true })
  const tree = doc.items.find(it => it.d === 'event.big-tree'),
    church = doc.items.find(it => it.d === 'block.church')
  // off: the tree not built, blocking nothing, its cells kept; the church standing
  assert.deepEqual(off.items.filter(isEvent).map(p => p.it.id), [church.id])
  assert.deepEqual(
    off.hidden.map(h => [h.id, h.d]),
    [[tree.id, 'event.big-tree']],
  )
  // (the user's own tree: its whole 2 x 2 since PO 01/12/2026, the default's trunk cells and the two in front)
  const BOX = ['9,6', '10,6', '9,7', '10,7']
  assert.deepEqual(off.hidden[0].cells, BOX)
  for (const k of BOX) assert.ok(!off.legacy.BLOCK.has(k), k)
  for (const k of EventLandmark.WALK_OFF) assert.ok(!off.legacy.LAWN_WALK.has(k), k)
  for (const k of EventLandmark.ROAM_OFF) assert.ok(!off.legacy.DOG_ROAM.has(k), k)
  assert.ok(route(off, ...TREE_WAY).includes('9,6'))
  assert.ok(!route(off, ...SITE_WAY).some(k => EventLandmark.WALK_OFF.has(k)))
  const churchOnly = userDoc()
  churchOnly.items.push(church)
  assert.deepEqual(sets(off.legacy), sets(LayoutBuild.build(churchOnly, { own: true }).legacy), 'as with no tree')
  // on: built, blocking nobody (PO 01/12/2026: people walk through it)
  assert.deepEqual(on.hidden, [])
  assert.deepEqual(on.items.filter(isEvent).map(p => p.it.id), [tree.id, church.id])
  for (const k of BOX) assert.ok(!on.legacy.BLOCK.has(k), k)
  for (const k of EventLandmark.WALK_OFF) assert.ok(!on.legacy.LAWN_WALK.has(k) && !on.legacy.DOG_ROAM.has(k), k)
  const a = route(on, ...TREE_WAY),
    b = route(on, ...SITE_WAY)
  assert.ok(a.length && a.includes('9,6'), a.join(' '))
  assert.ok(b.length && !b.some(k => EventLandmark.WALK_OFF.has(k)), b.join(' '))
  assert.ok(SceneLayout.stands(on, 'event.big-tree') && SceneLayout.stands(on, 'block.church'))
  // (the cells the event's coming or going changes: none, the tree blocks nobody; the church's stay taken all year)
  assert.deepEqual([...SceneLayout.eventCells(on)], [])
  assert.equal(SceneLayout.stands(off, 'event.big-tree'), false)
  assert.equal(SceneLayout.stands(off, 'block.church'), true)
  // the spots are the same either way (the event toggles without layoutAdopted): the tree's spot kept, last
  assert.deepEqual(
    on.spots.map(s => s.key),
    off.spots.map(s => s.key),
  )
  assert.equal(on.legacy.EVENT_IDLE.spots.at(-1).act, 'gift')
})

test("a user's big tree stands on its own cells, not the default's", () => {
  const doc = userDoc(XMAS),
    tree = doc.items.find(it => it.d === 'event.big-tree')
  doc.items = doc.items.filter(it => it.d !== 'block.church')
  const blocked = LayoutBuild.build(userDoc(), { own: true }).legacy.BLOCK
  // the next free pair of cells along the corridor
  let x = 12
  while (blocked.has(x + ',6') || blocked.has(x + ',7')) x++
  tree.x = x
  const B = LayoutBuild.build(doc, { events: XMAS, own: true }),
    on = B.legacy
  // (it blocks nobody: its gift spot on its own presents' cell, nobody's place on its own trunk)
  assert.deepEqual(on.EVENT_IDLE.spots.find(s => s.act === 'gift').tile, [x + 1, 7])
  assert.ok(!B.places.stand.some(p => p.tile[0] === x && (p.tile[1] === 6 || p.tile[1] === 7)))
  assert.ok(B.places.stand.some(p => p.tile.join(',') === '9,6'), 'the default\'s trunk a place again')
  for (const k of TRUNK) assert.ok(!on.BLOCK.has(k), k)
  for (const k of EventLandmark.WALK_OFF) assert.ok(on.LAWN_WALK.has(k), `${k}: no cathedral, nothing reserved`)
})

test('the page: a document of the server\'s is the user\'s own and keeps being one across the event', () => {
  const { built } = SceneLayout.take(userDoc())
  assert.equal(SceneLayout.own(), true)
  assert.equal(built.legacy.own, true)
  const next = SceneLayout.sceneFor(built.legacy, XMAS)
  assert.ok(next && next.own, 'built again as the user\'s own')
  assert.equal(next.items.filter(isEvent).length, 0)
  for (const k of TRUNK) assert.ok(!next.BLOCK.has(k), k)
  const back = SceneLayout.sceneFor(next, [])
  assert.ok(back.own)
  // a debug document handed in through use() is not the server's: today's event
  SceneLayout.sceneFor(back, XMAS)
  const used = SceneLayout.use(userDoc())
  assert.equal(SceneLayout.own(), false)
  assert.deepEqual(used.items.filter(isEvent).map(p => p.def.id).sort(), ['block.church', 'event.big-tree'])
  // and null takes the default back
  SceneLayout.take(userDoc())
  SceneLayout.take(null)
  assert.equal(SceneLayout.own(), false)
  SceneLayout.sceneFor(SceneLayout.built().legacy, [])
})

// Phase 1 review (minor): the default's event pieces were left out when the document had ANY item of the same id.
test("the default's event pieces are left out only for one of their own definition, not for an id another uses", () => {
  const doc = userDoc()
  doc.items.push({ id: 'church', d: 'tree', x: 37, y: 6 }, { id: 'xmas-tree', d: 'bush', x: 37, y: 9 })
  const B = LayoutBuild.build(doc, { events: XMAS })
  const ev = B.items.filter(isEvent).map(p => [p.it.id, p.def.id])
  assert.deepEqual(ev, [
    ['xmas-tree.2', 'event.big-tree'],
    ['church.2', 'block.church'],
  ])
  assert.equal(B.byId.get('church').def.id, 'tree')
  assert.equal(B.byId.get('church.2').def.id, 'block.church')
  assert.equal(B.byId.size, B.items.length, 'every id once')
  // one of their own definition already there: none added
  const has = userDoc()
  has.items.push({ id: 'mine', d: 'block.church', x: 19, y: -11 })
  assert.deepEqual(
    LayoutBuild.build(has, { events: XMAS }).items.filter(isEvent).map(p => p.it.id),
    ['mine', 'xmas-tree'],
  )
  // a scene from elsewhere's draw order adds them the same way (scene-layout.js withEvents)
  assert.deepEqual(
    LayoutBuild.eventAdds(doc.items, XMAS).map(it => it.id),
    ['xmas-tree.2', 'church.2'],
  )
})

// B13: the bfs assertions of tests/event-landmark.test.mjs pass with or without reserve() (it rewrites LAWN_WALK, the
// scene's grid people path over does not follow). Here over builds: the route crosses the reserved cells with the
// event off and goes round them with it on. The big tree reserves none since PO 01/12/2026: crossed either way.
test("B13: in the default, routes cross the cathedral's cells with the event off, never with it on; the tree's both",
  () => {
    const off = LayoutBuild.build(LayoutDefault.make()),
      on = LayoutBuild.build(LayoutDefault.make(), { events: XMAS })
    const t0 = route(off, ...TREE_WAY),
      t1 = route(on, ...TREE_WAY),
      s0 = route(off, ...SITE_WAY),
      s1 = route(on, ...SITE_WAY)
    assert.ok(t0.some(k => TRUNK.includes(k)), `off, through the tree's cells: ${t0.join(' ')}`)
    assert.ok(t1.some(k => TRUNK.includes(k)), `on, through them too: ${t1.join(' ')}`)
    assert.ok(s0.some(k => EventLandmark.WALK_OFF.has(k)), `off, through the site: ${s0.join(' ')}`)
    assert.ok(s1.length && !s1.some(k => EventLandmark.WALK_OFF.has(k)), `on, round it: ${s1.join(' ')}`)
    // and from the door to every event spot, never across the reserved cells
    for (const s of on.legacy.EVENT_IDLE.spots) {
      const way = route(on, on.legacy.DOOR.tile, s.tile)
      assert.ok(way.length > 0, s.act)
      for (const k of way)
        assert.ok(!EventLandmark.WALK_OFF.has(k), `${s.act}: ${k}`)
    }
  })
