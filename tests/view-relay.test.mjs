// GĐ6c Task 5: view-only port (lib/view-relay.js) and its lifecycle in server.js.
// Every server and timer lives inside its own test and closes cleanly in finally.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import net from 'node:net'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { createViewRelay } = require('../lib/view-relay.js')
const { writeConfig, readConfig } = require('../lib/terrarium-config.js')
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

const VIEW_TOKEN = 'trv_secretViewToken_1234567890abcdef'
const EXPECTED_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'"

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer()
    s.on('error', reject)
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)) })
  })
}

async function startRelayServer(opts = {}) {
  const cfg = { hub: 'http://127.0.0.1:9', viewToken: VIEW_TOKEN, viewPort: 0, ...opts.config }
  const relay = createViewRelay({ ...opts, config: () => cfg })
  const srv = http.createServer(relay.handler)
  const port = await new Promise((resolve, reject) => {
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => resolve(srv.address().port))
  })
  cfg.viewPort = port
  relay.start()
  const close = async () => {
    relay.stop()
    await new Promise((r) => { srv.close(() => r()); srv.closeAllConnections?.() })
  }
  return { relay, srv, port, cfg, close }
}

function reqRaw(port, p, { method = 'GET', host, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1',
      port,
      method,
      path: p,
      headers: { ...(host === null ? {} : { host: host ?? `127.0.0.1:${port}` }), ...headers },
    }, (res) => {
      const chunks = []
      res.on('data', (d) => chunks.push(d))
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }))
    })
    req.on('error', reject)
    req.end()
  })
}

function openSse(port, p = '/view/events', { headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const events = []
    let buf = ''
    let resRef = null
    let endResolve = null
    const ended = new Promise((r) => { endResolve = r })
    const waiters = []
    const flush = () => {
      for (let i = waiters.length - 1; i >= 0; i--) {
        const w = waiters[i]
        const hit = events.find(w.pred)
        if (hit) { waiters.splice(i, 1); w.resolve(hit) }
      }
    }
    const req = http.request({
      host: '127.0.0.1',
      port,
      method: 'GET',
      path: p,
      headers: { host: `127.0.0.1:${port}`, ...headers },
    }, (res) => {
      resRef = res
      res.setEncoding('utf8')
      res.on('data', (chunk) => {
        buf += chunk
        let idx
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const raw = buf.slice(0, idx)
          buf = buf.slice(idx + 2)
          let event = 'message'
          const data = []
          for (const line of raw.split('\n')) {
            if (line.startsWith('event:')) event = line.slice(6).trim()
            else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
          }
          if (data.length) {
            events.push({ event, data: data.join('\n') })
            flush()
          }
        }
      })
      res.on('end', () => endResolve())
      res.on('close', () => endResolve())
      resolve({
        status: res.statusCode,
        headers: res.headers,
        events,
        ended,
        until(pred, ms = 3000) {
          const hit = events.find(pred)
          if (hit) return Promise.resolve(hit)
          return new Promise((resW, rejW) => {
            const t = setTimeout(() => rejW(new Error('SSE timeout')), ms)
            waiters.push({ pred, resolve: (e) => { clearTimeout(t); resW(e) } })
          })
        },
        close() {
          req.destroy()
          if (resRef) resRef.destroy()
        },
      })
    })
    req.on('error', (e) => {
      if (resRef) endResolve()
      else reject(e)
    })
    req.end()
  })
}

function makeFakeClock(start = 1_700_000_000_000) {
  let t = start
  let nextId = 1
  const timers = new Map()
  return {
    now: () => t,
    setTimer(fn, ms) {
      const id = nextId++
      timers.set(id, { id, fn, at: t + ms, ms, interval: false })
      return id
    },
    clearTimer(id) { timers.delete(id) },
    setIv(fn, ms) {
      const id = nextId++
      timers.set(id, { id, fn, at: t + ms, ms, interval: true })
      return id
    },
    clearIv(id) { timers.delete(id) },
    advance(ms) {
      const target = t + ms
      for (;;) {
        let next = null
        for (const item of timers.values()) {
          if (item.at <= target && (!next || item.at < next.at)) next = item
        }
        if (!next) break
        t = next.at
        if (next.interval) next.at = t + next.ms
        else timers.delete(next.id)
        next.fn()
      }
      t = target
    },
    pending: () => [...timers.values()],
  }
}

