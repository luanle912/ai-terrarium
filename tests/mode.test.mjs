// lib/mode.js: `connect`, `disconnect` and `uninstall` switch this machine between local mode and hub mode.
// Everything runs in a temp world: a temp HOME, config dir and package, a fake hub (fetch) and a fake launchd that
// only records its calls (launchctl is never reached).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { connect, disconnect, uninstall, modeOf } = require('../lib/mode.js')
const { readConfig, writeConfig, runCommand } = require('../lib/terrarium-config.js')
const { isOurs } = require('../lib/hooks/install.js')

const HUB = 'https://hub.example'
const TOKEN = 'trd_TOKENsecretAAAAbbbbCCCCddddQ7wz'
const TOKEN2 = 'trd_TOKENsecretSECONDsecondPAIRk3uv'
const VIEW = 'trv_VIEWsecretEEEEffffGGGGhhhhJ4nm'
const ACCOUNT = '9f'.repeat(30) + 'a1b2'
const DEVICE = 'e7'.repeat(30) + 'c3d4'
const ORIGINAL = '{\n    "model": "x",\n    "hooks": { "Stop": [ { "hooks": [ { "type": "command", "command": "say done" } ] } ] }\n}'

const paired = (extra = {}) => ({ hub: HUB, token: TOKEN, viewToken: VIEW, deviceId: 'ab12cd34ef56ab12', islandId: 'isl',
  islandName: 'Sunny Fox', accountSecret: ACCOUNT, deviceSecret: DEVICE, ...extra })

// A temp world: home with ~/.claude (and ~/.codex when asked), a package to install from, a config dir.
function world({ codex = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tmode-'))
  const home = path.join(root, 'h')
  fs.mkdirSync(path.join(home, '.claude'), { recursive: true })
  if (codex) fs.mkdirSync(path.join(home, '.codex'), { recursive: true })
  const pkg = path.join(root, 'p')
  fs.mkdirSync(path.join(pkg, 'hook'), { recursive: true })
  fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: '@x/cli', version: '9.9.9', files: ['hook', 'server.js'] }))
  fs.writeFileSync(path.join(pkg, 'hook', 'terrarium-hook.js'), '// stand-in hook\n')
  fs.writeFileSync(path.join(pkg, 'hook', 'opencode-plugin.js'), '// stand-in plugin\n')
  fs.writeFileSync(path.join(pkg, 'server.js'), '// stand-in server\n')
  const dir = path.join(root, 'c')
  return { root, home, pkg, dir, settings: path.join(home, '.claude', 'settings.json'), codexFile: path.join(home, '.codex', 'hooks.json') }
}

// The hub's device endpoints, as fetch. me: the status GET /api/v1/device/me answers; down: every call fails.
function fakeHub({ me = 200, down = false, tokens = [TOKEN] } = {}) {
  const calls = []
  let paired = 0
  const reply = (status, body) => ({ status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) })
  const fetch = async (url, o = {}) => {
    const u = new URL(url)
    calls.push({ method: o.method || 'GET', path: u.pathname, origin: u.origin, auth: o.headers && o.headers.authorization, body: o.body })
    if (state.down) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } })
    switch (u.pathname) {
      case '/api/v1/device/start': return reply(200, { device_code: 'dc', user_code: 'ABCD-EFGH', verification_uri: u.origin + '/device', expires_in: 600, interval: 1 })
      case '/api/v1/device/token': return reply(200, { token: tokens[Math.min(paired++, tokens.length - 1)], viewToken: VIEW, deviceId: 'ab12cd34ef56ab12', islandId: 'isl', islandName: 'Sunny Fox', accountSecret: ACCOUNT })
      case '/api/v1/device/me': return reply(state.me, state.me === 200 ? { deviceId: 'ab12cd34ef56ab12', islandId: 'isl', islandName: 'Sunny Fox' } : { error: 'unauthorized' })
      case '/api/v1/device/revoke': return reply(204, null)
    }
    return reply(404, {})
  }
  const state = { me, down, calls, fetch, paths: () => calls.map((c) => c.method + ' ' + c.path) }
  return state
}

function fakeLaunchd({ failInstall = 0 } = {}) {
  const calls = []
  let fails = failInstall
  return {
    calls,
    async install(a) { calls.push(['install', a]); if (fails > 0) { fails--; throw new Error('bootstrap failed') } },
    async remove(a) { calls.push(['remove', a]) },
    async state() { return 'loaded' },
  }
}

