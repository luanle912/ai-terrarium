// The page's side of the stream protocol v1 (Task 16): the pure state steps in web/world-logic.js (hello, world,
// world.patch, island), the list filter and its name key (the hub's nameKey rules), and what the page makes of the
// hub's answers to the stream and to POST /api/v1/watch.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

import { loadWorldLogic } from './load-world-logic.mjs'

const require = createRequire(import.meta.url)
const { nameKey } = require('../hub/names.js')
const { ISLAND_COLORS } = require('../hub/members.js')
const W = loadWorldLogic()

const A = 'aaaaaaaaaaaaaaaa', B = 'bbbbbbbbbbbbbbbb', C = 'cccccccccccccccc', D = 'dddddddddddddddd'
const start = () => W.streamState()
const world = (...rows) => W.applyWorld(start(), { islands: rows })
const ids = rows => rows.map(r => r.id)

test('streamState starts empty, on the list, without a sid', () => {
  const s = start()
  assert.ok(s.rows instanceof Map)
  assert.equal(s.rows.size, 0)
  assert.equal(s.watching, null)
  assert.equal(s.sid, null)
})

test('hello keeps the sid; a bad one is dropped', () => {
  const s = W.applyHello(start(), { sid: 's-1', now: 5, retryMs: 3000, you: { islandId: A, role: 'member', waitlist: null } })
  assert.equal(s.sid, 's-1')
  assert.equal(W.applyHello(s, { sid: 7 }).sid, null)
  assert.equal(W.applyHello(s, null).sid, null)
  assert.equal(W.applyHello(s, { sid: 'x'.repeat(65) }).sid, null)
})

test('world replaces every row; bad rows are skipped', () => {
  const s0 = world([A, 'Alpha', 1, 2], [B, 'Beta', 0, 0])
  assert.deepEqual([...s0.rows.keys()], [A, B])
  assert.deepEqual(s0.rows.get(A), { id: A, name: 'Alpha', online: true, busy: 2, color: null })
  assert.deepEqual(s0.rows.get(B), { id: B, name: 'Beta', online: false, busy: 0, color: null })
  const s1 = W.applyWorld(s0, { islands: [[C, 'Gamma', 1, 0], ['NOT-AN-ID', 'x', 1, 0], [D, 5, 1, 0], 'junk', null] })
  assert.deepEqual([...s1.rows.keys()], [C])
  assert.equal(s0.rows.size, 2, 'the old state is not changed')
  assert.equal(W.applyWorld(s1, {}).rows.size, 0)
  // a negative or fractional busy count reads as 0
  assert.equal(world([A, 'Alpha', 1, -3]).rows.get(A).busy, 0)
  assert.equal(world([A, 'Alpha', 1, 1.5]).rows.get(A).busy, 0)
})

// QA H-22: the hub's row carries the owner's island colour as a 5th value (hub/live.js, palette only); the page keeps
// only a #rrggbb value, so nothing else ever reaches a style.
test('a row\'s 5th value is the island colour, #rrggbb only', () => {
  assert.equal(world([A, 'Alpha', 1, 0, '#7b6cd9']).rows.get(A).color, '#7b6cd9')
  for (const bad of ['red', '#12345', '#1234567', 'url(x)', '#7b6cd9;x', 5, null, {}])
    assert.equal(world([A, 'Alpha', 1, 0, bad]).rows.get(A).color, null, String(bad))
  assert.equal(W.applyPatch(world([A, 'Alpha', 1, 0, '#7b6cd9']), { up: [[A, 'Alpha', 1, 0, '#e9c46a']] }).rows.get(A)
    .color, '#e9c46a')
})

test('world.patch adds, changes and removes rows', () => {
  const s0 = world([A, 'Alpha', 1, 2], [B, 'Beta', 0, 0])
  const s1 = W.applyPatch(s0, { up: [[A, 'Alpha', 0, 0], [C, 'Gamma', 1, 4]], rm: [B] })
  assert.deepEqual([...s1.rows.keys()].sort(), [A, C])
  assert.deepEqual(s1.rows.get(A), { id: A, name: 'Alpha', online: false, busy: 0, color: null })
  assert.deepEqual(s1.rows.get(C), { id: C, name: 'Gamma', online: true, busy: 4, color: null })
  assert.equal(s0.rows.size, 2, 'the old state is not changed')
  assert.equal(s0.rows.get(A).online, true)
})

