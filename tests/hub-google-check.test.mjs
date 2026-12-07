import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startDevHub, pairDevice, sendAgents, openStream, makeGoogle, googleLogin, devLogin } from './hub-helpers.mjs';

const HOUR = 3600 * 1000;
const pkt = (seq = 1) => ({ v: 1, seq, agents: [{ key: 'a1b2c3d4e5f60718', state: 'tool', toolKind: 'edit' }] });
// streams.js timers 50x faster, so the 5 s list patch comes within ~100 ms.
const fastStreams = { streamTimers: { setInterval: (fn, ms) => setInterval(fn, Math.max(1, ms / 50)), clearInterval } };
const banReason = (h, user) => {
  const mark = h.hub.db.getMark(h.hub.ctx.members.subHash(user.google_sub));
  return mark && mark.kind === 'banned' ? mark.reason : null;
};

// A hub wired to the fake Google, one signed-in user with a refresh token, a paired machine and a live island.
async function setup(email = 'an@example.com') {
  let h;
  const google = makeGoogle({ now: () => h.clock.t });
  h = await startDevHub({ google, deps: fastStreams });
  const login = await googleLogin(h.url, google, email);
  const dev = await pairDevice(h.url, login, 'Laptop');
  assert.equal((await sendAgents(h.url, dev.token, pkt())).status, 200);
  const user = h.hub.db.getUserBySub('g:' + email);
  return { h, google, login, dev, user, db: h.hub.db, check: h.hub.ctx.googleCheck };
}
const idToken = (h, google, user, over = {}) => {
  const nowS = Math.floor(h.clock.t / 1000);
  return google.sign({ iss: 'https://accounts.google.com', aud: 'test-client', sub: user.google_sub, email: user.email, email_verified: true, hd: 'example.com', iat: nowS, exp: nowS + 3600, ...over });
};
const revokeCalls = (g) => g.calls.filter((c) => c.url.endsWith('/revoke'));
const tokenCalls = (g) => g.calls.filter((c) => c.params.grant_type === 'refresh_token');

test('invalid_grant bans with google_revoked', async () => {
  const { h, google, login, dev, user, db, check } = await setup();
  const viewer = await googleLogin(h.url, google, 'bo@example.com');
  const own = await openStream(h.url, login.cookie);
  const other = await openStream(h.url, viewer.cookie);
  // a viewer without a refresh token (never checked, never banned) watches the list
  const third = await openStream(h.url, (await devLogin(h.url, 'cu@example.com', 'Cu')).cookie);
  try {
    for (const s of [own, other, third]) await s.until((e) => e.event === 'world');
    assert.ok(db.getUserById(user.id).refresh_enc);
    google.calls.length = 0;
    google.onToken = () => ({ status: 400, body: { error: 'invalid_grant' } });
    h.clock.advance(25 * HOUR);
    const r = await check.runOnce();
    assert.equal(r.banned, 2); // bo has a refresh token and a session too, and gets the same answer
    assert.equal(banReason(h, user), 'google_revoked');
    assert.equal(db.sessionTokensForUser(user.id).length, 0);
    await own.done; // the banned user's stream ends
    assert.ok(await third.until((e) => e.event === 'world.patch' && e.data.rm.includes(dev.islandId)), 'the island is hidden');
    assert.equal((await sendAgents(h.url, dev.token, pkt(2))).status, 401);
    assert.equal(db.getUserById(user.id).refresh_enc, null);
    assert.ok(revokeCalls(google).length >= 1);
    assert.ok(db.listAudit().some((a) => a.action === 'user_banned' && a.target === `user:${user.id}` && a.detail === 'google_revoked'));
    assert.ok(db.getIslandByUser(user.id), 'the islands row is kept');
    // a banned user is not asked about again
    google.calls.length = 0;
    h.clock.advance(25 * HOUR);
    assert.equal((await check.runOnce()).banned, 0);
    assert.equal(tokenCalls(google).length, 0);
  } finally { own.close(); other.close(); third.close(); await h.close(); }
});

