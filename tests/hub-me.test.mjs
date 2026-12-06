import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startDevHub, devLogin, pairDevice, pairDeviceNamed, postJson, sendAgents, openStream, flashOf, NOW } from './hub-helpers.mjs';

const DAY = 24 * 3600 * 1000;
const K1 = 'a1b2c3d4e5f60718';
const pkt = (extra = {}) => ({ v: 1, seq: 1, agents: [{ key: K1, state: 'thinking' }], ...extra });
// A signed-in JSON call with Origin + CSRF (method defaults to POST).
const call = (h, login, method, p, body, headers = {}) => fetch(h.url + p, {
  method,
  headers: { 'content-type': 'application/json', cookie: login.cookie, origin: h.url, 'x-csrf-token': login.csrf, ...headers },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const api = (h, login, p, body, headers) => call(h, login, 'POST', p, body, headers);
const patch = (h, login, p, body, headers) => call(h, login, 'PATCH', p, body, headers);
const rename = (h, login, name) => patch(h, login, '/api/v1/me/island', { name });
const meRes = (h, login) => fetch(h.url + '/api/v1/me', { headers: { cookie: login.cookie } });
const getMe = async (h, login) => {
  const r = await meRes(h, login);
  assert.equal(r.status, 200);
  return r.json();
};
const form = (h, login, p, fields = {}, headers = {}) => fetch(h.url + p, {
  method: 'POST', redirect: 'manual',
  headers: { cookie: login.cookie, origin: h.url, 'content-type': 'application/x-www-form-urlencoded', ...headers },
  body: new URLSearchParams({ csrf: login.csrf, ...fields }),
});
const audit = (h, action) => h.hub.db.listAudit({ limit: 500 }).filter((a) => a.action === action);
const deviceRow = (h, id) => h.hub.db.raw.prepare('SELECT * FROM devices WHERE id=?').get(id);
const userIdOf = (h, islandId) => h.hub.db.getIsland(islandId).user_id;
const errOf = async (r) => (await r.json()).error;
// streams.js timers 50x faster, so the 5 s list patch comes within ~100 ms.
const fastStreams = { streamTimers: { setInterval: (fn, ms) => setInterval(fn, Math.max(1, ms / 50)), clearInterval } };

test('me runs ensure: a waitlisted user with a grant gets an island on the next call', async () => {
  const h = await startDevHub({ env: { HUB_MAX_ISLANDS: '1' } });
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    let me = await getMe(h, bo);
    assert.equal(me.island, null);
    assert.deepEqual(me.waitlist, { position: 1 });
    assert.deepEqual(me.devices, []);
    assert.deepEqual(me.limits, { renamesLeft: 0, devicesLeft: 0 });
    assert.equal(me.csrf, bo.csrf);
    assert.equal(me.role, 'member');
    assert.equal(h.hub.ctx.removeAccount(userIdOf(h, an.islandId), { why: 'idle' }), true);
    assert.equal((await meRes(h, an)).status, 401, 'a removed user is signed out, not a 500');
    // The freed place already went to bo (the reaper's grant step runs right after an island goes).
    assert.equal(h.hub.db.grantOldest(1, h.clock.t).length, 0);
    me = await getMe(h, bo);
    assert.ok(me.island && /^[a-z2-7]{16}$/.test(me.island.id));
    assert.equal(me.waitlist, null);
    assert.equal(h.hub.live.has(me.island.id), true);
    assert.deepEqual(me.limits, { renamesLeft: 3, devicesLeft: 5 });
    assert.equal(me.island.hidden, false);
    assert.equal(me.island.private, false);
    assert.equal(me.island.rev, 0);
  } finally { await h.close(); }
});

test('me lists the island, its devices and limits; a bearer token gets 401', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, login, 'May A');
    const b = await pairDevice(h.url, login, 'May B');
    assert.equal((await api(h, login, `/api/v1/me/devices/${b.deviceId}/revoke`, {})).status, 204);
    const me = await getMe(h, login);
    assert.equal(me.island.id, a.islandId);
    assert.deepEqual(Object.keys(me.devices[0]).sort(), ['connectorVer', 'createdAt', 'id', 'isNew', 'lastUsedAt',
      'name', 'os', 'send']);
    assert.deepEqual(me.devices.map((d) => d.id), [a.deviceId]);
    assert.equal(me.devices[0].os, 'macos');
    assert.equal(me.devices[0].connectorVer, '1.0.0');
    assert.equal(me.limits.devicesLeft, 4);
    assert.equal((await meRes(h, login)).headers.get('cache-control'), 'no-store');
    assert.equal((await fetch(h.url + '/api/v1/me')).status, 401);
    assert.equal((await fetch(h.url + '/api/v1/me', { headers: { authorization: 'Bearer ' + a.token } })).status, 401);
    const both = { cookie: login.cookie, authorization: 'Bearer ' + a.token };
    assert.equal((await fetch(h.url + '/api/v1/me', { headers: both })).status, 401);
  } finally { await h.close(); }
});

