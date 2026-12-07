// How people arrive (tests/arrive.test.mjs; web/office-arrive.js, web/office-draw-arrive.js), in a process of its own
// (tests/scene-oplog.mjs recordScene: one scene per process). `node tests/fixtures/arrive-run.mjs '<{ kase, doc, ... }>'`:
// the case's document is adopted before the office is made; at step AT the case does what it tests and writes what it
// saw to `out`; the scene then runs on to its last step and is drawn once (a throw fails the run). The allocation trap
// (kase 'alloc') runs its own frames under the heap's sampling profiler, as tests/draw-cull.mjs drawAllocJob does.
import { Session } from 'node:inspector/promises'
import v8 from 'node:v8'
import { loadPage, mulberry32, recordScene, runScene, sceneOptions, startOf } from '../scene-oplog.mjs'
import { boxTap, placeOf, quietCanvas, PAGE } from '../draw-cull.mjs'
import { recordingCanvas } from '../scene-oplog.mjs'
import { loadWeb } from '../web.mjs'
import { clockShim } from '../../tools/cdp.mjs'
import { town } from '../../tools/fixtures/town-layout.js'

export const AT = 60
// boxTap (tests/draw-cull.mjs) and, for a fill() whose path is lines and rectangles only, its outline in device px: a
// later fill() then covers a pixel only when the pixel is inside it (even-odd), not when it is in the path's box
function polyTap(inner) {
  const polys = []
  let subs = [], cur = null, curved = false
  const num = t => Number(t)
  return {
    out: inner.out,
    polys,
    wipe() {
      inner.wipe()
      polys.length = 0
    },
    put(s, m) {
      inner.put(s, m)
      const name = s.slice(0, s.indexOf('(')),
        a = s.slice(s.indexOf('(') + 1, s.indexOf(')')).split(',').map(num),
        P = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
      if (name === 'beginPath') (subs = []), (cur = null), (curved = false)
      else if (name === 'moveTo') subs.push((cur = [P(a[0], a[1])]))
      else if (name === 'lineTo') cur ? cur.push(P(a[0], a[1])) : subs.push((cur = [P(a[0], a[1])]))
      else if (name === 'rect')
        subs.push([P(a[0], a[1]), P(a[0] + a[2], a[1]), P(a[0] + a[2], a[1] + a[3]), P(a[0], a[1] + a[3])]), (cur = null)
      else if (/^(arc|arcTo|ellipse|bezierCurveTo|quadraticCurveTo|roundRect)$/.test(name)) curved = true
      polys[inner.out.length - 1] = name === 'fill' && !curved && subs.length ? subs.map(p => p.slice()) : null
    },
  }
}
const inside = (subs, x, y) => {
  let n = false
  for (const p of subs)
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0])
        n = !n
  return n
}
const opts = JSON.parse(process.argv[2])
const out = {}
const S = () => loadWeb('office-scene')
const SL = () => loadWeb('scene-layout').SceneLayout
const D = () => loadWeb('layout-default').LayoutDefault
const use = doc => S().adopt(SL().use(doc, true).legacy)
// the documents the cases name
function docOf(name) {
  if (!name || name === 'default') return null
  if (name === 'blank-xs') return D().blank('xs')
  if (name === 'blank-s') return D().blank('s')
  if (name === 'blank-m') return D().blank('m')
  if (name === 'blank-l') return D().blank('l')
  if (name === 'town-s') return town('s')
  if (name === 'town-l') return town('l')
  // the default with four walls round its dock (the dock walled off: nobody gets on or off it)
  if (name === 'walled') {
    const doc = D().make(),
      [x, y] = loadWeb('build-land').BuildLand.LANDING.m
    doc.walls = [...doc.walls, ...[`${x},${y},n`, `${x},${y + 1},n`, `${x},${y},w`, `${x + 1},${y},w`]
      .map(e => ({ e, n: 1, k: 'wall', st: 'white' }))]
    return doc
  }
  // the default's raised office with no stairs: no desk is walked to from the dock or the lawn
  if (name === 'raised') {
    const doc = D().make()
    doc.items = doc.items.filter(it => it.d !== 'stairs')
    return doc
  }
  throw new Error('no document ' + name)
}
// a new session arriving the way `choice` says
function arrive(o, choice, deptKey) {
  o.state.arriveChoice = choice
  return o.addAgent({ deptKey: deptKey || 'p1' })
}
const seen = (o, a) => ({
  id: a.id,
  kind: a.arrive ? a.arrive.kind : null,
  tile: a.arrive ? a.arrive.tile : null,
  pt: a.arrive ? a.arrive.pt : null,
  dur: a.arrive ? a.arrive.dur : null,
  status: a.status,
  x: a.x,
  y: a.y,
  entry: o.entryFor(a).pt,
  desk: o.deskIx(a),
})
// the scene played out, then the walk to their desk or place to stand: where they ended
function play(o, a) {
  const r = a.arrive,
    goalFor = o.goalFor
  let steps = 0,
    moved = 0,
    ended = null
  // where they stand when the scene is over: the first goalFor after it (updateAgent then walks on in the same step)
  o.goalFor = function (b) {
    if (b === a && !a.arrive && !ended) ended = { x: a.x, y: a.y, steps }
    return goalFor.call(this, b)
  }
  while (a.arrive && steps < 400) {
    const x = a.x, y = a.y
    o.updateAgent(a, 0.05)
    if (a.arrive && (a.x !== x || a.y !== y || a.path.length)) moved++
    steps++
  }
  for (let i = 0; i < 2000 && (a.path.length || a.goalKey == null); i++) o.updateAgent(a, 0.05)
  o.goalFor = goalFor
  return { ended, moved, pt: r ? r.pt : null, goal: a.goalKey, seated: a.seated, still: !a.moving && !a.path.length,
    at: [a.x, a.y] }
}

