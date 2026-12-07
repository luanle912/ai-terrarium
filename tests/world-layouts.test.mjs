// The hub's islands built from their owners' layouts (GĐ6b Task 6, web/world-layouts.js): an island frame says which
// rev of the layout the island is at; the page fetches it (ETag), vets and builds it, and hands the Built to the
// island's scene. Fakes everywhere: fetch, build, vet, the retry timer.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { createWorldLayouts } from '../web/world-layouts.js'
import { loadWeb } from './web.mjs'

const tick = () => new Promise(r => setImmediate(r))

// A fetch whose answers the test gives by hand, in any order: calls[i].answer(status, body).
function fakeFetch() {
  const calls = []
  const fetch = (url, init = {}) =>
    new Promise((resolve, reject) => {
      const c = { url, headers: init.headers || {}, init }
      c.answer = (status, body) => resolve({ status, ok: status >= 200 && status < 300, json: async () => body })
      c.fail = () => reject(new TypeError('network'))
      calls.push(c)
    })
  return { fetch, calls }
}
// A timer the test runs by hand: later(fn, ms) -> handle; run() fires the pending ones.
function fakeTimers() {
  const pending = []
  return {
    pending,
    later: (fn, ms) => {
      const t = { fn, ms, live: true }
      pending.push(t)
      return t
    },
    cancel: t => t && (t.live = false),
    run() {
      const due = pending.splice(0).filter(t => t.live)
      due.forEach(t => t.fn())
      return due.map(t => t.ms)
    },
  }
}
const DOC = (n = 1) => ({ v: 1, size: 'm', items: [{ id: 'd' + n }] })
function setup(o = {}) {
  const f = fakeFetch(),
    t = fakeTimers(),
    builds = [],
    ev = { now: [] }
  const build = (doc, opts) => {
    const b = { doc, events: opts.events, own: opts.own, n: builds.length }
    builds.push(b)
    return b
  }
  const wl = createWorldLayouts({
    fetch: f.fetch,
    build: o.build || build,
    vet: o.vet || (d => d),
    events: () => ev.now,
    later: t.later,
    cancel: t.cancel,
    ...(o.max ? { max: o.max } : {}),
  })
  return { wl, f, t, builds, ev }
}

test('rev 0 uses the default and fetches nothing', async () => {
  const { wl, f } = setup()
  wl.want('a', 0)
  await tick()
  assert.equal(f.calls.length, 0)
  assert.equal(wl.builtFor('a'), null)
  assert.equal(wl.state('a'), 'default')
  assert.equal(wl.state('never-seen'), 'default')
})

test('a new rev fetches once, builds once, and reports ready', async () => {
  const { wl, f, builds } = setup()
  let ready = 0
  wl.onReady(() => ready++)
  wl.want('a', 3)
  assert.equal(f.calls.length, 1)
  assert.equal(f.calls[0].url, '/api/v1/islands/a/layout')
  assert.equal(f.calls[0].init.credentials, 'same-origin')
  assert.equal(f.calls[0].headers['If-None-Match'], undefined, 'nothing held yet: no ETag sent')
  assert.equal(wl.state('a'), 'loading')
  assert.equal(wl.builtFor('a'), null, 'the default while loading')
  wl.want('a', 3) // the same frame again while loading
  assert.equal(f.calls.length, 1)
  f.calls[0].answer(200, { rev: 3, layout: DOC() })
  await tick()
  assert.equal(builds.length, 1)
  assert.deepEqual(builds[0].doc, DOC())
  assert.equal(builds[0].own, true)
  assert.equal(wl.state('a'), 'ready')
  assert.equal(wl.builtFor('a'), builds[0])
  assert.equal(ready, 1)
})

test('the same rev again fetches nothing; a 304 keeps the Built', async () => {
  const { wl, f, builds } = setup()
  wl.want('a', 3)
  f.calls[0].answer(200, { rev: 3, layout: DOC() })
  await tick()
  wl.want('a', 3)
  await tick()
  assert.equal(f.calls.length, 1)
  wl.want('a', 4)
  assert.equal(f.calls.length, 2)
  assert.equal(f.calls[1].headers['If-None-Match'], '"3"', 'the rev held, as the ETag')
  assert.equal(wl.state('a'), 'ready', 'a reload is no first load')
  assert.equal(wl.builtFor('a'), builds[0], 'the Built held stays while reloading')
  f.calls[1].answer(304)
  await tick()
  assert.equal(builds.length, 1)
  assert.equal(wl.builtFor('a'), builds[0])
  assert.equal(wl.state('a'), 'ready')
  wl.want('a', 4)
  assert.equal(f.calls.length, 2)
})

