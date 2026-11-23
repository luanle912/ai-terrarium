// People walk the shell (docs/plans/2026-11-20-island-builder-gd3-plan.md, Task 3): BuildGrid.nav(grid, L, shell)
// steps by the shell's edges and levels. A step a -> b across edge E: (1) a WALL, LOW or PLANTER on E with no DOOR
// stops it; (2) between cells of one height it goes (the restroom's own rule and the smoking corner's rail as before);
// (3) between heights only up or down a flight (E has STAIR). The default walks exactly as at the GĐ2 head
// (tests/fixtures/nav-gd2.json, tools/record-nav.mjs) but for `start` on the lawn behind and left of the office (set D
// below), which the old start pulled into the office: there a person now starts where they stand.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { loadWeb } from './web.mjs'
import { SHAPES, doc } from './fixtures/shell-shapes.mjs'

const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { BuildLand } = loadWeb('build-land')
const { SkyLogic } = loadWeb('sky-logic')
const { SceneLayout } = loadWeb('scene-layout')
const { SceneWire } = loadWeb('scene-wire')

const FX = JSON.parse(readFileSync(new URL('./fixtures/nav-gd2.json', import.meta.url), 'utf8'))
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const bytes = s => new Uint8Array(Buffer.from(s, 'base64'))
const bit = (a, n) => ((a[n >> 3] >> (n & 7)) & 1) === 1
const pairs = s => {
  const a = Int8Array.from(Buffer.from(s, 'base64'), v => (v << 24) >> 24), out = []
  for (let i = 0; i < a.length; i += 2) out.push([a[i], a[i + 1]])
  return out
}
const B = LayoutBuild.build(LayoutDefault.make()), g = B.grid, L = B.legacy
const { minX, maxX, minY, maxY } = FX.box
const floorAt = (x, y) => {
  const i = g.idx(x, y)
  return (i >= 0 && B.shell.level[i] >= 0) || L.WC.floorSet.has(x + ',' + y)
}
// D: the lawn behind the office (y < 0) and left of it (x < 0, y < 14), off every floor
const inD = (x, y) => !floorAt(x, y) && (y < 0 || (x < 0 && y < 14))

test('the default: every step between neighbouring cells of the island\'s box is the GĐ2 head\'s', () => {
  assert.equal(FX.commit.slice(0, 7), 'a1ad2f5')
  assert.deepEqual({ minX, maxX, minY, maxY }, L.ISLAND.bounds)
  const step = bytes(FX.step), stepTo = bytes(FX.stepTo)
  let n = 0, open = 0
  for (let y = minY; y < maxY; y++)
    for (let x = minX; x < maxX; x++)
      for (const [dx, dy] of N4) {
        const a = [x, y], b = [x + dx, y + dy]
        assert.equal(g.canStep(a, b), bit(step, n), `${a} -> ${b}`)
        assert.equal(g.canStep(a, b, b), bit(stepTo, n), `${a} -> ${b}, the goal`)
        if (bit(step, n)) open++
        n++
      }
  assert.ok(n > 8000 && open > 1000, `${n} pairs, ${open} open`)
})

