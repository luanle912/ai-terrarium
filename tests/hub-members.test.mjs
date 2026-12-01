import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const require = createRequire(import.meta.url);
const { openData } = require('../hub/data.js');
const { nameKey } = require('../hub/names.js');
const members = require('../hub/members.js');
const { createMembers, GRANT_TTL_MS, NAME_HOLD_MS, REJOIN_WAIT_MS, ISLAND_COLORS } = members;

const DAY = 86400000;
const T0 = 1_800_000_000_000;
const POOL = ['Calm Meadow', 'Bright River', 'Quiet Brook', 'Sunny Hill', 'Misty Cove', 'Amber Field'];
const KEY = Buffer.alloc(32, 7);

// A small seeded generator: tests get the same ids and names on every run.
function seeded(seed = 1) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

let subN = 0;
function setup({ max = 10, pool = POOL, file = ':memory:', db: given } = {}) {
  const db = given || openData(file);
  if (!given) db.seedPool(pool);
  const clock = { t: T0 };
  const events = [];
  const ctx = {
    db,
    config: { maxIslands: max, secretKey: KEY },
    deps: { now: () => clock.t, random: seeded(7), log: () => {} },
    onIslandGone: (id) => events.push(['island', id, db.raw.isTransaction]),
    onUserGone: (id) => events.push(['user', id, db.raw.isTransaction]),
    onDevicesGone: (ids) => events.push(['devices', ids, db.raw.isTransaction]),
  };
  const m = createMembers(ctx);
  const user = (extra = {}) => db.createUser({ googleSub: 'sub-' + ++subN, email: `u${subN}@example.com`,
    accountSecretEnc: new Uint8Array([1]), now: clock.t, ...extra });
  const advance = (ms) => { clock.t += ms; };
  return { db, m, ctx, clock, events, user, advance };
}
const count = (db, table) => db.raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
let devN = 0;
const addDevice = (db, islandId, now = T0) => {
  const id = 'dev' + ++devN;
  db.createDevice({ id, islandId, name: 'laptop', os: 'macos', connectorVer: '1.0.0', tokenHash: 't' + id,
    viewTokenHash: 'v' + id, now });
  return id;
};

test('ensure gives a new user an island with a pool name and a colour', () => {
  const { m, user, db } = setup();
  const u = user();
  const r = m.ensure(u, { now: T0 });
  assert.ok(r.island);
  assert.match(r.island.id, /^[a-z2-7]{16}$/);
  assert.ok(POOL.includes(r.island.name));
  assert.equal(r.island.name_key, nameKey(r.island.name));
  assert.ok(ISLAND_COLORS.includes(r.island.color));
  assert.equal(ISLAND_COLORS.length, 8);
  assert.equal(r.island.user_id, u.id);
  assert.equal(r.island.created_at, T0);
  assert.equal(r.island.last_active_at, T0);
  assert.equal(db.countIslands(), 1);
});

test('ensure twice returns the same island', () => {
  const { m, user, db } = setup();
  const u = user();
  const a = m.ensure(u, { now: T0 }).island;
  const b = m.ensure(u, { now: T0 + 1 }).island;
  assert.deepEqual(b, a);
  assert.equal(db.countIslands(), 1);
});

test('two connections signing in the same user at once still make one island', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hub-members-')), 'hub.sqlite');
  const one = setup({ file, max: 1 });
  const two = setup({ db: openData(file), max: 1 });
  const u = one.user();
  const other = one.user();
  const a = one.m.ensure(u, { now: T0 }).island;
  const b = two.m.ensure(two.db.getUserById(u.id), { now: T0 }).island;
  assert.equal(b.id, a.id);
  // the cap is read inside the transaction on the second connection too
  assert.deepEqual(two.m.ensure(two.db.getUserById(other.id), { now: T0 }), { waitlist: { position: 1 } });
  assert.equal(one.db.countIslands(), 1);
  // and the database itself refuses a second island for the same user
  assert.throws(() => two.db.createIsland({ id: 'aaaaaaaaaaaaaaaa', userId: u.id, name: 'Zed Zone', nameKey: 'zed zone',
    color: ISLAND_COLORS[0], now: T0 }));
  one.db.close();
  two.db.close();
});

