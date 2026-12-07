// EditTools (web/edit-tools.js, GĐ3 Task 13): the shell's tools through EditState.reduce. A stroke dragged is checked
// by LayoutRules.fitsShell alone (no build); the drop is one command, built once. Alt at the press erases. A hung piece
// goes on an edge (placing.at) and is dragged along the walls (moveMount), a refusal saying its own rule.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { town } from '../tools/fixtures/town-layout.js'

const { EditState } = loadWeb('edit-state')
const { EditTools } = loadWeb('edit-tools')
const { EditPick } = loadWeb('edit-pick')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutRuns } = loadWeb('layout-runs')
const { LayoutOps } = loadWeb('layout-ops')
const { Catalog } = loadWeb('catalog')

const TOWN = town()
const TB = LayoutBuild.build(TOWN)
// a fake rebuild: counts its calls, hands back the town's build
function fake(built = TB) {
  const r = () => {
    r.calls++
    return { built, issues: [] }
  }
  r.calls = 0
  return r
}
const start = (rb = fake(), base = TOWN) => EditState.init({ base, baseRev: 1, draft: null, events: [], rebuild: rb })
const run = (s, ...actions) => actions.reduce(EditState.reduce, s)
const T = (x, y) => ({ x, y, z: 0 })
const E = e => {
  const [x, y, side] = e.split(',')
  return { e, side, x: +x, y: +y }
}
const fits = cand => LayoutRules.fitsShell(TB, cand)
const edgesOf = doc => LayoutRuns.edges(doc.walls)
const cellsOf = doc => LayoutRuns.cells(doc.floors)

// a w x h rectangle of free lawn a floor may cover (no floor in it or round it)
function freeLawn(w, h) {
  const { minX, maxX, minY, maxY } = TB.island.bounds,
    g = TB.grid
  for (let y = minY; y < maxY - h; y++)
    for (let x = minX; x < maxX - w; x++) {
      if (fits({ kind: 'floor', rect: [x, y, x + w, y + h] }).length) continue
      let clear = true
      for (let v = y - 1; v <= y + h && clear; v++)
        for (let u = x - 1; u <= x + w && clear; u++) clear = TB.shell.level[g.idx(u, v)] < 0
      if (clear) return [x, y]
    }
  throw new Error('no free lawn')
}

test('init: the tool is select, the brush the default one, walls shown, no zone asked about', () => {
  const s = start()
  assert.equal(s.tool, 'select')
  assert.equal(s.brush, EditTools.BRUSH)
  assert.deepEqual(s.brush, {
    floor: { st: 'wood-light', c: 0, lv: null },
    path: { st: 'stone' },
    cover: 'flower',
    wall: { k: 'wall', st: 'white', c: 0 },
  })
  assert.equal(s.view.hideWalls, false)
  assert.equal(s.zonePick, null)
  const t = run(s, { type: 'tool', tool: 'floor' }, { type: 'brush', patch: { floor: { st: 'tile' }, cover: 'x' } })
  assert.equal(t.tool, 'floor')
  assert.deepEqual(t.brush.floor, { st: 'tile', c: 0, lv: null })
  assert.equal(t.brush.cover, 'flower', 'no such cover: kept')
  assert.equal(run(t, { type: 'tool', tool: 'bogus' }).tool, 'floor')
  assert.equal(run(t, { type: 'esc' }).tool, 'select', 'Esc leaves a shell tool')
  assert.equal(run(s, { type: 'view', patch: { hideWalls: true } }).view.hideWalls, true)
})

