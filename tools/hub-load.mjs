#!/usr/bin/env node
// Load test for a DEV hub (spec D8): many islands sending packets, many viewers on streams.
//
//   node tools/hub-load.mjs --url http://127.0.0.1:<port> [--islands 1000] [--viewers 2500] [--busy 0.3]
//        [--seconds 120] [--token <HUB_METRICS_TOKEN>] [--workers 4] [--busy-ms 500] [--idle-ms 30000]
//        [--list-share 0.2] [--layouts 0] [--saves-per-min 0]
//
// The hub must run with HUB_DEV_LOGIN=1 (accounts come from /auth/dev) and HUB_TRUST_PROXY=cloudflare: every simulated
// person gets its own CF-Connecting-IP (10.x.y.z), so the per-IP caps (5 sign-ups a day, 10 pairings an hour, 20
// streams) apply per person as they would behind Cloudflare, with no override in the hub. HUB_MAX_ISLANDS must be at
// least --islands; HUB_METRICS_TOKEN (or --token) lets the tool read /metrics every 10 s.
//
// Setup: for island i, sign in as load-<i>@example.com, pair one machine (device/start -> approve -> token).
// Run: a busy island (the first --busy share) sends a changed packet every --busy-ms (the connector sends at most
// 2 a second); an idle one sends the same two idle agents every --idle-ms (the connector's heartbeat). Every packet of
// a busy island carries a marker agent whose key is 'e' + the send time in ms (15 hex digits), so a viewer reads the
// latency from send to frame off the frame itself, in any worker. Viewer v signs in as person v % islands; one in
// 1 / --list-share stays on the list, the others watch the busy islands round-robin (the worst case: everyone on a busy
// island). The first island frame of each stream (the snapshot on attach) is not a latency sample.
// Output: one line per /metrics read, then p50/p99 latency, streams cut (any stream that ends before the run does),
// silent streams (still open at the end, but an island stream with no new frame in its last SILENT_ISLAND_MS or a
// list stream with no event at all in its last SILENT_LIST_MS: pings come every 25 s), 429s, the hub's worst
// event-loop p99 and RSS, the tool's own event-loop p99, and PASS/FAIL against the thresholds: hub event-loop p99 <
// 100 ms, viewer latency p99 < 2000 ms, no stream cut or silent, hub RSS < 400 MB. Without /metrics data (no token,
// a wrong one, every read failed, a metric missing) the lag and RSS checks FAIL. Exit code 1 on FAIL.
// The token can come from HUB_METRICS_TOKEN instead of --token (keeps it out of the process list).
// Layouts (GĐ6b's gate): --layouts N gives the first N islands a real-size layout of their own at setup (PUT
// /api/v1/me/layout as its owner, CSRF and Origin as the page sends them; the documents take turns: the heavy layout
// at every limit, tools/fixtures/heavy-layout.js, 403 items; town('m') and town('l'), tools/fixtures/town-layout.js);
// --saves-per-min M has the main thread send M Done saves a minute during the run, spread evenly over those N islands
// in turn, each its island's document with one small change (nextId moved on) over its current revision, so every
// save runs the whole path: limits, size, migrate, clean, the rules in the checker, the write and the island frame.
// Printed: the setup saves' and the run's save latencies (p50/p99/max, ms) and their 2xx/409/429/4xx/5xx counts. With
// --layouts > 0 two more checks: every setup layout saved, and no save answered 5xx (a 503 for a full check queue
// counts). The hub's event-loop p99 < 100 ms still decides the run with the saves going on.
// Use a fresh hub (empty HUB_DB) for each run: a rerun pairs a second machine per island, and the first machine's last
// packet (with its old marker) stays merged in for 90 s, so island streams look silent.

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import http from 'node:http';

const LIMITS = { lagP99Ms: 100, latencyP99Ms: 2000, cuts: 0, rssBytes: 400 * 1024 * 1024 };
const SILENT_ISLAND_MS = 5000; // a busy island changes every --busy-ms; its frames come at least once a second
const SILENT_LIST_MS = 30_000;
const ipOf = (i) => `10.${(i >> 8) & 255}.${i & 255}.1`;
const hex16 = (n) => n.toString(16).padStart(16, '0');
const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] : NaN);

