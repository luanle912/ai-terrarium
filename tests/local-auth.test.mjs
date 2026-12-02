// SEC-12: the install secret, web sessions and one-time open tickets of the local server (lib/local-auth.js), the
// `open` command, and the real server.js started under a temp HOME on a free port.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import http from 'node:http'
import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { createLocalAuth, readSecret, SESSION_MS, TICKET_MS, MAX_SESSIONS } = require('../lib/local-auth.js')
const { runCommand } = require('../lib/terrarium-config.js')
const { localCookie, openLocal } = await import('../tools/local-open.mjs')
const { createHandler } = require('../server.js')

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..')
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'terr-auth-'))
const req = (headers = {}, url = '/') => ({ url, method: 'GET', headers })
// a response that records what was written
function fakeRes() {
  const r = { status: 0, headers: {}, body: '' }
  r.writeHead = (s, h = {}) => { r.status = s; Object.assign(r.headers, h) }
  r.end = (b) => { if (b) r.body += b }
  return r
}
const tokenOf = (res) => /tr_local=([^;]+)/.exec(res.headers['Set-Cookie'])[1]
function openWith(auth, url, headers = {}) { const res = fakeRes(); auth.handleOpen(req(headers, url), res); return res }

test('an open ticket works once and expires after 60 s', () => {
  let t = 1000
  const auth = createLocalAuth({ dir: tmpDir(), now: () => t })
  const a = auth.openTicket()
  const ok = openWith(auth, '/open?t=' + a)
  assert.equal(ok.status, 302)
  assert.equal(ok.headers.Location, '/')
  assert.match(ok.headers['Set-Cookie'], /^tr_local=[0-9a-f]{64}; HttpOnly; SameSite=Strict; Path=\/; Max-Age=2592000$/)
  assert.equal(openWith(auth, '/open?t=' + a).status, 401, 'a second use')
  const b = auth.openTicket()
  t += TICKET_MS
  assert.equal(openWith(auth, '/open?t=' + b).status, 401, 'after 60 s')
  const c = auth.openTicket()
  t += TICKET_MS - 1
  assert.equal(openWith(auth, '/open?t=' + c).status, 302, 'just inside 60 s')
  const d = auth.openTicket(), head = fakeRes()
  auth.handleOpen({ url: '/open?t=' + d, method: 'HEAD', headers: {} }, head)
  assert.equal(head.status, 405)
  assert.equal(openWith(auth, '/open?t=' + d).status, 302, 'a HEAD does not use the ticket up')
  assert.equal(openWith(auth, '/open').status, 401, 'no ticket')
  assert.equal(openWith(auth, '/open?t=nope').status, 401, 'a made-up ticket')
  assert.equal(TICKET_MS, 60000)
  assert.equal(auth.handleOpen(req({}, '/snapshot'), fakeRes()), false, 'other routes are not its business')
})

test('the install secret header on /open gets a cookie without a ticket', () => {
  const auth = createLocalAuth({ dir: tmpDir() })
  const res = openWith(auth, '/open', { 'x-terrarium-secret': auth.secret() })
  assert.equal(res.status, 302)
  assert.ok(auth.check(req({ cookie: 'tr_local=' + tokenOf(res) })))
})

test('the cookie value is not the install secret and not derived from it', () => {
  const dir = tmpDir()
  const one = createLocalAuth({ dir }), two = createLocalAuth({ dir })
  assert.equal(one.secret(), two.secret(), 'one secret per install')
  const s = one.secret()
  const c1 = tokenOf(openWith(one, '/open?t=' + one.openTicket()))
  const c2 = tokenOf(openWith(two, '/open?t=' + two.openTicket()))
  assert.notEqual(c1, c2, 'two sessions from the same secret differ: the token is random, not a function of it')
  for (const c of [c1, c2]) {
    assert.ok(!c.includes(s) && !s.includes(c))
    assert.notEqual(c, crypto.createHash('sha256').update(s).digest('hex'))
    assert.notEqual(c, crypto.createHmac('sha256', s).update('tr_local').digest('hex'))
  }
  const file = fs.readFileSync(path.join(dir, 'web-sessions.json'), 'utf8')
  assert.ok(!file.includes(c1) && !file.includes(s), 'the sessions file keeps digests, not tokens')
})

