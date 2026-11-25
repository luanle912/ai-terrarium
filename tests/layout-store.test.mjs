// lib/layout-store.js: the server's copy of the layout document (docs/specs/2026-11-20-island-builder-design.md §8),
// read from and written to a temporary directory only. Broken files (Review Focus 5 of
// docs/plans/2026-11-20-island-builder-gd1-plan.md): cut-off JSON, a newer `v`, an unknown `def`, a 300 KB body.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { loadWeb } from './web.mjs'
import { oldBlank } from './gd4a-docs.mjs'
const { LayoutShrink } = loadWeb('layout-shrink')
const require = createRequire(import.meta.url)
const { createLayoutStore, retryingLoader, FILE } = require('../lib/layout-store.js')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutSchema } = loadWeb('layout-schema')

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'terr-layout-'))
// a file written now, dated 10 s ago: settled (a file saved under 2 s ago may be a hand edit half written)
const write = (dir, text, { fresh = false } = {}) => {
  const f = path.join(dir, FILE)
  fs.writeFileSync(f, text)
  if (!fresh) fs.utimesSync(f, new Date(Date.now() - 10_000), new Date(Date.now() - 10_000))
}
const saved = (rev, layout) => JSON.stringify({ rev, savedAt: 1, layout })
const bads = dir => fs.readdirSync(dir).filter(f => /^island-layout\.bad-\d+(-\d+)?\.json$/.test(f)).sort()
const D = LayoutDefault.make()

test('no file: revision 0 and no layout (the default), no notice', async () => {
  const s = await createLayoutStore(tmpDir())
  assert.deepEqual(s.get(), { rev: 0, layout: null })
  assert.equal(s.rev(), 0)
  assert.equal(s.notice(), null)
})

test('a good file is served as it was saved', async () => {
  const dir = tmpDir()
  write(dir, saved(4, D))
  const s = await createLayoutStore(dir)
  assert.deepEqual(s.get(), { rev: 4, layout: D })
  assert.equal(s.rev(), 4)
  assert.deepEqual(bads(dir), [])
})

test('cut-off JSON: moved to island-layout.bad-<ts>.json, served as null with notice reset-bad', async () => {
  const dir = tmpDir(),
    text = saved(4, D).slice(0, 200)
  write(dir, text)
  const s = await createLayoutStore(dir, { now: () => 1234 })
  assert.deepEqual(s.get(), { rev: 0, layout: null, notice: 'reset-bad' })
  assert.equal(s.notice(), 'reset-bad')
  assert.deepEqual(bads(dir), ['island-layout.bad-1234.json'])
  assert.equal(fs.readFileSync(path.join(dir, 'island-layout.bad-1234.json'), 'utf8'), text, 'the bytes are kept')
  assert.ok(!fs.existsSync(path.join(dir, FILE)), 'the broken file is out of the way')
  assert.equal(s.rev(), 0, 'and stays served as null on the next look')
  assert.equal(s.notice(), 'reset-bad')
})

test('a document that is JSON but not a layout is reset the same way', async () => {
  for (const body of ['[1,2]', saved(3, { v: 1, size: 'm' }), saved(3, { ...D, items: 'none' }), '{"rev":-1}']) {
    const dir = tmpDir()
    write(dir, body)
    const s = await createLayoutStore(dir)
    assert.equal(s.get().layout, null, body.slice(0, 40))
    assert.equal(s.notice(), 'reset-bad', body.slice(0, 40))
    assert.equal(bads(dir).length, 1)
  }
})

test('a v newer than this code: backed up, served as null with notice reset-newer, the file left for a later code',
  async () => {
    const dir = tmpDir(),
      text = saved(7, { ...D, v: LayoutSchema.VERSION + 1 })
    write(dir, text)
    const s = await createLayoutStore(dir, { now: () => 99 })
    assert.deepEqual(s.get(), { rev: 7, layout: null, notice: 'reset-newer' })
    assert.deepEqual(bads(dir), ['island-layout.bad-99.json'])
    assert.equal(fs.readFileSync(path.join(dir, FILE), 'utf8'), text)
    // the next start backs the same bytes up no second time
    await createLayoutStore(dir, { now: () => 100 })
    assert.deepEqual(bads(dir), ['island-layout.bad-99.json'])
  })

test('an unknown def is kept in the document as it is (a later version builds it)', async () => {
  const dir = tmpDir(),
    doc = structuredClone(D)
  doc.items.push({ id: 'i900', d: 'rocket.ship', x: 3, y: 3, zz: { later: true } })
  doc.later = ['field']
  write(dir, saved(2, doc))
  const s = await createLayoutStore(dir)
  assert.deepEqual(s.get().layout, doc)
  assert.equal(s.notice(), null)
})

test('a 300 KB document is over MAX_BYTES: reset-bad on read, 422 on put', async () => {
  const big = structuredClone(D)
  for (let i = 0; JSON.stringify(big).length < 300 * 1024; i++)
    big.items.push({ id: 'big' + i, d: 'pot', x: 1, y: 1, o: { pad: 'x'.repeat(200) } })
  const dir = tmpDir()
  write(dir, saved(1, big))
  const s = await createLayoutStore(dir)
  assert.equal(s.get().layout, null)
  assert.equal(s.notice(), 'reset-bad')
  const r = await s.put(big, 0)
  assert.equal(r.status, 422)
  assert.ok(r.issues.some(e => /MAX_BYTES/.test(e)))
})

