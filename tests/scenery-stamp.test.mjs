// GĐ4b Task 2 (docs/plans/2026-11-24-island-builder-gd4b-plan.md, "Tên mới chốt", Q1, Q7, Q13): the lake's and the
// mountain's stamps (web/scenery-stamp.js). At today's anchors with today's pavilion, falls and fishing chair they
// give the medium island's lake and mountain exactly; the mountain's shadow covers every cell the dogs keep off today
// behind it; a lake moved with its shape tile kept moves whole (its stones, lotus, duckweed and lanes with it); a lake
// without a pavilion still has its life; stamps and what they give are frozen; and they are cheap.
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { loadWeb } from './web.mjs'

const { IslandLand } = loadWeb('island-land')
const { SceneryStamp } = loadWeb('scenery-stamp')
const { stonesOf, lifeOf } = loadWeb('island-lake')
const { Catalog } = loadWeb('catalog')
loadWeb('catalog-scenery')

const I = IslandLand.landOf('m')
const LAKE = Catalog.get('scenery.lake.l'),
  MOUNTAIN = Catalog.get('scenery.mountain.l')
const key = (x, y) => x + ',' + y
const pos = k => k.split(',').map(Number)
// today's lake with its pavilion, falls and fishing chair as the default document has them
const lakeIt = (o = {}) => ({ id: 'lake', d: LAKE.id, x: 28, y: 17, ...o })
const withs = (dx = 0, dy = 0) => ({
  pavilion: { id: 'pavilion', x: I.pavilion.pillar.x + dx, y: I.pavilion.pillar.y + dy },
  falls: [{ id: 'falls', x: I.waterfall.x + dx, y: I.waterfall.y + dy }],
  chair: { id: 'fish', x: I.rest.fish.x + dx, y: I.rest.fish.y + dy },
})
const median = a => [...a].sort((p, q) => p - q)[a.length >> 1]

test('the stamps are the medium island\'s lake and mountain from their anchors, with the definitions\' masks', () => {
  const L = SceneryStamp.of(LAKE.id),
    M = SceneryStamp.of(MOUNTAIN.id)
  assert.deepEqual([I.lakes[0].x, I.lakes[0].y], [28, 17])
  assert.deepEqual([I.mountains[0].x, I.mountains[0].y], [-5, -16])
  const maskOf = def => Catalog.footprint(def).cells.map(([x, y]) => key(x, y)).sort()
  assert.deepEqual(L.cells.map(([x, y]) => key(x, y)).sort(), maskOf(LAKE))
  assert.equal(L.cells.length, I.pond.cells.size)
  assert.deepEqual([L.kind, L.w, L.h], ['lake', ...LAKE.size])
  assert.deepEqual(L.baths, LAKE.spots.map(s => s.tile))
  assert.deepEqual([...M.cells, ...M.pool].map(([x, y]) => key(x, y)).sort(), maskOf(MOUNTAIN))
  assert.deepEqual([M.kind, M.w, M.h], ['mountain', ...MOUNTAIN.size])
  assert.equal(M.pool.length, 4)
  assert.equal(M.peaks.filter(p => p.main).length, 1)
  assert.deepEqual(M.gap, { dx: 6, dy: 8, z: 26, w: 0.45 })
  // Q13: its two shadow cells on today's land are both on today's lawn (6,-16 walked, 7,-13 in LAWN_WALK_ALL before
  // the bears' ring takes it: GĐ4b Task 3): both stay walkable
  assert.deepEqual(M.walkable, [[11, 0], [12, 3]])
  assert.equal(SceneryStamp.of('scenery.falls'), null)
  assert.equal(SceneryStamp.of(LAKE.id), L, 'made once')
})

test('at today\'s anchors, lakeAt and mountainAt give the medium island\'s lake and mountain', () => {
  const lake = SceneryStamp.lakeAt({ it: lakeIt(), def: LAKE }, withs())
  assert.deepEqual(lake.cells, I.pond.cells)
  assert.deepEqual([...lake.cells], [...I.pond.cells], 'in the same order')
  assert.deepEqual(lake.baths, I.pond.spots)
  assert.deepEqual(lake.pavilion, { id: 'pavilion', ...I.pavilion })
  assert.deepEqual(lake.lotus, I.lotus)
  assert.deepEqual(lake.duckweed, I.duckweed)
  assert.deepEqual(lake.lanes, I.ducks.lanes)
  assert.deepEqual(lake, I.lakes[0])
  const m = SceneryStamp.mountainAt({ it: { id: 'mountain', x: -5, y: -16 }, def: MOUNTAIN })
  assert.deepEqual(m.cells, I.mountain.cells)
  assert.deepEqual(m.peaks, I.mountain.peaks)
  assert.deepEqual(m.gap, I.mountain.gap)
  assert.deepEqual(m.pool, I.mountain.pool)
  assert.deepEqual({ ...m, shadow: new Set() }, I.mountains[0])
})

