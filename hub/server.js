'use strict';
// Hub entry point. `node hub/server.js` reads env, builds the hub and listens.
//
// createHub(config, deps) -> {server, db, live, streams, ctx, close()}. Every feature module exports `routes(ctx)`
// returning [{method, path (string | RegExp), handler(req, res, rc), ownLimit?, head?}]; ROUTE_MODULES (plus
// `deps.routeModules` from tests) are concatenated into one router. Handlers may be async; an HttpError's status is
// the reply's.
//   ctx = {config, db, deps: {fetch, now, log, random}, stats, limiters, helpers, jwks, names: {names, banned},
//          members, live, streams, tokens, touch, ensure(user), banUser(userId, reason, opts),
//          unbanUser(googleSub, opts) -> bool, googleCheck, closers,
//          notices (notices.js), notify(userId, kind, data) = notices.add, reaper (reaper.js),
//          layoutsReady (Promise of the layout store, layouts.js), layouts (that store, once loaded)}
// Wiring: live.onChange -> streams.onLive; members' hooks: onIslandGone -> live.removeIsland + reaper.grantSoon (a
// freed place goes to the oldest waiter in the same tick), onUserGone ->
// streams.endUser, onDevicesGone -> streams.endDevice + live.dropDevices + tokens.forgetDevice; a session that ends
// (logout, expiry, re-login) -> streams.endSession. ctx.ensure(user) is members.ensure plus live.addIsland for a new
// island; it returns null when the user is gone. ctx.touch = {user(id), island(id), device(id),
// session(tokenHash, expiresAt), sessionExpiry(tokenHash) -> expiresAt not yet written | undefined,
// peek(kind, id) -> the last-used time not yet written | undefined} keeps last-used
// times in RAM and writes them in one db.tx every TOUCH_FLUSH_MS, each row at most once per TOUCH_GAP_MS; close()
// writes what is left. reaper.runOnce runs every HOUR (deps.setInterval) and once REAPER_BOOT_MS after the start
// (deps.setTimeout); both are stopped in close().
// The same three hooks call ctx.backupSoon(): <dir of HUB_DB>/backup-now, at most once a minute (backup-trigger.js).
// ctx.removeAccount(userId, opts) is members.removeAccount plus, on a domain-restricted hub, a
// best-effort revoke of the user's Google refresh token (never blocks the removal).
// Viewer routes live here too: GET /api/v1/stream (?watch=<id>), POST /api/v1/watch {sid, island | null} (404
// no_stream for a sid it no longer knows, not_found for a missing or hidden island), and the
// pages GET /, GET /i/:id, GET /build (the owner's page), GET /assets, GET /web/*. Browser routes never take
// `Authorization`; machine routes (ingest.js, pairing.js) never read cookies.
// deps (tests): now, log, random, fetch, setInterval/clearInterval and setTimeout/clearTimeout (the hub's own timers),
// streamTimers {setInterval, clearInterval} (streams.js's), backupTimers {setTimeout, clearTimeout}
// (backup-trigger.js's), streamLimits, pingMs, limits {name: {rate, burst}}, ingestHubMax,
// touchMs, requestTimeout, headersTimeout, keepAliveTimeout, connectionsCheckingInterval, routeModules,
// layoutDeps ({migrate, clean, schema}), layoutCheck (doc -> Promise<Issue[]>).

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { loadConfig } = require('./config.js');
const { openData } = require('./data.js');
const { createRouter, clientIp, limitKey, limitKey48, withoutClientIp, readBody, send, sendJson, sendApiError, parseCookies, HttpError,
  SECURITY_HEADERS } = require('./http.js');
const { createLimiter } = require('./limits.js');
const { createLive } = require('./live.js');
const { createLayouts, loadLayoutDeps } = require('./layouts.js');
const { createStreams } = require('./streams.js');
const { createMembers, BAN_HIDE_REASON } = require('./members.js');
const { loadPool } = require('./names.js');
const { createNotices } = require('./notices.js');
const { createReaper } = require('./reaper.js');
const { createBackupTrigger, backupFlagPath } = require('./backup-trigger.js');
const { createJwks } = require('./jwt.js');
const { createGoogleCheck } = require('./google-check.js');
const { createTokenCache } = require('./ingest.js');
const { open } = require('./secret.js');
const { sha256hex } = require('./auth.js');
const { createOfficePage } = require('./csp.js');
const { errorPage, welcomePage, policyPage, PAGE_CSP } = require('./pages.js');
const { createFlash } = require('./flash.js');
const { langOf, t, LANGS, LANG_COOKIE } = require('./strings.js');
const webAssets = require('../lib/web-assets.js');

