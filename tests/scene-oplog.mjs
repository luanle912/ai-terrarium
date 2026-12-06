// The scene as a list of canvas calls, in node: ClaudeOffice built over canvases that record every call, at a moment
// that stands still, with Math.random seeded, run for STEPS steps of DT simulated agents and drawn once. Its SHA-256
// changes when anything the scene draws changes (tests/scene-oplog.test.mjs compares it with
// tests/fixtures/scene-oplog.json). tools/golden.mjs runs the same scenes (runScene) in Chrome and compares pixels.
import { createHash } from 'node:crypto'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { clockShim } from '../tools/cdp.mjs'

// 6 moments × {0, 16} agents. A scene is drawn at `at`; the simulation runs in the STEPS × DT seconds before it.
// On Christmas Eve Santa's sleigh is sent off at step FLY (as window.__sleigh does), so when the scene is drawn it is
// halfway across the sky with its first present falling (the event draws 20 and 24 Dec alike otherwise). With agents,
// the first one drops from the EXIT door at step FALL (as window.__fall does) and falls out under the island.
export const TIMES = [
  '2026-07-20T12:00:00', '2026-07-20T21:00:00', '2026-10-20T12:00:00',
  '2026-12-20T12:00:00', '2026-12-20T21:00:00', '2026-12-24T21:00:00',
]
export const SEED = 1, STEPS = 300, DT = 0.05, FLY = 160, FALL = 260
export const SCENES = TIMES.flatMap(at => [0, 16].map(agents =>
  ({ at, agents, seed: SEED, sleigh: at.startsWith('2026-12-24') })))
// The stage the sky is drawn on (CSS px) and the island's place on it: fixed, not the page's layout.
export const STAGE = { w: 1600, h: 1400, top: 60 }
export const sceneName = s => `${s.at.slice(5, 13)}h-${s.agents}` // '12-20T21h-16'
export const startOf = (at, steps = STEPS) => new Date(at).getTime() - steps * DT * 1000

