'use strict'
// `terrarium connect`, `disconnect` and `uninstall`: switch this machine between local mode (the island on this
// machine, as before) and hub mode (the island lives on the hub; this machine only publishes) (GĐ6c, spec A2.3-A2.5).
//   connect(deps, { hub, yes, vendors, noHooks, noStart, onStart, shouldStop, onFail }) -> Promise<exit code>
//   disconnect(deps, { removeHooks }) -> Promise<exit code>
//   uninstall(deps) -> Promise<exit code>
//   deps = { dir, home, repoRoot, execPath, env, fetch, log, ask, openBrowser, sleep, run, now, launchd, freePort, probe }
//     ask(question) -> Promise<answer | null> (null: no terminal); launchd: { install, remove, state } (lib/launchd.js,
//     Task 3): when it is missing, the background job steps are skipped. Every write goes under deps.dir / deps.home.
// connect's steps run in order and each one finishes before the next; a step that fails says so and stops there,
// keeping what the steps before it did, so running connect again carries on. No part of any token or secret is
// ever printed.
const fs = require('fs'), path = require('path'), os = require('os'), net = require('net'), crypto = require('crypto')
const cfgLib = require('./terrarium-config.js')
const { clean, validHubUrl, readConfig, writeConfig, configState, DEFAULT_HUB } = cfgLib

const HEX64 = /^[0-9a-f]{64}$/i
const YES = /^y(es)?$/i
const ME_TIMEOUT_MS = 10000
// what disconnect takes out of config.json (deviceSecret stays: local mode and a later connect use the same keys)
const HUB_FIELDS = ['hub', 'token', 'viewToken', 'deviceId', 'islandId', 'islandName', 'accountSecret', 'viewPort', 'revoked']
const LAYOUT_FILE = 'island-layout.json'
// what a new pairing keeps from the config before it (publisher.join writes config.json whole)
const KEEP_ON_PAIR = ['viewPort', 'layoutExported', 'app']

// 'hub' or 'local'. A config with a token and no mode (paired in GĐ6a) is in hub mode.
function modeOf(cfg) {
  if (!cfg || typeof cfg !== 'object') return 'local'
  if (cfg.mode === 'hub' || cfg.mode === 'local') return cfg.mode
  return typeof cfg.token === 'string' && cfg.token ? 'hub' : 'local'
}

// A free loopback port: bind port 0 on 127.0.0.1, read it, close.
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer()
    s.unref()
    s.on('error', reject)
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)) })
  })
}

// The terminal's question: the line typed, or null when there is no terminal.
function terminalAsk({ stdin = process.stdin, isTTY = !!process.stdin.isTTY, log = console.log } = {}) {
  if (!isTTY) return async () => null
  return async (q) => { log(q); return require('./hooks/cli.js').readAnswer(stdin) }
}

function withDefaults(d = {}) {
  const home = d.home || os.homedir()
  const log = d.log || console.log
  return {
    home, log, dir: d.dir || cfgLib.configDir(home), repoRoot: d.repoRoot || path.join(__dirname, '..'),
    execPath: d.execPath || require('./hooks/install.js').stableNodePath(), env: d.env || process.env,
    fetch: d.fetch || globalThis.fetch, ask: d.ask || terminalAsk({ stdin: d.stdin, isTTY: d.isTTY ?? !!process.stdin.isTTY, log }),
    openBrowser: d.openBrowser, sleep: d.sleep, run: d.run, now: d.now || Date.now, launchd: d.launchd || null,
    freePort: d.freePort || freePort, probe: d.probe,
  }
}

const trimHub = (u) => String(u).replace(/\/+$/, '')

