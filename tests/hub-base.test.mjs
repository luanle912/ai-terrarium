import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const require = createRequire(import.meta.url);
const { loadConfig } = require('../hub/config.js');
const { openData } = require('../hub/data.js');
const { HttpError, clientIp, withoutClientIp, parseCookies, readBody, send } = require('../hub/http.js');
const { createLimiter } = require('../hub/limits.js');
const { createHub } = require('../hub/server.js');

const OK = {
  HUB_PUBLIC_URL: 'https://terrarium.example.com',
  HUB_ALLOWED_DOMAINS: 'example.com',
  HUB_OWNER_EMAILS: 'owner@example.com',
  GOOGLE_CLIENT_ID: 'id',
  GOOGLE_CLIENT_SECRET: 'secret',
  HUB_SECRET_KEY: Buffer.alloc(32, 7).toString('base64'),
};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hub-base-'));

test('refuses to start without allowed domains', () => {
  assert.throws(() => loadConfig({ ...OK, HUB_ALLOWED_DOMAINS: '' }), /HUB_ALLOWED_DOMAINS/);
  assert.throws(() => loadConfig({ ...OK, HUB_ALLOWED_DOMAINS: undefined }), /HUB_ALLOWED_DOMAINS/);
});

test('lists every missing variable at once', () => {
  assert.throws(() => loadConfig({}), (e) =>
    ['HUB_PUBLIC_URL', 'HUB_ALLOWED_DOMAINS', 'HUB_OWNER_EMAILS', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'HUB_SECRET_KEY']
      .every((k) => e.message.includes(k)));
});

test('HUB_SECRET_KEY is required and must be 32 bytes', () => {
  assert.throws(() => loadConfig({ ...OK, HUB_SECRET_KEY: undefined }), /HUB_SECRET_KEY/);
  assert.throws(() => loadConfig({ ...OK, HUB_SECRET_KEY: Buffer.alloc(16, 1).toString('base64') }), /HUB_SECRET_KEY/);
  assert.throws(() => loadConfig({ ...OK, HUB_SECRET_KEY: 'not base64 at all!' }), /HUB_SECRET_KEY/);
  // required in dev mode too
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, HUB_SECRET_KEY, ...dev } = OK;
  assert.throws(() => loadConfig({ ...dev, HUB_DEV_LOGIN: '1', HUB_PUBLIC_URL: 'http://localhost:4318' }), /HUB_SECRET_KEY/);
  const c = loadConfig(OK);
  assert.ok(Buffer.isBuffer(c.secretKey));
  assert.equal(c.secretKey.length, 32);
});

test('dev login only on localhost', () => {
  assert.throws(() => loadConfig({ ...OK, HUB_DEV_LOGIN: '1', HUB_PUBLIC_URL: 'https://x.com' }), /HUB_DEV_LOGIN/);
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, ...dev } = OK;
  const c = loadConfig({ ...dev, HUB_DEV_LOGIN: '1', HUB_PUBLIC_URL: 'http://localhost:4318' });
  assert.equal(c.devLogin, true);
  assert.equal(c.secure, false);
  assert.equal(c.origin, 'http://localhost:4318');
  assert.equal(loadConfig({ ...dev, HUB_DEV_LOGIN: '1', HUB_PUBLIC_URL: 'http://127.0.0.1:4318' }).devLogin, true);
  // Not dev: Google credentials stay required.
  assert.throws(() => loadConfig({ ...dev, HUB_PUBLIC_URL: 'http://localhost:4318' }), /GOOGLE_CLIENT_ID/);
});

test('allowed domains are lowercased and exact', () => {
  const c = loadConfig({ ...OK, HUB_ALLOWED_DOMAINS: ' Example.COM , b.com ', HUB_OWNER_EMAILS: ' Owner@Example.com ' });
  assert.deepEqual(c.allowedDomains, ['example.com', 'b.com']);
  assert.deepEqual(c.ownerEmails, ['owner@example.com']);
  assert.equal(c.port, 4318);
  assert.equal(c.host, '127.0.0.1');
  assert.equal(c.secure, true);
  assert.equal(c.trustProxy, false);
  assert.equal(c.devLogin, false);
});

test('db file is 0600 and parent dir is created', () => {
  const dir = tmp();
  const p = path.join(dir, 'nested', 'hub.sqlite');
  const db = openData(p);
  assert.equal(fs.statSync(p).mode & 0o777, 0o600);
  const fk = db.raw.prepare('PRAGMA foreign_keys').get();
  assert.equal(Object.values(fk)[0], 1);
  const tables = db.raw.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name);
  for (const t of ['users', 'islands', 'devices', 'device_codes', 'sessions', 'login_states', 'audit']) assert.ok(tables.includes(t), t);
  db.close();
});