test('world.patch for an id never seen adds it; removing an unknown id or bad input changes nothing', () => {
  const s0 = world([A, 'Alpha', 1, 0])
  const s1 = W.applyPatch(s0, { up: [[D, 'Delta', 1, 1]] })
  assert.deepEqual(s1.rows.get(D), { id: D, name: 'Delta', online: true, busy: 1, color: null })
  const s2 = W.applyPatch(s1, { rm: [B, 42, null] })
  assert.deepEqual([...s2.rows.keys()], [A, D])
  assert.deepEqual([...W.applyPatch(s2, null).rows.keys()], [A, D])
  assert.deepEqual([...W.applyPatch(s2, { up: 'x', rm: {} }).rows.keys()], [A, D])
})

test('filterRows: case and accent blind search, online filter, my island first, then online, then by name', () => {
  const s = world(
    [A, 'Đảo Mây', 0, 0],
    [B, 'zebra', 1, 1],
    [C, 'Alpha', 0, 0],
    [D, 'beta', 1, 0],
  )
  assert.deepEqual(ids(W.filterRows(s.rows, {})), [D, B, C, A])
  assert.deepEqual(ids(W.filterRows(s.rows, { mine: A })), [A, D, B, C])
  assert.deepEqual(ids(W.filterRows(s.rows, { mine: C, onlineOnly: true })), [D, B])
  assert.deepEqual(ids(W.filterRows(s.rows, { q: 'dao may' })), [A])
  assert.deepEqual(ids(W.filterRows(s.rows, { q: '  ĐẢO  ' })), [A])
  assert.deepEqual(ids(W.filterRows(s.rows, { q: 'A' })), [D, B, C, A])
  assert.deepEqual(ids(W.filterRows(s.rows, { q: 'zz' })), [])
  // an array of rows works as well as the Map
  assert.deepEqual(ids(W.filterRows([...s.rows.values()], { q: 'bet' })), [D])
})

test('rowKey follows the hub\'s nameKey on the same cases', () => {
  const cases = [
    'Đảo Mây', 'đảo mây', 'ĐẢO MÂY', '  Đảo   Mây  ', 'Mây\tTrắng', 'Café', 'CAFÉ', 'café', 'Ｆｕｌｌｗｉｄｔｈ',
    'ﬁsh', 'Straße', 'İstanbul', 'Ångström', 'Tiếng Việt', 'Nguyễn Văn A', 'ภาษาไทย', 'สวัสดี ครับ', '日本語の島',
    'カタカナ', 'ｶﾀｶﾅ', '한국어 섬', '中文岛', 'Español Ñandú', 'x_y-z.w', '', '①②③', 'ǅemal', 'Ⅻ', 'a b',
  ]
  assert.ok(cases.length >= 20)
  for (const c of cases) assert.equal(W.rowKey(c), nameKey(c), JSON.stringify(c))
  assert.equal(W.rowKey(null), nameKey(null))
  assert.equal(W.rowKey(undefined), nameKey(undefined))
})

test('an island frame for an island not being watched is ignored', () => {
  const s = { ...start(), watching: A }
  const frame = { id: B, rev: 1, state: 'online', agents: [] }
  const r = W.islandStep(s, frame)
  assert.equal(r.act, 'ignore')
  assert.equal(r.state, s)
  assert.equal(W.islandStep(start(), { id: A, rev: 1, state: 'online', agents: [] }).act, 'ignore', 'on the list')
  assert.equal(W.islandStep(s, null).act, 'ignore')
  assert.equal(W.islandStep(s, { id: 5 }).act, 'ignore')
})

test('the watched island\'s frame syncs; unavailable goes back to the list', () => {
  const s = { ...start(), watching: A }
  for (const st of ['online', 'offline', 'private', 'waking']) {
    const r = W.islandStep(s, { id: A, rev: 2, state: st, agents: [] })
    assert.equal(r.act, 'sync', st)
    assert.equal(r.state.watching, A)
  }
  const r = W.islandStep(s, { id: A, rev: 3, state: 'unavailable', agents: [] })
  assert.equal(r.act, 'leave')
  assert.equal(r.state.watching, null)
})

test('streamUrl: absolute, with ?watch= only when watching', () => {
  assert.equal(W.streamUrl(null), '/api/v1/stream')
  assert.equal(W.streamUrl(A), '/api/v1/stream?watch=' + A)
  assert.equal(W.streamUrl('../x'), '/api/v1/stream', 'only an island id is sent')
})