// a cell anyone may be on: a floor (the shell's or the restroom's) or the lawn people walk
const here = (x, y) => floorAt(x, y) || L.LAWN_WALK.has(x + ',' + y)
test('the default: every cell costs as at the GĐ2 head, starts so where anyone may be but on the lawn of D', () => {
  const cheap = bytes(FX.cheap), start = pairs(FX.start)
  let n = 0, d = 0, near = 0
  for (let y = minY - 1; y <= maxY; y++)
    for (let x = minX - 1; x <= maxX; x++) {
      assert.equal(g.cost([x, y]) === 1, bit(cheap, n), `cost of ${x},${y}`)
      const door = B.shell.doors.find(q => q.outer[0] === x && q.outer[1] === y)
      for (const [fx, fy] of [[x + 0.5, y + 0.5], [x, y], [x + 0.99, y + 0.01]]) {
        const s = g.start(fx, fy)
        if (door) assert.deepEqual(s, door.inner, `start at ${fx},${fy}: the door's outer cell`)
        else if (inD(x, y) && here(x, y)) assert.deepEqual(s, [x, y], `start at ${fx},${fy} (D, on the lawn)`)
        else if (here(x, y) || g.idx(x, y) < 0) assert.deepEqual(s, start[n], `start at ${fx},${fy}`)
        else {
          // a cell nobody may be on (a tree, the water, off the land): the nearest that is, within three steps (ties
          // by y, then x), else the old way (into the office's box)
          const dist = Math.abs(s[0] - x) + Math.abs(s[1] - y)
          if (dist >= 1 && dist <= 3) {
            assert.ok(here(s[0], s[1]), `start at ${fx},${fy}: ${s}`)
            for (let dy = -dist; dy <= dist; dy++)
              for (let dx = -dist; dx <= dist; dx++) {
                const e = Math.abs(dx) + Math.abs(dy), c = [x + dx, y + dy]
                const before = e < dist || (e === dist && (c[1] < s[1] || (c[1] === s[1] && c[0] < s[0])))
                if (e >= 1 && before) assert.ok(!here(c[0], c[1]), `start at ${fx},${fy}: ${c} is nearer than ${s}`)
              }
          } else assert.deepEqual(s, start[n], `start at ${fx},${fy}: none near`)
          if (dist > 3)
            for (let dy = -3; dy <= 3; dy++)
              for (let dx = -3; dx <= 3; dx++)
                if (Math.abs(dx) + Math.abs(dy) <= 3) assert.ok(!here(x + dx, y + dy), `${x + dx},${y + dy} is near`)
        }
      }
      if (inD(x, y) && here(x, y) && !door) d++
      if (!here(x, y) && g.idx(x, y) >= 0 && (g.start(x + 0.5, y + 0.5)[0] !== start[n][0] ||
        g.start(x + 0.5, y + 0.5)[1] !== start[n][1])) near++
      n++
    }
  assert.ok(d > 400, `${d} lawn cells of D start where they are`)
  assert.ok(near > 0, `${near} cells nobody may be on start on the lawn near them`)
})

test('the default: 500 seeded routes between real places are the GĐ2 head\'s, cell for cell', () => {
  let found = 0
  for (const [fx, fy, tx, ty, steps] of FX.routes) {
    const to = [tx, ty], want = pairs(steps)
    const got = SkyLogic.cheapestPath([fx, fy], to, (c, nb) => g.canStep(c, nb, to), g.cost)
    assert.deepEqual(got, want, `${fx},${fy} -> ${to}`)
    if (want.length) found++
  }
  assert.equal(FX.routes.length, 500)
  assert.ok(found > 450, `${found} found`)
})

test('the default: someone at the way in (outside the EXIT door) starts on its inner cell', () => {
  const [door] = B.shell.doors
  assert.deepEqual(g.start(door.pt[0], door.pt[1]), door.inner)
  assert.deepEqual(g.start(door.outer[0] + 0.5, door.outer[1] + 0.5), door.inner)
})

// ---- shapes ----
const LANDING = BuildLand.LANDING.m
const build = shape => LayoutBuild.build(doc(shape), { own: true })
// the cells reached from `from` by steps nobody's goal (grid.canStep(a, b))
function reach(grid, from) {
  const seen = new Set([from.join()]), q = [from]
  while (q.length) {
    const a = q.shift()
    for (const [dx, dy] of N4) {
      const b = [a[0] + dx, a[1] + dy], k = b.join()
      if (seen.has(k) || !grid.canStep(a, b)) continue
      seen.add(k)
      q.push(b)
    }
  }
  return seen
}
const floorCells = Bt => {
  const out = []
  for (const b of Bt.shell.buildings)
    for (const i of b.cells) out.push([(i % Bt.grid.w) + Bt.grid.x0, Math.floor(i / Bt.grid.w) + Bt.grid.y0])
  return out
}

