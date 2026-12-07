import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { configDir, readConfig, writeConfig, validHubUrl, runCommand, configState } = require('../lib/terrarium-config.js')

const TOKEN = 'tok_abcdefghijklmnopqrstuvwxyz0123456789WXYZ'
const base = () => ({ hub: 'https://hub.example', token: TOKEN, viewToken: 'trv_view', deviceId: 'd1', islandId: 'i1',
  islandName: 'Sunny Fox', accountSecret: 'ab'.repeat(32), deviceSecret: 'cd'.repeat(32) })
// what a machine paired before GĐ6 holds
const oldCfg = () => ({ hub: 'https://hub.example', token: TOKEN, deviceId: 'd1', islandId: 'i1', salt: 'ab'.repeat(32),
  share: 'kin', projects: ['secret'], private: false })
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'terrarium-cfg-')), '.claude-terrarium')
const mode = (p) => fs.statSync(p).mode & 0o777
const run = async (dir, argv, extra = {}) => { const lines = []; const code = await runCommand(argv, { dir, log: (m) => lines.push(String(m)), ...extra }); return { code, out: lines.join('\n') } }
// fetch for POST /api/v1/device/revoke answering `status` (or failing to connect); calls: [url, authorization]
const revokeFetch = (status, calls = [], seen = () => {}) => async (url, o) => {
  calls.push([url, o.headers.authorization]); seen()
  if (status === 'down') throw new TypeError('fetch failed')
  return { status }
}
// leave is disconnect (lib/mode.js): the hub's fields go, deviceSecret stays, mode is local
const leftCfg = () => ({ deviceSecret: 'cd'.repeat(32), mode: 'local' })

test('configDir defaults under home and honours an override', () => {
  assert.equal(configDir('/h'), path.join('/h', '.claude-terrarium'))
  assert.equal(configDir(), path.join(os.homedir(), '.claude-terrarium'))
})

test('writes 0600 inside a 0700 dir', () => {
  const dir = tmp(); writeConfig(dir, base())
  assert.equal(mode(dir), 0o700); assert.equal(mode(path.join(dir, 'config.json')), 0o600)
  assert.deepEqual(readConfig(dir), base())
})

test('readConfig returns null when missing', () => { assert.equal(readConfig(tmp()), null) })

test('repairs a world-readable config', () => {
  const dir = tmp(); writeConfig(dir, base())
  fs.chmodSync(dir, 0o755); fs.chmodSync(path.join(dir, 'config.json'), 0o644)
  const warns = []; readConfig(dir, (m) => warns.push(m))
  assert.equal(mode(path.join(dir, 'config.json')), 0o600); assert.equal(mode(dir), 0o700)
  assert.ok(warns.length >= 1)
})

test('validHubUrl', () => {
  for (const u of ['https://a.b', 'http://localhost:4318', 'http://localhost', 'http://127.0.0.1:4318']) assert.equal(validHubUrl(u), true, u)
  for (const u of ['http://a.b', 'ftp://x', 'javascript:alert(1)', 'http://localhost.evil.com', 'http://localhost@evil.com', '', null]) assert.equal(validHubUrl(u), false, String(u))
})

test('private on|off asks the hub with the device token and keeps no local flag', async () => {
  const dir = tmp(); writeConfig(dir, base())
  const calls = []
  const setPrivate = async (hub, token, on) => { calls.push([hub, token, on]); return 'ok' }
  let r = await run(dir, ['private', 'on'], { setPrivate })
  assert.equal(r.code, 0); assert.match(r.out, /private: on/)
  r = await run(dir, ['private', 'off'], { setPrivate })
  assert.equal(r.code, 0); assert.match(r.out, /private: off/)
  assert.deepEqual(calls, [['https://hub.example', TOKEN, true], ['https://hub.example', TOKEN, false]])
  assert.deepEqual(readConfig(dir), base(), 'config.json is not touched')
  assert.equal((await run(dir, ['private', 'maybe'], { setPrivate })).code, 1)
  r = await run(dir, ['private', 'on'], { setPrivate: async () => 'failed' })
  assert.equal(r.code, 1); assert.match(r.out, /Could not reach the hub/)
  r = await run(dir, ['private', 'on'], { setPrivate: async () => 'gone' })
  assert.equal(r.code, 1); assert.match(r.out, /join again/)
})

test('share is gone', async () => {
  const dir = tmp(); writeConfig(dir, base())
  const r = await run(dir, ['share', 'co-ban'])
  assert.equal(r.code, 1); assert.match(r.out, /removed/)
  assert.deepEqual(readConfig(dir), base())
})

