'use strict';
// What a machine sends (spec C5): POST /api/v1/agents and the device-token cache.
//   routes(ctx) -> [POST /api/v1/agents]   ownLimit. Bearer trd_… only: cookies are never read here (SEC-11).
//     Order: limiters.ingestIp (key: client IP, 50/s burst 100, many machines share a NAT; 429 before any token
//     lookup; spec C8 two keys; behind Cloudflare set HUB_TRUST_PROXY=cloudflare, else every packet has the
//     tunnel's IP and this cap becomes hub-wide) -> Authorization ->
//     SHA-256 -> ctx.tokens.device -> missing or revoked: 401 -> account banned: 401 ->
//     domain-restricted hub, owner without a Google refresh token and last sign-in more than 24 h ago:
//     403 {error: {code: 'login_required', message}} -> limits (device, account, whole hub): 429 + Retry-After ->
//     body <= 16 KB (413) -> the token again (revoked during the upload: 401) -> packet.cleanPacket
//     (400 {error: {code: 'invalid', message}}) -> live.publish -> touches (device, island), the island's first
//     packet marks it paired, the device's vendors written when they changed (at most once per VENDORS_EVERY_MS per
//     device, the first change at once; review I3: a device flipping them on every packet costs no fsync each) -> 200 {accepted, reason?, seq?, private, minConnector?}. `private` tells the machine the
//     island's agents are hidden (it may beat faster so they come back soon after private is turned off).
//     Optional header X-Terrarium-Instance (16 hex) names the sending process; anything else is 'legacy'.
//   createTokenCache({db, members, now, workspaceCheck?, ttlMs?, max?, missMax?}) -> ctx.tokens =
//     {device(hash) -> entry | null, forgetDevice(id), size()}. entry = {row, banned, vendors, loginBy}: the device
//     row of getDeviceByTokenHash (revoked rows never come back from it), whether its owner is banned, and loginBy
//     (ms; null = never): with workspaceCheck and no refresh token, the owner's last sign-in (users.checked_at) +
//     NO_REFRESH_TTL_MS. Kept TOKEN_TTL_MS; a sign-in
//     drops the user's devices from the cache (auth.js), so the 24 h check stays a RAM lookup. A miss is cached too,
//     in its own map of at most missMax hashes, so made-up tokens never push a real device out; the device map holds
//     at most `max` hashes (oldest out first). forgetDevice drops a device at once (revoke, island removal, ban).
//   Hub-wide cap: at most ctx.ingestHubMax packets (default HUB_MAX_PER_S) per one-second window, the rest 429 +
//   Retry-After: 2 (NFR-R3). Agent state is never logged or stored.

const { sendJson, sendApiError } = require('./http.js');
const { sha256hex, NO_REFRESH_TTL_MS, LOGIN_REQUIRED } = require('./auth.js');
const { cleanPacket } = require('./packet.js');

const BODY_LIMIT = 16 * 1024;
const TOKEN_TTL_MS = 60_000;
const TOKEN_CACHE_MAX = 20_000;
const MISS_CACHE_MAX = 1000;
const HUB_MAX_PER_S = 1500;
const INSTANCE_RE = /^[0-9a-f]{16}$/;
const VENDORS_EVERY_MS = 60_000;
const BEARER_RE = /^Bearer (\S{1,200})$/;

