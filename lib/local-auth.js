'use strict'
// Who may talk to the local server (SEC-12): every request carries the install secret (header x-terrarium-secret,
// the CLI and the wallpaper app) or a web session (cookie tr_local, the browser). The install secret is 32 random
// bytes in <dir>/local-secret (0600), made on first start and never logged. A browser gets its web session from a
// one-time link the CLI prints (`node server.js open`): GET /open?t=<ticket> sets the cookie and sends it to /.
// The cookie holds a web-session token of its own, never the install secret; the server keeps only its SHA-256, in
// RAM and in <dir>/web-sessions.json (0600), for 30 days. Tickets live in RAM only, for 60 s, and work once.

const fs = require('fs')
const path = require('path')
const http = require('http')
const crypto = require('crypto')

const SECRET_FILE = 'local-secret'
const SESSIONS_FILE = 'web-sessions.json'
const HEADER = 'x-terrarium-secret'
const COOKIE = 'tr_local'
const SESSION_MS = 30 * 24 * 3600 * 1000
const TICKET_MS = 60 * 1000
const MAX_SESSIONS = 64
const USED_SAVE_MS = 10 * 60 * 1000
const SECRET_RE = /^[0-9a-f]{64}$/

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest()
const hex = (b) => Buffer.from(b).toString('hex')

// The install secret in dir, or null when there is none (or it is not one we wrote).
function readSecret(dir) {
  try { const s = fs.readFileSync(path.join(dir, SECRET_FILE), 'utf8').trim(); return SECRET_RE.test(s) ? s : null } catch { return null }
}

function writePrivate(dir, name, text) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  const file = path.join(dir, name), tmp = path.join(dir, `.${name}.${process.pid}.tmp`)
  fs.writeFileSync(tmp, text, { mode: 0o600 })
  fs.chmodSync(tmp, 0o600)
  fs.renameSync(tmp, file)
}

// The value of one cookie in a Cookie header, or null.
function cookieOf(header, name) {
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim()
  }
  return null
}

// The install secret: made with an exclusive create, so of two servers starting together one writes it and the other
// reads that one (never two secrets). A file that holds no secret of ours (broken) is replaced.
function ensureSecret(dir, random) {
  const have = readSecret(dir)
  if (have) return have
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  const fresh = hex(random(32))
  try {
    fs.writeFileSync(path.join(dir, SECRET_FILE), fresh, { flag: 'wx', mode: 0o600 })
    return fresh
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
  }
  const other = readSecret(dir)
  if (other) return other
  writePrivate(dir, SECRET_FILE, fresh)
  return fresh
}

