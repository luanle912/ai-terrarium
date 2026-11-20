// BuildZones (web/build-zones.js; docs/plans/2026-11-20-island-builder-gd3-plan.md, Task 2): the zones from any walls.
// The default gives today's four desk zones exactly, and the legacy views (ZONES, zoneAt, SEGS, EDGE, PANTRY_ZONE,
// DESKS) equal what today's box zoner gave (tests/fixtures/zones-today.json, captured from it before it went); an
// opening of one or two edges between walls on one line closes, one of three does not; a door closes; a project goes
// to the work zone its seed falls in, the first seed winning.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { loadWeb } from './web.mjs'
import { steady, timed } from './timing.mjs'
import { SHAPES, doc } from './fixtures/shell-shapes.mjs'

const today = JSON.parse(readFileSync(new URL('./fixtures/zones-today.json', import.meta.url), 'utf8'))
const { BuildZones } = loadWeb('build-zones')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')

const B = LayoutBuild.build(LayoutDefault.make())
const cellsOf = (z, g) => [...z.cells].map(i => [(i % g.w) + g.x0, Math.floor(i / g.w) + g.y0])
const boxCells = (x0, y0, x1, y1) => {
  const out = []
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) out.push([x, y])
  return out
}
const wall = (e, n, more = {}) => ({ e, n, k: 'wall', st: 'white', ...more })
const flat = (x0, y0, x1, y1) =>
  Array.from({ length: y1 - y0 }, (_, i) => ({ y: y0 + i, x: x0, n: x1 - x0, st: 'wood-light', lv: 0 }))
// a flat floor 12 x 10 walled round, a room 6 x 4 at (2, 2) in it whose south wall is given
const room = south => ({
  floors: flat(0, 0, 12, 10),
  walls: [
    wall('0,0,n', 12), wall('0,0,w', 10), wall('12,0,w', 10), wall('0,10,n', 12),
    wall('2,2,n', 6), wall('2,2,w', 4), wall('8,2,w', 4),
    ...south,
  ],
  items: [{ id: 'desk.r', d: 'desk', x: 3, y: 3 }],
})
const ROOM = boxCells(2, 2, 8, 6)
const zoneOfCell = (b, [x, y]) => b.zones[b.zoneAt(x, y)]

test('the default: four work zones, each exactly today\'s 8 x 6 box, labelled as today', () => {
  const g = B.grid
  assert.equal(B.zones.filter(z => z.work).length, 4)
  B.zones.slice(0, 4).forEach((z, i) => {
    const { zx, zy } = today.ZONES[i]
    assert.equal(z.i, i)
    assert.equal(z.work, true)
    assert.deepEqual([z.x0, z.y0, z.x1, z.y1], [zx, zy, zx + 8, zy + 6])
    assert.deepEqual(cellsOf(z, g), boxCells(zx, zy, zx + 8, zy + 6))
    assert.deepEqual(z.desks, B.desks.filter(d => d.zone === i).map(d => d.id))
    assert.equal(z.bld, 0)
    assert.equal(z.project, null)
    assert.equal(z.wood, true)
    assert.deepEqual(z.seed, [zx, zy])
    assert.deepEqual([...z.runs], Array.from({ length: 6 }, (_, k) => [zy + k, zx, zx + 8]).flat())
  })
  assert.deepEqual(B.zones[0].label, [3.12, 3])
  assert.deepEqual(B.zones[3].label, [14.12, 11])
  assert.ok(B.zones.slice(4).every(z => !z.work && z.desks.length === 0))
  // every floor cell is in exactly one zone, off the floor in none
  const S = B.shell
  for (let i = 0; i < S.level.length; i++) {
    const x = (i % g.w) + g.x0, y = Math.floor(i / g.w) + g.y0
    if (S.level[i] < 0) assert.equal(B.zoneAt(x, y), -1)
    else assert.ok(B.zones[B.zoneAt(x, y)].cells.includes(i))
  }
  assert.equal(B.zoneAt(19, 5) >= 4, true, 'the corridor by the planter is a zone, not a work one')
  assert.equal(B.zoneAt(22, 5) >= 4, true)
  assert.equal(B.zoneAt(-3, -3), -1)
})

test('the default: the legacy views are today\'s, cell for cell and in today\'s order', () => {
  const L = B.legacy
  assert.deepEqual(L.ZONES, today.ZONES)
  assert.equal(L.PANTRY_ZONE, today.PANTRY_ZONE)
  assert.deepEqual(L.SEGS, today.SEGS)
  assert.deepEqual([...L.EDGE], today.EDGE)
  assert.deepEqual(L.DESKS, today.DESKS)
  const [x0, y0, w, h] = today.box,
    { zoning } = L
  assert.deepEqual([zoning.x0, zoning.y0, zoning.w, zoning.h], [x0, y0, w, h])
  for (let y = 0; y < h; y++)
    assert.equal([...zoning.cellZone.slice(y * w, y * w + w)].join(','), today.zoneAt[y], `row ${y + y0}`)
})

test('an opening of two edges in a room\'s wall closes it: the room is a zone of its own', () => {
  const b = LayoutBuild.build(doc(room([wall('2,6,n', 2), wall('6,6,n', 2)])))
  const z = zoneOfCell(b, [3, 3])
  assert.deepEqual(cellsOf(z, b.grid), ROOM)
  assert.equal(z.work, true)
  assert.equal(z.i, 0)
  assert.deepEqual(z.desks, ['desk.r'])
  assert.equal(b.zones.length, 2)
  assert.equal(b.zones[1].work, false)
  assert.deepEqual(b.zones[1].seed, [0, 0])
})

