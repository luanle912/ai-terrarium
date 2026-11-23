// The builder's one panel on the right (web/edit-panel.js, GĐ3 Task 15b), with a fake h() that keeps the element tree:
// every part in it (data-panel), each control once; the middle follows the tool (the inventory, the building panel,
// the zone panel, the item); folded to a strip and kept so (localStorage, whose failure is no failure); the shortcuts
// dialog; the stairs said; the zone panel's projects follow the sessions waiting while building (Task 15 review M2).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
const realCreate = globalThis.React.createElement
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })

const { EditPanel } = loadWeb('edit-panel')
const { EditUi } = loadWeb('edit-ui')
const { EditState } = loadWeb('edit-state')
const { EditShellPanels } = loadWeb('edit-shell-panels')
const { EditInventory } = loadWeb('edit-inventory')
const { EditText } = loadWeb('edit-text')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { I18n } = loadWeb('i18n')
I18n.setLang('en', { persist: false })

const DEFAULT = LayoutDefault.make()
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
  return out
}
const attrs = (el, k) => nodes(el, p => p[k] !== undefined).map(n => n.props[k])
const one = (el, k, v) => {
  const got = nodes(el, p => p[k] === v)
  assert.equal(got.length, 1, `${k}=${v}: ${got.length}`)
  return got[0]
}
const click = el => (el.props.onClick || el.props.onChange)()
const rebuild = (doc, prev) => {
  const built = LayoutBuild.build(doc, { events: [], own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, {}) }
}
const BASE = EditState.init({ base: DEFAULT, baseRev: 0, rebuild })
function hostOf(agents = []) {
  const host = {
    building: true, agents, renders: 0, keysShown: [],
    edit: BASE,
    buildDo(a) { host.edit = EditState.reduce(host.edit, a) },
    buildUi() { host.renders++ }, leaveBuild() {}, buildSay() {}, buildAnswer() {},
    buildKeysShow(on) { host.keysShown.push(on); host.buildKeys = on },
  }
  return host
}
// localStorage as a test sets it (a Map, or one that throws)
const storage = (fail = false) => {
  const m = new Map()
  const f = fn => (...a) => { if (fail) throw new Error('storage off'); return fn(...a) }
  return { m, getItem: f(k => (m.has(k) ? m.get(k) : null)), setItem: f((k, v) => m.set(k, String(v))),
    removeItem: f(k => m.delete(k)) }
}

test('the panel holds every part, top down, and each control once', () => {
  const host = hostOf()
  const p = EditPanel.panel(host)
  assert.equal(p.props['data-section'], 'panel')
  assert.deepEqual(attrs(p, 'data-panel'), ['head', 'tools', 'status', 'main', 'view', 'animals', 'island'])
  for (const sec of ['tools', 'inventory', 'animals']) assert.equal(nodes(p, q => q['data-section'] === sec).length, 1)
  for (const act of ['panel-fold', 'undo', 'redo', 'cancel', 'done', 'hide-walls', 'grid', 'light-auto', 'light-day',
    'light-night', 'reset-default', 'clear', 'keys'])
    one(p, 'data-action', act)
  // Back to default and Clear all lie in the folded Island part, far from Done (in the head)
  const island = one(p, 'data-panel', 'island')
  assert.equal(island.type, 'details')
  assert.equal(nodes(island, q => q['data-action'] === 'clear').length, 1)
  assert.equal(nodes(one(p, 'data-panel', 'head'), q => q['data-action'] === 'done').length, 1)
  // "?" in the head, by the fold button (review UX #3); the counters two by two
  assert.equal(nodes(one(p, 'data-panel', 'head'), q => q['data-action'] === 'keys').length, 1)
  const grid = nodes(one(p, 'data-panel', 'status'), q => q.style && q.style.display === 'grid')
  assert.equal(grid.length, 1)
  assert.equal(grid[0].props.style.gridTemplateColumns, '1fr 1fr')
  assert.equal(grid[0].kids.length, 4)
  // the tool on named under the row, with its key and what it does (review I4)
  const cap = one(p, 'data-tool-caption', 'select')
  assert.match(texts(cap).join(''), /^Select \(Esc\) · click a piece/)
  assert.deepEqual(attrs(one(p, 'data-panel', 'tools'), 'data-tool'),
    ['pan', 'select', 'floor', 'path', 'cover', 'wall', 'zone'])
  for (const t of texts(p)) assert.doesNotMatch(t, /^build\./, t)
  // the same element while the render key stays (the page renders every 300 ms)
  host.buildUiKey = {}
  const a = EditPanel.panel(host)
  assert.equal(EditPanel.panel(host), a)
  host.buildUiKey = {}
  assert.notEqual(EditPanel.panel(host), a)
  assert.equal(EditPanel.panel({ ...host, building: false }), null)
})

