// The page follows the server's layout (web/layout-sync.js; docs/specs/2026-11-20-island-builder-design.md §8): a
// snapshot with a new layoutRev makes it GET /api/layout, bring the document up (LayoutMigrate), check it
// (LayoutSchema), build it (SceneLayout) and adopt it. A document it cannot use never stops the page: it shows the
// default island (LayoutDefault.make(), the build adding the events' items) and says so once. An island size this
// phase cannot build is an issue of the build, which goes on with the medium island.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

const { LayoutSync } = loadWeb('layout-sync')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutFrame } = loadWeb('layout-frame')
const { SceneLayout } = loadWeb('scene-layout')

const D = LayoutDefault.make()
const moved = () => {
  const d = structuredClone(D)
  d.items.find(i => i.id === 'desk.0').y += 1
  return d
}
const URL_ = 'http://localhost:1/api/layout'
// A host as the page is one: what it adopts, what it was told, what it fetched. A page loads with the default island
// (SceneLayout.own() false: whether a document of the server's is shown is SceneLayout's alone, one per page).
function rig(answers) {
  SceneLayout.use(LayoutDefault.make())
  const host = { adopted: [], warned: [], asked: [], after: 0, layoutAdopted() { this.after++ } }
  const fetch = async (url, opts) => {
    host.asked.push({ url, opts })
    const a = typeof answers === 'function' ? answers() : answers.shift()
    if (a instanceof Error) throw a
    return { ok: a.status ? a.status === 200 : true, status: a.status || 200, json: async () => a.body ?? a }
  }
  LayoutSync.start(host, { adopt: L => host.adopted.push(L), fetch, warn: m => host.warned.push(m) })
  return host
}
const settle = () => new Promise(r => setTimeout(r, 0))

// GĐ4a Task 2: the small and large islands are built as themselves (no issue 'size' any more), whatever the document
// holds: the default's office on the small island is mostly off its land (issues of the rules, not of the build's size)
test('a size other than m is built as that size: its frame, no issue size', () => {
  for (const size of ['s', 'l']) {
    let B
    assert.doesNotThrow(() => (B = LayoutBuild.build({ ...D, size })), size)
    assert.ok(!B.issues.some(i => i.code === 'size'), size)
    assert.equal(B.size, size)
    assert.deepEqual(B.frame, LayoutFrame.of(size))
  }
})

test('a new layoutRev: the page fetches the layout with the X-Terrarium header, builds and adopts it', async () => {
  const doc = moved()
  const host = rig([{ rev: 1, layout: doc }])
  LayoutSync.receive(host, { layoutRev: 1 }, URL_)
  await settle()
  assert.equal(host.asked.length, 1)
  assert.equal(host.asked[0].url, URL_)
  assert.equal(host.asked[0].opts.headers['X-Terrarium'], 'layout')
  assert.equal(host.adopted.length, 1)
  assert.equal(host.adopted[0], SceneLayout.built().legacy)
  assert.deepEqual(SceneLayout.doc(), doc)
  const d0 = doc.items.find(i => i.id === 'desk.0')
  assert.ok(host.adopted[0].DESKS.some(d => d.gx === d0.x && d.gy === d0.y), 'the desk stands where the document says')
  assert.equal(host.after, 1, 'the page settles its people')
  assert.deepEqual(host.warned, [])
  // the same revision again: nothing fetched
  LayoutSync.receive(host, { layoutRev: 1 }, URL_)
  await settle()
  assert.equal(host.asked.length, 1)
})

// GĐ4b Task 2 review (carry 5): a page told to stop following (retryAt Infinity, tools/golden.mjs) while a pull is in
// flight stays stopped when that pull fails
test('a pull that fails while the page is told to stop following leaves it stopped', async () => {
  let fail
  const host = rig(() => new Promise((_, no) => (fail = no)))
  LayoutSync.receive(host, { layoutRev: 1 }, URL_)
  host.layoutSync.retryAt = Infinity
  fail(new Error('network'))
  await settle()
  await settle()
  assert.equal(host.layoutSync.retryAt, Infinity)
  assert.equal(host.layoutSync.busy, false)
})