test('only the three newest bad-* files are kept', async () => {
  const dir = tmpDir()
  for (let t = 1; t <= 5; t++) {
    write(dir, '{"rev": ' + t)
    await createLayoutStore(dir, { now: () => t * 1000 })
  }
  assert.deepEqual(bads(dir), [3000, 4000, 5000].map(t => `island-layout.bad-${t}.json`))
})

test('two backups in the same millisecond do not overwrite each other', async () => {
  const dir = tmpDir()
  for (const body of ['{"a"', '{"b"']) {
    write(dir, body)
    await createLayoutStore(dir, { now: () => 5 })
  }
  assert.equal(bads(dir).length, 2)
})

test('put: compare-and-set on baseRev, checked, written whole with mode 0600, the previous one kept', async () => {
  const dir = tmpDir()
  const s = await createLayoutStore(dir)
  assert.deepEqual(await s.put(D, 3), { ok: false, status: 409, rev: 0 })
  const bad = await s.put({ ...D, size: 'xl' }, 0)
  assert.equal(bad.status, 422)
  assert.ok(bad.issues.length)
  assert.deepEqual(await s.put(D, 0), { ok: true, rev: 1 })
  assert.deepEqual(s.get(), { rev: 1, layout: D })
  const file = path.join(dir, FILE)
  assert.equal(fs.statSync(file).mode & 0o777, 0o600)
  const onDisk = JSON.parse(fs.readFileSync(file, 'utf8'))
  assert.equal(onDisk.rev, 1)
  assert.ok(onDisk.savedAt > 0)
  assert.deepEqual(onDisk.layout, D)
  const moved = structuredClone(D)
  moved.items.find(i => i.d === 'desk').x += 1
  assert.deepEqual(await s.put(moved, 1), { ok: true, rev: 2 })
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'island-layout.prev.json'), 'utf8')).layout, D)
  assert.equal(fs.statSync(path.join(dir, 'island-layout.prev.json')).mode & 0o777, 0o600)
  assert.deepEqual(fs.readdirSync(dir).filter(f => f.endsWith('.tmp')), [], 'no temp file left')
  // a store started afresh reads what was put
  assert.deepEqual((await createLayoutStore(dir)).get(), { rev: 2, layout: moved })
})

test('a put clears the notice of a reset file', async () => {
  const dir = tmpDir()
  write(dir, '{')
  const s = await createLayoutStore(dir)
  assert.equal(s.notice(), 'reset-bad')
  assert.deepEqual(await s.put(D, 0), { ok: true, rev: 1 })
  assert.equal(s.notice(), null)
  assert.deepEqual(s.get(), { rev: 1, layout: D })
})

test('the file changed by hand is read again: a new rev is served without a restart', async () => {
  const dir = tmpDir()
  write(dir, saved(1, D))
  const s = await createLayoutStore(dir)
  assert.equal(s.rev(), 1)
  const moved = structuredClone(D)
  moved.items.find(i => i.d === 'desk').x += 1
  write(dir, saved(2, moved) + '\n')
  assert.equal(s.rev(), 2)
  assert.deepEqual(s.get(), { rev: 2, layout: moved })
  fs.rmSync(path.join(dir, FILE))
  // (whole-branch review of phase 2: revisions never repeat) the default again, under the next revision, not 0
  assert.deepEqual(s.get(), { rev: 3, layout: null })
})

test('an older v is brought up to date, the original kept as pre-migrate-v<N>, notice migrated', async () => {
  const dir = tmpDir(),
    old = { ...structuredClone(D), v: 0 }
  write(dir, saved(5, old))
  // this code has no older version yet: a migration that knows v 0 stands in for LayoutMigrate.up
  const migrate = d => (d.v === 0 ? { doc: { ...d, v: 1 }, from: 0 } : { doc: d, from: d.v })
  const s = await createLayoutStore(dir, { migrate })
  assert.deepEqual(s.get(), { rev: 5, layout: D, notice: 'migrated' })
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'island-layout.pre-migrate-v0.json'), 'utf8')).layout, old)
})

// GĐ4a Task 12: a large island saved before it shrank (its scenery where the old land had it) is fitted to its land
// by LayoutMigrate (shrunk), served so, the file kept as it was, and the page told as of a migrated file
test('a large island saved before Task 12 shrank it: served fitted to its land, notice migrated, the original kept',
  async () => {
    // (GĐ4a's blank island, tests/gd4a-docs.mjs, its pieces where the land before Task 12 had them)
    const dir = tmpDir(),
      old = oldBlank('l')
    old.items = old.items.map(it =>
      it.d === 'scenery.mountain.l' ? { ...it, x: it.x - 3, y: it.y - 3 } : { ...it, x: it.x + 3, y: it.y + 3 })
    write(dir, saved(4, old))
    const s = await createLayoutStore(dir)
    assert.deepEqual(s.get(), { rev: 4, layout: LayoutShrink.seed(oldBlank('l')), notice: 'migrated' })
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'island-layout.pre-migrate-v1.json'), 'utf8')).layout, old)
    // one of today: no notice
    const dir2 = tmpDir()
    write(dir2, saved(4, LayoutDefault.blank('l')))
    assert.deepEqual((await createLayoutStore(dir2)).get(), { rev: 4, layout: LayoutDefault.blank('l') })
  })

