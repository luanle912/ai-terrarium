// node tools/golden-hub.mjs --record <dir> | --check <dir> [--eval @file.js] [--tolerance <n/255>,<percent>]
// node tools/golden-hub.mjs --serve <agents> [--eval @file.js]   the same hub and island, left running to measure
// Golden images of the hub (GĐ6b Task 7): one island opened on the hub's 'one' view, with the layout a perf-frame eval
// script shows (tools/fixtures/*-eval.js, its __office.useLayout(doc), read as tools/golden.mjs --eval reads it) set
// as its owner's on the hub, or none (the default island). It starts its own dev hub (`node hub/server.js` on a free
// port, HUB_DEV_LOGIN, a temp database, HOME and TMPDIR, never port 4317 or ~/.claude-terrarium) and its own headless
// Chrome, and stops both by PID on every way out. On the hub: the owner signs in (/auth/dev), saves the layout
// (PUT /api/v1/me/layout, session + CSRF), pairs a machine and sends one packet (the scene's agents, idle and
// thinking); a viewer signs in and opens /i/<owner's island> in Chrome, which fetches that island's layout and builds
// it (web/world-layouts.js). Once the island is shown with its layout (or the default), the page's own loop is
// stopped and the island is stepped as tests/scene-oplog.mjs steps a scene: a fresh IslandScene, the clock standing
// still at the scene's start and moved by DT each of STEPS steps, Math.random seeded. Then, per scene:
//   scene    the island's canvas at k = 2 (as golden.mjs's scene: LW·2 × LH·2 of the island's own frame)
//   island   its bake, props/<x>,<y> each prop sprite of the bake (as golden.mjs)
//   view     the hub's own world canvas on the 'one' view (web/world-draw.js drawOne: the island at the screen's k,
//            at most its frame's kMax) after one more frame
// The 12 scenes of tests/scene-oplog.mjs (their moments and agent counts; the sleigh and the faller are the sky's
// and the page's, left out). --record writes the PNGs and hashes.json (`hub: true`) into <dir>; --check compares
// pixels as golden.mjs does. Against a base of the page's own (golden.mjs, no `hub` in hashes.json: the
// `hub-default ≈ base-m` check) the island's bake and its props are compared, which the layout alone decides; the
// scene canvas is compared and its count printed, never failed: its live parts are not the page's (the hub's islands
// draw no usage board, IslandScene.noUsage; their people come from the packet, not simulated ones; the dogs, ducks and
// critters walk their own dice, an IslandScene not drawing Math.random in a ClaudeOffice's order). The page's sky and
// boot pictures and the hub's view are left out.
import { spawn, execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { page, sleep, freezeClock } from './cdp.mjs'
import { SCENES, STEPS, DT, sceneName, startOf, mulberry32 } from '../tests/scene-oplog.mjs'
import { lineUp, sceneGaps, propKeys, propPlaces, movedProps } from './golden-keys.mjs'
import { readPng, writePng, hashOf, compare } from './golden-png.mjs'

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const ROOT = new URL('..', import.meta.url).pathname
const FONTS = ["bold 6px 'JetBrains Mono'", "400 12px 'JetBrains Mono'", "600 12px 'JetBrains Mono'",
  "400 12px 'Pixelify Sans'", "600 12px 'Pixelify Sans'", "700 12px 'Pixelify Sans'"]
// what a page base draws that the hub does not (its sky and its booted page), and what only the hub draws
const PAGE_ONLY = new Set(['back', 'front', 'boot', 'boot-back', 'boot-front']), HUB_ONLY = new Set(['view'])
const LIVE = 'scene' // against a page base: counted, not failed

function options(argv) {
  const o = { mode: null, dir: null, tol: { n: 0, pct: 0 }, doc: null, agents: 0 }
  for (let i = 0; i < argv.length; i += 2) {
    const [k, v] = [argv[i], argv[i + 1]]
    if (k === '--record' || k === '--check') { o.mode = k.slice(2); o.dir = v && path.resolve(v) }
    else if (k === '--serve') {
      o.mode = 'serve'
      o.agents = Math.min(32, Math.max(0, parseInt(v, 10) || 0))
    }
    else if (k === '--tolerance') {
      const m = /^(\d+)(?:\/255)?,(\d+(?:\.\d+)?)%?$/.exec(v || '')
      if (!m || +m[1] > 255 || +m[2] > 100) throw new Error('--tolerance takes <n/255>,<percent>, e.g. 2/255,0.1')
      o.tol = { n: +m[1], pct: +m[2] }
    } else if (k === '--eval') o.doc = docOf(fs.readFileSync(path.resolve((v || '').replace(/^@/, '')), 'utf8'))
    else throw new Error('unknown option ' + k)
  }
  if (o.mode === 'serve') return o
  if (!o.mode || !o.dir) throw new Error('usage: node tools/golden-hub.mjs --record <dir> | --check <dir> [..]')
  if (fs.existsSync(o.dir)) o.dir = fs.realpathSync(o.dir)
  if ((o.dir + '/').startsWith(ROOT)) throw new Error('keep the golden images out of the repo: ' + o.dir)
  const home = fs.realpathSync(os.homedir()), under = path.relative(home, o.dir)
  if (under && !under.startsWith('..') && /^\.claude/.test(under.split(path.sep)[0]))
    throw new Error('not under ~/.claude*: ' + o.dir)
  const ours = fs.existsSync(path.join(o.dir, 'hashes.json'))
  if (o.mode === 'check' && !ours) throw new Error('no hashes.json in ' + o.dir)
  if (o.mode === 'record' && !ours && fs.existsSync(o.dir) && fs.readdirSync(o.dir).length)
    throw new Error('not empty and not a golden directory (no hashes.json): ' + o.dir)
  if (o.mode === 'record' && ours && !JSON.parse(fs.readFileSync(path.join(o.dir, 'hashes.json'), 'utf8')).hub)
    throw new Error('a base of the page (golden.mjs), not the hub: never recorded over: ' + o.dir)
  return o
}

// The document an eval script shows (as tools/golden.mjs docOf).
function docOf(src) {
  let doc = null
  const office = { useLayout: d => (doc = d), setState() {}, setCam() {} }
  const box = { __office: office, setTimeout: f => f(), Promise, JSON, Math }
  box.window = box
  vm.runInNewContext(src, box)
  if (!doc) throw new Error('--eval: the script shows no document (__office.useLayout(doc))')
  return JSON.parse(JSON.stringify(doc))
}

// ---- processes, started here and stopped by their own PIDs ----
const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer().once('error', reject)
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)) })
})
async function until(what, ok, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) if (await ok().catch(() => false)) return
  throw new Error('timed out waiting for ' + what)
}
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
async function cleanup() {
  for (const p of started.filter(running)) kill(p, 'SIGTERM')
  await Promise.race([Promise.all(started.map(p => p.done)), sleep(5000)])
  cleanupNow()
}
function cleanupNow() {
  for (const p of started.filter(running)) kill(p, 'SIGKILL')
  try { if (tmp) fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) } catch {}
  if (tmp && !fs.existsSync(tmp)) tmp = null
}

