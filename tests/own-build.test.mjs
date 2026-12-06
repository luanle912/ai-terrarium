// GĐ6b Task 10: building one's island on the hub. The Build button on one's own island's page (/i/<id>, wide
// screens only) leads to /build#build; own mode opens the builder once the layout is in; every save error the hub
// gives (401, 429, 503, 422 text.banned) is said with its own line and never closes the builder or drops the draft;
// an autosaved draft refused 429 is tried again after Retry-After with nothing said; Done against a real dev hub
// raises the page's revision and the hub drops the draft. Also: own mode's stream asks /api/config?page=build when
// it fails and, signed out, says so with a link to sign in (no silent retry forever); the zone label is the page's
// language.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadPage, recordingCanvas } from './scene-oplog.mjs'
import { startDevHub, devLogin } from './hub-helpers.mjs'

// h() is React.createElement as the modules load: a fake that keeps the element tree (loadPage sets React)
const realFetch = globalThis.fetch
let R
Object.defineProperty(globalThis, 'React', {
  configurable: true,
  get: () => R,
  set: v => {
    R = { ...v, createElement: (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) }) }
  },
})
loadPage()
globalThis.requestAnimationFrame = f => setTimeout(() => f(0), 0)
globalThis.cancelAnimationFrame = id => clearTimeout(id)
const { ClaudeOffice } = loadWeb('office')
const { EditUi } = loadWeb('edit-ui')
const { tr, I18N_STRINGS } = loadWeb('i18n')
const scene = loadWeb('office-scene')
const { ownSessions, OWN_LAYOUT } = loadWeb('own-boot')

const ID = 'abcdefghijklmnop'
const OTHER = 'zzzzzzzzzzzzzzzz'
const settle = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 0)) }
const nodes = (el, pred, out = []) => {
  if (!el || typeof el !== 'object') return out
  if (Array.isArray(el)) return (el.forEach(n => nodes(n, pred, out)), out)
  if (el.props && pred(el.props)) out.push(el)
  ;(el.kids || []).forEach(n => nodes(n, pred, out))
  return out
}
const texts = el => {
  const out = []
  const walk = n => {
    if (n == null || n === false) return
    if (typeof n === 'string' || typeof n === 'number') return void out.push(String(n))
    if (Array.isArray(n)) return n.forEach(walk)
    ;(n.kids || []).forEach(walk)
  }
  walk(el)
  return out.join(' ')
}

const replaced = []
globalThis.history = { state: null, replaceState: (s, t, u) => replaced.push(u), pushState() {} }

// The page's globals for one run: fetch answers as the hub would (each write's status from `srv.put` / `srv.draftPut`)
function rig({ rev = 0, layout = null } = {}) {
  const asked = [], streams = []
  const cfg = { mode: 'own', v: 1, csrf: 'tok', me: { islandId: ID, role: 'member' } }
  const srv = { rev, layout, draft: null, put: null, draftPut: null, config: null, cfg }
  const res = (status, body, hdr = {}) => ({
    ok: status === 200, status, headers: { get: k => hdr[k.toLowerCase()] ?? null }, json: async () => body,
  })
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url), m = opts.method || 'GET', body = opts.body ? JSON.parse(opts.body) : null
    asked.push({ url: u, m, body })
    if (u.startsWith('/api/config')) {
      if (srv.config) return srv.config()
      return res(200, srv.cfg, { 'content-type': 'application/json' })
    }
    if (u === OWN_LAYOUT + '/prev') return res(200, null)
    if (u === OWN_LAYOUT && m === 'GET') return res(200, { rev: srv.rev, layout: srv.layout })
    if (u === OWN_LAYOUT + '/draft' && m === 'PUT') {
      if (srv.draftPut) return srv.draftPut(res, body)
      srv.draft = body
      return res(200, { ok: true, at: Date.now() })
    }
    if (u === OWN_LAYOUT + '/draft' && m === 'DELETE') { srv.draft = null; return res(200, { ok: true }) }
    if (u === OWN_LAYOUT + '/draft/touch') return res(200, { ok: true, at: Date.now() })
    if (u === OWN_LAYOUT && m === 'PUT') {
      if (srv.put) return srv.put(res, body)
      srv.rev++
      srv.draft = null
      return res(200, { ok: true, rev: srv.rev })
    }
    return res(404, null)
  }
  class FakeES {
    constructor(url) { this.url = url; this.on = {}; this.closed = false; streams.push(this) }
    addEventListener(n, fn) { this.on[n] = fn }
    close() { this.closed = true }
    emit(n, d) { this.on[n]({ data: JSON.stringify(d) }) }
  }
  globalThis.EventSource = FakeES
  return { asked, streams, srv, res }
}

