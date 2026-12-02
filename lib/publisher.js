'use strict'
// Local publisher: sends packet v1 (lib/public-view.js) of this machine's agents to the hub, the `join` pairing flow,
// and the two device calls (private, revoke). Only the output of createPublicView ever leaves the machine.
//
// Send contract (POST /api/v1/agents, spec C5):
//   headers: Authorization: Bearer trd_…; X-Terrarium-Instance: <16 hex>, random per startPublisher, so the hub can
//   tell two publishers on one machine apart and let only the newest one send; X-Terrarium-Connector: <plugin version>.
//   body {v: 1, seq, vendors, agents}
//   200 {accepted: true, private, minConnector?}                 -> sent
//   200 {accepted: false, reason: 'stale_seq', seq: <n>}         -> resume at n + 1 (resend at most once per STALE_RESEND_MS)
//   200 {accepted: false, reason: 'other_instance'}              -> 'standby', retry after HEARTBEAT_MS with the same seq
//   400/413                                                      -> NOT sent: 'rejected', log the reason, retry after REJECT_WAIT_MS
//   401 -> revoked: nothing more is sent; GET /api/v1/device/me every REVOKED_CHECK_MS, and a 200 there resumes (the
//     hub knows the token again); 429 -> wait for Retry-After (clamped to 1..300 s); anything else -> network backoff
//     2..15 s (at the cap it stays 15 s: one request per 15 s at most while the hub is unreachable).
// `private: true` in a reply (the owner hid the island on the hub) makes the heartbeat 10 s instead of 30 s, so the
// agents are back within ~10 s of private being turned off. `minConnector` above this version is logged once an hour.
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const { createPublicView } = require('./public-view.js')
const { readConfig, writeConfig, validHubUrl, clean, configState } = require('./terrarium-config.js')

const TICK_MS = 500          // also the minimum gap between two sends (max 2/s)
const HEARTBEAT_MS = 30000
const PRIVATE_HEARTBEAT_MS = 10000
const CONFIG_CHECK_MS = 2000
const BACKOFF_MIN = 2000, BACKOFF_MAX = 15000
const WAKE_GAP_MS = 10000      // a gap this long between two ticks means the machine slept: start over at once
const LOGIN_WAIT_MS = 60000    // paused: the owner has to sign in to the hub again
const REVOKE_TIMEOUT_MS = 5000
const REJECT_WAIT_MS = 15000   // the hub refused the packet (400/413): retry, but never spin on it
const STALE_RESEND_MS = 10000  // at most one immediate resend per seq jump window after 'stale_seq'
const SLOW_LOG_MS = 60000      // 429 is logged at most once a minute
const SUMMARY_LOG_MS = 60000   // while failing, one "still <state>" summary a minute instead of a line per try
const MIN_CONNECTOR_LOG_MS = 3600000
const JOIN_FETCH_MS = 15000    // each request of the pairing flow gives up after this long
const REVOKED_CHECK_MS = 600000 // revoked (401): ask GET /api/v1/device/me this often, never resend in a loop
const HEX64 = /^[0-9a-f]{64}$/i
const VERSION_RE = /^(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/

// This plugin's version, sent as X-Terrarium-Connector and at pairing.
const CONNECTOR_VERSION = (() => {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '.claude-plugin', 'plugin.json'), 'utf8')).version
    return typeof v === 'string' && VERSION_RE.test(v) ? v : '0.0.0'
  } catch { return '0.0.0' }
})()
// a > b for two x.y.z versions; anything else is false.
function newerVersion(a, b) {
  const x = VERSION_RE.exec(String(a)), y = VERSION_RE.exec(String(b))
  if (!x || !y) return false
  for (let i = 1; i <= 3; i++) if (Number(x[i]) !== Number(y[i])) return Number(x[i]) > Number(y[i])
  return false
}
const osName = (platform) => ({ darwin: 'macos', win32: 'windows', linux: 'linux' })[platform] || 'other'

// Retry-After: whole seconds or an HTTP date. Clamped to 1..300 s; anything unreadable means 1 s.
function parseRetryAfter(v, nowMs) {
  const s = typeof v === 'string' ? v.trim() : ''
  let sec = NaN
  if (/^\d+$/.test(s)) sec = Number(s)
  else if (s) { const d = Date.parse(s); if (Number.isFinite(d)) sec = Math.ceil((d - nowMs) / 1000) }
  return Number.isFinite(sec) ? Math.min(300, Math.max(1, sec)) : 1
}

