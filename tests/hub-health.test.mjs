import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startDevHub, devLogin, pairDevice, sendAgents, openStream } from './hub-helpers.mjs';

const TOKEN = 'm'.repeat(40);
const pkt = (extra = {}) => ({ v: 1, seq: 1, agents: [], ...extra });
const bearer = (token) => ({ authorization: 'Bearer ' + token });
const metrics = async (h) => (await fetch(h.url + '/metrics', { headers: bearer(TOKEN) })).text();
const sample = (text, name) => {
  const line = text.split('\n').find((l) => l.startsWith(name + ' '));
  return line ? Number(line.slice(name.length + 1)) : NaN;
};

test('HEAD / is 200 with no body', async () => {
  const h = await startDevHub();
  try {
    const r = await fetch(h.url + '/', { method: 'HEAD' });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /text\/html/);
    assert.equal((await r.text()).length, 0);
  } finally { await h.close(); }
});

test('HEAD works for /healthz and the page assets, and an unknown path stays 404', async () => {
  const h = await startDevHub();
  try {
    const r = await fetch(h.url + '/healthz', { method: 'HEAD' });
    assert.equal(r.status, 200);
    assert.equal((await r.text()).length, 0);
    const css = await fetch(h.url + '/web/styles.css', { method: 'HEAD' });
    assert.equal(css.status, 200);
    assert.match(css.headers.get('content-type') || '', /text\/css/);
    assert.equal((await css.text()).length, 0);
    assert.equal((await fetch(h.url + '/nope', { method: 'HEAD' })).status, 404);
  } finally { await h.close(); }
});

test('HEAD on the stream is 405 and opens no stream', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const r = await fetch(h.url + '/api/v1/stream', { method: 'HEAD', headers: { cookie: login.cookie } });
    assert.equal(r.status, 405);
    assert.equal(r.headers.get('allow'), 'GET');
    assert.equal(h.hub.ctx.streams.count(), 0);
  } finally { await h.close(); }
});

test('/healthz answers ok and db, and no numbers (spec C7)', async () => {
  const h = await startDevHub();
  try {
    h.clock.advance(12_500);
    const r = await fetch(h.url + '/healthz');
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await r.json(), { ok: true, db: 'ok' });
  } finally { await h.close(); }
});

test('/healthz is 503 when the database is gone', async () => {
  const h = await startDevHub();
  try {
    h.hub.db.close();
    const r = await fetch(h.url + '/healthz');
    assert.equal(r.status, 503);
    assert.deepEqual(await r.json(), { ok: false, db: 'error' });
  } finally { await h.close().catch(() => {}); }
});

test('/metrics is 404 without HUB_METRICS_TOKEN, 401 with a wrong token, 200 with the right one', async () => {
  const h = await startDevHub();
  try { assert.equal((await fetch(h.url + '/metrics', { headers: bearer(TOKEN) })).status, 404); } finally { await h.close(); }
  const g = await startDevHub({ env: { HUB_METRICS_TOKEN: TOKEN } });
  try {
    assert.equal((await fetch(g.url + '/metrics')).status, 401);
    assert.equal((await fetch(g.url + '/metrics', { headers: bearer('w'.repeat(40)) })).status, 401);
    assert.equal((await fetch(g.url + '/metrics', { headers: bearer('m'.repeat(10)) })).status, 401);
    const ok = await fetch(g.url + '/metrics', { headers: bearer(TOKEN) });
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('content-type'), 'text/plain; version=0.0.4; charset=utf-8');
    const text = await ok.text();
    for (const n of ['terrarium_uptime_seconds', 'terrarium_streams{kind="list"}', 'terrarium_islands',
      'terrarium_islands_online', 'terrarium_agents', 'terrarium_http_responses_total{class="429"}']) {
      assert.ok(sample(text, n) >= 0, n);
    }
    assert.equal(sample(text, 'terrarium_ingest_total{result="rate_limited"}'), 0);
    assert.equal(sample(text, 'terrarium_stream_refused_total{reason="user_cap"}'), 0);
    assert.ok(!text.includes(TOKEN));
  } finally { await g.close(); }
});

