// The event is an input of the scene's build (docs/plans/2026-11-20-island-builder-gd1-plan.md, Task 6 step 5; Review
// Focus 3): the page's eventNow builds the scene again from its layout document (web/scene-layout.js) when the event
// comes or goes, and a layout adopted while the event is on is built with it, so the big tree's cells and the
// cathedral's ground stay reserved; nothing is rewritten in place.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.document ??= {
  documentElement: {},
  addEventListener() {},
  createElement: () => ({ width: 0, height: 0, getContext: () => null }),
}
const S = loadWeb('office-scene')
const { buildLegacy } = loadWeb('layout-build')
const { ClaudeOffice } = loadWeb('office')
const { SceneLayout } = loadWeb('scene-layout')
const { EventLogic } = loadWeb('event-logic')
const { EventLandmark } = loadWeb('event-landmark')

const key = (x, y) => x + ',' + y
const XMAS = { key: 'christmas', since: 14 }
const eventNow = (h, event) => {
  h.moment = { event }
  return ClaudeOffice.prototype.eventNow.call(h)
}
// (the big tree's trunk: walked through either way since PO 01/12/2026, the cathedral's ground alone reserved)
const TRUNK = EventLogic.treeTrunk({ x: EventLogic.TREE_ANCHOR[0], y: EventLogic.TREE_ANCHOR[1] })
const isReserved = () =>
  TRUNK.every(k => !S.BLOCK.has(k)) &&
  [...EventLandmark.WALK_OFF].every(k => !S.LAWN_WALK.has(k)) &&
  [...EventLandmark.ROAM_OFF].every(k => !S.DOG_ROAM.has(k) && !S.DOG_ROAM_WINTER.has(k)) &&
  S.DOG_PLACES.roamList.every(c => !EventLandmark.ROAM_OFF.has(key(...c)))
const isFree = () =>
  TRUNK.every(k => !S.BLOCK.has(k)) &&
  [...EventLandmark.WALK_OFF].some(k => S.LAWN_WALK.has(k)) &&
  [...EventLandmark.ROAM_OFF].some(k => S.DOG_ROAM.has(k))

test('the page loads the scene built from its layout document', () => {
  assert.equal(S.currentScene(), SceneLayout.built().legacy)
  assert.ok(isFree())
})

test('event on, a shuffled layout adopted, still reserved; event off, given back; nothing rewritten in place', () => {
  const h = { dogs: [] }
  const before = S.currentScene(), walk = S.LAWN_WALK, block = S.BLOCK
  eventNow(h, XMAS)
  assert.notEqual(S.currentScene(), before, 'a new build is adopted')
  assert.ok(isReserved(), 'on')
  assert.ok(!TRUNK.some(k => block.has(k)) && EventLandmark.WALK_OFF.has([...walk].find(k => EventLandmark.WALK_OFF.has(k))),
    'the old scene\'s sets are untouched')
  // another layout while the event is on: desks moved and added, the way in a tile down, a tree on the east lawn
  const shuffled = structuredClone(SceneLayout.doc())
  shuffled.items.find(i => i.id === 'desk.1').x += 1
  shuffled.items.push({ id: 'i1', d: 'desk', x: 8, y: 1 }, { id: 'i2', d: 'tree', x: 37, y: 6 })
  shuffled.items.find(i => i.d === 'door.exit').at = '0,8,w'
  for (const w of shuffled.walls) if (w.e === '0,7,w') w.e = '0,8,w'
  S.adopt(SceneLayout.use(shuffled).legacy)
  assert.ok(S.BLOCK.has('8,1') && !S.LAWN_WALK.has('37,6') && S.DESKS.length === 17, 'the shuffled layout is in')
  assert.ok(isReserved(), 'still on after the adopt')
  // the same event again: nothing is built
  const now = S.currentScene()
  eventNow(h, XMAS)
  assert.equal(S.currentScene(), now)
  eventNow(h, null)
  assert.ok(isFree(), 'off')
  assert.ok(S.BLOCK.has('8,1'), 'and still the shuffled layout')
})

test('several scenes asking (the world view): the first to see the event builds, the others find it built', () => {
  const a = { dogs: [] }, b = { dogs: [] }
  eventNow(a, XMAS)
  const built = S.currentScene()
  eventNow(b, XMAS)
  assert.equal(S.currentScene(), built)
  assert.ok(isReserved())
  eventNow(a, null)
  eventNow(b, null)
  assert.ok(isFree())
})

test('dogs standing on the cathedral\'s ground are sent off when the event comes', () => {
  const [x, y] = [...EventLandmark.ROAM_OFF][0].split(',').map(Number)
  const dog = { x: x + 0.5, y: y + 0.5, act: 'walk', path: [[x, y]], until: 9, wag: true, partner: null }
  eventNow({ dogs: [dog] }, XMAS)
  assert.ok(!EventLandmark.ROAM_OFF.has(key(Math.floor(dog.x), Math.floor(dog.y))))
  assert.equal(dog.act, 'idle')
  eventNow({ dogs: [] }, null)
})

test('a scene adopted from elsewhere while the event is on (a test\'s buildLegacy()) gets a reserved copy of its own', () => {
  const h = { dogs: [] }
  eventNow(h, XMAS)
  const foreign = buildLegacy(), walk = [...foreign.LAWN_WALK]
  S.adopt(foreign)
  eventNow(h, XMAS)
  assert.notEqual(S.currentScene(), foreign)
  assert.ok(isReserved())
  assert.deepEqual([...foreign.LAWN_WALK], walk, 'the scene handed in is left as it was')
  eventNow(h, null)
  assert.equal(S.currentScene(), foreign, 'and is the one adopted again once the event is off')
  assert.ok(isFree())
})

// One rule for the default (whole-branch review of phase 1): the document never holds an event's items, whichever
// way the default came (the page's load, take(null), a document it could not use); the build adds them while the
// event is on, so the scene shows the big tree and the cathedral all the same.
test('take(null) while Christmas is on: the document has no event items, the scene still has them', () => {
  const { LayoutDefault } = loadWeb('layout-default')
  const { Catalog } = loadWeb('catalog')
  const h = { dogs: [] }
  eventNow(h, XMAS)
  try {
    const eventDefs = it => !!(Catalog.get(it.d) || {}).event
    for (const next of [null, { v: 99, size: 'm', items: [] }]) {
      const { built } = SceneLayout.take(next)
      assert.deepEqual(SceneLayout.doc(), LayoutDefault.make(), JSON.stringify(next))
      assert.equal(SceneLayout.doc().items.filter(eventDefs).length, 0)
      // (the church is no event's since GĐ3 Task 12, but the game still places it in the default while the event is on)
      const pieces = built.items.filter(p => p.def.event || p.def.id === 'block.church')
      assert.deepEqual(pieces.map(p => p.def.id).sort(), ['block.church', 'event.big-tree'])
      S.adopt(built.legacy)
      assert.ok(isReserved(), 'the event\'s cells are taken')
    }
  } finally {
    eventNow(h, null)
  }
  assert.ok(isFree())
  assert.equal(SceneLayout.built().items.filter(p => p.def.event).length, 0, 'and gone with the event')
})