const timeoutSignal = (ms) => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined)
const isTimeout = (e) => !!e && (e.name === 'TimeoutError' || e.name === 'AbortError')

// Reads the hub's answer to a send. Never throws. A 200 must carry {accepted}: anything else (a login page or error
// page from a proxy in front of the hub) was not the hub and counts as not sent. Only known fields are read.
async function readAck(res) {
  let b = null
  try { b = typeof res.json === 'function' ? await res.json() : null } catch {}
  if (!b || typeof b !== 'object' || typeof b.accepted !== 'boolean') return { accepted: false }
  const out = { accepted: b.accepted, private: b.private === true }
  if (typeof b.reason === 'string') out.reason = b.reason
  if (typeof b.seq === 'number') out.seq = b.seq
  if (typeof b.minConnector === 'string' && VERSION_RE.test(b.minConnector)) out.minConnector = b.minConnector
  return out
}

// The hub's 400 is {error: {code, message}}; a proxy may answer with text.
async function rejectReason(res) {
  let t = ''
  try { t = typeof res.text === 'function' ? String(await res.text()) : '' } catch {}
  try { const j = JSON.parse(t); if (j && j.error && typeof j.error.message === 'string') t = j.error.message } catch {}
  return clean(t).replace(/^bad packet: /, '').slice(0, 80)
}

