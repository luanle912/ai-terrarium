// GĐ5 fix wave FW3 M6 (.superpowers/sdd/2026-11-24-island-builder-gd5-plan/audit-default-leaks.md, M6): no flash of
// the default island on a reload. web/layout-sync.js keeps the last layout document it was given (each GET's answer,
// each Done) in the page's localStorage (opts.cache; every access in try/catch). LayoutSync.boot(host) adopts the
// cached document at once; the first GET answer that matches it builds nothing again and seats nobody again. With no
// cache the page holds (host.layoutSync.held): only the sky, nobody seated, until the first answer, a snapshot with
// no layoutRev (an older server: no layout to wait for), a failed GET, or HOLD_MS (at most 400 ms).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

const { LayoutSync } = loadWeb('layout-sync')
const { LayoutDefault } = loadWeb('layout-default')
const { SceneLayout } = loadWeb('scene-layout')

const D = LayoutDefault.make()
const small = () => {
  const d = LayoutDefault.blank('s')
  d.floors.push({ x: 4, y: 4, n: 3, st: 'wood-light', lv: 0 })
  return d
}
const KEY = 'terrarium.layout.last'
const URL_ = 'http://localhost:1/api/layout'
function memStore(init = {}) {
  const m = new Map(Object.entries(init))
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }
}
const badStore = { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') },
  removeItem() { throw new Error('denied') } }
function rig(answers, cache, opts = {}) {
  SceneLayout.use(LayoutDefault.make())
  const host = { adopted: [], warned: [], after: 0, released: 0, freshAt: [],
    layoutAdopted() { this.after++; this.freshAt.push(this.layoutSync.fresh); this.layoutSync.fresh = false },
    layoutReleased() { this.released++ } }
  const fetch = async () => {
    const a = answers.shift()
    if (a instanceof Error) throw a
    return { ok: true, status: 200, json: async () => a }
  }
  LayoutSync.start(host, { adopt: L => host.adopted.push(L), fetch, warn: m => host.warned.push(m), cache, ...opts })
  return host
}
const settle = () => new Promise(r => setTimeout(r, 0))
const wait = ms => new Promise(r => setTimeout(r, ms))

test('HOLD_MS is at most 400 ms', () => {
  assert.ok(LayoutSync.HOLD_MS > 0 && LayoutSync.HOLD_MS <= 400)
})

test('no cache: boot holds (nothing adopted, the default not drawn); the first answer adopts the server\'s island, ' +
  'releases the hold once and is cached', async () => {
  const doc = small(), store = memStore()
  const host = rig([{ rev: 3, layout: doc }], store)
  assert.equal(LayoutSync.boot(host), true)
  assert.equal(host.layoutSync.held, true)
  assert.equal(host.adopted.length, 0)
  LayoutSync.receive(host, { layoutRev: 3 }, URL_)
  await settle()
  assert.equal(host.adopted.length, 1)
  assert.deepEqual(SceneLayout.doc(), doc)
  assert.equal(host.layoutSync.held, false)
  assert.equal(host.released, 1)
  assert.deepEqual(JSON.parse(store.m.get(KEY)), { rev: 3, layout: doc })
})

test('no cache, the server\'s answer is the default (null): nothing built, the hold released, null cached', async () => {
  const store = memStore()
  const host = rig([{ rev: 0, layout: null }], store)
  LayoutSync.boot(host)
  LayoutSync.receive(host, { layoutRev: 0 }, URL_)
  await settle()
  assert.equal(host.adopted.length, 0)
  assert.equal(host.released, 1)
  assert.deepEqual(JSON.parse(store.m.get(KEY)), { rev: 0, layout: null })
})