test('metrics count accepted and refused packets, refused streams and 429s', async () => {
  const h = await startDevHub({ env: { HUB_METRICS_TOKEN: TOKEN }, deps: { streamLimits: { perUser: 1 } } });
  try {
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const dev = await pairDevice(h.url, login, 'Laptop');
    await sendAgents(h.url, dev.token, pkt({ seq: 5 }));
    await sendAgents(h.url, dev.token, pkt({ seq: 2 })); // stale
    await sendAgents(h.url, dev.token, { nope: 1 }); // invalid
    await sendAgents(h.url, '0'.repeat(40), pkt()); // unauthorized
    assert.equal((await sendAgents(h.url, dev.token, pkt({ pad: 'x'.repeat(20000) }))).status, 413);
    let limited = 0;
    for (let i = 0; i < 12; i++) if ((await sendAgents(h.url, dev.token, pkt({ seq: 6 + i }))).status === 429) limited++;
    assert.ok(limited > 0);

    const ac = new AbortController();
    const s1 = await fetch(h.url + '/api/v1/stream', { headers: { cookie: login.cookie }, signal: ac.signal });
    assert.equal(s1.status, 200);
    assert.equal((await fetch(h.url + '/api/v1/stream', { headers: { cookie: login.cookie } })).status, 429);

    const t = await metrics(h);
    assert.ok(sample(t, 'terrarium_ingest_total{result="accepted"}') >= 1);
    assert.equal(sample(t, 'terrarium_ingest_total{result="stale_seq"}'), 1);
    assert.equal(sample(t, 'terrarium_ingest_total{result="invalid"}'), 1);
    assert.equal(sample(t, 'terrarium_ingest_total{result="unauthorized"}'), 1);
    assert.equal(sample(t, 'terrarium_ingest_total{result="too_large"}'), 1);
    assert.equal(sample(t, 'terrarium_ingest_total{result="rate_limited"}'), limited);
    assert.equal(sample(t, 'terrarium_stream_refused_total{reason="user_cap"}'), 1);
    assert.equal(sample(t, 'terrarium_stream_refused_total{reason="hub_cap"}'), 0);
    assert.equal(sample(t, 'terrarium_http_responses_total{class="429"}'), limited + 1);
    assert.equal(sample(t, 'terrarium_streams{kind="list"}'), 1);
    assert.equal(sample(t, 'terrarium_islands'), 1);
    assert.equal(sample(t, 'terrarium_islands_online'), 1);
    assert.ok(!t.includes(dev.token) && !t.includes(login.islandId), 'no token or id in metrics');
    ac.abort();
  } finally { await h.close(); }
});

