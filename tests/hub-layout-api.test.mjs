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

// ---- the fix wave (GĐ6b final review): I2, M1, T4 ----

// A write whose body never finishes: its answer, or 'timeout' when the hub waits for the rest of the body.
async function unfinished(h, login, method, p, { ip, wait = 1500 } = {}) {
  const http = await import('node:http');
  const u = new URL(h.url + p);
  return new Promise((resolve) => {
    const headers = { ...writeHeaders(h, login), 'content-length': '200000',
      ...(ip ? { 'cf-connecting-ip': ip } : {}) };
    const at = { host: u.hostname, port: u.port, path: u.pathname + u.search, method, headers };
    const req = http.request(at, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { text += c; });
      res.on('end', () => {
        clearTimeout(t);
        req.destroy();
        resolve({ status: res.statusCode, headers: res.headers, text });
      });
    });
    req.on('error', () => {});
    req.write('{"baseRev":0,"tab":"tabA","layout":');
    const t = setTimeout(() => { req.destroy(); resolve('timeout'); }, wait);
  });
}
// A checker that answers when told; once opened, every check answers at once.
function gated() {
  const waits = [];
  let opened = false;
  return {
    waits,
    check: () => (opened ? Promise.resolve([]) : new Promise((ok) => waits.push(ok))),
    open() { opened = true; waits.splice(0).forEach((ok) => ok([])); },
  };
}

test('I2: a limited account’s next save or draft is 429 with Retry-After before its body is read', async () => {
  const g = gated();
  const h = await startDevHub({ deps: { layoutCheck: g.check } });
  try {
    const an = await devLogin(h.url, 'an@example.com');
    const first = done(h, an); // pending in the checker: the account's next save is refused
    for (let i = 0; i < 100 && !g.waits.length; i++) await new Promise((r) => setTimeout(r, 10));
    assert.equal(g.waits.length, 1);
    const r = await unfinished(h, an, 'PUT', '/api/v1/me/layout');
    assert.notEqual(r, 'timeout', 'answered without the rest of the body');
    assert.equal(r.status, 429);
    assert.deepEqual(JSON.parse(r.text), { ok: false, status: 429 });
    assert.ok(Number(r.headers['retry-after']) >= 1);
    // a check of the account already in the checker (a save or a draft): its draft too (review M5: one per account)
    const d2 = await unfinished(h, an, 'PUT', '/api/v1/me/layout/draft');
    assert.notEqual(d2, 'timeout');
    assert.equal(d2.status, 429);
    assert.deepEqual(h.hub.ctx.layouts.stats(), { queue: 0, checking: 1 });
    g.open();
    assert.equal((await first).status, 200);
    // a free account's unfinished body is still waited for (the admission refuses nothing it should not)
    const bo = await devLogin(h.url, 'bo@example.com');
    assert.equal(await unfinished(h, bo, 'PUT', '/api/v1/me/layout', { wait: 300 }), 'timeout');
  } finally { g.open(); await h.close(); }
});

test('I2: the layout writes have a per-IP bucket, refused before the body is read', async () => {
  const h = await startDevHub({ env: { HUB_TRUST_PROXY: 'cloudflare' },
    deps: { limits: { layoutIp: { rate: 0.001, burst: 2 } } } });
  try {
    const ip = '10.9.9.9';
    const people = [];
    for (const e of ['a1', 'a2', 'a3']) people.push(await devLogin(h.url, e + '@example.com'));
    const put = (login, p) =>
      call(h, login, 'PUT', p, { baseRev: 0, tab: 'tabA', layout: D }, { 'cf-connecting-ip': ip });
    assert.equal((await put(people[0], '/api/v1/me/layout')).status, 200);
    assert.equal((await put(people[1], '/api/v1/me/layout/draft')).status, 200);
    // three accounts, one IP: the third write is over the IP's bucket, whoever sends it
    const r = await unfinished(h, people[2], 'PUT', '/api/v1/me/layout', { ip });
    assert.notEqual(r, 'timeout');
    assert.equal(r.status, 429);
    assert.deepEqual(JSON.parse(r.text), { ok: false, status: 429 });
    assert.ok(Number(r.headers['retry-after']) >= 1);
    // another IP is not limited
    assert.equal((await call(h, people[2], 'PUT', '/api/v1/me/layout', { baseRev: 0, tab: 'tabA', layout: D },
      { 'cf-connecting-ip': '10.9.9.10' })).status, 200);
  } finally { await h.close(); }
});

