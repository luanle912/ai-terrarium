// How people leave (tests/exits.test.mjs; web/office-zones.js exitFor, web/office-draw-fall.js), in a process of its
// own (tests/scene-oplog.mjs recordScene: one scene per process). `node tests/fixtures/exits-run.mjs '<{ kase }>'`:
// the case's document is adopted before the office is made; at step AT the case does what it tests and writes what it
// saw to `out`; the scene then runs on to its last step (a throw fails the run). The allocation trap (kase 'alloc')
// calls exitFor under the heap's sampling profiler.
import { Session } from 'node:inspector/promises'
import v8 from 'node:v8'
import vm from 'node:vm'
import { recordScene } from '../scene-oplog.mjs'
import { loadWeb } from '../web.mjs'
import { town } from '../../tools/fixtures/town-layout.js'
import { b3doc, edgeDoc } from './fw3-docs.mjs'

export const AT = 60
const opts = JSON.parse(process.argv[2])
const out = {}
const S = () => loadWeb('office-scene')
const SL = () => loadWeb('scene-layout').SceneLayout
const D = () => loadWeb('layout-default').LayoutDefault
const use = doc => S().adopt(SL().use(doc, true).legacy)
function docOf(name) {
  if (!name || name === 'default') return null
  if (name === 'blank-s') return D().blank('s')
  if (name === 'town-m') return town('m')
  if (name === 'b3') return b3doc()
  if (name === 'edge') return edgeDoc()
  throw new Error('no document ' + name)
}
// in by the door (no arrival scene), at work for good, leaving by the door when they go
const prep = o => {
  o.arriveStyle = () => 'door'
  o.forceFate = 'exit'
}
const busy = a => Object.assign(a, { until: Infinity, target: null, status: 'working' })
const startOf = a => SL().gridOf(S().currentScene()).startIx(a.x, a.y)
const seen = a => ({ id: a.id, x: a.x, y: a.y, start: startOf(a), exitAt: a.exitAt, goal: a.goalKey })
// a seated person of department dk at their desk, worked out as the frame does
const seated = (o, dk) => {
  const a = busy(o.addAgent({ deptKey: dk, seated: true }))
  o.updateAgent(a, 0)
  return a
}
const PG = () => S().PG
let later = null