function office({ hash = '', narrow = false } = {}) {
  globalThis.location.pathname = '/build'
  globalThis.location.hash = hash
  const o = new ClaudeOffice({})
  o.setState = (p, cb) => {
    Object.assign(o.state, typeof p === 'function' ? p(o.state, o.props) : p)
    if (cb) cb()
  }
  o.forceUpdate = () => {}
  o.narrowMq = { matches: narrow }
  o.canvas = recordingCanvas()
  o.canvas.clientWidth = scene.LW
  o.backCanvas = recordingCanvas()
  o.frontCanvas = recordingCanvas()
  o.stageEl = { clientWidth: 1600, clientHeight: 1400, addEventListener() {}, removeEventListener() {} }
  const kids = []
  o.wrapEl = { offsetLeft: 0, offsetTop: 60, offsetWidth: scene.LW, offsetHeight: scene.LH, style: {},
    appendChild: c => kids.push(c), removeChild: c => kids.splice(kids.indexOf(c), 1), kids }
  return o
}
async function booted(opts = {}) {
  const r = rig(opts)
  const o = office(opts)
  o.boot()
  await settle()
  return { o, ...r }
}
const frame = (rev = 0) => ({ id: ID, rev, state: 'online', agents: [] })
// own mode in the builder: the stream's first frame, the layout pulled, Build entered and its first draft saved
async function building(opts) {
  const b = await booted(opts)
  b.streams[0].onopen()
  b.streams[0].emit('island', frame(b.srv.rev))
  await settle()
  assert.equal(await b.o.enterBuild(), true)
  await b.o.buildSavingP
  await settle()
  return b
}
const noteOf = o => o.buildNote && o.buildNote.key
const drops = asked => asked.filter(a => a.m === 'DELETE')

// ---- the Build button on one's own island ----

function worldHost({ focus = ID, view = 'one', narrow = false, dead = false } = {}) {
  const P = ClaudeOffice.prototype
  return {
    world: { view, focus, dead, me: { islandId: ID }, mine: null },
    narrowMq: { matches: narrow },
    viewingMine: P.viewingMine,
    myIslandId: P.myIslandId,
    worldBuildButton: P.worldBuildButton,
  }
}
test('the Build button shows on my own island (wide) and leads to /build#build; never on another island', () => {
  const mine = worldHost().worldBuildButton()
  assert.ok(mine, 'shown on my island')
  assert.equal(mine.type, 'a')
  assert.equal(mine.props.href, '/build#build')
  assert.equal(mine.props['data-action'], 'build-own')
  assert.ok(texts(mine).includes(tr('build.button')))
  assert.equal(worldHost({ focus: OTHER }).worldBuildButton(), null, 'another island')
  assert.equal(worldHost({ narrow: true }).worldBuildButton(), null, 'a screen too small for the builder')
  assert.equal(worldHost({ view: 'list', focus: null }).worldBuildButton(), null, 'the list')
  assert.equal(worldHost({ dead: true }).worldBuildButton(), null, 'the world closed')
})

// ---- #build ----

test('#build opens the builder once, after the layout is in, and leaves the address as /build', async () => {
  replaced.length = 0
  const { o, streams, asked } = await booted({ hash: '#build', rev: 2 })
  let opened = 0
  const enter = o.enterBuild
  const pullsBefore = () => asked.filter(a => a.url === OWN_LAYOUT && a.m === 'GET').length
  let pulledWhenOpened = -1
  o.enterBuild = function (...a) { opened++; pulledWhenOpened = pullsBefore(); return enter.apply(this, a) }
  assert.equal(opened, 0, 'not before the layout')
  assert.deepEqual(replaced, ['/build'], 'the hash is taken off the address')
  streams[0].onopen()
  streams[0].emit('island', frame(2))
  await settle()
  streams[0].emit('island', frame(2))
  streams[0].emit('island', frame(3))
  await settle(10)
  assert.equal(opened, 1)
  assert.ok(pulledWhenOpened >= 1, 'the layout was pulled first')
  assert.equal(o.building, true)
  o.buildStop()
})

