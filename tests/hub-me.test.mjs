import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startDevHub, devLogin, pairDevice, postJson, sendAgents, openStream } from './hub-helpers.mjs';

const DAY = 24 * 3600 * 1000;
const K1 = 'a1b2c3d4e5f60718';
const pkt = (extra = {}) => ({ v: 1, seq: 1, agents: [{ key: K1, state: 'thinking' }], ...extra });
const api = (h, login, p, body, headers = {}) => postJson(h.url, p, body, { cookie: login.cookie, origin: h.url, 'x-csrf-token': login.csrf, ...headers });
const getMe = async (h, login) => (await fetch(h.url + '/api/me', { headers: { cookie: login.cookie } })).json();
const form = (h, login, p, fields = {}, headers = {}) => fetch(h.url + p, {
  method: 'POST', redirect: 'manual',
  headers: { cookie: login.cookie, origin: h.url, 'content-type': 'application/x-www-form-urlencoded', ...headers },
  body: new URLSearchParams({ csrf: login.csrf, ...fields }),
});
const audit = (h, action) => h.hub.db.listAudit({ limit: 500 }).filter((a) => a.action === action);
const deviceRow = (h, id) => h.hub.db.raw.prepare('SELECT * FROM devices WHERE id=?').get(id);
// streams.js timers 50x faster, so the 5 s list patch comes within ~100 ms.
const fastStreams = { streamTimers: { setInterval: (fn, ms) => setInterval(fn, Math.max(1, ms / 50)), clearInterval } };

test('api me lists the island and its devices; a revoked one is gone', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, login, 'May A');
    const b = await pairDevice(h.url, login, 'May B');
    const c = await pairDevice(h.url, login, 'May C');
    assert.equal((await api(h, login, `/api/me/devices/${c.deviceId}/revoke`, {})).status, 200);
    const me = await getMe(h, login);
    assert.equal(me.island.id, a.islandId);
    assert.equal(me.colors.length, 8);
    assert.deepEqual(me.devices.map((d) => d.id).sort(), [a.deviceId, b.deviceId].sort());
    assert.equal(me.devices.find((d) => d.id === a.deviceId).isNew, true);
    h.clock.advance(7 * DAY);
    const later = await getMe(h, await devLogin(h.url, 'an@example.com', 'An')); // the old session expired meanwhile
    assert.equal(later.devices.find((d) => d.id === a.deviceId).isNew, false);
    assert.equal((await fetch(h.url + '/api/me')).status, 401);
  } finally { await h.close(); }
});

test('api me has the island from sign-in, before any pairing', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const me = await getMe(h, login);
    assert.equal(me.island.id, login.islandId);
    assert.deepEqual(me.devices, []);
  } finally { await h.close(); }
});

test('renaming the island updates viewers', async () => {
  const h = await startDevHub({ deps: fastStreams });
  let st;
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, login, 'May A');
    await sendAgents(h.url, a.token, pkt());
    st = await openStream(h.url, login.cookie);
    await st.until((e) => e.event === 'world');
    const r = await api(h, login, '/api/me/island', { name: 'Đảo Mây', color: '#2a9d8f' });
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { island: { id: a.islandId, name: 'Đảo Mây', color: '#2a9d8f' } });
    const p = await st.until((e) => e.event === 'world.patch' && e.data.up.some((row) => row[0] === a.islandId && row[1] === 'Đảo Mây'));
    assert.ok(p);
    assert.equal(audit(h, 'island_updated').length, 1);
    assert.equal(h.hub.db.getIsland(a.islandId).name, 'Đảo Mây');
    assert.equal(h.hub.db.getIsland(a.islandId).color, '#2a9d8f');
  } finally { if (st) st.close(); await h.close(); }
});

test('island names are checked', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    for (const body of [{ name: '' }, { name: 'Ổn' }, { name: 'x'.repeat(25) }, { name: '<b>' }, { color: '#000000' }, { name: 5 }]) {
      assert.equal((await api(h, login, '/api/me/island', body)).status, 400, JSON.stringify(body));
    }
    const ok = await api(h, login, '/api/me/island', { name: 'Đảo  Mây ' });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).island.name, 'Đảo Mây');
    assert.equal(h.hub.db.getIsland(login.islandId).name, 'Đảo Mây');
    // another island cannot take the same name, whatever its case or accents
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    assert.equal((await api(h, bo, '/api/me/island', { name: 'dao may' })).status, 409);
  } finally { await h.close(); }
});

