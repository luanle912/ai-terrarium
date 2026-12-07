// The hourly reaper (hub/reaper.js, spec A3.4): idle and never-used islands, warnings, grants, device expiry, purges.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startDevHub, devLogin, pairDevice, sendAgents } from './hub-helpers.mjs';

const require = createRequire(import.meta.url);
const reaperMod = require('../hub/reaper.js');

const DAY = 24 * 3600 * 1000;
const HOUR = 3600 * 1000;
const K1 = 'a1b2c3d4e5f60718';
const pkt = (seq = 1) => ({ v: 1, seq, agents: [{ key: K1, state: 'thinking' }] });
// An open hub: a dev sign-in's session slides with each visit and its machines keep sending (a domain-restricted hub
// without a Google refresh token caps both at a day).
const PUBLIC = { env: { HUB_ALLOWED_DOMAINS: '*' } };
const run = (h) => h.hub.ctx.reaper.runOnce(h.clock.t);
const visit = (h, login) => fetch(h.url + '/api/v1/me', { headers: { cookie: login.cookie } });
const userIdOf = (h, islandId) => h.hub.db.getIsland(islandId).user_id;
const notices = (h, userId, kind) => h.hub.db.listNotices(userId, { limit: 100 }).filter((n) => n.kind === kind);
// An account (and its island or waitlist place through ensure) made in the database: dev sign-in allows 5 a day.
function makeUser(h, email) {
  const user = h.hub.db.createUser({ googleSub: 'x:' + email, email, accountSecretEnc: Buffer.from('x'), now: h.clock.t });
  const r = h.hub.ctx.ensure(user);
  return { user, islandId: r.island ? r.island.id : null };
}
// The smallest response streams.open accepts; `ended` once the hub closes it.
function fakeRes() {
  return { ended: false, writableLength: 0, write() { return true; }, end() { this.ended = true; }, on() {} };
}

test('the reaper constants are the approved numbers', () => {
  assert.equal(reaperMod.BATCH, 200);
  assert.equal(reaperMod.WARN_MS, 7 * DAY);
  assert.equal(reaperMod.UNUSED_MS, 14 * DAY);
  assert.equal(reaperMod.REVOKED_KEEP_MS, 30 * DAY);
  assert.equal(reaperMod.AUDIT_ROW_MS, 180 * DAY);
  assert.equal(reaperMod.AUDIT_IP_MS, 30 * DAY);
  assert.equal(reaperMod.SIGNUP_IP_MS, 30 * DAY);
});

test('an island idle 60 days is removed with its account; the name is held; no deleted mark is left', async () => {
  const h = await startDevHub(PUBLIC);
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const dev = await pairDevice(h.url, an);
    assert.equal((await sendAgents(h.url, dev.token, pkt())).status, 200);
    const userId = userIdOf(h, an.islandId);
    const island = h.hub.db.getIsland(an.islandId);
    const sub = h.hub.db.getUserById(userId).google_sub;
    h.clock.advance(59 * DAY);
    assert.equal(run(h).removed, 0);
    assert.ok(h.hub.db.getIsland(an.islandId));
    h.clock.advance(1 * DAY + HOUR);
    const r = run(h);
    assert.equal(r.removed, 1);
    assert.equal(h.hub.db.getIsland(an.islandId), undefined);
    assert.equal(h.hub.db.getUserById(userId), undefined, 'the account goes too');
    assert.equal(h.hub.live.has(an.islandId), false);
    assert.equal(h.hub.db.isHeld(island.name_key, h.clock.t), true, 'the name is held');
    assert.equal(h.hub.ctx.members.blocked(sub, h.clock.t), null, 'no deleted mark: they may come back at once');
    const audit = h.hub.db.listAudit({ limit: 100 }).find((a) => a.action === 'account_removed');
    assert.equal(audit.detail, 'idle');
    assert.equal(audit.actor_id, null);
    assert.doesNotMatch(JSON.stringify(h.hub.db.listAudit({ limit: 100 })), /an@example\.com/);
    assert.equal((await visit(h, an)).status, 401, 'the old session is gone');
  } finally { await h.close(); }
});

test('an owner who only visits the page every week is never removed', async () => {
  const h = await startDevHub(PUBLIC);
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    for (let week = 0; week < 15; week++) {
      h.clock.advance(7 * DAY);
      assert.equal((await visit(h, an)).status, 200);
      assert.equal(run(h).removed, 0, 'week ' + week);
    }
    assert.ok(h.hub.db.getIsland(an.islandId));
  } finally { await h.close(); }
});

