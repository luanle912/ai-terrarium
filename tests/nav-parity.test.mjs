// Paths read one grid (docs/plans/2026-11-20-island-builder-gd1-plan.md, Task 8): bfs() and startCell() in
// web/office-util.js ask the walking grid (built.grid.canStep, built.grid.cost, built.grid.start) instead of building
// a closure over BLOCK, LAWN_WALK, EDGE, the restroom and the stairs on every call. The old closure is kept here as it
// stood (web/office-util.js at ce1df42), over a scene's sets instead of the live bindings, and the grid must answer
// exactly as it did: every step between neighbouring cells of the island's box, every cell's cost and start, and 500
// seeded routes, cell for cell. The planner (SkyLogic.cheapestPath) is the same on both sides.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { loadWeb } from './web.mjs'
import { loadSkyLogic } from './load-sky-logic.mjs'

const SkyLogic = loadSkyLogic()
const { RestroomLogic } = loadWeb('restroom-logic')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { SceneLayout } = loadWeb('scene-layout')
const S = loadWeb('office-scene')
const U = loadWeb('office-util')

// ---- the old closure, as web/office-util.js had it (ce1df42), the scene's sets passed in ----
function oldNav({ BLOCK, EDGE, H, ISLAND, LAWN_WALK, PAVED, STAIRS, W, WC, WC_WALK }) {
  function startCell(x, y) {
    const fx = Math.floor(x),
      fy = Math.floor(y),
      fk = fx + ',' + fy;
    if ((LAWN_WALK.has(fk) || WC.floorSet.has(fk)) && fy >= 0 && (fx >= 0 || fy >= H)) return [fx, fy];
    return [Math.min(W - 1, Math.max(0, fx)), Math.min(H - 1, Math.max(0, fy))];
  }
  // bfs() split in two only so the test can ask its closure directly: parts(to) is everything bfs(from, to) built
  // before calling the planner, unchanged.
  function parts(to) {
    const key = p => p[0] + ',' + p[1],
      inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
    const ok = (x, y) => {
      const k = x + ',' + y;
      return inside(x, y) ? !BLOCK.has(k) : WC.floorSet.has(k) ? WC_WALK.has(k) : LAWN_WALK.has(k);
    };
    const canStep = (c, n) => {
      if (EDGE.has(key(c) + '|' + key(n))) return false;
      const s = RestroomLogic.step(WC, c, n, inside);
      if (s === false || (s === null && !SkyLogic.canCross(c, n, W, H, STAIRS))) return false;
      return ok(n[0], n[1]) || (n[0] === to[0] && n[1] === to[1]);
    };
    const cost = n =>
      inside(n[0], n[1]) || WC.floorSet.has(key(n)) || ISLAND.paths.cells.has(key(n)) || PAVED.has(key(n))
        ? 1
        : SkyLogic.GRASS_COST;
    return { canStep, cost, ok };
  }
  function bfs(from, to) {
    const { canStep, cost } = parts(to);
    return SkyLogic.cheapestPath(from, to, canStep, cost);
  }
  return { startCell, parts, bfs }
}

