// BuildShell (web/build-shell.js; docs/plans/2026-11-20-island-builder-gd3-plan.md, Task 1): the shell as data. The
// default document's shell is today's office exactly (one raised building 27 x 14, the back and the left wall with the
// way in, the stairs, the ground of SkyLogic.groundZ); small shapes (tests/fixtures/shell-shapes.mjs) pin the
// buildings, the wall strips' cuts, corners and cut ends; rev.shell follows what goes into the island's bake.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { loadWeb } from './web.mjs'
import { snapshotValue } from './scene-snapshot.mjs'
import { SHAPES, doc } from './fixtures/shell-shapes.mjs'

const fixture = JSON.parse(readFileSync(new URL('./fixtures/scene-default.json', import.meta.url), 'utf8'))
const { BuildShell } = loadWeb('build-shell')
const { Catalog } = loadWeb('catalog')
const { BuildLand } = loadWeb('build-land')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { SkyLogic } = loadWeb('sky-logic')
const { RestroomLogic } = loadWeb('restroom-logic')
const { LayoutReach } = loadWeb('layout-reach')

const D = LayoutDefault.make()
const B = LayoutBuild.build(D)
const S = B.shell
const strip = (s, key) => s.strips.find(t => t.key === key)
const total = list => list.reduce((a, r) => a + r.n, 0)
const shellOf = shape => LayoutBuild.build(doc(shape)).shell

test('the default: one raised building, the box of today\'s office, with both flights and the EXIT door', () => {
  assert.equal(B.buildings, S.buildings)
  assert.equal(S.buildings.length, 1)
  const [b] = S.buildings
  assert.equal(b.id, 'b0')
  assert.equal(b.lv, 1)
  assert.deepEqual(b.box, [0, 0, 27, 14])
  assert.equal(b.cells.length, 27 * 14)
  assert.deepEqual(b.stairs, ['stairs.east', 'stairs.south'])
  assert.deepEqual(b.doors, ['exit'])
  const g = B.grid
  for (let y = -1; y <= 14; y++)
    for (let x = -1; x <= 27; x++) {
      const i = g.idx(x, y),
        on = x >= 0 && x < 27 && y >= 0 && y < 14
      assert.equal(S.level[i], on ? 1 : -1, `level ${x},${y}`)
      assert.equal(S.bld[i], on ? 0 : -1, `bld ${x},${y}`)
      // the boards, and the pantry's tiles (rows 0-8) and planks (GĐ3 Task 6) past its planter (x 20)
      const st = !on ? 0 : x < 20 ? 'wood-light' : y < 9 ? 'tile' : 'wood-dark'
      assert.equal(S.style[i], st && Catalog.FLOOR_STYLES.indexOf(st) + 1, `style ${x},${y}`)
    }
})

test('the default: exactly four wall strips, the back wall mitred at the corner, the way in a strip of its own', () => {
  assert.equal(S.strips.length, 4)
  const back = strip(S, '0,0,n')
  assert.deepEqual(
    { n: back.n, side: back.side, k: back.k, st: back.st, cap0: back.cap0, end1: back.end1, door: back.door },
    { n: 27, side: 'n', k: 'wall', st: 'white', cap0: 'mitre', end1: true, door: false },
  )
  const left = strip(S, '0,0,w')
  assert.deepEqual([left.n, left.cap0, left.end1, left.door], [7, 'flat', false, false])
  const door = strip(S, '0,7,w')
  assert.deepEqual([door.n, door.door, door.end1], [1, true, false])
  const front = strip(S, '0,8,w')
  assert.deepEqual([front.n, front.cap0, front.end1, front.door], [6, 'flat', true, false])
})

