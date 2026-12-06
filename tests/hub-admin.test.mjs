import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { startDevHub, devLogin, pairDevice, sendAgents, openStream, flashOf } from './hub-helpers.mjs';

const DAY = 24 * 3600 * 1000;
const K1 = 'a1b2c3d4e5f60718';
const pkt = (extra = {}) => ({ v: 1, seq: 1, agents: [{ key: K1, state: 'thinking' }], ...extra });
// A signed-in JSON call with Origin + CSRF (method defaults to POST).
const call = (h, login, method, p, body, headers = {}) => fetch(h.url + p, {
  method,
  headers: {
    'content-type': 'application/json', ...(login ? { cookie: login.cookie, 'x-csrf-token': login.csrf } : {}),
    origin: h.url, ...headers,
  },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const post = (h, login, p, body = {}, headers) => call(h, login, 'POST', p, body, headers);
const get = (h, login, p, headers) => call(h, login, 'GET', p, undefined, headers);
const getOk = async (h, login, p) => {
  const r = await get(h, login, p);
  assert.equal(r.status, 200, p);
  return r.json();
};
const getMe = (h, login) => getOk(h, login, '/api/v1/me');
const audit = (h, action) => h.hub.db.listAudit({ limit: 1000 }).filter((a) => a.action === action);
const userIdOf = (h, islandId) => h.hub.db.getIsland(islandId).user_id;
// streams.js timers 50x faster, so the 5 s list patch comes within ~100 ms.
const fastStreams = { streamTimers: { setInterval: (fn, ms) => setInterval(fn, Math.max(1, ms / 50)), clearInterval } };
// An account (and its island through ensure) made straight in the database: dev sign-in is capped at 5 new accounts
// per IP a day.
function makeUser(h, email) {
  const user = h.hub.db.createUser({ googleSub: 'x:' + email, email, accountSecretEnc: Buffer.from('x'), now: h.clock.t });
  const r = h.hub.ctx.ensure(user);
  return { user, islandId: r.island ? r.island.id : null };
}
const report = (h, login, id, body = { reason: 'name' }, headers) => post(h, login, `/api/v1/islands/${id}/report`, body, headers);

const FAKE_ISLAND = 'a'.repeat(16);
const ADMIN_ROUTES = [
  ['GET', '/api/v1/admin/islands'],
  ['POST', `/api/v1/admin/islands/${FAKE_ISLAND}/hide`],
  ['POST', `/api/v1/admin/islands/${FAKE_ISLAND}/unhide`],
  ['POST', `/api/v1/admin/islands/${FAKE_ISLAND}/rename`],
  ['POST', `/api/v1/admin/islands/${FAKE_ISLAND}/delete`],
  ['GET', '/api/v1/admin/users'],
  ['POST', '/api/v1/admin/users/99999/ban'],
  ['POST', '/api/v1/admin/users/99999/unban'],
  ['GET', '/api/v1/admin/reports'],
  ['POST', '/api/v1/admin/reports/99999/resolve'],
  ['GET', '/api/v1/admin/audit'],
];

test('every admin route is 403 for a member and 401 signed out', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    for (const [method, p] of ADMIN_ROUTES) {
      const body = method === 'POST' ? { reason: 'x' } : undefined;
      assert.equal((await call(h, null, method, p, body)).status, 401, `${method} ${p} signed out`);
      assert.equal((await call(h, an, method, p, body)).status, 403, `${method} ${p} member`);
      // a bearer token is refused on a browser route, even next to an admin cookie
      assert.equal((await call(h, boss, method, p, body, { authorization: 'Bearer x' })).status, 401, `${method} ${p}`);
      const ok = await call(h, boss, method, p, body);
      assert.ok(ok.status !== 401 && ok.status !== 403, `${method} ${p} admin: ${ok.status}`);
      if (method === 'POST') {
        assert.equal((await call(h, boss, method, p, body, { 'x-csrf-token': 'nope' })).status, 403, `${p} csrf`);
        assert.equal((await call(h, boss, method, p, body, { origin: 'https://evil.example.com' })).status, 403);
      } else {
        assert.equal(ok.headers.get('cache-control'), 'no-store');
      }
    }
    // the page: signed out goes to sign-in, a member is refused
    const out = await fetch(h.url + '/admin', { redirect: 'manual' });
    assert.equal(out.status, 302);
    assert.equal(out.headers.get('location'), '/auth/login');
    assert.equal((await fetch(h.url + '/admin', { headers: { cookie: an.cookie } })).status, 403);
    assert.equal((await fetch(h.url + '/admin', { headers: { cookie: boss.cookie } })).status, 200);
  } finally { await h.close(); }
});