test('a floor drag of 30 moves builds nothing; the drop builds once and is one command', () => {
  const rb = fake(),
    [x, y] = freeLawn(4, 3)
  let s = run(start(rb), { type: 'tool', tool: 'floor' }, { type: 'down', tile: T(x, y) })
  assert.equal(s.drag.kind, 'rect')
  for (let i = 0; i < 30; i++) s = EditState.reduce(s, { type: 'move', tile: T(x + (i % 4), y + (i % 3)) })
  assert.equal(rb.calls, 1, 'only init built')
  s = run(s, { type: 'move', tile: T(x + 3, y + 2) })
  assert.deepEqual(s.drag.rect, [x, y, x + 4, y + 3])
  assert.equal(s.drag.ok, true, JSON.stringify(s.drag.why))
  s = run(s, { type: 'up' })
  assert.equal(rb.calls, 2, 'the drop built once')
  assert.equal(s.past.length, 1)
  assert.equal(s.drag, null)
  const m = cellsOf(s.draft)
  for (let v = y; v < y + 3; v++)
    for (let u = x; u < x + 4; u++) assert.deepEqual(m.get(`${u},${v}`), { st: 'wood-light', c: 0, lv: 0 })
  // undo: the floors as they were
  assert.deepEqual(run(s, { type: 'undo' }).draft.floors, TOWN.floors)
})

// (a stroke only partly in the margin lays its other cells since GĐ5 FW2 B7: tests/fw2-buildings.test.mjs; one wholly
// in it is still refused)
test('a floor dropped at the shore: no command, the status is floor.margin', () => {
  const rb = fake(),
    { minY, maxY } = TB.island.bounds
  // the first land cell from the west on the middle row: at the margin
  const y = Math.floor((minY + maxY) / 2),
    g = TB.grid
  let x = TB.island.bounds.minX
  while (fits({ kind: 'floor', rect: [x, y, x + 1, y + 1] }).every(q => q.code !== 'floor.margin') || !landAt(x, y)) x++
  let s = run(
    start(rb),
    { type: 'tool', tool: 'floor' },
    { type: 'down', tile: T(x, y) },
  )
  assert.equal(s.drag.ok, false)
  assert.equal(s.drag.why.code, 'floor.margin')
  s = run(s, { type: 'up' })
  assert.equal(rb.calls, 1, 'nothing built')
  assert.equal(s.past.length, 0)
  assert.equal(s.draft, TOWN)
  assert.equal(s.status.code, 'floor.margin')
  assert.equal(s.status.issue.code, 'floor.margin')
  function landAt(u, v) {
    return TB.island.list.some(c => c.x === u && c.y === v) && g.idx(u, v) >= 0
  }
})

test('a path or flowers dragged from the land out past the shore: no command, the status is surface.land', () => {
  const { minX, minY, maxY } = TB.island.bounds,
    y = Math.floor((minY + maxY) / 2)
  // the westmost land cell on the middle row, the stroke from 2 cells east of it to 3 cells west (off the island)
  const x = TB.island.list.filter(c => c.y === y).reduce((a, c) => Math.min(a, c.x), Infinity)
  assert.ok(x >= minX)
  for (const tool of ['path', 'cover']) {
    const rb = fake()
    let s = run(start(rb), { type: 'tool', tool }, { type: 'down', tile: T(x + 2, y) }, { type: 'move', tile: T(x - 3, y) })
    assert.equal(s.drag.ok, false, tool)
    assert.equal(s.drag.why.code, 'surface.land', tool)
    s = run(s, { type: 'up' })
    assert.equal(rb.calls, 1, `${tool}: nothing built`)
    assert.equal(s.past.length, 0, tool)
    assert.equal(s.draft, TOWN, tool)
    assert.equal(s.status.code, 'surface.land', tool)
    // on the land alone it is laid
    const ok = run(start(), { type: 'tool', tool }, { type: 'down', tile: T(x + 2, y) }, { type: 'move', tile: T(x, y) })
    assert.equal(ok.drag.ok, true, tool)
  }
})