test('a cache: boot adopts the cached island at once (no hold); the same answer then builds nothing and seats ' +
  'nobody again (no fresh)', async () => {
  const doc = small(), store = memStore({ [KEY]: JSON.stringify({ rev: 3, layout: doc }) })
  const host = rig([{ rev: 3, layout: structuredClone(doc) }], store)
  assert.equal(LayoutSync.boot(host), false)
  assert.equal(host.layoutSync.held, false)
  assert.equal(host.adopted.length, 1)
  assert.deepEqual(SceneLayout.doc(), doc)
  assert.equal(SceneLayout.own(), true)
  const built = SceneLayout.built()
  LayoutSync.receive(host, { layoutRev: 3 }, URL_)
  await settle()
  assert.equal(host.adopted.length, 1, 'nothing adopted again')
  assert.equal(SceneLayout.built(), built, 'nothing built again')
  assert.deepEqual(host.freshAt, [false])
  assert.equal(host.layoutSync.fresh, false)
})

test('a cache that differs from the answer: the answer is adopted and everyone seated again (fresh)', async () => {
  const doc = small(), other = small()
  other.floors[0].n = 2
  const store = memStore({ [KEY]: JSON.stringify({ rev: 3, layout: doc }) })
  const host = rig([{ rev: 4, layout: other }], store)
  LayoutSync.boot(host)
  LayoutSync.receive(host, { layoutRev: 4 }, URL_)
  await settle()
  assert.equal(host.adopted.length, 2)
  assert.deepEqual(SceneLayout.doc(), other)
  assert.deepEqual(host.freshAt, [false, true])
  assert.deepEqual(JSON.parse(store.m.get(KEY)), { rev: 4, layout: other })
  // the server back to the default: shown, the cache says so
  const h2 = rig([{ rev: 5, layout: null }], memStore({ [KEY]: JSON.stringify({ rev: 4, layout: other }) }))
  LayoutSync.boot(h2)
  LayoutSync.receive(h2, { layoutRev: 5 }, URL_)
  await settle()
  assert.equal(SceneLayout.own(), false)
})

test('a cached default (null): nothing to adopt and no hold', () => {
  const host = rig([], memStore({ [KEY]: JSON.stringify({ rev: 0, layout: null }) }))
  assert.equal(LayoutSync.boot(host), false)
  assert.equal(host.adopted.length, 0)
  assert.equal(host.layoutSync.held, false)
})

test('a broken cache (not JSON, no layout, a document that is no document) or storage that throws: dropped, and ' +
  'the page holds as with none; nothing throws', () => {
  for (const v of ['{', '[]', JSON.stringify({ rev: 1 }), JSON.stringify({ rev: 1, layout: { v: 999 } }),
    JSON.stringify({ rev: 1, layout: 'x' })]) {
    const store = memStore({ [KEY]: v })
    const host = rig([], store)
    assert.equal(LayoutSync.boot(host), true, v)
    assert.equal(host.adopted.length, 0, v)
    assert.equal(store.m.has(KEY), false, v)
  }
  const host = rig([], badStore)
  assert.doesNotThrow(() => LayoutSync.boot(host))
  assert.equal(host.layoutSync.held, true)
})

test('the hold ends at HOLD_MS with no answer (the default stays); a snapshot with no layoutRev ends it at once; ' +
  'so does a GET that fails', async () => {
  const host = rig([], memStore(), { holdMs: 20 })
  LayoutSync.boot(host)
  await wait(5)
  assert.equal(host.layoutSync.held, true)
  await wait(40)
  assert.equal(host.layoutSync.held, false)
  assert.equal(host.released, 1)
  const h2 = rig([], memStore())
  LayoutSync.boot(h2)
  LayoutSync.receive(h2, { sessions: [] }, URL_)
  assert.equal(h2.layoutSync.held, false)
  assert.equal(h2.released, 1)
  const h3 = rig([new Error('down')], memStore())
  LayoutSync.boot(h3)
  LayoutSync.receive(h3, { layoutRev: 2 }, URL_)
  await settle()
  assert.equal(h3.layoutSync.held, false)
  assert.equal(h3.released, 1)
  // released once only, whatever comes after
  await wait(LayoutSync.HOLD_MS + 20)
  assert.equal(h2.released + h3.released, 2)
})

