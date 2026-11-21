// ShellPaint, the one shell painter (GĐ3 Task 7; web/shell-paint.js, shell-paint-floor.js, shell-paint-bake.js): the
// floor, the paths and the raised floor's faces are baked into the island's image keyed by rev.shell, the zones' tints,
// names and the floor's light drawn over it each frame, the walls a strip at a time, the rims stamped back from the
// image. Here:
//   (a) 600 frames in a row of heavy() and town(): nothing ShellPaint runs (it and what it calls) allocates: the heap's
//       sampling profiler (every allocation, collected or not; inlining off) finds no site under a ShellPaint frame
//       that makes an array, object, closure or string frame after frame (a number the engine boxes aside), the snow
//       building through December's frames; no getImageData. The kept lists (web/draw-list.js): the usage board's
//       blink still shows, and the snow building records a list again only when its depth steps
//   (b) the default's canvas calls per frame are fewer than GĐ2's (tools/README.md), town()'s than with Task 6's
//   (c) the shell moved: the default office (floor, walls, what hangs, what stands on the floor) moved by (+2, +1)
//       draws its walls, rims and items exactly as before, (+16, +24) px over
//   (d) the island's image is baked again only when what it holds changes: the default's document taken as the
//       user's own, no; a wall strip changed, no; a floor cell changed, once; 30 steps of moving an item over the
//       floor, none; the floor's paint (an aisle) moved, once; a work zone's desks taken away (its cells a corridor
//       now), once, and the image differs
//   (e) C22: a low item of the bake (a rock) lies over the floor baked with it; C23: no image yet, the rim draws
//       nothing and does not throw
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { Session } from 'node:inspector/promises'
import v8 from 'node:v8'
import { loadWeb } from './web.mjs'
import {
  loadPage, recordingCanvas, runScene, sceneOptions, startOf, mulberry32, recordScene,
} from './scene-oplog.mjs'
import { calls } from './heavy-calls.mjs'
import { clockShim } from '../tools/cdp.mjs'

// GĐ2's canvas calls of one frame of the default (node, 40 steps; tools/README.md, GĐ3 Task 6: the same with either
// painter): [moment, agents, calls].
const GD2 = [
  ['2026-07-20T12:00:00', 0, 48209],
  ['2026-07-20T12:00:00', 16, 50997],
  ['2026-12-20T12:00:00', 0, 49589],
  ['2026-12-20T12:00:00', 16, 52425],
]
// town()'s calls per frame with Task 6's ShellPaint (the walls and the floor drawn each frame; tools/README.md):
// [moment, agents, calls]. The floor baked, fewer. (The end of GĐ3's gate, 45 000, is the items' to reach: told, not
// held, here.)
const TOWN_TASK6 = [
  ['2026-07-20T12:00:00', 16, 69654],
  ['2026-12-20T12:00:00', 16, 71534],
]
const TOWN_GATE = 45000
const FRAMES = 600
const SHELL = /\/web\/shell-(paint|paint-floor|paint-bake|art)\.js$/