// ---- the hub: accounts, the layout, a machine and its packet ----
async function devLogin(url, email) {
  const r = await fetch(`${url}/auth/dev?${new URLSearchParams({ email })}`, { redirect: 'manual' })
  if (r.status !== 302) throw new Error('dev login failed: ' + r.status)
  const sess = r.headers.getSetCookie().map(c => c.split(';')[0]).find(c => /^(__Host-)?tr_sess=/.test(c))
  const cfg = await (await fetch(`${url}/api/config`, { headers: { cookie: sess } })).json()
  return { cookie: sess, csrf: cfg.csrf, islandId: cfg.me.islandId }
}
const writeHeaders = (url, login, type = 'application/json') =>
  ({ cookie: login.cookie, origin: url, 'x-csrf-token': login.csrf, 'content-type': type })
async function pair(url, login) {
  const post = (p, body) => fetch(url + p, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body) })
  const s = await (await post('/api/v1/device/start', { name: 'Golden', os: 'macos', connector: '1.0.0' })).json()
  const ap = await fetch(url + '/device/approve', { method: 'POST',
    headers: { ...writeHeaders(url, login, 'application/x-www-form-urlencoded') },
    body: new URLSearchParams({ csrf: login.csrf, user_code: s.user_code, action: 'approve' }) })
  if (ap.status !== 200) throw new Error('approve failed: ' + ap.status)
  const t = await post('/api/v1/device/token', { device_code: s.device_code })
  if (t.status !== 200) throw new Error('token failed: ' + t.status)
  return (await t.json()).token
}
// n agents (at most the packet's 32), every other one thinking, keys fixed
const packet = (seq, n) => ({ v: 1, seq, vendors: ['claude'], agents: Array.from({ length: n }, (_, i) =>
  ({ key: (0xa000 + i).toString(16).padStart(16, '0'), state: i % 2 ? 'idle' : 'thinking' })) })
