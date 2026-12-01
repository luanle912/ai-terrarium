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

function createLocalAuth({ dir, now = Date.now, random = (n) => crypto.randomBytes(n) } = {}) {
  let secret = readSecret(dir)
  if (!secret) { secret = hex(random(32)); writePrivate(dir, SECRET_FILE, secret) }
  try { fs.chmodSync(path.join(dir, SECRET_FILE), 0o600) } catch {}
  const secretHash = sha(secret)

  // sha256(token) hex → expires at (ms)
  const sessions = new Map()
  try {
    const saved = JSON.parse(fs.readFileSync(path.join(dir, SESSIONS_FILE), 'utf8'))
    for (const [k, exp] of Object.entries(saved && saved.sessions || {})) if (/^[0-9a-f]{64}$/.test(k) && Number.isFinite(exp)) sessions.set(k, exp)
  } catch {}
  const tickets = new Map()

  const prune = (m) => { const t = now(); for (const [k, exp] of m) if (exp <= t) m.delete(k) }
  const save = () => {
    prune(sessions)
    while (sessions.size > MAX_SESSIONS) sessions.delete(sessions.keys().next().value)   // the oldest go first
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
    const k = hex(sha(token)), exp = sessions.get(k)
    if (exp === undefined) return false
    if (exp > now()) return true
    sessions.delete(k)
    return false
  }
  function newSession() {
    const token = hex(random(32))
    sessions.set(hex(sha(token)), now() + SESSION_MS)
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

module.exports = { createLocalAuth, readSecret, runOpenCommand, cookieOf, HEADER, COOKIE, SECRET_FILE, SESSIONS_FILE, SESSION_MS, TICKET_MS }