test('a wall dragged from 0,3,n with the pointer on other rows stays on the line y = 3', () => {
  const rb = fake()
  let s = run(start(rb), { type: 'tool', tool: 'wall' }, { type: 'down', tile: T(0, 3), edge: E('0,3,n') })
  assert.equal(s.drag.kind, 'line')
  assert.deepEqual([s.drag.e, s.drag.n], ['0,3,n', 1])
  s = run(s, { type: 'move', tile: T(5, 7), edge: E('5,7,w') })
  assert.deepEqual([s.drag.e, s.drag.n], ['0,3,n', 6])
  s = run(s, { type: 'move', tile: T(-2, 1), edge: E('-2,1,n') })
  assert.deepEqual([s.drag.e, s.drag.n], ['-2,3,n', 3], 'back past the start: the run from the pointer')
  s = run(s, { type: 'move', tile: T(4, 9) })
  assert.deepEqual([s.drag.e, s.drag.n], ['0,3,n', 5])
  assert.equal(s.drag.ok, true, JSON.stringify(s.drag.why))
  assert.equal(rb.calls, 1)
  s = run(s, { type: 'up' })
  assert.equal(rb.calls, 2)
  const m = edgesOf(s.draft)
  for (let x = 0; x < 5; x++) assert.equal(m.get(`${x},3,n`).k, 'wall', `${x},3,n`)
  assert.equal(m.has('5,3,n'), false)
  // a w line keeps its x
  const w = run(
    start(),
    { type: 'tool', tool: 'wall' },
    { type: 'down', tile: T(2, 2), edge: E('2,2,w') },
    {
      type: 'move',
      tile: T(9, 6),
    },
  )
  assert.deepEqual([w.drag.e, w.drag.n], ['2,2,w', 5])
  // no edge under the press: no drag
  assert.equal(run(start(), { type: 'tool', tool: 'wall' }, { type: 'down', tile: T(2, 2), edge: null }).drag, null)
  // off the island: wall.island, no command
  const off = run(start(rb), { type: 'tool', tool: 'wall' }, { type: 'down', tile: T(-60, -60), edge: E('-60,-60,n') })
  assert.equal(off.drag.why.code, 'wall.island')
  assert.equal(run(off, { type: 'up' }).status.code, 'wall.island')
})

test('Alt at the press erases: a floor rect, a wall line', () => {
  let s = run(start(), { type: 'tool', tool: 'floor' }, { type: 'down', tile: T(15, -8), erase: true })
  assert.equal(s.drag.erase, true)
  s = run(s, { type: 'move', tile: T(16, -7) }, { type: 'up' })
  const m = cellsOf(s.draft)
  for (const k of ['15,-8', '16,-8', '15,-7', '16,-7']) assert.equal(m.has(k), false, k)
  assert.equal(m.has('17,-8'), true)
  assert.equal(s.past.length, 1)
  let w = run(
    start(),
    { type: 'tool', tool: 'wall' },
    { type: 'down', tile: T(34, -1), edge: E('34,-1,n'), erase: true },
  )
  w = run(w, { type: 'move', tile: T(36, 0) }, { type: 'up' })
  const e = edgesOf(w.draft)
  for (const k of ['34,-1,n', '35,-1,n', '36,-1,n']) assert.equal(e.has(k), false, k)
  assert.equal(e.get('37,-1,n').k, 'wall')
  // a path and flowers too
  const [x, y] = freeLawn(2, 2)
  const p = run(
    start(),
    { type: 'tool', tool: 'path' },
    { type: 'down', tile: T(x, y) },
    { type: 'move', tile: T(x + 1, y + 1) },
    {
      type: 'up',
    },
  )
  assert.equal(p.draft.paths.length, TOWN.paths.length + 2)
  const f = run(start(), { type: 'tool', tool: 'cover' }, { type: 'down', tile: T(x, y) }, { type: 'up' })
  assert.deepEqual(f.draft.cover.at(-1), { x, y, k: 'flower' })
  const g = run(f, { type: 'down', tile: T(x, y), erase: true }, { type: 'up' })
  assert.equal(g.draft.cover.length, f.draft.cover.length - 1)
})

