// GĐ6b Task 9: the owner's page on the hub (/build, web/own-boot.js): the local page's scene and builder, its layout
// read and written through /api/v1/me/layout and its people from the hub's stream (island frames), never the local
// server's /events, /api/settings or /api/layout.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadPage, recordingCanvas } from './scene-oplog.mjs'

loadPage()
const { ClaudeOffice } = loadWeb('office')
const { SceneLayout } = loadWeb('scene-layout')
const { EditRail } = loadWeb('edit-rail')
const { WorldLogic } = loadWeb('world-logic')
const scene = loadWeb('office-scene')
const { ownSessions, OWN_LAYOUT } = loadWeb('own-boot')

const ID = 'abcdefghijklmnop'
const K = n => n.toString(16).padStart(16, '0')
const settle = async (n = 4) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 0)) }

// The page's globals for one run: fetch and EventSource record every request; timers are kept, not run.
function rig({ layout = null, rev = 0 } = {}) {
  const asked = [], streams = [], timers = []
  const srv = { rev, layout }
  const res = (status, body) => ({ ok: status === 200, status, headers: { get: () => null }, json: async () => body })
  globalThis.fetch = async (url, opts = {}) => {
    asked.push({ url: String(url), m: opts.method || 'GET', headers: opts.headers || {} })
    if (String(url).startsWith('/api/config')) return { ...res(200, cfg), headers: { get: () => 'application/json' } }
    if (String(url).startsWith(OWN_LAYOUT)) return res(200, { rev: srv.rev, layout: srv.layout })
    return res(404, null)
  }
  class FakeES {
    constructor(url) { this.url = url; this.on = {}; this.closed = false; streams.push(this); asked.push({ url, m: 'SSE' }) }
    addEventListener(n, fn) { this.on[n] = fn }
    close() { this.closed = true }
    emit(n, d) { this.on[n]({ data: JSON.stringify(d) }) }
  }
  FakeES.CLOSED = 2
  globalThis.EventSource = FakeES
  const cfg = { mode: 'own', v: 1, csrf: 'tok', me: { islandId: ID, role: 'member' } }
  return { asked, streams, timers, srv, cfg }
}

function office() {
  globalThis.location.pathname = '/build'
  const o = new ClaudeOffice({})
  o.setState = (p, cb) => {
    Object.assign(o.state, typeof p === 'function' ? p(o.state, o.props) : p)
    if (cb) cb()
  }
  o.forceUpdate = () => {}
  o.canvas = recordingCanvas()
  o.canvas.clientWidth = scene.LW
  o.backCanvas = recordingCanvas()
  o.frontCanvas = recordingCanvas()
  return o
}
// boot as the page does at mount: /api/config?page=build, then own mode
async function booted(opts) {
  const r = rig(opts)
  const o = office()
  o.boot()
  await settle()
  return { o, ...r }
}
const frame = (agents, rev = 0) => ({ id: ID, rev, state: 'online', agents })

test('ownSessions maps every state and toolKind and never throws on an unknown one', () => {
  const kinds = { shell: 'Bash', edit: 'Edit', read: 'Read', search: 'Grep', web: 'WebFetch', subagent: 'Task',
    mcp: 'mcp__hub', other: null }
  let i = 0
  for (const [kind, tool] of Object.entries(kinds)) {
    const [s] = ownSessions([{ key: K(++i), parent: null, state: 'working', toolKind: kind, zone: 'A' }], z => 'Z ' + z)
    assert.deepEqual(s, { id: K(i), parentId: null, status: 'working', tool, project: 'Z A', name: '', cwd: '',
      model: '', tokens: 0 })
  }
  for (const st of ['working', 'thinking', 'talking', 'permission', 'waiting', 'idle', 'done', 'error'])
    assert.equal(ownSessions([{ key: K(1), state: st, toolKind: null, zone: null }])[0].status, st)
  const odd = ownSessions([{ key: K(1), parent: K(2), state: 'flying', toolKind: 'teleport', zone: null }])
  assert.equal(odd[0].status, 'idle')
  assert.equal(odd[0].tool, null)
  assert.equal(odd[0].project, '')
  assert.equal(odd[0].parentId, K(2))
  assert.deepEqual(ownSessions(null), [])
  assert.deepEqual(ownSessions([null, 5, { key: 7 }, 'x']), [])
})

