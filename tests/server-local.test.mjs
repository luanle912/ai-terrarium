import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { hostAllowed, createHandler, listenWithRetry } = require('../server.js');
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { moduleGraph, allModuleGraphs, loadWeb } from './web.mjs';

function listen(server, port = 0) {
  return new Promise(r => server.listen(port, '127.0.0.1', () => r(server.address().port)));
}
function close(server) { return new Promise(r => { server.close(() => r()); server.closeAllConnections?.(); }); }
function request(port, { method = 'GET', path = '/', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path, headers }, res => {
      let body = ''; res.setEncoding('utf8');
      res.on('data', c => body += c); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject); req.end();
  });
}

test('hostAllowed accepts loopback names on the port only', () => {
  for (const h of ['localhost:4317', '127.0.0.1:4317', '[::1]:4317']) assert.equal(hostAllowed(h, 4317, []), true, h);
  for (const h of ['evil.example:4317', 'localhost:9999', undefined]) assert.equal(hostAllowed(h, 4317, []), false, String(h));
  assert.equal(hostAllowed('my-mac.local:4317', 4317, ['my-mac.local:4317']), true);
});

test('handler rejects foreign hosts, unknown paths and non-GET methods', async () => {
  const server = http.createServer();
  const port = await listen(server);
  server.on('request', createHandler({ snapshot: () => ({ sessions: [] }), scan: () => {}, htmlFile: '/nonexistent.html', port, allowedHosts: [], allowedOrigin: '' }));
  try {
    assert.equal((await request(port, { path: '/snapshot', headers: { Host: 'evil.example' } })).status, 403);
    assert.equal((await request(port, { path: '/nope' })).status, 404);
    assert.equal((await request(port, { method: 'POST', path: '/snapshot' })).status, 405);
    const ok = await request(port, { path: '/snapshot', headers: { Origin: 'http://localhost:3000' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.headers['access-control-allow-origin'], undefined);
    const pub = await request(port, { path: '/api/publisher' });
    assert.deepEqual(JSON.parse(pub.body), { state: 'off' });
    assert.equal(pub.headers['cache-control'], 'no-store');
    assert.equal((await request(port, { path: '/api/public-preview' })).status, 404, 'the preview of others is gone');
  } finally { await close(server); }
});

test('the page and every web/ file it loads are served, never cached stale, and nothing outside web/', async () => {
  const server = http.createServer();
  const port = await listen(server);
  server.on('request', createHandler({ snapshot: () => ({ sessions: [] }), scan: () => {}, port, allowedHosts: [], allowedOrigin: '' }));
  try {
    const page = await request(port, { path: '/' });
    assert.equal(page.status, 200);
    assert.equal(page.headers['cache-control'], 'no-cache');
    assert.match(page.body, /<script type="module" src="\/web\/main\.js"><\/script>/);
    const assets = ['/web/styles.css', ...allModuleGraphs().map(n => `/web/${n}.js`)];
    assert.ok(assets.length > 30);
    for (const a of assets) {
      const r = await request(port, { path: a });
      assert.equal(r.status, 200, a);
      assert.equal(r.headers['cache-control'], 'no-cache');
      assert.match(r.headers['content-type'], a.endsWith('.css') ? /^text\/css/ : /^text\/javascript/);
    }
    for (const bad of ['/web/../server.js', '/web/%2e%2e/server.js', '/web/i18n/../../server.js', '/web/x.html', '/web/a/b/c.js', '/web/nope.js']) {
      assert.equal((await request(port, { path: bad })).status, 404, bad);
    }
  } finally { await close(server); }
});

test('POST /api/join only answers this page: own Origin and the X-Terrarium header', async () => {
  const server = http.createServer();
  const port = await listen(server);
  let starts = 0;
  const joinFlow = { start: async () => { starts++; return { phase: 'pending', code: 'KHMT-BQXP', url: 'https://hub.example/device?code=KHMT-BQXP' }; }, status: () => ({ phase: 'idle' }) };
  server.on('request', createHandler({ snapshot: () => ({ sessions: [] }), scan: () => {}, htmlFile: '/nonexistent.html', port, allowedHosts: [], allowedOrigin: 'https://evil.example', joinFlow }));
  const post = (headers) => request(port, { method: 'POST', path: '/api/join', headers });
  try {
    assert.equal((await post({ Origin: 'https://evil.example', 'X-Terrarium': 'join' })).status, 403, 'even the CORS-allowed origin may not pair');
    assert.equal((await post({ Origin: `http://localhost:${port}` })).status, 403, 'header missing');
    assert.equal((await post({ Origin: 'http://localhost:1', 'X-Terrarium': 'join' })).status, 403, 'other port');
    assert.equal((await request(port, { method: 'OPTIONS', path: '/api/join', headers: { Origin: 'https://evil.example' } })).status, 405, 'no preflight answer');
    assert.equal(starts, 0);
    const ok = await post({ Origin: `http://localhost:${port}`, 'X-Terrarium': 'join' });
    assert.equal(ok.status, 200);
    assert.deepEqual(JSON.parse(ok.body), { phase: 'pending', code: 'KHMT-BQXP', url: 'https://hub.example/device?code=KHMT-BQXP' });
    assert.equal(starts, 1);
    assert.deepEqual(JSON.parse((await request(port, { path: '/api/join' })).body), { phase: 'idle' });
  } finally { await close(server); }
});

test('makeJoinFlow: pending, reuse while pending, joined, already joined, error', async () => {
  const { makeJoinFlow } = require('../server.js');
  let t = 1000, cfg = null, finish, fail;
  const opened = [], calls = [];
  const join = (hub, o) => new Promise((res, rej) => { calls.push(hub); assert.ok(!('name' in o), 'no device name (SEC-19)'); o.onStart({ userCode: 'KHMT-BQXP', url: hub + '/device?code=KHMT-BQXP', expiresIn: 600 }); finish = res; fail = rej; });
  const flow = makeJoinFlow({ join, readCfg: () => cfg, openBrowser: u => opened.push(u), hub: 'https://hub.example', now: () => t });
  assert.deepEqual(await flow.start(), { phase: 'pending', code: 'KHMT-BQXP', url: 'https://hub.example/device?code=KHMT-BQXP', expiresAt: 601000 });
  assert.equal((await flow.start()).code, 'KHMT-BQXP');
  assert.equal(calls.length, 1, 'a second click reuses the pending code');
  finish({}); await new Promise(r => setImmediate(r));
  assert.deepEqual(flow.status(), { phase: 'joined', hub: 'https://hub.example' });
  cfg = { hub: 'https://hub.example', token: 'trd_x', deviceSecret: 'ab'.repeat(32), accountSecret: 'cd'.repeat(32) };
  assert.deepEqual(await flow.start(), { phase: 'joined', hub: 'https://hub.example' });
  assert.deepEqual(opened, ['https://hub.example'], 'already joined: just open the world');
  cfg = { ...cfg, revoked: true };
  await flow.start();
  assert.equal(calls.length, 2, 'a revoked device pairs again');
  finish({}); await new Promise(r => setImmediate(r));
  cfg = { hub: 'https://hub.example', token: 'trd_x', salt: 'ab'.repeat(32), share: 'kin' };
  await flow.start();
  assert.equal(calls.length, 3, 'a config from an older version pairs again');
  fail(new Error('pairing was denied')); await new Promise(r => setImmediate(r));
  assert.deepEqual(flow.status(), { phase: 'error', error: 'pairing was denied' });
});

test('makeJoinFlow.leave cancels a pending join and the old attempt cannot write back', async () => {
  const { makeJoinFlow } = require('../server.js');
  let stop, finish;
  const join = (hub, o) => new Promise((res) => { stop = o.shouldStop; o.onStart({ userCode: 'AAAA-BBBB', url: null, expiresIn: 600 }); finish = res; });
  const leaves = [];
  const flow = makeJoinFlow({ join, leave: async (log) => { leaves.push(1); log('Left the hub. Local config removed.'); return 0; }, readCfg: () => null, openBrowser() {}, hub: 'https://hub.example' });
  assert.equal((await flow.start()).phase, 'pending');
  assert.deepEqual(await flow.leave(), { phase: 'left' });
  assert.equal(stop(), true, 'the polling loop is told to stop');
  finish({}); await new Promise(r => setImmediate(r));
  assert.deepEqual(flow.status(), { phase: 'idle' }, 'a late success of the cancelled join is ignored');
  assert.equal(leaves.length, 1);
  const flow2 = makeJoinFlow({ join, leave: async (log) => { log('Could not reach the hub; revoke this device at https://hub.example/me.'); log('Left the hub. Local config removed.'); return 0; }, readCfg: () => null, openBrowser() {}, hub: 'https://hub.example' });
  assert.deepEqual(await flow2.leave(), { phase: 'left', warn: 'hub_unreachable' });
});

test('makeJoinFlow: a start that never reaches pending turns into an error after 60 s', async () => {
  const { makeJoinFlow } = require('../server.js');
  let t = 1000, stop, finish, starts = 0;
  const join = (hub, o) => new Promise((res) => { starts++; stop = o.shouldStop; finish = () => { o.onStart({ userCode: 'AAAA-BBBB', url: null, expiresIn: 600 }); res({}); }; });
  const flow = makeJoinFlow({ join, readCfg: () => null, openBrowser() {}, hub: 'https://hub.example', now: () => t });
  flow.start();
  assert.deepEqual(flow.status(), { phase: 'starting', startedAt: 1000 });
  t += 60000;
  assert.equal(flow.status().phase, 'starting', 'not yet: exactly 60 s');
  t += 1;
  assert.deepEqual(flow.status(), { phase: 'error', error: 'hub_timeout' });
  assert.equal(stop(), true, 'the hung join is told to stop');
  finish(); await new Promise(r => setImmediate(r));
  assert.deepEqual(flow.status(), { phase: 'error', error: 'hub_timeout' }, 'a late answer cannot overwrite the error');
  flow.start();
  assert.equal(starts, 2, 'a new click starts again');
});

test('makeJoinFlow.leave while starting: the attempt is stopped before leave awaits anything', async () => {
  const { makeJoinFlow } = require('../server.js');
  let stop, finish, seenByLeave;
  const join = (hub, o) => new Promise((res) => { stop = o.shouldStop; finish = res; });
  const flow = makeJoinFlow({ join, leave: async () => { seenByLeave = stop(); return 0; }, readCfg: () => null, openBrowser() {}, hub: 'https://hub.example' });
  flow.start();
  assert.equal(flow.status().phase, 'starting');
  const p = flow.leave();
  assert.equal(stop(), true, 'stopped synchronously');
  assert.deepEqual(flow.status(), { phase: 'idle' });
  assert.deepEqual(await p, { phase: 'left' });
  assert.equal(seenByLeave, true);
  finish({}); await new Promise(r => setImmediate(r));
  assert.deepEqual(flow.status(), { phase: 'idle' });
});

test('POST /api/leave needs X-Terrarium: leave from this page', async () => {
  const server = http.createServer();
  const port = await listen(server);
  let left = 0;
  const joinFlow = { start: async () => ({}), leave: async () => { left++; return { phase: 'left' }; }, status: () => ({ phase: 'idle' }) };
  server.on('request', createHandler({ snapshot: () => ({ sessions: [] }), scan: () => {}, htmlFile: '/nonexistent.html', port, allowedHosts: [], allowedOrigin: '', joinFlow }));
  const post = (headers) => request(port, { method: 'POST', path: '/api/leave', headers });
  try {
    assert.equal((await post({ Origin: `http://localhost:${port}`, 'X-Terrarium': 'join' })).status, 403, 'the join header does not leave');
    assert.equal((await post({ Origin: 'https://evil.example', 'X-Terrarium': 'leave' })).status, 403);
    assert.equal(left, 0);
    const ok = await post({ Origin: `http://127.0.0.1:${port}`, 'X-Terrarium': 'leave' });
    assert.equal(ok.status, 200); assert.equal(left, 1);
  } finally { await close(server); }
});

test('a second server waits for the port and takes over', async () => {
  const a = http.createServer(), b = http.createServer();
  const x = await listen(a);
  const logs = [];
  const started = listenWithRetry(b, x, '127.0.0.1', { retryMs: 50, log: m => logs.push(m) });
  await new Promise(r => setTimeout(r, 200));
  assert.equal(b.listening, false);
  await close(a);
  await Promise.race([started, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 500))]);
  assert.equal(b.listening, true);
  assert.equal(b.address().port, x);
  assert.equal(logs.length, 1, 'logs the busy port once');
  await close(b);
});

