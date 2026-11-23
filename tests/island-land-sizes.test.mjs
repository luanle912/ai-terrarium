// The land of the three island sizes (docs/plans/2026-11-23-island-builder-gd4a-plan.md, Task 1, Q1, Q2, Q8):
// IslandLand.landOf(size), made once per size. The medium island is today's, bit for bit; the small and large ones are
// the bare hexagon of IslandLand.SHAPES[size] with the medium island's lake and mountain moved whole by
// IslandLand.SHIFT[size]. BuildLand.LAND, LANDING and DEN by size.
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { loadWeb } from './web.mjs'

const { IslandLand } = loadWeb('island-land')
const { BuildLand } = loadWeb('build-land')
const { LayoutSchema } = loadWeb('layout-schema')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { Catalog } = loadWeb('catalog')

// A deep picture of a value, Sets and Maps as sorted entry lists, to see that nothing was written to it.
const snap = v =>
  JSON.stringify(v, (_, x) =>
    x instanceof Set ? { set: [...x].sort() }
      : x instanceof Map ? { map: [...x].sort((a, b) => (a[0] < b[0] ? -1 : 1)) } : x,
  )
// the medium island, and its picture, before any other size is made
const M = IslandLand.landOf('m')
const M_BEFORE = snap(M)
const S = IslandLand.landOf('s')
const L = IslandLand.landOf('l')
const SIZES = { s: S, l: L }
const ALL = { s: S, m: M, l: L }

const K = (x, y) => x + ',' + y
const at = k => k.split(',').map(Number)
const moved = (cells, [dx, dy]) => new Set([...cells].map(k => K(at(k)[0] + dx, at(k)[1] + dy)))
const sub = (a, b) => [...a].filter(k => !b.has(k))
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const M_CELLS = 1965

test("landOf('m') is today's island, and island-land.test.mjs's own island the same", () => {
  assert.equal(M.cells.size, M_CELLS)
  assert.deepEqual(M, IslandLand.buildIsland({ W: 27, H: 14 }))
  assert.deepEqual(IslandLand.SHAPES.m, IslandLand.centre(27, 14))
  assert.deepEqual(M.shape, IslandLand.SHAPES.m)
  assert.deepEqual(IslandLand.SHIFT, {
    s: { lake: [-7, -7], mountain: [7, 7] },
    m: { lake: [0, 0], mountain: [0, 0] },
    l: { lake: [3, 3], mountain: [-3, -3] },
  })
})

test('landOf: one object per size, made once; making the others writes nothing into the medium one', () => {
  for (const [z, I] of Object.entries(ALL)) assert.equal(IslandLand.landOf(z), I, z)
  assert.equal(snap(M), M_BEFORE)
  assert.throws(() => IslandLand.landOf('xl'), /no island of size xl/)
  for (const I of [S, L]) {
    // new structures, nothing shared with the medium island
    for (const f of ['cells', 'list', 'depth', 'pond', 'waterfall', 'pavilion', 'lotus', 'duckweed', 'ducks', 'rest'])
      assert.notEqual(I[f], M[f], f)
    assert.notEqual(I.pond.cells, M.pond.cells)
    assert.notEqual(I.mountain.cells, M.mountain.cells)
    assert.notEqual(I.mountain.pool.cells, M.mountain.pool.cells)
    assert.notEqual(I.pavilion.path[0], M.pavilion.path[0])
    assert.notEqual(I.ducks.lanes[0], M.ducks.lanes[0])
  }
})

// GĐ4a Task 12 (PO, 23/11): the small and large islands a fifth smaller than Task 1 made them (s 1201 cells at R 18,
// l 3097 at R 29): each within ±2 % of 0.8 times that (s 968 at R 16, l 2500 at R 26); the medium island as it was.
const TASK1 = { s: 1201, l: 3097 }
test('the small and large islands are a fifth smaller than Task 1\'s (±2 %); every cell within ±CELL', () => {
  for (const [z, I] of Object.entries(SIZES)) {
    const want = 0.8 * TASK1[z]
    assert.ok(Math.abs(I.cells.size - want) <= 0.02 * want, `${z}: ${I.cells.size} cells, want ${want} ± 2 %`)
  }
  assert.deepEqual([S.cells.size, L.cells.size], [968, 2500])
  assert.deepEqual([IslandLand.SHAPES.s.R, IslandLand.SHAPES.l.R], [16, 26])
  const n = I => I.cells.size / M_CELLS
  assert.ok(n(S) >= 0.45 && n(S) <= 0.53, 's ' + n(S))
  assert.ok(n(L) >= 1.22 && n(L) <= 1.32, 'l ' + n(L))
  const C = LayoutSchema.LIMITS.CELL
  for (const [z, I] of Object.entries(ALL))
    for (const k of I.cells) {
      const [x, y] = at(k)
      assert.ok(Math.abs(x) <= C && Math.abs(y) <= C, z + ' ' + k)
    }
})