test('hide removes the island from lists within one patch; its watchers get unavailable', async () => {
  const h = await startDevHub({ deps: fastStreams });
  const streams = [];
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    const a = await pairDevice(h.url, an, 'May A');
    await sendAgents(h.url, a.token, pkt());
    const list = await openStream(h.url, bo.cookie);
    const watch = await openStream(h.url, bo.cookie, { watch: an.islandId });
    streams.push(list, watch);
    await list.until((e) => e.event === 'world');
    await watch.until((e) => e.event === 'island' && e.data.state === 'online');
    const r = await post(h, boss, `/api/v1/admin/islands/${an.islandId}/hide`, { reason: 'rude sign' });
    assert.equal(r.status, 204);
    await watch.until((e) => e.event === 'island' && e.data.state === 'unavailable');
    await list.until((e) => e.event === 'world.patch' && e.data.rm.includes(an.islandId));
    assert.equal(h.hub.live.row(an.islandId), null);
    const isl = h.hub.db.getIsland(an.islandId);
    assert.equal(isl.hidden_reason, 'rude sign');
    assert.ok(isl.hidden_at != null);
    // the watcher cannot switch back to it; a hidden island answers as missing
    const hello = watch.events.find((e) => e.event === 'hello');
    const sw = await post(h, bo, '/api/v1/watch', { sid: hello.data.sid, island: an.islandId });
    assert.equal(sw.status, 404);
    // the owner got a notice; the admin list shows it hidden
    const me = await getMe(h, an);
    assert.ok(me.notices.some((n) => n.kind === 'island_hidden'));
    const islands = await getOk(h, boss, '/api/v1/admin/islands?q=' + an.islandId);
    assert.equal(islands.items.length, 1);
    assert.equal(islands.items[0].hidden, true);
    assert.equal(islands.items[0].hiddenReason, 'rude sign');
    assert.equal(islands.items[0].owner.email, 'an@example.com');
    assert.equal(islands.items[0].devices, 1);
    // a reason is required
    assert.equal((await post(h, boss, `/api/v1/admin/islands/${an.islandId}/hide`, {})).status, 422);
    // unhide brings it back and tells the owner
    assert.equal((await post(h, boss, `/api/v1/admin/islands/${an.islandId}/unhide`)).status, 204);
    assert.notEqual(h.hub.live.row(an.islandId), null);
    assert.equal(h.hub.db.getIsland(an.islandId).hidden_at, null);
    assert.ok((await getMe(h, an)).notices.some((n) => n.kind === 'island_unhidden'));
    assert.equal((await post(h, boss, `/api/v1/admin/islands/${FAKE_ISLAND}/hide`, { reason: 'x' })).status, 404);
  } finally { streams.forEach((s) => s.close()); await h.close(); }
});

