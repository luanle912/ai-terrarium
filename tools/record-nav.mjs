// Records how people walk the default island (the build's grid: canStep, cost, start, and 500 seeded routes between
// real places) from a checkout of this repository, as tests/fixtures/nav-gd2.json holds it (tests/nav-shell.test.mjs
// reads it back and checks the grid of today against it).
//   node tools/record-nav.mjs <checkout root> <out.json>
// The checkout is loaded through its own tests/web.mjs, so it may be another commit (a `git worktree add` of it).
//   box     the island's bounds { minX, maxX, minY, maxY } (max exclusive)
//   step    base64 bitset: for each cell of the box in (y, x) order, for each side [1,0] [-1,0] [0,1] [0,-1], one bit:
//           grid.canStep(a, b); stepTo the same with b the route's goal, grid.canStep(a, b, b)
//   cheap   base64 bitset over the box grown by one cell on every side, (y, x) order: grid.cost(cell) === 1
//   start   base64 Int8 pairs over that grown box: grid.start(x + 0.5, y + 0.5)
//   routes  [[fromX, fromY, toX, toY, steps]], steps a base64 of Int8 pairs (x, y): SkyLogic.cheapestPath over the
//           grid, from and to drawn (seeded) from the real places: the seats, the idle spots, the way in (its tile
//           and the cell outside it) and the stairs' cells
import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const [root, out] = process.argv.slice(2)
if (!root || !out) throw new Error('usage: node tools/record-nav.mjs <checkout root> <out.json>')
const R = resolve(root)
await import(pathToFileURL(R + '/tests/page-env.mjs').href)
const { loadWeb } = await import(pathToFileURL(R + '/tests/web.mjs').href)
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { SkyLogic } = loadWeb('sky-logic')

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const bits = n => new Uint8Array(Math.ceil(n / 8))
const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64')
const seeded = (a = 7) => () => {
  a = (a + 0x6d2b79f5) | 0
  let t = Math.imul(a ^ (a >>> 15), 1 | a)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const B = LayoutBuild.build(LayoutDefault.make()), g = B.grid, L = B.legacy
const { minX, maxX, minY, maxY } = L.ISLAND.bounds
const step = bits((maxX - minX) * (maxY - minY) * 4), stepTo = bits(step.length * 8)
let n = 0
for (let y = minY; y < maxY; y++)
  for (let x = minX; x < maxX; x++)
    for (const [dx, dy] of N4) {
      const a = [x, y], b = [x + dx, y + dy]
      if (g.canStep(a, b)) step[n >> 3] |= 1 << (n & 7)
      if (g.canStep(a, b, b)) stepTo[n >> 3] |= 1 << (n & 7)
      n++
    }
const grown = (maxX - minX + 2) * (maxY - minY + 2), cheap = bits(grown), start = new Int8Array(2 * grown)
n = 0
for (let y = minY - 1; y <= maxY; y++)
  for (let x = minX - 1; x <= maxX; x++) {
    if (g.cost([x, y]) === 1) cheap[n >> 3] |= 1 << (n & 7)
    const s = g.start(x + 0.5, y + 0.5)
    start[2 * n] = s[0]
    start[2 * n + 1] = s[1]
    n++
  }
const places = [
  ...B.seats.map(s => s.tile),
  ...B.spots.map(s => s.tile),
  L.DOOR.tile,
  L.DOOR.pt.map(Math.floor),
  ...L.STAIRS.flatMap(s =>
    Array.from({ length: s.len }, (_, i) => (s.side === 'east' ? [s.x, s.y + i] : [s.x + i, s.y]))),
]
const rnd = seeded(5), routes = []
for (let i = 0; i < 500; i++) {
  const from = places[Math.floor(rnd() * places.length)], to = places[Math.floor(rnd() * places.length)]
  const path = SkyLogic.cheapestPath(from, to, (c, nb) => g.canStep(c, nb, to), g.cost)
  routes.push([from[0], from[1], to[0], to[1], b64(Int8Array.from(path.flat()))])
}
const commit = execFileSync('git', ['-C', R, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
writeFileSync(out, JSON.stringify({
  commit,
  how: 'node tools/record-nav.mjs <checkout> <out>: the default build\'s grid; see the tool\'s header for the fields',
  box: { minX, maxX, minY, maxY },
  step: b64(step),
  stepTo: b64(stepTo),
  cheap: b64(cheap),
  start: b64(start),
  routes,
}) + '\n')
console.log(`recorded ${commit.slice(0, 7)}: ${routes.length} routes, ${routes.filter(r => r[4]).length} found`)