async function send(url, token, body) {
  const r = await fetch(url + '/api/v1/agents', { method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify(body) })
  if (r.status !== 200) throw new Error('packet refused: ' + r.status + ' ' + (await r.text()))
}

// ---- in the page ----
// Before the page's own scripts: the clock, the seed, the weather off; and the page's office, as it mounts, left
// running (its loop opens the island and follows the hub) but drawing no island, so what the modules keep from one
// drawing to the next (the falls' and the ducks' running phases, sprite caches) is a fresh page's when the tool draws.
const preload = s => `${freezeClock(startOf(s.at))}
Math.random = (${mulberry32})(${s.seed});
localStorage.setItem('ai-terrarium.weather', JSON.stringify({ mode: 'off', city: '' }));
Object.defineProperty(window, '__office', { configurable: true, get: () => window.__pageOffice,
  set: o => { window.__pageOffice = o; o.drawWorld = () => {} } });`
// Whether the island is open on the 'one' view with its scene, its layout settled (the owner's: 'ready'; none:
// 'default') and its agents in; the clock moved a little each time asked, for what waits on it.
const readyScript = (id, want, n) => `(() => {
  window.__clock.tick(100)
  const o = window.__office, w = o && o.world, sc = w && w.scenes.get(${JSON.stringify(id)})
  if (!sc || w.view !== 'one' || w.focus !== ${JSON.stringify(id)} || !o.worldLayouts)
    return 'view ' + (w && w.view) + ', ' + (sc ? 'a scene' : 'no scene')
  const st = o.worldLayouts.state(${JSON.stringify(id)})
  return (st === ${JSON.stringify(want)} && sc.raw.size === ${n}) || 'layout ' + st + ', agents ' + sc.raw.size
})()`
// The page's loop stopped, then in one go (nothing else of the page runs meanwhile): a fresh IslandScene on the
// island's sessions, stepped and drawn at k = 2, then the world canvas drawn once on the 'one' view.
const captureScript = (s, id) => `(async () => {
  await Promise.all(${JSON.stringify(FONTS)}.map(f => document.fonts.load(f)))
  await document.fonts.ready
  const o = window.__office, w = o.world, { IslandScene } = await import('/web/island-scene.js')
  const { SceneLayout } = await import('/web/scene-layout.js')
  o.frame = () => {}
  delete o.drawWorld
  const id = ${JSON.stringify(id)}, old = w.scenes.get(id)
  __clock.set(${startOf(s.at)})
  Math.random = (${mulberry32})(${s.seed})
  const moment = () => {
    o.computeMoment()
    if (o.look !== o.lastLook) o.seeLook()
    o.env = o.envNow()
    o.frameTheme = o.theme
  }
  const sc = new IslandScene(o, id)
  sc.sync([...old.raw.values()])
  w.scenes.set(id, sc)
  for (let i = 0; i < ${STEPS}; i++) {
    __clock.tick(${Math.round(DT * 1000)})
    moment()
    sc.frame(${DT})
  }
  moment()
  const t = ${(STEPS * DT).toFixed(2)}
  sc.lodK = 2
  sc.lod = 'full'
  sc.draw(t)
  // (the bake is kept by the island's own build: read with it the current scene)
  const png = c => c.toDataURL('image/png'), ic = sc.built ? SceneLayout.withBuilt(sc.built, () => sc.islandCache)
    : sc.islandCache
  const out = { scene: png(sc.canvas), island: png(ic.img), size: sc.built ? sc.built.frame : null,
    props: ic.props.map(p => ({ x: p.x, y: p.y, dx: p.dx, dy: p.dy, png: png(p.img) })) }
  w.oneR = null
  o.drawWorld(t, ${DT}, w.sw, w.sh)
  out.view = png(o.worldCanvas)
  out.lodK = sc.lodK
  return out
})()`

