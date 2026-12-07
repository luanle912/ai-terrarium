// The hub runs on data.js, live.js and streams.js end to end (GĐ6 step 6a, Task 8): sign-in -> island -> pairing ->
// POST /api/v1/agents -> GET /api/v1/stream, plus the route rules, the limits, restarts and the batched touches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { startDevHub, devLogin, getJson, pairDevice, sendAgents, openStream } from './hub-helpers.mjs';

const require = createRequire(import.meta.url);
const { loadConfig } = require('../hub/config.js');
const { createHub } = require('../hub/server.js');

const K1 = 'a1b2c3d4e5f60718';
const K2 = 'b1b2c3d4e5f60719';
const R1 = '0f1e2d3c4b5a6978';
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
// streams.js timers run 50x faster, so the 5 s list patch comes within ~100 ms.
const fastStreams = { streamTimers: { setInterval: (fn, ms) => setInterval(fn, Math.max(1, ms / 50)), clearInterval } };
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hub-boot-'));

test('sign in, get an island, pair, send agents, watch them arrive', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com', 'An');
    const cfg = await getJson(h.url, '/api/config', a);
    assert.match(cfg.me.islandId, /^[a-z2-7]{16}$/);
    assert.equal(cfg.v, 1);
    assert.equal(cfg.mode, 'world');
    const dev = await pairDevice(h.url, a, 'Mac 1');
    const b = await devLogin(h.url, 'binh@example.com', 'Binh');
    const s = await openStream(h.url, b.cookie, { watch: cfg.me.islandId });
    assert.equal(s.status, 200);
    const r = await sendAgents(h.url, dev.token, { v: 1, seq: 0, agents: [{ key: K1, state: 'tool', toolKind: 'edit', room: R1 }] });
    assert.equal(r.status, 200);
    assert.equal(r.body.accepted, true);
    assert.equal(r.body.private, false);
    const f = await s.until((e) => e.event === 'island' && e.data.agents.length === 1);
    assert.deepEqual(f.data.agents[0], { key: K1, parent: null, state: 'working', toolKind: 'edit', zone: 'A' });
    assert.ok(!s.text().includes(R1), 'the room never reaches a viewer');
    s.close();
  } finally { await h.close(); }
});

test('a list stream sees the island go busy in a patch', async () => {
  const h = await startDevHub({ deps: fastStreams });
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const dev = await pairDevice(h.url, a);
    const b = await devLogin(h.url, 'binh@example.com');
    const s = await openStream(h.url, b.cookie);
    const w = await s.until((e) => e.event === 'world');
    assert.ok(w.data.islands.some((row) => row[0] === a.islandId && row[3] === 0));
    await sendAgents(h.url, dev.token, { v: 1, seq: 0, agents: [{ key: K1, state: 'thinking' }, { key: K2, state: 'idle' }] });
    const p = await s.until((e) => e.event === 'world.patch' && e.data.up.some((row) => row[0] === a.islandId));
    const row = p.data.up.find((x) => x[0] === a.islandId);
    assert.equal(row[2], 1, 'online');
    assert.equal(row[3], 1, 'one busy agent');
    s.close();
  } finally { await h.close(); }
});

test('agents with a cookie instead of a bearer token are refused; the stream with a bearer token is refused', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const dev = await pairDevice(h.url, a);
    const pkt = { v: 1, seq: 0, agents: [] };
    assert.equal((await sendAgents(h.url, null, pkt, { cookie: a.cookie })).status, 401);
    assert.equal((await sendAgents(h.url, 'trd_nope', pkt)).status, 401);
    const s = await openStream(h.url, null, { headers: { authorization: 'Bearer ' + dev.token } });
    assert.equal(s.status, 401);
    const both = await openStream(h.url, a.cookie, { headers: { authorization: 'Bearer ' + dev.token } });
    assert.equal(both.status, 401, 'a browser route never takes a bearer token, even beside a cookie');
    assert.equal(h.hub.streams.count(), 0);
    for (const p of ['/api/v1/agents', '/api/v1/stream', '/api/config']) {
      const r = await fetch(h.url + p, { method: p.includes('agents') ? 'POST' : 'GET' });
      assert.equal(r.headers.get('cache-control')?.includes('no-store'), true, p);
    }
  } finally { await h.close(); }
});

