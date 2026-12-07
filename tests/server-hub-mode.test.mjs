// GĐ6c Task 4: the background server in hub mode. One real server.js under a temp HOME on a free port (never 4317),
// a fake hub that records the packets, and the hook socket fed by hand. In hub mode the control port shows a pointer
// to the island on the hub, refuses the layout routes (409) and never opens the local layout; every vendor's agents go
// to the hub; switching the config back to local brings the local page back without a restart.
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import net from 'node:net'
import http from 'node:http'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { writeConfig, readConfig, runCommand } = require('../lib/terrarium-config.js')
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
// a short root: the hook socket path must stay under the 104-byte limit of macOS
const shortTmp = (p) => fs.mkdtempSync(path.join(process.platform === 'darwin' ? '/tmp' : os.tmpdir(), p))

const TOKEN = 'trd_' + 'q7'.repeat(20), VIEW = 'trv_' + 'w3'.repeat(20)
const ACCT = 'cd'.repeat(32), DEV = 'ab'.repeat(32), ISLAND = 'abcdefghijklmnop'
const LAYOUT_JUNK = '{ this is not a layout'

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer()
    s.on('error', reject)
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)) })
  })
}

// The hub's three routes the machine uses here: packets (recorded), healthz (with a Date header) and device/me.
function fakeHub() {
  const packets = []
  const srv = http.createServer((req, res) => {
    let body = ''
    req.on('data', (d) => { body += d })
    req.on('end', () => {
      const json = (st, o) => { res.writeHead(st, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
      if (req.method === 'POST' && req.url === '/api/v1/agents') { packets.push(JSON.parse(body)); return json(200, { accepted: true, private: false, minConnector: '1.0.0' }) }
      if (req.url === '/healthz') return json(200, { ok: true })
      if (req.url === '/api/v1/device/me') return json(200, { islandName: 'Sunny Fox' })
      json(404, {})
    })
  })
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ srv, packets, url: 'http://127.0.0.1:' + srv.address().port })))
}

let home, dir, port, hub, child, out = '', secret
const cfgOf = (over = {}) => ({ mode: 'hub', hub: hub.url, token: TOKEN, viewToken: VIEW, deviceId: 'ab12cd34ef56ab12', islandId: ISLAND,
  islandName: 'Sunny Fox', accountSecret: ACCT, deviceSecret: DEV, viewPort: 1, app: { version: '2.6.0', node: process.execPath, dir: '/nowhere' }, ...over })

function get(p, { method = 'GET', headers = {}, auth = true } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: p,
      headers: { host: 'localhost:' + port, ...(auth ? { 'x-terrarium-secret': secret } : {}), ...headers } }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (d) => { body += d })
      res.on('end', () => resolve({ status: res.statusCode, body }))
    })
    req.on('error', reject)
    req.end()
  })
}
const until = async (fn, ms, what) => {
  const end = Date.now() + ms
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) throw new Error(`no ${what} within ${ms} ms; server output:\n${out}`)
    await new Promise((r) => setTimeout(r, 100))
  }
}

// Lazy: a run that filters every test out (the perf mode) must start no child and no server.
let started = null
const setup = () => (started ??= start())
async function start() {
  home = shortTmp('thm-')
  dir = path.join(home, '.claude-terrarium')
  hub = await fakeHub()
  writeConfig(dir, cfgOf())
  fs.writeFileSync(path.join(dir, 'island-layout.json'), LAYOUT_JUNK)
  port = await freePort()
  const env = { ...process.env, HOME: home, PORT: String(port), CLAUDE_DIR: path.join(home, '.claude', 'projects'), CODEX_HOME: path.join(home, '.codex'), TERRARIUM_HUB: 'http://localhost:1' }
  child = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] })
  child.stdout.on('data', (d) => { out += d }); child.stderr.on('data', (d) => { out += d })
  await until(() => /Claude Office → http:\/\/localhost:\d+/.test(out), 15000, 'listening line')
  secret = fs.readFileSync(path.join(dir, 'local-secret'), 'utf8').trim()
}

after(async () => {
  if (started) await started.catch(() => {})
  if (child) { const exited = new Promise((r) => child.once('exit', r)); child.kill(); await exited }
  if (hub) await new Promise((r) => { hub.srv.close(() => r()); hub.srv.closeAllConnections?.() })
  if (home) fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 })
})