test('the owner of a hidden island still opens it and sees the reason on /me', async () => {
  const h = await startDevHub({ deps: fastStreams });
  const streams = [];
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, an, 'May A');
    await sendAgents(h.url, a.token, pkt());
    assert.equal((await post(h, boss, `/api/v1/admin/islands/${an.islandId}/hide`, { reason: '<b>rude</b> sign' }))
      .status, 204);
    // the machine still sends; the owner opens the island and sees its agents
    assert.equal((await sendAgents(h.url, a.token, pkt({ seq: 2 }))).status, 200);
    const own = await openStream(h.url, an.cookie, { watch: an.islandId });
    streams.push(own);
    const f = await own.until((e) => e.event === 'island');
    assert.equal(f.data.state, 'online');
    assert.deepEqual(f.data.agents.map((x) => x.key), [K1]);
    // and can switch to it from the list
    const list = await openStream(h.url, an.cookie);
    streams.push(list);
    const hello = await list.until((e) => e.event === 'hello');
    assert.equal((await post(h, an, '/api/v1/watch', { sid: hello.data.sid, island: an.islandId })).status, 204);
    await list.until((e) => e.event === 'island' && e.data.state === 'online');
    // a stranger still gets unavailable
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    const other = await openStream(h.url, bo.cookie, { watch: an.islandId });
    streams.push(other);
    assert.equal((await other.until((e) => e.event === 'island')).data.state, 'unavailable');
    // /api/v1/me and /me show the reason, escaped
    const me = await getMe(h, an);
    assert.equal(me.island.hidden, true);
    assert.equal(me.island.hiddenReason, '<b>rude</b> sign');
    const page = await (await fetch(h.url + '/me', { headers: { cookie: an.cookie } })).text();
    assert.ok(page.includes('&lt;b&gt;rude&lt;/b&gt; sign'));
    assert.ok(!page.includes('<b>rude</b>'));
  } finally { streams.forEach((s) => s.close()); await h.close(); }
});

test('admin rename gives a pool name and holds the old one', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const before = h.hub.db.getIsland(an.islandId);
    const r = await post(h, boss, `/api/v1/admin/islands/${an.islandId}/rename`);
    assert.equal(r.status, 200);
    const body = await r.json();
    const after = h.hub.db.getIsland(an.islandId);
    assert.equal(body.name, after.name);
    assert.notEqual(after.name_key, before.name_key);
    assert.ok(h.hub.db.raw.prepare('SELECT 1 FROM name_pool WHERE name_key=?').get(after.name_key), 'a pool name');
    // held 7 days, against the owner too
    const sub = h.hub.ctx.members.subHash(h.hub.db.getUserById(before.user_id).google_sub);
    assert.equal(h.hub.db.isHeld(before.name_key, h.clock.t + 7 * DAY - 1, sub), true);
    assert.equal(h.hub.db.isHeld(before.name_key, h.clock.t + 7 * DAY, null), false);
    assert.equal(h.hub.live.row(an.islandId)[1], after.name);
    const me = await getMe(h, an);
    assert.equal(me.limits.renamesLeft, 3, 'an admin rename does not use the owner\'s renames');
    const n = me.notices.find((x) => x.kind === 'island_renamed');
    assert.deepEqual(n.data, { name: after.name });
    const back = await call(h, an, 'PATCH', '/api/v1/me/island', { name: before.name });
    assert.equal(back.status, 409);
    assert.equal((await back.json()).error.code, 'name_held');
  } finally { await h.close(); }
});

test('admin delete: the owner gets a fresh default island on their next visit and a notice', async () => {
  const h = await startDevHub({ deps: fastStreams });
  let list;
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, an, 'May A');
    await sendAgents(h.url, a.token, pkt());
    list = await openStream(h.url, boss.cookie);
    await list.until((e) => e.event === 'world');
    assert.equal((await post(h, boss, `/api/v1/admin/islands/${an.islandId}/delete`)).status, 204);
    await list.until((e) => e.event === 'world.patch' && e.data.rm.includes(an.islandId));
    assert.equal(h.hub.db.getIsland(an.islandId), undefined);
    assert.equal((await sendAgents(h.url, a.token, pkt({ seq: 2 }))).status, 401);
    const me = await getMe(h, an); // same session: the account is kept
    assert.ok(me.island && me.island.id !== an.islandId);
    assert.ok(me.notices.some((n) => n.kind === 'island_deleted'));
    const rows = audit(h, 'island_removed');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].actor_id, userIdOf(h, (await getMe(h, boss)).island.id));
    assert.equal((await post(h, boss, `/api/v1/admin/islands/${an.islandId}/delete`)).status, 404);
  } finally { if (list) list.close(); await h.close(); }
});

