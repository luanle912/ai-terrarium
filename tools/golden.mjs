// node tools/golden.mjs --record <dir> | --check <dir> [--tolerance <n/255>,<percent>] [--ruled <file.json>]
//   [--eval @file.js]
// Golden images of the scene: the scenes of tests/scene-oplog.mjs (6 moments × 0 and 16 simulated agents) drawn in
// a headless Chrome of its own, against this checkout's server on a free port with an empty HOME and no hub. Each
// scene runs on a fresh page, with the clock standing still (freezeClock), Math.random seeded, the weather off (clear)
// and every request but the page's own GETs (and React and the fonts it loads) failed. --record writes each scene's
// canvas, its two sky canvases, its island bake and every prop sprite as PNGs, with their hashes in hashes.json, into
// <dir> (keep it out of the repo; an existing <dir> must be empty or one this tool wrote). Props are named by their
// tile, not their index (tools/golden-keys.mjs), and hashes.json keeps where each goes in the bake (dx, dy): --check
// fails a prop that only moved (a base recorded before places were kept skips that). Each scene is also drawn as the
// page really boots (boot, boot-back, boot-front: the page's own ClaudeOffice and canvases, timers and frames stepped
// on the frozen clock, the answers to its requests handed over between steps, its live stream a fixed one). Chrome's
// version goes in hashes.json.
// --check draws them again and compares pixels, image by image (equal, differ, gone, new): it writes a diff image (red
// where they differ) and the count of differing pixels for each one that differs, under <dir>/diff, and exits 1, as
// it does when a recorded scene is not drawn or a drawn one was not recorded; another Chrome version is only a
// warning. --tolerance 2/255,0.1: a pixel differs only when a channel is off by more than 2, and an image passes with
// at most 0.1 % of its pixels differing. --ruled tools/fixtures/golden-ruled.json: rectangles of ruled picture changes
// ({ size: [w, h] of the scene, rules: [{ scene: '*' | name, image: name or [names], rect: [x0, y0, x1, y1] in the
// scene's px, why, maxPx? }]}): the pixels differing inside them are left out of the count, said apart ("ruled: N px
// in <rect> (why)") and drawn blue in the diff image; a rule with maxPx fails its image past that many (the rules
// come in order: a pixel goes to the first whose rect holds it).
// --eval @file.js (GĐ4a Task 11): the scenes of another island than the default: the document a perf-frame eval script
// shows (tools/fixtures/*-eval.js, its __office.useLayout(doc)), taken in node from the script (nothing else of it
// runs: its agents, waits and camera are the scenes' own) and shown on each scene's page before it draws: the fresh
// ClaudeOffice's scene adopts its build (SceneLayout.take), the booting page (opened with ?debug) is handed it by
// useLayout once it has mounted. Record and check such pictures in a directory of their own.
import { spawn, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import zlib from 'node:zlib'
import { page, sleep, freezeClock } from './cdp.mjs'
import { openLocal } from './local-open.mjs'
import { SCENES, STEPS, DT, FLY, FALL, sceneName, sceneOptions, startOf, mulberry32, runScene }
  from '../tests/scene-oplog.mjs'
import { imagesOf, lineUp, sceneGaps, propPlaces, movedProps } from './golden-keys.mjs'

// the document of --eval, or null (the default island)
let DOC = null
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const ROOT = new URL('..', import.meta.url).pathname
const ALLOWED = ['cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'] // the page's React and fonts
const FONTS = ["bold 6px 'JetBrains Mono'", "400 12px 'JetBrains Mono'", "600 12px 'JetBrains Mono'",
  "400 12px 'Pixelify Sans'", "600 12px 'Pixelify Sans'", "700 12px 'Pixelify Sans'"]
// What the booting page's live stream says (web/office-agents.js syncLive): no session, no plan known. Never the
// server's own, which changes in real time: its usage probe, when it ran `claude`, listed that as a live session for
// a few seconds, so whether the page seated (and walked out) an agent hung on real time.
const VERSION = (() => { // as server.js says it
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8')).version || 'dev' }
  catch { return 'dev' }
})()
const BOOT_SNAPSHOT = { sessions: [], usage: [], usagePlan: null, usageSource: null, pageSettings: null,
  version: VERSION }

function options(argv) {
  const o = { mode: null, dir: null, tol: { n: 0, pct: 0 }, ruled: null, doc: null }
  for (let i = 0; i < argv.length; i += 2) {
    const [k, v] = [argv[i], argv[i + 1]]
    if (k === '--record' || k === '--check') { o.mode = k.slice(2); o.dir = v && path.resolve(v) }
    else if (k === '--tolerance') {
      const m = /^(\d+)(?:\/255)?,(\d+(?:\.\d+)?)%?$/.exec(v || '')
      if (!m || +m[1] > 255 || +m[2] > 100) throw new Error('--tolerance takes <n/255>,<percent>, e.g. 2/255,0.1')
      o.tol = { n: +m[1], pct: +m[2] }
    } else if (k === '--ruled') {
      const r = JSON.parse(fs.readFileSync(path.resolve(v || ''), 'utf8'))
      if (!Array.isArray(r.size) || !Array.isArray(r.rules) || r.rules.some(u => !Array.isArray(u.rect) || !u.why ||
        (u.maxPx !== undefined && !(Number.isInteger(u.maxPx) && u.maxPx >= 0))))
        throw new Error('--ruled takes a JSON file { size: [w, h], rules: [{ scene, image, rect, why, maxPx? }] }')
      o.ruled = r
    } else if (k === '--eval') o.doc = docOf(fs.readFileSync(path.resolve((v || '').replace(/^@/, '')), 'utf8'))
    else throw new Error('unknown option ' + k)
  }
  if (!o.mode || !o.dir) throw new Error('usage: node tools/golden.mjs --record <dir> | --check <dir> [--tolerance ..]')
  if (fs.existsSync(o.dir)) o.dir = fs.realpathSync(o.dir)
  if ((o.dir + '/').startsWith(ROOT)) throw new Error('keep the golden images out of the repo: ' + o.dir)
  const home = fs.realpathSync(os.homedir()), under = path.relative(home, o.dir)
  if (under && !under.startsWith('..') && /^\.claude/.test(under.split(path.sep)[0]))
    throw new Error('not under ~/.claude*: ' + o.dir)
  const ours = fs.existsSync(path.join(o.dir, 'hashes.json'))
  if (o.mode === 'check' && !ours) throw new Error('no hashes.json in ' + o.dir)
  if (o.mode === 'record' && !ours && fs.existsSync(o.dir) && fs.readdirSync(o.dir).length)
    throw new Error('not empty and not a golden directory (no hashes.json): ' + o.dir)
  return o
}

// The document an eval script shows: the script run in a sandbox whose __office only keeps what useLayout is given
// (its other calls do nothing). Only a useLayout before the script's first await is seen: one after it is never
// reached, and a script that shows none fails with that said.
function docOf(src) {
  let doc = null
  const office = { useLayout: d => (doc = d), setState() {}, setCam() {} }
  const box = { __office: office, setTimeout: f => f(), Promise, JSON, Math }
  box.window = box
  vm.runInNewContext(src, box)
  if (!doc) throw new Error('--eval: the script shows no document (__office.useLayout(doc))')
  return JSON.parse(JSON.stringify(doc))
}

// ---- PNG: 8-bit RGB or RGBA, not interlaced (what Chrome's canvas writes), to RGBA and back ----
function readPng(buf) {
  let p = 8, w, h, type, idat = []
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), kind = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len)
    if (kind === 'IHDR') {
      ;[w, h, type] = [d.readUInt32BE(0), d.readUInt32BE(4), d[9]]
      if (d[8] !== 8 || (type !== 2 && type !== 6) || d[12]) throw new Error('unsupported PNG')
    } else if (kind === 'IDAT') idat.push(d)
    p += 12 + len
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), bpp = type === 6 ? 4 : 3, stride = w * bpp
  const px = Buffer.alloc(stride * h), out = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, row = y * stride
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[row + x - bpp] : 0, b = y ? px[row - stride + x] : 0
      const c = x >= bpp && y ? px[row - stride + x - bpp] : 0
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c)
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]
      px[row + x] = (raw[src + x] + pred) & 255
    }
  }
  for (let i = 0; i < w * h; i++) {
    for (let k = 0; k < bpp; k++) out[i * 4 + k] = px[i * bpp + k]
    if (bpp === 3) out[i * 4 + 3] = 255
  }
  return { w, h, data: out }
}
function writePng({ w, h, data }) {
  const chunk = (kind, d) => {
    const len = Buffer.alloc(4), crc = Buffer.alloc(4), body = Buffer.concat([Buffer.from(kind, 'latin1'), d])
    len.writeUInt32BE(d.length)
    crc.writeUInt32BE(zlib.crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13), raw = Buffer.alloc((w * 4 + 1) * h)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr.set([8, 6, 0, 0, 0], 8)
  for (let y = 0; y < h; y++) data.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
const hashOf = img => createHash('sha256').update(`${img.w}x${img.h}:`).update(img.data).digest('hex')
// Pixels of b that differ from a by more than n in a channel, and the diff image: those red, the rest b dimmed to grey.
// rects: ruled rectangles in b's px, [x0, y0, x1, y1]; a differing pixel in one is counted in ruled[k] instead (blue).
function compare(a, b, n, rects = []) {
  if (a.w !== b.w || a.h !== b.h) return { count: b.w * b.h, size: `${a.w}x${a.h} → ${b.w}x${b.h}`, diff: null }
  const out = Buffer.alloc(b.data.length), ruled = rects.map(() => 0)
  let count = 0
  for (let i = 0; i < b.data.length; i += 4) {
    let off = false
    for (let k = 0; k < 4; k++) if (Math.abs(a.data[i + k] - b.data[i + k]) > n) off = true
    const x = (i / 4) % b.w, y = Math.floor(i / 4 / b.w),
      r = off ? rects.findIndex(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1) : -1
    if (r >= 0) { ruled[r]++; out.set([0, 120, 255, 255], i) }
    else if (off) { count++; out.set([255, 0, 0, 255], i) }
    else {
      const g = Math.round((b.data[i] + b.data[i + 1] + b.data[i + 2]) / 9)
      out.set([g, g, g, b.data[i + 3] ? 255 : 0], i)
    }
  }
  return { count, ruled, diff: count ? { w: b.w, h: b.h, data: out } : null }
}
// The ruled rules for one image of one scene, their rects in that image's px.
function rulesFor(ruled, scene, img, w, h) {
  if (!ruled) return []
  const [sw, sh] = ruled.size
  return ruled.rules
    .filter(u => (u.scene === '*' || u.scene === scene) && [].concat(u.image).includes(img))
    .map(u => ({ ...u, px: [u.rect[0] * w / sw, u.rect[1] * h / sh, u.rect[2] * w / sw, u.rect[3] * h / sh].map(Math.round) }))
}

// ---- the server and Chrome, started here and stopped by their own PIDs ----
const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer().once('error', reject)
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)) })
})
async function until(what, ok, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) if (await ok().catch(() => false)) return
  throw new Error('timed out waiting for ' + what)
}
// Started processes: killed by their own PID (Chrome, detached, by its process group: the PID negated), never by name.
const started = []
function start(cmd, argv, env, group = false) {
  const p = spawn(cmd, argv, { env, stdio: 'ignore', detached: group })
  p.group = group
  p.done = new Promise(r => p.once('exit', r).once('error', e => { p.failed = e; r() }))
  if (p.pid) started.push(p)
  return p
}
const running = p => p.pid && !p.failed && p.exitCode === null && p.signalCode === null
const kill = (p, sig) => { try { process.kill(p.group ? -p.pid : p.pid, sig) } catch {} }
let tmp = null
// One cleanup for every way out: the processes started here and the temp dir, nothing else.
async function cleanup() {
  for (const p of started.filter(running)) kill(p, 'SIGTERM')
  await Promise.race([Promise.all(started.map(p => p.done)), sleep(5000)])
  cleanupNow()
}
function cleanupNow() {
  for (const p of started.filter(running)) kill(p, 'SIGKILL')
  // Chrome's helpers may still be closing files in its profile for a moment
  try { if (tmp) fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) } catch {}
  if (tmp && !fs.existsSync(tmp)) tmp = null
}