test('in hub mode the control port serves the pointer page and refuses layout routes with 409', async () => {
  await setup()
  const page = await get('/')
  assert.equal(page.status, 200)
  assert.match(page.body, /<script type="module" src="\/web\/hub-pointer\.js"><\/script>/)
  assert.ok(page.body.includes(`href="${hub.url}/i/${ISLAND}"`), page.body)
  assert.doesNotMatch(page.body, /web\/main\.js/, 'the island scene is not loaded')
  assert.equal((await get('/index.html')).status, 200)
  assert.equal((await get('/', { auth: false })).status, 401, 'still needs the secret')
  for (const [method, p] of [['GET', '/api/layout'], ['PUT', '/api/layout'], ['PUT', '/api/layout/draft'], ['DELETE', '/api/layout/draft'], ['GET', '/api/layout/prev']]) {
    const r = await get(p, { method, headers: { 'x-terrarium': 'layout', 'content-length': '0' } })
    assert.equal(r.status, 409, method + ' ' + p)
    assert.deepEqual(JSON.parse(r.body), { error: 'hub_mode' })
  }
  assert.equal((await get('/api/layout', { auth: false })).status, 401)
  const snap = await get('/snapshot')
  assert.equal(snap.status, 200)
  assert.ok(Array.isArray(JSON.parse(snap.body).sessions))
  assert.equal((await get('/snapshot', { auth: false })).status, 401)
  const mode = await get('/api/mode')
  assert.deepEqual(JSON.parse(mode.body), { mode: 'hub' })
  // the local layout is never opened: a broken file would have been set aside by the store
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.startsWith('island-layout')), ['island-layout.json'])
  assert.equal(fs.readFileSync(path.join(dir, 'island-layout.json'), 'utf8'), LAYOUT_JUNK)
})

test('a Codex hook line becomes an agent in the packet sent to the hub', async () => {
  await setup()
  const sock = path.join(dir, 'run', 'hook.sock')
  await until(() => fs.existsSync(sock), 5000, 'hook socket')
  await new Promise((resolve, reject) => {
    const c = net.connect(sock, () => {
      c.end(JSON.stringify({ v: 1, ts: Date.now(), vendor: 'codex', ev: 'PreToolUse', sid: 'cx-1', tool: 'Bash', cwd: home }) + '\n')
    })
    c.on('close', resolve); c.on('error', reject)
  })
  const packet = await until(() => hub.packets.find((p) => p.vendors.includes('codex') && p.agents.some((a) => a.state === 'tool')), 5000, 'codex packet')
  const a = packet.agents.find((x) => x.state === 'tool')
  assert.equal(a.toolKind, 'shell')
  assert.deepEqual(Object.keys(packet).sort(), ['agents', 'seq', 'v', 'vendors'])
  assert.ok(!JSON.stringify(packet).includes('cx-1') && !JSON.stringify(packet).includes(home), 'no session id or path leaves')
})

test('status and doctor print no token, secret or account secret', async () => {
  await setup()
  const lines = []
  const log = (l) => lines.push(String(l))
  const launchd = { state: async () => 'loaded' }
  const fetch = async (url) => ({ status: url.endsWith('/healthz') ? 200 : 404, headers: { get: (h) => (h === 'date' ? new Date(Date.now() - 600000).toUTCString() : null) } })
  await until(async () => { const p = JSON.parse((await get('/api/publisher')).body); return p.lastOkAt && p.minConnector }, 5000, 'a send')
  assert.equal(await runCommand(['status'], { dir, home, env: { PORT: String(port) }, log, launchd, run: async () => { throw new Error('no launchctl') } }), 0)
  const status = lines.join('\n')
  for (const re of [/^Mode: hub$/m, /^hub: http:\/\/127\.0\.0\.1:\d+$/m, /^island: Sunny Fox$/m, /^send: sending$/m, /^last sent: \d{4}-\d\d-\d\dT/m,
    /^agents: .*codex 1/m, /^hooks: Claude Code not installed, .*Codex not installed/m, /^LaunchAgent: loaded$/m, /^app: 2\.6\.0$/m, /^hub minConnector: 1\.0\.0$/m]) {
    assert.match(status, re)
  }
  lines.length = 0
  const code = await runCommand(['doctor'], { dir, home, env: {}, log, launchd, fetch, repoRoot: ROOT, execPath: process.execPath, isTTY: false })
  const doctor = lines.join('\n')
  assert.equal(code, 1)
  assert.match(doctor, /^problem app: missing/m)
  assert.match(doctor, /^problem LaunchAgent: no plist/m)
  assert.match(doctor, /^ok hub: .*\/healthz answers$/m)
  assert.match(doctor, /^problem clock: this machine is \d+ s ahead of the hub/m)
  // a plist that runs <dir>/app/server.js with a node that runs
  const L = require('../lib/launchd.js')
  fs.mkdirSync(path.dirname(L.plistPath(home)), { recursive: true })
  fs.writeFileSync(L.plistPath(home), L.plist({ node: process.execPath, script: path.join(dir, 'app', 'server.js'), logDir: home }))
  lines.length = 0
  await runCommand(['doctor'], { dir, home, env: {}, log, launchd, fetch, repoRoot: ROOT, execPath: process.execPath, isTTY: false })
  assert.match(lines.join('\n'), /^ok LaunchAgent: runs .*app\/server\.js$/m)
  assert.match(lines.join('\n'), /^ok LaunchAgent node: /m)
  assert.match(lines.join('\n'), /^ok LaunchAgent: loaded$/m)
  const all = status + '\n' + doctor + '\n' + lines.join('\n')
  for (const s of [TOKEN, VIEW, ACCT, DEV, secret]) {
    for (let i = 0; i + 8 <= s.length; i += 4) assert.ok(!all.includes(s.slice(i, i + 8)), 'no part of a secret is printed')
  }
})