test('L raised with a south flight: every floor cell is reached from the landing; without the flight none', () => {
  const up = build(SHAPES.Lstairs), cells = floorCells(up)
  assert.equal(cells.length, 48)
  const r = reach(up.grid, LANDING)
  for (const c of cells) assert.ok(r.has(c.join()), `${c} reached`)
  assert.ok(up.grid.canStep([1, 8], [1, 7]) && up.grid.canStep([2, 7], [2, 8]), 'up and down the flight')
  const none = build({ ...SHAPES.Lstairs, items: [] }), rn = reach(none.grid, LANDING)
  for (const c of floorCells(none)) assert.ok(!rn.has(c.join()), `${c} not reached`)
  assert.ok(!none.grid.canStep([1, 8], [1, 7]), 'no flight: no step up')
})

test('two flat with no walls: people walk onto it straight from the grass', () => {
  const Bt = build(SHAPES.flat2), r = reach(Bt.grid, LANDING)
  for (const c of floorCells(Bt)) assert.ok(r.has(c.join()), `${c} reached`)
  assert.ok(Bt.grid.canStep([-1, 1], [0, 1]) && Bt.grid.canStep([0, 3], [0, 2]) && Bt.grid.canStep([2, 2], [2, 3]))
  assert.equal(Bt.grid.cost([1, 1]), 1)
})

test('a flat room walled round with a door: in and out by the door only', () => {
  const Bt = build(SHAPES.ringDoor), gr = Bt.grid, r = reach(gr, LANDING)
  for (const c of floorCells(Bt)) assert.ok(r.has(c.join()), `${c} reached`)
  let crossings = 0
  for (const [x, y] of floorCells(Bt))
    for (const [dx, dy] of N4) {
      const b = [x + dx, y + dy]
      if (b[0] >= 0 && b[0] < 4 && b[1] >= 0 && b[1] < 4) continue
      const door = x === 0 && y === 2 && dx === -1
      assert.equal(gr.canStep([x, y], b), door, `${x},${y} -> ${b}`)
      assert.equal(gr.canStep(b, [x, y]), door, `${b} -> ${x},${y}`)
      if (door) crossings++
    }
  assert.equal(crossings, 1)
  const [d] = Bt.shell.doors
  assert.deepEqual(gr.start(d.pt[0], d.pt[1]), [0, 2])
  // the same room with no door: nobody gets in
  const shut = build(SHAPES.ring), rs = reach(shut.grid, LANDING)
  for (const c of floorCells(shut)) assert.ok(!rs.has(c.join()), `${c} not reached`)
})

test('a door on a raised floor with no stairs is not walked through; someone there starts inside', () => {
  const Bt = build(SHAPES.Ldoor), gr = Bt.grid
  assert.ok(!gr.canStep([-1, 5], [0, 5]) && !gr.canStep([0, 5], [-1, 5]))
  const r = reach(gr, LANDING)
  for (const c of floorCells(Bt)) assert.ok(!r.has(c.join()), `${c} not reached`)
  const [d] = Bt.shell.doors
  assert.deepEqual(gr.start(d.pt[0], d.pt[1]), d.inner)
  assert.deepEqual(L.DOOR.tile, B.shell.doors[0].inner)
})

test('start: off where anyone stands, the nearest cell stood on (ties by y, then x)', () => {
  const Bt = build(SHAPES.flat2), gr = Bt.grid, P = Bt.legacy.LAWN_WALK
  // a cell nobody stands on with standing cells round it
  let cell = null
  for (let y = gr.y0; y < gr.y0 + gr.h && !cell; y++)
    for (let x = gr.x0; x < gr.x0 + gr.w && !cell; x++) {
      const k = x + ',' + y
      if (!P.has(k) && P.has(x + ',' + (y - 1)) && P.has(x - 1 + ',' + y) && gr.cost([x, y]) !== 1) cell = [x, y]
    }
  assert.ok(cell)
  assert.deepEqual(gr.start(cell[0] + 0.5, cell[1] + 0.5), [cell[0], cell[1] - 1], 'the one above wins the tie')
})

