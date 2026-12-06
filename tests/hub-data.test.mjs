import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { openData, SCHEMA_VERSION } = require('../hub/data.js');
const { DatabaseSync } = require('node:sqlite');

const DAY = 86400000;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hub-data-'));
const fresh = () => openData(path.join(tmp(), 'hub.sqlite'));
const secret = () => new Uint8Array([1, 2, 3, 4]);
let subN = 0;
const mkUser = (db, extra = {}) =>
  db.createUser({ googleSub: 'sub-' + ++subN, email: `u${subN}@example.com`, accountSecretEnc: secret(), ip: '10.0.0.1', now: 1000, ...extra });
const count = (db, table) => db.raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

const B2_TABLES = ['audit', 'device_codes', 'devices', 'islands', 'layout_drafts', 'layouts', 'login_states', 'name_holds',
  'name_pool', 'notices', 'reports', 'sessions', 'sub_marks', 'users', 'waitlist'];

test('a new file gets every table and user_version 11', () => {
  const db = fresh();
  assert.equal(SCHEMA_VERSION, 11);
  assert.equal(db.raw.prepare('PRAGMA user_version').get().user_version, 11);
  const tables = db.raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all().map((r) => r.name);
  assert.deepEqual(tables, B2_TABLES);
  const cols = (t) => db.raw.prepare(`PRAGMA table_info(${t})`).all().map((r) => r.name);
  for (const c of ['refresh_enc', 'checked_at', 'check_fail_since', 'account_secret_enc', 'signup_ip', 'last_seen_at',
    'email_authoritative']) {
    assert.ok(cols('users').includes(c), c);
  }
  assert.deepEqual(cols('name_holds'), ['name_key', 'until', 'holder']);
  assert.equal(db.raw.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
  assert.equal(db.raw.prepare('PRAGMA journal_mode').get().journal_mode, 'wal');
  assert.equal(db.raw.prepare('PRAGMA synchronous').get().synchronous, 2); // FULL
  db.close();
});

test('reopening a version 11 file keeps its rows', () => {
  const file = path.join(tmp(), 'hub.sqlite');
  const a = openData(file);
  const u = mkUser(a);
  a.close();
  const b = openData(file);
  assert.equal(b.getUserById(u.id).email, u.email);
  b.close();
});

test('a version 10 file gains users.email_authoritative: 1 for Gmail rows (gmail.com, googlemail.com), else 0', () => {
  const file = path.join(tmp(), 'hub.sqlite');
  const a = openData(file);
  const g = mkUser(a, { email: 'me@gmail.com' });
  const gm = mkUser(a, { email: 'me@googlemail.com' });
  const w = mkUser(a, { email: 'boss@example.com', authoritative: true });
  a.raw.exec('ALTER TABLE users DROP COLUMN email_authoritative; PRAGMA user_version = 10');
  a.close();
  const b = openData(file);
  assert.equal(b.raw.prepare('PRAGMA user_version').get().user_version, 11);
  assert.equal(b.getUserById(g.id).email_authoritative, 1);
  assert.equal(b.getUserById(gm.id).email_authoritative, 1, 'googlemail.com is Gmail too (review N11)');
  assert.equal(b.getUserById(w.id).email_authoritative, 0, 'a Workspace owner signs in once more');
  b.close();
});

test('createUser and setEmail store whether Google vouches for the email', () => {
  const db = fresh();
  const u = mkUser(db, { email: 'a@example.com', authoritative: true });
  assert.equal(u.email_authoritative, 1);
  assert.equal(mkUser(db).email_authoritative, 0, 'false by default');
  db.setEmail(u.id, 'b@example.com', false);
  assert.deepEqual([db.getUserById(u.id).email, db.getUserById(u.id).email_authoritative], ['b@example.com', 0]);
  db.setEmail(u.id, 'b@example.com', true);
  assert.equal(db.getUserById(u.id).email_authoritative, 1);
  db.close();
});

test('a phase 1-3 database is refused with a message that names HUB_DB', () => {
  const file = path.join(tmp(), 'hub.sqlite');
  // The phase 3 shape (the store before GĐ6, now deleted), made by hand: a few of its tables and user_version 3.
  const raw = new DatabaseSync(file);
  raw.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY, google_sub TEXT UNIQUE NOT NULL, email TEXT, name TEXT);
            CREATE TABLE islands(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, slot INTEGER);
            CREATE TABLE audit(id INTEGER PRIMARY KEY, at INTEGER NOT NULL, action TEXT NOT NULL);
            PRAGMA user_version = 3;`);
  raw.close();
  assert.throws(() => openData(file), /old hub database.*HUB_DB/);
});

test('a database newer than this hub is refused', () => {
  const file = path.join(tmp(), 'hub.sqlite');
  const raw = new DatabaseSync(file);
  raw.exec('CREATE TABLE x(a); PRAGMA user_version = 12');
  raw.close();
  assert.throws(() => openData(file), /newer/);
});

test('tx rolls back everything when the callback throws', () => {
  const db = fresh();
  assert.throws(() => db.tx(() => {
    mkUser(db);
    db.addAudit({ at: 1, action: 'x' });
    throw new Error('boom');
  }), /boom/);
  assert.equal(count(db, 'users'), 0);
  assert.equal(count(db, 'audit'), 0);
  assert.equal(db.tx(() => 42), 42);
  // nested: an inner failure caught by the outer callback undoes only the inner part
  db.tx(() => {
    mkUser(db);
    try { db.tx(() => { mkUser(db); throw new Error('inner'); }); } catch { /* expected */ }
  });
  assert.equal(count(db, 'users'), 1);
  db.close();
});

test('users.id is never reused after a delete', () => {
  const db = fresh();
  const a = mkUser(db);
  assert.equal(db.deleteUser(a.id), true);
  const b = mkUser(db);
  assert.ok(b.id > a.id);
  db.close();
});

test('createUser stores the row; getUserBySub and getUserById find it', () => {
  const db = fresh();
  const u = db.createUser({ googleSub: 'g-1', email: 'a@example.com', accountSecretEnc: secret(), ip: '1.2.3.4', now: 500 });
  assert.equal(u.google_sub, 'g-1');
  assert.equal(u.signup_ip, '1.2.3.4');
  assert.equal(u.created_at, 500);
  assert.equal(u.last_seen_at, 500);
  assert.deepEqual([...u.account_secret_enc], [1, 2, 3, 4]);
  assert.equal(db.getUserBySub('g-1').id, u.id);
  assert.equal(db.getUserById(u.id).google_sub, 'g-1');
  assert.equal(db.getUserBySub('nope'), undefined);
  assert.throws(() => db.createUser({ googleSub: 'g-1', email: 'b@example.com', accountSecretEnc: secret(), ip: null, now: 1 }));
  db.close();
});

test('deleting a user removes sessions, notices and waitlist rows', () => {
  const db = fresh();
  const u = mkUser(db);
  const other = mkUser(db);
  db.createSession({ tokenHash: 't1', userId: u.id, csrf: 'c', now: 1, expiresAt: 99 });
  db.createSession({ tokenHash: 't2', userId: other.id, csrf: 'c', now: 1, expiresAt: 99 });
  db.raw.prepare('INSERT INTO notices(user_id, kind, created_at) VALUES(?,?,?)').run(u.id, 'device_added', 1);
  db.raw.prepare('INSERT INTO waitlist(user_id, joined_at) VALUES(?,?)').run(u.id, 1);
  db.raw.prepare(`INSERT INTO islands(id, user_id, name, name_key, color, created_at, last_active_at)
                  VALUES('aaaaaaaaaaaaaaaa', ?, 'A', 'a', '#fff', 1, 1)`).run(u.id);
  db.deleteUser(u.id);
  assert.equal(count(db, 'sessions'), 1);
  assert.equal(count(db, 'notices'), 0);
  assert.equal(count(db, 'waitlist'), 0);
  assert.equal(count(db, 'islands'), 0);
  assert.equal(db.getUserById(u.id), undefined);
  assert.equal(db.deleteUser(u.id), false);
  db.close();
});

test('a mark survives deleting the user and is found by sub hash', () => {
  const db = fresh();
  const u = mkUser(db);
  db.setMark('hash-1', 'banned', { reason: 'spam', at: 10 });
  db.deleteUser(u.id);
  assert.deepEqual({ ...db.getMark('hash-1') }, { sub_hash: 'hash-1', kind: 'banned', reason: 'spam', at: 10, until: null });
  assert.equal(db.getMark('hash-2'), undefined);
  // clearMark only removes the given kind
  assert.equal(db.clearMark('hash-1', 'deleted'), false);
  assert.equal(db.clearMark('hash-1', 'banned'), true);
  assert.equal(db.getMark('hash-1'), undefined);
  // setMark replaces; purgeMarks drops only marks whose until has passed
  db.setMark('h-del', 'deleted', { at: 10, until: 100 });
  db.setMark('h-ban', 'banned', { at: 10 });
  db.setMark('h-later', 'deleted', { at: 10, until: 300 });
  assert.equal(db.purgeMarks(200), 1);
  assert.equal(db.getMark('h-del'), undefined);
  assert.equal(db.getMark('h-ban').kind, 'banned');
  assert.equal(db.getMark('h-later').kind, 'deleted');
  db.setMark('h-later', 'banned', { reason: 'r', at: 20 });
  assert.equal(db.getMark('h-later').until, null);
  db.close();
});

test('touchSessions moves expiry; purgeSessions removes only expired rows', () => {
  const db = fresh();
  const u = mkUser(db);
  db.createSession({ tokenHash: 'a', userId: u.id, csrf: 'c', now: 100, expiresAt: 200 });
  db.createSession({ tokenHash: 'b', userId: u.id, csrf: 'c', now: 100, expiresAt: 200 });
  assert.equal(db.getSession('a').last_seen_at, 100);
  db.touchSessions([{ tokenHash: 'a', lastSeenAt: 150, expiresAt: 500 }, { tokenHash: 'gone', lastSeenAt: 1, expiresAt: 1 }]);
  assert.equal(db.getSession('a').last_seen_at, 150);
  assert.equal(db.getSession('a').expires_at, 500);
  assert.equal(db.purgeSessions(300), 1);
  assert.ok(db.getSession('a'));
  assert.equal(db.getSession('b'), undefined);
  assert.deepEqual(db.sessionTokensForUser(u.id), ['a']);
  db.createSession({ tokenHash: 'c', userId: u.id, csrf: 'c', now: 100, expiresAt: 900 });
  assert.equal(db.deleteSession('c'), true);
  assert.equal(db.deleteSessionsForUser(u.id), 1);
  db.createSession({ tokenHash: 'd', userId: u.id, csrf: 'c', now: 100, expiresAt: 900 });
  db.deleteAllSessions();
  assert.equal(count(db, 'sessions'), 0);
  db.close();
});

test('signupsFromIp counts only users created since the given time', () => {
  const db = fresh();
  mkUser(db, { ip: '9.9.9.9', now: 100 });
  mkUser(db, { ip: '9.9.9.9', now: 200 });
  mkUser(db, { ip: '9.9.9.9', now: 300 });
  mkUser(db, { ip: '8.8.8.8', now: 300 });
  assert.equal(db.signupsFromIp('9.9.9.9', 200), 2);
  assert.equal(db.signupsFromIp('9.9.9.9', 0), 3);
  assert.equal(db.signupsFromIp('7.7.7.7', 0), 0);
  db.close();
});

test('purgeAudit clears ip after ipMs and deletes rows after rowMs', () => {
  const db = fresh();
  const now = 1000 * DAY;
  db.addAudit({ at: now - 200 * DAY, action: 'old', ip: '1.1.1.1' });
  db.addAudit({ at: now - 40 * DAY, action: 'mid', ip: '1.1.1.1', detail: 'd' });
  db.addAudit({ at: now - 1 * DAY, action: 'new', actorId: 3, target: 'user:3', ip: '1.1.1.1' });
  db.purgeAudit(now, { rowMs: 180 * DAY, ipMs: 30 * DAY });
  const rows = db.listAudit({ limit: 10 });
  assert.deepEqual(rows.map((r) => [r.action, r.ip]), [['new', '1.1.1.1'], ['mid', null]]);
  assert.equal(rows[1].detail, 'd');
  assert.equal(rows[0].actor_id, 3);
  // paging by id: rows before the newest one
  assert.deepEqual(db.listAudit({ before: rows[0].id, limit: 10 }).map((r) => r.action), ['mid']);
  db.close();
});

test('touchUsers, findUsers and the Google re-check queries', () => {
  const db = fresh();
  const a = mkUser(db, { email: 'alice@example.com' });
  const b = mkUser(db, { email: 'bob@example.com' });
  const c = mkUser(db, { email: 'carol@example.com' });
  db.touchUsers([{ id: a.id, at: 5000 }, { id: b.id, at: 6000 }]);
  assert.equal(db.getUserById(a.id).last_seen_at, 5000);
  assert.equal(db.getUserById(c.id).last_seen_at, 1000);
  assert.deepEqual(db.findUsers('BOB', {}).map((u) => u.id), [b.id]);
  assert.deepEqual(db.findUsers('example', { limit: 2 }).map((u) => u.id), [a.id, b.id]);
  assert.deepEqual(db.findUsers('example', { after: b.id, limit: 2 }).map((u) => u.id), [c.id]);
  assert.deepEqual(db.findUsers('', {}).map((u) => u.id), [a.id, b.id, c.id]);
  assert.deepEqual(db.findUsers(String(c.id), {}).map((u) => u.id), [c.id]);
  assert.deepEqual(db.findUsers('%', {}), []); // LIKE wildcards are literal

  db.setRefresh(a.id, 'enc-a');
  db.setRefresh(b.id, 'enc-b');
  db.createSession({ tokenHash: 's-a', userId: a.id, csrf: 'c', now: 1, expiresAt: 10 * DAY });
  // b has no live session and no device: not due
  assert.deepEqual(db.usersDueForCheck(DAY, 3600000).map((u) => u.id), [a.id]);
  db.markChecked(a.id, DAY);
  assert.deepEqual(db.usersDueForCheck(DAY + 1000, 3600000), []);
  assert.deepEqual(db.usersDueForCheck(DAY + 2 * 3600000, 3600000).map((u) => u.id), [a.id]);
  assert.deepEqual(db.markCheckFailed(a.id, 7000), { failSince: 7000 });
  assert.deepEqual(db.markCheckFailed(a.id, 9000), { failSince: 7000 });
  db.markChecked(a.id, 10000);
  assert.equal(db.getUserById(a.id).check_fail_since, null);
  db.setRefresh(a.id, null);
  assert.equal(db.getUserById(a.id).refresh_enc, null);
  db.close();
});

test('setCheckWarned is kept while the check fails and cleared by markChecked', () => {
  const db = fresh();
  const u = mkUser(db);
  assert.equal(db.getUserById(u.id).check_warned_at, null);
  db.markCheckFailed(u.id, 100);
  assert.equal(db.setCheckWarned(u.id, 200), true);
  db.markCheckFailed(u.id, 300);
  assert.equal(db.getUserById(u.id).check_warned_at, 200);
  db.markChecked(u.id, 400);
  assert.equal(db.getUserById(u.id).check_warned_at, null);
  assert.equal(db.setCheckWarned(999, 1), false);
  db.close();
});

test('login states are one-shot', () => {
  const db = fresh();
  db.createLoginState({ state: 's', nonce: 'n', verifier: 'v', now: 1 });
  const row = db.takeLoginState('s');
  assert.equal(row.nonce, 'n');
  assert.equal(row.consent, 0);
  assert.equal(db.takeLoginState('s'), undefined);
  db.close();
});

test('the database file is created with mode 0600', () => {
  const file = path.join(tmp(), 'sub', 'hub.sqlite');
  const db = openData(file);
  mkUser(db);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  db.close();
});