test('agents in one zone share a project label so they sit together', () => {
  const s = ownSessions([
    { key: K(1), state: 'working', toolKind: 'edit', zone: 'B' },
    { key: K(2), state: 'idle', toolKind: null, zone: 'B' },
    { key: K(3), state: 'idle', toolKind: null, zone: 'C' },
  ])
  assert.equal(s[0].project, s[1].project)
  assert.notEqual(s[0].project, s[2].project)
})

test('in own mode the zone-project tool is not offered and canBuild is true', async () => {
  const { o } = await booted()
  assert.equal(o.ownMode, true)
  assert.equal(o.localBoot, true)
  assert.equal(o.canBuild(), true)
  assert.equal(o.layoutSync.url, OWN_LAYOUT)
  assert.equal(o.layoutSync.touch, true)
  assert.deepEqual(o.layoutSync.headers(), { 'X-CSRF-Token': 'tok' })
  assert.ok(!EditRail.tools(o).includes('zone'))
  const done = []
  o.buildDo = a => done.push(a)
  EditRail.pick(o, 'zone')
  EditRail.key(o, String(EditRail.tools({}).indexOf('zone') + 1))
  assert.deepEqual(done, [], 'neither the button nor its keys pick it')
  EditRail.pick(o, 'wall')
  assert.equal(done.length, 1)
  // the local page offers it still
  assert.ok(EditRail.tools({}).includes('zone'))
  // the usage board, the local page's hub panel and its log are left out
  assert.equal(o.noUsage, true)
  assert.equal(o.worldJoinSection(), null)
})

test('an island frame with a new rev makes the page pull the layout once', async () => {
  const { o, asked, streams } = await booted({ rev: 3 })
  const gets = () => asked.filter(a => a.url === OWN_LAYOUT).length
  assert.equal(streams.length, 1)
  assert.equal(streams[0].url, '/api/v1/stream?watch=' + ID)
  streams[0].emit('island', frame([], 3))
  await settle()
  streams[0].emit('island', frame([], 3))
  await settle()
  assert.equal(gets(), 1)
  assert.deepEqual(asked.find(a => a.url === OWN_LAYOUT).headers, { 'X-CSRF-Token': 'tok' })
  streams[0].emit('island', frame([], 4))
  await settle()
  assert.equal(gets(), 2)
  // another island's frame is not this page's
  streams[0].emit('island', { ...frame([], 9), id: 'zzzzzzzzzzzzzzzz' })
  await settle()
  assert.equal(gets(), 2)
})

test('a stream error keeps the scene and reconnects with the page’s usual backoff', async () => {
  const { o, streams } = await booted()
  const waits = []
  o.own.env.setTimeout = (fn, ms) => (waits.push({ fn, ms }), waits.length)
  o.own.env.rand = () => 0.5
  streams[0].onopen()
  streams[0].emit('island', frame([{ key: K(1), parent: null, state: 'working', toolKind: 'edit', zone: 'A' }]))
  assert.equal(o.agents.length, 1)
  streams[0].onerror()
  assert.equal(streams[0].closed, true, 'the browser’s own retry is cut short')
  assert.equal(o.agents.length, 1, 'the scene stays')
  assert.equal(o.state.live, 'error')
  assert.deepEqual(waits.map(w => w.ms), [WorldLogic.reconnectDelay(0, 0.5)])
  waits[0].fn()
  assert.equal(streams.length, 2)
  assert.equal(streams[1].url, '/api/v1/stream?watch=' + ID)
  streams[1].onerror()
  waits[1].fn()
  streams[2].onerror()
  assert.deepEqual(waits.map(w => w.ms), [0, 1, 2].map(n => WorldLogic.reconnectDelay(n, 0.5)))
  waits[2].fn()
  streams[3].onopen()
  assert.equal(o.state.live, 'ok')
  streams[3].onerror()
  assert.equal(waits[3].ms, WorldLogic.reconnectDelay(0, 0.5), 'an open starts the steps over')
  // a frame from a stream already replaced changes nothing
  streams[0].emit('island', frame([]))
  assert.equal(o.agents.filter(a => !a.leaving).length, 1)
})

