// The page follows the server's layout (web/layout-sync.js; docs/specs/2026-11-20-island-builder-design.md §8): a
// snapshot with a new layoutRev makes it GET /api/layout, bring the document up (LayoutMigrate), check it
// (LayoutSchema), build it (SceneLayout) and adopt it. A document it cannot use never stops the page: it shows the
// default island (LayoutDefault.make({ events })) and says so once. An island size this phase cannot build is an issue
// of the build, which goes on with the medium island.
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
// A host as the page is one: what it adopts, what it was told, what it fetched.
function rig(answers) {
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

test('a size other than m is an issue of the build, which goes on with the medium island', () => {
  for (const size of ['s', 'l']) {
    let B
    assert.doesNotThrow(() => (B = LayoutBuild.build({ ...D, size })), size)
    assert.ok(B.issues.some(i => i.code === 'size'), size)
    assert.deepEqual(B.frame, LayoutFrame.M)
    assert.equal(B.legacy.W, LayoutBuild.build(D).legacy.W)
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
    assert.deepEqual(SceneLayout.doc(), LayoutDefault.make({ events: SceneLayout.events() }))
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
    assert.deepEqual(SceneLayout.doc(), LayoutDefault.make({ events: SceneLayout.events() }))
    assert.equal(host.warned.length, 1)
    assert.match(host.warned[0], /layout 4/)
  }
})

test('a build that throws: the default island instead, the failure an issue of the build', async () => {
  const build = LayoutBuild.build
  let once = true
  LayoutBuild.build = (...a) => {
    if (once) {
      once = false
      throw new Error('boom')
    }
    return build(...a)
  }
  try {
    const host = rig([{ rev: 5, layout: moved() }])
    LayoutSync.receive(host, { layoutRev: 5 }, URL_)
    await settle()
    assert.equal(host.adopted.length, 1)
    assert.ok(SceneLayout.built().issues.some(i => i.code === 'build.failed' && /boom/.test(i.why)))
    assert.deepEqual(SceneLayout.doc(), LayoutDefault.make({ events: SceneLayout.events() }))
    assert.equal(host.warned.length, 1)
  } finally {
    LayoutBuild.build = build
  }
})

test('a size the page cannot build yet: built as the medium island, no fallback, no warning', async () => {
  const host = rig([{ rev: 6, layout: { ...moved(), size: 'l' } }])
  LayoutSync.receive(host, { layoutRev: 6 }, URL_)
  await settle()
  assert.equal(host.adopted.length, 1)
  assert.ok(SceneLayout.built().issues.some(i => i.code === 'size'))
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
