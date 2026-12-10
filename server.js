#!/usr/bin/env node
// Claude Office — local server. Đọc transcript ~/.claude/projects/**/*.jsonl và stream trạng thái session qua SSE.
// Chạy: node claude-office-server.js   (Node 18+, không cần cài package)
// Env: PORT (4317), CLAUDE_DIR (~/.claude/projects), ACTIVE_MIN (120), PERM_SEC (8)
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const ROOT = process.env.CLAUDE_DIR || path.join(os.homedir(), '.claude', 'projects');
const PKG = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '.claude-plugin', 'plugin.json'), 'utf8')); } catch { return {}; } })();
const VERSION = PKG.version || 'dev';
const PORT = +process.env.PORT || 4317;
const ACTIVE_MS = (+process.env.ACTIVE_MIN || 120) * 60e3;
const PERM_MS = (+process.env.PERM_SEC || 8) * 1e3;
const MAX_CLIENTS = 20;
const { DEFAULT_HUB } = require('./lib/terrarium-config.js');
const files = new Map();
// Transcript parsing and the status decision live in lib/status.js (pure functions, tested with fixture transcripts).
const { TRANSCRIPT_RE, newState, ingest, readRegistryDir, liveFromRegistry, defaultAlive, buildSessions, quotaHits } = require('./lib/status.js');
// The usage board's figures and whether to show it (lib/usage.js): status line, the CLI's get_usage, hit limits.
let usageOf = null;
const currentUsage = now => (usageOf ||= require('./lib/usage.js').createUsage({ dir: require('./lib/terrarium-config.js').configDir() }))(now, quotaHits(files.values(), quotaMemo));
// Limit hits (429s) seen in any transcript, kept after the transcript goes quiet: {kind: resetsAt ms}.
const quotaMemo = {};

function walk(dir, out = []) {
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, out); else if (TRANSCRIPT_RE.test(e.name)) out.push(p); }
  return out;
}
// The project folders of the session history, names only (lib/recent-projects.js): the Zone tool's "recent" list.
const recent = require('./lib/recent-projects.js').createRecentProjects({ root: ROOT });
function scan() {
  const now = Date.now();
  recent.begin();
  for (const f of files.keys()) { try { fs.accessSync(f); } catch { files.delete(f); } }
  for (const f of walk(ROOT)) {
    let stat; try { stat = fs.statSync(f); } catch { continue; }
    recent.note(f, stat.mtimeMs);
    if (now - stat.mtimeMs > ACTIVE_MS) { files.delete(f); continue; }
    let st = files.get(f);
    if (!st) { st = newState(f, stat.mtimeMs); files.set(f, st); }
    const wasIncremental = st.offset > 0;
    st.fileMtime = stat.mtimeMs;
    if (stat.size < st.offset) { st.offset = 0; st.restBuf = null; }
    if (stat.size === st.offset) continue;
    // A new file is read from its last 64 MB at most; what is new is read a megabyte at a time (readAppended).
    const MAX_TAIL = 64 * 1024 * 1024;
    if (st.offset === 0 && stat.size > MAX_TAIL) { st.offset = stat.size - MAX_TAIL; st.restBuf = null; }
    try { readAppended(f, st, stat.size, l => { try { ingest(st, JSON.parse(l), wasIncremental); } catch {} }); } catch {}
  }
  recent.end();
  scanCodex(now);
}
// Codex agents from rollout files (lib/codex-rollout.js) until Codex has approved our hooks; only when its sessions
// folder exists, and only files touched within ACTIVE_MS. Events go to the same table as hook events, which win.
const codexFiles = new Map();
function scanCodex(now) {
  const dir = path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'sessions');
  if (!fs.existsSync(dir)) { codexFiles.clear(); return; }
  const { rolloutEvents, ROLLOUT_RE } = require('./lib/codex-rollout.js');
  const seen = new Set();
  const tail = (d, depth) => {
    let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < 3) tail(f, depth + 1); continue; }
      if (!ROLLOUT_RE.test(e.name)) continue;
      let stat; try { stat = fs.statSync(f); } catch { continue; }
      if (now - stat.mtimeMs > ACTIVE_MS) continue;
      seen.add(f);
      let st = codexFiles.get(f);
      if (!st) { st = { offset: 0, restBuf: null }; codexFiles.set(f, st); }
      if (stat.size < st.offset) { st.offset = 0; st.restBuf = null; }
      if (stat.size === st.offset) continue;
      const MAX_TAIL = 64 * 1024 * 1024;
      if (st.offset === 0 && stat.size > MAX_TAIL) st.offset = stat.size - MAX_TAIL;
      try { readAppended(f, st, stat.size, l => { try { for (const ev of rolloutEvents(JSON.parse(l), f)) hookTableRaw.apply(ev); } catch {} }); } catch {}
    }
  };
  tail(dir, 0);
  for (const f of codexFiles.keys()) if (!seen.has(f)) codexFiles.delete(f);
}

