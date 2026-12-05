'use strict'
// Local terrarium config (~/.claude-terrarium/config.json) and the server.js subcommands.
const fs = require('fs'), path = require('path'), os = require('os')

const FILE = 'config.json'
// The hub `terrarium connect` and the page's Join use when none is named (TERRARIUM_HUB overrides it).
const DEFAULT_HUB = 'https://terrarium.openlabs.click'

function configDir(home) { return path.join(home || os.homedir(), '.claude-terrarium') }

// Tighten permissions if they are looser than 0700 (dir) / 0600 (file). A symbolic link is left alone (lstat, never
// followed): chmod would change what it points to, which may lie outside the config dir.
function repairModes(dir, file, warn) {
  for (const [p, want] of [[dir, 0o700], [file, 0o600]]) {
    try {
      const st = fs.lstatSync(p)
      if (st.isSymbolicLink()) continue
      const cur = st.mode & 0o777
      if (cur & ~want & 0o777) { fs.chmodSync(p, want); warn(`terrarium: tightened ${p} from ${cur.toString(8)} to ${want.toString(8)}`) }
    } catch {}
  }
}

function readConfig(dir, log) {
  const file = path.join(dir, FILE)
  let raw
  try { raw = fs.readFileSync(file, 'utf8') } catch { return null }
  repairModes(dir, file, log || (() => {}))
  try { const c = JSON.parse(raw); return c && typeof c === 'object' ? c : null } catch { return null }
}

function writeConfig(dir, cfg) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  try { fs.chmodSync(dir, 0o700) } catch {}
  const file = path.join(dir, FILE), tmp = path.join(dir, `.${FILE}.${process.pid}.tmp`)
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 })
  fs.chmodSync(tmp, 0o600)
  fs.renameSync(tmp, file)
}

function validHubUrl(url) {
  if (typeof url !== 'string') return false
  let u
  try { u = new URL(url) } catch { return false }
  if (u.username || u.password) return false
  if (u.protocol === 'https:') return !!u.hostname
  return u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')
}

// Strip terminal control characters (C0, DEL, C1) from anything that did not come from our own code.
const clean = (v) => String(v).replace(/[\x00-\x1f\x7f-\x9f]/g, '')

const HEX64 = /^[0-9a-f]{64}$/i

// 'paired' (a config this version publishes with: {hub, token, viewToken, deviceId, islandId, islandName,
// accountSecret, deviceSecret}, with mode 'hub' or, paired in GĐ6a, no mode), 'local' (mode 'local': terrarium
// disconnect, nothing is published), 'old' (written by a version before GĐ6, with salt / share / projects, or broken:
// the machine has to join again) or 'none'.
function configState(cfg) {
  if (!cfg || typeof cfg !== 'object') return 'none'
  if (cfg.mode === 'local') return 'local'
  const ok = validHubUrl(cfg.hub) && typeof cfg.token === 'string' && !!cfg.token &&
    typeof cfg.deviceSecret === 'string' && HEX64.test(cfg.deviceSecret) &&
    typeof cfg.accountSecret === 'string' && HEX64.test(cfg.accountSecret)
  return ok ? 'paired' : 'old'
}
const JOIN_AGAIN = 'This machine was paired by an older version; run: server.js join <hub-url>'

// GET <path> of the running server on 127.0.0.1:<port> with the install secret: {status, body} or null (no server,
// no answer within 3 s). Never prints the secret.
function askServer(port, secret, p) {
  return new Promise((resolve) => {
    const req = require('http').request({ host: '127.0.0.1', port, method: 'GET', path: p, timeout: 3000,
      headers: { host: `localhost:${port}`, [require('./local-auth.js').HEADER]: secret } }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (d) => { if (body.length < 4 * 1024 * 1024) body += d })
      res.on('end', () => resolve({ status: res.statusCode, body }))
    })
    req.on('timeout', () => req.destroy(new Error('timed out')))
    req.on('error', () => resolve(null))
    req.end()
  })
}
// Whether the server on the control port answers at all (any status), with this install's secret; false with no secret.
async function probeServer(dir, port) {
  const secret = require('./local-auth.js').readSecret(dir)
  return !!secret && !!(await askServer(port, secret, '/api/publisher'))
}
const jsonOf = (r) => { try { return r && r.status === 200 ? JSON.parse(r.body) : null } catch { return null } }

// The publisher's state (lib/publisher.js) in the words of `terrarium status`.
function sendWord(p) {
  if (!p) return 'unknown'
  if (p.state === 'revoked') return 'unauthorized'
  // a 429 keeps the publisher's state (the page shows it as is): slow_down while its Retry-After wait is still ahead
  // (lastErr stays after a later success, so nextRetryAt in the future is what says the wait is on)
  if (p.lastErr && p.lastErr.code === 'rate_limited' && Number.isFinite(p.nextRetryAt) && p.nextRetryAt > Date.now()) return 'slow_down'
  if (p.state === 'offline') return 'backoff'
  if (p.state === 'private') return 'sending (the island is private on the hub)'
  if (p.state === 'paused') return 'paused (sign in to the hub again)'
  return clean(p.state)
}
const when = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : 'never')

