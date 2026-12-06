// POST /api/v1/agents beyond the happy path (final fix wave): the per-IP key before the token lookup (spec C8), the
// token cache's misses never pushing out real devices, the fixed shape of the reply (SEC-2), a revoke during the
// upload, and the general limiter's key for bearer requests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startDevHub, devLogin, pairDevice, sendAgents } from './hub-helpers.mjs';

const require = createRequire(import.meta.url);
const { createTokenCache } = require('../hub/ingest.js');

const REPLY_KEYS = new Set(['accepted', 'reason', 'seq', 'private', 'minConnector']);

test('invented tokens from one IP get 429 after the per-IP burst, before any token lookup', async () => {
  const h = await startDevHub({ deps: { limits: { ingestIp: { rate: 0.001, burst: 5 } } } });
  try {
    let lookups = 0;
    const real = h.hub.ctx.tokens.device;
    h.hub.ctx.tokens.device = (hash) => { lookups++; return real(hash); };
    const codes = [];
    for (let i = 0; i < 8; i++) codes.push((await sendAgents(h.url, 'trd_invented' + i, { v: 1, seq: 0, agents: [] })).status);
    assert.deepEqual(codes, [401, 401, 401, 401, 401, 429, 429, 429]);
    assert.equal(lookups, 5, 'a limited request never reaches the token lookup');
  } finally { await h.close(); }
});

test('a flood of cached misses never pushes a real device out of the token cache', () => {
  let queries = 0;
  const row = { id: 7, island_id: 'i', revoked_at: null, vendors: '' };
  const db = {
    getDeviceByTokenHash: (h) => { queries++; return h === 'real' ? row : null; },
    getIsland: () => ({ id: 'i', user_id: 1 }),
    getUserById: () => ({ id: 1, google_sub: 's' }),
  };
  const members = { blocked: () => null };
  const t = 0;
  const cache = createTokenCache({ db, members, now: () => t, max: 10 });
  assert.equal(cache.device('real').row, row);
  for (let i = 0; i < 10_000; i++) assert.equal(cache.device('bad' + i), null);
  const before = queries;
  assert.equal(cache.device('real').row, row);
  assert.equal(queries, before, 'the real device is still a cache hit');
  assert.ok(cache.size() <= 10 + 1000, 'misses are bounded');
});

test('every /api/v1/agents reply carries only the fixed fields (SEC-2)', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const dev = await pairDevice(h.url, a);
    const inst = { 'x-terrarium-instance': '0123456789abcdef' };
    const replies = [
      await sendAgents(h.url, dev.token, { v: 1, seq: 5, agents: [] }, inst),
      await sendAgents(h.url, dev.token, { v: 1, seq: 4, agents: [] }, inst), // stale_seq
      await sendAgents(h.url, dev.token, { v: 1, seq: 9, agents: [] }, { 'x-terrarium-instance': 'fedcba9876543210' }),
    ];
    const reasons = replies.map((r) => r.body.reason ?? 'accepted');
    assert.ok(reasons.includes('accepted') && reasons.includes('stale_seq'), reasons.join());
    for (const r of replies) {
      assert.equal(r.status, 200);
      for (const k of Object.keys(r.body)) assert.ok(REPLY_KEYS.has(k), 'unexpected reply key ' + k);
      assert.equal(typeof r.body.accepted, 'boolean');
      assert.equal(typeof r.body.private, 'boolean');
    }
  } finally { await h.close(); }
});

test('a device revoked while its body uploads is refused, and its packet never reaches live', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const dev = await pairDevice(h.url, a);
    const helpers = h.hub.ctx.helpers;
    const readBody = helpers.readBody;
    helpers.readBody = async (req, limit) => {
      const b = await readBody(req, limit);
      h.hub.ctx.members.revokeDevice(dev.deviceId, a.islandId, {});
      return b;
    };
    const r = await sendAgents(h.url, dev.token, { v: 1, seq: 0, agents: [{ key: 'a1b2c3d4e5f60718', state: 'idle' }] });
    assert.equal(r.status, 401);
    assert.equal(h.hub.live.row(a.islandId)[2], 0, 'the island never went online');
  } finally { await h.close(); }
});

test('the general limiter keys a non-trd bearer request by IP without a token lookup', async () => {
  const h = await startDevHub();
  try {
    let lookups = 0;
    const real = h.hub.ctx.tokens.device;
    h.hub.ctx.tokens.device = (hash) => { lookups++; return real(hash); };
    await fetch(h.url + '/api/config', { headers: { authorization: 'Bearer whatever' } });
    await fetch(h.url + '/api/v1/me', { headers: { authorization: 'Bearer trv_something' } });
    assert.equal(lookups, 0);
  } finally { await h.close(); }
});

test('I3: a device’s vendors are written at most once a minute (the first change at once)', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const dev = await pairDevice(h.url, a);
    const writes = [];
    const real = h.hub.db.setVendors;
    h.hub.db.setVendors = (id, csv) => { writes.push(csv); return real.call(h.hub.db, id, csv); };
    const stored = () => h.hub.db.listDevices(a.islandId).find((d) => d.id === dev.deviceId).vendors;
    let seq = 0;
    const send = async (vendors) => {
      const r = await sendAgents(h.url, dev.token, { v: 1, seq: ++seq, vendors, agents: [] });
      assert.equal(r.status, 200);
      assert.equal(r.body.accepted, true, JSON.stringify(r.body));
    };
    await send(['claude']);
    assert.deepEqual(writes, ['claude'], 'the first change is written at once');
    // a device that flips its vendors on every packet: no write until a minute has passed
    for (let i = 0; i < 20; i++) {
      h.clock.advance(300);
      await send(i % 2 ? ['claude'] : ['codex']);
    }
    assert.deepEqual(writes, ['claude']);
    h.clock.advance(60_000);
    await send(['codex']);
    assert.deepEqual(writes, ['claude', 'codex'], 'changed and a minute passed');
    assert.equal(stored(), 'codex');
    h.clock.advance(120_000);
    await send(['codex']);
    assert.equal(writes.length, 2, 'unchanged: nothing to write');
    await send(['claude', 'codex']);
    assert.deepEqual(writes, ['claude', 'codex', 'claude,codex'], 'a minute since the last write: at once');
    h.clock.advance(1000);
    await send(['claude']);
    assert.equal(writes.length, 3);
  } finally { await h.close(); }
});