test('a file saved under 2 s ago that reads badly is not set aside: the last good one stays served', async () => {
  const dir = tmpDir()
  write(dir, saved(1, D))
  const s = await createLayoutStore(dir, { retryMs: 20 })
  write(dir, saved(2, D).slice(0, 100), { fresh: true }) // a hand edit half written
  assert.deepEqual(s.get(), { rev: 1, layout: D })
  assert.deepEqual(bads(dir), [])
  // saved in full a moment later: followed
  const moved = structuredClone(D)
  moved.items.find(i => i.d === 'desk').x += 1
  write(dir, saved(2, moved), { fresh: true })
  assert.deepEqual(s.get(), { rev: 2, layout: moved })
  assert.deepEqual(bads(dir), [])
})

test('a settled bad file is set aside only when it is still bad on a look retryMs later', async () => {
  const dir = tmpDir()
  write(dir, saved(1, D))
  const s = await createLayoutStore(dir, { retryMs: 30 })
  write(dir, '{"rev": 2, "lay')
  assert.equal(s.rev(), 1, 'the first look keeps the good one')
  assert.deepEqual(bads(dir), [])
  await new Promise(r => setTimeout(r, 40))
  assert.equal(s.rev(), 2, 'served as null under the next revision (revisions never repeat)')
  assert.equal(s.notice(), 'reset-bad')
  assert.equal(bads(dir).length, 1)
})

test('a read that fails (EACCES) never sets a good file aside', { skip: process.getuid?.() === 0 }, async () => {
  const dir = tmpDir()
  write(dir, saved(1, D))
  const s = await createLayoutStore(dir, { retryMs: 1 })
  const f = path.join(dir, FILE)
  write(dir, saved(2, D) + ' ')
  fs.chmodSync(f, 0o000)
  try {
    for (let i = 0; i < 3; i++) {
      assert.deepEqual(s.get(), { rev: 1, layout: D })
      await new Promise(r => setTimeout(r, 5))
    }
    assert.deepEqual(bads(dir), [])
  } finally {
    fs.chmodSync(f, 0o600)
  }
  assert.equal(s.rev(), 2, 'readable again: read')
  // and at start: no file is moved, nothing served yet
  fs.chmodSync(f, 0o000)
  try {
    assert.deepEqual((await createLayoutStore(dir, { retryMs: 1 })).get(), { rev: 0, layout: null })
    assert.ok(fs.existsSync(f))
  } finally {
    fs.chmodSync(f, 0o600)
  }
})

// Whole-branch review of phase 1: a config dir made earlier with loose permissions is tightened by the first write, as
// the config's own (lib/terrarium-config.js repairModes): 0700 the dir, 0600 the file.
test('a write tightens a loose config dir to 0700 and a loose file to 0600, and says so', async () => {
  const dir = tmpDir()
  fs.chmodSync(dir, 0o755)
  write(dir, saved(1, D))
  fs.chmodSync(path.join(dir, FILE), 0o644)
  const told = []
  const s = await createLayoutStore(dir, { warn: m => told.push(m) })
  assert.deepEqual(await s.put(D, 1), { ok: true, rev: 2 })
  assert.equal(fs.statSync(dir).mode & 0o777, 0o700)
  assert.equal(fs.statSync(path.join(dir, FILE)).mode & 0o777, 0o600)
  assert.ok(told.some(m => /tightened .* from 755 to 700/.test(m)), JSON.stringify(told))
})

// server.js loads the store through retryingLoader: a failed load is never kept.
test('retryingLoader: success kept; a failure retried on the next ask after the backoff, not before', async () => {
  let t = 0, calls = 0, fail = true
  const get = retryingLoader(async () => {
    calls++
    if (fail) throw new Error('no store ' + calls)
    return 'store'
  }, { clock: () => t, backoffMs: 5000 })
  await assert.rejects(get(), /no store 1/)
  t = 4999
  await assert.rejects(get(), /no store 1/, 'within the backoff: the same failure, no new try')
  assert.equal(calls, 1)
  t = 5000
  fail = false
  assert.equal(await get(), 'store')
  assert.equal(calls, 2)
  fail = true
  t = 99999
  assert.equal(await get(), 'store', 'a store loaded is kept')
  assert.equal(calls, 2)
})

// GĐ2 Task 11: the editor's Done (put), its draft and the lock that keeps one tab building at a time.
const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'))
const DRAFT_FILE = 'island-layout.draft.json'
const twoDesks = () => {
  const d = structuredClone(D)
  d.items.push({ ...structuredClone(d.items.find(i => i.id === 'desk.0')), id: 'desk.on.desk' })
  return d
}
const movedDesk = () => {
  const d = structuredClone(D)
  d.items.find(i => i.d === 'desk').x += 1
  return d
}

