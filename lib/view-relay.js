'use strict'
// View-only loopback port for hub mode (GĐ6c Task 5, spec A2.4):
//   createViewRelay({ config, fetch, log, now, ... }) -> { handler(req, res), start(), stop(), state() }
// Serves ONLY 127.0.0.1:<viewPort> (never localhost) and ONLY GET/HEAD on five routes:
//   /             claude-office.html with strict CSP (no inline script, no framing)
//   /web/*        static modules/styles via lib/web-assets.js
//   /api/config   { mode: 'view', islandName? }
//   /view/events  SSE replaying validated `island` frames and `ping` from ONE hub stream
//   /view/layout  { rev, layout } fetched from GET <hub>/api/v1/view/layout (If-None-Match), keeping the last good copy
// Never reads or sets cookies; never exposes viewToken in any log, header, URL or response body.
const fs = require('fs'), path = require('path')
const webAssets = require('./web-assets.js')
const { validHubUrl } = require('./terrarium-config.js')

const DEFAULT_HTML_FILE = path.join(__dirname, '..', 'claude-office.html')
const VIEW_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'"
const BASE_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }

const MAX_SSE_BYTES = 65536
const MAX_LAYOUT_BYTES = 262144
const IDLE_CLOSE_MS = 60_000
const BACKOFF_MIN_MS = 2_000
const BACKOFF_MAX_MS = 60_000
const HEALTHY_STREAM_MS = 5_000
const PING_MS = 25_000
const LAYOUT_TIMEOUT_MS = 10_000
const MAX_CLIENTS = 20
const MAX_BUFFERED = 256 * 1024
const MAX_AGENTS = 64

const ISLAND_STATES = new Set(['online', 'offline', 'private', 'waking', 'unavailable'])
const AGENT_STATES = new Set(['working', 'thinking', 'talking', 'waiting', 'permission', 'error', 'idle', 'done'])
const TOOL_KINDS = new Set(['read', 'edit', 'shell', 'search', 'web', 'mcp', 'subagent', 'other'])
const ZONE_RE = /^[A-Za-z0-9_-]{1,16}$/
const ETAG_RE = /^[\x21-\x7e]{1,128}$/

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
const own = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined)

// Retry-After: whole seconds or HTTP date, clamped to 1..300 s (spec A2.3 / constraints).
function parseRetryAfter(v, nowMs) {
  const s = typeof v === 'string' ? v.trim() : ''
  let sec = NaN
  if (/^\d+$/.test(s)) sec = Number(s)
  else if (s) { const d = Date.parse(s); if (Number.isFinite(d)) sec = Math.ceil((d - nowMs) / 1000) }
  return Number.isFinite(sec) ? Math.min(300, Math.max(1, sec)) : 1
}

function etagMatches(header, etag) {
  if (!header || !etag) return false
  return String(header).split(',').some((t) => {
    const v = t.trim()
    return v === '*' || v.replace(/^W\//, '') === etag.replace(/^W\//, '')
  })
}

function sanitizeEtag(raw, rev) {
  return typeof raw === 'string' && ETAG_RE.test(raw) ? raw : `"${rev}"`
}

// Rebuilds an `island` frame from known own fields only; drops anything malformed.
function cleanIslandFrame(text) {
  if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > MAX_SSE_BYTES) return null
  let raw
  try { raw = JSON.parse(text) } catch { return null }
  if (!isObj(raw)) return null
  const rawAgents = own(raw, 'agents')
  if (!Array.isArray(rawAgents)) return null
  const id = own(raw, 'id')
  if (id !== undefined && (typeof id !== 'string' || id.length > 64)) return null
  const rev = own(raw, 'rev')
  if (rev !== undefined && (!Number.isSafeInteger(rev) || rev < 0)) return null
  const st = own(raw, 'state')
  if (st !== undefined && typeof st !== 'string') return null

  const agents = []
  const limit = Math.min(rawAgents.length, MAX_AGENTS)
  for (let i = 0; i < limit; i++) {
    const a = rawAgents[i]
    if (!isObj(a)) continue
    const key = own(a, 'key')
    if (typeof key !== 'string' || !key || key.length > 64) continue
    const parent = own(a, 'parent')
    const state = own(a, 'state')
    const toolKind = own(a, 'toolKind')
    const zone = own(a, 'zone')
    agents.push({
      key,
      parent: typeof parent === 'string' && parent && parent.length <= 64 ? parent : null,
      state: typeof state === 'string' && AGENT_STATES.has(state) ? state : 'idle',
      toolKind: typeof toolKind === 'string' && TOOL_KINDS.has(toolKind) ? toolKind : null,
      zone: typeof zone === 'string' && ZONE_RE.test(zone) ? zone : null,
    })
  }

  const out = {
    id: id || '',
    rev: rev ?? 0,
    state: typeof st === 'string' && ISLAND_STATES.has(st) ? st : 'offline',
    agents,
  }
  const name = own(raw, 'name')
  if (typeof name === 'string' && name) out.name = name.slice(0, 64)
  const json = JSON.stringify(out)
  return Buffer.byteLength(json, 'utf8') <= MAX_SSE_BYTES ? json : null
}

