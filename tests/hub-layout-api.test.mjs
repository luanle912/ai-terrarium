// The hub's layout routes (hub/layouts.js routes, view.js's /api/v1/view/layout): read with ETag, the owner's
// writes behind session + CSRF, the body cap before parsing, removal, restart and /metrics (GĐ6b Task 4).
// The real layout checker runs (a worker), as in production.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startDevHub, devLogin, pairDevice, openStream } from './hub-helpers.mjs';
import { loadWeb } from './web.mjs';

const { LayoutDefault } = loadWeb('layout-default');
const D = LayoutDefault.make();
const DAY = 24 * 3600 * 1000;
const METRICS = 'm'.repeat(40);

const writeHeaders = (h, login, extra = {}) => ({
  cookie: login.cookie, origin: h.url, 'x-csrf-token': login.csrf, 'content-type': 'application/json', ...extra,
});
const call = (h, login, method, p, body, extra) =>
  fetch(h.url + p, { method, headers: writeHeaders(h, login, extra), body: body === undefined ? undefined : JSON.stringify(body) });
const get = (h, p, login, extra = {}) => fetch(h.url + p, { headers: { ...(login ? { cookie: login.cookie } : {}), ...extra } });
const done = (h, login, body = {}) => call(h, login, 'PUT', '/api/v1/me/layout', { baseRev: 0, tab: 'tabA', layout: D, ...body });
const layoutOf = (h, id, login, extra) => get(h, `/api/v1/islands/${id}/layout`, login, extra);

test('a member reads another island’s layout; signed out is 401', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com');
    const bo = await devLogin(h.url, 'bo@example.com');
    const r = await layoutOf(h, an.islandId, bo);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { rev: 0, layout: null });
    assert.equal((await layoutOf(h, an.islandId, null)).status, 401);
    assert.equal((await layoutOf(h, 'a'.repeat(16), bo)).status, 404, 'unknown island');
    const s = await done(h, an);
    assert.equal(s.status, 200);
    assert.equal((await s.json()).rev, 1);
    const after = await (await layoutOf(h, an.islandId, bo)).json();
    assert.equal(after.rev, 1);
    assert.equal(after.layout.v, D.v);
    // the owner's own reads
    const mine = await (await get(h, '/api/v1/me/layout', an)).json();
    assert.equal(mine.rev, 1);
    assert.equal(await (await get(h, '/api/v1/me/layout/prev', an)).json(), null, 'Done replaced the default');
    assert.equal((await done(h, an, { baseRev: 1, layout: null })).status, 200);
    const prev = await (await get(h, '/api/v1/me/layout/prev', an)).json();
    assert.equal(prev.layout.v, D.v, 'the second Done replaced the first');
  } finally { await h.close(); }
});

test('If-None-Match with the current rev is 304 with no body; after a save it is 200', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com');
    const bo = await devLogin(h.url, 'bo@example.com');
    const first = await layoutOf(h, an.islandId, bo);
    assert.equal(first.headers.get('etag'), '"0"');
    await first.text();
    const same = await layoutOf(h, an.islandId, bo, { 'if-none-match': '"0"' });
    assert.equal(same.status, 304);
    assert.equal(await same.text(), '');
    assert.equal(same.headers.get('etag'), '"0"');
    assert.equal((await done(h, an)).status, 200);
    const changed = await layoutOf(h, an.islandId, bo, { 'if-none-match': '"0"' });
    assert.equal(changed.status, 200);
    assert.equal(changed.headers.get('etag'), '"1"');
    assert.equal((await changed.json()).rev, 1);
    assert.equal((await layoutOf(h, an.islandId, bo, { 'if-none-match': 'W/"1", "7"' })).status, 304);
  } finally { await h.close(); }
});

test('the layout response is private, no-cache and never immutable', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com');
    for (const r of [await layoutOf(h, an.islandId, an), await layoutOf(h, an.islandId, an, { 'if-none-match': '"0"' })]) {
      const cc = r.headers.get('cache-control');
      assert.equal(cc, 'private, no-cache');
      assert.ok(!/immutable|no-store/.test(cc));
    }
    // the owner's own routes keep the API's no-store
    assert.equal((await get(h, '/api/v1/me/layout', an)).headers.get('cache-control'), 'no-store');
  } finally { await h.close(); }
});