test('put with the right baseRev: rev + 1, the file before it in prev, the draft removed', async () => {
  const dir = tmpDir()
  write(dir, saved(4, D))
  const s = await createLayoutStore(dir)
  assert.deepEqual(await s.putDraft(movedDesk(), { tab: 'A', baseRev: 4 }), { ok: true, at: s.draft().at })
  assert.ok(fs.existsSync(path.join(dir, DRAFT_FILE)))
  const before = fs.readFileSync(path.join(dir, FILE))
  assert.deepEqual(await s.put(movedDesk(), 4, { tab: 'A' }), { ok: true, rev: 5 })
  assert.deepEqual(fs.readFileSync(path.join(dir, 'island-layout.prev.json')), before)
  assert.equal(fs.existsSync(path.join(dir, DRAFT_FILE)), false, 'the draft is gone')
  assert.equal(s.draft(), null)
  assert.deepEqual(s.get(), { rev: 5, layout: movedDesk() })
  assert.deepEqual(await s.put(D, 4, { tab: 'A' }), { ok: false, status: 409, rev: 5 }, 'an old baseRev')
  assert.equal(s.rev(), 5)
})

test('put: a desk on a desk is refused 422 fit.overlap, nothing written', async () => {
  const dir = tmpDir()
  const s = await createLayoutStore(dir)
  const r = await s.put(twoDesks(), 0, { tab: 'A' })
  assert.equal(r.status, 422)
  assert.ok(r.issues.some(i => i.code === 'fit.overlap' && i.cls === 'reject'), JSON.stringify(r.issues))
  assert.ok(r.issues.every(i => i.cls !== 'warn'), 'only what refuses it')
  assert.equal(fs.existsSync(path.join(dir, FILE)), false)
  assert.equal(s.rev(), 0)
  assert.equal((await s.putDraft(twoDesks(), { tab: 'A', baseRev: 0 })).status, 422, 'a draft may not hold it either')
})

test('pending is refused for the live layout and allowed in a draft; warnings are saved and returned', async () => {
  let issues = []
  const s = await createLayoutStore(tmpDir(), { check: async () => issues })
  issues = [{ code: 'reach.lost', cls: 'pending', id: 'desk.0' }, { code: 'warn.noDesk', cls: 'warn', id: null }]
  assert.deepEqual(await s.put(D, 0, { tab: 'A' }), { ok: false, status: 422, issues: [issues[0]] })
  assert.equal((await s.putDraft(D, { tab: 'A', baseRev: 0 })).ok, true)
  issues = [issues[1]]
  assert.deepEqual(await s.put(D, 0, { tab: 'A' }), { ok: true, rev: 1, issues })
})

test('a schema error is 422 with its message; a checker that fails is 500; null puts the default back', async () => {
  let fail = false
  const s = await createLayoutStore(tmpDir(), { check: async () => { if (fail) throw new Error('down'); return [] } })
  const r = await s.put({ ...D, size: 'xl' }, 0, { tab: 'A' })
  assert.equal(r.status, 422)
  assert.ok(r.issues.every(e => typeof e === 'string'))
  fail = true
  assert.deepEqual(await s.put(D, 0, { tab: 'A' }), { ok: false, status: 500 })
  assert.deepEqual(await s.putDraft(D, { tab: 'A', baseRev: 0 }), { ok: false, status: 500 })
  assert.deepEqual(await s.put(null, 0, { tab: 'A' }), { ok: true, rev: 1 }, 'null is not checked')
  assert.deepEqual(s.get(), { rev: 1, layout: null })
})

test('two puts on the same baseRev at once: one is saved, the other 409', async () => {
  const s = await createLayoutStore(tmpDir())
  const [a, b] = await Promise.all([s.put(D, 0, { tab: 'A' }), s.put(movedDesk(), 0, { tab: 'A' })])
  assert.deepEqual([a, b].map(r => r.ok).sort(), [false, true])
  assert.deepEqual([a, b].find(r => !r.ok), { ok: false, status: 409, rev: 1 })
})