test('the default: the edges\' bits, the rims riding the walls (41 edges), the faces south and east', () => {
  const { E } = BuildShell,
    g = B.grid
  assert.equal(S.edgeN[g.idx(3, 0)], E.WALL)
  assert.equal(S.edgeW[g.idx(0, 7)], E.WALL | E.DOOR)
  assert.equal(S.edgeW[g.idx(8, 1)], E.LOW)
  assert.equal(S.edgeW[g.idx(20, 1)], E.PLANTER)
  assert.equal(S.edgeW[g.idx(27, 7)], E.STAIR)
  assert.equal(S.edgeW[g.idx(27, 8)], E.STAIR)
  assert.equal(S.edgeN[g.idx(22, 14)], E.STAIR)
  assert.equal(S.edgeN[g.idx(23, 14)], E.STAIR)
  assert.equal(S.rims.length, 4)
  assert.equal(total(S.rims), 41)
  for (const r of S.rims) {
    const s = S.strips[r.strip]
    assert.ok(s, 'rim ' + r.key + ' rides a strip')
    assert.deepEqual([r.side, r.x, r.y, r.n], [s.side, s.x, s.y, s.n])
  }
  assert.deepEqual(S.faces, [
    { side: 's', x: 0, y: 14, n: 27 },
    { side: 'e', x: 27, y: 0, n: 14 },
  ])
})

test('the default: the stairs are today\'s STAIRS, the door today\'s DOOR; the legacy view reads them', () => {
  assert.deepEqual(
    S.stairs.map(({ id, top, ...s }) => s),
    fixture.exports.STAIRS,
  )
  assert.deepEqual(S.stairs.map(s => s.top), [['27,7,w', '27,8,w'], ['22,14,n', '23,14,n']])
  assert.deepEqual(snapshotValue(B.legacy.STAIRS), fixture.exports.STAIRS)
  assert.equal(S.doors.length, 1)
  const [d] = S.doors
  assert.deepEqual(
    { id: d.id, d: d.d, at: d.at, inner: d.inner, outer: d.outer, pt: d.pt, bld: d.bld },
    { id: 'exit', d: 'door.exit', at: '0,7,w', inner: [0, 7], outer: [-1, 7], pt: [-0.9, 7], bld: 0 },
  )
  assert.deepEqual(snapshotValue(B.legacy.DOOR), fixture.exports.DOOR)
  assert.deepEqual([B.legacy.W, B.legacy.H], [fixture.exports.W, fixture.exports.H])
  assert.equal(B.legacy.DOORS, S.doors)
  assert.ok(!Object.keys(B.legacy).includes('DOORS'), 'DOORS is not enumerable: the legacy keys stay the fixture\'s')
})

test('the default: ground(x, y) is today\'s (groundZ, the restroom\'s floor) over the island at quarter tiles', () => {
  const { W, H, STAIRS, FLOOR_Z, WC } = B.legacy,
    { minX, maxX, minY, maxY } = B.island.bounds
  let n = 0
  for (let y = minY; y < maxY; y += 0.25)
    for (let x = minX; x < maxX; x += 0.25) {
      const want = RestroomLogic.onFloor(WC, x, y) ? FLOOR_Z : SkyLogic.groundZ(x, y, W, H, STAIRS, 8)
      if (S.ground(x, y) !== want) assert.fail(`ground(${x}, ${y}) ${S.ground(x, y)}, today ${want}`)
      n++
    }
  assert.ok(n > 30000)
  // off the restroom it is exactly groundZ
  assert.equal(S.ground(27.3, 7.5), SkyLogic.groundZ(27.3, 7.5, 27, 14, STAIRS, 8))
  assert.equal(S.ground(22.5, 14.45), SkyLogic.groundZ(22.5, 14.45, 27, 14, STAIRS, 8))
})