// Controllable ReadableStream for mock hub SSE responses
function makeStreamController() {
  let ctrl
  let closed = false
  const body = new ReadableStream({
    start(c) { ctrl = c },
    cancel() { closed = true },
  })
  return {
    body,
    push(text) { if (!closed) ctrl.enqueue(new TextEncoder().encode(text)) },
    end() { if (!closed) { closed = true; ctrl.close() } },
    isClosed: () => closed,
  }
}

test('the view port refuses Host localhost:<port> and any method but GET and HEAD', async () => {
  const { port, close } = await startRelayServer()
  try {
    assert.equal((await reqRaw(port, '/', { host: `localhost:${port}` })).status, 403)
    assert.equal((await reqRaw(port, '/', { host: `[::1]:${port}` })).status, 403)
    assert.equal((await reqRaw(port, '/', { host: `evil.example:${port}` })).status, 403)
    assert.equal((await reqRaw(port, '/', { host: `127.0.0.1:${port + 1}` })).status, 403)
    // HTTP/1.0 request with no Host header at all
    const noHost = await new Promise((resolve, reject) => {
      let raw = ''
      const s = net.connect(port, '127.0.0.1', () => s.end('GET / HTTP/1.0\r\n\r\n'))
      s.on('data', (d) => { raw += d.toString('utf8') })
      s.on('end', () => resolve(raw))
      s.on('error', reject)
    })
    assert.match(noHost, /^HTTP\/1\.1 403 /)

    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
      const r = await reqRaw(port, '/api/config', { method })
      assert.equal(r.status, 405, method)
      assert.equal(r.headers.allow, 'GET, HEAD')
    }

    const page = await reqRaw(port, '/')
    assert.equal(page.status, 200)
    assert.equal(page.headers['content-security-policy'], EXPECTED_CSP)
    assert.match(page.body, /<script type="module" src="\/web\/main\.js"><\/script>/)

    const headPage = await reqRaw(port, '/', { method: 'HEAD' })
    assert.equal(headPage.status, 200)
    assert.equal(headPage.headers['content-security-policy'], EXPECTED_CSP)
    assert.equal(headPage.body, '')

    const cfg = await reqRaw(port, '/api/config')
    assert.equal(cfg.status, 200)
    assert.deepEqual(JSON.parse(cfg.body), { mode: 'view' })

    const asset = await reqRaw(port, '/web/view-boot.js')
    assert.equal(asset.status, 200)
  } finally {
    await close()
  }
})

test('no control route exists on the view port: /snapshot, /api/layout, /api/join, /open are 404', async () => {
  const { port, close } = await startRelayServer()
  try {
    for (const p of ['/snapshot', '/api/layout', '/api/layout/prev', '/api/join', '/api/leave',
      '/api/settings', '/api/publisher', '/api/log', '/api/mode', '/api/open-ticket', '/open', '/events', '/assets']) {
      const r = await reqRaw(port, p)
      assert.equal(r.status, 404, p)
    }
  } finally {
    await close()
  }
})