// GET <hub>/api/v1/device/me with the machine token: { islandName } when it answers 200, 'unknown' when it answers
// 401/403 (the hub no longer knows the token: pair again), 'unreachable' for anything else (network error, timeout,
// 5xx…: the token may well be fine, so connect stops rather than pairing a second device). It changes nothing on the
// hub; an empty packet is never used to probe (seq 0 from a new process would clear the agents on the island and put
// the running background process on standby).
async function deviceMe(hub, token, doFetch) {
  try {
    const res = await doFetch(hub + '/api/v1/device/me', {
      method: 'GET', headers: { authorization: 'Bearer ' + token }, redirect: 'manual',
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ME_TIMEOUT_MS) : undefined,
    })
    if (res.status === 401 || res.status === 403) return 'unknown'
    if (res.status !== 200) return 'unreachable'
    let b = null
    try { b = await res.json() } catch {}
    return { islandName: b && typeof b.islandName === 'string' ? b.islandName.slice(0, 64) : null }
  } catch { return 'unreachable' }
}

// connect's last step: after starting the background job, up to ~5 s (every 500 ms) for the server to answer on its
// control port, so the status printed next shows it running. probe() -> truthy once it answers.
const WAIT_SERVER_MS = 5000, WAIT_SERVER_EVERY_MS = 500
async function waitForServer(probe, sleep, now) {
  const end = now() + WAIT_SERVER_MS
  for (let i = 0; i <= WAIT_SERVER_MS / WAIT_SERVER_EVERY_MS; i++) {
    try { if (await probe()) return true } catch {}
    if (now() >= end || i === WAIT_SERVER_MS / WAIT_SERVER_EVERY_MS) return false
    await sleep(WAIT_SERVER_EVERY_MS)
  }
  return false
}

function hooksCtx(d, repoRoot, execPath, ask) {
  return { home: d.home, dir: d.dir, env: d.env, log: d.log, repoRoot, execPath, ask, isTTY: false, stdin: null }
}

// Step 6: a local island that is not the default (island-layout.json with a layout, lib/layout-store.js; null or no
// file is the default) is copied to ~/Downloads/terrarium-layout.json, or -2, -3 … (an existing file is never
// overwritten), once: config.layoutExported keeps the copied bytes' sha256, so the same layout is not copied again.
function exportLayout(d, hub) {
  let bytes
  try { bytes = fs.readFileSync(path.join(d.dir, LAYOUT_FILE)) } catch { return }
  let doc = null
  try { doc = JSON.parse(bytes.toString('utf8')) } catch {}
  if (!doc || typeof doc !== 'object' || !doc.layout || typeof doc.layout !== 'object') return
  const sum = crypto.createHash('sha256').update(bytes).digest('hex')
  const cfg = readConfig(d.dir, d.log) || {}
  if (cfg.layoutExported === sum) return
  const dl = path.join(d.home, 'Downloads')
  fs.mkdirSync(dl, { recursive: true })
  let file = null
  for (let n = 1; !file; n++) {
    const p = path.join(dl, n === 1 ? 'terrarium-layout.json' : `terrarium-layout-${n}.json`)
    try { fs.writeFileSync(p, bytes, { flag: 'wx', mode: 0o600 }); file = p } catch (e) { if (e.code !== 'EEXIST' || n > 999) throw e }
  }
  writeConfig(d.dir, { ...cfg, layoutExported: sum })
  d.log(`Your local layout was saved to ${clean(file)}. Import it at ${clean(hub)}/build`)
}