test('GET /api/log returns the ring buffer and never a token', async () => {
  const { createLogBuffer } = require('../lib/logbuf.js');
  const buf = createLogBuffer({ sink: () => {} });
  buf.log('terrarium: hub said Bearer trd_leaky999');
  const server = http.createServer();
  const port = await listen(server);
  server.on('request', createHandler({ snapshot: () => ({ sessions: [] }), scan: () => {}, port, allowedHosts: [], allowedOrigin: '', logLines: buf.lines }));
  try {
    const r = await request(port, { path: '/api/log' });
    assert.equal(r.status, 200);
    assert.match(r.headers['content-type'], /^application\/json/);
    assert.equal(r.headers['cache-control'], 'no-store');
    const j = JSON.parse(r.body);
    assert.equal(j.lines.length, 1);
    assert.equal(j.lines[0].line, 'terrarium: hub said Bearer ***');
    assert.ok(!r.body.includes('trd_leaky999'));
    assert.equal(r.headers['access-control-allow-origin'], undefined);
  } finally { await close(server); }
});

test('/api/log refuses foreign hosts and POST', async () => {
  const server = http.createServer();
  const port = await listen(server);
  server.on('request', createHandler({ snapshot: () => ({ sessions: [] }), scan: () => {}, port, allowedHosts: [], allowedOrigin: '', logLines: () => [] }));
  try {
    assert.equal((await request(port, { path: '/api/log', headers: { Host: 'evil.example' } })).status, 403);
    assert.equal((await request(port, { method: 'POST', path: '/api/log' })).status, 405);
  } finally { await close(server); }
});

