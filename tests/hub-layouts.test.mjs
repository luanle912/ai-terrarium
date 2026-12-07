// hub/layouts.js: the hub's per-island layout store (spec A3.3): save (size, migrate, clean, strip, banned words,
// the rules off the loop, compare-and-set), drafts and the tab lock, the check queue and the per-account limits.
// The checker is a fake injected as `check`, so a test decides when (and what) it answers.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { loadWeb } from './web.mjs'

const require = createRequire(import.meta.url)
const { openData } = require('../hub/data.js')
const { createLayouts, LOCK_MS, QUEUE_MAX, SAVES_PER_HOUR, BLOCK_MS, IP_CHECKS_MAX, DRAFT_BURST, DRAFT_PER_SEC } =
  require('../hub/layouts.js')
const { bannedIn } = require('../hub/names.js')
const { createLayoutStore } = require('../lib/layout-store.js')
const { LayoutSchema } = loadWeb('layout-schema')
const { LayoutMigrate } = loadWeb('layout-migrate')
const { LayoutDefault } = loadWeb('layout-default')

const D = LayoutDefault.make()
const HOUR = 3_600_000
let n = 0

// A check that answers when told: each call waits in `waits` ({doc, ok(issues), fail(err)}).
function gate() {
  const waits = []
  const check = doc => new Promise((ok, fail) => waits.push({ doc, ok, fail }))
  return { check, waits }
}
const tick = () => new Promise(r => setImmediate(r))
async function until(pred) {
  for (let i = 0; i < 200 && !pred(); i++) await tick()
  assert.ok(pred(), 'timed out waiting')
}

