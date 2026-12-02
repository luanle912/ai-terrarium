// The owner's machine, view-only: GET /api/v1/view/stream and /api/v1/view/layout with a trv_ token (Task 14).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startDevHub, devLogin, pairDevice, sendAgents, openStream } from './hub-helpers.mjs';

const fastStreams = { streamTimers: { setInterval: (fn, ms) => setInterval(fn, Math.max(1, ms / 50)), clearInterval } };
const pkt = (o = {}) => ({ v: 1, seq: 1, vendors: ['claude'], agents: [{ key: 'a'.repeat(16), parent: null, state: 'thinking', toolKind: null, waitReason: null, room: null }], ...o });
const bearer = (t) => ({ authorization: 'Bearer ' + t });
const view = (h, t, extra = {}) => openStream(h.url, null, { path: '/api/v1/view/stream', headers: bearer(t), ...extra });
const get = (h, p, headers) => fetch(h.url + p, { headers });

async function setup(opts = {}) {
  const h = await startDevHub({ deps: { ...fastStreams, pingMs: 25_000, ...opts } });
  const an = await devLogin(h.url, 'an@example.com', 'An');
  const dev = await pairDevice(h.url, an, 'Laptop');
  const other = await devLogin(h.url, 'bo@example.com', 'Bo');
  const odev = await pairDevice(h.url, other, 'Other');
  await sendAgents(h.url, dev.token, pkt());
  await sendAgents(h.url, odev.token, pkt());
  return { h, an, dev, other, odev };
}

test('the view stream: island of its own, ping, no hello, no world', async () => {
  const { h, dev, odev } = await setup();
  let s;
  try {
    s = await view(h, dev.viewToken);
    assert.equal(s.status, 200);
    assert.match(s.headers.get('content-type'), /text\/event-stream/);
    assert.match(s.headers.get('cache-control'), /no-store/);
    const isl = await s.until((e) => e.event === 'island');
    assert.equal(isl.data.id, dev.islandId);
    assert.equal(isl.data.agents.length, 1);
    await s.until((e) => e.event === 'ping');
    assert.ok(s.events.every((e) => e.event === 'island' || e.event === 'ping'), s.events.map((e) => e.event).join());
    // another island changing is never seen
    await sendAgents(h.url, odev.token, pkt({ seq: 2, agents: [] }));
    await new Promise((r) => setTimeout(r, 100));
    assert.ok(s.events.every((e) => e.event !== 'island' || e.data.id === dev.islandId));
  } finally { if (s) s.close(); await h.close(); }
});

test('the view token reads /api/v1/view/* and is refused everywhere else', async () => {
  const { h, dev } = await setup();
  let s;
  try {
    s = await view(h, dev.viewToken);
    assert.equal(s.status, 200);
    const lay = await get(h, '/api/v1/view/layout', bearer(dev.viewToken));
    assert.equal(lay.status, 200);
    assert.equal(lay.headers.get('cache-control'), 'private, no-cache'); // as an island's layout (GĐ6b)
    assert.deepEqual(await lay.json(), { rev: 0, layout: null });
    for (const [m, p] of [['GET', '/api/v1/stream'], ['GET', '/api/v1/me'], ['POST', '/api/v1/agents'], ['GET', '/api/config'],
      ['POST', '/api/v1/watch'], ['GET', '/api/v1/me/devices']]) {
      const r = await fetch(h.url + p, { method: m, headers: bearer(dev.viewToken), ...(m === 'POST' ? { body: '{}' } : {}) });
      assert.ok(r.status === 401 || r.status === 403 || r.status === 404, `${m} ${p} -> ${r.status}`);
      assert.ok(r.status !== 200);
    }
  } finally { if (s) s.close(); await h.close(); }
});