const CASES = {
  // the town: one seated in each building, then someone on the lawn between B and C, leave
  town(o) {
    prep(o)
    const people = ['p1', 'p2', 'p3'].map(dk => seated(o, dk))
    const lawn = busy(o.addAgent({ deptKey: 'p1' }))
    const [sx, sy] = SL().gridOf(S().currentScene()).start(opts.lawn[0] + 0.5, opts.lawn[1] + 0.5)
    Object.assign(lawn, { x: sx + 0.5, y: sy + 0.5, path: [], goalKey: null, from: null })
    people.push(lawn)
    out.before = people.map(a => ({ id: a.id, desk: o.deskOf(a), start: startOf(a) }))
    for (const a of people) o.leave(a)
    out.people = people.map(seen)
    out.goals = people.map(a => o.goalFor(a))
    out.same = people.map(a => o.exitFor(a) === a.exitAt)
  },
  // two leave by two doors and walk all the way out: each drops from the door they went by
  walk(o) {
    prep(o)
    const a = seated(o, 'p1'),
      b = seated(o, 'p2')
    o.leave(a)
    o.leave(b)
    out.people = [a, b].map(seen)
    later = o => {
      out.gone = [a, b].map(p => !o.agents.includes(p))
      out.fallers = (o.fallers || []).map(f => ({ sx: f.sx, sy: f.sy, outAt: f.outAt }))
      out.cols = [a, b].map(p => PG()(p.exitAt.pt[0], p.exitAt.pt[1], 0))
    }
  },
  // the default: whoever sits leaves by the EXIT door, as today; a fall with no point given starts at DOOR (M1)
  default(o) {
    prep(o)
    const list = o.agents.filter(a => a.seated)
    out.seated = list.length
    out.entry = list.map(a => o.entryFor(a))
    for (const a of list) o.leave(a)
    out.people = list.map(seen)
    out.door = S().DOOR
    o.fallers = null
    o.startFall(list[0], 1)
    o.startFall(list[0], 1, list[0].exitAt)
    out.fallers = o.fallers.map(f => ({ sx: f.sx, sy: f.sy, outAt: f.outAt }))
    out.col = PG()(S().DOOR.pt[0], S().DOOR.pt[1], 0)
  },
  // no door at all: out by the dock, and off its edge
  blank(o) {
    prep(o)
    const a = busy(o.addAgent({ deptKey: 'p1' }))
    o.updateAgent(a, 0)
    o.leave(a)
    out.people = [seen(a)]
    out.landing = SL().built().landing
    later = o => {
      out.gone = !o.agents.includes(a)
      out.fallers = (o.fallers || []).map(f => ({ sx: f.sx, sy: f.sy }))
      out.col = PG()(a.exitAt.pt[0], a.exitAt.pt[1], 0)
    }
  },
  // FW3 B3: someone standing just inside a door leaves by a fate on the lawn (opts.fate) or none (the door): the walk
  // as the frame works it out (goalFor, then updateAgent's path), with the scene's buildings by cell
  via(o) {
    prep(o)
    o.forceFate = opts.fate || 'exit'
    const a = busy(o.addAgent({ deptKey: 'p1' }))
    Object.assign(a, { x: opts.at[0], y: opts.at[1], path: [], goalKey: null, from: null, arrive: null })
    o.leave(a)
    o.updateAgent(a, 0)
    const B = SL().built(), g = B.grid
    out.exitAt = a.exitAt
    out.fate = a.fate
    out.goal = a.goalKey
    out.via = o.fateVia ? o.fateVia(a) : null
    out.fateTile = a.fateGoal ? a.fateGoal.tile : null
    out.path = a.path.map(p => [p[0], p[1]])
    out.doors = B.shell.doors.map(d => ({ inner: d.inner, outer: d.outer, bld: d.bld }))
    out.bld = out.path.map(p => {
      const i = g.idx(Math.floor(p[0]), Math.floor(p[1]))
      return i >= 0 ? B.shell.bld[i] : -1
    })
  },
  // FW3 review 12: a leaver's second leg with no way (its spot on the door's own building, which that leg keeps off):
  // viaPath walks straight there (its fallback), not the first leg alone to the door
  viaEmpty(o) {
    const B = SL().built(), g = B.grid, d = B.shell.doors[0], { bfs } = loadWeb('office-util')
    // (the floor cell of the door's building furthest, in steps, from its inner cell)
    let tile = null, far = 0
    for (let i = 0; i < g.w * g.h; i++) {
      if (B.shell.bld[i] !== d.bld) continue
      const c = [g.x0 + (i % g.w), g.y0 + Math.floor(i / g.w)], way = bfs(d.inner, c)
      if (way.length > far) (far = way.length), (tile = c)
    }
    out.tile = tile
    out.first = bfs(d.inner, d.outer)
    out.direct = bfs(d.inner, tile)
    out.path = o.viaPath(d.inner, { tile, via: { tile: d.outer, door: 0 } })
  },
  // an island of the world view keeps the door they came in by (GĐ5 Q7)
  hub() {
    const { IslandScene } = loadWeb('island-scene')
    const isl = new IslandScene({ state: {} }, 'hub-1')
    const a = isl.addAgent({ live: { id: 's1', name: 'x', project: 'p1', status: 'working' } })
    out.same = isl.exitFor(a) === isl.entryFor(a)
    out.exitAt = isl.exitFor(a)
    out.entry = isl.entryFor(a)
  },
}