test('the lock: A drafts, B without take 409 { editor: A }; B takes; A refused; after 60 s anyone takes it', async () => {
  let t = 1_000_000
  const dir = tmpDir()
  const s = await createLayoutStore(dir, { now: () => t })
  assert.deepEqual(await s.putDraft(D, { tab: 'A', baseRev: 0 }), { ok: true, at: t })
  const f = path.join(dir, DRAFT_FILE)
  assert.equal(fs.statSync(f).mode & 0o777, 0o600)
  assert.deepEqual(readJson(f), { editor: 'A', at: t, baseRev: 0, layout: D })
  assert.deepEqual(s.draft(), { layout: D, baseRev: 0, editor: 'A', at: t })
  assert.deepEqual(s.get().draft, { ...s.draft(), fresh: true }, 'GET carries the draft, its lock fresh')
  t += 1000
  assert.deepEqual(await s.putDraft(movedDesk(), { tab: 'B', baseRev: 0 }), { ok: false, status: 409, editor: 'A',
    at: t - 1000 })
  assert.deepEqual(s.dropDraft('B'), { ok: false, status: 409, editor: 'A', at: t - 1000 }, 'nor may B drop it')
  assert.deepEqual(await s.put(movedDesk(), 0, { tab: 'B' }), { ok: false, status: 409, rev: 0, editor: 'A',
    at: t - 1000 }, 'nor save over it')
  assert.deepEqual(await s.putDraft(movedDesk(), { tab: 'B', baseRev: 0, take: true }), { ok: true, at: t })
  assert.equal(s.draft().editor, 'B')
  t += 1000
  assert.deepEqual(await s.putDraft(D, { tab: 'A', baseRev: 0 }), { ok: false, status: 409, editor: 'B', at: t - 1000 },
    'the tab taken over: its next save is refused')
  assert.equal((await s.put(D, 0, { tab: 'A' })).status, 409)
  assert.deepEqual(s.draft().layout, movedDesk(), "B's draft stands")
  // B goes quiet: 60 s after its last save the lock is anyone's
  t += 59_000 - 1
  assert.equal((await s.putDraft(D, { tab: 'A', baseRev: 0 })).status, 409, 'not yet at 59.999 s')
  t += 1
  assert.deepEqual(await s.putDraft(D, { tab: 'A', baseRev: 0 }), { ok: true, at: t }, 'no take needed')
  assert.equal(s.draft().editor, 'A')
  // a fresh store (the server started again) reads the draft back
  assert.deepEqual((await createLayoutStore(dir, { now: () => t })).draft(), s.draft())
  assert.deepEqual(s.dropDraft('A'), { ok: true })
  assert.equal(fs.existsSync(f), false)
  assert.deepEqual(s.dropDraft('A'), { ok: true }, 'no draft: nothing to drop')
})

// GĐ4b Task 10 (Task 3 carry): a draft refused (422) still holds the tab's lock (it is still building): its draft as it
// last landed, at now; another tab's refused draft renews nothing; nor does one with no draft of its own
test('a refused draft (422) holds the lock again: B is refused 60 s after A\'s last good save', async () => {
  let t = 1_000_000
  const dir = tmpDir()
  const s = await createLayoutStore(dir, { now: () => t })
  assert.deepEqual(await s.putDraft(D, { tab: 'A', baseRev: 0 }), { ok: true, at: t })
  t += 50_000
  assert.equal((await s.putDraft(twoDesks(), { tab: 'A', baseRev: 0 })).status, 422)
  assert.deepEqual(s.draft(), { layout: D, baseRev: 0, editor: 'A', at: t }, 'the good draft kept, its lock renewed')
  t += 30_000 // 80 s after the good save, 30 s after the refused one
  assert.deepEqual(await s.putDraft(movedDesk(), { tab: 'B', baseRev: 0 }), { ok: false, status: 409, editor: 'A',
    at: t - 30_000 })
  // B's refused draft renews nothing of A's
  assert.equal((await s.putDraft(twoDesks(), { tab: 'B', baseRev: 0, take: true })).status, 422)
  assert.equal(s.draft().editor, 'A')
  assert.equal(s.draft().at, t - 30_000)
  // a tab with no draft of its own: none made by a refusal
  assert.deepEqual(s.dropDraft('A'), { ok: true })
  assert.equal((await s.putDraft(twoDesks(), { tab: 'A', baseRev: 0 })).status, 422)
  assert.equal(s.draft(), null)
})

test('a take only wins over the lock it saw: a third tab taking meanwhile is not overwritten', async () => {
  let release
  const gate = new Promise(r => (release = r))
  let slow = false
  const s = await createLayoutStore(tmpDir(), { check: async () => { if (slow) await gate; return [] } })
  await s.putDraft(D, { tab: 'A', baseRev: 0 })
  slow = true
  const b = s.putDraft(D, { tab: 'B', baseRev: 0, take: true })
  slow = false
  assert.equal((await s.putDraft(D, { tab: 'C', baseRev: 0, take: true })).ok, true)
  release()
  assert.equal((await b).status, 409)
  assert.equal((await b).editor, 'C')
})

test('a draft file that does not read as one is no draft, and the next save replaces it', async () => {
  const dir = tmpDir()
  fs.writeFileSync(path.join(dir, DRAFT_FILE), '{"editor": "A", "at": 1', { mode: 0o600 })
  const s = await createLayoutStore(dir)
  assert.equal(s.draft(), null)
  assert.deepEqual(s.get(), { rev: 0, layout: null })
  assert.equal((await s.putDraft(D, { tab: 'B', baseRev: 0 })).ok, true)
  assert.equal(s.draft().editor, 'B')
})