test('a wrong secret of the same length is refused in constant time path', () => {
  const auth = createLocalAuth({ dir: tmpDir() })
  const s = auth.secret()
  const real = crypto.timingSafeEqual
  let calls = 0
  crypto.timingSafeEqual = (a, b) => { calls++; return real(a, b) }
  try {
    const wrong = (s[0] === 'a' ? 'b' : 'a') + s.slice(1)
    assert.equal(wrong.length, s.length)
    assert.equal(auth.check(req({ 'x-terrarium-secret': wrong })), false)
    assert.equal(calls, 1, 'compared with timingSafeEqual')
    assert.equal(auth.check(req({ 'x-terrarium-secret': 'short' })), false)
    assert.equal(calls, 2, 'a shorter one goes the same way (digests of equal length)')
    assert.equal(auth.check(req({ 'x-terrarium-secret': s })), true)
    assert.equal(auth.check(req({})), false)
    assert.equal(auth.check(req({ cookie: 'tr_local=' + s })), false, 'the secret is no cookie')
  } finally { crypto.timingSafeEqual = real }
})

test('web sessions survive a server restart and die after 30 days', () => {
  const dir = tmpDir()
  let t = 5000
  const before = createLocalAuth({ dir, now: () => t })
  const token = tokenOf(openWith(before, '/open?t=' + before.openTicket()))
  const withCookie = req({ cookie: 'theme=dark; tr_local=' + token })
  const after = createLocalAuth({ dir, now: () => t })
  assert.equal(after.check(withCookie), true, 'a new process knows the session')
  assert.equal(fs.statSync(path.join(dir, 'web-sessions.json')).mode & 0o777, 0o600)
  t += SESSION_MS - 1
  assert.equal(createLocalAuth({ dir, now: () => t }).check(withCookie), true)
  t += 1
  assert.equal(createLocalAuth({ dir, now: () => t }).check(withCookie), false, 'after 30 days')
  assert.equal(after.check(withCookie), false)
  assert.equal(SESSION_MS, 30 * 24 * 3600 * 1000)
})

test('local-secret is created with mode 0600, kept across starts, and a broken one is replaced', () => {
  const dir = path.join(tmpDir(), 'cfg')
  const a = createLocalAuth({ dir })
  const file = path.join(dir, 'local-secret')
  assert.match(a.secret(), /^[0-9a-f]{64}$/)
  assert.equal(fs.statSync(file).mode & 0o777, 0o600)
  assert.equal(fs.statSync(dir).mode & 0o777, 0o700)
  assert.equal(readSecret(dir), a.secret())
  assert.equal(createLocalAuth({ dir }).secret(), a.secret())
  fs.writeFileSync(file, 'not a secret')
  const b = createLocalAuth({ dir })
  assert.notEqual(b.secret(), a.secret())
  assert.equal(readSecret(dir), b.secret())
})

test('a server that takes over the port knows the web sessions made since it started, and keeps them on save', () => {
  const dir = tmpDir()
  const waiting = createLocalAuth({ dir })            // started with an older Claude session, waiting for the port
  const holder = createLocalAuth({ dir })             // holds the port now
  const token = tokenOf(openWith(holder, '/open?t=' + holder.openTicket()))
  const cookie = req({ cookie: 'tr_local=' + token })
  assert.equal(waiting.check(cookie), true, 'the cookie is looked up in the file')
  const mine = tokenOf(openWith(waiting, '/open?t=' + waiting.openTicket()))   // the taker-over saves
  const after = createLocalAuth({ dir })
  assert.equal(after.check(cookie), true, 'the save merged the file in: the holder\'s session is still there')
  assert.equal(after.check(req({ cookie: 'tr_local=' + mine })), true)
  assert.equal(after.check(req({ cookie: 'tr_local=' + 'f'.repeat(64) })), false)
})