test('a response for rev 3 arriving after rev 4 was requested is dropped', async () => {
  const { wl, f, builds } = setup()
  wl.want('a', 3)
  wl.want('a', 4)
  assert.equal(f.calls.length, 2)
  f.calls[1].answer(200, { rev: 4, layout: DOC(4) })
  await tick()
  f.calls[0].answer(200, { rev: 3, layout: DOC(3) })
  await tick()
  assert.equal(builds.length, 1)
  assert.deepEqual(wl.builtFor('a').doc, DOC(4))
  // and the other way round: the old answer first is dropped too, the new one still taken
  wl.want('a', 5)
  wl.want('a', 6)
  f.calls[2].answer(200, { rev: 5, layout: DOC(5) })
  await tick()
  assert.deepEqual(wl.builtFor('a').doc, DOC(4))
  f.calls[3].answer(200, { rev: 6, layout: DOC(6) })
  await tick()
  assert.deepEqual(wl.builtFor('a').doc, DOC(6))
})

test('a 404 falls back to the default; a network error keeps the old Built and retries at 5, 15, 60 s', async () => {
  const { wl, f, t, builds } = setup()
  wl.want('a', 3)
  f.calls[0].answer(404, { error: { code: 'not_found' } })
  await tick()
  assert.equal(wl.state('a'), 'default')
  assert.equal(wl.builtFor('a'), null)
  assert.equal(t.pending.length, 0, 'no retry after a 404')
  // a layout, then a network error on the next rev
  wl.want('a', 4)
  f.calls[1].answer(200, { rev: 4, layout: DOC(4) })
  await tick()
  const held = wl.builtFor('a')
  wl.want('a', 5)
  f.calls[2].fail()
  await tick()
  assert.equal(wl.state('a'), 'error')
  assert.equal(wl.builtFor('a'), held, 'the old Built stays')
  assert.deepEqual(t.run(), [5000])
  assert.equal(f.calls.length, 4)
  assert.equal(f.calls[3].headers['If-None-Match'], '"4"')
  f.calls[3].answer(500, {})
  await tick()
  assert.deepEqual(t.run(), [15000])
  f.calls[4].fail()
  await tick()
  assert.deepEqual(t.run(), [60000])
  f.calls[5].answer(200, { rev: 5, layout: DOC(5) })
  await tick()
  assert.equal(wl.state('a'), 'ready')
  assert.deepEqual(wl.builtFor('a').doc, DOC(5))
  assert.equal(builds.length, 2)
  assert.equal(t.pending.length, 0)
  // a layout null (back to the default) is the default too
  wl.want('a', 6)
  f.calls[6].answer(200, { rev: 6, layout: null })
  await tick()
  assert.equal(wl.state('a'), 'default')
  assert.equal(wl.builtFor('a'), null)
  // a rev 0 frame drops whatever is held
  wl.want('b', 2)
  f.calls[7].answer(200, { rev: 2, layout: DOC(2) })
  await tick()
  assert.ok(wl.builtFor('b'))
  wl.want('b', 0)
  assert.equal(wl.builtFor('b'), null)
  assert.equal(wl.state('b'), 'default')
})

test('a retry pending is cancelled by a newer rev; the newer one fetches at once', async () => {
  const { wl, f, t } = setup()
  wl.want('a', 3)
  f.calls[0].fail()
  await tick()
  assert.equal(t.pending.length, 1)
  wl.want('a', 4)
  assert.equal(f.calls.length, 2)
  assert.deepEqual(t.run(), [], 'the old retry was cancelled')
  assert.equal(f.calls.length, 2)
})

test('a layout that vet rejects is an error, not a crash, and the island shows the default', async () => {
  const { wl, f, t, builds } = setup({ vet: () => null })
  wl.want('a', 3)
  f.calls[0].answer(200, { rev: 3, layout: { nonsense: true } })
  await tick()
  assert.equal(builds.length, 0)
  assert.equal(wl.state('a'), 'error')
  assert.equal(wl.builtFor('a'), null)
  assert.equal(t.pending.length, 1, 'retried later')
  // a build that throws, and a body that is no JSON, are errors too
  const thrower = setup({
    build: () => {
      throw new Error('bad')
    },
  })
  thrower.wl.want('a', 3)
  thrower.f.calls[0].answer(200, { rev: 3, layout: DOC() })
  await tick()
  assert.equal(thrower.wl.state('a'), 'error')
  assert.equal(thrower.wl.builtFor('a'), null)
  const s = setup()
  s.wl.want('a', 3)
  s.f.calls[0].answer(200, 'not an object')
  await tick()
  assert.equal(s.wl.state('a'), 'error')
})