test('no cache store given (node, the golden tool\'s fresh scenes): boot neither holds nor adopts', () => {
  const host = rig([], undefined)
  assert.equal(LayoutSync.boot(host), false)
  assert.equal(host.layoutSync.held, false)
  assert.equal(host.adopted.length, 0)
})

test('Done (save) caches the document it showed; a store that throws on write never fails it', async () => {
  const doc = small(), store = memStore()
  SceneLayout.use(LayoutDefault.make())
  const host = { layoutAdopted() {} }
  const put = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, rev: 7 }) })
  LayoutSync.start(host, { adopt: () => {}, fetch: put, warn: () => {}, cache: store })
  assert.deepEqual(await LayoutSync.save(host, doc, 6), { ok: true, rev: 7 })
  assert.deepEqual(JSON.parse(store.m.get(KEY)), { rev: 7, layout: doc })
  const h2 = { layoutAdopted() {} }
  LayoutSync.start(h2, { adopt: () => {}, fetch: put, warn: () => {}, cache: badStore })
  assert.deepEqual(await LayoutSync.save(h2, doc, 6), { ok: true, rev: 7 })
})

test('the page\'s frame while it holds: the sky alone (no island drawn, nobody moved); once free, as before',
  async () => {
    const { execFile } = await import('node:child_process')
    const { promisify } = await import('node:util')
    const env = { ...process.env }
    delete env.TERRARIUM_SCENE_INJECT
    const { stdout } = await promisify(execFile)(process.execPath,
      [new URL('./fixtures/hold-run.mjs', import.meta.url).pathname], { env, maxBuffer: 1 << 26 })
    const r = JSON.parse(stdout)
    assert.deepEqual(r.held, { draw: 0, sky: 1, moved: 0, same: true })
    assert.deepEqual(r.free, { draw: 1, sky: 1, moved: 16 })
  })

const CACHE_RUN = new URL('./fixtures/cache-run.mjs', import.meta.url).pathname
async function cacheRun(opts) {
  const { execFile } = await import('node:child_process')
  const { promisify } = await import('node:util')
  const env = { ...process.env }
  delete env.TERRARIUM_SCENE_INJECT
  const { stdout } = await promisify(execFile)(process.execPath, [CACHE_RUN, JSON.stringify(opts)],
    { env, maxBuffer: 1 << 26 })
  return JSON.parse(stdout)
}

test('review 4: Build\'s own GETs (entering Build, taking the server\'s island) cache what they adopt', async () => {
  const r = await cacheRun({ kase: 'build' })
  assert.equal(r.entered, true)
  assert.equal(r.before, null)
  assert.deepEqual(r.afterEnter, { rev: 1, layout: r.want[0] })
  assert.deepEqual(r.afterTheirs, { rev: 2, layout: r.want[1] })
})

test('review 7: a cache write that fails drops the old document (a reload holds rather than build a stale one)',
  () => {
    const m = new Map([[KEY, JSON.stringify({ rev: 3, layout: small() })]])
    const full = { getItem: k => m.get(k) ?? null, setItem() { throw new Error('QuotaExceededError') },
      removeItem: k => m.delete(k) }
    const host = rig([], full)
    LayoutSync.remember(host, 4, small())
    assert.equal(m.has(KEY), false)
    const h2 = rig([], full)
    assert.equal(LayoutSync.boot(h2), true)
  })

test('review 10: snapshots of the live feed while the page holds seat nobody; on the answer the newest seats once',
  async () => {
    const r = await cacheRun({ kase: 'held' })
    assert.equal(r.held, true)
    assert.equal(r.heldDuring, true)
    assert.equal(r.during, 0)
    assert.equal(r.heldAfter, false)
    assert.equal(r.seats, 1)
    assert.deepEqual(r.after, ['A', 'B'])
  })

test('review 8: the hold\'s timer is cleared as the page unmounts: no layoutReleased after', async () => {
  const r = await cacheRun({ kase: 'unmount' })
  assert.equal(r.held, true)
  assert.equal(r.released, 0)
})