const CASES = {
  // the first snapshot: everyone seated (or, with no desk, standing at their place at once): no scene
  first(o) {
    out.arrivals = (o.arrivals || []).length
    out.people = o.agents.map(a => ({ arrive: a.arrive || null, seated: a.seated, goal: a.goalKey, x: a.x, y: a.y,
      moving: a.moving, path: a.path.length }))
    // (where each place's person stands: in toward their group's middle, GĐ5 Q5)
    const { BuildStand } = loadWeb('build-stand'), B = SL().built()
    out.stand = BuildStand.spots(B.places.stand, B.places.groups).pt
  },
  // one new session for each way in, played out in turn
  kinds(o) {
    const B = SL().built()
    out.dock = B.places.arrive.dock
    out.lawn = B.places.arrive.lawn
    out.people = loadWeb('arrive-logic').ArriveLogic.KINDS.map(kind => {
      const a = arrive(o, kind)
      const first = seen(o, a)
      // (not walking, not drawn as a person: web/office-draw-walk.js leaves them to their scene)
      return { kind, first, entering: a.status, play: play(o, a) }
    })
  },
  // reduced motion: no scene, they stand at the dock at once
  calm(o) {
    o.env = { ...o.env, reduced: true }
    out.dock = SL().built().places.arrive.dock
    out.people = ['random', 'boat', 'parachute'].map(c => seen(o, arrive(o, c)))
    out.arrivals = (o.arrivals || []).length
  },
  // 13 sessions at once: 12 scenes, the 13th none (it stands at its place at once)
  thirteen(o) {
    const B = SL().built()
    out.dock = B.places.arrive.dock
    out.lawn = B.places.arrive.lawn
    out.people = Array.from({ length: 13 }, (_, i) => seen(o, arrive(o, i < 12 ? 'random' : 'bird', 'p' + (i % 3))))
    out.live = o.arriveLive()
  },
  // the dock walled off: walk and boat fall back to the door; a lawn style plays on the lawn
  walled(o) {
    out.people = ['walk', 'boat', 'parachute'].map(c => {
      const a = arrive(o, c), s = seen(o, a)
      return { ...s, play: play(o, a) }
    })
  },
  // GĐ5 M9: no lawn at all: a lawn style falls back to `walk` at the dock
  nolawn(o) {
    const B = SL().built()
    B.places.arrive = Object.freeze({ dock: B.places.arrive.dock, lawn: Object.freeze([]) })
    out.dock = B.places.arrive.dock
    out.people = ['parachute', 'bird'].map(c => seen(o, arrive(o, c)))
  },
  // GĐ5 M9: the raised office with no stairs: neither the dock nor the lawn leads to a desk: the door (entryFor)
  raised(o) {
    out.people = ['walk', 'balloon'].map(c => {
      const a = arrive(o, c), s = seen(o, a)
      return { ...s, play: play(o, a) }
    })
  },
  // an island of the world view keeps the door (GĐ5 Q7)
  hub(o) {
    const { IslandScene } = loadWeb('island-scene')
    const isl = new IslandScene({ state: {} }, 'hub-1')
    isl.state.arriveChoice = 'boat'
    out.style = isl.arriveStyle()
    out.page = o.arriveStyle()
    const a = isl.addAgent({ live: { id: 's1', name: 'x', project: 'p1', status: 'working' } })
    out.person = { arrive: a.arrive || null, x: a.x, y: a.y, entry: isl.entryFor(a).pt, from: !!a.from }
    out.arrivals = (isl.arrivals || []).length
  },
  // a sub-agent: in by its parent's door, no scene
  sub(o) {
    o.state.arriveChoice = 'boat'
    const parent = o.addAgent({ deptKey: 'p1', seated: true }), a = o.addAgent({ parent })
    Object.assign(out, { arrive: a.arrive || null, x: a.x, y: a.y, entry: o.entryFor(a).pt })
  },
  // the canvas calls of one frame in the middle of each scene (the final draw, its log cut at each scene's marks)
  oplog(o) {
    const kinds = loadWeb('arrive-logic').ArriveLogic.KINDS
    out.kinds = kinds
    for (const k of kinds) arrive(o, k, 'p' + k.length)
    const draw = o.drawArrive
    o.drawArrive = function (e) {
      opts.log.push('<<' + e.r.kind)
      draw.call(this, e)
      opts.log.push('>>')
    }
    // (half way through at the final draw: each step plays dt = 0.05)
    later = o2 => {
      for (const a of o2.agents) if (a.arrive) a.arrive.u = a.arrive.dur / 2 - 0.05 * (STEPS - AT - 1)
    }
  },
  // GĐ5 M8: a boat and a walk arrival at the dock drawn in the home view: the box of what the scene draws, and how
  // many of its fillRect pixels no later call of the frame paints over (in device px; a later call counts by its box,
  // so this is the fewest that can show)
  visible(o) {
    const a = arrive(o, opts.style)
    out.kind = a.arrive && a.arrive.kind
    out.tile = a.arrive && a.arrive.tile
    const draw = o.drawArrive
    o.drawArrive = function (e) {
      const from = opts.tap.out.length
      draw.call(this, e)
      out.span = [from, opts.tap.out.length]
    }
    later = o2 => {
      for (const b of o2.agents) if (b.arrive) b.arrive.u = opts.u - 0.05 * (STEPS - AT - 1)
    }
  },
}
let later = null
const STEPS = opts.steps || AT + 4

