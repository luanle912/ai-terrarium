// The editor's writes to the server (docs/specs/2026-11-20-island-builder-design.md §8; GĐ2 Task 11): PUT /api/layout
// (Done), PUT /api/layout/draft and DELETE /api/layout/draft, guarded as /api/settings is (our own origin, the
// X-Terrarium header), a body over MAX_BYTES refused before it is read whole, the document checked by the page's own
// rules in a worker thread (lib/layout-check.js). Temporary directories only; the running server on a free port with a
// temporary HOME, no hub and no `claude` CLI.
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
import { heavy } from '../tools/fixtures/heavy-layout.js'
import { town } from '../tools/fixtures/town-layout.js'
import { steadyAsync } from './timing.mjs'
const require = createRequire(import.meta.url)
const { createHandler, readBody } = require('../server.js')
const { createLayoutStore, FILE, DRAFT, MAX_BODY } = require('../lib/layout-store.js')
const { createChecker } = require('../lib/layout-check.js')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutSchema } = loadWeb('layout-schema')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')

const D = LayoutDefault.make()
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'terr-srv-put-'))
const movedDesk = () => {
  const d = structuredClone(D)
  d.items.find(i => i.d === 'desk').x += 1
  return d
}
const twoDesks = () => {
  const d = structuredClone(D)
  d.items.push({ ...structuredClone(d.items.find(i => i.id === 'desk.0')), id: 'desk.on.desk' })
  return d
}

// body: an object (sent as JSON with its length), a string, or { chunks } sent with no length (chunked)
function request(port, { method = 'GET', path: p = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    let text = null
    if (body !== undefined && !body.chunks) {
      text = typeof body === 'string' ? body : JSON.stringify(body)
      headers = { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text), ...headers }
    }
    const req = http.request({ host: '127.0.0.1', port, method, path: p, headers }, res => {
      let out = ''
      res.setEncoding('utf8')
      res.on('data', c => (out += c))
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: out }))
    })
    // the server may close the socket on a body it refused while the rest is still being sent
    req.on('error', e => (e.code === 'ECONNRESET' || e.code === 'EPIPE' ? null : reject(e)))
    if (body && body.chunks) for (const c of body.chunks) req.write(c)
    else if (text !== null) req.write(text)
    req.end()
  })
}
const parse = r => JSON.parse(r.body)

async function rig(opts = {}) {
  const dir = tmpDir()
  const store = await createLayoutStore(dir, opts)
  const srv = http.createServer()
  await new Promise(r => srv.listen(0, '127.0.0.1', r))
  const port = srv.address().port
  srv.on('request', createHandler({ snapshot: () => ({}), scan: () => {}, port, layout: () => store }))
  const host = { host: `localhost:${port}` }
  const ok = { ...host, 'x-terrarium': 'layout', origin: `http://localhost:${port}` }
  const call = (method, p, body, headers = ok) => request(port, { method, path: p, headers, body })
  return { dir, store, port, host, ok, call, close: () => new Promise(r => srv.close(r)) }
}

test('the cap on a write body is the layout\'s own MAX_BYTES', () => {
  assert.equal(MAX_BODY, LayoutSchema.MAX_BYTES)
})

test('every write route: 403 without the X-Terrarium header, with another action\'s, or from another origin',
  async () => {
    const r = await rig()
    try {
      const body = { baseRev: 0, layout: D, tab: 'A' }
      for (const [method, p] of [['PUT', '/api/layout'], ['PUT', '/api/layout/draft'], ['DELETE', '/api/layout/draft']]) {
        assert.equal((await r.call(method, p, body, r.host)).status, 403, `${method} ${p} no header`)
        assert.equal((await r.call(method, p, body, { ...r.host, 'x-terrarium': 'settings' })).status, 403,
          `${method} ${p} settings header`)
        assert.equal((await r.call(method, p, body, { ...r.ok, origin: 'http://evil.example' })).status, 403,
          `${method} ${p} foreign origin`)
        assert.equal((await r.call(method, p, body, { ...r.ok, host: 'evil.example' })).status, 403,
          `${method} ${p} foreign host`)
      }
      assert.equal(fs.existsSync(path.join(r.dir, FILE)), false, 'nothing written')
      assert.equal(fs.existsSync(path.join(r.dir, DRAFT)), false)
    } finally {
      await r.close()
    }
  })

