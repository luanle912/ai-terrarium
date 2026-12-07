import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import { createRequire } from 'node:module';
import { startDevHub, devLogin, pairDevice, sendAgents } from './hub-helpers.mjs';
import { allModuleGraphs } from './web.mjs';

const require = createRequire(import.meta.url);
const { createOfficePage, inlineScriptHashes } = require('../hub/csp.js');
const OFFICE = path.join(import.meta.dirname, '..', 'claude-office.html');
const html = fs.readFileSync(OFFICE, 'utf8');
const sha = (s) => "'sha256-" + crypto.createHash('sha256').update(s).digest('base64') + "'";

test('the office CSP has no external script host and requires trusted types', async () => {
  const inline = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)];
  assert.equal(inline.length, 0, 'the page code lives in web/, not inline');
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'a@example.com');
    const r = await fetch(h.url + '/', { headers: { cookie: login.cookie } });
    assert.equal(r.status, 200);
    const csp = r.headers.get('content-security-policy');
    const scriptSrc = /script-src ([^;]*)/.exec(csp)[1];
    assert.deepEqual(scriptSrc.split(' '), ["'self'"]);
    assert.ok(!scriptSrc.includes('unsafe-inline'));
    assert.ok(!csp.includes('cdnjs'));
    assert.ok(csp.includes("require-trusted-types-for 'script'") && csp.includes('trusted-types default'));
    assert.ok(csp.includes("default-src 'none'") && csp.includes("frame-ancestors 'none'") && csp.includes("base-uri 'none'") && csp.includes("form-action 'self'"));
    assert.ok(csp.includes("style-src 'self' 'unsafe-inline' https://fonts.googleapis.com"));
  } finally { await h.close(); }
});

test('the hub serves every web/ module and the stylesheet the page loads, without the general limit, and nothing outside web/', async () => {
  const assets = ['/web/styles.css', ...allModuleGraphs().map((n) => `/web/${n}.js`)];
  assert.ok(assets.length > 30);
  const h = await startDevHub();
  try {
    for (let round = 0; round < 5; round++) {
      for (const a of assets) {
        const r = await fetch(h.url + a);
        assert.equal(r.status, 200, a);
        assert.match(r.headers.get('content-type'), a.endsWith('.css') ? /^text\/css/ : /^text\/javascript/);
        assert.equal(r.headers.get('cache-control'), 'private, no-cache');
        await r.arrayBuffer();
      }
    }
    for (const bad of ['/web/../hub/secret.js', '/web/%2e%2e/hub/config.js', '/web/i18n/../../server.js', '/web/x.html', '/web/A.js', '/web/a/b/c.js', '/web/nope.js']) {
      assert.equal((await fetch(h.url + bad)).status, 404, bad);
    }
  } finally { await h.close(); }
});

test('the hub answers a reload of web/ files with 304 and sends them gzipped (no 1 MB per page load)', async () => {
  const h = await startDevHub();
  try {
    const first = await fetch(h.url + '/web/office-draw.js', { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('content-encoding'), 'gzip');
    const etag = first.headers.get('etag');
    assert.ok(etag);
    await first.arrayBuffer();
    const again = await fetch(h.url + '/web/office-draw.js', { headers: { 'if-none-match': etag } });
    assert.equal(again.status, 304);
    assert.equal((await again.arrayBuffer()).byteLength, 0);
  } finally { await h.close(); }
});

// QA H-16: behind Cloudflare a bare `no-cache` came back as `max-age=14400` (its Browser Cache TTL), so a browser kept
// unversioned modules for hours after a deploy. `private` keeps every shared cache (and that rewrite) out; the ETag
// still makes a reload cost a 304.
test('web/ files are private, no-cache on the 200 and on the 304, with a working ETag', async () => {
  const h = await startDevHub();
  try {
    const first = await fetch(h.url + '/web/main.js');
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('cache-control'), 'private, no-cache');
    const etag = first.headers.get('etag');
    assert.ok(etag);
    await first.arrayBuffer();
    const again = await fetch(h.url + '/web/main.js', { headers: { 'if-none-match': etag } });
    assert.equal(again.status, 304);
    assert.equal(again.headers.get('cache-control'), 'private, no-cache');
    assert.equal(again.headers.get('etag'), etag);
    await again.arrayBuffer();
  } finally { await h.close(); }
});