function createLocalAuth({ dir, now = Date.now, random = (n) => crypto.randomBytes(n) } = {}) {
  const secret = ensureSecret(dir, random)
  try { fs.chmodSync(path.join(dir, SECRET_FILE), 0o600) } catch {}
  const secretHash = sha(secret)

  // sha256(token) hex → { exp: expires at, used: last let in } (ms). Several servers share the file (the ones started
  // per Claude session wait for the port and take over later), so a cookie this one does not know sends it back to the
  // file, and a save merges the file in before it writes.
  const sessions = new Map()
  const readFile = () => {
    const out = new Map()
    try {
      const saved = JSON.parse(fs.readFileSync(path.join(dir, SESSIONS_FILE), 'utf8'))
      for (const [k, v] of Object.entries((saved && saved.sessions) || {})) {
        if (!/^[0-9a-f]{64}$/.test(k)) continue
        const e = typeof v === 'number' ? { exp: v, used: v - SESSION_MS } : v
        if (e && Number.isFinite(e.exp) && Number.isFinite(e.used)) out.set(k, { exp: e.exp, used: e.used })
      }
    } catch {}
    return out
  }
  const merge = (from) => {
    for (const [k, e] of from) {
      const m = sessions.get(k)
      if (!m) sessions.set(k, { ...e })
      else { m.exp = Math.max(m.exp, e.exp); m.used = Math.max(m.used, e.used) }
    }
  }
  merge(readFile())
  const tickets = new Map()

  const prune = (m) => { const t = now(); for (const [k, v] of m) if ((typeof v === 'number' ? v : v.exp) <= t) m.delete(k) }
  let savedAt = now()
  const save = () => {
    merge(readFile())
    prune(sessions)
    // past the cap the least recently used go first (the wallpaper app opens one per window; a browser stays in use)
    if (sessions.size > MAX_SESSIONS) {
      const lru = [...sessions].sort((a, b) => a[1].used - b[1].used)
      for (const [k] of lru.slice(0, sessions.size - MAX_SESSIONS)) sessions.delete(k)
    }
    savedAt = now()
    try { writePrivate(dir, SESSIONS_FILE, JSON.stringify({ sessions: Object.fromEntries(sessions) }) + '\n') } catch {}
  }

  // Compared as SHA-256 digests with timingSafeEqual: the same time whatever the header holds, its length included.
  function hasSecret(req) {
    const got = req.headers[HEADER]
    return typeof got === 'string' && got.length > 0 && crypto.timingSafeEqual(sha(got), secretHash)
  }
  function hasSession(req) {
    const token = cookieOf(req.headers.cookie, COOKIE)
    if (!token) return false
    const k = hex(sha(token))
    if (!sessions.has(k)) merge(readFile())   // made by another server since this one read the file
    const e = sessions.get(k), t = now()
    if (!e) return false
    if (e.exp <= t) { sessions.delete(k); return false }
    e.used = t
    if (t - savedAt > USED_SAVE_MS) save()   // when it was last used reaches the file lazily, not on every request
    return true
  }
  function newSession() {
    const token = hex(random(32)), t = now()
    sessions.set(hex(sha(token)), { exp: t + SESSION_MS, used: t })
    save()
    return token
  }
  return {
    secret: () => secret,
    hasSecret,
    check: (req) => hasSecret(req) || hasSession(req),
    openTicket() {
      prune(tickets)
      const t = hex(random(32))
      tickets.set(t, now() + TICKET_MS)
      return t
    },
    // GET /open?t=<ticket> (or with the install secret, no ticket: the wallpaper app) → the web-session cookie and a
    // 302 to /. Returns false for any other route.
    handleOpen(req, res) {
      const u = new URL(req.url || '/', 'http://x')
      if (u.pathname !== '/open') return false
      // GET only: a HEAD (a link preview) must not use the ticket up
      if (req.method !== 'GET') { res.writeHead(405, { Allow: 'GET' }); res.end('Method Not Allowed'); return true }
      prune(tickets)
      const t = u.searchParams.get('t')
      const byTicket = !!t && tickets.has(t)
      if (byTicket) tickets.delete(t)
      if (!byTicket && !hasSecret(req)) {
        res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end('This link has expired or was already used. Run `node server.js open` for a new one.\n')
        return true
      }
      res.writeHead(302, {
        'Set-Cookie': `${COOKIE}=${newSession()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}`,
        Location: '/', 'Cache-Control': 'no-store',
      })
      res.end()
      return true
    },
  }
}

// `node server.js open`: asks the running server for a ticket with the install secret, then prints and opens
// http://localhost:<port>/open?t=<ticket>. ctx: { dir, port, log, openBrowser }. 0 done, 1 no server / refused.
function requestTicket(port, secret) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/api/open-ticket',
      headers: { host: `localhost:${port}`, [HEADER]: secret, 'content-length': 0 }, timeout: 5000 }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (d) => { body += d })
      res.on('end', () => resolve({ status: res.statusCode, body }))
    })
    req.on('timeout', () => req.destroy(new Error('timed out')))
    req.on('error', reject)
    req.end()
  })
}

async function runOpenCommand(args, { dir, port, log, openBrowser }) {
  if (args.length) { log('usage: server.js open'); return 2 }
  const secret = readSecret(dir)
  if (!secret) { log('open: no install secret yet. Start the server (node server.js), then run this again.'); return 1 }
  let r
  try { r = await requestTicket(port, secret) } catch { log(`open: no terrarium server answers on port ${port}. Start it with: node server.js`); return 1 }
  let ticket = null
  try { ticket = JSON.parse(r.body).ticket } catch {}
  if (r.status !== 200 || typeof ticket !== 'string' || !/^[0-9a-f]{64}$/.test(ticket)) {
    log(`open: the server on port ${port} refused (${r.status}). Is it this install's server?`)
    return 1
  }
  const url = `http://localhost:${port}/open?t=${ticket}`
  log(`Open ${url}  (works once, for 60 s)`)
  try { (openBrowser || require('./publisher.js').makeOpenBrowser())(url) } catch {}
  return 0
}

module.exports = { createLocalAuth, readSecret, runOpenCommand, cookieOf, HEADER, COOKIE, SECRET_FILE, SESSIONS_FILE, SESSION_MS, TICKET_MS, MAX_SESSIONS }