const HOUR = 3600 * 1000;
const REAPER_BOOT_MS = 60_000;
const TICK_MS = 5000;
const TOUCH_FLUSH_MS = 60_000;
const TOUCH_GAP_MS = 10 * 60_000;
const WATCH_BODY = 4096;
const ISLAND_ID_RE = /^[a-z2-7]{16}$/;
const NO_STORE = { 'Cache-Control': 'no-store' };
// Server pages with the language switch (pages.js layout's path), and the world page's routes (see withLang).
const LANG_PAGES = new Set(['/', '/me', '/me/delete', '/device', '/admin', '/privacy', '/terms']);
const OFFICE_PAGES = new Set(['/', '/build', '/assets']); // and /i/<id>
const LANG_COOKIE_S = 365 * 86400;
const ASSET_CACHE = 'private, no-cache'; // /web/* (unversioned URLs): revalidated on every load, never in a shared cache
const HTML_PAGE = { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': PAGE_CSP, ...NO_STORE };
const SSE_HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform',
  Connection: 'keep-alive', 'X-Accel-Buffering': 'no',
};
// The office pages link the hub's tab icon in the copy served here (csp.js withIcon); the files on disk link none.
// The hub's copy says "AI Terrarium" and a loading line in the page's language (csp.js withHubBrand, QA H-14).
const officePage = createOfficePage(path.join(__dirname, '..', 'claude-office.html'),
  { icon: '/favicon.ico', boot: (lang) => t(LANGS.includes(lang) ? lang : 'en', 'page.loading') });
// The tab icon of every page (QA H-19): the logo, read once.
let FAVICON = null;
try { FAVICON = fs.readFileSync(path.join(__dirname, '..', 'assets', 'logo.png')); } catch { /* no logo: 404 */ }
const assetsPage = createOfficePage(path.join(__dirname, '..', 'claude-assets.html'), { icon: '/favicon.ico' });

// Token buckets (spec C8; rate = tokens a second). Keys are chosen by the route that uses them.
const LIMITS = {
  // "key: IP" below is helpers.ipKey: the IPv4 address, or an IPv6 address's /64 (http.js limitKey).
  deviceStart: { rate: 30 / 3600, burst: 30 }, // key: IP
  // Review N4: GET /auth/login and POST /api/v1/device/start write a row on every call, signed out. Besides the IP
  // bucket each takes one per /48 (10x the IP's: a tunnel or VPS holds 65,536 /64s) and one for the whole hub, so a
  // flood from many networks costs only these two routes (429), never the event loop. A hub's burst is at least one
  // IP's, so a single client alone never meets it; 20 sign-ins and 5 pairings a second are far above normal use.
  deviceStart48: { rate: 300 / 3600, burst: 300 }, // key: IP's /48 (http.js limitKey48)
  deviceStartHub: { rate: 5, burst: 30 }, // key: one for all clients
  deviceToken: { rate: 1 / 5, burst: 1 }, // key: device_code hash
  // key: IP, before the body is read. A connector polls every 5 s (0.2/s): 2/s lets 10 machines pair at once from
  // one address and never answers them 429 (more slow down: the connector adds 5 s to its interval on a 429).
  deviceTokenIp: { rate: 2, burst: 20 },
  ingestIp: { rate: 50, burst: 100 }, // key: IP, taken before the token lookup (many machines share a NAT)
  ingestDevice: { rate: 4, burst: 8 }, // key: device id
  ingestAccount: { rate: 8, burst: 16 }, // key: island id (one island per account)
  login: { rate: 60 / 3600, burst: 60 }, // key: IP
  login48: { rate: 600 / 3600, burst: 600 }, // key: IP's /48 (see deviceStart48)
  loginHub: { rate: 20, burst: 60 }, // key: one for all clients
  watch: { rate: 2, burst: 4 }, // key: session token hash
  nameCheck: { rate: 2, burst: 4 }, // key: user id (spec C8: 2 a second)
  layoutIp: { rate: 5, burst: 20 }, // key: IP; PUT /api/v1/me/layout and /draft, before the body is read (C8)
  general: { rate: 2, burst: 120 }, // key: user or IP; every route without ownLimit (120 a minute)
};