test('me says whether the island was ever paired: false until a machine first sends (the newcomer guide)', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'new@example.com', 'New');
    assert.equal((await getMe(h, login)).island.paired, false);
    const a = await pairDevice(h.url, login, 'May A');
    assert.equal((await sendAgents(h.url, a.token, pkt())).status, 200);
    assert.equal((await getMe(h, login)).island.paired, true);
  } finally { await h.close(); }
});

const manyChecks = { limits: { nameCheck: { rate: 1000, burst: 1000 } } };

test('rename: each bad format returns its reason; a clash differing only in case or accents is name_taken', async () => {
  const h = await startDevHub({ deps: manyChecks });
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const cases = [['ab', 'too_short'], ['x'.repeat(25), 'too_long'], ['<b>', 'bad_chars'], ['Đảo 🌴', 'bad_chars'],
      ['The Admin Isle', 'banned_word'], ['A d.m-i n', 'banned_word'], ['Кiet Isle', 'mixed_script']];
    for (const [name, reason] of cases) {
      const r = await rename(h, an, name);
      assert.equal(r.status, 422, name);
      assert.deepEqual(await errOf(r), { code: 'name_invalid', message: 'bad island name', reason });
      const c = await (await api(h, an, '/api/v1/names/check', { name })).json();
      assert.deepEqual(c, { ok: false, reason });
    }
    assert.equal((await patch(h, an, '/api/v1/me/island', { name: 5 })).status, 422);
    assert.equal((await patch(h, an, '/api/v1/me/island', { color: '#000000' })).status, 422);
    assert.equal((await patch(h, an, '/api/v1/me/island', {})).status, 422);
    const ok = await rename(h, an, 'Đảo  Mây ');
    assert.equal(ok.status, 200);
    const isl = (await ok.json()).island;
    assert.equal(isl.name, 'Đảo Mây');
    assert.equal(isl.id, an.islandId);
    assert.equal(h.hub.db.getIsland(an.islandId).name, 'Đảo Mây');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    for (const name of ['dao may', 'ĐẢO MÂY', 'Dao   May']) {
      const r = await rename(h, bo, name);
      assert.equal(r.status, 409, name);
      assert.equal((await errOf(r)).code, 'name_taken');
    }
    assert.deepEqual(await (await api(h, bo, '/api/v1/names/check', { name: 'dao may' })).json(), { ok: false, reason: 'taken' });
    assert.deepEqual(await (await api(h, an, '/api/v1/names/check', { name: 'dao may' })).json(), { ok: true });
    assert.deepEqual(await (await api(h, bo, '/api/v1/names/check', { name: 'Free Name' })).json(), { ok: true });
    assert.equal((await getMe(h, an)).limits.renamesLeft, 2, 'refused renames do not count');
    assert.equal((await getMe(h, bo)).limits.renamesLeft, 3);
  } finally { await h.close(); }
});