test('HUB_MAX_ISLANDS and the other GĐ6 numbers have defaults and are checked', () => {
  const c = loadConfig(OK);
  assert.equal(c.maxIslands, 1000);
  assert.equal(c.streamsTotal, 5000);
  assert.equal(c.sessionDays, 30);
  assert.equal(c.deviceIdleDays, 60);
  assert.equal(c.islandIdleDays, 60);
  assert.equal(c.minConnector, null);
  assert.equal(c.workspaceCheck, true);
  assert.equal(loadConfig({ ...OK, HUB_ALLOWED_DOMAINS: '*' }).workspaceCheck, false);
  assert.equal(loadConfig({ ...OK, HUB_ALLOWED_DOMAINS: '*,example.com' }).workspaceCheck, true);
  assert.equal(loadConfig({ ...OK, HUB_MAX_ISLANDS: '25', HUB_MIN_CONNECTOR: '1.2.0' }).maxIslands, 25);
  assert.equal(loadConfig({ ...OK, HUB_MIN_CONNECTOR: '1.2.0' }).minConnector, '1.2.0');
  for (const v of ['0', '100001', '2.5', 'many', '1e3', '0x10', '+5', '-1', '5 0']) assert.throws(() => loadConfig({ ...OK, HUB_MAX_ISLANDS: v }), /HUB_MAX_ISLANDS/, v);
  assert.throws(() => loadConfig({ ...OK, HUB_MIN_CONNECTOR: 'v1' }), /HUB_MIN_CONNECTOR/);
  assert.throws(() => loadConfig({ ...OK, HUB_SESSION_DAYS: '0', HUB_STREAMS_TOTAL: 'x' }), (e) => /HUB_SESSION_DAYS/.test(e.message) && /HUB_STREAMS_TOTAL/.test(e.message));
});

test('limiter allows burst then refills', () => {
  const l = createLimiter({ rate: 1, burst: 2 });
  assert.equal(l.take('k', 0), true);
  assert.equal(l.take('k', 0), true);
  assert.equal(l.take('k', 0), false);
  assert.equal(l.take('other', 0), true);
  assert.equal(l.take('k', 1000), true);
  assert.equal(l.take('k', 1000), false);
});

test('clientIp ignores forwarded headers unless trusted', () => {
  const req = { headers: { 'x-forwarded-for': '9.9.9.9, 8.8.8.8' }, socket: { remoteAddress: '127.0.0.1' } };
  assert.equal(clientIp(req, false), '127.0.0.1');
  assert.equal(clientIp(req, true), '8.8.8.8');
  assert.equal(clientIp({ headers: {}, socket: { remoteAddress: '1.2.3.4' } }, true), '1.2.3.4');
});

test('HUB_TRUST_PROXY=cloudflare uses CF-Connecting-IP', () => {
  assert.equal(loadConfig({ ...OK, HUB_TRUST_PROXY: 'cloudflare' }).trustProxy, 'cloudflare');
  const req = { headers: { 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '9.9.9.9, 8.8.8.8' }, socket: { remoteAddress: '127.0.0.1' } };
  assert.equal(clientIp(req, 'cloudflare'), '203.0.113.7');
  assert.equal(clientIp({ ...req, headers: { 'cf-connecting-ip': '2001:db8::1' } }, 'cloudflare'), '2001:db8::1');
  assert.equal(clientIp(req, false), '127.0.0.1');
});