// ---- in a worker: one page per process ----
// A canvas that draws nothing and allocates nothing (every method one shared function); getImageData counted.
function quietCanvas(w, h, seen) {
  const noop = () => {}
  const ctx = {
    fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, lineWidth: 1, font: '', globalCompositeOperation: '',
    imageSmoothingEnabled: true, textAlign: 'start', textBaseline: 'alphabetic', lineCap: 'butt', lineJoin: 'miter',
  }
  for (const k of ['save', 'restore', 'scale', 'rotate', 'translate', 'transform', 'setTransform', 'resetTransform',
    'beginPath', 'closePath', 'moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'arc', 'arcTo', 'ellipse',
    'rect', 'roundRect', 'clip', 'setLineDash', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText',
    'strokeText', 'drawImage', 'putImageData'])
    ctx[k] = noop
  const grad = { addColorStop: noop }
  ctx.createLinearGradient = ctx.createRadialGradient = () => grad
  ctx.getImageData = () => (seen.getImageData++, { width: 1, height: 1, data: new Uint8ClampedArray(4) })
  ctx.measureText = () => ({ width: 6 })
  const cv = { width: w, height: h, clientWidth: 0, clientHeight: 0, style: {}, getContext: () => ctx }
  ctx.canvas = cv
  return cv
}
// The page with doc adopted (built as the user's own, the Christmas event in December), run for 40 steps at `at`.
function page(doc, at, agents, scene = null) {
  const clock = clockShim(globalThis, startOf(at, 40))
  Math.random = mulberry32(1)
  loadPage()
  if (doc) {
    const { LayoutBuild } = loadWeb('layout-build')
    const events = at.slice(5, 7) === '12' ? ['christmas'] : []
    loadWeb('office-scene').adopt(LayoutBuild.build(doc, { events, own: true }).legacy)
  }
  const { LW, LH } = loadWeb('office-scene')
  const Office = loadWeb('office').ClaudeOffice
  const cv = { scene: scene || recordingCanvas(), back: recordingCanvas(), front: recordingCanvas() }
  cv.scene.clientWidth = LW
  const flyNow = loadWeb('event-critters').EventCritters.flyNow
  const o = runScene(Office, cv, clock, { ...sceneOptions({ agents, sleigh: false }, LW, LH), steps: 40, flyNow })
  return { o, clock, LW, LH }
}

async function allocJob(arg) {
  const { which, at } = arg
  // no inlining: a function inlined into another would have its allocations put on its caller's frame (so a site of
  // ShellPaint's own is told from the art's it calls; both are held below)
  v8.setFlagsFromString('--no-turbo-inlining')
  v8.setFlagsFromString('--no-maglev-inlining')
  const fx = which === 'town' ? await import('../tools/fixtures/town-layout.js') : await import('../tools/fixtures/heavy-layout.js')
  const seen = { getImageData: 0 }
  const { o, clock } = page(fx[which](), at, 16, quietCanvas(0, 0, seen))
  const { ShellPaint } = loadWeb('shell-paint')
  const { NODE_DRAW } = loadWeb('office-draw-static')
  const used = { strip: 0, overlay: 0, rim: 0 }
  for (const k of Object.keys(used)) {
    const f = ShellPaint[k]
    ShellPaint[k] = function (a, b, c, d, e) {
      used[k]++
      return f(a, b, c, d, e)
    }
  }
  // warm: the bakes, the plans, the memos made
  let t = 0
  for (let i = 0; i < 20; i++) (clock.tick(50), o.draw((t += 0.05)))
  seen.getImageData = 0
  for (const k of Object.keys(used)) used[k] = 0
  const s = new Session()
  s.connect()
  await s.post('HeapProfiler.enable')
  // ShellPaint's part of each frame, as the frame calls it (the flat pass, then the walk's strips and rims), with the
  // last frame's G; every allocation sampled (1 byte apart), so each sample's size is its object's
  const w = o.walkState,
    { S, draw } = w,
    G = w.G
  // in December the snow builds through the measured frames (within one step of its depth: what the art reads)
  const snowy = at.slice(5, 7) === '12'
  let snow = 0.25
  const shellFrame = () => {
    G.t = t
    o.snowShown = snowy ? snow : 0
    o.shellFlat(G)
    for (let i = 0; i < draw.nodes.length; i++)
      if (S.kind[i] === NODE_DRAW.WALL) o.shellStrip(G, draw.nodes[i].ref, S.band[i * 2], S.band[i * 2 + 1])
      else if (S.kind[i] === NODE_DRAW.RIM) ShellPaint.rim(G, S.run[i])
  }
  // (warm: ShellPaint's own code optimized, as in a page drawing for a while)
  // (long enough for every state of the pieces kept as calls to be recorded once: a window's 44 cloud steps, 20 star
  // and light steps; web/draw-list.js)
  for (let i = 0; i < 1500; i++) (clock.tick(50), (t += 0.05), shellFrame())
  await s.post('HeapProfiler.startSampling', {
    samplingInterval: 1,
    includeObjectsCollectedByMajorGC: true,
    includeObjectsCollectedByMinorGC: true,
  })
  for (let i = 0; i < FRAMES; i++) (clock.tick(50), (t += 0.05), (snow = 0.25 + (0.19 * i) / FRAMES), shellFrame())
  const { profile } = await s.post('HeapProfiler.stopSampling')
  s.disconnect()
  // ShellPaint's own allocations: in its frames, and the built-ins they call straight (a for-of's iterator, a
  // spread); and, apart, what the art it calls allocates (the decor kit's, the look's). A number the engine boxes (a
  // HeapNumber, 16 bytes: a double kept in a variable or a field, or a double read off an array) is no array, object or
  // closure: left out.
  const own = new Map(),
    art = new Map(),
    where = new Map()
  let bytes = 0,
    called = 0,
    boxed = 0
  const nameOf = f => `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`
  const walk = (n, parent, under, path) => {
    const f = n.callFrame,
      mine = SHELL.test(f.url) || (!f.url && parent && SHELL.test(parent.url)),
      here = under || SHELL.test(f.url),
      k = (path ? path + ' > ' : '') + nameOf(f)
    if (here) where.set(n.id, { mine, k })
    for (const c of n.children) walk(c, f, here, here ? k : '')
  }
  walk(profile.head, null, false, '')
  const sizes = new Map()
  for (const { size, nodeId } of profile.samples) {
    const w = where.get(nodeId)
    if (!w) continue
    called += size
    if (size <= 16) boxed += size
    else {
      bytes += size
      own.set(w.k, (own.get(w.k) || 0) + 1)
      art.set(w.k, (art.get(w.k) || 0) + size)
      sizes.set(w.k, (sizes.get(w.k) || '') + (sizes.has(w.k) && sizes.get(w.k).length > 60 ? '' : size + ' '))
    }
  }
  const top = m => [...m].sort((a, b) => b[1] - a[1]).slice(0, arg.top || 12)
  // (own: each site's count of objects, ShellPaint's and the art's it calls; art: its bytes; called: every byte,
  // the engine's boxed numbers too)
  if (arg.sizes) for (const [k] of top(own)) console.error(k.split(' > ').slice(-3).join(' > '), '|', sizes.get(k))
  return { bytes, sites: top(own), called, art: top(art), boxed, used, getImageData: seen.getImageData }
}