test('at the cap a new user joins the waitlist with position 1, the next gets 2', () => {
  const { m, user, db } = setup({ max: 1 });
  assert.ok(m.ensure(user(), { now: T0 }).island);
  const b = user();
  const c = user();
  assert.deepEqual(m.ensure(b, { now: T0 }), { waitlist: { position: 1 } });
  assert.deepEqual(m.ensure(c, { now: T0 + 1 }), { waitlist: { position: 2 } });
  assert.deepEqual(m.ensure(b, { now: T0 + 2 }), { waitlist: { position: 1 } }); // asking again keeps the place
  assert.equal(db.waitPosition(c.id), 2);
  assert.equal(db.ungrantedWaiters(), 2);
  assert.equal(db.countIslands(), 1);
});

test('a freed slot goes to the oldest waiter, not to a newer sign-up', () => {
  const { m, user, db, clock } = setup({ max: 2 });
  const a = user();
  const b = user();
  const c = user();
  const d = user();
  const ia = m.ensure(a, { now: T0 }).island;
  assert.ok(m.ensure(b, { now: T0 }).island);
  assert.deepEqual(m.ensure(c, { now: T0 }), { waitlist: { position: 1 } });
  clock.t = T0 + 10;
  assert.equal(m.removeIsland(ia.id, { why: 'admin', actorId: null, ip: null }), true);
  assert.deepEqual(m.ensure(d, { now: T0 + 20 }), { waitlist: { position: 2 } });
  assert.deepEqual(db.grantOldest(1, T0 + 30), [c.id]);
  assert.ok(m.ensure(c, { now: T0 + 40 }).island);
  assert.equal(db.waitPosition(c.id), null);
  assert.deepEqual(m.ensure(d, { now: T0 + 50 }), { waitlist: { position: 1 } });
  assert.equal(db.countIslands(), 2);
});

test('a granted slot counts against the cap until it is taken or expires', () => {
  const { m, user, db } = setup({ max: 2 });
  const a = user();
  const c = user();
  const d = user();
  assert.ok(m.ensure(a, { now: T0 }).island);
  db.joinWaitlist(c.id, T0);
  assert.deepEqual(db.grantOldest(5, T0), [c.id]);
  assert.equal(db.activeGrants(T0, GRANT_TTL_MS), 1);
  assert.equal(db.ungrantedWaiters(), 0);
  // 1 island + 1 grant = the cap: a new sign-up waits
  assert.deepEqual(m.ensure(d, { now: T0 + 1 }), { waitlist: { position: 1 } });
  // after 14 days the grant no longer counts
  assert.equal(db.activeGrants(T0 + GRANT_TTL_MS, GRANT_TTL_MS), 0);
  assert.equal(db.activeGrants(T0 + GRANT_TTL_MS - 1, GRANT_TTL_MS), 1);
  // taking it turns it into an island; the waitlist row goes
  assert.ok(m.ensure(c, { now: T0 + 2 }).island);
  assert.equal(db.activeGrants(T0 + 2, GRANT_TTL_MS), 0);
  assert.equal(db.countIslands(), 2);
  assert.equal(db.takeGrant(d.id, T0 + 3, GRANT_TTL_MS), false); // no grant, nothing taken
});