test('a request to the view port never gets Set-Cookie and a control cookie sent to it is ignored', async () => {
  const sc = makeStreamController()
  const fetchMock = async (url) => {
    if (url.endsWith('/api/v1/view/layout')) {
      return new Response(JSON.stringify({ rev: 1, layout: null }), { status: 200, headers: { 'content-type': 'application/json', etag: '"1"' } })
    }
    return new Response(sc.body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
  }
  const { port, close } = await startRelayServer({ fetch: fetchMock })
  try {
    const cookie = 'terrarium_session=controlSecretCookieValue; other=1'
    for (const p of ['/', '/api/config', '/view/layout', '/web/main.js', '/snapshot']) {
      const a = await reqRaw(port, p, { headers: { cookie } })
      const b = await reqRaw(port, p)
      assert.equal(a.headers['set-cookie'], undefined, p)
      assert.equal(b.headers['set-cookie'], undefined, p)
      assert.equal(a.status, b.status, p)
      assert.equal(a.body, b.body, p)
    }
    const sse = await openSse(port, '/view/events', { headers: { cookie } })
    assert.equal(sse.status, 200)
    assert.equal(sse.headers['set-cookie'], undefined)
    sse.close()
  } finally {
    sc.end()
    await close()
  }
})

test('the relay opens the hub stream only while a browser listens and closes it 60 s after the last one', async () => {
  const clock = makeFakeClock()
  const hubStreams = []
  const fetchMock = async (url, opts) => {
    assert.equal(url, 'http://127.0.0.1:9/api/v1/view/stream')
    assert.equal(opts.headers.authorization, 'Bearer ' + VIEW_TOKEN)
    const sc = makeStreamController()
    const rec = { sc, aborted: false }
    opts.signal?.addEventListener('abort', () => { rec.aborted = true; sc.end() })
    hubStreams.push(rec)
    return new Response(sc.body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
  }
  const { relay, port, close } = await startRelayServer({
    fetch: fetchMock,
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    setIv: clock.setIv,
    clearIv: clock.clearIv,
  })
  try {
    // Before any browser listens: zero hub connections
    assert.equal(hubStreams.length, 0)
    assert.equal(relay.state(), 'idle')

    // First browser connects -> opens ONE hub stream
    const c1 = await openSse(port)
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(hubStreams.length, 1)
    assert.equal(relay.state(), 'connected')

    // Second browser connects -> still only ONE hub stream
    const c2 = await openSse(port)
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(hubStreams.length, 1)

    // Both receive frames from the single hub stream
    hubStreams[0].sc.push('event: island\ndata: {"id":"abcdefghijklmnop","rev":1,"state":"online","agents":[]}\n\n')
    const [e1, e2] = await Promise.all([
      c1.until((e) => e.event === 'island'),
      c2.until((e) => e.event === 'island'),
    ])
    assert.equal(JSON.parse(e1.data).rev, 1)
    assert.equal(JSON.parse(e2.data).rev, 1)

    // First browser leaves -> hub stream stays open even after 120 s
    c1.close()
    await new Promise((r) => setTimeout(r, 20))
    clock.advance(120_000)
    assert.equal(hubStreams[0].aborted, false)

    // Last browser leaves -> still open at 59 s, closed at 60 s
    c2.close()
    await new Promise((r) => setTimeout(r, 20))
    clock.advance(59_000)
    assert.equal(hubStreams[0].aborted, false)
    clock.advance(1_000)
    assert.equal(hubStreams[0].aborted, true)
    assert.equal(relay.state(), 'idle')
  } finally {
    await close()
  }
})

test('a hub frame over 64 KB, a non-JSON frame and an unknown event are dropped', async () => {
  const sc = makeStreamController()
  const fetchMock = async () => new Response(sc.body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
  const { port, close } = await startRelayServer({ fetch: fetchMock })
  try {
    const c = await openSse(port)
    await new Promise((r) => setTimeout(r, 20))

    // 1. Oversize SSE frame (> 65536 bytes)
    const big = 'event: island\ndata: {"id":"abcdefghijklmnop","rev":1,"state":"online","agents":[],"pad":"' + 'x'.repeat(66000) + '"}\n\n'
    sc.push(big)
    // 2. Non-JSON island frame
    sc.push('event: island\ndata: {not-valid-json\n\n')
    // 3. Unknown event name
    sc.push('event: evil\ndata: {"cmd":"run"}\n\n')
    // 4. Unnamed message event
    sc.push('data: {"id":"abcdefghijklmnop","rev":2,"state":"online","agents":[]}\n\n')
    // 5. Valid island frame after the hostile ones -> must arrive cleanly!
    sc.push('event: island\ndata: {"id":"abcdefghijklmnop","rev":3,"state":"online","extra":"dropme","agents":[{"key":"0000000000000001","parent":null,"state":"working","toolKind":"edit","zone":"A","evil":"x"}]}\n\n')

    const got = await c.until((e) => e.event === 'island')
    const parsed = JSON.parse(got.data)
    assert.equal(parsed.rev, 3)
    assert.equal(parsed.extra, undefined, 'unknown fields stripped')
    assert.equal(parsed.agents.length, 1)
    assert.equal(parsed.agents[0].evil, undefined)
    // Only the valid island frame (plus any ping) reached the browser
    const nonPing = c.events.filter((e) => e.event !== 'ping')
    assert.equal(nonPing.length, 1)
    assert.equal(nonPing[0].event, 'island')
    c.close()
  } finally {
    sc.end()
    await close()
  }
})

test('a layout over 262144 bytes from the hub is dropped and the last good one is served', async () => {
  const seenIfNoneMatch = []
  let mode = 'good1'
  const fetchMock = async (url, opts) => {
    assert.equal(url, 'http://127.0.0.1:9/api/v1/view/layout')
    assert.equal(opts.headers.authorization, 'Bearer ' + VIEW_TOKEN)
    seenIfNoneMatch.push(opts.headers['if-none-match'] || null)
    if (mode === 'good1') {
      return new Response(JSON.stringify({ rev: 2, layout: { v: 1, tag: 'good' } }), {
        status: 200, headers: { 'content-type': 'application/json', etag: '"2"' },
      })
    }
    if (mode === 'notModified') {
      return new Response(null, { status: 304, headers: { etag: '"2"' } })
    }
    if (mode === 'oversize') {
      const huge = JSON.stringify({ rev: 3, layout: { v: 1, pad: 'a'.repeat(270_000) } })
      assert.ok(Buffer.byteLength(huge) > 262144)
      return new Response(huge, { status: 200, headers: { 'content-type': 'application/json', etag: '"3"' } })
    }
    if (mode === 'broken') {
      return new Response('{bad json', { status: 200, headers: { 'content-type': 'application/json' } })
    }
    return new Response('boom', { status: 500 })
  }
  const { port, close } = await startRelayServer({ fetch: fetchMock })
  try {
    const r1 = await reqRaw(port, '/view/layout')
    assert.equal(r1.status, 200)
    assert.deepEqual(JSON.parse(r1.body), { rev: 2, layout: { v: 1, tag: 'good' } })
    assert.equal(seenIfNoneMatch[0], null)

    // Subsequent request sends If-None-Match; hub 304 serves cached good layout
    mode = 'notModified'
    const r2 = await reqRaw(port, '/view/layout')
    assert.equal(r2.status, 200)
    assert.deepEqual(JSON.parse(r2.body), { rev: 2, layout: { v: 1, tag: 'good' } })
    assert.equal(seenIfNoneMatch[1], '"2"')

    // Oversize layout (> 262144 bytes) -> dropped, last good served
    mode = 'oversize'
    const r3 = await reqRaw(port, '/view/layout')
    assert.equal(r3.status, 200)
    assert.deepEqual(JSON.parse(r3.body), { rev: 2, layout: { v: 1, tag: 'good' } })

    // Malformed JSON -> dropped, last good served
    mode = 'broken'
    const r4 = await reqRaw(port, '/view/layout')
    assert.equal(r4.status, 200)
    assert.deepEqual(JSON.parse(r4.body), { rev: 2, layout: { v: 1, tag: 'good' } })

    // Hub 500 -> last good served
    mode = 'error'
    const r5 = await reqRaw(port, '/view/layout')
    assert.equal(r5.status, 200)
    assert.deepEqual(JSON.parse(r5.body), { rev: 2, layout: { v: 1, tag: 'good' } })
  } finally {
    await close()
  }
})

test('the view token never appears in any response body or header of the view port', async () => {
  const logs = []
  const sc = makeStreamController()
  const fetchMock = async (url) => {
    if (url.endsWith('/api/v1/view/layout')) {
      return new Response(JSON.stringify({ rev: 1, layout: null }), {
        status: 200, headers: { 'content-type': 'application/json', etag: '"1"' },
      })
    }
    return new Response(sc.body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
  }
  const { port, close } = await startRelayServer({
    fetch: fetchMock,
    log: (m) => logs.push(String(m)),
    config: { islandName: 'My Island' },
  })
  const assertNoToken = (what, text) => {
    for (let i = 0; i + 8 <= VIEW_TOKEN.length; i += 4) {
      assert.ok(!text.includes(VIEW_TOKEN.slice(i, i + 8)), `${what} leaked token fragment`)
    }
  }
  try {
    for (const [p, opts] of [
      ['/', {}],
      ['/api/config', {}],
      ['/view/layout', {}],
      ['/web/view-boot.js', {}],
      ['/snapshot', {}],
      ['/', { host: `localhost:${port}` }],
      ['/api/config', { method: 'POST' }],
    ]) {
      const r = await reqRaw(port, p, opts)
      assertNoToken(`${p} body`, r.body)
      assertNoToken(`${p} headers`, JSON.stringify(r.headers))
    }
    const sse = await openSse(port)
    await new Promise((r) => setTimeout(r, 20))
    sc.push('event: island\ndata: {"id":"abcdefghijklmnop","rev":1,"state":"online","agents":[]}\n\n')
    const ev = await sse.until((e) => e.event === 'island')
    assertNoToken('sse headers', JSON.stringify(sse.headers))
    assertNoToken('sse event', ev.data)
    sse.close()
    assertNoToken('logs', logs.join('\n'))
  } finally {
    sc.end()
    await close()
  }
})

test('hub 401 stops the relay; the page keeps its last scene', async () => {
  const clock = makeFakeClock()
  let calls = 0
  let firstStream = null
  const fetchMock = async (url) => {
    calls++
    if (calls === 1 && url.endsWith('/api/v1/view/stream')) {
      firstStream = makeStreamController()
      return new Response(firstStream.body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
    }
    return new Response(JSON.stringify({ error: { code: 'unauthenticated' } }), { status: 401 })
  }
  const { relay, port, close } = await startRelayServer({
    fetch: fetchMock,
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    setIv: clock.setIv,
    clearIv: clock.clearIv,
    random: () => 0.5,
  })
  try {
    const c = await openSse(port)
    await new Promise((r) => setTimeout(r, 20))
    firstStream.push('event: island\ndata: {"id":"abcdefghijklmnop","rev":1,"state":"online","agents":[{"key":"0000000000000001","parent":null,"state":"working","toolKind":"shell","zone":"A"}]}\n\n')
    const ev = await c.until((e) => e.event === 'island')
    assert.equal(JSON.parse(ev.data).agents.length, 1)

    // Upstream closes; relay backs off and retries, then receives 401
    firstStream.end()
    await new Promise((r) => setTimeout(r, 20))
    clock.advance(5_000)
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(relay.state(), 'unauthorized')
    assert.equal(calls, 2)
    await c.ended
    assert.equal(c.events.filter((e) => e.event === 'island').length, 1, 'no empty frame clears the page scene')

    // Advancing clock for minutes never hits the hub again
    clock.advance(600_000)
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(calls, 2)

    // A new browser request does not hit the hub either
    const r = await reqRaw(port, '/view/events')
    assert.equal(r.status, 503)
    assert.equal(calls, 2)
    c.close()
  } finally {
    await close()
  }
})

test('hub 429 Retry-After is clamped to 300 s and network errors back off 2–60 s', async () => {
  const clock = makeFakeClock()
  let attempt = 0
  const fetchMock = async () => {
    attempt++
    if (attempt === 1) return new Response('slow', { status: 429, headers: { 'retry-after': '9999' } })
    return new Response('err', { status: 500 })
  }
  const { relay, port, close } = await startRelayServer({
    fetch: fetchMock,
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    setIv: clock.setIv,
    clearIv: clock.clearIv,
    random: () => 0.5,
  })
  try {
    const c = await openSse(port)
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(attempt, 1)
    assert.equal(relay.state(), 'backoff')

    // Clamped to 300 s, not 9999 s
    clock.advance(299_000)
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(attempt, 1)
    clock.advance(1_000)
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(attempt, 2)

    // Next failures back off exponentially within 2..60 s (2s, 4s, 8s, 16s, 32s, 60s)
    const expected = [2000, 4000, 8000, 16000, 32000, 60000, 60000]
    for (const ms of expected) {
      const before = attempt
      clock.advance(ms - 100)
      await new Promise((r) => setTimeout(r, 10))
      assert.equal(attempt, before, `should not retry before ${ms} ms`)
      clock.advance(100)
      await new Promise((r) => setTimeout(r, 20))
      assert.equal(attempt, before + 1, `should retry at ${ms} ms`)
    }
    c.close()
  } finally {
    await close()
  }
})

test('server.js opens the view-only port in hub mode and closes it when switching to local mode', async () => {
  const shortTmp = (p) => fs.mkdtempSync(path.join(process.platform === 'darwin' ? '/tmp' : os.tmpdir(), p))
  const home = shortTmp('tvp-')
  const dir = path.join(home, '.claude-terrarium')
  let hubSrv, child
  let out = ''
  try {
    hubSrv = http.createServer((req, res) => {
      if (req.url === '/api/v1/agents') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ accepted: true, private: false }))
        return
      }
      if (req.url === '/api/v1/view/layout') {
        res.writeHead(200, { 'content-type': 'application/json', etag: '"4"' })
        res.end(JSON.stringify({ rev: 4, layout: null }))
        return
      }
      if (req.url === '/api/v1/view/stream') {
        res.writeHead(200, { 'content-type': 'text/event-stream' })
        res.write('event: island\ndata: {"id":"abcdefghijklmnop","rev":4,"state":"online","agents":[]}\n\n')
        req.on('close', () => res.end())
        return
      }
      res.writeHead(404); res.end()
    })
    const hubPort = await new Promise((r) => hubSrv.listen(0, '127.0.0.1', () => r(hubSrv.address().port)))
    const controlPort = await freePort()
    const viewPort = await freePort()
    const layoutJunk = '{ not valid json'
    writeConfig(dir, {
      mode: 'hub',
      hub: `http://127.0.0.1:${hubPort}`,
      token: 'trd_' + 'a1'.repeat(20),
      viewToken: VIEW_TOKEN,
      deviceId: 'ab12cd34ef56ab12',
      islandId: 'abcdefghijklmnop',
      islandName: 'View Test',
      accountSecret: 'cd'.repeat(32),
      deviceSecret: 'ab'.repeat(32),
      viewPort,
    })
    fs.writeFileSync(path.join(dir, 'island-layout.json'), layoutJunk)

    const env = { ...process.env, HOME: home, PORT: String(controlPort), CLAUDE_DIR: path.join(home, '.claude', 'projects'), CODEX_HOME: path.join(home, '.codex'), TERRARIUM_HUB: 'http://localhost:1' }
    child = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] })
    child.stdout.on('data', (d) => { out += d })
    child.stderr.on('data', (d) => { out += d })

    const until = async (fn, ms, what) => {
      const end = Date.now() + ms
      for (;;) {
        try { const v = await fn(); if (v) return v } catch {}
        if (Date.now() > end) throw new Error(`no ${what} within ${ms} ms:\n${out}`)
        await new Promise((r) => setTimeout(r, 100))
      }
    }

    await until(() => /Claude Office → http:\/\/localhost:\d+/.test(out), 15000, 'control port')
    const cfgRes = await until(async () => {
      const r = await reqRaw(viewPort, '/api/config')
      return r.status === 200 ? r : null
    }, 5000, 'view port')
    assert.deepEqual(JSON.parse(cfgRes.body), { mode: 'view', islandName: 'View Test' })
    const layRes = await reqRaw(viewPort, '/view/layout')
    assert.equal(layRes.status, 200)
    assert.deepEqual(JSON.parse(layRes.body), { rev: 4, layout: null })
    // island-layout.json untouched in hub mode
    assert.equal(fs.readFileSync(path.join(dir, 'island-layout.json'), 'utf8'), layoutJunk)

    // Switch to local mode -> view port closes cleanly
    writeConfig(dir, { ...readConfig(dir), mode: 'local' })
    await until(async () => {
      try { await reqRaw(viewPort, '/api/config'); return false } catch (e) { return e.code === 'ECONNREFUSED' }
    }, 5000, 'view port closed')
  } finally {
    if (child) { const exited = new Promise((r) => child.once('exit', r)); child.kill(); await exited }
    if (hubSrv) await new Promise((r) => { hubSrv.close(() => r()); hubSrv.closeAllConnections?.() })
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 })
  }
})