test('an unknown packet key is accepted; a 17 KB body is 413; a missing v is 400', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const dev = await pairDevice(h.url, a);
    const ok = await sendAgents(h.url, dev.token, { v: 1, seq: 0, agents: [], future: { x: 1 } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.accepted, true);
    const big = await sendAgents(h.url, dev.token, { v: 1, seq: 1, agents: [], pad: 'x'.repeat(17 * 1024) });
    assert.equal(big.status, 413);
    const nov = await sendAgents(h.url, dev.token, { seq: 2, agents: [] });
    assert.equal(nov.status, 400);
    assert.equal(nov.body.error.code, 'invalid');
    const junk = await sendAgents(h.url, dev.token, '{not json');
    assert.equal(junk.status, 400);
    assert.equal(junk.body.error.code, 'invalid');
  } finally { await h.close(); }
});

test('the third packet in a second from one device is 429 with Retry-After', async () => {
  const h = await startDevHub({ deps: { limits: { ingestDevice: { rate: 1, burst: 2 } } } });
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const dev = await pairDevice(h.url, a);
    assert.equal((await sendAgents(h.url, dev.token, { v: 1, seq: 0, agents: [] })).status, 200);
    assert.equal((await sendAgents(h.url, dev.token, { v: 1, seq: 1, agents: [] })).status, 200);
    const third = await sendAgents(h.url, dev.token, { v: 1, seq: 2, agents: [] });
    assert.equal(third.status, 429);
    assert.ok(Number(third.headers.get('retry-after')) >= 1);
    h.clock.advance(1000);
    assert.equal((await sendAgents(h.url, dev.token, { v: 1, seq: 3, agents: [] })).status, 200);
  } finally { await h.close(); }
});

test('the hub-wide ingest cap answers 429 with Retry-After: 2', async () => {
  const h = await startDevHub({ deps: { ingestHubMax: 2 } });
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const dev = await pairDevice(h.url, a);
    assert.equal((await sendAgents(h.url, dev.token, { v: 1, seq: 0, agents: [] })).status, 200);
    assert.equal((await sendAgents(h.url, dev.token, { v: 1, seq: 1, agents: [] })).status, 200);
    const r = await sendAgents(h.url, dev.token, { v: 1, seq: 2, agents: [] });
    assert.equal(r.status, 429);
    assert.equal(r.headers.get('retry-after'), '2');
    h.clock.advance(1000);
    assert.equal((await sendAgents(h.url, dev.token, { v: 1, seq: 3, agents: [] })).status, 200);
  } finally { await h.close(); }
});