test('a grant not taken within 14 days is lost and the user leaves the waitlist', () => {
  const { m, user, db } = setup({ max: 1 });
  assert.ok(m.ensure(user(), { now: T0 }).island);
  const c = user();
  const d = user();
  m.ensure(c, { now: T0 });
  m.ensure(d, { now: T0 + 1 });
  assert.deepEqual(db.grantOldest(1, T0 + 2), [c.id]);
  assert.deepEqual(db.grantOldest(1, T0 + 2), [d.id]); // a granted user is not granted twice
  assert.deepEqual(db.expireGrants(T0 + 2 + GRANT_TTL_MS - 1, GRANT_TTL_MS), []);
  assert.deepEqual(db.expireGrants(T0 + 2 + GRANT_TTL_MS, GRANT_TTL_MS).sort(), [c.id, d.id].sort());
  assert.equal(db.waitPosition(c.id), null);
  assert.equal(db.takeGrant(c.id, T0 + 3 + GRANT_TTL_MS, GRANT_TTL_MS), false);
  // an expired grant cannot be taken even before the reaper removes it
  db.joinWaitlist(c.id, T0);
  db.grantOldest(1, T0);
  assert.equal(db.takeGrant(c.id, T0 + GRANT_TTL_MS, GRANT_TTL_MS), false);
  db.leaveWaitlist(c.id);
  assert.equal(db.waitPosition(c.id), null);
});

test('two islands never get the same name when the pool hands out a taken one', () => {
  const s = setup();
  const a = s.m.ensure(s.user(), { now: T0 }).island;
  // a pool that first hands out the name already in use (a racing request took it between pick and insert)
  let calls = 0;
  const db = { ...s.db, pickFreeName: (r) => (++calls === 1 ? { name: a.name, nameKey: a.name_key } : s.db.pickFreeName(r)) };
  const m = createMembers({ ...s.ctx, db });
  const b = m.ensure(s.user(), { now: T0 }).island;
  assert.notEqual(b.name_key, a.name_key);
  assert.ok(calls >= 2);
  // a pool that only ever hands out the taken name: after 5 tries the island is "Island <last 6 of id>"
  const stuck = createMembers({ ...s.ctx, db: { ...s.db, pickFreeName: () => ({ name: a.name, nameKey: a.name_key }) } });
  const c = stuck.ensure(s.user(), { now: T0 }).island;
  assert.equal(c.name, 'Island ' + c.id.slice(-6));
});

test('an empty pool names the island after its id', () => {
  const { m, user } = setup({ pool: [] });
  const i = m.ensure(user(), { now: T0 }).island;
  assert.equal(i.name, 'Island ' + i.id.slice(-6));
  assert.equal(i.name_key, nameKey(i.name));
});

test('a fallback name that spells a banned word takes another id', () => {
  const f = setup({ pool: [] });
  const first = f.m.ensure(f.user(), { now: T0 }).island;
  const s = setup({ pool: [] });
  s.ctx.names = { banned: [first.id.slice(-6)] };
  const i = s.m.ensure(s.user(), { now: T0 }).island;
  assert.notEqual(i.id, first.id, 'the same random sequence, but that id is skipped');
  assert.equal(i.name, 'Island ' + i.id.slice(-6));
});

test('an id clash picks another id', () => {
  const s = setup();
  const a = s.m.ensure(s.user(), { now: T0 }).island;
  // random() that repeats the same sequence: the first id is the one already used
  const r1 = seeded(7);
  const m = createMembers({ ...s.ctx, deps: { ...s.ctx.deps, random: r1 } });
  const b = m.ensure(s.user(), { now: T0 }).island;
  assert.notEqual(b.id, a.id);
  assert.match(b.id, /^[a-z2-7]{16}$/);
});

