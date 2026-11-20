// LayoutBuild.build (docs/plans/2026-11-20-island-builder-gd1-plan.md, Task 6): the scene worked out from a layout
// document. Group by group its legacy keys come from the layout (DERIVED); the others still come from today's
// generators (buildLegacy, web/scene-legacy.js). Either way the default layout builds exactly the scene the phase-0
// fixture froze, insertion order included (Review Focus 2: Sets and Arrays are compared as lists, never sorted).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { loadWeb } from './web.mjs'
import { snapshotValue } from './scene-snapshot.mjs'

const fixture = JSON.parse(readFileSync(new URL('./fixtures/scene-default.json', import.meta.url), 'utf8'))
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { buildLegacy } = loadWeb('scene-legacy')

// The keys built from the layout, growing group by group (the plan's order, spec 3.6 of the proposal).
const DERIVED = [
  // group 1: land, floors, stairs, the frame
  'W', 'H', 'TW', 'TH', 'WALL', 'FLOOR_Z', 'LW', 'LH', 'OX', 'OY', 'FH', 'WALL_REACH', 'DRAW_REACH', 'STAIRS',
  'ISLAND',
  // group 2: the shell: the zones between the glass walls, their segments, the edges nobody crosses, the way in
  'ZONES', 'SEGS', 'EDGE', 'DOOR',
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

test('scenery away from its anchor is reported, not moved (phase 1)', () => {
  const b = edit(d => { d.items.find(i => i.id === 'lake').x += 1 })
  assert.deepEqual(b.issues.map(i => i.id), ['lake'])
  assert.deepStrictEqual(snapshotValue(b.legacy.ISLAND.pond), snapshotValue(B.legacy.ISLAND.pond))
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