// Review N9: host-side checks and scrapes reach the container from the Docker bridge gateway, not loopback, so the
// three probe paths are never counted, whatever the peer.
test('L3/N9: withoutClientIp: no valid CF-Connecting-IP, except /healthz, /version and /metrics from any peer', () => {
  const req = (url, cf, peer = '172.18.0.1') =>
    ({ url, headers: cf === undefined ? {} : { 'cf-connecting-ip': cf }, socket: { remoteAddress: peer } });
  assert.equal(withoutClientIp(req('/api/config', '203.0.113.7')), false);
  assert.equal(withoutClientIp(req('/api/config', ' 2001:db8::1 ')), false);
  assert.equal(withoutClientIp(req('/api/config')), true);
  assert.equal(withoutClientIp(req('/api/config', 'not-an-ip')), true);
  assert.equal(withoutClientIp(req('/api/config', '1.2.3.4, 5.6.7.8')), true);
  for (const peer of ['127.0.0.1', '::1', '172.30.77.1', '172.18.0.1', '203.0.113.9', undefined]) {
    for (const p of ['/healthz', '/version?x=1', '/metrics', '/metrics?x']) {
      assert.equal(withoutClientIp(req(p, undefined, peer)), false, `${p} from ${peer}`);
    }
    assert.equal(withoutClientIp(req('/api/config', undefined, peer)), true, `${peer} on another path`);
    assert.equal(withoutClientIp(req('/', undefined, peer)), true, `${peer} on /`);
  }
  assert.equal(withoutClientIp(req('/healthz/x', undefined, '127.0.0.1')), true);
  assert.equal(withoutClientIp(req('/metricsx')), true);
  assert.equal(withoutClientIp({ url: '/healthz', headers: {} }), false, 'no socket');
});

test('a bad CF-Connecting-IP falls back to X-Forwarded-For', () => {
  const sock = { remoteAddress: '127.0.0.1' };
  assert.equal(clientIp({ headers: { 'cf-connecting-ip': 'not-an-ip', 'x-forwarded-for': '9.9.9.9, 8.8.8.8' }, socket: sock }, 'cloudflare'), '8.8.8.8');
  assert.equal(clientIp({ headers: { 'cf-connecting-ip': '1.2.3.4, 5.6.7.8', 'x-forwarded-for': '8.8.8.8' }, socket: sock }, 'cloudflare'), '8.8.8.8');
  assert.equal(clientIp({ headers: { 'cf-connecting-ip': '' }, socket: sock }, 'cloudflare'), '127.0.0.1');
});

test('HUB_TRUST_PROXY=1 ignores CF-Connecting-IP', () => {
  assert.equal(loadConfig({ ...OK, HUB_TRUST_PROXY: '1' }).trustProxy, 'xff');
  assert.equal(loadConfig({ ...OK, HUB_TRUST_PROXY: '' }).trustProxy, false);
  assert.equal(loadConfig({ ...OK, HUB_TRUST_PROXY: '0' }).trustProxy, false, "'0' reads as off, so an old env keeps starting");
  const req = { headers: { 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '8.8.8.8' }, socket: { remoteAddress: '127.0.0.1' } };
  assert.equal(clientIp(req, 'xff'), '8.8.8.8');
  assert.equal(clientIp({ ...req, headers: { 'cf-connecting-ip': '203.0.113.7' } }, 'xff'), '127.0.0.1');
});

test('HUB_TRUST_PROXY=yes is a config error', () => {
  assert.throws(() => loadConfig({ ...OK, HUB_TRUST_PROXY: 'yes' }), /HUB_TRUST_PROXY must be 1 or cloudflare/);
});

test('parseCookies', () => {
  assert.deepEqual(parseCookies('a=1; b=hello%20w; c'), { a: '1', b: 'hello w' });
  assert.deepEqual(parseCookies(undefined), {});
});

async function withHub(fn, extra = {}) {
  const dir = tmp();
  const logs = [];
  const config = loadConfig({ ...OK, HUB_DB: path.join(dir, 'h.sqlite'), HUB_PORT: '0' });
  const hub = createHub(config, { log: (l) => logs.push(l), ...extra });
  await new Promise((r) => hub.server.listen(0, '127.0.0.1', r));
  const port = hub.server.address().port;
  try { await fn({ hub, port, logs }); } finally { await hub.close(); }
}

const req = (port, opts, body) => new Promise((resolve, reject) => {
  const r = http.request({ host: '127.0.0.1', port, ...opts }, (res) => {
    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
  });
  r.on('error', reject);
  r.end(body);
});

test('unknown route is 404 with security headers, log has no query', async () => {
  await withHub(async ({ port, logs }) => {
    const r = await req(port, { path: '/nope?code=SECRET&state=S', headers: { cookie: 'tr_sess=SECRETCOOKIE' } });
    assert.equal(r.status, 404);
    assert.equal(r.headers['x-content-type-options'], 'nosniff');
    assert.equal(r.headers['referrer-policy'], 'same-origin');
    assert.equal(r.headers['content-security-policy'], "frame-ancestors 'none'");
    const line = logs.join('\n');
    assert.match(line, /GET \/nope 404/);
    assert.ok(!/SECRET/.test(line));
  });
});