test('rename: the old name is held 7 days for everyone else; its previous owner can take it back', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    const first = h.hub.db.getIsland(an.islandId).name;
    assert.equal((await rename(h, an, 'Đảo Mây')).status, 200);
    let r = await rename(h, bo, first);
    assert.equal(r.status, 409);
    assert.equal((await errOf(r)).code, 'name_held');
    assert.deepEqual(await (await api(h, bo, '/api/v1/names/check', { name: first })).json(), { ok: false, reason: 'held' });
    assert.equal((await rename(h, an, first)).status, 200, 'the previous owner takes it back');
    assert.equal(h.hub.db.getIsland(an.islandId).name, first);
    r = await rename(h, bo, 'dao may'); // An dropped it a moment ago
    assert.equal((await errOf(r)).code, 'name_held');
    h.clock.advance(7 * DAY - 1000);
    const bo2 = await devLogin(h.url, 'bo@example.com', 'Bo');
    assert.equal((await errOf(await rename(h, bo2, 'dao may'))).code, 'name_held');
    h.clock.advance(2000);
    r = await rename(h, await devLogin(h.url, 'bo@example.com', 'Bo'), 'dao may'); // a fresh session (7 d sessions)
    assert.equal(r.status, 200);
    assert.equal((await r.json()).island.name, 'dao may');
    assert.equal(audit(h, 'island_renamed').length, 3);
  } finally { await h.close(); }
});

test('rename: changing only the case or accents of your own name is allowed and not name_taken', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    assert.equal((await rename(h, an, 'dao may')).status, 200);
    const r = await rename(h, an, 'Đảo Mây');
    assert.equal(r.status, 200);
    assert.equal((await r.json()).island.name, 'Đảo Mây');
    assert.equal(h.hub.db.isHeld('dao may', h.clock.t), false, 'the same key is not held against anyone');
    assert.equal(h.hub.live.row(an.islandId)[1], 'Đảo Mây');
    // the same name again changes nothing and does not count
    assert.equal((await rename(h, an, 'Đảo Mây')).status, 200);
    assert.equal((await getMe(h, an)).limits.renamesLeft, 1);
  } finally { await h.close(); }
});

test('rename: 429 carries Retry-After and retryAt (the next UTC midnight)', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    for (const n of ['Name One', 'Name Two', 'Name Three']) assert.equal((await rename(h, an, n)).status, 200);
    const r = await rename(h, an, 'Name Four');
    assert.equal(r.status, 429);
    const midnight = (Math.floor(NOW / DAY) + 1) * DAY;
    const e = await errOf(r);
    assert.equal(e.code, 'rate_limited');
    assert.equal(e.retryAt, midnight);
    assert.equal(r.headers.get('retry-after'), String(Math.ceil((midnight - NOW) / 1000)));
    assert.equal(h.hub.db.getIsland(an.islandId).name, 'Name Three');
    assert.equal((await getMe(h, an)).limits.renamesLeft, 0);
    // colour alone still works on a day without renames left
    assert.equal((await patch(h, an, '/api/v1/me/island', { color: '#2a9d8f' })).status, 200);
    h.clock.t = midnight;
    assert.equal((await rename(h, an, 'Name Four')).status, 200);
    assert.equal((await getMe(h, an)).limits.renamesLeft, 2);
  } finally { await h.close(); }
});

test('rename: the 4th in a day is 429; the new name reaches list streams within one patch', async () => {
  const h = await startDevHub({ deps: fastStreams });
  let st;
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, an, 'May A');
    await sendAgents(h.url, a.token, pkt());
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    st = await openStream(h.url, bo.cookie);
    await st.until((e) => e.event === 'world');
    for (const n of ['Name One', 'Name Two', 'Name Three']) assert.equal((await rename(h, an, n)).status, 200);
    assert.ok(await st.until((e) => e.event === 'world.patch' && e.data.up.some((row) => row[0] === a.islandId && row[1] === 'Name Three')));
    assert.equal((await rename(h, an, 'Name Four')).status, 429);
    assert.equal(h.hub.live.row(a.islandId)[1], 'Name Three');
  } finally { if (st) st.close(); await h.close(); }
});

test('two concurrent renames to one free name: exactly one wins', async () => {
  const h = await startDevHub();
  try {
    const logins = [];
    for (const n of ['an', 'bo', 'cu', 'di']) logins.push(await devLogin(h.url, `${n}@example.com`, n));
    const rs = await Promise.all(logins.map((l) => rename(h, l, 'Free Name')));
    const statuses = rs.map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 409, 409, 409]);
    const owners = h.hub.db.listIslands().filter((i) => i.name_key === 'free name');
    assert.equal(owners.length, 1);
  } finally { await h.close(); }
});