test('the island form redirects back to /me', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const r = await form(h, login, '/me/island', { name: 'Đảo Nắng', color: '#e76f51' });
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), '/me');
    assert.equal(h.hub.db.getIsland(login.islandId).name, 'Đảo Nắng');
    assert.equal((await form(h, login, '/me/island', { name: '<b>' })).status, 400);
  } finally { await h.close(); }
});

test('island and revoke APIs need csrf and origin', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, login, 'May A');
    const paths = [['/api/me/island', { name: 'Hack' }], [`/api/me/devices/${a.deviceId}/revoke`, {}]];
    for (const [p, body] of paths) {
      assert.equal((await api(h, login, p, body, { 'x-csrf-token': 'bad' })).status, 403, p);
      assert.equal((await api(h, login, p, body, { origin: 'http://evil.example' })).status, 403, p);
      assert.equal((await postJson(h.url, p, body, { cookie: login.cookie, 'x-csrf-token': login.csrf })).status, 403, p); // no origin
      assert.equal((await postJson(h.url, p, body)).status, 401, p);
    }
    assert.equal(deviceRow(h, a.deviceId).revoked_at, null);
  } finally { await h.close(); }
});

test('revoking through the API ends the device at once: its agents go, its next packet is 401', async () => {
  const h = await startDevHub();
  let st;
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, login, 'May A');
    assert.equal((await sendAgents(h.url, a.token, pkt())).status, 200);
    st = await openStream(h.url, login.cookie, { watch: a.islandId });
    await st.until((e) => e.event === 'island' && e.data.agents.length === 1);
    assert.equal((await api(h, login, `/api/me/devices/${a.deviceId}/revoke`, {})).status, 200);
    assert.ok(await st.until((e) => e.event === 'island' && e.data.state === 'offline' && e.data.agents.length === 0));
    assert.equal((await sendAgents(h.url, a.token, pkt({ seq: 2 }))).status, 401);
    assert.equal(audit(h, 'device_revoked').length, 1);
    assert.equal((await api(h, login, `/api/me/devices/${a.deviceId}/revoke`, {})).status, 404); // already revoked
    const other = await devLogin(h.url, 'bo@example.com', 'Bo');
    const b = await pairDevice(h.url, other, 'May B');
    assert.equal((await api(h, login, `/api/me/devices/${b.deviceId}/revoke`, {})).status, 404); // not mine
    assert.equal((await api(h, login, '/api/me/devices/nothex/revoke', {})).status, 404);
    assert.equal(deviceRow(h, b.deviceId).revoked_at, null);
  } finally { if (st) st.close(); await h.close(); }
});

test('the form revoke writes to the audit log', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, login, 'May A');
    assert.equal((await form(h, login, '/me/devices/revoke', { device_id: a.deviceId })).status, 302);
    const rows = audit(h, 'device_revoked');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].target, 'device:' + a.deviceId);
  } finally { await h.close(); }
});

test('me page shows the new-device notice escaped', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    await pairDevice(h.url, login, '<img>');
    const html = await (await fetch(h.url + '/me', { headers: { cookie: login.cookie } })).text();
    assert.ok(html.includes('Máy mới: <strong>&lt;img&gt;</strong>') || html.includes('Máy mới: &lt;img&gt;'), 'notice present');
    assert.ok(!html.includes('<img>'));
    assert.equal((html.match(/name="color"/g) || []).length, 8);
    assert.ok(html.includes('href="/me/leave"'));
    h.clock.advance(7 * DAY);
    const relog = await devLogin(h.url, 'an@example.com', 'An');
    const later = await (await fetch(h.url + '/me', { headers: { cookie: relog.cookie } })).text();
    assert.ok(!later.includes('Máy mới:'));
  } finally { await h.close(); }
});

