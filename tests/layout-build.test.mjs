// LayoutBuild.build (docs/plans/2026-11-20-island-builder-gd1-plan.md, Task 6): the scene worked out from a layout
// document. Group by group its legacy keys came from the layout (DERIVED; since Task 7 every key does, and
// buildLegacy() in web/layout-build.js is the default document's build). The default layout builds exactly the
// scene the phase-0 fixture froze, insertion order included (Review Focus 2: Sets and Arrays are compared as lists, never sorted).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { loadWeb } from './web.mjs'
import { snapshotValue } from './scene-snapshot.mjs'

const fixture = JSON.parse(readFileSync(new URL('./fixtures/scene-default.json', import.meta.url), 'utf8'))
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { buildLegacy } = loadWeb('layout-build')
const { BuildGrid } = loadWeb('build-grid')
const { EventLogic } = loadWeb('event-logic')
const { EventLandmark } = loadWeb('event-landmark')

// The keys built from the layout, growing group by group (the plan's order, spec 3.6 of the proposal).
const DERIVED = [
  // group 1: land, floors, stairs, the frame
  'W', 'H', 'TW', 'TH', 'WALL', 'FLOOR_Z', 'LW', 'LH', 'OX', 'OY', 'FH', 'WALL_REACH', 'DRAW_REACH', 'STAIRS',
  'ISLAND',
  // group 2: the shell: the zones between the glass walls, their segments, the edges nobody crosses, the way in
  'ZONES', 'SEGS', 'EDGE', 'DOOR',
  // group 3: the desks, the blocked cells and the lawn, from the items' masks and the walking grid
  'DESKS', 'BLOCK', 'LAWN_WALK', 'LAWN_WALK_ALL',
]
const DATA = Object.keys(fixture.exports).filter(k => k !== 'probes' && k !== 'skipped')
const D = LayoutDefault.make()
const B = LayoutBuild.build(D)
const key = (x, y) => x + ',' + y

test('the derived keys of the default build are what the fixture froze, in order', () => {
  for (const k of DERIVED) assert.deepStrictEqual(snapshotValue(B.legacy[k]), fixture.exports[k], k)
})

test('the keys not derived yet are buildLegacy()\'s, in order', () => {
  const L = buildLegacy()
  for (const k of DATA.filter(k => !DERIVED.includes(k)))
    assert.deepStrictEqual(snapshotValue(B.legacy[k]), snapshotValue(L[k]), k)
})

test('built.legacy has every key of the legacy scene, and the build has the shape of spec 5.2', () => {
  assert.deepEqual(Object.keys(B.legacy).sort(), DATA.slice().sort())
  for (const k of ['all', 'land', 'shell', 'items', 'nav']) assert.equal(typeof B.rev[k], 'number', 'rev.' + k)
  assert.deepEqual(B.frame, { LW: 1104, LH: 931, OX: 368, OY: 202, FH: fixture.exports.FH })
  assert.equal(B.island, B.legacy.ISLAND)
  assert.deepEqual(B.issues, [])
  assert.ok(LayoutBuild.build(D).rev.all > B.rev.all, 'each build a new revision')
})

test('every build is new: nothing is shared between two builds of one document', () => {
  const C = LayoutBuild.build(D)
  for (const k of ['ISLAND', 'STAIRS']) assert.notEqual(C.legacy[k], B.legacy[k], k)
  assert.notEqual(C.legacy.ISLAND.decor, B.legacy.ISLAND.decor)
})

// ---- group 1: the land follows the document ----
const edit = (fn) => { const d = structuredClone(D); fn(d); return LayoutBuild.build(d) }