test('names/check is limited per account', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const rs = [];
    for (let i = 0; i < 8; i++) rs.push((await api(h, login, '/api/v1/names/check', { name: 'Free Name' })).status);
    assert.ok(rs.includes(429));
    assert.equal(rs[0], 200);
  } finally { await h.close(); }
});

test('PATCH island, private, device rename and revoke, delete: each without CSRF is 403', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, login, 'May A');
    const name = h.hub.db.getIsland(a.islandId).name;
    const calls = [
      ['PATCH', '/api/v1/me/island', { name: 'Hack Name' }], ['POST', '/api/v1/me/private', { on: true }],
      ['PATCH', `/api/v1/me/devices/${a.deviceId}`, { name: 'Hacked' }], ['POST', `/api/v1/me/devices/${a.deviceId}/revoke`, {}],
      ['POST', '/api/v1/me/delete', { confirm: name }], ['POST', '/api/v1/me/notices/read', { ids: [1] }],
      ['POST', '/api/v1/names/check', { name: 'Free Name' }],
    ];
    for (const [m, p, body] of calls) {
      assert.equal((await call(h, login, m, p, body, { 'x-csrf-token': 'bad' })).status, 403, p);
      assert.equal((await call(h, login, m, p, body, { origin: 'http://evil.example' })).status, 403, p);
      const noOrigin = await fetch(h.url + p, { method: m, body: JSON.stringify(body),
        headers: { 'content-type': 'application/json', cookie: login.cookie, 'x-csrf-token': login.csrf } });
      assert.equal(noOrigin.status, 403, p);
      assert.equal((await fetch(h.url + p, { method: m, body: JSON.stringify(body) })).status, 401, p);
      const bearer = { authorization: 'Bearer ' + a.token, origin: h.url, 'x-csrf-token': login.csrf };
      assert.equal((await fetch(h.url + p, { method: m, body: JSON.stringify(body), headers: bearer })).status, 401, p);
    }
    // the forms need the csrf field too
    for (const [p, f] of [['/me/island', { name: 'Hack Name' }], ['/me/private', { on: '1' }],
      ['/me/devices/rename', { device_id: a.deviceId, name: 'Hacked' }], ['/me/devices/revoke', { device_id: a.deviceId }],
      ['/me/delete', { confirm: name }]]) {
      assert.equal((await form(h, login, p, { ...f, csrf: 'bad' })).status, 403, p);
    }
    const isl = h.hub.db.getIsland(a.islandId);
    assert.equal(isl.name, name);
    assert.equal(isl.private_at, null);
    assert.equal(deviceRow(h, a.deviceId).name, 'May A');
    assert.equal(deviceRow(h, a.deviceId).revoked_at, null);
  } finally { await h.close(); }
});

test('private on and off: stored, live, audited', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    assert.equal((await api(h, login, '/api/v1/me/private', { on: 'yes' })).status, 422);
    assert.equal((await api(h, login, '/api/v1/me/private', { on: true })).status, 204);
    assert.notEqual(h.hub.db.getIsland(login.islandId).private_at, null);
    assert.equal(h.hub.live.isPrivate(login.islandId), true);
    assert.equal((await getMe(h, login)).island.private, true);
    assert.equal((await form(h, login, '/me/private', { on: '0' })).status, 302);
    assert.equal(h.hub.db.getIsland(login.islandId).private_at, null);
    assert.equal(h.hub.live.isPrivate(login.islandId), false);
    assert.deepEqual(audit(h, 'island_private').map((r) => r.detail), ['off', 'on']);
  } finally { await h.close(); }
});

