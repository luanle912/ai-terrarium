// GĐ5 Task 4 (docs/plans/2026-11-24-island-builder-gd5-plan.md, Q4): people leave by the door nearest to them, in
// steps, and drop from that door; with no door reached, off the dock. BuildExits.make (web/build-exits.js) is one
// flood from every door at once, once per build, checked here cell by cell against a walk from each cell to each door
// (bfs); exitFor (web/office-zones.js) answers from it with objects made once per scene. The office cases run in a
// process of their own each (tests/fixtures/exits-run.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { loadWeb } from './web.mjs'
import { town } from '../tools/fixtures/town-layout.js'
import { terrain } from '../tools/fixtures/terrain-layout.js'

globalThis.React ??= { createElement: () => null }
const exec = promisify(execFile)
const RUNNER = new URL('./fixtures/exits-run.mjs', import.meta.url).pathname
const env = { ...process.env }
delete env.TERRARIUM_SCENE_INJECT
async function run(opts) {
  const { stdout } = await exec(process.execPath, [RUNNER, JSON.stringify(opts)], { env, maxBuffer: 1 << 26 })
  return JSON.parse(stdout)
}
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { BuildExits } = loadWeb('build-exits')
const { BuildLand } = loadWeb('build-land')
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]]

// The steps from cell s to each door of B (a walk from s over grid.canStep, the door's inner or outer cell its goal),
// Infinity for a door between two rooms of one building or one not reached; door: the nearest (the first of a tie)
function walkFrom(B, s) {
  const { grid, shell } = B, { x0, y0, w, idx } = grid
  const dist = new Int32Array(grid.w * grid.h).fill(-1), q = [s]
  dist[s] = 0
  const xy = i => [x0 + (i % w), y0 + ((i / w) | 0)]
  for (let h = 0; h < q.length; h++) {
    const a = xy(q[h])
    for (const [dx, dy] of SIDES) {
      const b = [a[0] + dx, a[1] + dy], j = idx(b[0], b[1])
      if (j < 0 || dist[j] >= 0 || !grid.canStep(a, b)) continue
      dist[j] = dist[q[h]] + 1
      q.push(j)
    }
  }
  const to = t => {
    const i = idx(t[0], t[1])
    if (i < 0) return Infinity
    if (dist[i] >= 0) return dist[i]
    let m = Infinity
    for (const [dx, dy] of SIDES) {
      const p = [t[0] - dx, t[1] - dy], j = idx(p[0], p[1])
      if (j >= 0 && dist[j] >= 0 && grid.canStep(p, t, t)) m = Math.min(m, dist[j] + 1)
    }
    return m
  }
  const steps = shell.doors.map(d => {
    const o = idx(d.outer[0], d.outer[1])
    if (d.bld >= 0 && o >= 0 && shell.bld[o] === d.bld) return Infinity
    return Math.min(to(d.inner), to(d.outer))
  })
  const m = Math.min(...steps)
  const door = m === Infinity ? -1 : steps.indexOf(m)
  return { steps, door, ties: steps.filter(d => d === m && d < Infinity).length }
}
// every cell someone starts from (grid.startIx of its middle is itself): the flood against the walk from it
function check(B, label) {
  const ex = BuildExits.make(B.shell, B.grid), { grid } = B
  let cells = 0, ties = 0
  for (let i = 0; i < ex.length; i++) {
    const x = grid.x0 + (i % grid.w), y = grid.y0 + ((i / grid.w) | 0)
    if (grid.startIx(x + 0.5, y + 0.5) !== i) continue
    cells++
    const r = walkFrom(B, i)
    assert.equal(ex[i], r.door, `${label}: [${x}, ${y}]`)
    if (r.ties > 1) ties++
  }
  return { ex, cells, ties }
}
const build = doc => LayoutBuild.build(doc, { own: true })
// a flat building of two rooms on the blank medium island, [2, 12) x [0, 4), split along x = 7 by a wall with a door
// (I, between the rooms: no way out); W's door on its west wall far from I, E's on its south wall beside I. Someone
// in W by I is nearer E's door, through I, than W's own.
function rooms() {
  const doc = LayoutDefault.blank('m')
  const W = (e, n, more = {}) => ({ e, n, k: 'wall', st: 'white', ...more }), door = { open: 'door' }
  doc.floors = [0, 1, 2, 3].map(y => ({ x: 2, y, n: 10, st: 'wood-light', lv: 0 }))
  doc.walls = [W('2,0,n', 10), W('2,4,n', 6), W('8,4,n', 1, door), W('9,4,n', 3), W('2,0,w', 2), W('2,2,w', 1, door),
    W('2,3,w', 1), W('12,0,w', 4), W('7,0,w', 1), W('7,1,w', 1, door), W('7,2,w', 2)]
  doc.items.push({ id: 'door.W', d: 'door.plain', at: '2,2,w' }, { id: 'door.I', d: 'door.plain', at: '7,1,w' },
    { id: 'door.E', d: 'door.plain', at: '8,4,n' })
  return doc
}