test('an old config with salt and share is read without crashing and asks to join again', async () => {
  const dir = tmp(); writeConfig(dir, oldCfg())
  assert.equal(configState(readConfig(dir)), 'old')
  assert.equal(configState(base()), 'paired')
  assert.equal(configState(null), 'none')
  assert.equal(configState({ ...base(), deviceSecret: 'nope' }), 'old')
  const st = await run(dir, ['status'])
  assert.equal(st.code, 0); assert.match(st.out, /run: server\.js join/)
  assert.ok(!st.out.includes('secret'), st.out)
  let called = 0
  const p = await run(dir, ['private', 'on'], { setPrivate: async () => { called++; return 'ok' } })
  assert.equal(p.code, 1); assert.match(p.out, /join again/); assert.equal(called, 0)
})

test('commands on a missing config fail clearly without creating one', async () => {
  const dir = tmp()
  for (const argv of [['share', 'kin'], ['private', 'on'], ['private', 'off']]) assert.equal((await run(dir, argv)).code, 1)
  assert.equal(fs.existsSync(dir), false)
})

test('leave keeps the file in local mode with only deviceSecret', async () => {
  const dir = tmp(); writeConfig(dir, base())
  assert.equal((await run(dir, ['leave'], { fetch: revokeFetch(204) })).code, 0)
  assert.deepEqual(readConfig(dir), leftCfg())
  assert.equal(configState(readConfig(dir)), 'local')
})

test('status prints no part of the token', async () => {
  const dir = tmp(); writeConfig(dir, base())
  const { code, out } = await run(dir, ['status'])
  assert.equal(code, 0); assert.ok(!out.includes(TOKEN)); assert.ok(!out.includes(TOKEN.slice(-4)))
  assert.match(out, /Mode: hub/)
  assert.match(out, /island: Sunny Fox/)
  for (const secret of ['ab'.repeat(32), 'cd'.repeat(32), 'trv_view']) assert.ok(!out.includes(secret))
  assert.ok(!out.includes(TOKEN.slice(0, 12)))
  assert.equal((await run(tmp(), ['status'])).code, 0)
})

test('join validates the hub url before anything else', async () => {
  const dir = tmp(); const calls = []
  const fetch = async (...a) => { calls.push(a); throw new Error('no') }
  const r = await run(dir, ['join', 'http://evil.com', '--yes'], { fetch })
  assert.equal(r.code, 1); assert.match(r.out, /https:\/\//)
  assert.equal(calls.length, 0)
  assert.equal(fs.existsSync(dir), false)
  assert.equal((await run(dir, ['join', 'https://hub.example', '--name', 'Kiet'], { fetch })).code, 2, 'no device name option (SEC-19)')
  assert.equal((await run(dir, ['join'], { fetch })).code, 2)
})

test('unknown argv returns null', async () => {
  const dir = tmp()
  assert.equal(await runCommand([], { dir, log() {} }), null)
  assert.equal(await runCommand(['--port', '1'], { dir, log() {} }), null)
})

test('status strips control characters from what it prints', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-ctl-'));
  writeConfig(dir, { ...base(), hub: 'https://hub.example/\x1b[31m', islandName: 'a\x1b[2Jb' });
  const logs = [];
  await runCommand(['status'], { dir, log: (l) => logs.push(l) });
  assert.ok(!/[\x00-\x1f\x7f-\x9f]/.test(logs.join('')), JSON.stringify(logs));
});

test('leave revokes on the hub first', async () => {
  const dir = tmp(); writeConfig(dir, base())
  const calls = [], tokenStillThere = []
  const r = await run(dir, ['leave'], { fetch: revokeFetch(204, calls, () => tokenStillThere.push(readConfig(dir).token === TOKEN)) })
  assert.equal(r.code, 0)
  assert.deepEqual(calls, [['https://hub.example/api/v1/device/revoke', 'Bearer ' + TOKEN]])
  assert.deepEqual(tokenStillThere, [true])
  assert.match(r.out, /Revoked this device on the hub\./)
  assert.deepEqual(readConfig(dir), leftCfg())
  // already revoked: nothing to call
  writeConfig(dir, { ...base(), revoked: true })
  const n = []
  await run(dir, ['leave'], { fetch: revokeFetch(204, n) })
  assert.equal(n.length, 0)
})

test('leave on a config the publisher already marked revoked says so without calling the hub', async () => {
  const dir = tmp(); writeConfig(dir, { ...base(), revoked: true })
  const calls = []
  const r = await run(dir, ['leave'], { fetch: revokeFetch(204, calls) })
  assert.equal(r.code, 0)
  assert.equal(calls.length, 0)
  assert.match(r.out, /This device was already removed on the hub\./)
  assert.deepEqual(readConfig(dir), leftCfg())
})