function setup({ check = async () => [], migrate = LayoutMigrate, banned = ['badword'] } = {}) {
  const db = openData(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hub-layouts-')), 'hub.sqlite'))
  n++
  const u = db.createUser({ googleSub: 'sub-' + n, email: `u${n}@example.com`, accountSecretEnc: new Uint8Array([1]),
    ip: '10.0.0.1', now: 1000 })
  const id = db.createIsland({ id: 'isl' + n, userId: u.id, name: 'Isle' + n, nameKey: 'isle' + n, color: '#fff',
    now: 1000 }).id
  const clock = { t: 1_800_000_000_000 }
  const revs = []
  const calls = { check: 0 }
  const counted = doc => { calls.check++; return check(doc) }
  const ctx = { db, live: { setRev: (i, r) => revs.push([i, r]) }, deps: { now: () => clock.t }, names: { banned } }
  const layouts = createLayouts(ctx, { check: counted, migrate, clean: LayoutSchema.clean, schema: LayoutSchema })
  return { db, id, uid: u.id, layouts, clock, revs, calls }
}
const save = (s, body, uid = s.uid) => s.layouts.save(s.id, uid, { tab: 'tabA', baseRev: 0, layout: D, ...body })
const draft = (s, body, uid = s.uid) => s.layouts.saveDraft(s.id, uid, { tab: 'tabA', baseRev: 0, layout: D, ...body })

test('bannedIn matches on the name key with spaces and punctuation removed', () => {
  assert.equal(bannedIn('B a d-W.o_rd', ['badword']), true)
  assert.equal(bannedIn('PANTRY', ['badword']), false)
  assert.equal(bannedIn('anything', []), false)
})

test('a valid layout is saved stripped: unknown keys and zone projects are not in the stored text', async () => {
  const s = setup()
  const doc = { ...D, junk: 1, zones: [{ cell: [3, 4], project: 'secret-project' }],
    items: D.items.map((it, i) => (i === 0 ? { ...it, zz: 2 } : it)) }
  const r = await save(s, { layout: doc })
  assert.equal(r.status, 200)
  assert.deepEqual(r.body, { ok: true, rev: 1 })
  const text = s.db.getLayout(s.id).doc
  assert.ok(!text.includes('junk') && !text.includes('"zz"') && !text.includes('secret-project'), text.slice(0, 200))
  assert.deepEqual(JSON.parse(text).zones, [{ cell: [3, 4] }])
  assert.deepEqual(s.layouts.read(s.id), { rev: 1, layout: JSON.parse(text) })
})

test('a layout over MAX_BYTES, an invalid one and one with a banned sign text are 422 with issues', async () => {
  const s = setup()
  const big = await save(s, { layout: { ...D, junk: 'x'.repeat(LayoutSchema.MAX_BYTES) } })
  assert.equal(big.status, 422)
  assert.match(String(big.body.issues[0]), /MAX_BYTES/)
  const bad = await save(s, { layout: { ...D, items: 'none' } })
  assert.equal(bad.status, 422)
  assert.ok(bad.body.issues.length > 0)
  const words = D.items.map(it => (it.d === 'floor.word' ? { ...it, o: { ...it.o, text: 'BADWORD' } } : it))
  const banned = await save(s, { layout: { ...D, items: words } })
  assert.equal(banned.status, 422)
  assert.equal(banned.body.ok, false)
  assert.equal(banned.body.issues[0].code, 'text.banned')
  assert.equal(banned.body.issues[0].cls, 'reject')
  assert.equal(banned.body.issues[0].key, 'rules.text.banned')
  assert.equal(banned.body.issues[0].id, 'word')
  assert.equal(s.calls.check, 0, 'none of them reached the checker')
  assert.equal(s.db.getLayout(s.id), null)
})

test('a layout of a newer schema version is 422 and nothing is stored', async () => {
  const s = setup()
  const r = await save(s, { layout: { ...D, v: LayoutSchema.VERSION + 1 } })
  assert.equal(r.status, 422)
  assert.match(String(r.body.issues[0]), /newer/)
  assert.equal(s.db.getLayout(s.id), null)
})

test('an older schema version is migrated before it is stored', async () => {
  const migrate = { up: d => (d.v === 0 ? { doc: { ...d, v: 1 }, from: 0 } : LayoutMigrate.up(d)) }
  const s = setup({ migrate })
  const r = await save(s, { layout: { ...D, v: 0 } })
  assert.equal(r.status, 200)
  assert.equal(JSON.parse(s.db.getLayout(s.id).doc).v, 1)
})

test('a reject from the rules is 422; a warning is 200 with issues', async () => {
  let answer = []
  const s = setup({ check: async () => answer })
  answer = [{ code: 'fit.overlap', cls: 'reject', id: 'i1', key: 'rules.fit.overlap' }]
  const r1 = await save(s)
  assert.equal(r1.status, 422)
  assert.deepEqual(r1.body, { ok: false, status: 422, issues: answer })
  const warn = { code: 'reach.far', cls: 'warn', id: null, key: 'rules.reach.far' }
  answer = [warn]
  const r2 = await save(s)
  assert.equal(r2.status, 200)
  assert.deepEqual(r2.body, { ok: true, rev: 1, issues: [warn] })
})

test('a checker timeout is 500 and the next save still works', async () => {
  let fail = true
  const s = setup({ check: async () => { if (fail) throw new Error('layout check timed out'); return [] } })
  const r1 = await save(s)
  assert.equal(r1.status, 500)
  assert.deepEqual(r1.body, { ok: false, status: 500 })
  fail = false
  // the account whose check failed in the worker waits BLOCK_MS (saves and drafts); others do not
  const blocked = await save(s)
  assert.equal(blocked.status, 429)
  assert.equal(blocked.headers['Retry-After'], String(BLOCK_MS / 1000))
  assert.equal((await draft(s)).status, 429)
  assert.equal((await s.layouts.saveDraft(s.id, 'other', { tab: 'tabB', baseRev: 0, layout: D })).status, 200)
  s.clock.t += BLOCK_MS // past the block, and past the other account's draft lock (BLOCK_MS >= LOCK_MS)
  const r2 = await save(s)
  assert.equal(r2.status, 200)
  assert.equal(r2.body.rev, 1)
})

test('two saves with one baseRev: the second to finish gets 409 with the new rev', async () => {
  const g = gate()
  const s = setup({ check: g.check })
  const a = save(s)
  await until(() => g.waits.length === 1)
  g.waits[0].ok([])
  assert.deepEqual((await a).body, { ok: true, rev: 1 })
  const b = await save(s)
  assert.equal(b.status, 409)
  assert.deepEqual(b.body, { ok: false, status: 409, rev: 1 })
})

test('a save that was checked while another save landed loses with 409, not a silent overwrite', async () => {
  const g = gate()
  const s = setup({ check: g.check })
  const a = save(s)
  await until(() => g.waits.length === 1)
  // another account's save (back to the default: no check) lands while A is in the checker
  const other = await s.layouts.save(s.id, 'someone-else', { tab: 'tabB', baseRev: 0, layout: null })
  assert.deepEqual(other.body, { ok: true, rev: 1 })
  g.waits[0].ok([])
  const r = await a
  assert.equal(r.status, 409)
  assert.deepEqual(r.body, { ok: false, status: 409, rev: 1 })
  assert.equal(s.db.getLayout(s.id).doc, null, 'the landed save stays')
})

test('the 31st save in an hour is 429; a second save while one is pending is 429', async () => {
  const s = setup()
  for (let i = 0; i < SAVES_PER_HOUR; i++) {
    const r = await save(s, { baseRev: i, layout: null })
    assert.equal(r.status, 200, 'save ' + (i + 1))
    s.clock.t += 1000
  }
  const over = await save(s, { baseRev: SAVES_PER_HOUR, layout: null })
  assert.equal(over.status, 429)
  assert.equal(over.body.ok, false)
  assert.ok(+over.headers['Retry-After'] > 0)
  s.clock.t += HOUR
  assert.equal((await save(s, { baseRev: SAVES_PER_HOUR, layout: null })).status, 200)

  const g = gate()
  const p = setup({ check: g.check })
  const a = save(p)
  await until(() => g.waits.length === 1)
  const again = await save(p)
  assert.equal(again.status, 429)
  g.waits[0].ok([])
  assert.equal((await a).status, 200)
  assert.equal((await save(p, { baseRev: 1, layout: null })).status, 200, 'no longer pending')
})

test('the 51st queued check is 503 and does not count against the hourly limit', async () => {
  const g = gate()
  const s = setup({ check: g.check })
  const held = []
  for (let i = 0; i < QUEUE_MAX; i++) held.push(save(s, { tab: 't' + i }, 'user' + i))
  await until(() => g.waits.length === 1)
  assert.deepEqual(s.layouts.stats(), { queue: QUEUE_MAX - 1, checking: 1 })
  for (let i = 0; i < SAVES_PER_HOUR + 5; i++) {
    const r = await save(s, { tab: 'late' }, 'late-user')
    assert.equal(r.status, 503, 'attempt ' + (i + 1))
    assert.equal(r.body.ok, false)
  }
  // the checks answer one at a time, in order
  for (let i = 0; i < QUEUE_MAX; i++) {
    await until(() => g.waits.length === i + 1)
    g.waits[i].ok([])
  }
  const results = await Promise.all(held)
  assert.equal(results.filter(r => r.status === 200).length, 1)
  assert.equal(results.filter(r => r.status === 409).length, QUEUE_MAX - 1)
  assert.deepEqual(s.layouts.stats(), { queue: 0, checking: 0 })
  const late = save(s, { tab: 'late', baseRev: 1 }, 'late-user')
  await until(() => g.waits.length === QUEUE_MAX + 1)
  g.waits[QUEUE_MAX].ok([])
  assert.equal((await late).status, 200)
})

test('save while another tab holds a fresh draft is 409 with editor and at', async () => {
  const s = setup()
  const d = await draft(s, { tab: 'tabB' })
  assert.deepEqual(d, { status: 200, body: { ok: true, at: s.clock.t } })
  const at = s.clock.t
  s.clock.t += 1000
  const r = await save(s)
  assert.equal(r.status, 409)
  assert.deepEqual(r.body, { ok: false, status: 409, rev: 0, editor: 'tabB', at })
  // a lock older than LOCK_MS is free to any tab
  s.clock.t = at + LOCK_MS
  assert.equal((await save(s)).status, 200)
  assert.equal(s.db.getDraft(s.id), null, 'Done drops the draft')
})

test('draft: stale baseRev, held, take', async () => {
  const s = setup()
  assert.equal((await draft(s, { tab: 't1' })).status, 200)
  const at1 = s.clock.t
  s.clock.t += 1500 // the editor's pace (DRAFT_MS), inside the draft bucket
  const held = await draft(s, { tab: 't2' })
  assert.deepEqual(held, { status: 409, body: { ok: false, status: 409, editor: 't1', at: at1 } })
  s.clock.t += 1500 // the editor's pace (DRAFT_MS), inside the draft bucket
  const taken = await draft(s, { tab: 't2', take: true })
  assert.deepEqual(taken, { status: 200, body: { ok: true, at: s.clock.t } })
  s.clock.t += 1500 // the editor's pace (DRAFT_MS), inside the draft bucket
  assert.equal((await draft(s, { tab: 't1' })).body.editor, 't2', 'the first tab lost the lock')
  s.clock.t += 1500 // the editor's pace (DRAFT_MS), inside the draft bucket
  const stale = await draft(s, { tab: 't2', baseRev: 5 })
  assert.deepEqual(stale, { status: 409, body: { ok: false, status: 409, stale: true, rev: 0 } })
  const stored = s.db.getDraft(s.id)
  assert.equal(stored.tab, 't2')
  assert.ok(!stored.doc.includes('"project"'))
  // a layout null is no draft; a bad tab is 400
  assert.equal((await draft(s, { layout: null })).status, 400)
  assert.equal((await draft(s, { tab: 'bad tab!' })).status, 400)
  // mine shows the draft with its lock's freshness
  const mine = s.layouts.mine(s.id)
  assert.equal(mine.draft.editor, 't2')
  assert.equal(mine.draft.fresh, true)
  assert.equal(mine.draft.baseRev, 0)
  assert.deepEqual(mine.draft.layout, JSON.parse(stored.doc))
  s.clock.t += LOCK_MS
  assert.equal(s.layouts.mine(s.id).draft.fresh, false)
})

test('draft: open + autosave + an immediate re-save within one second are all accepted; the 4th in a burst is 429',
  async () => {
    const s = setup()
    const t0 = s.clock.t
    for (const dt of [0, 400, 450]) { // open, an autosave, a re-save right after it: inside one second
      s.clock.t = t0 + dt
      assert.equal((await draft(s)).status, 200, 'at +' + dt)
    }
    const b = setup() // a burst: four at one instant (DRAFT_BURST 3, review M5)
    for (let i = 0; i < 3; i++) assert.equal((await draft(b)).status, 200, 'draft ' + (i + 1))
    const fourth = await draft(b)
    assert.equal(fourth.status, 429)
    assert.equal(fourth.body.ok, false)
    assert.ok(+fourth.headers['Retry-After'] >= 1)
    b.clock.t += 1500 // one per 1.5 s comes back
    assert.equal((await draft(b)).status, 200)
  })

test('saving sets the new rev on the live island so its frame carries it', async () => {
  const s = setup()
  await save(s)
  await save(s, { baseRev: 1, layout: null })
  assert.deepEqual(s.revs, [[s.id, 1], [s.id, 2]])
})

test('layout null resets to the default and skips the checker', async () => {
  const s = setup()
  await save(s)
  assert.equal(s.calls.check, 1)
  const r = await save(s, { baseRev: 1, layout: null })
  assert.deepEqual(r, { status: 200, body: { ok: true, rev: 2 } })
  assert.equal(s.calls.check, 1)
  assert.deepEqual(s.layouts.read(s.id), { rev: 2, layout: null })
  const prev = s.layouts.prev(s.id)
  assert.equal(prev.layout.v, D.v)
  assert.equal(prev.savedAt, s.clock.t)
})

test('read, mine, prev, touch and drop', async () => {
  const s = setup()
  assert.deepEqual(s.layouts.read(s.id), { rev: 0, layout: null })
  assert.deepEqual(s.layouts.mine(s.id), { rev: 0, layout: null })
  assert.equal(s.layouts.prev(s.id), null)
  assert.equal(s.layouts.touch(s.id, 'bad tab!').status, 400)
  assert.equal(s.layouts.touch(s.id, 't1').status, 409, 'no draft to touch')
  await draft(s, { tab: 't1' })
  s.clock.t += 5000
  assert.deepEqual(s.layouts.touch(s.id, 't1'), { status: 200, body: { ok: true, at: s.clock.t } })
  assert.equal(s.db.getDraft(s.id).at, s.clock.t)
  const t2 = s.layouts.touch(s.id, 't2')
  assert.deepEqual(t2, { status: 409, body: { ok: false, status: 409, editor: 't1', at: s.clock.t } })
  assert.deepEqual(s.layouts.drop(s.id, 't2'), t2)
  assert.deepEqual(s.layouts.drop(s.id, 't1'), { status: 200, body: { ok: true } })
  assert.deepEqual(s.layouts.drop(s.id, 't1'), { status: 200, body: { ok: true } }, 'none is fine')
  assert.equal(s.layouts.drop(s.id, '').status, 400)
  // another tab's lock gone stale: dropped by anyone
  await draft(s, { tab: 't1' })
  s.clock.t += LOCK_MS
  assert.deepEqual(s.layouts.drop(s.id, 't2'), { status: 200, body: { ok: true } })
  assert.equal(s.db.getDraft(s.id), null)
})

test('a draft sent before Cancel never lands after it', async () => {
  const g = gate()
  const s = setup({ check: g.check })
  const p = draft(s, { tab: 't1' })
  await until(() => g.waits.length === 1)
  assert.deepEqual(s.layouts.drop(s.id, 't1'), { status: 200, body: { ok: true } })
  g.waits[0].ok([])
  const r = await p
  assert.deepEqual(r, { status: 409, body: { ok: false, status: 409, stale: true, rev: 0 } })
  assert.equal(s.db.getDraft(s.id), null)
})

test('the response bodies have the same keys as lib/layout-store.js for each outcome', async () => {
  let answer = [], fail = false
  const check = async () => { if (fail) throw new Error('boom'); return answer }
  const clock = { t: 1_800_000_000_000 }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-layouts-local-'))
  const local = await createLayoutStore(dir, { now: () => clock.t, check })
  const s = setup({ check })
  s.clock.t = clock.t
  const both = async (name, localFn, hubFn) => {
    const l = await localFn()
    const h = await hubFn()
    assert.equal(h.status, l.ok ? 200 : l.status, name + ': status')
    assert.deepEqual(Object.keys(h.body).sort(), Object.keys(l).sort(), name + ': keys')
  }
  const bad = { ...D, items: 'none' }
  await both('put ok', () => local.put(D, 0, { tab: 'a' }), () => save(s, { tab: 'a' }))
  await both('put stale', () => local.put(D, 0, { tab: 'a' }), () => save(s, { tab: 'a' }))
  answer = [{ code: 'w', cls: 'warn', id: null, key: 'rules.w' }]
  await both('put warn', () => local.put(D, 1, { tab: 'a' }), () => save(s, { tab: 'a', baseRev: 1 }))
  answer = [{ code: 'r', cls: 'reject', id: null, key: 'rules.r' }]
  await both('put 422 rules', () => local.put(D, 2, { tab: 'a' }), () => save(s, { tab: 'a', baseRev: 2 }))
  answer = []
  await both('put 422 clean', () => local.put(bad, 2, { tab: 'a' }),
    () => save(s, { tab: 'a', baseRev: 2, layout: bad }))
  fail = true
  await both('put 500', () => local.put(D, 2, { tab: 'a' }), () => save(s, { tab: 'a', baseRev: 2 }))
  fail = false
  s.clock.t += BLOCK_MS // the account's block after a failed check
  await both('draft ok', () => local.putDraft(D, { tab: 'b', baseRev: 2 }), () => draft(s, { tab: 'b', baseRev: 2 }))
  await both('put held', () => local.put(D, 2, { tab: 'a' }), () => save(s, { tab: 'a', baseRev: 2 }))
  await both('draft held', () => local.putDraft(D, { tab: 'a', baseRev: 2 }), () => draft(s, { tab: 'a', baseRev: 2 }))
  await both('draft stale', () => local.putDraft(D, { tab: 'b', baseRev: 0 }), () => draft(s, { tab: 'b', baseRev: 0 }))
  s.clock.t += 1500 // the fourth draft of the account: at the editor's pace, inside the draft bucket
  await both('draft 422', () => local.putDraft(bad, { tab: 'b', baseRev: 2 }),
    () => draft(s, { tab: 'b', baseRev: 2, layout: bad }))
  await both('drop held', () => local.dropDraft('a'), () => s.layouts.drop(s.id, 'a'))
  await both('drop ok', () => local.dropDraft('b'), () => s.layouts.drop(s.id, 'b'))
})

test('close() closes the checker it made itself and refuses checks still waiting', async () => {
  const s = setup()
  const own = createLayouts({ ...s, live: { setRev() {} }, deps: { now: () => s.clock.t }, names: { banned: [] },
    db: s.db }, { migrate: LayoutMigrate, clean: LayoutSchema.clean, schema: LayoutSchema })
  await own.close()
  const g = gate()
  const t = setup({ check: g.check })
  const p = save(t)
  await until(() => g.waits.length === 1)
  const q = t.layouts.save(t.id, 'other', { tab: 'b', baseRev: 0, layout: D })
  await t.layouts.close()
  assert.equal((await q).status, 500, 'a waiting check is refused')
  g.waits[0].ok([])
  await p
})

test('production deps: loadLayoutDeps and the hub-wide checker save the default layout', async () => {
  const { loadLayoutDeps } = require('../hub/layouts.js')
  const s = setup()
  const ctx = { db: s.db, live: { setRev() {} }, deps: { now: () => s.clock.t }, names: { banned: [] } }
  const real = createLayouts(ctx, await loadLayoutDeps())
  try {
    const r = await real.save(s.id, s.uid, { tab: 'tabA', baseRev: 0, layout: D })
    assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300))
    assert.deepEqual(real.read(s.id).layout, LayoutSchema.strip(D, { zoneProjects: false }))
  } finally { await real.close() }
})