test('a body of 300 KB is 413, said by its length or found while it is read; nothing written', async () => {
  const r = await rig()
  try {
    const big = JSON.stringify({ baseRev: 0, tab: 'A', layout: D, pad: 'x'.repeat(300 * 1024) })
    for (const p of ['/api/layout', '/api/layout/draft']) {
      assert.equal((await r.call('PUT', p, big)).status, 413, p + ' with its length')
      const chunks = []
      for (let i = 0; i < big.length; i += 16 * 1024) chunks.push(big.slice(i, i + 16 * 1024))
      assert.equal((await r.call('PUT', p, { chunks })).status, 413, p + ' chunked')
    }
    assert.equal(fs.existsSync(path.join(r.dir, FILE)), false)
    assert.equal(fs.existsSync(path.join(r.dir, DRAFT)), false)
    assert.equal((await r.call('PUT', '/api/layout', { baseRev: 0, layout: D, tab: 'A' })).status, 200,
      'the server still answers')
  } finally {
    await r.close()
  }
})

test('400 for a body that is not a write: not JSON, no tab, a bad tab, no baseRev, a layout that is no object',
  async () => {
    const r = await rig()
    try {
      const bad = [
        ['PUT', '/api/layout', '{"baseRev": 0,'],
        ['PUT', '/api/layout', { baseRev: 0, layout: D }],
        ['PUT', '/api/layout', { baseRev: 0, layout: D, tab: '../x' }],
        ['PUT', '/api/layout', { baseRev: 0, layout: D, tab: 'x'.repeat(65) }],
        ['PUT', '/api/layout', { layout: D, tab: 'A' }],
        ['PUT', '/api/layout', { baseRev: -1, layout: D, tab: 'A' }],
        ['PUT', '/api/layout', { baseRev: 0, layout: [D], tab: 'A' }],
        ['PUT', '/api/layout', { baseRev: 0, tab: 'A' }],
        ['PUT', '/api/layout/draft', { baseRev: 0, layout: null, tab: 'A' }],
        ['PUT', '/api/layout/draft', { baseRev: 1.5, layout: D, tab: 'A' }],
        ['DELETE', '/api/layout/draft', { tab: 7 }],
        ['PUT', '/api/layout', '[1]'],
      ]
      for (const [method, p, body] of bad)
        assert.equal((await r.call(method, p, body)).status, 400, `${method} ${p} ${JSON.stringify(body).slice(0, 60)}`)
    } finally {
      await r.close()
    }
  })

test('PUT /api/layout: 200 with the new rev, 409 with the rev now, 422 with the rules\' issues', async () => {
  const r = await rig()
  try {
    const put = (layout, baseRev, tab = 'A') => r.call('PUT', '/api/layout', { baseRev, layout, tab })
    const ok = await put(movedDesk(), 0)
    assert.equal(ok.status, 200)
    assert.equal(ok.headers['cache-control'], 'no-store')
    assert.deepEqual(parse(ok), { ok: true, rev: 1 })
    assert.deepEqual(r.store.get(), { rev: 1, layout: movedDesk() })
    const stale = await put(D, 0)
    assert.equal(stale.status, 409)
    assert.equal(parse(stale).rev, 1)
    const overlap = await put(twoDesks(), 1)
    assert.equal(overlap.status, 422)
    assert.ok(parse(overlap).issues.some(i => i.code === 'fit.overlap'), overlap.body)
    const schema = await put({ ...D, size: 'xl' }, 1)
    assert.equal(schema.status, 422)
    assert.deepEqual(parse(await put(null, 1)), { ok: true, rev: 2 }, 'null: the default again')
    assert.equal(r.store.rev(), 2)
  } finally {
    await r.close()
  }
})

