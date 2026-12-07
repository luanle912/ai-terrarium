'use strict';
// "My account" on the hub (spec C3, B3; FR-A8, FR-N2..N6, FR-M4): the JSON API, the server-rendered /me page (no
// script; forms with a `csrf` field) and the owner's island removal. The API and the forms share one set of actions.
//   GET   /api/v1/me                      runs ctx.ensure -> {csrf, role, island: {id, name, color, rev, hidden,
//                                         hiddenReason, private, paired (a machine has sent at least once),
//                                         removalAt?} | null, waitlist: {position} | null, devices: [{id, name, os,
//                                         connectorVer, createdAt, lastUsedAt, isNew (paired within NEW_DEVICE_MS),
//                                         send: 'sending' | 'private' | 'offline' (live)}], notices: [{id, kind, data,
//                                         at}],
//                                         limits: {renamesLeft, devicesLeft}}. Never another user's data, never an
//                                         email.
//   PATCH /api/v1/me/island {name?, color?}           -> {island}; 422 name_invalid (+reason) | invalid, 409
//                                                       name_taken | name_held, 429 rate_limited (+retryAt,
//                                                       Retry-After)
//   POST  /api/v1/names/check {name}                  -> {ok: true} | {ok: false, reason} (+ 'taken', 'held');
//                                                       ownLimit: limiters.nameCheck per user
//   POST  /api/v1/me/private {on}                     -> 204 (db + live; audit 'island_private' when it changes)
//   PATCH /api/v1/me/devices/:id {name}               -> 204; 1..32 chars, island-name characters (names.js)
//   POST  /api/v1/me/devices/:id/revoke               -> 204 through members.revokeDevice; not yours -> 404
//   POST  /api/v1/me/notices/read {ids}               -> 204 (ids of other users change nothing); ids must be
//                                                       positive integers, at most 100 (else 422 invalid)
//   POST  /api/v1/me/delete {confirm}                 -> 204 + session cookie cleared. confirm = the island's name
//                                                       (same name key; 'delete' when the user has no island), else
//                                                       422 confirm_mismatch; banned -> 403. Through ctx.removeAccount.
//   GET /me, GET /me/delete (confirm page; GET /me/leave redirects there), GET /me/devices/revoke?device_id= (the
//   revoke's confirm page; not your machine -> 302 /me with an error); POST /me/island, /me/private,
//   /me/devices/rename, /me/devices/revoke,
//   /me/notices/read (ids comma separated), /me/delete: the same actions as forms; post-redirect-get: success -> 302
//   /me with a one-shot notice (flash.js; delete -> 302 GET /me/left, the goodbye page with the date this account
//   may sign up again, and no sign-in), a refused value -> 302 /me (a wrong delete confirm: /me/delete) with its
//   message and the typed island name, shown once by the GET.
// Every route here is a browser route: `Authorization` -> 401. Writes: session + Origin + CSRF (403), checked before
// the JSON body is read. Rename (one db.tx, spec B3): format -> banned words -> 3 a UTC day -> name_holds (the user's
// own hold does not count) -> update (UNIQUE catches a race) -> the old key held NAME_HOLD_MS for this user; a rename
// that keeps the key (case or accents only) holds nothing. Then live.setName. Audits: island_renamed,
// island_private, device_revoked (members), account_removed (members).
// removalAt: when the reaper would remove the island, computed from the stored activity (users.last_seen_at as it was
// before this visit, islands.last_active_at, created_at; idle = config.islandIdleDays, never paired and never built =
// UNUSED_MS), shown only when it is at most REMOVAL_WARN_MS away. This visit itself resets the clock (FR-A10).

const { HttpError, send, sendJson } = require('./http.js');
const { mePage, deletePage, leftPage, confirmPage, PAGE_CSP } = require('./pages.js');
const { langOf, t } = require('./strings.js');
const { checkName, checkDeviceName, nameKey } = require('./names.js');
const { NAME_HOLD_MS, REJOIN_WAIT_MS, ISLAND_COLORS } = require('./members.js');
const { MAX_DEVICES, defaultDeviceName } = require('./pairing.js');
// The reaper's own numbers, so the date shown here is the date it removes on (and warns 7 days before).
const { UNUSED_MS, WARN_MS: REMOVAL_WARN_MS } = require('./reaper.js');