test('removeIsland deletes devices, pending codes, layouts and drafts, and holds the name 7 days', () => {
  const { m, user, db, clock } = setup();
  const u = user();
  const i = m.ensure(u, { now: T0 }).island;
  addDevice(db, i.id);
  db.createDeviceCode({ codeHash: 'c1', userCode: 'ABCD-EFGH', name: 'pc', os: 'linux', connectorVer: '1.0.0',
    now: T0, expiresAt: T0 + 600000, ip: '10.0.0.1' });
  assert.equal(db.approveDeviceCode('c1', u.id, T0), true);
  db.createDeviceCode({ codeHash: 'c2', userCode: 'WXYZ-WXYZ', name: 'pc2', os: 'other', connectorVer: '1.0.0',
    now: T0, expiresAt: T0 + 600000 });
  db.raw.prepare('INSERT INTO layouts(island_id, rev, doc, saved_at) VALUES(?,?,?,?)').run(i.id, 1, '{}', T0);
  db.raw.prepare('INSERT INTO layout_drafts(island_id, base_rev, doc, tab, at) VALUES(?,?,?,?,?)').run(i.id, 1, '{}', 't', T0);
  clock.t = T0 + 5;
  assert.equal(m.removeIsland(i.id, { why: 'admin', actorId: 99, ip: '10.0.0.9' }), true);
  assert.equal(db.getIsland(i.id), undefined);
  for (const t of ['devices', 'layouts', 'layout_drafts']) assert.equal(count(db, t), 0, t);
  assert.equal(db.getDeviceCodeByHash('c1'), undefined);
  assert.ok(db.getDeviceCodeByHash('c2')); // someone else's pending code stays
  assert.ok(db.getUserById(u.id)); // the account stays
  assert.equal(db.isHeld(i.name_key, T0 + 5 + NAME_HOLD_MS - 1), true);
  assert.equal(db.isHeld(i.name_key, T0 + 5 + NAME_HOLD_MS), false);
  assert.equal(db.isHeld(i.name_key, T0 + 6, m.subHash(u.google_sub)), false); // the old owner may take it back
  const audit = db.listAudit();
  assert.equal(audit.length, 1);
  assert.equal(audit[0].action, 'island_removed');
  assert.equal(audit[0].actor_id, 99);
  assert.equal(audit[0].ip, '10.0.0.9');
  assert.equal(audit[0].target, 'island:' + i.id);
  assert.equal(m.removeIsland(i.id, { why: 'admin' }), false);
  // the next visit gives a fresh island with a different name
  const again = m.ensure(u, { now: T0 + 10 }).island;
  assert.notEqual(again.name_key, i.name_key);
});

test('removeAccount self leaves a deleted mark for 7 days; idle leaves none', () => {
  const { m, user, db, clock } = setup();
  const a = user();
  const b = user();
  const ia = m.ensure(a, { now: T0 }).island;
  m.ensure(b, { now: T0 });
  clock.t = T0 + 100;
  assert.equal(m.removeAccount(a.id, { why: 'self', ip: '10.0.0.1' }), true);
  assert.equal(db.getUserById(a.id), undefined);
  assert.equal(db.getIsland(ia.id), undefined);
  assert.deepEqual(m.blocked(a.google_sub, T0 + 100), { kind: 'deleted', until: T0 + 100 + REJOIN_WAIT_MS });
  assert.equal(m.blocked(a.google_sub, T0 + 100 + REJOIN_WAIT_MS), null);
  // the name is still held, but no longer tied to the deleted account
  assert.equal(db.isHeld(ia.name_key, T0 + 101, m.subHash(a.google_sub)), true);
  assert.equal(m.removeAccount(b.id, { why: 'idle' }), true);
  assert.equal(db.getUserById(b.id), undefined);
  assert.equal(m.blocked(b.google_sub, T0 + 100), null);
  assert.equal(db.getMark(m.subHash(b.google_sub)), undefined);
  assert.equal(m.removeAccount(b.id, { why: 'idle' }), false);
  const actions = db.listAudit().map((r) => r.action).sort();
  assert.deepEqual(actions, ['account_removed', 'account_removed', 'island_removed', 'island_removed']);
  for (const r of db.listAudit()) assert.doesNotMatch(String(r.detail) + r.target, /@/); // no email in the log
});

