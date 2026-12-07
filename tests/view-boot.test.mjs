// GĐ6c Task 5: view-only page boot (web/view-boot.js & web/world-local.js).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { recordingCanvas } from './scene-oplog.mjs'

const store = new Map([['ai-terrarium.weather', JSON.stringify({ mode: 'off', city: '' })]])
globalThis.window = globalThis
Object.assign(globalThis, {
  devicePixelRatio: 2,
  location: { pathname: '/', search: '', protocol: 'http:', host: '127.0.0.1:45123', origin: 'http://127.0.0.1:45123' },
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  React: {
    createElement: (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) }),
    Component: class { constructor(props) { this.props = props } },
  },
  ReactDOM: { createRoot: () => ({ render() {} }) },
  document: {
    documentElement: { style: {} },
    visibilityState: 'visible',
    addEventListener() {},
    removeEventListener() {},
    getElementById: () => ({}),
    createElement: () => recordingCanvas(),
  },
})
loadI18n('en')
loadWeb('main')
const { ClaudeOffice } = loadWeb('office')
const { SceneLayout } = loadWeb('scene-layout')
const { LayoutSync } = loadWeb('layout-sync')
const { EditUi } = loadWeb('edit-ui')
const { WorldLogic } = loadWeb('world-logic')
const scene = loadWeb('office-scene')
const { startView, VIEW_EVENTS, VIEW_LAYOUT } = loadWeb('view-boot')

const K = (n) => n.toString(16).padStart(16, '0')
const settle = async (n = 4) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)) }

function rig({ layout = null, rev = 0, islandName = null } = {}) {
  const asked = [], streams = []
  const srv = { rev, layout }
  const cfg = islandName ? { mode: 'view', islandName } : { mode: 'view' }
  const res = (status, body) => ({ ok: status === 200, status, headers: { get: () => null }, json: async () => body })
  globalThis.fetch = async (url, opts = {}) => {
    asked.push({ url: String(url), m: opts.method || 'GET', headers: opts.headers || {} })
    if (String(url).startsWith('/api/config')) return { ...res(200, cfg), headers: { get: () => 'application/json' } }
    if (String(url).startsWith(VIEW_LAYOUT)) return res(200, { rev: srv.rev, layout: srv.layout })
    return res(404, null)
  }
  class FakeES {
    constructor(url) { this.url = url; this.on = {}; this.closed = false; streams.push(this); asked.push({ url, m: 'SSE' }) }
    addEventListener(n, fn) { this.on[n] = fn }
    close() { this.closed = true }
    emit(n, d) { this.on[n]?.({ data: typeof d === 'string' ? d : JSON.stringify(d) }) }
  }
  FakeES.CLOSED = 2
  globalThis.EventSource = FakeES
  return { asked, streams, srv, cfg }
}