test('L7: each request line carries a short salted hash of the client /64, never the IP, query or headers', async () => {
  const run = async (fn) => {
    const dir = tmp();
    const logs = [];
    const config = loadConfig({ ...OK, HUB_DB: path.join(dir, 'h.sqlite'), HUB_PORT: '0', HUB_TRUST_PROXY: 'cloudflare' });
    const hub = createHub(config, { log: (l) => logs.push(l) });
    await new Promise((r) => hub.server.listen(0, '127.0.0.1', r));
    try { return await fn(hub.server.address().port, logs); } finally { await hub.close(); }
  };
  const tag = (line) => (/^\S+ GET \/nope 404 \d+ms c=([0-9a-f]{12})$/.exec(line) || [])[1];
  const hit = async (port, logs, ip) => {
    const n = logs.length;
    await req(port, { path: '/nope?q=SECRET', headers: { 'cf-connecting-ip': ip, cookie: 'tr_sess=SECRETCOOKIE' } });
    for (let i = 0; i < 50 && logs.length === n; i++) await new Promise((r) => setTimeout(r, 5));
    const line = logs.slice(n).find((l) => / GET \/nope /.test(l));
    assert.ok(line, 'a request line');
    assert.ok(!/SECRET|2001|db8|203\.0\.113|\/64/.test(line), line);
    const t = tag(line);
    assert.ok(t, line);
    return t;
  };
  const crypto = await import('node:crypto');
  const first = await run(async (port, logs) => {
    const a = await hit(port, logs, '2001:db8:1:2::5');
    assert.equal(await hit(port, logs, '2001:db8:1:2:ffff::9'), a, 'one /64, one tag within a run');
    const b = await hit(port, logs, '203.0.113.7');
    assert.notEqual(b, a);
    assert.equal(await hit(port, logs, '203.0.113.7'), b);
    for (const plain of ['203.0.113.7', '2001:db8:1:2::/64']) {
      assert.ok(!crypto.createHash('sha256').update(plain).digest('hex').startsWith(b), 'salted, not a bare hash');
    }
    return b;
  });
  // a new process start has a new salt: the same IP gets another tag
  assert.notEqual(await run((port, logs) => hit(port, logs, '203.0.113.7')), first);
});

test('extra route modules plug in and errors map to status', async () => {
  const mod = (ctx) => [
    { method: 'GET', path: '/hello', handler: (rq, rs) => send(rs, 200, 'hi', { 'Content-Type': 'text/plain' }) },
    { method: 'GET', path: /^\/item\/(\d+)$/, handler: (rq, rs, rc) => send(rs, 200, rc.match[1]) },
    { method: 'POST', path: '/echo', handler: async (rq, rs) => { const b = await readBody(rq, 16); send(rs, 200, b); } },
    { method: 'GET', path: '/boom', handler: () => { throw new Error('secret detail'); } },
  ];
  await withHub(async ({ port }) => {
    assert.equal((await req(port, { path: '/hello' })).body, 'hi');
    assert.equal((await req(port, { path: '/item/42' })).body, '42');
    assert.equal((await req(port, { path: '/hello', method: 'POST' })).status, 404);
    const e = await req(port, { path: '/boom' });
    assert.equal(e.status, 500);
    assert.ok(!e.body.includes('secret detail'));
  }, { routeModules: [mod] });
});

test('dev login rejects tricky hosts', () => {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, ...dev } = OK;
  for (const u of ['http://localhost:4318@evil.com', 'http://localhost.evil.com', 'https://localhost', 'http://user:p@localhost'])
    assert.throws(() => loadConfig({ ...dev, HUB_DEV_LOGIN: '1', HUB_PUBLIC_URL: u }), /HUB_DEV_LOGIN/, u);
});

test('foreign errors are a bare 500 and never kill the hub', async () => {
  const mod = () => [
    { method: 'GET', path: '/up', handler: () => { throw Object.assign(new Error('secret upstream'), { status: 502 }); } },
    { method: 'GET', path: '/upa', handler: async () => { throw Object.assign(new Error('secret upstream'), { status: 502 }); } },
    { method: 'GET', path: '/bad', handler: async () => { throw new HttpError(1000, 'secret range'); } },
    { method: 'GET', path: '/ok', handler: (rq, rs) => send(rs, 200, 'ok') },
  ];
  await withHub(async ({ port, logs }) => {
    for (const p of ['/up', '/upa', '/bad']) {
      const r = await req(port, { path: p });
      assert.equal(r.status, 500, p);
      assert.ok(!r.body.includes('secret'), p);
    }
    assert.equal((await req(port, { path: '/ok' })).body, 'ok');
    assert.ok(!logs.join('\n').includes('secret'));
  }, { routeModules: [mod] });
});