test('leave says so when the hub no longer knows this device (401)', async () => {
  const dir = tmp(); writeConfig(dir, base())
  const r = await run(dir, ['leave'], { fetch: revokeFetch(401) })
  assert.equal(r.code, 0)
  assert.match(r.out, /This device was already removed on the hub\./)
  assert.doesNotMatch(r.out, /Could not reach/)
  assert.deepEqual(readConfig(dir), leftCfg())
})

test('leave still clears the hub fields when the hub is unreachable', async () => {
  const dir = tmp(); writeConfig(dir, base())
  const r = await run(dir, ['leave'], { fetch: revokeFetch('down') })
  assert.equal(r.code, 0)
  assert.match(r.out, /Could not reach the hub\. Revoke this machine at https:\/\/hub\.example\/me/)
  assert.deepEqual(readConfig(dir), leftCfg())
})

// GĐ6c Task 4 fix round 1: status maps the running publisher's state() (stub /api/publisher on a free port).
test('status says slow_down while a 429 wait is ahead, whatever the state, and backoff for network errors', async () => {
  const http = require('node:http')
  const dir = tmp(); writeConfig(dir, base())
  fs.writeFileSync(path.join(dir, 'local-secret'), 'ef'.repeat(32), { mode: 0o600 })
  let pub = null
  const srv = http.createServer((req, res) => {
    if (req.headers['x-terrarium-secret'] !== 'ef'.repeat(32)) { res.writeHead(401); return res.end() }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(req.url === '/api/publisher' ? pub : { sessions: [] }))
  })
  const port = await new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv.address().port)))
  const word = async (p) => {
    pub = p
    const logs = []
    await runCommand(['status'], { dir, env: {}, port, log: (l) => logs.push(String(l)) })
    return (logs.find((l) => l.startsWith('send: ')) || '').slice(6)
  }
  const soon = Date.now() + 10000, past = Date.now() - 10000
  try {
    assert.equal(await word({ state: 'sending', lastOkAt: 1, lastErr: { code: 'rate_limited', at: 1 }, nextRetryAt: soon }), 'slow_down')
    assert.equal(await word({ state: 'offline', lastOkAt: 1, lastErr: { code: 'rate_limited', at: 1 }, nextRetryAt: soon }), 'slow_down')
    assert.equal(await word({ state: 'sending', lastOkAt: 1, lastErr: { code: 'rate_limited', at: 1 }, nextRetryAt: null }), 'sending', 'an old 429 after a success')
    assert.equal(await word({ state: 'sending', lastOkAt: 1, lastErr: { code: 'rate_limited', at: 1 }, nextRetryAt: past }), 'sending', 'a wait already over')
    assert.equal(await word({ state: 'offline', lastOkAt: 1, lastErr: { code: 'network:ECONNREFUSED', at: 1 }, nextRetryAt: soon }), 'backoff')
    assert.equal(await word({ state: 'revoked', lastOkAt: 1, lastErr: { code: 'unauthorized', at: 1 }, nextRetryAt: null }), 'unauthorized')
  } finally { await new Promise((r) => srv.close(r)) }
})

test('status tells a server that refuses the install secret (401) apart from no server at all', async () => {
  const http = require('node:http')
  const dir = tmp(); writeConfig(dir, base())
  fs.writeFileSync(path.join(dir, 'local-secret'), 'ef'.repeat(32), { mode: 0o600 })
  const srv = http.createServer((req, res) => { res.writeHead(401); res.end() })   // another install's secret
  const port = await new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv.address().port)))
  const lines = async () => { const l = []; await runCommand(['status'], { dir, env: {}, port, log: (m) => l.push(String(m)) }); return l }
  try {
    const l = await lines()
    assert.ok(l.includes(`server: port ${port} refused the request (the install secret does not match; run terrarium open?)`), l.join('\n'))
    assert.ok(!l.some((x) => /not answering/.test(x)))
  } finally { await new Promise((r) => srv.close(r)) }
  const l = await lines()   // the port is free now
  assert.ok(l.includes(`server: not answering on port ${port} (not running?)`), l.join('\n'))
})

test('status distinguishes a missing local-secret from a server not answering', async () => {
  const dir = tmp(); writeConfig(dir, base())
  const logs = []
  await runCommand(['status'], { dir, env: {}, port: 1, log: (m) => logs.push(String(m)) })
  assert.ok(logs.some((x) => /server: no install secret yet/.test(x)), logs.join('\n'))
  assert.ok(!logs.some((x) => /not answering/.test(x)), logs.join('\n'))
})