// Streaming byte-bounded SSE parser: drops any event exceeding MAX_SSE_BYTES in O(1) memory,
// and recovers cleanly at the next blank line.
function createSseParser(onEvent, onOversize = () => {}) {
  let lineParts = [], lineBytes = 0
  let eventBytes = 0, oversize = false, prevCR = false
  let eventName = '', dataLines = []

  function resetEvent() {
    eventBytes = 0
    oversize = false
    eventName = ''
    dataLines = []
    lineParts = []
    lineBytes = 0
  }

  function finishLine(eolLen) {
    if (lineBytes === 0) {
      if (oversize) onOversize()
      else if (dataLines.length > 0) onEvent(eventName || 'message', dataLines.join('\n'))
      resetEvent()
      return
    }
    eventBytes += lineBytes + eolLen
    if (eventBytes > MAX_SSE_BYTES) {
      oversize = true
      lineParts = []
      lineBytes = 0
      dataLines = []
      return
    }
    if (!oversize) {
      const line = (lineParts.length === 1 ? lineParts[0] : Buffer.concat(lineParts)).toString('utf8')
      lineParts = []
      lineBytes = 0
      if (!line.startsWith(':')) {
        const sep = line.indexOf(':')
        const field = sep < 0 ? line : line.slice(0, sep)
        const val = sep < 0 ? '' : line.slice(sep + 1).replace(/^ /, '')
        if (field === 'event') eventName = val
        else if (field === 'data') dataLines.push(val)
      }
    } else {
      lineParts = []
      lineBytes = 0
    }
  }

  return {
    feed(chunk) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      let start = 0
      if (prevCR) {
        prevCR = false
        if (buf.length > 0 && buf[0] === 0x0a) start = 1
      }
      for (let i = start; i < buf.length; i++) {
        const b = buf[i]
        if (b !== 0x0a && b !== 0x0d) continue
        if (i > start) {
          const seg = buf.subarray(start, i)
          lineBytes += seg.length
          if (!oversize && eventBytes + lineBytes <= MAX_SSE_BYTES) lineParts.push(Buffer.from(seg))
          else { oversize = true; lineParts = []; dataLines = [] }
        }
        let eolLen = 1
        if (b === 0x0d) {
          if (i + 1 < buf.length && buf[i + 1] === 0x0a) { i++; eolLen = 2 }
          else if (i + 1 === buf.length) prevCR = true
        }
        finishLine(eolLen)
        start = i + 1
      }
      if (start < buf.length) {
        const seg = buf.subarray(start)
        lineBytes += seg.length
        if (!oversize && eventBytes + lineBytes <= MAX_SSE_BYTES) lineParts.push(Buffer.from(seg))
        else { oversize = true; lineParts = []; dataLines = [] }
      }
    },
  }
}

function cancelBody(res) {
  if (res && res.body && typeof res.body.cancel === 'function') res.body.cancel().catch(() => {})
}

