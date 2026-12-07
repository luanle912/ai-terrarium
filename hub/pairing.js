'use strict';
// Device pairing and the device token's own calls (spec C5, A5 "Nối máy").
//   Machine routes (JSON; never read cookies, SEC-11):
//     POST /api/v1/device/start {name?, os, connector} -> {device_code, user_code, verification_uri, interval,
//          expires_in}. verification_uri is always config.origin + '/device' (no code in it). ownLimit (helpers.takeOpen:
//          per IP, per /48 and hub-wide).
//     POST /api/v1/device/token {device_code} -> 428 authorization_pending | 403 access_denied | 410 expired_token |
//          429 slow_down (this code polled too fast) | 429 rate_limited (the IP's bucket, before the body) |
//          200 {token, viewToken, deviceId, islandId, islandName, accountSecret} (once only).
//          A code approved while the island had room is still refused (403) if it is full by then.
//     Bearer trd_… only (the view token trv_ and cookies get 401):
//     POST /api/v1/device/private {on: boolean} -> 204   the whole island private (db + live); audit 'island_private'
//     POST /api/v1/device/revoke                 -> 204   through members.revokeDevice (audit + hooks)
//     GET  /api/v1/device/me -> {deviceId, islandId, islandName, minConnector?}   changes nothing (no touch, no audit)
//   Browser routes (session; never take Authorization: Bearer -> 401):
//     GET  /device                     the code form; never reads the query string (no prefilled code). Signed out:
//          302 /auth/login with tr_next=/device, so sign-in comes back here
//     POST /device/lookup, /device/approve, /device/deny   form + Origin + CSRF; approve/deny audit
//          'device_approved' / 'device_denied' and approve calls ctx.notify(userId, 'device_added', {name}).
//          Post-redirect-get: lookup shows the approval step in place (it changes nothing); every other result is a
//          302 with a one-shot notice (flash.js): approve/deny -> /me, a wrong code, the lock, the waitlist or the
//          machine limit -> /device, which shows it once.
// Rules: a user without an island (waitlisted) cannot look up or approve; an island with MAX_DEVICES unrevoked
// devices gets the limit page (via GET /device, link to /me); MAX_WRONG wrong codes within WRONG_WINDOW_MS block code entry for
// that account (user id, RAM) for LOCK_MS. Token creation audits 'device_paired'.
// Device names: a name sent at pairing is ignored (review M-8: the connector sends none); approving names the device
// defaultDeviceName(os, n) = "<Mac|Windows|Linux|Other> <n>", n = the island's unrevoked devices + the approvals still
// waiting for their machine + 1, stored with the code (device_codes.name), so the token's device keeps it. Those waiting
// approvals also count against MAX_DEVICES (review M-1). An os outside macos|windows|linux is
// stored as 'other'. Tokens: 'trd_' / 'trv_' + base64url(32 bytes); only SHA-256 hashes are stored. Nothing secret
// (tokens, device codes, user codes) is logged. CF-IPCountry is read only behind Cloudflare (trustProxy
// 'cloudflare') and kept in RAM with the pending code.
// Exports: routes, newUserCode, normalizeUserCode, defaultDeviceName, MAX_DEVICES.

const crypto = require('node:crypto');
const { HttpError, send, sendJson, sendApiError } = require('./http.js');
const { sha256hex } = require('./auth.js');
const { open } = require('./secret.js');
const { devicePage, PAGE_CSP } = require('./pages.js');
const { langOf } = require('./strings.js');

const ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';
const CODE_TTL_MS = 600 * 1000;
const INTERVAL_S = 5;
const BODY_LIMIT = 16 * 1024; // spec C1
const MAX_DEVICES = 5;
const MAX_WRONG = 5;
const WRONG_WINDOW_MS = 3600 * 1000;
const LOCK_MS = 3600 * 1000;
const OS_LABEL = { macos: 'Mac', windows: 'Windows', linux: 'Linux', other: 'Other' };
const FORM_ERRORS = ['wrongCode', 'locked', 'waitlist']; // the errors GET /device shows from a form's flash
const VERSION_RE = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/;
const CODE_RE = /^[A-Z]{4}-[A-Z]{4}$/;
const BEARER_RE = /^Bearer (\S{1,200})$/;
const COUNTRY_RE = /^[A-Z][A-Z0-9]$/;
const NO_STORE = { 'Cache-Control': 'no-store' };
const HTML = { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': PAGE_CSP, ...NO_STORE };

function newUserCode(rand = (n) => crypto.randomInt(n)) {
  let s = '';
  for (let i = 0; i < 8; i++) s += ALPHABET[rand(ALPHABET.length)];
  return s.slice(0, 4) + '-' + s.slice(4);
}

// Case-insensitive, ignores spaces and dashes. Eight characters come back as XXXX-XXXX.
function normalizeUserCode(s) {
  const t = String(s || '').toUpperCase().replace(/[\s-]/g, '');
  return t.length === 8 ? t.slice(0, 4) + '-' + t.slice(4) : t;
}


const defaultDeviceName = (os, n) => `${OS_LABEL[os] || OS_LABEL.other} ${n}`;

function routes(ctx) {
  const { config, db, deps, limiters, helpers } = ctx;
  const wrong = new Map(); // user id -> {fails: [ms...], lockedUntil}
  const countries = new Map(); // code_hash -> {country, expiresAt}   (RAM only, as long as the code lives)

  async function jsonBody(req) {
    const raw = await helpers.readBody(req, BODY_LIMIT);
    try {
      const o = JSON.parse(raw.toString('utf8') || '{}');
      if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('shape');
      return o;
    } catch { throw new HttpError(400, 'bad json'); }
  }

  const locked = (key, now) => (wrong.get(key)?.lockedUntil ?? 0) > now;
  function recordWrong(key, now) {
    if (wrong.size > 10000) {
      for (const [k, v] of wrong) if (v.lockedUntil <= now && !v.fails.some((t) => now - t < WRONG_WINDOW_MS)) wrong.delete(k);
    }
    const w = wrong.get(key) || { fails: [], lockedUntil: 0 };
    w.fails = w.fails.filter((t) => now - t < WRONG_WINDOW_MS);
    w.fails.push(now);
    if (w.fails.length >= MAX_WRONG) { w.lockedUntil = now + LOCK_MS; w.fails = []; }
    wrong.set(key, w);
  }

  function countryOf(req) {
    if (config.trustProxy !== 'cloudflare') return null;
    const c = String(req.headers['cf-ipcountry'] || '').trim().toUpperCase();
    return COUNTRY_RE.test(c) && c !== 'XX' && c !== 'T1' ? c : null;
  }
  function rememberCountry(hash, country, expiresAt, now) {
    if (countries.size > 10000) for (const [k, v] of countries) if (v.expiresAt <= now) countries.delete(k);
    if (country && countries.size <= 20000) countries.set(hash, { country, expiresAt });
  }

  const html = (res, status, body) => send(res, status, body, HTML);
  const audit = (action, actorId, target, req, detail = null) =>
    db.addAudit({ at: deps.now(), actorId, action, target, ip: helpers.clientIp(req), detail });
  const unauth = (res) => sendApiError(res, 401, 'unauthenticated', 'unknown or revoked device token',
    { 'WWW-Authenticate': 'Bearer' });

  // The device behind a Bearer trd_ token, or null. Same cache and rules as POST /api/v1/agents.
  function deviceOf(req) {
    const m = BEARER_RE.exec(String(req.headers.authorization || ''));
    const entry = m ? ctx.tokens.device(sha256hex(m[1])) : null;
    if (!entry || entry.row.revoked_at != null || entry.banned) return null;
    return entry.row;
  }

  // A browser route: a bearer token is refused even next to a valid cookie.
  function browserSession(req) {
    if (req.headers.authorization) throw new HttpError(401, 'not signed in');
    return helpers.requireSession(req);
  }

  const list = [];

  list.push({
    method: 'POST', path: '/api/v1/device/start', ownLimit: true,
    async handler(req, res) {
      const now = deps.now();
      if (!helpers.takeOpen('deviceStart', req, now)) throw new HttpError(429, 'too many requests');
      const body = await jsonBody(req);
      // No name is taken from the request (review M-8): the connector sends none (lib/publisher.js, SEC-19) and the
      // privacy text says so; the device gets defaultDeviceName and its owner renames it on /me.
      const name = '';
      const os = Object.hasOwn(OS_LABEL, body.os) ? body.os : 'other';
      const connectorVer = typeof body.connector === 'string' && VERSION_RE.test(body.connector) ? body.connector : '';
      const deviceCode = crypto.randomBytes(32).toString('base64url');
      const codeHash = sha256hex(deviceCode);
      const expiresAt = now + CODE_TTL_MS;
      let userCode = null;
      for (let i = 0; i < 8 && !userCode; i++) {
        const c = newUserCode();
        try {
          db.createDeviceCode({ codeHash, userCode: c, name, os, connectorVer, now, expiresAt, ip: helpers.clientIp(req) });
          userCode = c;
        } catch (e) { if (!/UNIQUE|constraint/i.test(String(e && e.message))) throw e; }
      }
      if (!userCode) throw new HttpError(503, 'try again');
      rememberCountry(codeHash, countryOf(req), expiresAt, now);
      sendJson(res, 200, { device_code: deviceCode, user_code: userCode, verification_uri: config.origin + '/device',
        expires_in: CODE_TTL_MS / 1000, interval: INTERVAL_S });
    },
  });

  list.push({
    method: 'POST', path: '/api/v1/device/token', ownLimit: true,
    async handler(req, res) {
      // The IP's bucket first, before the body is read (the socket is closed after the answer, its body unread).
      if (!limiters.deviceTokenIp.take(helpers.ipKey(req), deps.now())) {
        req._tooLarge = true;
        return sendApiError(res, 429, 'rate_limited', 'too many requests', { 'Retry-After': '1' });
      }
      const body = await jsonBody(req);
      if (typeof body.device_code !== 'string' || !body.device_code || body.device_code.length > 200) {
        throw new HttpError(400, 'bad request');
      }
      const now = deps.now();
      const hash = sha256hex(body.device_code);
      const row = db.getDeviceCodeByHash(hash);
      const gone = () => { countries.delete(hash); return sendJson(res, 410, { error: 'expired_token' }); };
      if (!row) return gone();
      if (row.expires_at <= now) { db.deleteDeviceCode(hash); return gone(); }
      if (!limiters.deviceToken.take(hash, now)) return sendJson(res, 429, { error: 'slow_down' });
      db.touchDeviceCodePoll(hash, now);
      const denied = () => sendJson(res, 403, { error: 'access_denied' });
      if (row.denied) { db.deleteDeviceCode(hash); countries.delete(hash); return denied(); }
      if (row.approved_user_id == null) return sendJson(res, 428, { error: 'authorization_pending' });
      const user = db.getUserById(row.approved_user_id);
      const island = user && db.getIslandByUser(user.id);
      if (!user || !island || ctx.members.blocked(user.google_sub)) {
        db.deleteDeviceCode(hash);
        countries.delete(hash);
        return denied();
      }
      // Opened before the code is spent: an unreadable secret (a wrong HUB_SECRET_KEY) is a 500 the machine can retry.
      let accountSecret;
      try {
        accountSecret = open(config.secretKey, Buffer.from(user.account_secret_enc).toString('utf8'), 'acct:' + user.google_sub);
      } catch { throw new HttpError(500, 'account secret unreadable'); }
      // Claim the row: of two concurrent polls only one deletes it and gets the token.
      if (!db.deleteDeviceCode(hash)) return gone();
      countries.delete(hash);
      const token = 'trd_' + crypto.randomBytes(32).toString('base64url');
      const viewToken = 'trv_' + crypto.randomBytes(32).toString('base64url');
      const id = crypto.randomBytes(8).toString('hex');
      // Count and insert in one transaction: the island never goes past MAX_DEVICES.
      const made = db.tx(() => {
        const n = db.countDevices(island.id);
        if (n >= MAX_DEVICES) return false;
        db.createDevice({ id, islandId: island.id, name: row.name || defaultDeviceName(row.os, n + 1), os: row.os,
          connectorVer: row.connector_ver, tokenHash: sha256hex(token), viewTokenHash: sha256hex(viewToken), now });
        audit('device_paired', user.id, 'device:' + id, req);
        return true;
      });
      if (!made) return denied();
      sendJson(res, 200, { token, viewToken, deviceId: id, islandId: island.id, islandName: island.name, accountSecret });
    },
  });

  list.push({
    method: 'POST', path: '/api/v1/device/private',
    async handler(req, res) {
      const device = deviceOf(req);
      if (!device) return unauth(res);
      const body = await jsonBody(req);
      if (typeof body.on !== 'boolean') return sendApiError(res, 400, 'invalid', 'need {on: true | false}');
      const at = deps.now();
      db.tx(() => {
        db.setPrivate(device.island_id, body.on ? at : null);
        audit('island_private', null, 'island:' + device.island_id, req, body.on ? 'on' : 'off');
      });
      ctx.live.setPrivate(device.island_id, body.on);
      send(res, 204, '', NO_STORE);
    },
  });

  list.push({
    method: 'POST', path: '/api/v1/device/revoke',
    handler(req, res) {
      const device = deviceOf(req);
      if (!device) return unauth(res);
      // The audit row and the hooks (streams, live agents, token cache) are members.revokeDevice's.
      ctx.members.revokeDevice(device.id, device.island_id, { actorId: null, ip: helpers.clientIp(req) });
      send(res, 204, '', NO_STORE);
    },
  });

  list.push({
    method: 'GET', path: '/api/v1/device/me',
    handler(req, res) {
      const device = deviceOf(req);
      const island = device && db.getIsland(device.island_id);
      if (!island) return unauth(res);
      const reply = { deviceId: device.id, islandId: island.id, islandName: island.name };
      if (config.minConnector) reply.minConnector = config.minConnector;
      sendJson(res, 200, reply);
    },
  });

  list.push({
    method: 'GET', path: '/device',
    handler(req, res) {
      const s = browserSession(req);
      // Signed out: sign in, then back to this form (the path only: a code never rides along, SEC-11).
      if (!s) {
        return send(res, 302, '', { Location: '/auth/login', ...NO_STORE, 'Set-Cookie': helpers.nextCookie('/device') });
      }
      // The result of a form just sent (post-redirect-get, flash.js): an error, or the limit page.
      const flash = helpers.flash.take(req);
      const headers = flash ? { ...HTML, 'Set-Cookie': helpers.flash.clear } : HTML;
      const shown = flash && flash.k === 'error' && FORM_ERRORS.includes(flash.error) ? flash.error : undefined;
      const error = locked(s.user.id, deps.now()) ? 'locked' : shown;
      const limit = flash && flash.k === 'limit' && !error ? MAX_DEVICES : undefined;
      send(res, 200, devicePage(langOf(req), { csrf: s.session.csrf, error, limit, origin: config.origin }), headers);
    },
  });

  // POST /device/<action>: session, Origin and CSRF first; then the lock, the code, the island and its room.
  async function deviceForm(action, req, res) {
    const s = browserSession(req);
    if (!s) throw new HttpError(401, 'not signed in');
    const form = new URLSearchParams((await helpers.readBody(req, BODY_LIMIT)).toString('utf8'));
    if (!helpers.requireCsrf(req, s.session, form.get('csrf') || '')) throw new HttpError(403, 'forbidden');
    const now = deps.now();
    const key = s.user.id;
    const csrf = s.session.csrf;
    // Post-redirect-get: every result but the approval step itself is a 302 with a one-shot notice, so a reload
    // never sends the form again (and never counts another wrong code).
    const back = (to, data) => send(res, 302, '', { Location: to, ...NO_STORE, 'Set-Cookie': helpers.flash.cookie(data) });
    if (locked(key, now)) return back('/device', { k: 'error', error: 'locked' });
    const code = normalizeUserCode(form.get('user_code'));
    const row = CODE_RE.test(code) ? db.getDeviceCodeByUserCode(code) : undefined;
    if (!row || row.expires_at <= now || row.denied || row.approved_user_id != null) {
      recordWrong(key, now);
      return back('/device', { k: 'error', error: locked(key, now) ? 'locked' : 'wrongCode' });
    }
    if (action === 'deny') {
      const own = db.getIslandByUser(s.user.id);
      db.tx(() => {
        db.denyDeviceCode(row.code_hash);
        audit('device_denied', s.user.id, own ? 'island:' + own.id : null, req, row.os);
      });
      return back('/me', { k: 'device_denied' });
    }
    // A waitlisted user has no island to pair into. Not a wrong code: the same code works once a place is granted.
    const has = ctx.ensure(s.user);
    if (!has) throw new HttpError(401, 'not signed in');
    if (!has.island) return back('/device', { k: 'error', error: 'waitlist' });
    // Approvals still waiting for their machine take a place too (review M-1): 4 machines and 1 waiting is full.
    const taken = () => db.countDevices(has.island.id) + db.approvedDeviceCodes(s.user.id, now).length;
    const n = taken();
    if (n >= MAX_DEVICES) return back('/device', { k: 'limit' });
    const c = countries.get(row.code_hash);
    const device = {
      name: row.name || defaultDeviceName(row.os, n + 1), os: OS_LABEL[row.os] ? row.os : 'other',
      connectorVer: row.connector_ver, from: (c && c.country) || row.ip, userCode: row.user_code,
      ageMin: Math.max(0, Math.floor((now - row.created_at) / 60000)),
    };
    // The approval step changes nothing, so it is shown in place (the code never goes into a URL, SEC-11).
    if (action === 'lookup') return html(res, 200, devicePage(langOf(req), { csrf, device }));
    // Counted again inside the transaction, and the name fixed here: the notice, the flash, the waiting row on /me and
    // the machine the token makes all say the same name, whatever order the machines connect in.
    const ok = db.tx(() => {
      const k = taken();
      if (k >= MAX_DEVICES) return 'limit';
      device.name = row.name || defaultDeviceName(row.os, k + 1);
      if (!db.approveDeviceCode(row.code_hash, s.user.id, now, device.name)) return false;
      audit('device_approved', s.user.id, 'island:' + has.island.id, req, row.os);
      return true;
    });
    if (ok === 'limit') return back('/device', { k: 'limit' });
    // Lost the race (approved or denied a moment ago, maybe in another tab): no longer valid, but not a wrong guess.
    if (!ok) return back('/device', { k: 'error', error: 'wrongCode' });
    ctx.notify(s.user.id, 'device_added', { name: device.name });
    back('/me', { k: 'device_approved', name: device.name });
  }
  for (const action of ['lookup', 'approve', 'deny']) {
    list.push({ method: 'POST', path: '/device/' + action, handler: (req, res) => deviceForm(action, req, res) });
  }

  return list;
}

module.exports = { routes, newUserCode, normalizeUserCode, defaultDeviceName, MAX_DEVICES };
