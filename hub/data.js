'use strict';
// The hub's SQLite store (node:sqlite), GĐ6 schema (spec B2). Every SQLite access in the hub goes through this file.
// The schema is made fresh at SCHEMA_VERSION (PRAGMA user_version): there is no migration from the phase 1-3 file
// of hub/db.js, and openData refuses such a file (and any file newer than this hub) instead of touching it.
// Secrets (session tokens, device tokens, device codes) are stored as SHA-256 hashes by the CALLER, and
// account_secret_enc / refresh_enc are sealed by the caller (AAD 'acct:' + google_sub for the account secret);
// this layer only stores what it is given. Agent state is never written here.
//
// API: openData(dbPath) -> db, SCHEMA_VERSION.
//   db.tx(fn)                         fn() inside BEGIN IMMEDIATE ... COMMIT (ROLLBACK on throw), returns fn's value;
//                                     a nested tx is a SAVEPOINT. fn must be synchronous.
//   users:    createUser({googleSub, email, accountSecretEnc, ip, now}) -> user, getUserBySub(sub), getUserById(id),
//             touchUsers([{id, at}]), deleteUser(id) -> bool, signupsFromIp(ip, sinceMs) -> number,
//             findUsers(q, {after, limit}) -> user[], setRefresh(userId, enc), markChecked(userId, now),
//             markCheckFailed(userId, now) -> {failSince}, setCheckWarned(userId, now),
//             usersDueForCheck(now, staleMs) -> user[]
//   marks:    setMark(subHash, kind, {reason, at, until}), getMark(subHash) -> mark | undefined,
//             clearMark(subHash, kind) -> bool, purgeMarks(now) -> number
//   sessions: createSession({tokenHash, userId, csrf, now, expiresAt}), getSession(tokenHash),
//             touchSessions([{tokenHash, lastSeenAt, expiresAt}]), deleteSession(tokenHash) -> bool,
//             deleteSessionsForUser(userId) -> number, sessionTokensForUser(userId) -> string[],
//             deleteAllSessions() -> number, purgeSessions(now) -> number
//   login:    createLoginState({state, nonce, verifier, consent, now}), takeLoginState(state) -> row | undefined
//   names:    seedPool(names) -> number added (a name whose key is already there is skipped), poolSize() -> number,
//             pickFreeName(random = Math.random) -> {name, nameKey} | null (a pool name whose key is in neither
//             islands nor name_holds, picked uniformly with random() in [0, 1)),
//             holdName(nameKey, until, holder) (holder: opaque string or null; replaces an earlier hold),
//             isHeld(nameKey, now, exceptHolder) -> bool (false once until <= now, or when holder === exceptHolder),
//             purgeHolds(now) -> number
//   audit:    addAudit({at, actorId, action, target, ip, detail}), listAudit({before, limit}) -> row[],
//             purgeAudit(now, {rowMs, ipMs})
//   close()

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { nameKey } = require('./names.js');

const SCHEMA_VERSION = 10;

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
  check_warned_at    INTEGER                    -- domain check failing: admins warned once (cleared on success)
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

// Fresh file -> make the schema. A version-10 file -> use it. Anything else is refused before it is changed.
function prepareSchema(raw) {
  const version = raw.prepare('PRAGMA user_version').get().user_version;
  if (version > SCHEMA_VERSION) {
    throw new Error(`hub database schema ${version} is newer than this hub (${SCHEMA_VERSION}); run a newer hub`);
  }
  if (version === SCHEMA_VERSION) return;
  const objects = raw.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").get().n;
  if (version !== 0 || objects > 0) {
    throw new Error(`old hub database (schema ${version}): this hub does not migrate it; ` +
      'move the file away or set HUB_DB to a new path to start fresh');
  }
  raw.exec('BEGIN IMMEDIATE');
  try {
    raw.exec(SCHEMA);
    raw.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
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
  function tx(fn) {
    const sp = depth > 0 ? `tx_${depth}` : null;
    raw.exec(sp ? `SAVEPOINT ${sp}` : 'BEGIN IMMEDIATE');
    depth++;
    try {
      const value = fn();
      if (value && typeof value.then === 'function') throw new Error('db.tx callback must be synchronous');
      raw.exec(sp ? `RELEASE ${sp}` : 'COMMIT');
      return value;
    } catch (e) {
      try {
        if (sp) { raw.exec(`ROLLBACK TO ${sp}`); raw.exec(`RELEASE ${sp}`); } else raw.exec('ROLLBACK');
      } catch { /* nothing to roll back */ }
      throw e;
    } finally {
      depth--;
    }
  }

  const db = {
    raw,
    tx,

    // users
    createUser({ googleSub, email, accountSecretEnc, ip = null, now }) {
      const r = run(`INSERT INTO users(google_sub, email, account_secret_enc, signup_ip, created_at, last_seen_at)
                     VALUES(?,?,?,?,?,?)`, googleSub, email, accountSecretEnc, ip, now, now);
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
    // Sessions, notices, waitlist row and island (with its devices, layouts, reports) go with it by ON DELETE CASCADE.
    deleteUser: (id) => run('DELETE FROM users WHERE id=?', id).changes > 0,
    signupsFromIp: (ip, sinceMs) =>
      get('SELECT COUNT(*) AS n FROM users WHERE signup_ip=? AND created_at >= ?', ip, sinceMs).n,
    // Admin search: email contains q (case-insensitive, wildcards literal) or id equals q; paged by id.
    findUsers(text, { after = 0, limit = 50 } = {}) {
      const s = String(text ?? '').trim();
      const like = '%' + s.replace(/[\\%_]/g, '\\$&') + '%';
      const id = /^\d+$/.test(s) ? Number(s) : -1;
      const n = Math.max(1, Math.min(200, limit | 0 || 50));
      return all(`SELECT * FROM users WHERE id > ? AND (email LIKE ? ESCAPE '\\' OR id = ?) ORDER BY id LIMIT ?`,
        after, like, id, n);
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
      tx(() => {
        run('DELETE FROM audit WHERE at < ?', now - rowMs);
        run('UPDATE audit SET ip=NULL WHERE ip IS NOT NULL AND at < ?', now - ipMs);
      });
    },

    close() { try { raw.close(); } catch { /* already closed */ } },
  };
  return db;
}

module.exports = { openData, SCHEMA_VERSION };