test('no layoutRev in the snapshot (an older server, the golden tool): nothing is fetched', async () => {
  const host = rig([])
  LayoutSync.receive(host, { sessions: [] }, URL_)
  await settle()
  assert.equal(host.asked.length, 0)
})

test('layout null while the default stands: nothing rebuilt; after a server layout: the default with the events',
  async () => {
    const host = rig([{ rev: 0, layout: null }, { rev: 2, layout: moved() }, { rev: 3, layout: null }])
    LayoutSync.receive(host, { layoutRev: 0 }, URL_)
    await settle()
    assert.equal(host.adopted.length, 0, 'the page keeps the scene it loaded with')
    LayoutSync.receive(host, { layoutRev: 2 }, URL_)
    await settle()
    LayoutSync.receive(host, { layoutRev: 3 }, URL_)
    await settle()
    assert.equal(host.adopted.length, 2)
    assert.deepEqual(SceneLayout.doc(), LayoutDefault.make())
    assert.deepEqual(host.warned, [])
  })

test('a document the page cannot use: the default island, one warning per revision, never a throw', async () => {
  const cases = [
    { v: 99, size: 'm', items: [] }, // newer than the page
    { ...D, items: 'none' }, // not a layout
    'nonsense',
  ]
  for (const bad of cases) {
    const host = rig(() => ({ rev: 4, layout: bad }))
    LayoutSync.use(host, moved()) // a server layout in use first
    LayoutSync.receive(host, { layoutRev: 4 }, URL_)
    await settle()
    assert.equal(host.adopted.length, 2, JSON.stringify(bad).slice(0, 30))
    assert.deepEqual(SceneLayout.doc(), LayoutDefault.make())
    assert.equal(host.warned.length, 1)
    assert.match(host.warned[0], /layout 4/)
  }
})

test('a build that throws: the default island instead, the failure an issue of the build', async () => {
  const build = LayoutBuild.build
  const host = rig([{ rev: 5, layout: moved() }])
  let once = true
  LayoutBuild.build = (...a) => {
    if (once) {
      once = false
      throw new Error('boom')
    }
    return build(...a)
  }
  try {
    LayoutSync.receive(host, { layoutRev: 5 }, URL_)
    await settle()
    assert.equal(host.adopted.length, 1)
    assert.ok(SceneLayout.built().issues.some(i => i.code === 'build.failed' && /boom/.test(i.why)))
    assert.deepEqual(SceneLayout.doc(), LayoutDefault.make())
    assert.equal(host.warned.length, 1)
  } finally {
    LayoutBuild.build = build
  }
})

test('a document of another size: built as that size, no fallback, no warning', async () => {
  const host = rig([{ rev: 6, layout: { ...moved(), size: 'l' } }])
  LayoutSync.receive(host, { layoutRev: 6 }, URL_)
  await settle()
  assert.equal(host.adopted.length, 1)
  assert.equal(SceneLayout.built().size, 'l')
  assert.ok(!SceneLayout.built().issues.some(i => i.code === 'size'))
  assert.equal(SceneLayout.doc().size, 'l', 'the document is kept as it is')
  assert.deepEqual(host.warned, [])
})

test('a failed fetch is tried again later, not on every snapshot', async () => {
  let now = 1000
  const host = rig([new Error('offline'), { status: 403 }, { rev: 7, layout: null }])
  host.layoutSync.now = () => now
  LayoutSync.receive(host, { layoutRev: 7 }, URL_)
  await settle()
  LayoutSync.receive(host, { layoutRev: 7 }, URL_)
  await settle()
  assert.equal(host.asked.length, 1, 'waits before trying again')
  now += 60_000
  LayoutSync.receive(host, { layoutRev: 7 }, URL_)
  await settle()
  assert.equal(host.asked.length, 2)
  now += 60_000
  LayoutSync.receive(host, { layoutRev: 7 }, URL_)
  await settle()
  assert.equal(host.asked.length, 3)
  LayoutSync.receive(host, { layoutRev: 7 }, URL_)
  await settle()
  assert.equal(host.asked.length, 3, 'read: nothing more to fetch')
})

