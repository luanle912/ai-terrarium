// GĐ6b Task 8: LayoutSync sends through a transport the page can swap (web/layout-sync.js). The local page keeps the
// default ({url: '/api/layout', headers: X-Terrarium, touch: false}), its requests byte for byte as before; the hub's
// owner page gives {url: '/api/v1/me/layout', headers: () => ({'X-CSRF-Token': …}), touch: true}: headers asked per
// request, the lock held by POST <url>/draft/touch, 401/429/503 answered as a status, never thrown; a readOnly
// transport writes nothing and the builder does not open.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadWeb } from './web.mjs'
import { loadPage } from './scene-oplog.mjs'

loadPage()
const { LayoutSync } = loadWeb('layout-sync')
const { ClaudeOffice } = loadWeb('office')

const settle = () => new Promise(r => setTimeout(r, 0))
const HUB = '/api/v1/me/layout'
// A host and a fetch that records each request as JSON (key order kept: byte for byte). answer(url, opts) -> {status,
// body, retryAfter?}; by default 200 with what a GET or a write answers.
function rig({ transport, answer } = {}) {
  const host = { asked: [] }
  const fetch = async (url, opts) => {
    host.asked.push(JSON.stringify([url, opts]))
    const m = (opts && opts.method) || 'GET'
    const a = (answer && answer(url, opts)) || {
      status: 200,
      body: m === 'GET' ? (url.endsWith('/prev') ? { layout: null, savedAt: 1 } : { rev: 2, layout: null })
        : { ok: true, rev: 3, at: 5 },
    }
    const h = new Map(a.retryAfter !== undefined ? [['retry-after', a.retryAfter]] : [])
    return { ok: a.status === 200, status: a.status, headers: { get: k => h.get(k.toLowerCase()) ?? null },
      json: async () => a.body }
  }
  const store = new Map()
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
  LayoutSync.start(host, { adopt: () => {}, fetch, warn: () => {}, storage, ...(transport ? { transport } : {}) })
  host.layoutSync.tab = 'tab-1'
  return host
}
const req = (url, opts) => JSON.stringify([url, opts])

test('with the default transport every request is byte-for-byte what it was', async () => {
  const host = rig()
  LayoutSync.receive(host, { layoutRev: 2 }, 'http://h/api/layout')
  await settle()
  await settle()
  await LayoutSync.saveDraft(host, null, 2, { take: true })
  await LayoutSync.dropDraft(host)
  await LayoutSync.pullPrev(host)
  await LayoutSync.save(host, null, 2)
  await LayoutSync.pullFull(host)
  // recorded from the code before the transport (and office-build.js buildGet's own GET, the same as pull's)
  const get = { headers: { 'X-Terrarium': 'layout' }, cache: 'no-store' }
  const w = { 'X-Terrarium': 'layout', 'Content-Type': 'application/json' }
  assert.deepEqual(host.asked, [
    req('http://h/api/layout', get),
    req('http://h/api/layout/draft', { method: 'PUT', headers: w,
      body: '{"baseRev":2,"layout":null,"take":true,"tab":"tab-1"}', cache: 'no-store' }),
    req('http://h/api/layout/draft', { method: 'DELETE', headers: w, body: '{"tab":"tab-1"}', cache: 'no-store' }),
    req('http://h/api/layout/prev', get),
    req('http://h/api/layout', { method: 'PUT', headers: w, body: '{"baseRev":2,"layout":null,"tab":"tab-1"}',
      cache: 'no-store' }),
    req('http://h/api/layout', get),
  ])
  // before any snapshot: /api/layout, as before
  const fresh = rig()
  await LayoutSync.pullFull(fresh)
  assert.deepEqual(fresh.asked, [req('/api/layout', get)])
  assert.equal(fresh.layoutSync.readOnly, false)
})