test('the 9th island evicts the least recently viewed', async () => {
  const { wl, f } = setup()
  for (let i = 1; i <= 8; i++) {
    wl.want('i' + i, 1)
    f.calls.at(-1).answer(200, { rev: 1, layout: DOC(i) })
  }
  await tick()
  wl.want('i1', 1) // viewed again: now the most recent
  assert.equal(f.calls.length, 8)
  wl.want('i9', 1)
  f.calls.at(-1).answer(200, { rev: 1, layout: DOC(9) })
  await tick()
  assert.equal(wl.builtFor('i2'), null, 'i2 was viewed longest ago')
  assert.equal(wl.state('i2'), 'default')
  for (const id of ['i1', 'i3', 'i8', 'i9']) assert.ok(wl.builtFor(id), id)
  // an island evicted while loading drops its late answer
  const s = setup({ max: 1 })
  s.wl.want('x', 1)
  s.wl.want('y', 1)
  s.f.calls[0].answer(200, { rev: 1, layout: DOC() })
  await tick()
  assert.equal(s.wl.builtFor('x'), null)
  assert.equal(s.wl.state('x'), 'default')
})

test('eventsChanged rebuilds with the new events and keeps the same layout text', async () => {
  const { wl, f, builds, ev } = setup()
  wl.want('a', 3)
  f.calls[0].answer(200, { rev: 3, layout: DOC() })
  await tick()
  const first = wl.builtFor('a')
  assert.deepEqual(first.events, [])
  wl.eventsChanged() // nothing really changed
  assert.equal(wl.builtFor('a'), first)
  assert.equal(builds.length, 1)
  ev.now = ['christmas', 'winter']
  wl.eventsChanged()
  const next = wl.builtFor('a')
  assert.notEqual(next, first)
  assert.deepEqual(next.events, ['christmas', 'winter'])
  assert.equal(next.doc, first.doc, 'the same document, not fetched again')
  assert.equal(next.own, true)
  assert.equal(f.calls.length, 1)
  assert.equal(wl.builtFor('a'), next, 'built once per change')
  assert.equal(builds.length, 2)
})

test('island A’s Built is never returned for island B', async () => {
  const { wl, f, builds } = setup()
  wl.want('A', 3)
  wl.want('B', 3)
  f.calls[0].answer(200, { rev: 3, layout: DOC(1) })
  await tick()
  assert.equal(wl.builtFor('B'), null, 'B still loading: the default, never A’s')
  assert.equal(wl.state('B'), 'loading')
  f.calls[1].answer(200, { rev: 3, layout: DOC(2) })
  await tick()
  assert.notEqual(wl.builtFor('A'), wl.builtFor('B'))
  assert.deepEqual(wl.builtFor('A').doc, DOC(1))
  assert.deepEqual(wl.builtFor('B').doc, DOC(2))
  assert.equal(f.calls[1].url, '/api/v1/islands/B/layout')
  assert.equal(builds.length, 2)
})

test('clear drops every island and cancels the retries', async () => {
  const { wl, f, t } = setup()
  wl.want('a', 3)
  f.calls[0].fail()
  await tick()
  wl.clear()
  assert.deepEqual(t.run(), [])
  assert.equal(wl.state('a'), 'default')
})

test('the loading label is a tr() key in all 7 languages; the scene asks builtFor before frame and draw', () => {
  for (const lang of ['en', 'vi', 'ja', 'ko', 'zh', 'es', 'th']) {
    const t = loadWeb('i18n/' + lang).default
    assert.equal(typeof t['world.island.loading'], 'string', lang)
    assert.ok(t['world.island.loading'].length > 0, lang)
  }
  const src = readFileSync(new URL('../web/island-scene.js', import.meta.url), 'utf8')
  assert.match(src, /worldLayouts\.builtFor\(this\.id\)/)
  const link = readFileSync(new URL('../web/world-link-ui.js', import.meta.url), 'utf8')
  assert.match(link, /worldLayouts\.want\(/)
})

test('the page’s wiring: an owner’s vetted layout is built as its own, known to SceneLayout, not built()', async () => {
  const { SceneLayout } = loadWeb('scene-layout')
  const { LayoutDefault } = loadWeb('layout-default')
  const before = SceneLayout.built()
  const build = (doc, o) => SceneLayout.island(doc, o.events)
  const doc = SceneLayout.vet(JSON.parse(JSON.stringify(LayoutDefault.make())))
  assert.ok(doc)
  assert.equal(SceneLayout.vet({ v: 'nonsense' }), null)
  const b = build(doc, { events: ['christmas'], own: true })
  assert.equal(SceneLayout.builtOf(b.legacy), b)
  assert.equal(SceneLayout.ownOf(b.legacy), true)
  assert.equal(SceneLayout.gridOf(b.legacy), b.grid, 'its own grid, not one made for a scene from elsewhere')
  assert.equal(SceneLayout.sceneFor(b.legacy, []), null, 'an event going builds nothing into the page’s own')
  assert.equal(SceneLayout.built(), before)
})