test('the decor, the lamps and the rest corner are the items; the flowers the cover; the paths the trails', () => {
  const tree = D.items.find(i => i.id === 'tree.35.11')
  const lamp = D.items.find(i => i.d === 'lamp')
  const b = edit(d => {
    d.items = d.items.filter(i => i.id !== tree.id)
    d.items.find(i => i.id === lamp.id).x += 1
    d.cover.pop()
    d.paths = d.paths.slice(0, 3)
    d.items.find(i => i.id === 'bench').y -= 1
  })
  const I = b.legacy.ISLAND
  assert.ok(!I.decor.some(t => t.x === tree.x && t.y === tree.y), 'the tree is gone')
  assert.equal(I.decor.length, B.legacy.ISLAND.decor.length - 2, 'and one flower')
  assert.deepEqual(I.lamps[0], { x: lamp.x + 1, y: lamp.y })
  assert.deepEqual(I.rest.bench, { x: B.legacy.ISLAND.rest.bench.x, y: B.legacy.ISLAND.rest.bench.y - 1 })
  assert.equal(I.paths.lines.length, 3)
  assert.ok(I.paths.cells.size < B.legacy.ISLAND.paths.cells.size)
  // the rest of the scene is worked out from that land: the lawn under the gone tree is walkable
  assert.ok(b.legacy.LAWN_WALK.has(key(tree.x, tree.y)))
  assert.ok(!B.legacy.LAWN_WALK.has(key(tree.x, tree.y)))
})

test('the stairs are the stairs items: unflipped east, flipped south', () => {
  const b = edit(d => { d.items.find(i => i.id === 'stairs.east').y += 1 })
  assert.deepEqual(b.legacy.STAIRS[0], { side: 'east', x: 27, y: 8, len: 2 })
  assert.deepEqual(b.legacy.STAIRS[1], B.legacy.STAIRS[1])
})

// GĐ4b Task 3: the scenery is built from its items wherever they stand (phase 1 reported it and kept the land's)
test('scenery moved is built where its item stands, the same shape moved', () => {
  const b = edit(d => { d.items.find(i => i.id === 'lake').x += 1 })
  assert.deepEqual(b.issues.map(i => i.id), [])
  const at = s => s.map(k => k.split(',').map(Number)).map(([x, y]) => x - 1 + ',' + y)
  assert.deepStrictEqual(at(snapshotValue(b.legacy.ISLAND.pond).cells), snapshotValue(B.legacy.ISLAND.pond).cells)
  assert.deepEqual([b.island.lakes[0].x, b.island.lakes[0].y], [B.island.lakes[0].x + 1, B.island.lakes[0].y])
})

// ---- group 2: the shell follows the walls ----
test('the glass walls are the zones\' segments: a run taken away is a gap in SEGS and in EDGE', () => {
  const b = edit(d => { d.walls = d.walls.filter(w => w.e !== '8,0,w') })
  const gone = sg => sg.v && sg.X === 8 && sg.y < 3
  assert.equal(b.legacy.SEGS.length, B.legacy.SEGS.length - 3)
  assert.ok(!b.legacy.SEGS.some(gone))
  assert.ok(!b.legacy.EDGE.has('7,1|8,1') && B.legacy.EDGE.has('7,1|8,1'))
  assert.deepEqual(b.legacy.ZONES, B.legacy.ZONES, 'the other runs still bound the same four zones')
})

test('the zones are the boxes the glass walls bound', () => {
  // the left glass wall of the two right zones one tile east, and the front ones along with it
  const b = edit(d => { for (const w of d.walls) if (w.k === 'low') w.e = w.e.replace(/^11,/, '12,') })
  assert.deepEqual(b.legacy.ZONES.map(z => [z.zx, z.zy]), [[0, 0], [12, 0], [0, 8], [12, 8]])
  assert.ok(b.legacy.SEGS.filter(sg => sg.zi === 1 && sg.v).every(sg => sg.X === 12 || sg.X === 19))
})

test('the way in is the EXIT door item, on its opening', () => {
  const b = edit(d => {
    d.items.find(i => i.d === 'door.exit').at = '0,8,w'
    for (const w of d.walls) if (w.e === '0,7,w') w.e = '0,8,w'
  })
  assert.deepEqual(b.legacy.DOOR, { tile: [0, 8], pt: [-0.9, 8] })
})