test('admin delete on a full hub keeps the place for the owner, not the oldest waiter', async () => {
  const h = await startDevHub({ env: { HUB_MAX_ISLANDS: '2' } });
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const w = makeUser(h, 'w@example.com');
    assert.equal(w.islandId, null);
    assert.equal(h.hub.db.waitPosition(w.user.id), 1);
    assert.equal((await post(h, boss, `/api/v1/admin/islands/${an.islandId}/delete`)).status, 204);
    await new Promise((res) => setImmediate(res)); // the prompt grant step has run
    assert.equal(h.hub.ctx.reaper.runOnce(h.clock.t).granted, 0, 'the hourly run gives nothing away either');
    const me = await getMe(h, an);
    assert.ok(me.island && me.island.id !== an.islandId, 'the owner gets a new island on the next visit');
    assert.equal(me.waitlist, null);
    assert.equal(h.hub.db.waitPosition(w.user.id), 1, 'the waiter is still waiting');
    assert.equal(h.hub.db.countIslands(), 2);
  } finally { await h.close(); }
});

test('ban: sessions gone, streams closed, devices 401, island hidden, sign-in refused', async () => {
  const h = await startDevHub();
  let st;
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, an, 'May A');
    await sendAgents(h.url, a.token, pkt());
    st = await openStream(h.url, an.cookie);
    await st.until((e) => e.event === 'world');
    const uid = userIdOf(h, an.islandId);
    assert.equal((await post(h, boss, `/api/v1/admin/users/${uid}/ban`, {})).status, 422, 'a reason is required');
    assert.equal((await post(h, boss, `/api/v1/admin/users/${uid}/ban`, { reason: 'spam' })).status, 204);
    await st.done; // the stream was closed
    assert.equal((await get(h, an, '/api/v1/me')).status, 401);
    assert.equal(h.hub.db.raw.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id=?').get(uid).n, 0);
    assert.equal((await sendAgents(h.url, a.token, pkt({ seq: 2 }))).status, 401);
    assert.equal(h.hub.db.getIsland(an.islandId).hidden_reason, 'banned');
    assert.equal(h.hub.live.row(an.islandId), null);
    await assert.rejects(devLogin(h.url, 'an@example.com', 'An'), /403/);
    const users = await getOk(h, boss, '/api/v1/admin/users?q=an@');
    assert.equal(users.items[0].banned, true);
    assert.equal((await post(h, boss, '/api/v1/admin/users/99999/ban', { reason: 'x' })).status, 404);
  } finally { if (st) st.close(); await h.close(); }
});

test('unban lets the same Google account sign in again', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const uid = userIdOf(h, an.islandId);
    assert.equal((await post(h, boss, `/api/v1/admin/users/${uid}/ban`, { reason: 'spam' })).status, 204);
    await assert.rejects(devLogin(h.url, 'an@example.com', 'An'), /403/);
    assert.equal((await post(h, boss, `/api/v1/admin/users/${uid}/unban`)).status, 204);
    const again = await devLogin(h.url, 'an@example.com', 'An');
    assert.equal(again.islandId, an.islandId);
    assert.equal(h.hub.db.getIsland(an.islandId).hidden_at, null, 'a ban\'s hiding is lifted with it');
    assert.notEqual(h.hub.live.row(an.islandId), null);
    assert.equal((await post(h, boss, `/api/v1/admin/users/${uid}/unban`)).status, 404, 'not banned any more');
    // an island hidden by an admin for its own reason stays hidden after a ban is lifted
    assert.equal((await post(h, boss, `/api/v1/admin/islands/${an.islandId}/hide`, { reason: 'sign' })).status, 204);
    assert.equal((await post(h, boss, `/api/v1/admin/users/${uid}/ban`, { reason: 'spam' })).status, 204);
    assert.equal((await post(h, boss, `/api/v1/admin/users/${uid}/unban`)).status, 204);
    assert.equal(h.hub.db.getIsland(an.islandId).hidden_reason, 'sign');
  } finally { await h.close(); }
});

