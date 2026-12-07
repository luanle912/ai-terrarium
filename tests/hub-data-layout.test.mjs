import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { openData } = require('../hub/data.js');

const fresh = () => openData(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hub-layout-')), 'hub.sqlite'));
let n = 0;
function mkIsland(db) {
  n++;
  const u = db.createUser({ googleSub: 'sub-' + n, email: `u${n}@example.com`, accountSecretEnc: new Uint8Array([1]),
    ip: '10.0.0.1', now: 1000 });
  return db.createIsland({ id: 'isl' + n, userId: u.id, name: 'Isle' + n, nameKey: 'isle' + n, color: '#fff', now: 1000 }).id;
}

test('no row means rev 0 and the default', () => {
  const db = fresh(); const id = mkIsland(db);
  assert.equal(db.getLayout(id), null);
  assert.equal(db.getPrevLayout(id), null);
  assert.equal(db.getDraft(id), null);
});

test('putLayout with the current rev wins once; the same baseRev again loses and reports the rev', () => {
  const db = fresh(); const id = mkIsland(db);
  assert.deepEqual(db.putLayout({ islandId: id, baseRev: 0, doc: 'A', now: 10 }), { ok: true, rev: 1 });
  assert.deepEqual(db.putLayout({ islandId: id, baseRev: 0, doc: 'B', now: 11 }), { ok: false, rev: 1 });
  assert.deepEqual(db.getLayout(id), { rev: 1, doc: 'A', savedAt: 10 });
});

test('the winner becomes current, the old current becomes prev, the draft is gone', () => {
  const db = fresh(); const id = mkIsland(db);
  db.putLayout({ islandId: id, baseRev: 0, doc: 'A', now: 10 });
  assert.ok(db.putDraft({ islandId: id, baseRev: 1, doc: 'D', tab: 't1', now: 12, take: false, lockMs: 5000 }).ok);
  assert.deepEqual(db.putLayout({ islandId: id, baseRev: 1, doc: 'B', now: 20 }), { ok: true, rev: 2 });
  assert.deepEqual(db.getLayout(id), { rev: 2, doc: 'B', savedAt: 20 });
  assert.deepEqual(db.getPrevLayout(id), { rev: 1, doc: 'A', savedAt: 20 }); // savedAt: when it was replaced
  assert.equal(db.getDraft(id), null);
  assert.equal(db.layoutInfo(id).rev, 2);
});

test('putLayout doc null (back to default) keeps rev counting up and keeps prev', () => {
  const db = fresh(); const id = mkIsland(db);
  db.putLayout({ islandId: id, baseRev: 0, doc: 'A', now: 10 });
  assert.deepEqual(db.putLayout({ islandId: id, baseRev: 1, doc: null, now: 20 }), { ok: true, rev: 2 });
  assert.deepEqual(db.getLayout(id), { rev: 2, doc: null, savedAt: 20 });
  assert.equal(db.getPrevLayout(id).doc, 'A');
  assert.deepEqual(db.putLayout({ islandId: id, baseRev: 2, doc: 'C', now: 30 }), { ok: true, rev: 3 });
  assert.deepEqual(db.getPrevLayout(id), { rev: 2, doc: null, savedAt: 30 });
});

test('putLayout is refused while another tab holds a fresh draft', () => {
  const db = fresh(); const id = mkIsland(db);
  db.putDraft({ islandId: id, baseRev: 0, doc: 'D', tab: 't1', now: 100, take: false, lockMs: 5000 });
  assert.deepEqual(db.putLayout({ islandId: id, baseRev: 0, doc: 'X', now: 200, tab: 't2', lockMs: 5000 }),
    { ok: false, rev: 0, held: { tab: 't1', at: 100 } });
  assert.equal(db.getLayout(id), null);
  assert.equal(db.putLayout({ islandId: id, baseRev: 0, doc: 'X', now: 200, tab: 't1', lockMs: 5000 }).ok, true);
  db.putDraft({ islandId: id, baseRev: 1, doc: 'D', tab: 't1', now: 300, take: false, lockMs: 5000 });
  assert.equal(db.putLayout({ islandId: id, baseRev: 1, doc: 'Y', now: 6000, tab: 't2', lockMs: 5000 }).ok, true);
});

test('putDraft by another tab within lockMs is held; with take it wins; after lockMs it wins', () => {
  const db = fresh(); const id = mkIsland(db);
  const put = (tab, now, take = false) => db.putDraft({ islandId: id, baseRev: 0, doc: 'd-' + tab, tab, now, take, lockMs: 5000 });
  assert.deepEqual(put('t1', 100), { ok: true, at: 100 });
  assert.deepEqual(put('t1', 200), { ok: true, at: 200 });
  assert.deepEqual(put('t2', 300), { held: { tab: 't1', at: 200 } });
  assert.equal(db.getDraft(id).tab, 't1');
  assert.deepEqual(put('t2', 300, true), { ok: true, at: 300 });
  assert.deepEqual(db.getDraft(id), { baseRev: 0, doc: 'd-t2', tab: 't2', at: 300 });
  assert.deepEqual(put('t1', 5300), { ok: true, at: 5300 });
  assert.equal(db.getDraft(id).tab, 't1');
});

test('putDraft on an old baseRev is stale and reports the rev', () => {
  const db = fresh(); const id = mkIsland(db);
  db.putLayout({ islandId: id, baseRev: 0, doc: 'A', now: 10 });
  assert.deepEqual(db.putDraft({ islandId: id, baseRev: 0, doc: 'D', tab: 't1', now: 20, take: false, lockMs: 5000 }),
    { stale: true, rev: 1 });
  assert.equal(db.getDraft(id), null);
});

test('touchDraft refreshes only the holder; dropDraft by a non-holder is held and removes nothing', () => {
  const db = fresh(); const id = mkIsland(db);
  assert.equal(db.dropDraft(id, 't1'), 'none');
  assert.equal(db.touchDraft(id, 't1', 5), false);
  db.putDraft({ islandId: id, baseRev: 0, doc: 'D', tab: 't1', now: 100, take: false, lockMs: 5000 });
  assert.equal(db.touchDraft(id, 't2', 150), false);
  assert.equal(db.getDraft(id).at, 100);
  assert.equal(db.touchDraft(id, 't1', 150), true);
  assert.equal(db.getDraft(id).at, 150);
  assert.equal(db.dropDraft(id, 't2'), 'held');
  assert.ok(db.getDraft(id));
  assert.equal(db.dropDraft(id, 't1'), 'ok');
  assert.equal(db.getDraft(id), null);
});

test('dropDraft with now and lockMs drops another tab draft only once its lock is stale', () => {
  const db = fresh(); const id = mkIsland(db);
  db.putDraft({ islandId: id, baseRev: 0, doc: 'D', tab: 't1', now: 100, take: false, lockMs: 5000 });
  assert.equal(db.dropDraft(id, 't2', { now: 5099, lockMs: 5000 }), 'held');
  assert.ok(db.getDraft(id));
  assert.equal(db.dropDraft(id, 't2', { now: 5100, lockMs: 5000 }), 'ok');
  assert.equal(db.getDraft(id), null);
});

test('deleting the island removes layout and draft', () => {
  const db = fresh(); const id = mkIsland(db);
  db.putLayout({ islandId: id, baseRev: 0, doc: 'A', now: 10 });
  db.putDraft({ islandId: id, baseRev: 1, doc: 'D', tab: 't1', now: 12, take: false, lockMs: 5000 });
  assert.ok(db.deleteIsland(id));
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM layouts').get().n, 0);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM layout_drafts').get().n, 0);
});