test('a scene from elsewhere (SceneWire) walks as its build does', () => {
  const Bt = build(SHAPES.ringDoor), copy = SceneWire.decode(SceneWire.encode(Bt.legacy))
  const g2 = SceneLayout.gridOf(copy)
  assert.notEqual(g2, Bt.grid)
  for (let y = -3; y < 6; y++)
    for (let x = -3; x < 6; x++)
      for (const [dx, dy] of N4) {
        const a = [x, y], b = [x + dx, y + dy]
        assert.equal(g2.canStep(a, b), Bt.grid.canStep(a, b), `${a} -> ${b}`)
        assert.equal(g2.canStep(a, b, b), Bt.grid.canStep(a, b, b), `${a} -> ${b}, the goal`)
        assert.deepEqual(g2.start(x + 0.5, y + 0.5), Bt.grid.start(x + 0.5, y + 0.5))
      }
})

test('a scene from elsewhere with no shell kept (an older file) walks as today\'s office', () => {
  const bare = { ...SceneWire.decode(SceneWire.encode(L)) }
  assert.equal(bare.shell, undefined)
  const g2 = SceneLayout.gridOf(bare)
  for (let y = minY; y < maxY; y++)
    for (let x = minX; x < maxX; x++)
      for (const [dx, dy] of N4) {
        const a = [x, y], b = [x + dx, y + dy]
        assert.equal(g2.canStep(a, b), g.canStep(a, b), `${a} -> ${b}`)
        assert.equal(g2.canStep(a, b, b), g.canStep(a, b, b), `${a} -> ${b}, the goal`)
      }
  for (let y = minY; y < maxY; y++)
    for (let x = minX; x < maxX; x++) assert.deepEqual(g2.start(x + 0.5, y + 0.5), g.start(x + 0.5, y + 0.5))
  assert.equal(SceneLayout.shellOf(bare).ground(3, 3), 8)
  assert.equal(SceneLayout.shellOf(bare).ground(27.5, 7.5), B.shell.ground(27.5, 7.5))
})

// US-12 (GĐ4a fix wave): a path the user paints (k 'tiles') costs 1 as the default's trails do (spec §5.5), grass 2,
// so people keep to it. On a blank medium island: from (4, 4) to (14, 4), a straight line over grass (10 steps,
// cost 20) against a painted path one row down (12 steps, 1 onto it, 10 along at 1, 1 off at 2: cost 13): the route
// takes the path.
test('US-12: a painted path costs 1 and a route keeps to it', () => {
  const { LayoutOps } = loadWeb('layout-ops')
  const base = LayoutDefault.blank('m')
  const doc = LayoutOps.paintPath(base, [4, 5, 15, 6], { st: 'stone' })
  const b = LayoutBuild.build(doc, { own: true }), gr = b.grid
  assert.equal(gr.cost([9, 5]), 1, 'on the path')
  assert.equal(gr.cost([9, 4]), BuildGridOf().GRASS, 'on the grass')
  const route = SkyLogic.cheapestPath([4, 4], [14, 4], (a, c) => gr.canStep(a, c, [14, 4]), c => gr.cost(c))
  assert.ok(route.some(([x, y]) => y === 5 && x > 5 && x < 13), 'along the path: ' + JSON.stringify(route))
  // the blank island without it: the straight line
  const b0 = LayoutBuild.build(base, { own: true })
  assert.equal(b0.grid.cost([9, 5]), BuildGridOf().GRASS)
})
const BuildGridOf = () => loadWeb('build-grid').BuildGrid