test('L: one building, six strips, the concave corner not mitred, exactly two cut ends', () => {
  const s = shellOf(SHAPES.L)
  assert.equal(s.buildings.length, 1)
  assert.deepEqual(s.buildings[0].box, [0, 0, 8, 8])
  assert.equal(s.strips.length, 6)
  assert.equal(strip(s, '0,0,n').cap0, 'mitre')
  assert.equal(strip(s, '4,4,n').cap0, 'flat')
  assert.equal(strip(s, '4,4,w').cap0, 'flat')
  assert.deepEqual(s.strips.filter(t => t.cap0 === 'mitre').map(t => t.key), ['0,0,n'])
  assert.deepEqual(s.strips.filter(t => t.end1).map(t => t.key).sort(), ['0,8,n', '4,4,n'])
})

test('U: one building, eight strips', () => {
  const s = shellOf(SHAPES.U)
  assert.equal(s.buildings.length, 1)
  assert.equal(s.strips.length, 8)
})

test('two: two buildings, their ids by their first cell in (y, x) order', () => {
  const s = shellOf(SHAPES.two)
  assert.deepEqual(s.buildings.map(b => [b.id, b.box]), [
    ['b0', [10, -3, 13, 0]],
    ['b1', [0, 0, 4, 3]],
  ])
  const g = LayoutBuild.build(doc(SHAPES.two)).grid
  assert.equal(s.bld[g.idx(11, -2)], 0)
  assert.equal(s.bld[g.idx(3, 2)], 1)
  assert.equal(s.bld[g.idx(5, 2)], -1)
})

test('a flat building has no rim and no face; one of mixed levels has lv -1; walls never split a building', () => {
  const s = shellOf(SHAPES.ring)
  assert.equal(s.buildings.length, 1)
  assert.equal(s.buildings[0].lv, 0)
  assert.deepEqual([s.rims.length, s.faces.length], [0, 0])
  assert.equal(s.strips.length, 4)
  const gap = shellOf(SHAPES.gap3)
  assert.equal(gap.buildings.length, 1, 'a partition does not split the floor')
  assert.deepEqual(gap.buildings[0].doors, ['d1'])
  assert.deepEqual(gap.doors[0].inner, [0, 2])
  const mixed = shellOf({ floors: [{ y: 0, x: 0, n: 3, st: 'tile', lv: 1 }, { y: 1, x: 0, n: 3, st: 'tile', lv: 0 }] })
  assert.equal(mixed.buildings.length, 1)
  assert.equal(mixed.buildings[0].lv, -1)
  // the raised row's front edge faces the flat row; its back is a rim over the lawn
  assert.deepEqual(mixed.faces, [
    { side: 's', x: 0, y: 1, n: 3 },
    { side: 'e', x: 3, y: 0, n: 1 },
  ])
  assert.deepEqual(mixed.rims.map(r => [r.key, r.n, r.strip]), [['0,0,n', 3, -1], ['0,0,w', 1, -1]])
})

test('a T: the wall touching another\'s face starts there flat, and cuts the one it meets', () => {
  const s = shellOf({
    floors: [{ y: 0, x: 0, n: 6, st: 'tile', lv: 0 }],
    walls: [
      { e: '0,0,n', n: 6, k: 'wall' },
      { e: '3,0,w', n: 1, k: 'wall' },
    ],
  })
  assert.deepEqual(s.strips.map(t => [t.key, t.n, t.cap0, t.end1]), [
    ['0,0,n', 3, 'flat', false],
    ['3,0,n', 3, 'flat', true],
    ['3,0,w', 1, 'flat', true],
  ])
})