test('the draft: saved, the lock refused to another tab (409), taken, dropped; GET carries it', async () => {
  let t = 5_000_000
  const r = await rig({ now: () => t })
  try {
    const draft = (tab, layout = D, more = {}) => r.call('PUT', '/api/layout/draft', { baseRev: 0, layout, tab, ...more })
    const drop = tab => r.call('DELETE', '/api/layout/draft', { tab })
    const get = async () => parse(await r.call('GET', '/api/layout'))
    assert.deepEqual(parse(await draft('tab-A')), { ok: true, at: t })
    assert.deepEqual((await get()).draft, { layout: D, baseRev: 0, editor: 'tab-A', at: t, fresh: true })
    t += 1500
    const refused = await draft('tab-B', movedDesk())
    assert.equal(refused.status, 409)
    assert.deepEqual(parse(refused), { ok: false, status: 409, editor: 'tab-A', at: t - 1500 })
    assert.equal((await drop('tab-B')).status, 409)
    assert.equal((await r.call('PUT', '/api/layout', { baseRev: 0, layout: movedDesk(), tab: 'tab-B' })).status, 409,
      'nor Done over the lock of another tab')
    assert.deepEqual(parse(await draft('tab-B', movedDesk(), { take: true })), { ok: true, at: t })
    assert.equal((await draft('tab-A')).status, 409, 'the tab taken over may not save its draft')
    assert.equal((await get()).draft.editor, 'tab-B')
    assert.equal((await draft('tab-B', twoDesks())).status, 422, 'a draft may not hold what is refused')
    assert.deepEqual(parse(await drop('tab-B')), { ok: true })
    assert.equal('draft' in (await get()), false)
    assert.equal(fs.existsSync(path.join(r.dir, DRAFT)), false)
  } finally {
    await r.close()
  }
})

test('the checker in its worker answers as the page\'s own check; a stuck one is stopped and a new one started',
  async () => {
    const c = createChecker()
    try {
      for (const doc of [D, heavy(), twoDesks(), movedDesk()]) {
        const here = LayoutRules.check(doc, LayoutBuild.build(doc, { events: [], own: true }), { before: null })
        assert.deepEqual(await c.check(doc), JSON.parse(JSON.stringify(here)))
      }
      // the event loop is free while the worker builds: a timer set now fires long before six builds (15-20 ms each
      // on this thread) would end
      // (read as the suite's timing gates read, tests/timing.mjs: the median of nine, up to three batches)
      const docs = Array.from({ length: 6 }, heavy)
      const lateness = async () => {
        const t0 = performance.now()
        const late = new Promise(res => setTimeout(() => res(performance.now() - t0), 0))
        await Promise.all([...docs.map(d => c.check(d)), late])
        return late
      }
      const g = await steadyAsync(lateness, 50, { warm: 1, strict: true })
      assert.ok(g.ok, `timer late by ${g.said}`)
    } finally {
      await c.close()
    }
    const slow = createChecker({ timeoutMs: 1 })
    await assert.rejects(slow.check(heavy()), /timed out|restarted/)
    await slow.close()
  })

// GĐ4a Task 4 carry (the Task 3 review): the worker reads the document's size: a small island's 17th desk is refused
// (its cap 16 since GĐ4a Task 12; 20 before)
test('the checker refuses a 17th desk on a small island (limit.desk 16) and takes the 16', async () => {
  const doc = town('s'),
    built = LayoutBuild.build(doc, { own: true })
  const spot = []
  for (let y = built.grid.y0; y < built.grid.y0 + built.grid.h && !spot.length; y++)
    for (let x = built.grid.x0; x < built.grid.x0 + built.grid.w && !spot.length; x++)
      if (!LayoutRules.fits(built, { d: 'desk', x, y, f: 0 }).some(q => q.cls === 'reject' && !/^limit\./.test(q.code)))
        spot.push(x, y)
  assert.equal(spot.length, 2, 'a free place for one more desk')
  const over = { ...doc, items: [...doc.items, { id: 'desk.17', d: 'desk', x: spot[0], y: spot[1] }] }
  assert.equal(LayoutSchema.clean(over).ok, true)
  const c = createChecker()
  try {
    assert.deepEqual((await c.check(doc)).filter(i => i.cls === 'reject' || i.cls === 'pending'), [])
    const got = (await c.check(over)).filter(i => i.cls === 'reject')
    assert.deepEqual(got.map(i => [i.code, i.args && i.args.max]).sort(), [['limit.desk', 16], ['limit.item', 16]])
  } finally {
    await c.close()
  }
})