test('switching the config to local mode brings the local page back within 3 s without a restart', async () => {
  await setup()
  const pid = child.pid
  writeConfig(dir, { ...readConfig(dir), mode: 'local' })
  const t0 = Date.now()
  await until(async () => /<script type="module" src="\/web\/main\.js"><\/script>/.test((await get('/')).body), 3000, 'local page')
  assert.ok(Date.now() - t0 <= 3000)
  assert.equal(child.pid, pid)
  assert.equal(child.exitCode, null, 'the same process')
  const layout = await get('/api/layout', { headers: { 'x-terrarium': 'layout' } })
  assert.equal(layout.status, 200)
  assert.deepEqual(JSON.parse((await get('/api/mode')).body), { mode: 'local' })
})

test("the pointer page puts a link holding $' or $& in as it is (no replacement patterns)", async () => {
  await setup()
  const { createHandler } = require('../server.js')
  const link = "https://hub.example/a$'b$&c$`d/i/" + ISLAND
  const srv = http.createServer(createHandler({ snapshot: () => ({ sessions: [] }), scan: () => {}, port: 0, allowedHosts: [], mode: () => ({ mode: 'hub', link }) }))
  const p = await new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv.address().port)))
  try {
    const body = await new Promise((resolve, reject) => {
      http.get({ host: '127.0.0.1', port: p, path: '/', headers: { host: 'localhost:0' } }, (res) => {
        let b = ''; res.setEncoding('utf8'); res.on('data', (d) => { b += d }); res.on('end', () => resolve(b))
      }).on('error', reject)
    })
    assert.ok(body.includes('href="https://hub.example/a$&#39;b$&amp;c$`d/i/' + ISLAND + '"'), body)
  } finally { await new Promise((r) => srv.close(r)) }
})

test('the pointer page asks /api/mode every second (on top of the server’s 2 s cache)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'web', 'hub-pointer.js'), 'utf8')
  assert.match(src, /fetch\('\/api\/mode'[\s\S]*?\}, 1000\);/)
})

test('idle hub-mode daemon with 0 /events clients does not invoke claude usage probes or create terrarium-usage', async () => {
  const idleHome = shortTmp('thm-idle-')
  const idleDir = path.join(idleHome, '.claude-terrarium')
  const idleTmp = path.join(idleHome, 'tmp')
  const sentinelLog = path.join(idleHome, 'claude-invoked.log')
  const fakeClaude = path.join(idleHome, 'claude')
  fs.mkdirSync(idleTmp, { recursive: true })
  fs.writeFileSync(fakeClaude, `#!/bin/sh\necho invoked >> '${sentinelLog}'\n`, { mode: 0o755 })
  writeConfig(idleDir, {
    mode: 'hub', hub: 'http://127.0.0.1:1', token: TOKEN, viewToken: VIEW, deviceId: 'ab12cd34ef56ab12',
    islandId: ISLAND, islandName: 'Idle Hub', accountSecret: ACCT, deviceSecret: DEV, viewPort: 1,
    app: { version: '2.6.0', node: process.execPath, dir: '/nowhere' },
  })
  const idlePort = await freePort()
  let idleOut = ''
  const env = {
    ...process.env,
    HOME: idleHome,
    TMPDIR: idleTmp,
    PORT: String(idlePort),
    CLAUDE_DIR: path.join(idleHome, '.claude', 'projects'),
    CODEX_HOME: path.join(idleHome, '.codex'),
    TERRARIUM_HUB: 'http://127.0.0.1:1',
    TERRARIUM_CLAUDE: fakeClaude,
  }
  const idleChild = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] })
  idleChild.stdout.on('data', (d) => { idleOut += d })
  idleChild.stderr.on('data', (d) => { idleOut += d })
  try {
    const end = Date.now() + 15000
    while (!/Claude Office → http:\/\/localhost:\d+/.test(idleOut)) {
      if (Date.now() > end) throw new Error('idle server did not listen:\n' + idleOut)
      await new Promise((r) => setTimeout(r, 50))
    }
    // Wait across 2+ ticks of the 1 s scan/broadcast interval with zero /events clients
    await new Promise((r) => setTimeout(r, 2300))
    assert.equal(fs.existsSync(sentinelLog), false, 'claude usage probe must not run while idle with 0 /events clients')
    assert.equal(fs.existsSync(path.join(idleTmp, 'terrarium-usage')), false, 'terrarium-usage temp dir must not be created while idle')
  } finally {
    const exited = new Promise((r) => idleChild.once('exit', r))
    idleChild.kill()
    await exited
    fs.rmSync(idleHome, { recursive: true, force: true, maxRetries: 5 })
  }
})
