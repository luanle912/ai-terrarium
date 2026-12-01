'use strict';
// What a machine sends (spec C5): POST /api/v1/agents and the device-token cache.
//   routes(ctx) -> [POST /api/v1/agents]   ownLimit. Bearer trd_… only: cookies are never read here (SEC-11).
//     Order: Authorization -> SHA-256 -> ctx.tokens.device -> missing or revoked: 401 -> account banned: 401 ->
//     limits (device, account, whole hub): 429 + Retry-After -> body <= 16 KB (413) -> packet.cleanPacket
//     (400 {error: {code: 'invalid', message}}) -> live.publish -> touches (device, island), the island's first packet
//     marks it paired -> 200 {accepted, reason?, seq?, private, minConnector?}. `private` tells the machine the
//     island's agents are hidden (it may beat faster so they come back soon after private is turned off).
//     Optional header X-Terrarium-Instance (16 hex) names the sending process; anything else is 'legacy'.
//   createTokenCache({db, members, now, ttlMs?, max?}) -> ctx.tokens = {device(hash) -> entry | null,
//     forgetDevice(id)}. entry = {row, banned, vendors}: the device row of getDeviceByTokenHash (revoked rows never
//     come back from it) and whether its owner is banned, kept TOKEN_TTL_MS. A miss is cached too, so a flood of
//     made-up tokens costs one query each per minute at most; the cache holds at most `max` hashes (oldest out
//     first). forgetDevice drops a device at once (revoke, island removal, ban).
//   Hub-wide cap: at most ctx.ingestHubMax packets (default HUB_MAX_PER_S) per one-second window, the rest 429 +
//   Retry-After: 2 (NFR-R3). Agent state is never logged or stored.

const { sendJson, sendApiError } = require('./http.js');
const { sha256hex } = require('./auth.js');
const { cleanPacket } = require('./packet.js');

const BODY_LIMIT = 16 * 1024;
const TOKEN_TTL_MS = 60_000;
const TOKEN_CACHE_MAX = 20_000;
const HUB_MAX_PER_S = 1500;
const INSTANCE_RE = /^[0-9a-f]{16}$/;
const BEARER_RE = /^Bearer (\S{1,200})$/;

function createTokenCache({ db, members, now, ttlMs = TOKEN_TTL_MS, max = TOKEN_CACHE_MAX }) {
  const byHash = new Map(); // hash -> {entry | null, at}
  const byId = new Map(); // device id -> hash
  function lookup(hash) {
    const row = db.getDeviceByTokenHash(hash);
    if (!row) return null;
    const island = db.getIsland(row.island_id);
    const user = island && db.getUserById(island.user_id);
    if (!user) return null;
    return { row, banned: members.blocked(user.google_sub)?.kind === 'banned', vendors: row.vendors };
  }
  return {
    device(hash) {
      const t = now();
      const hit = byHash.get(hash);
      if (hit && t - hit.at < ttlMs) return hit.entry;
      if (hit) byHash.delete(hash);
      const entry = lookup(hash);
      while (byHash.size >= max) {
        const [oldest, v] = byHash.entries().next().value;
        byHash.delete(oldest);
        if (v.entry) byId.delete(v.entry.row.id);
      }
      byHash.set(hash, { entry, at: t });
      if (entry) byId.set(entry.row.id, hash);
      return entry;
    },
    forgetDevice(id) {
      const hash = byId.get(id);
      if (hash === undefined) return;
      byId.delete(id);
      byHash.delete(hash);
    },
    size: () => byHash.size,
  };
}

function routes(ctx) {
  const { db, deps, live, limiters, helpers, config } = ctx;
  const stats = (ctx.stats.ingest = {
    accepted: 0, stale_seq: 0, other_instance: 0, invalid: 0, too_large: 0, rate_limited: 0, unauthorized: 0,
  });
  const hubMax = ctx.ingestHubMax || HUB_MAX_PER_S;
  let windowAt = -Infinity;
  let windowCount = 0;
  const hubTake = (t) => {
    if (t - windowAt >= 1000) { windowAt = t; windowCount = 0; }
    return ++windowCount <= hubMax;
  };
  const paired = new Set(); // islands already marked paired by this process

  const refuse = (res, status, code, message, headers) => sendApiError(res, status, code, message, headers);
  const limited = (res, retryS) => {
    stats.rate_limited++;
    return refuse(res, 429, 'rate_limited', 'too many packets', { 'Retry-After': String(retryS) });
  };

  async function agents(req, res) {
    const m = BEARER_RE.exec(String(req.headers.authorization || ''));
    const entry = m ? ctx.tokens.device(sha256hex(m[1])) : null;
    if (!entry || entry.row.revoked_at != null || entry.banned) {
      stats.unauthorized++;
      return refuse(res, 401, 'unauthenticated', 'unknown or revoked device token', { 'WWW-Authenticate': 'Bearer' });
    }
    const device = entry.row;
    const t = deps.now();
    if (!limiters.ingestDevice.take(device.id, t)) return limited(res, 1);
    if (!limiters.ingestAccount.take(device.island_id, t)) return limited(res, 1);
    if (!hubTake(t)) return limited(res, 2);
    let raw;
    try { raw = await helpers.readBody(req, BODY_LIMIT); } catch (e) {
      if (e && e.status === 413) stats.too_large++;
      throw e;
    }
    let body;
    try { body = JSON.parse(raw.toString('utf8')); } catch { body = undefined; }
    const r = body === undefined ? { ok: false, error: 'body is not JSON' } : cleanPacket(body);
    if (!r.ok) {
      stats.invalid++;
      return refuse(res, 400, 'invalid', r.error);
    }
    // The island comes from the token only. One that live does not know yet (made a moment ago) is added.
    const islandId = device.island_id;
    if (!live.has(islandId)) {
      const isl = db.getIsland(islandId);
      if (!isl) {
        stats.unauthorized++;
        return refuse(res, 401, 'unauthenticated', 'unknown or revoked device token');
      }
      live.addIsland({ id: isl.id, name: isl.name, rev: 0 });
    }
    const h = req.headers['x-terrarium-instance'];
    const instance = typeof h === 'string' && INSTANCE_RE.test(h) ? h : null;
    const result = live.publish(islandId, device.id, r.value, { instance });
    stats[result.accepted ? 'accepted' : result.reason] = (stats[result.accepted ? 'accepted' : result.reason] || 0) + 1;
    ctx.touch.device(device.id);
    if (result.accepted) {
      ctx.touch.island(islandId);
      if (!paired.has(islandId)) {
        db.markPaired(islandId);
        paired.add(islandId);
      }
      const csv = r.value.vendors.join(',');
      if (csv !== entry.vendors) {
        db.setVendors(device.id, csv);
        entry.vendors = csv;
      }
    }
    const reply = { ...result, private: live.isPrivate(islandId) };
    if (config.minConnector) reply.minConnector = config.minConnector;
    sendJson(res, 200, reply);
  }

  return [{ method: 'POST', path: '/api/v1/agents', ownLimit: true, handler: agents }];
}

module.exports = { routes, createTokenCache, BODY_LIMIT, TOKEN_TTL_MS, HUB_MAX_PER_S };
