'use strict';
// "Của tôi" on the hub: the /me page, its JSON API, leaving the hub, and owners removing an island.
//   GET  /me, POST /me/island, POST /me/devices/revoke, GET+POST /me/leave   browser pages (session + CSRF field)
//   GET  /api/me                                                            island, colours, devices with send state
//   POST /api/me/island, POST /api/me/devices/:id/revoke                    JSON, CSRF header + Origin
//   POST /api/owner/islands/:id/remove                                      owners only; never an owner's island
// GĐ6 (Task 8, minimal; Task 11 replaces these with /api/v1/me): islands, devices and removals go through data.js and
// members.js. A rename is checked by names.checkName (3 a day); "leave" is members.removeAccount(why 'self').

const { HttpError, send, sendJson } = require('./http.js');
const { mePage, leavePage, leftPage, ISLAND_COLORS, PAGE_CSP, isNewDevice } = require('./pages.js');
const { checkName } = require('./names.js');

const RENAMES_PER_DAY = 3;
const DAY_MS = 86400000;

const BODY_LIMIT = 4096; // S15
const NO_STORE = { 'Cache-Control': 'no-store' };
const HTML = { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': PAGE_CSP, ...NO_STORE };

function routes(ctx) {
  const { db, deps, live, helpers, members } = ctx;
  const list = [];
  const redirect = (res, to) => send(res, 302, '', { Location: to, ...NO_STORE });
  const html = (res, body) => send(res, 200, body, HTML);

  function session(req) {
    const s = helpers.requireSession(req);
    if (!s) throw new HttpError(401, 'not signed in');
    return s;
  }
  async function formBody(req) {
    return new URLSearchParams((await helpers.readBody(req, BODY_LIMIT)).toString('utf8'));
  }
  async function jsonBody(req) {
    const raw = await helpers.readBody(req, BODY_LIMIT);
    try {
      const o = JSON.parse(raw.toString('utf8') || '{}');
      if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('shape');
      return o;
    } catch { throw new HttpError(400, 'bad json'); }
  }
  const csrfOrFail = (req, s, field) => { if (!helpers.requireCsrf(req, s.session, field)) throw new HttpError(403, 'forbidden'); };

  // Validates {name?, color?} (undefined = keep) and applies it. Returns the island row.
  function updateIsland(s, req, input) {
    const island = db.getIslandByUser(s.user.id);
    if (!island) throw new HttpError(404, 'no island');
    let name = null;
    if (input.name !== undefined) {
      const c = checkName(input.name, { banned: ctx.names.banned });
      if (!c.ok) throw new HttpError(400, 'bad name');
      name = c;
    }
    if (input.color !== undefined && (typeof input.color !== 'string' || !ISLAND_COLORS.includes(input.color))) {
      throw new HttpError(400, 'bad color');
    }
    db.tx(() => {
      if (name && name.name !== island.name) {
        const r = db.renameIsland({ id: island.id, name: name.name, nameKey: name.key,
          day: Math.floor(deps.now() / DAY_MS), maxPerDay: RENAMES_PER_DAY });
        if (r === 'taken') throw new HttpError(409, 'name taken');
        if (r === 'limit') throw new HttpError(429, 'too many renames today');
      }
      if (input.color !== undefined) db.setIslandColor(island.id, input.color);
      db.addAudit({ at: deps.now(), actorId: s.user.id, action: 'island_updated', target: 'island:' + island.id,
        ip: helpers.clientIp(req) });
    });
    const updated = db.getIsland(island.id);
    live.setName(updated.id, updated.name);
    return updated;
  }

  // Owner-scoped: someone else's device id changes nothing. S19: effective at once (members' hooks).
  function revokeDevice(s, req, id) {
    const island = db.getIslandByUser(s.user.id);
    return !!island && members.revokeDevice(id, island.id, { actorId: s.user.id, ip: helpers.clientIp(req) });
  }
  const devicesOf = (userId) => {
    const island = db.getIslandByUser(userId);
    return island ? db.listDevices(island.id) : [];
  };

  list.push({
    method: 'GET', path: '/me',
    handler(req, res) {
      const s = helpers.requireSession(req);
      if (!s) return redirect(res, '/auth/login');
      const island = db.getIslandByUser(s.user.id);
      html(res, mePage({ csrf: s.session.csrf, user: s.user, island, devices: devicesOf(s.user.id), colors: ISLAND_COLORS,
        now: deps.now() }));
    },
  });

  list.push({
    method: 'GET', path: '/api/me',
    handler(req, res) {
      const s = session(req);
      const now = deps.now();
      const island = db.getIslandByUser(s.user.id);
      const devices = devicesOf(s.user.id).map((d) => ({
        id: d.id, name: d.name, createdAt: d.created_at, lastUsedAt: d.last_used_at, isNew: isNewDevice(d, now),
      }));
      sendJson(res, 200, { island: island ? { id: island.id, name: island.name, color: island.color } : null, colors: ISLAND_COLORS, devices });
    },
  });

  list.push({
    method: 'POST', path: '/api/me/island',
    async handler(req, res) {
      const s = session(req);
      const body = await jsonBody(req);
      csrfOrFail(req, s, '');
      const i = updateIsland(s, req, { name: body.name, color: body.color });
      sendJson(res, 200, { island: { id: i.id, name: i.name, color: i.color } });
    },
  });

  list.push({
    method: 'POST', path: '/me/island',
    async handler(req, res) {
      const s = session(req);
      const form = await formBody(req);
      csrfOrFail(req, s, form.get('csrf') || '');
      updateIsland(s, req, { name: form.get('name') ?? undefined, color: form.get('color') ?? undefined });
      redirect(res, '/me');
    },
  });

  list.push({
    method: 'POST', path: /^\/api\/me\/devices\/([0-9a-f]{16})\/revoke$/,
    handler(req, res, rc) {
      const s = session(req);
      csrfOrFail(req, s, '');
      if (!revokeDevice(s, req, rc.match[1])) throw new HttpError(404, 'not found');
      sendJson(res, 200, { ok: true });
    },
  });

  list.push({
    method: 'POST', path: '/me/devices/revoke',
    async handler(req, res) {
      const s = session(req);
      const form = await formBody(req);
      csrfOrFail(req, s, form.get('csrf') || '');
      const id = form.get('device_id') || '';
      if (id.length > 64) throw new HttpError(400, 'bad request');
      revokeDevice(s, req, id);
      redirect(res, '/me');
    },
  });

  list.push({
    method: 'GET', path: '/me/leave',
    handler(req, res) {
      const s = helpers.requireSession(req);
      if (!s) return redirect(res, '/auth/login');
      html(res, leavePage({ csrf: s.session.csrf }));
    },
  });

  list.push({
    method: 'POST', path: '/me/leave',
    async handler(req, res) {
      const s = session(req);
      const form = await formBody(req);
      csrfOrFail(req, s, form.get('csrf') || '');
      // A banned user cannot delete the account (spec B3): the answer is the same page, nothing is removed.
      members.removeAccount(s.user.id, { why: 'self', ip: helpers.clientIp(req) });
      helpers.clearSessionCookie(res);
      send(res, 200, leftPage(), HTML);
    },
  });

  list.push({
    method: 'POST', path: /^\/api\/owner\/islands\/([a-z2-7]{16})\/remove$/,
    handler(req, res, rc) {
      const s = session(req);
      csrfOrFail(req, s, '');
      if (!helpers.isOwner(s.user)) return sendJson(res, 403, { error: 'forbidden' });
      const island = db.getIsland(rc.match[1]);
      if (!island) throw new HttpError(404, 'not found');
      const holder = db.getUserById(island.user_id);
      if (holder && helpers.isOwner(holder)) return sendJson(res, 403, { error: 'owner_island' });
      members.removeIsland(island.id, { why: 'admin', actorId: s.user.id, ip: helpers.clientIp(req) });
      sendJson(res, 200, { ok: true });
    },
  });

  return list;
}

module.exports = { routes };
