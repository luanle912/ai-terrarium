// The builder's one panel on the right (web/edit-panel.js, GĐ3 Task 15b), with a fake h() that keeps the element tree:
// every part in it (data-panel), each control once; the middle follows the tool (the inventory, the building panel,
// the zone panel, the item); folded to a strip and kept so (localStorage, whose failure is no failure); the shortcuts
// dialog; the stairs said; the zone panel's projects follow the sessions waiting while building (Task 15 review M2).
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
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
  // (R9: the head, the rail, the middle, the foot; tests/panel-b-frame.test.mjs)
  assert.deepEqual(attrs(p, 'data-panel'), ['head', 'rail', 'middle', 'foot'])
  assert.equal(nodes(p, q => q['data-section'] === 'inventory').length, 1)
  for (const act of ['panel-fold', 'undo', 'redo', 'cancel', 'done', 'keys', 'page-view', 'page-island'])
    one(p, 'data-action', act)
  // Back to default and Clear all lie on the Island page, far from Done (in the head)
  assert.equal(nodes(p, q => q['data-action'] === 'clear').length, 0)
  EditPanel.openPage(host, 'island')
  const island = one(EditPanel.panel(host), 'data-page', 'island')
  assert.equal(nodes(island, q => q['data-action'] === 'clear').length, 1)
  EditPanel.openPage(host, 'view')
  for (const act of ['hide-walls', 'grid', 'light-auto', 'light-day', 'light-night'])
    one(EditPanel.panel(host), 'data-action', act)
  EditPanel.openPage(host, null)
  assert.equal(nodes(one(p, 'data-panel', 'head'), q => q['data-action'] === 'done').length, 1)
  // "?" in the head, by the fold button (review UX #3)
  assert.equal(nodes(one(p, 'data-panel', 'head'), q => q['data-action'] === 'keys').length, 1)
  // the counts in the foot (all items, desks, greenery, lamps; GĐ4b Task 8: lakes, mountains, waterfalls, Task 10: on
  // the scenery tab only)
  assert.deepEqual(attrs(one(p, 'data-panel', 'foot'), 'data-count'), ['total', 'desk', 'plant', 'lamp'])
  host.buildTab = 'scenery'
  host.buildUiKey = {}
  assert.deepEqual(attrs(one(EditPanel.panel(host), 'data-panel', 'foot'), 'data-count'),
    ['total', 'lake', 'mountain', 'falls'])
  delete host.buildTab
  // the tool on named in the middle's hint line, with its key and what it does (review I4)
  const cap = one(p, 'data-tool-caption', 'select')
  assert.match(texts(cap).join(''), /^Select \(Esc\) · click a piece/)
  assert.deepEqual(attrs(one(p, 'data-panel', 'rail'), 'data-tool'),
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
  const main = () => one(EditPanel.panel(host), 'data-panel', 'middle')
  // (the tool's options above what it works with: R9)
  // (the Quick start card on top until dismissed: spec 2026-12-07 §6)
  const section = () => attrs(main(), 'data-section').filter(x => x !== 'tool-options' && x !== 'tour')[0]
  assert.equal(attrs(main(), 'data-section')[0], 'tour')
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

test('folded to a strip of Done, Undo, the tools, Unfold; kept in localStorage; a storage that fails is none',
  () => {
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
    // (R9, spec §4.6: Done, Undo, the seven tools, Unfold at the foot; Redo too, T1 review P1)
    assert.deepEqual(attrs(strip, 'data-action'),
      ['done', 'undo', 'redo', 'pan', 'select', 'floor', 'path', 'cover', 'wall', 'zone', 'panel-fold'])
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
  // GĐ5 Q13: the arrows and Enter place and move; W A S D always pan
  const rows = ['W A S D | Move the view a step', '← ↑ → ↓ | Move the piece being placed', 'Enter | Place the piece',
    '1 – 7 · 8 · 9 | Tools · View · Island']
  for (const k of rows)
    assert.ok(t.includes(k), k)
  for (const s of texts(d)) assert.doesNotMatch(s, /^build\./, s)
  // GĐ5 Task 10 fix round 1: the dialog takes the focus as it mounts (its ref, one function: never on a re-render),
  // unless the focus is in it already
  assert.equal(d.props.tabIndex, -1)
  assert.equal(EditUi.dialog(host).props.ref, d.props.ref, 'the same ref every render')
  const focused = []
  const el = (inside) => ({ focus: o => focused.push(o), contains: () => inside, ownerDocument: { activeElement: {} } })
  d.props.ref(el(false))
  d.props.ref(el(true))
  d.props.ref(null)
  assert.deepEqual(focused, [{ preventScroll: true }])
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

test('the Island page: four size buttons in one row above Back to default; the one in use is off; the box asks', () => {
  const host = hostOf()
  EditPanel.openPage(host, 'island')
  const p = EditPanel.panel(host)
  const island = one(p, 'data-page', 'island')
  const acts = nodes(island, q => q['data-action'] && !q['data-critter'] && q['data-section'] !== 'animals')
    .map(n => n.props['data-action']).filter(a => /^(size-|preset-|reset-|clear|restore)/.test(a))
  // (R9, spec §4.2 and §5: the sizes, the templates, the animals, then Restore previous, Clear all)
  assert.deepEqual(acts, ['size-xs', 'size-s', 'size-m', 'size-l', 'preset-classic', 'preset-techlab', 'preset-cafe',
    'preset-shinden', 'restore', 'clear'])
  const b = k => one(island, 'data-action', 'size-' + k)
  assert.deepEqual(['xs', 's', 'm', 'l'].map(k => !!b(k).props.disabled), [false, false, true, false])
  assert.match(b('m').props.className, /btn-active/)
  assert.match(texts(island).join('|'), /Tiny.*up to 100.*Small.*up to 200.*Medium.*up to 400.*Large.*up to 480/)
  b('l').props.onClick()
  assert.equal(host.edit.confirm, 'size')
  host.buildAsk = null
  const box = EditUi.dialog(host), q = texts(box).join(' ')
  // (Task 8 review carry) the title and the warning two lines of their own, "size" said once
  assert.deepEqual(texts(one(box, 'data-line', 'title')), ["Change the island's size?"])
  // (Office checked: what is there is replaced; Empty: every piece goes, spec 2026-12-07 §5)
  assert.match(texts(one(box, 'data-line', 'ask')).join(''), /replaced/)
  host.buildDo({ type: 'confirmStart', start: 'blank' })
  const warn = texts(one(EditUi.dialog(host), 'data-line', 'ask')).join('')
  assert.match(warn, /Every piece goes/)
  assert.doesNotMatch(warn, /size/i)
  assert.match(q, /Change size/)
  host.buildKeysShow(false)
})

// ---- GĐ4a Task 9: touch screens, short screens, Duplicate, the new names ----
test('a touch screen: each tool named under its icon, Select many toggles view.multi; a mouse: icons, no Select many',
  () => {
  const host = hostOf()
  const mouse = EditPanel.panel(host)
  assert.equal(nodes(mouse, q => q['data-action'] === 'multi').length, 0, 'no Select many for a mouse')
  // (since spec 2026-12-07 §3 the name under its icon with a mouse too; the icon an SVG, no text)
  assert.deepEqual(texts(nodes(one(mouse, 'data-panel', 'rail'), q => q['data-tool'] === 'floor')[0]), ['Floor'])
  assert.equal(nodes(nodes(one(mouse, 'data-panel', 'rail'), q => q['data-tool'] === 'floor')[0],
    q => q['data-icon'] === 'grid-2x2').length, 1)
  host.coarseMq = { matches: true }
  const touch = EditPanel.panel(host)
  assert.notEqual(touch, mouse, 'the panel follows the pointer kind')
  const floor = nodes(one(touch, 'data-panel', 'rail'), q => q['data-tool'] === 'floor')[0]
  assert.deepEqual(texts(floor), ['Floor'])
  // a finger-sized tool button (FW4: 44 px, the stylesheet's (any-pointer: coarse) rule), in a rail 8 px wider
  assert.equal(one(touch, 'data-panel', 'rail').props.style.width, 52)
  // the Select tool's hint in a finger's words (a mouse's: click, a box)
  assert.match(texts(one(touch, 'data-tool-caption', 'select')).join(''), /tap a piece.*drag the ground to move the view/)
  assert.match(texts(one(mouse, 'data-tool-caption', 'select')).join(''), /click a piece/)
  const multi = one(touch, 'data-action', 'multi')
  assert.equal(texts(multi).join(''), 'Select many')
  click(multi)
  assert.equal(host.edit.view.multi, true)
  // (kept on while on, a mouse too)
  host.coarseMq = { matches: false }
  assert.equal(one(EditPanel.panel(host), 'data-action', 'multi').props['aria-pressed'], true)
  host.buildDo({ type: 'view', patch: { multi: false } })
  host.buildUiKey = null
  assert.equal(nodes(EditPanel.panel(host), q => q['data-action'] === 'multi').length, 0)
  // the folded strip on a touch screen is wider by its 36 px buttons
  host.coarseMq = { matches: true }
  host.buildPanelMin = true
  assert.equal(EditPanel.pad(host), EditPanel.STRIP + 8 + 20)
  host.buildPanelMin = false
})

test('Select many: two taps on two items select both; a third on one of them takes it out (as Shift)', () => {
  let s = EditState.reduce(BASE, { type: 'view', patch: { multi: true } })
  const [a, b] = s.built.items.filter(p => !p.it.fixed && !p.it.at && p.def.movable && p.def.layer !== 'top')
  const tap = (s, p) => {
    const tile = { x: p.it.x, y: p.it.y, z: 0 }
    s = EditState.reduce(s, { type: 'down', tile, id: p.it.id, shift: false })
    return EditState.reduce(s, { type: 'up', shift: false })
  }
  s = tap(tap(s, a), b)
  assert.deepEqual(s.sel, [a.it.id, b.it.id])
  assert.equal(s.past.length, 0, 'no command')
  s = tap(s, a)
  assert.deepEqual(s.sel, [b.it.id])
})

test('the item panel: Duplicate sends dup (one item and several); its copies selected, one command', () => {
  const host = hostOf()
  const sent = []
  const real = host.buildDo
  host.buildDo = a => (sent.push(a.type), real(a))
  const p = host.edit.built.items.find(q => !q.it.fixed && !q.it.at && q.def.movable && q.def.id === 'plant')
    || host.edit.built.items.find(q => !q.it.fixed && !q.it.at && q.def.movable && q.def.layer !== 'top')
  host.buildDo({ type: 'select', ids: [p.it.id] })
  const dup = one(EditPanel.panel(host), 'data-action', 'dup')
  assert.equal(texts(dup).join(''), 'Duplicate')
  const n = host.edit.draft.items.length
  click(dup)
  assert.deepEqual(sent.slice(-1), ['dup'])
  assert.equal(host.edit.draft.items.length, n + 1)
  assert.equal(host.edit.past.length, 1)
  assert.notDeepEqual(host.edit.sel, [p.it.id])
  // several: the same button
  const q = host.edit.built.items.find(r => !r.it.fixed && !r.it.at && r.def.movable && r.def.layer !== 'top' &&
    r.it.id !== p.it.id && !host.edit.sel.includes(r.it.id))
  host.buildDo({ type: 'select', ids: [p.it.id, q.it.id] })
  one(EditPanel.panel(host), 'data-action', 'dup')
})

test('a short screen (1280 x 420): the head with Done and the foot stay; the middle and the rail scroll (D15)', () => {
  const host = hostOf()
  const p = EditPanel.panel(host)
  // the panel as tall as the stage, always (PO 01/12); the row between the head and the foot takes what is left and
  // scrolls
  assert.equal(p.props.style.height, 'calc(100% - 20px)')
  assert.equal(p.props.style.maxHeight, undefined)
  assert.equal(p.props.style.display, 'flex')
  assert.equal(p.props.style.flexDirection, 'column')
  const head = one(p, 'data-panel', 'head'), foot = one(p, 'data-panel', 'foot')
  assert.equal(head.props.style.flex, '0 0 auto', 'the head keeps its height')
  assert.equal(foot.props.style.flex, '0 0 auto', 'the foot keeps its height')
  assert.equal(nodes(head, q => q['data-action'] === 'done').length, 1)
  const row = nodes(p, q => q['data-row'] !== undefined)[0]
  assert.equal(row.props.style.minHeight, 0, 'the row may shrink below what it holds')
  assert.equal(row.props.style.flex, '1 1 auto', 'and grows to fill the height')
  assert.deepEqual(attrs(row, 'data-panel'), ['rail', 'middle'])
  assert.equal(one(p, 'data-panel', 'rail').props.style.overflowY, 'auto')
  const scroll = nodes(one(p, 'data-panel', 'middle'), q => q['data-scroll'] !== undefined)[0]
  assert.equal(scroll.props.style.overflowY, 'auto')
  assert.equal(scroll.props.style.minHeight, 0)
  // (the touch screen's 36 px buttons: one rule of web/styles.css for every button of the panel)
  const css = readFileSync(new URL('../web/styles.css', import.meta.url), 'utf8')
  assert.match(css, /@media \(any-pointer: coarse\) \{\s*\[data-section='panel'\] button \{\s*min-height: 44px;\s*min-width: 44px( !important)?;/)
})

test('the new names in all 7 tables: the build tab is not "Build" again (D13); Select many, Duplicate', () => {
  const said = {}
  for (const l of I18n.CODES) {
    I18n.setLang(l, { persist: false })
    said[l] = ['build.zone.wall', 'build.button', 'build.multi', 'build.duplicate', 'build.size.warn']
      .map(k => I18n.tr(k))
  }
  I18n.setLang('en', { persist: false })
  assert.equal(I18n.CODES.length, 7)
  for (const [l, [tab, button, multi, dup, warn]] of Object.entries(said)) {
    for (const v of [tab, multi, dup, warn]) assert.ok(v && !/^build\./.test(v), `${l}: ${v}`)
    assert.notEqual(tab, button, `${l}: the tab is not named as the mode`)
  }
  assert.equal(said.vi[0], 'Tường')
  assert.equal(said.en[0], 'Walls')
})

test('G11 (Q15): the one-time hint by the Build button; it blocks no click; gone once entered (storage throws too)',
  () => {
  const store = new Map()
  let entered = 0
  const host = { building: false, canBuild: () => true, enterBuild: () => entered++, narrowMq: { matches: false },
    storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) } }
  const el = EditUi.hint(host)
  assert.equal(el.props['data-section'], 'build-hint')
  assert.deepEqual(texts(el), [I18n.tr('build.hint') + ' ↓', '×'])
  // (Task 11 carry) every pointer goes through the note to the island; only its × takes one, and it is a button
  assert.equal(el.props.style.pointerEvents, 'none')
  assert.equal(el.props.onClick, undefined)
  const x = el.kids.find(c => c && c.type === 'button')
  assert.equal(x.props.style.pointerEvents, 'auto')
  assert.equal(x.props['aria-label'], I18n.tr('build.note.close'))
  // the Build button is described by the note while it shows (a screen reader reads it with the button)
  // (Task 11 review) its text only, not the ×'s "Close": the id is the text's
  const said = el.kids.find(c => c && c.type === 'span')
  assert.ok(said.props.id)
  assert.equal(EditUi.button(host).props['aria-describedby'], said.props.id)
  assert.notEqual(el.props.id, said.props.id)
  // ×: gone for good without entering Build mode, and the page drawn again
  let drawn = 0
  const xHost = { ...host, buildHinted: undefined, storage: null, setState: () => drawn++ }
  EditUi.hint(xHost).kids.find(c => c && c.type === 'button').props.onClick()
  assert.equal(EditUi.hint(xHost), null)
  assert.equal(drawn, 1)
  assert.equal(entered, 0)
  assert.equal(EditUi.button(xHost).props['aria-describedby'], undefined)
  EditUi.hinted(host)
  assert.equal(EditUi.hint(host), null)
  assert.equal(store.size, 1)
  const again = { ...host, buildHinted: undefined }
  assert.equal(EditUi.hint(again), null, 'a reload')
  for (const off of [{ building: true }, { canBuild: () => false }, { narrowMq: { matches: true } }])
    assert.equal(EditUi.hint({ ...host, buildHinted: undefined, storage: null, ...off }), null, JSON.stringify(off))
  const boom = () => {
    throw new Error('storage off')
  }
  const blocked = { ...host, buildHinted: undefined, storage: { getItem: boom, setItem: boom } }
  assert.equal(EditUi.hint(blocked).props['data-section'], 'build-hint')
  assert.doesNotThrow(() => EditUi.hinted(blocked))
  assert.equal(EditUi.hint(blocked), null)
})

test('I1: the hint\'s × is 36 px on a touch screen (the hint is outside the panel)', () => {
  const css = readFileSync(new URL('../web/styles.css', import.meta.url), 'utf8')
  const coarse = /@media \(any-pointer: coarse\) \{([\s\S]*?)\n\}/.exec(css)
  assert.ok(coarse, 'the touch screen\'s block')
  assert.match(coarse[1], /\[data-section='build-hint'\] button \{\s*min-height: 44px;\s*min-width: 44px;/)
})

test('the Build button: on a tablet or a touch laptop (wide), never under narrowMq (a phone, or one on its side)', () => {
  const host = { building: false, canBuild: () => true, enterBuild() {}, narrowMq: { matches: false },
    coarseMq: { matches: true } }
  assert.equal(EditUi.button(host).props['data-action'], 'build')
  host.narrowMq = { matches: true }
  assert.equal(EditUi.button(host), null)
})

// GĐ5 Task 9 (Q12): Restore previous in the Island part, asked first with the date it was saved; one command.
test('Restore previous: off while unknown, off with a note when none; the box says when; Yes restores', () => {
  const host = hostOf()
  EditPanel.openPage(host, 'island')
  const restoreOf = () => one(one(EditPanel.panel(host), 'data-page', 'island'), 'data-action', 'restore')
  assert.equal(restoreOf().props.disabled, true, 'not known yet')
  assert.deepEqual(texts(restoreOf()), ['Restore previous'])
  assert.equal(nodes(EditPanel.panel(host), q => q['data-note'] === 'restore').length, 0, 'no note while unknown')
  host.buildDo({ type: 'prevLoaded', prev: null })
  assert.equal(restoreOf().props.disabled, true)
  assert.deepEqual(texts(one(EditPanel.panel(host), 'data-note', 'restore')), ['No previous version yet'])
  const old = LayoutDefault.blank('l'), at = Date.UTC(2026, 10, 20, 9, 30)
  host.buildDo({ type: 'prevLoaded', prev: { layout: old, savedAt: at } })
  assert.equal(restoreOf().props.disabled, false)
  assert.equal(nodes(EditPanel.panel(host), q => q['data-note'] === 'restore').length, 0)
  host.buildBusy = 'done'
  assert.equal(restoreOf().props.disabled, true, 'off while Done is under way')
  host.buildBusy = null
  click(restoreOf())
  assert.equal(host.edit.confirm, 'prev')
  const box = EditUi.dialog(host)
  const ask = texts(one(box, 'data-line', 'ask')).join('')
  assert.match(ask, /before the last Done/)
  assert.ok(ask.includes(new Date(at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })), ask)
  const past = host.edit.past.length
  click(one(box, 'data-action', 'confirm-yes'))
  assert.equal(host.edit.confirm, null)
  assert.equal(host.edit.draft.size, 'l')
  assert.equal(host.edit.past.length, past + 1, 'one command')
  host.buildDo({ type: 'undo' })
  assert.equal(host.edit.draft, DEFAULT)
  // a saved date unknown: '?' in its place
  host.buildDo({ type: 'prevLoaded', prev: { layout: old, savedAt: null } })
  host.buildDo({ type: 'reset', how: 'prev' })
  assert.match(texts(one(EditUi.dialog(host), 'data-line', 'ask')).join(''), /\(saved \?\)/)
})

// GĐ5 final review M1: the dock is warn-not-reject for a saved document (warn.dock, as warn.behind): the island
// before the last Done with a pot on the dock is taken, its pot marked, and Done stays on
test('Restore previous: a previous island with a pot on the dock is taken; a warning, Done on', () => {
  const { BuildLand } = loadWeb('build-land')
  const host = hostOf()
  // saved before GĐ5 moved the dock (Q2): loaded as it is, warn.dock names the piece (Review Focus 5)
  const b = LayoutDefault.blank('s'), [x, y] = BuildLand.LANDING.s
  const old = { ...b, items: [...b.items, { id: 'i900', d: 'pot', x, y }], nextId: 901 }
  host.buildDo({ type: 'prevLoaded', prev: { layout: old, savedAt: 1 } })
  host.buildDo({ type: 'reset', how: 'prev' })
  host.buildDo({ type: 'confirmYes' })
  assert.equal(host.edit.status, null, 'taken, not refused')
  assert.deepEqual({ ...host.edit.draft, nextId: 0 }, { ...old, nextId: 0 })
  const open = host.edit.issues.filter(q => q.cls === 'pending' || q.cls === 'reject')
  assert.deepEqual(open.map(q => q.code), [])
  const warned = host.edit.issues.filter(q => q.code === 'warn.dock')
  assert.deepEqual(warned.map(q => [q.cls, q.id, q.cells]), [['warn', 'i900', [[x, y]]]])
  const p = EditPanel.panel(host)
  assert.equal(one(one(p, 'data-panel', 'head'), 'data-action', 'done').props.disabled, false)
})

test('Restore previous is at least 36 px on any touch screen ((any-pointer: coarse)) and fits in es and ja', () => {
  const css = readFileSync(new URL('../web/styles.css', import.meta.url), 'utf8')
  const m = /@media \(any-pointer: coarse\) \{([^@]*)\}\s*(?:@|$|\/\*)/.exec(css)
  assert.ok(m, 'an (any-pointer: coarse) block')
  assert.match(m[1], /\[data-action='restore'\][^{]*\{[^}]*min-height: 44px/)
  for (const lang of ['es', 'ja', 'vi', 'th', 'ko', 'zh', 'en']) {
    I18n.setLang(lang, { persist: false })
    // the label on one line in the Island part: its row wraps, the button alone is under the panel's inner width
    // (340 px less the padding and border, the part's own padding) at 11 px, about 0.62 em a Latin letter and 1 em a
    // CJK one, the button's padding 16 px
    const label = I18n.tr('build.restore.button')
    let w = 16
    for (const ch of label) w += ch.charCodeAt(0) > 0x2e80 ? 11 : 11 * 0.62
    assert.ok(w < 300, `${lang}: ${label} ~${Math.round(w)} px`)
  }
  I18n.setLang('en', { persist: false })
})

// ---- GĐ5 Task 11 (Q14): touch on a tablet and a touch laptop ----
// the CSS's touch blocks: { query: body } of every @media (…pointer: coarse) block
const coarseBlocks = css => {
  const out = []
  for (const m of css.matchAll(/@media \((any-pointer|pointer): coarse\) \{/g)) {
    let depth = 1, i = m.index + m[0].length
    for (; i < css.length && depth; i++) depth += css[i] === '{' ? 1 : css[i] === '}' ? -1 : 0
    out.push({ query: m[1], body: css.slice(m.index + m[0].length, i - 1) })
  }
  return out
}
test('Q14: the targets are 36 px on any touch screen ((any-pointer: coarse)), a touch laptop’s too', () => {
  const css = readFileSync(new URL('../web/styles.css', import.meta.url), 'utf8')
  const blocks = coarseBlocks(css)
  assert.deepEqual(blocks.map(b => b.query), ['any-pointer'], 'one block, (any-pointer: coarse); none by (pointer: coarse)')
  const body = blocks[0].body
  for (const sel of [
    "[data-section='panel'] button",
    "[data-section='dialog'] button",
    "[data-section='panel'] [data-lake-row]",
    "[data-section='build-hint'] button",
    "[data-section='panel'] [data-action='restore']",
  ]) {
    const at = body.indexOf(sel + ' {')
    assert.ok(at >= 0, sel)
    assert.match(body.slice(at, body.indexOf('}', at)), /min-height: 44px;/, sel)
  }
  // Select many and the finger's gestures stay with (pointer: coarse): the page's coarseMq
  assert.match(readFileSync(new URL('../web/office.js', import.meta.url), 'utf8'),
    /this\.coarseMq = window\.matchMedia \? window\.matchMedia\('\(pointer: coarse\)'\)/)
})

test('Q14: Select many by (pointer: coarse) only; the folded strip widens on any touch screen (its 36 px buttons)', () => {
  const host = hostOf()
  host.coarseMq = { matches: false }
  host.anyCoarseMq = { matches: true } // a touch laptop: the mouse its first pointer
  host.buildUiKey = null
  assert.equal(nodes(EditPanel.panel(host), q => q['data-action'] === 'multi').length, 0)
  host.buildPanelMin = true
  assert.equal(EditPanel.pad(host), EditPanel.STRIP + 8 + 20)
  host.anyCoarseMq = { matches: false }
  assert.equal(EditPanel.pad(host), EditPanel.STRIP + 20)
  host.buildPanelMin = false
})

// A label's width at the rail's 8 px (JetBrains Mono: 0.6 em a Latin letter; a CJK or Hangul one 1 em; a Thai one
// about 0.62 em, its marks above and below none), against the button's 38 px inside, in at most two lines (R9).
const NAME_PX = 38
const widthAt8 = text => {
  let w = 0
  for (const ch of text.normalize('NFC')) {
    const c = ch.codePointAt(0)
    if ((c >= 0x300 && c <= 0x36f) || c === 0xe31 || (c >= 0xe34 && c <= 0xe3a) || (c >= 0xe47 && c <= 0xe4e)) continue
    w += c >= 0x2e80 ? 8 : c >= 0xe00 && c <= 0xe7f ? 8 * 0.62 : 8 * 0.6
  }
  return w
}
// whether a name lies in two lines of NAME_PX: each word in one line (a CJK one may break), the words greedily
const twoLines = name => {
  const words = name.split(/\s+/).filter(Boolean)
  if (words.some(w => widthAt8(w) > NAME_PX && ![...w].every(ch => ch.codePointAt(0) >= 0x2e80))) return false
  return widthAt8(name) <= 2 * NAME_PX
}
test('Q14: on a touch screen a tool’s name shows only where it fits; else the icon alone, its name in aria-label and title', () => {
  const host = hostOf()
  host.coarseMq = { matches: true }
  const shown = {}
  for (const lang of ['vi', 'en', 'ja', 'ko', 'zh', 'es', 'th']) {
    I18n.setLang(lang, { persist: false })
    host.buildUiKey = null
    const tools = nodes(one(EditPanel.panel(host), 'data-panel', 'rail'), q => q['data-tool'] !== undefined)
    assert.equal(tools.length, 7, lang)
    shown[lang] = []
    for (const b of tools) {
      const t = b.props['data-tool'], name = I18n.tr('build.tool.' + t)
      assert.equal(b.props['aria-label'], name, `${lang} ${t}`)
      assert.ok(b.props.title.startsWith(name + ' ('), `${lang} ${t}: ${b.props.title}`)
      const said = texts(b)
      assert.ok(said.length === 0 || said.length === 1, `${lang} ${t}: ${said}`)
      if (said.length === 1) {
        assert.equal(said[0], name)
        assert.ok(twoLines(name), `${lang} ${t}: "${name}" ~${widthAt8(name)} px shown`)
        shown[lang].push(t)
      } else assert.ok(!twoLines(name), `${lang} ${t}: "${name}" fits, yet hidden`)
    }
  }
  I18n.setLang('en', { persist: false })
  // every English name shows; es "Seleccionar", a word wider than a line, does not
  assert.equal(shown.en.length, 7)
  assert.ok(!shown.es.includes('select'))
})

// GĐ5 Task 11 (g1, GĐ4b US audit): one name per piece in every table: the inventory's card, the rules, the place
// hints and Clear all's question say the fishing chair and the pavilion by the same word (the card's own)
test('g1: the fishing chair and the pavilion go by one name each in the card, the rules and Clear all, 7 tables', () => {
  // [card, ...aliases]: the card's name, then the only other forms a sentence may use. One alias, kept tiny: es says
  // its card in 13 letters ("Silla pesca", tests/text-fit.test.mjs), its sentences "silla de pesca" (Task 11 round 1)
  const WORDS = {
    en: [['fishing seat'], ['pagoda']],
    vi: [['ghế câu cá'], ['chùa một cột']],
    ja: [['釣り椅子'], ['一柱寺']],
    ko: [['낚시 의자'], ['일주사']],
    zh: [['钓鱼椅'], ['独柱寺']],
    es: [['silla pesca', 'silla de pesca'], ['pagoda']],
    th: [['เก้าอี้ตกปลา'], ['เจดีย์']],
  }
  const CHAIR = ['rules.chair.water', 'build.place.fishing'],
    PAVILION = ['rules.pavilion.stones', 'rules.pavilion.one', 'build.clear.confirm']
  assert.deepEqual(Object.keys(WORDS).sort(), [...I18n.CODES].sort())
  for (const [lang, [chair, pav]] of Object.entries(WORDS)) {
    const t = loadWeb('i18n/' + lang).default, low = k => t[k].toLocaleLowerCase(lang)
    assert.equal(low('catalog.fishing-chair'), chair[0], `${lang}: the card`)
    assert.equal(low('catalog.pavilion'), pav[0], `${lang}: the card`)
    for (const k of CHAIR) assert.ok(chair.some(w => low(k).includes(w)), `${lang} ${k}: ${t[k]}`)
    for (const k of PAVILION) assert.ok(pav.some(w => low(k).includes(w)), `${lang} ${k}: ${t[k]}`)
  }
})

// GĐ5 Task 11 (g3, GĐ4b US audit): a lake deleted takes its pavilion, falls and fishing chair with it (Q6); the status
// line says what went with it, in grey (no refusal), until the next action
test('g3: the default lake deleted: one command; the status line names the pagoda, the waterfall, the fishing seat', () => {
  const host = hostOf()
  host.buildDo({ type: 'select', ids: ['lake'] })
  host.buildDo({ type: 'delete' })
  assert.equal(host.edit.past.length, 1, 'one command')
  for (const id of ['lake', 'pavilion', 'falls', 'fish'])
    assert.ok(!host.edit.draft.items.some(it => it.id === id), id)
  assert.equal(host.edit.status.code, 'removed.with')
  const statusEl = () => nodes(EditPanel.panel(host), q => q.role === 'status')[0]
  host.buildUiKey = null
  const el = statusEl()
  assert.equal(texts(el).join(''), 'Removed with it: Pagoda, Waterfall, Fishing seat')
  assert.equal(el.props.style.color, 'var(--muted)', 'grey: nothing was refused')
  for (const lang of I18n.CODES) {
    const t = loadWeb('i18n/' + lang).default
    assert.match(t['build.removed.with'] || '', /\{what\}/, lang)
  }
  // in Vietnamese: the card's names
  I18n.setLang('vi', { persist: false })
  host.buildUiKey = null
  assert.equal(texts(statusEl()).join(''), 'Đã xoá cùng: Chùa Một Cột, Thác nước, Ghế câu cá')
  I18n.setLang('en', { persist: false })
  // the next action clears it; a piece deleted alone (nothing with it) says nothing
  host.buildDo({ type: 'undo' })
  assert.equal(host.edit.status, null)
  host.buildDo({ type: 'select', ids: ['pavilion'] })
  host.buildDo({ type: 'delete' })
  assert.equal(host.edit.status, null)
  // the lake and its pagoda both selected: only what was not selected is named
  host.buildDo({ type: 'undo' })
  host.buildDo({ type: 'select', ids: ['lake', 'pavilion'] })
  host.buildDo({ type: 'delete' })
  host.buildUiKey = null
  assert.equal(texts(statusEl()).join(''), 'Removed with it: Waterfall, Fishing seat')
})