test('network error and 5xx do not ban; 72 h of errors writes one warning', async () => {
  const { h, google, user, db, check } = await setup();
  try {
    let mode = 'throw';
    google.onToken = () => { if (mode === 'throw') throw new Error('offline'); return { status: 503, body: {} }; };
    const warnings = () => db.listAudit().filter((a) => a.action === 'google_check_failing');
    h.clock.advance(25 * HOUR);
    for (let i = 0; i < 73; i++) {
      mode = i % 2 ? '503' : 'throw';
      const r = await check.runOnce();
      assert.equal(r.failed, 1);
      assert.equal(r.banned, 0);
      if (i === 70) assert.equal(warnings().length, 0, 'not yet 72 h');
      h.clock.advance(HOUR);
    }
    assert.equal(banReason(h, user), null);
    assert.equal(warnings().length, 1);
    assert.equal(warnings()[0].target, 'user:' + user.id);
    await check.runOnce();
    assert.equal(warnings().length, 1, 'only once');
    assert.notEqual(db.getUserById(user.id).check_fail_since, null);
    google.onToken = () => ({ status: 200, body: { access_token: 'at' } });
    assert.equal((await check.runOnce()).checked, 1);
    const u = db.getUserById(user.id);
    assert.equal(u.check_fail_since, null);
    assert.equal(u.check_warned_at, null);
  } finally { await h.close(); }
});

test('a refreshed id token from another domain bans', async () => {
  const { h, google, user, db, check } = await setup();
  try {
    google.onToken = () => {
      const nowS = Math.floor(h.clock.t / 1000);
      const claims = { iss: 'https://accounts.google.com', aud: 'test-client', sub: user.google_sub, email: 'an@gmail.com', email_verified: true, hd: 'gmail.com', iat: nowS, exp: nowS + 3600 };
      return { status: 200, body: { id_token: google.sign(claims) } };
    };
    h.clock.advance(25 * HOUR);
    assert.deepEqual(await check.runOnce(), { checked: 0, banned: 1, failed: 0 });
    assert.equal(banReason(h, user), 'google_revoked');
  } finally { await h.close(); }
});

test('a refreshed id token for another google account bans, a good one passes', async () => {
  const { h, google, user, db, check } = await setup();
  try {
    const answer = (sub) => () => {
      const nowS = Math.floor(h.clock.t / 1000);
      return { status: 200, body: { id_token: google.sign({ iss: 'https://accounts.google.com', aud: 'test-client', sub, email: user.email, email_verified: true, hd: 'example.com', iat: nowS, exp: nowS + 3600 }) } };
    };
    h.clock.advance(25 * HOUR);
    google.onToken = answer(user.google_sub);
    assert.deepEqual(await check.runOnce(), { checked: 1, banned: 0, failed: 0 });
    h.clock.advance(25 * HOUR);
    google.onToken = answer('someone-else');
    assert.deepEqual(await check.runOnce(), { checked: 0, banned: 1, failed: 0 });
  } finally { await h.close(); }
});

test('a failing JWKS fetch with a rotated key is a failed check, never a ban (real createJwks)', async () => {
  const { h, google, user, db, check } = await setup(); // the login primed the JWKS cache
  try {
    google.rotate(); // Google now signs with a kid the hub has not cached
    google.certsDown = true;
    google.onToken = () => ({ status: 200, body: { id_token: idToken(h, google, user) } });
    h.clock.advance(25 * HOUR);
    assert.deepEqual(await check.runOnce(), { checked: 0, banned: 0, failed: 1 });
    assert.equal(banReason(h, user), null);
    // once the endpoint is back (and the 1/min throttle has passed) the same token verifies
    google.certsDown = false;
    h.clock.advance(HOUR);
    assert.deepEqual(await check.runOnce(), { checked: 1, banned: 0, failed: 0 });
  } finally { await h.close(); }
});

test('claim failures that are not about the account (iat, aud, exp) are failed checks', async () => {
  const { h, google, user, db, check } = await setup();
  try {
    h.clock.advance(25 * HOUR);
    for (const over of [{ iat: Math.floor(h.clock.t / 1000) + 3600 }, { aud: 'other-client' }, { iss: 'https://evil.example' }]) {
      google.onToken = () => ({ status: 200, body: { id_token: idToken(h, google, user, over) } });
      assert.deepEqual(await check.runOnce(), { checked: 0, banned: 0, failed: 1 }, JSON.stringify(over));
    }
    assert.equal(banReason(h, user), null);
    // ...while an account-level failure bans
    google.onToken = () => ({ status: 200, body: { id_token: idToken(h, google, user, { email_verified: false }) } });
    assert.equal((await check.runOnce()).banned, 1);
  } finally { await h.close(); }
});