function imagesOf(shot) {
  const keys = propKeys(shot.props)
  return [['scene', shot.scene], ['island', shot.island], ...shot.props.map((q, i) => [keys[i], q.png]),
    ['view', shot.view]]
}

// The owner (its layout saved, a machine paired) and the viewer, signed in in Chrome: { token, id, p }.
async function setUp(url, cdpPort, doc) {
  const owner = await devLogin(url, 'owner@example.com'), viewer = await devLogin(url, 'viewer@example.com')
  if (doc) {
    const r = await fetch(url + '/api/v1/me/layout', { method: 'PUT', headers: writeHeaders(url, owner),
      body: JSON.stringify({ baseRev: 0, tab: 'golden', layout: doc }) })
    const b = await r.json().catch(() => null)
    if (r.status !== 200 || !b || !b.ok) throw new Error(`the layout was refused: ${r.status} ${JSON.stringify(b)}`)
  }
  const token = await pair(url, owner), id = owner.islandId
  const p = await page(cdpPort)
  await p.send('Network.enable')
  const [name, value] = viewer.cookie.split('=')
  await p.send('Network.setCookie', { name, value, url, httpOnly: true })
  return { token, id, p }
}

// --serve [agents]: the same hub and Chrome, set up the same way, the island's machine sending `agents` agents every
// 10 s, left running (Ctrl-C stops both) for tools/perf-frame.mjs against Chrome's port and /i/<id>.
async function serve(url, cdpPort, doc, n) {
  const { token, id, p } = await setUp(url, cdpPort, doc)
  p.close()
  let seq = 0
  await send(url, token, packet(++seq, n))
  setInterval(() => send(url, token, packet(++seq, n)).catch(e => console.error(e.message)), 10000)
  console.log(`serving: island ${id} with ${doc ? 'the layout' : 'no layout'} and ${n} agents; measure with\n` +
    `  node tools/perf-frame.mjs --port ${cdpPort} --url ${url}/i/${id} --at 2026-12-20T21:00:00\nCtrl-C stops.`)
  await new Promise(() => {})
}

