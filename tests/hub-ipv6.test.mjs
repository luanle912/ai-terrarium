// Per-IP limits key an IPv6 client by its /64 (security review H1): one subscriber usually holds a whole /64, so a
// per-address key would hand it 2^64 fresh buckets. An IPv4-mapped IPv6 address counts as its IPv4. The audit log and
// the device confirmation page keep the full address.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startDevHub, devLogin, postJson, postDeviceForm, sendAgents } from './hub-helpers.mjs';

const require = createRequire(import.meta.url);
const { limitKey, limitKey48 } = require('../hub/http.js');
const { createStreams } = require('../hub/streams.js');
const { createLive } = require('../hub/live.js');

const CF = { HUB_TRUST_PROXY: 'cloudflare' };
const v6 = (n, net = '2001:db8:1:2') => ({ 'cf-connecting-ip': `${net}:${n.toString(16)}:0:0:${(n * 7).toString(16)}` });

test('limitKey: IPv6 -> its /64 (canonical), IPv4-mapped -> the IPv4, IPv4 and anything else unchanged', () => {
  const cases = {
    '2001:db8:1:2:aaaa:bbbb:cccc:dddd': '2001:db8:1:2::/64',
    '2001:0DB8:0001:0002::1': '2001:db8:1:2::/64',
    '2001:db8::1': '2001:db8::/64',
    '2001:db8:0:0:1::': '2001:db8::/64',
    '2001:db8:1::5': '2001:db8:1::/64',
    '1:0:0:1:2:3:4:5': '1:0:0:1::/64',
    '::1': '::/64',
    '::': '::/64',
    'fe80::1%lo0': 'fe80::/64',
    '::ffff:1.2.3.4': '1.2.3.4',
    '::FFFF:0102:0304': '1.2.3.4',
    '::ffff:127.0.0.1': '127.0.0.1',
    '64:ff9b::1.2.3.4': '64:ff9b::/64',
    '1.2.3.4': '1.2.3.4',
    unknown: 'unknown',
    '': '',
  };
  for (const [ip, key] of Object.entries(cases)) assert.equal(limitKey(ip), key, ip);
  assert.equal(limitKey(undefined), '');
});

test('limitKey48: IPv6 -> its /48 (canonical); IPv4, IPv4-mapped and anything else as limitKey', () => {
  const cases = {
    '2001:db8:1:2:aaaa:bbbb:cccc:dddd': '2001:db8:1::/48',
    '2001:0DB8:0001:ffff::1': '2001:db8:1::/48',
    '2001:db8::1': '2001:db8::/48',
    '1:0:0:1:2:3:4:5': '1::/48',
    '::1': '::/48',
    'fe80::1%lo0': 'fe80::/48',
    '64:ff9b::1.2.3.4': '64:ff9b::/48',
    '::ffff:1.2.3.4': '1.2.3.4',
    '1.2.3.4': '1.2.3.4',
    unknown: 'unknown',
    '': '',
  };
  for (const [ip, key] of Object.entries(cases)) assert.equal(limitKey48(ip), key, ip);
  assert.equal(limitKey48(undefined), '');
});

