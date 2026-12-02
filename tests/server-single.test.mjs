// One terrarium server per machine (GĐ6c Task 3): the control port is the lock, no pid file. Two real server.js
// processes under a temp HOME on a free port (never 4317): the second waits, holds no hook socket, and takes over at
// its next 10 s retry once the first exits. And the Claude Code plugin leaves the server to the LaunchAgent when its
// plist exists.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import net from 'node:net'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
// a short root: the hook socket path must stay under the 104-byte limit of macOS
const shortTmp = (p) => fs.mkdtempSync(path.join(process.platform === 'darwin' ? '/tmp' : os.tmpdir(), p))

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer()
    s.on('error', reject)
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)) })
  })
}

// A server.js child; out() is its stdout so far, wait(re, ms) resolves when a line matches.
function server(home, port) {
  const env = { ...process.env, HOME: home, PORT: String(port), CLAUDE_DIR: path.join(home, '.claude', 'projects'), TERRARIUM_HUB: 'http://localhost:1' }
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] })
  let out = ''
  const waiters = []
  const feed = (d) => { out += d; for (const w of waiters.splice(0)) if (!w(out)) waiters.push(w) }
  child.stdout.on('data', feed); child.stderr.on('data', feed)
  const exited = new Promise((r) => child.once('exit', r))
  return {
    child, exited, out: () => out,
    wait: (re, ms) => new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`no ${re} within ${ms} ms; output:\n${out}`)), ms)
      const check = (o) => { if (re.test(o)) { clearTimeout(t); resolve(Date.now()); return true } return false }
      if (!check(out)) waiters.push(check)
    }),
  }
}
const UP = /Claude Office → http:\/\/localhost:\d+/
const BUSY = /is busy/

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    out.push(p)
    if (e.isDirectory()) walk(p, out)
  }
  return out
}

test('a second server waits, holds no hook socket, and takes over within 10 s of the first one exiting', { timeout: 60000 }, async () => {
  const home = shortTmp('tsi-')
  fs.mkdirSync(path.join(home, '.claude', 'projects'), { recursive: true })
  const port = await freePort()
  assert.notEqual(port, 4317)
  const sock = path.join(home, '.claude-terrarium', 'run', 'hook.sock')
  const a = server(home, port)
  let b = null
  try {
    await a.wait(UP, 15000)
    for (let i = 0; i < 50 && !fs.existsSync(sock); i++) await new Promise((r) => setTimeout(r, 100))
    assert.ok(fs.existsSync(sock), 'the port holder listens on the hook socket')
    // take the path away from under the first server: a new hook.sock can only come from another process
    fs.unlinkSync(sock)
    b = server(home, port)
    await b.wait(BUSY, 15000)
    await new Promise((r) => setTimeout(r, 1500))
    assert.doesNotMatch(b.out(), UP, 'the second server does not serve')
    assert.equal(fs.existsSync(sock), false, 'the second server holds no hook socket while it waits')
    const killedAt = Date.now()
    a.child.kill('SIGKILL')
    await a.exited
    const upAt = await b.wait(UP, 20000)
    // its retry comes every 10 s; a slack of 5 s for a loaded machine still rules out a second retry
    assert.ok(upAt - killedAt <= 15000, `took over ${upAt - killedAt} ms after the first exited`)
    for (let i = 0; i < 50 && !fs.existsSync(sock); i++) await new Promise((r) => setTimeout(r, 100))
    assert.ok(fs.existsSync(sock), 'the new port holder starts the hook socket')
    // no pid file is written anywhere (the port is the lock)
    const pidish = walk(home).filter((p) => /pid|\.lock$/i.test(path.basename(p)))
    assert.deepEqual(pidish, [])
  } finally {
    a.child.kill('SIGKILL')
    if (b) { b.child.kill('SIGKILL'); await b.exited }
    fs.rmSync(home, { recursive: true, force: true })
  }
})