test('one account cannot fill the check queue with drafts: one draft check per account, so others still save',
  async () => {
    const g = gate()
    const s = setup({ check: g.check })
    const first = draft(s, { tab: 'x' }, 'X')
    await until(() => g.waits.length === 1)
    // X keeps sending drafts at the full bucket rate while its first check hangs
    for (let i = 0; i < 40; i++) {
      s.clock.t += 1000 / 2
      const r = await draft(s, { tab: 'x' }, 'X')
      assert.equal(r.status, 429, 'draft ' + (i + 2))
      assert.equal(r.headers['Retry-After'], '1')
    }
    assert.deepEqual(s.layouts.stats(), { queue: 0, checking: 1 })
    const y = s.layouts.save(s.id, 'Y', { tab: 'y', baseRev: 0, layout: D })
    await tick()
    assert.deepEqual(s.layouts.stats(), { queue: 1, checking: 1 }, 'Y is queued, not refused')
    // X's check times out in the worker: X is blocked for BLOCK_MS, Y's save goes on
    g.waits[0].fail(new Error('layout check timed out'))
    assert.equal((await first).status, 500)
    await until(() => g.waits.length === 2)
    g.waits[1].ok([])
    assert.equal((await y).status, 200)
    const xd = await draft(s, { tab: 'x', baseRev: 1 }, 'X')
    assert.equal(xd.status, 429)
    assert.ok(+xd.headers['Retry-After'] > 1)
    assert.equal((await s.layouts.save(s.id, 'X', { tab: 'x', baseRev: 1, layout: null })).status, 429)
    s.clock.t += BLOCK_MS
    assert.equal((await s.layouts.save(s.id, 'X', { tab: 'x', baseRev: 1, layout: null })).status, 200)
  })