test('/metrics has every metric of the new model with its labels, and nothing slotted', async () => {
  const h = await startDevHub({ env: { HUB_METRICS_TOKEN: TOKEN } });
  try {
    const t = await metrics(h);
    const names = ['terrarium_islands', 'terrarium_islands_online', 'terrarium_waitlist', 'terrarium_agents',
      'terrarium_streams{kind="list"}', 'terrarium_streams{kind="island"}', 'terrarium_streams{kind="view"}',
      'terrarium_ingest_total{result="accepted"}', 'terrarium_http_responses_total{class="2xx"}',
      'terrarium_http_responses_total{class="3xx"}', 'terrarium_http_responses_total{class="4xx"}',
      'terrarium_http_responses_total{class="5xx"}', 'terrarium_http_responses_total{class="429"}',
      'terrarium_event_loop_lag_ms{q="p50"}', 'terrarium_event_loop_lag_ms{q="p99"}', 'terrarium_rss_bytes',
      'terrarium_open_fds', 'terrarium_view_stream_refused_total{reason="device_cap"}'];
    for (const n of names) assert.ok(sample(t, n) >= 0, n);
    assert.ok(sample(t, 'terrarium_rss_bytes') > 1e6);
    assert.ok(sample(t, 'terrarium_open_fds') > 3);
    assert.ok(sample(t, 'terrarium_event_loop_lag_ms{q="p99"}') >= sample(t, 'terrarium_event_loop_lag_ms{q="p50"}'));
    assert.match(t, /# TYPE terrarium_http_responses_total counter/);
    assert.match(t, /# TYPE terrarium_event_loop_lag_ms gauge/);
    assert.ok(!/slotted/.test(t), 'no slotted metric');
    assert.ok(!t.includes('terrarium_backup_age_seconds'), 'absent without HUB_BACKUP_MARK');
    assert.ok(!/^terrarium_streams /m.test(t), 'streams only by kind');
  } finally { await h.close(); }
});

test('stream kinds, waitlist and response classes move with what happens', async () => {
  const h = await startDevHub({ env: { HUB_METRICS_TOKEN: TOKEN, HUB_MAX_ISLANDS: '1' } });
  try {
    const before = await metrics(h);
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const dev = await pairDevice(h.url, an, 'Laptop');
    await devLogin(h.url, 'bo@example.com', 'Bo'); // no place left: waits
    const onList = await openStream(h.url, an.cookie);
    const onIsland = await openStream(h.url, an.cookie, { watch: an.islandId });
    const view = await openStream(h.url, null, { path: '/api/v1/view/stream', headers: bearer(dev.viewToken) });
    const view2 = await openStream(h.url, null, { path: '/api/v1/view/stream', headers: bearer(dev.viewToken) });
    const view3 = await openStream(h.url, null, { path: '/api/v1/view/stream', headers: bearer(dev.viewToken) });
    assert.equal(view3.status, 429);
    assert.equal((await fetch(h.url + '/nope')).status, 404);
    const t = await metrics(h);
    assert.equal(sample(t, 'terrarium_waitlist'), 1);
    assert.equal(sample(t, 'terrarium_islands'), 1);
    assert.equal(sample(t, 'terrarium_streams{kind="list"}'), 1);
    assert.equal(sample(t, 'terrarium_streams{kind="island"}'), 1);
    assert.equal(sample(t, 'terrarium_streams{kind="view"}'), 2);
    assert.equal(sample(t, 'terrarium_view_stream_refused_total{reason="device_cap"}'), 1);
    const cls = (x, c) => sample(x, `terrarium_http_responses_total{class="${c}"}`);
    assert.ok(cls(t, '2xx') >= cls(before, '2xx') + 5, '2xx counted');
    assert.ok(cls(t, '3xx') >= cls(before, '3xx') + 2, 'dev login redirects counted');
    assert.equal(cls(t, '4xx'), cls(before, '4xx') + 1, 'the 404 (429 is its own class)');
    assert.equal(cls(t, '429'), cls(before, '429') + 1);
    assert.equal(cls(t, '5xx'), 0);
    for (const s of [onList, onIsland, view, view2]) s.close();
  } finally { await h.close(); }
});

test('terrarium_backup_age_seconds is the age of the HUB_BACKUP_MARK file, absent while it is missing', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-mark-'));
  const mark = path.join(dir, 'last-backup');
  const h = await startDevHub({ env: { HUB_METRICS_TOKEN: TOKEN, HUB_BACKUP_MARK: mark } });
  try {
    assert.ok(!(await metrics(h)).includes('terrarium_backup_age_seconds'), 'absent: no file yet');
    fs.writeFileSync(mark, '');
    const at = (Date.now() - 120_000) / 1000;
    fs.utimesSync(mark, at, at);
    const age = sample(await metrics(h), 'terrarium_backup_age_seconds');
    assert.ok(age >= 120 && age < 130, String(age));
  } finally {
    await h.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('/version gives only the short commit and build time of the shipped release (deploy kit VERSION file)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-version-'));
  const file = path.join(dir, 'VERSION');
  fs.writeFileSync(file, 'commit=4e8aca6f00d1e2c3b4a5968778695a4b3c2d1e0f\nshort=4e8aca6\nbuilt=2026-12-06T04:30:00Z\nref=claude/secret-branch\n');
  const h = await startDevHub({ deps: { versionFile: file } });
  try {
    const r = await fetch(h.url + '/version');
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const body = await r.text();
    assert.deepEqual(JSON.parse(body), { commit: '4e8aca6', built: '2026-12-06T04:30:00Z' });
    assert.doesNotMatch(body, /4e8aca6f00d1|secret-branch/); // never the full sha or the ref
  } finally { await h.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('/version says dev without a VERSION file, and drops fields of the wrong shape', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-version-'));
  const h = await startDevHub({ deps: { versionFile: path.join(dir, 'none') } });
  try {
    assert.deepEqual(await (await fetch(h.url + '/version')).json(), { commit: 'dev', built: null });
  } finally { await h.close(); }
  const file = path.join(dir, 'VERSION');
  fs.writeFileSync(file, 'short=<script>\nbuilt=yesterday\n');
  const h2 = await startDevHub({ deps: { versionFile: file } });
  try {
    assert.deepEqual(await (await fetch(h2.url + '/version')).json(), { commit: 'dev', built: null });
  } finally { await h2.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('terrarium_signups_total counts new accounts only (review H2), never an id', async () => {
  const h = await startDevHub({ env: { HUB_METRICS_TOKEN: TOKEN } });
  try {
    const t0 = await metrics(h);
    assert.match(t0, /# TYPE terrarium_signups_total counter/);
    assert.equal(sample(t0, 'terrarium_signups_total'), 0);
    await devLogin(h.url, 'an@example.com', 'An');
    await devLogin(h.url, 'bo@example.com', 'Bo');
    await devLogin(h.url, 'an@example.com', 'An'); // signing in again is not a sign-up
    const t = await metrics(h);
    assert.equal(sample(t, 'terrarium_signups_total'), 2);
    assert.ok(!/^terrarium_signups_total\{/m.test(t), 'no labels');
  } finally { await h.close(); }
});

test('L3: terrarium_requests_without_client_ip_total counts requests behind Cloudflare without a client IP', async () => {
  const h = await startDevHub({ env: { HUB_METRICS_TOKEN: TOKEN, HUB_TRUST_PROXY: 'cloudflare' } });
  const cf = { 'cf-connecting-ip': '203.0.113.9' };
  const scrape = async () => (await fetch(h.url + '/metrics', { headers: { ...bearer(TOKEN), ...cf } })).text();
  const n = (t) => sample(t, 'terrarium_requests_without_client_ip_total');
  try {
    const t0 = await scrape();
    assert.match(t0, /# TYPE terrarium_requests_without_client_ip_total counter/);
    assert.equal(n(t0), 0);
    // healthchecks, the deploy's checks and scrapes come without the header (from loopback or the bridge
    // gateway): never counted (review N9)
    assert.equal((await fetch(h.url + '/healthz')).status, 200);
    assert.equal((await fetch(h.url + '/healthz', { method: 'HEAD' })).status, 200);
    assert.equal((await fetch(h.url + '/version')).status, 200);
    assert.equal((await fetch(h.url + '/metrics', { headers: bearer(TOKEN) })).status, 200);
    assert.equal(n(await scrape()), 0);
    // anything else without a valid header is counted, and still answered (never refused)
    assert.equal((await fetch(h.url + '/')).status, 200);
    assert.equal((await fetch(h.url + '/', { headers: { 'cf-connecting-ip': 'nope' } })).status, 200);
    assert.equal((await fetch(h.url + '/', { headers: cf })).status, 200);
    assert.equal(n(await scrape()), 2);
  } finally { await h.close(); }
  const g = await startDevHub({ env: { HUB_METRICS_TOKEN: TOKEN } }); // not behind Cloudflare: nothing to count
  try {
    await fetch(g.url + '/');
    assert.equal(n(await metrics(g)), 0);
  } finally { await g.close(); }
});