test('streamAnswer: 429 stream_cap waits Retry-After (30 s) as busy, says too many tabs', () => {
  assert.deepEqual(W.streamAnswer(429, 'stream_cap', 30), { kind: 'busy', retryS: 30, tooMany: true })
  assert.deepEqual(W.streamAnswer(429, 'stream_cap', 0), { kind: 'busy', retryS: 30, tooMany: true })
  assert.deepEqual(W.streamAnswer(429, 'other', 5), { kind: 'busy', retryS: 5, tooMany: false })
  assert.deepEqual(W.streamAnswer(401, 'unauthenticated', 0), { kind: 'signedout' })
  assert.equal(W.streamAnswer(200, null, 0), null)
  assert.equal(W.streamAnswer(502, null, 0), null)
})

test('a 429 stream_cap is not retried in a burst: the next connect is Retry-After away', () => {
  let l = W.linkStart()
  l = W.linkStep(l, { type: 'closed' }, 0, 0.5).link
  const r = W.linkStep(l, { type: 'probe', ...W.streamAnswer(429, 'stream_cap', 30) }, 100, 0.5)
  assert.equal(r.link.phase, 'busy')
  assert.equal(r.act.connectIn, 30000)
})

test('watchAnswer: 204 ok, 404 back to the list, 429 retry, anything else reopens the stream', () => {
  assert.equal(W.watchAnswer(204), 'ok')
  assert.equal(W.watchAnswer(404), 'list')
  assert.equal(W.watchAnswer(429), 'retry')
  for (const s of [0, 400, 403, 500, 502]) assert.equal(W.watchAnswer(s), 'reopen', String(s))
  // a sid the hub forgot (its stream was cut) is not a missing island: reopen on the same island
  assert.equal(W.watchAnswer(404, 'no_stream'), 'reopen')
  assert.equal(W.watchAnswer(404, 'not_found'), 'list')
})

test('the island colours are the hub\'s', () => {
  assert.deepEqual(W.ISLAND_COLORS, ISLAND_COLORS)
})

test('the page only calls the hub\'s v1 routes, by absolute path', () => {
  const files = ['world-state', 'world-link-ui', 'world-local', 'world-logic', 'world-link']
  for (const f of files) {
    const src = readFileSync(new URL(`../web/${f}.js`, import.meta.url), 'utf8')
    assert.doesNotMatch(src, /'\/api\/(me|world|owner)\b/, f)
    assert.doesNotMatch(src, /['`]api\//, f + ': a relative api URL breaks at /i/<id>')
  }
})

test('leaving an unavailable island asks the hub for the list (watch null), so a fresh world comes', () => {
  const s = { ...start(), sid: 's-1', watching: A }
  const r = W.islandStep(s, { id: A, rev: 3, state: 'unavailable', agents: [] })
  assert.equal(r.act, 'leave')
  assert.deepEqual(W.watchBody(r.state), { sid: 's-1', island: null })
  assert.deepEqual(W.watchBody(s), { sid: 's-1', island: A })
  assert.equal(W.watchBody(start()), null, 'no sid yet: hello sends it')
  // the page posts on every leave, not only when the hub refused the watch
  const src = readFileSync(new URL('../web/world-state.js', import.meta.url), 'utf8')
  const leave = /\n  leaveIsland\(w\) \{\n([\s\S]*?)\n  \},/.exec(src)
  assert.ok(leave, 'leaveIsland(w) is there')
  assert.match(leave[1], /^    this\.postWatch\(w\);/m)
  assert.doesNotMatch(leave[1], /if \([^)]*\) this\.postWatch/)
})

test('the watched island counts as present without a list row; my island needs no row', () => {
  const s = { ...world([B, 'Beta', 1, 0]), watching: A }
  assert.equal(W.islandPresent(s, A), true, 'watched, not listed (hidden to others, or ?watch= stream)')
  assert.equal(W.islandPresent(s, B), true)
  assert.equal(W.islandPresent(s, C), false)
  assert.equal(W.islandPresent({ ...s, watching: null }, null), false)
  assert.deepEqual(W.landingView({ view: 'one', focus: A }, id => W.islandPresent(s, id)), { view: 'one', focus: A })
  assert.equal(W.myIslandOf({ islandId: A }, null), A)
  assert.equal(W.myIslandOf({ islandId: A }, { island: { id: C } }), C, '/api/v1/me wins')
  assert.equal(W.myIslandOf({ islandId: A }, { island: null }), A)
  assert.equal(W.myIslandOf({ islandId: 'nope' }, null), null)
  assert.equal(W.myIslandOf({}, undefined), null)
})