test('/api/publisher passes the publisher state through and nothing else', async () => {
  const fields = { state: 'sending', private: false, hub: 'https://h', island: 'Sunny Fox', deviceId: 'ab12cd34ef567890', instance: 'f'.repeat(16), lastOkAt: 5, lastAttemptAt: 6, lastErr: { code: 'http:503', at: 6 }, failures: 2, nextRetryAt: 9 };
  const server = http.createServer();
  const port = await listen(server);
  server.on('request', createHandler({ snapshot: () => ({ sessions: [] }), scan: () => {}, port, allowedHosts: [], allowedOrigin: '', publisherState: () => fields }));
  try {
    assert.deepEqual(JSON.parse((await request(port, { path: '/api/publisher' })).body), fields);
    assert.equal((await request(port, { path: '/api/publisher', headers: { Host: 'evil.example' } })).status, 403);
  } finally { await close(server); }
});

test('/assets serves the assets shell, and the office page does not load any assets-* module', async () => {
  const server = http.createServer();
  const port = await listen(server);
  server.on('request', createHandler({ snapshot: () => ({ sessions: [] }), scan: () => {}, port, allowedHosts: [], allowedOrigin: '' }));
  try {
    const page = await request(port, { path: '/assets' });
    assert.equal(page.status, 200);
    assert.equal(page.headers['cache-control'], 'no-cache');
    assert.match(page.headers['content-type'], /^text\/html/);
    assert.match(page.body, /<script type="module" src="web\/assets-main\.js"><\/script>/);
    assert.equal((await request(port, { path: '/assets', method: 'POST' })).status, 405);
    // a query string is ignored; with a trailing slash the shell's relative web/ URLs would miss, so it is not served
    const q = await request(port, { path: '/assets?x=1' });
    assert.equal(q.status, 200);
    assert.equal(q.body, page.body);
    assert.equal((await request(port, { path: '/assets/' })).status, 404);
    assert.deepEqual(moduleGraph().filter(n => n.startsWith('assets-')), []);
    assert.ok(moduleGraph('claude-assets.html').includes('assets-main'));
  } finally { await close(server); }
  const missing = http.createServer();
  const p2 = await listen(missing);
  missing.on('request', createHandler({ snapshot: () => ({ sessions: [] }), scan: () => {}, assetsFile: '/nonexistent.html', port: p2, allowedHosts: [], allowedOrigin: '' }));
  try { assert.equal((await request(p2, { path: '/assets' })).status, 404); } finally { await close(missing); }
});