test('save and saveDraft answer 500 when preparing the document throws, never a rejected promise', async () => {
  const s = setup({ migrate: { up() { throw new Error('boom') } } })
  assert.deepEqual(await save(s), { status: 500, body: { ok: false, status: 500 } })
  assert.deepEqual(await draft(s), { status: 500, body: { ok: false, status: 500 } })
  assert.equal((await save(s, { layout: null })).status, 200, 'no block: the worker never ran')
})

// ---- the fix wave (GĐ6b final review): C1, M3, I1 ----

// 7,083 door runs of 128 edges each, under MAX_BYTES: clean alone once took 311 ms and wrote 920,790 errors (53 MB)
const wallsDoc = () => {
  const w = { e: '0,0,n', n: 128, open: 'door' }
  const n = Math.floor(255000 / (JSON.stringify(w).length + 1))
  return { v: 1, size: 'm', items: [], walls: Array.from({ length: n }, () => ({ ...w })) }
}

test('C1: a document of thousands of walls is refused with one small issue before the checker', async () => {
  const s = setup()
  const r = await save(s, { layout: wallsDoc() })
  assert.equal(r.status, 422)
  assert.equal(r.body.issues.length, 1)
  assert.match(r.body.issues[0], /^walls: \d+ entries, over \d+/)
  assert.ok(JSON.stringify(r.body).length < 200)
  assert.equal(s.calls.check, 0)
  const d = await draft(s, { layout: wallsDoc() })
  assert.equal(d.status, 422)
  assert.equal(d.body.issues.length, 1)
})

