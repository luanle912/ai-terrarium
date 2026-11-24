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
import * as TOWN from '../tools/fixtures/town-layout.js'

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
// GĐ5 Q19: where someone on a cell nobody may be on starts: the nearest cell anyone may be on by steps that cross (no
// wall, no change of height but by a flight: grid.canStep(a, b, b), the step to a goal), at most 3 of them, ties by y,
// then x; none, or off the grid: the landing (the boat dock)
function walkStart(grid, isHere, x, y, landing) {
  if (grid.idx(x, y) < 0) return landing
  let layer = [[x, y]]
  const seen = new Set([x + ',' + y])
  for (let d = 0; d < 3; d++) {
    const next = []
    for (const a of layer)
      for (const [dx, dy] of N4) {
        const b = [a[0] + dx, a[1] + dy], k = b.join()
        if (seen.has(k) || grid.idx(b[0], b[1]) < 0 || !grid.canStep(a, b, b)) continue
        seen.add(k)
        next.push(b)
      }
    const hit = next.filter(c => isHere(c[0], c[1])).sort((p, q) => p[1] - q[1] || p[0] - q[0])
    if (hit.length) return hit[0]
    layer = next
  }
  return landing
}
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
        else if (here(x, y)) assert.deepEqual(s, start[n], `start at ${fx},${fy}`)
        // a cell nobody may be on (a tree, the water, off the land) and off the grid: by steps (GĐ5 Q19)
        else assert.deepEqual(s, walkStart(g, here, x, y, B.landing), `start at ${fx},${fy}`)
      }
      if (inD(x, y) && here(x, y) && !door) d++
      if (!here(x, y) && g.idx(x, y) >= 0 && (g.start(x + 0.5, y + 0.5)[0] !== start[n][0] ||
        g.start(x + 0.5, y + 0.5)[1] !== start[n][1])) near++
      n++
    }
  assert.ok(d > 400, `${d} lawn cells of D start where they are`)
  assert.ok(near > 0, `${near} cells nobody may be on start on the lawn near them`)
})

// GĐ5 Q19: someone on a cell nobody may be on beside a wall, whose nearest cell anyone may be on (Manhattan) is on the
// wall's other side, starts on a cell of their own side: the town's buildings have such cells (a desk against a wall)
test('start: by a wall, the nearest cell stood on across it is not taken; one on this side is', () => {
  const { town } = TOWN
  const T = LayoutBuild.build(town('m'), { own: true }), tg = T.grid, TL = T.legacy
  const tFloor = (x, y) => {
    const i = tg.idx(x, y)
    return (i >= 0 && T.shell.level[i] >= 0) || TL.WC.floorSet.has(x + ',' + y)
  }
  const tHere = (x, y) => tg.idx(x, y) >= 0 && (tFloor(x, y) || TL.LAWN_WALK.has(x + ',' + y))
  let across = 0
  for (let y = tg.y0; y < tg.y0 + tg.h; y++)
    for (let x = tg.x0; x < tg.x0 + tg.w; x++) {
      if (tHere(x, y) || T.shell.doors.some(q => q.outer[0] === x && q.outer[1] === y)) continue
      let man = null
      for (let d = 1; d <= 3 && !man; d++)
        for (let dy = -d; dy <= d && !man; dy++)
          for (let dx = -d; dx <= d; dx++)
            if (Math.abs(dx) + Math.abs(dy) === d && tHere(x + dx, y + dy)) {
              man = [x + dx, y + dy]
              break
            }
      const s = tg.start(x + 0.5, y + 0.5)
      assert.deepEqual(s, walkStart(tg, tHere, x, y, T.landing), `start at ${x},${y}`)
      // the Manhattan-nearest cell is one no crossing step of three reaches: it is behind a wall (or a height)
      if (man && man.join() !== s.join() && Math.abs(man[0] - x) + Math.abs(man[1] - y) === 1 &&
        !tg.canStep([x, y], man, man)) {
        across++
        assert.ok(s.join() === T.landing.join() || walkStart(tg, (u, v) => u === s[0] && v === s[1], x, y, null),
          `${x},${y} starts on its own side: ${s}, not ${man}`)
      }
    }
  assert.ok(across > 0, 'some cell beside a wall has its nearest cell across it')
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
  // (GĐ5 Q19: but where nobody may be on any cell near, where a build starts someone on its landing, the boat dock,
  // which an older file does not keep: there it starts them in the way in's building as before)
  let off = 0
  for (let y = minY; y < maxY; y++)
    for (let x = minX; x < maxX; x++) {
      const s = g.start(x + 0.5, y + 0.5)
      if (s[0] !== B.landing[0] || s[1] !== B.landing[1] || walkStart(g, here, x, y, null))
        assert.deepEqual(g2.start(x + 0.5, y + 0.5), s)
      else {
        off++
        const W = L.W, H = L.H
        assert.deepEqual(g2.start(x + 0.5, y + 0.5), [Math.min(W - 1, Math.max(0, x)), Math.min(H - 1, Math.max(0, y))])
      }
    }
  assert.ok(off > 0)
  // a copy that keeps the build's own (non-enumerable) fields walks to its landing too
  const kept = SceneWire.decode(SceneWire.encode(L))
  assert.deepEqual(kept.landing, B.landing)
  for (let y = minY; y < maxY; y++)
    for (let x = minX; x < maxX; x++)
      assert.deepEqual(SceneLayout.gridOf(kept).start(x + 0.5, y + 0.5), g.start(x + 0.5, y + 0.5))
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