// P-13 (QA 06/12): the builder opened from the page's first pull (#build, or this tab's draft resumed after a reload)
// takes that answer, never a second GET /api/v1/me/layout of the same revision.
test('#build opens the builder on the first pull\'s answer: one GET of the layout', async () => {
  const { o, streams, asked } = await booted({ hash: '#build', rev: 2 })
  streams[0].onopen()
  streams[0].emit('island', frame(2))
  await settle(12)
  assert.equal(o.building, true)
  assert.equal(asked.filter(a => a.url === OWN_LAYOUT && a.m === 'GET').length, 1)
  o.buildStop()
})

test('this tab\'s draft resumed after a reload: one GET of the layout', async () => {
  const LayoutSync = loadWeb('layout-sync').LayoutSync
  const r = rig({ rev: 2 })
  const inner = globalThis.fetch
  let tabId = null
  globalThis.fetch = async (url, opts = {}) => {
    const a = await inner(url, opts)
    if (String(url) !== OWN_LAYOUT || (opts.method || 'GET') !== 'GET' || !tabId) return a
    const body = await a.json()
    const draft = { baseRev: 2, layout: { v: 1, items: [] }, editor: tabId, at: Date.now(), fresh: true }
    return { ...a, json: async () => ({ ...body, draft }) }
  }
  const o = office()
  // (the mount's LayoutSync options, web/office.js componentDidMount: own mode starts again with them)
  o.syncOpts = { adopt: scene.adopt, onDraft: (d, j) => o.buildResume(d, j) }
  o.boot()
  await settle()
  tabId = LayoutSync.tab(o)
  r.streams[0].onopen()
  r.streams[0].emit('island', frame(2))
  await settle(12)
  assert.equal(o.building, true, 'the draft resumed')
  assert.equal(r.asked.filter(a => a.url === OWN_LAYOUT && a.m === 'GET').length, 1)
  o.buildStop()
})

test('#build on a screen too small for the builder opens nothing', async () => {
  const { o, streams } = await booted({ hash: '#build', narrow: true })
  let opened = 0
  o.enterBuild = () => { opened++ }
  streams[0].emit('island', frame(0))
  await settle()
  assert.equal(opened, 0)
})

test('without #build own mode does not open the builder', async () => {
  const { o, streams } = await booted()
  streams[0].emit('island', frame(0))
  await settle()
  assert.ok(!o.building)
})

// ---- the errors ----

const STATUS = [
  [401, {}, 'build.signedOut', null],
  [429, { 'retry-after': '61' }, 'build.tooFast', { n: 2 }],
  [429, { 'retry-after': '60' }, 'build.tooFast', { n: 1 }],
  // (under a minute, or no Retry-After: "in a moment", never "1 min")
  [429, { 'retry-after': '5' }, 'build.tooFastSoon', null],
  [429, {}, 'build.tooFastSoon', null],
  [503, {}, 'build.hubBusy', null],
]
for (const [status, hdr, key, args] of STATUS) {
  test(`Done answered ${status} ${JSON.stringify(hdr)}: ${key}, the builder open and the draft kept`, async () => {
    const { o, srv, asked } = await building()
    const draft = o.edit.draft
    srv.put = res => res(status, { error: { code: 'x' } }, hdr)
    await o.buildDone()
    assert.equal(o.building, true, 'never closed')
    assert.equal(o.edit.draft, draft, 'the draft kept')
    assert.equal(noteOf(o), key)
    if (args) assert.deepEqual(o.buildNote.args, args)
    assert.equal(drops(asked).length, 0, 'the hub draft never dropped')
    assert.ok(srv.draft, 'the hub keeps the draft')
    o.buildStop()
  })
}

test('Done refused 422 for a banned sign word: its own line, the builder open', async () => {
  const { o, srv, asked } = await building()
  const issues = [{ code: 'text.banned', cls: 'reject', key: 'rules.text.banned' }]
  srv.put = res => res(422, { ok: false, rev: 0, issues })
  await o.buildDone()
  assert.equal(o.building, true)
  assert.equal(noteOf(o), 'build.banned')
  assert.equal(drops(asked).length, 0)
  o.buildStop()
})