// ---- group 3: desks, blocked cells and the lawn follow the items ----
test('a desk is a desk item: moved, its cells move with it; in a corridor it makes the corridor a work zone', () => {
  const b = edit(d => {
    d.items.find(i => i.id === 'desk.1').x += 1
    d.items.push({ id: 'i1', d: 'desk', x: 8, y: 1 })
  })
  const { DESKS, BLOCK } = b.legacy
  assert.equal(DESKS.length, 17)
  assert.deepEqual(DESKS[1], { gx: 6, gy: 1, zone: 0 })
  // the corridor between the left and the right zones (x 8..10, every row) holds its seat: a work zone (phase 3,
  // web/build-zones.js), second by (y0, x0)
  assert.deepEqual(DESKS[16], { gx: 8, gy: 1, zone: 1 })
  assert.deepEqual(b.legacy.ZONES.map(z => [z.zx, z.zy]), [[0, 0], [8, 0], [11, 0], [0, 8], [11, 8]])
  assert.deepEqual(b.zones[1].desks, ['i1'])
  assert.ok(!BLOCK.has('5,1') && BLOCK.has('6,1') && BLOCK.has('7,1'))
  assert.ok(BLOCK.has('8,1') && BLOCK.has('9,1') && !BLOCK.has('8,2'), 'the chair row is kept free, not blocked')
  assert.deepEqual([...BLOCK].slice(0, 4), ['1,1', '2,1', '6,1', '7,1'], 'the desks\' cells first, as today')
})

test('the blocked cells are the solid cells of the items on the floor; a piece that blocks nothing does not', () => {
  const b = edit(d => {
    d.items = d.items.filter(i => i.id !== 'pot.0' && i.id !== 'blocker.26.13')
    d.items.push({ id: 'i1', d: 'pantry.armchair', x: 3, y: 7 })
  })
  assert.ok(!b.legacy.BLOCK.has('8,13') && !b.legacy.BLOCK.has('26,13'))
  assert.ok(!b.legacy.BLOCK.has('3,7'), 'the armchair blocks nothing (block: none)')
  assert.equal(b.legacy.BLOCK.size, B.legacy.BLOCK.size - 2)
})

test('the lawn: a lamp or a tree is off it; the restroom, the smoking corner, the kennels and the bears\' ring too', () => {
  const b = edit(d => { d.items.push({ id: 'i1', d: 'tree', x: 37, y: 6 }) })
  assert.ok(B.legacy.LAWN_WALK.has('37,6') && !b.legacy.LAWN_WALK.has('37,6'))
  const L = B.legacy
  for (const k of L.SMOKE.blocked) assert.ok(!L.LAWN_WALK.has(k), 'trough ' + k)
  for (const k of L.WC.floor) assert.ok(!L.LAWN_WALK.has(k), 'restroom ' + k)
  for (const k of L.BEARS.keep) assert.ok(!L.LAWN_WALK.has(k), 'bears ' + k)
  assert.ok([...L.BEARS.keep].some(k => L.LAWN_WALK_ALL.has(k)), 'the bears\' ring is taken off after LAWN_WALK_ALL')
})

test('the grid: one byte of flags a cell over the island\'s box', () => {
  const g = B.grid, { PERSON, FLOOR, WATER, PAVED, BEAR } = BuildGrid
  const I = B.legacy.ISLAND
  assert.equal(g.w * g.h, g.flags.length)
  assert.equal(g.idx(I.bounds.minX - 1, 0), -1)
  assert.ok(g.has('9,0', FLOOR) && !g.has('9,0', PERSON), 'the shelf')
  assert.ok(g.has('9,1', FLOOR | PERSON))
  assert.ok(g.has([...I.pond.cells][0], WATER))
  assert.ok(g.has([...I.paths.cells][0], PAVED))
  assert.ok(g.has(key(...B.legacy.BEARS.zone[0]), BEAR))
  for (const k of B.legacy.LAWN_WALK) assert.ok(g.has(k, PERSON) && !g.has(k, FLOOR), k)
  for (const k of B.legacy.BLOCK) assert.ok(g.has(k, FLOOR) && !g.has(k, PERSON), k)
})

// ---- the event is an input of the build (spec 5.3; Review Focus 3) ----
const XMAS = { events: ['christmas'] }
const offList = list => list.every(c => !EventLandmark.ROAM_OFF.has(key(...c)))
function reserved(L, what) {
  for (const k of EventLogic.TREE_CELLS) assert.ok(L.BLOCK.has(k), `${what}: the big tree's cell ${k} is blocked`)
  for (const k of EventLandmark.WALK_OFF) assert.ok(!L.LAWN_WALK.has(k), `${what}: ${k} is off the lawn`)
  for (const k of EventLandmark.ROAM_OFF) {
    assert.ok(!L.DOG_ROAM.has(k), `${what}: ${k} is off the dogs' lawn`)
    assert.ok(!L.DOG_ROAM_WINTER.has(k), `${what}: ${k} is off the winter lawn`)
  }
  assert.ok(offList(L.DOG_PLACES.roamList) && offList(L.DOG_PLACES_WINTER.roamList), what + ': the lists too')
}
function released(L, what) {
  for (const k of EventLogic.TREE_CELLS) assert.ok(!L.BLOCK.has(k), `${what}: ${k} is free`)
  assert.ok([...EventLandmark.WALK_OFF].some(k => L.LAWN_WALK.has(k)), what + ': the site is lawn again')
  assert.ok([...EventLandmark.ROAM_OFF].some(k => L.DOG_ROAM.has(k)), what + ': and the dogs\' again')
}