test('two servers starting together end up with one install secret', () => {
  const dir = path.join(tmpDir(), 'cfg')
  const theirs = 'ab'.repeat(32)
  let first = true
  // the other server writes its secret between this one's read (none yet) and its own create
  const random = (n) => {
    if (first) { first = false; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'local-secret'), theirs, { mode: 0o600 }) }
    return crypto.randomBytes(n)
  }
  const auth = createLocalAuth({ dir, random })
  assert.equal(auth.secret(), theirs, 'the exclusive create lost, so the existing secret is used')
  assert.equal(readSecret(dir), theirs)
  assert.equal(fs.statSync(path.join(dir, 'local-secret')).mode & 0o777, 0o600)
})

test('past the session cap the least recently used session goes, not the oldest made', () => {
  const dir = tmpDir()
  let t = 1000
  const auth = createLocalAuth({ dir, now: () => t })
  const browser = tokenOf(openWith(auth, '/open?t=' + auth.openTicket()))   // made first
  const others = []
  for (let i = 0; i < MAX_SESSIONS - 1; i++) { t += 1000; others.push(tokenOf(openWith(auth, '/open?t=' + auth.openTicket()))) }
  t += 1000
  assert.equal(auth.check(req({ cookie: 'tr_local=' + browser })), true, 'the browser is in use')
  t += 1000
  openWith(auth, '/open', { 'x-terrarium-secret': auth.secret() })            // one more (a wallpaper window)
  const fresh = createLocalAuth({ dir, now: () => t })
  assert.equal(fresh.check(req({ cookie: 'tr_local=' + browser })), true, 'the oldest made but recently used stays')
  assert.equal(fresh.check(req({ cookie: 'tr_local=' + others[0] })), false, 'the least recently used went')
  assert.equal(fresh.check(req({ cookie: 'tr_local=' + others[1] })), true)
  assert.equal(Object.keys(JSON.parse(fs.readFileSync(path.join(dir, 'web-sessions.json'), 'utf8')).sessions).length, MAX_SESSIONS)
})

// ---- the real server.js: temp HOME, free port, killed by its own PID ----
const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)) })
})
function get(port, p, headers = {}, method = 'GET') {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: { host: `localhost:${port}`, ...headers } }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (d) => { body += d })
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }))
    })
    r.on('error', reject)
    r.end()
  })
}