// ---- GĐ4a Task 11b: the Erase toggle, the same erase as Alt ----
test('Erase on: a floor stroke is the Alt stroke (one command, the same document)', () => {
  const alt = run(start(), { type: 'tool', tool: 'floor' }, { type: 'down', tile: T(15, -8), erase: true },
    { type: 'move', tile: T(16, -7) }, { type: 'up' })
  let s = run(start(), { type: 'tool', tool: 'floor' }, { type: 'erase' })
  assert.equal(s.erase, true)
  s = run(s, { type: 'down', tile: T(15, -8) })
  assert.equal(s.drag.erase, true)
  s = run(s, { type: 'move', tile: T(16, -7) }, { type: 'up' })
  assert.equal(s.past.length, 1)
  assert.deepEqual(s.draft, alt.draft)
  assert.notDeepEqual(s.draft.floors, TOWN.floors)
  assert.equal(s.erase, true, 'it stays on for the next stroke')
  // off: it paints again; Alt with the toggle on is still an erase
  const off = run(s, { type: 'erase' }, { type: 'down', tile: T(15, -8) })
  assert.equal(off.drag.erase, false)
  assert.equal(run(s, { type: 'down', tile: T(15, -8), erase: true }).drag.erase, true)
  assert.equal(run(s, { type: 'erase', on: true }).erase, true)
  assert.equal(run(s, { type: 'erase', on: false }).erase, false)
})

test('Erase: another tool resets it; Select, Zone and Pan take none; a path, flowers and a wall erase by it', () => {
  const s = run(start(), { type: 'tool', tool: 'floor' }, { type: 'erase' })
  assert.equal(run(s, { type: 'tool', tool: 'floor' }).erase, true, 'the same tool again: kept')
  for (const t of ['path', 'select', 'wall', 'cover', 'zone', 'pan']) assert.equal(run(s, { type: 'tool', tool: t }).erase, false, t)
  for (const t of ['select', 'zone', 'pan']) {
    const x = run(start(), { type: 'tool', tool: t }, { type: 'erase' })
    assert.equal(x.erase, false, t)
  }
  const [x, y] = freeLawn(2, 2)
  const f = run(start(), { type: 'tool', tool: 'cover' }, { type: 'down', tile: T(x, y) }, { type: 'up' })
  const g = run(f, { type: 'erase' }, { type: 'down', tile: T(x, y) }, { type: 'up' })
  assert.equal(g.draft.cover.length, f.draft.cover.length - 1)
  const p = run(start(), { type: 'tool', tool: 'path' }, { type: 'down', tile: T(x, y) }, { type: 'up' })
  assert.equal(p.draft.paths.length, TOWN.paths.length + 1)
  const q = run(p, { type: 'erase' }, { type: 'down', tile: T(x, y) }, { type: 'up' })
  assert.equal(q.draft.paths.length, TOWN.paths.length)
  let w = run(start(), { type: 'tool', tool: 'wall' }, { type: 'erase' }, { type: 'down', tile: T(34, -1), edge: E('34,-1,n') })
  w = run(w, { type: 'move', tile: T(36, 0) }, { type: 'up' })
  assert.equal(edgesOf(w.draft).has('35,-1,n'), false)
  assert.equal(w.past.length, 1)
})

// the first edge of a plain wall a door fits on
function doorEdge() {
  for (const [k, v] of edgesOf(TOWN)) {
    if (v.k !== 'wall' || v.open) continue
    if (!fits({ kind: 'mount', d: 'door.plain', at: k }).length) return k
  }
  throw new Error('no edge for a door')
}

test('a door put on a wall is one command; undo: the walls and the items as they were', () => {
  const rb = fake(),
    at = doorEdge()
  let s = run(start(rb), { type: 'pick', d: 'door.plain' }, { type: 'move', tile: T(0, 0), edge: E(at) })
  assert.equal(s.placing.at, at)
  assert.equal(s.placing.ok, true, JSON.stringify(s.placing.why))
  assert.equal(s.placing.to, undefined, 'a hung piece has no cell')
  s = run(s, { type: 'down', tile: T(0, 0), edge: E(at) })
  assert.equal(rb.calls, 2)
  assert.equal(s.past.length, 1)
  assert.equal(edgesOf(s.draft).get(at).open, 'door')
  assert.ok(s.draft.items.some(it => it.d === 'door.plain' && it.at === at))
  const u = run(s, { type: 'undo' })
  assert.deepEqual(u.draft.walls, TOWN.walls)
  assert.deepEqual(u.draft.items, TOWN.items)
  // no edge near the pointer: fit.mount, nothing done
  const n = run(start(rb), { type: 'pick', d: 'door.plain' }, { type: 'move', tile: T(0, 0), edge: null })
  assert.equal(n.placing.ok, false)
  const d = run(n, { type: 'down', tile: T(0, 0), edge: null })
  assert.equal(d.status.code, 'fit.mount')
  assert.equal(d.past.length, 0)
})

