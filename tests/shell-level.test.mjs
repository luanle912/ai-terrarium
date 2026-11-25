// GĐ3 Task 14b: the shell's walls, doors and what hangs on them stand on their own building's floor. A wall strip
// carries the level of its edge (web/build-shell.js edgeLv, strips cut where it changes), and ShellPaint lays a line,
// a run, a door and a hung piece out in that level's projection (lv 1: the office's P; lv 0: the lawn's PG); so do the
// festive runner, the low partitions, the Christmas strings and the editor's pick boxes and hung shadow. Here:
//   (1) the plan of town(): B (flat) laid out on the lawn's level, A (raised) on FLOOR_Z; a wall along a floor whose
//       level changes is cut there
//   (2) the frame: every call of B's and D's walls, doors and partitions is the call of the same with B and D raised,
//       8 px lower (16 device px); A's are the same calls; and a user's flat building with a door, a window and a
//       clock on each side drawn as the raised one, 8 px lower
//   (3) the Christmas strings on a flat building's walls hang under its walls' top at the lawn's level
//   (4) the editor: a hung piece's pick box holds its art on all four walls, flat or raised (Task 14 M5: the south and
//       east walls of a raised building too); its shadow starts at its wall's floor
//   (5) a zone's name is written in the middle of a cell of its own (Task 14 M2), every work zone of town() and heavy()
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { recordScene } from './scene-oplog.mjs'
import { town, BOX } from '../tools/fixtures/town-layout.js'
import { heavy } from '../tools/fixtures/heavy-layout.js'
const { artU } = loadWeb('mount-side')

// ---- the documents ----
// town() with B and D raised (lv 1): the walls, doors and partitions of each the same, on FLOOR_Z
function townUp() {
  const d = town()
  for (const f of d.floors) if (f.lv === 0) f.lv = 1
  return d
}
// A user's flat building on the blank island (town()'s B corner, [34, -1, 40, 3)): white walls round, a plain door on
// the south wall, a window on the north one, a clock on each of the four walls; lv 1 for the raised one. A raised slab
// with no walls stands apart (in town()'s A corner) in both, so the scene's FLOOR_Z is 8 (BuildLand: the highest
// level's lift; with no raised floor at all it is 0, P is PG and nothing could float)
const FLAT_BOX = [34, -1, 40, 3]
export function flatDoc(lv, LayoutDefault) {
  const d = LayoutDefault.blank('m')
  for (let y = -1; y < 3; y++) d.floors.push({ y, x: 34, n: 6, st: 'carpet-blue', lv })
  for (let y = -6; y < -4; y++) d.floors.push({ y, x: 20, n: 4, st: 'wood-light', lv: 1 })
  const W = (e, n, more = {}) => ({ e, n, k: 'wall', st: 'white', ...more })
  d.walls.push(W('34,-1,n', 6), W('34,-1,w', 4), W('40,-1,w', 4), W('34,3,n', 2), W('36,3,n', 1, { open: 'door' }),
    W('37,3,n', 3))
  d.items.push(
    { id: 'door.F', d: 'door.plain', at: '36,3,n' },
    { id: 'win.F', d: 'wall.window', at: '35,-1,n' },
    { id: 'clock.N', d: 'clock', at: '38,-1,n' },
    { id: 'clock.W', d: 'clock', at: '34,0,w' },
    { id: 'clock.S', d: 'clock', at: '38,3,n' },
    { id: 'clock.E', d: 'clock', at: '40,0,w' },
  )
  return d
}
const CLOCKS = ['clock.N', 'clock.W', 'clock.S', 'clock.E']

// ---- in a worker: the frame's calls of each wall, door and partition node, in device px ----
const POINTS = { moveTo: [0], lineTo: [0], rect: [0], fillRect: [0], strokeRect: [0], clearRect: [0], arc: [0],
  ellipse: [0], arcTo: [0, 2], bezierCurveTo: [0, 2, 4], quadraticCurveTo: [0, 2], fillText: [1], strokeText: [1] }