// One scene on a fresh page, as in node: runScene on a canvas of its own, as wide as the scene (k = 2 on the 2×
// screen, whatever the layout), then that canvas, the island bake and the prop sprites as PNG data URLs.
const sceneScript = s => `(async () => {
  await Promise.all(${JSON.stringify(FONTS)}.map(f => document.fonts.load(f)))
  await document.fonts.ready
  const DOC = ${JSON.stringify(DOC)}, S = await import('/web/office-scene.js')
  let layout = null // SceneLayout, once the document is shown
  if (DOC) {
    // the page's own office (stopped, but still following the server's layout, web/layout-sync.js) would adopt the
    // server's answer to its first snapshot, the default, over the document once that is its own: it pulls no more,
    // the pull in flight is waited out, then the document is adopted
    const sync = window.__pageOffice && window.__pageOffice.layoutSync
    if (sync) {
      sync.retryAt = Infinity
      for (let i = 0; i < 500 && sync.busy; i++) await new Promise(r => setTimeout(r, 20))
      if (sync.busy) throw new Error("the page's layout pull never settled")
    }
    S.adopt((layout = (await import('/web/scene-layout.js')).SceneLayout).take(DOC).built.legacy)
  }
  const { ClaudeOffice } = await import('/web/office.js'), { LW, LH } = S
  const { EventCritters } = await import('/web/event-critters.js'), make = () => document.createElement('canvas')
  const cv = { scene: make(), back: make(), front: make() }
  Object.defineProperty(cv.scene, 'clientWidth', { value: LW })
  __clock.set(${startOf(s.at)})
  Math.random = (${mulberry32})(${s.seed})
  const opts = { ...${JSON.stringify(sceneOptions(s))}, LW, LH, flyNow: EventCritters.flyNow }
  const o = (${runScene})(ClaudeOffice, cv, __clock, opts)
  // drawn on the document all through (the scene's own rebuilds for its events aside, nothing adopted another
  // document, such as the default), at its size
  if (layout && (!layout.own() || S.LW !== LW || S.LH !== LH))
    throw new Error('another document was adopted while the scene drew (' + S.LW + ' wide, not ' + LW + ')')
  const png = c => c.toDataURL('image/png'), ic = o.islandCache
  return { scene: png(cv.scene), back: png(cv.back), front: png(cv.front), island: png(ic.img),
    props: ic.props.map(p => ({ x: p.x, y: p.y, dx: p.dx, dy: p.dy, png: png(p.img) })) }
})()`
// Before the page's own scripts: the clock, the seed and the weather switched off; and the page's own ClaudeOffice
// stopped as it mounts (when it sets window.__office) before it draws a frame, so the modules' state (the falls'
// phases, sprite caches, the event's cells) is a fresh page's, as in node.
const preload = s => `${freezeClock(startOf(s.at))}
Math.random = (${mulberry32})(${s.seed});
localStorage.setItem('ai-terrarium.weather', JSON.stringify({ mode: 'off', city: '' }));
Object.defineProperty(window, '__office', { configurable: true, get: () => window.__pageOffice,
  set: o => { window.__pageOffice = o; o.frame = () => {}; o.componentWillUnmount() } });`