test('an island whose machine sent yesterday is never removed even if the owner never visits', async () => {
  const h = await startDevHub(PUBLIC);
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const dev = await pairDevice(h.url, an);
    for (let i = 1; i <= 12; i++) {
      h.clock.advance(10 * DAY);
      assert.equal((await sendAgents(h.url, dev.token, pkt(i))).status, 200);
      h.clock.advance(1 * DAY);
      const r = run(h);
      assert.equal(r.removed, 0, 'step ' + i);
      assert.equal(r.devicesExpired, 0);
    }
    assert.ok(h.hub.db.getIsland(an.islandId));
  } finally { await h.close(); }
});

test('a never-paired, never-edited island is removed after 14 days without a visit', async () => {
  const h = await startDevHub(PUBLIC);
  try {
    const a = makeUser(h, 'a@example.com');
    h.clock.advance(14 * DAY);
    assert.equal(run(h).removed, 0, 'not before 14 days');
    h.clock.advance(HOUR);
    assert.equal(run(h).removed, 1);
    assert.equal(h.hub.db.getUserById(a.user.id), undefined);
    const audit = h.hub.db.listAudit({ limit: 100 }).find((x) => x.action === 'account_removed');
    assert.equal(audit.detail, 'unused');
  } finally { await h.close(); }
});

test('an island that was paired once follows the 60-day rule, not the 14-day one', async () => {
  const h = await startDevHub(PUBLIC);
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const dev = await pairDevice(h.url, an);
    assert.equal((await sendAgents(h.url, dev.token, pkt())).status, 200);
    h.clock.advance(30 * DAY);
    assert.equal(run(h).removed, 0);
    h.clock.advance(31 * DAY);
    assert.equal(run(h).removed, 1);
  } finally { await h.close(); }
});

test('the warning notice appears once, 7 days before removal, and a visit resets the clock', async () => {
  const h = await startDevHub(PUBLIC);
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const userId = userIdOf(h, an.islandId);
    const t0 = h.clock.t;
    h.clock.advance(6 * DAY);
    assert.equal(run(h).warned, 0, 'not yet');
    h.clock.advance(1 * DAY + HOUR);
    assert.equal(run(h).warned, 1);
    const [n] = notices(h, userId, 'removal_soon');
    assert.ok(n.data.removalAt > h.clock.t && n.data.removalAt <= h.clock.t + 7 * DAY);
    assert.ok(Math.abs(n.data.removalAt - (t0 + 14 * DAY)) < 60_000, 'the date the reaper will use');
    h.clock.advance(HOUR);
    assert.equal(run(h).warned, 0, 'once');
    assert.equal(notices(h, userId, 'removal_soon').length, 1);
    // A visit: the clock starts again and the stale notice goes.
    assert.equal((await visit(h, an)).status, 200);
    const visitAt = h.clock.t;
    run(h);
    assert.equal(notices(h, userId, 'removal_soon').length, 0);
    h.clock.advance(6 * DAY);
    assert.equal(run(h).warned, 0, 'the new date is 14 days after the visit');
    h.clock.advance(2 * DAY); // past the old date, inside the new warning window
    const r = run(h);
    assert.equal(r.removed, 0);
    assert.ok(h.hub.db.getIsland(an.islandId));
    assert.equal(r.warned, 1, 'warned again for the new date');
    const [again] = notices(h, userId, 'removal_soon');
    assert.ok(Math.abs(again.data.removalAt - (visitAt + 14 * DAY)) < 60_000);
  } finally { await h.close(); }
});