test('body over the limit is 413 without reading it all', async () => {
  const mod = () => [{ method: 'POST', path: '/echo', handler: async (rq, rs) => { send(rs, 200, await readBody(rq, 16)); } }];
  await withHub(async ({ port }) => {
    assert.equal((await req(port, { path: '/echo', method: 'POST' }, 'x'.repeat(10))).body, 'xxxxxxxxxx');
    // Declared length over the limit: rejected before reading.
    const r = await req(port, { path: '/echo', method: 'POST' }, 'x'.repeat(100000));
    assert.equal(r.status, 413);
    // Chunked (no content-length) body: rejected as soon as the limit is crossed.
    const r2 = await new Promise((resolve, reject) => {
      const rq = http.request({ host: '127.0.0.1', port, path: '/echo', method: 'POST' }, (res) => {
        res.resume(); res.on('end', () => resolve(res.statusCode));
      });
      rq.on('error', () => resolve(413)); // connection closed after 413 is acceptable
      rq.write('x'.repeat(64));
      setTimeout(() => rq.destroyed || rq.end(), 50);
    });
    assert.equal(r2, 413);
  }, { routeModules: [mod] });
});

test('createHub exposes db, live and streams and closes cleanly', async () => {
  await withHub(async ({ hub }) => {
    assert.equal(typeof hub.db.createUser, 'function');
    assert.equal(typeof hub.live.publish, 'function');
    assert.equal(typeof hub.streams.open, 'function');
    for (const k of ['members', 'live', 'streams', 'tokens', 'touch']) assert.ok(hub.ctx[k], k);
    assert.equal(hub.server.keepAliveTimeout, 120_000);
    assert.equal(hub.server.headersTimeout, 20_000);
    assert.equal(hub.server.requestTimeout, 30_000);
  });
});

test('plain http public URL is only allowed for loopback hosts', () => {
  assert.throws(() => loadConfig({ ...OK, HUB_PUBLIC_URL: 'http://terrarium.lan:4318' }), /HUB_PUBLIC_URL/);
  assert.equal(loadConfig({ ...OK, HUB_PUBLIC_URL: 'http://localhost:4318' }).origin, 'http://localhost:4318');
  assert.equal(loadConfig({ ...OK, HUB_PUBLIC_URL: 'http://127.0.0.1:4318' }).secure, false);
  assert.equal(loadConfig({ ...OK, HUB_PUBLIC_URL: 'http://[::1]:4318' }).secure, false);
  assert.equal(loadConfig({ ...OK, HUB_PUBLIC_URL: 'https://x.example' }).secure, true);
  // reported together with the other errors
  assert.throws(() => loadConfig({ HUB_PUBLIC_URL: 'http://terrarium.lan' }), (e) => /HUB_PUBLIC_URL/.test(e.message) && /HUB_ALLOWED_DOMAINS/.test(e.message));
});

test('dev login refuses a non-loopback HUB_HOST', () => {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, ...dev } = OK;
  const base = { ...dev, HUB_DEV_LOGIN: '1', HUB_PUBLIC_URL: 'http://localhost:4318' };
  for (const h of ['0.0.0.0', '192.168.1.5', '::'])
    assert.throws(() => loadConfig({ ...base, HUB_HOST: h }), /HUB_HOST/, h);
  for (const h of ['127.0.0.1', '::1', 'localhost', undefined])
    assert.equal(loadConfig({ ...base, HUB_HOST: h }).devLogin, true, String(h));
  // non-dev hubs may bind anywhere
  assert.equal(loadConfig({ ...OK, HUB_HOST: '0.0.0.0' }).host, '0.0.0.0');
});

test('HUB_METRICS_TOKEN shorter than 32 characters is a config error', () => {
  assert.throws(() => loadConfig({ ...OK, HUB_METRICS_TOKEN: 'short' }), /HUB_METRICS_TOKEN/);
  assert.equal(loadConfig({ ...OK }).metricsToken, null);
  assert.equal(loadConfig({ ...OK, HUB_METRICS_TOKEN: '' }).metricsToken, null);
  assert.equal(loadConfig({ ...OK, HUB_METRICS_TOKEN: 'x'.repeat(32) }).metricsToken, 'x'.repeat(32));
});