// The page as it boots, its own ClaudeOffice left running: no timer or animation frame runs by itself. __step(ms)
// moves the frozen clock by ms, running each timer that falls due at its own time (in time order, then the order they
// were set), then the frames asked for. Written without outside references (sent to the page as source).
function virtualTime(w) {
  const perf = w.performance, timers = []
  let seq = 0, frames = []
  const add = (fn, ms, every, args) => {
    const id = ++seq, d = Math.max(0, Number(ms) || 0)
    const step = every ? Math.max(1, d) : 0
    if (typeof fn === 'function') timers.push({ id, n: id, at: perf.now() + d, every: step, fn, args })
    return id
  }
  const drop = id => { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1) }
  w.setTimeout = (fn, ms, ...a) => add(fn, ms, false, a)
  w.setInterval = (fn, ms, ...a) => add(fn, ms, true, a)
  w.clearTimeout = w.clearInterval = drop
  w.requestAnimationFrame = fn => { frames.push({ id: ++seq, fn }); return seq }
  w.cancelAnimationFrame = id => { frames = frames.filter(f => f.id !== id) }
  // A timer that sets itself again at 0 ms would keep one step going for ever: a step runs at most MAX timers, then
  // throws (naming the timer), so the tool fails instead of hanging.
  const MAX = 100000
  w.__step = ms => {
    const end = perf.now() + ms
    for (let ran = 0; ; ran++) {
      let t = null
      for (const x of timers) if (x.at <= end && (!t || x.at < t.at || (x.at === t.at && x.n < t.n))) t = x
      if (!t) break
      if (ran >= MAX) throw new Error(`__step(${ms}): over ${MAX} timers in one step, one keeps setting itself ` +
        `again (${String(t.fn).slice(0, 80)})`)
      w.__clock.tick(t.at - perf.now())
      if (t.every) { t.at += t.every; t.n = ++seq } else drop(t.id)
      t.fn(...t.args)
    }
    w.__clock.tick(end - perf.now())
    const due = frames
    frames = []
    for (const f of due) f.fn(perf.now())
  }
}
// The booting page's network on the frozen clock too. Each fetch goes to the server (or is failed by the tool) in
// real time, but the page gets its answer only when the tool calls __net.flush() (after __net.idle(): every fetch
// asked so far has its answer), all of them in the order they were asked, so they land at the same step every run.
// The answer's body is read already: json() and text() take no real time. Its live stream (EventSource) is answered
// the same way, in its turn: opened, the fixed `snap` sent once, nothing after. idle() fails after IDLE_MS of real
// time (a request the server never answers). Run before virtualTime, so its own timer is a real one. Without outside
// references.
function virtualNet(w, snap) {
  const real = w.fetch.bind(w), realTimeout = w.setTimeout.bind(w), realClear = w.clearTimeout.bind(w), asked = []
  const IDLE_MS = 10000
  const ask = (got, give) => {
    const q = { give, ready: false }
    q.got = got.then(() => { q.ready = true })
    asked.push(q)
  }
  w.fetch = (...a) => new Promise((resolve, reject) => {
    let out = null
    ask(real(...a).then(async r => {
      const body = [101, 204, 205, 304].includes(r.status) ? null : await r.arrayBuffer()
      const text = body ? new TextDecoder().decode(body) : ''
      const res = new Response(body, { status: r.status, statusText: r.statusText, headers: r.headers })
      res.text = () => Promise.resolve(text)
      res.json = () => new Promise(ok => ok(JSON.parse(text)))
      out = () => resolve(res)
    }).catch(e => { out = () => reject(e) }), () => out())
  })
  w.__net = {
    idle: () => {
      let timer
      const late = new Promise((_, no) => { timer = realTimeout(() => no(new Error(
        `golden: ${asked.filter(q => !q.ready).length} request(s) of the page still unanswered after ${IDLE_MS} ms`)),
      IDLE_MS) })
      return Promise.race([Promise.all(asked.map(q => q.got)), late]).finally(() => realClear(timer))
    },
    asked: () => asked.length,
    flush: () => {
      const ready = asked.filter(q => q.ready)
      for (const q of ready) asked.splice(asked.indexOf(q), 1)
      for (const q of ready) q.give()
    },
  }
  class VirtualEventSource {
    constructor(url) {
      this.url = new URL(url, w.location.href).href
      this.readyState = 0
      this.onopen = this.onmessage = this.onerror = null
      if (this.url !== w.location.origin + '/events') return
      ask(Promise.resolve(), () => {
        if (this.readyState === 2) return
        this.readyState = 1
        if (this.onopen) this.onopen({ type: 'open' })
        if (this.onmessage) this.onmessage({ type: 'message', data: JSON.stringify({ at: w.Date.now(), ...snap }) })
      })
    }
    close() { this.readyState = 2 }
    addEventListener() {}
    removeEventListener() {}
  }
  Object.assign(VirtualEventSource, { CONNECTING: 0, OPEN: 1, CLOSED: 2 })
  w.EventSource = VirtualEventSource
}
const bootPreload = s => `${freezeClock(startOf(s.at))}
Math.random = (${mulberry32})(${s.seed});
localStorage.setItem('ai-terrarium.weather', JSON.stringify({ mode: 'off', city: '' }));
(${virtualNet})(window, ${JSON.stringify(BOOT_SNAPSHOT)});
(${virtualTime})(window);`
// Once the page has mounted, the clock not moved: its requests answered until it asks nothing more (calm: every
// request asked so far answered, in order, then a macrotask for what they set off; its config, then its live stream
// and the public preview, then what those sent); with agents, the page switched to simulated ones as its own settings
// would; then STEPS steps of DT, calm after every fifth (each simTick's 250 ms) so React renders (one after each step
// costs ~40 ms in headless Chrome, 11 s a scene), the sleigh and the first faller sent off at the steps the scenes use
// (window.__sleigh, window.__fall); then its three canvases.
const bootScript = s => `(async () => {
  await Promise.all(${JSON.stringify(FONTS)}.map(f => document.fonts.load(f)))
  await document.fonts.ready
  const o = window.__office, settle = () => new Promise(r => {
    const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0) })
  const calm = async () => { await window.__net.idle(); window.__net.flush(); await settle() }
  for (let i = 0; i < 20 && window.__net.asked(); i++) await calm()
  if (window.__net.asked()) throw new Error('the page kept asking the server')
  if (${JSON.stringify(DOC)}) {
    o.useLayout(${JSON.stringify(DOC)})
    await calm()
  }
  if (${s.agents}) {
    o.setState({ dataSource: 'sim', agentCount: ${s.agents} })
    for (let i = 0; i < 100 && o.state.dataSource !== 'sim'; i++) await calm()
    if (o.state.dataSource !== 'sim') throw new Error('the page did not take the simulated agents')
  }
  for (let i = 0; i < ${STEPS}; i++) {
    if (i === ${FLY} && ${s.sleigh}) window.__sleigh()
    if (i === ${FALL} && ${s.agents}) window.__fall()
    window.__step(${Math.round(DT * 1000)})
    if (i % 5 === 4) await calm()
  }
  const png = c => c.toDataURL('image/png')
  return { scene: png(o.canvas), back: png(o.backCanvas), front: png(o.frontCanvas) }
})()`