test('a hung piece is dragged along the walls; a refusal says its own rule (carry 2)', () => {
  const rb = fake()
  let s = run(start(rb), { type: 'down', tile: T(14, -6), id: 'clock.A' })
  assert.deepEqual(s.sel, ['clock.A'])
  assert.equal(s.drag.hung, true)
  assert.equal(s.drag.at, '14,-6,w')
  // onto an edge with no wall (inside A): red, the drop refused with fit.mount
  s = run(s, { type: 'move', tile: T(20, -4), edge: E('20,-4,n') })
  assert.equal(s.drag.ok, false)
  assert.equal(s.drag.why.code, 'fit.mount')
  s = run(s, { type: 'up' })
  assert.equal(s.status.code, 'fit.mount')
  assert.equal(s.status.issue.args.why, 'wall')
  assert.equal(s.past.length, 0)
  assert.equal(rb.calls, 1)
  // over the window beside it: fit.mount, why overlap
  const w = run(
    s,
    { type: 'down', tile: T(14, -6), id: 'clock.A' },
    { type: 'move', tile: T(14, -4), edge: E('14,-4,w') },
    {
      type: 'up',
    },
  )
  assert.deepEqual([w.status.code, w.status.issue.args.why], ['fit.mount', 'overlap'])
  // onto B's west wall, a free edge there: moveMount, one command
  const to = Array.from({ length: 10 }, (_, i) => `34,${i - 1},w`).find(
    e => !fits({ kind: 'mount', d: 'clock', at: e, id: 'clock.A' }).length,
  )
  assert.ok(to, "a free edge on B's west wall")
  s = run(s, { type: 'down', tile: T(14, -6), id: 'clock.A' }, { type: 'move', tile: T(14, -3), edge: E(to) })
  assert.equal(s.drag.ok, true, JSON.stringify(s.drag.why))
  s = run(s, { type: 'up' })
  assert.equal(s.past.length, 1)
  assert.equal(s.draft.items.find(it => it.id === 'clock.A').at, to)
  // a click (back on its own edge): nothing
  const c = run(start(rb), { type: 'down', tile: T(14, -6), id: 'clock.A' }, { type: 'up' })
  assert.equal(c.past.length, 0)
  assert.equal(c.status, null)
})

test('the zone tool: a work zone asks for its project, the choice sets it; the lawn is no zone', () => {
  const rb = fake()
  let s = run(start(rb), { type: 'tool', tool: 'zone' }, { type: 'down', tile: T(15, -8) })
  assert.deepEqual(s.zonePick, { zone: TB.zoneAt(15, -8), cell: [15, -8] })
  s = run(s, { type: 'zone', project: 'p9' })
  assert.equal(s.zonePick, null)
  assert.equal(s.past.length, 1)
  assert.deepEqual(
    s.draft.zones.filter(z => z.project === 'p9'),
    [{ cell: [15, -8], project: 'p9' }],
  )
  assert.equal(
    s.draft.zones.some(z => z.project === 'p1'),
    false,
    "the zone's old project gone",
  )
  const lawn = run(start(rb), { type: 'tool', tool: 'zone' }, { type: 'down', tile: T(-60, -60) })
  assert.equal(lawn.zonePick, null)
  assert.equal(lawn.status.code, 'zone.cell')
  assert.equal(run(run(s, { type: 'down', tile: T(15, -8) }), { type: 'esc' }).zonePick, null)
})

