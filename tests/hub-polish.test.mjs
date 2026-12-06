// The final fix wave's smaller hub rules: each test pins one cleanup item of the 6a review (fix-wave.md Part 2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import { startDevHub, devLogin, postJson, postDeviceForm } from './hub-helpers.mjs';

const require = createRequire(import.meta.url);

test('a touch flush whose transaction fails keeps its rows for the next flush', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const { db, touch } = h.hub.ctx;
    const user = db.getUserById(db.getIsland(a.islandId).user_id);
    touch.flush(true);
    const real = db.touchUsers;
    db.touchUsers = () => { throw new Error('disk full'); };
    h.clock.advance(3_600_000);
    touch.user(user.id);
    assert.throws(() => touch.flush(true));
    db.touchUsers = real;
    touch.flush(true);
    assert.equal(db.getUserById(user.id).last_seen_at, h.clock.t, 'written by the second flush');
  } finally { await h.close(); }
});

const start = async (h) => (await postJson(h.url, '/api/v1/device/start', { os: 'macos', connector: '1.0.0' })).json();
const audits = (h, action) => h.hub.db.listAudit({ limit: 500 }).filter((a) => a.action === action);
const { sha256hex } = require('../hub/auth.js');

test('an account secret that cannot be opened is a 500 that leaves the approved code in place', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const st = await start(h);
    assert.equal((await postDeviceForm(h.url, a, { user_code: st.user_code, action: 'approve' })).status, 200);
    const key = h.hub.ctx.config.secretKey;
    h.hub.ctx.config.secretKey = crypto.randomBytes(32);
    const r = await postJson(h.url, '/api/v1/device/token', { device_code: st.device_code });
    h.hub.ctx.config.secretKey = key;
    assert.equal(r.status, 500);
    assert.ok(h.hub.db.getDeviceCodeByHash(sha256hex(st.device_code)), 'the code is not burnt');
    h.clock.advance(6000); // the per-code poll interval
    const again = await postJson(h.url, '/api/v1/device/token', { device_code: st.device_code });
    assert.equal(again.status, 200, 'once the key is right the machine gets its token');
  } finally { await h.close(); }
});

test('deny: the form leads to /me and the audit row names the island', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const st = await start(h);
    const r = await postDeviceForm(h.url, a, { user_code: st.user_code, action: 'deny' });
    assert.equal(r.status, 200);
    assert.equal(new URL(r.url).pathname, '/me', 'the way on is /me (post-redirect-get)');
    const rows = audits(h, 'device_denied');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].target, 'island:' + a.islandId);
  } finally { await h.close(); }
});

test('losing the approval race is not counted as a wrong code', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const db = h.hub.ctx.db;
    const real = db.approveDeviceCode;
    db.approveDeviceCode = () => false; // another tab approved the same code a moment earlier
    for (let i = 0; i < 6; i++) {
      const st = await start(h);
      const r = await postDeviceForm(h.url, a, { user_code: st.user_code, action: 'approve' });
      assert.equal(new URL(r.url).pathname, '/device', 'back to the code form');
    }
    db.approveDeviceCode = real;
    const st = await start(h);
    const r = await postDeviceForm(h.url, a, { user_code: st.user_code, action: 'approve' });
    assert.equal(new URL(r.url).pathname, '/me', 'not locked out: approved');
  } finally { await h.close(); }
});

test('a ban takes the user off the waitlist, so no grant is spent on them', async () => {
  const h = await startDevHub({ env: { HUB_MAX_ISLANDS: '1' } });
  try {
    await devLogin(h.url, 'an@example.com');
    const b = await devLogin(h.url, 'binh@example.com');
    assert.equal(b.islandId, null);
    const { db } = h.hub.ctx;
    const bobId = db.getUserBySub('dev:binh@example.com').id;
    assert.notEqual(db.waitPosition(bobId), null);
    assert.equal(h.hub.ctx.banUser(bobId, 'spam'), true);
    assert.equal(db.waitPosition(bobId), null, 'off the waitlist');
  } finally { await h.close(); }
});

test('unban lifts the mark and shows the island again in one transaction', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const { db, members } = h.hub.ctx;
    const user = db.getUserById(db.getIsland(a.islandId).user_id);
    h.hub.ctx.banUser(user.id, 'spam');
    const setHidden = db.setHidden;
    db.setHidden = () => { throw new Error('disk full'); };
    assert.throws(() => h.hub.ctx.unbanUser(user.google_sub));
    db.setHidden = setHidden;
    assert.equal(members.blocked(user.google_sub)?.kind, 'banned', 'the failed unban left the ban in place');
    assert.equal(h.hub.ctx.unbanUser(user.google_sub), true);
    assert.equal(members.blocked(user.google_sub), null);
    assert.equal(db.getIsland(a.islandId).hidden_at, null);
  } finally { await h.close(); }
});

test('POST /api/v1/watch tells a forgotten stream (no_stream) from a missing island (not_found)', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const post = (body) => fetch(h.url + '/api/v1/watch', {
      method: 'POST', body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', cookie: a.cookie, origin: h.url, 'x-csrf-token': a.csrf },
    });
    const r = await post({ sid: 'forgotten-sid', island: a.islandId });
    assert.equal(r.status, 404);
    assert.equal((await r.json()).error.code, 'no_stream');
    const m = await post({ sid: 'forgotten-sid', island: 'zzzzzzzzzzzzzzzz' });
    assert.equal(m.status, 404);
    assert.equal((await m.json()).error.code, 'not_found');
  } finally { await h.close(); }
});