// A seeded Math.random (no outside references: tools/golden.mjs sends its source to the page).
export function mulberry32(a) {
  return function () {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// One scene on a fresh ClaudeOffice, the same in node and in the page (no outside references: tools/golden.mjs sends
// its source). The clock stands at startOf(at) and Math.random is seeded. Simulated agents, never mounted: setState
// merges at once. The scene canvas is cv.scene, the sky's cv.back and cv.front, on a stage and island wrapper of
// fixed size (STAGE, LW × LH). Each step is the page's frame with its drawing left out (the sky's kept once someone
// falls: a faller moves only as it is drawn) and every 250 ms its simTick; then the scene and the sky are drawn once.
// each(i, office), when given, is called before step i.
export function runScene(Office, cv, clock, { agents, steps, dt, sleigh, fly, fall, flyNow, stage, LW, LH, each }) {
  const o = new Office({})
  o.setState = (p, cb) => {
    Object.assign(o.state, typeof p === 'function' ? p(o.state, o.props) : p)
    if (cb) cb()
  }
  o.canvas = cv.scene
  o.backCanvas = cv.back
  o.frontCanvas = cv.front
  o.stageEl = { clientWidth: stage.w, clientHeight: stage.h }
  // (style.setProperty: the camera's --cam-inv, written when a larger island's home zooms in, GĐ4a Task 6)
  o.wrapEl = { offsetLeft: Math.round((stage.w - LW) / 2), offsetTop: stage.top, offsetWidth: LW, offsetHeight: LH,
    style: { setProperty() {} } }
  Object.assign(o.state, { dataSource: 'sim', agentCount: agents })
  o.startSource()
  o.draw = o.drawSky = () => {}
  const ms = Math.round(dt * 1000)
  let ts = 0
  o.last = 0
  for (let i = 0; i < steps; i++) {
    if (each) each(i, o)
    if (i === fly && sleigh) flyNow(o.critterWorld)
    if (i === fall && o.agents.length) {
      o.startFall(o.agents[0], ts / 1000)
      delete o.drawSky
    }
    clock.tick(ms)
    ts += ms
    o.frame(ts)
    if (ts % 250 === 0) o.simTick()
  }
  delete o.draw
  delete o.drawSky
  o.draw(ts / 1000)
  o.drawSky(ts / 1000)
  return o
}
// What runScene takes besides the scene: the step numbers and the fixed stage.
export const sceneOptions = (s, LW, LH) =>
  ({ agents: s.agents, steps: STEPS, dt: DT, sleigh: s.sleigh, fly: FLY, fall: FALL, stage: STAGE, LW, LH })

// ---- canvases that record ----
// The context's state, and the part of it each painting call is drawn with (kept with the call, as it is then): where a
// style was set, or one left over that the call does not use, is no matter.
const STATE = {
  fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, lineWidth: 1, font: '10px sans-serif',
  globalCompositeOperation: 'source-over', imageSmoothingEnabled: true, textAlign: 'start', textBaseline: 'alphabetic',
  filter: 'none', lineCap: 'butt', lineJoin: 'miter', shadowBlur: 0, shadowColor: 'rgba(0, 0, 0, 0)',
  shadowOffsetX: 0, shadowOffsetY: 0, lineDashOffset: 0, miterLimit: 10,
}
const ALL = ['globalAlpha', 'globalCompositeOperation', 'filter', 'shadowBlur', 'shadowColor', 'shadowOffsetX',
  'shadowOffsetY']
const LINE = ['strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'miterLimit', 'lineDashOffset']
const TEXT = ['font', 'textAlign', 'textBaseline']
const PAINT = {
  fill: [...ALL, 'fillStyle'], fillRect: [...ALL, 'fillStyle'],
  stroke: [...ALL, ...LINE], strokeRect: [...ALL, ...LINE],
  fillText: [...ALL, 'fillStyle', ...TEXT], strokeText: [...ALL, ...LINE, ...TEXT],
  drawImage: [...ALL, 'imageSmoothingEnabled'], clearRect: [], putImageData: [],
}
const PATH = ['save', 'restore', 'scale', 'rotate', 'translate', 'transform', 'setTransform', 'resetTransform',
  'beginPath', 'closePath', 'moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'arc', 'arcTo', 'ellipse', 'rect',
  'roundRect', 'clip', 'setLineDash']
const sha = (...parts) => {
  const h = createHash('sha256')
  for (const p of parts) h.update(p)
  return h.digest('hex')
}
// Numbers to 2 decimals, a canvas as what is on it, image data as its pixels, a gradient or pattern as how it was made.
function arg(v) {
  if (typeof v === 'number') { const r = Math.round(v * 100) / 100; return String(r === 0 ? 0 : r) }
  if (v && v.rec) return `cv(${v.width}x${v.height}:${v.rec.digest().slice(0, 16)})`
  if (v && v.data && v.width != null) return `id(${v.width}x${v.height}:${sha(v.data).slice(0, 16)})`
  if (Array.isArray(v)) return '[' + v.map(arg).join(',') + ']'
  return String(v)
}
function gradient(kind, a) {
  const stops = []
  return { addColorStop: (o, c) => stops.push(arg(o) + ' ' + c), toString: () => `${kind}(${a.map(arg)};${stops})` }
}
// The names of the functions on the stack above the recording canvas, innermost first.
const callers = () => {
  const out = []
  for (const l of new Error().stack.split('\n').slice(4)) {
    const m = /^\s*at (?:async )?(?:([^\s(]+) \()?(?:.*\/)?([^/\s)]+?)(?::\d+)?\)?$/.exec(l)
    if (!m || m[1] === 'runScene') break
    out.push(m[1] ? `${m[1]} (${m[2]})` : m[2])
  }
  return out.join(' < ')
}
const imageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(0, w * h * 4)) })