test('level { lv }: the building under the pointer raised', () => {
  const s = run(start(), { type: 'tool', tool: 'floor' }, { type: 'move', tile: T(35, 0) }, { type: 'level', lv: 1 })
  assert.equal(s.past.length, 1)
  for (const f of s.draft.floors) if (f.x >= 34 && f.y >= -1 && f.y < 9) assert.equal(f.lv, 1)
})

test('carry 3: the op and the rule agree on every hung piece on a wall and on a low wall', () => {
  // A's north wall (kind wall) and D's north wall (low glass), each with its floor on the face side
  const defs = Catalog.all().filter(
    d => LayoutOps.isHung(d) && Catalog.placeable(d) && d.movable && !d.id.startsWith('door.'),
  )
  assert.ok(defs.length >= 5, defs.map(d => d.id).join())
  let low = 0
  for (const d of defs)
    for (const [at, k] of [
      ['16,-9,n', 'wall'],
      ['13,15,n', 'low'],
    ]) {
      assert.equal(edgesOf(TOWN).get(at).k, k)
      const rule = fits({ kind: 'mount', d: d.id, at }).some(
        q => q.args && (q.args.why === 'wall' || q.args.why === 'door'),
      )
      let op = false
      try {
        LayoutOps.addMount(TOWN, { d: d.id, at })
      } catch (e) {
        op = e.code === 'mount.wall'
      }
      assert.equal(op, rule, `${d.id} on ${k}: op ${op}, rule ${rule}`)
      assert.equal(rule, !Catalog.hangsOn(d, k), d.id)
      if (k === 'low' && !rule) low++
    }
  assert.ok(low >= 1, 'the glass ledges hang on a low wall')
})

const viewOf = (b, k) => {
  const { OX, OY, LW, LH } = b.frame
  return { k, OX, OY, LW, LH, cam: { z: 1.5, tx: -40.25, ty: 18.5 }, rect: { left: 12.5, top: 7.25, width: LW * k } }
}

// --- cost
const median = (f, runs = 21) => {
  const t = []
  for (let i = 0; i < runs; i++) {
    const a = performance.now()
    f()
    t.push(performance.now() - a)
  }
  return t.sort((p, q) => p - q)[runs >> 1]
}

test('a pointer move of a wall drag on town(): screenToTile + screenToEdge + reduce, median ≤ 0.05 ms', () => {
  const raised = EditPick.raisedOf(TB),
    view = viewOf(TB, 2)
  let s = run(start(), { type: 'tool', tool: 'wall' }, { type: 'down', tile: T(20, -9), edge: E('20,-9,n') })
  const pts = Array.from({ length: 40 }, (_, i) => EditPick.tileToScreen(14 + (i % 16) + 0.5, -9 + 0.1, 8, view))
  const N = 200,
    per =
      median(() => {
        for (let i = 0; i < N; i++) {
          const [sx, sy] = pts[i % pts.length],
            tile = EditPick.screenToTile(sx, sy, view, raised),
            edge = EditPick.screenToEdge(sx, sy, view, raised)
          s = EditState.reduce(s, { type: 'move', tile, edge })
        }
      }) / N
  assert.equal(s.drag.kind, 'line')
  console.log(`# wall drag move: ${(per * 1000).toFixed(1)} µs`)
  assert.ok(per <= 0.05, `${per} ms a move`)
  // a floor drag too
  let f = run(start(), { type: 'tool', tool: 'floor' }, { type: 'down', tile: T(15, -8) })
  const fp =
    median(() => {
      for (let i = 0; i < N; i++) {
        const [sx, sy] = EditPick.tileToScreen(15 + (i % 7) + 0.5, -8 + (i % 5) + 0.5, 8, view)
        f = EditState.reduce(f, { type: 'move', tile: EditPick.screenToTile(sx, sy, view, raised) })
      }
    }) / N
  console.log(`# floor drag move: ${(fp * 1000).toFixed(1)} µs`)
  assert.ok(fp <= 0.05, `${fp} ms a move`)
})