async function connect(deps, opts = {}) {
  const d = withDefaults(deps), log = d.log
  const fail = (line, raw) => {
    log(line)
    if (typeof opts.onFail === 'function') { try { opts.onFail(String(raw || line)) } catch {} }
    return 1
  }
  // 1. the hub, said before anything is written
  let cfg = readConfig(d.dir, log)
  const pairedHub = cfg && modeOf(cfg) === 'hub' && typeof cfg.hub === 'string' ? cfg.hub : null
  const hub = trimHub(opts.hub || pairedHub || d.env.TERRARIUM_HUB || DEFAULT_HUB)
  log(`Hub: ${clean(hub)}`)
  if (!validHubUrl(hub)) return fail('The hub URL must be https:// (or http://localhost for local testing). Nothing changed.')
  if (!opts.yes) {
    const a = await d.ask(`Connect this machine to ${clean(hub)}? [y/N]`)
    if (a === null || a === undefined) return fail('Not a terminal: nothing changed. Re-run with --yes to connect.')
    if (!YES.test(String(a).trim())) return fail('Nothing changed.')
  }
  // 2. the stable copy of the app (lib/app-install.js)
  const appLib = require('./app-install.js')
  let app
  try {
    const st = appLib.appState(d.dir, { from: d.repoRoot })
    if (st === 'current' || st === 'newer') {
      app = appLib.appInfo(d.dir, { execPath: d.execPath })
      log(st === 'newer' ? `App: keeping the newer ${clean(app.version)} in ${clean(app.dir)}` : `App: ${clean(app.version)} in ${clean(app.dir)}`)
    } else {
      app = appLib.installApp(d.dir, { from: d.repoRoot, execPath: d.execPath })
      log(`App: installed ${clean(app.version)} in ${clean(app.dir)}`)
    }
  } catch (e) { return fail(`App: could not install (${clean(e.message)}). Nothing else changed.`, e.message) }
  // A Leave on the page (opts.shouldStop) can land while a step awaits: from then on nothing more is written or started.
  const stopped = () => { try { return typeof opts.shouldStop === 'function' && !!opts.shouldStop() } catch { return false } }
  const cancelled = () => fail('Cancelled: nothing more changed.', 'cancelled')
  // 3. pairing, unless the hub still knows this machine's token (only ever asked of the hub it was paired with); a hub
  // that cannot be asked stops here, the config as it was (pairing again would add a second device on the hub)
  cfg = readConfig(d.dir, log)
  const known = cfg && configState(cfg) === 'paired' && !cfg.revoked && trimHub(cfg.hub) === hub ? await deviceMe(hub, cfg.token, d.fetch) : 'unknown'
  if (known === 'unreachable') return fail('Could not reach the hub; run terrarium connect again', 'hub_unreachable')
  const me = known === 'unknown' ? null : known
  if (me) log(`Already connected to island "${clean(me.islandName || cfg.islandName || '')}"`)
  else {
    // what this machine had before is written together with the new token (a crash right after pairing loses nothing)
    const keep = {}
    if (cfg) for (const k of KEEP_ON_PAIR) if (cfg[k] !== undefined) keep[k] = cfg[k]
    try {
      await require('./publisher.js').join(hub, { fetch: d.fetch, log, openBrowser: d.openBrowser, sleep: d.sleep, dir: d.dir,
        onStart: opts.onStart, shouldStop: opts.shouldStop, keep,
        deviceSecret: cfg && typeof cfg.deviceSecret === 'string' && HEX64.test(cfg.deviceSecret) ? cfg.deviceSecret : undefined })
    } catch (e) { return fail(`Pairing failed: ${clean(e.message)}`, e.message) }
  }
  if (stopped()) return cancelled()
  // 4. hub mode: deviceSecret and the view-only port kept when there are some, the app recorded (Task 3 runs it)
  try {
    cfg = readConfig(d.dir, log) || {}
    if (typeof cfg.deviceSecret !== 'string' || !HEX64.test(cfg.deviceSecret)) cfg.deviceSecret = crypto.randomBytes(32).toString('hex')
    if (!Number.isInteger(cfg.viewPort) || cfg.viewPort < 1 || cfg.viewPort > 65535) cfg.viewPort = await d.freePort()
    if (stopped()) return cancelled()
    if (me && me.islandName) cfg.islandName = me.islandName
    cfg.app = app
    cfg.mode = 'hub'
    writeConfig(d.dir, cfg)
  } catch (e) { return fail(`Config: could not write (${clean(e.message)})`, e.message) }
  // 5. hooks for the agents found here, with the hooks screen and its question (lib/hooks/cli.js), from the app copy
  if (!opts.noHooks) {
    let declined = false
    const ask = async (q) => { const a = await d.ask(q); if (!YES.test(String(a ?? '').trim())) declined = true; return a }
    const argv = ['hooks', 'install', ...(opts.vendors || []).flatMap((v) => ['--vendor', v]), ...(opts.yes ? ['--yes'] : [])]
    const code = await require('./hooks/cli.js').runHooksCommand(argv, hooksCtx(d, app.dir, app.node, ask))
    if (code !== 0) log(declined ? 'Hooks not installed: agents are shown from transcripts only.'
      : 'Some hooks were not installed (see above): agents without hooks are shown from transcripts only. Run: terrarium hooks install')
  }
  // 6. the local island, for importing on the hub
  try { exportLayout(d, hub) } catch (e) { return fail(`Layout: could not save a copy (${clean(e.message)}); it stays in ${clean(path.join(d.dir, LAYOUT_FILE))}`, e.message) }
  // 7. the background job, then a moment for it to answer
  if (stopped()) return cancelled()
  if (!opts.noStart && d.launchd) {
    try {
      await d.launchd.install({ home: d.home, node: app.node, script: path.join(app.dir, 'server.js'), run: d.run })
      log('Background: started')
    } catch (e) { return fail(`Background: could not start (${clean(e.message)}). Run terrarium connect again.`, e.message) }
    const probe = d.probe || (() => cfgLib.probeServer(d.dir, +d.env.PORT || 4317))
    await waitForServer(probe, d.sleep || ((ms) => new Promise((r) => setTimeout(r, ms))), d.now)
  }
  // 8. where things stand
  await cfgLib.runCommand(['status'], { dir: d.dir, log, home: d.home, env: d.env, repoRoot: app.dir, launchd: d.launchd, run: d.run })
  return 0
}