test('the local page offers no share level, no project list and no view-as-others', async () => {
  const { readWeb } = await import('./web.mjs');
  // the local page's own parts: the world section of Settings, the settings panel, the live data source, the render
  const local = ['world-local', 'office-render-settings', 'office-agents', 'office-render', 'office-render-panels', 'office'];
  for (const name of local) {
    const code = readWeb(name);
    for (const bad of [/asOthers/, /public-preview/, /SHARE_LABEL/, /co-ban/, /'kin'/, /\.projects\b/, /renderOthersPanel/, /pollOthers/])
      assert.ok(!bad.test(code), `${name}.js has ${bad}`);
  }
  for (const lang of ['vi', 'en', 'ja', 'ko', 'zh', 'es', 'th']) {
    const table = readWeb('i18n/' + lang);
    for (const key of ['settings.asOthers', 'settings.viewingAsOthers', 'settings.othersLevel'])
      assert.ok(!table.includes('"' + key), `${lang}: ${key}`);
    for (const key of ['world.chip.sending', 'world.join.joined']) {
      const line = table.split('\n').find((l) => l.startsWith(`"${key}"`));
      assert.ok(line && !line.includes('{share}'), `${lang}: ${key} still names a share level`);
    }
  }
});

// ---- SEC-12: createHandler with a real auth (lib/local-auth.js), as main() builds it ----
const { createLocalAuth } = require('../lib/local-auth.js');
const authWorld = async (extra = {}) => {
  const server = http.createServer();
  const port = await listen(server);
  const auth = createLocalAuth({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'terr-gate-')) });
  const layout = async () => ({ get: () => ({ rev: 0, layout: null }) });
  server.on('request', createHandler({ snapshot: () => ({ sessions: [] }), scan: () => {}, port, allowedHosts: [], layout, logLines: () => ['x'], auth, ...extra }));
  const at = (p, headers = {}, method = 'GET') => request(port, { method, path: p, headers: { Host: `localhost:${port}`, ...headers } });
  // a cookie as a browser gets it from a one-time link
  const cookie = async () => (await at('/open?t=' + auth.openTicket())).headers['set-cookie'][0].split(';')[0];
  return { server, port, auth, at, cookie };
};
// GET /events answers and then stays open: only its status line is read
const statusOf = (port, p, headers) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, path: p, headers }, res => { resolve(res.statusCode); res.destroy(); });
  req.on('error', reject); req.end();
});
const API = [['/snapshot'], ['/api/log'], ['/api/layout', { 'X-Terrarium': 'layout' }], ['/api/publisher']];