test('a revision that changes while a fetch is under way is fetched next', async () => {
  const host = rig([{ rev: 8, layout: moved() }, { rev: 9, layout: D }])
  LayoutSync.receive(host, { layoutRev: 8 }, URL_)
  LayoutSync.receive(host, { layoutRev: 9 }, URL_)
  for (let i = 0; i < 5; i++) await settle()
  assert.equal(host.asked.length, 2)
  assert.deepEqual(SceneLayout.doc(), D)
})

test('the debug hook: useLayout(doc) only with debug', () => {
  const plain = rig([])
  assert.equal(plain.useLayout, undefined)
  const host = { adopted: [] }
  LayoutSync.start(host, { adopt: L => host.adopted.push(L), fetch: async () => null, warn: () => {}, debug: true })
  const B = host.useLayout(moved())
  assert.equal(host.adopted[0], B.legacy)
})

test('adopting that throws: said once, the island shown before is adopted again, the revision not fetched again',
  async () => {
    const host = rig(() => ({ rev: 10, layout: D }))
    LayoutSync.use(host, moved())
    const kept = structuredClone(SceneLayout.doc())
    let fail = true
    host.layoutAdopted = () => {
      if (fail) {
        fail = false
        throw new Error('people')
      }
    }
    LayoutSync.receive(host, { layoutRev: 10 }, URL_)
    await settle()
    assert.equal(host.warned.length, 1)
    assert.match(host.warned[0], /layout 10 not adopted \(people\)/)
    assert.deepEqual(SceneLayout.doc(), kept, 'the document before is the one shown')
    assert.equal(host.adopted.at(-1), SceneLayout.built().legacy)
    LayoutSync.receive(host, { layoutRev: 10 }, URL_)
    await settle()
    assert.equal(host.asked.length, 1)
  })

// GĐ2 Task 11: the editor's writes. Each carries this tab's id, kept in sessionStorage['terrarium.tab'].
function writer(answers, storage = new Map()) {
  const host = { adopted: [], asked: [], after: 0, layoutAdopted() { this.after++ } }
  const fetch = async (url, opts) => {
    host.asked.push({ url, opts, body: opts.body ? JSON.parse(opts.body) : null })
    const a = answers.shift()
    if (a instanceof Error) throw a
    return { ok: a.status === 200, status: a.status, json: async () => a.body }
  }
  const store = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)) }
  LayoutSync.start(host, { adopt: L => host.adopted.push(L), fetch, warn: () => {}, storage: store })
  return host
}

test('the tab id: made once with crypto.randomUUID(), kept in sessionStorage, read back after a reload', () => {
  const storage = new Map()
  const a = writer([], storage)
  const id = LayoutSync.tab(a)
  assert.match(id, /^[0-9a-f-]{36}$/)
  assert.equal(LayoutSync.tab(a), id)
  assert.equal(storage.get('terrarium.tab'), id)
  assert.equal(LayoutSync.tab(writer([], storage)), id, 'a reload of the same tab')
  assert.notEqual(LayoutSync.tab(writer([])), id, 'another tab')
  storage.set('terrarium.tab', 'bad id!')
  assert.notEqual(LayoutSync.tab(writer([], storage)), 'bad id!')
})