test('only invalid_grant bans: invalid_client, 429 and unparseable 200 are failed checks', async () => {
  const { h, google, user, db, check } = await setup();
  try {
    h.clock.advance(25 * HOUR);
    const answers = [
      { status: 400, body: { error: 'invalid_client' } }, { status: 401, body: { error: 'invalid_client' } },
      { status: 429, body: {} }, { status: 403, body: { error: 'invalid_grant' } },
      { status: 200, raw: 'not json at all' }, { status: 200, raw: '"a string"' }, { status: 200, raw: 'null' },
    ];
    for (const a of answers) {
      google.onToken = () => a;
      assert.deepEqual(await check.runOnce(), { checked: 0, banned: 0, failed: 1 }, JSON.stringify(a));
    }
    assert.equal(banReason(h, user), null);
    assert.equal(db.getUserById(user.id).checked_at < h.clock.t - 24 * HOUR, true, 'a failed check does not count as checked');
  } finally { await h.close(); }
});

test('one user whose check throws does not stop the next one', async () => {
  const { h, google, user, db, check } = await setup();
  try {
    const bo = await googleLogin(h.url, google, 'bo@example.com');
    assert.ok(bo.cookie);
    const boId = db.getUserBySub('g:bo@example.com').id;
    h.clock.advance(25 * HOUR);
    const real = db.markChecked;
    db.markChecked = (id, now) => { if (id === user.id) throw new Error('db hiccup'); return real(id, now); };
    const r = await check.runOnce();
    db.markChecked = real;
    assert.deepEqual(r, { checked: 1, banned: 0, failed: 0 });
    assert.equal(db.getUserById(boId).checked_at, h.clock.t);
    assert.ok(h.logs.includes('google check failed for one user'));
  } finally { await h.close(); }
});

test('concurrent runOnce calls make one token call per user', async () => {
  const { h, google, db, check } = await setup();
  try {
    await googleLogin(h.url, google, 'bo@example.com');
    h.clock.advance(25 * HOUR);
    google.calls.length = 0;
    const [a, b] = await Promise.all([check.runOnce(), check.runOnce()]);
    assert.deepEqual(a, b);
    assert.equal(a.checked, 2);
    assert.equal(tokenCalls(google).length, 2);
    void db;
  } finally { await h.close(); }
});

test('close() stops a run in progress', async () => {
  const { h, google, db, check } = await setup();
  await googleLogin(h.url, google, 'bo@example.com');
  h.clock.advance(25 * HOUR);
  let release;
  const gate = new Promise((res) => { release = res; });
  const inner = google.onToken;
  google.onToken = (p) => inner(p);
  const realFetch = h.hub.ctx.deps.fetch;
  h.hub.ctx.deps.fetch = async (...a) => { await gate; return realFetch(...a); };
  const run = check.runOnce();
  const closing = h.close();
  release();
  const r = await run;
  await closing;
  assert.ok(r.checked <= 1, 'the second user is not touched after close');
  void db;
});

test('success updates checked_at and fresh users are skipped', async () => {
  const { h, google, user, db, check } = await setup();
  try {
    assert.equal((await check.runOnce()).checked, 0); // logged in just now
    google.calls.length = 0;
    h.clock.advance(25 * HOUR);
    assert.deepEqual(await check.runOnce(), { checked: 1, banned: 0, failed: 0 });
    assert.equal(db.getUserById(user.id).checked_at, h.clock.t);
    assert.deepEqual(await check.runOnce(), { checked: 0, banned: 0, failed: 0 });
    const call = tokenCalls(google);
    assert.equal(call.length, 1);
    assert.equal(call[0].params.client_id, 'test-client');
    assert.equal(call[0].params.client_secret, 'test-secret');
    assert.match(call[0].params.refresh_token, /^rt-/);
    assert.ok(!h.logs.some((l) => l.includes('rt-')));
  } finally { await h.close(); }
});