async function disconnect(deps, opts = {}) {
  const d = withDefaults(deps), log = d.log
  let code = 0
  // 1. the background job
  if (d.launchd) {
    try { await d.launchd.remove({ home: d.home, run: d.run }) } catch (e) { log(`Background: could not stop (${clean(e.message)})`); code = 1 }
  }
  // 2. the machine token retired on the hub
  const cfg = readConfig(d.dir, log)
  if (cfg && cfg.revoked) log('This device was already removed on the hub.')
  else if (cfg && typeof cfg.token === 'string' && cfg.token && !validHubUrl(cfg.hub)) {
    // no hub it may be sent to: the token only leaves this machine's config
    const where = typeof cfg.hub === 'string' && cfg.hub ? `at ${clean(trimHub(cfg.hub))}/me` : "on your hub's /me page"
    log(`Removed the machine token on this machine only; check that this device is gone ${where}`)
  }
  else if (cfg && typeof cfg.token === 'string' && cfg.token) {
    const r = await require('./publisher.js').revokeSelf(cfg.hub, cfg.token, { fetch: d.fetch })
    if (r === 'ok') log('Revoked this device on the hub.')
    else if (r === 'gone') log('This device was already removed on the hub.')
    else log(`Could not reach the hub. Revoke this machine at ${clean(trimHub(cfg.hub))}/me`)
  }
  // 3. every hub secret out of the config, deviceSecret kept
  if (cfg) {
    const next = { ...cfg }
    for (const k of HUB_FIELDS) delete next[k]
    next.mode = 'local'
    try { writeConfig(d.dir, next) } catch (e) { log(`Config: could not write (${clean(e.message)})`); return 1 }
  }
  // Remove stale view-url so the wallpaper app returns to local mode on its next poll
  // even if launchctl bootout killed the daemon immediately or the daemon was not running.
  try {
    const viewUrlFile = path.join(d.dir, 'view-url')
    const st = fs.lstatSync(viewUrlFile)
    if (!st.isSymbolicLink() && !st.isDirectory()) fs.unlinkSync(viewUrlFile)
  } catch (e) { if (!e || e.code !== 'ENOENT') {} }
  // 4. the hooks stay (local mode uses them) unless asked
  if (opts.removeHooks) {
    const c = await require('./hooks/cli.js').runHooksCommand(['hooks', 'uninstall'], hooksCtx(d, d.repoRoot, d.execPath))
    if (c) code = c
  }
  log('This machine is in local mode')
  return code
}