// (the transform folded in; a save, a restore or a transform itself dropped: a piece drawn through K.scene is moved
// down to its floor by one, web/office-draw-paint.js)
const SKIP = new Set(['translate', 'setTransform', 'transform', 'scale', 'rotate', 'resetTransform', 'save', 'restore'])
function device(s, m) {
  const op = s.slice(0, s.indexOf('('))
  if (SKIP.has(op)) return null
  const close = s.indexOf(')|') >= 0 ? s.indexOf(')|') : s.lastIndexOf(')'),
    args = s.slice(op.length + 1, close).replace(/cv\([^)]*\)/g, 'cv').split(','),
    rest = s.slice(close).replace(/cv\([^)]*\)/g, 'cv')
  const at = i => {
    const x = +args[i], y = +args[i + 1]
    args[i] = 'D:' + Math.round((m[0] * x + m[2] * y + m[4]) * 100) / 100
    args[i + 1] = String(Math.round((m[1] * x + m[3] * y + m[5]) * 100) / 100)
  }
  if (op === 'drawImage') args.length === 9 ? at(5) : at(1)
  else for (const i of POINTS[op] || []) at(i)
  return `${op}(${args})${rest}|m${[m[0], m[1], m[2], m[3]].map(v => Math.round(v * 100) / 100)}`
}
const down = (c, DY) =>
  c.replace(/D:(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `D:${x},${Math.round((+y + DY) * 100) / 100}`)

function unitsJob({ which }) {
  // (ops: each node's calls in all, and its save/translate/restore, by the node)
  const units = new Map(),
    ops = new Map()
  let cur = null, own = null
  const tap = {
    put: (s, m) => {
      if (!cur) return
      cur.push(device(s, m))
      own.n++
      if (/^(save|restore|translate)\(/.test(s)) own.tr++
    },
    wipe: () => (units.clear(), ops.clear()),
  }
  recordScene({ at: '2026-07-20T12:00:00', agents: 0, seed: 1, sleigh: false }, {
    steps: 40,
    tap,
    afterLoad() {
      const { LayoutBuild } = loadWeb('layout-build')
      const { LayoutDefault } = loadWeb('layout-default')
      const docs = { town, townUp, flat: () => flatDoc(0, LayoutDefault), flatUp: () => flatDoc(1, LayoutDefault) },
        doc = docs[which]()
      loadWeb('office-scene').adopt(LayoutBuild.build(doc, { own: true }).legacy)
      const { BuildOrder } = loadWeb('build-order')
      const walk = BuildOrder.walk
      BuildOrder.walk = (draw, actors, n, drawNode, drawActor) =>
        walk(draw, actors, n, (nd, i) => {
          if (/^(wall|door|seg):/.test(nd.id)) units.set(nd.id, (cur = [])), ops.set(nd.id, (own = { n: 0, tr: 0 }))
          drawNode(nd, i)
          cur = null
        }, a => drawActor(a))
    },
  })
  return { units: [...units], ops: [...ops] }
}
if (!isMainThread && workerData?.levelJob) parentPort.postMessage(unitsJob(workerData.levelJob))
const inWorker = which =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { levelJob: { which } } })
    w.once('message', r => resolve({ units: new Map(r.units), ops: new Map(r.ops) }))
    w.once('error', reject)
  })