test('revoking or renaming another user’s device is 404', async () => {
  const h = await startDevHub();
  let st;
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, an, 'May A');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    const b = await pairDevice(h.url, bo, 'May B');
    assert.equal((await patch(h, an, `/api/v1/me/devices/${b.deviceId}`, { name: 'Mine' })).status, 404);
    assert.equal((await api(h, an, `/api/v1/me/devices/${b.deviceId}/revoke`, {})).status, 404);
    assert.equal((await api(h, an, '/api/v1/me/devices/nothex/revoke', {})).status, 404);
    assert.equal(deviceRow(h, b.deviceId).name, 'May B');
    assert.equal(deviceRow(h, b.deviceId).revoked_at, null);
    // own device: rename (checked), then revoke ends it at once
    for (const bad of ['', 'x'.repeat(33), '<x>', 7]) {
      const r = await patch(h, an, `/api/v1/me/devices/${a.deviceId}`, { name: bad });
      assert.equal(r.status, 422, String(bad));
      assert.equal((await errOf(r)).code, 'name_invalid');
    }
    assert.equal((await patch(h, an, `/api/v1/me/devices/${a.deviceId}`, { name: '  Máy  bàn ' })).status, 204);
    assert.equal(deviceRow(h, a.deviceId).name, 'Máy bàn');
    assert.equal((await sendAgents(h.url, a.token, pkt())).status, 200);
    st = await openStream(h.url, an.cookie, { watch: a.islandId });
    await st.until((e) => e.event === 'island' && e.data.agents.length === 1);
    assert.equal((await api(h, an, `/api/v1/me/devices/${a.deviceId}/revoke`, {})).status, 204);
    assert.ok(await st.until((e) => e.event === 'island' && e.data.agents.length === 0));
    assert.equal((await sendAgents(h.url, a.token, pkt({ seq: 2 }))).status, 401);
    assert.equal((await api(h, an, `/api/v1/me/devices/${a.deviceId}/revoke`, {})).status, 404, 'already revoked');
    assert.equal((await patch(h, an, `/api/v1/me/devices/${a.deviceId}`, { name: 'Again' })).status, 404);
    const rows = audit(h, 'device_revoked');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].target, 'device:' + a.deviceId);
  } finally { if (st) st.close(); await h.close(); }
});

test('the forms rename and revoke a device and rename the island, then go back to /me', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, login, 'May A');
    let r = await form(h, login, '/me/island', { name: 'Đảo Nắng', color: '#e76f51' });
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), '/me');
    assert.equal(h.hub.db.getIsland(login.islandId).name, 'Đảo Nắng');
    assert.equal(h.hub.db.getIsland(login.islandId).color, '#e76f51');
    // post-redirect-get: a refused value goes back to /me with a one-shot notice; the GET shows it
    const shown = async (res) => {
      assert.equal(res.status, 302);
      assert.equal(res.headers.get('location'), '/me');
      const flash = res.headers.getSetCookie()[0].split(';')[0];
      return (await fetch(h.url + '/me', { headers: { cookie: `${login.cookie}; ${flash}` } })).text();
    };
    r = await form(h, login, '/me/island', { name: '<b>' });
    assert.deepEqual(flashOf(r), { k: 'error', code: 'name_invalid', device: false, noIsland: false,
      reason: 'bad_chars', value: '<b>' });
    const page = await shown(r);
    assert.ok(!page.includes('<b>'), 'the bad value is escaped');
    assert.ok(page.includes('&lt;b&gt;'));
    // a refused device rename names the machine error and leaves the island field alone
    const islandName = h.hub.db.getIsland(login.islandId).name;
    r = await form(h, login, '/me/devices/rename', { device_id: a.deviceId, name: 'y'.repeat(33) });
    const bad = await shown(r);
    assert.ok(bad.includes('Machine names have at most 32 characters.'));
    assert.ok(!bad.includes('Names have at most 24 characters.'));
    assert.match(bad, new RegExp(`name="name" value="${islandName}" maxlength="24"`));
    assert.ok(!bad.includes('value="' + 'y'.repeat(33) + '" maxlength="24"'));
    assert.equal(deviceRow(h, a.deviceId).name, 'May A');
    assert.equal((await form(h, login, '/me/devices/rename', { device_id: a.deviceId, name: 'Bàn làm việc' })).status, 302);
    assert.equal(deviceRow(h, a.deviceId).name, 'Bàn làm việc');
    assert.equal((await form(h, login, '/me/devices/revoke', { device_id: a.deviceId })).status, 302);
    assert.notEqual(deviceRow(h, a.deviceId).revoked_at, null);
  } finally { await h.close(); }
});