// Phase-1 review: repairModes looks at a link itself (lstat) and never chmods what it points to.
test('repairModes leaves a symbolic link and its target alone', () => {
  const { repairModes } = require('../lib/terrarium-config.js')
  const tmp = tmpDir(), outside = path.join(tmp, 'outside'), dir = path.join(tmp, 'cfg')
  fs.mkdirSync(outside, { mode: 0o755 })
  fs.chmodSync(outside, 0o755)
  fs.writeFileSync(path.join(outside, 'target.json'), '{}', { mode: 0o644 })
  fs.chmodSync(path.join(outside, 'target.json'), 0o644)
  fs.mkdirSync(dir, { mode: 0o700 })
  fs.symlinkSync(path.join(outside, 'target.json'), path.join(dir, 'f.json'))
  const told = []
  repairModes(dir, path.join(dir, 'f.json'), m => told.push(m))
  const linkDir = path.join(tmp, 'linked-cfg')
  fs.symlinkSync(outside, linkDir)
  repairModes(linkDir, path.join(linkDir, 'none.json'), m => told.push(m))
  assert.equal(fs.statSync(path.join(outside, 'target.json')).mode & 0o777, 0o644, 'a linked file')
  assert.equal(fs.statSync(outside).mode & 0o777, 0o755, 'a linked dir')
  assert.deepEqual(told, [])
})

// GĐ2 Task 14 fix round: a draft write whose rules are still running when Done (put) or Cancel (dropDraft) goes
// through is refused (409 stale) and writes nothing: the draft never comes back after them.
test('a draft in flight then Done, or then Cancel: refused stale, no draft file left', async () => {
  for (const after of ['done', 'cancel']) {
    const dir = tmpDir()
    let release = null
    let slow = false
    const check = async () => {
      if (slow) await new Promise(r => (release = r))
      return []
    }
    const s = await createLayoutStore(dir, { check })
    slow = true
    const inFlight = s.putDraft(D, { tab: 'A', baseRev: 0 })
    await new Promise(r => setImmediate(r))
    slow = false
    if (after === 'done') assert.equal((await s.put(D, 0, { tab: 'A' })).ok, true, after)
    else assert.deepEqual(s.dropDraft('A'), { ok: true }, after)
    release()
    const r = await inFlight
    assert.deepEqual(r, { ok: false, status: 409, stale: true, rev: after === 'done' ? 1 : 0 }, after)
    assert.equal(s.draft(), null, after)
    assert.equal(fs.existsSync(path.join(dir, 'island-layout.draft.json')), false, after)
  }
})

test('a draft over a revision that is no longer the document\'s is refused stale', async () => {
  const s = await createLayoutStore(tmpDir(), { check: async () => [] })
  assert.equal((await s.put(D, 0, { tab: 'A' })).ok, true)
  assert.deepEqual(await s.putDraft(D, { tab: 'A', baseRev: 0 }), { ok: false, status: 409, stale: true, rev: 1 })
  assert.equal((await s.putDraft(D, { tab: 'A', baseRev: 1 })).ok, true)
})

// Whole-branch review of phase 2: a revision is never served twice for two documents. The file deleted (or set aside)
// by hand used to reset the revision to 0, so the next Done issued rev 1 again and a tab that had seen an older rev 1
// never fetched it.
test('revisions never repeat: a save, the file deleted by hand, a save: the revision goes on rising', async () => {
  const dir = tmpDir()
  const s = await createLayoutStore(dir)
  assert.deepEqual(await s.put(D, 0), { ok: true, rev: 1 })
  fs.rmSync(path.join(dir, FILE))
  const gone = s.rev()
  assert.ok(gone > 1, `the default again under a new revision, not 0 (${gone})`)
  assert.equal(s.rev(), gone, 'and the same one on the next look')
  const r = await s.put(D, gone)
  assert.ok(r.ok && r.rev > gone, JSON.stringify(r))
  // across a restart too: the file deleted while the server is stopped
  fs.rmSync(path.join(dir, FILE))
  const again = await createLayoutStore(dir)
  assert.ok(again.rev() > r.rev, `after a restart: ${again.rev()} > ${r.rev}`)
  assert.equal((await createLayoutStore(dir)).rev(), again.rev(), 'a restart with nothing changed keeps it')
  // a file put back by hand with an old rev (a copy of the first save) is a new document to the page: a new revision
  write(dir, saved(1, D))
  assert.ok(again.rev() > r.rev + 1, `the old file back: ${again.rev()}`)
  // a bad file set aside: the next revision as well
  const bad = tmpDir()
  const b = await createLayoutStore(bad, { retryMs: 1 })
  assert.deepEqual(await b.put(D, 0), { ok: true, rev: 1 })
  write(bad, '{"rev": 1, "lay')
  b.rev()
  await new Promise(res => setTimeout(res, 5))
  assert.equal(b.rev(), 2)
  assert.equal(b.notice(), 'reset-bad')
  assert.equal((await b.put(D, 2)).rev, 3)
})