// `terrarium status`: mode, hub, island, what the running server sends and when it last got through, its agents per
// vendor, each vendor's hooks, the LaunchAgent, the app and the hub's minConnector. Reads config.json and asks the
// server on the control port; never prints a token, secret or any part of one.
async function status(cfg, st, deps, dir, log) {
  if (st === 'old') { log(JOIN_AGAIN); return 0 }
  const hub = st === 'paired'
  const env = deps.env || process.env, home = deps.home || os.homedir()
  if (!hub) { log('Mode: local'); log('Not joined to any hub.') }
  else {
    log('Mode: hub')
    log(`hub: ${clean(cfg.hub)}`)
    if (typeof cfg.islandName === 'string' && cfg.islandName) log(`island: ${clean(cfg.islandName)}`)
  }
  const port = deps.port || +env.PORT || 4317
  const secret = require('./local-auth.js').readSecret(dir)
  const raw = secret ? await askServer(port, secret, '/api/publisher') : null
  const pub = jsonOf(raw)
  const snap = pub ? jsonOf(await askServer(port, secret, '/snapshot')) : null
  if (hub) {
    const word = pub ? sendWord(pub) : cfg.revoked ? 'unauthorized' : null
    if (word) log(`send: ${word}`)
    if (pub) log(`last sent: ${when(pub.lastOkAt)}`)
    if (word === 'unauthorized') log('Run: terrarium connect')
  }
  if (!secret) log('server: no install secret yet (not started?)')
  else if (!raw) log(`server: not answering on port ${port} (not running?)`)
  else if (raw.status === 401 || raw.status === 403) log(`server: port ${port} refused the request (the install secret does not match; run terrarium open?)`)
  else if (!pub) log(`server: port ${port} answered ${raw.status}`)
  else {
    const n = {}
    for (const s of (snap && Array.isArray(snap.sessions) ? snap.sessions : [])) {
      const v = s && typeof s.vendor === 'string' && s.vendor ? clean(s.vendor).slice(0, 20) : 'claude'
      n[v] = (n[v] || 0) + 1
    }
    log(`agents: ${Object.keys(n).length ? Object.entries(n).map(([v, c]) => `${v} ${c}`).join(', ') : 'none'}`)
  }
  try {
    const hooks = require('./hooks/cli.js').hookStates({ home, env, repoRoot: deps.repoRoot || path.join(__dirname, '..') })
    log(`hooks: ${hooks.map((h) => `${h.label} ${h.state}`).join(', ')}`)
  } catch {}
  if (deps.launchd && typeof deps.launchd.state === 'function') {
    let ls = 'unknown'
    try { ls = await deps.launchd.state({ home, run: deps.run }) } catch {}
    log(`LaunchAgent: ${clean(ls)}`)
  }
  const app = cfg && cfg.app && typeof cfg.app.version === 'string' ? clean(cfg.app.version) : null
  log(`app: ${app || 'not installed'}`)
  if (pub && typeof pub.minConnector === 'string') log(`hub minConnector: ${clean(pub.minConnector)}`)
  return 0
}

// The hub-mode half of `terrarium doctor`: the app copy, the LaunchAgent (its plist runs <dir>/app/server.js with a
// node that still runs), GET <hub>/healthz, and the clock against the hub's Date header. Lines 'ok …' / 'problem …'.
async function hubDoctor(cfg, deps, dir, log) {
  const lines = []
  const ok = (m) => lines.push('ok ' + m), problem = (m) => lines.push('problem ' + m)
  const home = deps.home || os.homedir(), repoRoot = deps.repoRoot || path.join(__dirname, '..')
  let app = 'missing'
  try { app = require('./app-install.js').appState(dir, { from: repoRoot }) } catch {}
  if (app === 'current' || app === 'newer') ok(`app: ${app} in ${clean(path.join(dir, 'app'))}`)
  else problem(`app: ${app} (run: terrarium connect)`)
  const L = require('./launchd.js')
  let plist = null
  try { plist = fs.readFileSync(L.plistPath(home), 'utf8') } catch {}
  if (plist === null) problem('LaunchAgent: no plist (run: terrarium connect)')
  else {
    const XML = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
    const args = [...(/<key>ProgramArguments<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(plist) || ['', ''])[1].matchAll(/<string>([^<]*)<\/string>/g)]
      .map((m) => m[1].replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => XML[e]))
    const [node, script] = args, want = path.join(dir, 'app', 'server.js')
    if (script === want) ok(`LaunchAgent: runs ${clean(want)}`)
    else problem(`LaunchAgent: runs ${clean(script || 'nothing')}, not ${clean(want)} (run: terrarium connect)`)
    const r = node ? require('child_process').spawnSync(node, ['--version'], { encoding: 'utf8', timeout: 5000 }) : null
    if (r && r.status === 0) ok(`LaunchAgent node: ${clean(node)} (${clean(String(r.stdout).trim())})`)
    else problem(`LaunchAgent node: ${clean(node || 'none')} does not run (run: terrarium connect)`)
    if (deps.launchd && typeof deps.launchd.state === 'function') {
      let ls = 'unknown'
      try { ls = await deps.launchd.state({ home, run: deps.run }) } catch {}
      if (ls === 'loaded') ok('LaunchAgent: loaded'); else problem(`LaunchAgent: ${clean(ls)} (run: terrarium connect)`)
    }
  }
  const doFetch = deps.fetch || globalThis.fetch, now = deps.now || Date.now
  const url = String(cfg.hub).replace(/\/+$/, '') + '/healthz'
  let res = null
  try {
    res = await doFetch(url, { method: 'GET', redirect: 'manual',
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined })
  } catch {}
  if (res && res.status === 200) ok(`hub: ${clean(url)} answers`)
  else problem(`hub: ${clean(url)} ${res ? `answered ${res.status}` : 'did not answer'}`)
  const date = res && res.headers && typeof res.headers.get === 'function' ? Date.parse(res.headers.get('date') || '') : NaN
  if (Number.isFinite(date)) {
    const skew = Math.round((now() - date) / 1000)
    if (Math.abs(skew) > 300) problem(`clock: this machine is ${Math.abs(skew)} s ${skew > 0 ? 'ahead of' : 'behind'} the hub (fix the system clock)`)
    else ok('clock: within 5 min of the hub')
  }
  for (const l of lines) log(l)
  return lines.some((l) => l.startsWith('problem ')) ? 1 : 0
}

