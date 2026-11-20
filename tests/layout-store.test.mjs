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
  const r = s.put(big, 0)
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
  assert.deepEqual(s.put(D, 3), { ok: false, status: 409, rev: 0 })
  const bad = s.put({ ...D, size: 'xl' }, 0)
  assert.equal(bad.status, 422)
  assert.ok(bad.issues.length)
  assert.deepEqual(s.put(D, 0), { ok: true, rev: 1 })
  assert.deepEqual(s.get(), { rev: 1, layout: D })
  const file = path.join(dir, FILE)
  assert.equal(fs.statSync(file).mode & 0o777, 0o600)
  const onDisk = JSON.parse(fs.readFileSync(file, 'utf8'))
  assert.equal(onDisk.rev, 1)
  assert.ok(onDisk.savedAt > 0)
  assert.deepEqual(onDisk.layout, D)
  const moved = structuredClone(D)
  moved.items.find(i => i.d === 'desk').x += 1
  assert.deepEqual(s.put(moved, 1), { ok: true, rev: 2 })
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
  assert.deepEqual(s.put(D, 0), { ok: true, rev: 1 })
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
  assert.deepEqual(s.get(), { rev: 0, layout: null })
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
  assert.equal(s.rev(), 0)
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
  assert.deepEqual(s.put(D, 1), { ok: true, rev: 2 })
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
