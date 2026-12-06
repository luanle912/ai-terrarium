'use strict';
// Membership rules in one place (spec B3, FR-A5): an island per user or a place on the waitlist, removing an island,
// removing an account, revoking a device, bans and the "deleted" rejoin wait.
// Every rule runs in one db.tx; the hooks run only after the outermost transaction commits (db.afterCommit), so a
// rolled-back change never closes a stream.
//
// API: createMembers(ctx) -> members. ctx: {db, config: {maxIslands, secretKey}, deps: {now, random, log?},
//      onIslandGone(id)?, onUserGone(userId)?, onDevicesGone(ids)?} (hooks are read from ctx when they fire).
//   ensure(user, {now}) -> {island} | {waitlist: {position}}
//       has an island -> it; a valid grant -> new island; islands + active grants < maxIslands and nobody waiting
//       without a grant -> new island; otherwise the end of the waitlist (an expired, untaken grant goes back
//       to the end). New island: 16-char base32 id from deps.random, a pool name (another one on a clash, at most
//       5 tries), else "Island " + the id's last 6 characters (another id when that spells a banned word).
//   removeIsland(islandId, {why, actorId, ip, keepSlotForOwner}) -> boolean   holds the name NAME_HOLD_MS for the
//       owner (subHash), deletes the island (devices, layouts, drafts, reports go with it) and the owner's approved
//       device codes, audits 'island_removed'; hooks onIslandGone(id), onDevicesGone(ids of its live devices).
//       keepSlotForOwner (the admin delete): in the same tx the owner gets a grant (db.grantUser, GRANT_TTL_MS), so
//       the freed place is theirs at the next visit and no waiter or new user takes it.
//   removeAccount(userId, {why: 'self' | 'idle' | 'unused', ip}) -> boolean   removeIsland (the name hold has no
//       holder: the account is gone), delete the user, 'self' leaves a 'deleted' mark for REJOIN_WAIT_MS; audits
//       'account_removed' without the email; hook onUserGone. A banned user asking 'self' gets false, nothing goes.
//   revokeDevice(deviceId, islandId, {actorId, ip}) -> boolean   the one path that revokes a device: audits
//       'device_revoked', hook onDevicesGone([id]). Another island's device or an already revoked one -> false.
//   ban(userId, reason, {actorId, ip}) -> boolean   'banned' mark by subHash (outlives the account), every device
//       revoked through revokeDevice, island hidden (reason 'banned' unless already hidden), sessions, approved
//       device codes and the waitlist row deleted; audits 'user_banned'; hook onUserGone. The caller updates live
//       state (hidden). onIsland(islandId), if given, runs inside the same transaction when the user has an island
//       (admin.js closes its reports there); a throw undoes the whole ban.
//   unban(subHash, {actorId, ip}) -> boolean   lifts the mark; audits 'user_unbanned'. The island stays hidden.
//   blocked(googleSub, now) -> {kind: 'banned', until: null} | {kind: 'deleted', until} | null
//   subHash(googleSub) -> hex HMAC-SHA256(config.secretKey, 'sub:' + googleSub)
// Constants: GRANT_TTL_MS (14 d), NAME_HOLD_MS (7 d), REJOIN_WAIT_MS (7 d), ISLAND_COLORS (8, as pages.js).

const crypto = require('node:crypto');
const { nameKey, checkName } = require('./names.js');

const DAY = 86400000;
const GRANT_TTL_MS = 14 * DAY;
const NAME_HOLD_MS = 7 * DAY;
const REJOIN_WAIT_MS = 7 * DAY;
const ISLAND_COLORS = ['#e76f51', '#f4a261', '#e9c46a', '#8ab17d', '#2a9d8f', '#4a90d9', '#7b6cd9', '#d96ca8'];
const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';
const ID_LEN = 16;
const NAME_TRIES = 5;
// The hide reason a ban stores; lifting the ban shows only an island hidden with it (server.js unbanUser), and /admin
// says it in words. An admin cannot type it as a hide reason (admin.js hide, review M-2).
const BAN_HIDE_REASON = 'banned';