test('C1: the refusal of the walls document takes under 20 ms', async () => {
  const s = setup()
  const doc = wallsDoc()
  await draft(s, { layout: { ...D, junk: 1 } }) // (warm)
  const t = performance.now()
  const r = await draft(s, { layout: doc })
  assert.equal(r.status, 422)
  assert.ok(performance.now() - t < 20, `${(performance.now() - t).toFixed(1)} ms`)
})

test('C1: door runs under the list cap but with too many edges are refused with one issue', async () => {
  const s = setup()
  const walls = Array.from({ length: 100 }, (_, i) => ({ e: `0,${i - 50},n`, n: 128, open: 'door', k: 'wall' }))
  const r = await save(s, { layout: { ...D, walls } })
  assert.equal(r.status, 422)
  assert.deepEqual(r.body.issues.length, 1)
  assert.match(r.body.issues[0], /^walls: \d+ edges, over \d+/)
})

test('C1: a document under the caps but full of errors answers at most 20 issues', async () => {
  const s = setup()
  const items = Array.from({ length: 3000 }, () => ({ x: 'a', y: 'a', u: 'a', f: 'a', on: 'a', slot: 'a' }))
  const r = await save(s, { layout: { ...D, items } })
  assert.equal(r.status, 422)
  assert.equal(r.body.issues.length, 20)
  assert.ok(JSON.stringify(r.body).length < 4096)
})