test('save: PUT /api/layout to the snapshots\' server with the header and the tab; ok adopts what was sent', async () => {
  const doc = moved()
  const host = writer([{ status: 200, body: { rev: 0, layout: null } }, { status: 200, body: { ok: true, rev: 4 } }])
  LayoutSync.receive(host, { layoutRev: 0 }, 'http://localhost:1/api/layout')
  await settle()
  const r = await LayoutSync.save(host, doc, 3)
  assert.deepEqual(r, { ok: true, rev: 4 })
  const put = host.asked[1]
  assert.equal(put.url, 'http://localhost:1/api/layout')
  assert.equal(put.opts.method, 'PUT')
  assert.equal(put.opts.headers['X-Terrarium'], 'layout')
  assert.deepEqual(put.body, { baseRev: 3, layout: doc, tab: LayoutSync.tab(host) })
  assert.deepEqual(SceneLayout.doc(), doc)
  assert.equal(host.adopted.at(-1), SceneLayout.built().legacy)
  assert.equal(host.layoutSync.seen, 4)
  LayoutSync.receive(host, { layoutRev: 4 }, 'http://localhost:1/api/layout')
  await settle()
  assert.equal(host.asked.length, 2, 'the snapshot with the saved rev fetches nothing')
})

test('save: 409 is a conflict (or taken, when another tab holds the draft); 422 its issues; 500 rejects', async () => {
  const host = writer([
    { status: 409, body: { ok: false, status: 409, rev: 7 } },
    { status: 409, body: { ok: false, status: 409, rev: 0, editor: 'B', at: 5 } },
    { status: 422, body: { ok: false, status: 422, issues: [{ code: 'fit.overlap' }] } },
    { status: 500, body: null },
  ])
  const before = host.adopted.length
  assert.deepEqual(await LayoutSync.save(host, D, 0), { conflict: 7 })
  assert.deepEqual(await LayoutSync.save(host, D, 0), { taken: { editor: 'B', at: 5 } })
  assert.deepEqual(await LayoutSync.save(host, D, 0), { issues: [{ code: 'fit.overlap' }] })
  await assert.rejects(LayoutSync.save(host, D, 0), /500/)
  assert.equal(host.adopted.length, before, 'nothing adopted')
  assert.equal(host.asked[0].url, '/api/layout', 'before any snapshot: the page\'s own server')
})

test('saveDraft and dropDraft: the draft route, take passed on; 409 is taken by another tab', async () => {
  const host = writer([
    { status: 200, body: { ok: true, at: 11 } },
    { status: 409, body: { ok: false, status: 409, editor: 'B', at: 12 } },
    { status: 200, body: { ok: true, at: 13 } },
    { status: 409, body: { ok: false, status: 409, editor: 'B', at: 12 } },
    { status: 200, body: { ok: true } },
  ])
  assert.deepEqual(await LayoutSync.saveDraft(host, D, 2), { ok: true, at: 11 })
  assert.deepEqual(await LayoutSync.saveDraft(host, D, 2), { taken: { editor: 'B', at: 12 } })
  assert.deepEqual(await LayoutSync.saveDraft(host, D, 2, { take: true }), { ok: true, at: 13 })
  assert.deepEqual(await LayoutSync.dropDraft(host), { taken: { editor: 'B', at: 12 } })
  assert.deepEqual(await LayoutSync.dropDraft(host), { ok: true })
  const tab = LayoutSync.tab(host)
  assert.deepEqual(host.asked.map(a => [a.opts.method, a.url]), [
    ['PUT', '/api/layout/draft'], ['PUT', '/api/layout/draft'], ['PUT', '/api/layout/draft'],
    ['DELETE', '/api/layout/draft'], ['DELETE', '/api/layout/draft'],
  ])
  assert.deepEqual(host.asked[0].body, { baseRev: 2, layout: D, take: false, tab })
  assert.equal(host.asked[2].body.take, true)
  assert.deepEqual(host.asked[4].body, { tab })
  assert.equal(host.adopted.length, 0, 'a draft is never adopted')
})