test('an admin cannot ban, hide or delete another admin', async () => {
  const h = await startDevHub({ env: { HUB_OWNER_EMAILS: 'boss@example.com,vice@example.com' } });
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const vice = await devLogin(h.url, 'vice@example.com', 'Vice');
    const vid = userIdOf(h, vice.islandId);
    for (const [p, body] of [[`/api/v1/admin/users/${vid}/ban`, { reason: 'x' }],
      [`/api/v1/admin/islands/${vice.islandId}/hide`, { reason: 'x' }], [`/api/v1/admin/islands/${vice.islandId}/delete`, {}],
      [`/api/v1/admin/users/${userIdOf(h, boss.islandId)}/ban`, { reason: 'x' }]]) {
      const r = await post(h, boss, p, body);
      assert.equal(r.status, 403, p);
    }
    assert.equal(h.hub.db.getIsland(vice.islandId).hidden_at, null);
    assert.equal(h.hub.ctx.members.blocked('dev:vice@example.com'), null);
    assert.equal(audit(h, 'island_hidden').length, 0);
  } finally { await h.close(); }
});

test('removing an email from HUB_OWNER_EMAILS and restarting makes that user a member', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-admin-'));
  const env = { HUB_DB: path.join(dir, 'hub.sqlite'), HUB_SECRET_KEY: crypto.randomBytes(32).toString('base64') };
  try {
    let h = await startDevHub({ env: { ...env, HUB_OWNER_EMAILS: 'boss@example.com,vice@example.com' } });
    let vice;
    try {
      vice = await devLogin(h.url, 'vice@example.com', 'Vice');
      assert.equal((await get(h, vice, '/api/v1/admin/users')).status, 200);
    } finally { await h.close(); }
    h = await startDevHub({ env: { ...env, HUB_OWNER_EMAILS: 'boss@example.com' } });
    try {
      assert.equal((await get(h, vice, '/api/v1/me')).status, 200, 'the session survived the restart');
      assert.equal((await get(h, vice, '/api/v1/admin/users')).status, 403);
      assert.equal((await getMe(h, vice)).role, 'member');
    } finally { await h.close(); }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a report is stored once a day per reporter and island; the 11th in a day is 429', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const others = Array.from({ length: 11 }, (_, i) => makeUser(h, `o${i}@example.com`).islandId);
    assert.equal((await report(h, an, others[0], { reason: 'sign', note: 'rude sign' })).status, 204);
    const dup = await report(h, an, others[0], { reason: 'abuse' });
    assert.equal(dup.status, 409, 'a repeat says so and stores nothing');
    assert.equal((await dup.json()).error.code, 'already_reported');
    const rows = () => h.hub.db.raw.prepare('SELECT * FROM reports ORDER BY id').all();
    assert.equal(rows().length, 1);
    assert.equal(rows()[0].reason, 'sign');
    assert.equal(rows()[0].note, 'rude sign');
    for (let i = 1; i < 10; i++) assert.equal((await report(h, an, others[i])).status, 204, 'report ' + i);
    const r = await report(h, an, others[10]);
    assert.equal(r.status, 429);
    assert.ok(Number(r.headers.get('retry-after')) >= 1);
    assert.equal(rows().length, 10);
    assert.equal((await report(h, an, others[3])).status, 409, 'a repeat at the cap is still a repeat');
    assert.equal(rows().length, 10);
    // the next UTC day: the same island can be reported again
    h.clock.advance(DAY - (h.clock.t % DAY) + 1000); // within the session's life
    assert.equal((await report(h, an, others[0])).status, 204);
    assert.equal(rows().length, 11);
  } finally { await h.close(); }
});