test('leaving deletes the account with its island, devices and sessions; signing up again waits 7 days', async () => {
  const h = await startDevHub();
  let st;
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, login, 'May A');
    await sendAgents(h.url, a.token, pkt());
    st = await openStream(h.url, login.cookie);
    const page = await fetch(h.url + '/me/leave', { headers: { cookie: login.cookie } });
    assert.equal(page.status, 200);
    assert.ok((await page.text()).includes('Rời hub'));
    assert.equal((await fetch(h.url + '/me/leave', { redirect: 'manual' })).status, 302);
    assert.equal((await form(h, login, '/me/leave', {}, { origin: 'http://evil.example' })).status, 403);
    const userId = h.hub.db.getIsland(a.islandId).user_id;
    const r = await form(h, login, '/me/leave');
    assert.equal(r.status, 200);
    assert.match(await r.text(), /Đã rời/);
    assert.match(r.headers.getSetCookie().join(';'), /tr_sess=;.*Max-Age=0/);
    assert.equal(h.hub.db.getUserById(userId), undefined, 'the hub keeps no email of someone who left');
    assert.equal(h.hub.db.getIsland(a.islandId), undefined);
    assert.equal(h.hub.live.has(a.islandId), false);
    await st.done; // the user's streams end
    assert.equal((await sendAgents(h.url, a.token, pkt({ seq: 2 }))).status, 401);
    assert.equal((await fetch(h.url + '/api/config', { headers: { cookie: login.cookie } })).status, 401);
    assert.equal(audit(h, 'account_removed').length, 1);
    await assert.rejects(devLogin(h.url, 'an@example.com', 'An'), /403/);
    h.clock.advance(7 * DAY + 1);
    assert.ok((await devLogin(h.url, 'an@example.com', 'An')).cookie);
  } finally { if (st) st.close(); await h.close(); }
});

test('an owner removes a member\'s island; the member gets a new one on the next page load', async () => {
  const h = await startDevHub({ deps: fastStreams });
  let st;
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const member = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, member, 'May A');
    await sendAgents(h.url, a.token, pkt());
    st = await openStream(h.url, boss.cookie);
    await st.until((e) => e.event === 'world');
    const r = await api(h, boss, `/api/owner/islands/${a.islandId}/remove`, {});
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { ok: true });
    assert.ok(await st.until((e) => e.event === 'world.patch' && e.data.rm.includes(a.islandId)));
    assert.equal((await sendAgents(h.url, a.token, pkt({ seq: 2 }))).status, 401);
    const again = await devLogin(h.url, 'an@example.com', 'An');
    assert.notEqual(again.islandId, a.islandId);
    const b = await pairDevice(h.url, again, 'May A2');
    assert.equal(b.islandId, again.islandId);
    const rows = audit(h, 'island_removed');
    assert.equal(rows.length, 1);
    assert.notEqual(rows[0].actor_id, h.hub.db.getIsland(b.islandId).user_id); // the owner, not the member
    assert.notEqual(rows[0].actor_id, null);
    assert.equal((await api(h, boss, `/api/owner/islands/${'a'.repeat(16)}/remove`, {})).status, 404);
  } finally { if (st) st.close(); await h.close(); }
});

test('owners cannot remove an owner\'s island, members cannot remove anything', async () => {
  const h = await startDevHub({ env: { HUB_OWNER_EMAILS: 'boss@example.com,boss2@example.com' } });
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const boss2 = await devLogin(h.url, 'boss2@example.com', 'Boss2');
    const member = await devLogin(h.url, 'an@example.com', 'An');
    const mine = boss.islandId;
    const theirs = boss2.islandId;
    const ans = member.islandId;
    let r = await api(h, boss, `/api/owner/islands/${theirs}/remove`, {});
    assert.equal(r.status, 403);
    assert.deepEqual(await r.json(), { error: 'owner_island' });
    r = await api(h, boss, `/api/owner/islands/${mine}/remove`, {});
    assert.equal(r.status, 403);
    assert.deepEqual(await r.json(), { error: 'owner_island' });
    r = await api(h, member, `/api/owner/islands/${theirs}/remove`, {});
    assert.equal(r.status, 403);
    assert.deepEqual(await r.json(), { error: 'forbidden' });
    r = await api(h, member, `/api/owner/islands/${ans}/remove`, {});
    assert.deepEqual(await r.json(), { error: 'forbidden' });
    assert.equal((await api(h, boss, `/api/owner/islands/${ans}/remove`, {}, { 'x-csrf-token': 'bad' })).status, 403);
    assert.ok(h.hub.db.getIsland(theirs) && h.hub.db.getIsland(mine) && h.hub.db.getIsland(ans));
    assert.equal(audit(h, 'island_removed').length, 0);
  } finally { await h.close(); }
});

test('pairing writes device_paired to the audit log', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, login, 'May A');
    const rows = audit(h, 'device_paired');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].target, 'device:' + a.deviceId);
    assert.notEqual(rows[0].actor_id, null);
  } finally { await h.close(); }
});