test("C1: the rules' issues in a 422 are cut to 20, and a 200's warnings too", async () => {
  let cls = 'reject'
  const s = setup({ check: async () => Array.from({ length: 500 }, (_, i) =>
    ({ code: 'fit.overlap', cls, id: 'i' + i, key: 'rules.fit.overlap' })) })
  const r = await save(s)
  assert.equal(r.status, 422)
  assert.equal(r.body.issues.length, 20)
  cls = 'warn'
  const ok = await save(s)
  assert.equal(ok.status, 200)
  assert.equal(ok.body.issues.length, 20)
})

test('M3: a sign word over 64 characters and an id string over 64 are refused with one issue', async () => {
  const s = setup()
  const long = 'A'.repeat(65)
  const words = D.items.map(it => (it.d === 'floor.word' ? { ...it, o: { ...it.o, text: long } } : it))
  const w = await save(s, { layout: { ...D, items: words } })
  assert.equal(w.status, 422)
  assert.deepEqual(w.body.issues.length, 1)
  assert.match(w.body.issues[0], /o\.text: over 64 characters/)
  for (const bad of [{ ...D.items[0], id: long }, { ...D.items[0], d: long }, { ...D.items[0], on: [long] }]) {
    const r = await save(s, { layout: { ...D, items: [bad, ...D.items.slice(1)] } })
    assert.equal(r.status, 422)
    assert.equal(r.body.issues.length, 1)
    assert.match(r.body.issues[0], /over 64 characters/)
  }
  const st = await save(s, { layout: { ...D, floors: [{ ...D.floors[0], st: long }, ...D.floors.slice(1)] } })
  assert.match(st.body.issues[0], /^floors\[0\]\.st: over 64 characters/)
  assert.equal(s.calls.check, 0)
  // the default's own strings pass
  assert.equal((await save(s)).status, 200)
})