// A canvas whose context hashes the calls that made what is on it now: rec.digest() is that, rec.count how many calls.
// As on a real canvas, sizing it, a clearRect over all of it or a paint in 'copy' mode starts it over, so a scratch
// canvas used again shows only its new picture. getImageData reads back nothing (transparent pixels); measureText is
// 6 px a character. Given a `log` array, each call is also pushed to it as text with the names of the functions that
// made it (slow: for finding where two runs part, tests/adopt-diff.test.mjs). Given a `tap` ({ put(s), wipe() }), each
// call's text goes to tap.put (with the transform it is drawn under) and each start over to tap.wipe (tests/order-diff.mjs cuts the calls into units).
export function recordingCanvas(log = null, tap = null) {
  let w = 300, h = 150, ctx, m = [1, 0, 0, 1, 0, 0]
  const cv = { clientWidth: 0, clientHeight: 0, style: {}, getContext: () => ctx }
  const rec = { count: 0, hash: null, memo: null }
  rec.digest = () => (rec.memo ??= rec.hash.copy().digest('hex'))
  const wipe = () => {
    rec.hash = createHash('sha256')
    rec.count = 0
    rec.memo = null
    if (tap) tap.wipe()
  }
  const put = s => {
    if (log) log.push(s + '  <- ' + callers())
    if (tap) tap.put(s, m)
    rec.hash.update(s + '\n')
    rec.count++
    rec.memo = null
  }
  const reset = () => {
    wipe()
    m = [1, 0, 0, 1, 0, 0]
    if (ctx) { Object.assign(ctx, STATE); ctx.stack.length = 0 }
  }
  Object.defineProperties(cv, {
    rec: { value: rec },
    width: { get: () => w, set: v => { w = v; reset() }, enumerable: true },
    height: { get: () => h, set: v => { h = v; reset() }, enumerable: true },
  })
  // the transform, kept so a clearRect is known to cover the canvas
  const mul = (a, b, c, d, e, f) => {
    m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d,
      m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]
  }
  const covers = (x, y, rw, rh) => {
    const xs = [], ys = []
    for (const [px, py] of [[x, y], [x + rw, y], [x, y + rh], [x + rw, y + rh]]) {
      xs.push(m[0] * px + m[2] * py + m[4])
      ys.push(m[1] * px + m[3] * py + m[5])
    }
    return !m[1] && !m[2] && Math.min(...xs) <= 0 && Math.min(...ys) <= 0 && Math.max(...xs) >= w &&
      Math.max(...ys) >= h
  }
  ctx = { canvas: cv, ...STATE, stack: [] }
  const keys = Object.keys(STATE)
  for (const op of PATH) ctx[op] = (...a) => put(op + '(' + a.map(arg) + ')')
  for (const [op, used] of Object.entries(PAINT))
    ctx[op] = (...a) => {
      if ((ctx.globalCompositeOperation === 'copy' && used.length) || (op === 'clearRect' && covers(...a))) wipe()
      put(op + '(' + a.map(arg) + ')|' + used.map(k => arg(ctx[k])).join('|'))
    }
  const wrap = (op, f) => {
    const g = ctx[op]
    ctx[op] = (...a) => { f(...a); g(...a) }
  }
  wrap('save', () => ctx.stack.push([m, keys.map(k => ctx[k])]))
  wrap('restore', () => {
    const s = ctx.stack.pop()
    if (s) { m = s[0]; keys.forEach((k, i) => (ctx[k] = s[1][i])) }
  })
  wrap('setTransform', (a, b, c, d, e, f) => {
    m = typeof a === 'object' ? [a.a, a.b, a.c, a.d, a.e, a.f] : [a, b, c, d, e, f]
  })
  wrap('resetTransform', () => (m = [1, 0, 0, 1, 0, 0]))
  wrap('transform', mul)
  wrap('translate', (x, y) => mul(1, 0, 0, 1, x, y))
  wrap('scale', (x, y) => mul(x, 0, 0, y, 0, 0))
  wrap('rotate', r => mul(Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0))
  ctx.createLinearGradient = (...a) => gradient('linear', a)
  ctx.createRadialGradient = (...a) => gradient('radial', a)
  ctx.createConicGradient = (...a) => gradient('conic', a)
  ctx.createPattern = (src, rep) => {
    const made = `pattern(${arg(src)},${rep})`
    return { setTransform() {}, toString: () => made }
  }
  ctx.createImageData = (a, b) => (typeof a === 'number' ? imageData(a, b) : imageData(a.width, a.height))
  ctx.getImageData = (x, y, gw, gh) => imageData(gw, gh)
  ctx.measureText = s => ({ width: String(s).length * 6, actualBoundingBoxAscent: 7, actualBoundingBoxDescent: 2 })
  ctx.isPointInPath = () => false
  ctx.getLineDash = () => []
  ctx.getTransform = () => ({ a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5] })
  reset()
  return cv
}

