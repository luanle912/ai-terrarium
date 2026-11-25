// The frame culled to the view (web/draw-cull.js) against the same frame drawn whole, in node (tests/scene-oplog.mjs
// recordScene, one page per worker), for tests/draw-cull.test.mjs:
//   cullFrame({ doc, at, agents, cam, off, stage, who, steps }) -> { k, view, frame: { LW, LH }, nodes, culled,
//     wrong, calls: [[text, x0, y0, x1, y1, who?]] }: one frame with the camera at cam ({ z, tx, ty }; none: the
//     frame's home), on a stage laid out as the page lays it (PAGE), every canvas call with the box it paints in device
//     px (a path's points under its transform, cut by the clip; no box: NaN), who the functions that made it; off:
//     DrawCull.off, the frame drawn whole; view the view it was culled to (frame px, null: none); nodes the draw
//     graph's nodes, culled how many the view left out, wrong how many of those meet it
//   allocFrames({ doc, at, agents, cam, frames, stage }) -> { frames, culled, nodes, sites }: the culling's part of
//     that many frames (the view, the island's blit on a canvas that draws nothing, the floor's cells, each node's
//     box, each person and dog) under the heap's sampling profiler; culled the nodes left out a frame; sites: what
//     web/draw-cull.js, the walk's culling (walkSees, viewCells) and the island's blit (blitView) allocated, [site,
//     objects]
//   diff(whole, culled, view, k) the calls of a frame drawn whole that the culled one lacks, matched in order: {
//     missing (the left-out calls whose box meets the view, not widened), extra (calls of the culled frame not in the
//     whole one), left (how many were left out) }
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { Session } from 'node:inspector/promises'
import v8 from 'node:v8'
import { loadWeb } from './web.mjs'
import { loadPage, mulberry32, recordScene, recordingCanvas, runScene, sceneOptions, startOf } from './scene-oplog.mjs'
import { clockShim } from '../tools/cdp.mjs'
import { PAD } from '../web/draw-cull.js'

// The page's stage at 1512 × 982 CSS px (tools/perf-frame.mjs) with the large island: its size, the island wrapper's
// left, top and width (fitted to the stage's height, CameraLogic.fitStyle), as Chrome lays them out.
export const PAGE = Object.freeze({ w: 1474, h: 889, left: 148, top: 0, cw: 1178 })

const inWorker = (kind, opts) =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { [kind]: opts } })
    w.once('message', resolve)
    w.once('error', reject)
  })
export const cullFrame = opts => inWorker('cullFrame', opts)
export const allocFrames = opts => inWorker('allocFrames', opts)
export const drawAlloc = opts => inWorker('drawAlloc', opts)
export const nodeBoxes = opts => inWorker('nodeBoxes', opts)

export function diff(whole, culled, view, k) {
  const v = [(view[0] + PAD) * k, (view[1] + PAD) * k, (view[2] - PAD) * k, (view[3] - PAD) * k],
    meets = w => !Number.isNaN(w[1]) && w[1] <= v[2] && w[3] >= v[0] && w[2] <= v[3] && w[4] >= v[1],
    missing = [],
    extra = []
  let i = 0,
    left = 0
  const skip = j => {
    for (; i < j; i++) (left++, meets(whole[i]) && missing.push(whole[i]))
  }
  for (const c of culled) {
    let j = i
    while (j < whole.length && whole[j][0] !== c[0]) j++
    if (j === whole.length) {
      extra.push(c[0])
      continue
    }
    skip(j)
    i = j + 1
  }
  skip(whole.length)
  return { missing, extra, left }
}

// ---- the boxes of the calls ----
const PAINTS = new Set(['fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText',
  'drawImage', 'putImageData'])