test('csp follows the file after an edit', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'csp-'));
  const f = path.join(dir, 'page.html');
  fs.writeFileSync(f, '<script src="x.js"></script><script id="a">var a=1;</script>');
  fs.utimesSync(f, 1000, 1000);
  const page = createOfficePage(f);
  const first = page.get();
  assert.ok(first.csp.includes(sha('var a=1;')));
  assert.equal(page.get(), first, 'cached while the mtime is unchanged');
  fs.writeFileSync(f, '<script src="x.js"></script><script id="a">var a=2;</script>');
  fs.utimesSync(f, 2000, 2000);
  const second = page.get();
  assert.ok(second.csp.includes(sha('var a=2;')) && !second.csp.includes(sha('var a=1;')));
  assert.deepEqual(inlineScriptHashes('<script src="a"></script>'), []);
  fs.rmSync(dir, { recursive: true, force: true });
});

// React 18.3.1 UMD, once loaded from cdnjs with these SRI values, now served from web/vendor/ (Task 15).
const REACT_SRI = {
  'react.js': 'sha384-DGyLxAyjq0f9SPpVevD6IgztCFlnMF6oW/XQGmfe+IsZ8TqEiDrcHkMLKI6fiB/Z',
  'react-dom.js': 'sha384-gTGxhz21lVGYNMcdJOyq01Edg0jhn/c22nsx0kyqP0TxaV5WVdsSH1fSDUf5YJj1',
};

test('the vendored React files match the SRI hashes previously used', () => {
  for (const [file, sri] of Object.entries(REACT_SRI)) {
    const body = fs.readFileSync(path.join(import.meta.dirname, '..', 'web', 'vendor', file));
    assert.equal('sha384-' + crypto.createHash('sha384').update(body).digest('base64'), sri, file);
  }
  for (const page of ['claude-office.html', 'claude-assets.html']) {
    const text = fs.readFileSync(path.join(import.meta.dirname, '..', page), 'utf8');
    assert.ok(!/https?:\/\/[^"]*\.js/.test(text), `${page} loads no script from elsewhere`);
    const tags = text.match(/<script src="\/?web\/vendor\/[^>]*>/g) || [];
    assert.deepEqual(tags.map((t) => /vendor\/([a-z-]+\.js)/.exec(t)[1]), ['react.js', 'react-dom.js'], page);
    for (const t of tags) assert.ok(t.includes(`integrity="${REACT_SRI[/vendor\/([a-z-]+\.js)/.exec(t)[1]]}"`), t);
  }
});

test('GET /web/vendor/react.js and react-dom.js are 200 through the hub and the local server', async () => {
  const h = await startDevHub();
  const { createHandler } = require('../server.js');
  const local = http.createServer();
  await new Promise((r) => local.listen(0, '127.0.0.1', r));
  const lport = local.address().port;
  local.on('request', createHandler({ snapshot: () => ({ sessions: [] }), scan: () => {}, port: lport,
    allowedHosts: [], allowedOrigin: '' }));
  try {
    for (const f of Object.keys(REACT_SRI)) {
      const a = await fetch(h.url + '/web/vendor/' + f);
      assert.equal(a.status, 200, 'hub ' + f);
      assert.match(a.headers.get('content-type'), /^text\/javascript/);
      const body = Buffer.from(await a.arrayBuffer());
      assert.equal('sha384-' + crypto.createHash('sha384').update(body).digest('base64'), REACT_SRI[f]);
      const b = await new Promise((resolve, reject) => {
        http.get({ host: '127.0.0.1', port: lport, path: '/web/vendor/' + f, headers: { host: `localhost:${lport}` } },
          (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject);
      });
      assert.equal(b, 200, 'local ' + f);
    }
  } finally {
    await h.close();
    await new Promise((r) => { local.close(r); local.closeAllConnections?.(); });
  }
});

test('hsts only on https', async () => {
  const dev = await startDevHub();
  const sec = await startDevHub({ env: { HUB_PUBLIC_URL: 'https://hub.example.com', HUB_DEV_LOGIN: '', GOOGLE_CLIENT_ID: 'c', GOOGLE_CLIENT_SECRET: 's' } });
  try {
    assert.equal((await fetch(dev.url + '/api/config')).headers.get('strict-transport-security'), null);
    assert.equal((await fetch(sec.url + '/api/config')).headers.get('strict-transport-security'), 'max-age=31536000');
    assert.equal((await fetch(sec.url + '/nope')).headers.get('strict-transport-security'), 'max-age=31536000');
  } finally { await dev.close(); await sec.close(); }
});

test('responses carry cross-origin-opener-policy', async () => {
  const h = await startDevHub();
  try {
    assert.equal((await fetch(h.url + '/api/config')).headers.get('cross-origin-opener-policy'), 'same-origin');
    assert.equal((await fetch(h.url + '/nope')).headers.get('cross-origin-opener-policy'), 'same-origin');
  } finally { await h.close(); }
});

test('responses carry permissions-policy and cross-origin-resource-policy (review I1)', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'a@example.com');
    const ac = new AbortController();
    const stream = await fetch(h.url + '/api/v1/stream', { headers: { cookie: login.cookie }, signal: ac.signal });
    for (const r of [await fetch(h.url + '/api/config'), await fetch(h.url + '/nope'),
      await fetch(h.url + '/web/trusted.js'), await fetch(h.url + '/', { headers: { cookie: login.cookie } }), stream]) {
      assert.equal(r.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()', r.url);
      assert.equal(r.headers.get('cross-origin-resource-policy'), 'same-origin', r.url);
    }
    ac.abort();
  } finally { await h.close(); }
});

test('other routes are limited to 120 a minute per ip', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'a@example.com');
    const paired = await pairDevice(h.url, login);
    // setup traffic already used some of the bucket; refill it with a fixed baseline by using a fresh key space
    let last;
    let n = 0;
    do { last = await fetch(h.url + '/api/config'); n++; } while (last.status !== 429 && n < 200);
    assert.equal(last.status, 429);
    assert.ok(n <= 121 && n > 80, `limited after ${n}`);
    assert.equal(last.headers.get('retry-after'), '30');
    assert.equal(last.headers.get('content-type'), 'application/json; charset=utf-8', 'an /api route answers JSON');
    assert.equal((await last.json()).error.code, 'rate_limited');
    // the machine's packets keep their own limit and are not hit by the general one
    const r = await sendAgents(h.url, paired.token, { v: 1, seq: 1, agents: [] });
    assert.equal(r.status, 200);
  } finally { await h.close(); }
});