test('a custom transport sends its headers on pull, save, saveDraft, dropDraft and pullPrev', async () => {
  const host = rig({ transport: { url: HUB, headers: () => ({ 'X-CSRF-Token': 'c1' }), touch: true } })
  LayoutSync.receive(host, { layoutRev: 2 }, 'http://h/api/layout')
  await settle()
  await settle()
  const j = await LayoutSync.pullFull(host)
  assert.deepEqual(j, { rev: 2, layout: null })
  await LayoutSync.save(host, null, 2)
  await LayoutSync.saveDraft(host, null, 2)
  await LayoutSync.dropDraft(host)
  await LayoutSync.pullPrev(host)
  const get = { headers: { 'X-CSRF-Token': 'c1' }, cache: 'no-store' }
  const w = { 'X-CSRF-Token': 'c1', 'Content-Type': 'application/json' }
  assert.deepEqual(host.asked, [
    req(HUB, get),
    req(HUB, get),
    req(HUB, { method: 'PUT', headers: w, body: '{"baseRev":2,"layout":null,"tab":"tab-1"}', cache: 'no-store' }),
    req(HUB + '/draft', { method: 'PUT', headers: w, body: '{"baseRev":2,"layout":null,"take":false,"tab":"tab-1"}',
      cache: 'no-store' }),
    req(HUB + '/draft', { method: 'DELETE', headers: w, body: '{"tab":"tab-1"}', cache: 'no-store' }),
    req(HUB + '/prev', get),
  ])
})

test('headers() is called per request, so a rotated CSRF token is picked up', async () => {
  let token = 'a'
  const host = rig({ transport: { url: HUB, headers: () => ({ 'X-CSRF-Token': token }) } })
  await LayoutSync.saveDraft(host, null, 2)
  token = 'b'
  await LayoutSync.saveDraft(host, null, 2)
  await LayoutSync.pullFull(host)
  const tokens = host.asked.map(a => JSON.parse(a)[1].headers['X-CSRF-Token'])
  assert.deepEqual(tokens, ['a', 'b', 'b'])
})

// A page in Build mode as web/office-build-draft.js sees it: buildTick at the hold beat, nothing drawn.
function builder(transport) {
  const o = Object.create(ClaudeOffice.prototype)
  const host = rig({ transport })
  Object.assign(o, { layoutSync: host.layoutSync, building: true, buildGen: 0, buildSavedAt: 0, overlay: null })
  Object.assign(o, { edit: { draft: { v: 1 }, baseRev: 2, status: null }, buildDraftPending: false })
  Object.assign(o, { buildView: () => null, buildUi() {}, buildDo() {}, buildSay() {}, buildEnd() {} })
  return { o, asked: host.asked }
}
const sent = a => JSON.parse(a).slice(0, 1).concat(JSON.parse(a)[1].method, JSON.parse(a)[1].body)

test('touch true sends a touch at the hold interval when nothing changed, and the draft when something did',
  async () => {
    const T = { url: HUB, headers: () => ({ 'X-CSRF-Token': 'c' }), touch: true }
    const a = builder(T)
    a.o.buildTick()
    await settle()
    await settle()
    assert.deepEqual(a.asked.map(sent), [[HUB + '/draft/touch', 'POST', '{"tab":"tab-1"}']])
    assert.ok(a.o.buildSavedAt > 0, 'the hold is counted from the touch')
    a.o.buildTick()
    await settle()
    assert.equal(a.asked.length, 1, 'not again before the next beat')
    // something changed (the draft behind the edits): the whole draft, as before
    const b = builder(T)
    b.o.buildDraftPending = true
    b.o.buildTick()
    await settle()
    await settle()
    assert.deepEqual(b.asked.map(sent),
      [[HUB + '/draft', 'PUT', '{"baseRev":2,"layout":{"v":1},"take":false,"tab":"tab-1"}']])
    // the default transport (touch false): the draft again, as before
    const c = builder()
    c.o.buildTick()
    await settle()
    await settle()
    assert.deepEqual(c.asked.map(sent),
      [['/api/layout/draft', 'PUT', '{"baseRev":2,"layout":{"v":1},"take":false,"tab":"tab-1"}']])
  })