test('M5: at most 3 checks of one IP (an IPv6 /64) in the queue, refused before the body is read', async () => {
  const g = gated();
  const h = await startDevHub({ env: { HUB_TRUST_PROXY: 'cloudflare' }, deps: { layoutCheck: g.check } });
  try {
    const people = [];
    for (const e of ['b1', 'b2', 'b3', 'b4', 'b5']) people.push(await devLogin(h.url, e + '@example.com'));
    const at = (i) => ({ 'cf-connecting-ip': `2001:db8:5:5::${i + 1}` }); // one /64, a new address each time
    const held = [0, 1, 2].map((i) =>
      call(h, people[i], 'PUT', '/api/v1/me/layout', { baseRev: 0, tab: 'tabA', layout: D }, at(i)));
    for (let i = 0; i < 100 && g.waits.length + h.hub.ctx.layouts.stats().queue < 3; i++) {
      await new Promise((r) => setTimeout(r, 10));
    }
    assert.deepEqual(h.hub.ctx.layouts.stats(), { queue: 2, checking: 1 });
    for (const p of ['/api/v1/me/layout', '/api/v1/me/layout/draft']) {
      const r = await unfinished(h, people[3], 'PUT', p, { ip: '2001:db8:5:5::99' });
      assert.notEqual(r, 'timeout', p + ': answered without the rest of the body');
      assert.equal(r.status, 429, p);
      assert.deepEqual(JSON.parse(r.text), { ok: false, status: 429 });
      assert.equal(r.headers['retry-after'], '1');
    }
    // another network is queued, not refused
    const other = call(h, people[4], 'PUT', '/api/v1/me/layout', { baseRev: 0, tab: 'tabA', layout: D },
      { 'cf-connecting-ip': '198.51.100.7' });
    for (let i = 0; i < 100 && h.hub.ctx.layouts.stats().queue < 3; i++) await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(h.hub.ctx.layouts.stats(), { queue: 3, checking: 1 });
    g.open();
    for (const r of await Promise.all([...held, other])) assert.equal(r.status, 200);
  } finally { g.open(); await h.close(); }
});

test('M1: a touch or drop body over 16 KB is 413', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com');
    const big = JSON.stringify({ tab: 'tabA', pad: 'x'.repeat(17000) });
    for (const [m, p] of [['POST', '/api/v1/me/layout/draft/touch'], ['DELETE', '/api/v1/me/layout/draft']]) {
      const r = await fetch(h.url + p, { method: m, headers: writeHeaders(h, an), body: big });
      assert.equal(r.status, 413, p);
    }
    const ok = await call(h, an, 'DELETE', '/api/v1/me/layout/draft', { tab: 'tabA', pad: 'x'.repeat(1000) });
    assert.equal(ok.status, 200);
  } finally { await h.close(); }
});

test('T4: a layout GET whose If-None-Match is the rev answers 304 without reading the document', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com');
    const bo = await devLogin(h.url, 'bo@example.com');
    assert.equal((await done(h, an)).status, 200);
    const db = h.hub.db;
    const real = db.getLayout;
    let reads = 0;
    db.getLayout = (...a) => { reads++; return real.apply(db, a); };
    try {
      const r = await layoutOf(h, an.islandId, bo, { 'if-none-match': '"1"' });
      assert.equal(r.status, 304);
      assert.equal(r.headers.get('etag'), '"1"');
      assert.equal(reads, 0, 'not read');
      const full = await layoutOf(h, an.islandId, bo, { 'if-none-match': '"0"' });
      assert.equal(full.status, 200);
      assert.equal((await full.json()).rev, 1);
      assert.equal(reads, 1);
    } finally { db.getLayout = real; }
  } finally { await h.close(); }
});

test('T4: a hub whose layout store fails to load exits non-zero', async () => {
  const { spawn } = await import('node:child_process');
  const crypto = await import('node:crypto');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-layouts-fail-'));
  // a preload that points the layout modules' import at a file that does not exist
  const pre = path.join(dir, 'break-layouts.cjs');
  fs.writeFileSync(pre, `const url = require('node:url'); const real = url.pathToFileURL;
url.pathToFileURL = (p) => (/layout-schema\\.js$/.test(String(p)) ? real(p + '.missing') : real(p));\n`);
  const env = {
    PATH: process.env.PATH, HOME: dir, HUB_PUBLIC_URL: 'http://127.0.0.1:1', HUB_PORT: '0', HUB_DEV_LOGIN: '1',
    HUB_ALLOWED_DOMAINS: 'example.com', HUB_OWNER_EMAILS: 'boss@example.com',
    HUB_SECRET_KEY: crypto.randomBytes(32).toString('base64'), HUB_DB: path.join(dir, 'hub.sqlite'),
  };
  const server = new URL('../hub/server.js', import.meta.url).pathname;
  const child = spawn(process.execPath, ['-r', pre, server], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let err = '';
  child.stderr.on('data', (c) => { err += c; });
  const code = await new Promise((resolve) => {
    const t = setTimeout(() => { child.kill(); resolve('still running'); }, 10_000);
    child.on('exit', (c) => { clearTimeout(t); resolve(c); });
  });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(code, 1, err);
  assert.match(err, /layout store failed to load/);
});