async function drawScenes(url, cdpPort, home) {
  const p = await page(cdpPort)
  await openLocal(p, url, home)   // the web-session cookie, from the install secret under the server's temp HOME
  const browser = (await p.send('Browser.getVersion')).result
  await p.send('Emulation.setDeviceMetricsOverride', { width: 1512, height: 982, deviceScaleFactor: 2, mobile: false })
  const own = new URL(url).host
  const blocked = new Set()
  p.on('Fetch.requestPaused', ({ requestId, request }) => {
    const host = new URL(request.url).host, get = request.method === 'GET' || request.method === 'HEAD'
    if (get && (host === own || ALLOWED.includes(host))) return p.send('Fetch.continueRequest', { requestId })
    blocked.add(`${request.method} ${request.url.replace(url, '/')}`)
    p.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
  })
  await p.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
  const out = {}
  const run = async expression =>
    (await p.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result
  // a fresh page with `source` run before its own scripts, then `script` in it once it has mounted
  const drawn = async (s, source, script) => {
    const id = (await p.send('Page.addScriptToEvaluateOnNewDocument', { source })).result.identifier
    let r
    try {
      await p.send('Page.navigate', { url: url + '?lang=vi' + (DOC ? '&debug' : '') })
      await until('the page', async () => (await run('!!window.__office')).result.value)
      r = await run(script)
    } finally { // never left to run before the next scene's page, whatever threw
      await p.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: id })
    }
    const ex = r.exceptionDetails
    if (ex) throw new Error(`${sceneName(s)}: ${ex.exception?.description || ex.text}`)
    return r.result.value
  }
  const dec = u => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64')
  try {
    for (const s of SCENES) {
      const v = await drawn(s, preload(s), sceneScript(s))
      const props = v.props.map(q => ({ ...q, png: dec(q.png) }))
      const b = await drawn(s, bootPreload(s), bootScript(s))
      out[sceneName(s)] = { scene: dec(v.scene), back: dec(v.back), front: dec(v.front), island: dec(v.island), props,
        boot: { scene: dec(b.scene), back: dec(b.back), front: dec(b.front) } }
      process.stdout.write('.')
    }
    process.stdout.write('\n')
    if (blocked.size) console.log('blocked: ' + [...blocked].join(', '))
    if (p.errors.length) throw new Error('page errors: ' + p.errors.join(' | '))
    return { browser, shots: out }
  } finally {
    p.close()
  }
}

