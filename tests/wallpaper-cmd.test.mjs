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

// ---- GĐ6c Task 6: wallpaper in hub mode (<dir>/view-url + Swift app contract) ----
import net from 'node:net';
const { createViewPort } = require('../server.js');
const { writeConfig } = require('../lib/terrarium-config.js');
const { disconnect } = require('../lib/mode.js');

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

async function waitFor(fn, ms = 3000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('timed out waiting for condition');
    await new Promise(r => setTimeout(r, 20));
  }
}

function hubConfig(viewPort) {
  return {
    mode: 'hub',
    hub: 'http://127.0.0.1:1',
    token: 'trd_' + 'a1'.repeat(20),
    viewToken: 'trv_' + 'b2'.repeat(20),
    deviceId: 'ab12cd34ef56ab12',
    islandId: 'abcdefghijklmnop',
    islandName: 'Test Island',
    accountSecret: 'cd'.repeat(32),
    deviceSecret: 'ab'.repeat(32),
    viewPort,
  };
}

test('createViewPort writes <dir>/view-url (0600) in hub mode, updates on port change, and deletes in local mode / stop', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'terr-vurl-'));
  const viewUrlFile = path.join(dir, 'view-url');
  const controlPort = await freePort();
  const vp1 = await freePort();
  const vp2 = await freePort();
  const vp = createViewPort({ dir, controlPort, log: () => {} });
  try {
    // Stale view-url on startup in local mode is removed
    fs.writeFileSync(viewUrlFile, 'http://127.0.0.1:9999/?wallpaper=1\n', { mode: 0o600 });
    writeConfig(dir, { mode: 'local', deviceSecret: 'ab'.repeat(32) });
    vp.sync();
    assert.equal(fs.existsSync(viewUrlFile), false, 'stale view-url removed in local mode');

    // Hub mode writes view-url atomically with mode 0600
    writeConfig(dir, hubConfig(vp1));
    vp.sync();
    await waitFor(() => fs.existsSync(viewUrlFile));
    assert.equal(fs.readFileSync(viewUrlFile, 'utf8'), `http://127.0.0.1:${vp1}/?wallpaper=1\n`);
    assert.equal(fs.statSync(viewUrlFile).mode & 0o777, 0o600);
    assert.deepEqual(fs.readdirSync(dir).filter(n => n.endsWith('.tmp')), [], 'no temp files left behind');

    // View port change updates view-url
    writeConfig(dir, hubConfig(vp2));
    vp.sync();
    await waitFor(() => fs.existsSync(viewUrlFile) && fs.readFileSync(viewUrlFile, 'utf8').includes(`:${vp2}/`));
    assert.equal(fs.readFileSync(viewUrlFile, 'utf8'), `http://127.0.0.1:${vp2}/?wallpaper=1\n`);

    // Switching to local mode deletes view-url
    writeConfig(dir, { mode: 'local', deviceSecret: 'ab'.repeat(32) });
    vp.sync();
    assert.equal(fs.existsSync(viewUrlFile), false, 'view-url deleted when switching to local mode');

    // Back to hub mode, then stop() deletes view-url
    writeConfig(dir, hubConfig(vp1));
    vp.sync();
    await waitFor(() => fs.existsSync(viewUrlFile));
    vp.stop();
    assert.equal(fs.existsSync(viewUrlFile), false, 'view-url deleted on stop()');
  } finally {
    vp.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('createViewPort writes and removes view-url when dir has a trailing slash', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'terr-vurl-slash-'));
  const viewUrlFile = path.join(dir, 'view-url');
  const controlPort = await freePort();
  const vp1 = await freePort();
  const vp = createViewPort({ dir: dir + path.sep, controlPort, log: () => {} });
  try {
    writeConfig(dir, hubConfig(vp1));
    vp.sync();
    await waitFor(() => fs.existsSync(viewUrlFile));
    assert.equal(fs.readFileSync(viewUrlFile, 'utf8'), `http://127.0.0.1:${vp1}/?wallpaper=1\n`);
    vp.stop();
    assert.equal(fs.existsSync(viewUrlFile), false, 'view-url deleted on stop() with trailing slash');
  } finally {
    vp.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('createViewPort removes view-url on listen error and never writes through a symlink', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'terr-vurl-err-'));
  const viewUrlFile = path.join(dir, 'view-url');
  const outside = path.join(dir, 'outside.txt');
  const controlPort = await freePort();
  const blocker = net.createServer();
  const busyPort = await new Promise((resolve, reject) => {
    blocker.on('error', reject);
    blocker.listen(0, '127.0.0.1', () => resolve(blocker.address().port));
  });
  const freeVp = await freePort();
  const logs = [];
  const vp = createViewPort({ dir, controlPort, log: (m) => logs.push(String(m)) });
  try {
    // Listen error (EADDRINUSE) removes stale view-url and does not write one
    fs.writeFileSync(viewUrlFile, 'http://127.0.0.1:9999/?wallpaper=1\n', { mode: 0o600 });
    writeConfig(dir, hubConfig(busyPort));
    vp.sync();
    await waitFor(() => logs.some(l => l.includes('could not listen')));
    assert.equal(fs.existsSync(viewUrlFile), false, 'view-url absent after listen error');

    // Symlink at <dir>/view-url is never followed
    fs.writeFileSync(outside, 'untouched', { mode: 0o600 });
    fs.symlinkSync(outside, viewUrlFile);
    writeConfig(dir, hubConfig(freeVp));
    vp.sync();
    await waitFor(() => logs.some(l => l.includes('listening on')));
    assert.equal(fs.readFileSync(outside, 'utf8'), 'untouched', 'symlink target never overwritten');
    vp.stop();
    assert.equal(fs.readFileSync(outside, 'utf8'), 'untouched', 'symlink target never deleted');
  } finally {
    vp.stop();
    await new Promise(r => blocker.close(r));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('disconnect removes stale <dir>/view-url even when the daemon is not running and does not follow a symlink', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'terr-disc-vurl-'));
  const dir = path.join(home, '.claude-terrarium');
  const viewUrlFile = path.join(dir, 'view-url');
  const outside = path.join(home, 'outside.txt');
  try {
    writeConfig(dir, hubConfig(49123));
    fs.writeFileSync(viewUrlFile, 'http://127.0.0.1:49123/?wallpaper=1\n', { mode: 0o600 });
    const code = await disconnect({
      home,
      dir,
      log: () => {},
      fetch: async () => ({ status: 200 }),
      launchd: { remove: async () => {} },
    });
    assert.equal(code, 0);
    assert.equal(fs.existsSync(viewUrlFile), false, 'disconnect deletes view-url');

    // Calling disconnect again with no view-url ignores ENOENT cleanly
    const code2 = await disconnect({ home, dir, log: () => {}, launchd: { remove: async () => {} } });
    assert.equal(code2, 0);

    // Symlinked view-url is not followed or unlinked unsafely
    fs.writeFileSync(outside, 'untouched', { mode: 0o600 });
    fs.symlinkSync(outside, viewUrlFile);
    const code3 = await disconnect({ home, dir, log: () => {}, launchd: { remove: async () => {} } });
    assert.equal(code3, 0);
    assert.equal(fs.lstatSync(viewUrlFile).isSymbolicLink(), true, 'symlinked view-url is left alone');
    assert.equal(fs.readFileSync(outside, 'utf8'), 'untouched', 'symlink target untouched');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('server.js registers SIGTERM and SIGINT cleanup for viewPort', () => {
  const src = fs.readFileSync(path.join(wp.DIR, '..', 'server.js'), 'utf8');
  const serveBody = src.slice(src.indexOf('async function serve('), src.indexOf('module.exports = { cli'));
  assert.match(serveBody, /process\.once\(['"]SIGTERM['"]/);
  assert.match(serveBody, /process\.once\(['"]SIGINT['"]/);
  assert.match(serveBody, /viewPort\.stop\(\)/);
});

test('Swift app reads ~/.claude-terrarium/view-url with strict 127.0.0.1 validation and defaults precedence', () => {
  const sup = swift('ServerSupervisor.swift');
  const app = swift('AppDelegate.swift');
  // view-url path and strict http://127.0.0.1:<port>/... validation (no user/password, no localhost/https/file/javascript)
  assert.match(sup, /appendingPathComponent\("\.claude-terrarium\/view-url"\)/);
  assert.match(sup, /static func viewURL\(\) -> URL\?/);
  assert.match(sup, /parts\.scheme == "http"/);
  assert.match(sup, /parts\.host == "127\.0\.0\.1"/);
  assert.match(sup, /parts\.user == nil/);
  assert.match(sup, /parts\.password == nil/);
  assert.match(sup, /\(1\.\.\.65535\)\.contains\(port\)/);
  // defaults url takes precedence over view-url; view-url is NOT rewritten to localhost
  assert.match(app, /fixedURL/);
  assert.match(app, /LocalAccess\.viewURL\(\)/);
  assert.match(app, /if let fixedURL/);
});

test('Swift app polls view-url every 10 s, reloads WallpaperController on URL change, and never sends secret to view port', () => {
  const sup = swift('ServerSupervisor.swift');
  const wc = swift('WallpaperController.swift');
  const app = swift('AppDelegate.swift');
  // ServerSupervisor: 10 s timer runs whenever isLocal (not gated on script != nil), polls URL changes
  assert.match(sup, /func start\(\)\s*\{\s*guard isLocal else \{ return \}/);
  assert.match(sup, /var onURLChange:/);
  assert.match(sup, /refreshTarget\(\)/);
  // AppDelegate wires onURLChange -> controller.updateURL & refreshMenu
  assert.match(app, /server\.onURLChange\s*=/);
  assert.match(app, /controller\.updateURL\(/);
  // WallpaperController: updateURL cancels retryTimer and calls open(window) when live
  assert.match(wc, /func updateURL\(/);
  assert.match(wc, /retryTimer\?\.invalidate\(\)/);
  assert.match(wc, /requiresAuth/);
  assert.match(wc, /guard requiresAuth, LocalAccess\.isControlLocal\(url\) else/);
  // ServerSupervisor.probe only attaches X-Terrarium-Secret when sendSecret is true (control local URL)
  assert.match(sup, /if sendSecret, let secret = LocalAccess\.secret\(\) \{ request\.setValue\(secret, forHTTPHeaderField: LocalAccess\.header\) \}/);
  // AppDelegate.openInBrowser does not POST /api/open-ticket for view-only URLs
  assert.match(app, /guard controller\.requiresAuth,/);
});

test('ServerSupervisor never spawns server.js in hub mode or with LaunchAgent and reports .failing after 6 misses', () => {
  const sup = swift('ServerSupervisor.swift');
  assert.match(sup, /appendingPathComponent\("\.claude-terrarium\/config\.json"\)/);
  assert.match(sup, /static func isHubMode\(\) -> Bool/);
  assert.match(sup, /mode == "hub"/);
  assert.match(sup, /launchAgentInstalled/);
  assert.match(sup, /LocalAccess\.isHubMode\(\)/);
  assert.match(sup, /launchAgentMaxMisses = 6/);
  assert.match(sup, /self\.state = self\.launchAgentMisses >= self\.launchAgentMaxMisses \? \.failing : \.starting/);
  // When script == nil and a previously .external server stops answering, state is cleared (not left .external)
  assert.match(sup, /if self\.script != nil \{ self\.launch\(\) \}\s*else \{ self\.state = \.off \}/);
  // isControlLocal checks http scheme as well as localhost host
  assert.match(sup, /static func isControlLocal\(_ url: URL\) -> Bool \{ url\.scheme == "http" && url\.host == "localhost" \}/);
});