test('every new line has its words in all 7 languages, and the note shows them', () => {
  const keys = ['build.signedOut', 'build.tooFast', 'build.hubBusy', 'build.banned', 'world.own.signedOut',
    'world.own.signIn', 'world.own.zone', 'build.tooFastSoon', 'source.live.hub']
  for (const l of Object.keys(I18N_STRINGS)) for (const k of keys) assert.ok(I18N_STRINGS[l][k], l + ' ' + k)
  assert.match(I18N_STRINGS.en['build.tooFast'], /\{n\}/)
  assert.match(I18N_STRINGS.en['world.own.zone'], /\{zone\}/)
  for (const [key, args] of [['build.signedOut'], ['build.tooFast', { n: 3 }], ['build.hubBusy'], ['build.banned'],
    ['build.tooFastSoon']]) {
    const el = EditUi.note({ building: true, buildNote: { key, args: args || null, at: Date.now() }, buildSay() {} })
    assert.ok(texts(el).includes(tr(key, args ? { n: '3' } : undefined)), key)
  }
})

test('an autosaved draft refused 429 is tried again after Retry-After, nothing said', async () => {
  const { o, srv } = await building()
  const draft = o.edit.draft
  srv.draftPut = res => res(429, null, { 'retry-after': '7' })
  await o.buildSaveDraft()
  assert.equal(noteOf(o), null, 'nothing said')
  assert.equal(o.buildDraftWait, 7000)
  assert.equal(o.building, true)
  assert.equal(o.edit.draft, draft)
  // no Retry-After: the backoff the draft already has
  srv.draftPut = res => res(429, null, {})
  const back = o.buildBack
  await o.buildSaveDraft()
  assert.equal(o.buildDraftWait, back)
  assert.equal(noteOf(o), null)
  o.buildStop()
})

for (const [status, body, key] of [
  [401, null, 'build.signedOut'],
  [503, null, 'build.hubBusy'],
  [422, { ok: false, issues: [{ code: 'text.banned', cls: 'reject', key: 'rules.text.banned' }] }, 'build.banned'],
]) {
  test(`an autosaved draft answered ${status}: ${key}, the builder open`, async () => {
    const { o, srv, asked } = await building()
    const draft = o.edit.draft
    srv.draftPut = res => res(status, body)
    await o.buildSaveDraft()
    assert.equal(noteOf(o), key)
    assert.equal(o.building, true)
    assert.equal(o.edit.draft, draft)
    assert.equal(drops(asked).length, 0)
    o.buildStop()
  })
}

test('Done taking the lock: a refused take stops there with its line, no save sent', async () => {
  const { o, srv, asked } = await building()
  srv.draftPut = res => res(503, null)
  const puts = () => asked.filter(a => a.url === OWN_LAYOUT && a.m === 'PUT').length
  await o.buildDone({ take: true })
  assert.equal(puts(), 0, 'Done not sent after the take failed')
  assert.equal(noteOf(o), 'build.hubBusy')
  assert.equal(o.building, true)
  o.buildStop()
})

// ---- the stream signed out ----

test('the stream lost while signed out: asked again, then a sign-in line, no endless retry', async () => {
  const { o, streams, srv, res } = await booted()
  const waits = []
  o.own.env.setTimeout = (fn, ms) => (waits.push({ fn, ms }), waits.length)
  srv.config = () => res(401, { error: { code: 'unauthorized' } })
  streams[0].onopen()
  streams[0].onerror()
  await settle()
  assert.equal(o.own.signedOut, true)
  for (const w of waits) w.fn()
  assert.equal(streams.length, 1, 'no new stream while signed out')
  // (QA H-24: the line is a row of its own under the header, never in the chips' row, and Build waits for a sign-in)
  const row = o.ownSignedOutRow()
  const link = nodes(row, p => p.href === '/build')
  assert.equal(link.length, 1, 'a link to sign in and come back to /build')
  assert.ok(texts(row).includes(tr('world.own.signedOut')))
  assert.equal(row.props.role, 'alert')
  const chip = o.worldChip()
  assert.ok(!texts(chip).includes(tr('world.own.signedOut')), 'the chips row keeps only the way back')
  assert.equal(nodes(chip, p => p.role === 'alert').length, 0)
  assert.equal(EditUi.button(o).props.disabled, true, 'Build waits while signed out')
  // (QA H-24 again: a disabled Build looks disabled, and the header's counts keep their labels at 1440 px: the
  // source pill, "LIVE · disconnected", gives way to the signed-out row, which says why)
  assert.equal(EditUi.button(o).props.style.opacity, 0.5)
  assert.equal(EditUi.button(o).props.style.cursor, 'default')
  const hdr = signedIn => o.renderHeader({ deptList: [], hdrCtl: {}, isLive: true, isSim: false, ls: signedIn ? 'ok' : 'error',
    narrow: false, paused: false, seasonInfo: null, srcColor: '#e5484d', srcLabel: 'SRC-LABEL', summary: [] })
  assert.ok(!texts(hdr(false)).includes('SRC-LABEL'), 'no source pill while signed out')
  // signed in again (another tab): the page's next look takes the new token and opens the stream again
  srv.config = null
  srv.cfg = { ...srv.cfg, csrf: 'tok2' }
  await o.ownCheck()
  assert.equal(o.own.signedOut, false)
  assert.equal(o.own.csrf, 'tok2')
  assert.equal(streams.length, 2)
  assert.equal(nodes(o.worldChip(), p => p.href === '/build').length, 0)
  assert.equal(o.ownSignedOutRow(), null)
  assert.equal(EditUi.button(o).props.disabled, false)
  assert.equal(EditUi.button(o).props.style.opacity, undefined, 'the enabled look, as before')
  assert.equal(EditUi.button(o).props.style.cursor, undefined)
  assert.ok(texts(hdr(true)).includes('SRC-LABEL'), 'the source pill is back')
})