function createTokenCache({ db, members, now, workspaceCheck = false, ttlMs = TOKEN_TTL_MS, max = TOKEN_CACHE_MAX,
  missMax = MISS_CACHE_MAX }) {
  const byHash = new Map(); // hash -> {entry, at}: real devices only
  const misses = new Map(); // hash -> at: made-up or revoked tokens, kept apart so they never push a device out
  const byId = new Map(); // device id -> hash
  function lookup(hash) {
    const row = db.getDeviceByTokenHash(hash);
    if (!row) return null;
    const island = db.getIsland(row.island_id);
    const user = island && db.getUserById(island.user_id);
    if (!user) return null;
    const loginBy = workspaceCheck && !user.refresh_enc ? (user.checked_at ?? 0) + NO_REFRESH_TTL_MS : null;
    return { row, banned: members.blocked(user.google_sub)?.kind === 'banned', vendors: row.vendors, loginBy };
  }
  const put = (map, k, v, cap, onOut) => {
    while (map.size >= cap) {
      const [oldest, old] = map.entries().next().value;
      map.delete(oldest);
      if (onOut) onOut(old);
    }
    map.set(k, v);
  };
  return {
    device(hash) {
      const t = now();
      const hit = byHash.get(hash);
      if (hit && t - hit.at < ttlMs) return hit.entry;
      if (hit) byHash.delete(hash);
      const miss = misses.get(hash);
      if (miss !== undefined && t - miss < ttlMs) return null;
      if (miss !== undefined) misses.delete(hash);
      const entry = lookup(hash);
      if (!entry) {
        put(misses, hash, t, missMax);
        return null;
      }
      put(byHash, hash, { entry, at: t }, max, (old) => byId.delete(old.entry.row.id));
      byId.set(entry.row.id, hash);
      return entry;
    },
    forgetDevice(id) {
      const hash = byId.get(id);
      if (hash === undefined) return;
      byId.delete(id);
      byHash.delete(hash);
    },
    size: () => byHash.size + misses.size,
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
  const vendorsAt = new Map(); // device id -> when this process last wrote its vendors

  const refuse = (res, status, code, message, headers) => sendApiError(res, status, code, message, headers);
  const unauthorized = (res) => {
    stats.unauthorized++;
    return refuse(res, 401, 'unauthenticated', 'unknown or revoked device token', { 'WWW-Authenticate': 'Bearer' });
  };
  const limited = (res, retryS) => {
    stats.rate_limited++;
    return refuse(res, 429, 'rate_limited', 'too many packets', { 'Retry-After': String(retryS) });
  };

  async function agents(req, res) {
    // Spec C8: the IP key comes first, so a flood of made-up tokens is cut off before any token lookup.
    if (!limiters.ingestIp.take(helpers.ipKey(req), deps.now())) return limited(res, 1);
    const m = BEARER_RE.exec(String(req.headers.authorization || ''));
    const hash = m ? sha256hex(m[1]) : null;
    const entry = hash ? ctx.tokens.device(hash) : null;
    if (!entry || entry.row.revoked_at != null || entry.banned) return unauthorized(res);
    const device = entry.row;
    const t = deps.now();
    // Google cannot re-check a user without a refresh token, so their devices stop 24 h after the last sign-in.
    if (entry.loginBy !== null && t > entry.loginBy) {
      return refuse(res, 403, 'login_required', LOGIN_REQUIRED);
    }
    if (!limiters.ingestDevice.take(device.id, t)) return limited(res, 1);
    if (!limiters.ingestAccount.take(device.island_id, t)) return limited(res, 1);
    if (!hubTake(t)) return limited(res, 2);
    let raw;
    try { raw = await helpers.readBody(req, BODY_LIMIT); } catch (e) {
      if (e && e.status === 413) stats.too_large++;
      throw e;
    }
    // A revoke (or ban) while the body was uploading: forgetDevice dropped the cache entry, so this is a fresh lookup.
    const again = ctx.tokens.device(hash);
    if (!again || again.row.revoked_at != null || again.banned) return unauthorized(res);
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
      if (!isl) return unauthorized(res);
      const hidden = isl.hidden_at != null;
      live.addIsland({ id: isl.id, name: isl.name, rev: 0, hidden, private: isl.private_at != null, color: isl.color });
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
      const t = deps.now();
      const last = vendorsAt.get(device.id);
      if (csv !== entry.vendors && (last === undefined || t - last >= VENDORS_EVERY_MS)) {
        if (vendorsAt.size >= 50_000) for (const [k, at] of vendorsAt) if (t - at >= VENDORS_EVERY_MS) vendorsAt.delete(k);
        db.setVendors(device.id, csv);
        entry.vendors = csv;
        vendorsAt.set(device.id, t);
      }
    }
    const reply = { ...result, private: live.isPrivate(islandId) };
    if (config.minConnector) reply.minConnector = config.minConnector;
    sendJson(res, 200, reply);
  }

  return [{ method: 'POST', path: '/api/v1/agents', ownLimit: true, handler: agents }];
}

module.exports = { routes, createTokenCache, BODY_LIMIT, TOKEN_TTL_MS, HUB_MAX_PER_S, VENDORS_EVERY_MS };