// ---- in the test's own thread ----
const inBox = ([x0, y0, x1, y1]) => id => {
  const m = /^\w+:(-?\d+),(-?\d+),/.exec(id)
  return !!m && +m[1] >= x0 && +m[1] <= x1 && +m[2] >= y0 && +m[2] <= y1
}
// node by node, the calls of `flat` against those of `up` moved DY device px down: the nodes compared, the mismatches
function compare(flat, up, ids, DY) {
  const clip = c => c && !/^rect\(.*\|m1,0,0,1$/.test(c),
    bad = []
  let n = 0, calls = 0
  for (const [id, list] of up) {
    if (!ids(id) || !list.length) continue
    const got = (flat.get(id) || []).filter(clip),
      want = list.filter(clip).map(c => down(c, DY))
    n++
    calls += want.length
    if (JSON.stringify(got) !== JSON.stringify(want)) {
      const k = want.findIndex((c, i) => c !== got[i])
      bad.push(`${id}: call ${k} of ${want.length}/${got.length}: ${want[k]} / ${got[k]}`)
    }
  }
  return { n, calls, bad }
}

if (isMainThread) {
  test('(1) town()\'s plan: B\'s walls and door on the lawn\'s level, A\'s on FLOOR_Z; a wall cut at a level step',
    () => {
      loadWeb('office-draw-fixtures')
      const { LayoutBuild } = loadWeb('layout-build')
      const { ShellPaint } = loadWeb('shell-paint')
      const S = loadWeb('office-scene')
      const built = LayoutBuild.build(town(), { own: true })
      S.adopt(built)
      const p = ShellPaint.plan(built),
        inB = (x, y) => x >= BOX.B[0] && x <= BOX.B[2] && y >= BOX.B[1] && y <= BOX.B[3],
        inA = (x, y) => x >= BOX.A[0] && x <= BOX.A[2] && y >= BOX.A[1] && y <= BOX.A[3]
      let b = 0, a = 0
      for (const l of [...p.lines, ...p.other]) {
        const foot = l.foot[0]
        if (inB(l.x, l.y)) assert.deepEqual(foot, S.PG(l.x, l.y, 0), `B's wall at ${l.x},${l.y}`), b++
        if (inA(l.x, l.y)) assert.deepEqual(foot, S.P(l.x, l.y, 0), `A's wall at ${l.x},${l.y}`), a++
      }
      assert.ok(b >= 6 && a >= 4, `${b} of B's lines and runs, ${a} of A's`)
      for (const s of built.shell.strips) assert.equal(s.lv, inB(s.x, s.y) ? 0 : inA(s.x, s.y) ? 1 : s.lv, s.key)
      const door = id => p.doors.find(q => q.at0 === built.byId.get(id).it.at)
      assert.equal(door('door.B').Q, S.PG, 'B\'s door on the lawn\'s level')
      assert.equal(door('door.A').Q, S.P, 'A\'s door on FLOOR_Z')
      // what hangs on A's walls (its windows, clocks, the wall decor): on FLOOR_Z
      let hung = 0
      for (const q of p.hung) {
        const [x, y, side] = q.at0.split(',').map((v, i) => (i < 2 ? +v : v))
        if (!inA(x, y)) continue
        hung++
        if (q.kind === 'wide') assert.equal(q.Q, S.P, q.at0)
        if (q.kind === 'painted') {
          // (from the point its art is laid out from: artU, GĐ5 R8)
          const u = artU(q.d, built.items[q.doc].it.u || 0)
          assert.equal(q.o.oy, (side === 'n' ? S.P(x + u, y, 0) : S.P(x, y + u, 0))[1], q.at0)
        }
      }
      assert.ok(hung >= 4, `${hung} pieces on A's walls`)
      // one wall along a floor raised for 4 cells, then flat: two strips, lv 1 and lv 0
      const { LayoutDefault } = loadWeb('layout-default')
      const d = LayoutDefault.blank('m')
      d.floors.push({ y: -1, x: 34, n: 4, st: 'wood-light', lv: 1 }, { y: -1, x: 38, n: 4, st: 'wood-light', lv: 0 })
      d.walls.push({ e: '34,-1,n', n: 8, k: 'wall', st: 'white' })
      const two = LayoutBuild.build(d, { own: true }).shell.strips
      assert.deepEqual(two.map(s => [s.key, s.n, s.lv]), [['34,-1,n', 4, 1], ['38,-1,n', 4, 0]])
    })

  test('(2) the frame: flat walls, doors, partitions and hung pieces drawn as raised ones, 8 px lower', async () => {
    const [T, TU, U, UU] = await Promise.all(['town', 'townUp', 'flat', 'flatUp'].map(inWorker)),
      [flat, up, uFlat, uUp] = [T.units, TU.units, U.units, UU.units]
    // B and D: 8 scene px (16 device px at k 2) under the same raised
    const lower = compare(flat, up, id => inBox(BOX.B)(id) || inBox(BOX.D)(id), 16)
    assert.ok(lower.n >= 8 && lower.calls > 300, `${lower.n} nodes of B and D (${lower.calls} calls)`)
    assert.ok([...flat.keys()].some(id => id.startsWith('seg:') && inBox(BOX.D)(id)), 'D\'s partitions compared')
    assert.deepEqual(lower.bad, [])
    // A (raised in both): the same calls
    const same = compare(flat, up, inBox(BOX.A), 0)
    assert.ok(same.n >= 6, `${same.n} nodes of A`)
    assert.deepEqual(same.bad, [])
    // the user's flat building: its walls, its door, its window and four clocks
    const user = compare(uFlat, uUp, inBox(FLAT_BOX), 16)
    assert.ok(user.n >= 5 && user.calls > 100, `${user.n} nodes (${user.calls} calls)`)
    assert.deepEqual(user.bad, [])
    // and with the same calls in all: a flat clock is laid out on its floor once, no save/translate/restore a frame
    // (review I1); every node of the building, flat and raised, makes as many calls and as many of those
    const count = (m, k) => [...m].filter(([id]) => inBox(FLAT_BOX)(id)).map(([id, o]) => [id, o[k]])
    assert.deepEqual(count(U.ops, 'tr'), count(UU.ops, 'tr'), 'save/translate/restore, flat and raised')
    assert.deepEqual(count(U.ops, 'n'), count(UU.ops, 'n'), 'calls, flat and raised')
  })

  test('(3) the Christmas strings on a flat building\'s walls hang under its walls\' top at the lawn\'s level', () => {
    const { LayoutBuild } = loadWeb('layout-build')
    const { LayoutDefault } = loadWeb('layout-default')
    const S = loadWeb('office-scene')
    const X = loadWeb('office-draw-xmas')
    const I = loadWeb('office-instances')
    for (const lv of [0, 1]) {
      S.adopt(LayoutBuild.build(flatDoc(lv, LayoutDefault), { events: ['christmas'], own: true }))
      const walls = I.WALLS.filter(w => w.id.startsWith('office.'))
      assert.ok(walls.length >= 4)
      let n = 0
      for (const w of walls) {
        assert.equal(w.lift, lv * S.FLOOR_Z, w.id)
        const [ax, ay] = S.PG(w.a[0], w.a[1], lv * 8 + w.z1),
          [bx, by] = S.PG(w.b[0], w.b[1], lv * 8 + w.z1)
        for (const s of X.STRINGS.filter(q => q.id === w.id))
          for (let i = 0; i < s.at.length; i += 2) {
            const sx = s.at[i] + 0.5,
              d = s.at[i + 1] - (ay + ((by - ay) * (sx - ax)) / (bx - ax || 1))
            assert.ok(d >= 3 && d <= 6, `lv ${lv} ${w.id}: a bulb ${d.toFixed(2)} px under the top`)
            n++
          }
      }
      assert.ok(n > 20, `lv ${lv}: ${n} bulbs`)
      // the window's and the clocks' dressing at their wall's floor
      assert.ok(I.WINDOWS.length === 1 && I.WINDOWS[0].lift === lv * 8)
      assert.deepEqual(I.CLOCK.map(c => c.lift), [lv * 8, lv * 8, lv * 8, lv * 8])
    }
  })

  test('(4) the editor: a hung piece\'s pick box holds its art on all four walls; its shadow from its wall\'s floor',
    () => {
      loadWeb('office-draw-fixtures')
      const { LayoutBuild } = loadWeb('layout-build')
      const { LayoutDefault } = loadWeb('layout-default')
      const { EditPick } = loadWeb('edit-pick')
      const { EditOverlayShell } = loadWeb('edit-overlay-shell')
      const { ShellPaint } = loadWeb('shell-paint')
      const { Catalog } = loadWeb('catalog')
      const S = loadWeb('office-scene')
      const M = Catalog.get('clock').mount,
        H = Catalog.get('clock').height
      for (const lv of [0, 1]) {
        const built = LayoutBuild.build(flatDoc(lv, LayoutDefault), { own: true })
        S.adopt(built)
        const p = ShellPaint.plan(built),
          { OX, OY, LW, LH } = built.frame,
          view = { k: 2, OX, OY, LW, LH, cam: { z: 1, tx: 0, ty: 0 }, rect: { left: 0, top: 0, width: LW * 2 } },
          raised = EditPick.raisedOf(built),
          box = new Float64Array(7)
        for (const id of CLOCKS) {
          const it = built.byId.get(id).it,
            [x, y, side] = it.at.split(',').map((v, i) => (i < 2 ? +v : v)),
            q = p.hung.find(h => h.at0 === it.at),
            // the art's floor: how far its origin (the middle of its span, artU: GĐ5 R8) stands over the lawn's point
            a = artU('clock', it.u || 0),
            lift = S.PG(side === 'n' ? x + a : x, side === 'n' ? y : y + a, 0)[1] - q.o.oy
          assert.equal(lift, lv * 8, `lv ${lv} ${id}: the art on its wall's floor`)
          assert.ok(EditPick.box(built, id, box), id)
          // its mount's band from the art's floor, 4 px over its top (review M1: no bare wall under the face)
          assert.equal(box[4], lift + M[0], `lv ${lv} ${id}: the box from the art's floor`)
          assert.equal(box[4] + box[5], lift + M[1] + 4, `lv ${lv} ${id}: the box up to the art's top`)
          // the clock's face (the middle of its mount up from its floor) picks it
          const pt = EditPick.tileToScreen(x + (side === 'n' ? 0.5 : 0), y + (side === 'n' ? 0 : 0.5),
            lift + (M[0] + M[1]) / 2, view)
          assert.equal(EditPick.pickItem(built, view, ...pt), id, `lv ${lv} ${id}: its face picks it`)
          // its shadow while hung there: the band's foot at its floor + mount[0]
          const moves = []
          const get = (t, k) => (k === 'moveTo' ? (a, b) => moves.push([a, b]) : t[k] || (() => {}))
          const ctx = new Proxy({}, { get,
            set: (t, k, v) => ((t[k] = v), true) })
          EditOverlayShell.draw(ctx, { built, tool: 'place', placing: { at: it.at, d: 'clock', ok: true } }, raised)
          assert.deepEqual(moves[0], [OX + (x - y) * 16, OY + (x + y) * 8 - (lv * 8 + M[0])], `lv ${lv} ${id}: shadow`)
          // the shadow reads the level the art reads (the shell's edgeLv), not raisedOf (which a raised restroom block
          // lifts; review M3): a shell saying flat, the cells saying raised, the shadow on the lawn's level
          if (lv === 1) {
            moves.length = 0
            const flatShell = { ...built, shell: { ...built.shell, edgeLv: () => 0 } }
            const placing = { at: it.at, d: 'clock', ok: true }
            EditOverlayShell.draw(ctx, { built: flatShell, tool: 'place', placing }, raised)
            assert.deepEqual(moves[0], [OX + (x - y) * 16, OY + (x + y) * 8 - M[0]], `${id}: shadow by edgeLv`)
          }
        }
      }
      // town()'s A (raised): the door on its south wall is picked from FLOOR_Z, not the lawn (M5)
      const T = LayoutBuild.build(town(), { own: true }),
        box = new Float64Array(7)
      assert.ok(EditPick.box(T, 'door.A', box))
      assert.equal(box[4], 8)
      assert.ok(EditPick.box(T, 'door.B', box))
      assert.equal(box[4], 0)
    })

  test('(5) a zone\'s name is written on a cell of its own, every work zone of town() and heavy()', () => {
    const { LayoutBuild } = loadWeb('layout-build')
    const { EditPick } = loadWeb('edit-pick')
    const { EditOverlayShell } = loadWeb('edit-overlay-shell')
    for (const [name, doc] of [['town', town()], ['heavy', heavy()]]) {
      const B = LayoutBuild.build(doc, { own: true }),
        raised = EditPick.raisedOf(B),
        { OX, OY } = B.frame,
        work = B.zones.filter(z => z.work)
      // every work zone given a project, so each is named
      const built = { ...B, zones: B.zones.map((z, i) => (z.work ? { ...z, project: 'p' + i } : z)) },
        names = EditOverlayShell.zonesOf(built, raised).names
      assert.equal(names.length, work.length, `${name}: one name a work zone`)
      names.forEach((nm, k) => {
        const z = work[k],
          h = raised(z.seed[0], z.seed[1]) ? 8 : 0,
          u = (nm.x - OX) / 16,
          v = (nm.y - OY + h) / 8,
          fx = (u + v) / 2,
          fy = (v - u) / 2,
          x = Math.floor(fx),
          y = Math.floor(fy)
        assert.ok(z.cells.includes(B.grid.idx(x, y)), `${name}: ${nm.text} at ${x},${y} in its zone`)
        // in the middle of that cell (a short name stays on it whole)
        assert.ok(Math.abs(fx - x - 0.5) < 1e-9 && Math.abs(fy - y - 0.5) < 1e-9, `${name}: ${nm.text} at ${fx},${fy}`)
      })
    }
  })
}
