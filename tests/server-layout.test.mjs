// GET /api/layout and the snapshot's layoutRev (docs/specs/2026-11-20-island-builder-design.md §8). The route is
// guarded as /api/settings is (our own origin and the X-Terrarium header); the writes are in
// tests/server-layout-put.test.mjs. The server is only ever run on a free port with a temporary HOME, no hub and no
// `claude` CLI.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { loadWeb } from './web.mjs'
const require = createRequire(import.meta.url)
const { createHandler } = require('../server.js')
const { createLayoutStore, FILE } = require('../lib/layout-store.js')
const { LayoutDefault } = loadWeb('layout-default')

const D = LayoutDefault.make()
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'terr-srv-layout-'))
function request(port, { method = 'GET', path: p = '/', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: p, headers }, res => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', c => (body += c))
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }))
    })
    req.on('error', reject)
    req.end()
  })
}

test('GET /api/layout: 403 without the X-Terrarium header or from another origin, 200 with it; an empty PUT is 400',
  async () => {
    const dir = tmpDir()
    fs.writeFileSync(path.join(dir, FILE), JSON.stringify({ rev: 3, savedAt: 1, layout: D }))
    const store = await createLayoutStore(dir)
    const srv = http.createServer()
    await new Promise(r => srv.listen(0, '127.0.0.1', r))
    const port = srv.address().port
    srv.on('request', createHandler({ snapshot: () => ({}), scan: () => {}, port, layout: () => store }))
    const host = { host: `localhost:${port}` }
    try {
      assert.equal((await request(port, { path: '/api/layout', headers: host })).status, 403, 'no header')
      const other = { ...host, 'x-terrarium': 'settings' }
      const otherAnswer = await request(port, { path: '/api/layout', headers: other })
      assert.equal(otherAnswer.status, 403, 'another action\'s header')
      const foreign = { ...host, 'x-terrarium': 'layout', origin: 'http://evil.example' }
      assert.equal((await request(port, { path: '/api/layout', headers: foreign })).status, 403, 'a foreign origin')
      const ok = await request(port, { path: '/api/layout', headers: { ...host, 'x-terrarium': 'layout',
        origin: `http://localhost:${port}` } })
      assert.equal(ok.status, 200)
      assert.equal(ok.headers['cache-control'], 'no-store')
      assert.deepEqual(JSON.parse(ok.body), { rev: 3, layout: D })
      // GĐ2 Task 11 opens PUT (tests/server-layout-put.test.mjs): a PUT with no body is a bad request
      const put = await request(port, { method: 'PUT', path: '/api/layout',
        headers: { ...host, 'x-terrarium': 'layout' } })
      assert.equal(put.status, 400)
    } finally {
      await new Promise(r => srv.close(r))
    }
  })

test('GET /api/layout passes on a notice; a store that fails to load answers 500', async () => {
  const dir = tmpDir()
  fs.writeFileSync(path.join(dir, FILE), '{"rev": 2, "lay')
  fs.utimesSync(path.join(dir, FILE), new Date(Date.now() - 10_000), new Date(Date.now() - 10_000))
  const store = await createLayoutStore(dir)
  const srv = http.createServer()
  await new Promise(r => srv.listen(0, '127.0.0.1', r))
  const port = srv.address().port
  let fail = false
  srv.on('request', createHandler({ snapshot: () => ({}), scan: () => {}, port,
    layout: () => (fail ? Promise.reject(new Error('no store')) : store) }))
  const headers = { host: `localhost:${port}`, 'x-terrarium': 'layout' }
  try {
    assert.deepEqual(JSON.parse((await request(port, { path: '/api/layout', headers })).body),
      { rev: 0, layout: null, notice: 'reset-bad' })
    fail = true
    assert.equal((await request(port, { path: '/api/layout', headers })).status, 500)
  } finally {
    await new Promise(r => srv.close(r))
  }
})

const freePort = () => new Promise(r => {
  const s = net.createServer().listen(0, '127.0.0.1', () => {
    const p = s.address().port
    s.close(() => r(p))
  })
})

test('the running server: the snapshot carries layoutRev, the file under HOME is served and followed', async () => {
  const tmp = tmpDir(),
    home = path.join(tmp, 'home'),
    cfg = path.join(home, '.claude-terrarium')
  fs.mkdirSync(path.join(home, '.claude', 'projects'), { recursive: true })
  fs.mkdirSync(cfg, { recursive: true })
  fs.writeFileSync(path.join(cfg, FILE), JSON.stringify({ rev: 5, savedAt: 1, layout: D }))
  const port = await freePort()
  const server = spawn(process.execPath, [new URL('../server.js', import.meta.url).pathname], {
    env: { PATH: process.env.PATH, HOME: home, TMPDIR: tmp, PORT: String(port), TERRARIUM_HUB: 'http://127.0.0.1:9',
      CLAUDE_DIR: path.join(home, '.claude', 'projects'), TERRARIUM_CLAUDE: path.join(tmp, 'no-claude') },
    stdio: 'ignore',
  })
  const headers = { host: `localhost:${port}` }
  try {
    let snap = null
    for (let i = 0; i < 100 && !snap; i++) {
      // SEC-12: the install secret the server writes under HOME as it starts (lib/local-auth.js)
      try { headers['x-terrarium-secret'] = fs.readFileSync(path.join(cfg, 'local-secret'), 'utf8'); snap = JSON.parse((await request(port, { path: '/snapshot', headers })).body) }
      catch { await new Promise(r => setTimeout(r, 100)) }
    }
    assert.ok(snap, 'the server answers')
    assert.equal(snap.layoutRev, 5)
    const got = await request(port, { path: '/api/layout', headers: { ...headers, 'x-terrarium': 'layout' } })
    assert.deepEqual(JSON.parse(got.body), { rev: 5, layout: D })
    fs.writeFileSync(path.join(cfg, FILE), JSON.stringify({ rev: 6, savedAt: 2, layout: D }) + '\n')
    assert.equal(JSON.parse((await request(port, { path: '/snapshot', headers })).body).layoutRev, 6)
  } finally {
    server.kill()
  }
})