// GĐ4b Task 8 (plan Q3): the medium island holds three lakes; the checker refuses a fourth (limit.lake 3), whichever
// size of lake it is, and takes the three
test('the checker refuses a fourth lake on the medium island (limit.lake 3) and takes three', async () => {
  const lake = (id, x, y) => ({ id, d: 'scenery.lake.s', x, y })
  const three = { ...LayoutDefault.blank('m'), items: [lake('a', 4, -4), lake('b', 14, -4), lake('c', 24, -4)] }
  const four = { ...three, items: [...three.items, lake('d', 4, 6)] }
  assert.equal(LayoutSchema.clean(four).ok, true)
  const c = createChecker()
  try {
    assert.deepEqual((await c.check(three)).filter(i => i.cls === 'reject' || i.cls === 'pending'), [])
    const got = (await c.check(four)).filter(i => i.cls === 'reject' || i.cls === 'pending')
    assert.deepEqual(got.map(i => [i.code, i.id, i.args && i.args.max]).sort(), [['limit.item', 'd', 3],
      ['limit.lake', 'd', 3]])
    // a large lake for the fourth: the group's cap alone (one of its definition)
    const big = { ...three, items: [...three.items, { id: 'd', d: 'scenery.lake.l', x: 4, y: 6 }] }
    const by = (await c.check(big)).filter(i => /^limit\./.test(i.code))
    assert.deepEqual(by.map(i => [i.code, i.args.max, i.args.n]), [['limit.lake', 3, 4]])
  } finally {
    await c.close()
  }
})

const freePort = () => new Promise(r => {
  const s = net.createServer().listen(0, '127.0.0.1', () => {
    const p = s.address().port
    s.close(() => r(p))
  })
})

test('the running server: a PUT is saved under HOME and the next snapshot carries its layoutRev; GET has the draft',
  async () => {
    const tmp = tmpDir(),
      home = path.join(tmp, 'home'),
      cfg = path.join(home, '.claude-terrarium')
    fs.mkdirSync(path.join(home, '.claude', 'projects'), { recursive: true })
    const port = await freePort()
    assert.notEqual(port, 4317)
    const server = spawn(process.execPath, [new URL('../server.js', import.meta.url).pathname], {
      env: { PATH: process.env.PATH, HOME: home, TMPDIR: tmp, PORT: String(port), TERRARIUM_HUB: 'http://127.0.0.1:9',
        CLAUDE_DIR: path.join(home, '.claude', 'projects'), TERRARIUM_CLAUDE: path.join(tmp, 'no-claude') },
      stdio: 'ignore',
    })
    const host = { host: `localhost:${port}` }
    const ok = { ...host, 'x-terrarium': 'layout' }
    try {
      let snap = null
      for (let i = 0; i < 100 && !snap; i++) {
        // SEC-12: the install secret the server writes under HOME as it starts (lib/local-auth.js)
        try { ok['x-terrarium-secret'] = host['x-terrarium-secret'] = fs.readFileSync(path.join(cfg, 'local-secret'), 'utf8'); snap = parse(await request(port, { path: '/snapshot', headers: host })) }
        catch { await new Promise(r => setTimeout(r, 100)) }
      }
      assert.ok(snap, 'the server answers')
      assert.equal(snap.layoutRev, 0)
      const body = { baseRev: 0, layout: movedDesk(), tab: 'tab-A' }
      assert.equal((await request(port, { method: 'PUT', path: '/api/layout', headers: host, body })).status, 403)
      const put = await request(port, { method: 'PUT', path: '/api/layout', headers: ok, body })
      assert.equal(put.status, 200, put.body)
      assert.deepEqual(parse(put), { ok: true, rev: 1 })
      assert.equal(parse(await request(port, { path: '/snapshot', headers: host })).layoutRev, 1)
      const file = path.join(cfg, FILE)
      assert.equal(fs.statSync(file).mode & 0o777, 0o600)
      assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).layout, movedDesk())
      const d = await request(port, { method: 'PUT', path: '/api/layout/draft', headers: ok,
        body: { baseRev: 1, layout: D, tab: 'tab-A' } })
      assert.equal(d.status, 200, d.body)
      const got = parse(await request(port, { path: '/api/layout', headers: ok }))
      assert.equal(got.rev, 1)
      assert.deepEqual(got.layout, movedDesk())
      assert.deepEqual(got.draft, { layout: D, baseRev: 1, editor: 'tab-A', at: parse(d).at, fresh: true })
    } finally {
      server.kill()
    }
  })