test('delete with the wrong confirm text is refused and deletes nothing', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const userId = userIdOf(h, login.islandId);
    const name = h.hub.db.getIsland(login.islandId).name;
    for (const confirm of ['', 'wrong', name.toUpperCase() + 'x', undefined, 5]) {
      const r = await api(h, login, '/api/v1/me/delete', { confirm });
      assert.equal(r.status, 422, String(confirm));
      assert.equal((await errOf(r)).code, 'confirm_mismatch');
    }
    const r = await form(h, login, '/me/delete', { confirm: 'nope' });
    assert.equal(r.status, 302, 'back to the confirm step (post-redirect-get)');
    assert.equal(r.headers.get('location'), '/me/delete');
    assert.deepEqual(flashOf(r), { k: 'error', code: 'confirm_mismatch' });
    assert.ok(h.hub.db.getUserById(userId));
    assert.ok(h.hub.db.getIsland(login.islandId));
    assert.equal(audit(h, 'account_removed').length, 0);
    const pg = await fetch(h.url + '/me/delete', { headers: { cookie: login.cookie } });
    assert.equal(pg.status, 200);
    assert.ok((await pg.text()).includes('name="confirm"'));
    assert.equal((await fetch(h.url + '/me/delete', { redirect: 'manual' })).status, 302);
  } finally { await h.close(); }
});

test('delete removes the island from every list stream and ends the user’s streams', async () => {
  const h = await startDevHub({ deps: fastStreams });
  let mine;
  let theirs;
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, an, 'May A');
    await sendAgents(h.url, a.token, pkt());
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    theirs = await openStream(h.url, bo.cookie);
    await theirs.until((e) => e.event === 'world');
    mine = await openStream(h.url, an.cookie);
    await mine.until((e) => e.event === 'world');
    const userId = userIdOf(h, a.islandId);
    const name = h.hub.db.getIsland(a.islandId).name;
    const r = await api(h, an, '/api/v1/me/delete', { confirm: ` ${name.toLowerCase()} ` });
    assert.equal(r.status, 204);
    assert.match(r.headers.getSetCookie().join(';'), /tr_sess=;.*Max-Age=0/);
    assert.ok(await theirs.until((e) => e.event === 'world.patch' && e.data.rm.includes(a.islandId)));
    await mine.done;
    assert.equal(h.hub.db.getUserById(userId), undefined);
    assert.equal(h.hub.db.getIsland(a.islandId), undefined);
    assert.equal(h.hub.live.has(a.islandId), false);
    assert.equal((await sendAgents(h.url, a.token, pkt({ seq: 2 }))).status, 401);
    assert.equal((await meRes(h, an)).status, 401);
    assert.equal(audit(h, 'account_removed').length, 1);
    await assert.rejects(devLogin(h.url, 'an@example.com', 'An'), /403/);
    h.clock.advance(7 * DAY + 1);
    assert.ok((await devLogin(h.url, 'an@example.com', 'An')).cookie);
  } finally { if (mine) mine.close(); if (theirs) theirs.close(); await h.close(); }
});

test('the delete form signs out and shows the goodbye page', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const name = h.hub.db.getIsland(login.islandId).name;
    const r = await form(h, login, '/me/delete', { confirm: name });
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), '/me/left');
    assert.match(r.headers.getSetCookie().join(';'), /tr_sess=;.*Max-Age=0/);
    assert.equal(flashOf(r).k, 'account_deleted');
    assert.equal(h.hub.db.getIsland(login.islandId), undefined);
  } finally { await h.close(); }
});