test('a hidden island’s layout is 404 for members, 200 for its owner and for an admin', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com');
    const bo = await devLogin(h.url, 'bo@example.com');
    const boss = await devLogin(h.url, 'boss@example.com');
    const hide = await call(h, boss, 'POST', `/api/v1/admin/islands/${an.islandId}/hide`, { reason: 'test' });
    assert.equal(hide.status, 204);
    assert.equal((await layoutOf(h, an.islandId, bo)).status, 404);
    assert.equal((await layoutOf(h, an.islandId, an)).status, 200);
    assert.equal((await layoutOf(h, an.islandId, boss)).status, 200);
  } finally { await h.close(); }
});

test('every write without CSRF or with a foreign Origin is 403', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com');
    const writes = [
      ['PUT', '/api/v1/me/layout', { baseRev: 0, tab: 'tabA', layout: D }],
      ['PUT', '/api/v1/me/layout/draft', { baseRev: 0, tab: 'tabA', layout: D }],
      ['POST', '/api/v1/me/layout/draft/touch', { tab: 'tabA' }],
      ['DELETE', '/api/v1/me/layout/draft', { tab: 'tabA' }],
    ];
    for (const [method, p, body] of writes) {
      assert.equal((await call(h, an, method, p, body, { 'x-csrf-token': 'nope' })).status, 403, `${method} ${p} csrf`);
      assert.equal((await call(h, an, method, p, body, { origin: 'https://evil.example' })).status, 403,
        `${method} ${p} origin`);
      assert.equal((await fetch(h.url + p, { method, headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body) })).status, 401, `${method} ${p} signed out`);
    }
    assert.equal(h.hub.db.layoutInfo(an.islandId).rev, 0, 'nothing was written');
    // with both: the draft lands, is touched and dropped (the tab from the body or from ?tab=)
    assert.equal((await call(h, an, 'PUT', '/api/v1/me/layout/draft', writes[1][2])).status, 200);
    const t = await call(h, an, 'POST', '/api/v1/me/layout/draft/touch', { tab: 'tabA' });
    assert.equal(t.status, 200);
    assert.equal((await t.json()).ok, true);
    const other = await call(h, an, 'DELETE', '/api/v1/me/layout/draft?tab=tabB');
    assert.equal(other.status, 409, 'another tab cannot drop a fresh draft');
    assert.equal((await other.json()).editor, 'tabA');
    const drop = await call(h, an, 'DELETE', '/api/v1/me/layout/draft?tab=tabA');
    assert.deepEqual([drop.status, await drop.json()], [200, { ok: true }]);
    const stale = await call(h, an, 'PUT', '/api/v1/me/layout', { baseRev: 3, tab: 'tabA', layout: D });
    assert.deepEqual([stale.status, await stale.json()], [409, { ok: false, status: 409, rev: 0 }]);
    const bad = await call(h, an, 'PUT', '/api/v1/me/layout', { baseRev: 0, tab: 'bad tab!', layout: D });
    assert.deepEqual([bad.status, await bad.json()], [400, { ok: false }]);
  } finally { await h.close(); }
});

test('a 300 KB body is 413 before it is parsed', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com');
    const big = '{"baseRev":0,"tab":"tabA","layout":{"x":"' + 'x'.repeat(300 * 1024) + '"}}';
    for (const p of ['/api/v1/me/layout', '/api/v1/me/layout/draft']) {
      const r = await fetch(h.url + p, { method: 'PUT', headers: writeHeaders(h, an), body: big });
      assert.equal(r.status, 413, p);
    }
    // a body just under the cap is read and parsed (refused by the store, not by the size)
    const near = '{"baseRev":0,"tab":"tabA","layout":{"x":"' + 'x'.repeat(262144) + '"}}';
    const r = await fetch(h.url + '/api/v1/me/layout', { method: 'PUT', headers: writeHeaders(h, an), body: near });
    assert.equal(r.status, 422);
    assert.match(String((await r.json()).issues[0]), /MAX_BYTES/);
  } finally { await h.close(); }
});

test('a user with no island (waitlisted) gets 404 on /me/layout', async () => {
  const h = await startDevHub({ env: { HUB_MAX_ISLANDS: '1' } });
  try {
    await devLogin(h.url, 'an@example.com');
    const bo = await devLogin(h.url, 'bo@example.com');
    assert.equal(bo.islandId, null);
    assert.equal((await get(h, '/api/v1/me/layout', bo)).status, 404);
    assert.equal((await get(h, '/api/v1/me/layout/prev', bo)).status, 404);
    assert.equal((await call(h, bo, 'PUT', '/api/v1/me/layout', { baseRev: 0, tab: 'tabA', layout: D })).status, 404);
  } finally { await h.close(); }
});