// The walk's units (each node's calls, 'n:<id>'), each call's points in device px (its transform folded in), with the
// office at its place or moved by (+2, +1).
function unitsJob({ moved }) {
  const { LayoutDefault } = loadWeb('layout-default')
  const units = new Map()
  let cur = null
  const tap = { put: (s, m) => cur && cur.push(device(s, m)), wipe: () => units.clear() }
  recordScene({ at: '2026-07-20T12:00:00', agents: 0, seed: 1, sleigh: false }, {
    steps: 40,
    tap,
    afterLoad() {
      const { LayoutBuild } = loadWeb('layout-build')
      const doc = moved ? moveOffice(LayoutDefault.make(), 2, 1) : LayoutDefault.make()
      loadWeb('office-scene').adopt(LayoutBuild.build(doc, { own: true }).legacy)
      const { BuildOrder } = loadWeb('build-order')
      const walk = BuildOrder.walk
      BuildOrder.walk = (draw, actors, n, drawNode, drawActor) =>
        walk(draw, actors, n, (nd, i) => {
          units.set(nd.id, (cur = []))
          drawNode(nd, i)
          cur = null
        }, a => drawActor(a))
    },
  })
  return [...units]
}
// The office of the default and what stands by it (its stairs, the restroom block and its kennels' lamps) moved by
// (dx, dy): its floors, walls, the items on its edges and every item anchored in the box [-1, 31) × [-1, 17).
export function moveOffice(doc, dx, dy) {
  const d = structuredClone(doc)
  const edge = e => {
    const [x, y, s] = e.split(',')
    return `${+x + dx},${+y + dy},${s}`
  }
  for (const f of d.floors) (f.x += dx), (f.y += dy)
  for (const w of d.walls) w.e = edge(w.e)
  for (const it of d.items) {
    if (it.at) it.at = edge(it.at)
    else if (it.x !== undefined && it.x >= -1 && it.x < 31 && it.y >= -1 && it.y < 17) (it.x += dx), (it.y += dy)
  }
  return d
}
// A call with its points in device px (m folded in) and any canvas as 'cv': moveTo(x,y) -> moveTo(D:x',y').
const POINTS = { moveTo: [0], lineTo: [0], rect: [0], fillRect: [0], strokeRect: [0], clearRect: [0], arc: [0],
  ellipse: [0], arcTo: [0, 2], bezierCurveTo: [0, 2, 4], quadraticCurveTo: [0, 2], fillText: [1], strokeText: [1] }