test("the small and large islands: the bare hexagon of their shape, its underside, and no office's things", () => {
  for (const [z, I] of Object.entries(SIZES)) {
    assert.deepEqual(I.shape, IslandLand.SHAPES[z])
    const bare = IslandLand.buildIsland({ shape: IslandLand.SHAPES[z] })
    assert.deepEqual(I.cells, bare.cells, z)
    assert.deepEqual(I.list, bare.list, z)
    assert.deepEqual(I.bounds, bare.bounds, z)
    assert.equal(I.list.length, I.cells.size)
    assert.ok(I.list.every(c => I.depth.get(K(c.x, c.y)) === c.d))
    assert.deepEqual([I.spots, I.decor, I.lamps], [[], [], []])
    assert.deepEqual(I.paths, IslandLand.trailsOf([]))
    // the hexagon's top and bottom points moved by whole cells: the land's box moved by about (dR, dR) each way
    const dR = IslandLand.SHAPES[z].R - IslandLand.SHAPES.m.R
    assert.ok(Math.abs(I.bounds.maxY - M.bounds.maxY - dR) <= 2, z + ' bottom')
    assert.ok(Math.abs(M.bounds.minY - I.bounds.minY - dR) <= 2, z + ' top')
  }
})

test('the lake, the mountain and the pool stand on the land; the falls pour over the shore', () => {
  for (const [z, I] of Object.entries(ALL)) {
    assert.deepEqual(sub(I.pond.cells, I.cells), [], z + ' lake')
    assert.deepEqual(sub(I.mountain.cells, I.cells), [], z + ' mountain')
    assert.deepEqual(sub(I.mountain.pool.cells, I.cells), [], z + ' pool')
    assert.deepEqual(I.mountain.pool.rim.filter(p => !I.cells.has(K(p.x, p.y))), [], z + ' rim')
    assert.ok(I.pond.cells.has(K(I.waterfall.x, I.waterfall.y)), z + ' the falls are lake')
    assert.ok(!I.cells.has(K(I.waterfall.x, I.waterfall.y + 1)), z + ' the falls\' front face is shore')
    // the lake keeps a bank all round but at the falls, as on the medium island
    const open = I => new Set([...I.pond.cells].filter(k => {
      const [x, y] = at(k)
      return N4.some(([a, b]) => !I.cells.has(K(x + a, y + b)))
    }))
    assert.deepEqual(open(I), moved(open(M), IslandLand.SHIFT[z].lake), z + ' the lake\'s open edge')
  }
})

// Task 1 review M1: on the small island the lake and the mountain move towards each other by 14 diagonal cells (Task
// 12's R 16); they keep apart, with lawn between (12 cells apart there, 26 on the medium island, 32 on the large one).
test('the lake and the mountain never touch: a lawn at least 8 cells wide between them on every size', () => {
  for (const [z, I] of Object.entries(ALL)) {
    const hill = new Set([...I.mountain.cells, ...I.mountain.pool.cells])
    assert.deepEqual([...I.pond.cells].filter(k => hill.has(k)), [], z + ' disjoint')
    let gap = Infinity
    for (const a of I.pond.cells)
      for (const b of hill) {
        const [ax, ay] = at(a), [bx, by] = at(b)
        gap = Math.min(gap, Math.max(Math.abs(ax - bx), Math.abs(ay - by)))
      }
    assert.ok(gap >= 8, `${z}: ${gap}`)
  }
})

test("the lake is the medium island's moved by SHIFT.lake, every cell and point; its mask stays as it is", () => {
  for (const [z, I] of Object.entries(SIZES)) {
    const d = IslandLand.SHIFT[z].lake,
      p = q => ({ ...q, x: q.x + d[0], y: q.y + d[1] })
    assert.deepEqual(I.pond.cells, moved(M.pond.cells, d), z)
    assert.deepEqual(I.pond.spots, M.pond.spots.map(p))
    assert.deepEqual(I.waterfall, p(M.waterfall))
    assert.deepEqual(I.pavilion, { ...p(M.pavilion), pillar: p(M.pavilion.pillar), path: M.pavilion.path.map(p) })
    assert.deepEqual(I.lotus, M.lotus.map(p))
    assert.deepEqual(I.duckweed, M.duckweed.map(p))
    assert.deepEqual(I.rest, { bench: p(M.rest.bench), fish: p(M.rest.fish) })
    const r = v => Math.round(v * 100) / 100
    assert.deepEqual(I.ducks.lanes, M.ducks.lanes.map(l => l.map(([x, y]) => [r(x + d[0]), r(y + d[1])])))
    // the scenery's anchors move with it; the catalogue's lake mask over the anchor is the lake
    const a = BuildLand.anchors(I), b = BuildLand.anchors(M)
    assert.deepEqual(a['scenery.lake.l'], [b['scenery.lake.l'][0] + d[0], b['scenery.lake.l'][1] + d[1]])
    assert.deepEqual(a['scenery.falls'], [b['scenery.falls'][0] + d[0], b['scenery.falls'][1] + d[1]])
    assert.deepEqual(a.pavilion, [b.pavilion[0] + d[0], b.pavilion[1] + d[1]])
    const mask = new Set(Catalog.footprint(Catalog.get('scenery.lake.l')).cells
      .map(([x, y]) => K(x + a['scenery.lake.l'][0], y + a['scenery.lake.l'][1])))
    assert.deepEqual(mask, I.pond.cells, z + ' the mask is the lake')
  }
})