// Feeds each whole line appended to f between st.offset and size to onLine, reading `chunk` bytes at a time through
// one reused buffer (a single 64 MB read used to leave the process holding ~250 MB it never gave back). Lines are cut
// at the newline byte, which never occurs inside a UTF-8 character, so text is decoded only once a line is whole; the
// bytes of a line still being written wait in st.restBuf for the next read.
const READ_CHUNK = 1024 * 1024;
let readBuf = null;
function readAppended(f, st, size, onLine, chunk = READ_CHUNK) {
  const buf = chunk === READ_CHUNK ? (readBuf ||= Buffer.alloc(READ_CHUNK)) : Buffer.alloc(chunk);
  const fd = fs.openSync(f, 'r');
  try {
    while (st.offset < size) {
      const n = fs.readSync(fd, buf, 0, Math.min(chunk, size - st.offset), st.offset);
      if (n <= 0) break;
      st.offset += n;
      const data = st.restBuf && st.restBuf.length ? Buffer.concat([st.restBuf, buf.subarray(0, n)]) : buf.subarray(0, n);
      const nl = data.lastIndexOf(10);
      if (nl < 0) { st.restBuf = Buffer.from(data); continue; }
      for (const l of data.toString('utf8', 0, nl).split('\n')) if (l.trim()) onLine(l);
      st.restBuf = Buffer.from(data.subarray(nl + 1));
    }
  } finally { fs.closeSync(fd); }
}

// Live sessions: Claude Code writes ~/.claude/sessions/<pid>.json per process. With that directory only live sessions
// show (an empty one means none); without it (an older Claude Code) we fall back to time filtering. See lib/status.js.
const SESSIONS_DIR = path.join(os.homedir(), '.claude', 'sessions');
let liveCache = null, liveTs = 0;
function liveSessions() {
  const now = Date.now();
  if (now - liveTs < 2000) return liveCache;
  liveTs = now;
  return (liveCache = liveFromRegistry(readRegistryDir(SESSIONS_DIR), { prev: liveCache, alive: defaultAlive }));
}

// The weather chosen on any page this server serves, for every page (lib/page-settings.js): the wallpaper app's web
// view has its own browser storage and no settings panel. Not part of what is published to a hub (lib/public-view.js).
let settingsOf = null;
const pageSettings = () => (settingsOf ||= require('./lib/page-settings.js').createPageSettings(path.join(require('./lib/terrarium-config.js').configDir(), 'page-settings.json')));

// The layout document (lib/layout-store.js): island-layout.json beside page-settings.json, served at GET /api/layout.
// Loaded once (its checks are ES modules in web/, imported); main() waits for it before listening. A load that fails
// is not kept: a later request tries again, at most every 5 s (retryingLoader). The snapshot carries only its revision
// (layoutRev): a page that sees a new one fetches the document (web/layout-sync.js).
let layoutNow = null;
const layoutStore = require('./lib/layout-store.js').retryingLoader(() => require('./lib/layout-store.js')
  .createLayoutStore(require('./lib/terrarium-config.js').configDir()).then(s => (layoutNow = s)));
// The user's own templates and kits (lib/preset-files.js), loaded on the first /api/presets request.
let presetFilesP = null;
const presetFiles = () => (presetFilesP ||= require('./lib/preset-files.js')
  .createPresetFiles(require('path').join(require('./lib/terrarium-config.js').configDir(), 'presets'))
  .catch(e => { presetFilesP = null; throw e; }));

// agents seen through hooks (lib/hooks/): fed by the hook socket once this process holds the port
const hookLib = require('./lib/hooks/table.js'), hookTableRaw = hookLib.createHookTable();
const hookTable = { raw: hookTableRaw, merge: (claude, now) => hookLib.mergeSessions(claude, hookTableRaw.sessions(now), hookTableRaw.hints(now)) };

// Every vendor's agents: Claude sessions from transcripts (hints applied), then the agents seen through hooks.
function allSessions(now) {
  return hookTable.merge(buildSessions(files.values(), liveSessions(), { now, permMs: PERM_MS, activeMs: ACTIVE_MS }), now);
}
function snapshot() {
  const now = Date.now();
  const u = currentUsage(now);
  // usagePlan: true once a claude.ai plan is known, false with no plan limits (API key), null when unknown; the page
  // shows the board only for true.
  return { at: now, sessions: allSessions(now), usage: u.windows, usagePlan: u.plan, usageSource: u.source, pageSettings: pageSettings().get(), layoutRev: layoutNow ? layoutNow.rev() : 0, recentProjects: recent.list(), version: VERSION };
}
// What the hub publisher reads (GĐ6c): every vendor's agents and nothing else; lib/public-view.js keeps only the v1
// fields of each (no name, project, model or vendor label beyond the packet's `vendors` list).
const hubSnapshot = () => { const now = Date.now(); return { at: now, sessions: allSessions(now) }; };

// The machine's mode (lib/mode.js modeOf: 'hub' or 'local'), read from config.json at start and again at most every
// 2 s, so `terrarium connect` / `disconnect` switch a running server without a restart. Also the island's link on the
// hub for the pointer page: <hub>/i/<islandId>, or the hub itself when the id is not one the hub makes.
function createModeWatch({ dir, now = Date.now, everyMs = 2000 } = {}) {
  let at = -Infinity, cur = { mode: 'local', link: null };
  const { readConfig, validHubUrl } = require('./lib/terrarium-config.js'), { modeOf } = require('./lib/mode.js');
  const read = () => {
    const c = readConfig(dir);
    const mode = modeOf(c);
    let link = null;
    if (mode === 'hub' && c && validHubUrl(c.hub)) {
      const h = c.hub.replace(/\/+$/, '');
      link = typeof c.islandId === 'string' && /^[a-z2-7]{16}$/.test(c.islandId) ? h + '/i/' + c.islandId : h;
    }
    return { mode, link };
  };
  return () => {
    const t = now();
    if (t - at >= everyMs) { at = t; try { cur = read(); } catch {} }
    return cur;
  };
}