test('the flood: every cell of town(\'m\') takes the door a walk from it finds nearest', () => {
  const { cells } = check(build(town('m')), 'town m')
  assert.ok(cells > 1000, 'cells: ' + cells)
})

test('two doors as near: the first in shell.doors (town(\'l\'), its lawn between E and C)', () => {
  const B = build(town('l')), { ties } = check(B, 'town l')
  assert.ok(ties > 0, 'some cell has two doors as near')
})

test('a door between two rooms is no way out, but the steps through it count (M9)', () => {
  const B = build(rooms()), ids = B.shell.doors.map(d => d.id)
  assert.deepEqual(ids, ['door.W', 'door.I', 'door.E'])
  const { ex } = check(B, 'rooms')
  const at = (x, y) => ex[B.grid.idx(x, y)]
  assert.ok(!ex.includes(1), 'nobody leaves by the door between the rooms')
  // in W: by W's door, W's; by I, E's through I (4 steps: I, then 3 to E's inner cell; W's is 5 away)
  assert.equal(at(3, 2), 0)
  assert.equal(at(5, 1), 0)
  assert.equal(at(6, 1), 2)
  assert.deepEqual(walkFrom(B, B.grid.idx(6, 1)).steps, [5, Infinity, 4])
})

test('no door: no cell has one (blank(\'s\'))', () => {
  const B = build(LayoutDefault.blank('s'))
  assert.equal(B.shell.doors.length, 0)
  assert.ok(B.exits.every(e => e === -1))
})

test('the Built carries the table, one per build; BuildExits.make on terrain(\'l\') takes at most 2 ms', () => {
  const B = build(terrain('l'))
  assert.ok(B.exits instanceof Int16Array)
  assert.equal(B.exits.length, B.grid.w * B.grid.h)
  assert.deepEqual([...B.exits], [...BuildExits.make(B.shell, B.grid)])
  for (let i = 0; i < 20; i++) BuildExits.make(B.shell, B.grid)
  const times = []
  for (let k = 0; k < 15; k++) {
    const t = performance.now()
    BuildExits.make(B.shell, B.grid)
    times.push(performance.now() - t)
  }
  times.sort((a, b) => a - b)
  assert.ok(times[7] <= 2, 'median ' + times[7].toFixed(3) + ' ms')
})

test('town(\'m\'): someone seated leaves by their building\'s door nearest the seat, from its inner cell; someone on ' +
  'the lawn between B and C by the door nearest in steps, from its outer cell', async () => {
  const B = build(town('m')), lawn = [22, 12]
  const r = await run({ kase: 'town', doc: 'town-m', lawn })
  assert.equal(r.people.length, 4)
  r.people.forEach((p, k) => {
    const want = walkFrom(B, p.start), d = B.shell.doors[want.door]
    assert.ok(want.door >= 0)
    assert.equal(p.exitAt.door, want.door, `person ${k}`)
    const inside = B.shell.bld[p.start] === d.bld
    assert.equal(inside, k < 3, `person ${k} inside`)
    assert.deepEqual(p.exitAt.tile, inside ? d.inner : d.outer)
    assert.deepEqual(p.exitAt.pt, d.pt)
    assert.deepEqual(r.goals[k], { key: 'exit', tile: p.exitAt.tile, pt: p.exitAt.pt })
    assert.ok(r.same[k], 'the same object every call')
  })
  // each seated in a building of their own leaves by that building's door
  assert.deepEqual(r.people.slice(0, 3).map(p => B.shell.doors[p.exitAt.door].id), ['door.A', 'door.B', 'door.C'])
})

test('each drops from the door they went by: two doors, two screen columns', async () => {
  const r = await run({ kase: 'walk', doc: 'town-m', steps: 700 })
  assert.deepEqual(r.gone, [true, true])
  assert.equal(r.fallers.length, 2)
  assert.notEqual(r.people[0].exitAt.door, r.people[1].exitAt.door)
  const cols = r.fallers.map(f => f.sx).sort((a, b) => a - b), want = r.cols.map(c => c[0]).sort((a, b) => a - b)
  assert.deepEqual(cols, want)
  assert.notEqual(cols[0], cols[1])
  for (const f of r.fallers) assert.ok(f.outAt > 0)
})