// GĐ2 Task 14: a body over the server's limit is never sent; the builder's draft is not replaced by a new revision
// while building; Done's settle runs just before the saved document is adopted; a duplicated tab takes a fresh id.
test('a document over MAX_BYTES (with its wrapper) is not sent: tooBig, no request', async () => {
  const host = rig([])
  const big = { ...D, pad: 'x'.repeat(SceneLayout.MAX_BYTES) }
  assert.deepEqual(Object.keys(await LayoutSync.saveDraft(host, big, 0)), ['tooBig'])
  const r = await LayoutSync.save(host, big, 0)
  assert.ok(r.tooBig.bytes > r.tooBig.max && r.tooBig.max === SceneLayout.MAX_BYTES)
  assert.equal(host.asked.length, 0)
  // just under: sent
  const host2 = rig([{ status: 200, body: { ok: true, at: 1 } }])
  assert.deepEqual(await LayoutSync.saveDraft(host2, D, 0), { ok: true, at: 1 })
})

test('while building a new revision is taken, not adopted; Done settles before it adopts', async () => {
  const host = rig([{ rev: 4, layout: moved() }])
  host.building = true
  LayoutSync.receive(host, { layoutRev: 4 }, URL_)
  await settle()
  assert.equal(host.adopted.length, 0)
  assert.equal(host.after, 0)
  assert.equal(SceneLayout.built().legacy.DESKS.length > 0, true)
  const order = []
  const h2 = rig([{ status: 200, body: { ok: true, rev: 5 } }])
  h2.layoutAdopted = () => order.push('adopted')
  await LayoutSync.save(h2, moved(), 4, { settle: () => order.push('settle') })
  assert.deepEqual(order, ['settle', 'adopted'])
})

test('a duplicated tab (same id in its copied sessionStorage) takes a fresh id; a reload keeps its own', async () => {
  // a channel shared by the tabs of one browser
  const tabs = []
  class Chan {
    constructor() { tabs.push(this) }
    postMessage(m) {
      for (const t of tabs) if (t !== this && t.onmessage) setTimeout(() => t.onmessage({ data: m }), 0)
    }
  }
  const store = () => {
    const m = new Map()
    return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }
  }
  const s1 = store()
  const a = {}
  LayoutSync.start(a, { adopt() {}, fetch: async () => ({}), storage: s1, channel: Chan })
  await LayoutSync.tabReady(a)
  const id = LayoutSync.tab(a)
  // the duplicate: a copy of the storage
  const s2 = store()
  s2.setItem('terrarium.tab', id)
  const b = {}
  LayoutSync.start(b, { adopt() {}, fetch: async () => ({}), storage: s2, channel: Chan })
  await LayoutSync.tabReady(b)
  assert.equal(LayoutSync.tab(a), id, 'the first tab keeps its id')
  assert.notEqual(LayoutSync.tab(b), id, 'the duplicate takes another')
  assert.equal(s2.getItem('terrarium.tab'), LayoutSync.tab(b), 'and keeps it for its reloads')
  // a reload of the first tab (its page before gone from the channel): nobody holds the id, it is kept
  tabs.splice(tabs.indexOf(a.layoutSync.channel), 1)
  const a2 = {}
  LayoutSync.start(a2, { adopt() {}, fetch: async () => ({}), storage: s1, channel: Chan })
  await LayoutSync.tabReady(a2)
  assert.equal(LayoutSync.tab(a2), id)
})

test("the GET's notice (a file reset or migrated) is handed to onNotice once per page, not on every GET", async () => {
  const told = []
  const host = { layoutAdopted() {} }
  const answers = [{ rev: 0, layout: null, notice: 'reset-bad' }, { rev: 1, layout: null, notice: 'reset-bad' }]
  const fetch = async () => ({ ok: true, status: 200, json: async () => answers.shift() })
  LayoutSync.start(host, { adopt() {}, fetch, warn() {}, onNotice: n => told.push(n) })
  LayoutSync.receive(host, { layoutRev: 0 }, URL_)
  await settle()
  LayoutSync.receive(host, { layoutRev: 1 }, URL_)
  await settle()
  assert.deepEqual(told, ['reset-bad'])
})

