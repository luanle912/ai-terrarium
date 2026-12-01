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

test('deny: the page leads to /me and the audit row names the island', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const st = await start(h);
    const r = await postDeviceForm(h.url, a, { user_code: st.user_code, action: 'deny' });
    assert.equal(r.status, 200);
    const html = await r.text();
    assert.match(html, /<a class="btn ghost wide" href="\/me">/, 'the way on is /me');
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
      assert.equal((await postDeviceForm(h.url, a, { user_code: st.user_code, action: 'approve' })).status, 400);
    }
    db.approveDeviceCode = real;
    const st = await start(h);
    assert.equal((await postDeviceForm(h.url, a, { user_code: st.user_code, action: 'approve' })).status, 200,
      'not locked out');
  } finally { await h.close(); }
});