// deps for lib/mode.js; answers: what ask() says, in order (missing: 'n')
function deps(w, { hub = fakeHub(), launchd = fakeLaunchd(), answers = [], lines = [] } = {}) {
  const asked = []
  return {
    dir: w.dir, home: w.home, repoRoot: w.pkg, execPath: process.execPath, env: {},
    fetch: hub.fetch, log: (m) => lines.push(String(m)), openBrowser: () => true, sleep: async () => {},
    ask: async (q) => { asked.push(q); return answers.length ? answers.shift() : 'n' },
    run: async () => { throw new Error('run() must not be reached: launchd is faked') },
    launchd, now: () => 1000, lines, asked, hub,
  }
}
const out = (d) => d.lines.join('\n')
const ours = (file) => {
  const obj = JSON.parse(fs.readFileSync(file, 'utf8'))
  return Object.values(obj.hooks || {}).flat().flatMap((g) => g.hooks || []).filter((h) => isOurs(h.command))
}

test('connect prints the hub URL before anything is written and stops on No', async () => {
  const w = world()
  const d = deps(w, { answers: ['n'] })
  const code = await connect(d, { hub: HUB })
  assert.equal(code, 1)
  assert.equal(d.lines[0], 'Hub: https://hub.example')
  assert.equal(d.asked.length, 1)
  assert.match(d.asked[0], /hub\.example/)
  assert.equal(fs.existsSync(w.dir), false, 'nothing written')
  assert.equal(d.hub.calls.length, 0, 'the hub is not asked anything')
  assert.equal(d.launchd.calls.length, 0)
  // no terminal and no --yes: nothing either
  const d2 = deps(w, { answers: [null] })
  assert.equal(await connect(d2, { hub: HUB }), 1)
  assert.match(out(d2), /--yes/)
  assert.equal(fs.existsSync(w.dir), false)
})

test('connect pairs a new machine: app, pairing, hub mode, view port, hooks, background job, status', async () => {
  const w = world()
  const d = deps(w, { answers: ['y', 'y'] })
  assert.equal(await connect(d, { hub: HUB }), 0, out(d))
  const cfg = readConfig(w.dir)
  assert.equal(cfg.mode, 'hub')
  assert.equal(cfg.token, TOKEN)
  assert.match(cfg.deviceSecret, /^[0-9a-f]{64}$/)
  assert.ok(Number.isInteger(cfg.viewPort) && cfg.viewPort > 0 && cfg.viewPort < 65536 && cfg.viewPort !== 4317)
  assert.deepEqual(cfg.app, { dir: path.join(w.dir, 'app'), version: '9.9.9', node: process.execPath })
  assert.ok(fs.existsSync(path.join(w.dir, 'app', 'server.js')))
  assert.equal(ours(w.settings).length > 0, true, 'Claude hooks installed')
  assert.ok(ours(w.settings).every((h) => h.command.includes(path.join(w.dir, 'bin'))), 'hooks point at <dir>/bin')
  assert.ok(fs.existsSync(path.join(w.dir, 'bin', 'terrarium-hook.js')), 'the hook program came from the installed app')
  const inst = d.launchd.calls.filter((c) => c[0] === 'install')
  assert.equal(inst.length, 1)
  assert.deepEqual({ ...inst[0][1], run: typeof inst[0][1].run },
    { home: w.home, node: process.execPath, script: path.join(w.dir, 'app', 'server.js'), run: 'function' })
  assert.match(out(d), /Connected to island "Sunny Fox"/)
  assert.match(out(d), /Mode: hub/)
  assert.deepEqual(d.hub.paths(), ['POST /api/v1/device/start', 'POST /api/v1/device/token'])
})

test('connect on a machine that is already paired does not pair again', async () => {
  const w = world()
  writeConfig(w.dir, paired())
  const d = deps(w)
  assert.equal(await connect(d, { hub: HUB, yes: true, noHooks: true }), 0, out(d))
  assert.ok(!d.hub.paths().includes('POST /api/v1/device/start'))
  const cfg = readConfig(w.dir)
  assert.equal(cfg.token, TOKEN)
  assert.equal(cfg.deviceSecret, DEVICE)
  assert.equal(cfg.mode, 'hub')
  assert.match(out(d), /Already connected to island "Sunny Fox"/)
})