// ---- the page in node ----
let Office = null, LW = 0, LH = 0, flyNow = null
// The page's modules, loaded as web/main.js loads them (its mount a no-op), over a window that has recording canvases,
// a 2× screen, no media queries matching and the weather switched off (it settles on clear). Once per process: the
// modules keep state (the event's cells taken off the lawn, sprite caches) as a page does until it is loaded again,
// so each scene gets a fresh process, as each gets a fresh page in tools/golden.mjs (recordInWorker).
// teleport: the Settings choice stored for the page (web/tp-styles.js KEY), 'off' unless asked: the variant with
// teleports on is tests/tp-alloc.mjs's.
export function loadPage({ teleport = 'off' } = {}) {
  if (Office) throw new Error('recordScene: one scene per process (see recordInWorker)')
  // (teleports off by default: the scenes and their op-logs were recorded before the teleport styles came from main;
  // they have their own tests, tests/teleport-*.test.mjs, tests/tp-*.test.mjs, tests/office-draw-teleport.test.mjs,
  // tests/tp-alloc.test.mjs)
  const store = new Map([
    ['ai-terrarium.weather', JSON.stringify({ mode: 'off', city: '' })],
    ['ai-terrarium.teleport', teleport],
  ])
  globalThis.window = globalThis
  Object.assign(globalThis, {
    devicePixelRatio: 2,
    location: { search: '', protocol: 'http:', host: 'localhost:4317', origin: 'http://localhost:4317' },
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    React: { createElement: () => null, Component: class { constructor(props) { this.props = props } } },
    ReactDOM: { createRoot: () => ({ render() {} }) },
    document: {
      documentElement: { style: {} },
      visibilityState: 'visible',
      addEventListener() {},
      removeEventListener() {},
      getElementById: () => ({}),
      createElement: () => recordingCanvas(),
    },
  })
  loadI18n('vi')
  loadWeb('main')
  Office = loadWeb('office').ClaudeOffice
  ;({ LW, LH } = loadWeb('office-scene'))
  flyNow = loadWeb('event-critters').EventCritters.flyNow
}

// One scene's hash: of the scene canvas's calls (a sprite drawn in is hashed by what is on it), their count, the
// sky's two canvases, and the island's bakes (the island image, and every prop sprite with its place).
// Options: afterLoad() runs once the page's modules are loaded (an adopt, say), each(i, office) before each step,
// `steps` instead of STEPS, and `log`, an array the scene canvas's calls are written to, and `tap`, what they are
// handed to (recordingCanvas). `again`: the page's modules are already loaded by an earlier recordScene of this
// process and are used as they are (tests/fixtures/adopt-run.mjs 'sizes': one load, several islands adopted in turn).
export function recordScene(scene, { afterLoad, each, steps = STEPS, log = null, tap = null, again = false } = {}) {
  const random = Math.random, clock = clockShim(globalThis, startOf(scene.at, steps))
  Math.random = mulberry32(scene.seed)
  try {
    if (!again) loadPage()
    else if (!Office) throw new Error('recordScene: again, but the page was never loaded')
    if (afterLoad) afterLoad()
    // the scene's size as it is now (afterLoad may have adopted another)
    ;({ LW, LH } = loadWeb('office-scene'))
    const cv = { scene: recordingCanvas(log, tap), back: recordingCanvas(), front: recordingCanvas() }
    cv.scene.clientWidth = LW // k = 2 on the 2× screen
    const o = runScene(Office, cv, clock, { ...sceneOptions(scene, LW, LH), steps, each, flyNow })
    const ic = o.islandCache
    return {
      hash: cv.scene.rec.digest(),
      count: cv.scene.rec.count,
      sky: { back: cv.back.rec.digest(), front: cv.front.rec.digest() },
      bakes: {
        island: ic.img.rec.digest(),
        props: sha(ic.props.map(p => [p.x, p.y, p.z, p.dx, p.dy, p.lamp, p.img.rec.digest()].join(',')).join('\n')),
      },
    }
  } finally {
    Math.random = random
    clock.restore()
  }
}

// recordScene in a worker thread of its own (a fresh set of the page's modules).
export function recordInWorker(scene) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { scene } })
    let done = false
    w.once('message', r => { done = true; resolve(r) })
    w.once('error', e => { done = true; reject(e) })
    w.once('exit', code => done || reject(new Error(`the worker for ${scene.at} exited (${code}) with no result`)))
  })
}
if (!isMainThread && workerData?.scene) parentPort.postMessage(recordScene(workerData.scene))