// QA H-23 (US-08 AC5): the tab that lost the builder to another one says so until the note is closed, on the hub
test('on the hub, "another tab took over" stays until closed; the local page\'s note times out as before', () => {
  const at = Date.now() - EditUi.NOTE_MS - 1000
  const hub = { ownMode: true, building: false, buildNote: { key: 'build.taken', args: null, at } }
  const local = { building: false, buildNote: { key: 'build.taken', args: null, at } }
  assert.notEqual(EditUi.note(hub), null)
  assert.equal(EditUi.note(local), null)
  assert.equal(EditUi.note({ ownMode: true, buildNote: { key: 'build.saveFailed', args: null, at } }), null)
})

test('the stream lost while still signed in: the usual backoff, the token refreshed', async () => {
  const { o, streams, srv } = await booted()
  const waits = []
  o.own.env.setTimeout = (fn, ms) => (waits.push({ fn, ms }), waits.length)
  srv.cfg = { ...srv.cfg, csrf: 'tok3' }
  streams[0].onerror()
  await settle()
  assert.equal(o.own.signedOut, false)
  assert.equal(o.own.csrf, 'tok3')
  assert.equal(waits.length, 1)
  waits[0].fn()
  assert.equal(streams.length, 2)
})

test('a 401 while building asks the page again: signed out, the header says so; the draft stays', async () => {
  const { o, srv, res } = await building()
  srv.config = () => res(401, null)
  srv.put = r => r(401, null)
  await o.buildDone()
  await settle()
  assert.equal(o.own.signedOut, true)
  assert.equal(o.building, true)
  o.buildStop()
})

// I-3 (the final review): edits made while signed out are never lost to the sign-in tab's lock
test('back from signed out, a draft the sign-in tab took asks to take over and keep mine; yes saves it', async () => {
  const { o, srv, res, asked } = await building()
  // signed out: the next autosave is 401, the page asks and is told so
  srv.config = () => res(401, null)
  srv.draftPut = r => r(401, null)
  o.edit = { ...o.edit, draft: { ...o.edit.draft, nextId: (o.edit.draft.nextId || 0) + 1 } }
  const mine = o.edit.draft
  await o.buildSaveDraft()
  await settle()
  assert.equal(o.own.signedOut, true)
  // signed in again in another tab, which holds the lock now: the recovery's save is refused as taken
  srv.config = null
  srv.draftPut = (r, body) => (body.take ? (srv.draft = body, r(200, { ok: true, at: Date.now() }))
    : r(409, { ok: false, status: 409, editor: 'other-tab', at: Date.now() }))
  await o.ownCheck()
  await o.buildSavingP
  await settle()
  assert.equal(o.building, true, 'the builder stays open')
  assert.equal(o.edit.draft, mine, 'my edits are kept')
  assert.equal(o.buildAsk && o.buildAsk.kind, 'takeDraft')
  // yes: the draft saved with take
  o.buildAnswer(true)
  await o.buildSavingP
  await settle()
  const last = asked.filter(a => a.url === OWN_LAYOUT + '/draft' && a.m === 'PUT').at(-1)
  assert.equal(last.body.take, true)
  assert.deepEqual(srv.draft.layout, mine)
  assert.equal(o.building, true)
  o.buildStop()
})