test('the mountain\'s shadow and mask hold every cell the dogs keep off behind it today; on the land, two more', () => {
  const M = I.mountain
  // today's rule (web/build-places.js before GĐ4b Task 2, written out again here): up to as many rows behind each
  // mountain cell as the stone over it rises (8 px a row, at least two), one column either side
  const stoneH = (x, y) =>
    Math.max(
      0,
      ...M.peaks.map(p => p.h * (1 - Math.hypot(x - p.x - 0.5, y - p.y - 0.5) / (1.12 * p.R))),
      M.gap && Math.abs(x - M.gap.x) < 1.5 && Math.abs(y - M.gap.y) < 1 ? M.gap.z + 7 : 0,
    )
  const behind = new Set()
  for (const k of M.cells) {
    const [tx, ty] = pos(k),
      r = Math.max(2, Math.ceil(stoneH(tx + 0.5, ty + 0.5) / 8))
    for (let d = tx - ty - 1; d <= tx - ty + 1; d++)
      for (let z = tx + ty - Math.floor(r); z < tx + ty; z++)
        if ((z + d) % 2 === 0) behind.add((z + d) / 2 + ',' + (z - d) / 2)
  }
  const m = SceneryStamp.mountainAt({ it: { id: 'mountain', x: -5, y: -16 }, def: MOUNTAIN }),
    mask = new Set([...m.cells, ...m.pool.cells])
  for (const k of I.cells) if (behind.has(k)) assert.ok(m.shadow.has(k) || mask.has(k), k)
  for (const k of m.shadow) assert.ok(!mask.has(k), 'the shadow is outside the mask: ' + k)
  assert.deepEqual([...m.shadow].filter(k => I.cells.has(k)).sort(), ['6,-16', '7,-13'])
  // the same shadow moved whole
  const n = SceneryStamp.mountainAt({ it: { id: 'm2', x: 0, y: -10 }, def: MOUNTAIN })
  const moved = k => {
    const [x, y] = pos(k)
    return key(x + 5, y + 6)
  }
  assert.deepEqual([...n.shadow].sort(), [...m.shadow].map(moved).sort())
  assert.deepEqual(n.gap, { ...m.gap, x: m.gap.x + 5, y: m.gap.y + 6 })
})

test('a lake moved with its shape tile kept moves whole: cells, stones, lotus, duckweed, lanes', () => {
  const a = SceneryStamp.lakeAt({ it: lakeIt(), def: LAKE }, withs()),
    b = SceneryStamp.lakeAt({ it: lakeIt({ x: 31, y: 15, s: [28, 17] }), def: LAKE }, withs(3, -2))
  const at = p => ({ ...p, x: p.x + 3, y: p.y - 2 })
  const cellsAt = s => [...s].map(k => { const [x, y] = pos(k); return key(x + 3, y - 2) })
  assert.deepEqual([...b.cells], cellsAt(a.cells))
  assert.deepEqual(b.baths, a.baths.map(at))
  assert.deepEqual(b.pavilion, { ...at(a.pavilion), pillar: at(a.pavilion.pillar), path: a.pavilion.path.map(at) })
  assert.deepEqual(b.lotus, a.lotus.map(at))
  assert.deepEqual(b.duckweed, a.duckweed.map(at))
  const lane = ([x, y]) => [Math.round((x + 3) * 100) / 100, Math.round((y - 2) * 100) / 100]
  assert.deepEqual(b.lanes, a.lanes.map(l => l.map(lane)))
  assert.ok(a.lotus.length && a.duckweed.length && a.lanes.length)
  // without the shape tile the hash reads the new cells: the life is worked out afresh there
  const c = SceneryStamp.lakeAt({ it: lakeIt({ x: 31, y: 15 }), def: LAKE }, withs(3, -2))
  assert.deepEqual([...c.cells], [...b.cells])
  assert.notDeepEqual(c.lotus, b.lotus)
})

