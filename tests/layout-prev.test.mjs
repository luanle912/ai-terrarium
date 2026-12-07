// GET /api/layout/prev (GĐ5 Task 9, Q12): the island as it was before the last Done, island-layout.prev.json, read
// only. Guarded as GET /api/layout is (our own origin and X-Terrarium: layout); the file is the store's own name, never
// a path from the request; a missing, broken or oversized file answers null (200), never a stack. The server is run
// on a free port with a temporary directory only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { createRequire } from 'node:module'
import { loadWeb } from './web.mjs'
const require = createRequire(import.meta.url)
const { createHandler } = require('../server.js')
const { createLayoutStore, FILE } = require('../lib/layout-store.js')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutSchema } = loadWeb('layout-schema')

const D = LayoutDefault.make()
const PREV = 'island-layout.prev.json'
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'terr-prev-'))
function request(port, { method = 'GET', path: p = '/api/layout/prev', headers = {} } = {}) {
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
async function serve(layout) {
  const srv = http.createServer()
  await new Promise(r => srv.listen(0, '127.0.0.1', r))
  const port = srv.address().port
  srv.on('request', createHandler({ snapshot: () => ({}), scan: () => {}, port, layout }))
  const ok = { host: `localhost:${port}`, 'x-terrarium': 'layout' }
  return { port, ok, close: () => new Promise(r => srv.close(r)) }
}

test('GET /api/layout/prev: guarded as GET /api/layout; null with no previous island, the first after two Dones',
  async () => {
    const dir = tmpDir()
    let t = 10
    const store = await createLayoutStore(dir, { now: () => t })
    const { port, ok, close } = await serve(() => store)
    try {
      const host = { host: ok.host }
      assert.equal((await request(port, { headers: host })).status, 403, 'no header')
      assert.equal((await request(port, { headers: { ...host, 'x-terrarium': 'settings' } })).status, 403,
        "another action's header")
      const foreign = { ...ok, origin: 'http://evil.example' }
      assert.equal((await request(port, { headers: foreign })).status, 403, 'a foreign origin')
      const none = await request(port, { headers: { ...ok, origin: `http://localhost:${port}` } })
      assert.equal(none.status, 200)
      assert.equal(none.headers['cache-control'], 'no-store')
      assert.equal(JSON.parse(none.body), null)
      await store.put(D, 0)
      t = 20
      const moved = structuredClone(D)
      moved.items.find(i => i.d === 'desk').x += 1
      await store.put(moved, 1)
      const got = await request(port, { headers: ok })
      assert.equal(got.status, 200)
      assert.deepEqual(JSON.parse(got.body), { layout: D, savedAt: 10 })
      // read only: no write route; a query or a longer path is no path to another file
      for (const method of ['PUT', 'POST', 'DELETE'])
        assert.equal((await request(port, { method, headers: ok })).status, 405, method)
      const q = await request(port, { path: '/api/layout/prev?file=../' + FILE, headers: ok })
      assert.deepEqual(JSON.parse(q.body), { layout: D, savedAt: 10 }, 'the query is ignored')
      const sub = await request(port, { path: '/api/layout/prev/../../' + FILE, headers: ok })
      assert.notEqual(sub.status, 200)
      assert.equal(fs.readFileSync(path.join(dir, FILE), 'utf8').includes('"rev":2'), true, 'nothing written')
    } finally {
      await close()
    }
  })

test('GET /api/layout/prev: a broken, oversized or newer file answers null (200) and is left alone; no store: 500',
  async () => {
    const dir = tmpDir(), f = path.join(dir, PREV)
    const store = await createLayoutStore(dir)
    let fail = false
    const { port, ok, close } = await serve(() => (fail ? Promise.reject(new Error('no store')) : store))
    try {
      const pad = 'x'.repeat(LayoutSchema.MAX_BYTES)
      for (const body of ['{"rev": 2, "lay', JSON.stringify({ rev: 1, savedAt: 1, layout: { ...D, pad } }),
        JSON.stringify({ rev: 1, savedAt: 1, layout: { ...D, v: LayoutSchema.VERSION + 1 } }),
        JSON.stringify({ rev: 1, savedAt: 1, layout: { ...D, pad: pad.repeat(4) } })]) {
        fs.writeFileSync(f, body)
        const r = await request(port, { headers: ok })
        assert.equal(r.status, 200)
        assert.equal(r.body, 'null')
        assert.equal(fs.readFileSync(f, 'utf8'), body)
      }
      fail = true
      const r = await request(port, { headers: ok })
      assert.equal(r.status, 500)
      assert.equal(r.body, 'error', 'no stack')
    } finally {
      await close()
    }
  })

test('GET /api/layout/prev: a store whose prev() throws answers 500 with no stack', async () => {
  const { port, ok, close } = await serve(() => ({ prev() { throw new Error('secret /path/stack') } }))
  try {
    const r = await request(port, { headers: ok })
    assert.equal(r.status, 500)
    assert.equal(r.body, 'error')
  } finally {
    await close()
  }
})