test('the middle follows the tool: the inventory, the building, the zone, the selection', () => {
  const host = hostOf([{ dept: 'alpha' }])
  const main = () => one(EditPanel.panel(host), 'data-panel', 'main')
  const section = () => attrs(main(), 'data-section')[0]
  assert.equal(section(), 'inventory')
  host.buildDo({ type: 'tool', tool: 'pan' })
  assert.equal(section(), 'inventory')
  assert.match(texts(one(EditPanel.panel(host), 'data-tool-caption', 'pan')).join(''), /^Pan \(H\) · drag/)
  host.buildDo({ type: 'tool', tool: 'floor' })
  host.buildDo({ type: 'move', tile: { x: -40, y: -40, z: 0 }, id: null, lock: null })
  assert.equal(section(), undefined, 'off every building: a hint')
  assert.ok(texts(main()).some(t => /Point at a building/.test(t)))
  host.buildDo({ type: 'move', tile: { x: 3, y: 3, z: 8 }, id: null, lock: null })
  assert.equal(section(), 'building')
  host.buildDo({ type: 'tool', tool: 'zone' })
  assert.equal(section(), 'zone')
  host.buildDo({ type: 'tool', tool: 'select' })
  host.buildDo({ type: 'select', ids: [DEFAULT.items.find(it => it.d === 'desk').id] })
  assert.equal(section(), 'item')
})

test('folded to a strip of Unfold, Undo, Redo, Done; kept in localStorage; a storage that fails is no failure', () => {
  const was = globalThis.localStorage
  try {
    globalThis.localStorage = storage()
    const host = hostOf()
    EditPanel.restore(host)
    assert.equal(host.buildPanelMin, false)
    assert.equal(EditPanel.pad(host), EditPanel.WIDTH + 20)
    click(one(EditPanel.panel(host), 'data-action', 'panel-fold'))
    assert.equal(host.buildPanelMin, true)
    assert.equal(host.renders, 1)
    assert.equal(globalThis.localStorage.m.get('ai-terrarium.buildPanel'), 'min')
    const strip = EditPanel.panel(host)
    assert.equal(strip.props['data-folded'], 'yes')
    assert.deepEqual(attrs(strip, 'data-action'), ['panel-fold', 'undo', 'redo', 'done'])
    assert.deepEqual(attrs(strip, 'data-panel'), [])
    assert.equal(EditPanel.pad(host), EditPanel.STRIP + 20)
    const again = hostOf()
    EditPanel.restore(again)
    assert.equal(again.buildPanelMin, true, 'read back on the next Build')
    click(one(strip, 'data-action', 'panel-fold'))
    assert.equal(globalThis.localStorage.m.has('ai-terrarium.buildPanel'), false)
    globalThis.localStorage = storage(true)
    const off = hostOf()
    assert.doesNotThrow(() => EditPanel.restore(off))
    assert.equal(off.buildPanelMin, false)
    assert.doesNotThrow(() => EditPanel.fold(off))
    assert.equal(off.buildPanelMin, true, 'folded for this visit')
    delete globalThis.localStorage
    assert.doesNotThrow(() => EditPanel.restore(hostOf()))
    assert.equal(EditPanel.pad({ ...off, building: false }), 0)
  } finally {
    if (was === undefined) delete globalThis.localStorage
    else globalThis.localStorage = was
  }
})

