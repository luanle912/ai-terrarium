'use strict';
// The hub's SQLite store (node:sqlite), GĐ6 schema (spec B2). Every SQLite access in the hub goes through this file.
// The schema is made fresh at SCHEMA_VERSION (PRAGMA user_version): there is no migration from the
// phase 1-3 hub's file, and openData refuses such a file (and any file newer than this hub) instead of touching it.
// One step is migrated in place: 10 -> 11 adds users.email_authoritative (1 for the existing @gmail.com and
// @googlemail.com rows).
// Secrets (session tokens, device tokens, device codes) are stored as SHA-256 hashes by the CALLER, and
// account_secret_enc / refresh_enc are sealed by the caller (AAD 'acct:' + google_sub for the account secret);
// this layer only stores what it is given. Agent state is never written here.
//
// API: openData(dbPath) -> db, SCHEMA_VERSION.
//   db.tx(fn)                         fn() inside BEGIN IMMEDIATE ... COMMIT (ROLLBACK on throw), returns fn's value;
//                                     a nested tx is a SAVEPOINT. fn must be synchronous.
//   db.afterCommit(fn)                fn() once the OUTERMOST tx commits (now, outside a tx); dropped when the level
//                                     that queued it rolls back. All run; the first throw is rethrown afterwards.
//   islands:  createIsland({id, userId, name, nameKey, color, now}) -> island (throws code 'name_taken' |
//             'id_taken' | 'has_island'), getIsland(id), getIslandByUser(userId), nameInUse(nameKey) -> bool,
//             listIslands() (each row with its layout's rev, 0 when none), countIslands(),
//             renameIsland({id, name, nameKey, day, maxPerDay}) -> 'ok' | 'taken' | 'limit' | 'missing',
//             setIslandColor(id, c),
//             setHidden(id, at | null, reason), setPrivate(id, at | null), markPaired(id), touchIslands([{id, at}]),
//             deleteIsland(id) -> bool, idleIslands({now, idleMs, unusedMs, limit}) -> [{id, userId, why}],
//             removalSoon({now, idleMs, unusedMs, warnMs, limit}) -> [{id, userId, removalAt}] (not yet warned; due
//             after now, within warnMs: an overdue island is removed, not warned),
//             retireRemovalNotices({now, idleMs, unusedMs, warnMs}) -> number,
//             findIslands(q, {after, limit}), setIslandName({id, name, nameKey}) -> 'ok' | 'taken' | 'gone' (an
//             admin rename: the owner's daily count is not touched),
//             adminIslands({q, before, limit}) -> [island + owner_email, devices] newest id first (id < before)
//   devices:  createDevice({id, islandId, name, os, connectorVer, tokenHash, viewTokenHash, now}) -> device,
//             getDeviceByTokenHash(h), getDeviceByViewTokenHash(h), listDevices(islandId), countDevices(islandId)
//             (these four skip revoked devices), renameDevice(id, islandId, name) -> bool, setVendors(id, csv),
//             touchDevices([{id, at}]), revokeDevice(id, islandId, now) -> bool,
//             staleDevices({now, idleMs, limit}) -> [{id, islandId}], purgeRevoked(now, keepMs) -> number
//   codes:    createDeviceCode({codeHash, userCode, name, os, connectorVer, now, expiresAt, ip}),
//             getDeviceCodeByHash(h), getDeviceCodeByUserCode(c), approveDeviceCode(h, userId, now, name?) -> bool
//             (name: the device's name, given by the approval),
//             denyDeviceCode(h) -> bool, touchDeviceCodePoll(h, now) -> bool, deleteDeviceCode(h) -> bool,
//             deleteDeviceCodesForUser(userId) -> number (codes that user approved), purgeDeviceCodes(now) -> number,
//             approvedDeviceCodes(userId, now) -> [{name, os, connector_ver, created_at, expires_at}] (approved by that
//             user, not collected yet, not expired; oldest first, at most 5)
//   waitlist: joinWaitlist(userId, now), waitPosition(userId) -> number (0 = granted) | null, ungrantedWaiters(),
//             activeGrants(now, ttlMs), grantOldest(n, now) -> userId[], takeGrant(userId, now, ttlMs) -> bool,
//             expireGrants(now, ttlMs) -> userId[], leaveWaitlist(userId) -> bool, grantUser(userId, now)
//   users:    createUser({googleSub, email, accountSecretEnc, ip, now, authoritative}) -> user, getUserBySub(sub),
//             getUserById(id), touchUsers([{id, at}]), setEmail(id, email, authoritative), deleteUser(id) -> bool,
//             signupsFromIp(ip, sinceMs) -> number, clearSignupIps(before) -> number,
//             findUsers(q, {after, limit}) -> user[], setRefresh(userId, enc), markChecked(userId, now),
//             adminUsers({q, before, limit}) -> [user + island_id, island_name, island_hidden_at, waiting] by id desc,
//             markCheckFailed(userId, now) -> {failSince}, setCheckWarned(userId, now),
//             usersDueForCheck(now, staleMs) -> user[]
//   marks:    setMark(subHash, kind, {reason, at, until}), getMark(subHash) -> mark | undefined,
//             clearMark(subHash, kind) -> bool, purgeMarks(now) -> number
//   sessions: createSession({tokenHash, userId, csrf, now, expiresAt}), getSession(tokenHash),
//             touchSessions([{tokenHash, lastSeenAt, expiresAt}]), deleteSession(tokenHash) -> bool,
//             deleteSessionsForUser(userId) -> number, sessionTokensForUser(userId) -> string[],
//             deleteAllSessions() -> number, purgeSessions(now) -> number
//   login:    createLoginState({state, nonce, verifier, consent, now}), takeLoginState(state) -> row | undefined,
//             purgeLoginStates(before) -> number
//   names:    seedPool(names) -> number added (a name whose key is already there is skipped), poolSize() -> number,
//             pickFreeName(random = Math.random) -> {name, nameKey} | null (a pool name whose key is in neither
//             islands nor name_holds, picked uniformly with random() in [0, 1)),
//             holdName(nameKey, until, holder) (holder: opaque string or null; replaces an earlier hold),
//             isHeld(nameKey, now, exceptHolder) -> bool (false once until <= now, or when holder === exceptHolder),
//             purgeHolds(now) -> number
//   notices:  addNotice(userId, kind, data, now) -> id | null (null: no such user; data is stored as JSON),
//             listNotices(userId, {limit = 20}) -> unread [{id, kind, data, at}] newest first,
//             readNotices(userId, ids, now) -> number marked read (another user's ids change nothing),
//             purgeNotices(before) -> number (read notices read before `before`)
//   reports:  addReport({islandId, reporterId, reason, note, day, now}) -> 'ok' | 'dup' (one per island, reporter and
//             UTC day), hasReport(islandId, reporterId, day) -> bool, reportsBy(reporterId, day) -> number,
//             listReports({open, before, limit}) -> [report + island_name] newest first,
//             resolveReport(id, adminId, now) -> bool (open ones only), purgeReports(now, keepMs) -> number,
//             resolveIslandReports(islandId, adminId, now) -> ids of the island's open reports, now resolved
//             (resolved reports older than keepMs)
//   Admin lists (adminIslands, adminUsers, listReports) take at most 200 rows a page (limit clamped to 1..200).
//   layout:   layoutInfo(islandId) -> {rev, built} (rev 0 / built false when the island has no saved layout)
//             getLayout(islandId) -> {rev, doc, savedAt} | null (null: rev 0, the default; doc null: back to the default),
//             getPrevLayout(islandId) -> {rev, doc, savedAt} | null (the version the last save replaced; savedAt is when
//             it was replaced, the table keeps no older time),
//             putLayout({islandId, baseRev, doc, now, tab, lockMs}) -> {ok: true, rev} | {ok: false, rev} (another save
//             landed first) | {ok: false, rev, held: {tab, at}} (only when tab and lockMs are given: another tab's draft
//             is fresher than lockMs; nothing is written). A win keeps the old current as prev, rev = baseRev + 1,
//             and drops the island's draft. doc null saves "back to the default" (rev still counts up).
//             getDraft(islandId) -> {baseRev, doc, tab, at} | null,
//             putDraft({islandId, baseRev, doc, tab, now, take, lockMs}) -> {ok: true, at} | {held: {tab, at}} (another
//             tab's draft is fresher than lockMs and take is false) | {stale: true, rev} (baseRev is not the rev),
//             touchDraft(islandId, tab, now) -> bool (the holder's draft only),
//             dropDraft(islandId, tab, {now, lockMs}?) -> 'ok' | 'held' | 'none' (given now and lockMs, another
//             tab's draft no fresher than lockMs is dropped too).
//             Freshness is now - at < lockMs.
//   audit:    addAudit({at, actorId, action, target, ip, detail}), listAudit({before, limit}) -> row[],
//             purgeAudit(now, {rowMs, ipMs}) -> {rows, ips}
//   close()

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { nameKey } = require('./names.js');

