'use strict';
// The hourly reaper (spec A3.4, B3; FR-A5, FR-A9, FR-A10, FR-C13). server.js calls runOnce every hour through
// deps.setInterval, and grantSoon() whenever an island goes (members' onIslandGone) so a freed place reaches the
// oldest waiter within the same tick instead of up to an hour later.
//
// API: createReaper(ctx) -> {runOnce(now), grant(now), grantSoon(), stop()}.
//   ctx: {db, config: {maxIslands, islandIdleDays, deviceIdleDays}, deps: {now, log}, members, touch?,
//         removeAccount?(userId, opts) (server.js's: members.removeAccount + the Google token hand-back),
//         notify?(userId, kind, data)}
//   runOnce(now = deps.now()) -> {removed, warned, granted, devicesExpired, purged: {sessions, deviceCodes, logins,
//       holds, marks, revoked, auditRows, auditIps, reports, signupIps, notices}}. First writes the RAM touches
//       (activity used since the last flush counts), then, each step on its own (a failing step is logged and the
//       next still runs; removals, warnings and revocations are one step per row, so a row that throws is skipped
//       and never stalls the rest):
//     1. db.idleIslands (at most BATCH) -> removeAccount(userId, {why: 'idle' | 'unused'}): island and account go,
//        no 'deleted' mark (a 'banned' mark is separate and stays), the name is held NAME_HOLD_MS for nobody.
//     2. unread 'removal_soon' notices of islands no longer due within WARN_MS are marked read (a visit or a send
//        reset the clock); then each island due within WARN_MS whose owner has no unread one gets a 'removal_soon'
//        notice {removalAt} (at most BATCH). The date is the one me.js shows (removalAt there).
//     3-4. grant(now): db.expireGrants (GRANT_TTL_MS), free = maxIslands - islands - active grants ->
//        db.grantOldest(free) -> an 'island_granted' notice {until} each.
//     5. db.staleDevices (deviceIdleDays unused, at most BATCH) -> members.revokeDevice each (audit 'device_revoked',
//        hook onDevicesGone: token cache, live state and view-only streams).
//     6. purges: expired sessions, expired device codes, sign-in states older than LOGIN_TTL_MS, expired name holds
//        and sub_marks, devices revoked more than REVOKED_KEEP_MS ago, audit ip after AUDIT_IP_MS and rows after
//        AUDIT_ROW_MS, resolved reports after REPORT_KEEP_MS, users.signup_ip after SIGNUP_IP_MS, read notices after
//        READ_NOTICE_KEEP_MS. Purges are not batched: an hourly run only meets about an hour's worth of rows.
//   grant(now) -> userIds granted (steps 3-4 alone). grantSoon() runs grant once in a microtask, however many islands
//   went in the current tick. stop() turns runOnce, grant and a queued grantSoon into no-ops (the db is closing).
// "Activity" of an owner is users.last_seen_at (every signed-in call), not the sign-in; of an island,
// islands.last_active_at (an accepted machine send).

const { GRANT_TTL_MS } = require('./members.js');
const { LOGIN_TTL_MS } = require('./auth.js');

const DAY = 86400000;
const BATCH = 200;
const WARN_MS = 7 * DAY;
const UNUSED_MS = 14 * DAY;
const REVOKED_KEEP_MS = 30 * DAY;
const AUDIT_ROW_MS = 180 * DAY;
const AUDIT_IP_MS = 30 * DAY;
const SIGNUP_IP_MS = 30 * DAY;
const REPORT_KEEP_MS = 180 * DAY;
const READ_NOTICE_KEEP_MS = 30 * DAY;