test('connect on a paired machine checks the token with device/me and sends no packet', async () => {
  const w = world()
  writeConfig(w.dir, paired())
  const d = deps(w)
  assert.equal(await connect(d, { yes: true, noHooks: true }), 0, out(d))
  assert.equal(d.lines[0], 'Hub: https://hub.example', 'with no --hub, the hub it is paired with')
  assert.deepEqual(d.hub.calls.map((c) => [c.method, c.path, c.auth, c.body]), [['GET', '/api/v1/device/me', 'Bearer ' + TOKEN, undefined]])
  assert.ok(!d.hub.paths().some((p) => p.includes('/api/v1/agents')))
  const port = readConfig(w.dir).viewPort
  // a token the hub no longer knows: pair again, keeping this machine's deviceSecret (the agent keys stay the same)
  const d2 = deps(w, { hub: fakeHub({ me: 401, tokens: [TOKEN2] }) })
  assert.equal(await connect(d2, { yes: true, noHooks: true }), 0, out(d2))
  assert.deepEqual(d2.hub.paths().slice(0, 3), ['GET /api/v1/device/me', 'POST /api/v1/device/start', 'POST /api/v1/device/token'])
  const cfg = readConfig(w.dir)
  assert.equal(cfg.token, TOKEN2)
  assert.equal(cfg.deviceSecret, DEVICE)
  assert.equal(cfg.viewPort, port, 'a new pairing keeps the view port')
  // paired with another hub: the token is never shown to the new one
  const d3 = deps(w)
  assert.equal(await connect(d3, { hub: 'https://other.example', yes: true, noHooks: true }), 0, out(d3))
  assert.ok(d3.hub.calls.filter((c) => c.origin === 'https://other.example').every((c) => c.auth !== 'Bearer ' + TOKEN2))
  assert.ok(!d3.hub.calls.some((c) => c.origin === 'https://other.example' && c.path === '/api/v1/device/me'))
})

test('connect interrupted after pairing resumes at the next step when run again', async () => {
  const w = world()
  const hub = fakeHub()
  const d = deps(w, { hub, launchd: fakeLaunchd({ failInstall: 1 }) })
  assert.equal(await connect(d, { hub: HUB, yes: true, noHooks: true }), 1)
  assert.match(out(d), /Background: could not start/)
  let cfg = readConfig(w.dir)
  assert.equal(cfg.token, TOKEN, 'the pairing is kept')
  assert.equal(cfg.mode, 'hub')
  const port = cfg.viewPort
  const d2 = deps(w, { hub, launchd: d.launchd })
  assert.equal(await connect(d2, { hub: HUB, yes: true, noHooks: true }), 0, out(d2))
  assert.equal(hub.paths().filter((p) => p === 'POST /api/v1/device/start').length, 1, 'paired once')
  assert.equal(d.launchd.calls.filter((c) => c[0] === 'install').length, 2)
  cfg = readConfig(w.dir)
  assert.equal(cfg.viewPort, port, 'the view port is kept')
})

test('declining hooks still ends in hub mode with a note', async () => {
  const w = world()
  const d = deps(w, { answers: ['y', 'n'] })
  assert.equal(await connect(d, { hub: HUB }), 0, out(d))
  assert.equal(d.asked.length, 2)
  assert.match(out(d), /Claude Code: .*settings\.json: will create/, 'the hooks screen lists the files')
  assert.match(out(d), /agents are shown from transcripts only/)
  assert.equal(fs.existsSync(w.settings), false)
  assert.equal(readConfig(w.dir).mode, 'hub')
  assert.equal(d.launchd.calls.filter((c) => c[0] === 'install').length, 1)
})