// Reads a fetch response body up to maxBytes; returns null and cancels stream if over limit.
async function readBounded(res, maxBytes) {
  const cl = res.headers && typeof res.headers.get === 'function' ? Number(res.headers.get('content-length')) : NaN
  if (Number.isFinite(cl) && cl > maxBytes) {
    cancelBody(res)
    return null
  }
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader()
    const parts = []
    let total = 0
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        const buf = Buffer.from(value)
        total += buf.length
        if (total > maxBytes) { await reader.cancel().catch(() => {}); return null }
        parts.push(buf)
      }
      return Buffer.concat(parts)
    } catch {
      await reader.cancel().catch(() => {})
      return null
    }
  }
  if (res.body && typeof res.body[Symbol.asyncIterator] === 'function') {
    const parts = []
    let total = 0
    try {
      for await (const chunk of res.body) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        total += buf.length
        if (total > maxBytes) { if (typeof res.body.destroy === 'function') res.body.destroy(); return null }
        parts.push(buf)
      }
      return Buffer.concat(parts)
    } catch { return null }
  }
  if (typeof res.arrayBuffer === 'function') {
    const buf = Buffer.from(await res.arrayBuffer())
    return buf.length > maxBytes ? null : buf
  }
  if (typeof res.text === 'function') {
    const buf = Buffer.from(await res.text(), 'utf8')
    return buf.length > maxBytes ? null : buf
  }
  if (typeof res.json === 'function') {
    const buf = Buffer.from(JSON.stringify(await res.json()), 'utf8')
    return buf.length > maxBytes ? null : buf
  }
  return null
}

