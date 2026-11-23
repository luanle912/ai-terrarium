// The GĐ2 perf gate for paths (docs/plans/2026-11-20-island-builder-gd2-plan.md, "Ràng buộc chung" and B18): bfs()
// (web/office-util.js, SkyLogic.cheapestPath over the adopted scene's grid) plans the longest walks of the default
// island, of the heavy layout (tools/fixtures/heavy-layout.js), of the raised L (GĐ3), of town('l') (GĐ4a) and of
// terrain('l') (GĐ4b Task 8) in at most 1.5 ms each.
// This replaces the timing line of tests/sky-logic.test.mjs ("the longest walks ... < 3 ms", which timed the planner
// over a closure of its own and failed now and then when the suite ran its files in parallel): the same planner, timed
// here on the paths the page really walks, at the gate's number. The longest walks are the longest of 400 seeded routes between walkable
// cells. A busy machine can stretch any one run, so: two warm-up batches, a batch reads the median of nine timings
// (each the mean of the walks, run five times), and a batch over the limit is measured again, up to three batches.
// A planner really slower than 1.5 ms fails all three. The reading is tests/timing.mjs's steady(), shared by the
// suite's other timing gates.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { loadWeb } from './web.mjs'
import { steady } from './timing.mjs'
import { heavy } from '../tools/fixtures/heavy-layout.js'
import { town } from '../tools/fixtures/town-layout.js'
import { terrain } from '../tools/fixtures/terrain-layout.js'
import { SHAPES, doc as shapeDoc } from './fixtures/shell-shapes.mjs'

const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { BuildGrid } = loadWeb('build-grid')
const S = loadWeb('office-scene')
const U = loadWeb('office-util')

const LIMIT_MS = 1.5

function seeded(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// The cells a person may stand on (where a route may start and end), from the build's grid.
function walkable(B) {
  const g = B.grid, out = []
  for (let y = g.y0; y < g.y0 + g.h; y++)
    for (let x = g.x0; x < g.x0 + g.w; x++) if (g.flags[g.idx(x, y)] & BuildGrid.PERSON) out.push([x, y])
  return out
}

function longestWalks(B, n) {
  const cells = walkable(B), rnd = seeded(18), routes = []
  for (let i = 0; i < 400; i++) {
    const from = cells[Math.floor(rnd() * cells.length)], to = cells[Math.floor(rnd() * cells.length)]
    const len = U.bfs(from, to).length
    if (len) routes.push([len, from, to])
  }
  return routes.sort((a, b) => b[0] - a[0]).slice(0, n)
}

// one sample: the mean of the walks, run five times
function sample(walks) {
  const t0 = performance.now()
  for (let r = 0; r < 5; r++) for (const [, from, to] of walks) U.bfs(from, to)
  return (performance.now() - t0) / 5 / walks.length
}

for (const [name, doc, opts] of [
  ['the default island', () => LayoutDefault.make(), {}],
  ['the heavy layout', heavy, { own: true }],
  // GĐ3 Task 3: a raised L (tests/fixtures/shell-shapes.mjs Lstairs) walked over its shell, up its south flight
  ['the raised L', () => shapeDoc(SHAPES.Lstairs), { own: true }],
  // GĐ4a Task 4: the large island's town at its limits (tools/fixtures/town-layout.js), walked round five buildings
  ["the large island's town", () => town('l'), { own: true }],
  // GĐ4b Task 8: the large island at its scenery's caps (tools/fixtures/terrain-layout.js): round four lakes, two
  // mountains and their shadows
  ["the large island's terrain", () => terrain('l'), { own: true }],
]) {
  test(`bfs plans the longest walks of ${name} in at most ${LIMIT_MS} ms each (median of nine)`, t => {
    const was = S.currentScene(), B = LayoutBuild.build(doc(), opts)
    try {
      S.adopt(B.legacy)
      const walks = longestWalks(B, 8)
      assert.ok(walks.length === 8 && walks[7][0] > 30, `the longest walks: ${walks.map(w => w[0])} steps`)
      const g = steady(() => sample(walks), LIMIT_MS)
      const said = `median of nine, each batch: ${g.medians.map(v => v.toFixed(3))} ms ` +
        `(walks of ${walks.map(w => w[0])} steps)`
      t.diagnostic(said)
      assert.ok(g.ok, said)
    } finally {
      S.adopt(was)
    }
  })
}
