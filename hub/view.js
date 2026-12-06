'use strict';
// The owner's machine, view-only (spec C6): Bearer trv_… tokens, only under /api/v1/view/*, only for their own island.
//   routes(ctx) -> [GET /api/v1/view/stream, GET /api/v1/view/layout]   Cookies and trd_ tokens are never read here.
//     A missing, unknown or revoked trv_ (or a banned owner): 401 + WWW-Authenticate: Bearer.
//     stream (head: false): an SSE stream of the device's island only: `island` frames and `ping` (streams.js,
//       view-only: no hello, no world). The owner of a hidden island still gets its real frame. At most 2 per device,
//       8 per account together with the owner's browser tabs (streams.js perAccount), and a hub-wide total; a refused
//       one is 429 stream_cap + Retry-After: 30, like the browser stream.
//     layout: the token's own island's {rev, layout} (layouts.js read), with the same ETag and Cache-Control as
//       GET /api/v1/islands/:id/layout (layouts.js sendLayout); no other island.
//   ctx.viewAlive(who) -> bool   the per-ping rights check of a view-only stream (server.js hands it to streams): the
//     device still exists and is not revoked, its owner is not banned, the island still exists. A revoke also closes
//     the stream at once (onDevicesGone -> streams.endDevice); this check is the backstop.

const { sendApiError, SECURITY_HEADERS } = require('./http.js');
const { sha256hex } = require('./auth.js');
const { sendLayout } = require('./layouts.js');

const BEARER_RE = /^Bearer (trv_\S{1,196})$/;
const SSE_HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform',
  Connection: 'keep-alive', 'X-Accel-Buffering': 'no',
};

function routes(ctx) {
  const { db, members, streams, helpers } = ctx;
  const stats = (ctx.stats.viewRefused = { hub_cap: 0, user_cap: 0, device_cap: 0, ip_cap: 0 });

  // The device of this request's view token, or null (revoked devices never come back from the lookup).
  function deviceOf(req) {
    const m = BEARER_RE.exec(String(req.headers.authorization || ''));
    if (!m) return null;
    const hash = sha256hex(m[1]);
    const row = db.getDeviceByViewTokenHash(hash);
    const user = row && owner(row);
    return user && alive(row, hash, user) ? { row, hash, user } : null;
  }
  function owner(row) {
    const island = db.getIsland(row.island_id);
    return (island && db.getUserById(island.user_id)) || null;
  }
  function alive(row, hash, user = owner(row)) {
    return !!user && members.blocked(user.google_sub)?.kind !== 'banned' && row.view_token_hash === hash;
  }
  ctx.viewAlive = (who) => {
    const row = db.getDeviceByViewTokenHash(who.tokenHash);
    return !!row && row.id === who.deviceId && alive(row, who.tokenHash);
  };

  const unauth = (res) => sendApiError(res, 401, 'unauthenticated', 'unknown or revoked view token',
    { 'WWW-Authenticate': 'Bearer' });

  return [
    {
      method: 'GET', path: '/api/v1/view/stream', head: false,
      handler(req, res) {
        const d = deviceOf(req);
        if (!d) return unauth(res);
        // userId: the island owner's, so this stream counts toward the account's total (streams.js perAccount)
        const who = {
          userId: d.user.id, tokenHash: d.hash, ip: helpers.clientIp(req), islandId: null, role: 'viewer', waitlist: null,
          deviceId: d.row.id, own: d.row.island_id,
        };
        // Headers are queued, not sent: a refusal below takes them back before answering 429.
        for (const [k, v] of Object.entries({ ...SECURITY_HEADERS, ...SSE_HEADERS })) res.setHeader(k, v);
        const r = streams.open(res, who, null);
        if (!r.ok) {
          stats[r.reason] = (stats[r.reason] || 0) + 1;
          for (const k of Object.keys(SSE_HEADERS)) res.removeHeader(k);
          return sendApiError(res, 429, 'stream_cap', 'too many open streams', { 'Retry-After': '30' });
        }
        req.setTimeout(0); // a stream lives for hours: no socket idle timeout
      },
    },
    {
      method: 'GET', path: '/api/v1/view/layout',
      async handler(req, res) {
        const d = deviceOf(req);
        if (!d) return unauth(res);
        const l = await ctx.layoutsReady, id = d.row.island_id;
        sendLayout(req, res, { rev: db.layoutInfo(id).rev, layout: () => l.read(id) });
      },
    },
  ];
}

module.exports = { routes };