test('removeAccount works for a waitlisted user with no island', () => {
  const { m, user, db } = setup({ max: 0 });
  const u = user();
  assert.deepEqual(m.ensure(u, { now: T0 }), { waitlist: { position: 1 } });
  assert.equal(m.removeAccount(u.id, { why: 'unused' }), true);
  assert.equal(count(db, 'waitlist'), 0);
});

test('a banned user cannot remove their own account', () => {
  const { m, user, db } = setup();
  const u = user();
  const i = m.ensure(u, { now: T0 }).island;
  m.ban(u.id, 'spam', { actorId: 1, ip: null });
  assert.equal(m.removeAccount(u.id, { why: 'self' }), false);
  assert.ok(db.getUserById(u.id));
  assert.ok(db.getIsland(i.id));
});

test('ban writes a mark by sub hash that survives removeAccount idle', () => {
  const { m, user, db, events } = setup();
  const u = user();
  const i = m.ensure(u, { now: T0 }).island;
  const dev = addDevice(db, i.id);
  db.createSession({ tokenHash: 's1', userId: u.id, csrf: 'x', now: T0, expiresAt: T0 + DAY });
  assert.equal(m.ban(u.id, 'spam', { actorId: 1, ip: '10.0.0.2' }), true);
  const hash = crypto.createHmac('sha256', KEY).update('sub:' + u.google_sub).digest('hex');
  assert.equal(m.subHash(u.google_sub), hash);
  assert.equal(db.getMark(hash).kind, 'banned');
  assert.equal(db.getMark(hash).until, null);
  assert.equal(db.getSession('s1'), undefined);
  assert.equal(db.listDevices(i.id).length, 0); // every device revoked
  assert.ok(db.getIsland(i.id).hidden_at);
  assert.ok(events.some(([k, ids]) => k === 'devices' && ids.includes(dev)));
  assert.ok(events.some(([k, id]) => k === 'user' && id === u.id));
  assert.equal(m.removeAccount(u.id, { why: 'idle' }), true);
  assert.equal(db.getMark(hash).kind, 'banned');
  assert.deepEqual(m.blocked(u.google_sub, T0 + 1000 * DAY), { kind: 'banned', until: null });
  assert.equal(m.unban(hash, { actorId: 1, ip: null }), true);
  assert.equal(m.blocked(u.google_sub, T0), null);
  assert.equal(m.unban(hash, { actorId: 1 }), false);
  assert.ok(db.listAudit().some((r) => r.action === 'user_banned' && r.actor_id === 1));
  assert.ok(db.listAudit().some((r) => r.action === 'user_unbanned'));
});

test('blocked() reports banned forever and deleted until its date', () => {
  const { m, db } = setup();
  db.setMark(m.subHash('gone'), 'deleted', { at: T0, until: T0 + REJOIN_WAIT_MS });
  db.setMark(m.subHash('bad'), 'banned', { at: T0, reason: 'x' });
  assert.deepEqual(m.blocked('gone', T0), { kind: 'deleted', until: T0 + REJOIN_WAIT_MS });
  assert.equal(m.blocked('gone', T0 + REJOIN_WAIT_MS), null);
  assert.deepEqual(m.blocked('bad', T0 + 10000 * DAY), { kind: 'banned', until: null });
  assert.equal(m.blocked('nobody', T0), null);
  assert.equal(REJOIN_WAIT_MS, 7 * DAY);
  assert.equal(NAME_HOLD_MS, 7 * DAY);
  assert.equal(GRANT_TTL_MS, 14 * DAY);
});