async function drawScenes(url, cdpPort, doc) {
  const { token, id, p } = await setUp(url, cdpPort, doc)
  const browser = (await p.send('Browser.getVersion')).result
  await p.send('Emulation.setDeviceMetricsOverride', { width: 1512, height: 982, deviceScaleFactor: 2, mobile: false })
  const run = async expression =>
    (await p.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result
  const out = {}
  let seq = 0
  try {
    for (const s of SCENES) {
      await send(url, token, packet(++seq, s.agents))
      const pre = (await p.send('Page.addScriptToEvaluateOnNewDocument', { source: preload(s) })).result.identifier
      let r
      try {
        await p.send('Page.navigate', { url: `${url}/i/${id}?lang=vi` })
        let last = null
        await until(`island ${id} shown`, async () =>
          (last = (await run(readyScript(id, doc ? 'ready' : 'default', s.agents))).result.value) === true, 30000)
          .catch(e => { throw new Error(`${e.message} (${last}; ${p.errors.join(' | ') || 'no page error'})`) })
        r = await run(captureScript(s, id))
      } finally {
        await p.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: pre })
      }
      const ex = r.exceptionDetails
      if (ex) throw new Error(`${sceneName(s)}: ${ex.exception?.description || ex.text}`)
      const v = r.result.value, dec = u => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64')
      out[sceneName(s)] = { scene: dec(v.scene), island: dec(v.island), view: dec(v.view),
        props: v.props.map(q => ({ ...q, png: dec(q.png) })), lodK: v.lodK, frame: v.size }
      process.stdout.write('.')
    }
    process.stdout.write('\n')
    if (p.errors.length) throw new Error('page errors: ' + p.errors.join(' | '))
    return { browser, shots: out }
  } finally {
    p.close()
  }
}

