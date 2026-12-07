'use strict';
// Member reports of an island (spec C4, FR-M3, US-17).
//   POST /api/v1/islands/:id/report {reason, note?} -> 204 | 409 already_reported
//     reason: one of REASONS; note: a string of at most NOTE_MAX characters (optional; '' counts as none).
//     A browser route: `Authorization` -> 401; session (401), then Origin + CSRF (403) before the body is read.
//     Unknown or hidden island -> 404 (a hidden island answers as missing); your own island -> 422 own_island;
//     a bad reason or note -> 422 invalid. One report per reporter, island and UTC day: a repeat stores nothing and
//     answers 409 already_reported (the reporter's own earlier report: nothing about anyone else's), even at the
//     cap, so the page can say "Already reported today" instead of a success that kept nothing (QA H-26).
//     At most PER_DAY reports a UTC day per account, and PER_IP_DAY per IP (its limit key: an IPv6 client's /64; review L5, so bulk
//     accounts on one network cannot flood the admin queue) -> 429 rate_limited with Retry-After (seconds to the next
//     UTC day). The per-IP counts live in RAM (a restart starts them again); the per-account ones are the table's.
// Admins read and resolve reports through admin.js.

const { send, sendJson } = require('./http.js');

const REASONS = ['name', 'sign', 'abuse', 'other'];
const NOTE_MAX = 280;
const PER_DAY = 10;
const PER_IP_DAY = 20; // a household or an office behind one address, reporting on a bad day
const SWEEP_AT = 10000;
const DAY_MS = 86400000;
const BODY_LIMIT = 4096;
const NO_STORE = { 'Cache-Control': 'no-store' };

function routes(ctx) {
  const { db, deps, live, helpers } = ctx;
  const fail = (res, status, code, message, headers) => sendJson(res, status, { error: { code, message } }, headers);
  const byIp = new Map(); // IP key -> {day, n}: reports stored from it this UTC day
  const ipCount = (key, day) => { const e = byIp.get(key); return e && e.day === day ? e.n : 0; };
  function ipAdd(key, day) {
    if (byIp.size >= SWEEP_AT) for (const [k, e] of byIp) if (e.day !== day) byIp.delete(k);
    byIp.set(key, { day, n: ipCount(key, day) + 1 });
  }

  return [{
    method: 'POST', path: /^\/api\/v1\/islands\/([a-z2-7]{16})\/report$/,
    async handler(req, res, rc) {
      const s = req.headers.authorization ? null : helpers.requireSession(req);
      if (!s) return fail(res, 401, 'unauthenticated', 'not signed in');
      if (!helpers.requireCsrf(req, s.session)) return fail(res, 403, 'forbidden', 'forbidden');
      let body;
      try {
        body = JSON.parse((await helpers.readBody(req, BODY_LIMIT)).toString('utf8') || '{}');
      } catch { return fail(res, 400, 'invalid', 'bad json'); }
      const id = rc.match[1];
      if (live.row(id) === null) return fail(res, 404, 'not_found', 'no such island');
      const island = db.getIsland(id);
      if (!island) return fail(res, 404, 'not_found', 'no such island');
      if (island.user_id === s.user.id) return fail(res, 422, 'own_island', 'you cannot report your own island');
      const reason = body && body.reason;
      const note = body ? body.note : undefined;
      if (!REASONS.includes(reason)) return fail(res, 422, 'invalid', 'reason must be one of ' + REASONS.join(', '));
      if (note !== undefined && note !== null && (typeof note !== 'string' || [...note].length > NOTE_MAX)) {
        return fail(res, 422, 'invalid', `note: a string of at most ${NOTE_MAX} characters`);
      }
      const now = deps.now();
      const day = Math.floor(now / DAY_MS);
      const ipKey = helpers.ipKey(req);
      const r = db.tx(() => {
        if (db.hasReport(id, s.user.id, day)) return 'dup'; // before the count: a repeat at the cap is still a repeat
        if (db.reportsBy(s.user.id, day) >= PER_DAY || ipCount(ipKey, day) >= PER_IP_DAY) return 'limit';
        return db.addReport({ islandId: id, reporterId: s.user.id, reason, note: note || null, day, now });
      });
      if (r === 'ok') ipAdd(ipKey, day);
      if (r === 'dup') return fail(res, 409, 'already_reported', 'you already reported this island today');
      if (r === 'limit') {
        const wait = Math.max(1, Math.ceil(((day + 1) * DAY_MS - now) / 1000));
        return fail(res, 429, 'rate_limited', 'too many reports today', { 'Retry-After': String(wait) });
      }
      send(res, 204, '', NO_STORE);
    },
  }];
}

module.exports = { routes, REASONS, NOTE_MAX, PER_DAY, PER_IP_DAY };
