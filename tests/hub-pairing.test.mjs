import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import {
  startDevHub, devLogin, pairDevice, postJson, postDeviceForm, sendAgents, openStream, flashOf,
} from './hub-helpers.mjs';

const require = createRequire(import.meta.url);
const { newUserCode, normalizeUserCode, defaultDeviceName, MAX_DEVICES } = require('../hub/pairing.js');
const { sha256hex } = require('../hub/auth.js');
const { escapeHtml } = require('../hub/pages.js');
const { t: tr } = require('../hub/strings.js');

const start = async (h, body = { name: 'Laptop', os: 'macos', connector: '1.2.3' }, headers) =>
  (await postJson(h.url, '/api/v1/device/start', body, headers)).json();
const poll = (h, dc, headers) => postJson(h.url, '/api/v1/device/token', { device_code: dc }, headers);
const getText = async (url, p, login) => (await fetch(url + p, { headers: login ? { cookie: login.cookie } : {} })).text();
const bearer = (t) => ({ authorization: 'Bearer ' + t });
const audits = (h, action) => h.hub.db.listAudit({ limit: 500 }).filter((a) => a.action === action);
const KEY = 'aaaaaaaaaaaaaaaa';
const packet = (seq, key = KEY) => ({
  v: 1, seq, vendors: ['claude'], agents: [{ key, parent: null, state: 'thinking', toolKind: null, waitReason: null, room: null }],
});
const frame = (h, id) => JSON.parse(h.hub.live.frame(id));
const devPost = (h, p, token, body) => postJson(h.url, '/api/v1/device/' + p, body ?? {}, token ? bearer(token) : {});
// A /device form without following its redirect (post-redirect-get) -> {status, location, flash}.
async function devForm(h, login, fields) {
  const m = await fetch(h.url + '/device/' + fields.action, {
    method: 'POST', redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: login.cookie, origin: h.url },
    body: new URLSearchParams({ csrf: login.csrf, user_code: fields.user_code }),
  });
  return { status: m.status, location: m.headers.get('location'), flash: flashOf(m), res: m };
}