test('"?" opens the shortcuts: every key said, closed by its button', () => {
  const host = hostOf()
  click(one(EditPanel.panel(host), 'data-action', 'keys'))
  assert.deepEqual(host.keysShown, [true])
  const d = EditUi.dialog(host)
  assert.equal(d.props['data-dialog'], 'keys')
  const t = texts(d).join(' | ')
  for (const k of ['H', 'Space + drag', 'Ctrl+Z', 'Ctrl+D', 'Esc', 'Floor · Path · Wall · Zone'])
    assert.ok(t.includes(k), k)
  for (const s of texts(d)) assert.doesNotMatch(s, /^build\./, s)
  click(one(d, 'data-action', 'keys-close'))
  assert.equal(EditUi.dialog(host), null)
})

test('the stairs say where they go: a note in the inventory, a sentence for their refusals', () => {
  const stairs = EditInventory.groups({ doc: DEFAULT, events: [] }).flatMap(g => g.items)
    .find(c => c.def.id === 'stairs')
  assert.equal(stairs.note, 'Goes down from the edge of a raised floor')
  assert.match(EditText.issue({ code: 'stairs.edge' }), /raised floor/)
  assert.match(EditText.issue({ code: 'stairs.side' }), /south or east/)
})

// GĐ3 Task 16: an OpError's status (code and message, no issue) said in its own words
test('the status line says a refused op in its own words, the generic line only for an unknown code', () => {
  const line = status => {
    const host = hostOf()
    host.edit = { ...BASE, status }
    return texts(nodes(EditPanel.panel(host), q => q.role === 'status')[0]).join('')
  }
  assert.equal(line({ code: 'edge.door', why: 'edge.door: …' }), 'A door is in the way: move or remove it first')
  assert.equal(line({ code: 'mount.wall', why: '' }), 'Hangs only on a wall, not over a door')
  const door = { code: 'fit.mount', args: { why: 'door' } }
  assert.equal(line({ code: 'fit.mount', issue: door }), "Can't hang over a door")
  assert.equal(line({ code: 'no.such' }), "That can't be done here")
})

test('M2: while building, the zone panel lists the sessions waiting (a session opened or closed shows at once)', () => {
  const host = hostOf([{ dept: 'alpha' }, { dept: 'beta' }])
  assert.deepEqual(EditShellPanels.projects(host), ['alpha', 'beta'])
  // a snapshot while building waits (web/office-agents.js syncLive): beta's session closed, gamma's opened
  host.pendingSnap = { sessions: [{ cwd: '/w/alpha' }, { cwd: '/w/gamma' }, { cwd: '/w/sub', parentId: 'x' }] }
  assert.deepEqual(EditShellPanels.projects(host), ['alpha', 'gamma'])
})

test.after(() => {
  globalThis.React.createElement = realCreate
})

test('the Island part: three size buttons in one row above Back to default; the one in use is off; the box asks', () => {
  const host = hostOf()
  const p = EditPanel.panel(host)
  const island = one(p, 'data-panel', 'island')
  const acts = nodes(island, q => q['data-action']).map(n => n.props['data-action'])
  assert.deepEqual(acts, ['size-s', 'size-m', 'size-l', 'reset-default', 'clear'])
  const b = k => one(island, 'data-action', 'size-' + k)
  assert.deepEqual(['s', 'm', 'l'].map(k => !!b(k).props.disabled), [false, true, false])
  assert.match(b('m').props.className, /btn-active/)
  assert.match(texts(island).join('|'), /Small.*up to 250.*Medium.*up to 400.*Large.*up to 600/)
  b('l').props.onClick()
  assert.equal(host.edit.confirm, 'size')
  host.buildAsk = null
  const q = texts(EditUi.dialog(host)).join(' ')
  assert.match(q, /removes every piece/)
  assert.match(q, /Change size/)
  host.buildKeysShow(false)
})