test('GET /snapshot, /events, /api/log, /api/layout without credentials are 401', async () => {
  const w = await authWorld();
  try {
    for (const [p, h] of API) {
      const r = await w.at(p, h);
      assert.equal(r.status, 401, p);
      assert.deepEqual(JSON.parse(r.body), { error: 'unauthorized' }, p);
    }
    assert.equal(await statusOf(w.port, '/events', { Host: `localhost:${w.port}` }), 401);
    assert.equal((await w.at('/api/layout', { 'X-Terrarium': 'layout' }, 'PUT')).status, 401, 'writes too');
    assert.equal((await w.at('/web/main.js')).status, 200, 'the page files need nothing');
  } finally { await close(w.server); }
});

test('the same requests pass with the secret header, and with a cookie from /open', async () => {
  const w = await authWorld();
  try {
    const opened = await w.at('/open?t=' + w.auth.openTicket());
    assert.equal(opened.status, 302);
    assert.equal(opened.headers.location, '/');
    const cookie = opened.headers['set-cookie'][0].split(';')[0];
    for (const cred of [{ 'X-Terrarium-Secret': w.auth.secret() }, { Cookie: cookie }]) {
      for (const [p, h] of API) assert.equal((await w.at(p, { ...h, ...cred })).status, 200, p + ' ' + Object.keys(cred));
      assert.equal(await statusOf(w.port, '/events', { Host: `localhost:${w.port}`, ...cred }), 200);
      assert.equal((await w.at('/', cred)).status, 200);
    }
    assert.equal((await w.at('/api/open-ticket', { Cookie: cookie }, 'POST')).status, 403, 'a web session cannot mint a link');
    const t = await w.at('/api/open-ticket', { 'X-Terrarium-Secret': w.auth.secret() }, 'POST');
    assert.equal(t.status, 200);
    assert.equal((await w.at('/open?t=' + JSON.parse(t.body).ticket)).status, 302);
  } finally { await close(w.server); }
});