test('freed slots are granted to the oldest waiters and they are told', async () => {
  const h = await startDevHub({ env: { ...PUBLIC.env, HUB_MAX_ISLANDS: '2' } });
  try {
    const a = makeUser(h, 'a@example.com');
    const b = makeUser(h, 'b@example.com');
    h.clock.advance(HOUR);
    const c = makeUser(h, 'c@example.com');
    h.clock.advance(HOUR);
    const d = makeUser(h, 'd@example.com');
    h.clock.advance(HOUR);
    const e = makeUser(h, 'e@example.com');
    assert.equal(c.islandId, null);
    assert.deepEqual([c, d, e].map((x) => h.hub.db.waitPosition(x.user.id)), [1, 2, 3]);
    h.clock.advance(10 * DAY);
    h.hub.ctx.touch.user(b.user.id); // b keeps its island
    for (const x of [c, d, e]) h.hub.ctx.touch.user(x.user.id);
    h.clock.advance(5 * DAY);
    const r = run(h);
    assert.equal(r.removed, 1);
    assert.equal(h.hub.db.getUserById(a.user.id), undefined);
    assert.equal(r.granted, 1);
    assert.equal(h.hub.db.waitPosition(c.user.id), 0, 'the oldest waiter is granted');
    assert.equal(notices(h, c.user.id, 'island_granted').length, 1);
    assert.equal(notices(h, d.user.id, 'island_granted').length, 0);
    assert.equal(run(h).granted, 0, 'the grant counts toward the cap');
    assert.ok(h.hub.ctx.ensure(c.user).island, 'their island is made on their next visit');
    // A grant nobody takes in 14 days is lost and goes to the next one.
    h.hub.ctx.members.removeAccount(b.user.id, { why: 'self' });
    await new Promise((res) => setImmediate(res));
    assert.equal(h.hub.db.waitPosition(d.user.id), 0, 'a freed slot reaches the next waiter without the hourly run');
    assert.equal(notices(h, d.user.id, 'island_granted').length, 1);
    h.clock.advance(14 * DAY + HOUR);
    h.hub.ctx.touch.user(e.user.id);
    h.hub.ctx.touch.user(c.user.id);
    const r2 = run(h);
    assert.equal(h.hub.db.waitPosition(d.user.id), null, 'the untaken grant expired');
    assert.equal(r2.granted, 1);
    assert.equal(h.hub.db.waitPosition(e.user.id), 0);
  } finally { await h.close(); }
});

test('a device unused for 60 days is revoked: 401 on send, view stream closed', async () => {
  const h = await startDevHub(PUBLIC);
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const old = await pairDevice(h.url, an, 'Old');
    const fresh = await pairDevice(h.url, an, 'Fresh');
    assert.equal((await sendAgents(h.url, old.token, pkt())).status, 200);
    const res = fakeRes();
    const userId = userIdOf(h, an.islandId);
    const opened = h.hub.streams.open(res, {
      userId, tokenHash: 'view:' + old.deviceId, ip: '10.0.0.9', islandId: an.islandId, role: 'member',
      waitlist: null, deviceId: old.deviceId, own: an.islandId,
    }, null);
    assert.equal(opened.ok, true);
    h.clock.advance(50 * DAY);
    assert.equal((await sendAgents(h.url, fresh.token, pkt(2))).status, 200);
    h.clock.advance(10 * DAY + HOUR);
    const r = run(h);
    assert.equal(r.devicesExpired, 1);
    assert.equal((await sendAgents(h.url, old.token, pkt(3))).status, 401);
    assert.equal((await sendAgents(h.url, fresh.token, pkt(4))).status, 200);
    assert.equal(res.ended, true, 'the view stream of the revoked device is closed');
    const audit = h.hub.db.listAudit({ limit: 100 }).filter((x) => x.action === 'device_revoked');
    assert.deepEqual(audit.map((x) => x.target), ['device:' + old.deviceId]);
  } finally { await h.close(); }
});

test('one run handles at most 200 islands; the next run takes the rest', async () => {
  const h = await startDevHub({ env: { ...PUBLIC.env, HUB_MAX_ISLANDS: '1000' } });
  try {
    for (let i = 0; i < 205; i++) makeUser(h, `u${i}@example.com`);
    h.clock.advance(15 * DAY);
    assert.equal(run(h).removed, 200);
    assert.equal(h.hub.db.countIslands(), 5);
    assert.equal(run(h).removed, 5);
    assert.equal(h.hub.db.countIslands(), 0);
  } finally { await h.close(); }
});

test('a banned user’s island removal keeps the ban mark', async () => {
  const h = await startDevHub(PUBLIC);
  try {
    const a = makeUser(h, 'a@example.com');
    const hash = h.hub.ctx.members.subHash(a.user.google_sub);
    assert.equal(h.hub.ctx.banUser(a.user.id, 'abuse'), true);
    h.clock.advance(61 * DAY);
    assert.equal(run(h).removed, 1);
    assert.equal(h.hub.db.getUserById(a.user.id), undefined);
    assert.equal(h.hub.db.getMark(hash).kind, 'banned');
    assert.deepEqual(h.hub.ctx.members.blocked(a.user.google_sub, h.clock.t), { kind: 'banned', until: null });
  } finally { await h.close(); }
});