test('a wall run is cut where its style or colour changes; a door stands for the landing when none', () => {
  const s = shellOf({
    floors: [{ y: 0, x: 0, n: 6, st: 'tile', lv: 0 }],
    walls: [
      { e: '0,0,n', n: 2, k: 'wall', st: 'white' },
      { e: '2,0,n', n: 2, k: 'wall', st: 'white' },
      { e: '4,0,n', n: 1, k: 'wall', st: 'white', c: 1 },
      { e: '5,0,n', n: 1, k: 'wall', st: 'brick', c: 1 },
    ],
  })
  assert.deepEqual(s.strips.map(t => [t.key, t.n, t.st, t.c]), [
    ['0,0,n', 4, 'white', 0],
    ['4,0,n', 1, 'white', 1],
    ['5,0,n', 1, 'brick', 1],
  ])
  // GĐ5 Task 1: LANDING is the boat dock (tests/dock.test.mjs); an island with no door keeps its way in where the
  // landing was (people appear there and the deskless stand round it until Tasks 3 and 5 take them to the dock)
  assert.deepEqual(BuildLand.LANDING, { s: [2, 9], m: [-4, 7], l: [-7, 7] })
  const b = LayoutBuild.build(LayoutDefault.blank('m'))
  assert.deepEqual(b.legacy.DOOR, { tile: [-1, 7], pt: [-0.5, 7.5] })
  assert.deepEqual(b.landing, [-4, 7])
  assert.notEqual(b.landing, BuildLand.LANDING.m)
  assert.deepEqual([b.legacy.W, b.legacy.H], [0, 0])
  assert.deepEqual(b.buildings, [])
})

test('the blank island builds without the retired issues (floors.office, door.missing, stairs.anchor)', () => {
  for (const own of [false, true]) {
    const codes = LayoutBuild.build(LayoutDefault.blank('m'), { own }).issues.map(i => i.code)
    for (const c of ['floors.office', 'door.missing', 'stairs.anchor']) assert.ok(!codes.includes(c), c)
    // what is left is the land's and the blocks' stand-ins, retired by later tasks (8, 11)
    assert.deepEqual(codes.filter(c => !/^(scenery|rest|block)\./.test(c)), [])
  }
  // the default's floors moved off today's box are no issue either
  const d = LayoutDefault.make()
  d.floors = d.floors.slice(0, 10)
  assert.deepEqual(LayoutBuild.build(d).issues, [])
})

test('rev.shell: the same while only walls or items change; new when a floor, a path or a flower does', () => {
  const r = doc => LayoutBuild.build(doc).rev.shell
  const base = r(LayoutDefault.make())
  assert.equal(r(LayoutDefault.make()), base, 'the same document, the same number')
  const edit = f => {
    const d = LayoutDefault.make()
    f(d)
    return r(d)
  }
  assert.equal(edit(d => d.walls.pop()), base, 'a wall')
  assert.equal(edit(d => (d.walls[4].st = 'white')), base, 'a wall\'s style')
  assert.equal(edit(d => (d.items.find(it => it.id === 'desk.0').x += 1)), base, 'an item')
  assert.equal(edit(d => (d.items.find(it => it.id === 'window.0').u = 0.5)), base, 'a mounted item')
  const floor = edit(d => (d.floors[0].n -= 1))
  assert.notEqual(floor, base, 'a floor cell')
  assert.equal(edit(d => (d.floors[0].n -= 1)), floor, 'the same shell again, the same number')
  assert.notEqual(edit(d => (d.floors[0].c = 1)), base, 'a floor\'s colour')
  assert.notEqual(edit(d => d.paths.pop()), base, 'a path')
  assert.notEqual(edit(d => d.paths.push({ id: 'pt', k: 'tiles', x: 30, y: 0, n: 2, st: 'stone' })), base, 'tiles')
  assert.notEqual(edit(d => (d.cover[0].x += 1)), base, 'a flower')
})

test('BuildShell.make takes at most 1 ms on the default (median of 9)', () => {
  const a = { layout: D, items: B.items, grid: B.grid, wc: B.legacy.WC }
  for (let i = 0; i < 20; i++) BuildShell.make(a)
  const ts = []
  for (let i = 0; i < 9; i++) {
    const t = performance.now()
    BuildShell.make(a)
    ts.push(performance.now() - t)
  }
  ts.sort((p, q) => p - q)
  assert.ok(ts[4] <= 1, `median ${ts[4].toFixed(3)} ms`)
})