async function allocJob(o) {
  prep(o)
  // (on an island with no door, opts.dock: four by the landing, one of them off the grid, each leaving by the dock,
  // exitFor's e < 0 way)
  const people = opts.dock
    ? [[0.5, 0.5], [1.5, -0.5], [-0.5, 1.5], [-60.5, -60.5]].map(([dx, dy]) => {
      const a = busy(o.addAgent({ deptKey: 'p1' })), l = SL().built().landing
      return Object.assign(a, { x: l[0] + dx, y: l[1] + dy })
    })
    : ['p1', 'p2', 'p3'].map(dk => seated(o, dk))
  if (!opts.dock) {
    const lawn = busy(o.addAgent({ deptKey: 'p1' }))
    Object.assign(lawn, { x: 20.5, y: 11.5 })
    people.push(lawn)
  }
  out.doors = people.map(a => o.exitFor(a).door)
  let sink = 0
  const calls = () => {
    for (let i = 0; i < 2500; i++) for (let k = 0; k < 4; k++) sink += o.exitFor(people[k]).door
  }
  // (warmed until the engine has compiled it all)
  for (let i = 0; i < 40; i++) calls()
  vm.runInNewContext('gc')()
  // what is allocated in office-zones.js, build-grid.js and scene-hooks.js (and the built-ins they call) while the
  // calls run n rounds of 10,000, by function: what the engine compiles or sets up as a profile starts shows up once
  // at a function's first line, the same for one round or three; anything a call allocates would be 10,000 more a round
  const s = new Session()
  s.connect()
  await s.post('HeapProfiler.enable')
  const OWN = /\/web\/(office-zones|build-grid|scene-hooks)\.js$/
  async function profiled(n) {
    await s.post('HeapProfiler.startSampling', { samplingInterval: 1, includeObjectsCollectedByMajorGC: true,
      includeObjectsCollectedByMinorGC: true })
    for (let i = 0; i < n; i++) calls()
    const { profile } = await s.post('HeapProfiler.stopSampling')
    const where = new Map()
    const walk = (n, parent) => {
      const f = n.callFrame
      if (OWN.test(f.url) || (!f.url && parent && OWN.test(parent.url)))
        where.set(n.id, `${f.url ? '' : (parent.functionName || '(anon)') + ' > '}${f.functionName || '(anon)'} ` +
          `${(f.url || parent.url).split('/').pop()}:${(f.url ? f : parent).lineNumber + 1}`)
      for (const c of n.children) walk(c, f)
    }
    walk(profile.head, null)
    const sites = {}
    for (const { size, nodeId } of profile.samples) {
      const k = where.get(nodeId)
      // (every object, a number the engine boxes too: the three rounds against the one tell a call's from the
      // engine's own)
      if (k && size > 0) sites[k] = (sites[k] || 0) + 1
    }
    return sites
  }
  // (each the least of a few profiles, site by site: what the engine makes as a profile starts, or as it compiles
  // again, lands in some, never in all; a call's own object in every one, 10,000 a round)
  const least = list => {
    const out = {}
    for (const k of new Set(list.flatMap(Object.keys))) out[k] = Math.min(...list.map(s => s[k] || 0))
    return out
  }
  out.one = least([await profiled(1), await profiled(1), await profiled(1)])
  out.three = least([await profiled(3), await profiled(3)])
  s.disconnect()
  out.calls = 10000
  out.sink = sink
}

// (the trap's flags before anything is compiled, as tests/fixtures/arrive-run.mjs sets them: no inlining, so what is
// allocated is put down to the function that does it)
if (opts.kase === 'alloc') {
  v8.setFlagsFromString('--no-turbo-inlining')
  v8.setFlagsFromString('--no-maglev-inlining')
  v8.setFlagsFromString('--expose-gc')
}
const doc = docOf(opts.doc)
const STEPS = opts.steps || AT + 2
let job = null
const each = (i, o) => {
  if (i === AT) {
    if (opts.kase === 'alloc') job = allocJob(o)
    else CASES[opts.kase](o)
  }
  if (i === STEPS - 1 && later) later(o)
}
recordScene({ at: '2026-07-20T12:00:00', agents: opts.agents || 0, seed: 1, sleigh: false },
  { afterLoad: () => doc && use(doc), each, steps: STEPS })
if (job) await job
process.stdout.write(JSON.stringify(out))