// Whole-branch review of phase 2: an upload the client gives up on settles readBody (rejects), never a pending promise.
test('readBody: an upload cut off before its end rejects; a whole one resolves; one over max null', async () => {
  const got = []
  const srv = http.createServer((req, res) => {
    const max = +req.headers['x-max'] || 1024
    readBody(req, max).then(b => got.push(b === null ? 'null' : b.toString()), e => got.push('rejected: ' + e.message))
      .finally(() => { if (!res.writableEnded) res.end() })
  })
  await new Promise(r => srv.listen(0, '127.0.0.1', r))
  const port = srv.address().port
  const send = (body, { length = body.length, max, cut = false } = {}) => new Promise(resolve => {
    const headers = { 'content-length': length, ...(max ? { 'x-max': max } : {}) }
    const q = http.request({ host: '127.0.0.1', port, method: 'PUT', path: '/', headers }, r => {
      r.resume()
      r.on('end', resolve)
    })
    q.on('error', () => resolve())
    q.write(body)
    if (cut) setTimeout(() => { q.destroy(); resolve() }, 20)
    else q.end()
  })
  try {
    await send('{"a":1}')
    await send('half a bo', { length: 100, cut: true })
    await send('x'.repeat(50), { max: 10 })
    for (let i = 0; i < 50 && got.length < 3; i++) await new Promise(r => setTimeout(r, 10))
    assert.deepEqual(got, ['{"a":1}', 'rejected: body aborted', 'null'])
  } finally {
    srv.closeAllConnections?.()
    await new Promise(r => srv.close(r))
  }
})

// Whole-branch review of phase 2: the checker's worker runs with a heap of its own, held to HEAP_MB (64 MB), beside
// the 5 s timeout: a document that would blow up memory stops the worker, never the server.
test('the checker starts its worker with resourceLimits { old 64 MB, young 16 MB }, timeout 5 s kept', async () => {
  const wt = require('node:worker_threads'), Real = wt.Worker, made = []
  wt.Worker = class extends Real {
    constructor(file, opts) {
      super(file, opts)
      made.push({ opts, limits: this.resourceLimits })
    }
  }
  const id = require.resolve('../lib/layout-check.js')
  const cached = require.cache[id]
  delete require.cache[id]
  let c
  try {
    const fresh = require('../lib/layout-check.js')
    assert.equal(fresh.HEAP_MB, 64)
    assert.equal(fresh.YOUNG_MB, 16)
    c = fresh.createChecker()
    assert.deepEqual(await c.check(D), JSON.parse(JSON.stringify(
      LayoutRules.check(D, LayoutBuild.build(D, { events: [], own: true }), { before: null }))))
  } finally {
    wt.Worker = Real
    if (c) await c.close()
    require.cache[id] = cached
  }
  assert.equal(made.length, 1)
  assert.deepEqual(made[0].opts.resourceLimits, { maxOldGenerationSizeMb: 64, maxYoungGenerationSizeMb: 16 })
  assert.equal(made[0].limits.maxOldGenerationSizeMb, 64, 'as the worker reports it')
  assert.equal(made[0].limits.maxYoungGenerationSizeMb, 16, 'as the worker reports it')
  assert.match(fs.readFileSync(id, 'utf8'), /timeoutMs = 5000/, 'the 5 s timeout stays')
})

// GĐ6b gate (hub RSS < 400 MB): left to V8, the worker's young generation grew past 120 MB under the hub-load run's 200
// setup saves (its heap 150 MB, the hub +175 MB RSS). Held to YOUNG_MB, the worker's whole heap stays small after a
// burst of the gate's own documents, and every check still answers what the page's rules say.
test('a burst of 90 real-size checks leaves the checker worker heap under 64 MB (young generation held)', async () => {
  const wt = require('node:worker_threads'), Real = wt.Worker, made = []
  wt.Worker = class extends Real {
    constructor(file, opts) {
      super(file, opts)
      made.push(this)
    }
  }
  const id = require.resolve('../lib/layout-check.js')
  const cached = require.cache[id]
  delete require.cache[id]
  let c
  try {
    c = require('../lib/layout-check.js').createChecker()
    const docs = [heavy(), town('m'), town('l')].map(d => LayoutSchema.strip(LayoutSchema.clean(d).doc,
      { zoneProjects: false }))
    const want = docs.map(d => JSON.parse(JSON.stringify(
      LayoutRules.check(d, LayoutBuild.build(d, { events: [], own: true }), { before: null }))))
    const got = await Promise.all(Array.from({ length: 90 }, (_, i) => c.check(docs[i % 3])))
    got.forEach((issues, i) => assert.deepEqual(issues, want[i % 3]))
    assert.equal(made.length, 1, 'one worker for the whole burst')
    const h = await made[0].getHeapStatistics()
    assert.ok(h.total_heap_size < 64 * 1048576, `worker heap ${(h.total_heap_size / 1048576).toFixed(0)} MB`)
  } finally {
    wt.Worker = Real
    if (c) await c.close()
    require.cache[id] = cached
  }
})