function record(dir, { browser, shots }) {
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim()
  const hashes = { commit, browser: browser.product, scenes: {}, places: {} }
  // only what this tool wrote before: its hashes.json, its diff/ and its scene directories
  for (const f of ['hashes.json', 'diff', ...SCENES.map(sceneName)])
    fs.rmSync(path.join(dir, f), { recursive: true, force: true })
  for (const [name, shot] of Object.entries(shots)) {
    hashes.scenes[name] = {}
    hashes.places[name] = propPlaces(shot.props)
    for (const [img, png] of imagesOf(shot)) {
      const f = path.join(dir, name, img + '.png')
      fs.mkdirSync(path.dirname(f), { recursive: true })
      fs.writeFileSync(f, png)
      hashes.scenes[name][img] = hashOf(readPng(png))
    }
    console.log(`${name}: ${Object.keys(hashes.scenes[name]).length} images`)
  }
  fs.writeFileSync(path.join(dir, 'hashes.json'), JSON.stringify(hashes, null, 1) + '\n')
  console.log(`recorded ${Object.keys(shots).length} scenes in ${dir}`)
  return true
}

function check(dir, { browser, shots }, tol, ruledFile) {
  const golden = JSON.parse(fs.readFileSync(path.join(dir, 'hashes.json'), 'utf8')), diffDir = path.join(dir, 'diff')
  fs.rmSync(diffDir, { recursive: true, force: true })
  if (golden.browser !== browser.product)
    console.warn(`warning: recorded with ${golden.browser || 'an unrecorded Chrome'}, checked with ` +
      `${browser.product}: pixels may differ for that alone`)
  let same = 0
  for (const [name, shot] of Object.entries(shots)) {
    if (!golden.scenes[name]) continue // drawn, not recorded: said once below
    const want = golden.scenes[name], now = new Map(imagesOf(shot)), bad = [], ruledLines = []
    for (const m of movedProps(golden.places?.[name], propPlaces(shot.props))) bad.push(m)
    for (const [img, kind] of lineUp(want, [...now.keys()])) {
      if (kind !== 'both') { bad.push(`${img}: ${kind}`); continue }
      const cur = readPng(now.get(img))
      if (want[img] === hashOf(cur)) continue
      const f = path.join(dir, name, img + '.png')
      const rules = rulesFor(ruledFile, name, img, cur.w, cur.h),
        c = compare(readPng(fs.readFileSync(f)), cur, tol.n, rules.map(u => u.px)),
        pct = (100 * c.count) / (cur.w * cur.h)
      rules.forEach((u, k) => c.ruled && c.ruled[k] && ruledLines.push(`  ${img}: ruled: ${c.ruled[k]} px in ` +
        `[${u.rect}] (${u.why})`))
      const over = rules.map((u, k) => (u.maxPx !== undefined && c.ruled && c.ruled[k] > u.maxPx ? k : -1))
        .filter(k => k >= 0)
      for (const k of over) bad.push(`${img}: ruled ${c.ruled[k]} px in [${rules[k].rect}], over its maxPx ` +
        `${rules[k].maxPx} (${rules[k].why})`)
      if (!c.size && pct <= tol.pct && !over.length) {
        ruledLines.unshift(`  ${img}: within the tolerance: ${c.count} px (${pct.toFixed(3)} %)`)
        continue
      }
      bad.push(`${img}: differ ${c.size || `${c.count} px (${pct.toFixed(3)} %)`}`)
      const d = path.join(diffDir, name, img + '.png')
      fs.mkdirSync(path.dirname(d), { recursive: true })
      if (c.diff) fs.writeFileSync(d, writePng(c.diff))
    }
    if (!bad.length) same++
    const n = now.size + bad.filter(b => b.endsWith(': gone')).length
    console.log(`${name}: ${bad.length ? `${n - bad.length} of ${n} images equal` : `equal (${n} images)`}`)
    for (const b of bad) console.log('  ' + b)
    for (const l of ruledLines) console.log(l)
  }
  const gaps = sceneGaps(Object.keys(golden.scenes), Object.keys(shots))
  for (const g of gaps.missing) console.log(`${g}: recorded, not drawn in this run`)
  for (const g of gaps.extra) console.log(`${g}: drawn, not recorded`)
  const n = Object.keys(shots).length, gap = gaps.missing.length + gaps.extra.length
  console.log(`${same}/${n} scenes equal${same < n ? ', diff images in ' + diffDir : ''}` +
    (gap ? `; ${gaps.missing.length} recorded scene(s) not drawn, ${gaps.extra.length} drawn not recorded` : ''))
  return same === n && !gap
}

