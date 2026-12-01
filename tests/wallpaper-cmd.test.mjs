import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const wp = require('../lib/wallpaper.js');

test('on macOS `wallpaper` builds and installs the app; `wallpaper build` only builds', () => {
  const sh = path.join(wp.DIR, 'build.sh');
  assert.deepEqual(wp.plan([], 'darwin'), { cmd: 'bash', args: [sh, 'install'] });
  assert.deepEqual(wp.plan(['install'], 'darwin'), { cmd: 'bash', args: [sh, 'install'] });
  assert.deepEqual(wp.plan(['build'], 'darwin'), { cmd: 'bash', args: [sh] });
  assert.ok(fs.existsSync(sh), 'wallpaper/build.sh ships with the plugin');
  assert.ok(fs.existsSync(path.join(wp.DIR, 'Package.swift')));
});

test('elsewhere, or with an unknown option, nothing runs and the command fails', () => {
  for (const [argv, platform] of [[[], 'linux'], [[], 'win32'], [['build'], 'linux'], [['rm'], 'darwin']]) {
    const lines = [];
    let ran = false;
    const code = wp.run(argv, { platform, spawnSync: () => { ran = true; return { status: 0 } }, log: l => lines.push(l) });
    assert.equal(code, 1, `${argv} on ${platform}`);
    assert.equal(ran, false);
    assert.match(lines[0], /^wallpaper: /);
  }
});

test('the build script exit code is the command exit code', () => {
  const calls = [];
  const spawnSync = (cmd, args) => { calls.push([cmd, ...args]); return { status: 3 } };
  assert.equal(wp.run(['build'], { platform: 'darwin', spawnSync, log: () => {} }), 3);
  assert.equal(calls.length, 1);
  assert.equal(wp.run(['build'], { platform: 'darwin', spawnSync: () => ({ error: new Error('no bash') }), log: () => {} }), 1);
});

// ---- SEC-12: what the app sends and what the local server answers (wallpaper/Sources/LiveWallpaper/*.swift) ----
// Swift has no unit tests here: the server side of each request the app makes is checked against a real handler, and
// the Swift sources are checked to send exactly those values.
import http from 'node:http';
import os from 'node:os';
const { createHandler } = require('../server.js');
const auth = require('../lib/local-auth.js');
const SWIFT = path.join(wp.DIR, 'Sources', 'LiveWallpaper');
const swift = (name) => fs.readFileSync(path.join(SWIFT, name), 'utf8');

async function localServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'terr-wp-'));
  const a = auth.createLocalAuth({ dir });
  const server = http.createServer();
  const port = await new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port)));
  const layout = async () => ({ get: () => ({ rev: 0, layout: null }) });
  server.on('request', createHandler({ snapshot: () => ({ sessions: [] }), scan: () => {}, port, allowedHosts: [], layout, auth: a }));
  const at = (method, p, headers = {}, host = 'localhost') => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: p, headers: { Host: `${host}:${port}`, ...headers } }, res => {
      res.resume(); res.on('end', () => resolve(res));
    });
    req.on('error', reject); req.end();
  });
  const close = () => new Promise(r => { server.close(() => r()); server.closeAllConnections?.(); });
  return { dir, secret: a.secret(), at, close };
}

test('the probe: a HEAD of the wallpaper page is 401 without the secret, 200 with it; the app counts both as up', async () => {
  const s = await localServer();
  try {
    assert.equal((await s.at('HEAD', '/?wallpaper=1')).statusCode, 401);
    assert.equal((await s.at('HEAD', '/?wallpaper=1', { 'X-Terrarium-Secret': 'not-it' })).statusCode, 401);
    assert.equal((await s.at('HEAD', '/?wallpaper=1', { 'X-Terrarium-Secret': s.secret })).statusCode, 200);
  } finally { await s.close(); }
  const src = swift('ServerSupervisor.swift');
  assert.match(src, /static let header = "X-Terrarium-Secret"/);
  assert.match(src, /appendingPathComponent\("\.claude-terrarium\/local-secret"\)/);
  assert.match(src, /request\.setValue\(secret, forHTTPHeaderField: LocalAccess\.header\)/, 'the probe sends the secret');
  assert.match(src, /let up = response is HTTPURLResponse/, 'any answer, a 401 included, means a server is there');
});

test('the page: GET /open with the secret sets the session cookie, then the wallpaper page loads with it', async () => {
  const s = await localServer();
  try {
    const opened = await s.at('GET', '/open', { 'X-Terrarium-Secret': s.secret });
    assert.equal(opened.statusCode, 302);
    assert.equal(opened.headers.location, '/');
    const cookie = opened.headers['set-cookie'][0].split(';')[0];
    assert.equal((await s.at('GET', '/?wallpaper=1', { Cookie: cookie })).statusCode, 200);
    assert.equal((await s.at('GET', '/open')).statusCode, 401, 'no secret: the app stays on /open and retries');
  } finally { await s.close(); }
  const src = swift('WallpaperController.swift');
  assert.match(src, /LocalAccess\.openRequest\(for: url, secret: secret\)/);
  assert.match(src, /webView\.url\?\.path != "\/open"/, 'still on /open means refused');
  assert.match(swift('ServerSupervisor.swift'), /parts\.path = "\/open"/);
});

test('127.0.0.1 and [::1] are refused on the control port, so the app rewrites them to localhost', async () => {
  const s = await localServer();
  try {
    for (const host of ['127.0.0.1', '[::1]']) assert.equal((await s.at('HEAD', '/', { 'X-Terrarium-Secret': s.secret }, host)).statusCode, 403, host);
  } finally { await s.close(); }
  const sup = swift('ServerSupervisor.swift'), app = swift('AppDelegate.swift');
  assert.match(sup, /static func localhostURL\(_ url: URL\) -> URL/);
  assert.match(sup, /\["127\.0\.0\.1", "::1", "\[::1\]"\]\.contains\(host\)/);
  assert.match(sup, /parts\.host = "localhost"/);
  assert.match(app, /static let defaultURL = URL\(string: "http:\/\/localhost:4317\/\?wallpaper=1"\)!/);
  assert.match(app, /let url = LocalAccess\.localhostURL\(configured\)/);
  assert.match(app, /NSLog\(/, 'the rewrite is logged');
});