const HTML_FILE = path.join(__dirname, 'claude-office.html');
// Hub mode's page on the control port (GĐ6c): a pointer to the island on the hub; its text comes from web/i18n via
// web/hub-pointer.js. {{island}} is replaced by the island's link, HTML-escaped.
const HUB_HTML_FILE = path.join(__dirname, 'claude-hub.html');
const escHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ASSETS_FILE = path.join(__dirname, 'claude-assets.html');
const webAssets = require('./lib/web-assets.js');
const ALLOWED_HOSTS = (process.env.ALLOWED_HOSTS || '').split(',').map(h => h.trim()).filter(Boolean);
const clients = new Set();

// DNS-rebinding guard: only loopback names on our own port (plus ALLOWED_HOSTS) may talk to us.
function hostAllowed(host, port, extra = []) {
  if (!host) return false;
  const h = String(host).toLowerCase();
  return ['localhost', '127.0.0.1', '[::1]'].some(n => h === n + ':' + port) || extra.some(e => String(e).toLowerCase() === h);
}

// SEC-12 (lib/local-auth.js), in this order: the control port answers only to localhost (a cookie is bound to the host
// name, and 127.0.0.1 is kept for a view-only port), /open and /web/* need no credentials, a request another site
// started (Sec-Fetch-Site other than same-origin / none, or another Origin) is refused, and everything else needs the
// install secret or a web session. True when it has answered.
const OPEN_HINT = 'node server.js open';
function localGate(auth, req, res, route, port, allowedHosts) {
  const host = String(req.headers.host || '').toLowerCase();
  if ((host === '127.0.0.1:' + port || host === '[::1]:' + port) && !allowedHosts.some(e => String(e).toLowerCase() === host)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(`Forbidden: use http://localhost:${port}\n`); return true;
  }
  if (route === '/open') return auth.handleOpen(req, res);
  if (route.startsWith('/web/')) return false;
  // (design A2.4) an Origin, when sent, must be this page's: http://localhost:<port> or an ALLOWED_HOSTS name on it
  const site = req.headers['sec-fetch-site'], origin = req.headers.origin;
  const ownOrigins = ['localhost:' + port, ...allowedHosts.map(e => String(e).toLowerCase()).filter(e => e.endsWith(':' + port))].map(h => 'http://' + h);
  if ((site && site !== 'same-origin' && site !== 'none') || (origin !== undefined && !ownOrigins.includes(String(origin).toLowerCase()))) {
    res.writeHead(403); res.end('Forbidden'); return true;
  }
  if (auth.check(req)) return false;
  if ((route === '/' || route === '/index.html') && (req.method === 'GET' || req.method === 'HEAD')) {
    res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(`<!doctype html><meta charset="utf-8"><title>Terrarium</title><p>This page needs a fresh link. In a terminal, run <code>${OPEN_HINT}</code> (in the terrarium folder) and open the link it prints.</p>\n`);
  } else { res.writeHead(401, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end('{"error":"unauthorized"}'); }
  return true;
}

// Only this page may start pairing: its Origin must be our own, and the custom header forces a CORS preflight that a
// foreign site never gets past (we answer no OPTIONS), so a drive-by page cannot pair this machine to its own hub.
function joinRequestAllowed(req, port, extra = [], action = 'join') {
  if (String(req.headers['x-terrarium'] || '') !== action) return false;
  const o = req.headers.origin;
  if (!o) return true;
  return ['localhost', '127.0.0.1', '[::1]'].map(n => `http://${n}:${port}`).concat(extra.map(e => 'http://' + String(e).toLowerCase())).includes(String(o).toLowerCase());
}

// The "Tham gia / Thoát thế giới" buttons: pair with the default hub in the background, or leave it.
// `gen` retires an older join attempt, so a cancelled one can neither write a config nor overwrite the status.
// No device name is sent: the hub names the machine itself (SEC-19). A config from an older version (configState
// 'old') counts as not joined, so the button pairs again.
function makeJoinFlow({ join, leave, readCfg, openBrowser, hub, now = Date.now }) {
  let cur = { phase: 'idle' }, gen = 0;
  // A start that has not reached 'pending' within 60 s (hub hung) becomes an error; bumping gen stops that join and
  // keeps its late answer from overwriting the error.
  const expire = () => {
    if (cur.phase === 'starting' && now() - cur.startedAt > 60000) { gen++; cur = { phase: 'error', error: 'hub_timeout' }; }
  };
  return {
    status() { expire(); return { ...cur }; },
    start() {
      expire();
      const c = readCfg();
      if (require('./lib/terrarium-config.js').configState(c) === 'paired' && !c.revoked) {
        try { openBrowser(c.hub); } catch {}
        return Promise.resolve({ phase: 'joined', hub: c.hub });
      }
      if ((cur.phase === 'pending' && now() < cur.expiresAt) || cur.phase === 'starting') return Promise.resolve({ ...cur });
      const my = ++gen;
      cur = { phase: 'starting', startedAt: now() };
      return new Promise(resolve => {
        const set = v => { if (gen === my) cur = v; resolve({ ...v }); };
        join(hub, { openBrowser, log: () => {}, shouldStop: () => gen !== my,
          onStart: s => set({ phase: 'pending', code: s.userCode, url: s.url, expiresAt: now() + s.expiresIn * 1000 }) })
          .then(() => set({ phase: 'joined', hub }))
          .catch(e => set({ phase: 'error', error: String((e && e.message) || 'join failed').slice(0, 200) }));
      });
    },
    // Cancels a pending join, then revokes this device on the hub and removes the local config.
    async leave() {
      gen++;   // before any await: the running join must see shouldStop() === true at once
      cur = { phase: 'idle' };
      const lines = [];
      const code = await leave(l => lines.push(String(l)));
      if (code) return { phase: 'error', error: 'local_config' };
      return lines.some(l => /Could not reach the hub/.test(l)) ? { phase: 'left', warn: 'hub_unreachable' } : { phase: 'left' };
    },
  };
}

// The page's Join (makeJoinFlow's `join`): `terrarium connect` (lib/mode.js) with no question in a terminal (the page
// asked) and no hooks install (the page says to run `terrarium hooks install`), background job included. Resolves when
// connected; rejects with the failing step's own message (the page maps 'denied', 'expired', 'hub is full').
// getDeps() -> lib/mode.js deps; the page's openBrowser goes in.
function makeWebConnect(getDeps) {
  return async (hub, o = {}) => {
    let why = null;
    const deps = { ...getDeps() };
    if (o.openBrowser) deps.openBrowser = o.openBrowser;
    const code = await require('./lib/mode.js').connect(deps, { hub, yes: true, noHooks: true, onStart: o.onStart, shouldStop: o.shouldStop, onFail: m => { why = m; } });
    if (code) throw new Error(why || 'connect failed');
  };
}
// lib/mode.js deps of this process (the real HOME, config dir and this package as the app to install). The CLI's
// connect / disconnect / uninstall run the LaunchAgent (lib/launchd.js) in full: bootout, then bootstrap.
const modeDeps = () => ({ log: () => {}, launchd: require('./lib/launchd.js') });
// The page's Join and Leave run inside this server, which may itself be the LaunchAgent's job: they never boot that
// job out (it would kill this process before it answers). Join inside the job (XPC_SERVICE_NAME is its label) only
// rewrites the plist; from any other server it replaces the job (the new process then waits for the port:
// listenWithRetry); Leave inside the job only deletes the plist (the job leaves launchd at logout), and from any
// other server boots it out so no stale loaded job is left without a plist.
function webModeDeps() {
  const L = require('./lib/launchd.js');
  return { ...modeDeps(), launchd: { ...L, install: o => L.install({ ...o, keepLoaded: true }), remove: o => L.remove({ ...o, keepLoaded: true }) } };
}

// The routes that write the layout (lib/layout-store.js), their tab ids and the largest body they read.
const LAYOUT_WRITES = { 'PUT /api/layout': 'put', 'PUT /api/layout/draft': 'draft', 'DELETE /api/layout/draft': 'drop' };
const { TAB_RE: LAYOUT_TAB_RE, MAX_BODY: MAX_LAYOUT_BODY } = require('./lib/layout-store.js');
// The whole body as one Buffer, or null as soon as it is over max bytes (the rest is not kept). An upload the client
// gives up on ('aborted', or 'close' before 'end') rejects: the promise never stays pending.
function readBody(req, max) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let n = 0, over = false, done = false;
    const gone = () => { if (!done && !over) { done = true; parts.length = 0; reject(new Error('body aborted')); } };
    req.on('data', d => {
      if (over || done) return;
      n += d.length;
      if (n > max) { over = true; parts.length = 0; resolve(null); return; }
      parts.push(d);
    });
    req.on('end', () => { if (!over && !done) { done = true; resolve(Buffer.concat(parts)); } });
    req.on('error', e => { if (!done && !over) { done = true; reject(e); } });
    req.on('aborted', gone);
    req.on('close', gone);
  });
}