test('audit IPs are cleared after 30 days and rows after 180', async () => {
  const h = await startDevHub(PUBLIC);
  try {
    const db = h.hub.db;
    const t = h.clock.t;
    db.addAudit({ at: t - 181 * DAY, action: 'old', ip: '10.0.0.1' });
    db.addAudit({ at: t - 31 * DAY, action: 'mid', ip: '10.0.0.2' });
    db.addAudit({ at: t - 1 * DAY, action: 'new', ip: '10.0.0.3' });
    run(h);
    const rows = db.listAudit({ limit: 100 }).filter((r) => ['old', 'mid', 'new'].includes(r.action));
    assert.deepEqual(rows.map((r) => [r.action, r.ip]), [['new', '10.0.0.3'], ['mid', null]]);
  } finally { await h.close(); }
});

test('the purges: sessions, codes, sign-ins, holds, marks, revoked devices, reports, sign-up IPs, read notices',
  async () => {
    const h = await startDevHub(PUBLIC);
    try {
      const db = h.hub.db;
      const an = await devLogin(h.url, 'an@example.com', 'An');
      const userId = userIdOf(h, an.islandId);
      const keep = await pairDevice(h.url, an, 'Keep');
      const gone = await pairDevice(h.url, an, 'Gone');
      h.hub.ctx.members.revokeDevice(gone.deviceId, an.islandId, {});
      const t0 = h.clock.t;
      db.createDeviceCode({ codeHash: 'c1', userCode: 'AAAA-BBBB', name: 'x', os: 'macos', connectorVer: '1.0.0',
        now: t0, expiresAt: t0 + 600_000 });
      db.createLoginState({ state: 's1', nonce: 'n', verifier: 'v', now: t0 });
      db.holdName('held name', t0 + 7 * DAY, null);
      db.setMark('deadbeef', 'deleted', { at: t0, until: t0 + 7 * DAY });
      const b = makeUser(h, 'b@example.com');
      db.addReport({ islandId: b.islandId, reporterId: userId, reason: 'name', day: 1, now: t0 });
      const rep = db.listReports({ limit: 10 })[0];
      db.resolveReport(rep.id, userId, t0);
      const nid = db.addNotice(userId, 'island_renamed', { name: 'x' }, t0);
      db.readNotices(userId, [nid], t0);
      const unread = db.addNotice(userId, 'device_added', { name: 'y' }, t0);
      const raw = (sql, ...p) => db.raw.prepare(sql).get(...p);
      db.raw.prepare('UPDATE users SET signup_ip=? WHERE id=?').run('10.0.0.1', userId);

      // a day: the code and the sign-in state are gone, the rest stays
      h.clock.advance(DAY);
      h.hub.ctx.touch.user(userId); // the owners stay active throughout
      h.hub.ctx.touch.user(b.user.id);
      run(h);
      assert.equal(db.getDeviceCodeByHash('c1'), undefined);
      assert.equal(db.takeLoginState('s1'), undefined);
      assert.equal(raw('SELECT COUNT(*) n FROM name_holds WHERE name_key=?', 'held name').n, 1);
      // 8 days: the hold and the deleted mark
      h.clock.advance(7 * DAY);
      h.hub.ctx.touch.user(userId);
      h.hub.ctx.touch.user(b.user.id);
      run(h);
      assert.equal(raw('SELECT COUNT(*) n FROM name_holds WHERE name_key=?', 'held name').n, 0);
      assert.equal(db.getMark('deadbeef'), undefined);
      // 31 days: the revoked device row, the sign-up IP, the read notice (the unread one stays)
      for (let i = 0; i < 3; i++) {
        h.clock.advance(8 * DAY);
        h.hub.ctx.touch.user(userId);
        h.hub.ctx.touch.user(b.user.id);
        assert.equal((await sendAgents(h.url, keep.token, pkt(i + 1))).status, 200);
        run(h);
      }
      assert.equal(raw('SELECT COUNT(*) n FROM devices WHERE id=?', gone.deviceId).n, 0);
      assert.equal(raw('SELECT COUNT(*) n FROM devices WHERE id=?', keep.deviceId).n, 1);
      assert.equal(raw('SELECT signup_ip FROM users WHERE id=?', userId).signup_ip, null);
      assert.equal(raw('SELECT COUNT(*) n FROM notices WHERE id=?', nid).n, 0);
      assert.equal(raw('SELECT COUNT(*) n FROM notices WHERE id=?', unread).n, 1);
      // 181 days: the resolved report
      assert.equal(raw('SELECT COUNT(*) n FROM reports WHERE id=?', rep.id).n, 1);
      for (let i = 0; i < 6; i++) {
        h.clock.advance(25 * DAY);
        h.hub.ctx.touch.user(userId);
        h.hub.ctx.touch.user(b.user.id);
        assert.equal((await sendAgents(h.url, keep.token, pkt(10 + i))).status, 200);
        run(h);
      }
      assert.equal(raw('SELECT COUNT(*) n FROM reports WHERE id=?', rep.id).n, 0);
    } finally { await h.close(); }
  });