async function allocJob() {
  v8.setFlagsFromString('--no-turbo-inlining')
  v8.setFlagsFromString('--no-maglev-inlining')
  const at = '2026-07-20T12:00:00', clock = clockShim(globalThis, startOf(at, 40))
  Math.random = mulberry32(1)
  loadPage()
  const doc = docOf(opts.doc)
  if (doc) use(doc)
  const { LW, LH } = S()
  const Office = loadWeb('office').ClaudeOffice
  const cv = { scene: quietCanvas(), back: recordingCanvas(), front: recordingCanvas() }
  cv.scene.clientWidth = LW
  const flyNow = loadWeb('event-critters').EventCritters.flyNow
  const each = (i, o) => i || placeOf(o, PAGE)
  const o = runScene(Office, cv, clock, { ...sceneOptions({ agents: 0, sleigh: false }, LW, LH), steps: 40, each,
    flyNow })
  // two of each way in, set going at different points of their scenes
  const { KINDS } = loadWeb('arrive-logic').ArriveLogic
  const people = []
  for (let i = 0; i < 12; i++) people.push(arrive(o, KINDS[i % 6], 'p' + (i % 3)))
  out.scenes = people.filter(a => a.arrive).map(a => a.arrive.kind)
  people.forEach((a, i) => a.arrive && (a.arrive.u = (i * 0.37) % a.arrive.dur))
  let t = 1
  // two whole frames (the bakes, the walk's state, the frame's G), then the scenes' part of each frame as the frame
  // runs it (web/office-agents.js updateAgent's arriveStep; web/office-draw.js arriveItems, then each entry drawn by
  // the walk): the whole frame's other painters allocate on their own, and are not what this trap is for
  for (let i = 0; i < 2; i++) (clock.tick(50), o.draw((t += 0.05)))
  // (the frame's list holds what the loops before arriveItems pushed, FILL entries here, and keeps its store: an array
  // cut far below its store gives the rest back, and the next push makes a new one, which is the list's own growth,
  // walkBegin's (Q18), not the scenes')
  const FILL = 40, G = o.arriveG, items = Array.from({ length: FILL }, () => ({}))
  const frame = () => {
    for (let i = 0; i < people.length; i++) {
      const a = people[i], r = a.arrive
      if (!r) continue
      o.arriveStep(a, 0.05)
      // (kept playing: started over just before its end)
      if (r.u > r.dur - 0.06) r.u = 0.01
    }
    G.t = t += 0.05
    items.length = FILL
    o.arriveItems(G, items)
    for (let i = FILL; i < items.length; i++) items[i].f()
  }
  for (let i = 0; i < 3000; i++) frame()
  const s = new Session()
  s.connect()
  await s.post('HeapProfiler.enable')
  await s.post('HeapProfiler.startSampling', { samplingInterval: 1, includeObjectsCollectedByMajorGC: true,
    includeObjectsCollectedByMinorGC: true })
  for (let i = 0; i < 600; i++) frame()
  const { profile } = await s.post('HeapProfiler.stopSampling')
  s.disconnect()
  const OWN = /\/web\/office-(draw-)?arrive\.js$/
  const where = new Map()
  const walk = (n, parent) => {
    const f = n.callFrame, own = OWN.test(f.url), mine = own || (!f.url && parent && OWN.test(parent.url))
    if (mine)
      where.set(n.id, f.url ? `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`
        : `${f.functionName || '(anon)'} < ${parent.functionName} ${parent.url.split('/').pop()}:${parent.lineNumber + 1}`)
    for (const c of n.children) walk(c, f)
  }
  walk(profile.head, null)
  const sites = new Map()
  for (const { size, nodeId } of profile.samples) {
    const k = where.get(nodeId)
    // (a number the engine boxes, 16 bytes, is no array, object, closure or string)
    if (k && size > 16) sites.set(k, (sites.get(k) || 0) + 1)
    if (k && size > 16 && process.env.ARRIVE_SIZES) sites.set(k + ' #' + size, (sites.get(k + ' #' + size) || 0) + 1)
  }
  out.frames = 600
  out.live = people.filter(a => a.arrive).length
  out.sites = [...sites]
  out.drawn = o.arrivals.length
}