function createHandler({ snapshot: snap = snapshot, scan: doScan = scan, htmlFile = HTML_FILE, assetsFile = ASSETS_FILE, webDir = webAssets.WEB_DIR, port = PORT, allowedHosts = ALLOWED_HOSTS, publisherState = () => ({ state: 'off' }), joinFlow = null, logLines = () => [], settings = pageSettings, layout = layoutStore, presets = presetFiles, auth = null, mode = () => ({ mode: 'local', link: null }), hubHtmlFile = HUB_HTML_FILE } = {}) {
  return (req, res) => {
    if (!hostAllowed(req.headers.host, port, allowedHosts)) { res.writeHead(403); res.end('Forbidden'); return; }
    const route = (req.url || '').split('?')[0];
    // auth: lib/local-auth.js createLocalAuth (main() always passes one); null only in tests of the routes below
    if (auth && localGate(auth, req, res, route, port, allowedHosts)) return;
    // `node server.js open` asks for a one-time link with the install secret (a web session cannot mint one)
    if (auth && route === '/api/open-ticket' && req.method === 'POST') {
      if (!auth.hasSecret(req)) { res.writeHead(403); res.end('Forbidden'); return; }
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ ticket: auth.openTicket() })); return;
    }
    // Hub mode (GĐ6c): the island lives on the hub. The layout routes are refused and the local layout is not opened.
    const m = mode();
    if (m.mode === 'hub' && (route === '/api/layout' || route.startsWith('/api/layout/'))) {
      res.writeHead(409, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end('{"error":"hub_mode"}'); return;
    }
    if (route === '/api/mode' && (req.method === 'GET' || req.method === 'HEAD')) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ mode: m.mode })); return;
    }
    // The user's own templates and kits (lib/preset-files.js; spec 2026-12-09 §5): guarded as the layout is (our own
    // origin, X-Terrarium: presets), refused in hub mode as it is.
    //   GET /api/presets            200 { presets: [{ id, kind, name, sizes | box, savedAt, bytes }] }
    //   GET /api/presets/:id        200 { preset, savedAt } | 404
    //   PUT /api/presets/:id { preset }  200 { ok, id, savedAt } | 400 | 409 { error: 'full', max } | 413 | 422 { errors }
    //   DELETE /api/presets/:id     200 { ok } | 404
    if (route === '/api/presets' || route.startsWith('/api/presets/')) {
      const json = (status, body) => {
        res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body));
      };
      if (m.mode === 'hub') return json(409, { error: 'hub_mode' });
      if (!joinRequestAllowed(req, port, allowedHosts, 'presets')) { res.writeHead(403); res.end('Forbidden'); return; }
      const id = route === '/api/presets' ? null : route.slice('/api/presets/'.length);
      const { MAX_BODY: MAX_PRESET_BODY } = require('./lib/preset-files.js');
      const go = async () => {
        const pf = await presets();
        if (id === null) return req.method === 'GET' ? json(200, { presets: pf.list() }) : json(405, { ok: false });
        if (req.method === 'GET') { const f = pf.read(id); return f ? json(200, f) : json(404, { ok: false }); }
        if (req.method === 'DELETE') return pf.remove(id) ? json(200, { ok: true }) : json(404, { ok: false });
        if (req.method !== 'PUT') return json(405, { ok: false });
        if (+req.headers['content-length'] > MAX_PRESET_BODY) { res.writeHead(413, { Connection: 'close' }); res.end('Payload Too Large'); return; }
        const buf = await readBody(req, MAX_PRESET_BODY);
        if (!buf) { res.writeHead(413, { Connection: 'close' }); res.end('Payload Too Large'); return; }
        let b = null;
        try { b = JSON.parse(buf.toString('utf8')); } catch {}
        const p = b && typeof b === 'object' && !Array.isArray(b) ? b.preset : null;
        if (!/^u-[a-z0-9-]{1,38}$/.test(id) || !p || typeof p !== 'object' || Array.isArray(p) || p.id !== id) return json(400, { ok: false });
        const r = pf.put(p);
        // a file over the cap is said as a body over it is (413, plain text)
        if (r.status === 413) { res.writeHead(413, { Connection: 'close' }); res.end('Payload Too Large'); return; }
        return json(r.status, r.body);
      };
      go().catch(() => { if (!res.headersSent) { res.writeHead(500); res.end('error'); } });
      return;
    }
    if (m.mode === 'hub' && (route === '/' || route === '/index.html') && (req.method === 'GET' || req.method === 'HEAD')) {
      try {
        const html = fs.readFileSync(hubHtmlFile, 'utf8').replace('{{island}}', () => escHtml(m.link || '#'));  // a function: no $& / $' patterns
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(html);
      } catch { res.writeHead(404); res.end('claude-hub.html not found'); }
      return;
    }
    if ((route === '/api/join' || route === '/api/leave') && req.method === 'POST' && joinFlow) {
      const action = route === '/api/join' ? 'join' : 'leave';
      if (!joinRequestAllowed(req, port, allowedHosts, action)) { res.writeHead(403); res.end('Forbidden'); return; }
      (action === 'join' ? joinFlow.start() : joinFlow.leave())
        .then(j => { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(j)); })
        .catch(() => { res.writeHead(500); res.end('error'); });
      return;
    }
    // A page saving its settings: same guard as join (our own origin, an X-Terrarium header), a small JSON body.
    if (route === '/api/settings' && req.method === 'POST') {
      if (!joinRequestAllowed(req, port, allowedHosts, 'settings')) { res.writeHead(403); res.end('Forbidden'); return; }
      let body = '';
      req.on('data', d => { body += d; if (body.length > 4096) req.destroy(); });
      req.on('end', () => {
        let saved = null;
        try { saved = settings().set(JSON.parse(body)); } catch {}
        res.writeHead(saved ? 200 : 400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(saved ? { ok: true, settings: saved } : { ok: false }));
      });
      return;
    }
    // The editor's writes (lib/layout-store.js): Done, its draft, the draft dropped. Guarded as /api/settings is (our
    // own origin, X-Terrarium: layout); a body over the layout's MAX_BYTES is refused (413) before it is parsed.
    //   PUT /api/layout { baseRev, layout, tab }             200 { ok, rev, issues? } | 409 { rev, editor? } | 422
    //   PUT /api/layout/draft { baseRev, layout, tab, take? } 200 { ok, at } | 409 { editor, at } | 422
    //   DELETE /api/layout/draft { tab }                     200 { ok } | 409 { editor, at }
    // 400 a body that is not one of these; 500 the store not loaded, the file not written or the rules not run.
    const write = LAYOUT_WRITES[req.method + ' ' + route];
    if (write) {
      if (!joinRequestAllowed(req, port, allowedHosts, 'layout')) { res.writeHead(403); res.end('Forbidden'); return; }
      const json = (status, body) => {
        res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(body));
      };
      const tooLarge = () => { res.writeHead(413, { Connection: 'close' }); res.end('Payload Too Large'); };
      if (+req.headers['content-length'] > MAX_LAYOUT_BODY) { tooLarge(); return; }
      readBody(req, MAX_LAYOUT_BODY).then(async buf => {
        if (!buf) return tooLarge();
        let b = null;
        try { b = JSON.parse(buf.toString('utf8')); } catch {}
        const bad = () => json(400, { ok: false });
        if (!b || typeof b !== 'object' || Array.isArray(b) || typeof b.tab !== 'string' || !LAYOUT_TAB_RE.test(b.tab)) return bad();
        const base = Number.isInteger(b.baseRev) && b.baseRev >= 0, doc = b.layout;
        const isDoc = doc !== null && typeof doc === 'object' && !Array.isArray(doc);
        if (write !== 'drop' && !(base && (isDoc || (write === 'put' && doc === null)))) return bad();
        const st = await layout();
        const r = write === 'put' ? await st.put(doc, b.baseRev, { tab: b.tab })
          : write === 'draft' ? await st.putDraft(doc, { tab: b.tab, baseRev: b.baseRev, take: b.take === true })
          : st.dropDraft(b.tab);
        json(r.ok ? 200 : r.status, r);
      }).catch(() => { if (!res.headersSent) { res.writeHead(500); res.end('error'); } });
      return;
    }
    // The layout document (and the draft, if any): guarded as /api/settings is.
    if (route === '/api/layout' && (req.method === 'GET' || req.method === 'HEAD')) {
      if (!joinRequestAllowed(req, port, allowedHosts, 'layout')) { res.writeHead(403); res.end('Forbidden'); return; }
      Promise.resolve().then(() => layout())
        .then(st => {
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify(st.get()));
        })
        .catch(() => { res.writeHead(500); res.end('error'); });
      return;
    }
    // The island before the last Done (GĐ5 Q12): read only, guarded as GET /api/layout is. { layout, savedAt } | null
    // (none, or a file that does not read as a layout); the store's own file, never a path from the request.
    if (route === '/api/layout/prev' && (req.method === 'GET' || req.method === 'HEAD')) {
      if (!joinRequestAllowed(req, port, allowedHosts, 'layout')) { res.writeHead(403); res.end('Forbidden'); return; }
      Promise.resolve().then(() => layout())
        .then(st => {
          const body = JSON.stringify(st.prev());
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(body);
        })
        .catch(() => { if (!res.headersSent) { res.writeHead(500); res.end('error'); } });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); res.end('Method Not Allowed'); return; }
    if (route === '/api/join' && joinFlow) { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(joinFlow.status())); }
    else if (route === '/events') {
      if (clients.size >= MAX_CLIENTS) { res.writeHead(429); res.end('Too many connections'); return; }
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      doScan(); res.write('data: ' + JSON.stringify(snap()) + '\n\n'); clients.add(res); req.on('close', () => clients.delete(res));
    } else if (route === '/snapshot') { doScan(); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(snap(), null, 2)); }
    else if (route === '/api/log') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ lines: logLines() })); }
    // What this machine's publisher is doing (lib/publisher.js state()): the local page's world chip and "Máy này" row.
    else if (route === '/api/publisher') {
      Promise.resolve().then(() => publisherState()).then(j => { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(j)); })
        .catch(() => { res.writeHead(500); res.end('error'); });
    }
    else if (route === '/' || route === '/index.html') {
      try { const html = fs.readFileSync(htmlFile, 'utf8'); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }); res.end(html); }
      catch { res.writeHead(404); res.end('claude-office.html not found — place it next to this script'); }
    }
    else if (route === '/assets') {
      try { const html = fs.readFileSync(assetsFile, 'utf8'); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }); res.end(html); }
      catch { res.writeHead(404); res.end('claude-assets.html not found — place it next to this script'); }
    }
    else if (route.startsWith('/web/')) {
      const a = webAssets.readAsset(route, webDir);
      if (a) { const r = webAssets.respond(a, req.headers); res.writeHead(r.status, r.headers); res.end(r.body || undefined); }
      else { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); }
    }
    else { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); }
  };
}