function createReaper(ctx) {
  const { db, config, deps } = ctx;
  const idleMs = () => config.islandIdleDays * DAY;
  let stopped = false;
  let queued = false;

  const notify = (userId, kind, data) => (ctx.notify ? ctx.notify(userId, kind, data) : db.addNotice(userId, kind,
    data, deps.now()));
  const removeAccount = (userId, opts) =>
    (ctx.removeAccount ? ctx.removeAccount(userId, opts) : ctx.members.removeAccount(userId, opts));

  function step(name, fn, fallback) {
    try { return fn(); } catch (e) {
      deps.log?.(`reaper: ${name} failed: ${(e && e.name) || 'Error'}`);
      return fallback;
    }
  }

  function grant(now = deps.now()) {
    if (stopped) return [];
    return db.tx(() => {
      db.expireGrants(now, GRANT_TTL_MS);
      const free = config.maxIslands - db.countIslands() - db.activeGrants(now, GRANT_TTL_MS);
      const ids = free > 0 ? db.grantOldest(free, now) : [];
      for (const id of ids) notify(id, 'island_granted', { until: now + GRANT_TTL_MS });
      return ids;
    });
  }

  function grantSoon() {
    if (queued || stopped) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      step('grant', () => grant());
    });
  }

  function purge(now) {
    const out = {};
    const p = (key, fn) => { out[key] = step('purge ' + key, fn, 0); };
    p('sessions', () => db.purgeSessions(now));
    p('deviceCodes', () => db.purgeDeviceCodes(now));
    p('logins', () => db.purgeLoginStates(now - LOGIN_TTL_MS));
    p('holds', () => db.purgeHolds(now));
    p('marks', () => db.purgeMarks(now));
    p('revoked', () => db.purgeRevoked(now, REVOKED_KEEP_MS));
    const audit = step('purge audit', () => db.purgeAudit(now, { rowMs: AUDIT_ROW_MS, ipMs: AUDIT_IP_MS }), {});
    out.auditRows = audit.rows || 0;
    out.auditIps = audit.ips || 0;
    p('reports', () => db.purgeReports(now, REPORT_KEEP_MS));
    p('signupIps', () => db.clearSignupIps(now - SIGNUP_IP_MS));
    p('notices', () => db.purgeNotices(now - READ_NOTICE_KEEP_MS));
    return out;
  }

  function runOnce(now = deps.now()) {
    const r = { removed: 0, warned: 0, granted: 0, devicesExpired: 0, purged: {} };
    if (stopped) return r;
    // Uses still in RAM first: a visit or a send since the last flush must count before anything is judged idle,
    // and a session used since then must not be purged on its stale expiry.
    step('touch flush', () => ctx.touch?.flush(true));
    const span = { now, idleMs: idleMs(), unusedMs: UNUSED_MS };

    for (const isl of step('idle islands', () => db.idleIslands({ ...span, limit: BATCH }), [])) {
      if (step('remove', () => removeAccount(isl.userId, { why: isl.why, ip: null }), false)) r.removed++;
    }

    // One step per row: a row that throws is logged and skipped, never rolls back or blocks the others.
    step('retire warnings', () => db.retireRemovalNotices({ ...span, warnMs: WARN_MS }));
    for (const isl of step('due islands', () => db.removalSoon({ ...span, warnMs: WARN_MS, limit: BATCH }), [])) {
      if (step('warn', () => notify(isl.userId, 'removal_soon', { removalAt: isl.removalAt }), null) != null) {
        r.warned++;
      }
    }

    r.granted = step('grant', () => grant(now), []).length;

    const deviceMs = config.deviceIdleDays * DAY;
    for (const d of step('stale devices', () => db.staleDevices({ now, idleMs: deviceMs, limit: BATCH }), [])) {
      if (step('revoke', () => ctx.members.revokeDevice(d.id, d.islandId, { actorId: null, ip: null }), false)) {
        r.devicesExpired++;
      }
    }

    r.purged = purge(now);
    return r;
  }

  function stop() {
    stopped = true;
  }

  return { runOnce, grant, grantSoon, stop };
}

module.exports = {
  createReaper, BATCH, WARN_MS, UNUSED_MS, REVOKED_KEEP_MS, AUDIT_ROW_MS, AUDIT_IP_MS, SIGNUP_IP_MS, REPORT_KEEP_MS,
  READ_NOTICE_KEEP_MS,
};