test('expired sessions are purged and the hourly run goes through deps.setInterval, cleared on close', async () => {
  const made = [];
  const cleared = [];
  const h = await startDevHub({ ...PUBLIC, deps: {
    setInterval: (fn, ms) => { const t = setInterval(fn, 1e9); made.push({ fn, ms, t }); return t; },
    clearInterval: (t) => { cleared.push(t); clearInterval(t); },
  } });
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const dev = await pairDevice(h.url, an);
    assert.equal((await sendAgents(h.url, dev.token, pkt())).status, 200);
    const hourly = made.filter((m) => m.ms === HOUR);
    assert.ok(hourly.length >= 1);
    h.clock.advance(31 * DAY);
    assert.equal(h.hub.db.raw.prepare('SELECT COUNT(*) n FROM sessions').get().n, 1);
    for (const m of hourly) m.fn(); // the hourly tick
    assert.equal(h.hub.db.raw.prepare('SELECT COUNT(*) n FROM sessions').get().n, 0, 'the 30-day session is gone');
    assert.ok(h.hub.db.getIsland(an.islandId), 'the island stays (a machine sent 31 days ago)');
  } finally {
    await h.close();
    for (const m of made) assert.ok(cleared.includes(m.t));
  }
});

test('a row that throws is skipped: the other devices are revoked and the other owners warned', async () => {
  const h = await startDevHub(PUBLIC);
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const d1 = await pairDevice(h.url, an, 'One');
    const d2 = await pairDevice(h.url, an, 'Two');
    const a = makeUser(h, 'a@example.com');
    const b = makeUser(h, 'b@example.com');
    const ctx = h.hub.ctx;
    const revoke = ctx.members.revokeDevice;
    const notify = ctx.notify;
    ctx.members.revokeDevice = (id, ...rest) => {
      if (id === d1.deviceId) throw new Error('boom');
      return revoke(id, ...rest);
    };
    ctx.notify = (userId, ...rest) => {
      if (userId === a.user.id) throw new Error('boom');
      return notify(userId, ...rest);
    };
    try {
      h.clock.advance(8 * DAY); // a and b are due within 7 days (never used)
      ctx.touch.user(userIdOf(h, an.islandId));
      let r = run(h);
      assert.equal(r.warned, 1, 'b is warned although a throws');
      assert.equal(notices(h, b.user.id, 'removal_soon').length, 1);
      for (const x of [a, b]) ctx.touch.user(x.user.id);
      h.clock.advance(53 * DAY);
      ctx.touch.user(userIdOf(h, an.islandId));
      for (const x of [a, b]) ctx.touch.user(x.user.id);
      r = run(h);
      assert.equal(r.devicesExpired, 1, 'the other device is revoked');
      assert.equal((await sendAgents(h.url, d2.token, pkt())).status, 401);
      assert.equal((await sendAgents(h.url, d1.token, pkt())).status, 200, 'the throwing one stays (retried next run)');
    } finally {
      ctx.members.revokeDevice = revoke;
      ctx.notify = notify;
    }
  } finally { await h.close(); }
});

test('removalSoon leaves out islands already overdue (those are removed, not warned)', async () => {
  const h = await startDevHub(PUBLIC);
  try {
    const { islandId } = makeUser(h, 'late@example.com');
    h.hub.ctx.touch.flush(true);
    const q = (now) => h.hub.db.removalSoon({ now, idleMs: 60 * DAY, unusedMs: 14 * DAY, warnMs: 7 * DAY })
      .map((r) => r.id);
    assert.deepEqual(q(h.clock.t + 10 * DAY), [islandId], 'due in 4 days: warned');
    assert.deepEqual(q(h.clock.t + 15 * DAY), [], 'already past its removal date');
  } finally { await h.close(); }
});

test('the hub runs the reaper once shortly after boot, then hourly', async () => {
  const timers = [];
  const h = await startDevHub({ deps: { setTimeout: (fn, ms) => { timers.push(ms); return { unref() {} }; } } });
  try {
    assert.ok(timers.includes(60_000), 'a deferred first run 60 s after boot: ' + timers.join(','));
  } finally { await h.close(); }
});