// Whole-branch review of phase 2: a pull in flight while Done's PUT goes through is answered with the revision before
// it; that answer never puts the old document back over the saved one, and that revision is not asked again.
test('a pull answered below the revision seen (Done came first) is ignored; that revision is not asked again',
  async () => {
    const old = moved(), saved = structuredClone(D)
    saved.items.find(i => i.id === 'desk.1').y += 1
    let release
    const answers = [
      new Promise(r => (release = r)).then(() => ({ status: 200, body: { rev: 4, layout: old } })),
      { status: 200, body: { ok: true, rev: 5 } },
      { status: 200, body: { rev: 6, layout: D } },
    ]
    const host = { adopted: [], asked: [], after: 0, layoutAdopted() { this.after++ } }
    const fetch = async (url, opts) => {
      host.asked.push({ url, opts })
      const a = await answers.shift()
      return { ok: a.status === 200, status: a.status, json: async () => a.body }
    }
    const storage = new Map()
    const store = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)) }
    SceneLayout.use(LayoutDefault.make())
    LayoutSync.start(host, { adopt: L => host.adopted.push(L), fetch, warn: () => {}, storage: store })
    LayoutSync.receive(host, { layoutRev: 4 }, URL_)
    assert.equal(host.layoutSync.busy, true, 'the GET is in flight')
    assert.deepEqual(await LayoutSync.save(host, saved, 3), { ok: true, rev: 5 })
    const shown = SceneLayout.built()
    release()
    for (let i = 0; i < 5; i++) await settle()
    assert.equal(host.layoutSync.seen, 5)
    assert.deepEqual(SceneLayout.doc(), saved, 'the saved document stays shown')
    assert.equal(SceneLayout.built(), shown, 'nothing built again')
    assert.equal(host.adopted.at(-1), shown.legacy)
    // a snapshot still at that older revision asks nothing; a newer one is followed
    LayoutSync.receive(host, { layoutRev: 4 }, URL_)
    await settle()
    assert.equal(host.asked.length, 2)
    LayoutSync.receive(host, { layoutRev: 6 }, URL_)
    for (let i = 0; i < 5; i++) await settle()
    assert.equal(host.asked.length, 3)
    assert.deepEqual(SceneLayout.doc(), D)
    assert.equal(host.layoutSync.seen, 6)
  })

// Whole-branch review of phase 2: whether a document of the server's is shown has one source, SceneLayout.own()
// (layoutSync keeps no copy of it): after the server's document, a null answer builds the default again.
test("SceneLayout.own() is the one source of 'own': the page's sync keeps none of its own", async () => {
  const host = rig([{ rev: 1, layout: moved() }, { rev: 2, layout: null }])
  assert.equal('own' in host.layoutSync, false)
  assert.equal(SceneLayout.own(), false)
  LayoutSync.receive(host, { layoutRev: 1 }, URL_)
  await settle()
  assert.equal(SceneLayout.own(), true)
  LayoutSync.receive(host, { layoutRev: 2 }, URL_)
  await settle()
  assert.equal(SceneLayout.own(), false)
  assert.equal(host.adopted.length, 2, 'null after a server document: the default built and adopted')
})

// Whole-branch review of phase 2: what walks the frame (walkState) is keyed on the scene object, so a new revision
// must give a new scene object, even for the very same document.
test('a new revision gives a new scene object, the same document too', async () => {
  const doc = moved()
  const host = rig([{ rev: 1, layout: doc }, { rev: 2, layout: structuredClone(doc) }, { rev: 3, layout: null }])
  const scenes = []
  for (const rev of [1, 2, 3]) {
    LayoutSync.receive(host, { layoutRev: rev }, URL_)
    await settle()
    scenes.push(host.adopted.at(-1))
  }
  assert.equal(host.adopted.length, 3)
  assert.equal(new Set(scenes).size, 3, 'three revisions, three scene objects')
  assert.equal(scenes[2], SceneLayout.built().legacy)
})