test('a local layout is exported once, not overwritten, and only when it is not the default', async () => {
  const doc = JSON.stringify({ rev: 3, savedAt: 5, layout: { v: 1, zones: [] } })
  const dl = (w, n) => path.join(w.home, 'Downloads', n)
  // a built island
  const w = world()
  fs.mkdirSync(w.dir, { recursive: true }); fs.writeFileSync(path.join(w.dir, 'island-layout.json'), doc)
  fs.mkdirSync(path.join(w.home, 'Downloads')); fs.writeFileSync(dl(w, 'terrarium-layout.json'), 'yours')
  const d = deps(w)
  assert.equal(await connect(d, { hub: HUB, yes: true, noHooks: true }), 0, out(d))
  assert.equal(fs.readFileSync(dl(w, 'terrarium-layout.json'), 'utf8'), 'yours', 'never overwritten')
  assert.equal(fs.readFileSync(dl(w, 'terrarium-layout-2.json'), 'utf8'), doc)
  assert.ok(out(d).includes(`Your local layout was saved to ${dl(w, 'terrarium-layout-2.json')}. Import it at https://hub.example/build`))
  const d2 = deps(w)
  assert.equal(await connect(d2, { hub: HUB, yes: true, noHooks: true }), 0)
  assert.deepEqual(fs.readdirSync(path.join(w.home, 'Downloads')).sort(), ['terrarium-layout-2.json', 'terrarium-layout.json'], 'once')
  assert.doesNotMatch(out(d2), /layout was saved/)
  // the default island (layout null) and no file at all: nothing exported
  for (const file of [JSON.stringify({ rev: 1, savedAt: 1, layout: null }), null]) {
    const w2 = world()
    fs.mkdirSync(w2.dir, { recursive: true })
    if (file) fs.writeFileSync(path.join(w2.dir, 'island-layout.json'), file)
    const d3 = deps(w2)
    assert.equal(await connect(d3, { hub: HUB, yes: true, noHooks: true }), 0)
    assert.equal(fs.existsSync(path.join(w2.home, 'Downloads')), false)
    assert.doesNotMatch(out(d3), /layout was saved/)
  }
})

test('disconnect with the hub unreachable still clears every hub secret and says where to revoke', async () => {
  const w = world()
  writeConfig(w.dir, paired({ mode: 'hub', viewPort: 51234 }))
  const d = deps(w, { hub: fakeHub({ down: true }) })
  assert.equal(await disconnect(d, {}), 0)
  assert.match(out(d), /Could not reach the hub\. Revoke this machine at https:\/\/hub\.example\/me/)
  assert.match(out(d), /This machine is in local mode/)
  const cfg = readConfig(w.dir)
  for (const k of ['hub', 'token', 'viewToken', 'deviceId', 'islandId', 'islandName', 'accountSecret', 'viewPort']) assert.ok(!(k in cfg), k)
  assert.equal(cfg.mode, 'local')
  assert.deepEqual(d.launchd.calls.map((c) => c[0]), ['remove'])
})

test('disconnect keeps deviceSecret and the hooks; the config has mode local and no token', async () => {
  const w = world()
  const d = deps(w)
  assert.equal(await connect(d, { hub: HUB, yes: true }), 0, out(d))
  const secret = readConfig(w.dir).deviceSecret
  const hooks = fs.readFileSync(w.settings, 'utf8')
  const d2 = deps(w)
  assert.equal(await disconnect(d2, {}), 0)
  assert.deepEqual(d2.hub.paths(), ['POST /api/v1/device/revoke'])
  assert.equal(d2.hub.calls[0].auth, 'Bearer ' + TOKEN)
  assert.match(out(d2), /Revoked this device on the hub/)
  const cfg = readConfig(w.dir)
  assert.equal(cfg.mode, 'local')
  assert.equal(cfg.deviceSecret, secret)
  assert.equal(cfg.token, undefined)
  assert.equal(fs.readFileSync(w.settings, 'utf8'), hooks, 'the hooks stay: local mode uses them')
  assert.equal(modeOf(cfg), 'local')
  const st = deps(w)
  await runCommand(['status'], { dir: w.dir, log: st.log })
  assert.match(out(st), /Mode: local/)
})

test('disconnect --remove-hooks also restores the agents’ config files', async () => {
  const w = world({ codex: true })
  fs.writeFileSync(w.settings, ORIGINAL)
  const d = deps(w)
  assert.equal(await connect(d, { hub: HUB, yes: true }), 0, out(d))
  assert.ok(ours(w.settings).length > 0 && ours(w.codexFile).length > 0)
  const d2 = deps(w)
  assert.equal(await runCommand(['disconnect', '--remove-hooks'], d2), 0, out(d2))
  assert.equal(fs.readFileSync(w.settings, 'utf8'), ORIGINAL)
  assert.equal(fs.existsSync(w.codexFile), false)
  assert.equal(readConfig(w.dir).mode, 'local')
})