// The subcommands. connect / join / disconnect / leave / uninstall go to lib/mode.js (deps passed through: dir, home,
// repoRoot, execPath, env, fetch, log, ask, openBrowser, sleep, run, launchd, stdin, isTTY).
async function runCommand(argv, deps = {}) {
  const [cmd, ...rest] = argv
  if (['connect', 'join', 'disconnect', 'leave', 'uninstall'].includes(cmd)) return require('./mode.js').runModeCommand(argv, deps)
  if (cmd === 'hooks' || cmd === 'doctor') {
    const home = deps.home || os.homedir()
    const code = await require('./hooks/cli.js').runHooksCommand(argv, {
      home, dir: deps.dir || configDir(home), env: deps.env || process.env, log: deps.log || console.log,
      repoRoot: deps.repoRoot || path.join(__dirname, '..'), execPath: deps.execPath || require('./hooks/install.js').stableNodePath(),
      stdin: deps.stdin || process.stdin, isTTY: deps.isTTY ?? !!process.stdin.isTTY,
    })
    // doctor in hub mode: the app, the LaunchAgent, the hub and the clock too
    if (cmd !== 'doctor' || code === 2) return code
    const dir = deps.dir || configDir(home), log = deps.log || console.log
    const cfg = readConfig(dir, log)
    if (configState(cfg) !== 'paired') return code
    return (await hubDoctor(cfg, { ...deps, home }, dir, log)) || code
  }
  if (cmd === 'open') {
    const env = deps.env || process.env
    return require('./local-auth.js').runOpenCommand(rest, { dir: deps.dir || configDir(deps.home), port: +env.PORT || 4317,
      log: deps.log || console.log, openBrowser: deps.openBrowser })
  }
  if (!['status', 'share', 'private'].includes(cmd)) return null
  const dir = deps.dir || configDir(deps.home)
  const log = deps.log || console.log

  if (cmd === 'share') { log('share: removed; others only ever see the filtered view (no names, no folders)'); return 1 }

  const cfg = readConfig(dir, log)
  const state = configState(cfg)
  // No part of any token or secret is ever printed (not even a tail).
  if (cmd === 'status') return status(cfg, state, deps, dir, log)
  // private on|off: a flag of the whole island, kept by the hub (POST /api/v1/device/private)
  if (state === 'none' || state === 'local') { log('Not joined yet - run: server.js join <hub-url>'); return 1 }
  if (rest[0] !== 'on' && rest[0] !== 'off') { log('usage: private on|off'); return 1 }
  if (state === 'old' || cfg.revoked) { log('This machine has to join again first - run: server.js join <hub-url>'); return 1 }
  if (typeof deps.setPrivate !== 'function') { log('private: not available'); return 1 }
  let result = 'failed'
  try { result = await deps.setPrivate(cfg.hub, cfg.token, rest[0] === 'on') } catch {}
  if (result === 'ok') { log(`private: ${rest[0]}`); return 0 }
  if (result === 'gone') { log('This device was removed on the hub; join again - run: server.js join <hub-url>'); return 1 }
  log('Could not reach the hub; private is unchanged.')
  return 1
}

module.exports = { DEFAULT_HUB, clean, configDir, readConfig, writeConfig, validHubUrl, runCommand, repairModes, configState, probeServer }
