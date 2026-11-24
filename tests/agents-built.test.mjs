// Who stands where and who is outdoors on a user's own island (GĐ5 FW1, audit-default-leaks M3, L1, L4): the walker a
// layout change is measured by, "outdoors" (cold breath, footprints, the dogs' greeting) and the event's start that
// shoos the dogs read the scene's own floors and church, not the box W x H from the origin nor the default's site.
// The untouched default as before.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb, readWeb } from './web.mjs'
import { town } from '../tools/fixtures/town-layout.js'

const S = loadWeb('office-scene')
const { SceneLayout } = loadWeb('scene-layout')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { EventLandmark } = loadWeb('event-landmark')
const { walker } = loadWeb('office-rebuilt')

const K = (x, y) => x + ',' + y
const floorOf = b => {
  const out = new Set(), { x0, y0, w } = b.grid
  b.shell.level.forEach((l, i) => l >= 0 && out.add(K(x0 + (i % w), y0 + Math.floor(i / w))))
  return out
}
const cells = L => {
  const out = [], { minX, maxX, minY, maxY } = L.ISLAND.bounds
  for (let y = minY - 2; y < maxY + 2; y++) for (let x = minX - 2; x < maxX + 2; x++) out.push([x, y])
  return out
}
// BuildGrid.nav's stand, read from the build: a floor cell off BLOCK, the restroom's floor on WC_WALK, else the lawn
const stand = (L, floor) => (x, y) => {
  const k = K(x, y)
  if (floor.has(k)) return !L.BLOCK.has(k)
  return L.WC.floorSet.has(k) ? L.WC_WALK.has(k) : L.LAWN_WALK.has(k)
}

for (const s of ['s', 'm', 'l'])
  test(`M3 town ${s}: a layout change judges every cell as the walking grid does, floors outside the box included`, () => {
    const b = LayoutBuild.build(town(s), { own: true }), L = b.legacy, floor = floorOf(b)
    const w = walker(L), want = stand(L, floor)
    for (const [x, y] of cells(L)) assert.equal(w(x, y), want(x, y), K(x, y))
    // (the north building's floors lie outside the box from the origin to the door's building)
    const outside = [...floor].filter(k => {
      const [x, y] = k.split(',').map(Number)
      return !(x >= 0 && y >= 0 && x < L.W && y < L.H) && w(x, y)
    })
    assert.ok(outside.length > 20, `${outside.length}`)
  })

test('M3 town s: no cell off the land is standable (the box from the origin reached 2..5, 0)', () => {
  const L = LayoutBuild.build(town('s'), { own: true }).legacy, w = walker(L)
  for (let x = 0; x < L.W; x++) for (let y = 0; y < L.H; y++)
    if (!L.ISLAND.cells.has(K(x, y))) assert.equal(w(x, y), false, K(x, y))
})

test('M3 the default island: the walker as before (the box W x H from the origin is its office)', () => {
  const L = LayoutBuild.build(LayoutDefault.make()).legacy, w = walker(L)
  const old = (x, y) => {
    const k = K(x, y)
    if (x >= 0 && y >= 0 && x < L.W && y < L.H) return !L.BLOCK.has(k)
    return L.WC.floorSet.has(k) ? L.WC_WALK.has(k) : L.LAWN_WALK.has(k)
  }
  for (const [x, y] of cells(L)) assert.equal(w(x, y), old(x, y), K(x, y))
})

test('L1 town s: on the floors is indoors, on the lawn inside the box from the origin is outdoors', () => {
  const b = SceneLayout.take(town('s')).built
  S.adopt(b.legacy)
  const L = b.legacy, floor = floorOf(b)
  assert.equal(S.OWN, true)
  let lawn = 0
  for (const [x, y] of cells(L)) {
    const k = K(x, y)
    assert.equal(S.onFloorAt(x + 0.5, y + 0.5), floor.has(k), k)
    if (floor.has(k)) assert.equal(S.outdoors(x + 0.5, y + 0.5), false, k)
    else if (L.LAWN_WALK.has(k) && x >= 0 && y >= 0 && x < L.W && y < L.H) {
      assert.equal(S.outdoors(x + 0.5, y + 0.5), true, k)
      lawn++
    }
  }
  assert.ok(lawn > 20, `${lawn} lawn cells in the box`)
})

test('L1 the default island: indoors is its office box, as before', () => {
  S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
  assert.equal(S.OWN, false)
  for (const [x, y] of [[0, 0], [26.9, 13.9], [-0.1, 3], [27, 3], [5, 14], [5, -0.5], [12.5, 7.2]])
    assert.equal(S.onFloorAt(x, y), x >= 0 && y >= 0 && x < 27 && y < 14, K(x, y))
})

test('L1 the dogs greet and the snow takes footprints by the floors, not the box from the origin', () => {
  const src = readWeb('office-agents')
  assert.match(src, /OWN \? !onFloorAt\(a\.x, a\.y\) : a\.x >= W \|\| a\.y >= H/)
  assert.match(src, /if \(!onFloorAt\(a\.x, a\.y\)\) SnowLogic\.walkPrint/)
  assert.doesNotMatch(src, /a\.x >= W \|\| a\.y >= H \|\| a\.x < 0/)
})

test("L4 the event's start shoos dogs off the scene's church only; on a user's island without one, off nothing", () => {
  const off = new Set([K(3, 3)])
  assert.equal(EventLandmark.offOf({ off }, true), off)
  assert.equal(EventLandmark.offOf({ off }, false), off)
  assert.equal(EventLandmark.offOf({}, false), EventLandmark.ROAM_OFF)
  assert.equal(EventLandmark.offOf({}, true), null)
  // a dog on the default cathedral's ground of a user's island is left be
  const [x, y] = [...EventLandmark.ROAM_OFF][0].split(',').map(Number)
  const dog = { x: x + 0.5, y: y + 0.5, act: 'sniff', path: [[x + 1, y]], until: 9 }
  EventLandmark.shoo({ roamList: [[0, 0]] }, [dog], EventLandmark.offOf({}, true))
  assert.deepEqual(dog, { x: x + 0.5, y: y + 0.5, act: 'sniff', path: [[x + 1, y]], until: 9 })
  assert.match(readWeb('office'), /EventLandmark\.shoo\([^;]*EventLandmark\.offOf\(EVENT_LAND, SceneLayout\.ownOf\(currentScene\(\)\)\)/s)
})