const SKIP = new Set(['translate', 'setTransform', 'transform', 'scale', 'rotate', 'resetTransform'])
function device(s, m) {
  const op = s.slice(0, s.indexOf('('))
  if (SKIP.has(op)) return null
  const close = s.indexOf(')|') >= 0 ? s.indexOf(')|') : s.lastIndexOf(')'),
    args = s.slice(op.length + 1, close).replace(/cv\([^)]*\)/g, 'cv').split(','),
    rest = s.slice(close).replace(/cv\([^)]*\)/g, 'cv')
  const at = (i, dxdy = null) => {
    const x = +args[i], y = +args[i + 1]
    args[i] = 'D:' + (Math.round((m[0] * x + m[2] * y + m[4]) * 100) / 100)
    args[i + 1] = String(Math.round((m[1] * x + m[3] * y + m[5]) * 100) / 100)
  }
  if (op === 'drawImage') {
    if (args.length === 9) {
      args[1] = 'S:' + args[1]
      at(5)
    } else at(1)
  } else for (const i of POINTS[op] || []) at(i)
  return `${op}(${args})${rest}|m${[m[0], m[1], m[2], m[3]].map(v => Math.round(v * 100) / 100)}`
}
// The same call DX, DY device px over (its device points, and a drawImage's source in the bake).
const over = (c, DX, DY) =>
  c.replace(/D:(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `D:${Math.round((+x + DX) * 100) / 100},${Math.round((+y + DY) * 100) / 100}`)
    .replace(/S:(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `S:${Math.round((+x + DX) * 100) / 100},${Math.round((+y + DY) * 100) / 100}`)

// How often the island's image is baked: the default drawn, then a wall strip changed, a floor cell changed, an item
// moved over the floor 30 steps; and C22's rock on the floor.
function bakesJob() {
  const { o, clock } = page(null, '2026-07-20T12:00:00', 0)
  const { LayoutDefault } = loadWeb('layout-default')
  const { SceneLayout } = loadWeb('scene-layout')
  const S = loadWeb('office-scene')
  const { ShellPaint } = loadWeb('shell-paint')
  const n = { bake: 0 }
  const bake = ShellPaint.bake
  ShellPaint.bake = (...a) => (n.bake++, bake(...a))
  let t = 0
  const frame = () => (clock.tick(50), o.draw((t += 0.05)))
  const use = doc => S.adopt(SceneLayout.use(doc, true).legacy)
  const doc = structuredClone(LayoutDefault.make())
  use(doc)
  frame()
  const out = { first: n.bake }
  n.bake = 0
  // a wall strip: the glass between the left zones a cell shorter
  const wall = structuredClone(doc)
  wall.walls.find(w => w.e === '8,0,w').n = 2
  use(wall)
  frame()
  frame()
  out.wall = n.bake
  n.bake = 0
  const floor = structuredClone(wall)
  floor.floors[0] = { ...floor.floors[0], st: 'carpet-grey', c: 1 }
  use(floor)
  frame()
  frame()
  out.floor = n.bake
  n.bake = 0
  const step = structuredClone(floor),
    pot = step.items.find(it => it.d === 'pot')
  for (let i = 0; i < 30; i++) {
    pot.x = 1 + (i % 2)
    use(structuredClone(step))
    frame()
  }
  out.drag = n.bake
  n.bake = 0
  // the floor's paint is baked with it: an aisle moved, baked once
  const aisle = structuredClone(step)
  aisle.items.find(it => it.d === 'floor.aisle').x += 1
  use(aisle)
  frame()
  frame()
  out.paint = n.bake
  n.bake = 0
  // re-zoning: the first work zone's desks taken away, its cells a corridor now: baked once, and the image differs
  const before = o.islandCache.img.rec.digest(),
    rezoned = structuredClone(aisle)
  rezoned.items = rezoned.items.filter(it => !(/^desk/.test(it.d) && it.x < 8 && it.y < 6))
  use(rezoned)
  frame()
  frame()
  out.rezone = n.bake
  out.rezoneDiffers = o.islandCache.img.rec.digest() !== before
  n.bake = 0
  // GĐ3 Task 8: the stairs are movable, and lie in the bake: a flight moved a cell along the office, baked once
  const stairs = structuredClone(rezoned)
  stairs.items.find(it => it.id === 'stairs.east').y += 1
  use(stairs)
  frame()
  frame()
  out.stairs = n.bake
  // C23: no image yet
  const G = { ...o.walkState.G, bake: null }
  let threw = null
  try {
    ShellPaint.rim(G, [[0, 13, 1, 14]])
  } catch (e) {
    threw = String(e)
  }
  out.rimWithout = threw
  return out
}
function rockJob() {
  const log = []
  const { LayoutDefault } = loadWeb('layout-default')
  const doc = structuredClone(LayoutDefault.make())
  doc.items.push({ id: 'rock.floor', d: 'rock', x: 14, y: 6 })
  recordScene({ at: '2026-07-20T12:00:00', agents: 0, seed: 1, sleigh: false }, {
    steps: 2,
    afterLoad() {
      const { LayoutBuild } = loadWeb('layout-build')
      loadWeb('office-scene').adopt(LayoutBuild.build(doc, { own: true }).legacy)
      // the island's image keeps its calls: its canvases record into `log` with who made them
      globalThis.document.createElement = () => recordingCanvas(log)
    },
  })
  const floor = log.map((l, i) => (/ bake \(shell-paint-bake/.test(l) ? i : -1)).filter(i => i >= 0),
    rock = log.map((l, i) => (/drawRock|drawLow/.test(l) ? i : -1)).filter(i => i >= 0)
  return { floor: [floor[0] ?? -1, floor.at(-1) ?? -1], rock: [rock[0] ?? -1, rock.at(-1) ?? -1] }
}

// The usage board at a share: its strips' calls at t = 0 and t = 0.25 (the last lit segment blinks at 4 Hz from 90 %).
function boardJob({ pct }) {
  const { o } = page(null, '2026-07-20T12:00:00', 0)
  const { DrawList } = loadWeb('draw-list'),
    { NODE_DRAW } = loadWeb('office-draw-static')
  o.usagePlan = true
  o.usage = [{ kind: 'five_hour', pct, resets: new Date(Date.now() + 3600e3).toISOString() }]
  const w = o.walkState,
    { S, draw } = w,
    G = w.G,
    real = G.ctx,
    rec = DrawList.recorder()
  const at = t => {
    const list = []
    G.t = t
    G.ctx = rec.start(list, real)
    for (let i = 0; i < draw.nodes.length; i++)
      if (S.kind[i] === NODE_DRAW.WALL) o.shellStrip(G, draw.nodes[i].ref, S.band[i * 2], S.band[i * 2 + 1])
    G.ctx = real
    return list.map(c => JSON.stringify(c))
  }
  // (the calls of t = 0.25 not at t = 0: the EXIT sign blinks at 4 Hz too, at any share)
  const a = at(0),
    b = at(0.25),
    a2 = at(0),
    only = (x, y) => x.filter((c, i) => c !== y[i]).length
  return { differ: only(b, a), back: only(a2, a) }
}
// The snow building across one step of its depth, the time standing: each kept list recorded once more at most.
function snowJob() {
  const { o } = page(null, '2026-12-20T21:00:00', 0)
  const { ShellPaint } = loadWeb('shell-paint'),
    { NODE_DRAW } = loadWeb('office-draw-static')
  const w = o.walkState,
    { S, draw } = w,
    G = w.G
  const frame = snow => {
    o.snowShown = snow
    for (let i = 0; i < draw.nodes.length; i++)
      if (S.kind[i] === NODE_DRAW.WALL) o.shellStrip(G, draw.nodes[i].ref, S.band[i * 2], S.band[i * 2 + 1])
  }
  const n0 = ShellPaint.STATS.records
  frame(0.3)
  const lists = ShellPaint.STATS.records - n0
  frame(0.3)
  const again = ShellPaint.STATS.records - n0 - lists
  const n1 = ShellPaint.STATS.records
  for (let s = 0.3; s <= 0.6; s += 0.001) frame(s)
  return { lists, again, ramp: ShellPaint.STATS.records - n1 }
}

if (!isMainThread && workerData?.shellJob) {
  const { kind, arg } = workerData.shellJob
  const jobs = { alloc: allocJob, units: unitsJob, bakes: bakesJob, rock: rockJob, board: boardJob, snow: snowJob }
  Promise.resolve(jobs[kind](arg)).then(r => parentPort.postMessage(r), e => { throw e })
}

const inWorker = (kind, arg = null) =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { shellJob: { kind, arg } } })
    let done = false
    w.once('message', r => ((done = true), resolve(r)))
    w.once('error', e => ((done = true), reject(e)))
    w.once('exit', c => done || reject(new Error(`${kind} exited (${c}) with no result`)))
  })