test('the hooks run after the transaction, with the island id and the device ids', () => {
  const { m, user, db, events } = setup();
  const u = user();
  const i = m.ensure(u, { now: T0 }).island;
  const d1 = addDevice(db, i.id);
  const d2 = addDevice(db, i.id);
  assert.equal(m.removeIsland(i.id, { why: 'admin' }), true);
  assert.deepEqual(events.map(([k]) => k).sort(), ['devices', 'island']);
  assert.deepEqual(events.find(([k]) => k === 'devices')[1].sort(), [d1, d2].sort());
  assert.deepEqual(events.find(([k]) => k === 'island')[1], i.id);
  for (const e of events) assert.equal(e[2], false, 'hook ran inside a transaction');

  // removeAccount -> removeIsland: every hook waits for the outermost commit
  events.length = 0;
  const v = user();
  const j = m.ensure(v, { now: T0 }).island;
  const d3 = addDevice(db, j.id);
  assert.equal(m.removeAccount(v.id, { why: 'idle' }), true);
  assert.deepEqual(events.map(([k]) => k).sort(), ['devices', 'island', 'user']);
  assert.deepEqual(events.find(([k]) => k === 'devices')[1], [d3]);
  for (const e of events) assert.equal(e[2], false, 'hook ran inside a transaction');

  // a removal rolled back by an outer transaction fires nothing
  events.length = 0;
  const w = user();
  const k = m.ensure(w, { now: T0 }).island;
  addDevice(db, k.id);
  assert.throws(() => db.tx(() => { m.removeAccount(w.id, { why: 'idle' }); throw new Error('boom'); }), /boom/);
  assert.deepEqual(events, []);
  assert.ok(db.getIsland(k.id));
  assert.ok(db.getUserById(w.id));
  // and inside a committed outer transaction they fire once it commits
  db.tx(() => { m.removeIsland(k.id, { why: 'admin' }); assert.deepEqual(events, []); });
  assert.deepEqual(events.map(([kind]) => kind).sort(), ['devices', 'island']);
});

test('renameIsland allows 3 a day and reports taken on a key clash', () => {
  const { m, user, db } = setup();
  const a = m.ensure(user(), { now: T0 }).island;
  const b = m.ensure(user(), { now: T0 }).island;
  const day = 20000;
  const rn = (name, d = day) => db.renameIsland({ id: a.id, name, nameKey: nameKey(name), day: d, maxPerDay: 3 });
  assert.equal(rn(b.name.toUpperCase()), 'taken');
  assert.equal(rn('One Name'), 'ok');
  assert.equal(rn('Two Name'), 'ok');
  assert.equal(rn('Three Name'), 'ok');
  assert.equal(rn('Four Name'), 'limit');
  assert.equal(db.getIsland(a.id).name, 'Three Name');
  assert.equal(db.getIsland(a.id).name_key, 'three name');
  assert.equal(rn('Four Name', day + 1), 'ok'); // a new UTC day
  assert.equal(db.getIsland(a.id).rename_count, 1);
  assert.equal(db.renameIsland({ id: 'zzzzzzzzzzzzzzzz', name: 'Gone Name', nameKey: 'gone name', day, maxPerDay: 3 }),
    'missing', 'a missing island is not a name clash');
});

