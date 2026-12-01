'use strict';
// Early backup (spec B3, D5): after an account removal, a device revoke or a ban the hub asks for a backup by writing
// the file <directory of HUB_DB>/backup-now; deploy/hub-backup.path (PathExists=) starts hub-backup.service, which
// removes the file first. On the server HUB_DB is /var/lib/terrarium/hub.sqlite, so the file is in the
// StateDirectory. At most one write a minute: an ask inside the minute after the last write waits for one timer at
// lastWrite + MIN_GAP_MS (later asks join it), so the last change is never left out of a backup.
//
// API: backupFlagPath(dbPath) -> path | null   null for ':memory:' (no state directory)
//      createBackupTrigger({file, now, setTimeout?, clearTimeout?, log?}) -> {kick(), stop()}
//        kick(): write now, or schedule the one deferred write; file null -> nothing; an ask in the same tick as a
//        write joins it (one removal fires several hooks). stop(): drops a pending write.
//        A failed write is logged without detail and never throws (the change it follows is already committed).
// Constant: MIN_GAP_MS (60 s).

const fs = require('node:fs');
const path = require('node:path');

const MIN_GAP_MS = 60_000;

function backupFlagPath(dbPath) {
  if (!dbPath || dbPath === ':memory:') return null;
  return path.join(path.dirname(path.resolve(dbPath)), 'backup-now');
}

function createBackupTrigger({ file, now, setTimeout: setT = setTimeout, clearTimeout: clearT = clearTimeout, log }) {
  let last = -Infinity;
  let timer = null;
  // One removal fires several hooks (island, devices, user) after the same commit, in one synchronous run: asks in
  // the tick of a write are already covered by it (their change committed before the write), so they add nothing.
  let fresh = false;

  function write() {
    timer = null;
    last = now();
    fresh = true;
    queueMicrotask(() => { fresh = false; });
    try {
      fs.writeFileSync(file, String(last) + '\n', { mode: 0o600 });
    } catch (e) {
      log?.(`backup trigger: write failed (${(e && e.code) || 'error'})`);
    }
  }

  function kick() {
    if (!file || timer || fresh) return;
    const wait = last + MIN_GAP_MS - now();
    if (wait <= 0) return write();
    timer = setT(write, wait);
    if (timer && typeof timer.unref === 'function') timer.unref();
  }

  function stop() {
    if (timer) clearT(timer);
    timer = null;
  }

  return { kick, stop };
}

module.exports = { backupFlagPath, createBackupTrigger, MIN_GAP_MS };
