'use strict';
// Hub administration (spec C6, FR-M1..M4, US-18). An admin is a signed-in user whose email is in config.ownerEmails
// (helpers.isOwner), worked out again on every request: removing an email and restarting makes that user a member.
//   GET  /api/v1/admin/islands?q=&before=&limit=  -> {items: [{id, name, owner: {id, email}, devices, createdAt,
//                                                    lastActiveAt, hidden, hiddenReason, private}], next}
//   POST /api/v1/admin/islands/:id/hide {reason}  -> 204   db + live hidden; notice island_hidden {reason}
//   POST /api/v1/admin/islands/:id/unhide          -> 204   db + live shown; notice island_unhidden
//   POST /api/v1/admin/islands/:id/rename          -> 200 {id, name}   a free pool name (db.pickFreeName); the old name
//                                                    is held NAME_HOLD_MS for nobody (the owner cannot take it back);
//                                                    the owner's daily renames are untouched; notice island_renamed
//                                                    {name}
//   POST /api/v1/admin/islands/:id/delete          -> 204   members.removeIsland keepSlotForOwner (the account stays
//                                                    and keeps its place: ensure gives a fresh island on the next
//                                                    visit, even on a full hub); notice island_deleted
//   GET  /api/v1/admin/users?q=&before=&limit=    -> {items: [{id, email, createdAt, lastSeenAt, island: {id, name,
//                                                    hidden} | null, waitlist, banned, admin}], next}
//   POST /api/v1/admin/users/:id/ban {reason}     -> 204   ctx.banUser (sessions, streams, devices, island hidden)
//   POST /api/v1/admin/users/:id/unban             -> 204   ctx.unbanUser (shows the island a ban had hidden);
//                                                    not banned -> 404 not_banned
//   GET  /api/v1/admin/reports?open=1&before=&limit= -> {items: [{id, island: {id, name}, reporterId, reason, note,
//                                                    createdAt, resolvedAt, resolvedBy}], next}
//   POST /api/v1/admin/reports/:id/resolve         -> 204; unknown or already resolved -> 404
//   GET  /api/v1/admin/audit?before=&limit=       -> {items: [{id, at, actorId, action, target, ip, detail}], next}
//   GET  /admin/confirm?do=delete|rename|ban&id=&q= -> the confirm page of that action (its form posts /admin/act);
//        an unknown target or action, or an admin's island or account -> 302 /admin with the error. A ban sent with
//        a blank or too long reason comes back here (302, QA N-07) and shows the error by the reason field, once.
//   GET  /admin (page, no script), POST /admin/act {csrf, do: hide|unhide|rename|delete|ban|unban|resolve, id,
//        reason?, q?} -> 302 /admin?q=<q> (the search kept) with a one-shot notice (flash.js) of the result or of
//        the refusal, shown once by the GET (post-redirect-get).
// Lists: newest first, `before` (alias `cursor`) = the last id of the previous page, `limit` 1..MAX_LIMIT (default
// DEFAULT_LIMIT); `next` is the id to pass as `before`, null on the last page.
// A hide reason equal to members.BAN_HIDE_REASON ('banned', any case) -> 422 reserved_reason: it is the ban's own.
// Every route is a browser route (`Authorization` -> 401). Signed out -> 401, not an admin -> 403; writes also need
// Origin + CSRF (403), checked before the body is read. An admin never bans, hides or deletes an admin's account or
// island (403 admin_target), their own included. reason: 1..REASON_MAX characters (422 invalid).
// Every write audits once with actorId, action, target and ip: island_hidden, island_unhidden, island_renamed,
// island_removed (members), user_banned (members; plus device_revoked per machine), user_unbanned (members),
// report_resolved.
// Hide, delete and ban also resolve the island's open reports (QA P-12): the action on the island answers them, so
// the queue does not keep asking. One report_resolved line per report, by the same admin, detail by_hide | by_delete |
// by_ban (the action that closed it), each in that action's own transaction. Unhiding later does not reopen them.

const { HttpError, send, sendJson } = require('./http.js');
const { adminPage, confirmPage, noticePage, PAGE_CSP } = require('./pages.js');
const { langOf, t } = require('./strings.js');
const { NAME_HOLD_MS, BAN_HIDE_REASON } = require('./members.js');