const num = t => (t === undefined || t === '' ? NaN : Number(t))
export function boxTap(who = false) {
  const out = [],
    stack = []
  let m = [1, 0, 0, 1, 0, 0],
    path = null,
    clip = null
  const pt = (x, y, b) => {
    const X = m[0] * x + m[2] * y + m[4],
      Y = m[1] * x + m[3] * y + m[5]
    b[0] = Math.min(b[0], X)
    b[1] = Math.min(b[1], Y)
    b[2] = Math.max(b[2], X)
    b[3] = Math.max(b[3], Y)
  }
  const fresh = () => [Infinity, Infinity, -Infinity, -Infinity]
  const rect = (b, x, y, w, h) => (pt(x, y, b), pt(x + w, y, b), pt(x, y + h, b), pt(x + w, y + h, b))
  const cut = (b, c) =>
    c ? [Math.max(b[0], c[0]), Math.max(b[1], c[1]), Math.min(b[2], c[2]), Math.min(b[3], c[3])] : b
  return {
    out,
    wipe() {
      out.length = 0
    },
    put(s, tm) {
      m = tm
      const name = s.slice(0, s.indexOf('(')),
        end = s.indexOf(')|') >= 0 ? s.indexOf(')|') : s.lastIndexOf(')'),
        inner = s.slice(s.indexOf('(') + 1, end),
        a = inner.split(',')
      const P = () => path || (path = fresh())
      if (name === 'save') stack.push(clip)
      else if (name === 'restore') clip = stack.length ? stack.pop() : null
      else if (name === 'beginPath') path = fresh()
      else if (name === 'moveTo' || name === 'lineTo') pt(num(a[0]), num(a[1]), P())
      else if (name === 'bezierCurveTo' || name === 'quadraticCurveTo' || name === 'arcTo')
        for (let j = 0; j + 1 < a.length; j += 2) pt(num(a[j]), num(a[j + 1]), P())
      else if (name === 'arc' || name === 'ellipse') {
        const r = name === 'arc' ? num(a[2]) : Math.max(num(a[2]), num(a[3]))
        rect(P(), num(a[0]) - r, num(a[1]) - r, 2 * r, 2 * r)
      } else if (name === 'rect' || name === 'roundRect') rect(P(), num(a[0]), num(a[1]), num(a[2]), num(a[3]))
      else if (name === 'clip') clip = cut(P().slice(), clip)
      let b = null
      if (PAINTS.has(name)) {
        b = fresh()
        if (name === 'fill' || name === 'stroke') {
          // (a stroke's width: 4 device px past its path, more than any the scene draws with)
          if (path) b = name === 'stroke' ? [path[0] - 4, path[1] - 4, path[2] + 4, path[3] + 4] : path.slice()
        } else if (name === 'fillRect' || name === 'strokeRect' || name === 'clearRect')
          rect(b, num(a[0]), num(a[1]), num(a[2]), num(a[3]))
        else if (name === 'fillText' || name === 'strokeText') {
          // (its text's width unknown here: wider than any)
          const n = a.length,
            w = 6 * (inner.length + 4)
          rect(b, num(a[n - 2]) - w, num(a[n - 1]) - 24, 2 * w, 36)
        } else if (name === 'drawImage') {
          const im = /^(?:cv|id)\((\d+)x(\d+)/.exec(a[0]),
            n = a.slice(1).map(num),
            iw = im ? +im[1] : 1e5,
            ih = im ? +im[2] : 1e5
          if (n.length === 2) rect(b, n[0], n[1], iw, ih)
          else if (n.length === 4) rect(b, n[0], n[1], n[2], n[3])
          else rect(b, n[4], n[5], n[6], n[7])
        } else rect(b, -1e6, -1e6, 2e6, 2e6)
        b = cut(b, clip)
      }
      const row = b ? [s, b[0], b[1], b[2], b[3]] : [s, NaN, NaN, NaN, NaN]
      if (who && b) row.push(new Error().stack.split('\n').slice(4, 12).map(l => l.trim().slice(3, 60)).join(' < '))
      out.push(row)
    },
  }
}

// ---- in a worker ----
// The stage and the island wrapper as the page lays them out (stage.pad: the builder's panel's padding), and the camera put where the test says as the frame
// goes home (its first draw), its zoom the render's too.
export function placeOf(o, stage, cam) {
  if (stage) {
    const { LW, LH } = loadWeb('office-scene')
    o.stageEl = { clientWidth: stage.w, clientHeight: stage.h }
    // (the builder's panel: the stage's padding on the right, camBox's stagePad)
    if (stage.pad) o.stagePad = stage.pad
    o.wrapEl = {
      offsetLeft: stage.left,
      offsetTop: stage.top,
      offsetWidth: stage.cw,
      offsetHeight: Math.round((stage.cw * LH) / LW),
      style: { setProperty() {} },
    }
  }
  if (cam)
    o.camHome = function () {
      clearTimeout(this.kTimer)
      this.kZoom = cam.z
      this.cam = { ...cam }
    }
}
const adoptOf = (doc, at) => () => {
  if (!doc) return
  const { LayoutBuild } = loadWeb('layout-build')
  const events = at.slice(5, 7) === '12' ? ['christmas'] : []
  loadWeb('office-scene').adopt(LayoutBuild.build(doc, { events, own: true }).legacy)
}
// how many nodes the view leaves out, and how many of those meet it
function nodesOf(o) {
  const { DrawCull } = loadWeb('draw-cull'),
    w = o.walkState,
    n = w.draw.nodes.length,
    v = o.cullView,
    b = w.S.box
  let culled = 0,
    wrong = 0
  if (v)
    for (let i = 0; i < n; i++)
      if (!DrawCull.sees(v, b, i)) {
        culled++
        if (b[i * 4] <= v[2] && b[i * 4 + 2] >= v[0] && b[i * 4 + 1] <= v[3] && b[i * 4 + 3] >= v[1]) wrong++
      }
  return { nodes: n, culled, wrong }
}
function frameJob({ doc, at, agents, cam, off, steps = 40, stage, who }) {
  const tap = boxTap(who),
    adopt = adoptOf(doc, at)
  let office = null
  const afterLoad = () => {
    loadWeb('draw-cull').DrawCull.off = !!off
    adopt()
  }
  const each = (i, o) => {
    office = o
    if (!i) placeOf(o, stage, cam)
  }
  recordScene({ at, agents, seed: 1, sleigh: false }, { afterLoad, each, steps, tap })
  const { LW, LH } = loadWeb('office-scene')
  return {
    k: office.k,
    view: office.cullView ? [...office.cullView] : null,
    frame: { LW, LH },
    ...nodesOf(office),
    calls: tap.out,
  }
}

// A canvas that draws nothing and allocates nothing.
export function quietCanvas() {
  const noop = () => {}
  const ctx = { globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '' }
  for (const k of ['save', 'restore', 'scale', 'rotate', 'translate', 'transform', 'setTransform', 'resetTransform',
    'beginPath', 'closePath', 'moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'arc', 'arcTo', 'ellipse',
    'rect', 'roundRect', 'clip', 'setLineDash', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText',
    'strokeText', 'drawImage', 'putImageData'])
    ctx[k] = noop
  const grad = { addColorStop: noop }
  ctx.createLinearGradient = ctx.createRadialGradient = () => grad
  ctx.getImageData = () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) })
  ctx.measureText = () => ({ width: 6 })
  const cv = { width: 0, height: 0, clientWidth: 0, clientHeight: 0, style: {}, getContext: () => ctx }
  ctx.canvas = cv
  return cv
}
const OWN = /\/web\/draw-cull\.js$/,
  CALLERS = new Set(['walkSees', 'viewCells', 'blitView'])