if (isMainThread) {
  test('(a) 600 frames of heavy() and town(): ShellPaint allocates nothing and reads no pixels', async t => {
    for (const [which, at] of [['heavy', '2026-12-20T21:00:00'], ['town', '2026-12-20T12:00:00'], ['town', '2026-07-20T21:00:00']]) {
      const r = await inWorker('alloc', { which, at })
      assert.ok(r.used.strip > 0 && r.used.overlay > 0 && r.used.rim > 0, `${which}: ShellPaint drew (${JSON.stringify(r.used)})`)
      assert.equal(r.getImageData, 0, `${which}: no getImageData`)
      // A site that allocates per frame makes FRAMES objects at the least; what the engine makes as it settles its
      // code (a feedback vector, a code object, when a function tiers up) comes a few times in all, whichever frame
      // it lands on. So: no site under ShellPaint (its own code and the art it calls: the decor kit, BuildArt, the
      // look's lights and dressing) with an object for every fourth frame or more.
      const often = r.sites.filter(([, n]) => n >= FRAMES / 4)
      assert.deepEqual(often, [], `${which} ${at}: ShellPaint allocates per frame (${r.bytes} bytes in all)`)
      t.diagnostic(`${which} ${at}: ${(r.called / FRAMES / 1024).toFixed(2)} KB a frame in all, ` +
        `${(r.bytes / FRAMES / 1024).toFixed(2)} KB of it arrays, objects, closures or strings (the rest numbers the ` +
        `engine boxes)`)
    }
  })

  test('(b) the default draws fewer canvas calls per frame than GĐ2; town() fewer than with Task 6', async t => {
    const { LayoutDefault } = loadWeb('layout-default')
    const { town } = await import('../tools/fixtures/town-layout.js')
    for (const [at, agents, was] of GD2) {
      const now = await calls(LayoutDefault.make(), at, agents)
      assert.ok(now < was, `default ${at} ${agents} agents: ${now} calls, GĐ2 ${was}`)
    }
    for (const [at, agents, was] of TOWN_TASK6) {
      const now = await calls(town(), at, agents)
      assert.ok(now < was, `town ${at}: ${now} calls, Task 6 ${was}`)
      t.diagnostic(`town ${at} ${agents} agents: ${now} calls (Task 6 ${was}, the gate ${TOWN_GATE})`)
    }
  })

  test('(c) the office moved by (+2, +1) draws its walls, rims and items (+16, +24) px over, call for call', async () => {
    const [a, b] = await Promise.all([inWorker('units', { moved: false }), inWorker('units', { moved: true })])
    const was = new Map(a), now = new Map(b)
    // a wall, door or rim node's id names its edge: moved with it
    const movedId = id => id.replace(/^(wall|door|rim):(-?\d+),(-?\d+)/, (_, k, x, y) => `${k}:${+x + 2},${+y + 1}`)
    // the office's own: its walls, doors and rims, what hangs on them and what is anchored on its floor
    const { LayoutDefault } = loadWeb('layout-default')
    const inside = new Set(
      LayoutDefault.make().items.filter(it => it.at || (it.x >= 0 && it.x < 27 && it.y >= 0 && it.y < 14)).map(it => it.id),
    )
    const office = id => /^(wall|door|rim):/.test(id) || inside.has(id.split('#')[0])
    // a strip's clip is its band of screen columns, the outermost open to the side: not a point of the shell's
    const clip = c => c && !/^rect\(.*\|m1,0,0,1$/.test(c)
    let compared = 0
    const bad = []
    for (const [id, calls] of was) {
      if (!office(id) || !calls.length) continue
      const got = now.get(movedId(id))
      if (!got) continue
      compared++
      const want = calls.filter(clip).map(c => over(c, 32, 48)),
        have = got.filter(clip)
      if (JSON.stringify(want) !== JSON.stringify(have)) {
        const k = want.findIndex((c, i) => c !== have[i])
        bad.push(`${id}: call ${k}: ${want[k]} / ${have[k]}`)
      }
    }
    assert.ok(compared > 60, `${compared} nodes compared`)
    assert.ok([...was.keys()].some(id => id.startsWith('rim:')), 'rims compared')
    assert.deepEqual(bad, [])
  })

  test('(d) the island is baked again only when its floors change; (e) C23: no image, the rim draws nothing', async () => {
    const r = await inWorker('bakes')
    assert.equal(r.first, 0, "the default's document taken as the user's own: the same image")
    assert.equal(r.wall, 0, 'a wall strip changed: not baked again')
    assert.equal(r.floor, 1, 'a floor cell changed: baked once')
    assert.equal(r.drag, 0, '30 steps of an item moved over the floor: not baked again')
    assert.equal(r.paint, 1, 'an aisle (the floor\'s paint) moved: baked once')
    assert.equal(r.rezone, 1, "a work zone's desks taken away: baked once")
    assert.ok(r.rezoneDiffers, 'and its cells are drawn otherwise (a corridor now)')
    assert.equal(r.stairs, 1, 'a flight of stairs moved: baked once')
    assert.equal(r.rimWithout, null)
  })

  test('the usage board kept as its calls still blinks its last segment at 90–99 %, and only there', async () => {
    const hi = await inWorker('board', { pct: 95 }),
      mid = await inWorker('board', { pct: 50 })
    assert.equal(hi.back, 0, 'at 95 %: t = 0 again draws as at first')
    assert.ok(hi.differ > mid.differ, `at 95 % ${hi.differ} calls change by t = 0.25, at 50 % ${mid.differ} (the EXIT sign's)`)
  })

  test('the snow building across a step of its depth records each kept list once more at most', async () => {
    const r = await inWorker('snow')
    assert.ok(r.lists > 0, `${r.lists} lists`)
    assert.equal(r.again, 0, 'the same frame again: none')
    assert.ok(r.ramp <= r.lists, `${r.ramp} recorded over 300 steps of the snow, ${r.lists} lists`)
  })

  test('(e) C22: a low item of the bake lies over the floor baked with it', async () => {
    const r = await inWorker('rock')
    assert.ok(r.floor[0] >= 0 && r.rock[0] >= 0, JSON.stringify(r))
    assert.ok(r.rock[0] > r.floor[1], `the rock (${r.rock}) after the floor (${r.floor})`)
  })
}