test('a device token, a cookie, or nothing is 401; a wrong trv_ too', async () => {
  const { h, an, dev } = await setup();
  try {
    for (const p of ['/api/v1/view/stream', '/api/v1/view/layout']) {
      for (const headers of [bearer(dev.token), { cookie: an.cookie }, {}, bearer('trv_' + 'x'.repeat(43)),
        { cookie: an.cookie, ...bearer(dev.token) }]) {
        const r = await get(h, p, headers);
        assert.equal(r.status, 401, p);
        assert.equal(r.headers.get('www-authenticate'), 'Bearer');
        assert.match(r.headers.get('cache-control'), /no-store/);
      }
    }
  } finally { await h.close(); }
});

test('a revoked machine: the stream closes at once and the token is 401', async () => {
  const { h, an, dev } = await setup();
  let s;
  try {
    s = await view(h, dev.viewToken);
    await s.until((e) => e.event === 'island');
    const r = await fetch(`${h.url}/api/v1/me/devices/${dev.deviceId}/revoke`, {
      method: 'POST', headers: { cookie: an.cookie, origin: h.url, 'x-csrf-token': an.csrf },
    });
    assert.equal(r.status, 204);
    await s.done;
    assert.equal((await view(h, dev.viewToken)).status, 401);
    assert.equal((await get(h, '/api/v1/view/layout', bearer(dev.viewToken))).status, 401);
  } finally { if (s) s.close(); await h.close(); }
});

test('a revoke behind the hub’s back is caught by the next ping', async () => {
  const { h, an, dev } = await setup();
  let s;
  try {
    s = await view(h, dev.viewToken);
    await s.until((e) => e.event === 'island');
    h.hub.db.revokeDevice(dev.deviceId, an.islandId, Date.now());
    const t0 = Date.now();
    await s.done;
    assert.ok(Date.now() - t0 < 1000);
  } finally { if (s) s.close(); await h.close(); }
});

test('a banned account loses its view stream', async () => {
  const { h, an, dev } = await setup();
  let s;
  try {
    s = await view(h, dev.viewToken);
    await s.until((e) => e.event === 'island');
    const uid = h.hub.db.getIsland(an.islandId).user_id;
    assert.equal(h.hub.ctx.banUser(uid, 'spam'), true);
    await s.done;
    assert.equal((await view(h, dev.viewToken)).status, 401);
  } finally { if (s) s.close(); await h.close(); }
});

test('a hidden island: the owner still sees its real frame', async () => {
  const { h, dev } = await setup();
  let s;
  try {
    h.hub.live.setHidden(dev.islandId, true);
    s = await view(h, dev.viewToken);
    const isl = await s.until((e) => e.event === 'island');
    assert.notEqual(isl.data.state, 'unavailable');
    assert.equal(isl.data.agents.length, 1);
  } finally { if (s) s.close(); await h.close(); }
});

test('the third view stream of one machine is refused with 429', async () => {
  const { h, dev } = await setup();
  const open = [];
  try {
    open.push(await view(h, dev.viewToken), await view(h, dev.viewToken));
    assert.ok(open.every((s) => s.status === 200));
    const third = await view(h, dev.viewToken);
    assert.equal(third.status, 429);
    assert.equal(third.headers.get('retry-after'), '30');
    assert.equal(JSON.parse(third.body).error.code, 'stream_cap');
    open[0].close();
    await open[0].done;
    await new Promise((r) => setTimeout(r, 50));
    const again = await view(h, dev.viewToken);
    assert.equal(again.status, 200);
    open.push(again);
  } finally { open.forEach((s) => s.close()); await h.close(); }
});

test('view streams do not use up the account’s browser tabs', async () => {
  const { h, an, dev } = await setup();
  const open = [];
  try {
    open.push(await view(h, dev.viewToken), await view(h, dev.viewToken));
    for (let i = 0; i < 5; i++) open.push(await openStream(h.url, an.cookie));
    assert.ok(open.every((s) => s.status === 200));
  } finally { open.forEach((s) => s.close()); await h.close(); }
});