function createMembers(ctx) {
  const { db, config, deps } = ctx;

  const subHash = (sub) => crypto.createHmac('sha256', config.secretKey).update('sub:' + sub).digest('hex');

  // Queued until the outermost commit; a failing hook is logged and never undoes the committed change.
  function hook(name, arg) {
    db.afterCommit(() => {
      const fn = ctx[name];
      if (typeof fn !== 'function') return;
      try { fn(arg); } catch (e) { deps.log?.(`members: ${name} failed: ${(e && e.name) || 'Error'}`); }
    });
  }

  function newId() {
    let id = '';
    for (let i = 0; i < ID_LEN; i++) {
      id += ID_ALPHABET[Math.min(ID_ALPHABET.length - 1, Math.floor(deps.random() * ID_ALPHABET.length))];
    }
    return id;
  }

  // Inside a tx. A clash on the name (a racing create or rename took it) or on the id tries again.
  function makeIsland(user, at) {
    let last = null;
    for (let i = 0; i < NAME_TRIES * 2; i++) {
      const id = newId();
      const pick = i < NAME_TRIES ? db.pickFreeName(deps.random) : null;
      const name = pick ? pick.name : 'Island ' + id.slice(-6);
      // A random id can spell a banned word: the fallback obeys the same rules as an owner's own name.
      if (!pick && !checkName(name, { banned: (ctx.names && ctx.names.banned) || [] }).ok) continue;
      try {
        const island = db.createIsland({ id, userId: user.id, name, nameKey: pick ? pick.nameKey : nameKey(name),
          color: ISLAND_COLORS[user.id % ISLAND_COLORS.length], now: at });
        db.leaveWaitlist(user.id); // a stale row (expired grant not yet reaped) must not linger
        return island;
      } catch (e) {
        if (e.code !== 'name_taken' && e.code !== 'id_taken') throw e;
        last = e;
      }
    }
    throw last || new Error('no island name');
  }

  function ensure(user, { now } = {}) {
    const at = now ?? deps.now();
    return db.tx(() => {
      const own = db.getIslandByUser(user.id);
      if (own) return { island: own };
      if (db.takeGrant(user.id, at, GRANT_TTL_MS)) return { island: makeIsland(user, at) };
      if (db.countIslands() + db.activeGrants(at, GRANT_TTL_MS) < config.maxIslands && db.ungrantedWaiters() === 0) {
        return { island: makeIsland(user, at) };
      }
      if (db.waitPosition(user.id) === 0) db.leaveWaitlist(user.id); // granted but not taken in time: lost
      db.joinWaitlist(user.id, at);
      return { waitlist: { position: db.waitPosition(user.id) } };
    });
  }

  // Inside a tx.
  function dropIsland(island, { why = null, actorId = null, ip = null }, holder) {
    const at = deps.now();
    const deviceIds = db.listDevices(island.id).map((d) => d.id);
    db.holdName(island.name_key, at + NAME_HOLD_MS, holder);
    db.deleteIsland(island.id);
    db.deleteDeviceCodesForUser(island.user_id);
    db.addAudit({ at, actorId, action: 'island_removed', target: 'island:' + island.id, ip, detail: why });
    hook('onIslandGone', island.id);
    if (deviceIds.length) hook('onDevicesGone', deviceIds);
  }

  function removeIsland(islandId, opts = {}) {
    return db.tx(() => {
      const island = db.getIsland(islandId);
      if (!island) return false;
      const owner = db.getUserById(island.user_id);
      dropIsland(island, opts, owner ? subHash(owner.google_sub) : null);
      if (opts.keepSlotForOwner && owner) db.grantUser(owner.id, deps.now());
      return true;
    });
  }

  function isBanned(sub) {
    return db.getMark(subHash(sub))?.kind === 'banned';
  }

  function removeAccount(userId, { why, ip = null } = {}) {
    return db.tx(() => {
      const user = db.getUserById(userId);
      if (!user) return false;
      if (why === 'self' && isBanned(user.google_sub)) return false;
      const at = deps.now();
      const actorId = why === 'self' ? userId : null;
      const island = db.getIslandByUser(userId);
      if (island) dropIsland(island, { why, actorId, ip }, null);
      db.deleteUser(userId);
      if (why === 'self') db.setMark(subHash(user.google_sub), 'deleted', { at, until: at + REJOIN_WAIT_MS });
      db.addAudit({ at, actorId, action: 'account_removed', target: 'user:' + userId, ip, detail: why ?? null });
      hook('onUserGone', userId);
      return true;
    });
  }

  function revokeDevice(deviceId, islandId, { actorId = null, ip = null } = {}) {
    return db.tx(() => {
      const at = deps.now();
      if (!db.revokeDevice(deviceId, islandId, at)) return false;
      db.addAudit({ at, actorId, action: 'device_revoked', target: 'device:' + deviceId, ip,
        detail: 'island:' + islandId });
      hook('onDevicesGone', [deviceId]);
      return true;
    });
  }

  function ban(userId, reason, { actorId = null, ip = null, onIsland = null } = {}) {
    return db.tx(() => {
      const user = db.getUserById(userId);
      if (!user) return false;
      const at = deps.now();
      db.setMark(subHash(user.google_sub), 'banned', { reason, at, until: null });
      const island = db.getIslandByUser(userId);
      if (island) {
        for (const d of db.listDevices(island.id)) revokeDevice(d.id, island.id, { actorId, ip });
        if (island.hidden_at == null) db.setHidden(island.id, at, BAN_HIDE_REASON);
        if (onIsland) onIsland(island.id); // the caller's own step, in this same transaction
      }
      db.deleteSessionsForUser(userId);
      db.deleteDeviceCodesForUser(userId);
      db.leaveWaitlist(userId); // a waiting banned user would only burn a grant they can never take
      db.addAudit({ at, actorId, action: 'user_banned', target: 'user:' + userId, ip, detail: reason ?? null });
      hook('onUserGone', userId);
      return true;
    });
  }

  function unban(hash, { actorId = null, ip = null } = {}) {
    return db.tx(() => {
      if (!db.clearMark(hash, 'banned')) return false;
      db.addAudit({ at: deps.now(), actorId, action: 'user_unbanned', target: 'sub:' + hash, ip });
      return true;
    });
  }

  function blocked(sub, now = deps.now()) {
    const mark = db.getMark(subHash(sub));
    if (!mark) return null;
    if (mark.kind === 'banned') return { kind: 'banned', until: null };
    if (mark.kind === 'deleted' && mark.until != null && mark.until > now) {
      return { kind: 'deleted', until: mark.until };
    }
    return null;
  }

  return { ensure, removeIsland, removeAccount, revokeDevice, ban, unban, blocked, subHash };
}

module.exports = { createMembers, GRANT_TTL_MS, NAME_HOLD_MS, REJOIN_WAIT_MS, ISLAND_COLORS, BAN_HIDE_REASON };