test('a notice is stored, pushed on the open stream and listed until read', async () => {
  const h = await startDevHub();
  let st;
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    st = await openStream(h.url, login.cookie);
    await st.until((e) => e.event === 'world');
    await pairDeviceNamed(h, login, 'May <A>'); // pairing calls ctx.notify(device_added)
    const pushed = await st.until((e) => e.event === 'notice');
    assert.equal(pushed.data.kind, 'device_added');
    assert.deepEqual(pushed.data.data, { name: 'May <A>' });
    let me = await getMe(h, login);
    assert.equal(me.notices.length, 1);
    assert.deepEqual(me.notices[0], { id: pushed.data.id, kind: 'device_added', data: { name: 'May <A>' }, at: h.clock.t });
    assert.deepEqual((await getMe(h, bo)).notices, []);
    // another user's read changes nothing; bad bodies are refused
    assert.equal((await api(h, bo, '/api/v1/me/notices/read', { ids: [pushed.data.id] })).status, 204);
    assert.equal((await getMe(h, login)).notices.length, 1);
    assert.equal((await api(h, login, '/api/v1/me/notices/read', { ids: 'all' })).status, 422);
    for (const ids of [['1'], [1.5], [-1], [null], [{}]]) {
      assert.equal((await api(h, login, '/api/v1/me/notices/read', { ids })).status, 422, JSON.stringify(ids));
    }
    const html = await (await fetch(h.url + '/me', { headers: { cookie: login.cookie } })).text();
    assert.ok(html.includes('May &lt;A&gt;') && !html.includes('May <A>'));
    assert.equal((await api(h, login, '/api/v1/me/notices/read', { ids: [pushed.data.id] })).status, 204);
    me = await getMe(h, login);
    assert.deepEqual(me.notices, []);
    // stored without a stream too, and only for a user that exists
    assert.ok(h.hub.ctx.notify(userIdOf(h, login.islandId), 'island_renamed', { name: 'X' }));
    assert.equal(h.hub.ctx.notify(999999, 'island_renamed', {}), null);
    assert.equal((await getMe(h, login)).notices.length, 1);
    assert.equal((await form(h, login, '/me/notices/read', { ids: String((await getMe(h, login)).notices[0].id) })).status, 302);
    assert.deepEqual((await getMe(h, login)).notices, []);
  } finally { if (st) st.close(); await h.close(); }
});

test('removalAt appears only in the last 7 days', async () => {
  const h = await startDevHub({ deps: { touchMs: 3600_000 } });
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, an, 'May A'); // a paired island follows the 60-day rule
    assert.equal((await sendAgents(h.url, a.token, pkt())).status, 200);
    await devLogin(h.url, 'bo@example.com', 'Bo'); // never paired: the 14-day rule
    assert.equal((await getMe(h, an)).island.removalAt, undefined);
    h.clock.advance(6 * DAY);
    assert.equal((await getMe(h, await devLogin(h.url, 'bo@example.com', 'Bo'))).island.removalAt, undefined);
    h.clock.advance(2 * DAY); // day 8: Bo's island goes on day 14
    const boMe = await getMe(h, await devLogin(h.url, 'bo@example.com', 'Bo'));
    assert.equal(boMe.island.removalAt, NOW + 14 * DAY);
    h.clock.t = NOW + 52 * DAY;
    assert.equal((await getMe(h, await devLogin(h.url, 'an@example.com', 'An'))).island.removalAt, undefined);
    h.clock.t = NOW + 54 * DAY;
    assert.equal((await getMe(h, await devLogin(h.url, 'an@example.com', 'An'))).island.removalAt, NOW + 60 * DAY);
  } finally { await h.close(); }
});

test('no response of /api/v1/me contains another user’s email or name', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an.secret@example.com', 'Anne Secretname');
    const a = await pairDevice(h.url, an, 'May A');
    await sendAgents(h.url, a.token, pkt());
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    await pairDevice(h.url, bo, 'May B');
    h.hub.ctx.notify(userIdOf(h, a.islandId), 'device_added', { name: 'May A' });
    const texts = [await (await meRes(h, bo)).text(), await (await fetch(h.url + '/me', { headers: { cookie: bo.cookie } })).text()];
    for (const t of texts) {
      assert.ok(!/an\.secret|Secretname|Anne/.test(t), t.slice(0, 200));
      assert.ok(!t.includes(a.deviceId));
    }
    assert.ok(!(await (await meRes(h, bo)).text()).includes('bo@example.com'), 'no email in the API at all');
  } finally { await h.close(); }
});

