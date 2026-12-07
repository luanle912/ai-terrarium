// The places worked out from the lawn on a user's own island (GĐ5 FW1, audit-default-leaks H2, M2, L2, L5): the fates'
// and the arrivals' lawn, the dogs' lawn, the snowball pitch and the land's outdoor spots follow the scene's own
// buildings, not the box W x H from the origin (legacy W, H: the far corner of the door's building measured from 0, 0)
// nor the default office's spots. The untouched default keeps its places.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { town } from '../tools/fixtures/town-layout.js'

const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')

const K = (x, y) => x + ',' + y
const rows = (x0, y0, x1, y1, st, lv) => Array.from({ length: y1 - y0 }, (_, i) => ({ y: y0 + i, x: x0, n: x1 - x0, st, lv }))
// a small island with one flat building away from the origin, no door
const AWAY = {
  ...LayoutDefault.blank('s'),
  floors: rows(18, 5, 24, 9, 'tile', 0),
  critters: { dogs: 2, bears: 0, birds: false },
}
const own = doc => LayoutBuild.build(doc, { own: true })
const floorOf = b => {
  const out = new Set(), { x0, y0, w } = b.grid
  b.shell.level.forEach((l, i) => l >= 0 && out.add(K(x0 + (i % w), y0 + Math.floor(i / w))))
  return out
}
const span = cells => {
  const xs = cells.map(c => c[0]), ys = cells.map(c => c[1])
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
}

for (const s of ['s', 'm', 'l'])
  test(`H2 blank ${s}: the fates and arrivals use the whole open lawn, not a 6 x 6 patch by the origin`, () => {
    const b = own(LayoutDefault.blank(s)), L = b.legacy
    const [x0, x1, y0, y1] = span(L.FATE_PLACES.lawn)
    assert.ok(x1 - x0 > 12 && y1 - y0 > 12, `fate lawn ${[x0, x1, y0, y1]}`)
    assert.equal(b.places.arrive.lawn, L.FATE_PLACES.lawn)
    assert.equal(L.FATE_PLACES.lawn.length, L.DOG_PLACES.roamList.filter(([x, y]) => !L.DOG_CLEAR.has(K(x, y))).length)
  })

for (const [name, doc] of [['town s', town('s')], ['town m', town('m')], ['away s', AWAY]])
  test(`H2 ${name}: every lawn fate lies in front of or beside one of the scene's buildings`, () => {
    const b = own(doc), boxes = b.shell.buildings.map(x => x.box)
    assert.ok(b.legacy.FATE_PLACES.lawn.length > 0)
    for (const [x, y] of b.legacy.FATE_PLACES.lawn)
      assert.ok(boxes.some(([a, c, e, f]) => (x > e || y > f) && x >= a + 2 && y >= c + 2 && x <= e + 7 && y <= f + 7),
        `${K(x, y)} by no building`)
  })

test('H2 away s: the fates lie by the building, not in the box from the origin to its far corner', () => {
  const L = own(AWAY).legacy
  // the old window was (x > W || y > H) with W, H the door building's far corner, or 0 x 0 with no door: anywhere 2..7
  assert.ok(L.FATE_PLACES.lawn.every(([x, y]) => x >= 20 || y >= 7), JSON.stringify(span(L.FATE_PLACES.lawn)))
  assert.ok(L.FATE_PLACES.lawn.some(([x, y]) => y > 9 && x >= 20))
})

test('H2 the default island: the fates keep the window in front of its office', () => {
  const L = LayoutBuild.build(LayoutDefault.make()).legacy, { W, H } = L
  const spots = L.ISLAND.spots.map(s => (s.id === 'east-front' ? L.SMOKE.rect || s : s.id === 'east-back' ? s : s))
  assert.ok(L.FATE_PLACES.lawn.length > 0)
  for (const [x, y] of L.FATE_PLACES.lawn) {
    assert.ok((x > W || y > H) && x >= 2 && y >= 2 && x <= W + 7 && y <= H + 7, K(x, y))
    assert.ok(!L.DOG_CLEAR.has(K(x, y)))
  }
  assert.ok(spots.length === 3)
})

