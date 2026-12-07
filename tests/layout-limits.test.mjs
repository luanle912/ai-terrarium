// v1's hard limits (web/layout-schema.js LIMITS; whole-branch review of the island builder, phase 1): a file under
// 1 KB once asked for a build of seconds or minutes (a wall or floor n 5e6, a trail to (1e6, 1e6)). Every cell
// coordinate and run is bounded by the island's size, and the trails' points all together. One test per bound: just
// past it the document is refused with the entry's path and the page shows the default at once; at it the document
// passes and builds at once. The default and the Christmas default pass.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

const { LayoutSchema } = loadWeb('layout-schema')
const { LayoutDefault } = loadWeb('layout-default')
const { SceneLayout } = loadWeb('scene-layout')
const { CELL, RUN, TRAIL } = LayoutSchema.LIMITS
// A build of the default takes ~25 ms; the documents refused here took 150 ms to over 100 s.
const FAST = 1000

test('the limits: ±64 cells, runs of 128, 64 trail points', () => {
  assert.deepEqual(LayoutSchema.LIMITS, { CELL: 64, RUN: 128, TRAIL: 64 })
})

test('the default and the Christmas default pass', () => {
  for (const d of [LayoutDefault.make(), LayoutDefault.make({ events: ['christmas'] })])
    assert.equal(LayoutSchema.clean(d).ok, true)
})

const timed = d => {
  const t = performance.now()
  const r = SceneLayout.take(d)
  return { ...r, ms: performance.now() - t }
}
// over(d) is refused at `path`, and taking it shows the default fast; at(d) passes and builds fast.
function bound(name, path, over, at) {
  test(name, () => {
    const bad = LayoutDefault.make()
    over(bad)
    const c = LayoutSchema.clean(bad)
    assert.equal(c.ok, false)
    assert.ok(c.errors.some(e => e.startsWith(path + ':')), `an error at ${path}, got ${JSON.stringify(c.errors)}`)
    const r = timed(bad)
    assert.ok(r.why && r.why.startsWith(path + ':'), r.why)
    assert.ok(r.ms < FAST, `refused in ${r.ms.toFixed(0)} ms`)
    const good = LayoutDefault.make()
    at(good)
    assert.deepEqual(LayoutSchema.clean(good).errors, undefined)
    const g = timed(good)
    assert.equal(g.why, null)
    assert.ok(g.ms < FAST, `built in ${g.ms.toFixed(0)} ms`)
  })
}
const W = (d, w) => (d.walls.push(w), d.walls.length - 1)
const D = LayoutDefault.make()
const next = key => `${key}[${D[key].length}]` // the path of an entry pushed onto the default's list
const pointsNow = D.paths.reduce((n, p) => n + (p.pts ? p.pts.length : 0), 0)
const zigzag = n => Array.from({ length: n }, (_, i) => [i % 2 ? 60 : -60, i - 26])

bound('a wall runs at most 128 edges', next('walls') + '.n',
  d => W(d, { e: '-64,0,n', n: 5e6, k: 'low' }),
  d => W(d, { e: `-64,0,n`, n: RUN, k: 'low' }))
bound('a wall ends within ±64', next('walls') + '.n',
  d => W(d, { e: '0,-62,w', n: RUN, k: 'low' }),
  d => W(d, { e: '0,-63,w', n: RUN, k: 'low' }))
bound('a wall starts within ±64', next('walls') + '.e',
  d => W(d, { e: `${CELL + 1},0,n`, n: 1, k: 'low' }),
  d => W(d, { e: `${CELL},0,n`, n: 1, k: 'low' }))
bound('a floor runs at most 128 cells', next('floors') + '.n',
  d => d.floors.push({ y: 0, x: 0, n: 5e6, st: 'wood-light', lv: 1 }),
  d => d.floors.push({ y: 20, x: -64, n: RUN, st: 'wood-light', lv: 1 }))
bound('a floor stands within ±64', next('floors') + '.y',
  d => d.floors.push({ y: -(CELL + 1), x: 0, n: 1, st: 'wood-light', lv: 1 }),
  d => d.floors.push({ y: -CELL, x: 0, n: 1, st: 'wood-light', lv: 1 }))
bound('a path of tiles runs at most 128 cells and ends within ±64', next('paths') + '.n',
  d => d.paths.push({ id: 'pz', k: 'tiles', y: 30, x: 0, n: RUN, st: 'stone' }),
  d => d.paths.push({ id: 'pz', k: 'tiles', y: 30, x: -64, n: RUN, st: 'stone' }))
bound('a trail point stands within ±64', next('paths') + '.pts',
  d => d.paths.push({ id: 'pz', k: 'trail', pts: [[0, 0], [1e6, 1e6]] }),
  d => d.paths.push({ id: 'pz', k: 'trail', pts: [[-CELL, -CELL], [CELL, CELL]] }))
bound('the trails hold at most 64 points all together', next('paths') + '.pts',
  d => d.paths.push({ id: 'pz', k: 'trail', pts: zigzag(TRAIL - pointsNow + 1) }),
  d => d.paths.push({ id: 'pz', k: 'trail', pts: zigzag(TRAIL - pointsNow) }))
bound('an item stands within ±64', next('items') + '.x',
  d => d.items.push({ id: 'zz', d: 'desk', x: 1e6, y: 0 }),
  d => d.items.push({ id: 'zz', d: 'desk', x: CELL, y: -CELL }))
bound('an item hangs on an edge within ±64', next('items') + '.at',
  d => d.items.push({ id: 'zz', d: 'wall.window', at: '0,-65,w' }),
  d => d.items.push({ id: 'zz', d: 'wall.window', at: '0,-64,w' }))
bound('an item\'s shape cell is within ±64', next('items') + '.s',
  d => d.items.push({ id: 'zz', d: 'tree', x: 40, y: 0, s: [65, 0] }),
  d => d.items.push({ id: 'zz', d: 'tree', x: 40, y: 0, s: [64, 0] }))
bound('a cover cell is within ±64', next('cover') + '.x',
  d => d.cover.push({ x: -65, y: 0, k: 'flower' }),
  d => d.cover.push({ x: -64, y: 0, k: 'flower' }))
bound('a zone cell is within ±64', 'zones[0].cell',
  d => (d.zones = [{ cell: [0, 65], project: 'x' }]),
  d => (d.zones = [{ cell: [0, 64], project: 'x' }]))