function office({ search = '' } = {}) {
  globalThis.location.pathname = '/'
  globalThis.location.search = search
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

async function booted(opts = {}) {
  const r = rig(opts)
  const o = office(opts)
  o.boot()
  await settle()
  return { o, ...r }
}

// Walk a React element tree returned by render()
function walkTree(node, visit) {
  if (node == null || typeof node === 'boolean') return
  if (Array.isArray(node)) { for (const x of node) walkTree(x, visit); return }
  visit(node)
  if (typeof node === 'object') {
    if (Array.isArray(node.kids)) walkTree(node.kids, visit)
    if (node.props && 'children' in node.props) walkTree(node.props.children, visit)
  }
}

test('an island name containing <script> reaches the page as text only', async () => {
  const hostile = '<script>window.__pwned=1</script><img src=x onerror=alert(1)>'
  const { o, streams } = await booted({ islandName: hostile })
  streams[0].onopen()
  streams[0].emit('island', { id: 'abcdefghijklmnop', rev: 1, state: 'online', name: hostile, agents: [] })
  await settle()

  const tree = o.render()
  const texts = []
  let foundScriptTag = false
  let foundDangerousHtml = false
  walkTree(tree, (n) => {
    if (typeof n === 'string') texts.push(n)
    else if (typeof n === 'object') {
      if (typeof n.type === 'string' && n.type.toLowerCase() === 'script') foundScriptTag = true
      if (n.props && n.props.dangerouslySetInnerHTML) foundDangerousHtml = true
    }
  })
  assert.equal(foundScriptTag, false, 'no <script> element in React tree')
  assert.equal(foundDangerousHtml, false, 'no dangerouslySetInnerHTML in React tree')
  assert.ok(texts.includes(hostile), 'island name appears as a plain text node')
  assert.equal(globalThis.__pwned, undefined)
})

test('view mode offers no Build button and makes no write request', async () => {
  const { o, asked, streams } = await booted({ rev: 2 })
  assert.equal(o.viewMode, true)
  assert.equal(o.localBoot, true)
  assert.equal(o.noUsage, true)
  assert.equal(o.layoutSync.url, VIEW_LAYOUT)
  assert.equal(o.layoutSync.readOnly, true)
  assert.equal(o.layoutSync.island, true)
  assert.equal(o.canBuild(), false)
  assert.equal(EditUi.button(o), null, 'no Build button')
  assert.equal(o.worldJoinSection(), null, 'no world join UI')

  streams[0].onopen()
  streams[0].emit('island', {
    id: 'abcdefghijklmnop', rev: 2, state: 'online',
    agents: [{ key: K(1), parent: null, state: 'working', toolKind: 'edit', zone: 'A' }],
  })
  await settle()

  // Attempting layout writes or settings writes sends ZERO requests
  assert.deepEqual(await LayoutSync.save(o, null, 2), { ok: false, status: 405 })
  assert.deepEqual(await LayoutSync.saveDraft(o, {}, 2), { ok: false, status: 405 })
  assert.deepEqual(await LayoutSync.dropDraft(o), { ok: false, status: 405 })
  assert.deepEqual(await LayoutSync.touchDraft(o), { ok: false, status: 405 })
  assert.equal(await o.enterBuild(), false)
  o.setWeather({ weatherMode: 'random' })
  o.setEventChoice('off')
  await o.pushSettings(true)

  // Switching dataSource sim -> live reopens /view/events, never /events or /snapshot
  o.setState({ dataSource: 'sim' })
  o.startSource()
  o.setState({ dataSource: 'live' })
  o.startSource()
  await settle()

  const methods = asked.map((a) => a.m)
  assert.ok(methods.every((m) => m === 'GET' || m === 'SSE'), 'only GET/SSE: ' + methods.join(','))
  const urls = asked.map((a) => a.url)
  for (const bad of ['/events', '/snapshot', '/api/layout', '/api/settings', '/api/publisher', '/api/join', '/api/leave', '/api/log']) {
    assert.ok(!urls.some((u) => {
      const p = u.startsWith('http') ? new URL(u).pathname : u.split('?')[0]
      return p === bad || p.startsWith(bad + '/')
    }), `${bad} in ${urls.join(', ')}`)
  }
  assert.deepEqual([...new Set(urls)].sort(), ['/api/config', VIEW_EVENTS, VIEW_LAYOUT].sort())
})

test('stream disconnect or hostile frame keeps the last scene and shows no local-server banner', async () => {
  const { o, streams } = await booted({ rev: 1 })
  const waits = []
  o.view.env.setTimeout = (fn, ms) => (waits.push({ fn, ms }), waits.length)
  o.view.env.rand = () => 0.5

  streams[0].onopen()
  streams[0].emit('island', {
    id: 'abcdefghijklmnop', rev: 1, state: 'online',
    agents: [
      { key: K(1), parent: null, state: 'working', toolKind: 'shell', zone: 'A' },
      { key: K(2), parent: K(1), state: 'thinking', toolKind: null, zone: 'A' },
    ],
  })
  await settle()
  assert.equal(o.agents.filter((a) => !a.leaving).length, 2)

  // Malformed / non-JSON frame keeps the last scene
  streams[0].emit('island', '{broken json')
  streams[0].emit('island', { id: 'abcdefghijklmnop', rev: 1 })
  assert.equal(o.agents.filter((a) => !a.leaving).length, 2)

  // Stream error (e.g. hub 401 closed relay) keeps the last scene and backs off cleanly
  streams[0].onerror()
  assert.equal(streams[0].closed, true)
  assert.equal(o.agents.filter((a) => !a.leaving).length, 2, 'scene stays')
  assert.equal(o.state.live, 'error')
  assert.equal(waits[0].ms, WorldLogic.reconnectDelay(0, 0.5))

  // Render shows NO local server-needed / 401 banner
  const texts = []
  walkTree(o.render(), (n) => { if (typeof n === 'string') texts.push(n) })
  const allText = texts.join('\n')
  assert.doesNotMatch(allText, /npx claude-office/)
  assert.doesNotMatch(allText, /node server\.js open/)
})

test('view mode is wallpaper-compatible and adopts island layouts vetted by vetIsland', async () => {
  const bare = loadWeb('layout-default').LayoutDefault.make()
  bare.zones = [{ cell: [10, 10] }]
  const { o, streams } = await booted({ search: '?wallpaper=1', rev: 3, layout: bare })
  assert.equal(o.wallpaper, true)
  assert.equal(o.viewMode, true)
  assert.equal(o.canBuild(), false)

  streams[0].onopen()
  streams[0].emit('island', {
    id: 'abcdefghijklmnop', rev: 3, state: 'online',
    agents: [{ key: K(1), parent: null, state: 'working', toolKind: 'edit', zone: 'B' }],
  })
  await settle()
  assert.equal(o.agents.filter((a) => !a.leaving).length, 1)
  assert.equal(SceneLayout.own(), true)

  // In wallpaper mode, render() has no header, no settings toggle, no Build button
  const tree = o.render()
  let hasHeader = false
  let hasSettings = false
  walkTree(tree, (n) => {
    if (n && typeof n === 'object') {
      if (n.type === 'header') hasHeader = true
      if (n.props && n.props.className === 'settings-toggle') hasSettings = true
    }
  })
  assert.equal(hasHeader, false)
  assert.equal(hasSettings, false)
})

test('startView can be called directly with custom env', () => {
  const o = office()
  const opened = []
  class CustomES {
    constructor(url) { opened.push(url); this.on = {} }
    addEventListener(n, fn) { this.on[n] = fn }
    close() {}
  }
  startView(o, { mode: 'view', islandName: 'Direct' }, { EventSource: CustomES })
  assert.equal(o.viewMode, true)
  assert.equal(o.view.islandName, 'Direct')
  assert.deepEqual(opened, [VIEW_EVENTS])
})

test('a >64-char island name in repeated viewFrame events does not trigger redundant forceUpdate calls', async () => {
  const { o, streams } = await booted({ islandName: 'Initial' })
  let updates = 0
  o.forceUpdate = () => { updates++ }
  const longName = 'A'.repeat(80)
  streams[0].onopen()
  streams[0].emit('island', { id: 'abcdefghijklmnop', rev: 1, state: 'online', name: longName, agents: [] })
  assert.equal(o.view.islandName, 'A'.repeat(64))
  assert.equal(updates, 1)
  streams[0].emit('island', { id: 'abcdefghijklmnop', rev: 1, state: 'online', name: longName, agents: [] })
  streams[0].emit('island', { id: 'abcdefghijklmnop', rev: 1, state: 'online', name: longName, agents: [] })
  assert.equal(updates, 1, 'same truncated name must not re-trigger forceUpdate')
})

test('a schema-corrupt layout from /view/layout does not crash, injects no script, and preserves agents', async () => {
  const bare = loadWeb('layout-default').LayoutDefault.make()
  bare.zones = [{ cell: [10, 10] }]
  const { o, streams, srv } = await booted({ rev: 3, layout: bare })
  streams[0].onopen()
  streams[0].emit('island', {
    id: 'abcdefghijklmnop', rev: 3, state: 'online',
    agents: [
      { key: K(1), parent: null, state: 'working', toolKind: 'edit', zone: 'A' },
      { key: K(2), parent: K(1), state: 'thinking', toolKind: null, zone: 'A' },
    ],
  })
  await settle()
  assert.equal(o.agents.filter((a) => !a.leaving).length, 2)

  // Now /view/layout serves a schema-corrupt layout object on rev 4
  srv.rev = 4
  srv.layout = { v: 1, floors: 'corrupt', extra: '<script>window.__evil=1</script>' }
  streams[0].emit('island', {
    id: 'abcdefghijklmnop', rev: 4, state: 'online',
    agents: [
      { key: K(1), parent: null, state: 'working', toolKind: 'edit', zone: 'A' },
      { key: K(2), parent: K(1), state: 'thinking', toolKind: null, zone: 'A' },
    ],
  })
  await settle(8)

  assert.equal(o.agents.filter((a) => !a.leaving).length, 2, 'agents preserved after corrupt layout')
  const tree = o.render()
  let foundScript = false
  let foundDangerous = false
  walkTree(tree, (n) => {
    if (n && typeof n === 'object') {
      if (typeof n.type === 'string' && n.type.toLowerCase() === 'script') foundScript = true
      if (n.props && n.props.dangerouslySetInnerHTML) foundDangerous = true
    }
  })
  assert.equal(foundScript, false, 'no <script> element')
  assert.equal(foundDangerous, false, 'no dangerouslySetInnerHTML')
  assert.equal(globalThis.__evil, undefined)
})