test('L5: reports are capped per IP (an IPv6 /64) too: 20 a UTC day, whichever accounts send them', async () => {
  const h = await startDevHub({ env: { HUB_TRUST_PROXY: 'cloudflare' } });
  try {
    const bots = [];
    for (let i = 0; i < 3; i++) bots.push(await devLogin(h.url, `bot${i}@example.com`));
    const targets = Array.from({ length: 22 }, (_, i) => makeUser(h, `t${i}@example.com`).islandId);
    const at = (n) => ({ 'cf-connecting-ip': `2001:db8:9:9::${n}` }); // one /64, a new address each time
    // 3 accounts on one network, each under its own 10 a day: the network's 21st report is refused
    for (let i = 0; i < 20; i++) {
      assert.equal((await report(h, bots[i % 3], targets[i], undefined, at(i + 1))).status, 204, 'report ' + (i + 1));
    }
    const r = await report(h, bots[2], targets[20], undefined, at(99));
    assert.equal(r.status, 429);
    assert.equal((await r.json()).error.code, 'rate_limited');
    assert.ok(Number(r.headers.get('retry-after')) >= 1);
    assert.equal(h.hub.db.raw.prepare('SELECT COUNT(*) AS n FROM reports').get().n, 20);
    // a repeat still answers as a repeat; another network is not limited
    assert.equal((await report(h, bots[0], targets[0], undefined, at(5))).status, 409);
    assert.equal((await report(h, bots[2], targets[20], undefined, { 'cf-connecting-ip': '198.51.100.4' })).status, 204);
    // the next UTC day the network may report again
    h.clock.advance(DAY - (h.clock.t % DAY) + 1000);
    assert.equal((await report(h, bots[1], targets[21], undefined, at(7))).status, 204);
  } finally { await h.close(); }
});

test('reporting your own island is 422; a note over 280 characters is 422', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const other = makeUser(h, 'o@example.com').islandId;
    assert.equal((await report(h, an, an.islandId)).status, 422);
    assert.equal((await report(h, an, other, { reason: 'name', note: 'x'.repeat(281) })).status, 422);
    assert.equal((await report(h, an, other, { reason: 'nope' })).status, 422);
    assert.equal((await report(h, an, other, { reason: 'name', note: 5 })).status, 422);
    assert.equal((await report(h, an, FAKE_ISLAND)).status, 404);
    assert.equal((await report(h, null, other)).status, 401);
    assert.equal((await report(h, an, other, { reason: 'name' }, { 'x-csrf-token': 'bad' })).status, 403);
    assert.equal((await report(h, an, other, { reason: 'name' }, { authorization: 'Bearer x' })).status, 401);
    assert.equal(h.hub.db.raw.prepare('SELECT COUNT(*) AS n FROM reports').get().n, 0);
    assert.equal((await report(h, an, other, { reason: 'other', note: 'x'.repeat(280) })).status, 204);
    // a hidden island cannot be reported (it answers as missing)
    assert.equal((await post(h, boss, `/api/v1/admin/islands/${other}/hide`, { reason: 'x' })).status, 204);
    const third = makeUser(h, 'p@example.com').islandId;
    assert.equal((await post(h, boss, `/api/v1/admin/islands/${third}/hide`, { reason: 'x' })).status, 204);
    assert.equal((await report(h, an, third)).status, 404);
    // the admin sees the open report and resolves it
    const list = await getOk(h, boss, '/api/v1/admin/reports?open=1');
    assert.equal(list.items.length, 1);
    const item = list.items[0];
    assert.equal(item.island.id, other);
    assert.equal(item.reason, 'other');
    assert.equal(item.reporterId, userIdOf(h, an.islandId));
    assert.equal((await post(h, boss, `/api/v1/admin/reports/${item.id}/resolve`)).status, 204);
    assert.equal((await post(h, boss, `/api/v1/admin/reports/${item.id}/resolve`)).status, 404);
    assert.equal((await getOk(h, boss, '/api/v1/admin/reports?open=1')).items.length, 0);
    const all = await getOk(h, boss, '/api/v1/admin/reports');
    assert.equal(all.items[0].resolvedBy, userIdOf(h, boss.islandId));
  } finally { await h.close(); }
});