test('user codes use the consonant alphabet', () => {
  for (let i = 0; i < 1000; i++) assert.match(newUserCode(), /^[BCDFGHJKLMNPQRSTVWXZ]{4}-[BCDFGHJKLMNPQRSTVWXZ]{4}$/);
});
test('normalizeUserCode', () => {
  assert.equal(normalizeUserCode('khmt bqxp'), 'KHMT-BQXP');
  assert.equal(normalizeUserCode('KHMT-BQXP'), 'KHMT-BQXP');
  assert.equal(normalizeUserCode('khmtbqxp'), 'KHMT-BQXP');
});
test('escapeHtml escapes the dangerous five', () => {
  assert.equal(escapeHtml(`<a href="x">'&</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&lt;/a&gt;');
});
test('defaultDeviceName is "<Os> <n>"', () => {
  assert.equal(defaultDeviceName('macos', 1), 'Mac 1');
  assert.equal(defaultDeviceName('windows', 2), 'Windows 2');
  assert.equal(defaultDeviceName('linux', 1), 'Linux 1');
  assert.equal(defaultDeviceName('other', 3), 'Other 3');
  assert.equal(defaultDeviceName('beos', 1), 'Other 1');
  assert.equal(MAX_DEVICES, 5);
});

test('full pairing', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const s = await start(h);
    assert.equal(s.expires_in, 600); assert.equal(s.interval, 5);
    assert.equal(s.verification_uri, h.config.origin + '/device');
    assert.equal((await poll(h, s.device_code)).status, 428);
    h.clock.advance(5000);
    const ap = await postDeviceForm(h.url, login, { user_code: s.user_code.toLowerCase(), action: 'approve' });
    assert.equal(ap.status, 200);
    h.clock.advance(5000);
    const r = await poll(h, s.device_code);
    assert.equal(r.status, 200);
    const b = await r.json();
    assert.match(b.token, /^trd_[A-Za-z0-9_-]{43}$/);
    assert.match(b.viewToken, /^trv_[A-Za-z0-9_-]{43}$/);
    const dev = h.hub.db.getDeviceByTokenHash(sha256hex(b.token));
    assert.equal(dev.id, b.deviceId);
    assert.equal(dev.os, 'macos');
    assert.equal(dev.connector_ver, '1.2.3');
    assert.equal(h.hub.db.getDeviceByViewTokenHash(sha256hex(b.viewToken)).id, b.deviceId);
    const user = h.hub.db.getUserBySub('dev:ann@example.com');
    const isl = h.hub.db.getIslandByUser(user.id);
    assert.equal(isl.id, b.islandId);
    assert.equal(isl.id, login.islandId, 'the island made at sign-in');
    assert.equal(b.islandName, isl.name);
    assert.equal(dev.island_id, isl.id);
    const p2 = await pairDevice(h.url, login, 'Desktop');
    assert.equal(p2.islandId, b.islandId);
    assert.notEqual(p2.deviceId, b.deviceId);
  } finally { await h.close(); }
});

test('the old unversioned pairing paths are gone', async () => {
  const h = await startDevHub();
  try {
    assert.equal((await postJson(h.url, '/api/device/start', { os: 'macos' })).status, 404);
    assert.equal((await postJson(h.url, '/api/device/token', { device_code: 'x' })).status, 404);
    assert.equal((await postJson(h.url, '/api/device/revoke-self', {})).status, 404);
  } finally { await h.close(); }
});

test('GET /device?code=ABCD-EFGH does not fill the code in', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'ann@example.com', 'Ann');
    const html = await getText(h.url, '/device?code=ABCD-EFGH', a);
    assert.ok(!html.includes('ABCD-EFGH'));
    assert.ok(!/name="user_code"[^>]*value=/.test(html));
    // a real pending code in the query is ignored too: no confirm page, nothing approved
    const s = await start(h);
    const t = await getText(h.url, '/device?code=' + s.user_code, a);
    assert.ok(!t.includes(s.user_code));
    assert.ok(!t.includes('value="approve"'));
    assert.equal(h.hub.db.getDeviceCodeByHash(sha256hex(s.device_code)).approved_user_id, null);
    // signed out: off to sign in, no code remembered in a cookie
    const anon = await fetch(h.url + '/device?code=' + s.user_code, { redirect: 'manual' });
    assert.equal(anon.status, 302);
    assert.equal(anon.headers.get('location'), '/auth/login');
    assert.equal(anon.headers.getSetCookie().some((c) => /tr_pair=/.test(c)), false);
  } finally { await h.close(); }
});

test('the approval page shows the name, OS, origin and age of the request', async () => {
  const h = await startDevHub({ env: { HUB_TRUST_PROXY: 'cloudflare' } });
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const s = await start(h, { name: '<script>alert(1)</script>', os: 'windows', connector: '1.4.0' },
      { 'cf-connecting-ip': '203.0.113.7', 'cf-ipcountry': 'VN' });
    h.clock.advance(3 * 60_000 + 5000);
    const r = await postDeviceForm(h.url, login, { user_code: s.user_code, action: 'lookup' });
    const t = await r.text();
    assert.equal(r.status, 200);
    // a name the rename would refuse never reaches the page (review L1): the default it will get instead
    assert.ok(!t.includes('script&gt;') && !t.includes('<script>'));
    assert.ok(t.includes('Windows 1'));
    assert.ok(t.includes('1.4.0'));
    assert.ok(t.includes('VN'));
    assert.ok(t.includes('3 minutes ago'), 'age of the request');
    assert.ok(t.includes(escapeHtml(tr('en', 'device.warn'))));
    assert.ok(t.includes('action="/device/approve"') && t.includes('action="/device/deny"'));
    assert.match(r.headers.get('content-security-policy'), /default-src 'none'/);
    // without a country the IP is shown
    const s2 = await start(h, { os: 'linux', connector: '1.4.0' }, { 'cf-connecting-ip': '203.0.113.9' });
    const t2 = await (await postDeviceForm(h.url, login, { user_code: s2.user_code, action: 'lookup' })).text();
    assert.ok(t2.includes('203.0.113.9'));
    assert.ok(t2.includes('Linux 1'), 'an empty name shows the default it will get');
    assert.ok(t2.includes('Asked just now'), 'not "0 minutes ago"');
  } finally { await h.close(); }
});

test('the token response carries the island name and the account secret, once only', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const s = await start(h);
    await postDeviceForm(h.url, login, { user_code: s.user_code, action: 'approve' });
    const r = await poll(h, s.device_code);
    assert.equal(r.status, 200);
    const b = await r.json();
    assert.deepEqual(Object.keys(b).sort(), ['accountSecret', 'deviceId', 'islandId', 'islandName', 'token', 'viewToken']);
    assert.match(b.accountSecret, /^[0-9a-f]{64}$/);
    assert.equal(b.islandName, h.hub.db.getIsland(b.islandId).name);
    h.clock.advance(5000);
    const again = await poll(h, s.device_code);
    assert.equal(again.status, 410);
    assert.equal((await again.json()).error, 'expired_token');
    assert.equal(h.hub.db.listDevices(b.islandId).length, 1);
  } finally { await h.close(); }
});

test('the device token cannot open a stream, read /api/v1/me or save anything', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const d = await pairDevice(h.url, login);
    const st = await openStream(h.url, null, { headers: bearer(d.token) });
    assert.equal(st.status, 401);
    const both = await openStream(h.url, login.cookie, { headers: bearer(d.token) });
    assert.equal(both.status, 401, 'a bearer token on a browser route is refused even with a cookie');
    assert.equal((await fetch(h.url + '/api/v1/me', { headers: bearer(d.token) })).status, 401);
    assert.equal((await fetch(h.url + '/device', { headers: bearer(d.token), redirect: 'manual' })).status, 401);
    const s = await start(h);
    const f = await fetch(h.url + '/device/approve', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', origin: h.url, cookie: login.cookie, ...bearer(d.token) },
      body: new URLSearchParams({ csrf: login.csrf, user_code: s.user_code }),
    });
    assert.equal(f.status, 401);
    assert.equal(h.hub.db.getDeviceCodeByHash(sha256hex(s.device_code)).approved_user_id, null);
    const save = await fetch(h.url + '/api/v1/me/island', { method: 'PATCH', body: JSON.stringify({ name: 'Taken Over' }),
      headers: { 'content-type': 'application/json', ...bearer(d.token), origin: h.url, 'x-csrf-token': login.csrf } });
    assert.equal(save.status, 401);
    assert.notEqual(h.hub.db.getIsland(d.islandId).name, 'Taken Over');
  } finally { await h.close(); }
});

test('the view token reads only /api/v1/view/*', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const d = await pairDevice(h.url, login);
    assert.equal((await sendAgents(h.url, d.viewToken, packet(0))).status, 401);
    assert.equal((await fetch(h.url + '/api/v1/device/me', { headers: bearer(d.viewToken) })).status, 401);
    assert.equal((await devPost(h, 'private', d.viewToken, { on: true })).status, 401);
    assert.equal((await devPost(h, 'revoke', d.viewToken)).status, 401);
    assert.equal((await openStream(h.url, null, { headers: bearer(d.viewToken) })).status, 401);
    assert.equal((await fetch(h.url + '/api/v1/me', { headers: bearer(d.viewToken) })).status, 401);
    assert.equal(h.hub.db.getIsland(d.islandId).private_at, null);
    assert.equal(h.hub.db.listDevices(d.islandId).length, 1);
  } finally { await h.close(); }
});

test('a 6th device is refused; after revoking one it is accepted', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const ds = [];
    for (let i = 0; i < 5; i++) ds.push(await pairDevice(h.url, login, 'M' + i));
    const s = await start(h);
    for (const action of ['lookup', 'approve']) {
      const r = await devForm(h, login, { user_code: s.user_code, action });
      assert.equal(r.status, 302, action);
      assert.equal(r.location, '/device', action);
      assert.deepEqual(r.flash, { k: 'limit' }, action);
      const flash = r.res.headers.getSetCookie()[0].split(';')[0];
      const t = await (await fetch(h.url + '/device', { headers: { cookie: `${login.cookie}; ${flash}` } })).text();
      assert.ok(t.includes(tr('en', 'device.limitTitle')), action);
      assert.ok(t.includes('href="/me"'), action);
    }
    assert.equal(h.hub.db.getDeviceCodeByHash(sha256hex(s.device_code)).approved_user_id, null);
    // an approval still waiting for its machine takes a place (review M-1): with 4 machines and `late` approved but
    // not connected, the next approval gets the limit, and `late` still connects
    assert.equal((await devPost(h, 'revoke', ds[0].token)).status, 204);
    const late = await start(h);
    assert.equal((await postDeviceForm(h.url, login, { user_code: late.user_code, action: 'approve' })).status, 200);
    const next = await start(h);
    const nr = await devForm(h, login, { user_code: next.user_code, action: 'approve' });
    assert.equal(nr.location, '/device');
    assert.deepEqual(nr.flash, { k: 'limit' });
    const lr = await poll(h, late.device_code);
    assert.equal(lr.status, 200);
    assert.equal(h.hub.db.countDevices(login.islandId), 5);
    // the first refused code works now that one is revoked
    assert.equal((await devPost(h, 'revoke', ds[1].token)).status, 204);
    assert.equal((await postDeviceForm(h.url, login, { user_code: s.user_code, action: 'approve' })).status, 200);
    h.clock.advance(5000);
    assert.equal((await poll(h, s.device_code)).status, 200);
    assert.equal(h.hub.db.countDevices(login.islandId), 5);
  } finally { await h.close(); }
});

test('5 wrong codes lock code entry for that account for an hour', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const other = await devLogin(h.url, 'ann@example.com', 'Ann'); // a second session of the same account
    const bob = await devLogin(h.url, 'bob@example.com', 'Bob');
    for (let i = 0; i < 5; i++) {
      h.clock.advance(5 * 60_000); // spread over 20 minutes: still inside the hour
      const r = await devForm(h, login, { user_code: 'BBBB-CCCC', action: 'lookup' });
      assert.equal(r.status, 302);
      assert.equal(r.flash.error, i < 4 ? 'wrongCode' : 'locked');
    }
    const s = await start(h);
    for (const action of ['lookup', 'approve', 'deny']) {
      assert.deepEqual((await devForm(h, other, { user_code: s.user_code, action })).flash,
        { k: 'error', error: 'locked' }, action);
    }
    const page = await fetch(h.url + '/device', { headers: { cookie: login.cookie } });
    assert.ok((await page.text()).includes(tr('en', 'device.error.locked')), 'the form says why');
    assert.equal((await postDeviceForm(h.url, bob, { user_code: s.user_code, action: 'lookup' })).status, 200, 'not bob');
    h.clock.advance(59 * 60_000);
    const s2 = await start(h);
    assert.equal((await devForm(h, login, { user_code: s2.user_code, action: 'approve' })).flash.error, 'locked');
    h.clock.advance(61_000);
    assert.equal((await postDeviceForm(h.url, login, { user_code: s2.user_code, action: 'approve' })).status, 200);
  } finally { await h.close(); }
});

test('wrong codes older than an hour do not count', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    for (let i = 0; i < 4; i++) await postDeviceForm(h.url, login, { user_code: 'BBBB-CCCC', action: 'lookup' });
    h.clock.advance(61 * 60_000);
    await postDeviceForm(h.url, login, { user_code: 'BBBB-CCCC', action: 'lookup' });
    const s = await start(h);
    assert.equal((await postDeviceForm(h.url, login, { user_code: s.user_code, action: 'lookup' })).status, 200);
  } finally { await h.close(); }
});

test('a waitlisted user cannot approve a device', async () => {
  const h = await startDevHub({ env: { HUB_MAX_ISLANDS: '1' } });
  try {
    await devLogin(h.url, 'cat@example.com', 'Cat'); // takes the only island
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    assert.equal(login.islandId, null);
    const s = await start(h);
    for (const action of ['lookup', 'approve']) {
      const r = await devForm(h, login, { user_code: s.user_code, action });
      assert.equal(r.status, 302, action);
      assert.equal(r.location, '/device', action);
      assert.deepEqual(r.flash, { k: 'error', error: 'waitlist' }, action);
    }
    assert.ok(!h.hub.db.getDeviceCodeByUserCode(s.user_code).denied, 'not burnt');
    assert.equal(h.hub.db.getDeviceCodeByUserCode(s.user_code).approved_user_id, null);
    h.clock.advance(5000);
    assert.equal((await poll(h, s.device_code)).status, 428);
    // refusals are not wrong codes: no lock
    for (let i = 0; i < 5; i++) await postDeviceForm(h.url, login, { user_code: s.user_code, action: 'approve' });
    const ann = h.hub.db.getUserBySub('dev:ann@example.com');
    h.hub.db.grantOldest(1, h.clock.t);
    assert.equal((await postDeviceForm(h.url, login, { user_code: s.user_code, action: 'approve' })).status, 200);
    h.clock.advance(5000);
    const t = await poll(h, s.device_code);
    assert.equal(t.status, 200);
    assert.equal((await t.json()).islandId, h.hub.db.getIslandByUser(ann.id).id);
  } finally { await h.close(); }
});

test('device/private on hides the island for every machine until off', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const d1 = await pairDevice(h.url, login, 'One');
    const d2 = await pairDevice(h.url, login, 'Two');
    const id = d1.islandId;
    assert.equal((await sendAgents(h.url, d1.token, packet(0, 'aaaaaaaaaaaaaaaa'))).status, 200);
    assert.equal((await sendAgents(h.url, d2.token, packet(0, 'bbbbbbbbbbbbbbbb'))).status, 200);
    assert.equal(frame(h, id).agents.length, 2);
    // refused without the device token: none, cookie, garbage, non-boolean
    assert.equal((await devPost(h, 'private', null, { on: true })).status, 401);
    const viaCookie = await postJson(h.url, '/api/v1/device/private', { on: true },
      { cookie: login.cookie, origin: h.url, 'x-csrf-token': login.csrf });
    assert.equal(viaCookie.status, 401);
    assert.equal((await devPost(h, 'private', d1.token, { on: 'yes' })).status, 400);
    assert.equal(h.hub.db.getIsland(id).private_at, null);
    const on = await devPost(h, 'private', d1.token, { on: true });
    assert.equal(on.status, 204);
    assert.equal(h.hub.db.getIsland(id).private_at, h.clock.t);
    assert.equal(frame(h, id).state, 'private');
    assert.deepEqual(frame(h, id).agents, []);
    const r2 = await sendAgents(h.url, d2.token, packet(1, 'bbbbbbbbbbbbbbbb'));
    assert.equal(r2.status, 200);
    assert.equal(r2.body.private, true, 'the other machine is told too');
    assert.deepEqual(frame(h, id).agents, []);
    assert.equal((await devPost(h, 'private', d2.token, { on: false })).status, 204);
    assert.equal(h.hub.db.getIsland(id).private_at, null);
    await sendAgents(h.url, d1.token, packet(1, 'aaaaaaaaaaaaaaaa'));
    const r3 = await sendAgents(h.url, d2.token, packet(2, 'bbbbbbbbbbbbbbbb'));
    assert.equal(r3.body.private, false);
    assert.equal(frame(h, id).state, 'online');
    assert.equal(frame(h, id).agents.length, 2);
    const rows = audits(h, 'island_private');
    assert.equal(rows.length, 2);
    assert.deepEqual(rows.map((a) => a.detail).reverse(), ['on', 'off']);
    assert.equal(rows[0].target, 'island:' + id);
    assert.equal(rows[0].actor_id, null);
  } finally { await h.close(); }
});

test('device/revoke ends that device: next send is 401, its agents are gone, its view stream closes', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const d1 = await pairDevice(h.url, login, 'One');
    const d2 = await pairDevice(h.url, login, 'Two');
    assert.equal((await sendAgents(h.url, d1.token, packet(0, 'aaaaaaaaaaaaaaaa'))).status, 200);
    assert.equal((await sendAgents(h.url, d2.token, packet(0, 'bbbbbbbbbbbbbbbb'))).status, 200);
    assert.equal(frame(h, d1.islandId).agents.length, 2);
    const ended = [];
    const orig = h.hub.streams.endDevice;
    h.hub.streams.endDevice = (id) => { ended.push(id); return orig(id); };
    const viaCookie = await postJson(h.url, '/api/v1/device/revoke', {}, { cookie: login.cookie, origin: h.url, 'x-csrf-token': login.csrf });
    assert.equal(viaCookie.status, 401, 'cookies are never read');
    const r = await devPost(h, 'revoke', d1.token);
    assert.equal(r.status, 204);
    assert.deepEqual(ended, [d1.deviceId]);
    assert.equal((await sendAgents(h.url, d1.token, packet(1, 'aaaaaaaaaaaaaaaa'))).status, 401);
    assert.deepEqual(frame(h, d1.islandId).agents.map((a) => a.key), ['bbbbbbbbbbbbbbbb']);
    assert.equal((await sendAgents(h.url, d2.token, packet(1, 'bbbbbbbbbbbbbbbb'))).status, 200);
    assert.equal(h.hub.db.getDeviceByViewTokenHash(sha256hex(d1.viewToken)), undefined, 'the view token goes with it');
    assert.equal((await devPost(h, 'revoke', d1.token)).status, 401, 'already revoked');
    assert.equal((await devPost(h, 'revoke', 'trd_nope')).status, 401);
  } finally { await h.close(); }
});

test('the default device name comes from the OS, never from the name sent when it is empty', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const pair = async (body) => {
      const s = await start(h, body);
      assert.equal((await postDeviceForm(h.url, login, { user_code: s.user_code, action: 'approve' })).status, 200);
      const t = await (await poll(h, s.device_code)).json();
      return h.hub.db.getDeviceByTokenHash(sha256hex(t.token));
    };
    assert.equal((await pair({ os: 'macos', connector: '1.0.0' })).name, 'Mac 1');
    assert.equal((await pair({ name: '   ', os: 'windows', connector: '1.0.0' })).name, 'Windows 2');
    const l = await pair({ name: '\u0000\u0007', os: 'linux', connector: '1.0.0' });
    assert.equal(l.name, 'Linux 3');
    const o = await pair({ os: 'solaris', connector: 'nope' });
    assert.equal(o.name, 'Other 4');
    assert.equal(o.os, 'other');
    assert.equal(o.connector_ver, '');
    // review M-8: the connector sends no name (lib/publisher.js); one a client sends anyway is not kept
    assert.equal((await pair({ name: 'Studio', os: 'macos', connector: '1.0.0' })).name, 'Mac 5', 'a sent name is ignored');
  } finally { await h.close(); }
});

// Review M-8: the privacy text says the connector sends no machine name, and it sends only {os, connector}
// (lib/publisher.js). A name a client sends anyway (a hostname, a lure, bidi tricks) is never stored, never shown on
// the approval page and never becomes the device's name: the hub names it by its OS; the owner renames it on /me.
test('M-8: a name sent at pairing is ignored: never stored, never shown, the OS default instead', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const pair = async (body) => {
      const s = await start(h, { os: 'macos', connector: '1.0.0', ...body });
      const row = h.hub.db.raw.prepare('SELECT name FROM device_codes WHERE user_code=?').get(s.user_code);
      assert.equal(row.name, '', 'not stored with the pending code');
      const page = await (await postDeviceForm(h.url, login, { user_code: s.user_code, action: 'lookup' })).text();
      assert.ok(!page.includes(String(body.name)), 'not shown on the approval page');
      assert.equal((await postDeviceForm(h.url, login, { user_code: s.user_code, action: 'approve' })).status, 200);
      const t = await (await poll(h, s.device_code)).json();
      const dev = h.hub.db.getDeviceByTokenHash(sha256hex(t.token));
      await fetch(h.url + '/api/v1/device/revoke', { method: 'POST', headers: { authorization: 'Bearer ' + t.token } });
      return dev.name;
    };
    for (const name of ['kiets-macbook-pro.local', 'MacBook\u202e oc\u202c Pro', 'MacBook Pro của Kiệt', 'x'.repeat(40)]) {
      assert.match(await pair({ name }), /^Mac \d$/, name);
    }
    // the connector's own request carries no name at all
    const src = fs.readFileSync(new URL('../lib/publisher.js', import.meta.url), 'utf8');
    assert.match(src, /post\('\/api\/v1\/device\/start', \{ os: osName\(platform\), connector \}\)/);
  } finally { await h.close(); }
});

test('device/me answers with the island name for a live token and 401 for a revoked one, changing nothing', async () => {
  const h = await startDevHub({ env: { HUB_MIN_CONNECTOR: '1.1.0' } });
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const d = await pairDevice(h.url, login);
    const before = h.hub.db.listAudit({ limit: 500 }).length;
    const devBefore = JSON.stringify(h.hub.db.getDeviceByTokenHash(sha256hex(d.token)));
    h.clock.advance(60_000);
    const r = await fetch(h.url + '/api/v1/device/me', { headers: bearer(d.token) });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const b = await r.json();
    assert.deepEqual(b, { deviceId: d.deviceId, islandId: d.islandId, islandName: d.islandName, minConnector: '1.1.0' });
    h.hub.ctx.touch.flush(true);
    assert.equal(JSON.stringify(h.hub.db.getDeviceByTokenHash(sha256hex(d.token))), devBefore, 'no touch');
    assert.equal(h.hub.db.listAudit({ limit: 500 }).length, before, 'no audit');
    assert.equal((await fetch(h.url + '/api/v1/device/me', { headers: { cookie: login.cookie } })).status, 401);
    assert.equal((await devPost(h, 'revoke', d.token)).status, 204);
    assert.equal((await fetch(h.url + '/api/v1/device/me', { headers: bearer(d.token) })).status, 401);
  } finally { await h.close(); }
});

test('approve, deny and self-revoke each add one audit row', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const user = h.hub.db.getUserBySub('dev:ann@example.com');
    const count = () => h.hub.db.listAudit({ limit: 500 }).length;
    const s = await start(h);
    let n = count();
    await postDeviceForm(h.url, login, { user_code: s.user_code, action: 'lookup' });
    assert.equal(count(), n, 'a lookup writes nothing');
    assert.equal((await postDeviceForm(h.url, login, { user_code: s.user_code, action: 'approve' })).status, 200);
    assert.equal(count(), n + 1);
    const ap = audits(h, 'device_approved');
    assert.equal(ap.length, 1);
    assert.equal(ap[0].actor_id, user.id);
    assert.equal(ap[0].target, 'island:' + login.islandId);
    const t = await (await poll(h, s.device_code)).json();
    const s2 = await start(h);
    n = count();
    assert.equal((await postDeviceForm(h.url, login, { user_code: s2.user_code, action: 'deny' })).status, 200);
    assert.equal(count(), n + 1);
    const dn = audits(h, 'device_denied');
    assert.equal(dn.length, 1);
    assert.equal(dn[0].actor_id, user.id);
    const dr = await poll(h, s2.device_code);
    assert.equal(dr.status, 403);
    assert.equal((await dr.json()).error, 'access_denied');
    n = count();
    assert.equal((await devPost(h, 'revoke', t.token)).status, 204);
    assert.equal(count(), n + 1);
    const rv = audits(h, 'device_revoked');
    assert.equal(rv.length, 1);
    assert.equal(rv[0].actor_id, null);
    assert.equal(rv[0].target, 'device:' + t.deviceId);
    const logs = h.logs.join('\n');
    for (const secret of [t.token, t.viewToken, s.device_code, s.user_code, s2.user_code]) assert.ok(!logs.includes(secret));
  } finally { await h.close(); }
});

test('approving tells the owner a device was added', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const calls = [];
    h.hub.ctx.notify = (...a) => calls.push(a);
    const s = await start(h, { os: 'linux', connector: '1.0.0' });
    const r = await devForm(h, login, { user_code: s.user_code, action: 'approve' });
    const user = h.hub.db.getUserBySub('dev:ann@example.com');
    assert.deepEqual(calls, [[user.id, 'device_added', { name: 'Linux 1' }]]);
    // post-redirect-get: on to /me, which says the machine will connect
    assert.equal(r.status, 302);
    assert.equal(r.location, '/me');
    assert.deepEqual(r.flash, { k: 'device_approved', name: 'Linux 1' });
  } finally { await h.close(); }
});

test('polling faster than interval is slow_down', async () => {
  const h = await startDevHub();
  try {
    const s = await start(h);
    assert.equal((await poll(h, s.device_code)).status, 428);
    const r = await poll(h, s.device_code);
    assert.equal(r.status, 429);
    assert.equal((await r.json()).error, 'slow_down');
    h.clock.advance(5000);
    const p = await poll(h, s.device_code);
    assert.equal(p.status, 428);
    assert.equal((await p.json()).error, 'authorization_pending');
  } finally { await h.close(); }
});

// Review M1: device/token had no IP bucket, so anyone could make it read, parse, hash and look up unbounded.
test('device/token has an IP bucket (by /64), checked before the body is read', async () => {
  const h = await startDevHub({ env: { HUB_TRUST_PROXY: 'cloudflare' },
    deps: { limits: { deviceTokenIp: { rate: 0.001, burst: 3 } } } });
  try {
    let lookups = 0;
    const real = h.hub.db.getDeviceCodeByHash;
    h.hub.db.getDeviceCodeByHash = (x) => { lookups++; return real(x); };
    const ip = (n) => ({ 'cf-connecting-ip': '2001:db8:5:5::' + n });
    const codes = [];
    for (let n = 1; n <= 3; n++) codes.push((await poll(h, 'made-up-' + n, ip(n))).status);
    assert.deepEqual(codes, [410, 410, 410]);
    const r = await poll(h, 'made-up-4', ip(4));
    assert.equal(r.status, 429);
    assert.equal(r.headers.get('retry-after'), '1');
    assert.equal(r.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.deepEqual(await r.json(), { error: { code: 'rate_limited', message: 'too many requests' } });
    assert.equal(lookups, 3, 'a limited poll never reaches the database');
    // refused before the body is read: a body that never finishes still gets its answer
    const http = await import('node:http');
    const u = new URL(h.url + '/api/v1/device/token');
    const answer = await new Promise((resolve) => {
      const req = http.request({ host: u.hostname, port: u.port, path: u.pathname, method: 'POST',
        headers: { 'content-type': 'application/json', 'content-length': '16000', ...ip(9) } }, (res) => {
        res.resume();
        res.on('end', () => { clearTimeout(t); resolve(res.statusCode); });
      });
      req.on('error', () => {});
      req.write('{"device_code":"');
      const t = setTimeout(() => { req.destroy(); resolve('timeout'); }, 1500);
    });
    assert.equal(answer, 429);
    assert.equal((await poll(h, 'made-up-5', { 'cf-connecting-ip': '2001:db8:5:6::1' })).status, 410, 'another /64');
  } finally { await h.close(); }
});

test('the device/token IP bucket never stops ten real connectors pairing at once from one address', async () => {
  const h = await startDevHub(); // default limits; the connector polls every `interval` (5 s)
  try {
    const codes = [];
    for (let i = 0; i < 10; i++) codes.push((await start(h)).device_code);
    for (let round = 0; round < 24; round++) {
      h.clock.advance(5000);
      for (const dc of codes) assert.equal((await poll(h, dc)).status, 428, `round ${round}`);
    }
  } finally { await h.close(); }
});

test('expired code is 410', async () => {
  const h = await startDevHub();
  try {
    const s = await start(h);
    h.clock.advance(601_000);
    const r = await poll(h, s.device_code);
    assert.equal(r.status, 410);
    assert.equal((await r.json()).error, 'expired_token');
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    assert.deepEqual((await devForm(h, login, { user_code: s.user_code, action: 'approve' })).flash,
      { k: 'error', error: 'wrongCode' });
  } finally { await h.close(); }
});

test('deny gives 403 access_denied and makes no device', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const s = await start(h);
    assert.equal((await postDeviceForm(h.url, login, { user_code: s.user_code, action: 'deny' })).status, 200);
    const r = await poll(h, s.device_code);
    assert.equal(r.status, 403);
    assert.equal(h.hub.db.listDevices(login.islandId).length, 0);
  } finally { await h.close(); }
});

test('browsers get an error page, API callers keep plain text', async () => {
  const h = await startDevHub();
  try {
    const page = await fetch(h.url + '/nope', { headers: { accept: 'text/html,application/xhtml+xml' } });
    assert.equal(page.status, 404);
    assert.match(page.headers.get('content-type'), /text\/html/);
    assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
    const t = await page.text();
    assert.match(t, /Not found/);
    assert.ok(!/<script/i.test(t), 'an error page runs no script');
    const api = await fetch(h.url + '/api/nope', { headers: { accept: 'text/html' } });
    assert.equal(await api.text(), 'not found');
    const plain = await fetch(h.url + '/nope');
    assert.equal(plain.status, 404);
    assert.match(plain.headers.get('content-type'), /text\/plain/);
    assert.equal(await plain.text(), 'not found');
    const denied = await fetch(h.url + '/device/lookup', {
      method: 'POST', headers: { accept: 'text/html', 'content-type': 'application/x-www-form-urlencoded' }, body: 'user_code=x',
    });
    assert.equal(denied.status, 401);
    assert.match(await denied.text(), /Sign in again/);
    const vi = await fetch(h.url + '/device/lookup', {
      method: 'POST', body: 'user_code=x',
      headers: { accept: 'text/html', 'accept-language': 'vi', 'content-type': 'application/x-www-form-urlencoded' },
    });
    assert.match(await vi.text(), /Đăng nhập lại/);
  } finally { await h.close(); }
});

test('approval needs session, csrf and origin', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const s = await start(h);
    const f = { user_code: s.user_code, action: 'approve' };
    const anon = await fetch(h.url + '/device/approve', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', origin: h.url }, body: new URLSearchParams(f),
    });
    assert.equal(anon.status, 401);
    assert.equal((await postDeviceForm(h.url, { ...login, csrf: 'nope' }, f)).status, 403);
    assert.equal((await postDeviceForm(h.url, login, f, { origin: 'http://evil.example' })).status, 403);
    assert.equal((await postDeviceForm(h.url, login, { ...f, action: 'deny' }, { origin: 'http://evil.example' })).status, 403);
    assert.equal((await poll(h, s.device_code)).status, 428, 'still pending');
    assert.equal(audits(h, 'device_approved').length + audits(h, 'device_denied').length, 0);
  } finally { await h.close(); }
});

test('token endpoint ignores cookies', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const s = await start(h);
    const r = await poll(h, s.device_code, { cookie: login.cookie, origin: 'http://evil.example' });
    assert.equal(r.status, 428);
    assert.equal(h.hub.db.getDeviceCodeByHash(sha256hex(s.device_code)).approved_user_id, null);
    const st = await postJson(h.url, '/api/v1/device/start', { os: 'macos' }, { cookie: login.cookie, origin: 'http://evil.example' });
    assert.equal(st.status, 200);
  } finally { await h.close(); }
});

test('start is limited to 30 an hour per ip (spec C8)', async () => {
  const h = await startDevHub();
  try {
    for (let i = 0; i < 30; i++) assert.equal((await postJson(h.url, '/api/v1/device/start', { os: 'macos' })).status, 200);
    assert.equal((await postJson(h.url, '/api/v1/device/start', { os: 'macos' })).status, 429);
  } finally { await h.close(); }
});

test('bad bodies are rejected', async () => {
  const h = await startDevHub();
  try {
    const bad = await fetch(h.url + '/api/v1/device/start', { method: 'POST', body: '{nope' });
    assert.equal(bad.status, 400);
    const big = await fetch(h.url + '/api/v1/device/start', { method: 'POST', body: JSON.stringify({ name: 'x'.repeat(20000) }) });
    assert.equal(big.status, 413);
    assert.equal((await postJson(h.url, '/api/v1/device/token', {})).status, 400);
    assert.equal((await poll(h, 'unknown')).status, 410);
  } finally { await h.close(); }
});

test('db holds only hashes of the token and device code, and logs hold neither', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'ann@example.com', 'Ann');
    const s = await start(h);
    await postDeviceForm(h.url, login, { user_code: s.user_code, action: 'approve' });
    const t = await (await poll(h, s.device_code)).json();
    const raw = h.hub.db.raw;
    for (const { name } of raw.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) {
      for (const row of raw.prepare(`SELECT * FROM ${name}`).all()) {
        for (const v of Object.values(row)) {
          for (const secret of [t.token, t.viewToken, s.device_code]) assert.ok(!String(v).includes(secret), name);
        }
      }
    }
    const logs = h.logs.join('\n');
    assert.ok(!logs.includes(t.token) && !logs.includes(s.device_code) && !logs.includes(s.user_code));
  } finally { await h.close(); }
});