function createViewRelay({
  config,
  fetch: doFetch = globalThis.fetch,
  log = () => {},
  now = Date.now,
  setTimer = (fn, ms) => { const t = setTimeout(fn, ms); if (t.unref) t.unref(); return t },
  clearTimer = clearTimeout,
  setIv = (fn, ms) => { const t = setInterval(fn, ms); if (t.unref) t.unref(); return t },
  clearIv = clearInterval,
  random = Math.random,
  htmlFile = DEFAULT_HTML_FILE,
  webDir = webAssets.WEB_DIR,
  idleCloseMs = IDLE_CLOSE_MS,
  pingMs = PING_MS,
} = {}) {
  const getCfg = typeof config === 'function' ? config : () => config
  const clients = new Set()
  let stopped = false
  let curState = 'idle' // 'idle' | 'connecting' | 'connected' | 'backoff' | 'unauthorized'
  let upstreamAc = null
  let retryTimer = null
  let idleTimer = null
  let pingTimer = null
  let failures = 0
  let lastFrame = null
  let layoutCache = null // { rev, layout, body, etag }
  let layoutWaitUntil = 0
  let layoutInFlight = null
  let gen = 0

  function hubInfo() {
    const c = getCfg()
    const hub = c && validHubUrl(c.hub) ? c.hub.replace(/\/+$/, '') : null
    const viewToken = c && typeof c.viewToken === 'string' && c.viewToken ? c.viewToken : null
    const viewPort = c && Number.isInteger(c.viewPort) && c.viewPort >= 1 && c.viewPort <= 65535 ? c.viewPort : null
    const islandName = c && typeof c.islandName === 'string' && c.islandName ? c.islandName.slice(0, 64) : null
    return { hub, viewToken, viewPort, islandName }
  }

  function clearTimers() {
    if (retryTimer !== null) { clearTimer(retryTimer); retryTimer = null }
    if (idleTimer !== null) { clearTimer(idleTimer); idleTimer = null }
  }

  function stopPing() {
    if (pingTimer !== null) { clearIv(pingTimer); pingTimer = null }
  }

  function ensurePing() {
    if (pingTimer !== null || stopped) return
    pingTimer = setIv(() => {
      if (clients.size === 0) { stopPing(); return }
      broadcast(`event: ping\ndata: ${JSON.stringify({ t: now() })}\n\n`)
    }, pingMs)
  }

  function writeClient(res, text) {
    if (res.destroyed || res.writableEnded || res.writableLength > MAX_BUFFERED) {
      dropClient(res)
      return
    }
    try { res.write(text) } catch { dropClient(res) }
  }

  function broadcast(text) {
    for (const res of [...clients]) writeClient(res, text)
  }

  function dropClient(res) {
    if (!clients.delete(res)) return
    try { res.end() } catch {}
    if (clients.size === 0) {
      stopPing()
      if (!stopped && curState !== 'unauthorized' && (upstreamAc || retryTimer !== null) && idleTimer === null) {
        idleTimer = setTimer(() => {
          idleTimer = null
          if (clients.size === 0) closeUpstream('idle')
        }, idleCloseMs)
      }
    }
  }

  function closeUpstream(nextState) {
    gen++
    clearTimers()
    if (upstreamAc) { const ac = upstreamAc; upstreamAc = null; try { ac.abort() } catch {} }
    if (nextState) curState = nextState
  }

  function markUnauthorized() {
    if (curState === 'unauthorized') return
    closeUpstream('unauthorized')
    stopPing()
    for (const res of [...clients]) {
      clients.delete(res)
      try { res.end() } catch {}
    }
    log('terrarium: view relay unauthorized (401); stopped')
  }

  function backoffDelay() {
    const base = Math.min(BACKOFF_MAX_MS, BACKOFF_MIN_MS * 2 ** Math.max(0, failures - 1))
    if (base >= BACKOFF_MAX_MS) return BACKOFF_MAX_MS
    return Math.min(BACKOFF_MAX_MS, Math.max(BACKOFF_MIN_MS, Math.round(base * (0.8 + 0.4 * random()))))
  }

  function scheduleRetry(delayMs) {
    if (stopped || curState === 'unauthorized') return
    if (clients.size === 0) { closeUpstream('idle'); return }
    if (retryTimer !== null) clearTimer(retryTimer)
    curState = 'backoff'
    retryTimer = setTimer(() => {
      retryTimer = null
      if (!stopped && curState !== 'unauthorized' && clients.size > 0) connectUpstream()
    }, delayMs)
  }

  function ensureUpstream() {
    if (stopped || curState === 'unauthorized' || clients.size === 0) return
    if (idleTimer !== null) { clearTimer(idleTimer); idleTimer = null }
    if (upstreamAc || retryTimer !== null) return
    connectUpstream()
  }

  async function pumpStream(body, myGen, signal) {
    const parser = createSseParser(
      (event, data) => {
        if (myGen !== gen || stopped || curState === 'unauthorized') return
        if (event === 'island') {
          const clean = cleanIslandFrame(data)
          if (!clean) return
          failures = 0
          const frame = `event: island\ndata: ${clean}\n\n`
          lastFrame = frame
          broadcast(frame)
        } else if (event === 'ping') {
          failures = 0
          broadcast(`event: ping\ndata: ${JSON.stringify({ t: now() })}\n\n`)
        }
      },
      () => log('terrarium: view relay dropped oversize frame'),
    )
    if (body && typeof body.getReader === 'function') {
      const reader = body.getReader()
      const onAbort = () => { reader.cancel().catch(() => {}) }
      signal.addEventListener('abort', onAbort, { once: true })
      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done || myGen !== gen) break
          parser.feed(value)
        }
      } finally {
        signal.removeEventListener('abort', onAbort)
        reader.cancel().catch(() => {})
      }
      return
    }
    if (body && typeof body[Symbol.asyncIterator] === 'function') {
      for await (const chunk of body) {
        if (myGen !== gen || signal.aborted) break
        parser.feed(chunk)
      }
    }
  }

  async function connectUpstream() {
    if (stopped || curState === 'unauthorized' || clients.size === 0) return
    const { hub, viewToken } = hubInfo()
    if (!hub || !viewToken) {
      failures++
      scheduleRetry(backoffDelay())
      return
    }
    const myGen = ++gen
    const ac = new AbortController()
    upstreamAc = ac
    curState = 'connecting'
    let res
    try {
      res = await doFetch(hub + '/api/v1/view/stream', {
        method: 'GET',
        headers: { authorization: 'Bearer ' + viewToken, accept: 'text/event-stream' },
        redirect: 'manual',
        signal: ac.signal,
      })
    } catch {
      if (myGen !== gen || stopped || curState === 'unauthorized') return
      upstreamAc = null
      failures++
      scheduleRetry(backoffDelay())
      return
    }
    if (myGen !== gen || stopped || curState === 'unauthorized') {
      cancelBody(res)
      return
    }
    if (res.status === 401) {
      cancelBody(res)
      upstreamAc = null
      markUnauthorized()
      return
    }
    if (res.status === 429) {
      cancelBody(res)
      upstreamAc = null
      const waitSec = parseRetryAfter(res.headers && res.headers.get ? res.headers.get('retry-after') : null, now())
      scheduleRetry(waitSec * 1000)
      return
    }
    const ct = res.headers && res.headers.get ? res.headers.get('content-type') : null
    if (res.status !== 200 || !res.body || (ct && !/^text\/event-stream\b/i.test(ct))) {
      upstreamAc = null
      cancelBody(res)
      failures++
      scheduleRetry(backoffDelay())
      return
    }
    const connectedAt = now()
    curState = 'connected'
    try {
      await pumpStream(res.body, myGen, ac.signal)
    } catch {}
    if (myGen !== gen || stopped || curState === 'unauthorized') return
    upstreamAc = null
    if (clients.size === 0) { curState = 'idle'; return }
    if (now() - connectedAt >= HEALTHY_STREAM_MS) failures = 0
    failures++
    scheduleRetry(backoffDelay())
  }

  async function refreshLayout() {
    if (layoutInFlight) return layoutInFlight
    const run = (async () => {
      if (stopped || curState === 'unauthorized') return layoutCache
      if (now() < layoutWaitUntil) return layoutCache
      const { hub, viewToken } = hubInfo()
      if (!hub || !viewToken) return layoutCache
      const headers = { authorization: 'Bearer ' + viewToken, accept: 'application/json' }
      if (layoutCache && layoutCache.etag) headers['if-none-match'] = layoutCache.etag
      let res
      try {
        res = await doFetch(hub + '/api/v1/view/layout', {
          method: 'GET',
          headers,
          redirect: 'manual',
          signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(LAYOUT_TIMEOUT_MS) : undefined,
        })
      } catch {
        return layoutCache
      }
      if (res.status === 304) {
        cancelBody(res)
        return layoutCache
      }
      if (res.status === 401) {
        cancelBody(res)
        markUnauthorized()
        return layoutCache
      }
      if (res.status === 429) {
        cancelBody(res)
        const waitSec = parseRetryAfter(res.headers && res.headers.get ? res.headers.get('retry-after') : null, now())
        layoutWaitUntil = now() + waitSec * 1000
        return layoutCache
      }
      if (res.status !== 200) {
        cancelBody(res)
        return layoutCache
      }
      const buf = await readBounded(res, MAX_LAYOUT_BYTES)
      if (!buf) {
        log('terrarium: view relay dropped oversize layout')
        return layoutCache
      }
      let j
      try { j = JSON.parse(buf.toString('utf8')) } catch { return layoutCache }
      if (!isObj(j)) return layoutCache
      const rev = own(j, 'rev'), layout = own(j, 'layout')
      if (!Number.isSafeInteger(rev) || rev < 0) return layoutCache
      if (layout !== null && !isObj(layout)) return layoutCache
      const cleanBody = JSON.stringify({ rev, layout })
      if (Buffer.byteLength(cleanBody, 'utf8') > MAX_LAYOUT_BYTES) {
        log('terrarium: view relay dropped oversize layout')
        return layoutCache
      }
      const etag = sanitizeEtag(res.headers && res.headers.get ? res.headers.get('etag') : null, rev)
      layoutCache = { rev, layout, body: cleanBody, etag }
      return layoutCache
    })()
    layoutInFlight = run
    try { return await run } finally { if (layoutInFlight === run) layoutInFlight = null }
  }

  function handleLayout(req, res, head) {
    refreshLayout().then((cached) => {
      if (res.writableEnded || res.destroyed) return
      if (!cached) {
        res.writeHead(503, { ...BASE_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(head ? undefined : '{"error":"unavailable"}')
        return
      }
      if (etagMatches(req.headers && req.headers['if-none-match'], cached.etag)) {
        res.writeHead(304, { ...BASE_HEADERS, ETag: cached.etag, 'Cache-Control': 'no-store' })
        res.end()
        return
      }
      res.writeHead(200, {
        ...BASE_HEADERS,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ETag: cached.etag,
      })
      res.end(head ? undefined : cached.body)
    }).catch(() => {
      if (!res.headersSent) {
        res.writeHead(503, { ...BASE_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(head ? undefined : '{"error":"unavailable"}')
      }
    })
  }

  function handler(req, res) {
    const info = hubInfo()
    const host = String((req.headers && req.headers.host) || '')
    if (!info.viewPort || host !== '127.0.0.1:' + info.viewPort) {
      res.writeHead(403, { ...BASE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end('Forbidden')
      return
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { ...BASE_HEADERS, Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end('Method Not Allowed')
      return
    }
    const head = req.method === 'HEAD'
    const route = (req.url || '').split('?')[0]

    if (route === '/') {
      try {
        const html = fs.readFileSync(htmlFile, 'utf8')
        res.writeHead(200, {
          ...BASE_HEADERS,
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
          'Content-Security-Policy': VIEW_CSP,
        })
        res.end(head ? undefined : html)
      } catch {
        res.writeHead(404, { ...BASE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(head ? undefined : 'Not found')
      }
      return
    }

    if (route.startsWith('/web/')) {
      const a = webAssets.readAsset(route, webDir)
      if (a) {
        const r = webAssets.respond(a, req.headers)
        res.writeHead(r.status, { ...BASE_HEADERS, ...r.headers })
        res.end(head ? undefined : (r.body || undefined))
      } else {
        res.writeHead(404, { ...BASE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(head ? undefined : 'Not found')
      }
      return
    }

    if (route === '/api/config') {
      const body = JSON.stringify(info.islandName ? { mode: 'view', islandName: info.islandName } : { mode: 'view' })
      res.writeHead(200, { ...BASE_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(head ? undefined : body)
      return
    }

    if (route === '/view/events') {
      if (stopped || curState === 'unauthorized') {
        res.writeHead(503, { ...BASE_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(head ? undefined : '{"error":"unavailable"}')
        return
      }
      if (head) {
        res.writeHead(200, { ...BASE_HEADERS, 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform' })
        res.end()
        return
      }
      if (clients.size >= MAX_CLIENTS) {
        res.writeHead(429, { ...BASE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end('Too many connections')
        return
      }
      res.writeHead(200, {
        ...BASE_HEADERS,
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      })
      clients.add(res)
      const onGone = () => dropClient(res)
      if (typeof req.on === 'function') req.on('close', onGone)
      if (typeof res.on === 'function') res.on('close', onGone)
      writeClient(res, lastFrame || `event: ping\ndata: ${JSON.stringify({ t: now() })}\n\n`)
      ensurePing()
      ensureUpstream()
      return
    }

    if (route === '/view/layout') {
      handleLayout(req, res, head)
      return
    }

    res.writeHead(404, { ...BASE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(head ? undefined : 'Not found')
  }

  return {
    handler,
    start() {
      stopped = false
      if (curState === 'unauthorized') { curState = 'idle'; failures = 0 }
      if (clients.size > 0) { ensurePing(); ensureUpstream() }
    },
    stop() {
      stopped = true
      closeUpstream('idle')
      stopPing()
      for (const res of [...clients]) {
        clients.delete(res)
        try { res.end() } catch {}
      }
    },
    state() {
      return curState
    },
  }
}

module.exports = {
  createViewRelay,
  cleanIslandFrame,
  createSseParser,
  parseRetryAfter,
  VIEW_CSP,
  MAX_SSE_BYTES,
  MAX_LAYOUT_BYTES,
  IDLE_CLOSE_MS,
}