test('carry 4: a floor drop on town() costs its rows (≤ 4 ms with no build); the row edit is the full one', () => {
  const [x, y] = freeLawn(4, 3)
  let s = run(
    start(),
    { type: 'tool', tool: 'floor' },
    { type: 'down', tile: T(x, y) },
    { type: 'move', tile: T(x + 3, y + 2) },
  )
  const t = median(() => EditState.reduce(s, { type: 'up' }))
  console.log(`# floor up on town(): ${t.toFixed(3)} ms`)
  assert.ok(t <= 4, `${t} ms`)
  // a fully floored 128 x 128 island: a 4 x 4 stroke opens its 4 rows only
  const big = {
    ...TOWN,
    floors: Array.from({ length: 128 }, (_, r) => ({ y: r - 64, x: -64, n: 128, st: 'tile', lv: 0 })),
  }
  const b = median(() => LayoutOps.paintFloor(big, [0, 0, 4, 4], { st: 'concrete', lv: 0 }))
  const all = median(() => LayoutOps.paintFloor(big, [0, 0, 4, 4], { st: 'concrete' }))
  console.log(`# paintFloor on 128 x 128: rows ${b.toFixed(3)} ms, lv null (the whole building) ${all.toFixed(3)} ms`)
  assert.ok(b <= 4, `${b} ms`)
  // the row edit gives what opening every row gives, on random documents
  let seed = 7
  const rnd = n => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % n)
  const ST = Catalog.FLOOR_STYLES
  for (let i = 0; i < 300; i++) {
    const m = new Map()
    for (let j = 0; j < 60; j++) m.set(`${rnd(12)},${rnd(8)}`, { st: ST[rnd(2)], c: rnd(2), lv: rnd(2) })
    const doc = { ...TOWN, floors: LayoutRuns.floors(m) }
    assert.ok(LayoutRuns.canonical(doc.floors))
    const x0 = rnd(10),
      y0 = rnd(7),
      r = [x0, y0, x0 + 1 + rnd(3), y0 + 1 + rnd(2)],
      v = { st: ST[rnd(2)], c: 0, lv: rnd(2) }
    const full = new Map(m)
    for (let yy = r[1]; yy < r[3]; yy++) for (let xx = r[0]; xx < r[2]; xx++) full.set(`${xx},${yy}`, v)
    assert.deepEqual(LayoutOps.paintFloor(doc, r, v).floors, LayoutRuns.floors(full))
    for (let yy = r[1]; yy < r[3]; yy++) for (let xx = r[0]; xx < r[2]; xx++) m.delete(`${xx},${yy}`)
    const er = LayoutOps.eraseFloor(doc, r)
    assert.deepEqual(er.floors, LayoutRuns.floors(m))
  }
  // not in LayoutRuns' form: every row opened, as before
  const odd = {
    ...TOWN,
    floors: [
      { y: 0, x: 0, n: 2, st: 'tile', lv: 0 },
      { y: 0, x: 2, n: 2, st: 'tile', lv: 0 },
      { y: 1, x: 0, n: 1, st: 'tile', lv: 0 },
    ],
  }
  assert.equal(LayoutRuns.canonical(odd.floors), false)
  assert.deepEqual(LayoutOps.eraseFloor(odd, [0, 1, 1, 2]).floors, [{ y: 0, x: 0, n: 4, st: 'tile', lv: 0 }])
})

test('a stroke asks the rebuild to carry the zones; the document it answers is the draft (I1)', () => {
  const seen = []
  const rb = (doc, prev, opts = {}) => {
    seen.push(!!opts.carry)
    return prev ? { built: TB, issues: [], doc: { ...doc, zones: [] } } : { built: TB, issues: [] }
  }
  const [x, y] = freeLawn(2, 2)
  const s = run(start(rb), { type: 'tool', tool: 'floor' }, { type: 'down', tile: T(x, y) }, { type: 'up' })
  assert.deepEqual(seen, [false, true])
  assert.deepEqual(s.draft.zones, [], "the rebuild's carried document")
  assert.equal(s.past.length, 1)
  // undo builds with no carry
  run(s, { type: 'undo' })
  assert.deepEqual(seen, [false, true, false])
})