// Last-used times in RAM, written in batches (spec B3).
function createTouch(db, now, gapMs = TOUCH_GAP_MS) {
  const kinds = ['user', 'island', 'device', 'session'];
  const pending = Object.fromEntries(kinds.map((k) => [k, new Map()])); // id -> at | {at, expiresAt}
  const written = Object.fromEntries(kinds.map((k) => [k, new Map()])); // id -> when this process last wrote it
  // Due rows of one kind; nothing is marked until the transaction commits, so a failed flush loses no row.
  function take(kind, all, t) {
    for (const [id, at] of written[kind]) if (t - at >= gapMs) written[kind].delete(id);
    const out = [];
    for (const [id, v] of pending[kind]) {
      const last = written[kind].get(id);
      if (!all && last !== undefined && t - last < gapMs) continue;
      out.push([id, v]);
    }
    return out;
  }
  function flush(all = false) {
    const t = now();
    const batch = kinds.map((k) => take(k, all, t));
    const [u, i, d, s] = batch;
    if (!u.length && !i.length && !d.length && !s.length) return;
    db.tx(() => {
      if (u.length) db.touchUsers(u.map(([id, at]) => ({ id, at })));
      if (i.length) db.touchIslands(i.map(([id, at]) => ({ id, at })));
      if (d.length) db.touchDevices(d.map(([id, at]) => ({ id, at })));
      if (s.length) {
        db.touchSessions(s.map(([tokenHash, v]) => ({ tokenHash, lastSeenAt: v.at, expiresAt: v.expiresAt })));
      }
    });
    kinds.forEach((k, n) => {
      for (const [id, v] of batch[n]) {
        if (pending[k].get(id) === v) pending[k].delete(id); // a newer touch meanwhile stays for the next flush
        written[k].set(id, t);
      }
    });
  }
  return {
    user: (id) => pending.user.set(id, now()),
    island: (id) => pending.island.set(id, now()),
    device: (id) => pending.device.set(id, now()),
    session: (tokenHash, expiresAt) => pending.session.set(tokenHash, { at: now(), expiresAt }),
    sessionExpiry: (tokenHash) => pending.session.get(tokenHash)?.expiresAt,
    // The last-used time still waiting for its batch (newer than the stored one), or undefined: pages read
    // MAX(stored, peek) so "last sent" is right between flushes without a write per packet.
    peek(kind, id) {
      const v = pending[kind] && pending[kind].get(id);
      return v === undefined ? undefined : typeof v === 'object' ? v.at : v;
    },
    flush,
  };
}