test('the general limit is per user when signed in, per ip otherwise', async () => {
  const h = await startDevHub(); // the clock is frozen, so no bucket refills during the test
  try {
    const a = await devLogin(h.url, 'a@example.com');
    const b = await devLogin(h.url, 'b@example.com');
    const paired = await pairDevice(h.url, a);
    const drain = async (headers) => {
      let k = 0;
      let r;
      do { r = await fetch(h.url + '/api/config', { headers }); k++; } while (r.status !== 429 && k < 200);
      assert.equal(r.status, 429);
      return k - 1;
    };
    // an unauthenticated flood from the shared ip empties the ip bucket
    await drain({});
    // a cookie that is not a valid session is not a user: it still counts against the ip
    assert.equal((await fetch(h.url + '/api/config', { headers: { cookie: 'tr_sess=nope' } })).status, 429);
    // a device token counts against its owner, not the ip
    const self = await fetch(h.url + '/api/v1/device/revoke', { method: 'POST', headers: { authorization: 'Bearer ' + paired.token } });
    assert.equal(self.status, 204);
    // each signed-in user behind that ip still has a whole budget of their own
    const usedA = await drain({ cookie: a.cookie });
    assert.ok(usedA >= 115 && usedA <= 120, `a got ${usedA}`);
    const usedB = await drain({ cookie: b.cookie });
    assert.ok(usedB >= 115 && usedB <= 120, `b got ${usedB}`);
  } finally { await h.close(); }
});

async function openRaw(url, cookie) {
  const ac = new AbortController();
  const r = await fetch(url + '/api/v1/stream', { headers: { cookie }, signal: ac.signal });
  return { status: r.status, close: () => ac.abort(), r };
}
const settle = () => new Promise((res) => setTimeout(res, 150));

test('a sixth stream of one user is 429', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'a@example.com');
    const open = [];
    for (let i = 0; i < 5; i++) { const s = await openRaw(h.url, login.cookie); assert.equal(s.status, 200); open.push(s); }
    const sixth = await openRaw(h.url, login.cookie);
    assert.equal(sixth.status, 429);
    assert.equal(sixth.r.headers.get('retry-after'), '30');
    assert.equal((await sixth.r.json()).error.code, 'stream_cap');
    assert.equal(sixth.r.headers.get('content-type').startsWith('text/event-stream'), false);
    // another user is unaffected
    const other = await devLogin(h.url, 'b@example.com');
    const o = await openRaw(h.url, other.cookie);
    assert.equal(o.status, 200);
    o.close();
    // closing frees the slots: 5 more open fine
    open.forEach((s) => s.close());
    await settle();
    const again = [];
    for (let i = 0; i < 5; i++) { const s = await openRaw(h.url, login.cookie); assert.equal(s.status, 200, `reopen ${i}`); again.push(s); }
    again.forEach((s) => s.close());
  } finally { await h.close(); }
});

test('streams ended by the session end free their slot', async () => {
  const h = await startDevHub();
  try {
    const login = await devLogin(h.url, 'a@example.com');
    for (let i = 0; i < 5; i++) assert.equal((await openRaw(h.url, login.cookie)).status, 200);
    const out = await fetch(h.url + '/auth/logout', { method: 'POST', redirect: 'manual', headers: { cookie: login.cookie, origin: h.url, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ csrf: login.csrf }) });
    assert.ok(out.status < 400);
    await settle();
    assert.equal(h.hub.ctx.streams.count(), 0);
    const again = await devLogin(h.url, 'a@example.com');
    for (let i = 0; i < 5; i++) assert.equal((await openRaw(h.url, again.cookie)).status, 200);
  } finally { await h.close(); }
});