test('uninstall restores every agent config file and leaves config.json and the layout files', async () => {
  const w = world({ codex: true })
  fs.writeFileSync(w.settings, ORIGINAL)
  const d = deps(w)
  assert.equal(await connect(d, { hub: HUB, yes: true }), 0, out(d))
  fs.mkdirSync(path.join(w.dir, 'run'))
  for (const f of ['island-layout.json', 'island-layout.prev.json', 'island-layout.rev.json']) fs.writeFileSync(path.join(w.dir, f), '{}')
  const d2 = deps(w)
  assert.equal(await uninstall(d2), 0, out(d2))
  assert.equal(fs.readFileSync(w.settings, 'utf8'), ORIGINAL)
  assert.equal(fs.existsSync(w.codexFile), false)
  for (const gone of ['app', 'bin', 'run']) assert.equal(fs.existsSync(path.join(w.dir, gone)), false, gone)
  for (const kept of ['config.json', 'island-layout.json', 'island-layout.prev.json', 'island-layout.rev.json']) assert.ok(fs.existsSync(path.join(w.dir, kept)), kept)
  assert.equal(readConfig(w.dir).mode, 'local')
  assert.deepEqual(d2.launchd.calls.map((c) => c[0]), ['remove'])
})

test('uninstall keeps bin and says which agent still holds hooks when one file cannot be cleaned', async () => {
  const w = world({ codex: true })
  const d = deps(w)
  assert.equal(await connect(d, { hub: HUB, yes: true }), 0, out(d))
  assert.ok(ours(w.settings).length > 0 && ours(w.codexFile).length > 0)
  const broken = fs.readFileSync(w.settings, 'utf8') + '\n// a comment: no longer valid JSON\n'
  fs.writeFileSync(w.settings, broken)
  const d2 = deps(w)
  assert.equal(await uninstall(d2), 1, out(d2))
  assert.ok(fs.existsSync(path.join(w.dir, 'bin', 'terrarium-hook.js')), 'the hook program stays for the agent still pointing at it')
  assert.equal(fs.readFileSync(w.settings, 'utf8'), broken, 'the file it could not read is left alone')
  assert.equal(fs.existsSync(w.codexFile), false, 'the other agents are cleaned')
  assert.equal(fs.existsSync(path.join(w.dir, 'app')), false)
  assert.match(out(d2), /Claude Code still holds terrarium hooks/)
  assert.match(out(d2), /run terrarium uninstall again/)
  assert.doesNotMatch(out(d2), /Removed the app, the hook program/)
})

test('no secret appears in anything connect, disconnect or status prints', async () => {
  const w = world({ codex: true })
  const lines = []
  const d = deps(w, { lines, answers: ['y', 'y'] })
  assert.equal(await connect(d, { hub: HUB }), 0, out(d))
  const device = readConfig(w.dir).deviceSecret
  await runCommand(['status'], { dir: w.dir, log: d.log })
  // already paired, then a re-pair after a 401
  await connect(deps(w, { lines }), { yes: true })
  await connect(deps(w, { lines, hub: fakeHub({ me: 401, tokens: [TOKEN2] }) }), { yes: true })
  await runCommand(['status'], { dir: w.dir, log: d.log })
  await disconnect(deps(w, { lines }), {})
  await runCommand(['status'], { dir: w.dir, log: d.log })
  const all = lines.join('\n')
  assert.match(all, /Mode: hub/)
  for (const s of [TOKEN, TOKEN2, VIEW, ACCOUNT, device]) {
    assert.ok(!all.includes(s.slice(-4)), 'no tail of a secret: ' + s.slice(-4) + '\n' + all)
    assert.ok(!all.includes(s.slice(0, 12)), 'no head of a secret')
  }
})