async function allocJob({ doc, at, agents, cam, frames, stage }) {
  // no inlining: an allocation is put on the frame that makes it
  v8.setFlagsFromString('--no-turbo-inlining')
  v8.setFlagsFromString('--no-maglev-inlining')
  const clock = clockShim(globalThis, startOf(at, 40))
  Math.random = mulberry32(1)
  loadPage()
  adoptOf(doc, at)()
  const { LW, LH } = loadWeb('office-scene')
  const Office = loadWeb('office').ClaudeOffice
  const cv = { scene: quietCanvas(), back: recordingCanvas(), front: recordingCanvas() }
  cv.scene.clientWidth = LW
  const flyNow = loadWeb('event-critters').EventCritters.flyNow
  const each = (i, o) => i || placeOf(o, stage, cam)
  const o = runScene(Office, cv, clock, { ...sceneOptions({ agents, sleigh: false }, LW, LH), steps: 40, each, flyNow })
  o.drawSky = () => {}
  let t = 1
  for (let i = 0; i < 20; i++) (clock.tick(50), o.draw((t += 0.05)))
  // the culling's part of a frame, as the frame runs it (web/office-draw.js, office-draw-walk.js): the view, the
  // island's blit, the floor's cells, each node's box, each person and dog
  const { DrawCull } = loadWeb('draw-cull'),
    w = o.walkState,
    ctx = cv.scene.getContext('2d'),
    img = o.islandCache.img,
    n = w.draw.nodes.length
  let culled = 0
  const cull = () => {
    const v = (o.cullView = DrawCull.view(o, LW, o.cullBuf))
    w.v = v
    if (!v) return
    o.blitView(ctx, img, v, o.k)
    o.viewCells()
    for (let i = 0; i < n; i++) if (!DrawCull.sees(v, w.S.box, i)) culled++
    for (let i = 0; i < w.S.loose.length; i++) DrawCull.sees(v, w.S.loose[i].b, 0)
    for (const a of o.agents) o.walkSees(a.x, a.y, 72)
    for (const d of o.dogs) o.walkSees(d.x, d.y, 72)
  }
  for (let i = 0; i < 2000; i++) cull()
  culled = 0
  const s = new Session()
  s.connect()
  await s.post('HeapProfiler.enable')
  await s.post('HeapProfiler.startSampling', {
    samplingInterval: 1,
    includeObjectsCollectedByMajorGC: true,
    includeObjectsCollectedByMinorGC: true,
  })
  for (let i = 0; i < frames; i++) cull()
  const { profile } = await s.post('HeapProfiler.stopSampling')
  s.disconnect()
  const where = new Map()
  const walk = (n, k, under) => {
    const f = n.callFrame,
      here = under || OWN.test(f.url) || CALLERS.has(f.functionName),
      key = here ? (k ? k + ' > ' : '') + `${f.functionName || '(anon)'}:${f.lineNumber + 1}` : ''
    if (here) where.set(n.id, key)
    for (const c of n.children) walk(c, key, here)
  }
  walk(profile.head, '', false)
  const sites = new Map()
  for (const { size, nodeId } of profile.samples) {
    const k = where.get(nodeId)
    // (a number the engine boxes, 16 bytes, is no array, object, closure or string)
    if (k && size > 16) sites.set(k, (sites.get(k) || 0) + 1)
  }
  return { frames, culled: culled / frames, nodes: n, sites: [...sites] }
}