test('with the event on, the build is today\'s scene with the event\'s cells taken in place, in the same order', () => {
  const today = buildLegacy()
  EventLogic.block(today.BLOCK, true)
  EventLandmark.reserve(today.EVENT_LAND, true)
  const L = LayoutBuild.build(D, XMAS).legacy
  for (const k of DATA) assert.deepStrictEqual(snapshotValue(L[k]), snapshotValue(today[k]), k)
  reserved(L, 'default')
  assert.deepEqual([...L.BLOCK].slice(-2), EventLogic.TREE_CELLS, 'the tree\'s cells last, as block() adds them')
})

test('with the event on, the sets stay one: the landmark\'s lawn is the scene\'s', () => {
  const L = LayoutBuild.build(D, XMAS).legacy
  assert.equal(L.EVENT_LAND.walk, L.LAWN_WALK)
  assert.equal(L.EVENT_LAND.roam, L.DOG_ROAM)
  assert.equal(L.EVENT_LAND.roamList, L.DOG_PLACES.roamList)
  assert.equal(L.DOG_PLACES.roam, L.DOG_ROAM)
  assert.equal(L.CRITTER_PLACES.roam, L.DOG_ROAM_WINTER)
  assert.equal(L.EVENT_LAND.also[0].roamList, L.DOG_PLACES_WINTER.roamList)
  assert.deepEqual(L.DOG_PLACES.roamList.map(c => key(...c)), [...L.DOG_ROAM], 'the list and the set agree')
})

test('another layout built while the event is on keeps the tree and the cathedral reserved; off, they are free', () => {
  // a layout unlike the default: desks moved and added, the way in one tile down, a tree on the back lawn
  const shuffled = structuredClone(D)
  shuffled.items.find(i => i.id === 'desk.1').x += 1
  shuffled.items.push({ id: 'i1', d: 'desk', x: 8, y: 1 }, { id: 'i2', d: 'tree', x: 37, y: 6 })
  shuffled.items.find(i => i.d === 'door.exit').at = '0,8,w'
  for (const w of shuffled.walls) if (w.e === '0,7,w') w.e = '0,8,w'
  const on = LayoutBuild.build(shuffled, XMAS)
  assert.deepEqual(on.issues, [])
  reserved(on.legacy, 'shuffled, on')
  assert.ok(on.legacy.BLOCK.has('8,1') && !on.legacy.LAWN_WALK.has('37,6'), 'and it is the shuffled layout')
  released(LayoutBuild.build(shuffled).legacy, 'shuffled, off')
  released(B.legacy, 'default, off')
})

// (the church is no event's since GĐ3 Task 12: a document holding it has it all year, tests/church-item.test.mjs; here
// the default's with the event's own item, the big tree, alone)
test('the event\'s own items stand only while it is on, and the build reserves its cells by name either way', () => {
  const DX = LayoutDefault.make(XMAS)
  DX.items = DX.items.filter(it => it.d !== 'block.church')
  const off = LayoutBuild.build(DX), on = LayoutBuild.build(DX, XMAS)
  assert.ok(!off.byId.has('xmas-tree') && on.byId.has('xmas-tree'))
  assert.ok(LayoutBuild.build(LayoutDefault.make(XMAS)).byId.has('church'), 'the church stands with the event off')
  for (const k of DATA) {
    assert.deepStrictEqual(snapshotValue(off.legacy[k]), snapshotValue(B.legacy[k]), 'off ' + k)
    assert.deepStrictEqual(snapshotValue(on.legacy[k]), snapshotValue(LayoutBuild.build(D, XMAS).legacy[k]), 'on ' + k)
  }
})