function record(dir, { browser, shots }) {
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim()
  const hashes = { hub: true, commit, browser: browser.product, scenes: {}, places: {} }
  for (const f of ['hashes.json', 'diff', ...SCENES.map(sceneName)])
    fs.rmSync(path.join(dir, f), { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
  for (const [name, shot] of Object.entries(shots)) {
    hashes.scenes[name] = {}
    hashes.places[name] = propPlaces(shot.props)
    for (const [img, png] of imagesOf(shot)) {
      const f = path.join(dir, name, img + '.png')
      fs.mkdirSync(path.dirname(f), { recursive: true })
      fs.writeFileSync(f, png)
      hashes.scenes[name][img] = hashOf(readPng(png))
    }
    console.log(`${name}: ${Object.keys(hashes.scenes[name]).length} images (view at k ${shot.lodK})`)
  }
  fs.writeFileSync(path.join(dir, 'hashes.json'), JSON.stringify(hashes, null, 1) + '\n')
  console.log(`recorded ${Object.keys(shots).length} scenes in ${dir}`)
  return true
}

function check(dir, { browser, shots }, tol) {
  const golden = JSON.parse(fs.readFileSync(path.join(dir, 'hashes.json'), 'utf8')), diffDir = path.join(dir, 'diff')
  fs.rmSync(diffDir, { recursive: true, force: true })
  const ofPage = !golden.hub
  if (golden.browser !== browser.product)
    console.warn(`warning: recorded with ${golden.browser}, checked with ${browser.product}: pixels may differ`)
  if (ofPage) console.log('a base of the page: the island bake and props compared; the scene counted, not failed')
  let same = 0
  for (const [name, shot] of Object.entries(shots)) {
    if (!golden.scenes[name]) continue
    const want = golden.scenes[name], now = new Map(imagesOf(shot)), bad = [], notes = []
    for (const m of movedProps(golden.places?.[name], propPlaces(shot.props))) bad.push(m)
    let n = 0
    for (const [img, kind] of lineUp(want, [...now.keys()])) {
      if (ofPage && (PAGE_ONLY.has(img) || HUB_ONLY.has(img))) continue
      n++
      if (kind !== 'both') { bad.push(`${img}: ${kind}`); continue }
      const cur = readPng(now.get(img))
      if (want[img] === hashOf(cur)) continue
      const c = compare(readPng(fs.readFileSync(path.join(dir, name, img + '.png'))), cur, tol.n),
        pct = (100 * c.count) / (cur.w * cur.h)
      if (ofPage && img === LIVE) {
        notes.push(`  ${img}: ${c.size || `${c.count} px (${pct.toFixed(3)} %)`} differ (live parts: not failed)`)
        continue
      }
      if (!c.size && pct <= tol.pct) {
        notes.push(`  ${img}: within the tolerance: ${c.count} px (${pct.toFixed(3)} %)`)
        continue
      }
      bad.push(`${img}: differ ${c.size || `${c.count} px (${pct.toFixed(3)} %)`}`)
      const d = path.join(diffDir, name, img + '.png')
      fs.mkdirSync(path.dirname(d), { recursive: true })
      if (c.diff) fs.writeFileSync(d, writePng(c.diff))
    }
    if (!bad.length) same++
    console.log(`${name}: ${bad.length ? `${n - bad.length} of ${n} images equal` : `equal (${n} images)`}`)
    for (const b of bad) console.log('  ' + b)
    for (const l of notes) console.log(l)
  }
  const gaps = sceneGaps(Object.keys(golden.scenes), Object.keys(shots))
  for (const g of gaps.missing) console.log(`${g}: recorded, not drawn in this run`)
  for (const g of gaps.extra) console.log(`${g}: drawn, not recorded`)
  const n = Object.keys(shots).length, gap = gaps.missing.length + gaps.extra.length
  console.log(`${same}/${n} scenes equal${same < n ? ', diff images in ' + diffDir : ''}`)
  return same === n && !gap
}

let o
try { o = options(process.argv.slice(2)) } catch (e) { console.error(e.message); process.exit(2) }
process.on('exit', cleanupNow)
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => cleanup().then(() => process.exit(130)))
for (const ev of ['uncaughtException', 'unhandledRejection'])
  process.on(ev, e => { console.error(e?.message || e); cleanup().then(() => process.exit(1)) })
tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'terrarium-golden-hub-'))
let ok = false
try {
  if (!fs.existsSync(CHROME)) throw new Error('no Chrome at ' + CHROME)
  const [port, cdpPort] = [await freePort(), await freePort()], home = path.join(tmp, 'home')
  if (port === 4317 || cdpPort === 4317) throw new Error('port 4317 is the live server: try again')
  fs.mkdirSync(home)
  const base = { PATH: process.env.PATH, HOME: home, TMPDIR: tmp }
  const url = `http://127.0.0.1:${port}`
  const hub = start(process.execPath, [path.join(ROOT, 'hub', 'server.js')], { ...base, HUB_PUBLIC_URL: url,
    HUB_ALLOWED_DOMAINS: 'example.com', HUB_OWNER_EMAILS: 'boss@example.com', HUB_DEV_LOGIN: '1',
    HUB_SECRET_KEY: crypto.randomBytes(32).toString('base64'), HUB_DB: path.join(tmp, 'hub.sqlite'),
    HUB_PORT: String(port), HUB_HOST: '127.0.0.1' })
  // (pictures in software, as golden.mjs draws them; measuring on the GPU, as the perf procedure's Chrome does)
  const pixels = o.mode === 'serve' ? [] : ['--disable-gpu', '--force-color-profile=srgb']
  const chrome = start(CHROME, ['--headless=new', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${tmp}/chrome`,
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update',
    '--use-mock-keychain', '--password-store=basic', ...pixels, '--hide-scrollbars', 'about:blank'], base, true)
  console.log(`hub pid ${hub.pid} on port ${port}, chrome pid ${chrome.pid} on port ${cdpPort}`)
  const gone = p => p.done.then(() => { throw new Error(`${p.spawnfile} stopped: ${p.failed?.message || p.exitCode}`) })
  await Promise.race([until('the hub', async () => (await fetch(url + '/healthz')).status < 500), gone(hub)])
  if (o.mode === 'serve') await Promise.race([serve(url, cdpPort, o.doc, o.agents), gone(hub), gone(chrome)])
  const shots = await Promise.race([drawScenes(url, cdpPort, o.doc), gone(hub), gone(chrome)])
  ok = o.mode === 'record' ? record(o.dir, shots) : check(o.dir, shots, o.tol)
} catch (e) {
  console.error(e.message)
} finally {
  await cleanup()
}
process.exit(ok ? 0 : 1)