test('each admin write adds one audit row with actor, action, target and ip', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const bossId = userIdOf(h, boss.islandId);
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const uid = userIdOf(h, an.islandId);
    const other = makeUser(h, 'o@example.com').islandId;
    assert.equal((await report(h, an, other)).status, 204);
    const rid = h.hub.db.raw.prepare('SELECT id FROM reports').get().id;
    const I = `/api/v1/admin/islands/${an.islandId}`;
    const steps = [
      [`${I}/hide`, { reason: 'x' }, 'island_hidden', 'island:' + an.islandId],
      [`${I}/unhide`, {}, 'island_unhidden', 'island:' + an.islandId],
      [`${I}/rename`, {}, 'island_renamed', 'island:' + an.islandId],
      [`/api/v1/admin/reports/${rid}/resolve`, {}, 'report_resolved', 'report:' + rid],
      [`/api/v1/admin/users/${uid}/ban`, { reason: 'x' }, 'user_banned', 'user:' + uid],
      [`/api/v1/admin/users/${uid}/unban`, {}, 'user_unbanned', null],
      [`/api/v1/admin/islands/${other}/delete`, {}, 'island_removed', 'island:' + other],
    ];
    for (const [p, body, action, target] of steps) {
      const n = h.hub.db.listAudit({ limit: 1000 }).length;
      const r = await post(h, boss, p, body);
      assert.ok(r.status === 200 || r.status === 204, `${p}: ${r.status}`);
      assert.equal(h.hub.db.listAudit({ limit: 1000 }).length, n + 1, p);
      const [row] = audit(h, action).slice(0, 1);
      assert.equal(row.actor_id, bossId, action);
      if (target) assert.equal(row.target, target, action);
      else assert.match(row.target, /^sub:[0-9a-f]{64}$/);
      assert.match(row.ip, /127\.0\.0\.1/, action);
    }
    const page = await getOk(h, boss, '/api/v1/admin/audit');
    assert.equal(page.items[0].action, 'island_removed');
    assert.deepEqual(Object.keys(page.items[0]).sort(), ['action', 'actorId', 'at', 'detail', 'id', 'ip', 'target']);
  } finally { await h.close(); }
});

test('admin lists paginate with before and never return more than 200', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    for (let i = 0; i < 205; i++) makeUser(h, `u${i}@example.com`);
    const reporter = h.hub.db.getUserBySub('x:u0@example.com');
    const islands = h.hub.db.listIslands().map((x) => x.id);
    for (const id of islands.slice(1, 206)) {
      assert.equal(h.hub.db.addReport({ islandId: id, reporterId: reporter.id, reason: 'name', note: null,
        day: 1, now: h.clock.t }), 'ok');
    }
    for (let i = 0; i < 205; i++) h.hub.db.addAudit({ at: h.clock.t, action: 'test_row', target: 't' + i });
    for (const what of ['islands', 'users', 'reports', 'audit']) {
      const p1 = await getOk(h, boss, `/api/v1/admin/${what}?limit=500`);
      assert.equal(p1.items.length, 200, what);
      assert.notEqual(p1.next, null, what);
      const p2 = await getOk(h, boss, `/api/v1/admin/${what}?before=${encodeURIComponent(p1.next)}&limit=200`);
      assert.ok(p2.items.length >= 5 && p2.items.length < 200, `${what}: ${p2.items.length}`);
      const ids = new Set([...p1.items, ...p2.items].map((x) => x.id));
      assert.equal(ids.size, p1.items.length + p2.items.length, what + ': no overlap');
      assert.equal(p2.next, null, what);
      const small = await getOk(h, boss, `/api/v1/admin/${what}?limit=3`);
      assert.equal(small.items.length, 3);
      assert.equal(small.next, small.items[2].id);
    }
    assert.equal((await get(h, boss, '/api/v1/admin/users?limit=abc')).status, 200);
  } finally { await h.close(); }
});