// Several Claude Code sessions each spawn this server; the losers wait quietly and take over when the port frees up.
function listenWithRetry(server, port, host, { retryMs = 10000, log = console.log } = {}) {
  return new Promise((resolve, reject) => {
    let warned = false;
    const attempt = () => server.listen(port, host);
    const onError = err => {
      if (err.code !== 'EADDRINUSE') { server.off('listening', onListening); server.off('error', onError); reject(err); return; }
      if (!warned) { warned = true; log(`Port ${port} is busy — another Claude Office is running; retrying every ${retryMs}ms`); }
      setTimeout(attempt, retryMs);
    };
    const onListening = () => { server.off('error', onError); resolve(); };
    server.on('error', onError); server.once('listening', onListening);
    attempt();
  });
}

// The command line: a subcommand (status/private, connect/join, disconnect/leave, uninstall, hooks …, doctor, open,
// wallpaper, statusline; a retired one says so) runs and resolves to its exit code; no subcommand starts the server and
// resolves to null. bin/terrarium.js and `node server.js` both come through here.
async function cli(argv) {
  const cfgLib = require('./lib/terrarium-config.js'), pub = require('./lib/publisher.js');
  // wallpaper [install|build]: build (and install) the macOS wallpaper app in wallpaper/ (lib/wallpaper.js).
  if (argv[0] === 'wallpaper') return require('./lib/wallpaper.js').run(argv.slice(1));
  if (argv[0] === 'statusline') return require('./lib/statusline.js').main(argv.slice(1), cfgLib.configDir());
  const code = await cfgLib.runCommand(argv, { setPrivate: pub.setPrivate, launchd: modeDeps().launchd });
  if (typeof code === 'number') return code;
  await serve(cfgLib, pub);
  return null;
}