test('Sec-Fetch-Site: cross-site is refused even with a valid cookie', async () => {
  const w = await authWorld();
  try {
    const Cookie = await w.cookie();
    for (const site of ['cross-site', 'same-site']) assert.equal((await w.at('/snapshot', { Cookie, 'Sec-Fetch-Site': site })).status, 403, site);
    for (const site of ['same-origin', 'none']) assert.equal((await w.at('/snapshot', { Cookie, 'Sec-Fetch-Site': site })).status, 200, site);
  } finally { await close(w.server); }
});

test('an Origin other than http://localhost:<port> is refused even with a valid cookie', async () => {
  const w = await authWorld();
  try {
    const Cookie = await w.cookie();
    for (const o of ['https://evil.example', `http://127.0.0.1:${w.port}`, 'http://localhost:1', 'null'])
      assert.equal((await w.at('/snapshot', { Cookie, Origin: o })).status, 403, o);
    assert.equal((await w.at('/snapshot', { Cookie, Origin: `http://localhost:${w.port}` })).status, 200);
    assert.equal((await w.at('/snapshot', { Cookie })).status, 200, 'no Origin: unaffected');
  } finally { await close(w.server); }
  const named = await authWorld({ allowedHosts: ['my-mac.local:1'] });
  try {
    const at = (Origin) => request(named.port, { path: '/snapshot', headers: { Host: `localhost:${named.port}`, Origin, 'X-Terrarium-Secret': named.auth.secret() } });
    assert.equal((await at('http://my-mac.local:1')).status, 403, 'an ALLOWED_HOSTS name on another port');
  } finally { await close(named.server); }
  const onPort = http.createServer();
  const p = await listen(onPort);
  const auth = createLocalAuth({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'terr-gate-')) });
  onPort.on('request', createHandler({ snapshot: () => ({ sessions: [] }), scan: () => {}, port: p, allowedHosts: [`My-Mac.local:${p}`], auth }));
  try {
    const r = await request(p, { path: '/snapshot', headers: { Host: `localhost:${p}`, Origin: `http://my-mac.local:${p}`, 'X-Terrarium-Secret': auth.secret() } });
    assert.equal(r.status, 200, 'an ALLOWED_HOSTS name with this port');
  } finally { await close(onPort); }
});