test('the user search finds a waitlisted user with no island', async () => {
  const h = await startDevHub({ env: { HUB_MAX_ISLANDS: '1' } });
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    assert.equal(bo.islandId, null);
    const r = await getOk(h, boss, '/api/v1/admin/users?q=BO@example');
    assert.equal(r.items.length, 1);
    const u = r.items[0];
    assert.equal(u.email, 'bo@example.com');
    assert.equal(u.island, null);
    assert.equal(u.waitlist, true);
    assert.equal(u.banned, false);
    assert.equal(u.admin, false);
    const all = await getOk(h, boss, '/api/v1/admin/users');
    const me = all.items.find((x) => x.email === 'boss@example.com');
    assert.equal(me.admin, true);
    assert.equal(me.island.id, boss.islandId);
  } finally { await h.close(); }
});

test('the admin page lists islands, users and open reports, escaped; its forms act with CSRF', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const other = makeUser(h, 'o@example.com').islandId;
    assert.equal((await report(h, an, other, { reason: 'sign', note: '<script>x</script>' })).status, 204);
    const page = await fetch(h.url + '/admin', { headers: { cookie: boss.cookie } });
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
    assert.equal(page.headers.get('cache-control'), 'no-store');
    const html = await page.text();
    assert.ok(!html.includes('<script'));
    assert.ok(html.includes('&lt;script&gt;x&lt;/script&gt;'));
    assert.ok(html.includes('o@example.com'));
    assert.ok(html.includes(h.hub.db.getIsland(other).name));
    // a form hides an island; without the csrf field nothing happens
    const form = (fields) => fetch(h.url + '/admin/act', {
      method: 'POST', redirect: 'manual',
      headers: { cookie: boss.cookie, origin: h.url, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields),
    });
    assert.equal((await form({ do: 'hide', id: other, reason: 'x' })).status, 403);
    assert.equal(h.hub.db.getIsland(other).hidden_at, null);
    const ok = await form({ csrf: boss.csrf, do: 'hide', id: other, reason: 'sign' });
    assert.equal(ok.status, 302);
    assert.equal(ok.headers.get('location'), '/admin');
    assert.equal(h.hub.db.getIsland(other).hidden_reason, 'sign');
    // a refused action goes back to the page with the error (post-redirect-get)
    const bad = await form({ csrf: boss.csrf, do: 'hide', id: other, reason: '' });
    assert.equal(bad.status, 302);
    assert.deepEqual(flashOf(bad), { k: 'error', code: 'invalid' });
    // a member's form is refused
    const memberForm = await fetch(h.url + '/admin/act', {
      method: 'POST', redirect: 'manual',
      headers: { cookie: an.cookie, origin: h.url, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ csrf: an.csrf, do: 'unhide', id: other }),
    });
    assert.equal(memberForm.status, 403);
    assert.notEqual(h.hub.db.getIsland(other).hidden_at, null);
  } finally { await h.close(); }
});

test('purgeReports drops resolved reports older than keepMs and keeps open ones', async () => {
  const h = await startDevHub();
  try {
    const db = h.hub.db;
    const a = makeUser(h, 'a@example.com');
    const b = makeUser(h, 'b@example.com');
    const add = (day) => db.addReport({ islandId: b.islandId, reporterId: a.user.id, reason: 'name', note: null, day,
      now: h.clock.t });
    assert.equal(add(1), 'ok');
    assert.equal(add(1), 'dup');
    assert.equal(add(2), 'ok');
    const [newer, older] = db.listReports({});
    assert.equal(db.resolveReport(older.id, a.user.id, h.clock.t - 10 * DAY), true);
    assert.equal(db.resolveReport(older.id, a.user.id, h.clock.t), false, 'already resolved');
    assert.equal(db.purgeReports(h.clock.t, 5 * DAY), 1);
    assert.deepEqual(db.listReports({}).map((r) => r.id), [newer.id]);
    assert.equal(db.reportsBy(a.user.id, 2), 1);
  } finally { await h.close(); }
});