test('the default: whoever sits leaves by the EXIT door as today; a fall given no point starts at DOOR (M1)',
  async () => {
    const r = await run({ kase: 'default', agents: 16 })
    assert.equal(r.seated, 16)
    r.people.forEach((p, k) => {
      assert.deepEqual({ tile: p.exitAt.tile, pt: p.exitAt.pt }, r.entry[k])
      assert.deepEqual(p.exitAt, { tile: [0, 7], pt: [-0.9, 7], door: 0 })
    })
    assert.deepEqual(r.door, { tile: [0, 7], pt: [-0.9, 7] })
    const [none, exit] = r.fallers
    assert.deepEqual([none.sx, none.sy], r.col)
    assert.deepEqual(exit, none)
  })

test('no door (blank(\'s\')): out by the dock, door -1, and off its sea edge', async () => {
  const r = await run({ kase: 'blank', doc: 'blank-s', steps: 700 })
  const [p] = r.people, L = BuildLand.LANDING.s, sea = BuildLand.DOCK_SEA
  assert.deepEqual(r.landing, L)
  assert.equal(p.exitAt.door, -1)
  assert.deepEqual(p.exitAt.tile, L)
  assert.deepEqual(p.exitAt.pt, [L[0] + 0.5 + sea[0] / 2, L[1] + 0.5 + sea[1] / 2])
  assert.ok(r.gone)
  assert.equal(r.fallers.length, 1)
  assert.deepEqual([r.fallers[0].sx, r.fallers[0].sy], r.col)
})

test('the hub keeps the door they came in by (Q7): exitFor is entryFor', async () => {
  const r = await run({ kase: 'hub' })
  assert.ok(r.same)
  assert.deepEqual(r.exitAt, r.entry)
  assert.equal(r.exitAt.door, undefined)
})

test('exitFor 10,000 times allocates nothing, by a door and by the dock', async () => {
  // (town('m'): three at their desks and one on the lawn, each by a door; blank('s'), no door: four by the landing,
  // one off the grid, each by the dock, exitFor's e < 0 way, GĐ5 Task 14)
  for (const [doc, dock] of [['town-m', false], ['blank-s', true]]) {
    const r = await run({ kase: 'alloc', doc, dock })
    assert.equal(r.calls, 10000)
    assert.ok(r.doors.every(d => (dock ? d < 0 : d >= 0)), `${doc}: ${r.doors}`)
    // nothing a call: every object counted, a boxed number too, each site's least over three profiles of one round
    // and two of three (what the engine makes as a profile starts or as it compiles again, some hundreds of numbers
    // boxed at times, lands in some, not all: fix round 1, review L1): under 100 either way, three no more than one
    // (a planted { i, e } in exitFor gives 10,007 and 30,017 in every one)
    for (const [round, sites] of [['one', r.one], ['three', r.three]])
      for (const [k, n] of Object.entries(sites)) assert.ok(n < 100, `${doc}, ${round}: ${k} ${n}`)
    for (const k of new Set([...Object.keys(r.one), ...Object.keys(r.three)]))
      assert.ok((r.three[k] || 0) - (r.one[k] || 0) <= 50, `${doc}: three rounds less one, ${k}`)
  }
})

// startIx is start's cell as an index (-1 off the grid), on any point: on the grid and off it, on cells nobody stands
// on (water, walls' insides, rock) and between cells
test('grid.startIx is grid.start\'s cell, off the grid and on cells nobody walks too', () => {
  for (const [name, doc] of [['default', LayoutDefault.make()], ['town m', town('m')], ['blank s', LayoutDefault.blank('s')],
    ['terrain l', terrain('l')]]) {
    const { grid } = build(doc)
    let off = 0, still = 0
    for (let y = grid.y0 - 4; y < grid.y0 + grid.h + 4; y++)
      for (let x = grid.x0 - 4; x < grid.x0 + grid.w + 4; x++)
        for (const [fx, fy] of [[0.5, 0.5], [0.01, 0.99], [0.99, 0.2]]) {
          const s = grid.start(x + fx, y + fy), i = grid.idx(s[0], s[1])
          assert.equal(grid.startIx(x + fx, y + fy), i, `${name}: [${x + fx}, ${y + fy}]`)
          if (grid.idx(x, y) < 0) off++
          else if (grid.startIx(x + 0.5, y + 0.5) !== grid.idx(x, y)) still++
        }
    assert.ok(off > 0 && still > 0, `${name}: off the grid ${off}, on a cell nobody stands on ${still}`)
  }
})