const SCHEMA_VERSION = 11;

// Spec B2, with the plan's changes: users has refresh_enc / checked_at / check_fail_since / check_warned_at
// (domain-restricted hubs), account_secret_enc's AAD is 'acct:' || google_sub, layouts and layout_drafts exist
// from the start (GĐ6b), name_holds has holder, and login_states keeps consent (the prompt=consent retry of a
// domain-restricted hub).
const SCHEMA = `
-- Admin role is NOT stored here: it comes from HUB_OWNER_EMAILS on each request.
CREATE TABLE users (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,   -- ids are never reused (audit, AAD)
  google_sub         TEXT    NOT NULL UNIQUE,
  email              TEXT    NOT NULL,          -- only the hub and admins see it
  account_secret_enc BLOB    NOT NULL,          -- AES-256-GCM with HUB_SECRET_KEY, AAD = 'acct:' || google_sub
  signup_ip          TEXT,                      -- cleared after 30 days
  created_at         INTEGER NOT NULL,
  last_seen_at       INTEGER NOT NULL,          -- last signed-in call to the hub (written in batches)
  refresh_enc        TEXT,                      -- domain-restricted hub only: sealed Google refresh token
  checked_at         INTEGER,
  check_fail_since   INTEGER,
  check_warned_at    INTEGER,                   -- domain check failing: admins warned once (cleared on success)
  email_authoritative INTEGER NOT NULL DEFAULT 0 -- 1: Google vouches for email (Gmail or hd = its domain)
) STRICT;

-- Marks by Google account, kept after the users row is gone. Key = HMAC(HUB_SECRET_KEY, google_sub).
CREATE TABLE sub_marks (
  sub_hash TEXT    PRIMARY KEY,
  kind     TEXT    NOT NULL CHECK (kind IN ('banned','deleted')),
  reason   TEXT,
  at       INTEGER NOT NULL,
  until    INTEGER                              -- 'deleted': end of the rejoin wait; 'banned': NULL = until lifted
) STRICT;

CREATE TABLE islands (
  id             TEXT    PRIMARY KEY,
  user_id        INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name           TEXT    NOT NULL,
  name_key       TEXT    NOT NULL UNIQUE,
  color          TEXT    NOT NULL,
  hidden_at      INTEGER,
  hidden_reason  TEXT,
  private_at     INTEGER,
  paired_once    INTEGER NOT NULL DEFAULT 0,
  created_at     INTEGER NOT NULL,
  last_active_at INTEGER NOT NULL,
  rename_day     INTEGER NOT NULL DEFAULT 0,
  rename_count   INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX islands_last_active ON islands(last_active_at);

CREATE TABLE name_pool (
  name_key TEXT PRIMARY KEY,
  name     TEXT NOT NULL
) STRICT;

-- A dropped name nobody else can take until it expires; holder (hash of the old owner's Google account, NULL once
-- that account is deleted) may take it back.
CREATE TABLE name_holds (
  name_key TEXT    PRIMARY KEY,
  until    INTEGER NOT NULL,
  holder   TEXT
) STRICT;

CREATE TABLE layouts (
  island_id TEXT    PRIMARY KEY REFERENCES islands(id) ON DELETE CASCADE,
  rev       INTEGER NOT NULL,
  doc       TEXT,
  prev_rev  INTEGER,
  prev_doc  TEXT,
  saved_at  INTEGER NOT NULL
) STRICT;

CREATE TABLE layout_drafts (
  island_id TEXT    PRIMARY KEY REFERENCES islands(id) ON DELETE CASCADE,
  base_rev  INTEGER NOT NULL,
  doc       TEXT    NOT NULL,
  tab       TEXT    NOT NULL,
  at        INTEGER NOT NULL
) STRICT;

CREATE TABLE devices (
  id              TEXT    PRIMARY KEY,
  island_id       TEXT    NOT NULL REFERENCES islands(id) ON DELETE CASCADE,
  name            TEXT    NOT NULL,
  os              TEXT    NOT NULL CHECK (os IN ('macos','windows','linux','other')),
  connector_ver   TEXT    NOT NULL,
  vendors         TEXT    NOT NULL DEFAULT '',
  token_hash      TEXT    NOT NULL UNIQUE,
  view_token_hash TEXT    UNIQUE,
  created_at      INTEGER NOT NULL,
  last_used_at    INTEGER,
  revoked_at      INTEGER
) STRICT;
CREATE INDEX devices_island ON devices(island_id);

CREATE TABLE device_codes (
  code_hash        TEXT    PRIMARY KEY,
  user_code        TEXT    NOT NULL UNIQUE,
  name             TEXT    NOT NULL,
  os               TEXT    NOT NULL,
  connector_ver    TEXT    NOT NULL,
  ip               TEXT,
  created_at       INTEGER NOT NULL,
  expires_at       INTEGER NOT NULL,
  approved_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  denied           INTEGER NOT NULL DEFAULT 0,
  last_poll_at     INTEGER
) STRICT;

CREATE TABLE sessions (
  token_hash   TEXT    PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf         TEXT    NOT NULL,
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL
) STRICT;
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE login_states (
  state      TEXT    PRIMARY KEY,
  nonce      TEXT    NOT NULL,
  verifier   TEXT    NOT NULL,
  consent    INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
) STRICT;

CREATE TABLE waitlist (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  joined_at  INTEGER NOT NULL,
  granted_at INTEGER
) STRICT;
CREATE INDEX waitlist_joined ON waitlist(joined_at);

CREATE TABLE reports (
  id          INTEGER PRIMARY KEY,
  island_id   TEXT    NOT NULL REFERENCES islands(id) ON DELETE CASCADE,
  reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason      TEXT    NOT NULL CHECK (reason IN ('name','sign','abuse','other')),
  note        TEXT,
  day         INTEGER NOT NULL,
  created_at  INTEGER NOT NULL,
  resolved_at INTEGER,
  resolved_by INTEGER,
  UNIQUE (island_id, reporter_id, day)
) STRICT;
CREATE INDEX reports_open ON reports(resolved_at, created_at);

CREATE TABLE notices (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT    NOT NULL CHECK (kind IN ('device_added','removal_soon','island_hidden','island_unhidden',
                                          'island_renamed','island_deleted','island_granted')),
  data       TEXT,
  created_at INTEGER NOT NULL,
  read_at    INTEGER
) STRICT;
CREATE INDEX notices_user ON notices(user_id, read_at);

-- No foreign keys: rows outlive deleted accounts. Never holds tokens or codes.
CREATE TABLE audit (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  at       INTEGER NOT NULL,
  actor_id INTEGER,
  action   TEXT    NOT NULL,
  target   TEXT,
  ip       TEXT,
  detail   TEXT
) STRICT;
CREATE INDEX audit_at ON audit(at);
`;