test('a lake without a pavilion, falls or chair has its life, its lanes on open water', () => {
  const lake = SceneryStamp.lakeAt({ it: lakeIt({ id: 'bare' }), def: LAKE })
  assert.equal(lake.pavilion, null)
  assert.ok(lake.lotus.length > 0 && lake.duckweed.length > 0 && lake.lanes.length > 0)
  for (const p of [...lake.lotus, ...lake.duckweed]) assert.ok(lake.cells.has(key(p.x, p.y)), key(p.x, p.y))
  for (const l of lake.lanes)
    for (const [x, y] of l) {
      const cx = Math.floor(x),
        cy = Math.floor(y)
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) assert.ok(lake.cells.has(key(cx + a, cy + b)), `${x},${y} is on open water`)
    }
  // lifeOf straight, no pillar, no falls, no fish
  const life = lifeOf({ cells: I.pond.cells, baths: I.pond.spots })
  assert.ok(life.lotus.length && life.lanes.length)
  // the options come from the item, all on when it says nothing
  assert.deepEqual(lake.o, { ducks: true, fish: true, weed: true, lotus: true })
  const off = SceneryStamp.lakeAt({ it: lakeIt({ id: 'off', o: { ducks: false } }), def: LAKE })
  assert.deepEqual(off.o, { ducks: false, fish: true, weed: true, lotus: true })
})

test('stonesOf: the shorter clear line to the inner bank, null when the bathers block both', () => {
  const pillar = I.pavilion.pillar
  assert.deepEqual(stonesOf(I.pond.cells, pillar, I.pond.spots), I.pavilion.path)
  // a bathing spot on each line
  const west = { x: pillar.x - 1, y: pillar.y },
    north = { x: pillar.x, y: pillar.y - 1 }
  assert.ok(stonesOf(I.pond.cells, pillar, [west]))
  assert.equal(stonesOf(I.pond.cells, pillar, [west, north]), null)
  // a pavilion whose lines are blocked: no stones (the rules refuse it, pavilion.stones), its life still worked out
  const life = lifeOf({ cells: I.pond.cells, baths: [west, north], pillar })
  assert.ok(life.lotus.length && life.lanes.length)
})

test('the stamps and what lakeAt and mountainAt give are frozen', () => {
  const L = SceneryStamp.of(LAKE.id),
    M = SceneryStamp.of(MOUNTAIN.id)
  assert.throws(() => L.cells.push([0, 0]))
  assert.throws(() => (L.cells[0][0] = 9))
  assert.throws(() => (M.peaks[0].h = 1))
  assert.throws(() => (M.shadow[0] = [0, 0]))
  const lake = SceneryStamp.lakeAt({ it: lakeIt(), def: LAKE }, withs())
  assert.throws(() => (lake.x = 1))
  assert.throws(() => lake.lotus.push({ x: 0, y: 0 }))
  assert.throws(() => (lake.lanes[0][0][0] = 0))
  assert.throws(() => (lake.pavilion.path[0].x = 0))
  const m = SceneryStamp.mountainAt({ it: { id: 'mountain', x: -5, y: -16 }, def: MOUNTAIN })
  assert.throws(() => (m.gap.z = 0))
  assert.throws(() => m.pool.rim.push({ x: 0, y: 0 }))
  // the same lake asked again is the one kept
  assert.equal(SceneryStamp.lakeAt({ it: lakeIt(), def: LAKE }, withs()), lake)
})

test('timing: a stamp cold <= 2 ms, lakeAt cold <= 3 ms (median of 9), a kept one <= 0.05 ms', () => {
  for (const d of [LAKE.id, MOUNTAIN.id]) {
    SceneryStamp.make(d)
    const t = []
    for (let i = 0; i < 9; i++) {
      const t0 = performance.now()
      SceneryStamp.make(d)
      t.push(performance.now() - t0)
    }
    assert.ok(median(t) <= 2, `${d}: ${median(t).toFixed(2)} ms`)
  }
  const t = []
  for (let i = 0; i < 9; i++) {
    const t0 = performance.now()
    SceneryStamp.lakeAt({ it: lakeIt({ id: 'cold' + i }), def: LAKE }, withs())
    t.push(performance.now() - t0)
  }
  assert.ok(median(t) <= 3, `lakeAt cold: ${median(t).toFixed(2)} ms`)
  const p = { it: lakeIt({ id: 'hit' }), def: LAKE },
    w = withs()
  SceneryStamp.lakeAt(p, w)
  const N = 2000,
    t0 = performance.now()
  for (let i = 0; i < N; i++) SceneryStamp.lakeAt(p, w)
  const each = (performance.now() - t0) / N
  assert.ok(each <= 0.05, `lakeAt kept: ${each.toFixed(4)} ms`)
})