const RENAMES_PER_DAY = 3;
const DAY_MS = 86400000;
const NEW_DEVICE_MS = DAY_MS; // a machine paired this recently is "new" (the page offers to revoke it)
const DEVICE_ID_RE = /^[0-9a-f]{16}$/;
const BODY_LIMIT = 16 * 1024; // spec C1
const NO_STORE = { 'Cache-Control': 'no-store' };
const HTML = { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': PAGE_CSP, ...NO_STORE };

// A refusal the API sends as {error: {code, message, ...extra}} and a form shows on the page.
class MeError extends HttpError {
  constructor(status, code, message, extra = {}, headers = {}) {
    super(status, message, headers);
    this.code = code;
    this.extra = extra;
  }
}

function routes(ctx) {
  const { db, deps, live, helpers, members, config } = ctx;
  const list = [];
  const redirect = (res, to) => send(res, 302, '', { Location: to, ...NO_STORE });
  const day = (t) => Math.floor(t / DAY_MS);
  const latest = (a, b) => (b === undefined ? a ?? null : a == null ? b : Math.max(a, b));

  // Browser routes only: a bearer token is refused outright, cookie or not.
  function session(req) {
    const s = req.headers.authorization ? null : helpers.requireSession(req);
    if (!s) throw new MeError(401, 'unauthenticated', 'not signed in');
    return s;
  }
  const pageSession = (req) => (req.headers.authorization ? null : helpers.requireSession(req));
  const csrfOrFail = (req, s, field) => {
    if (!helpers.requireCsrf(req, s.session, field)) throw new MeError(403, 'forbidden', 'forbidden');
  };
  async function jsonBody(req) {
    const raw = await helpers.readBody(req, BODY_LIMIT);
    try {
      const o = JSON.parse(raw.toString('utf8') || '{}');
      if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('shape');
      return o;
    } catch { throw new MeError(400, 'invalid', 'bad json'); }
  }
  async function formBody(req) {
    return new URLSearchParams((await helpers.readBody(req, BODY_LIMIT)).toString('utf8'));
  }
  // An API handler: a MeError becomes the C1 error body with its code and extra fields.
  const apiRoute = (fn) => async (req, res, rc) => {
    try { await fn(req, res, rc); } catch (e) {
      if (!(e instanceof MeError)) throw e;
      sendJson(res, e.status, { error: { code: e.code, message: e.message, ...e.extra } }, e.headers);
    }
  };
  const islandOf = (s) => {
    const island = db.getIslandByUser(s.user.id);
    if (!island) throw new MeError(404, 'not_found', 'no island');
    return island;
  };

  // ---- reads ----
  function removalAt(island, user, now) {
    const seen = user.last_seen_at;
    let at = Math.max(island.last_active_at, seen) + config.islandIdleDays * DAY_MS;
    if (!island.paired_once && !db.layoutInfo(island.id).built) {
      at = Math.min(at, Math.max(island.created_at, seen) + UNUSED_MS);
    }
    return at - now <= REMOVAL_WARN_MS ? at : undefined;
  }
  const renamesLeft = (island, now) =>
    Math.max(0, RENAMES_PER_DAY - (island.rename_day === day(now) ? island.rename_count : 0));
  function islandView(island, user, now) {
    return {
      id: island.id, name: island.name, color: island.color, rev: db.layoutInfo(island.id).rev,
      hidden: island.hidden_at != null, hiddenReason: island.hidden_at != null ? island.hidden_reason ?? null : null,
      private: island.private_at != null, paired: !!island.paired_once, removalAt: removalAt(island, user, now),
    };
  }
  // Everything /api/v1/me and /me show. null: the user went away under this request.
  function state(s) {
    const now = deps.now();
    const r = ctx.ensure(s.user);
    if (!r) return null;
    const island = r.island ? db.getIsland(r.island.id) || r.island : null;
    const priv = !!island && island.private_at != null;
    const devices = island ? db.listDevices(island.id).map((d) => ({
      id: d.id, name: d.name, os: d.os, connectorVer: d.connector_ver, createdAt: d.created_at,
      // The stored time lags by up to the touch batch (server.js createTouch); a packet since then is in RAM.
      lastUsedAt: latest(d.last_used_at, ctx.touch.peek('device', d.id)), isNew: now - d.created_at < NEW_DEVICE_MS,
      send: !live.deviceOnline(d.id) ? 'offline' : priv ? 'private' : 'sending',
    })) : [];
    return {
      csrf: s.session.csrf, role: helpers.isOwner(s.user) ? 'owner' : 'member',
      island: island ? islandView(island, s.user, now) : null, waitlist: r.waitlist || null, devices,
      notices: ctx.notices.list(s.user.id),
      limits: {
        renamesLeft: island ? renamesLeft(island, now) : 0,
        devicesLeft: island ? Math.max(0, MAX_DEVICES - devices.length) : 0,
      },
    };
  }

  // ---- actions (shared by the API and the forms) ----
  function checkedName(input) {
    if (typeof input !== 'string') throw new MeError(422, 'name_invalid', 'bad island name', { reason: 'bad_chars' });
    const c = checkName(input, { banned: ctx.names.banned });
    if (!c.ok) throw new MeError(422, 'name_invalid', 'bad island name', { reason: c.reason });
    return c;
  }

  // {name?, color?} (undefined = keep). Returns the island row after the change.
  function updateIsland(s, req, input) {
    if (input.name === undefined && input.color === undefined) {
      throw new MeError(422, 'invalid', 'need {name?, color?}');
    }
    const c = input.name === undefined ? null : checkedName(input.name);
    if (input.color !== undefined && (typeof input.color !== 'string' || !ISLAND_COLORS.includes(input.color))) {
      throw new MeError(422, 'invalid', 'bad color');
    }
    const now = deps.now();
    let renamed = null;
    db.tx(() => {
      const island = islandOf(s);
      if (c && c.name !== island.name) {
        const sameKey = c.key === island.name_key;
        if (renamesLeft(island, now) === 0) {
          const retryAt = (day(now) + 1) * DAY_MS;
          throw new MeError(429, 'rate_limited', 'too many renames today', { retryAt },
            { 'Retry-After': String(Math.max(1, Math.ceil((retryAt - now) / 1000))) });
        }
        if (!sameKey && db.isHeld(c.key, now, s.user.subHash)) throw new MeError(409, 'name_held', 'name held');
        const r = db.renameIsland({ id: island.id, name: c.name, nameKey: c.key, day: day(now),
          maxPerDay: RENAMES_PER_DAY });
        if (r === 'missing') throw new MeError(404, 'not_found', 'no island');
        if (r === 'taken') throw new MeError(409, 'name_taken', 'name taken');
        if (r === 'limit') throw new MeError(429, 'rate_limited', 'too many renames today'); // checked above
        if (!sameKey) db.holdName(island.name_key, now + NAME_HOLD_MS, s.user.subHash);
        db.addAudit({ at: now, actorId: s.user.id, action: 'island_renamed', target: 'island:' + island.id,
          ip: helpers.clientIp(req), detail: JSON.stringify({ from: island.name, to: c.name }) });
        renamed = c.name;
      }
      if (input.color !== undefined) db.setIslandColor(island.id, input.color);
    });
    const updated = islandOf(s);
    if (renamed) live.setName(updated.id, updated.name);
    if (input.color !== undefined) live.setColor(updated.id, updated.color); // the list row shows it (QA H-22)
    return updated;
  }

  // names/check: the format, then the same clash rules as a rename by this user.
  function checkFree(s, input) {
    if (typeof input !== 'string') return { ok: false, reason: 'bad_chars' };
    const c = checkName(input, { banned: ctx.names.banned });
    if (!c.ok) return { ok: false, reason: c.reason };
    const own = db.getIslandByUser(s.user.id);
    if (own && own.name_key === c.key) return { ok: true };
    if (db.nameInUse(c.key)) return { ok: false, reason: 'taken' };
    if (db.isHeld(c.key, deps.now(), s.user.subHash)) return { ok: false, reason: 'held' };
    return { ok: true };
  }

  function setPrivate(s, req, on) {
    if (typeof on !== 'boolean') throw new MeError(422, 'invalid', 'need {on: true | false}');
    const now = deps.now();
    const island = db.tx(() => {
      const isl = islandOf(s);
      if ((isl.private_at != null) !== on) {
        db.setPrivate(isl.id, on ? now : null);
        db.addAudit({ at: now, actorId: s.user.id, action: 'island_private', target: 'island:' + isl.id,
          ip: helpers.clientIp(req), detail: on ? 'on' : 'off' });
      }
      return isl;
    });
    live.setPrivate(island.id, on);
  }

  function renameDevice(s, id, name) {
    const island = db.getIslandByUser(s.user.id);
    if (!island || !DEVICE_ID_RE.test(id)) throw new MeError(404, 'not_found', 'no such device');
    const c = typeof name === 'string' ? checkDeviceName(name) : { ok: false, reason: 'bad_chars' };
    if (!c.ok) throw new MeError(422, 'name_invalid', 'bad device name', { reason: c.reason });
    if (!db.renameDevice(id, island.id, c.name)) throw new MeError(404, 'not_found', 'no such device');
  }

  // Owner-scoped: another island's device (or a revoked one) is 404. S19: effective at once (members' hooks).
  function revokeDevice(s, req, id) {
    const island = db.getIslandByUser(s.user.id);
    if (!island || !DEVICE_ID_RE.test(id) ||
        !members.revokeDevice(id, island.id, { actorId: s.user.id, ip: helpers.clientIp(req) })) {
      throw new MeError(404, 'not_found', 'no such device');
    }
  }

  function readNotices(s, ids) {
    if (!Array.isArray(ids) || ids.length > 100 || !ids.every((n) => Number.isSafeInteger(n) && n > 0)) {
      throw new MeError(422, 'invalid', 'need {ids: [positive integer]}');
    }
    ctx.notices.read(s.user.id, ids);
  }

  function deleteAccount(s, req, confirm) {
    const island = db.getIslandByUser(s.user.id);
    const want = island ? island.name_key : 'delete';
    if (typeof confirm !== 'string' || nameKey(confirm) !== want) {
      throw new MeError(422, 'confirm_mismatch', 'type the island name to confirm');
    }
    // A banned user cannot delete the account (spec B3); ctx.removeAccount also hands back a domain hub's Google token.
    if (!ctx.removeAccount(s.user.id, { why: 'self', ip: helpers.clientIp(req) })) {
      throw new MeError(403, 'forbidden', 'this account cannot be deleted now');
    }
  }

  // ---- JSON API ----
  list.push({
    method: 'GET', path: '/api/v1/me',
    handler: apiRoute((req, res) => {
      const st = state(session(req));
      if (!st) throw new MeError(401, 'unauthenticated', 'not signed in');
      sendJson(res, 200, st);
    }),
  });

  list.push({
    method: 'PATCH', path: '/api/v1/me/island',
    handler: apiRoute(async (req, res) => {
      const s = session(req);
      csrfOrFail(req, s, '');
      const body = await jsonBody(req);
      const i = updateIsland(s, req, { name: body.name, color: body.color });
      sendJson(res, 200, { island: islandView(i, s.user, deps.now()) });
    }),
  });

  list.push({
    method: 'POST', path: '/api/v1/names/check', ownLimit: true,
    handler: apiRoute(async (req, res) => {
      const s = session(req);
      csrfOrFail(req, s, '');
      if (!ctx.limiters.nameCheck.take('u:' + s.user.id, deps.now())) {
        throw new MeError(429, 'rate_limited', 'too many checks', {}, { 'Retry-After': '1' });
      }
      const body = await jsonBody(req);
      sendJson(res, 200, checkFree(s, body.name));
    }),
  });

  const noContent = (res) => send(res, 204, '', NO_STORE);
  const jsonAction = (method, path, fn) => list.push({
    method, path,
    handler: apiRoute(async (req, res, rc) => {
      const s = session(req);
      csrfOrFail(req, s, '');
      const body = await jsonBody(req);
      fn(s, req, body, rc.match);
      noContent(res);
    }),
  });
  jsonAction('POST', '/api/v1/me/private', (s, req, b) => setPrivate(s, req, b.on));
  jsonAction('PATCH', /^\/api\/v1\/me\/devices\/([^/]{1,64})$/, (s, req, b, m) => renameDevice(s, m[1], b.name));
  jsonAction('POST', /^\/api\/v1\/me\/devices\/([^/]{1,64})\/revoke$/, (s, req, b, m) => revokeDevice(s, req, m[1]));
  jsonAction('POST', '/api/v1/me/notices/read', (s, req, b) => readNotices(s, b.ids));
  list.push({
    method: 'POST', path: '/api/v1/me/delete',
    handler: apiRoute(async (req, res) => {
      const s = session(req);
      csrfOrFail(req, s, '');
      const body = await jsonBody(req);
      deleteAccount(s, req, body.confirm);
      helpers.clearSessionCookie(res);
      noContent(res);
    }),
  });

  // ---- pages and forms ----
  // Post-redirect-get (QA H-20/H-21): a form answers 302 with a one-shot flash cookie (flash.js); the GET shows it once.
  // {k: 'error', code, reason?, device?, deviceId?, noIsland?, value?, retryAt?} is a refused value; any other k a
  // fixed notice.
  const back = (res, to, data) => send(res, 302, '', { Location: to, ...NO_STORE,
    ...(data ? { 'Set-Cookie': helpers.flash.cookie(data) } : {}) });
  // The flash of this GET (cleared in the reply) -> {flash, error, headers}.
  function takeFlash(req) {
    const flash = helpers.flash.take(req);
    if (!flash) return { flash: null, error: null, headers: HTML };
    const headers = { ...HTML, 'Set-Cookie': helpers.flash.clear };
    if (flash.k !== 'error') return { flash, error: null, headers };
    const { code, reason, device, deviceId, noIsland, value, retryAt } = flash;
    // deviceId only picks the row the error is shown in (pages.js matches it against the list); it is never shown.
    return { flash: null, headers, error: { code: String(code || 'invalid'), reason, device: device === true,
      deviceId: typeof deviceId === 'string' && DEVICE_ID_RE.test(deviceId) ? deviceId : null,
      noIsland: noIsland === true, value: typeof value === 'string' ? value : null,
      retryAt: typeof retryAt === 'number' ? retryAt : undefined } };
  }

  list.push({
    method: 'GET', path: '/me',
    handler(req, res) {
      const s = pageSession(req);
      if (!s) return redirect(res, '/auth/login');
      const st = state(s);
      if (!st) return redirect(res, '/auth/login');
      const { flash, error, headers } = takeFlash(req);
      // Machines approved here whose connector has not collected its token yet (QA N-02): listed as waiting, under
      // the name the approval gave them (pairing.js stores it with the code; a code approved before that has none).
      const now = deps.now();
      const pending = st.island ? db.approvedDeviceCodes(s.user.id, now).map((c, i) => ({
        name: c.name || defaultDeviceName(c.os, st.devices.length + i + 1), expiresAt: c.expires_at,
      })) : [];
      send(res, 200, mePage(langOf(req), { ...st, pending, email: s.user.email, error, flash, colors: ISLAND_COLORS,
        now, origin: config.origin }), headers);
    },
  });

  // Revoke's confirm step (QA H-10): what it does, and the form that does it. Not your machine -> back to /me.
  list.push({
    method: 'GET', path: '/me/devices/revoke',
    handler(req, res, rc) {
      const s = pageSession(req);
      if (!s) return redirect(res, '/auth/login');
      const id = rc.query.get('device_id') || '';
      const island = db.getIslandByUser(s.user.id);
      const device = island && DEVICE_ID_RE.test(id) ? db.listDevices(island.id).find((d) => d.id === id) : null;
      if (!device) return back(res, '/me', { k: 'error', code: 'not_found', noIsland: !island });
      const lang = langOf(req);
      send(res, 200, confirmPage(lang, { title: t(lang, 'me.revokeTitle', { name: device.name }),
        text: t(lang, 'me.revokeWarn'), csrf: s.session.csrf, action: '/me/devices/revoke',
        fields: { device_id: device.id }, button: t(lang, 'me.revoke'), back: '/me' }), HTML);
    },
  });

  // The old link (web/ until its rewrite) lands on the confirm step.
  list.push({ method: 'GET', path: '/me/leave', handler(req, res) { redirect(res, '/me/delete'); } });

  list.push({
    method: 'GET', path: '/me/delete',
    handler(req, res) {
      const s = pageSession(req);
      if (!s) return redirect(res, '/auth/login');
      const island = db.getIslandByUser(s.user.id);
      const { error, headers } = takeFlash(req);
      send(res, 200, deletePage(langOf(req), { csrf: s.session.csrf, islandName: island ? island.name : null,
        mismatch: !!error && error.code === 'confirm_mismatch' }), headers);
    },
  });

  // A form: session (401 page), CSRF field (403), then fn(s, req, form) -> the flash of its success (or none), and
  // 302 /me. A MeError goes back to /me (the delete step for confirm_mismatch) with its message (post-redirect-get).
  const formAction = (path, fn, after = (res, req, done) => back(res, '/me', done)) => list.push({
    method: 'POST', path,
    async handler(req, res) {
      const s = session(req);
      const f = await formBody(req);
      csrfOrFail(req, s, f.get('csrf') || '');
      let done;
      try { done = fn(s, req, f); } catch (e) {
        if (!(e instanceof MeError) || e.status === 403) throw e;
        if (e.code === 'confirm_mismatch') return back(res, '/me/delete', { k: 'error', code: e.code });
        // Only the island form's own value goes back into the island-name field; a device rename names its error.
        const device = path === '/me/devices/rename';
        // not_found: the island itself may be gone (no island), not only the machine.
        const noIsland = e.code === 'not_found' && !db.getIslandByUser(s.user.id);
        const value = path === '/me/island' ? f.get('name') : null;
        const deviceId = device ? String(f.get('device_id') || '') : '';
        return back(res, '/me', { k: 'error', code: e.code, device, noIsland,
          ...(DEVICE_ID_RE.test(deviceId) ? { deviceId } : {}),
          ...(e.extra.reason ? { reason: e.extra.reason } : {}), ...(value != null ? { value } : {}),
          ...(e.extra.retryAt ? { retryAt: e.extra.retryAt } : {}) });
      }
      after(res, req, done);
    },
  });
  const field = (f, k) => f.get(k) ?? undefined;
  formAction('/me/island', (s, req, f) => {
    updateIsland(s, req, { name: field(f, 'name'), color: field(f, 'color') });
    return { k: 'saved' };
  });
  formAction('/me/private', (s, req, f) => {
    setPrivate(s, req, f.get('on') === '1');
    return { k: f.get('on') === '1' ? 'private_on' : 'private_off' };
  });
  formAction('/me/devices/rename', (s, req, f) => {
    renameDevice(s, f.get('device_id') || '', f.get('name') ?? '');
    return { k: 'device_renamed' };
  });
  formAction('/me/devices/revoke', (s, req, f) => {
    revokeDevice(s, req, f.get('device_id') || '');
    return { k: 'device_revoked' };
  });
  formAction('/me/notices/read', (s, req, f) => readNotices(s, String(f.get('ids') || '').split(',').filter(Boolean)
    .slice(0, 100).map(Number)));
  // Signed out at once; the goodbye page (GET /me/left) says when this account may sign up again.
  formAction('/me/delete', (s, req, f) => {
    deleteAccount(s, req, f.get('confirm') ?? '');
    return { k: 'account_deleted', until: deps.now() + REJOIN_WAIT_MS };
  }, (res, req, done) => send(res, 302, '', { Location: '/me/left', ...NO_STORE,
    'Set-Cookie': [helpers.sessionClear, helpers.flash.cookie(done)] }));
  list.push({
    method: 'GET', path: '/me/left',
    handler(req, res) {
      const f = helpers.flash.take(req);
      if (!f || f.k !== 'account_deleted' || typeof f.until !== 'number') return redirect(res, '/');
      send(res, 200, leftPage(langOf(req), { until: f.until }), { ...HTML, 'Set-Cookie': helpers.flash.clear });
    },
  });

  return list;
}

module.exports = { routes, RENAMES_PER_DAY, UNUSED_MS, REMOVAL_WARN_MS, NEW_DEVICE_MS };