test('the running server', async (t) => {
  const tmp = tmpDir(), home = path.join(tmp, 'home'), dir = path.join(home, '.claude-terrarium')
  fs.mkdirSync(path.join(home, '.claude', 'projects'), { recursive: true })
  const port = await freePort()
  assert.notEqual(port, 4317)
  const env = { PATH: process.env.PATH, HOME: home, TMPDIR: tmp, PORT: String(port), TERRARIUM_HUB: 'http://127.0.0.1:9',
    CLAUDE_DIR: path.join(home, '.claude', 'projects'), TERRARIUM_CLAUDE: path.join(tmp, 'no-claude') }
  const server = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] })
  let out = ''
  server.stdout.on('data', (d) => { out += d }); server.stderr.on('data', (d) => { out += d })
  try {
    let up = false
    for (let i = 0; i < 100 && !up; i++) {
      try { up = (await get(port, '/web/main.js')).status === 200 } catch { await new Promise((r) => setTimeout(r, 100)) }
    }
    assert.ok(up, 'the server answers')

    await t.test('main() always builds the handler with a real auth', async () => {
      assert.equal((await get(port, '/snapshot')).status, 401)
      assert.equal((await get(port, '/snapshot', { 'x-terrarium-secret': readSecret(dir) })).status, 200)
    })

    await t.test('local-secret is created with mode 0600 and is never logged', async () => {
      const secret = readSecret(dir)
      assert.ok(secret)
      assert.equal(fs.statSync(path.join(dir, 'local-secret')).mode & 0o777, 0o600)
      const lines = []
      assert.equal(await runCommand(['open'], { dir, env: { PORT: String(port) }, log: (l) => lines.push(l), openBrowser: () => true }), 0)
      await get(port, '/snapshot', { 'x-terrarium-secret': 'wrong' })
      await new Promise((r) => setTimeout(r, 200))
      assert.ok(!out.includes(secret) && !lines.join('\n').includes(secret), 'not in the server output nor the CLI output')
    })

    await t.test('node server.js open prints and opens a one-time link that sets the cookie', async () => {
      const lines = [], opened = []
      const code = await runCommand(['open'], { dir, env: { PORT: String(port) }, log: (l) => lines.push(l), openBrowser: (u) => opened.push(u) })
      assert.equal(code, 0)
      assert.equal(opened.length, 1)
      const u = new URL(opened[0])
      assert.equal(u.origin, `http://localhost:${port}`)
      assert.equal(u.pathname, '/open')
      assert.ok(lines.join('\n').includes(opened[0]))
      const first = await get(port, u.pathname + u.search)
      assert.equal(first.status, 302)
      const cookie = first.headers['set-cookie'][0].split(';')[0]
      assert.equal((await get(port, '/snapshot', { cookie })).status, 200)
      assert.equal((await get(port, u.pathname + u.search)).status, 401, 'the link works once')
    })

    await t.test('open says so when no server answers or there is no secret', async () => {
      const lines = []
      assert.equal(await runCommand(['open'], { dir, env: { PORT: String(await freePort()) }, log: (l) => lines.push(l), openBrowser: () => assert.fail('opened') }), 1)
      assert.match(lines.join('\n'), /no terrarium server answers on port/)
      assert.equal(await runCommand(['open'], { dir: tmpDir(), env: { PORT: String(port) }, log: (l) => lines.push(l), openBrowser: () => assert.fail('opened') }), 1)
      assert.match(lines.join('\n'), /no install secret yet/)
    })

    await t.test('golden, perf-frame and shot open the page with a cookie from /open', async () => {
      const c = await localCookie(`http://localhost:${port}/?lang=vi`, home)
      assert.equal(c.name, 'tr_local')
      assert.equal(c.url, `http://localhost:${port}`)
      assert.equal(c.httpOnly, true)
      assert.equal(c.sameSite, 'Strict')
      assert.equal((await get(port, '/', { cookie: `${c.name}=${c.value}` })).status, 200)
      const sent = []
      await openLocal({ send: async (m, params) => { sent.push([m, params]); return { result: {} } } }, `http://localhost:${port}/`, home)
      assert.equal(sent.length, 1)
      assert.equal(sent[0][0], 'Network.setCookie')
      assert.equal((await get(port, '/snapshot', { cookie: `tr_local=${sent[0][1].value}` })).status, 200)
      // a server from before SEC-12 (no /open), e.g. the base of a perf comparison: opened as it is
      const old = http.createServer()
      const oldPort = await new Promise((r) => old.listen(0, '127.0.0.1', () => r(old.address().port)))
      old.on('request', createHandler({ snapshot: () => ({}), scan: () => {}, port: oldPort, allowedHosts: [] }))
      try { assert.equal(await localCookie(`http://localhost:${oldPort}/`, tmpDir()), null) } finally { old.close() }
      await assert.rejects(localCookie(`http://localhost:${port}/`, tmpDir()), /no install secret/)
      for (const tool of ['golden.mjs', 'perf-frame.mjs', 'shot.mjs']) {
        const src = fs.readFileSync(path.join(ROOT, 'tools', tool), 'utf8')
        assert.match(src, /import \{[^}]*\bopenLocal\b[^}]*\} from '\.\/local-open\.mjs'/, tool)
        assert.ok(src.indexOf('openLocal(') < src.indexOf("'Page.navigate'"), tool + ' sets the cookie before it opens the page')
      }
    })
  } finally {
    server.kill()
  }
})