// GĐ4b Task 11 (D11): whole frames (o.draw, every painter) with the camera at cam, so the view is not null and every
// branch that reads it runs (the walk's culled nodes and actors, ShellPaint's strips cut to the view, the island's
// blit, the large island's images copied by columns), under the heap's sampling profiler: the sites under those
// modules (web/draw-cull.js, office-draw-walk.js, shell-paint*.js, draw-sprite.js) and how many objects each made
const CULLED = /\/web\/(draw-cull|office-draw-walk|shell-paint|shell-paint-floor|shell-paint-bake|draw-sprite)\.js$/
// (files: a pattern of the modules whose allocations are counted, the culling's by default; GĐ5 Task 12 counts the
// mirror's)
// (step: each frame is the page's whole frame, o.frame: the people, the dogs and the critters moved, then drawn, and
// every 250 ms the simulation's tick, GĐ5 Task 14; warm: how many frames before the sampled ones; every: the
// profiler's sampling interval in bytes, 1 every object, more a sample of them, so that many frames take less time;
// chunk: how many frames each profile runs over (120: the most one string holds); byChunk then each site's objects in
// each profile, in order: one frame after frame makes as many in every one, the engine (its code thrown away as a
// profile starts and compiled again, a person in a new shape) a few in some, so a profile a frame counts the engine
// at every frame; mix: before the warm frames, one
// person asleep at their desk, one idle off to a spot, one with a sub-agent by them, all three kept so, and 5 frames
// before the sampled ones and every 60 after someone leaves; then mixIn how many profiles ended with each: GĐ5 Task
// 14 fix round 1)
async function drawAllocJob({ doc, at, agents, cam, frames, stage, sprites, files, step, warm = 1500, every = 1,
  chunk = 120, mix = false }) {
  const MINE = files ? new RegExp(files) : CULLED
  v8.setFlagsFromString('--no-turbo-inlining')
  v8.setFlagsFromString('--no-maglev-inlining')
  const clock = clockShim(globalThis, startOf(at, 40))
  Math.random = mulberry32(1)
  loadPage()
  adoptOf(doc, at)()
  // (sprites: the large island's still pieces drawn from images of them, as the page does for a Built of size l; the
  // scene here adopts the legacy view, which has no size)
  if (sprites) loadWeb('draw-sprite').DrawSprite.state.force = true
  const { LW } = loadWeb('office-scene')
  const Office = loadWeb('office').ClaudeOffice
  const cv = { scene: quietCanvas(), back: recordingCanvas(), front: recordingCanvas() }
  cv.scene.clientWidth = LW
  const flyNow = loadWeb('event-critters').EventCritters.flyNow
  const each = (i, o) => i || placeOf(o, stage, cam)
  const opts = { ...sceneOptions({ agents, sleigh: false }, LW, LH0()), steps: 40, each, flyNow }
  const o = runScene(Office, cv, clock, opts)
  let t = 1,
    views = 0,
    ts = opts.steps * 50
  let n = 0,
    gone = 3
  const one = () => {
    // (mix: someone leaves 5 frames before the sampled ones, and every 60 frames after: one on the way out in each)
    if (mix && n >= warm - 5 && (n - (warm - 5)) % 60 === 0 && A[gone]) o.leave(A[gone++])
    n++
    clock.tick(50)
    if (!step) return void o.draw((t += 0.05))
    o.frame((ts += 50))
    if (ts % 250 === 0) o.simTick()
  }
  const A = o.agents.filter(a => !a.parent && a.desk >= 0),
    hold = a => Object.assign(a, { until: Infinity })
  if (mix) {
    Object.assign(hold(A[0]), { status: 'idle', sleeping: true })
    Object.assign(hold(A[1]), { status: 'idle' })
    o.spawnSub(hold(A[2]))
    hold(o.agents[o.agents.length - 1]).jobs = Infinity
  }
  // (warm: the bakes, the plans, the images and every state of the kept lists made once)
  for (let i = 0; i < warm; i++) one()
  const mixIn = { leaving: 0, sub: 0, sleeping: 0, atSpot: 0 }
  const tally = () => {
    const L = o.agents
    if (L.some(a => a.leaving && !a.gone)) mixIn.leaving++
    if (L.some(a => a.parent && !a.subDesk && !a.leaving)) mixIn.sub++
    if (L.some(a => a.sleeping)) mixIn.sleeping++
    if (L.some(a => a.actNow && !a.moving && !a.path.length)) mixIn.atSpot++
  }
  // (the site is the frame that makes the object, or a built-in it calls straight: a culling module's own code; the
  // painters it calls, the decor kit's points among them, are the art's, not the culling's)
  const where = new Map()
  const walk = (n, parent) => {
    const f = n.callFrame,
      own = MINE.test(f.url) || CALLERS.has(f.functionName),
      mine = own || (!f.url && parent && (MINE.test(parent.url) || CALLERS.has(parent.functionName)))
    // (a built-in by the function that calls it: 'filter < stepDogs office-agents.js:572')
    if (mine)
      where.set(n.id, f.url ? `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}` :
        `${f.functionName || '(anon)'} < ${parent.functionName || '(anon)'} ${parent.url.split('/').pop()}:` +
          (parent.lineNumber + 1))
    for (const c of n.children) walk(c, f)
  }
  const sites = new Map(),
    byChunk = new Map(),
    chunks = Math.ceil(frames / chunk)
  const s = new Session()
  s.connect()
  await s.post('HeapProfiler.enable')
  // (sampled 120 frames at a time: the profile of every allocation over more is past what one string can hold)
  for (let done = 0, c = 0; done < frames; done += chunk, c++) {
    await s.post('HeapProfiler.startSampling', {
      samplingInterval: every,
      includeObjectsCollectedByMajorGC: true,
      includeObjectsCollectedByMinorGC: true,
    })
    for (let i = done; i < Math.min(frames, done + chunk); i++) {
      one()
      if (o.cullView) views++
    }
    const { profile } = await s.post('HeapProfiler.stopSampling')
    if (mix) tally()
    where.clear()
    walk(profile.head, null)
    for (const { size, nodeId } of profile.samples) {
      const k = where.get(nodeId)
      if (!k || size <= 16) continue
      sites.set(k, (sites.get(k) || 0) + 1)
      if (!byChunk.has(k)) byChunk.set(k, new Array(chunks).fill(0))
      byChunk.get(k)[c]++
    }
  }
  s.disconnect()
  return { frames, views, nodes: o.walkState.draw.nodes.length, ...nodesOf(o), sites: [...sites],
    byChunk: [...byChunk], mixIn }
}
const LH0 = () => loadWeb('office-scene').LH