test('I1: a layout the hub stored with zones saves again as it is read back (Done, then Done again)', async () => {
  const s = setup()
  const a = await save(s, { layout: { ...D, zones: [{ cell: [3, 4], project: 'p' }] } })
  assert.equal(a.status, 200)
  const back = s.layouts.mine(s.id).layout
  assert.deepEqual(back.zones, [{ cell: [3, 4] }])
  const b = await save(s, { baseRev: 1, layout: back })
  assert.deepEqual(b, { status: 200, body: { ok: true, rev: 2 } })
  assert.equal((await draft(s, { baseRev: 2, layout: back })).status, 200)
  assert.deepEqual(s.layouts.read(s.id).layout.zones, [{ cell: [3, 4] }])
  // a bare zone's cell is still checked
  const bad = await save(s, { baseRev: 2, layout: { ...back, zones: [{ cell: [999, 4] }] } })
  assert.equal(bad.status, 422)
  assert.match(bad.body.issues[0], /^zones\[0\]\.cell/)
})

test('I1: a stored document of an older version with bare zones is still served, not the default', async () => {
  const migrate = { up: d => (d.v === 0 ? { doc: { ...d, v: 1 }, from: 0 } : LayoutMigrate.up(d)) }
  const s = setup({ migrate })
  s.db.putLayout({ islandId: s.id, baseRev: 0, doc: JSON.stringify({ ...D, v: 0, zones: [{ cell: [1, 2] }] }),
    now: s.clock.t, tab: 'tabA', lockMs: LOCK_MS })
  const r = s.layouts.read(s.id)
  assert.equal(r.rev, 1)
  assert.ok(r.layout, 'not served as the default')
  assert.deepEqual(r.layout.zones, [{ cell: [1, 2] }])
})

// ---- review M5: the checker's queue shared fairly ----

test('M5: one check per account in the checker, drafts and saves together', async () => {
  const g = gate()
  const s = setup({ check: g.check })
  const d = draft(s, { tab: 'x' }, 'X')
  await until(() => g.waits.length === 1)
  // a draft of X in the checker: X's save waits its turn (429), before it counts against the hour
  const sv = await s.layouts.save(s.id, 'X', { tab: 'x', baseRev: 0, layout: D })
  assert.equal(sv.status, 429)
  assert.equal(sv.headers['Retry-After'], '1')
  assert.equal(s.layouts.admit('X', 'save').status, 429)
  assert.equal(s.layouts.admit('X', 'draft').status, 429)
  assert.equal(s.layouts.admit('Y', 'save'), null, 'another account is free')
  g.waits[0].ok([])
  assert.equal((await d).status, 200)
  // and the other way round: a save of X in the checker refuses X's draft
  s.clock.t += 10_000
  const sv2 = s.layouts.save(s.id, 'X', { tab: 'x', baseRev: 0, layout: D })
  await until(() => g.waits.length === 2)
  const d2 = await draft(s, { tab: 'x' }, 'X')
  assert.equal(d2.status, 429)
  assert.equal(s.layouts.admit('X', 'draft').status, 429)
  g.waits[1].ok([])
  assert.equal((await sv2).status, 200)
  assert.equal(s.layouts.admit('X', 'draft'), null)
})