// Fresh file -> make the schema. A version-11 file -> use it; a version-10 file -> add email_authoritative. Anything
// else is refused before it is changed.
function prepareSchema(raw) {
  const version = raw.prepare('PRAGMA user_version').get().user_version;
  if (version > SCHEMA_VERSION) {
    throw new Error(`hub database schema ${version} is newer than this hub (${SCHEMA_VERSION}); run a newer hub`);
  }
  if (version === SCHEMA_VERSION) return;
  if (version === 10) {
    return inTx(raw, `ALTER TABLE users ADD COLUMN email_authoritative INTEGER NOT NULL DEFAULT 0;
      UPDATE users SET email_authoritative=1 WHERE email LIKE '%@gmail.com' OR email LIKE '%@googlemail.com';
      PRAGMA user_version = ${SCHEMA_VERSION};`);
  }
  const objects = raw.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").get().n;
  if (version !== 0 || objects > 0) {
    throw new Error(`old hub database (schema ${version}): this hub does not migrate it; ` +
      'move the file away or set HUB_DB to a new path to start fresh');
  }
  inTx(raw, `${SCHEMA}\nPRAGMA user_version = ${SCHEMA_VERSION};`);
}
function inTx(raw, sql) {
  raw.exec('BEGIN IMMEDIATE');
  try {
    raw.exec(sql);
    raw.exec('COMMIT');
  } catch (e) {
    try { raw.exec('ROLLBACK'); } catch { /* nothing to roll back */ }
    throw e;
  }
}