// The viewer stream, the watch switch and the pages.
function viewerRoutes(ctx) {
  const { deps, limiters, helpers, streams, live } = ctx;
  const stats = (ctx.stats.streamRefused = { hub_cap: 0, user_cap: 0, ip_cap: 0, device_cap: 0 });
  const unauth = (res) => sendApiError(res, 401, 'unauthenticated', 'not signed in');
  // A browser route: a bearer token is refused outright, cookie or not.
  const browserSession = (req) => (req.headers.authorization ? null : helpers.requireSession(req));
  const sendPage = (res, page, req) => {
    let p;
    try { p = page.get(langOf(req)); } catch { throw new HttpError(500, 'page missing'); }
    send(res, 200, p.body, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': p.csp, ...NO_STORE });
  };
  const list = [];

  list.push({
    method: 'GET', path: '/api/v1/stream', head: false,
    handler(req, res, rc) {
      const s = browserSession(req);
      if (!s) return unauth(res);
      const has = ctx.ensure(s.user);
      if (!has) return unauth(res);
      const w = rc.query.get('watch');
      const watch = w && ISLAND_ID_RE.test(w) ? w : null;
      const who = {
        userId: s.user.id, tokenHash: s.session.token_hash, ip: helpers.clientIp(req),
        islandId: has.island ? has.island.id : null, role: helpers.isOwner(s.user) ? 'owner' : 'member',
        waitlist: has.waitlist || null,
      };
      // Headers are queued, not sent: a refusal below takes them back before answering 429.
      for (const [k, v] of Object.entries({ ...SECURITY_HEADERS, ...SSE_HEADERS })) res.setHeader(k, v);
      const r = streams.open(res, who, watch);
      if (!r.ok) {
        stats[r.reason] = (stats[r.reason] || 0) + 1;
        for (const k of Object.keys(SSE_HEADERS)) res.removeHeader(k);
        return sendApiError(res, 429, 'stream_cap', 'too many open tabs', { 'Retry-After': '30' });
      }
      req.setTimeout(0); // a stream lives for hours: no socket idle timeout
    },
  });

  list.push({
    method: 'POST', path: '/api/v1/watch', ownLimit: true,
    async handler(req, res) {
      const s = browserSession(req);
      if (!s) return unauth(res);
      if (!limiters.watch.take(s.session.token_hash, deps.now())) {
        return sendApiError(res, 429, 'rate_limited', 'too many switches', { 'Retry-After': '1' });
      }
      const raw = await readBody(req, WATCH_BODY);
      if (!helpers.requireCsrf(req, s.session)) return sendApiError(res, 403, 'forbidden', 'forbidden');
      let body;
      try { body = JSON.parse(raw.toString('utf8')); } catch { body = null; }
      const sid = body && typeof body.sid === 'string' && body.sid.length <= 64 ? body.sid : null;
      const island = body ? body.island : undefined;
      if (!sid || (island !== null && (typeof island !== 'string' || !ISLAND_ID_RE.test(island)))) {
        return sendApiError(res, 400, 'invalid', 'need {sid, island: <id> | null}');
      }
      // A hidden island answers as one that does not exist (spec C4), except to its owner, who still opens it.
      if (island !== null && live.row(island) === null &&
          !(live.has(island) && ctx.db.getIslandByUser(s.user.id)?.id === island)) {
        return sendApiError(res, 404, 'not_found', 'no such island');
      }
      const r = streams.watch(sid, s.session.token_hash, island);
      if (r === 'ok') return send(res, 204, '', NO_STORE);
      if (r === 'not_yours') return sendApiError(res, 403, 'forbidden', 'not your stream');
      // A sid the hub no longer knows (the stream was cut) is not a missing island: the page reopens its stream.
      if (r === 'no_stream') return sendApiError(res, 404, 'no_stream', 'no such stream');
      return sendApiError(res, 404, 'not_found', 'no such island');
    },
  });

  list.push({
    method: 'GET', path: '/',
    handler(req, res) {
      if (!helpers.requireSession(req)) {
        // Signed out: the welcome page, with the notice a sign-out or an account deletion left (flash.js).
        const flash = helpers.flash.take(req);
        return send(res, 200, welcomePage(langOf(req), { flash, now: deps.now() }),
          flash ? { ...HTML_PAGE, 'Set-Cookie': helpers.flash.clear } : HTML_PAGE);
      }
      sendPage(res, officePage, req);
    },
  });

  // One island, same page. Signed out: remember where to come back to, then sign in.
  list.push({
    method: 'GET', path: /^\/i\/([a-z2-7]{16})$/,
    handler(req, res, rc) {
      if (!helpers.requireSession(req)) {
        return send(res, 302, '', { Location: '/auth/login', ...NO_STORE, 'Set-Cookie': helpers.nextCookie(rc.path) });
      }
      sendPage(res, officePage, req);
    },
  });

  // The owner's page (GĐ6b own mode): the same page, its layout and people from the hub. Signed out: sign in and come
  // back; no island of one's own (waitlisted): the world's page.
  list.push({
    method: 'GET', path: '/build',
    handler(req, res, rc) {
      const s = helpers.requireSession(req);
      if (!s) {
        return send(res, 302, '', { Location: '/auth/login', ...NO_STORE, 'Set-Cookie': helpers.nextCookie(rc.path) });
      }
      const has = ctx.ensure(s.user);
      if (!has || !has.island) return send(res, 302, '', { Location: '/', ...NO_STORE });
      sendPage(res, officePage, req);
    },
  });

  // The assets wiki: same gate and CSP as the office page, a different shell.
  list.push({
    method: 'GET', path: '/assets',
    handler(req, res) {
      if (!helpers.requireSession(req)) return send(res, 200, welcomePage(langOf(req)), HTML_PAGE);
      sendPage(res, assetsPage, req);
    },
  });

  // The page's scripts and stylesheet (public, the same for everyone). Not under the general limiter: one page load
  // fetches about 30 of them. Their URLs carry no version, so every load revalidates them (ETag -> 304): `private`
  // keeps them out of shared caches, where Cloudflare turned a bare `no-cache` into its 4-hour browser TTL and a deploy
  // reached browsers hours late, as a mix of old and new modules (QA H-16).
  list.push({
    method: 'GET', path: webAssets.ASSET_RE, ownLimit: true,
    handler(req, res, rc) {
      const a = webAssets.readAsset(rc.path);
      if (!a) throw new HttpError(404, 'not found');
      const r = webAssets.respond(a, req.headers);
      send(res, r.status, r.body, { ...r.headers, 'Cache-Control': ASSET_CACHE });
    },
  });

  // The privacy policy and the terms (FR-L2, launch plan Task 1): open to everyone, signed in or not, with this hub's
  // own numbers. no-cache (not no-store): a browser may keep them but asks again; the language follows the request.
  const policyFacts = () => ({
    sessionDays: ctx.config.sessionDays, deviceDays: ctx.config.deviceIdleDays, idleDays: ctx.config.islandIdleDays,
    restricted: !!ctx.config.workspaceCheck, contactEmail: ctx.config.contactEmail || null,
  });
  for (const kind of ['privacy', 'terms']) {
    list.push({
      method: 'GET', path: '/' + kind,
      handler(req, res) {
        send(res, 200, policyPage(langOf(req), kind, policyFacts()), {
          ...HTML_PAGE, 'Cache-Control': 'no-cache', Vary: 'Accept-Language, Cookie',
        });
      },
    });
  }

  // The logo as the tab icon (QA H-19, P-16): public, unversioned, so cached for a day, not for ever.
  list.push({
    method: 'GET', path: '/favicon.ico', ownLimit: true,
    handler(req, res) {
      if (!FAVICON) throw new HttpError(404, 'not found');
      send(res, 200, FAVICON, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
    },
  });

  return list;
}

const ROUTE_MODULES = [
  require('./auth.js').routes, require('./pairing.js').routes, require('./ingest.js').routes, viewerRoutes,
  require('./layouts.js').routes, require('./me.js').routes, require('./health.js').routes,
  require('./reports.js').routes, require('./admin.js').routes, require('./view.js').routes,
];

function createHub(config, deps = {}) {
  const d = {
    fetch: deps.fetch || globalThis.fetch,
    now: deps.now || Date.now,
    log: deps.log || ((line) => console.log(line)),
    random: deps.random || Math.random,
    versionFile: deps.versionFile, // health.js: the deploy kit's VERSION file (tests point it elsewhere)
  };
  const db = openData(config.dbPath);
  const byClass = { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0, 429: 0 }; // 429 is its own class, never also 4xx
  const ctx = { config, db, deps: d, stats: { http: byClass }, closers: [], helpers: null };
  try {
    const pool = loadPool(__dirname); // the word lists the PO approved on 2026-12-03
    db.seedPool(pool.names);
    ctx.names = pool;
  } catch (e) {
    db.close();
    throw e;
  }

  const limiters = {};
  for (const [name, o] of Object.entries(LIMITS)) limiters[name] = createLimiter({ ...o, ...((deps.limits || {})[name] || {}) });
  ctx.limiters = limiters;
  ctx.ingestHubMax = deps.ingestHubMax;
  ctx.jwks = createJwks({ fetch: d.fetch, now: d.now });
  // clientIp: the full address (audit, the device confirmation page); ipKey: the per-IP limit key (an IPv6 /64).
  ctx.helpers = { readBody, send, sendJson, parseCookies, clientIp: (req) => clientIp(req, config.trustProxy),
    ipKey: (req) => limitKey(clientIp(req, config.trustProxy)), HttpError,
    flash: createFlash({ secure: config.secure }), // one-shot page notices (flash.js)
    // takeOpen(kind, req, now) -> bool: kind 'login' | 'deviceStart' takes a token from the IP's, the /48's and the
    // hub's bucket (LIMITS kind, kind48, kindHub) only when all three have one, so a refusal costs no bucket anything.
    takeOpen(kind, req, now) {
      const ip = clientIp(req, config.trustProxy);
      const buckets = [[limiters[kind], limitKey(ip)], [limiters[kind + '48'], limitKey48(ip)],
        [limiters[kind + 'Hub'], '*']];
      if (!buckets.every(([l, k]) => l.peek(k, now))) return false;
      for (const [l, k] of buckets) l.take(k, now);
      return true;
    } };

  const live = createLive({ now: d.now, onChange: (e) => { if (ctx.streams) ctx.streams.onLive(e); } });
  live.load(db.listIslands().map((i) => ({
    id: i.id, name: i.name, hidden: i.hidden_at != null, private: i.private_at != null, rev: i.rev, color: i.color,
  })));
  const unref = (t) => { if (t && typeof t.unref === 'function') t.unref(); return t; };
  const st = deps.streamTimers || {};
  const streams = createStreams({
    live, now: d.now, random: d.random, pingMs: deps.pingMs,
    limits: { total: config.streamsTotal, ...(deps.streamLimits || {}) },
    // Every ping re-checks each stream's session: one prepared lookup. A ban or account removal deletes sessions.
    check: (who) => {
      if (who.own != null) return ctx.viewAlive(who); // a view-only stream: its device, not a session (view.js)
      const s = db.getSession(who.tokenHash);
      return !!s && s.user_id === who.userId && ctx.helpers.sessionExpiry(s) > d.now();
    },
    setInterval: (fn, ms) => unref((st.setInterval || setInterval)(fn, ms)),
    clearInterval: st.clearInterval || clearInterval,
  });
  ctx.live = live;
  ctx.streams = streams;
  ctx.touch = createTouch(db, d.now);
  // Every removal, revoke and ban (the three hooks below) also asks for an early backup (backup-trigger.js, at most
  // once a minute).
  const bt = deps.backupTimers || {};
  const backupSoon = createBackupTrigger({
    file: backupFlagPath(config.dbPath), now: d.now, log: d.log,
    setTimeout: bt.setTimeout || setTimeout, clearTimeout: bt.clearTimeout || clearTimeout,
  });
  ctx.closers.push(() => backupSoon.stop());
  ctx.backupSoon = () => backupSoon.kick();
  // An island that goes frees a place: the reaper's grant step runs in this tick (coalesced), not an hour later.
  ctx.onIslandGone = (id) => {
    live.removeIsland(id);
    if (ctx.reaper) ctx.reaper.grantSoon();
    ctx.backupSoon();
  };
  ctx.onUserGone = (userId) => {
    streams.endUser(userId);
    ctx.backupSoon();
  };
  ctx.onDevicesGone = (ids) => {
    ids.forEach((id) => streams.endDevice(id));
    live.dropDevices(ids);
    ids.forEach((id) => ctx.tokens.forgetDevice(id));
    ctx.backupSoon();
  };
  // The layout store (layouts.js): its web/ modules are ES modules, loaded once with import(); the layout routes
  // await ctx.layoutsReady. deps.layoutDeps / deps.layoutCheck (tests) replace the modules / the checker.
  ctx.layoutsReady = Promise.resolve(deps.layoutDeps || loadLayoutDeps())
    .then((ld) => (ctx.layouts = createLayouts(ctx, { ...ld, check: deps.layoutCheck })));
  ctx.layoutsReady.catch(() => d.log('layouts failed to load'));
  ctx.members = createMembers(ctx);
  // Owner notices (device_added, …): stored, then pushed on the user's open streams.
  ctx.notices = createNotices(ctx);
  ctx.notify = (userId, kind, data) => ctx.notices.add(userId, kind, data);
  ctx.tokens = createTokenCache({ db, members: ctx.members, now: d.now, workspaceCheck: config.workspaceCheck });

  // members.ensure plus live state for a new island. null: the user went away under this request.
  ctx.ensure = (user) => {
    let r;
    try { r = ctx.members.ensure(user, { now: d.now() }); } catch (e) {
      if (!db.getUserById(user.id)) return null; // a foreign-key failure: the account was just removed
      throw e;
    }
    if (r.island && !live.has(r.island.id)) {
      const i = r.island;
      live.addIsland({
        id: i.id, name: i.name, rev: 0, hidden: i.hidden_at != null, private: i.private_at != null, color: i.color,
      });
    }
    return r;
  };
  // A ban (members.ban) plus what it leaves to the caller: hide the island in live state, drop the Google token.
  ctx.banUser = (userId, reason, opts = {}) => {
    const island = db.getIslandByUser(userId);
    const user = db.getUserById(userId);
    if (!ctx.members.ban(userId, reason, opts)) return false;
    if (island) live.setHidden(island.id, true);
    if (user && user.refresh_enc) {
      let token = null;
      try { token = open(config.secretKey, user.refresh_enc, 'user:' + userId); } catch { /* unreadable */ }
      if (token && ctx.helpers.revokeGoogleToken) void ctx.helpers.revokeGoogleToken(token);
    }
    db.setRefresh(userId, null);
    return true;
  };

  // Lifts a ban (members.unban) and shows the island again when the ban had hidden it (reason 'banned'); an island an
  // admin hid for its own reason stays hidden. Used by the admin route and by a Google sign-in after 'google_revoked'.
  ctx.unbanUser = (googleSub, opts = {}) => {
    // The mark and the island's 'banned' hide go together, in one transaction; live follows after the commit.
    const shown = db.tx(() => {
      if (!ctx.members.unban(ctx.members.subHash(googleSub), opts)) return false;
      const u = db.getUserBySub(googleSub);
      const isl = u && db.getIslandByUser(u.id);
      if (isl && isl.hidden_reason === BAN_HIDE_REASON) db.setHidden(isl.id, null);
      return { id: isl && isl.hidden_reason === BAN_HIDE_REASON ? isl.id : null };
    });
    if (!shown) return false;
    if (shown.id) live.setHidden(shown.id, false);
    return true;
  };

  // Leaving (or any account removal): a domain-restricted hub hands the Google refresh token back, best effort.
  ctx.removeAccount = (userId, opts) => {
    const user = db.getUserById(userId);
    if (!ctx.members.removeAccount(userId, opts)) return false;
    if (config.workspaceCheck && user && user.refresh_enc) {
      let token = null;
      try { token = open(config.secretKey, user.refresh_enc, 'user:' + userId); } catch { /* unreadable */ }
      if (token && ctx.helpers.revokeGoogleToken) void ctx.helpers.revokeGoogleToken(token);
    }
    return true;
  };

  ctx.googleCheck = createGoogleCheck(ctx);
  ctx.reaper = createReaper(ctx);

  // Routes with their own limiter (ownLimit) are exempt; every other route shares the general bucket, keyed by
  // the signed-in user (`u:<id>`, from a valid session cookie), the island of a Bearer trd_ device token, or else by
  // IP (its limit key: an IPv6 client by its /64). Any other bearer goes by IP without a lookup.
  function generalKey(req) {
    const m = /^Bearer (trd_\S{1,196})$/.exec(String(req.headers.authorization || ''));
    if (m) {
      const e = ctx.tokens.device(sha256hex(m[1]));
      if (e) return 'i:' + e.row.island_id;
    } else if (req.headers.cookie && !req.headers.authorization) {
      const s = ctx.helpers.requireSession(req);
      if (s) return 'u:' + s.user.id;
    }
    return ctx.helpers.ipKey(req);
  }
  const limitGeneral = (r) => (r.ownLimit ? r : {
    ...r,
    handler(req, res, rc) {
      if (!limiters.general.take(generalKey(req), d.now())) {
        if (rc.path.startsWith('/api/')) {
          return sendApiError(res, 429, 'rate_limited', 'too many requests', { 'Retry-After': '30', ...NO_STORE });
        }
        return send(res, 429, 'too many requests', { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '30' });
      }
      return r.handler(req, res, rc);
    },
  });
  // The language switch (QA H-09, P-07). On a server page, ?lang=<one of LANGS> answers 302 to the page's bare path
  // (nothing else from the URL goes back out) with the tr_lang cookie, which strings.langOf reads before
  // Accept-Language. The world page (/ signed in, /i/<id>, /build, /assets) reads ?lang itself: it opens as asked
  // and the cookie remembers the choice for the server pages. Any other ?lang is ignored.
  const langCookie = (l) => `${LANG_COOKIE}=${l}; Path=/; Max-Age=${LANG_COOKIE_S}; SameSite=Lax${config.secure ? '; Secure' : ''}`;
  const withLang = (r) => {
    if (r.method !== 'GET') return r;
    const page = typeof r.path === 'string' && LANG_PAGES.has(r.path);
    const office = typeof r.path === 'string' ? OFFICE_PAGES.has(r.path) : r.path.test('/i/' + 'a'.repeat(16));
    if (!page && !office) return r;
    return {
      ...r,
      handler(req, res, rc) {
        const l = rc.query.get('lang');
        if (l === null || !LANGS.includes(l)) return r.handler(req, res, rc);
        if (page && !(rc.path === '/' && ctx.helpers.requireSession(req))) {
          return send(res, 302, '', { Location: rc.path, ...NO_STORE, 'Set-Cookie': langCookie(l) });
        }
        res.setHeader('Set-Cookie', langCookie(l));
        return r.handler(req, res, rc);
      },
    };
  };
  const routes = [...ROUTE_MODULES, ...(deps.routeModules || [])].flatMap((m) => m(ctx)).map(withLang)
    .map(limitGeneral);
  // auth.js installs requireSession while the routes are built; memoise it per request so the limiter key and
  // the handler share one lookup.
  const lookup = ctx.helpers.requireSession;
  const seen = new WeakMap();
  ctx.helpers.requireSession = (req) => {
    if (!seen.has(req)) seen.set(req, lookup(req));
    return seen.get(req);
  };
  ctx.helpers.onSessionEnd(({ tokenHash }) => streams.endSession(tokenHash));

  const htmlError = (status, message, req) => ({
    body: errorPage(langOf(req), status, message),
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': PAGE_CSP, 'Cache-Control': 'no-store' },
  });
  // Review L7: every request line carries a short tag of the client, HMAC-SHA256 of its limit key (an IPv6 /64) under
  // a salt made at each start and kept in RAM only: lines of one run can be told apart and tied together (a flood, a
  // scan), the address cannot be read back from them, and a restart makes new tags.
  const logSalt = crypto.randomBytes(32);
  const client = (req) => crypto.createHmac('sha256', logSalt).update(limitKey(clientIp(req, config.trustProxy)))
    .digest('hex').slice(0, 12);
  const router = createRouter(routes, {
    log: d.log, now: d.now, hsts: config.secure, htmlError, client, onStatus: (s) => {
      const c = s === 429 ? '429' : `${Math.floor(s / 100)}xx`;
      if (c in byClass) byClass[c]++;
    },
  });
  // Behind Cloudflare, a request without a valid CF-Connecting-IP is counted (review L3, /metrics
  // terrarium_requests_without_client_ip_total), never refused: it came around Cloudflare, or Caddy lost the header.
  ctx.stats.withoutClientIp = 0;
  const handle = config.trustProxy !== 'cloudflare' ? router : (req, res) => {
    if (withoutClientIp(req)) ctx.stats.withoutClientIp++;
    return router(req, res);
  };
  const server = http.createServer(
    deps.connectionsCheckingInterval ? { connectionsCheckingInterval: deps.connectionsCheckingInterval } : {}, handle);
  server.keepAliveTimeout = deps.keepAliveTimeout ?? 120_000;
  server.headersTimeout = deps.headersTimeout ?? 20_000;
  server.requestTimeout = deps.requestTimeout ?? 30_000;

  const setTimer = deps.setInterval || setInterval; // injectable so tests can check unref/clear
  const clearTimer = deps.clearInterval || clearInterval;
  const timers = [];
  const every = (fn, ms, what) => {
    const t = setTimer(() => { try { fn(); } catch { d.log(what + ' failed'); } }, ms);
    t.unref();
    timers.push(t);
  };
  every(() => live.tick(), TICK_MS, 'live tick');
  every(() => ctx.touch.flush(), deps.touchMs || TOUCH_FLUSH_MS, 'touch flush');
  // The one hourly cleanup path: the reaper writes pending touches first, then removes, warns, grants, expires and
  // purges (sessions included).
  every(() => ctx.reaper.runOnce(d.now()), HOUR, 'reaper');
  // ...and once REAPER_BOOT_MS after a start, so a hub that was down for a while does not wait an hour to catch up.
  const later = deps.setTimeout || setTimeout;
  const bootRun = later(() => { try { ctx.reaper.runOnce(d.now()); } catch { d.log('reaper failed'); } }, REAPER_BOOT_MS);
  if (bootRun && typeof bootRun.unref === 'function') bootRun.unref();
  // B12: hourly Google check, only where the hub is limited to a Workspace domain. Failures are logged without detail.
  if (config.workspaceCheck) {
    every(() => { ctx.googleCheck.runOnce().catch(() => d.log('google check failed')); }, HOUR, 'google check');
  }

  let closed = false;
  async function close() {
    if (closed) return;
    closed = true;
    timers.forEach((t) => clearTimer(t));
    (deps.clearTimeout || clearTimeout)(bootRun);
    ctx.googleCheck.stop();
    ctx.reaper.stop();
    try { streams.closeAll(); } catch { /* ignore */ }
    for (const fn of ctx.closers) { try { fn(); } catch { /* ignore */ } }
    await new Promise((resolve) => {
      if (!server.listening) return resolve();
      server.close(() => resolve());
      server.closeAllConnections();
    });
    // refuses the checks still waiting and closes the shared checker (its worker) before the database
    await ctx.layoutsReady.then((l) => l.close(), () => {});
    try { ctx.touch.flush(true); } catch { d.log('touch flush failed'); }
    db.close();
  }
  return { server, db, live, streams, ctx, close };
}

function main() {
  let config;
  try { config = loadConfig(process.env); } catch (e) { console.error(e.message); process.exit(1); }
  process.on('unhandledRejection', (e) => console.error('unhandled rejection ' + ((e && e.name) || 'Error')));
  // Review I2: a throw outside every handler leaves the process in an unknown state. Log the error's name only (its
  // message and stack may carry data) and exit non-zero at once: the container's supervisor starts the hub again.
  process.on('uncaughtException', (e) => {
    const name = String((e && e.name) || '');
    try { console.error('hub: uncaught exception ' + (/^[A-Za-z_$][\w$.]{0,63}$/.test(name) ? name : 'Error')); } catch { /* ignore */ }
    process.exit(1);
  });
  let hub;
  try { hub = createHub(config); } catch (e) { console.error(e.message); process.exit(1); }
  hub.server.on('error', (e) => { console.error('hub failed to listen: ' + e.code); process.exit(1); });
  // a hub that cannot load its layout store (web/ modules missing or broken) would answer every layout route with a
  // hang or a 500: it stops instead, non-zero, so its supervisor sees it (and restarts it, or someone looks)
  hub.ctx.layoutsReady.catch(() => {
    console.error('hub: the layout store failed to load');
    hub.close().catch(() => {}).finally(() => process.exit(1));
  });
  hub.server.listen(config.port, config.host, () => console.log(`hub listening on ${config.host}:${hub.server.address().port} (${config.origin})`));
  const stop = () => hub.close().then(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

if (require.main === module) main();

module.exports = { createHub };