test('createViewPort swaps relay in place when hub/viewToken changes on the same viewPort and caches config between syncs', async () => {
  const { createViewPort } = require('../server.js')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tvp-swap-'))
  const logs = []
  let hub1, hub2
  const makeHub = (rev, wantToken) => http.createServer((req, res) => {
    if (req.url === '/api/v1/view/layout') {
      if (req.headers.authorization !== 'Bearer ' + wantToken) { res.writeHead(401); res.end(); return }
      res.writeHead(200, { 'content-type': 'application/json', etag: `"${rev}"` })
      res.end(JSON.stringify({ rev, layout: null }))
      return
    }
    res.writeHead(404); res.end()
  })
  const wait = async (fn, ms = 3000) => {
    const end = Date.now() + ms
    for (;;) {
      try { const v = await fn(); if (v) return v } catch {}
      if (Date.now() > end) throw new Error('timeout:\n' + logs.join('\n'))
      await new Promise((r) => setTimeout(r, 20))
    }
  }
  const controlPort = await freePort()
  const viewPort = await freePort()
  const vp = createViewPort({ dir, controlPort, log: (m) => logs.push(String(m)) })
  try {
    hub1 = makeHub(11, 'trv_token_one')
    hub2 = makeHub(22, 'trv_token_two')
    const p1 = await new Promise((r) => hub1.listen(0, '127.0.0.1', () => r(hub1.address().port)))
    const p2 = await new Promise((r) => hub2.listen(0, '127.0.0.1', () => r(hub2.address().port)))
    const baseCfg = {
      mode: 'hub',
      hub: `http://127.0.0.1:${p1}`,
      token: 'trd_' + 'a1'.repeat(20),
      viewToken: 'trv_token_one',
      deviceId: 'ab12cd34ef56ab12',
      islandId: 'abcdefghijklmnop',
      islandName: 'Alpha',
      accountSecret: 'cd'.repeat(32),
      deviceSecret: 'ab'.repeat(32),
      viewPort,
    }
    writeConfig(dir, baseCfg)
    vp.sync()
    await wait(() => logs.some((l) => l.includes('listening on')))

    const l1 = await reqRaw(viewPort, '/view/layout')
    assert.equal(l1.status, 200)
    assert.deepEqual(JSON.parse(l1.body), { rev: 11, layout: null })

    // Config is cached by sync(): modifying config.json without calling sync() does not re-read disk per request
    writeConfig(dir, { ...baseCfg, islandName: 'Beta' })
    const cBefore = await reqRaw(viewPort, '/api/config')
    assert.deepEqual(JSON.parse(cBefore.body), { mode: 'view', islandName: 'Alpha' })
    vp.sync()
    const cAfter = await reqRaw(viewPort, '/api/config')
    assert.deepEqual(JSON.parse(cAfter.body), { mode: 'view', islandName: 'Beta' })

    // Changing hub & viewToken on the same viewPort swaps the relay in place (no EADDRINUSE, zero port downtime)
    writeConfig(dir, { ...baseCfg, hub: `http://127.0.0.1:${p2}`, viewToken: 'trv_token_two', islandName: 'Gamma' })
    vp.sync()
    const l2 = await reqRaw(viewPort, '/view/layout')
    assert.equal(l2.status, 200)
    assert.deepEqual(JSON.parse(l2.body), { rev: 22, layout: null })
    assert.ok(!logs.some((l) => l.includes('EADDRINUSE')), logs.join('\n'))
  } finally {
    vp.stop()
    if (hub1) await new Promise((r) => { hub1.close(() => r()); hub1.closeAllConnections?.() })
    if (hub2) await new Promise((r) => { hub2.close(() => r()); hub2.closeAllConnections?.() })
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('createViewPort retries EADDRINUSE on the next sync() tick once the port is released', async () => {
  const { createViewPort } = require('../server.js')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tvp-eaddr-'))
  const logs = []
  const controlPort = await freePort()
  const blocker = net.createServer()
  const busyPort = await new Promise((resolve, reject) => {
    blocker.on('error', reject)
    blocker.listen(0, '127.0.0.1', () => resolve(blocker.address().port))
  })
  const vp = createViewPort({ dir, controlPort, log: (m) => logs.push(String(m)) })
  const wait = async (fn, ms = 3000) => {
    const end = Date.now() + ms
    for (;;) {
      if (fn()) return
      if (Date.now() > end) throw new Error('timeout:\n' + logs.join('\n'))
      await new Promise((r) => setTimeout(r, 20))
    }
  }
  try {
    const hubCfg = {
      mode: 'hub',
      hub: 'http://127.0.0.1:9',
      token: 'trd_' + 'a1'.repeat(20),
      viewToken: VIEW_TOKEN,
      deviceId: 'ab12cd34ef56ab12',
      islandId: 'abcdefghijklmnop',
      islandName: 'Retry Island',
      accountSecret: 'cd'.repeat(32),
      deviceSecret: 'ab'.repeat(32),
      viewPort: busyPort,
    }
    writeConfig(dir, hubCfg)
    vp.sync()
    await wait(() => logs.some((l) => l.includes('EADDRINUSE')))
    // Repeated sync() ticks while the port stays busy must not flood the log
    vp.sync()
    await new Promise((r) => setTimeout(r, 50))
    vp.sync()
    await new Promise((r) => setTimeout(r, 50))
    assert.equal(logs.filter((l) => l.includes('EADDRINUSE')).length, 1, 'repeated EADDRINUSE logged only once')

    // Switching to local mode resets the error latch so a later EADDRINUSE logs once again
    writeConfig(dir, { mode: 'local', deviceSecret: 'ab'.repeat(32) })
    vp.sync()
    writeConfig(dir, hubCfg)
    vp.sync()
    await wait(() => logs.filter((l) => l.includes('EADDRINUSE')).length === 2)
    vp.sync()
    await new Promise((r) => setTimeout(r, 50))
    assert.equal(logs.filter((l) => l.includes('EADDRINUSE')).length, 2, 'deduplicated again after local-mode reset')
    await new Promise((r) => blocker.close(r))

    // Next sync() tick must retry and succeed instead of staying permanently latched
    vp.sync()
    await wait(() => logs.some((l) => l.includes('listening on')))
    const r = await reqRaw(busyPort, '/api/config')
    assert.equal(r.status, 200)
    assert.deepEqual(JSON.parse(r.body), { mode: 'view', islandName: 'Retry Island' })
  } finally {
    vp.stop()
    try { await new Promise((r) => blocker.close(() => r())) } catch {}
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('view-relay cancels unconsumed response bodies on 401, 429 and non-200 in stream and layout paths', async () => {
  const makeTrackedRes = (status, headers = {}) => {
    let cancelled = false
    const body = new ReadableStream({
      start(c) { c.enqueue(new TextEncoder().encode('err')) },
      cancel() { cancelled = true },
    })
    const res = new Response(body, { status, headers })
    return { res, isCancelled: () => cancelled }
  }

  // Layout path: 429, 500, 401
  const layoutTracked = []
  const layoutStatuses = [500, 429, 401]
  let li = 0
  const clock1 = makeFakeClock()
  const lay = await startRelayServer({
    fetch: async () => {
      const st = layoutStatuses[li++]
      const t = makeTrackedRes(st, st === 429 ? { 'retry-after': '1' } : {})
      layoutTracked.push({ st, ...t })
      return t.res
    },
    now: clock1.now,
    setTimer: clock1.setTimer,
    clearTimer: clock1.clearTimer,
    setIv: clock1.setIv,
    clearIv: clock1.clearIv,
  })
  try {
    assert.equal((await reqRaw(lay.port, '/view/layout')).status, 503) // 500
    assert.equal((await reqRaw(lay.port, '/view/layout')).status, 503) // 429
    clock1.advance(2_000)
    assert.equal((await reqRaw(lay.port, '/view/layout')).status, 503) // 401
    await new Promise((r) => setTimeout(r, 20))
    for (const t of layoutTracked) assert.equal(t.isCancelled(), true, `layout status ${t.st} body must be cancelled`)
  } finally {
    await lay.close()
  }

  // Stream path: 429, 500, 401
  const streamTracked = []
  const streamStatuses = [429, 500, 401]
  let si = 0
  const clock2 = makeFakeClock()
  const str = await startRelayServer({
    fetch: async () => {
      const st = streamStatuses[si++]
      const t = makeTrackedRes(st, st === 429 ? { 'retry-after': '1' } : {})
      streamTracked.push({ st, ...t })
      return t.res
    },
    now: clock2.now,
    setTimer: clock2.setTimer,
    clearTimer: clock2.clearTimer,
    setIv: clock2.setIv,
    clearIv: clock2.clearIv,
    random: () => 0.5,
  })
  try {
    const c = await openSse(str.port)
    await new Promise((r) => setTimeout(r, 20)) // 429
    clock2.advance(1_000)
    await new Promise((r) => setTimeout(r, 20)) // 500
    clock2.advance(2_000)
    await new Promise((r) => setTimeout(r, 20)) // 401
    for (const t of streamTracked) assert.equal(t.isCancelled(), true, `stream status ${t.st} body must be cancelled`)
    c.close()
  } finally {
    await str.close()
  }
})

test('repeated HTTP 200 with immediate empty EOF backs off instead of spinning every 2 s', async () => {
  const clock = makeFakeClock()
  let attempt = 0
  let healthyStream = null
  const fetchMock = async () => {
    attempt++
    if (attempt <= 6) {
      const sc = makeStreamController()
      sc.end()
      return new Response(sc.body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
    }
    healthyStream = makeStreamController()
    return new Response(healthyStream.body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
  }
  const { relay, port, close } = await startRelayServer({
    fetch: fetchMock,
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    setIv: clock.setIv,
    clearIv: clock.clearIv,
    random: () => 0.5,
  })
  try {
    const c = await openSse(port)
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(attempt, 1)
    assert.equal(relay.state(), 'backoff')

    // Consecutive empty 200 EOFs must back off 2 -> 4 -> 8 -> 16 -> 32 -> 60 s
    for (const ms of [2000, 4000, 8000, 16000, 32000, 60000]) {
      const before = attempt
      clock.advance(ms - 100)
      await new Promise((r) => setTimeout(r, 10))
      assert.equal(attempt, before, `empty 200 EOF should not retry before ${ms} ms`)
      clock.advance(100)
      await new Promise((r) => setTimeout(r, 20))
      assert.equal(attempt, before + 1, `empty 200 EOF should retry at ${ms} ms`)
    }

    // Attempt 7 delivers a valid island frame -> resets failures to 0
    assert.equal(relay.state(), 'connected')
    healthyStream.push('event: island\ndata: {"id":"abcdefghijklmnop","rev":1,"state":"online","agents":[]}\n\n')
    await c.until((e) => e.event === 'island')
    healthyStream.end()
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(relay.state(), 'backoff')

    // After a healthy stream drops, backoff restarts at 2 s (not 60 s)
    clock.advance(1900)
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(attempt, 7)
    clock.advance(100)
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(attempt, 8)
    c.close()
  } finally {
    if (healthyStream) healthyStream.end()
    await close()
  }
})