let o
try { o = options(process.argv.slice(2)); DOC = o.doc } catch (e) { console.error(e.message); process.exit(2) }
process.on('exit', cleanupNow)
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => cleanup().then(() => process.exit(130)))
for (const ev of ['uncaughtException', 'unhandledRejection'])
  process.on(ev, e => { console.error(e?.message || e); cleanup().then(() => process.exit(1)) })
tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'terrarium-golden-'))
let ok = false
try {
  if (!fs.existsSync(CHROME)) throw new Error('no Chrome at ' + CHROME)
  const [port, cdpPort] = [await freePort(), await freePort()], home = path.join(tmp, 'home')
  fs.mkdirSync(path.join(home, '.claude', 'projects'), { recursive: true })
  // Only what they need from this environment: nothing inherited can point them at real sessions or a real hub.
  const base = { PATH: process.env.PATH, HOME: home, TMPDIR: tmp }
  // TERRARIUM_CLAUDE: a path that is no program, so its usage probe (lib/usage.js findClaude) finds no `claude` to
  // run: the real CLI would sign in with the login Keychain, which a temp HOME does not hide
  const server = start(process.execPath, [path.join(ROOT, 'server.js')], { ...base, PORT: String(port),
    TERRARIUM_HUB: 'http://127.0.0.1:9', CLAUDE_DIR: path.join(home, '.claude', 'projects'),
    TERRARIUM_CLAUDE: path.join(tmp, 'no-claude') })
  const chrome = start(CHROME, ['--headless=new', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${tmp}/chrome`,
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update',
    '--use-mock-keychain', '--password-store=basic', '--disable-gpu', '--force-color-profile=srgb',
    '--hide-scrollbars', 'about:blank'], base, true)
  console.log(`server pid ${server.pid} on port ${port}, chrome pid ${chrome.pid} on port ${cdpPort}`)
  const url = `http://localhost:${port}/`
  const gone = p => p.done.then(() => { throw new Error(`${p.spawnfile} stopped: ${p.failed?.message || p.exitCode}`) })
  await Promise.race([until('the server', async () => (await fetch(url + 'web/main.js')).ok), gone(server)])
  const shots = await Promise.race([drawScenes(url, cdpPort, home), gone(server), gone(chrome)])
  ok = o.mode === 'record' ? record(o.dir, shots) : check(o.dir, shots, o.tol, o.ruled)
} catch (e) {
  console.error(e.message)
} finally {
  await cleanup()
}
process.exit(ok ? 0 : 1)