const MAX_LIMIT = 200;
const DEFAULT_LIMIT = 50;
const REASON_MAX = 200;
const PAGE_ROWS = 50;
const AUDIT_ROWS = 30;
const Q_MAX = 100; // the search kept across a form (the page's own GET ?q=)
const NAME_TRIES = 5;
const BODY_LIMIT = 16 * 1024;
const ISLAND_ID_RE = /^[a-z2-7]{16}$/;
const NUM_ID_RE = /^\d{1,15}$/;
const NO_STORE = { 'Cache-Control': 'no-store' };
const HTML = { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': PAGE_CSP, ...NO_STORE };

class AdminError extends HttpError {
  constructor(status, code, message, headers = {}) {
    super(status, message, headers);
    this.code = code;
  }
}

function routes(ctx) {
  const { db, deps, live, helpers } = ctx;
  const list = [];

  // ---- who may act ----
  function session(req) {
    const s = req.headers.authorization ? null : helpers.requireSession(req);
    if (!s) throw new AdminError(401, 'unauthenticated', 'not signed in');
    return s;
  }
  function admin(s) {
    if (!helpers.isOwner(s.user)) throw new AdminError(403, 'forbidden', 'admins only');
    return s;
  }
  const csrfOrFail = (req, s, field) => {
    if (!helpers.requireCsrf(req, s.session, field)) throw new AdminError(403, 'forbidden', 'forbidden');
  };
  const notAdmin = (user) => {
    if (user && helpers.isOwner(user)) throw new AdminError(403, 'admin_target', 'not on an admin');
  };
  function cleanReason(r) {
    const s = typeof r === 'string' ? r.trim() : '';
    if (!s || [...s].length > REASON_MAX) {
      const e = new AdminError(422, 'invalid', `reason: 1 to ${REASON_MAX} characters`);
      e.field = 'reason';
      throw e;
    }
    return s;
  }
  const islandOr404 = (id) => {
    const island = ISLAND_ID_RE.test(id) ? db.getIsland(id) : undefined;
    if (!island) throw new AdminError(404, 'not_found', 'no such island');
    return island;
  };
  const userOr404 = (id) => {
    const user = NUM_ID_RE.test(String(id)) ? db.getUserById(Number(id)) : undefined;
    if (!user) throw new AdminError(404, 'not_found', 'no such user');
    return user;
  };

  // ---- actions (shared by the API and the page's forms); a = {actorId, ip} ----
  // Inside the action's transaction: its island's open reports are answered by it (QA P-12).
  function closeReports(a, islandId, by) {
    const at = deps.now();
    for (const id of db.resolveIslandReports(islandId, a.actorId, at)) {
      db.addAudit({ at, actorId: a.actorId, action: 'report_resolved', target: 'report:' + id, ip: a.ip, detail: by });
    }
  }

  function hide(a, id, reason) {
    const why = cleanReason(reason);
    // The ban's own hide reason is reserved (review M-2): typed, it would read as a ban and a lifted ban would show
    // the island an admin meant to keep hidden.
    if (why.toLowerCase() === BAN_HIDE_REASON) {
      throw new AdminError(422, 'reserved_reason', `"${BAN_HIDE_REASON}" is reserved for bans`);
    }
    const island = islandOr404(id);
    notAdmin(db.getUserById(island.user_id));
    db.tx(() => {
      const at = deps.now();
      db.setHidden(island.id, at, why);
      db.addAudit({ at, actorId: a.actorId, action: 'island_hidden', target: 'island:' + island.id, ip: a.ip,
        detail: why });
      ctx.notify(island.user_id, 'island_hidden', { reason: why });
      closeReports(a, island.id, 'by_hide');
    });
    live.setHidden(island.id, true);
  }

  function unhide(a, id) {
    const island = islandOr404(id);
    if (island.hidden_at == null) return; // already visible: nothing to do, nothing to audit
    db.tx(() => {
      const at = deps.now();
      db.setHidden(island.id, null);
      db.addAudit({ at, actorId: a.actorId, action: 'island_unhidden', target: 'island:' + island.id, ip: a.ip });
      ctx.notify(island.user_id, 'island_unhidden', null);
    });
    live.setHidden(island.id, false);
  }

  function rename(a, id) {
    const island = islandOr404(id);
    const name = db.tx(() => {
      for (let i = 0; i < NAME_TRIES; i++) {
        const pick = db.pickFreeName(deps.random);
        if (!pick) break;
        const r = db.setIslandName({ id: island.id, name: pick.name, nameKey: pick.nameKey });
        if (r === 'gone') throw new AdminError(404, 'not_found', 'no such island');
        if (r === 'taken') continue;
        const at = deps.now();
        if (pick.nameKey !== island.name_key) db.holdName(island.name_key, at + NAME_HOLD_MS, null);
        db.addAudit({ at, actorId: a.actorId, action: 'island_renamed', target: 'island:' + island.id, ip: a.ip,
          detail: JSON.stringify({ from: island.name, to: pick.name }) });
        ctx.notify(island.user_id, 'island_renamed', { name: pick.name });
        return pick.name;
      }
      throw new AdminError(503, 'no_free_name', 'no free pool name');
    });
    live.setName(island.id, name);
    return { id: island.id, name };
  }

  function remove(a, id) {
    const island = islandOr404(id);
    notAdmin(db.getUserById(island.user_id));
    db.tx(() => {
      closeReports(a, island.id, 'by_delete'); // before the island and its reports go
      const opts = { why: 'admin', actorId: a.actorId, ip: a.ip, keepSlotForOwner: true };
      if (!ctx.members.removeIsland(island.id, opts)) {
        throw new AdminError(404, 'not_found', 'no such island');
      }
      ctx.notify(island.user_id, 'island_deleted', null);
    });
  }

  function ban(a, id, reason) {
    const why = cleanReason(reason);
    const user = userOr404(id);
    notAdmin(user);
    // The island's open reports close inside the ban's own transaction (review M-4): all or nothing. Detail by_ban
    // says the ban closed them, whether the ban hid the island or an admin had hidden it already.
    const onIsland = (islandId) => closeReports(a, islandId, 'by_ban');
    if (!ctx.banUser(user.id, why, { actorId: a.actorId, ip: a.ip, onIsland })) {
      throw new AdminError(404, 'not_found', 'no such user');
    }
  }

  function unban(a, id) {
    const user = userOr404(id);
    if (!ctx.unbanUser(user.google_sub, { actorId: a.actorId, ip: a.ip })) {
      throw new AdminError(404, 'not_banned', 'not banned');
    }
  }

  function resolve(a, id) {
    const ok = NUM_ID_RE.test(String(id)) && db.tx(() => {
      const at = deps.now();
      if (!db.resolveReport(Number(id), a.actorId, at)) return false;
      db.addAudit({ at, actorId: a.actorId, action: 'report_resolved', target: 'report:' + Number(id), ip: a.ip });
      return true;
    });
    if (!ok) throw new AdminError(404, 'not_found', 'no such open report');
  }

  // ---- lists ----
  const limitOf = (q) => {
    const n = Math.trunc(Number(q.get('limit')));
    return Number.isFinite(n) && n > 0 ? Math.min(MAX_LIMIT, n) : DEFAULT_LIMIT;
  };
  const beforeOf = (q, re) => {
    const b = q.get('before') ?? q.get('cursor');
    return b != null && re.test(b) ? b : null;
  };
  const numBefore = (q) => {
    const b = beforeOf(q, NUM_ID_RE);
    return b == null ? null : Number(b);
  };
  const paged = (items, limit) => ({ items, next: items.length === limit && items.length ? items.at(-1).id : null });

  const islandItem = (i) => ({
    id: i.id, name: i.name, owner: { id: i.user_id, email: i.owner_email }, devices: i.devices,
    createdAt: i.created_at, lastActiveAt: i.last_active_at, hidden: i.hidden_at != null,
    hiddenReason: i.hidden_at != null ? i.hidden_reason ?? null : null, private: i.private_at != null,
  });
  // last_seen_at is written in batches (server.js createTouch); a visit since then is still in RAM.
  const seenAt = (u) => {
    const ram = ctx.touch.peek('user', u.id);
    return ram === undefined ? u.last_seen_at : Math.max(u.last_seen_at ?? 0, ram);
  };
  const userItem = (u) => ({
    id: u.id, email: u.email, createdAt: u.created_at, lastSeenAt: seenAt(u),
    island: u.island_id ? { id: u.island_id, name: u.island_name, hidden: u.island_hidden_at != null } : null,
    waitlist: !!u.waiting, banned: ctx.members.blocked(u.google_sub)?.kind === 'banned', admin: helpers.isOwner(u),
  });
  const reportItem = (r) => ({
    id: r.id, island: { id: r.island_id, name: r.island_name }, reporterId: r.reporter_id, reason: r.reason,
    note: r.note, createdAt: r.created_at, resolvedAt: r.resolved_at, resolvedBy: r.resolved_by,
  });
  const auditItem = (r) => ({
    id: r.id, at: r.at, actorId: r.actor_id, action: r.action, target: r.target, ip: r.ip, detail: r.detail,
  });

  const lists = {
    islands: (q, limit) => db.adminIslands({ q: q.get('q') || '', before: beforeOf(q, ISLAND_ID_RE), limit })
      .map(islandItem),
    users: (q, limit) => db.adminUsers({ q: q.get('q') || '', before: numBefore(q), limit }).map(userItem),
    reports: (q, limit) => db.listReports({ open: q.get('open') === '1', before: numBefore(q), limit })
      .map(reportItem),
    audit: (q, limit) => db.listAudit({ before: numBefore(q), limit }).map(auditItem),
  };

  // ---- JSON API ----
  const apiRoute = (fn) => async (req, res, rc) => {
    try { await fn(req, res, rc); } catch (e) {
      if (!(e instanceof AdminError)) throw e;
      sendJson(res, e.status, { error: { code: e.code, message: e.message } }, e.headers);
    }
  };
  async function jsonBody(req) {
    const raw = (await helpers.readBody(req, BODY_LIMIT)).toString('utf8');
    try {
      const o = JSON.parse(raw || '{}');
      if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('shape');
      return o;
    } catch { throw new AdminError(400, 'invalid', 'bad json'); }
  }
  const actor = (req, s) => ({ actorId: s.user.id, ip: helpers.clientIp(req) });

  for (const what of Object.keys(lists)) {
    list.push({
      method: 'GET', path: '/api/v1/admin/' + what,
      handler: apiRoute((req, res, rc) => {
        admin(session(req));
        const limit = limitOf(rc.query);
        sendJson(res, 200, paged(lists[what](rc.query, limit), limit));
      }),
    });
  }

  const write = (path, fn) => list.push({
    method: 'POST', path,
    handler: apiRoute(async (req, res, rc) => {
      const s = session(req);
      csrfOrFail(req, s, '');
      admin(s);
      const body = await jsonBody(req);
      const out = fn(actor(req, s), rc.match[1], body);
      if (out === undefined) send(res, 204, '', NO_STORE);
      else sendJson(res, 200, out);
    }),
  });
  const ISL = '^\\/api\\/v1\\/admin\\/islands\\/([^/]{1,64})\\/';
  const USR = '^\\/api\\/v1\\/admin\\/users\\/([^/]{1,32})\\/';
  write(new RegExp(ISL + 'hide$'), (a, id, b) => hide(a, id, b.reason));
  write(new RegExp(ISL + 'unhide$'), (a, id) => unhide(a, id));
  write(new RegExp(ISL + 'rename$'), (a, id) => rename(a, id));
  write(new RegExp(ISL + 'delete$'), (a, id) => remove(a, id));
  write(new RegExp(USR + 'ban$'), (a, id, b) => ban(a, id, b.reason));
  write(new RegExp(USR + 'unban$'), (a, id) => unban(a, id));
  write(/^\/api\/v1\/admin\/reports\/([^/]{1,32})\/resolve$/, (a, id) => resolve(a, id));

  // ---- page and forms ----
  // The page's audit rows also carry who acted (their email; null = the hub itself) and what was hit (an island's
  // current name, a user's email), looked up once per id. Only admins see this page.
  function readableAudit(rows) {
    const emails = new Map();
    const email = (id) => {
      if (!emails.has(id)) emails.set(id, db.getUserById(id)?.email ?? null);
      return emails.get(id);
    };
    const names = new Map();
    const targetLabel = (target) => {
      const m = /^(island|user):(.{1,64})$/.exec(target || '');
      if (!m) return null;
      if (!names.has(target)) {
        names.set(target, m[1] === 'island' ? (ISLAND_ID_RE.test(m[2]) ? db.getIsland(m[2])?.name ?? null : null)
          : NUM_ID_RE.test(m[2]) ? email(Number(m[2])) : null);
      }
      return names.get(target);
    };
    return rows.map((a) => ({ ...a, actorEmail: a.actorId == null ? null : email(a.actorId) ?? `#${a.actorId}`,
      targetLabel: targetLabel(a.target) }));
  }

  const html = (res, status, body) => send(res, status, body, HTML);
  function renderPage(req, res, s, q, status = 200, error = null, flash = null, headers = HTML) {
    const search = q.get('q') || '';
    const iq = new URLSearchParams({ q: search, before: q.get('islands') || '' });
    const uq = new URLSearchParams({ q: search, before: q.get('users') || '' });
    const islands = lists.islands(iq, PAGE_ROWS);
    const users = lists.users(uq, PAGE_ROWS);
    send(res, status, adminPage(langOf(req), {
      csrf: s.session.csrf, q: search, islands, users, error, flash, now: deps.now(),
      reports: lists.reports(new URLSearchParams({ open: '1' }), PAGE_ROWS),
      audit: readableAudit(lists.audit(new URLSearchParams(), AUDIT_ROWS)),
      next: { islands: paged(islands, PAGE_ROWS).next, users: paged(users, PAGE_ROWS).next },
    }), headers);
  }

  list.push({
    method: 'GET', path: '/admin',
    handler(req, res, rc) {
      const s = req.headers.authorization ? null : helpers.requireSession(req);
      if (!s) return send(res, 302, '', { Location: '/auth/login', ...NO_STORE });
      if (!helpers.isOwner(s.user)) {
        const lang = langOf(req);
        return html(res, 403, noticePage(lang, t(lang, 'admin.forbiddenTitle'), t(lang, 'admin.forbidden')));
      }
      // The result of the last form (post-redirect-get, flash.js), shown once.
      const flash = helpers.flash.take(req);
      const headers = flash ? { ...HTML, 'Set-Cookie': helpers.flash.clear } : HTML;
      const error = flash && flash.k === 'error' ? { code: String(flash.code || 'invalid') } : null;
      renderPage(req, res, s, rc.query, 200, error, error ? null : flash, headers);
    },
  });

  // The confirm step of delete, rename and ban (QA H-03): who and what is hit, what happens, the form that does it
  // (with the reason a ban needs). A missing target, or an admin's account or island, goes back to /admin with the
  // error; opening it changes nothing.
  list.push({
    method: 'GET', path: '/admin/confirm',
    handler(req, res, rc) {
      const s = req.headers.authorization ? null : helpers.requireSession(req);
      if (!s) return send(res, 302, '', { Location: '/auth/login', ...NO_STORE });
      const lang = langOf(req);
      if (!helpers.isOwner(s.user)) {
        return html(res, 403, noticePage(lang, t(lang, 'admin.forbiddenTitle'), t(lang, 'admin.forbidden')));
      }
      const what = rc.query.get('do');
      const id = rc.query.get('id') || '';
      const q = String(rc.query.get('q') || '').slice(0, Q_MAX);
      const backUrl = '/admin' + (q ? '?q=' + encodeURIComponent(q) : '');
      const f = new URLSearchParams(q ? { q } : {});
      // A ban refused for its reason comes back here with a one-shot notice (QA N-07); any other notice is /admin's.
      const flash = what === 'ban' ? helpers.flash.take(req) : null;
      const reasonErr = !!flash && flash.k === 'error' && flash.field === 'reason';
      let page;
      try {
        if (what === 'delete' || what === 'rename') {
          const island = islandOr404(id);
          const owner = db.getUserById(island.user_id);
          if (what === 'delete') notAdmin(owner);
          const email = owner ? owner.email : '-';
          page = { title: t(lang, `admin.confirm.${what}Title`, { name: island.name }),
            text: t(lang, `admin.confirm.${what}`, { email }), button: t(lang, `admin.${what}`) };
        } else if (what === 'ban') {
          const user = userOr404(id);
          notAdmin(user);
          page = { title: t(lang, 'admin.confirm.banTitle', { email: user.email }), text: t(lang, 'admin.confirm.ban'),
            button: t(lang, 'admin.ban'), reason: true };
        } else {
          throw new AdminError(422, 'invalid', 'unknown action');
        }
      } catch (e) {
        if (!(e instanceof AdminError)) throw e;
        return backTo(res, f, { k: 'error', code: e.code });
      }
      const body = confirmPage(lang, { ...page, csrf: s.session.csrf, action: '/admin/act',
        fields: { do: what, id, q }, back: backUrl, reasonError: reasonErr ? t(lang, 'admin.error.reason') : null });
      send(res, 200, body, reasonErr ? { ...HTML, 'Set-Cookie': helpers.flash.clear } : HTML);
    },
  });

  // Each returns the flash of its success (pages.js ADMIN_FLASH).
  const FORM_ACTIONS = {
    hide: (a, f) => { hide(a, f.get('id') || '', f.get('reason') ?? ''); return { k: 'done_hide' }; },
    unhide: (a, f) => { unhide(a, f.get('id') || ''); return { k: 'done_unhide' }; },
    rename: (a, f) => ({ k: 'done_rename', name: rename(a, f.get('id') || '').name }),
    delete: (a, f) => { remove(a, f.get('id') || ''); return { k: 'done_delete' }; },
    ban: (a, f) => { ban(a, f.get('id') || '', f.get('reason') ?? ''); return { k: 'done_ban' }; },
    unban: (a, f) => { unban(a, f.get('id') || ''); return { k: 'done_unban' }; },
    resolve: (a, f) => { resolve(a, f.get('id') || ''); return { k: 'done_resolve' }; },
  };
  // Back to the list the admin was looking at (the search kept), with a one-shot notice.
  const backTo = (res, f, data) => {
    const q = String(f.get('q') || '').slice(0, Q_MAX);
    send(res, 302, '', { Location: '/admin' + (q ? '?q=' + encodeURIComponent(q) : ''), ...NO_STORE,
      'Set-Cookie': helpers.flash.cookie(data) });
  };
  const backToBan = (res, f) => {
    const q = String(f.get('q') || '').slice(0, Q_MAX);
    const to = new URLSearchParams({ do: 'ban', id: String(f.get('id') || '').slice(0, 32), ...(q ? { q } : {}) });
    send(res, 302, '', { Location: '/admin/confirm?' + to, ...NO_STORE,
      'Set-Cookie': helpers.flash.cookie({ k: 'error', code: 'invalid', field: 'reason' }) });
  };
  list.push({
    method: 'POST', path: '/admin/act',
    async handler(req, res) {
      const s = session(req);
      const f = new URLSearchParams((await helpers.readBody(req, BODY_LIMIT)).toString('utf8'));
      csrfOrFail(req, s, f.get('csrf') || '');
      admin(s);
      const fn = Object.hasOwn(FORM_ACTIONS, f.get('do')) ? FORM_ACTIONS[f.get('do')] : null;
      let done;
      try {
        if (!fn) throw new AdminError(422, 'invalid', 'unknown action');
        done = fn(actor(req, s), f);
      } catch (e) {
        if (!(e instanceof AdminError) || e.status === 401 || (e.status === 403 && e.code === 'forbidden')) throw e;
        // A ban's reason is typed on its confirm page: back there, the error by the field (QA N-07).
        if (f.get('do') === 'ban' && e.field === 'reason') return backToBan(res, f);
        return backTo(res, f, { k: 'error', code: e.code });
      }
      backTo(res, f, done);
    },
  });

  return list;
}

module.exports = { routes, MAX_LIMIT, DEFAULT_LIMIT, REASON_MAX };