if (opts.kase === 'alloc') await allocJob()
else {
  const doc = docOf(opts.doc)
  const afterLoad = () => doc && use(doc)
  const log = opts.kase === 'oplog' ? (opts.log = []) : null
  const tap = opts.kase === 'visible' ? (opts.tap = polyTap(boxTap(!!opts.who))) : null
  let office = null
  const each = (i, o) => {
    office = o
    if (!i && opts.page) placeOf(o, PAGE)
    if (i === AT) CASES[opts.kase](o)
    if (i === STEPS - 1 && later) later(o)
  }
  const at = opts.at || '2026-07-20T12:00:00'
  recordScene({ at, agents: opts.agents || 0, seed: 1, sleigh: false }, { afterLoad, each, steps: STEPS, log, tap })
  if (log) {
    out.calls = {}
    let k = null
    for (const l of log) {
      if (l.startsWith('<<')) (k = l.slice(2)), (out.calls[k] = 0)
      else if (l === '>>') k = null
      else if (k) out.calls[k]++
    }
  }
  if (tap) {
    const o = office, { LW, LH } = S(), k = o.k, cvW = Math.ceil(LW * k), cvH = Math.ceil(LH * k)
    const v = o.cullView ? [o.cullView[0] + 32, o.cullView[1] + 32, o.cullView[2] - 32, o.cullView[3] - 32]
      : [0, 0, LW, LH]
    out.view = v
    out.k = k
    out.cam = { ...o.cam }
    const [from, to] = out.span, calls = tap.out
    const mask = new Uint8Array(cvW * cvH)
    let box = [Infinity, Infinity, -Infinity, -Infinity], px = 0
    for (let i = from; i < to; i++) {
      const [s, x0, y0, x1, y1] = calls[i]
      if (Number.isNaN(x0)) continue
      box = [Math.min(box[0], x0), Math.min(box[1], y0), Math.max(box[2], x1), Math.max(box[3], y1)]
      if (!s.startsWith('fillRect(')) continue
      // (only what is fully opaque counts: an rgba colour or a lowered alpha is left out)
      const st = s.slice(s.indexOf(')|') + 2).split('|')
      if (st[0] !== '1' || /^rgba\(/.test(st[7])) continue
      for (let y = Math.max(0, Math.round(y0)); y < Math.min(cvH, Math.round(y1)); y++)
        for (let x = Math.max(0, Math.round(x0)); x < Math.min(cvW, Math.round(x1)); x++)
          if (!mask[y * cvW + x]) (mask[y * cvW + x] = 1), px++
    }
    let left = px
    for (let i = to; i < calls.length; i++) {
      const [, x0, y0, x1, y1] = calls[i]
      if (Number.isNaN(x0) || x1 < box[0] || x0 > box[2] || y1 < box[1] || y0 > box[3]) continue
      const poly = tap.polys[i]
      for (let y = Math.max(0, Math.floor(y0)); y < Math.min(cvH, Math.ceil(y1)); y++)
        for (let x = Math.max(0, Math.floor(x0)); x < Math.min(cvW, Math.ceil(x1)); x++)
          if (mask[y * cvW + x] === 1 && (!poly || inside(poly, x + 0.5, y + 0.5))) (mask[y * cvW + x] = 2), left--
    }
    // the box in frame px
    out.box = box.map(b => b / k)
    out.px = px
    out.uncovered = left
    out.covering = []
    for (let i = to; i < calls.length; i++) {
      const [s, x0, y0, x1, y1] = calls[i]
      if (!Number.isNaN(x0) && !(x1 < box[0] || x0 > box[2] || y1 < box[1] || y0 > box[3]) && out.covering.length < 12)
        out.covering.push([s.slice(0, 60), x0 / k, y0 / k, x1 / k, y1 / k, calls[i][5] || ''])
    }
  }
}
process.stdout.write(JSON.stringify(out))