// Fix round 1: a door whose outside is +x or +y steps people in from outside it too (⌊pt⌋ the outer cell), so the reach
// flood (web/layout-reach.js; seeded at the landing and the door's inner cell since GĐ3 Task 9) stands outside.
test('an east and a south door: pt 0.9 of a tile outside the edge, ⌊pt⌋ the outer cell, the flood starts there', () => {
  const room = (at, open) => {
    const flat = Array.from({ length: 5 }, (_, y) => ({ y, x: 0, n: 8, st: 'tile', lv: 0 }))
    const walls = [
      { e: '0,0,n', n: 8, k: 'wall' },
      { e: '0,0,w', n: 5, k: 'wall' },
      { e: '8,0,w', n: 5, k: 'wall' },
      { e: '0,5,n', n: 8, k: 'wall' },
    ].filter(w => w.e !== open.e)
    return doc({ floors: flat, walls: [...walls, ...open.runs], items: [{ id: 'd', d: 'door.exit', at }] })
  }
  const cases = [
    {
      at: '8,2,w',
      open: {
        e: '8,0,w',
        runs: [
          { e: '8,0,w', n: 2, k: 'wall' },
          { e: '8,2,w', n: 1, k: 'wall', open: 'door' },
          { e: '8,3,w', n: 2, k: 'wall' },
        ],
      },
      inner: [7, 2], outer: [8, 2], pt: [8.9, 2],
    },
    {
      at: '3,5,n',
      open: {
        e: '0,5,n',
        runs: [
          { e: '0,5,n', n: 3, k: 'wall' },
          { e: '3,5,n', n: 1, k: 'wall', open: 'door' },
          { e: '4,5,n', n: 4, k: 'wall' },
        ],
      },
      inner: [3, 4], outer: [3, 5], pt: [3, 5.9],
    },
  ]
  for (const c of cases) {
    const b = LayoutBuild.build(room(c.at, c.open)),
      [d] = b.shell.doors
    assert.deepEqual([d.inner, d.outer, d.pt, d.bld], [c.inner, c.outer, c.pt, 0], c.at)
    assert.deepEqual(b.legacy.DOOR, { tile: c.inner, pt: c.pt }, c.at)
    const cell = b.legacy.DOOR.pt.map(Math.floor)
    assert.deepEqual(cell, c.outer, c.at + ': ⌊pt⌋ is outside')
    assert.equal(b.shell.level[b.grid.idx(cell[0], cell[1])], -1, c.at + ': no floor at the step-in cell')
    // GĐ3 Task 9: the flood starts at the landing (since GĐ5 Task 1 the dock, [-4, 7]) and every door's inner cell
    // (no longer at ⌊DOOR.pt⌋ itself); it still stands outside the door, over the lawn from the landing
    assert.deepEqual(LayoutReach.seeds(b).slice(0, 2), [[-4, 7], c.inner], c.at)
    const reach = LayoutReach.of(b)
    assert.equal(reach.seen[b.grid.idx(c.outer[0], c.outer[1])], 1, c.at + ': the flood stands outside')
    // (through the door itself only once the walking grid reads the shell's doors, Task 3: today's grid lets people
    // onto a floor by the stairs alone)
  }
})

test('rev.shell keeps only the last few shells: a key used again within them keeps its number', () => {
  const r = f => {
    const d = LayoutDefault.make()
    f(d)
    return LayoutBuild.build(d).rev.shell
  }
  const first = r(d => (d.floors[0].n = 20))
  for (let i = 0; i < 3; i++) r(d => (d.floors[0].n = 10 + i))
  assert.equal(r(d => (d.floors[0].n = 20)), first, 'within the last four')
  for (let i = 0; i < 5; i++) r(d => (d.floors[0].n = 1 + i))
  assert.notEqual(r(d => (d.floors[0].n = 20)), first, 'dropped after five others: a new number')
})