function args(argv) {
  const o = {
    url: '', islands: 1000, viewers: 2500, busy: 0.3, seconds: 120, token: process.env.HUB_METRICS_TOKEN || '',
    workers: 4, 'busy-ms': 500, 'idle-ms': 30000, 'list-share': 0.2, layouts: 0, 'saves-per-min': 0,
  };
  for (let i = 2; i < argv.length; i += 2) {
    const k = argv[i].replace(/^--/, '');
    if (!(k in o)) throw new Error('unknown option --' + k);
    o[k] = typeof o[k] === 'number' ? Number(argv[i + 1]) : argv[i + 1];
  }
  if (!o.url) throw new Error('--url is required');
  if (o.layouts > o.islands) throw new Error('--layouts cannot be more than --islands');
  if (o['saves-per-min'] > 0 && !(o.layouts > 0)) throw new Error('--saves-per-min needs --layouts');
  o.url = o.url.replace(/\/+$/, '');
  return o;
}

// ---------- main thread: setup, workers, /metrics, summary ----------

async function setupOne(url, i) {
  const ip = { 'cf-connecting-ip': ipOf(i) };
  const q = new URLSearchParams({ email: `load-${i}@example.com`, name: `Load ${i}` });
  const r = await fetch(`${url}/auth/dev?${q}`, { redirect: 'manual', headers: ip });
  if (r.status !== 302) throw new Error(`dev login ${i}: ${r.status} (is HUB_DEV_LOGIN=1 set?)`);
  const cookie = r.headers.getSetCookie().map((c) => c.split(';')[0]).find((c) => /^(__Host-)?tr_sess=/.test(c));
  const cfg = await (await fetch(`${url}/api/config`, { headers: { cookie, ...ip } })).json();
  if (!cfg.me || !cfg.me.islandId) throw new Error(`person ${i} has no island (raise HUB_MAX_ISLANDS)`);
  const json = { 'content-type': 'application/json', ...ip };
  const st = await fetch(`${url}/api/v1/device/start`, {
    method: 'POST', headers: json, body: JSON.stringify({ name: 'Load', os: 'linux', connector: '1.0.0' }),
  });
  if (st.status !== 200) throw new Error(`device start ${i}: ${st.status} (is HUB_TRUST_PROXY=cloudflare set?)`);
  const start = await st.json();
  const ap = await fetch(`${url}/device/approve`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie, origin: url, ...ip },
    body: new URLSearchParams({ csrf: cfg.csrf, user_code: start.user_code }),
  });
  if (ap.status !== 200) throw new Error(`approve ${i}: ${ap.status}`);
  const t = await fetch(`${url}/api/v1/device/token`, {
    method: 'POST', headers: json, body: JSON.stringify({ device_code: start.device_code }),
  });
  if (t.status !== 200) throw new Error(`device token ${i}: ${t.status}`);
  return { cookie, csrf: cfg.csrf, ip: ipOf(i), islandId: cfg.me.islandId, token: (await t.json()).token };
}

// ---------- layouts: real-size documents saved as their owners save them ----------

async function layoutDocs() {
  const { heavy } = await import('./fixtures/heavy-layout.js');
  const { town } = await import('./fixtures/town-layout.js');
  return [heavy(), town('m'), town('l')];
}

function saveStats() {
  return { lat: [], ok: 0, conflict: 0, limited: 0, other4xx: 0, fail5xx: 0, failed: 0 };
}

// One Done: PUT /api/v1/me/layout as island p's owner, over its current revision (p.rev, moved on by the answer).
async function saveLayout(url, p, doc, st) {
  const t = performance.now();
  try {
    const r = await fetch(url + '/api/v1/me/layout', {
      method: 'PUT',
      headers: {
        'content-type': 'application/json', cookie: p.cookie, origin: url, 'x-csrf-token': p.csrf,
        'cf-connecting-ip': p.ip,
      },
      body: JSON.stringify({ baseRev: p.rev, tab: 'load-tab', layout: doc }),
    });
    const b = await r.json().catch(() => null);
    st.lat.push(performance.now() - t);
    if (b && Number.isInteger(b.rev)) p.rev = b.rev;
    if (r.status === 200) st.ok++;
    else if (r.status === 409) st.conflict++;
    else if (r.status === 429) st.limited++;
    else if (r.status >= 500) st.fail5xx++;
    else st.other4xx++;
    return r.status;
  } catch {
    st.failed++;
    return 0;
  }
}

function saveLine(name, st) {
  const lat = st.lat.slice().sort((a, b) => a - b);
  const f = (v) => (Number.isFinite(v) ? v.toFixed(0) : '-');
  return `${name}: ${lat.length} sent, latency p50 ${f(pct(lat, 50))} ms, p99 ${f(pct(lat, 99))} ms, max ` +
    `${f(lat.at(-1))} ms; 200 ${st.ok}, 409 ${st.conflict}, 429 ${st.limited}, other 4xx ${st.other4xx}, ` +
    `5xx ${st.fail5xx}, no answer ${st.failed}`;
}