// View-only loopback server (GĐ6c Task 5-6, spec A2.4): opens a second http.Server on 127.0.0.1:<viewPort>
// while mode === 'hub' with a valid hub URL, viewToken and viewPort, writes <dir>/view-url (0600) while listening,
// and closes it + removes <dir>/view-url when switching to local mode, on listen error, on stop, or when the view
// port / hub / viewToken changes.
const VIEW_URL_FILE = 'view-url';
let viewUrlSeq = 0;

function writeViewUrl(dir, viewPort) {
  if (!dir || !Number.isInteger(viewPort) || viewPort < 1 || viewPort > 65535) return;
  const base = path.resolve(dir);
  fs.mkdirSync(base, { recursive: true, mode: 0o700 });
  const dirSt = fs.lstatSync(base);
  if (!dirSt.isDirectory() || dirSt.isSymbolicLink()) return;
  const file = path.join(base, VIEW_URL_FILE);
  if (path.dirname(file) !== base) return;
  try {
    const st = fs.lstatSync(file);
    if (st.isSymbolicLink() || st.isDirectory()) return;
  } catch (e) {
    if (e.code !== 'ENOENT') return;
  }
  const tmp = path.join(base, `.${VIEW_URL_FILE}.${process.pid}.${++viewUrlSeq}.tmp`);
  try {
    fs.writeFileSync(tmp, `http://127.0.0.1:${viewPort}/?wallpaper=1\n`, { flag: 'wx', mode: 0o600 });
    fs.chmodSync(tmp, 0o600);
    fs.renameSync(tmp, file);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch {}
    throw e;
  }
}

