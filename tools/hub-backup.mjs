#!/usr/bin/env node
// One consistent copy of the hub database, made in its own process (spec D2, D5) so a long copy never stalls the hub.
//
//   node tools/hub-backup.mjs --db <file> --out <dir> [--mark <file>]
//
// Steps: node:sqlite backup() of --db into <out>/hub-<UTC basic ISO>.sqlite.part (mode 0600) -> open the copy and run
// PRAGMA integrity_check -> rename to <out>/hub-<ISO>.sqlite -> touch --mark (its mtime is terrarium_backup_age_seconds
// in /metrics, HUB_BACKUP_MARK) -> print the copy's path on stdout. The copy is a plain rollback-journal file with
// every transaction committed when backup() started its last pass; a transaction still open is never in it.
// Exit: 0 ok; 1 the copy failed or integrity_check is not 'ok' (the copy is removed, the mark is not touched);
// 2 usage (a missing flag, --db not found). Never creates --db.
// Compression, encryption and upload (zstd, age -r, rclone copyto) are the commands in deploy/hub-backup.service,
// not here: this script needs nothing but Node >= 22.16.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';

const ALL_PAGES = 0x7fffffff; // copy in one pass, so writes by the hub never restart the copy
const USAGE = 'usage: node tools/hub-backup.mjs --db <file> --out <dir> [--mark <file>]';

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k !== '--db' && k !== '--out' && k !== '--mark') return null; // --help and anything unknown: usage
    const v = argv[++i];
    if (!v) return null;
    o[k.slice(2)] = v;
  }
  return o.db && o.out ? o : null;
}

const stamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

function fail(code, msg) {
  process.stderr.write(`hub-backup: ${msg}\n`);
  process.exit(code);
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (!o) fail(2, USAGE);
  if (!fs.existsSync(o.db) || !fs.statSync(o.db).isFile()) fail(2, `database not found: ${o.db}`);
  fs.mkdirSync(o.out, { recursive: true, mode: 0o700 });

  // Two runs in one second get distinct names (milliseconds are added only on a clash).
  const now = new Date();
  let final = path.join(o.out, `hub-${stamp(now)}.sqlite`);
  if (fs.existsSync(final)) final = path.join(o.out, `hub-${now.toISOString().replace(/[-:.]/g, '')}.sqlite`);
  const part = final + '.part';
  const cleanup = () => {
    for (const f of [part, part + '-journal', part + '-wal', part + '-shm', final]) {
      try { fs.rmSync(f, { force: true }); } catch { /* gone */ }
    }
  };

  try {
    fs.closeSync(fs.openSync(part, 'w', 0o600));
    fs.chmodSync(part, 0o600);
    const src = new DatabaseSync(o.db, { readOnly: true });
    try {
      src.exec('PRAGMA busy_timeout=5000');
      await backup(src, part, { rate: ALL_PAGES }); // one step: a WAL reader never blocks the hub
    } finally {
      src.close();
    }
    // The copy keeps the source's WAL flag; switch it to a rollback journal so it is one self-contained file.
    const copy = new DatabaseSync(part);
    let result;
    try {
      copy.exec('PRAGMA journal_mode=DELETE');
      // Badly damaged pages make the check itself throw ("malformed"): that is a failed check too.
      try {
        result = copy.prepare('PRAGMA integrity_check').all().map((r) => r.integrity_check);
      } catch (e) {
        result = [(e && e.message) || 'error'];
      }
    } finally {
      copy.close();
    }
    if (result.length !== 1 || result[0] !== 'ok') {
      cleanup();
      fail(1, 'integrity_check failed on the copy: ' + result.slice(0, 3).join('; '));
    }
    fs.renameSync(part, final);
  } catch (e) {
    cleanup();
    fail(1, 'backup failed: ' + ((e && e.message) || 'error'));
  }

  if (o.mark) {
    try {
      const t = new Date();
      fs.mkdirSync(path.dirname(o.mark), { recursive: true });
      fs.writeFileSync(o.mark, t.toISOString() + '\n', { mode: 0o644 });
      fs.utimesSync(o.mark, t, t);
    } catch (e) {
      fail(1, 'could not write the mark file: ' + ((e && e.message) || 'error'));
    }
  }
  process.stdout.write(final + '\n');
}

main();