test('a hub started on a phase 3 database refuses to boot and names HUB_DB', () => {
  const file = path.join(tmpDir(), 'hub.sqlite');
  const raw = new DatabaseSync(file);
  raw.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY, google_sub TEXT UNIQUE NOT NULL, email TEXT NOT NULL);
            CREATE TABLE islands(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, slot INTEGER);
            PRAGMA user_version = 3;`);
  raw.close();
  const config = loadConfig({
    HUB_PUBLIC_URL: 'http://127.0.0.1:4999', HUB_ALLOWED_DOMAINS: 'example.com', HUB_OWNER_EMAILS: 'boss@example.com',
    HUB_SECRET_KEY: crypto.randomBytes(32).toString('base64'), HUB_DEV_LOGIN: '1', HUB_DB: file, HUB_PORT: '0',
  });
  assert.throws(() => createHub(config, { log: () => {} }), /HUB_DB/);
});

test('after a restart the island is waking, then online again when the machine sends', async () => {
  const dir = tmpDir();
  const env = { HUB_DB: path.join(dir, 'hub.sqlite'), HUB_SECRET_KEY: crypto.randomBytes(32).toString('base64') };
  const h1 = await startDevHub({ env });
  let a, dev;
  try {
    a = await devLogin(h1.url, 'an@example.com');
    dev = await pairDevice(h1.url, a);
    assert.equal((await sendAgents(h1.url, dev.token, { v: 1, seq: 0, agents: [{ key: K1, state: 'thinking' }] })).status, 200);
  } finally { await h1.close(); }
  const h2 = await startDevHub({ env });
  try {
    const s = await openStream(h2.url, a.cookie, { watch: a.islandId });
    assert.equal(s.status, 200, 'the session outlives the restart');
    const first = await s.until((e) => e.event === 'island');
    assert.equal(first.data.state, 'waking');
    assert.deepEqual(first.data.agents, []);
    const r = await sendAgents(h2.url, dev.token, { v: 1, seq: 0, agents: [{ key: K1, state: 'thinking' }] });
    assert.equal(r.status, 200, 'the device token outlives the restart');
    const back = await s.until((e) => e.event === 'island' && e.data.state === 'online');
    assert.equal(back.data.agents.length, 1);
    s.close();
  } finally { await h2.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('GET /i/<id> signed out goes through login and lands on /i/<id>', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const r = await fetch(`${h.url}/i/${a.islandId}`, { redirect: 'manual' });
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), '/auth/login');
    const next = r.headers.getSetCookie().map((c) => c.split(';')[0]).find((c) => c.startsWith('tr_next='));
    assert.equal(next, `tr_next=${encodeURIComponent('/i/' + a.islandId)}`);
    const login = await fetch(`${h.url}/auth/dev?email=binh@example.com`, { redirect: 'manual', headers: { cookie: next } });
    assert.equal(login.status, 302);
    assert.equal(login.headers.get('location'), '/i/' + a.islandId);
    const sess = login.headers.getSetCookie().map((c) => c.split(';')[0]).find((c) => c.startsWith('tr_sess='));
    const page = await fetch(`${h.url}/i/${a.islandId}`, { headers: { cookie: sess } });
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /text\/html/);
    // a forged return path is dropped
    const evil = await fetch(`${h.url}/auth/dev?email=c@example.com`, { redirect: 'manual', headers: { cookie: 'tr_next=//evil.example.com' } });
    assert.equal(evil.headers.get('location'), '/');
    assert.equal((await fetch(`${h.url}/i/NOT-AN-ID`, { redirect: 'manual' })).status, 404);
  } finally { await h.close(); }
});

test('last-used times reach the database within the flush interval and on close', async () => {
  const h = await startDevHub({ deps: { touchMs: 40 } });
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const dev = await pairDevice(h.url, a);
    const db = h.hub.db;
    h.clock.advance(5000);
    assert.equal((await sendAgents(h.url, dev.token, { v: 1, seq: 0, agents: [] })).status, 200);
    const sent = h.clock.t;
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(db.raw.prepare('SELECT last_used_at FROM devices WHERE id=?').get(dev.deviceId).last_used_at, sent);
    assert.equal(db.getIsland(a.islandId).last_active_at, sent);
    // a second send a minute later waits for the 10-minute gap ... until close
    h.clock.advance(60_000);
    assert.equal((await sendAgents(h.url, dev.token, { v: 1, seq: 1, agents: [] })).status, 200);
    await getJson(h.url, '/api/config', a);
    const later = h.clock.t;
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(db.raw.prepare('SELECT last_used_at FROM devices WHERE id=?').get(dev.deviceId).last_used_at, sent);
    const file = h.config.dbPath;
    await h.hub.close();
    const raw = new DatabaseSync(file);
    assert.equal(raw.prepare('SELECT last_used_at FROM devices WHERE id=?').get(dev.deviceId).last_used_at, later);
    assert.equal(raw.prepare('SELECT last_active_at FROM islands WHERE id=?').get(a.islandId).last_active_at, later);
    assert.equal(raw.prepare("SELECT last_seen_at FROM users WHERE email='an@example.com'").get().last_seen_at, later);
    assert.equal(raw.prepare('SELECT MAX(last_seen_at) AS t FROM sessions').get().t, later);
    raw.close();
  } finally { await h.close(); }
});

test('the stream is not cut by requestTimeout', async () => {
  const h = await startDevHub({ deps: { requestTimeout: 300, headersTimeout: 200, connectionsCheckingInterval: 50 } });
  try {
    assert.equal(h.hub.server.requestTimeout, 300);
    const a = await devLogin(h.url, 'an@example.com');
    const dev = await pairDevice(h.url, a);
    const s = await openStream(h.url, a.cookie, { watch: a.islandId });
    await new Promise((r) => setTimeout(r, 900));
    assert.equal(h.hub.streams.count(), 1);
    await sendAgents(h.url, dev.token, { v: 1, seq: 0, agents: [{ key: K1, state: 'talking' }] });
    const f = await s.until((e) => e.event === 'island' && e.data.agents.length === 1);
    assert.equal(f.data.agents[0].state, 'talking');
    s.close();
  } finally { await h.close(); }
});

test('/api/config runs ensure: a user whose island was removed has a new one after a page load', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const first = a.islandId;
    assert.equal(h.hub.live.has(first), true);
    assert.equal(h.hub.ctx.members.removeIsland(first, { why: 'admin' }), true);
    assert.equal(h.hub.live.has(first), false);
    const cfg = await getJson(h.url, '/api/config', a);
    assert.match(cfg.me.islandId, /^[a-z2-7]{16}$/);
    assert.notEqual(cfg.me.islandId, first);
    assert.equal(cfg.me.waitlist, null);
    assert.equal(h.hub.live.has(cfg.me.islandId), true, 'the new island is live at once');
  } finally { await h.close(); }
});

test('pairing returns a view token and the account secret; both hashes are stored, not the values', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const dev = await pairDevice(h.url, a);
    assert.match(dev.token, /^trd_[A-Za-z0-9_-]{43}$/);
    assert.match(dev.viewToken, /^trv_[A-Za-z0-9_-]{43}$/);
    assert.match(dev.deviceId, /^[0-9a-f]{16}$/);
    assert.equal(dev.islandId, a.islandId);
    assert.equal(dev.islandName, h.hub.db.getIsland(a.islandId).name);
    assert.match(dev.accountSecret, /^[0-9a-f]{64}$/);
    const row = h.hub.db.raw.prepare('SELECT * FROM devices WHERE id=?').get(dev.deviceId);
    assert.equal(row.token_hash, sha(dev.token));
    assert.equal(row.view_token_hash, sha(dev.viewToken));
    // a second device of the same account gets the same account secret
    const dev2 = await pairDevice(h.url, a, 'Second');
    assert.equal(dev2.accountSecret, dev.accountSecret);
    assert.notEqual(dev2.token, dev.token);
    await h.hub.close();
    const bytes = fs.readFileSync(h.config.dbPath).toString('latin1') +
      (fs.existsSync(h.config.dbPath + '-wal') ? fs.readFileSync(h.config.dbPath + '-wal').toString('latin1') : '');
    for (const v of [dev.token, dev.viewToken, dev.accountSecret]) assert.ok(!bytes.includes(v), 'not stored in clear');
    assert.ok(bytes.includes(sha(dev.token)));
  } finally { await h.close(); }
});

// GĐ6b Task 9: the owner's page (/build) and its config.
test('/build signed out goes to login; with no island it goes to /', async () => {
  const h = await startDevHub({ env: { HUB_MAX_ISLANDS: '1' } });
  try {
    const out = await fetch(h.url + '/build', { redirect: 'manual' });
    assert.equal(out.status, 302);
    assert.equal(out.headers.get('location'), '/auth/login');
    assert.match(out.headers.get('cache-control') || '', /no-store/);
    assert.match(out.headers.getSetCookie().join(';'), /tr_next=%2Fbuild/, 'sign-in comes back to /build');
    const a = await devLogin(h.url, 'an@example.com', 'An');
    assert.match(a.islandId, /^[a-z2-7]{16}$/);
    const page = await fetch(h.url + '/build', { headers: { cookie: a.cookie }, redirect: 'manual' });
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /text\/html/);
    assert.match(page.headers.get('content-security-policy') || '', /require-trusted-types-for/);
    assert.match(await page.text(), /web\/main\.js/);
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    assert.equal(bo.islandId, null);
    const none = await fetch(h.url + '/build', { headers: { cookie: bo.cookie }, redirect: 'manual' });
    assert.equal(none.status, 302);
    assert.equal(none.headers.get('location'), '/');
  } finally { await h.close(); }
});

test('/api/config?page=build answers mode own only to a signed-in user with an island', async () => {
  const h = await startDevHub({ env: { HUB_MAX_ISLANDS: '1' } });
  try {
    const out = await fetch(h.url + '/api/config?page=build');
    assert.equal(out.status, 401);
    const a = await devLogin(h.url, 'an@example.com', 'An');
    const r = await fetch(h.url + '/api/config?page=build', { headers: { cookie: a.cookie } });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('cache-control') || '', /no-store/);
    assert.deepEqual(await r.json(), { mode: 'own', v: 1, csrf: a.csrf, me: { islandId: a.islandId, role: 'member' } });
    // the usual page still gets world mode
    assert.equal((await getJson(h.url, '/api/config', a)).mode, 'world');
    assert.equal((await getJson(h.url, '/api/config?page=other', a)).mode, 'world');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    const w = await getJson(h.url, '/api/config?page=build', bo);
    assert.equal(w.mode, 'world');
    assert.equal(w.me.islandId, null);
  } finally { await h.close(); }
});

test('I2: an uncaught exception logs only its name and exits non-zero (the supervisor restarts the hub)', async () => {
  const { spawn } = await import('node:child_process');
  const crypto = await import('node:crypto');
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-uncaught-'));
  // a preload that throws outside any request once the hub is up, with data in its message
  const pre = path.join(dir, 'throw-later.cjs');
  fs.writeFileSync(pre, "setTimeout(() => { throw new TypeError('secret-data alice@example.com') }, 1500)\n");
  const env = {
    PATH: process.env.PATH, HOME: dir, HUB_PUBLIC_URL: 'http://127.0.0.1:1', HUB_PORT: '0', HUB_DEV_LOGIN: '1',
    HUB_ALLOWED_DOMAINS: 'example.com', HUB_OWNER_EMAILS: 'boss@example.com',
    HUB_SECRET_KEY: crypto.randomBytes(32).toString('base64'), HUB_DB: path.join(dir, 'hub.sqlite'),
  };
  const server = new URL('../hub/server.js', import.meta.url).pathname;
  const child = spawn(process.execPath, ['-r', pre, server], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (c) => { out += c; });
  child.stderr.on('data', (c) => { out += c; });
  const code = await new Promise((resolve) => {
    const t = setTimeout(() => { child.kill(); resolve('still running'); }, 15_000);
    child.on('exit', (c) => { clearTimeout(t); resolve(c); });
  });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.match(out, /hub listening/, 'it was up first');
  assert.equal(code, 1, out);
  assert.match(out, /uncaught exception TypeError/);
  assert.ok(!/secret-data|alice@example\.com|at Timeout|throw-later/.test(out), out);
});