function openData(dbPath) {
  const onDisk = dbPath !== ':memory:';
  if (onDisk) {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true, mode: 0o700 });
    fs.closeSync(fs.openSync(dbPath, 'a', 0o600)); // create with 0600 before SQLite touches it
    fs.chmodSync(dbPath, 0o600);
  }
  const raw = new DatabaseSync(dbPath);
  try {
    raw.exec('PRAGMA busy_timeout=5000');
    prepareSchema(raw); // before journal_mode: a refused file is left exactly as it was
    raw.exec('PRAGMA journal_mode=WAL');
    raw.exec('PRAGMA foreign_keys=ON');
    raw.exec('PRAGMA synchronous=FULL');
  } catch (e) {
    try { raw.close(); } catch { /* already closed */ }
    throw e;
  }
  if (onDisk) {
    for (const suffix of ['', '-wal', '-shm']) {
      try { fs.chmodSync(dbPath + suffix, 0o600); } catch { /* may not exist */ }
    }
  }

  // Each SQL text is prepared once and reused (every query here is a fixed string).
  const stmts = new Map();
  const q = (sql) => {
    let s = stmts.get(sql);
    if (!s) stmts.set(sql, (s = raw.prepare(sql)));
    return s;
  };
  const run = (sql, ...p) => q(sql).run(...p);
  const get = (sql, ...p) => q(sql).get(...p);
  const all = (sql, ...p) => q(sql).all(...p);

  let depth = 0; // open tx levels; level > 1 is a SAVEPOINT
  const pending = []; // afterCommit callbacks, one array per open level
  function tx(fn) {
    const sp = depth > 0 ? `tx_${depth}` : null;
    raw.exec(sp ? `SAVEPOINT ${sp}` : 'BEGIN IMMEDIATE');
    depth++;
    pending.push([]);
    let value;
    try {
      value = fn();
      if (value && typeof value.then === 'function') throw new Error('db.tx callback must be synchronous');
      raw.exec(sp ? `RELEASE ${sp}` : 'COMMIT');
    } catch (e) {
      try {
        if (sp) { raw.exec(`ROLLBACK TO ${sp}`); raw.exec(`RELEASE ${sp}`); } else raw.exec('ROLLBACK');
      } catch { /* nothing to roll back */ }
      pending.pop(); // a rolled-back level's callbacks never run
      throw e;
    } finally {
      depth--;
    }
    const mine = pending.pop();
    if (sp) pending[pending.length - 1].push(...mine); // they wait for the outer level
    else runCallbacks(mine);
    return value;
  }
  // Every callback runs; the first error (if any) is thrown afterwards. The data is committed by then.
  function runCallbacks(fns) {
    let first = null;
    for (const f of fns) {
      try { f(); } catch (e) { first ??= e; }
    }
    if (first) throw first;
  }
  function afterCommit(fn) {
    if (depth === 0) runCallbacks([fn]);
    else pending[pending.length - 1].push(fn);
  }

  // A UNIQUE / PRIMARY KEY failure on islands -> an Error with a code the caller can act on.
  function islandClash(e) {
    const m = String(e && e.message);
    const code = /islands\.name_key/.test(m) ? 'name_taken' : /islands\.user_id/.test(m) ? 'has_island'
      : /islands\.id/.test(m) ? 'id_taken' : null;
    if (!code) return e;
    const err = new Error(code);
    err.code = code;
    return err;
  }
  const clampLimit = (n) => Math.max(1, Math.min(200, Math.trunc(Number(n)) || 50));
  const likeOf = (s) => '%' + s.replace(/[\\%_]/g, '\\$&') + '%'; // LIKE wildcards in s match themselves
  const UNUSED_LAYOUT = 'NOT EXISTS (SELECT 1 FROM layouts l WHERE l.island_id=i.id AND l.doc IS NOT NULL)';
  // When the reaper removes an island (the mirror of idleIslands: removed once this is < now). Params: idleMs,
  // unusedMs, idleMs.
  const REMOVAL_AT = `CASE WHEN i.paired_once=0 AND ${UNUSED_LAYOUT}
      THEN MIN(MAX(i.last_active_at, u.last_seen_at) + ?, MAX(i.created_at, u.last_seen_at) + ?)
      ELSE MAX(i.last_active_at, u.last_seen_at) + ? END`;
  const REMOVALS = `SELECT i.id, i.user_id AS userId, ${REMOVAL_AT} AS removalAt
                       FROM islands i JOIN users u ON u.id=i.user_id`;

  const db = {
    raw,
    tx,
    afterCommit,

    // users
    createUser({ googleSub, email, accountSecretEnc, ip = null, now, authoritative = false }) {
      const r = run(`INSERT INTO users(google_sub, email, account_secret_enc, signup_ip, created_at, last_seen_at,
                     email_authoritative) VALUES(?,?,?,?,?,?,?)`, googleSub, email, accountSecretEnc, ip, now, now,
      authoritative ? 1 : 0);
      return get('SELECT * FROM users WHERE id=?', r.lastInsertRowid);
    },
    getUserBySub: (googleSub) => get('SELECT * FROM users WHERE google_sub=?', googleSub),
    getUserById: (id) => get('SELECT * FROM users WHERE id=?', id),
    // Batched last_seen_at writes (B3); never moves a time backwards.
    touchUsers(rows) {
      tx(() => {
        for (const { id, at } of rows) run('UPDATE users SET last_seen_at=MAX(last_seen_at, ?) WHERE id=?', at, id);
      });
    },
    setEmail: (id, email, authoritative = false) =>
      run('UPDATE users SET email=?, email_authoritative=? WHERE id=?', email, authoritative ? 1 : 0, id).changes > 0,
    // Sessions, notices, waitlist row and island (with its devices, layouts, reports) go with it by ON DELETE CASCADE.
    deleteUser: (id) => run('DELETE FROM users WHERE id=?', id).changes > 0,
    signupsFromIp: (ip, sinceMs) =>
      get('SELECT COUNT(*) AS n FROM users WHERE signup_ip=? AND created_at >= ?', ip, sinceMs).n,
    // The sign-up IP is kept only as long as the per-IP sign-up limit and abuse checks need it.
    clearSignupIps: (before) =>
      run('UPDATE users SET signup_ip=NULL WHERE signup_ip IS NOT NULL AND created_at < ?', before).changes,
    // Admin search: email contains q (case-insensitive, wildcards literal) or id equals q; paged by id.
    findUsers(text, { after = 0, limit = 50 } = {}) {
      const s = String(text ?? '').trim();
      const like = '%' + s.replace(/[\\%_]/g, '\\$&') + '%';
      const id = /^\d+$/.test(s) ? Number(s) : -1;
      const n = Math.max(1, Math.min(200, limit | 0 || 50));
      return all(`SELECT * FROM users WHERE id > ? AND (email LIKE ? ESCAPE '\\' OR id = ?) ORDER BY id LIMIT ?`,
        after, like, id, n);
    },
    // Admin list: email contains q (wildcards literal) or id equals q, with or without an island; newest first.
    adminUsers({ q = '', before = null, limit = 50 } = {}) {
      const s = String(q ?? '').trim();
      const id = /^\d+$/.test(s) ? Number(s) : -1;
      return all(`SELECT u.*, i.id AS island_id, i.name AS island_name, i.hidden_at AS island_hidden_at,
                         w.user_id IS NOT NULL AS waiting
                    FROM users u LEFT JOIN islands i ON i.user_id=u.id LEFT JOIN waitlist w ON w.user_id=u.id
                   WHERE u.id < ? AND (u.email LIKE ? ESCAPE '\\' OR u.id = ?)
                   ORDER BY u.id DESC LIMIT ?`,
      before ?? Number.MAX_SAFE_INTEGER, likeOf(s.toLowerCase()), id, clampLimit(limit));
    },
    setRefresh: (userId, enc) => run('UPDATE users SET refresh_enc=? WHERE id=?', enc, userId).changes > 0,
    markChecked: (userId, now) =>
      run('UPDATE users SET checked_at=?, check_fail_since=NULL, check_warned_at=NULL WHERE id=?', now, userId)
        .changes > 0,
    // Keeps the first failure time while failures continue; returns it.
    markCheckFailed(userId, now) {
      run('UPDATE users SET check_fail_since=COALESCE(check_fail_since, ?) WHERE id=?', now, userId);
      return { failSince: get('SELECT check_fail_since FROM users WHERE id=?', userId)?.check_fail_since };
    },
    setCheckWarned: (userId, now) => run('UPDATE users SET check_warned_at=? WHERE id=?', now, userId).changes > 0,
    // Users with a refresh token, last checked before now-staleMs (or never), who still have an unrevoked device
    // or an unexpired session. Bans live in sub_marks (keyed by HMAC), so the caller skips banned users.
    usersDueForCheck: (now, staleMs) => all(
      `SELECT * FROM users u WHERE u.refresh_enc IS NOT NULL
         AND (u.checked_at IS NULL OR u.checked_at < ?)
         AND (EXISTS (SELECT 1 FROM islands i JOIN devices d ON d.island_id=i.id
                      WHERE i.user_id=u.id AND d.revoked_at IS NULL)
              OR EXISTS (SELECT 1 FROM sessions s WHERE s.user_id=u.id AND s.expires_at > ?))
       ORDER BY u.id`, now - staleMs, now),

    // sub_marks: one mark per Google account; setting a mark replaces the previous one.
    setMark(subHash, kind, { reason = null, at, until = null }) {
      run(`INSERT INTO sub_marks(sub_hash, kind, reason, at, until) VALUES(?,?,?,?,?)
           ON CONFLICT(sub_hash) DO UPDATE SET kind=excluded.kind, reason=excluded.reason, at=excluded.at,
             until=excluded.until`, subHash, kind, reason, at, until);
    },
    getMark: (subHash) => get('SELECT * FROM sub_marks WHERE sub_hash=?', subHash),
    clearMark: (subHash, kind) => run('DELETE FROM sub_marks WHERE sub_hash=? AND kind=?', subHash, kind).changes > 0,
    // Marks with an end date that has passed; a ban without one stays.
    purgeMarks: (now) => run('DELETE FROM sub_marks WHERE until IS NOT NULL AND until <= ?', now).changes,

    // sessions (token_hash = SHA-256 of the cookie token)
    createSession({ tokenHash, userId, csrf, now, expiresAt }) {
      run(`INSERT INTO sessions(token_hash, user_id, csrf, created_at, last_seen_at, expires_at)
           VALUES(?,?,?,?,?,?)`, tokenHash, userId, csrf, now, now, expiresAt);
    },
    getSession: (tokenHash) => get('SELECT * FROM sessions WHERE token_hash=?', tokenHash),
    // Batched writes of the RAM touch values (B3).
    touchSessions(rows) {
      tx(() => {
        for (const { tokenHash, lastSeenAt, expiresAt } of rows) {
          run('UPDATE sessions SET last_seen_at=?, expires_at=? WHERE token_hash=?', lastSeenAt, expiresAt, tokenHash);
        }
      });
    },
    deleteSession: (tokenHash) => run('DELETE FROM sessions WHERE token_hash=?', tokenHash).changes > 0,
    deleteSessionsForUser: (userId) => run('DELETE FROM sessions WHERE user_id=?', userId).changes,
    sessionTokensForUser: (userId) =>
      all('SELECT token_hash FROM sessions WHERE user_id=?', userId).map((r) => r.token_hash),
    deleteAllSessions: () => run('DELETE FROM sessions').changes,
    purgeSessions: (now) => run('DELETE FROM sessions WHERE expires_at <= ?', now).changes,

    // login_states (OIDC state/nonce/PKCE verifier; consent marks the prompt=consent retry)
    createLoginState({ state, nonce, verifier, consent = 0, now }) {
      run('INSERT INTO login_states(state, nonce, verifier, consent, created_at) VALUES(?,?,?,?,?)',
        state, nonce, verifier, consent, now);
    },
    // One-shot: returns the row and deletes it (undefined when unknown or already used).
    takeLoginState(state) {
      const row = get('SELECT * FROM login_states WHERE state=?', state);
      if (row) run('DELETE FROM login_states WHERE state=?', state);
      return row;
    },
    // Abandoned sign-ins: rows made before `before`.
    purgeLoginStates: (before) => run('DELETE FROM login_states WHERE created_at < ?', before).changes,

    // names (spec B3). pickFreeName ignores a hold's date: purgeHolds runs first (the reaper) to free old holds.
    seedPool(names) {
      return tx(() => {
        let added = 0;
        for (const name of names) {
          added += run('INSERT OR IGNORE INTO name_pool(name_key, name) VALUES(?,?)', nameKey(name), name).changes;
        }
        return added;
      });
    },
    poolSize: () => get('SELECT COUNT(*) AS n FROM name_pool').n,
    pickFreeName(random = Math.random) {
      const FREE = `FROM name_pool p WHERE NOT EXISTS (SELECT 1 FROM islands i WHERE i.name_key=p.name_key)
                      AND NOT EXISTS (SELECT 1 FROM name_holds h WHERE h.name_key=p.name_key)`;
      return tx(() => {
        const n = get(`SELECT COUNT(*) AS n ${FREE}`).n;
        if (n === 0) return null;
        const at = Math.min(n - 1, Math.max(0, Math.floor(random() * n) || 0));
        const row = get(`SELECT p.name, p.name_key ${FREE} ORDER BY p.name_key LIMIT 1 OFFSET ?`, at);
        return { name: row.name, nameKey: row.name_key };
      });
    },
    holdName(key, until, holder = null) {
      run(`INSERT INTO name_holds(name_key, until, holder) VALUES(?,?,?)
           ON CONFLICT(name_key) DO UPDATE SET until=excluded.until, holder=excluded.holder`, key, until, holder);
    },
    isHeld(key, now, exceptHolder = null) {
      const h = get('SELECT until, holder FROM name_holds WHERE name_key=?', key);
      if (!h || h.until <= now) return false;
      return !(exceptHolder != null && h.holder === exceptHolder);
    },
    purgeHolds: (now) => run('DELETE FROM name_holds WHERE until <= ?', now).changes,

    // islands (one per user: islands.user_id is UNIQUE; name_key UNIQUE catches a racing rename or create)
    createIsland({ id, userId, name, nameKey: key, color, now }) {
      try {
        run(`INSERT INTO islands(id, user_id, name, name_key, color, created_at, last_active_at)
             VALUES(?,?,?,?,?,?,?)`, id, userId, name, key, color, now, now);
      } catch (e) { throw islandClash(e); }
      return get('SELECT * FROM islands WHERE id=?', id);
    },
    getIsland: (id) => get('SELECT * FROM islands WHERE id=?', id),
    getIslandByUser: (userId) => get('SELECT * FROM islands WHERE user_id=?', userId),
    nameInUse: (key) => !!get('SELECT 1 AS x FROM islands WHERE name_key=?', key),
    // every island with its layout's rev (0 without a saved layout), for live.load at start
    listIslands: () => all(`SELECT i.*, COALESCE(l.rev, 0) AS rev FROM islands i
      LEFT JOIN layouts l ON l.island_id = i.id ORDER BY i.created_at, i.id`),
    countIslands: () => get('SELECT COUNT(*) AS n FROM islands').n,
    // day: the UTC day number of now. The caller checks format, banned words and name_holds first, and holds the
    // old name afterwards. A refused rename ('taken' | 'limit') changes nothing and does not count.
    renameIsland({ id, name, nameKey: key, day, maxPerDay }) {
      return tx(() => {
        const row = get('SELECT rename_day, rename_count FROM islands WHERE id=?', id);
        if (!row) return 'missing';
        const used = row.rename_day === day ? row.rename_count : 0;
        if (used >= maxPerDay) return 'limit';
        try {
          run('UPDATE islands SET name=?, name_key=?, rename_day=?, rename_count=? WHERE id=?',
            name, key, day, used + 1, id);
        } catch (e) {
          if (islandClash(e).code === 'name_taken') return 'taken';
          throw e;
        }
        return 'ok';
      });
    },
    setIslandName({ id, name, nameKey: key }) {
      try {
        return run('UPDATE islands SET name=?, name_key=? WHERE id=?', name, key, id).changes > 0 ? 'ok' : 'gone';
      } catch (e) {
        if (islandClash(e).code === 'name_taken') return 'taken';
        throw e;
      }
    },
    setIslandColor: (id, color) => run('UPDATE islands SET color=? WHERE id=?', color, id).changes > 0,
    // at = null shows the island again (and clears the reason).
    setHidden: (id, at, reason = null) =>
      run('UPDATE islands SET hidden_at=?, hidden_reason=? WHERE id=?', at, at == null ? null : reason, id).changes > 0,
    setPrivate: (id, at) => run('UPDATE islands SET private_at=? WHERE id=?', at, id).changes > 0,
    markPaired: (id) => run('UPDATE islands SET paired_once=1 WHERE id=?', id).changes > 0,
    // Batched last_active_at writes (B3); never moves a time backwards.
    touchIslands(rows) {
      tx(() => {
        for (const { id, at } of rows) {
          run('UPDATE islands SET last_active_at=MAX(last_active_at, ?) WHERE id=?', at, id);
        }
      });
    },
    // Devices, layouts, drafts and reports go with it (ON DELETE CASCADE). Only members.removeIsland calls this.
    deleteIsland: (id) => run('DELETE FROM islands WHERE id=?', id).changes > 0,
    // Reaper (A3.4): 'idle' = no machine sent and the owner made no signed-in call for idleMs; 'unused' = never
    // paired, layout still the default, island older than unusedMs and the owner not seen for unusedMs.
    // 'idle' wins when both apply. Oldest activity first.
    idleIslands({ now, idleMs, unusedMs, limit = 200 }) {
      const idleAt = now - idleMs;
      const unusedAt = now - unusedMs;
      return all(
        `SELECT i.id, i.user_id AS userId,
                CASE WHEN i.last_active_at < ? AND u.last_seen_at < ? THEN 'idle' ELSE 'unused' END AS why
           FROM islands i JOIN users u ON u.id=i.user_id
          WHERE (i.last_active_at < ? AND u.last_seen_at < ?)
             OR (i.paired_once=0 AND ${UNUSED_LAYOUT} AND u.last_seen_at < ? AND i.created_at < ?)
          ORDER BY i.last_active_at, i.id LIMIT ?`,
        idleAt, idleAt, idleAt, idleAt, unusedAt, unusedAt, Math.max(1, limit | 0)).map((r) => ({ ...r }));
    },
    // Reaper warning (FR-A10): islands removed by idleIslands at or before now + warnMs whose owner has no unread
    // 'removal_soon' notice; soonest first.
    removalSoon({ now, idleMs, unusedMs, warnMs, limit = 200 }) {
      return all(
        `SELECT r.id, r.userId, r.removalAt FROM (${REMOVALS}) r
          WHERE r.removalAt > ? AND r.removalAt <= ? AND NOT EXISTS (SELECT 1 FROM notices n
                  WHERE n.user_id=r.userId AND n.kind='removal_soon' AND n.read_at IS NULL)
          ORDER BY r.removalAt, r.id LIMIT ?`,
        idleMs, unusedMs, idleMs, now, now + warnMs, Math.max(1, limit | 0)).map((r) => ({ ...r }));
    },
    // Marks read every unread 'removal_soon' notice whose owner's island is no longer due within warnMs (a visit or a
    // send reset the clock) or is gone, so the next approach warns afresh. -> number marked
    retireRemovalNotices({ now, idleMs, unusedMs, warnMs }) {
      return run(
        `UPDATE notices SET read_at=? WHERE kind='removal_soon' AND read_at IS NULL
            AND user_id NOT IN (SELECT r.userId FROM (${REMOVALS}) r WHERE r.removalAt <= ?)`,
        now, idleMs, unusedMs, idleMs, now + warnMs).changes;
    },
    // Admin search: name contains q (compared by name key, wildcards literal) or id equals q; paged by id.
    findIslands(text, { after = '', limit = 50 } = {}) {
      const s = String(text ?? '').trim();
      const like = '%' + nameKey(s).replace(/[\\%_]/g, '\\$&') + '%';
      const n = Math.max(1, Math.min(200, limit | 0 || 50));
      return all(`SELECT * FROM islands WHERE id > ? AND (name_key LIKE ? ESCAPE '\\' OR id = ?) ORDER BY id LIMIT ?`,
        after, like, s, n);
    },

    // Admin list: name key or owner email contains q (wildcards literal), or id equals q; newest id first.
    adminIslands({ q = '', before = null, limit = 50 } = {}) {
      const s = String(q ?? '').trim();
      return all(`SELECT i.*, u.email AS owner_email,
                         (SELECT COUNT(*) FROM devices d WHERE d.island_id=i.id AND d.revoked_at IS NULL) AS devices
                    FROM islands i JOIN users u ON u.id=i.user_id
                   WHERE i.id < ? AND (i.name_key LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\' OR i.id = ?)
                   ORDER BY i.id DESC LIMIT ?`,
      before ?? '￿', likeOf(nameKey(s)), likeOf(s.toLowerCase()), s, clampLimit(limit));
    },

    // devices (token_hash / view_token_hash = SHA-256 of the tokens). The lookups and lists skip revoked devices;
    // a revoked row stays until purgeRevoked.
    createDevice({ id, islandId, name, os, connectorVer, tokenHash, viewTokenHash = null, now }) {
      run(`INSERT INTO devices(id, island_id, name, os, connector_ver, token_hash, view_token_hash, created_at)
           VALUES(?,?,?,?,?,?,?,?)`, id, islandId, name, os, connectorVer, tokenHash, viewTokenHash, now);
      return get('SELECT * FROM devices WHERE id=?', id);
    },
    getDeviceByTokenHash: (h) => get('SELECT * FROM devices WHERE token_hash=? AND revoked_at IS NULL', h),
    getDeviceByViewTokenHash: (h) => get('SELECT * FROM devices WHERE view_token_hash=? AND revoked_at IS NULL', h),
    listDevices: (islandId) =>
      all('SELECT * FROM devices WHERE island_id=? AND revoked_at IS NULL ORDER BY created_at, id', islandId),
    countDevices: (islandId) =>
      get('SELECT COUNT(*) AS n FROM devices WHERE island_id=? AND revoked_at IS NULL', islandId).n,
    renameDevice: (id, islandId, name) =>
      run('UPDATE devices SET name=? WHERE id=? AND island_id=? AND revoked_at IS NULL', name, id, islandId)
        .changes > 0,
    setVendors: (id, csv) => run('UPDATE devices SET vendors=? WHERE id=?', csv, id).changes > 0,
    // Batched last_used_at writes (B3); never moves a time backwards.
    touchDevices(rows) {
      tx(() => {
        for (const { id, at } of rows) {
          run('UPDATE devices SET last_used_at=MAX(COALESCE(last_used_at, 0), ?) WHERE id=?', at, id);
        }
      });
    },
    // Scoped to the island so nobody revokes another island's device; true only when it newly revoked one.
    // Callers go through members.revokeDevice (audit + hooks).
    revokeDevice: (id, islandId, now) => run(
      'UPDATE devices SET revoked_at=? WHERE id=? AND island_id=? AND revoked_at IS NULL', now, id, islandId)
      .changes > 0,
    // Reaper (FR-C13): live devices whose COALESCE(last_used_at, created_at) is older than idleMs, oldest first. Only
    // lists them: the reaper revokes each through members.revokeDevice (audit + hooks).
    staleDevices: ({ now, idleMs, limit = 200 }) => all(
      `SELECT id, island_id AS islandId FROM devices WHERE revoked_at IS NULL AND COALESCE(last_used_at, created_at) < ?
        ORDER BY COALESCE(last_used_at, created_at), id LIMIT ?`, now - idleMs, Math.max(1, limit | 0))
      .map((r) => ({ ...r })),
    purgeRevoked: (now, keepMs) =>
      run('DELETE FROM devices WHERE revoked_at IS NOT NULL AND revoked_at < ?', now - keepMs).changes,

    // device_codes (code_hash = SHA-256 of the device_code; user_code is the short code typed by hand)
    createDeviceCode({ codeHash, userCode, name, os, connectorVer, now, expiresAt, ip = null }) {
      run(`INSERT INTO device_codes(code_hash, user_code, name, os, connector_ver, ip, created_at, expires_at)
           VALUES(?,?,?,?,?,?,?,?)`, codeHash, userCode, name, os, connectorVer, ip, now, expiresAt);
    },
    getDeviceCodeByHash: (codeHash) => get('SELECT * FROM device_codes WHERE code_hash=?', codeHash),
    getDeviceCodeByUserCode: (userCode) => get('SELECT * FROM device_codes WHERE user_code=?', userCode),
    // Succeeds at most once, and never for a denied or expired code.
    approveDeviceCode: (codeHash, userId, now, name = null) => run(
      `UPDATE device_codes SET approved_user_id=?, name=COALESCE(?, name)
        WHERE code_hash=? AND denied=0 AND approved_user_id IS NULL AND expires_at > ?`, userId, name, codeHash, now)
      .changes > 0,
    denyDeviceCode: (codeHash) => run('UPDATE device_codes SET denied=1 WHERE code_hash=?', codeHash).changes > 0,
    touchDeviceCodePoll: (codeHash, now) =>
      run('UPDATE device_codes SET last_poll_at=? WHERE code_hash=?', now, codeHash).changes > 0,
    deleteDeviceCode: (codeHash) => run('DELETE FROM device_codes WHERE code_hash=?', codeHash).changes > 0,
    // Codes this user approved and the machine has not collected yet.
    deleteDeviceCodesForUser: (userId) => run('DELETE FROM device_codes WHERE approved_user_id=?', userId).changes,
    purgeDeviceCodes: (now) => run('DELETE FROM device_codes WHERE expires_at <= ?', now).changes,
    // What /me lists as "waiting to connect" (QA N-02): never the codes themselves.
    approvedDeviceCodes: (userId, now) => all(
      `SELECT name, os, connector_ver, created_at, expires_at FROM device_codes
        WHERE approved_user_id=? AND denied=0 AND expires_at > ? ORDER BY created_at, rowid LIMIT 5`, userId, now),

    // waitlist (spec B3, FR-A5). A grant counts while granted_at > now - ttlMs.
    joinWaitlist(userId, now) {
      run('INSERT INTO waitlist(user_id, joined_at) VALUES(?,?) ON CONFLICT(user_id) DO NOTHING', userId, now);
    },
    // 1-based place among the waiters without a grant (oldest first); 0 = granted, not yet taken; null = not waiting.
    waitPosition(userId) {
      const row = get('SELECT joined_at, granted_at FROM waitlist WHERE user_id=?', userId);
      if (!row) return null;
      if (row.granted_at != null) return 0;
      return get(`SELECT COUNT(*) AS n FROM waitlist WHERE granted_at IS NULL
                    AND (joined_at < ? OR (joined_at = ? AND user_id <= ?))`, row.joined_at, row.joined_at, userId).n;
    },
    ungrantedWaiters: () => get('SELECT COUNT(*) AS n FROM waitlist WHERE granted_at IS NULL').n,
    activeGrants: (now, ttlMs) =>
      get('SELECT COUNT(*) AS n FROM waitlist WHERE granted_at IS NOT NULL AND granted_at > ?', now - ttlMs).n,
    grantOldest(n, now) {
      if (!(n > 0)) return [];
      return tx(() => {
        const ids = all(`SELECT user_id FROM waitlist WHERE granted_at IS NULL ORDER BY joined_at, user_id LIMIT ?`,
          Math.floor(n)).map((r) => r.user_id);
        for (const id of ids) run('UPDATE waitlist SET granted_at=? WHERE user_id=?', now, id);
        return ids;
      });
    },
    // One-shot: removes the user's row when the grant is still valid.
    takeGrant: (userId, now, ttlMs) => run(
      'DELETE FROM waitlist WHERE user_id=? AND granted_at IS NOT NULL AND granted_at > ?', userId, now - ttlMs)
      .changes > 0,
    // Grants older than ttlMs: the rows go (the user leaves the waitlist); returns their user ids.
    expireGrants(now, ttlMs) {
      return tx(() => {
        const ids = all(`SELECT user_id FROM waitlist WHERE granted_at IS NOT NULL AND granted_at <= ?
                         ORDER BY user_id`, now - ttlMs).map((r) => r.user_id);
        for (const id of ids) run('DELETE FROM waitlist WHERE user_id=?', id);
        return ids;
      });
    },
    leaveWaitlist: (userId) => run('DELETE FROM waitlist WHERE user_id=?', userId).changes > 0,
    // A place set aside for this user (granted now, whatever their place in line): an admin removed their island.
    grantUser(userId, now) {
      run(`INSERT INTO waitlist(user_id, joined_at, granted_at) VALUES(?,?,?)
           ON CONFLICT(user_id) DO UPDATE SET granted_at=excluded.granted_at`, userId, now, now);
    },

    // notices (kind must be one of the schema's CHECK list; a deleted user's notice is silently dropped)
    addNotice(userId, kind, data, now) {
      const r = run(`INSERT INTO notices(user_id, kind, data, created_at)
                     SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM users WHERE id=?)`,
      userId, kind, data == null ? null : JSON.stringify(data), now, userId);
      return r.changes > 0 ? Number(r.lastInsertRowid) : null;
    },
    listNotices(userId, { limit = 20 } = {}) {
      const n = Math.max(1, Math.min(100, limit | 0 || 20));
      return all(`SELECT id, kind, data, created_at FROM notices WHERE user_id=? AND read_at IS NULL
                  ORDER BY id DESC LIMIT ?`, userId, n).map((r) => {
        let data = null;
        try { data = r.data == null ? null : JSON.parse(r.data); } catch { data = null; }
        return { id: r.id, kind: r.kind, data, at: r.created_at };
      });
    },
    // Read notices whose read_at is before `before` (unread ones stay whatever their age).
    purgeNotices: (before) => run('DELETE FROM notices WHERE read_at IS NOT NULL AND read_at < ?', before).changes,
    readNotices(userId, ids, now) {
      return tx(() => {
        let n = 0;
        for (const id of ids) {
          n += run('UPDATE notices SET read_at=? WHERE id=? AND user_id=? AND read_at IS NULL', now, id, userId).changes;
        }
        return n;
      });
    },

    // reports (spec B2): UNIQUE (island_id, reporter_id, day) makes a repeat on the same day a no-op.
    addReport({ islandId, reporterId, reason, note = null, day, now }) {
      return run(`INSERT INTO reports(island_id, reporter_id, reason, note, day, created_at) VALUES(?,?,?,?,?,?)
                  ON CONFLICT(island_id, reporter_id, day) DO NOTHING`,
      islandId, reporterId, reason, note, day, now).changes > 0 ? 'ok' : 'dup';
    },
    hasReport: (islandId, reporterId, day) =>
      !!get('SELECT 1 AS x FROM reports WHERE island_id=? AND reporter_id=? AND day=?', islandId, reporterId, day),
    reportsBy: (reporterId, day) =>
      get('SELECT COUNT(*) AS n FROM reports WHERE reporter_id=? AND day=?', reporterId, day).n,
    listReports({ open = false, before = null, limit = 50 } = {}) {
      return all(`SELECT r.*, i.name AS island_name FROM reports r JOIN islands i ON i.id=r.island_id
                   WHERE r.id < ? AND (? = 0 OR r.resolved_at IS NULL) ORDER BY r.id DESC LIMIT ?`,
      before ?? Number.MAX_SAFE_INTEGER, open ? 1 : 0, clampLimit(limit));
    },
    resolveReport: (id, adminId, now) =>
      run('UPDATE reports SET resolved_at=?, resolved_by=? WHERE id=? AND resolved_at IS NULL', now, adminId, id)
        .changes > 0,
    resolveIslandReports(islandId, adminId, now) {
      const ids = all('SELECT id FROM reports WHERE island_id=? AND resolved_at IS NULL ORDER BY id', islandId)
        .map((r) => r.id);
      if (ids.length) {
        run('UPDATE reports SET resolved_at=?, resolved_by=? WHERE island_id=? AND resolved_at IS NULL', now, adminId,
          islandId);
      }
      return ids;
    },
    purgeReports: (now, keepMs) =>
      run('DELETE FROM reports WHERE resolved_at IS NOT NULL AND resolved_at < ?', now - keepMs).changes,

    layoutInfo(islandId) {
      const r = get('SELECT rev, doc IS NOT NULL AS built FROM layouts WHERE island_id=?', islandId);
      return r ? { rev: r.rev, built: !!r.built } : { rev: 0, built: false };
    },

    // layouts (compare-and-set on rev; one draft per island, held by one tab)
    getLayout(islandId) {
      const r = get('SELECT rev, doc, saved_at FROM layouts WHERE island_id=?', islandId);
      return r ? { rev: r.rev, doc: r.doc, savedAt: r.saved_at } : null;
    },
    getPrevLayout(islandId) {
      const r = get('SELECT prev_rev, prev_doc, saved_at FROM layouts WHERE island_id=? AND prev_rev IS NOT NULL',
        islandId);
      return r ? { rev: r.prev_rev, doc: r.prev_doc, savedAt: r.saved_at } : null;
    },
    putLayout({ islandId, baseRev, doc, now, tab = null, lockMs = 0 }) {
      return tx(() => {
        const cur = get('SELECT rev, doc FROM layouts WHERE island_id=?', islandId);
        const rev = cur ? cur.rev : 0;
        if (rev !== baseRev) return { ok: false, rev };
        if (tab != null && lockMs > 0) {
          const d = get('SELECT tab, at FROM layout_drafts WHERE island_id=?', islandId);
          if (d && d.tab !== tab && now - d.at < lockMs) return { ok: false, rev, held: { tab: d.tab, at: d.at } };
        }
        if (cur) {
          run('UPDATE layouts SET rev=?, doc=?, prev_rev=?, prev_doc=?, saved_at=? WHERE island_id=?',
            rev + 1, doc, cur.rev, cur.doc, now, islandId);
        } else {
          run('INSERT INTO layouts(island_id, rev, doc, prev_rev, prev_doc, saved_at) VALUES(?,?,?,NULL,NULL,?)',
            islandId, rev + 1, doc, now);
        }
        run('DELETE FROM layout_drafts WHERE island_id=?', islandId);
        return { ok: true, rev: rev + 1 };
      });
    },
    getDraft(islandId) {
      const r = get('SELECT base_rev, doc, tab, at FROM layout_drafts WHERE island_id=?', islandId);
      return r ? { baseRev: r.base_rev, doc: r.doc, tab: r.tab, at: r.at } : null;
    },
    putDraft({ islandId, baseRev, doc, tab, now, take = false, lockMs }) {
      return tx(() => {
        const l = get('SELECT rev FROM layouts WHERE island_id=?', islandId);
        const rev = l ? l.rev : 0;
        if (baseRev !== rev) return { stale: true, rev };
        const d = get('SELECT tab, at FROM layout_drafts WHERE island_id=?', islandId);
        if (d && d.tab !== tab && !take && now - d.at < lockMs) return { held: { tab: d.tab, at: d.at } };
        run(`INSERT INTO layout_drafts(island_id, base_rev, doc, tab, at) VALUES(?,?,?,?,?)
             ON CONFLICT(island_id) DO UPDATE SET base_rev=excluded.base_rev, doc=excluded.doc, tab=excluded.tab,
             at=excluded.at`, islandId, baseRev, doc, tab, now);
        return { ok: true, at: now };
      });
    },
    touchDraft: (islandId, tab, now) =>
      run('UPDATE layout_drafts SET at=? WHERE island_id=? AND tab=?', now, islandId, tab).changes > 0,
    dropDraft: (islandId, tab, { now, lockMs } = {}) => tx(() => {
      const d = get('SELECT tab, at FROM layout_drafts WHERE island_id=?', islandId);
      if (!d) return 'none';
      if (d.tab !== tab && !(lockMs > 0 && now - d.at >= lockMs)) return 'held';
      run('DELETE FROM layout_drafts WHERE island_id=?', islandId);
      return 'ok';
    }),

    // audit (append-only; ip cleared after ipMs, rows deleted after rowMs)
    addAudit({ at, actorId = null, action, target = null, ip = null, detail = null }) {
      run('INSERT INTO audit(at, actor_id, action, target, ip, detail) VALUES(?,?,?,?,?,?)',
        at, actorId, action, target, ip, detail);
    },
    // Newest first; `before` is an audit id (the last id of the previous page).
    listAudit: ({ before = null, limit = 100 } = {}) => all(
      'SELECT * FROM audit WHERE id < ? ORDER BY id DESC LIMIT ?',
      before ?? Number.MAX_SAFE_INTEGER, Math.max(1, Math.min(1000, limit | 0 || 100))),
    purgeAudit(now, { rowMs, ipMs }) {
      return tx(() => ({
        rows: run('DELETE FROM audit WHERE at < ?', now - rowMs).changes,
        ips: run('UPDATE audit SET ip=NULL WHERE ip IS NOT NULL AND at < ?', now - ipMs).changes,
      }));
    },

    close() { try { raw.close(); } catch { /* already closed */ } },
  };
  return db;
}

module.exports = { openData, SCHEMA_VERSION };