// Review carry: the rev side file (island-layout.rev.json).
const REVF = dir => path.join(dir, 'island-layout.rev.json')
test('rev file: mode 0600, written only when the served revision changes', async () => {
  const dir = tmpDir()
  const s = await createLayoutStore(dir)
  assert.deepEqual(await s.put(D, 0), { ok: true, rev: 1 })
  assert.equal(fs.statSync(REVF(dir)).mode & 0o777, 0o600)
  assert.deepEqual(JSON.parse(fs.readFileSync(REVF(dir), 'utf8')), { rev: 1, file: 1 })
  const m1 = fs.statSync(REVF(dir)).mtimeMs
  fs.utimesSync(REVF(dir), new Date(1000), new Date(1000))
  for (let i = 0; i < 3; i++) { s.rev(); s.get() }
  assert.equal(fs.statSync(REVF(dir)).mtimeMs, 1000, 'looking again writes nothing')
  assert.ok(m1 > 1000)
  await createLayoutStore(dir)
  assert.equal(fs.statSync(REVF(dir)).mtimeMs, 1000, 'a restart with nothing changed writes nothing')
  assert.ok((await s.put(D, 1)).ok)
  assert.notEqual(fs.statSync(REVF(dir)).mtimeMs, 1000, 'a new revision is written')
})

test('rev file: missing or corrupt falls back safely and never serves below the layout file', async () => {
  for (const bad of [null, '{"rev": 3, "fi', '[1]', '{"rev":-1,"file":2}', '{"rev":"x","file":1}', '{"rev":2}']) {
    const dir = tmpDir()
    write(dir, saved(6, D))
    if (bad !== null) fs.writeFileSync(REVF(dir), bad)
    const s = await createLayoutStore(dir)
    assert.equal(s.rev(), 6, `rev file ${bad}`)
    assert.equal(s.get().rev, 6)
  }
  // a record that stands below the file's own rev (edited by hand): not believed
  const dir = tmpDir()
  write(dir, saved(7, D))
  fs.writeFileSync(REVF(dir), JSON.stringify({ rev: 3, file: 7 }))
  assert.equal((await createLayoutStore(dir)).rev(), 7)
  // a rev file above the layout file's: kept for the same file rev, and the next save goes on above it
  const d2 = tmpDir()
  write(d2, saved(2, D))
  fs.writeFileSync(REVF(d2), JSON.stringify({ rev: 9, file: 2 }))
  const s2 = await createLayoutStore(d2)
  assert.equal(s2.rev(), 9)
  const r = await s2.put(D, 9)
  assert.ok(r.ok && r.rev > 9, JSON.stringify(r))
})

// GĐ4a Task 10 (Q12): the lock is fresh by the server's steady clock; `at` on the file is for show.
test('the lock by the steady clock: the wall clock back an hour after A saved, B is refused until 60 s of steady time', async () => {
  let wall = 1_000_000, steady = 5000
  const dir = tmpDir()
  const s = await createLayoutStore(dir, { now: () => wall, mono: () => steady })
  assert.deepEqual(await s.putDraft(D, { tab: 'A', baseRev: 0 }), { ok: true, at: 1_000_000 })
  wall -= 3_600_000
  steady += 59_999
  const no = await s.putDraft(movedDesk(), { tab: 'B', baseRev: 0 })
  assert.deepEqual(no, { ok: false, status: 409, editor: 'A', at: 1_000_000 }, 'at is as written, still refused')
  steady += 1
  assert.equal((await s.putDraft(movedDesk(), { tab: 'B', baseRev: 0 })).ok, true, 'won at 60 s steady')
  assert.equal(s.draft().editor, 'B')
})

test('the lock by the steady clock: the wall clock ahead an hour, A still holds until 60 s of steady time', async () => {
  let wall = 1_000_000, steady = 0
  const s = await createLayoutStore(tmpDir(), { now: () => wall, mono: () => steady })
  await s.putDraft(D, { tab: 'A', baseRev: 0 })
  wall += 3_600_000
  steady += 59_999
  assert.equal((await s.putDraft(D, { tab: 'B', baseRev: 0 })).status, 409)
  assert.equal(s.dropDraft('B').status, 409)
  steady += 1
  assert.deepEqual(s.dropDraft('B'), { ok: true })
})

test('a lock first read by a new server (a draft a day old) is fresh for 60 s of steady time from the reading', async () => {
  const dir = tmpDir()
  const first = await createLayoutStore(dir, { now: () => 1_000_000, mono: () => 0 })
  await first.putDraft(D, { tab: 'A', baseRev: 0 })
  let wall = 1_000_000 + 86_400_000, steady = 777
  const s = await createLayoutStore(dir, { now: () => wall, mono: () => steady })
  // first read at steady 777 (the draft is a day old by the wall)
  assert.deepEqual(s.draft(), first.draft())
  assert.deepEqual(await s.putDraft(movedDesk(), { tab: 'B', baseRev: 0 }), { ok: false, status: 409, editor: 'A',
    at: 1_000_000 })
  steady += 59_999
  assert.equal((await s.putDraft(movedDesk(), { tab: 'B', baseRev: 0 })).status, 409, 'not yet')
  steady += 1
  assert.equal((await s.putDraft(movedDesk(), { tab: 'B', baseRev: 0 })).ok, true)
})