test('idleIslands returns idle after 60 days and never-used after 14, and nothing younger', () => {
  const { m, user, db } = setup();
  const isl = (u) => m.ensure(u, { now: T0 }).island;
  const idle = user();
  const ii = isl(idle);
  db.markPaired(ii.id);
  const visitor = user(); // machine silent, but the owner keeps visiting
  const iv = isl(visitor);
  db.markPaired(iv.id);
  const sender = user(); // the owner never visits, but the machine sends
  const is = isl(sender);
  db.markPaired(is.id);
  const unused = user();
  const iu = isl(unused);
  const built = user(); // never paired but has a saved layout
  const ib = isl(built);
  db.raw.prepare('INSERT INTO layouts(island_id, rev, doc, saved_at) VALUES(?,?,?,?)').run(ib.id, 1, '{}', T0);

  assert.deepEqual(db.idleIslands({ now: T0 + 14 * DAY, idleMs: 60 * DAY, unusedMs: 14 * DAY, limit: 200 }), []);
  db.touchUsers([{ id: visitor.id, at: T0 + 55 * DAY }]);
  db.touchIslands([{ id: is.id, at: T0 + 59 * DAY }]);
  db.touchIslands([{ id: is.id, at: T0 + 2 * DAY }]); // never moves backwards
  const at15 = db.idleIslands({ now: T0 + 15 * DAY, idleMs: 60 * DAY, unusedMs: 14 * DAY, limit: 200 });
  assert.deepEqual(at15, [{ id: iu.id, userId: unused.id, why: 'unused' }]);
  const at61 = db.idleIslands({ now: T0 + 61 * DAY, idleMs: 60 * DAY, unusedMs: 14 * DAY, limit: 200 });
  assert.deepEqual(at61.map((r) => r.userId).sort(), [idle.id, unused.id, built.id].sort());
  assert.equal(at61.find((r) => r.userId === idle.id).why, 'idle');
  assert.equal(at61.find((r) => r.userId === unused.id).why, 'idle'); // idle wins when both apply
  assert.equal(at61.find((r) => r.userId === built.id).why, 'idle'); // a built island still goes when idle
  assert.equal(db.idleIslands({ now: T0 + 61 * DAY, idleMs: 60 * DAY, unusedMs: 14 * DAY, limit: 1 }).length, 1);
});

test('staleDevices uses created_at for a device that never sent', () => {
  const { m, user, db } = setup();
  const i = m.ensure(user(), { now: T0 }).island;
  const silent = addDevice(db, i.id, T0);
  const used = addDevice(db, i.id, T0);
  addDevice(db, i.id, T0 + 30 * DAY);
  db.touchDevices([{ id: used, at: T0 + 30 * DAY }]);
  assert.deepEqual(db.staleDevices({ now: T0 + 60 * DAY, idleMs: 60 * DAY, limit: 200 }), []);
  assert.deepEqual(db.staleDevices({ now: T0 + 60 * DAY + 1, idleMs: 60 * DAY, limit: 200 }),
    [{ id: silent, islandId: i.id }]);
  assert.equal(db.countDevices(i.id), 3, 'it only lists them');
  db.revokeDevice(silent, i.id, T0 + 60 * DAY + 1);
  assert.deepEqual(db.staleDevices({ now: T0 + 60 * DAY + 2, idleMs: 60 * DAY, limit: 200 }), []);
  db.close();
});

test('revokeDevice calls onDevicesGone and writes one audit row; a device of another island is refused', () => {
  const { m, user, db, events } = setup();
  const a = m.ensure(user(), { now: T0 }).island;
  const b = m.ensure(user(), { now: T0 }).island;
  const da = addDevice(db, a.id);
  assert.equal(db.getDeviceByViewTokenHash('v' + da).id, da);
  assert.equal(m.revokeDevice(da, b.id, { actorId: 2, ip: null }), false);
  assert.deepEqual(events, []);
  assert.equal(db.listAudit().length, 0);
  assert.equal(m.revokeDevice(da, a.id, { actorId: 1, ip: '10.0.0.3' }), true);
  assert.deepEqual(events.map(([k, ids, inTx]) => [k, ids, inTx]), [['devices', [da], false]]);
  const audit = db.listAudit();
  assert.equal(audit.length, 1);
  assert.equal(audit[0].action, 'device_revoked');
  assert.equal(audit[0].actor_id, 1);
  assert.equal(m.revokeDevice(da, a.id, { actorId: 1 }), false); // already revoked
  assert.equal(db.listAudit().length, 1);
  assert.equal(db.getDeviceByViewTokenHash('v' + da), undefined);
});