test('GET / without credentials is a 401 page that names the open command, not a redirect', async () => {
  const w = await authWorld();
  try {
    for (const p of ['/', '/index.html']) {
      const r = await w.at(p);
      assert.equal(r.status, 401);
      assert.equal(r.headers.location, undefined);
      assert.match(r.headers['content-type'], /^text\/html/);
      assert.match(r.body, /node server\.js open/);
    }
  } finally { await close(w.server); }
});

test('Host 127.0.0.1:<port> and [::1]:<port> are refused on the control port', async () => {
  const w = await authWorld();
  try {
    const Cookie = await w.cookie(), secret = w.auth.secret();
    for (const host of [`127.0.0.1:${w.port}`, `[::1]:${w.port}`]) {
      for (const p of ['/', '/snapshot', '/web/main.js', '/open?t=' + w.auth.openTicket()]) {
        const r = await request(w.port, { path: p, headers: { Host: host, Cookie, 'X-Terrarium-Secret': secret } });
        assert.equal(r.status, 403, host + p);
        assert.match(r.body, new RegExp(`use http://localhost:${w.port}`));
      }
    }
    assert.equal((await w.at('/snapshot', { Cookie })).status, 200, 'localhost is the name');
  } finally { await close(w.server); }
  const named = await authWorld({ allowedHosts: ['my-mac.local:1'] });
  try {
    const r = await request(named.port, { path: '/snapshot', headers: { Host: 'my-mac.local:1', 'X-Terrarium-Secret': named.auth.secret() } });
    assert.equal(r.status, 200, 'an ALLOWED_HOSTS name still works');
  } finally { await close(named.server); }
});

test('createHandler without auth behaves exactly as before', async () => {
  const server = http.createServer();
  const port = await listen(server);
  server.on('request', createHandler({ snapshot: () => ({ sessions: [] }), scan: () => {}, htmlFile: '/nonexistent.html', port, allowedHosts: [] }));
  try {
    for (const host of [`127.0.0.1:${port}`, `localhost:${port}`]) {
      assert.equal((await request(port, { path: '/snapshot', headers: { Host: host } })).status, 200, host);
      assert.equal((await request(port, { path: '/snapshot', headers: { Host: host, 'Sec-Fetch-Site': 'cross-site' } })).status, 200);
    }
    assert.equal(await statusOf(port, '/events', {}), 200);
    assert.equal((await request(port, { path: '/open' })).status, 404, 'no /open without auth');
    assert.equal((await request(port, { method: 'POST', path: '/api/open-ticket' })).status, 405);
  } finally { await close(server); }
});