test('own mode makes no request to /api/settings, /events, /snapshot or /api/layout', async () => {
  const { o, asked, streams } = await booted({ rev: 1 })
  streams[0].onopen()
  streams[0].emit('island', frame([{ key: K(1), parent: null, state: 'thinking', toolKind: null, zone: 'A' }], 1))
  await settle()
  o.setWeather({ weatherMode: 'random' })
  o.setEventChoice('off')
  await o.pushSettings(true)
  // the data source switched to the simulation and back: the hub's stream again, never /events
  o.setState({ dataSource: 'sim' })
  o.startSource()
  o.setState({ dataSource: 'live' })
  o.startSource()
  await LayoutSync().pullPrev(o).catch(() => {})
  await settle()
  const urls = asked.map(a => a.url)
  for (const bad of ['/api/settings', '/events', '/snapshot', '/api/layout', '/api/publisher', '/api/log'])
    assert.ok(!urls.some(u => u === bad || u.startsWith(bad + '?') || u.startsWith(bad + '/') || u.endsWith(bad)),
      bad + ' in ' + urls.join(' '))
  assert.equal(urls[0], '/api/config?page=build')
  assert.deepEqual([...new Set(urls)].sort(), ['/api/config?page=build', '/api/v1/me/layout', '/api/v1/me/layout/prev',
    '/api/v1/stream?watch=' + ID].sort())
})

test('agents from the stream are seated in the scene (syncLive ran), not only stored', async () => {
  // the owner's layout as the hub keeps it: its zones carry no project
  const bare = loadWeb('layout-default').LayoutDefault.make()
  bare.zones = [{ cell: [10, 10] }]
  const { o, streams } = await booted({ rev: 2, layout: bare })
  streams[0].onopen()
  const a = [
    { key: K(1), parent: null, state: 'working', toolKind: 'edit', zone: 'A' },
    { key: K(2), parent: null, state: 'idle', toolKind: null, zone: 'A' },
    { key: K(3), parent: K(1), state: 'working', toolKind: 'shell', zone: 'A' },
  ]
  streams[0].emit('island', frame(a, 2))
  await settle()
  const live = o.agents.filter(x => !x.leaving && !x.gone)
  assert.deepEqual(live.map(x => x.sid).sort(), [K(1), K(2), K(3)])
  assert.ok(live.every(x => Number.isInteger(x.desk)), 'each has a place')
  const top = live.filter(x => !x.parent)
  assert.equal(top[0].dept, top[1].dept, 'one zone, one department')
  assert.equal(live.find(x => x.sid === K(1)).tool[0], 'Edit')
  assert.equal(o.heldSnap || null, null)
  assert.equal(SceneLayout.own(), true, 'the owner\'s layout is shown, its project-less zone left out first')
})

test('after a frame arrives the layout URL is still /api/v1/me/layout', async () => {
  const { o, streams, srv, asked } = await booted({ rev: 5 })
  streams[0].emit('island', frame([], 5))
  await settle()
  assert.equal(o.layoutSync.url, OWN_LAYOUT)
  srv.rev = 6
  streams[0].emit('island', frame([], 6))
  await settle()
  assert.equal(o.layoutSync.url, OWN_LAYOUT)
  assert.equal(o.layoutSync.seen, 6)
  assert.deepEqual(asked.filter(a => a.url.includes('layout')).map(a => a.url), [OWN_LAYOUT, OWN_LAYOUT])
})

function LayoutSync() {
  return loadWeb('layout-sync').LayoutSync
}

// B (the final review): on the hub's /build a slow or failed /api/config never falls back to the local page
test('on /build a slow /api/config is waited for, and a failed one asked again, never the local page', async () => {
  const r = rig()
  const real = globalThis.setTimeout, timers = []
  globalThis.setTimeout = (fn, ms) => (timers.push({ fn, ms }), timers.length)
  let answer = null, fails = 1
  globalThis.fetch = async (url) => {
    r.asked.push({ url: String(url), m: 'GET' })
    if (fails > 0) { fails--; throw new Error('network') }
    await new Promise(ok => { answer = ok })
    return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => r.cfg }
  }
  try {
    const o = office()
    o.pollPreview = () => assert.fail('the local page started')
    o.boot()
    for (let i = 0; i < 4; i++) await new Promise(ok => real(ok, 0))
    assert.ok(!timers.some(t => t.ms === 3000), 'no 3 s fall-back')
    const again = timers.find(t => t.ms === 1000)
    assert.ok(again, 'the failed ask is asked again')
    again.fn()
    for (let i = 0; i < 4; i++) await new Promise(ok => real(ok, 0))
    assert.equal(r.asked.filter(a => a.url.startsWith('/api/config?page=build')).length, 2)
    assert.equal(o.ownMode, undefined, 'still waiting')
    answer()
    for (let i = 0; i < 6; i++) await new Promise(ok => real(ok, 0))
    assert.equal(o.ownMode, true)
  } finally { globalThis.setTimeout = real }
})