test('island and device setters', () => {
  const { m, user, db } = setup();
  const i = m.ensure(user(), { now: T0 }).island;
  db.setIslandColor(i.id, ISLAND_COLORS[3]);
  db.setHidden(i.id, T0 + 1, 'name');
  db.setPrivate(i.id, T0 + 2);
  let row = db.getIsland(i.id);
  assert.equal(row.color, ISLAND_COLORS[3]);
  assert.equal(row.hidden_at, T0 + 1);
  assert.equal(row.hidden_reason, 'name');
  assert.equal(row.private_at, T0 + 2);
  db.setHidden(i.id, null, null);
  db.setPrivate(i.id, null);
  row = db.getIsland(i.id);
  assert.equal(row.hidden_at, null);
  assert.equal(row.private_at, null);
  assert.equal(db.listIslands().length, 1);
  assert.deepEqual(db.findIslands(i.name.slice(0, 4).toUpperCase()).map((r) => r.id), [i.id]);
  assert.deepEqual(db.findIslands(i.id).map((r) => r.id), [i.id]);
  assert.deepEqual(db.findIslands('%'), []);
  const d = addDevice(db, i.id);
  assert.equal(db.renameDevice(d, i.id, 'desk'), true);
  assert.equal(db.renameDevice(d, 'other', 'x'), false);
  db.setVendors(d, 'claude,codex');
  assert.equal(db.listDevices(i.id)[0].name, 'desk');
  assert.equal(db.listDevices(i.id)[0].vendors, 'claude,codex');
  assert.equal(db.deleteIsland(i.id), true);
  assert.equal(db.deleteIsland(i.id), false);
});

test('device codes carry os and connector version', () => {
  const { db, user } = setup();
  const u = user();
  db.createDeviceCode({ codeHash: 'h', userCode: 'AAAA-BBBB', name: 'pc', os: 'windows', connectorVer: '2.1.0',
    now: T0, expiresAt: T0 + 10 });
  const row = db.getDeviceCodeByUserCode('AAAA-BBBB');
  assert.equal(row.os, 'windows');
  assert.equal(row.connector_ver, '2.1.0');
  assert.equal(db.approveDeviceCode('h', u.id, T0 + 10), false); // expired
  assert.equal(db.approveDeviceCode('h', u.id, T0 + 9), true);
  assert.equal(db.approveDeviceCode('h', u.id, T0 + 9), false); // once
  assert.equal(db.touchDeviceCodePoll('h', T0 + 5), true);
  assert.equal(db.denyDeviceCode('h'), true);
  assert.equal(db.getDeviceCodeByHash('h').denied, 1);
  assert.equal(db.deleteDeviceCodesForUser(u.id), 1);
  assert.equal(db.deleteDeviceCode('h'), false);
});

test('removeIsland keepSlotForOwner grants the owner in the same tx; without it the place is free for anyone', () => {
  const { m, user, db, advance } = setup({ max: 1 });
  const a = user();
  const ia = m.ensure(a).island;
  const w = user();
  assert.deepEqual(m.ensure(w), { waitlist: { position: 1 } });
  assert.equal(m.removeIsland(ia.id, { why: 'admin', keepSlotForOwner: true }), true);
  assert.equal(db.waitPosition(a.id), 0, 'the owner holds a grant');
  assert.equal(db.activeGrants(T0, GRANT_TTL_MS), 1);
  assert.ok(m.ensure(a).island, 'the owner takes it back');
  assert.deepEqual(m.ensure(w), { waitlist: { position: 1 } });
  // the reserved grant follows the 14-day rule
  const ib = db.getIslandByUser(a.id);
  assert.equal(m.removeIsland(ib.id, { why: 'admin', keepSlotForOwner: true }), true);
  advance(GRANT_TTL_MS + 1);
  assert.deepEqual(db.expireGrants(T0 + GRANT_TTL_MS + 1, GRANT_TTL_MS), [a.id]);
  // no option: no grant
  const two = setup();
  const c = two.user();
  const ic = two.m.ensure(c).island;
  assert.equal(two.m.removeIsland(ic.id, { why: 'admin' }), true);
  assert.equal(two.db.waitPosition(c.id), null);
});