test('M2 town s: the dogs roam the open lawn between the origin and the door building', () => {
  const b = own(town('s')), L = b.legacy, floor = floorOf(b)
  assert.deepEqual([L.W, L.H], [14, 12])
  const inBox = [...L.DOG_ROAM].filter(k => {
    const [x, y] = k.split(',').map(Number)
    return x >= 0 && y >= 0 && x < L.W && y < L.H
  })
  assert.ok(inBox.length > 5, `${inBox.length} roam cells in the box`)
  for (const k of L.DOG_ROAM) assert.ok(!floor.has(k), `${k} on a floor`)
})

test('M2 the default island: no dog roams its office floor', () => {
  const b = LayoutBuild.build(LayoutDefault.make()), floor = floorOf(b)
  assert.ok(b.legacy.DOG_ROAM.size > 100)
  for (const k of b.legacy.DOG_ROAM) assert.ok(!floor.has(k), k)
})

// two buildings: the door's in the north, its box from the origin ending at y -2, and one south of it to y 10
const TWO = {
  ...LayoutDefault.blank('s'),
  floors: [...rows(18, -6, 24, -2, 'tile', 0), ...rows(6, 6, 12, 10, 'tile', 0)].sort((a, b) => a.y - b.y || a.x - b.x),
  walls: [
    { e: '18,-6,n', n: 6, k: 'wall' },
    { e: '18,-6,w', n: 4, k: 'wall' },
    { e: '24,-6,w', n: 4, k: 'wall' },
    { e: '18,-2,n', n: 2, k: 'wall' },
    { e: '20,-2,n', n: 1, k: 'wall', open: 'door' },
    { e: '21,-2,n', n: 3, k: 'wall' },
  ],
  items: [{ id: 'd1', d: 'door.plain', at: '20,-2,n' }],
  nextId: 5,
}
test('L2 two buildings: the snowball pitch and the roll spot lie south of both, not south of the box row y -2', () => {
  const b = own(TWO), L = b.legacy
  assert.deepEqual(b.issues, [])
  assert.equal(L.H, -2)
  const at = L.EVENT_IDLE.spots.filter(s => s.act === 'snowball' || s.act === 'snowman')
  assert.equal(at.length, 3)
  for (const s of at) assert.ok(s.tile[1] >= 10, JSON.stringify(s.tile))
})

test('L2 a building at the south shore: the pitch falls back to the whole lawn', () => {
  const { EventIdle } = loadWeb('event-idle')
  const roamList = []
  for (let x = 0; x < 12; x++) for (let y = 0; y < 12; y++) roamList.push([x, y])
  const laid = EventIdle.layout({ roam: new Set(roamList.map(([x, y]) => K(x, y))), roamList, clear: new Set(),
    iceSet: new Set(), ice: [], drop: null, avoid: [], huddle: [], H: 40 })
  assert.equal(laid.spots.filter(s => s.act === 'snowball').length, 2)
})

test("L5 blank m, the user's own: the fates do not skip the default's south-left spot", () => {
  const L = own(LayoutDefault.blank('m')).legacy
  // the land's south-left spot { x 5, y H + 1 = 15, w 4, h 3 } kept them out of x 2..9, y 12..18
  assert.ok(L.FATE_PLACES.lawn.some(([x, y]) => x >= 2 && x < 10 && y >= 12 && y < 19))
})

// FW1 review 3: the user's own fates keep out from behind its own smoking corner and restroom (not the land's spots)
test("FW1 review 3: the default's document as the user's own: no fate right behind its smoking corner or restroom", () => {
  const { BuildSpots } = loadWeb('build-spots')
  const doc = LayoutDefault.make(), b = own(doc), L = b.legacy
  const { rects } = BuildSpots.blocks(b.items, L.ISLAND, L.WALL, [], true, doc.floors)
  const hidden = [rects.smoke, rects.wc].filter(Boolean)
  assert.equal(hidden.length, 2)
  for (const [x, y] of L.FATE_PLACES.lawn)
    for (const s of hidden)
      assert.ok(!(x >= s.x - 3 && x < s.x + s.w + 1 && y >= s.y - 3 && y < s.y + s.h + 1), `${K(x, y)} behind ${JSON.stringify(s)}`)
})