function startPublisher({ getSnapshot, dir, fetch: doFetch = globalThis.fetch, log = console.log, now = Date.now,
  setTimer = (fn, ms) => { const t = setTimeout(fn, ms); if (t.unref) t.unref(); return t }, clearTimer = clearTimeout, random = Math.random,
  instanceId = crypto.randomBytes(8).toString('hex'), connector = CONNECTOR_VERSION } = {}) {
  let stopped = false, timer = null, inFlight = false
  let cfg = null, cfgMtime = -1, cfgCheckedAt = -Infinity
  let viewFn = null, viewSecrets = null
  let seq = 0, lastKey = null, lastSentAt = -Infinity, lastAttemptAt = -Infinity
  let waitUntil = 0, failures = 0, lastStaleResendAt = -Infinity, lastSlowLogAt = -Infinity, lastTickAt = null
  let state = 'off', lastLogged = null, hubPrivate = false, lastMinLogAt = -Infinity
  let lastOkAt = null, lastErr = null, lastSummaryAt = 0, minConnector = null, revokedCheckAt = null

  const setState = (s, msg) => {
    state = s
    if (s !== lastLogged) { lastLogged = s; lastSummaryAt = now(); if (msg) log(msg) }
  }
  const setErr = (code, reason) => { lastErr = { code, at: now() }; if (reason) lastErr.reason = reason }
  const file = path.join(dir, 'config.json')

  function reloadConfig() {
    const t = now()
    if (t - cfgCheckedAt < CONFIG_CHECK_MS) return
    cfgCheckedAt = t
    let m = null
    try { m = fs.statSync(file).mtimeMs } catch {}
    if (m === cfgMtime) return
    cfgMtime = m
    cfg = m === null ? null : readConfig(dir, log)
    // A config from before packet v1 (salt, share, projects) or a broken one: nothing is sent until join runs again.
    // A machine in local mode (terrarium disconnect) sends nothing and says nothing about it.
    if (cfg && configState(cfg) !== 'paired') {
      if (configState(cfg) === 'old') log('terrarium: config.json is from an older version; run join again to publish')
      cfg = null
    }
    lastKey = null; failures = 0; waitUntil = 0; hubPrivate = false; revokedCheckAt = null  // new config: resend straight away
  }

  function currentView() {
    const sec = cfg.deviceSecret + cfg.accountSecret
    if (sec !== viewSecrets) { viewFn = createPublicView(cfg.deviceSecret, cfg.accountSecret); viewSecrets = sec }
    return viewFn(getSnapshot())
  }

  const fail = (delayMs, why, code) => { waitUntil = now() + delayMs; setErr(code); setState('offline', `terrarium: hub unreachable (${why}); retrying`) }

  function noteMinConnector(min) {
    const t = now()
    if (min) minConnector = min
    if (!min || !newerVersion(min, connector) || t - lastMinLogAt < MIN_CONNECTOR_LOG_MS) return
    lastMinLogAt = t
    log(`terrarium: the hub asks for connector ${min} or newer (this is ${connector}); please update the plugin`)
  }

  async function send(view, key) {
    const body = { v: 1, seq, vendors: view.vendors, agents: view.agents }
    inFlight = true; lastAttemptAt = now()
    if (state === 'off') setState('connecting', 'terrarium: connecting to hub')
    const usedToken = cfg.token
    let res
    try {
      res = await doFetch(cfg.hub.replace(/\/+$/, '') + '/api/v1/agents', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + usedToken,
          'x-terrarium-instance': instanceId, 'x-terrarium-connector': connector },
        body: JSON.stringify(body),
        signal: timeoutSignal(10000),
        redirect: 'manual', // a redirect (to a login page, say) is an answer to report, not a place to post to
      })
    } catch (e) {
      // Node's fetch puts the system code (ECONNREFUSED, ENOTFOUND…) on e.cause; keep only a code-like word.
      const raw = (e && e.cause && e.cause.code) || (e && e.code)
      const c = typeof raw === 'string' && /^[A-Z0-9_]{2,32}$/.test(raw) ? raw : isTimeout(e) ? 'timeout' : 'network'
      failures++; fail(backoff(), c, 'network:' + c); inFlight = false; return
    }
    inFlight = false
    const st = res.status
    if (st === 200) {
      const ack = await readAck(res)
      const t = now()
      noteMinConnector(ack.minConnector)
      if (ack.accepted) {
        hubPrivate = ack.private
        failures = 0; seq++; lastKey = key; lastSentAt = t; lastOkAt = t
        setState(hubPrivate ? 'private' : 'sending', hubPrivate ? 'terrarium: the island is private on the hub' : 'terrarium: publishing to hub')
      } else if (ack.reason === 'stale_seq' && Number.isSafeInteger(ack.seq) && ack.seq >= 0) {
        // The hub holds a newer seq for this device: jump past it. Resend at the next tick, but at most one resend per
        // STALE_RESEND_MS: inside the window the resend is pushed out and that later send counts as the window's one.
        failures = 0; seq = ack.seq + 1; lastKey = null; setErr('stale_seq')
        if (t - lastStaleResendAt < STALE_RESEND_MS) waitUntil = t + STALE_RESEND_MS
        lastStaleResendAt = Math.max(t, waitUntil)
      } else if (ack.reason === 'other_instance') {
        // Another publisher on this machine owns the device on the hub; keep our seq so we never take it back.
        failures = 0; lastKey = null; waitUntil = t + HEARTBEAT_MS; setErr('other_instance')
        setState('standby', 'terrarium: another terrarium server on this machine is sending for this device; standing by')
      } else {
        failures++
        fail(backoff(), 'not accepted', ack.reason ? 'rejected:' + clean(ack.reason).slice(0, 80) : 'http:' + st)
      }
    } else if (st === 401) {
      // Only mark revoked when the file still holds the token that was just rejected; a newer config (re-join)
      // must survive a late 401 for the old token.
      let c = null
      try { c = readConfig(dir, log) } catch {}
      if (c && c.token === usedToken) {
        try { c.revoked = true; writeConfig(dir, c); cfgMtime = fs.statSync(file).mtimeMs } catch {}
        cfg = Object.assign({}, cfg, { revoked: true })
        revokedCheckAt = now() + REVOKED_CHECK_MS
        setErr('unauthorized')
        setState('revoked', 'terrarium: this device was removed by the hub; run: terrarium connect')
      } else { cfgCheckedAt = -Infinity; cfgMtime = -1; reloadConfig() }
    } else if (st === 403 && await isLoginRequired(res)) {
      waitUntil = now() + LOGIN_WAIT_MS; setErr('login_required')
      setState('paused', `terrarium: sign in to ${clean(cfg.hub)} again to resume publishing`)
    } else if (st === 429) {
      const t = now()
      setErr('rate_limited')
      waitUntil = t + parseRetryAfter(res.headers && res.headers.get ? res.headers.get('retry-after') : null, t) * 1000
      if (t - lastSlowLogAt >= SLOW_LOG_MS) { lastSlowLogAt = t; log('terrarium: the hub asked to slow down (429)') }
    } else if (st === 400 || st === 413) {
      // Not sent: lastSentAt is not touched and lastKey is cleared, so the same view is retried after REJECT_WAIT_MS.
      // Logged on every rejection (not only on state change): each one is a packet the hub dropped. A rejection is not
      // a network failure, so it does not grow the network backoff.
      const why = await rejectReason(res)
      lastKey = null; waitUntil = now() + REJECT_WAIT_MS
      setErr('rejected:' + (why || st), why)
      setState('rejected')
      log(`terrarium: hub rejected the packet (${st}${why ? ': ' + why : ''})`)
    } else {
      failures++; fail(backoff(), String(st), 'http:' + st)
    }
  }

  async function isLoginRequired(res) {
    try { const b = await res.json(); return !!b && b.error === 'login_required' } catch { return false }
  }

  // At the cap there is no jitter below it: an unreachable hub gets one request per BACKOFF_MAX at most.
  function backoff() {
    const base = Math.min(BACKOFF_MAX, BACKOFF_MIN * 2 ** Math.max(0, failures - 1))
    if (base >= BACKOFF_MAX) return BACKOFF_MAX
    return Math.min(BACKOFF_MAX, Math.round(base * (0.8 + 0.4 * random())))
  }

  // Revoked: one GET /api/v1/device/me every REVOKED_CHECK_MS. A 200 means the hub takes this token again: the
  // revoked mark leaves config.json (only when the file still holds this token) and sending resumes. Never throws.
  async function checkRevoked() {
    const usedToken = cfg.token
    inFlight = true; lastAttemptAt = now(); revokedCheckAt = now() + REVOKED_CHECK_MS
    let st = 0
    try {
      const res = await doFetch(cfg.hub.replace(/\/+$/, '') + '/api/v1/device/me', {
        method: 'GET', headers: { authorization: 'Bearer ' + usedToken }, signal: timeoutSignal(10000), redirect: 'manual',
      })
      st = res.status
    } catch {}
    inFlight = false
    if (st !== 200) return
    let c = null
    try { c = readConfig(dir, log) } catch {}
    if (!c || c.token !== usedToken) { cfgCheckedAt = -Infinity; cfgMtime = -1; reloadConfig(); return }
    try { delete c.revoked; writeConfig(dir, c); cfgMtime = fs.statSync(file).mtimeMs } catch {}
    cfg = Object.assign({}, cfg); delete cfg.revoked
    lastKey = null; failures = 0; waitUntil = 0; revokedCheckAt = null
    setState('connecting', 'terrarium: the hub knows this device again; resuming')
  }

  // While failing, one summary line a minute (the change into the failing state is already logged by setState).
  function summarize() {
    if ((state !== 'offline' && state !== 'rejected') || now() - lastSummaryAt < SUMMARY_LOG_MS) return
    lastSummaryAt = now()
    log(`terrarium: still ${state} (${failures} failures, ${lastErr ? lastErr.code : 'unknown'}); next try in ${Math.max(0, Math.ceil((waitUntil - now()) / 1000))} s`)
  }

  async function tick() {
    timer = null
    try {
      // lastTickAt is taken when a tick ends, so a slow send does not look like a sleep.
      if (lastTickAt !== null && now() - lastTickAt > WAKE_GAP_MS) {
        failures = 0; waitUntil = 0; lastKey = null
        log('terrarium: woke up; resending')
      }
      reloadConfig()
      if (!cfg) setState('off')
      else if (cfg.revoked) {
        setState('revoked')
        if (revokedCheckAt === null) revokedCheckAt = now() + REVOKED_CHECK_MS
        if (!inFlight && now() >= revokedCheckAt) await checkRevoked()
      }
      else if (!inFlight) {
        const view = currentView()
        const key = JSON.stringify([view.vendors, view.agents])
        const t = now()
        const beat = hubPrivate ? PRIVATE_HEARTBEAT_MS : HEARTBEAT_MS
        if (t >= waitUntil && t - lastAttemptAt >= TICK_MS && (key !== lastKey || t - lastSentAt >= beat)) await send(view, key)
        else if (state === 'off') setState('connecting', 'terrarium: connecting to hub')
      }
      summarize()
    } catch (e) { log('terrarium: publisher error: ' + (e && e.message)) }
    lastTickAt = now()
    if (!stopped) timer = setTimer(tick, TICK_MS)
  }
  timer = setTimer(tick, 0)

  return {
    stop() { stopped = true; if (timer != null) { try { clearTimer(timer) } catch {} } },
    state() {
      return {
        state, private: !!cfg && hubPrivate, hub: cfg ? cfg.hub : null,
        island: cfg && typeof cfg.islandName === 'string' ? clean(cfg.islandName).slice(0, 40) : null,
        deviceId: cfg && typeof cfg.deviceId === 'string' && /^[0-9a-f]{16}$/.test(cfg.deviceId) ? cfg.deviceId : null,
        instance: instanceId, lastOkAt, lastAttemptAt: lastAttemptAt === -Infinity ? null : lastAttemptAt,
        lastErr: lastErr && { ...lastErr }, failures, nextRetryAt: waitUntil > now() ? waitUntil : null,
        minConnector,
      }
    },
  }
}