test('the hub-wide stream cap is 429 stream_cap with Retry-After: 30', async () => {
  const h = await startDevHub({ deps: { streamLimits: { perUser: 5, total: 3 } } });
  try {
    const open = [];
    for (const e of ['a', 'b', 'c']) { const l = await devLogin(h.url, `${e}@example.com`); const s = await openRaw(h.url, l.cookie); assert.equal(s.status, 200); open.push(s); }
    const d = await devLogin(h.url, 'd@example.com');
    const full = await openRaw(h.url, d.cookie);
    assert.equal(full.status, 429);
    assert.equal(full.r.headers.get('retry-after'), '30');
    assert.deepEqual((await full.r.json()).error.code, 'stream_cap');
    open[0].close();
    await settle();
    assert.equal((await openRaw(h.url, d.cookie)).status, 200);
  } finally { await h.close(); }
});

test('/assets needs a session like /, and signed in gets the shell under the office CSP', async () => {
  const h = await startDevHub();
  try {
    const anon = await fetch(h.url + '/assets');
    const home = await fetch(h.url + '/');
    const anonBody = await anon.text();
    assert.equal(anon.status, home.status);
    assert.equal(anonBody, await home.text());
    assert.ok(!anonBody.includes('assets-main.js'));
    const login = await devLogin(h.url, 'a@example.com');
    const r = await fetch(h.url + '/assets', { headers: { cookie: login.cookie } });
    assert.equal(r.status, 200);
    const body = await r.text();
    assert.ok(body.includes('web/assets-main.js'));
    // as on the local server: a query string is ignored, a trailing slash is not the page
    const q = await fetch(h.url + '/assets?x=1', { headers: { cookie: login.cookie } });
    assert.equal(q.status, 200);
    assert.equal(await q.text(), body);
    assert.equal((await fetch(h.url + '/assets/', { headers: { cookie: login.cookie } })).status, 404);
    const scriptSrc = /script-src ([^;]*)/.exec(r.headers.get('content-security-policy'))[1];
    assert.deepEqual(scriptSrc.split(' '), ["'self'"]);
  } finally { await h.close(); }
});

test('web/trusted.js runs before every other module and no hub text can reach an HTML sink in web/', async () => {
  const WEB = path.join(import.meta.dirname, '..', 'web');
  for (const entry of ['main.js', 'assets-main.js']) {
    const first = /^import [^\n]*$/m.exec(fs.readFileSync(path.join(WEB, entry), 'utf8'))[0];
    assert.equal(first, "import './trusted.js';", entry);
  }
  const sinks = /\b(innerHTML|outerHTML|insertAdjacentHTML|dangerouslySetInnerHTML|srcdoc|createContextualFragment)\b|document\.write/;
  // Every .js under web/, subfolders (themes/...) included; the translation tables and the vendored React are data and
  // library code, not the page's own.
  const files = fs.readdirSync(WEB, { recursive: true }).map((f) => f.split(path.sep).join('/'))
    .filter((f) => f.endsWith('.js') && f !== 'trusted.js' && !/^(i18n|vendor)\//.test(f));
  assert.ok(files.some((f) => f.includes('/')), 'the scan reaches into subfolders');
  const hits = files
    .flatMap((f) => fs.readFileSync(path.join(WEB, f), 'utf8').split('\n').map((l, i) => [`${f}:${i + 1}`, l]))
    .filter(([, l]) => sinks.test(l.replace(/\/\/.*$/, '')));
  assert.deepEqual(hits.map(([at]) => at), [], 'hub text goes through textContent / React text, never HTML');
  // The policy: created once, named default; HTML only from the page's own static list, never script or script URLs.
  const made = [];
  globalThis.trustedTypes = { createPolicy: (name, rules) => { made.push([name, rules]); return rules; } };
  try {
    await import(path.join(WEB, 'trusted.js') + '?t=' + Date.now());
  } finally { delete globalThis.trustedTypes; }
  assert.deepEqual(made.map(([n]) => n), ['default']);
  const rules = made[0][1];
  assert.equal(rules.createHTML(''), '');
  assert.equal(rules.createHTML('<img src=x onerror=alert(1)>'), null);
  assert.equal(rules.createHTML('island <b>name</b>'), null);
  assert.equal(rules.createScript('alert(1)'), null);
  assert.equal(rules.createScriptURL('https://evil.example/x.js'), null);
});