test('back from signed out, "not now" to taking over leaves the builder to the other tab', async () => {
  const { o, srv, res } = await building()
  srv.config = () => res(401, null)
  srv.draftPut = r => r(401, null)
  await o.buildSaveDraft()
  await settle()
  srv.config = null
  srv.draftPut = r => r(409, { ok: false, status: 409, editor: 'other-tab', at: Date.now() })
  await o.ownCheck()
  await o.buildSavingP
  await settle()
  assert.equal(o.buildAsk && o.buildAsk.kind, 'takeDraft')
  o.buildAnswer(false)
  assert.equal(o.building, false)
  assert.equal(noteOf(o), 'build.taken')
})

test('a draft taken by another tab while never signed out still closes the builder (as before)', async () => {
  const { o, srv } = await building()
  srv.draftPut = r => r(409, { ok: false, status: 409, editor: 'other-tab', at: Date.now() })
  await o.buildSaveDraft()
  await settle()
  assert.equal(o.building, false)
  assert.equal(noteOf(o), 'build.taken')
})

test("T10: own mode's live source chip names the hub, never ~/.claude", async () => {
  const { o, streams } = await booted()
  streams[0].onopen()
  streams[0].emit('island', frame(0))
  await settle()
  assert.equal(o.state.live, 'ok')
  const t = texts(o.render())
  assert.ok(t.includes(tr('source.live.hub')), 'the hub label')
  assert.ok(!t.includes('~/.claude'), 'no ~/.claude')
})

// ---- the zone label ----

test('the zone label is in the page’s language, one per zone', () => {
  const s = ownSessions([
    { key: 'k1', state: 'idle', zone: 'A' }, { key: 'k2', state: 'idle', zone: 'A' },
    { key: 'k3', state: 'idle', zone: 'B' },
  ])
  assert.equal(s[0].project, tr('world.own.zone', { zone: 'A' }))
  assert.equal(s[0].project, s[1].project)
  assert.notEqual(s[0].project, s[2].project)
  assert.ok(!/^Zone /.test(s[0].project), 'not the English word on a Vietnamese page')
  assert.equal(ownSessions([{ key: 'k', zone: 'C' }], z => 'Z' + z)[0].project, 'ZC')
})

// ---- Done against a real dev hub ----

test('Done on a dev hub: the page’s rev goes up and the hub drops the draft', async () => {
  globalThis.fetch = realFetch
  const hub = await startDevHub()
  try {
    const an = await devLogin(hub.url, 'an@example.com')
    const { streams } = rig()
    globalThis.fetch = (u, opts = {}) => realFetch(hub.url + u, {
      ...opts, headers: { ...(opts.headers || {}), cookie: an.cookie, origin: hub.url },
    })
    const o = office()
    o.boot()
    await settle(20)
    for (let i = 0; i < 50 && !o.ownMode; i++) await new Promise(r => setTimeout(r, 10))
    assert.equal(o.ownMode, true)
    streams[0].onopen()
    streams[0].emit('island', { ...frame(0), id: an.islandId })
    for (let i = 0; i < 50 && o.layoutSync.seen === null; i++) await new Promise(r => setTimeout(r, 10))
    assert.equal(o.layoutSync.seen, 0)
    assert.equal(await o.enterBuild(), true)
    await o.buildSavingP
    const mine = async () => (await realFetch(hub.url + OWN_LAYOUT, { headers: { cookie: an.cookie } })).json()
    assert.ok((await mine()).draft, 'the draft is on the hub')
    await o.buildDone()
    for (let i = 0; i < 100 && o.building; i++) await new Promise(r => setTimeout(r, 10))
    assert.equal(o.building, false)
    assert.equal(o.layoutSync.seen, 1, 'the page’s rev went up')
    const after = await mine()
    assert.equal(after.rev, 1)
    assert.equal(after.draft, undefined, 'the hub dropped the draft')
    assert.equal(globalThis.location.pathname, '/build', 'the page stays on /build')
  } finally {
    globalThis.fetch = realFetch
    await hub.close()
  }
})