test('an opening of three edges does not: the room is one zone with the floor round it', () => {
  const b = LayoutBuild.build(doc(room([wall('2,6,n', 2), wall('7,6,n', 1)])))
  assert.equal(b.zones.length, 1)
  assert.equal(b.zones[0].cells.length, 12 * 10)
  assert.equal(b.zones[0].work, true)
})

test('a door in the opening closes its edge: three edges with a door are a door and two closed', () => {
  const b = LayoutBuild.build(doc(room([wall('2,6,n', 2), wall('4,6,n', 1, { open: 'door' }), wall('7,6,n', 1)])))
  assert.deepEqual(cellsOf(zoneOfCell(b, [3, 3]), b.grid), ROOM)
  assert.equal(b.zones.length, 2)
})

test('an opening between a wall\'s end and the floor\'s edge is not a gap', () => {
  // the room's east wall stops two short of the floor's south edge: a wall at x = 8 from y 0 to 8 on a 10-deep floor
  const d = room([wall('2,6,n', 6)])
  d.walls = d.walls.filter(w => w.e !== '8,2,w').concat(wall('8,2,w', 4), wall('10,0,w', 8))
  const b = LayoutBuild.build(doc(d))
  assert.equal(b.zoneAt(11, 9), b.zoneAt(9, 9), 'x = 10 open over y 8, 9 to the floor\'s edge')
})

test('the partition of the shell\'s gap fixtures: two edges open part the room, three join it', () => {
  const g2 = LayoutBuild.build(doc(SHAPES.gap2)), g3 = LayoutBuild.build(doc(SHAPES.gap3))
  assert.equal(g2.zones.length, 2)
  assert.notEqual(g2.zoneAt(3, 2), g2.zoneAt(4, 2))
  assert.equal(g3.zones.length, 1)
})

test('an L with no partition is one zone', () => {
  const b = LayoutBuild.build(doc(SHAPES.L))
  assert.equal(b.zones.length, 1)
  assert.equal(b.zones[0].cells.length, 8 * 4 + 4 * 4)
  assert.deepEqual([b.zones[0].x0, b.zones[0].y0, b.zones[0].x1, b.zones[0].y1], [0, 0, 8, 8])
  // the box's middle (4 - 0.88, 4) is in the zone; runs row by row
  assert.deepEqual(b.zones[0].label, [3.12, 4])
  assert.deepEqual([...b.zones[0].runs.slice(0, 3)], [0, 0, 8])
  assert.deepEqual([...b.zones[0].runs.slice(-3)], [7, 0, 4])
})

test('a label off its zone goes to the zone\'s nearest cell', () => {
  // a U: the box's middle falls in the notch
  const b = LayoutBuild.build(doc(SHAPES.U))
  const [z] = b.zones
  assert.equal(b.zones.length, 1)
  const [lx, ly] = z.label
  assert.equal(b.zoneAt(Math.floor(lx), Math.floor(ly)), 0)
})

test('projects: a work zone\'s first seed sets its project; a second, or one in a corridor, is an issue', () => {
  const d = room([wall('2,6,n', 2), wall('6,6,n', 2)])
  d.zones = [
    { cell: [4, 4], project: 'alpha' },
    { cell: [6, 3], project: 'beta' },
    { cell: [10, 8], project: 'gamma' },
  ]
  const b = LayoutBuild.build(doc(d))
  assert.equal(zoneOfCell(b, [3, 3]).project, 'alpha')
  assert.equal(b.zones[1].project, null, 'the corridor takes no project')
  assert.deepEqual(b.zoneIssues, [
    { code: 'zone.seed', id: null, cells: [[6, 3]] },
    { code: 'zone.seed', id: null, cells: [[10, 8]] },
  ])
  // assign: a shallow copy with the projects set again, nothing flooded again
  const again = BuildZones.assign(b.zones, [{ cell: [2, 5], project: 'delta' }])
  assert.notEqual(again, b.zones)
  assert.equal(again[0].project, 'delta')
  assert.equal(again[0].cells, b.zones[0].cells)
  assert.equal(b.zones[0].project, 'alpha', 'the zones handed in are left as they were')
  assert.equal(again[1].project, null)
  assert.deepEqual(BuildZones.assign(b.zones, []).map(z => z.project), [null, null])
})

test('make reads the shell alone: the result, and every zone\'s cells in cellZone', () => {
  const r = BuildZones.make({ shell: B.shell, grid: B.grid, desks: [], seeds: [] })
  assert.equal(r.work, 0, 'no desks, no work zone')
  assert.equal(r.zones.length, B.zones.length)
  r.zones.forEach((z, i) => z.cells.forEach(c => assert.equal(r.cellZone[c], i)))
  assert.deepEqual(r.issues, [])
})

test('BuildZones.make on the default takes at most 1 ms', () => {
  const desks = B.desks.map(d => ({ id: d.id, seats: B.seats.filter(s => s.item === d.id).map(s => s.tile) }))
  const r = steady(timed(() => BuildZones.make({ shell: B.shell, grid: B.grid, desks, seeds: [] })), 1)
  assert.ok(r.ok, r.said)
})