// Where start() changed on purpose in GĐ3 (Task 3, tests/nav-shell.test.mjs holds the new rule there): the lawn of D
// (off the floors, y < 0 or x < 0 and y < H: the old start pulled it into the office, now one starts where one
// stands) and the cells nobody may be on (off the floors and the lawn walked: now the nearest cell that is, by steps
// since GĐ5 Q19). Off the grid one starts on the landing (GĐ5 Q19). Every other cell starts exactly as before.
const startChanged = (L, x, y) => {
  const k = x + ',' + y, floor = (x >= 0 && y >= 0 && x < L.W && y < L.H) || L.WC.floorSet.has(k)
  if (floor) return false
  return !L.LAWN_WALK.has(k) || y < 0 || (x < 0 && y < L.H)
}
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const NOWHERE = [-1e6, -1e6]
const seeded = (a = 7) => () => {
  a = (a + 0x6d2b79f5) | 0
  let t = Math.imul(a ^ (a >>> 15), 1 | a)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
// the default build and the Christmas one (its tree indoors and its cathedral's ground taken)
const BUILDS = [
  ['default', () => LayoutBuild.build(LayoutDefault.make())],
  ['christmas', () => LayoutBuild.build(LayoutDefault.make(), { events: ['christmas'] })],
]

for (const [name, make] of BUILDS) {
  test(`${name}: every step between neighbouring cells of the island's box is allowed exactly as before`, () => {
    const B = make(), L = B.legacy, g = B.grid, old = oldNav(L), far = old.parts(NOWHERE)
    const { minX, maxX, minY, maxY } = L.ISLAND.bounds
    let pairs = 0, open = 0, rim = 0
    for (let y = minY; y < maxY; y++)
      for (let x = minX; x < maxX; x++)
        for (const [dx, dy] of N4) {
          const a = [x, y], b = [x + dx, y + dy], within = b[0] >= minX && b[0] < maxX && b[1] >= minY && b[1] < maxY
          const want = far.canStep(a, b), toB = old.parts(b).canStep(a, b)
          assert.equal(g.canStep(a, b), want, `${a} -> ${b}`)
          assert.equal(g.canStep(a, b, b), toB, `${a} -> ${b}, the goal`)
          if (within) pairs++
          else rim++
          if (want) open++
        }
    assert.equal(pairs, 2 * ((maxX - minX - 1) * (maxY - minY) + (maxX - minX) * (maxY - minY - 1)))
    assert.ok(pairs > 8000 && open > 1000, `${pairs} pairs, ${open} open`)
    assert.ok(rim > 0)
  })

  test(`${name}: every cell costs exactly as before, and starts so but where start changed on purpose`, () => {
    const B = make(), L = B.legacy, g = B.grid, old = oldNav(L), { cost } = old.parts(NOWHERE)
    const { minX, maxX, minY, maxY } = L.ISLAND.bounds
    let cells = 0
    for (let y = minY - 1; y <= maxY; y++)
      for (let x = minX - 1; x <= maxX; x++) {
        assert.equal(g.cost([x, y]), cost([x, y]), `cost of ${x},${y}`)
        const inBox = x >= minX && x < maxX && y >= minY && y < maxY
        // (GĐ5 Q19: off the grid one starts on the landing, the boat dock, not in the office's box)
        for (const [fx, fy] of [[x, y], [x + 0.5, y + 0.25], [x + 0.99, y + 0.99]])
          if (!inBox) assert.deepEqual(g.start(fx, fy), B.landing, `start at ${fx},${fy}: off the grid`)
          else if (!startChanged(L, x, y))
            assert.deepEqual(g.start(fx, fy), old.startCell(fx, fy), `start at ${fx},${fy}`)
        cells++
      }
    assert.equal(cells, (maxX - minX + 2) * (maxY - minY + 2))
  })
}

test("the grid's grass costs what the planner's does", () => {
  assert.equal(loadWeb('build-grid').BuildGrid.GRASS, SkyLogic.GRASS_COST)
})

test('500 seeded routes between walkable cells are the same, cell for cell', () => {
  const B = SceneLayout.built(), L = B.legacy
  assert.equal(S.currentScene(), L, 'the page adopted the last build')
  const old = oldNav(L), { ok } = old.parts(NOWHERE), { minX, maxX, minY, maxY } = L.ISLAND.bounds
  const walk = []
  for (let y = minY; y < maxY; y++) for (let x = minX; x < maxX; x++) if (ok(x, y)) walk.push([x, y])
  const rnd = seeded(8)
  let found = 0, longest = 0
  for (let i = 0; i < 500; i++) {
    const from = walk[Math.floor(rnd() * walk.length)], to = walk[Math.floor(rnd() * walk.length)]
    const want = old.bfs(from, to), g = B.grid
    const grid = SkyLogic.cheapestPath(from, to, (c, n) => g.canStep(c, n, to), g.cost)
    assert.deepEqual(grid, want, `route ${i} on the grid: ${from} -> ${to}`)
    assert.deepEqual(U.bfs(from, to), want, `route ${i} by bfs(): ${from} -> ${to}`)
    if (want.length) found++
    longest = Math.max(longest, want.length)
  }
  assert.ok(found > 400 && longest > 40, `${found} routes found, the longest ${longest} steps`)
})

test('a scene adopted from elsewhere is walked by a grid of its own, the same way', () => {
  const { buildLegacy } = loadWeb('layout-build')
  const { SceneWire } = loadWeb('scene-wire')
  const was = S.currentScene(), L = SceneWire.decode(SceneWire.encode(buildLegacy()))
  try {
    S.adopt(L)
    const old = oldNav(L), rnd = seeded(3), { ok } = old.parts(NOWHERE), walk = []
    const { minX, maxX, minY, maxY } = L.ISLAND.bounds
    for (let y = minY; y < maxY; y++) for (let x = minX; x < maxX; x++) if (ok(x, y)) walk.push([x, y])
    for (let i = 0; i < 100; i++) {
      const from = walk[Math.floor(rnd() * walk.length)], to = walk[Math.floor(rnd() * walk.length)]
      assert.deepEqual(U.bfs(from, to), old.bfs(from, to), `route ${i}: ${from} -> ${to}`)
      if (!startChanged(L, to[0], to[1]))
        assert.deepEqual(U.startCell(to[0] + 0.5, to[1] + 0.5), old.startCell(to[0] + 0.5, to[1] + 0.5))
    }
  } finally {
    S.adopt(was)
  }
})