// Review N4: a /48 holds 65,536 /64s, and many /48s together can still flood the two unauthenticated routes that
// write a row on every call. A /48 has its own bucket (10x a /64's) and all clients share a hub-wide one.
test('GET /auth/login and POST /api/v1/device/start: one bucket per /48 and one for the whole hub', async () => {
  const h = await startDevHub({ env: CF, deps: { limits: {
    login48: { rate: 0.001, burst: 3 }, deviceStart48: { rate: 0.001, burst: 3 },
  } } });
  const login = (ip) => fetch(h.url + '/auth/login', { headers: ip, redirect: 'manual' });
  const start = (ip) => postJson(h.url, '/api/v1/device/start', { os: 'linux', connector: '1.0.0' }, ip);
  const rows = (t) => h.hub.db.raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
  try {
    // four /64s of one /48
    const v = (n) => v6(1, `2001:db8:1:${n}`);
    const a = [];
    for (let n = 1; n <= 4; n++) a.push((await login(v(n))).status);
    assert.deepEqual(a, [302, 302, 302, 429]);
    assert.equal((await login(v6(1, '2001:db8:2:1'))).status, 302, 'another /48');
    assert.equal(rows('login_states'), 4, 'a refused call writes no row');
    const b = [];
    for (let n = 1; n <= 4; n++) b.push((await start(v(n))).status);
    assert.deepEqual(b, [200, 200, 200, 429]);
    assert.equal((await start(v6(1, '2001:db8:2:1'))).status, 200, 'another /48');
  } finally { await h.close(); }

  const g = await startDevHub({ env: CF, deps: { limits: {
    loginHub: { rate: 0.001, burst: 3 }, deviceStartHub: { rate: 0.001, burst: 3 },
  } } });
  try {
    const login2 = (ip) => fetch(g.url + '/auth/login', { headers: ip, redirect: 'manual' });
    const start2 = (ip) => postJson(g.url, '/api/v1/device/start', { os: 'linux', connector: '1.0.0' }, ip);
    const rows2 = (t) => g.hub.db.raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
    // every client in its own /48
    const w = (n) => v6(1, `2001:db8:${n}:1`);
    const a = [];
    for (let n = 1; n <= 4; n++) a.push((await login2(w(n))).status);
    assert.deepEqual(a, [302, 302, 302, 429]);
    assert.equal((await login2({ 'cf-connecting-ip': '198.51.100.9' })).status, 429, 'IPv4 too');
    assert.equal(rows2('login_states'), 3, 'a refused call writes no row');
    const b = [];
    for (let n = 1; n <= 4; n++) b.push(await start2(w(n)));
    assert.deepEqual(b.map((r) => r.status), [200, 200, 200, 429]);
    assert.deepEqual(await b[3].json(), { error: { code: 'rate_limited', message: 'too many requests' } });
    assert.equal(rows2('device_codes'), 3);
    // the bucket refills
    g.clock.advance(1000_000);
    assert.equal((await login2(w(9))).status, 302);
    assert.equal((await start2(w(9))).status, 200);
  } finally { await g.close(); }
});

test('streams: the per-IP stream cap counts a /64 as one IP', () => {
  const live = createLive({ now: () => 0 });
  const streams = createStreams({ live, now: () => 0, random: () => 0.5, setInterval: () => 0, clearInterval: () => {},
    check: () => true, limits: { perIp: 2 } });
  const res = () => ({ write: () => true, end() {}, on() {}, writableLength: 0 });
  const who = (n, ip) => ({ userId: 'u' + n, tokenHash: 't' + n, ip, islandId: null, role: 'user', waitlist: false });
  assert.equal(streams.open(res(), who(1, '2001:db8:1:2::1'), null).ok, true);
  assert.equal(streams.open(res(), who(2, '2001:db8:1:2:ffff::9'), null).ok, true);
  assert.deepEqual(streams.open(res(), who(3, '2001:db8:1:2::abcd'), null), { ok: false, reason: 'ip_cap' });
  assert.equal(streams.open(res(), who(4, '2001:db8:1:3::1'), null).ok, true, 'another /64');
  assert.equal(streams.open(res(), who(5, '9.9.9.9'), null).ok, true);
  assert.equal(streams.open(res(), who(6, '::ffff:9.9.9.9'), null).ok, true);
  assert.deepEqual(streams.open(res(), who(7, '9.9.9.9'), null), { ok: false, reason: 'ip_cap' }, 'mapped = IPv4');
});

test('the general limit, the login limit and device/start count a /64 as one IP', async () => {
  const h = await startDevHub({ env: CF, deps: { limits: {
    general: { rate: 0.001, burst: 3 }, login: { rate: 0.001, burst: 3 }, deviceStart: { rate: 0.001, burst: 3 },
  } } });
  try {
    const general = [];
    for (let n = 1; n <= 4; n++) general.push((await fetch(h.url + '/api/config', { headers: v6(n) })).status);
    assert.deepEqual(general, [401, 401, 401, 429], 'four addresses of one /64 share the bucket');
    assert.equal((await fetch(h.url + '/api/config', { headers: v6(1, '2001:db8:1:3') })).status, 401, 'another /64');

    const login = [];
    for (let n = 1; n <= 4; n++) login.push((await fetch(h.url + '/auth/login', { headers: v6(n), redirect: 'manual' })).status);
    assert.deepEqual(login, [302, 302, 302, 429]);

    const start = [];
    for (let n = 1; n <= 4; n++) {
      start.push((await postJson(h.url, '/api/v1/device/start', { os: 'linux', connector: '1.0.0' }, v6(n))).status);
    }
    assert.deepEqual(start, [200, 200, 200, 429]);
    assert.equal((await postJson(h.url, '/api/v1/device/start', { os: 'linux' }, v6(1, '2001:db8:1:3'))).status, 200);
  } finally { await h.close(); }
});