async function uninstall(deps) {
  const d = withDefaults(deps), log = d.log
  let code = await disconnect(d, {})
  // An agent whose file could not be cleaned (not valid JSON, not writable…) still runs <dir>/bin/terrarium-hook.js
  // on every event: bin stays then, or each of its hooks would fail. The skipped agents are named.
  const skipped = []
  const hctx = { ...hooksCtx(d, d.repoRoot, d.execPath), log: (m) => { const l = String(m); if (/: skipped - /.test(l)) skipped.push(l); log(l) } }
  const c = await require('./hooks/cli.js').runHooksCommand(['hooks', 'uninstall'], hctx)
  const keepBin = c !== 0
  if (c && !code) code = c
  for (const name of ['app', 'app.new', 'app.old', 'bin', 'run']) {
    if (name === 'bin' && keepBin) continue
    try { fs.rmSync(path.join(d.dir, name), { recursive: true, force: true }) } catch (e) { log(`Could not remove ${clean(path.join(d.dir, name))}: ${clean(e.message)}`); code = 1 }
  }
  if (keepBin) {
    const who = skipped.map((l) => l.split(': ')[0])
    log(`Kept ${clean(path.join(d.dir, 'bin'))}: ${who.length ? who.join(', ') : 'an agent'} still holds terrarium hooks (see above).`
      + ' Fix that file, then run terrarium uninstall again.')
    return 1
  }
  log(`Removed the app, the hook program and the background files. Kept ${clean(path.join(d.dir, 'config.json'))} and your layout files.`)
  return code
}

const USAGE = 'usage: terrarium connect [--hub <url>] [--yes] [--no-hooks] [--no-start] [--vendor <id>]...'
  + ' | terrarium join <hub-url> | terrarium disconnect [--remove-hooks] | terrarium uninstall'

// The command line of the five commands; join <hub> is connect --hub <hub>, leave is disconnect.
async function runModeCommand(argv, deps = {}) {
  const [cmd, ...rest] = argv
  const log = deps.log || console.log
  const bad = (why) => { log(`${cmd}: ${clean(why)}`); log(USAGE); return 2 }
  if (cmd === 'connect' || cmd === 'join') {
    const o = { vendors: [] }
    let args = rest
    if (cmd === 'join') {
      if (!rest[0] || rest[0].startsWith('--')) return bad('needs a hub URL')
      o.hub = rest[0]; args = rest.slice(1)
    }
    for (let i = 0; i < args.length; i++) {
      const a = args[i]
      if (a === '--hub' && cmd === 'connect') { if (!args[i + 1]) return bad('--hub needs a URL'); o.hub = args[++i] }
      else if (a === '--yes') o.yes = true
      else if (a === '--no-hooks') o.noHooks = true
      else if (a === '--no-start') o.noStart = true
      else if (a === '--vendor') { if (!args[i + 1]) return bad('--vendor needs an id'); o.vendors.push(args[++i]) }
      else return bad('unknown option ' + a)
    }
    return connect(deps, o)
  }
  if (cmd === 'disconnect' || cmd === 'leave') {
    const removeHooks = rest.includes('--remove-hooks')
    const other = rest.find((a) => a !== '--remove-hooks')
    if (other !== undefined) return bad('unknown option ' + other)
    return disconnect(deps, { removeHooks })
  }
  if (cmd === 'uninstall') return rest.length ? bad('takes no arguments') : uninstall(deps)
  return null
}

module.exports = { connect, disconnect, uninstall, runModeCommand, modeOf, freePort, HUB_FIELDS }