test('M5: at most IP_CHECKS_MAX (3) checks of one IP key in the queue, whichever accounts send them', async () => {
  assert.equal(IP_CHECKS_MAX, 3)
  const g = gate()
  const s = setup({ check: g.check })
  const ip = '2001:db8:7:7::/64'
  const held = []
  for (let i = 0; i < IP_CHECKS_MAX; i++) {
    held.push(s.layouts.save(s.id, 'bot' + i, { tab: 't' + i, baseRev: 0, layout: D, ip }))
  }
  await until(() => s.layouts.stats().queue + s.layouts.stats().checking === IP_CHECKS_MAX)
  const over = await s.layouts.save(s.id, 'bot9', { tab: 't9', baseRev: 0, layout: D, ip })
  assert.equal(over.status, 429)
  assert.equal(over.headers['Retry-After'], '1')
  assert.equal((await draft(s, { tab: 't9', ip }, 'bot9')).status, 429)
  assert.equal(s.layouts.admit('bot9', 'save', ip).status, 429)
  assert.equal(s.layouts.admit('bot9', 'draft', ip).status, 429)
  assert.equal(s.layouts.admit('bot9', 'save', '203.0.113.5'), null, 'another IP is free')
  // another IP's save is queued, not refused
  const other = s.layouts.save(s.id, 'real', { tab: 'r', baseRev: 0, layout: D, ip: '203.0.113.5' })
  await until(() => s.layouts.stats().queue === IP_CHECKS_MAX)
  assert.deepEqual(s.layouts.stats(), { queue: IP_CHECKS_MAX, checking: 1 })
  g.waits[0].ok([])
  await until(() => g.waits.length === 2)
  assert.equal(s.layouts.admit('bot9', 'save', ip), null, 'one place of the IP free again')
  for (let i = 1; i <= IP_CHECKS_MAX; i++) {
    await until(() => g.waits.length === i + 1)
    g.waits[i].ok([])
  }
  await Promise.all([...held, other])
  assert.deepEqual(s.layouts.stats(), { queue: 0, checking: 0 })
})

test('M5: drafts at a human pace: one per 1.5 s (the editor’s DRAFT_MS) never 429s; a burst over 3 does', async () => {
  assert.equal(DRAFT_BURST, 3)
  assert.equal(DRAFT_PER_SEC, 1 / 1.5)
  const s = setup()
  // web/office-build-draft.js sends a draft DRAFT_MS (1500 ms) after the last edit, one at a time: at most one per
  // 1.5 s, for ten minutes of non-stop editing
  for (let i = 0; i < 400; i++) {
    const r = await draft(s, { tab: 'x' }, 'X')
    assert.equal(r.status, 200, 'draft ' + (i + 1))
    s.clock.t += 1500
  }
  // a script: three at once pass (the burst), the fourth waits
  s.clock.t += LOCK_MS // X's lock is no longer fresh
  const Z = []
  for (let i = 0; i < 4; i++) Z.push(await draft(s, { tab: 'z' }, 'Z'))
  assert.deepEqual(Z.map(r => r.status), [200, 200, 200, 429])
  assert.equal(Z[3].headers['Retry-After'], '2')
})

// ---- 4-direction rotation: the item's r survives a save ----

test('Hub 6b round-trip preserves item rotation r and rejects invalid r', async () => {
  const s = setup()
  const rotated = {
    ...D,
    items: D.items.map(it => (it.id === 'desk.0' ? { ...it, r: 2 } : it.id === 'desk.1' ? { ...it, r: 3 } : it)),
  }
  const saved = await save(s, { layout: rotated })
  assert.equal(saved.status, 200)
  const back = s.layouts.read(s.id).layout
  assert.equal(back.items.find(it => it.id === 'desk.0').r, 2)
  assert.equal(back.items.find(it => it.id === 'desk.1').r, 3)

  const bad = await save(s, {
    baseRev: 1,
    layout: { ...D, items: D.items.map(it => (it.id === 'desk.0' ? { ...it, r: 5 } : it)) },
  })
  assert.equal(bad.status, 422)
  assert.match(String(bad.body.issues[0]), /\.r:/)
})