async function pool(n, width, fn) {
  const out = new Array(n);
  let next = 0;
  await Promise.all(Array.from({ length: width }, async () => {
    while (next < n) { const i = next++; out[i] = await fn(i); }
  }));
  return out;
}

function parseMetrics(text) {
  const m = {};
  for (const line of text.split('\n')) {
    if (!line || line[0] === '#') continue;
    const sp = line.lastIndexOf(' ');
    m[line.slice(0, sp)] = Number(line.slice(sp + 1));
  }
  return m;
}

async function readMetrics(o) {
  if (!o.token) return null;
  const r = await fetch(o.url + '/metrics', { headers: { authorization: 'Bearer ' + o.token } });
  return r.status === 200 ? parseMetrics(await r.text()) : null;
}

async function main() {
  const o = args(process.argv);
  const t0 = Date.now();
  if (!(await readMetrics(o).catch(() => null))) {
    console.log('warning: /metrics cannot be read (set HUB_METRICS_TOKEN or --token): the lag and RSS checks will FAIL');
  }
  console.log(`setup: ${o.islands} islands, ${o.viewers} viewers, ${Math.round(o.busy * 100)}% busy, ${o.seconds} s`);
  const people = await pool(o.islands, 32, (i) => setupOne(o.url, i));
  console.log(`setup done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const docs = o.layouts > 0 ? await layoutDocs() : [];
  const owners = people.slice(0, o.layouts).map((p, i) => ({ ...p, rev: 0, doc: docs[i % docs.length], seq: 0 }));
  const setupSaves = saveStats();
  if (owners.length) {
    await pool(owners.length, 8, (i) => saveLayout(o.url, owners[i], owners[i].doc, setupSaves));
    console.log(saveLine(`layouts at setup (${owners.length})`, setupSaves));
  }
  const nBusy = Math.round(o.islands * o.busy);
  const listEvery = o['list-share'] > 0 ? Math.round(1 / o['list-share']) : Infinity;
  const islands = people.map((p, i) => ({ token: p.token, ip: p.ip, busy: i < nBusy }));
  let w = 0;
  const viewers = Array.from({ length: o.viewers }, (_, v) => {
    const p = people[v % o.islands];
    const watch = v % listEvery === 0 || nBusy === 0 ? null : people[w++ % nBusy].islandId;
    return { cookie: p.cookie, ip: p.ip, watch };
  });
  const run = { url: o.url, busyMs: o['busy-ms'], idleMs: o['idle-ms'] };
  const workers = Array.from({ length: o.workers }, (_, k) => new Worker(new URL(import.meta.url), {
    workerData: {
      run, islands: islands.filter((_, i) => i % o.workers === k), viewers: viewers.filter((_, i) => i % o.workers === k),
    },
  }));
  const msgs = workers.map((wk) => {
    const box = { ready: null, result: null };
    box.ready = new Promise((res) => wk.once('message', res));
    return { wk, box };
  });
  const ready = await Promise.all(msgs.map((m) => m.box.ready));
  const refusedAtOpen = ready.reduce((a, r) => a + r.refused, 0);
  console.log(`streams open: ${ready.reduce((a, r) => a + r.open, 0)}, refused: ${refusedAtOpen}`);
  const results = msgs.map((m) => new Promise((res) => m.wk.once('message', res)));
  workers.forEach((wk) => wk.postMessage('go'));

  const samples = [];
  const start = Date.now();
  // the Done saves of the run: one every 60 / M s, the owners in turn
  const runSaves = saveStats();
  let saveTimer = null;
  if (owners.length && o['saves-per-min'] > 0) {
    let next = 0;
    saveTimer = setInterval(() => {
      const p = owners[next++ % owners.length];
      p.seq++;
      saveLayout(o.url, p, { ...p.doc, nextId: (p.doc.nextId || 0) + p.seq }, runSaves);
    }, 60_000 / o['saves-per-min']);
  }
  await new Promise((resolve) => {
    const tick = setInterval(async () => {
      const s = Math.round((Date.now() - start) / 1000);
      const m = await readMetrics(o).catch(() => null);
      if (m) {
        samples.push(m);
        const g = (k) => m[k] ?? NaN;
        console.log(`t=${s}s lag p50/p99 ${g('terrarium_event_loop_lag_ms{q="p50"}')}/` +
          `${g('terrarium_event_loop_lag_ms{q="p99"}')} ms, rss ${(g('terrarium_rss_bytes') / 1048576).toFixed(0)} MB, ` +
          `streams list/island/view ${g('terrarium_streams{kind="list"}')}/${g('terrarium_streams{kind="island"}')}/` +
          `${g('terrarium_streams{kind="view"}')}, online ${g('terrarium_islands_online')}, ` +
          `accepted ${g('terrarium_ingest_total{result="accepted"}')}, 429 ${g('terrarium_http_responses_total{class="429"}')}, ` +
          `5xx ${g('terrarium_http_responses_total{class="5xx"}')}, fds ${g('terrarium_open_fds')}`);
      } else console.log(`t=${s}s (no /metrics: set HUB_METRICS_TOKEN or --token)`);
      if (Date.now() - start >= o.seconds * 1000) { clearInterval(tick); resolve(); }
    }, 10_000);
  });
  clearInterval(saveTimer);
  workers.forEach((wk) => wk.postMessage('stop'));
  const res = await Promise.all(results);
  await Promise.all(workers.map((wk) => wk.terminate()));

  const lat = res.flatMap((r) => Array.from(r.latencies)).sort((a, b) => a - b);
  const sum = (k) => res.reduce((a, r) => a + r[k], 0);
  // NaN (never -Infinity) when there is no sample or one lacks the metric, so the check below cannot pass by accident
  const worst = (k) => (samples.length ? Math.max(...samples.map((m) => m[k] ?? NaN)) : NaN);
  const lagMax = worst('terrarium_event_loop_lag_ms{q="p99"}');
  const rssMax = worst('terrarium_rss_bytes');
  const toolLag = Math.max(...res.map((r) => r.lagP99));
  const cuts = sum('cut');
  const silent = sum('silent');
  const secs = (Date.now() - start) / 1000;
  console.log('---');
  console.log(`viewer latency send->frame: p50 ${pct(lat, 50)} ms, p99 ${pct(lat, 99)} ms, max ${lat.at(-1)} ms ` +
    `(${lat.length} samples)`);
  console.log(`packets: ${sum('sent')} sent (${(sum('sent') / secs).toFixed(0)}/s), ${sum('ok')} ok, ` +
    `${sum('limited')} answered 429, ${sum('failed')} failed`);
  console.log(`streams: ${sum('open')} open at start, ${refusedAtOpen} refused (429), ${cuts} cut during the run, ` +
    `${silent} silent at the end, ${sum('restarting')} restarting events`);
  if (owners.length) console.log(saveLine(`layout saves during the run (${o['saves-per-min']}/min)`, runSaves));
  console.log(`hub: event-loop p99 worst ${lagMax} ms, RSS worst ${(rssMax / 1048576).toFixed(0)} MB; ` +
    `load tool event-loop p99 worst ${toolLag.toFixed(1)} ms`);
  const checks = [
    ['hub event-loop p99 < 100 ms', Number.isFinite(lagMax) && lagMax < LIMITS.lagP99Ms, !Number.isFinite(lagMax)],
    ['viewer latency p99 < 2000 ms', Number.isFinite(pct(lat, 99)) && pct(lat, 99) < LIMITS.latencyP99Ms, !lat.length],
    ['no stream cut or silent', cuts === LIMITS.cuts && silent === 0 && refusedAtOpen === 0],
    ['hub RSS < 400 MB', Number.isFinite(rssMax) && rssMax < LIMITS.rssBytes, !Number.isFinite(rssMax)],
  ];
  if (owners.length) {
    checks.push(['every setup layout saved', setupSaves.ok === owners.length]);
    checks.push(['no layout save answered 5xx or not at all',
      setupSaves.fail5xx + setupSaves.failed + runSaves.fail5xx + runSaves.failed === 0]);
  }
  for (const [name, ok, noData] of checks) console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${noData ? ' (no data)' : ''}`);
  process.exitCode = checks.every(([, ok]) => ok) ? 0 : 1;
}