// GĐ4b Task 11 (D12): per doc (drawn whole at `at`, no people, 4 steps), each node of the draw graph the frame's walk
// drew: the box of its painting calls in frame px (device px / k; a text's width is not known here: left out) against
// the node's cull box (web/draw-cull.js; frame px, never-culled nodes left out): [{ nodes, drawn, out: [[id, how far
// past, side]] }], how far past the cull box each node's calls reach when they do (> 0)
// (size: the docs are every definition placements() puts on that size's BASE, worked out here, then docs; names: what
// each is)
async function nodeBoxesJob({ docs = [], at, size }) {
  const res = [],
    names = docs.map((_, i) => 'doc ' + i)
  let wrapped = false,
    cur = null
  if (size) {
    loadPage()
    const { base, placements } = await import('./placed-drawn.mjs')
    const ps = placements(at, base(size)).filter(p => p.doc)
    docs = [...ps.map(p => p.doc), ...docs]
    names.unshift(...ps.map(p => `${size} ${p.d}`))
  }
  for (let d = 0; d < docs.length; d++) {
    const tap = boxTap(),
      seen = new Map()
    let office = null
    const afterLoad = () => {
      adoptOf(docs[d], at)()
      if (wrapped) return
      wrapped = true
      const { BuildOrder } = loadWeb('build-order'),
        walk = BuildOrder.walk
      BuildOrder.walk = (draw, actors, n, drawNode, drawActor) =>
        walk(draw, actors, n, (nd, i) => {
          const from = cur.tap.out.length
          drawNode(nd, i)
          cur.seen.set(i, [nd.id, from, cur.tap.out.length])
        }, drawActor)
    }
    cur = { tap, seen }
    recordScene({ at, agents: 0, seed: 1, sleigh: false }, { afterLoad, again: d > 0 || !!size, steps: 4, tap,
      each: (i, o) => {
        office = o
        seen.clear()
      } })
    // (the last frame's calls: what each node drew in it)
    const S = office.walkState.S,
      k = office.k,
      out = []
    let drawn = 0
    for (const [i, [id, a, b]] of seen) {
      const x0 = S.box[i * 4], y0 = S.box[i * 4 + 1], x1 = S.box[i * 4 + 2], y1 = S.box[i * 4 + 3]
      if (!(x1 - x0 < 1e6 && y1 - y0 < 1e6)) continue
      let worst = 0,
        side = '',
        call = '',
        any = false
      for (let j = a; j < b; j++) {
        const c = tap.out[j]
        if (Number.isNaN(c[1]) || /^(fill|stroke)Text\(/.test(c[0])) continue
        any = true
        const past = [x0 - c[1] / k, y0 - c[2] / k, c[3] / k - x1, c[4] / k - y1]
        for (let q = 0; q < 4; q++)
          if (past[q] > worst) (worst = past[q]), (side = ['left', 'top', 'right', 'bottom'][q]), (call = c[0])
      }
      if (!any) continue
      drawn++
      if (worst > 0) out.push([id, +worst.toFixed(1), side, call.slice(0, 90)])
    }
    res.push({ name: names[d], nodes: S.box.length / 4, drawn, out })
  }
  return res
}

if (!isMainThread && workerData?.cullFrame) parentPort.postMessage(frameJob(workerData.cullFrame))
if (!isMainThread && workerData?.nodeBoxes) parentPort.postMessage(await nodeBoxesJob(workerData.nodeBoxes))
if (!isMainThread && workerData?.drawAlloc) parentPort.postMessage(await drawAllocJob(workerData.drawAlloc))
if (!isMainThread && workerData?.allocFrames) parentPort.postMessage(await allocJob(workerData.allocFrames))