// Opens a link in the browser. Never goes through a shell; refuses anything that is not a plain http(s) URL.
function makeOpenBrowser({ platform = process.platform, spawn = (...a) => require('child_process').spawn(...a) } = {}) {
  return (url) => {
    try {
      if (typeof url !== 'string' || /[&|<>^"%\s]/.test(url) || !/^https?:\/\//.test(url)) return false
      new URL(url)
      const [cmd, args] = platform === 'darwin' ? ['open', [url]] : platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] : ['xdg-open', [url]]
      const c = spawn(cmd, args, { stdio: 'ignore', detached: true })
      if (c && c.on) c.on('error', () => {})
      if (c && c.unref) c.unref()
      return true
    } catch { return false }
  }
}
const defaultOpenBrowser = makeOpenBrowser()

// Only open a link the hub sent if it stays on the hub's own origin.
function sameOrigin(uri, hub) {
  try { return new URL(uri).origin === new URL(hub).origin } catch { return false }
}

// The two calls a device token may make besides sending (spec C5). Never throw. 'ok' = hub confirmed (2xx), 'gone' =
// 401 (the hub no longer knows this token: revoked), 'failed' = anything else, including no answer.
async function deviceCall(hub, token, p, body, doFetch) {
  try {
    if (!validHubUrl(hub) || typeof token !== 'string' || !token) return 'failed'
    const res = await doFetch(hub.replace(/\/+$/, '') + p, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: timeoutSignal(REVOKE_TIMEOUT_MS),
      redirect: 'manual',
    })
    if (res.status >= 200 && res.status < 300) return 'ok'
    return res.status === 401 ? 'gone' : 'failed'
  } catch { return 'failed' }
}
// Retires this device's token (leave, re-join): POST /api/v1/device/revoke.
const revokeSelf = (hub, token, { fetch: doFetch = globalThis.fetch } = {}) => deviceCall(hub, token, '/api/v1/device/revoke', null, doFetch)
// Hides or shows the whole island on the hub: POST /api/v1/device/private {on}.
const setPrivate = (hub, token, on, { fetch: doFetch = globalThis.fetch } = {}) =>
  deviceCall(hub, token, '/api/v1/device/private', { on: !!on }, doFetch)