test('the page already open before the upgrade gets 401 on /events and shows the hint once', async () => {
  const w = await authWorld();
  let status;
  try {
    status = await statusOf(w.port, '/events', { Host: `localhost:${w.port}` });
    assert.equal(status, 401, 'an EventSource closes for good on a 401: no retry loop');
  } finally { await close(w.server); }
  // the page's side (web/office-agents.js startSource), with a stream that the browser closed after that 401
  globalThis.React ??= { createElement: () => null, Component: class {} };
  globalThis.document ??= { documentElement: {}, addEventListener() {}, createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
  const saved = { EventSource: globalThis.EventSource, fetch: globalThis.fetch, location: globalThis.location };
  const made = [], asked = [];
  globalThis.EventSource = class { constructor(u) { this.url = u; this.readyState = 0; made.push(this); } close() { this.readyState = 2; } };
  globalThis.fetch = async (u) => { asked.push(u); return { status }; };
  globalThis.location = { href: 'http://localhost:4400/' };
  try {
    const { ClaudeOffice } = loadWeb('office');
    loadWeb('office-agents');
    const host = { state: { endpoint: 'http://localhost:4400/events', asOthers: false }, isLive: true, stopOthers() {},
      setState(p) { Object.assign(this.state, p); } };
    ClaudeOffice.prototype.startSource.call(host);
    const es = made[0];
    es.onerror();                                   // a plain drop: the browser retries by itself, nothing is asked
    await new Promise(r => setTimeout(r, 0));
    assert.deepEqual(asked, []);
    assert.equal(host.state.authNeeded, undefined);
    es.readyState = 2;                              // the 401: closed for good
    es.onerror();
    await new Promise(r => setTimeout(r, 0));
    assert.deepEqual(asked, ['http://localhost:4400/snapshot'], 'asked once');
    assert.equal(host.state.live, 'error');
    assert.equal(host.state.authNeeded, true, 'the hint shows');
    assert.equal(made.length, 1, 'no new stream is opened');
    const { tr } = loadWeb('i18n');
    assert.match(tr('server.locked', { cmd: 'node server.js open' }), /node server\.js open/);
  } finally { Object.assign(globalThis, saved); }
});

// ---- agents seen through hooks join the snapshot ----
test('snapshot() lists Codex agents after Claude ones and keeps every old key', () => {
  const { snapshot, hookTable } = require('../server.js');
  hookTable.apply({ vendor: 'codex', sid: 'snapx', aid: null, parent: null, cwd: '/w/hookproj', ts: Date.now(), kind: 'tool_start', tool: 'Bash' });
  const snap = snapshot();
  for (const k of ['at', 'sessions', 'usage', 'usagePlan', 'usageSource', 'pageSettings', 'layoutRev', 'recentProjects', 'version']) assert.ok(k in snap, k);
  const i = snap.sessions.findIndex(s => s.id === 'codex:snapx');
  assert.ok(i >= 0);
  assert.ok(snap.sessions.slice(0, i).every(s => !s.vendor), 'Claude sessions come first');
  const s = snap.sessions[i];
  assert.deepEqual([s.status, s.tool, s.project, s.vendor, s.model, s.tokens], ['working', 'Bash', 'hookproj', 'codex', null, 0]);
});

test('hook agents reach /snapshot and the hub publisher (GĐ6c: every vendor goes to the hub)', async () => {
  const { snapshot, hubSnapshot, hookTable } = require('../server.js');
  hookTable.apply({ vendor: 'codex', sid: 'hubx', aid: null, parent: null, cwd: '/w/hubproj', ts: Date.now(), kind: 'tool_start', tool: 'Bash' });
  const server = http.createServer();
  const port = await listen(server);
  server.on('request', createHandler({ snapshot, scan: () => {}, port, allowedHosts: [] }));
  try {
    const r = await request(port, { path: '/snapshot', headers: { Host: 'localhost:' + port } });
    assert.equal(r.status, 200, r.body);
    assert.ok(JSON.parse(r.body).sessions.some(s => s.id === 'codex:hubx'), '/snapshot has it');
  } finally { await close(server); }
  assert.ok(snapshot().sessions.some(s => s.id === 'codex:hubx'), 'the local page has it');
  const hub = hubSnapshot();
  assert.ok(hub.sessions.some(s => s.id === 'codex:hubx' && s.vendor === 'codex'), 'the hub publisher gets hook agents too');
  assert.deepEqual(Object.keys(hub).sort(), ['at', 'sessions'], 'and nothing but the agents');
  // main() hands hubSnapshot to startPublisher
  const src = fs.readFileSync(path.join(import.meta.dirname, '..', 'server.js'), 'utf8');
  assert.match(src, /startPublisher\(\{ getSnapshot: hubSnapshot,/);
});

test('a server still waiting for the port does not hold the hook socket', async () => {
  const { spawn } = require('node:child_process');
  const busy = http.createServer();
  const port = await listen(busy);
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'th-'));
  const child = spawn(process.execPath, [path.join(import.meta.dirname, '..', 'server.js')], { env: { ...process.env, HOME: home, PORT: String(port) }, stdio: 'ignore' });
  try {
    await new Promise(r => setTimeout(r, 1200));
    assert.equal(fs.existsSync(path.join(home, '.claude-terrarium', 'run', 'hook.sock')), false);
  } finally {
    const exited = new Promise(r => child.once('exit', r));
    child.kill(); await exited; await close(busy); fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  }
});