// H-02 (QA 06/12): the hub's 'waiting' is "waiting for the human" (a question or input, hub/packet.js viewerState),
// never the local page's "waiting on another session": it is drawn and counted as waiting, never as typing.
test('an agent waiting for the human stays waiting on the hub, with no target, and counts as talking / waiting', async () => {
  const { o, streams } = await booted()
  streams[0].onopen()
  streams[0].emit('island', frame([
    { key: K(1), parent: null, state: 'working', toolKind: 'edit', zone: 'A' },
    { key: K(2), parent: null, state: 'idle', toolKind: null, zone: 'A' },
    { key: K(3), parent: null, state: 'waiting', toolKind: null, zone: 'A' },
    { key: K(4), parent: null, state: 'permission', toolKind: null, zone: 'A' },
  ]))
  const by = sid => o.agents.find(a => a.sid === sid)
  assert.equal(by(K(1)).status, 'working')
  assert.equal(by(K(3)).status, 'waiting', 'not rewritten to working')
  assert.equal(by(K(3)).waitHuman, true)
  assert.equal(by(K(3)).target, null)
  assert.equal(by(K(4)).status, 'permission')
  assert.ok(!by(K(1)).waitHuman)
  assert.equal(o.bubbleText(by(K(3))), o.bubbleText(by(K(3))).trim())
  assert.ok(!o.bubbleText(by(K(3))).includes('?'), 'no "waiting for ?"')
  // QA Q-05: the hub sends no tool text, so approval says "needs approval", never "needs approval:" and nothing
  const { tr } = loadWeb('i18n')
  assert.equal(o.bubbleText(by(K(4))), tr('bubble.needsApprovalBare'))
  assert.equal(o.bubbleText({ status: 'permission', msg: 'Bash: rm -rf build' }),
    tr('bubble.needsApproval', { msg: 'Bash: rm -rf build' }), 'a message still follows the colon')
  assert.equal(o.bubbleText({ status: 'error', msg: '  ' }), tr('bubble.errorBare'))
  // the next frame: the same agent at work again loses the mark
  streams[0].emit('island', frame([{ key: K(3), parent: null, state: 'working', toolKind: 'read', zone: 'A' }]))
  assert.equal(by(K(3)).status, 'working')
  assert.equal(by(K(3)).waitHuman, false)
})

test('the local page keeps its meaning of waiting: on another session, else at work (unchanged)', () => {
  const o = office()
  o.agents = []
  o.goneSids = new Map()
  o.depts = new Map()
  o.firstSnap = true
  o.syncLive({ sessions: [{ id: 's1', status: 'waiting', project: 'p', name: 'a', cwd: '/p' }] })
  assert.equal(o.agents[0].status, 'working')
  assert.ok(!o.agents[0].waitHuman)
})

// QA Q-05 (review I-2): the bare "needs approval" is the hub's (own mode) alone; the local page's bubbles say what
// they always said, a colon and the detail, an empty one too (web/office-agents.js: a.msg = s.detail || '')
test('the local page\'s approval and error bubbles are as before, an empty message too', () => {
  const o = office()
  const { tr } = loadWeb('i18n')
  for (const msg of ['', '  ', 'Bash: ls']) {
    assert.equal(o.bubbleText({ status: 'permission', msg }), tr('bubble.needsApproval', { msg }), JSON.stringify(msg))
    assert.equal(o.bubbleText({ status: 'error', msg }), tr('bubble.error', { msg }), JSON.stringify(msg))
  }
  o.ownMode = true
  assert.equal(o.bubbleText({ status: 'permission', msg: '' }), tr('bubble.needsApprovalBare'))
  assert.equal(o.bubbleText({ status: 'error', msg: ' ' }), tr('bubble.errorBare'))
  assert.equal(o.bubbleText({ status: 'permission', msg: 'Bash: ls' }), tr('bubble.needsApproval', { msg: 'Bash: ls' }))
})

test('ownSessions marks only the hub\'s waiting as waiting for the human', () => {
  const [w, p, x] = ownSessions([
    { key: K(1), state: 'waiting' },
    { key: K(2), state: 'permission' },
    { key: K(3), state: 'working' },
  ])
  assert.equal(w.waitHuman, true)
  assert.ok(!p.waitHuman)
  assert.ok(!('waitHuman' in x))
})