// Review carry: the revision refused as below is forgotten when a strictly newer one is adopted.
test('s.below is cleared when a strictly newer revision is adopted (a pull, a save)', async () => {
  const host = rig([{ rev: 5, layout: null }, { rev: 4, layout: null }, { rev: 7, layout: null }])
  const s = host.layoutSync
  LayoutSync.receive(host, { layoutRev: 5 }, URL_)
  await settle()
  LayoutSync.receive(host, { layoutRev: 4 }, URL_)
  await settle()
  assert.equal(s.seen, 5)
  assert.equal(s.below, 4, 'refused as below')
  LayoutSync.receive(host, { layoutRev: 7 }, URL_)
  await settle()
  assert.equal(s.seen, 7)
  assert.equal(s.below, null, 'cleared by the newer adoption')
  // the same revision again does not clear it
  s.below = 3
  LayoutSync.see(s, 7)
  assert.equal(s.below, 3)
  LayoutSync.see(s, 8)
  assert.equal(s.below, null)
})

// US-39: the page's first answer, a document of the server's, seats everyone again when adopted (web/office-rebuilt.js
// reads and clears fresh); a first answer that is the default sets nothing, nor does a later one or use() alone
test('fresh: set by the first answer that brings a document, for its adopt; never by the default or later', async () => {
  const a = rig([{ rev: 0, layout: null }, { rev: 1, layout: moved() }])
  assert.equal(a.layoutSync.fresh, false)
  LayoutSync.receive(a, { layoutRev: 0 }, URL_)
  await settle()
  assert.equal(a.adopted.length, 0)
  assert.equal(a.layoutSync.fresh, false, 'the default stands: nobody to seat again')
  LayoutSync.receive(a, { layoutRev: 1 }, URL_)
  await settle()
  assert.equal(a.adopted.length, 1)
  assert.equal(a.layoutSync.fresh, false, 'a later answer')
  const b = rig([{ rev: 1, layout: moved() }])
  let seen = null
  b.layoutAdopted = function () {
    seen = this.layoutSync.fresh
  }
  LayoutSync.receive(b, { layoutRev: 1 }, URL_)
  await settle()
  assert.equal(seen, true, 'the first adopt sees fresh (the host clears it)')
  const c = rig([])
  LayoutSync.use(c, moved(), 3)
  assert.equal(c.layoutSync.fresh, false, 'use() alone')
})

// GĐ5 Task 9 (Q12): the island before the last Done, GET <url>/prev with the header, brought up and cleaned here too.
test('pullPrev: GET /api/layout/prev with the header; null, a default, a document, a broken answer', async () => {
  const { LayoutSchema } = loadWeb('layout-schema')
  const asked = [], said = []
  let body
  const host = {}
  LayoutSync.start(host, {
    adopt() {},
    warn: m => said.push(m),
    fetch: async (url, opts) => {
      asked.push({ url, opts })
      if (body instanceof Error) throw body
      return { ok: body !== 500, status: body === 500 ? 500 : 200, json: async () => body }
    },
  })
  body = null
  assert.equal(await LayoutSync.pullPrev(host), null)
  assert.equal(asked[0].url, '/api/layout/prev')
  assert.equal(asked[0].opts.headers['X-Terrarium'], 'layout')
  assert.equal(asked[0].opts.method, undefined, 'a read')
  body = { layout: null, savedAt: 9 }
  assert.deepEqual(await LayoutSync.pullPrev(host), { layout: null, savedAt: 9 })
  body = { layout: moved(), savedAt: 'x' }
  assert.deepEqual(await LayoutSync.pullPrev(host), { layout: moved(), savedAt: null })
  for (const b of [{ layout: { ...D, size: 'xl' }, savedAt: 1 }, { layout: { ...D, v: LayoutSchema.VERSION + 1 } },
    [], 'x', { savedAt: 1 }])
    assert.equal(await (body = b, LayoutSync.pullPrev(host)), null, JSON.stringify(b).slice(0, 30))
  body = 500
  await assert.rejects(LayoutSync.pullPrev(host))
  body = new Error('offline')
  await assert.rejects(LayoutSync.pullPrev(host))
})