function removeViewUrl(dir) {
  if (!dir) return;
  const base = path.resolve(dir);
  const file = path.join(base, VIEW_URL_FILE);
  if (path.dirname(file) !== base) return;
  try {
    const st = fs.lstatSync(file);
    if (st.isSymbolicLink() || st.isDirectory()) return;
    fs.unlinkSync(file);
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
}

function createViewPort({ dir, controlPort = PORT, log = () => {} } = {}) {
  const { readConfig, validHubUrl } = require('./lib/terrarium-config.js');
  const { modeOf } = require('./lib/mode.js');
  const { createViewRelay } = require('./lib/view-relay.js');
  let activeKey = null, activePort = null, listening = false, failedKey = null, lastErrLog = null, relay = null, srv = null, cachedCfg = null;

  function stop() {
    activeKey = null;
    activePort = null;
    listening = false;
    cachedCfg = null;
    if (relay) { try { relay.stop(); } catch {} relay = null; }
    if (srv) {
      const s = srv; srv = null;
      try { s.close(); s.closeAllConnections?.(); } catch {}
    }
    try { removeViewUrl(dir); } catch {}
  }

  function sync() {
    let cfg = null;
    try { cfg = readConfig(dir); } catch {}
    cachedCfg = cfg;
    const ok = cfg && modeOf(cfg) === 'hub' && validHubUrl(cfg.hub) &&
      typeof cfg.viewToken === 'string' && cfg.viewToken &&
      Number.isInteger(cfg.viewPort) && cfg.viewPort >= 1 && cfg.viewPort <= 65535 && cfg.viewPort !== controlPort;
    if (!ok) { failedKey = null; lastErrLog = null; stop(); return; }
    const key = `${cfg.viewPort}|${cfg.hub}|${cfg.viewToken}`;
    if (key === activeKey || key === failedKey) return;
    failedKey = null;
    // Hub or viewToken changed while viewPort stayed the same: swap the relay on the already-bound server
    // (zero port downtime, no concurrent listen(viewPort) against an unclosed server).
    if (srv && activePort === cfg.viewPort) {
      const oldRelay = relay;
      const nextRelay = createViewRelay({ config: () => cachedCfg, log });
      relay = nextRelay;
      activeKey = key;
      if (oldRelay) { try { oldRelay.stop(); } catch {} }
      if (listening) nextRelay.start();
      return;
    }
    stop();
    cachedCfg = cfg;
    const myRelay = createViewRelay({ config: () => cachedCfg, log });
    const mySrv = http.createServer((req, res) => {
      if (relay) relay.handler(req, res);
      else { res.writeHead(503); res.end(); }
    });
    relay = myRelay;
    srv = mySrv;
    activeKey = key;
    activePort = cfg.viewPort;
    listening = false;
    const viewPort = cfg.viewPort;
    mySrv.on('error', err => {
      const code = (err && err.code) || 'error';
      if (srv === mySrv) {
        // Latch only permanent listen errors (e.g. EACCES); EADDRINUSE is transient (daemon handoff) and retries next tick.
        if (code !== 'EADDRINUSE') failedKey = key;
        stop();
      } else {
        try { myRelay.stop(); } catch {}
      }
      const errKey = `${viewPort}|${code}`;
      if (errKey !== lastErrLog) {
        lastErrLog = errKey;
        log(`terrarium: view-only port could not listen on 127.0.0.1:${viewPort} (${code})`);
      }
    });
    mySrv.listen(viewPort, '127.0.0.1', () => {
      if (srv !== mySrv) { try { mySrv.close(); } catch {} return; }
      listening = true;
      lastErrLog = null;
      try { writeViewUrl(dir, viewPort); } catch (e) { log(`terrarium: could not write view-url (${(e && e.code) || 'error'})`); }
      if (relay) relay.start();
      log(`terrarium: view-only port listening on http://127.0.0.1:${viewPort}`);
    });
  }

  return { sync, stop: () => { lastErrLog = null; stop(); } };
}

// A server still waiting for the port (another one holds it: listenWithRetry) stays idle (NFR-P5): the 1 s scan, the
// layout and the mode watch start only once this process holds the port.
async function serve(cfgLib, pub) {
  let publisher = null;
  const publisherState = () => (publisher ? publisher.state() : { state: 'off' });
  const joinFlow = makeJoinFlow({
    join: makeWebConnect(webModeDeps), readCfg: () => cfgLib.readConfig(cfgLib.configDir()), openBrowser: pub.makeOpenBrowser(),
    leave: log => cfgLib.runCommand(['leave'], { ...webModeDeps(), log }),
    hub: process.env.TERRARIUM_HUB || DEFAULT_HUB,
  });
  // hub mode: the local layout is neither read nor written; local mode starts reading it as soon as the port is held
  // (a page asking for it meanwhile awaits the same load: layoutStore is one shared promise; a broken file is set aside
  // then: lib/layout-store.js), and again when the machine comes back to local mode.
  const mode = createModeWatch({ dir: cfgLib.configDir() });
  const loadLayout = () => layoutStore().catch(e => console.log('layout: ' + e.message));
  const buf = require('./lib/logbuf.js').createLogBuffer();   // one ring buffer for the whole process, served at /api/log
  // SEC-12: the install secret (made here on first start) and the web sessions; every request needs one of them
  const auth = require('./lib/local-auth.js').createLocalAuth({ dir: cfgLib.configDir() });
  listenWithRetry(http.createServer(createHandler({ publisherState, joinFlow, logLines: buf.lines, auth, mode })), PORT, '127.0.0.1')
    .then(() => {
      const viewPort = createViewPort({ dir: cfgLib.configDir(), controlPort: PORT, log: buf.log });
      const shutdown = () => {
        try { viewPort.stop(); } catch {}
        process.exit(0);
      };
      process.once('SIGTERM', shutdown);
      process.once('SIGINT', shutdown);
      viewPort.sync();
      if (mode().mode === 'local') loadLayout();
      let lastMode = mode().mode;
      setInterval(() => {
        const now = mode().mode;
        if (now !== lastMode) { lastMode = now; console.log('mode: ' + now); if (now === 'local') loadLayout(); }
        viewPort.sync();
      }, 2000).unref();
      setInterval(() => { scan(); if (!clients.size) return; const data = 'data: ' + JSON.stringify(snapshot()) + '\n\n'; for (const r of clients) r.write(data); }, 1000);
      console.log(`Claude Office → http://localhost:${PORT}  (UI + SSE, watching ${ROOT}); open the page with: ${OPEN_HINT}`);
      // Only the process that holds the port publishes.
      publisher = pub.startPublisher({ getSnapshot: hubSnapshot, dir: cfgLib.configDir(), log: buf.log });
      hookLib.startHookListener({ dir: cfgLib.configDir(), table: hookTableRaw, translate: require('./lib/hooks/translate.js').translate, listen: require('./lib/hooks/ipc.js').listen, log: buf.log });
    });
}

module.exports = { cli, makeWebConnect, modeDeps, webModeDeps, hookTable: hookTableRaw, readAppended, hostAllowed, createHandler, listenWithRetry, snapshot, hubSnapshot, createModeWatch, createViewPort, scan, makeJoinFlow, joinRequestAllowed };
module.exports.readBody = readBody; // tests/server-layout-put.test.mjs
if (require.main === module) {
  cli(process.argv.slice(2)).then(code => { if (typeof code === 'number') process.exit(code); });
}