test("the mountain holds the medium island's moved by SHIFT.mountain, and every land cell behind its ridge", () => {
  for (const [z, I] of Object.entries(SIZES)) {
    const d = IslandLand.SHIFT[z].mountain,
      p = q => ({ ...q, x: q.x + d[0], y: q.y + d[1] })
    assert.deepEqual(sub(moved(M.mountain.cells, d), I.mountain.cells), [], z)
    assert.deepEqual(I.mountain.pool.cells, moved(M.mountain.pool.cells, d))
    assert.deepEqual(I.mountain.pool.rim, M.mountain.pool.rim.map(p))
    assert.deepEqual(I.mountain.peaks, M.mountain.peaks.map(p))
    assert.deepEqual(I.mountain.gap, p(M.mountain.gap))
    // behind the ridge (mountainOf's own rule, its peaks moved): nearer the top of the screen than the line through
    // both peaks' middles, within their span
    const [a, b] = I.mountain.peaks,
      ridgeD = Math.max(a.x + a.y, b.x + b.y) + 1,
      s0 = a.x - a.y - a.R,
      s1 = b.x - b.y + b.R
    const behind = [...I.cells].filter(k => {
      const [x, y] = at(k)
      return x + y + 1 < ridgeD && x - y >= s0 && x - y <= s1
    })
    assert.ok(behind.length > 0)
    assert.deepEqual(behind.filter(k => !I.mountain.cells.has(k) && !I.mountain.pool.cells.has(k)), [], z + ' behind')
    // the catalogue's mountain mask over its anchor stands on the land
    const an = BuildLand.anchors(I)['scenery.mountain.l']
    assert.deepEqual(an, [BuildLand.anchors(M)['scenery.mountain.l'][0] + d[0],
      BuildLand.anchors(M)['scenery.mountain.l'][1] + d[1]])
    const off = Catalog.footprint(Catalog.get('scenery.mountain.l')).cells
      .map(([x, y]) => K(x + an[0], y + an[1])).filter(k => !I.cells.has(k))
    assert.deepEqual(off, [], z + ' the mask on the land')
  }
})

test('BuildLand by size: DEN on the land, LANDING a standing lawn cell off the shore that reaches the bath', () => {
  assert.deepEqual(BuildLand.LAND, { s: { office: null }, m: { office: { W: 27, H: 14 } }, l: { office: null } })
  assert.deepEqual(BuildLand.DEN, { s: [29, 8], m: [33, 8], l: [35, 8] })
  assert.deepEqual(BuildLand.LANDING, { s: [5, 7], m: [-1, 7], l: [-4, 7] })
  for (const [z, I] of Object.entries(ALL)) {
    const shore = new Map(I.list.map(c => [K(c.x, c.y), c.shore]))
    const off = k => I.pond.cells.has(k) || I.mountain.cells.has(k) || I.mountain.pool.cells.has(k)
    assert.ok(I.cells.has(K(...BuildLand.DEN[z])), z + ' den on the land')
    assert.ok(!off(K(...BuildLand.DEN[z])), z + ' den off the lake and the mountain (Task 1 review M2)')
    const land = K(...BuildLand.LANDING[z])
    assert.ok(I.cells.has(land) && !off(land), z + ' landing on the lawn')
    assert.ok(shore.get(land) >= 1, z + ' landing off the shore')
    // over the land's own lawn (no lake, no mountain) the landing reaches a cell beside the bathing spots
    const seen = new Set([land]), q = [land]
    for (let i = 0; i < q.length; i++) {
      const [x, y] = at(q[i])
      for (const [a, b] of N4) {
        const k = K(x + a, y + b)
        if (I.cells.has(k) && !off(k) && !seen.has(k)) seen.add(k), q.push(k)
      }
    }
    const bath = I.pond.spots[0]
    assert.ok(N4.some(([a, b]) => seen.has(K(bath.x + a, bath.y + b))), z + ' the bath is reached')
  }
})

