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
const { BuildLand } = loadWeb('build-land')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { SkyLogic } = loadWeb('sky-logic')
const { RestroomLogic } = loadWeb('restroom-logic')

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
      assert.equal(S.style[i], on ? 1 : 0, `style ${x},${y}`)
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
  assert.deepEqual(BuildLand.LANDING, { m: [-1, 7] })
  const b = LayoutBuild.build(LayoutDefault.blank('m'))
  assert.deepEqual(b.legacy.DOOR, { tile: [-1, 7], pt: [-0.5, 7.5] })
  assert.notEqual(b.legacy.DOOR.tile, BuildLand.LANDING.m)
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
  assert.notEqual(edit(d => (d.floors[0].c = 1)), base, 'a floor\'s colour')
  assert.notEqual(edit(d => d.paths.pop()), base, 'a path')
  assert.notEqual(edit(d => d.paths.push({ id: 'pt', k: 'tiles', x: 30, y: 0, n: 2, st: 'stone' })), base, 'tiles')
  assert.notEqual(edit(d => (d.cover[0].x += 1)), base, 'a flower')
  assert.equal(edit(d => (d.floors[0].n -= 1)), floor, 'the same shell again, the same number')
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