test('ingest and layout writes take their IP bucket by /64', async () => {
  const h = await startDevHub({ env: CF, deps: { limits: {
    ingestIp: { rate: 0.001, burst: 2 }, layoutIp: { rate: 0.001, burst: 1 },
  } } });
  try {
    const codes = [];
    for (let n = 1; n <= 3; n++) codes.push((await sendAgents(h.url, 'trd_invented' + n, { v: 1, seq: 0, agents: [] }, v6(n))).status);
    assert.deepEqual(codes, [401, 401, 429]);
    assert.equal((await sendAgents(h.url, 'trd_x', { v: 1, seq: 0, agents: [] }, v6(1, '2001:db8:9:9'))).status, 401);

    const an = await devLogin(h.url, 'an@example.com');
    const put = (ip) => fetch(h.url + '/api/v1/me/layout', { method: 'PUT', body: '{}', headers: {
      cookie: an.cookie, origin: h.url, 'x-csrf-token': an.csrf, 'content-type': 'application/json', ...ip } });
    assert.notEqual((await put(v6(1))).status, 429);
    assert.equal((await put(v6(2))).status, 429, 'same /64');
    assert.notEqual((await put(v6(1, '2001:db8:1:3'))).status, 429, 'another /64');
  } finally { await h.close(); }
});

test('the sign-up cap counts a /64 and stores the key; audit and the confirmation page keep the full address', async () => {
  const h = await startDevHub({ env: CF });
  try {
    const signIn = (email, ip) => fetch(`${h.url}/auth/dev?email=${email}`, { redirect: 'manual', headers: ip });
    for (let n = 1; n <= 5; n++) assert.equal((await signIn(`u${n}@example.com`, v6(n))).status, 302, 'account ' + n);
    const sixth = await signIn('u6@example.com', v6(6));
    assert.equal(sixth.status, 429, 'a sixth address of the same /64');
    assert.equal((await signIn('u6@example.com', v6(6, '2001:db8:1:3'))).status, 302, 'another /64');
    const row = h.hub.db.raw.prepare('SELECT signup_ip FROM users WHERE email=?').get('u1@example.com');
    assert.equal(row.signup_ip, '2001:db8:1:2::/64');
    // IPv4 keeps its address; a mapped one is stored as the IPv4
    await signIn('v4@example.com', { 'cf-connecting-ip': '::ffff:203.0.113.5' });
    assert.equal(h.hub.db.raw.prepare('SELECT signup_ip FROM users WHERE email=?').get('v4@example.com').signup_ip,
      '203.0.113.5');

    // forensics: the device request's address on the confirmation page and in the audit log is the full one
    const login = await devLogin(h.url, 'ann@example.com');
    const full = '2001:db8:1:7:aaaa:bbbb:cccc:dddd';
    const s = await (await postJson(h.url, '/api/v1/device/start', { os: 'linux', connector: '1.0.0' },
      { 'cf-connecting-ip': full })).json();
    const page = await (await postDeviceForm(h.url, login, { user_code: s.user_code, action: 'lookup' })).text();
    assert.ok(page.includes(full), 'the confirmation page shows the full address');
    assert.equal((await postDeviceForm(h.url, login, { user_code: s.user_code, action: 'approve' },
      { 'cf-connecting-ip': full })).status, 200);
    const audit = h.hub.db.raw.prepare("SELECT ip FROM audit WHERE action='device_approved'").get();
    assert.equal(audit.ip, full);
  } finally { await h.close(); }
});