// ---------- worker: senders and viewers ----------

function worker() {
  const { run, islands, viewers } = workerData;
  const u = new URL(run.url);
  const agent = new http.Agent({ keepAlive: true, maxSockets: 64 });
  const lag = monitorEventLoopDelay({ resolution: 10 });
  const st = { sent: 0, ok: 0, limited: 0, failed: 0, open: 0, refused: 0, cut: 0, silent: 0, restarting: 0 };
  const latencies = [];
  let measuring = false;
  let stopping = false;
  const timers = [];
  const streams = [];
  const STATES = ['thinking', 'tool', 'talking', 'tool'];
  const KINDS = ['read', 'edit', 'shell', 'search'];

  function post(isl) {
    if (stopping) return;
    isl.seq++;
    const agents = isl.busy
      ? [
        { key: 'e' + Date.now().toString(16).padStart(15, '0'), parent: null, state: 'thinking', room: null },
        ...[1, 2, 3].map((k) => ({
          key: hex16(k), parent: null, state: STATES[(isl.seq + k) % 4], toolKind: KINDS[(isl.seq * k) % 4], room: null,
        })),
      ]
      : [{ key: hex16(1), state: 'idle', room: null }, { key: hex16(2), state: 'idle', room: null }];
    const body = JSON.stringify({ v: 1, seq: isl.seq, vendors: ['claude'], agents });
    st.sent++;
    const req = http.request({
      host: u.hostname, port: u.port, path: '/api/v1/agents', method: 'POST', agent,
      headers: {
        'content-type': 'application/json', authorization: 'Bearer ' + isl.token, 'cf-connecting-ip': isl.ip,
        'content-length': Buffer.byteLength(body),
      },
    }, (res) => {
      if (res.statusCode === 200) st.ok++;
      else if (res.statusCode === 429) st.limited++;
      else st.failed++;
      res.resume();
    });
    req.on('error', () => { st.failed++; });
    req.end(body);
  }

  function openStream(v) {
    return new Promise((resolve) => {
      const s = { v, first: true, last: null, ended: false, buf: '', lastAt: Date.now(), frameAt: Date.now() };
      const path = '/api/v1/stream' + (v.watch ? '?watch=' + v.watch : '');
      const req = http.get({
        host: u.hostname, port: u.port, path, agent: false,
        headers: { cookie: v.cookie, 'cf-connecting-ip': v.ip, accept: 'text/event-stream' },
      }, (res) => {
        if (res.statusCode !== 200) { st.refused++; res.resume(); return resolve(null); }
        st.open++;
        s.req = req;
        res.setEncoding('utf8');
        res.on('data', (c) => {
          s.buf += c;
          let i;
          while ((i = s.buf.indexOf('\n\n')) >= 0) { onEvent(s, s.buf.slice(0, i)); s.buf = s.buf.slice(i + 2); }
        });
        const end = () => { if (!s.ended) { s.ended = true; if (!stopping) st.cut++; } };
        res.on('end', end);
        res.on('close', end);
        resolve(s);
      });
      req.on('error', () => { if (!s.req) { st.refused++; resolve(null); } else if (!s.ended && !stopping) { s.ended = true; st.cut++; } });
    });
  }

  function onEvent(s, block) {
    s.lastAt = Date.now();
    if (block.startsWith('event: restarting')) { st.restarting++; return; }
    if (!block.startsWith('event: island\n')) return;
    const at = Date.now();
    const d = block.indexOf('\ndata: ');
    if (d < 0) return;
    let f;
    try { f = JSON.parse(block.slice(d + 7)); } catch { return; }
    const m = (f.agents || []).find((a) => a.key && a.key[0] === 'e');
    if (!m || m.key === s.last) return;
    s.last = m.key;
    s.frameAt = at;
    if (s.first) { s.first = false; return; } // the snapshot on attach
    if (measuring) latencies.push(at - parseInt(m.key.slice(1), 16));
  }

  (async () => {
    lag.enable();
    for (const isl of islands) {
      isl.seq = 0;
      const every = isl.busy ? run.busyMs : run.idleMs;
      const kick = setTimeout(() => { post(isl); timers.push(setInterval(() => post(isl), every)); },
        Math.floor(Math.random() * every));
      timers.push(kick);
    }
    // open the streams 50 at a time
    for (let i = 0; i < viewers.length; i += 50) {
      const got = await Promise.all(viewers.slice(i, i + 50).map(openStream));
      streams.push(...got.filter(Boolean));
    }
    parentPort.postMessage({ open: st.open, refused: st.refused });
    parentPort.on('message', (msg) => {
      if (msg === 'go') { measuring = true; lag.reset(); return; }
      if (msg !== 'stop') return;
      measuring = false;
      stopping = true;
      timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
      const lagP99 = lag.percentile(99) / 1e6;
      const t = Date.now();
      for (const s of streams) {
        if (s.ended) continue;
        if (s.v.watch ? t - s.frameAt > SILENT_ISLAND_MS : t - s.lastAt > SILENT_LIST_MS) st.silent++;
      }
      for (const s of streams) s.req.destroy();
      agent.destroy();
      parentPort.postMessage({ ...st, lagP99, latencies: Float64Array.from(latencies) });
    });
  })();
}

if (isMainThread) main().catch((e) => { console.error(e.message); process.exit(2); });
else worker();
