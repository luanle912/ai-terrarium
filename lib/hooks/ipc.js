'use strict'
// Server side of the hook IPC channel: a private run/ dir with a Unix socket.
// Hooks write one JSON line per connection; the server never writes back.

const fs = require('fs')
const net = require('net')
const path = require('path')

const IPC_VERSION = 1
const MAX_LINE = 2048
const SOCK = 'run/hook.sock'
const MAX_SOCK_PATH = 100 // macOS limit is ~104 bytes including the NUL
const VENDORS = new Set(['claude', 'codex', 'gemini', 'opencode'])
const STR_KEYS = ['vendor', 'ev', 'sid', 'aid', 'atype', 'parent', 'tool', 'ntype', 'cwd']

function cleanLine(text) {
  if (typeof text !== 'string' || Buffer.byteLength(text) > MAX_LINE) return null
  let raw
  try { raw = JSON.parse(text) } catch { return null }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  if (raw.v !== IPC_VERSION || typeof raw.ts !== 'number' || !Number.isFinite(raw.ts)) return null
  const out = { v: IPC_VERSION }
  for (const k of STR_KEYS) {
    if (raw[k] === undefined) continue
    if (typeof raw[k] !== 'string') return null
    out[k] = raw[k]
  }
  if (!VENDORS.has(out.vendor) || !out.ev || !out.sid) return null
  out.ts = raw.ts
  return out
}

function probe(file) {
  return new Promise((resolve) => {
    const c = net.connect(file)
    const done = (alive) => { clearTimeout(t); c.destroy(); resolve(alive) }
    const t = setTimeout(() => done(false), 200)
    c.on('connect', () => done(true))
    c.on('error', () => done(false))
  })
}

function handle(conn, onLine, log) {
  let buf = Buffer.alloc(0)
  conn.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk])
    let i
    while ((i = buf.indexOf(10)) >= 0) {
      const line = buf.subarray(0, i).toString('utf8')
      buf = buf.subarray(i + 1)
      const clean = line ? cleanLine(line) : null
      if (clean) { try { onLine(clean) } catch (e) { log('hook line handler failed: ' + e.message) } }
    }
    if (buf.length > MAX_LINE * 4) { buf = Buffer.alloc(0); conn.destroy() }
  })
  conn.on('error', () => {})
}

async function listen(dir, onLine, { log = () => {} } = {}) {
  if (process.platform === 'win32') {
    log('hook socket: not available on Windows yet')
    return { close: async () => {}, path: null }
  }
  const run = path.join(dir, path.dirname(SOCK))
  const file = path.join(dir, SOCK)
  if (Buffer.byteLength(file) > MAX_SOCK_PATH) {
    throw new Error('hook socket path too long (' + Buffer.byteLength(file) + ' bytes): ' + file)
  }
  fs.mkdirSync(run, { recursive: true, mode: 0o700 })
  fs.chmodSync(run, 0o700)
  if (fs.existsSync(file) || fs.lstatSync(file, { throwIfNoEntry: false })) {
    if (await probe(file)) throw new Error('hook socket in use')
    fs.unlinkSync(file)
  }
  const conns = new Set()
  const server = net.createServer((conn) => {
    conns.add(conn)
    conn.on('close', () => conns.delete(conn))
    conn.setTimeout(5000, () => conn.destroy())
    handle(conn, onLine, log)
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(file, resolve)
  })
  server.on('error', (e) => log('hook socket error: ' + e.message))
  return {
    path: file,
    close: () => new Promise((resolve) => {
      for (const c of conns) c.destroy()
      server.close(() => { try { fs.unlinkSync(file) } catch {} resolve() })
    }),
  }
}

module.exports = { listen, cleanLine, IPC_VERSION, MAX_LINE, SOCK }