test('after Done, someone watching the island gets an island frame with the new rev within 1 s', async () => {
  const h = await startDevHub();
  let s;
  try {
    const an = await devLogin(h.url, 'an@example.com');
    const bo = await devLogin(h.url, 'bo@example.com');
    s = await openStream(h.url, bo.cookie, { watch: an.islandId });
    assert.equal(s.status, 200);
    await s.until((e) => e.event === 'island' && e.data.id === an.islandId);
    const t0 = Date.now();
    assert.equal((await done(h, an)).status, 200);
    await s.until((e) => e.event === 'island' && e.data.id === an.islandId && e.data.rev === 1, 1000);
    assert.ok(Date.now() - t0 < 1000);
  } finally { if (s) s.close(); await h.close(); }
});

test('the view token reads its own island’s layout and nothing else', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com');
    const bo = await devLogin(h.url, 'bo@example.com');
    const dev = await pairDevice(h.url, an);
    assert.equal((await done(h, an)).status, 200);
    const auth = { authorization: 'Bearer ' + dev.viewToken };
    const r = await get(h, '/api/v1/view/layout', null, auth);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('etag'), '"1"');
    assert.equal(r.headers.get('cache-control'), 'private, no-cache');
    assert.equal((await r.json()).rev, 1);
    assert.equal((await get(h, '/api/v1/view/layout', null, { ...auth, 'if-none-match': '"1"' })).status, 304);
    // no other island, no other route
    assert.equal((await get(h, '/api/v1/view/layout?island=' + bo.islandId, null, auth)).headers.get('etag'), '"1"');
    assert.equal((await get(h, `/api/v1/islands/${bo.islandId}/layout`, null, auth)).status, 401);
    assert.equal((await get(h, '/api/v1/me/layout', null, auth)).status, 401);
    assert.equal((await get(h, '/api/v1/view/layout', null, { authorization: 'Bearer trv_nope' })).status, 401);
  } finally { await h.close(); }
});

test('removing the island (self, admin, reaper) makes its layout 404', async () => {
  const h = await startDevHub({ env: { HUB_ALLOWED_DOMAINS: '*' } });
  try {
    const boss = await devLogin(h.url, 'boss@example.com');
    const watcher = await devLogin(h.url, 'zed@example.com');
    const self = await devLogin(h.url, 'an@example.com');
    const byAdmin = await devLogin(h.url, 'bo@example.com');
    const idle = await devLogin(h.url, 'cy@example.com');
    for (const l of [self, byAdmin, idle]) {
      assert.equal((await done(h, l)).status, 200);
      assert.equal((await layoutOf(h, l.islandId, watcher)).status, 200);
    }
    const name = h.hub.db.getIsland(self.islandId).name;
    assert.equal((await call(h, self, 'POST', '/api/v1/me/delete', { confirm: name })).status, 204);
    assert.equal((await call(h, boss, 'POST', `/api/v1/admin/islands/${byAdmin.islandId}/delete`, {})).status, 204);
    // the reaper: cy's island goes after 60 idle days (a fresh account looks afterwards)
    h.clock.advance(61 * DAY);
    h.hub.ctx.reaper.runOnce(h.clock.t);
    const later = await devLogin(h.url, 'dee@example.com');
    for (const l of [self, byAdmin, idle]) {
      assert.equal(h.hub.db.getIsland(l.islandId), undefined, 'the island is gone');
      assert.equal(h.hub.db.getLayout(l.islandId), null, 'its layout row went with it');
      assert.equal((await layoutOf(h, l.islandId, later)).status, 404);
    }
  } finally { await h.close(); }
});

test('after a hub restart the island frame still carries the saved rev', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-layout-restart-'));
  const env = { HUB_DB: path.join(dir, 'hub.sqlite'), HUB_METRICS_TOKEN: METRICS };
  const h = await startDevHub({ env });
  let id;
  try {
    const an = await devLogin(h.url, 'an@example.com');
    id = an.islandId;
    assert.equal((await done(h, an)).status, 200);
    assert.equal((await done(h, an, { baseRev: 1, layout: null })).status, 200, 'back to the default is rev 2');
    const m = await (await fetch(h.url + '/metrics', { headers: { authorization: 'Bearer ' + METRICS } })).text();
    assert.match(m, /^terrarium_layout_queue 0$/m);
    assert.match(m, /^terrarium_layout_saves_total\{result="ok"\} 2$/m);
    assert.match(m, /^terrarium_layout_saves_total\{result="conflict"\} 0$/m);
  } finally { await h.close(); }
  const g = await startDevHub({ env });
  try {
    assert.equal(JSON.parse(g.hub.live.frame(id)).rev, 2);
    const bo = await devLogin(g.url, 'bo@example.com');
    assert.equal((await layoutOf(g, id, bo)).headers.get('etag'), '"2"');
  } finally {
    await g.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