// The approval link is the hub's /device page with no code in it (the hub never reads one from the URL, SEC-11):
// the user types the code shown here. null when the hub sent a link on another origin.
function approvalLink(uri, hub) {
  if (!sameOrigin(uri, hub)) return null
  try { return new URL(uri).toString() } catch { return null }
}

// Pairs this machine with a hub. Sends only {os, connector}: never the hostname or any other machine name (SEC-19), so
// the hub names the device itself. Writes {hub, token, viewToken, deviceId, islandId, islandName, accountSecret,
// deviceSecret}; deviceSecret is the one passed in (connect keeps this machine's, so its agents keep their keys) or
// 32 random bytes made here, and is never sent.
async function join(hubUrl, { fetch: doFetch = globalThis.fetch, log = console.log, openBrowser = defaultOpenBrowser,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)), dir, onStart, shouldStop = () => false, fetchTimeoutMs = JOIN_FETCH_MS,
  connector = CONNECTOR_VERSION, platform = process.platform, deviceSecret, keep } = {}) {
  if (!validHubUrl(hubUrl)) throw new Error('hub URL must be https:// (or http://localhost for local testing)')
  const hub = hubUrl.replace(/\/+$/, '')
  const cfgDir = dir || require('./terrarium-config.js').configDir()
  const old = readConfig(cfgDir)   // read before pairing starts; revoked after the new config is safely written
  const post = (p, body) => doFetch(hub + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: timeoutSignal(fetchTimeoutMs) })
  let sr
  try { sr = await post('/api/v1/device/start', { os: osName(platform), connector }) } catch (e) {
    if (isTimeout(e)) throw new Error('the hub did not answer; try again')
    throw e
  }
  if (sr.status !== 200) throw new Error(`hub refused to start pairing (${sr.status})`)
  const s = await sr.json()
  // The approval page must be on the hub that was typed in; anything else is not shown, opened or followed.
  if (!sameOrigin(s.verification_uri, hub)) throw new Error('the hub sent an approval link on another site; not pairing')
  const expiresIn = Number(s.expires_in) >= 1 ? Math.min(1800, Number(s.expires_in)) : 600
  log(`To pair this machine, open ${clean(s.verification_uri)} and type this code:`)
  log(`  ${clean(s.user_code)}`)
  log(`Waiting for approval (expires in ${Math.round(expiresIn / 60)} min)...`)
  const link = approvalLink(s.verification_uri, hub)
  if (link) { try { openBrowser(link) } catch {} }
  if (onStart) { try { onStart({ userCode: clean(s.user_code), url: link, expiresIn }) } catch {} }
  const iv = Number(s.interval)
  let interval = Number.isFinite(iv) && iv > 0 ? Math.min(60, Math.max(1, iv)) : 5, waited = 0
  const limit = expiresIn + 30
  for (;;) {
    await sleep(interval * 1000); waited += interval
    if (shouldStop()) throw new Error('cancelled')
    let r
    try { r = await post('/api/v1/device/token', { device_code: s.device_code }) } catch (e) {
      if (!isTimeout(e)) throw e
      r = { status: 428 }   // the poll hung: treat it as still pending and ask again
    }
    if (r.status === 200) {
      const t = await r.json().catch(() => null)
      // Leave was pressed while this poll was in flight: do not pair, and retire the token the hub just issued.
      if (shouldStop()) {
        await revokeSelf(hub, t && t.token, { fetch: doFetch })
        throw new Error('cancelled')
      }
      const str = (v) => (typeof v === 'string' ? v : '')
      if (!t || !str(t.token) || !HEX64.test(str(t.accountSecret))) throw new Error('unexpected reply from hub (no token)')
      // keep: fields of this machine's config written together with the new token (lib/mode.js: viewPort, app…)
      const cfg = { ...(keep && typeof keep === 'object' ? keep : {}), hub, token: t.token, viewToken: str(t.viewToken), deviceId: str(t.deviceId), islandId: str(t.islandId),
        islandName: str(t.islandName).slice(0, 64), accountSecret: t.accountSecret.toLowerCase(),
        deviceSecret: typeof deviceSecret === 'string' && HEX64.test(deviceSecret) ? deviceSecret.toLowerCase() : crypto.randomBytes(32).toString('hex') }
      writeConfig(cfgDir, cfg)
      log(`Connected to island "${clean(cfg.islandName)}"`)
      if (old && typeof old.token === 'string' && old.token && !old.revoked && typeof old.hub === 'string') await revokeSelf(old.hub, old.token, { fetch: doFetch })
      return cfg
    }
    if (r.status === 428) { /* pending */ }
    else if (r.status === 429) interval = Math.min(60, interval + 5)
    else if (r.status === 410) throw new Error('the code expired; run join again')
    else if (r.status === 403) {
      const b = await r.json().catch(() => null)
      if (b && b.error === 'hub_full') throw new Error('the hub is full; ask a hub owner for a place')
      throw new Error('pairing was denied')
    }
    else throw new Error(`unexpected reply from hub (${r.status})`)
    if (waited > limit) throw new Error('the code expired; run join again')
  }
}

module.exports = { startPublisher, join, makeOpenBrowser, revokeSelf, setPrivate, readAck, parseRetryAfter, newerVersion,
  CONNECTOR_VERSION, REJECT_WAIT_MS, STALE_RESEND_MS, BACKOFF_MAX, WAKE_GAP_MS, LOGIN_WAIT_MS, JOIN_FETCH_MS,
  HEARTBEAT_MS, PRIVATE_HEARTBEAT_MS, REVOKED_CHECK_MS }