test('users without a session or device are not checked', async () => {
  const { h, google, user, db, check } = await setup();
  try {
    db.deleteSessionsForUser(user.id);
    const island = db.getIslandByUser(user.id);
    for (const d of db.listDevices(island.id)) h.hub.ctx.members.revokeDevice(d.id, island.id);
    google.calls.length = 0;
    h.clock.advance(25 * HOUR);
    assert.deepEqual(await check.runOnce(), { checked: 0, banned: 0, failed: 0 });
    assert.equal(tokenCalls(google).length, 0);
  } finally { await h.close(); }
});

test('does nothing without a Google client id', async () => {
  const h = await startDevHub();
  try {
    assert.deepEqual(await h.hub.ctx.googleCheck.runOnce(), { checked: 0, banned: 0, failed: 0 });
  } finally { await h.close(); }
});

test('an env owner is banned too and a fresh login lifts it', async () => {
  const { h, google, user, db, check } = await setup('boss@example.com');
  try {
    assert.equal(h.hub.ctx.helpers.isOwner(user), true);
    const normal = google.onToken;
    google.onToken = () => ({ status: 401, body: { error: 'invalid_grant' } });
    h.clock.advance(25 * HOUR);
    assert.equal((await check.runOnce()).banned, 1);
    assert.equal(banReason(h, user), 'google_revoked');
    google.onToken = normal;
    const again = await googleLogin(h.url, google, 'boss@example.com');
    assert.ok(again.cookie);
    assert.equal(banReason(h, user), null);
  } finally { await h.close(); }
});

test('an unreadable refresh token is dropped, not banned', async () => {
  const { h, google, user, db, check } = await setup();
  try {
    db.raw.prepare('UPDATE users SET refresh_enc=? WHERE id=?').run('v1.rác', user.id);
    google.calls.length = 0;
    h.clock.advance(25 * HOUR);
    assert.deepEqual(await check.runOnce(), { checked: 0, banned: 0, failed: 0 });
    const u = db.getUserById(user.id);
    assert.equal(u.refresh_enc, null);
    assert.equal(banReason(h, user), null);
    assert.equal(google.calls.length, 0);
    assert.ok(db.listAudit().some((a) => a.action === 'refresh_unreadable' && a.target === 'user:' + user.id));
  } finally { await h.close(); }
});

test('a user whose refresh token was dropped loses a 7-day session after 24 h (stream closes, API 401)', async () => {
  const { h, login, user, db } = await setup();
  try {
    const stream = await openStream(h.url, login.cookie);
    assert.equal((await fetch(h.url + '/api/v1/me', { headers: { cookie: login.cookie } })).status, 200);
    db.setRefresh(user.id, null); // what the unreadable-key branch does
    h.clock.advance(24 * HOUR - 1000);
    assert.equal((await fetch(h.url + '/api/v1/me', { headers: { cookie: login.cookie } })).status, 200, 'not yet 24 h');
    h.clock.advance(1001);
    assert.equal((await fetch(h.url + '/api/v1/me', { headers: { cookie: login.cookie } })).status, 401);
    await stream.done; // closed at the next ping (the session is gone)
    assert.equal(db.sessionTokensForUser(user.id).length, 0);
  } finally { await h.close(); }
});

test('the hourly timers are unref-ed and cleared on close', async () => {
  const made = [];
  const cleared = [];
  const h = await startDevHub({ deps: {
    setInterval: (fn, ms) => { const t = setInterval(fn, ms); const rec = { ms, t, unrefd: false }; const u = t.unref.bind(t); t.unref = () => { rec.unrefd = true; return u(); }; made.push(rec); return t; },
    clearInterval: (t) => { cleared.push(t); clearInterval(t); },
  } });
  assert.ok(made.some((m) => m.ms === 3600 * 1000), 'an hourly timer exists');
  assert.ok(made.every((m) => m.unrefd), 'every hub timer is unref-ed');
  await h.close();
  for (const m of made) assert.ok(cleared.includes(m.t), 'cleared on close');
});