test('a touch answered as the draft route: ok, taken by another tab, stale', async () => {
  const answers = [
    { status: 200, body: { ok: true, at: 9 } },
    { status: 409, body: { ok: false, status: 409, editor: 'other', at: 8 } },
    { status: 409, body: { ok: false, status: 409, stale: true, rev: 4 } },
  ]
  const host = rig({ transport: { url: HUB, headers: () => ({}), touch: true }, answer: () => answers.shift() })
  assert.deepEqual(await LayoutSync.touchDraft(host), { ok: true, at: 9 })
  assert.deepEqual(await LayoutSync.touchDraft(host), { taken: { editor: 'other', at: 8 } })
  assert.deepEqual(await LayoutSync.touchDraft(host), { stale: 4 })
})

test('buildGet no longer calls fetch itself', () => {
  const src = readFileSync(new URL('../web/office-build.js', import.meta.url), 'utf8')
  assert.ok(!/s\.fetch\(s\.url/.test(src), 'no s.fetch(s.url in office-build.js')
  assert.match(src, /LayoutSync\.pullFull\(this\)/)
})

test('receive does not replace the URL of a custom transport', async () => {
  const host = rig({ transport: { url: HUB, headers: () => ({}) } })
  LayoutSync.receive(host, { layoutRev: 2 }, 'http://h/api/layout')
  await settle()
  await settle()
  assert.equal(host.layoutSync.url, HUB)
  assert.equal(JSON.parse(host.asked[0])[0], HUB)
  // the default transport follows the snapshots' server, as before
  const local = rig()
  LayoutSync.receive(local, { layoutRev: 2 }, 'http://h/api/layout')
  assert.equal(local.layoutSync.url, 'http://h/api/layout')
})

test('send returns the status for 401, 429 and 503 and still throws for a 500', async () => {
  const answers = [
    { status: 401, body: { error: { code: 'unauthorized' } } },
    { status: 429, body: { ok: false, status: 429 }, retryAfter: '7' },
    { status: 503, body: { ok: false, status: 503 }, retryAfter: 'soon' },
    { status: 429, body: { ok: false, status: 429 }, retryAfter: '12' },
    { status: 500, body: { ok: false, status: 500 } },
  ]
  const host = rig({ transport: { url: HUB, headers: () => ({}) }, answer: () => answers.shift() })
  assert.deepEqual(await LayoutSync.save(host, null, 2), { ok: false, status: 401 })
  assert.deepEqual(await LayoutSync.saveDraft(host, null, 2), { ok: false, status: 429, retryAfter: 7 })
  assert.deepEqual(await LayoutSync.dropDraft(host), { ok: false, status: 503 })
  assert.deepEqual(await LayoutSync.touchDraft(host), { ok: false, status: 429, retryAfter: 12 })
  await assert.rejects(LayoutSync.save(host, null, 2), /500/)
})

test('a readOnly transport sends no write and canBuild is false', async () => {
  const host = rig({ transport: { url: HUB, headers: () => ({}), readOnly: true } })
  assert.deepEqual(await LayoutSync.save(host, null, 2), { ok: false, status: 405 })
  assert.deepEqual(await LayoutSync.saveDraft(host, null, 2), { ok: false, status: 405 })
  assert.deepEqual(await LayoutSync.dropDraft(host), { ok: false, status: 405 })
  assert.deepEqual(await LayoutSync.touchDraft(host), { ok: false, status: 405 })
  assert.deepEqual(host.asked, [])
  assert.equal(host.layoutSync.readOnly, true)
  const canBuild = s => ClaudeOffice.prototype.canBuild.call({ localBoot: true, layoutSync: s })
  assert.equal(canBuild(host.layoutSync), false)
  assert.equal(canBuild(rig().layoutSync), true)
})

// T8 (the final review): a transport that gives no headers function sends none of its own, and never throws
test('a custom transport without headers sends no header of its own', async () => {
  const host = rig({ transport: { url: HUB } })
  await LayoutSync.pullFull(host)
  await LayoutSync.saveDraft(host, null, 2, {})
  assert.deepEqual(host.asked, [
    req(HUB, { headers: {}, cache: 'no-store' }),
    req(HUB + '/draft', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: '{"baseRev":2,"layout":null,"take":false,"tab":"tab-1"}', cache: 'no-store' }),
  ])
})