test('connect --hub with http on a non-loopback host is refused', async () => {
  const w = world()
  const d = deps(w, { answers: ['y'] })
  assert.equal(await connect(d, { hub: 'http://evil.example' }), 1)
  assert.equal(d.lines[0], 'Hub: http://evil.example')
  assert.match(out(d), /https:\/\//)
  assert.equal(d.asked.length, 0)
  assert.equal(fs.existsSync(w.dir), false)
  assert.equal(d.hub.calls.length, 0)
  const d2 = deps(w)
  assert.equal(await runCommand(['connect', '--hub', 'http://evil.example', '--yes'], d2), 1)
  assert.equal(fs.existsSync(w.dir), false)
})

test('join <hub> behaves as connect --hub <hub>', async () => {
  const runs = []
  for (const argv of [['join', HUB, '--yes', '--no-hooks'], ['connect', '--hub', HUB, '--yes', '--no-hooks']]) {
    const w = world()
    const d = deps(w)
    const code = await runCommand(argv, d)
    const cfg = readConfig(w.dir)
    runs.push({ code, out: out(d).split(w.dir).join('<dir>'), paths: d.hub.paths(), keys: Object.keys(cfg).sort(), mode: cfg.mode,
      launchd: d.launchd.calls.map((c) => c[0]) })
  }
  assert.equal(runs[0].code, 0, runs[0].out)
  assert.deepEqual(runs[0], runs[1])
  // --no-start: no background job
  const w = world()
  const d = deps(w)
  assert.equal(await runCommand(['connect', '--hub', HUB, '--yes', '--no-hooks', '--no-start'], d), 0)
  assert.equal(d.launchd.calls.length, 0)
  assert.equal(await runCommand(['connect', '--bogus'], deps(w)), 2)
})

test('a config with a token and no mode is treated as hub mode', async () => {
  const w = world()
  writeConfig(w.dir, paired())
  assert.equal(modeOf(readConfig(w.dir)), 'hub')
  assert.equal(modeOf({ mode: 'local', deviceSecret: DEVICE }), 'local')
  assert.equal(modeOf(null), 'local')
  const d = deps(w)
  await runCommand(['status'], { dir: w.dir, log: d.log })
  assert.match(out(d), /Mode: hub/)
  assert.match(out(d), /island: Sunny Fox/)
  // leave is disconnect: it revokes, keeps deviceSecret and sets mode local
  const d2 = deps(w)
  assert.equal(await runCommand(['leave'], d2), 0)
  assert.deepEqual(d2.hub.paths(), ['POST /api/v1/device/revoke'])
  assert.deepEqual(readConfig(w.dir), { mode: 'local', deviceSecret: DEVICE })
})

test('the page’s join runs connect without the question and without hooks, and starts the background job', async () => {
  const { makeWebConnect } = require('../server.js')
  const w = world()
  const d = deps(w)
  const started = []
  const join = makeWebConnect(() => d)
  await join(HUB, { openBrowser: () => true, onStart: (s) => started.push(s), shouldStop: () => false })
  assert.equal(d.asked.length, 0)
  assert.equal(started.length, 1)
  assert.equal(fs.existsSync(w.settings), false, 'no hooks install from the page')
  assert.equal(readConfig(w.dir).mode, 'hub')
  assert.equal(d.launchd.calls.filter((c) => c[0] === 'install').length, 1)
  // a failure reaches the page as the step's own message
  const w2 = world()
  const d2 = deps(w2, { hub: fakeHub({ down: true }) })
  await assert.rejects(makeWebConnect(() => d2)(HUB, { openBrowser: () => true }), (e) => !/^Pairing/.test(e.message) && e.message.length > 0)
})

test('connect stops, config as it was, when device/me cannot be asked (network error, timeout, 5xx); 401/403 pairs again', async () => {
  const timeoutHub = () => {
    const h = fakeHub()
    const inner = h.fetch
    h.fetch = async (url, o) => {
      if (new URL(url).pathname === '/api/v1/device/me') { h.calls.push({ method: 'GET', path: '/api/v1/device/me' }); throw Object.assign(new Error('timed out'), { name: 'TimeoutError' }) }
      return inner(url, o)
    }
    return h
  }
  for (const hub of [fakeHub({ me: 500 }), fakeHub({ me: 503 }), fakeHub({ down: true }), timeoutHub()]) {
    const w = world()
    writeConfig(w.dir, paired({ mode: 'hub', viewPort: 51234 }))
    const before = readConfig(w.dir)
    const d = deps(w, { hub })
    assert.equal(await connect(d, { yes: true, noHooks: true }), 1, out(d))
    assert.match(out(d), /Could not reach the hub; run terrarium connect again/)
    assert.deepEqual(readConfig(w.dir), before, 'the config is kept as it was')
    assert.deepEqual(hub.paths(), ['GET /api/v1/device/me'], 'no new pairing')
    assert.equal(d.launchd.calls.length, 0)
  }
  const w = world()
  writeConfig(w.dir, paired({ mode: 'hub' }))
  const d = deps(w, { hub: fakeHub({ me: 403, tokens: [TOKEN2] }) })
  assert.equal(await connect(d, { yes: true, noHooks: true }), 0, out(d))
  assert.equal(readConfig(w.dir).token, TOKEN2)
})

test('a Leave landing after pairing (old-token revoke, or step 4 awaiting a port) stops connect: no hub mode, no job', async () => {
  const leave = (w) => writeConfig(w.dir, { mode: 'local', deviceSecret: DEVICE })
  // while join awaits the revoke of the old token
  {
    const w = world()
    writeConfig(w.dir, paired({ mode: 'hub' }))
    let stop = false
    const hub = fakeHub({ me: 401, tokens: [TOKEN2] })
    const inner = hub.fetch
    hub.fetch = async (url, o) => {
      const r = await inner(url, o)
      if (new URL(url).pathname === '/api/v1/device/revoke') { stop = true; leave(w) }
      return r
    }
    const d = deps(w, { hub })
    assert.equal(await connect(d, { yes: true, noHooks: true, shouldStop: () => stop }), 1, out(d))
    assert.deepEqual(readConfig(w.dir), { mode: 'local', deviceSecret: DEVICE })
    assert.equal(d.launchd.calls.length, 0)
  }
  // while step 4 awaits freePort
  {
    const w = world()
    let stop = false
    const d = deps(w)
    d.freePort = async () => { stop = true; leave(w); return 51235 }
    assert.equal(await connect(d, { hub: HUB, yes: true, noHooks: true, shouldStop: () => stop }), 1, out(d))
    assert.deepEqual(readConfig(w.dir), { mode: 'local', deviceSecret: DEVICE })
    assert.equal(d.launchd.calls.length, 0)
  }
})

test('a new pairing writes viewPort, layoutExported and app together with the token', async () => {
  const w = world()
  const app = { dir: path.join(w.dir, 'app'), version: '1.0.0', node: process.execPath }
  writeConfig(w.dir, paired({ mode: 'hub', viewPort: 51236, layoutExported: 'ab'.repeat(32), app }))
  const d = deps(w, { hub: fakeHub({ me: 401, tokens: [TOKEN2] }) })
  // the process dies right after join wrote config.json (before step 4)
  d.log = (m) => { if (/Connected to island/.test(String(m))) throw new Error('crash'); d.lines.push(String(m)) }
  assert.equal(await connect(d, { yes: true, noHooks: true }), 1)
  const cfg = readConfig(w.dir)
  assert.equal(cfg.token, TOKEN2)
  assert.equal(cfg.viewPort, 51236)
  assert.equal(cfg.layoutExported, 'ab'.repeat(32))
  assert.deepEqual(cfg.app, app)
})

test('disconnect with a token and no valid hub says the token was removed here and where to check', async () => {
  for (const [hub, where] of [['ftp://old.example/', 'at ftp://old.example/me'], [undefined, "on your hub's /me page"]]) {
    const w = world()
    writeConfig(w.dir, paired({ mode: 'hub', hub }))
    const d = deps(w)
    assert.equal(await disconnect(d, {}), 0)
    assert.ok(out(d).includes(`Removed the machine token on this machine only; check that this device is gone ${where}`), out(d))
    assert.equal(d.hub.calls.length, 0)
    assert.ok(!('token' in readConfig(w.dir)))
  }
})

test('connect waits a few seconds for the started server to answer before printing status; not with --no-start', async () => {
  const w = world()
  const d = deps(w)
  let t = 0, probes = 0
  const slept = []
  d.now = () => t
  d.sleep = async (ms) => { slept.push(ms); t += ms }
  d.probe = async () => ++probes >= 3
  assert.equal(await connect(d, { hub: HUB, yes: true, noHooks: true }), 0, out(d))
  assert.equal(probes, 3)
  assert.deepEqual(slept.filter((ms) => ms === 500).length, 2)
  // never answers: gives up after ~5 s
  const w2 = world()
  const d2 = deps(w2)
  let t2 = 0, n2 = 0
  d2.now = () => t2
  d2.sleep = async (ms) => { t2 += ms }
  d2.probe = async () => { n2++; return false }
  assert.equal(await connect(d2, { hub: HUB, yes: true, noHooks: true }), 0)
  assert.ok(n2 >= 10 && n2 <= 11, String(n2))
  assert.ok(t2 <= 5000 + 1000 /* join's own poll sleep */, String(t2))
  assert.match(out(d2), /server: no install secret yet/)
  // --no-start: no wait
  const w3 = world()
  const d3 = deps(w3)
  let n3 = 0
  d3.probe = async () => { n3++; return true }
  assert.equal(await connect(d3, { hub: HUB, yes: true, noHooks: true, noStart: true }), 0)
  assert.equal(n3, 0)
})
