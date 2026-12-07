// Task 20: tools/hub-backup.mjs (a separate process: node:sqlite backup() -> integrity_check -> mark file) and the
// hub's early-backup trigger (<dir of HUB_DB>/backup-now after an account removal, a device revoke or a ban, at most
// once a minute). No zstd / age / rclone here: those live in deploy/hub-backup.service only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { startDevHub, devLogin, pairDevice } from './hub-helpers.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'tools', 'hub-backup.mjs');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hub-backup-'));

// Runs the script; resolves {code, stdout, stderr} (never rejects on a non-zero exit).
const run = (args) => new Promise((resolve) => {
  execFile(process.execPath, [SCRIPT, ...args], { timeout: 30_000 }, (err, stdout, stderr) => {
    resolve({ code: err ? (typeof err.code === 'number' ? err.code : -1) : 0, stdout, stderr });
  });
});

function makeDb(file, rows) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL');
  db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
  db.exec('CREATE INDEX t_body ON t (body)');
  const ins = db.prepare('INSERT INTO t (body) VALUES (?)');
  db.exec('BEGIN');
  for (let i = 0; i < rows; i++) ins.run('row-' + i + '-' + 'x'.repeat(200));
  db.exec('COMMIT');
  return db;
}

test('a backup taken while the hub writes opens and holds every committed row, not the open transaction', async () => {
  const dir = tmp();
  try {
    const src = path.join(dir, 'hub.sqlite');
    const out = path.join(dir, 'out');
    const db = makeDb(src, 2000);
    const ins = db.prepare('INSERT INTO t (body) VALUES (?)');
    // Keep writing (committed, one row at a time) while the backup process runs.
    let writing = true;
    let extra = 0;
    const pump = () => {
      if (!writing) return;
      ins.run('more-' + extra++);
      setImmediate(pump);
    };
    pump();
    const r = await run(['--db', src, '--out', out]);
    writing = false;
    // A transaction still open at the end is never in a copy.
    db.exec('BEGIN');
    ins.run('uncommitted');
    const r2 = await run(['--db', src, '--out', out]);
    db.exec('ROLLBACK');
    const committed = db.prepare('SELECT count(*) AS n FROM t').get().n;
    db.close();

    assert.equal(r.code, 0, r.stderr);
    assert.equal(r2.code, 0, r2.stderr);
    const files = fs.readdirSync(out);
    assert.equal(files.length, 2, files.join(','));
    for (const f of files) assert.match(f, /^hub-\d{8}T\d{6}(\d{3})?Z\.sqlite$/);
    const [p1, p2] = [r.stdout.trim(), r2.stdout.trim()];
    assert.deepEqual([p1, p2].map((p) => path.dirname(p)), [out, out]);
    assert.deepEqual(files.sort(), [path.basename(p1), path.basename(p2)].sort());

    const first = new DatabaseSync(p1, { readOnly: true });
    const n1 = first.prepare('SELECT count(*) AS n FROM t').get().n;
    assert.equal(first.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    first.close();
    assert.ok(n1 >= 2000 && n1 <= committed, `first copy has ${n1}, committed ${committed}`);

    const second = new DatabaseSync(p2, { readOnly: true });
    assert.equal(second.prepare('SELECT count(*) AS n FROM t').get().n, committed);
    assert.equal(second.prepare("SELECT count(*) AS n FROM t WHERE body = 'uncommitted'").get().n, 0);
    second.close();
    if (process.platform !== 'win32') assert.equal(fs.statSync(p2).mode & 0o777, 0o600);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a damaged database: exit 1, no copy left behind and no mark written', async () => {
  const dir = tmp();
  try {
    const src = path.join(dir, 'hub.sqlite');
    const out = path.join(dir, 'out');
    const mark = path.join(dir, 'mark');
    const db = makeDb(src, 2000);
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.exec('PRAGMA journal_mode=DELETE');
    db.close();
    // Scribble over pages in the middle of the file (page 1, the header, stays good so backup() itself runs).
    const fd = fs.openSync(src, 'r+');
    const size = fs.fstatSync(fd).size;
    const junk = Buffer.alloc(4096 * 3, 0x5a);
    fs.writeSync(fd, junk, 0, junk.length, Math.floor(size / 2 / 4096) * 4096);
    fs.closeSync(fd);

    const r = await run(['--db', src, '--out', out, '--mark', mark]);
    assert.equal(r.code, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /integrity_check failed/);
    assert.deepEqual(fs.existsSync(out) ? fs.readdirSync(out) : [], []);
    assert.equal(fs.existsSync(mark), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a good run writes the --mark file (its mtime is what /metrics reports as backup age)', async () => {
  const dir = tmp();
  try {
    const src = path.join(dir, 'hub.sqlite');
    const out = path.join(dir, 'out');
    const mark = path.join(dir, 'state', 'backup-ok');
    makeDb(src, 10).close();
    fs.mkdirSync(path.dirname(mark));
    fs.writeFileSync(mark, 'old\n');
    const old = new Date(Date.now() - 3 * 3600 * 1000);
    fs.utimesSync(mark, old, old);
    const r = await run(['--db', src, '--out', out, '--mark', mark]);
    assert.equal(r.code, 0, r.stderr);
    assert.ok(Date.now() - fs.statSync(mark).mtimeMs < 60_000, 'mark mtime is fresh');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('usage errors: missing flags or a missing database exit 2 and create nothing', async () => {
  const dir = tmp();
  try {
    const out = path.join(dir, 'out');
    assert.equal((await run(['--out', out])).code, 2);
    assert.equal((await run(['--db', path.join(dir, 'nope.sqlite')])).code, 2);
    const r = await run(['--db', path.join(dir, 'nope.sqlite'), '--out', out]);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /not found|no such/i);
    assert.equal(fs.existsSync(path.join(dir, 'nope.sqlite')), false);
    assert.equal(fs.existsSync(out), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Fake one-shot timers for the hub's coalescing.
function fakeTimers() {
  const pending = [];
  return {
    pending,
    setTimeout(fn, ms) { const t = { fn, ms, unref() { return t; } }; pending.push(t); return t; },
    clearTimeout(t) { const i = pending.indexOf(t); if (i >= 0) pending.splice(i, 1); },
    fire() { const all = pending.splice(0); all.forEach((t) => t.fn()); return all.length; },
  };
}

const jsonCall = (h, login, p, body) => fetch(h.url + p, {
  method: 'POST',
  headers: { 'content-type': 'application/json', cookie: login.cookie, origin: h.url, 'x-csrf-token': login.csrf },
  body: JSON.stringify(body),
});

test('a device revoke asks for a backup, once a minute at most (a later ask waits, never lost)', async () => {
  const timers = fakeTimers();
  const h = await startDevHub({ deps: { backupTimers: timers } });
  try {
    const flag = path.join(path.dirname(h.config.dbPath), 'backup-now');
    const login = await devLogin(h.url, 'ann@example.com');
    const a = await pairDevice(h.url, login, 'A');
    const b = await pairDevice(h.url, login, 'B');
    const c = await pairDevice(h.url, login, 'C');
    assert.equal(fs.existsSync(flag), false, 'pairing alone asks for nothing');

    assert.equal((await jsonCall(h, login, `/api/v1/me/devices/${a.deviceId}/revoke`, {})).status, 204);
    assert.equal(fs.existsSync(flag), true, 'backup-now after a revoke');
    if (process.platform !== 'win32') assert.equal(fs.statSync(flag).mode & 0o777, 0o600);
    fs.rmSync(flag); // what hub-backup.service does first

    // 10 s later: still inside the minute -> no file now, one deferred ask.
    h.clock.advance(10_000);
    assert.equal((await jsonCall(h, login, `/api/v1/me/devices/${b.deviceId}/revoke`, {})).status, 204);
    assert.equal(fs.existsSync(flag), false, 'not twice in a minute');
    assert.equal(timers.pending.length, 1);
    assert.equal(timers.pending[0].ms, 50_000);
    // A third change in the same minute joins the same deferred ask.
    assert.equal((await jsonCall(h, login, `/api/v1/me/devices/${c.deviceId}/revoke`, {})).status, 204);
    assert.equal(timers.pending.length, 1);
    assert.equal(fs.existsSync(flag), false);

    h.clock.advance(50_000);
    assert.equal(timers.fire(), 1);
    assert.equal(fs.existsSync(flag), true, 'the deferred ask lands a minute after the first');
  } finally {
    await h.close();
  }
});

test('the hub asks for a backup after an account removal and after a ban; close() drops a pending ask', async () => {
  const timers = fakeTimers();
  const h = await startDevHub({ deps: { backupTimers: timers } });
  try {
    const flag = path.join(path.dirname(h.config.dbPath), 'backup-now');
    const ann = await devLogin(h.url, 'ann@example.com');
    const me = await (await fetch(h.url + '/api/v1/me', { headers: { cookie: ann.cookie } })).json();
    assert.equal((await jsonCall(h, ann, '/api/v1/me/delete', { confirm: me.island.name })).status, 204);
    assert.equal(fs.existsSync(flag), true, 'backup-now after an account removal');
    fs.rmSync(flag);

    h.clock.advance(61_000);
    const bob = await devLogin(h.url, 'bob@example.com');
    const bobId = h.hub.db.getIsland(bob.islandId).user_id;
    assert.equal(h.hub.ctx.banUser(bobId, 'spam', { actorId: null, ip: null }), true);
    assert.equal(fs.existsSync(flag), true, 'backup-now after a ban');
    fs.rmSync(flag);

    h.clock.advance(1000);
    const carl = await devLogin(h.url, 'carl@example.com');
    const d = await pairDevice(h.url, carl, 'D');
    assert.equal((await jsonCall(h, carl, `/api/v1/me/devices/${d.deviceId}/revoke`, {})).status, 204);
    assert.equal(timers.pending.length, 1);
  } finally {
    await h.close();
  }
  assert.equal(timers.pending.length, 0, 'close() clears the deferred ask');
});

test('an in-memory database has no state directory: no backup-now anywhere', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const { backupFlagPath } = require('../hub/backup-trigger.js');
  assert.equal(backupFlagPath(':memory:'), null);
  assert.equal(backupFlagPath('/var/lib/terrarium/hub.sqlite'), '/var/lib/terrarium/backup-now');
});