test('a server waiting for the port stays idle: no layout read, no scan interval, until it holds the port', { timeout: 60000 }, async () => {
  const home = shortTmp('tsw-')
  const dir = path.join(home, '.claude-terrarium')
  fs.mkdirSync(path.join(home, '.claude', 'projects'), { recursive: true })
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  // a broken local layout, saved long ago: the server that loads it sets it aside (lib/layout-store.js)
  const file = path.join(dir, 'island-layout.json')
  fs.writeFileSync(file, '{ broken', { mode: 0o600 })
  const old = new Date(Date.now() - 60000); fs.utimesSync(file, old, old)
  const port = await freePort()
  const holder = net.createServer().listen(port, '127.0.0.1')
  await new Promise((r) => holder.once('listening', r))
  const b = server(home, port)
  try {
    await b.wait(BUSY, 15000)
    await new Promise((r) => setTimeout(r, 2500))
    assert.doesNotMatch(b.out(), UP)
    assert.ok(fs.existsSync(file), 'the waiting server did not read the layout')
    assert.deepEqual(fs.readdirSync(dir).filter((n) => /\.bad-/.test(n)), [])
  } finally {
    b.child.kill('SIGKILL'); await b.exited
    await new Promise((r) => holder.close(r))
    fs.rmSync(home, { recursive: true, force: true })
  }
  // and the order in serve(): the 1 s scan interval sits inside listenWithRetry(...).then
  const src = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8')
  const body = src.slice(src.indexOf('async function serve('), src.indexOf('module.exports = { cli'))
  assert.ok(body.indexOf('scan();') > body.indexOf('listenWithRetry('), 'scan starts once the port is held')
  assert.ok(body.indexOf('loadLayout();') > body.indexOf('listenWithRetry('), 'the layout loads once the port is held')
})

test('no pid file is written anywhere', () => {
  // the code that runs the server and the job: nothing writes a pid file (process.pid only names temp files)
  for (const f of ['server.js', 'lib/launchd.js', 'lib/mode.js', 'lib/hooks/ipc.js', 'lib/hooks/table.js', 'hooks/register.ts',
    'wallpaper/Sources/LiveWallpaper/ServerSupervisor.swift']) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8')
    assert.doesNotMatch(src, /\.pid['"`]|pidfile|pid[-_ ]?file['"`]|PidFile/i, f)
  }
})

// hooks/register.ts (run by the Claude Code plugin host; Node ≥ 22.18 strips its types) with a fake host
async function runPlugin(home, { plist }) {
  if (plist) {
    fs.mkdirSync(path.join(home, 'Library', 'LaunchAgents'), { recursive: true })
    fs.writeFileSync(path.join(home, 'Library', 'LaunchAgents', 'click.openlabs.terrarium.plist'), '<plist/>')
  }
  const { register } = await import(pathToFileURL(path.join(ROOT, 'hooks', 'register.ts')).href)
  let handler = null
  register((ev, fn) => { if (ev === 'session.start') handler = fn })
  const spawned = []
  const $ = {
    plugin: { root: ROOT },
    fs: { exists: async (p) => fs.existsSync(p) },
    process: { spawn: (o) => { spawned.push(o); return (async function* () {})() } },
    ui: { toast: () => {}, status: () => {}, log: () => {} },
  }
  const saved = process.env.HOME
  process.env.HOME = home
  try {
    const r = await handler($, { e: 1 }, async (e) => ({ next: e }))
    assert.deepEqual(r, { next: { e: 1 } })
    await new Promise((r) => setTimeout(r, 20))
  } finally { process.env.HOME = saved }
  return spawned
}

test('the plugin does not spawn a server when the LaunchAgent plist exists', async () => {
  const withJob = shortTmp('tpl-')
  assert.deepEqual(await runPlugin(withJob, { plist: true }), [])
  const without = shortTmp('tpl-')
  const s = await runPlugin(without, { plist: false })
  assert.equal(s.length, 1, 'no LaunchAgent: the plugin starts the server as before')
  assert.deepEqual(s[0].argv, ['node', path.join(ROOT, 'server.js')])
  for (const h of [withJob, without]) fs.rmSync(h, { recursive: true, force: true })
})