// GĐ5 (Kiet, 25/11): the page judged a lock by `at` (a day old: free) while the server held it 60 s more after a
// restart, so Build opened, its first draft save was refused and Build closed again ("Another tab took over"). GET
// now says whether the lock is fresh by the server's own steady clock (fresh), and the page goes by that.
test('GET says whether the draft\'s lock is fresh by the steady clock: a day-old draft read by a new server is, for 60 s', async () => {
  const dir = tmpDir()
  const first = await createLayoutStore(dir, { now: () => 1_000_000, mono: () => 0 })
  await first.putDraft(D, { tab: 'A', baseRev: 0 })
  assert.equal(first.get().draft.fresh, true, 'just written')
  let wall = 1_000_000 + 86_400_000, steady = 777
  const s = await createLayoutStore(dir, { now: () => wall, mono: () => steady })
  assert.equal(s.get().draft.fresh, true, 'first read after a restart: fresh, as putDraft judges it')
  assert.equal((await s.putDraft(movedDesk(), { tab: 'B', baseRev: 0 })).status, 409, 'and B is refused alike')
  steady += 59_999
  assert.equal(s.get().draft.fresh, true)
  steady += 1
  assert.equal(s.get().draft.fresh, false, 'free at 60 s of steady time')
  assert.equal((await s.putDraft(movedDesk(), { tab: 'B', baseRev: 0 })).ok, true, 'and B wins alike')
  assert.equal(s.draft().fresh, undefined, 'the draft itself carries no fresh: only GET says it')
})

test('by default the steady clock is the process\'s own: a real store refuses B at once, and GET still carries at', async () => {
  const s = await createLayoutStore(tmpDir())
  const { at } = await s.putDraft(D, { tab: 'A', baseRev: 0 })
  assert.ok(Math.abs(at - Date.now()) < 5000)
  assert.equal((await s.putDraft(D, { tab: 'B', baseRev: 0 })).status, 409)
  assert.equal(s.get().draft.at, at)
})

// GĐ5 Task 9 (Q12): the island as it was before the last Done, read from island-layout.prev.json on each ask.
test('prev: none before two puts; after two, the first document with its savedAt', async () => {
  const dir = tmpDir()
  let t = 100
  const s = await createLayoutStore(dir, { now: () => t })
  assert.equal(s.prev(), null, 'a new store has no previous island')
  assert.deepEqual(await s.put(D, 0), { ok: true, rev: 1 })
  assert.equal(s.prev(), null, 'one Done over no file: nothing before it')
  t = 200
  assert.deepEqual(await s.put(movedDesk(), 1), { ok: true, rev: 2 })
  assert.deepEqual(s.prev(), { layout: D, savedAt: 100 })
  t = 300
  assert.deepEqual(await s.put(null, 2), { ok: true, rev: 3 })
  assert.deepEqual(s.prev(), { layout: movedDesk(), savedAt: 200 })
  assert.deepEqual(await s.put(D, 3), { ok: true, rev: 4 })
  assert.deepEqual(s.prev(), { layout: null, savedAt: 300 }, 'a default saved is a previous island too')
})

test('prev: a broken, foreign, newer or oversized prev file is null; nothing thrown, the file left as it was', async () => {
  const dir = tmpDir(), f = path.join(dir, 'island-layout.prev.json')
  const s = await createLayoutStore(dir)
  const big = JSON.stringify({ rev: 1, savedAt: 1, layout: { ...D, pad: 'x'.repeat(LayoutSchema.MAX_BYTES * 4) } })
  for (const body of ['{"rev": 2, "lay', '[]', '{"rev": 1}', 'null', saved(1, { ...D, v: LayoutSchema.VERSION + 1 }),
    saved(1, { ...D, size: 'xl' }), saved(1, { ...D, pad: 'x'.repeat(LayoutSchema.MAX_BYTES) }), big]) {
    fs.writeFileSync(f, body)
    assert.equal(s.prev(), null, body.slice(0, 40))
    assert.equal(fs.readFileSync(f, 'utf8'), body, 'the file is never touched')
    assert.deepEqual(bads(dir), [], 'never set aside')
  }
  // a directory where the file should be (a read that fails): null too
  fs.rmSync(f)
  fs.mkdirSync(f)
  assert.equal(s.prev(), null)
})

test('prev: an older document is brought up to this version and cleaned, as the file itself is', async () => {
  const dir = tmpDir()
  const old = oldBlank('s')
  fs.writeFileSync(path.join(dir, 'island-layout.prev.json'), JSON.stringify({ rev: 1, savedAt: 7, layout: old }))
  const s = await createLayoutStore(dir)
  write(dir, saved(1, old))
  const served = (await createLayoutStore(dir)).get().layout
  const p = s.prev()
  assert.equal(p.savedAt, 7)
  assert.deepEqual(p.layout, served, 'the same document the main file serves')
  assert.notDeepEqual(p.layout, old, 'brought up (GĐ4a: shrunk to its land)')
  // no savedAt (a hand-made file): null for it, the document still served
  fs.writeFileSync(path.join(dir, 'island-layout.prev.json'), JSON.stringify({ rev: 1, layout: D }))
  assert.deepEqual(s.prev(), { layout: D, savedAt: null })
})