// GĐ4a Task 2 builds the small and large islands as themselves (LayoutBuild.build of blank('s' | 'l')). Each build
// holds its own copy of its size's land (BuildLand.make: structuredClone of landOf), so it is the same land by value.
test("LANDING reaches the bath over blank(size)'s walking grid", () => {
  for (const z of ['s', 'm', 'l']) {
    const B = LayoutBuild.build(LayoutDefault.blank(z)), I = IslandLand.landOf(z)
    assert.deepEqual(B.island.cells, I.cells, z + ' the land of its size')
    assert.deepEqual(B.island.list, I.list, z)
    assert.deepEqual(B.island.pond.cells, I.pond.cells, z)
    assert.notEqual(B.island.cells, I.cells, z + ' its own copy')
    const from = K(...BuildLand.LANDING[z]),
      bath = B.spots.find(s => s.act === 'bath')
    assert.ok(B.legacy.LAWN_WALK.has(from), z)
    const seen = new Set([from]), q = [from]
    for (let i = 0; i < q.length; i++) {
      const [x, y] = at(q[i])
      for (const [a, b] of N4) {
        const k = K(x + a, y + b)
        if (B.legacy.LAWN_WALK.has(k) && !seen.has(k)) seen.add(k), q.push(k)
      }
    }
    assert.ok(seen.has(K(...bath.tile)) || N4.some(([a, b]) => seen.has(K(bath.tile[0] + a, bath.tile[1] + b))), z)
  }
})

test('BuildLand.make: each build its own copy of the land of its size (made once); the medium build the same', () => {
  const blankDoc = size => ({ size, floors: [], cover: [], paths: [] })
  for (const [z, I] of Object.entries(ALL)) {
    const a = BuildLand.make(blankDoc(z), [], [], true), b = BuildLand.make(blankDoc(z), [], [], true)
    assert.deepEqual(a.base, I, z)
    assert.notEqual(a.base, I, z + ' a copy')
    assert.notEqual(a.base.cells, I.cells)
    assert.notEqual(a.base.cells, b.base.cells, z + ' two builds share nothing')
    // a later build of the same land may pass its base in: taken as it is
    assert.equal(BuildLand.make(blankDoc(z), [], [], true, a.base).base, a.base)
  }
  assert.throws(() => BuildLand.make(blankDoc('xl'), [], [], true), /size xl/)
  const B = LayoutBuild.build(LayoutDefault.make())
  assert.deepEqual(B.island.cells, M.cells)
  assert.notEqual(B.island.cells, M.cells)
  assert.equal(snap(M), M_BEFORE)
  assert.ok(Object.isFrozen(M) && Object.isFrozen(M.list[0]) && Object.isFrozen(M.pavilion.path), 'kept frozen')
})

// Final review M3 (GĐ4a fix wave): landOf('l') cold, as the page meets it (booted: the medium land made), was a gate in
// Task 11's table (plan: 20 ms) that no test pinned. Measured 15 ms on a quiet machine, 18–36 ms under a load of 5–6:
// the lowest of fresh processes at most 25 ms (the plan's 20 and a quarter for load; the cold build gates' pattern,
// tests/town-layout.test.mjs). Fix-wave re-review m3: in the parallel suite every process is slowed alike (twenty of
// them read 27–45 ms at load about 7), so more processes do not help. Each process also times the medium land it makes
// first, cold too, as the page's boot does: the load slows both alike, and the large land may cost no more than the
// medium one (Task 12's: about 12 ms against 18, 0.67; the old R 29 land 0.8). The gate: the lowest at most 25 ms, or
// the lowest ratio at most 1, the first to hold stopping the run (code really slower fails both: its ratio grows).
test("landOf('l') cold, after the medium land: at most 25 ms, or no more than the medium land's (up to ten processes)",
  async t => {
    const { execFileSync } = await import('node:child_process')
    const web = new URL('../web/', import.meta.url).pathname
    const COLD = `const { IslandLand } = require(process.argv[1] + 'island-land.js')
let t0 = performance.now()
IslandLand.landOf('m')
const m = performance.now() - t0
t0 = performance.now()
IslandLand.landOf('l')
process.stdout.write(m + ' ' + (performance.now() - t0))`
    const ms = [], ratio = []
    const ok = () => Math.min(...ms) <= 25 || Math.min(...ratio) <= 1
    while (ms.length < 10 && !(ms.length && ok())) {
      const [m, l] = String(execFileSync(process.execPath, ['-e', COLD, web])).split(' ').map(Number)
      ms.push(l)
      ratio.push(l / m)
    }
    const said = `landOf('l') cold: ${ms.map(v => v.toFixed(1)).join(', ')} ms; of the medium land's: ` +
      ratio.map(v => v.toFixed(2)).join(', ')
    t.diagnostic(said)
    assert.ok(ok(), said)
  })