test('the /me page has no script and escapes every value', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDeviceNamed(h, login, '<img src=x>');
    await api(h, login, '/api/v1/me/private', { on: true });
    const r = await fetch(h.url + '/me', { headers: { cookie: login.cookie } });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-security-policy'), /default-src 'none'/);
    const html = await r.text();
    assert.ok(!/<script/i.test(html));
    assert.ok(!html.includes('<img src=x>'));
    assert.ok(html.includes('&lt;img src=x&gt;'));
    assert.equal((html.match(/name="color"/g) || []).length, 8);
    // revoke goes through its confirm page (GET /me/devices/revoke), which holds the form
    assert.ok(html.includes(`href="/me/devices/revoke?device_id=${a.deviceId}"`));
    for (const action of ['/me/island', '/me/private', '/me/devices/rename']) {
      assert.ok(html.includes(`action="${action}"`), action);
    }
    assert.ok(html.includes('href="/me/delete"'));
    assert.ok(html.includes(a.deviceId));
    assert.equal((await fetch(h.url + '/me', { redirect: 'manual' })).status, 302);
    // a waitlisted user gets a page too
    const w = await startDevHub({ env: { HUB_MAX_ISLANDS: '1' } });
    try {
      await devLogin(w.url, 'an@example.com', 'An');
      const bo = await devLogin(w.url, 'bo@example.com', 'Bo');
      const p = await fetch(w.url + '/me', { headers: { cookie: bo.cookie } });
      assert.equal(p.status, 200);
      assert.match(await p.text(), /waitlist/i);
    } finally { await w.close(); }
  } finally { await h.close(); }
});

test('the old owner-only remove route is gone; admins delete through /api/v1/admin', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const member = await devLogin(h.url, 'an@example.com', 'An');
    const r = await api(h, boss, `/api/owner/islands/${member.islandId}/remove`, {});
    assert.equal(r.status, 404);
    assert.ok(h.hub.db.getIsland(member.islandId), 'the island is still there');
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

test('the old /api/me routes are gone', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    assert.equal((await fetch(h.url + '/api/me', { headers: { cookie: login.cookie } })).status, 404);
    assert.equal((await api(h, login, '/api/me/island', { name: 'Old Way' })).status, 404);
    assert.equal((await form(h, login, '/me/leave')).status, 404);
    const leave = await fetch(h.url + '/me/leave', { headers: { cookie: login.cookie }, redirect: 'manual' });
    assert.equal(leave.headers.get('location'), '/me/delete');
    assert.ok(h.hub.db.getIsland(login.islandId));
  } finally { await h.close(); }
});

// QA H-22: the colour the owner picks is in the island's list row (hub/live.js), for every member: at sign-up, after
// a PATCH or the /me form, and after a restart. A refused colour changes nothing.
test('the island colour reaches the list row others see, from every path that sets it', async () => {
  const { createRequire } = await import('node:module');
  const { ISLAND_COLORS } = createRequire(import.meta.url)('../hub/members.js');
  const { createHub } = createRequire(import.meta.url)('../hub/server.js');
  const h = await startDevHub({ deps: fastStreams });
  let s;
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const row = () => h.hub.live.row(an.islandId);
    assert.equal(row()[4], h.hub.db.getIsland(an.islandId).color, 'the colour given at sign-up');
    assert.ok(ISLAND_COLORS.includes(row()[4]));
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    s = await openStream(h.url, bo.cookie);
    await s.until((e) => e.event === 'world');
    assert.equal((await patch(h, an, '/api/v1/me/island', { color: '#7b6cd9' })).status, 200);
    assert.equal(row()[4], '#7b6cd9');
    // another member's list gets it in a world.patch row
    assert.ok(await s.until((e) => e.event === 'world.patch' &&
      e.data.up.some((x) => x[0] === an.islandId && x[4] === '#7b6cd9')));
    assert.equal((await patch(h, an, '/api/v1/me/island', { color: '#000000' })).status, 422);
    assert.equal(row()[4], '#7b6cd9', 'a refused colour changes nothing');
    const r = await form(h, an, '/me/island', { name: h.hub.db.getIsland(an.islandId).name, color: '#e9c46a' });
    assert.equal(r.status, 302);
    assert.equal(row()[4], '#e9c46a');
    // a restart loads it from the database
    const again = createHub(h.config, { now: () => h.clock.t, log: () => {} });
    try { assert.equal(again.live.row(an.islandId)[4], '#e9c46a'); } finally { await again.close(); }
  } finally { if (s) s.close(); await h.close(); }
});
