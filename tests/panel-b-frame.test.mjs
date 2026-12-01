// R9 Task 1, the Build panel B's frame (docs/specs/2026-11-25-build-panel-b-design.md §4.1, §4.2, §4.6, §4.7): four
// regions (head, rail, middle, foot) in that order; the head, the rail and the foot the same buttons whatever the tool;
// the rail's 7 tools and 2 pages, named and with their keys; the View and Island pages (opened, shut by their button
// again, closed by another tool); the foot's draft, counts and "N to fix" opening the issues' page; the folded strip
// (Done, Undo, the tools, Unfold) opened again by a tool with options or a selection; the digit keys; the ⋮ menu.
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })

const { EditPanel } = loadWeb('edit-panel')
const { EditRail } = loadWeb('edit-rail')
const { EditShellUi } = loadWeb('edit-shell-ui')
const { EditPanelFrame } = loadWeb('edit-panel-frame')
const { EditState } = loadWeb('edit-state')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { BuildLand } = loadWeb('build-land')
const { I18n } = loadWeb('i18n')
I18n.setLang('en', { persist: false })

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
const click = (el, e) => el.props.onClick(e)
const rebuild = (doc, prev) => {
  const built = LayoutBuild.build(doc, { events: [], own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, {}) }
}
const BASE = EditState.init({ base: LayoutDefault.make(), baseRev: 0, rebuild })
function hostOf() {
  const host = {
    building: true, agents: [], renders: 0, edit: BASE,
    buildDo(a) { host.edit = EditState.reduce(host.edit, a) },
    buildUi() { host.renders++; host.buildUiKey = {} }, leaveBuild() {}, buildSay() {}, buildAnswer() {},
    buildKeysShow() {},
  }
  return host
}
// (a new render key each time: the fake host's buildDo renders nothing of its own)
const region = (host, r) => ((host.buildUiKey = {}), one(EditPanel.panel(host), 'data-panel', r))
const withStorage = fn => {
  const was = globalThis.localStorage, m = new Map()
  globalThis.localStorage = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k) }
  try { return fn(m) } finally {
    if (was === undefined) delete globalThis.localStorage
    else globalThis.localStorage = was
  }
}

test('four regions, in order: head, rail, middle, foot', () => {
  const p = EditPanel.panel(hostOf())
  assert.deepEqual(attrs(p, 'data-panel'), ['head', 'rail', 'middle', 'foot'])
  // the head and the foot keep their height; the middle scrolls under its one-line hint
  assert.equal(one(p, 'data-panel', 'head').props.style.flex, '0 0 auto')
  assert.equal(one(p, 'data-panel', 'foot').props.style.flex, '0 0 auto')
  const scroll = nodes(one(p, 'data-panel', 'middle'), q => q['data-scroll'] !== undefined)[0]
  assert.equal(scroll.props.style.overflowY, 'auto')
  assert.equal(scroll.props.style.minHeight, 0)
  const hint = nodes(one(p, 'data-panel', 'middle'), q => q['data-hint'] !== undefined)[0]
  assert.equal(hint.props.style.whiteSpace, 'nowrap')
  assert.equal(hint.props.style.textOverflow, 'ellipsis')
  assert.match(hint.props.title, /^Select \(Esc\) · /)
  // the panel's width: the middle's 340 and the rail's 44
  assert.equal(p.props.style.width, 384)
  for (const t of texts(p)) assert.doesNotMatch(t, /^build\./, t)
})

test('another tool: the head, the rail and the foot hold the same buttons in the same order', () => {
  const host = hostOf()
  const shape = () => ['head', 'rail', 'foot'].map(r => attrs(region(host, r), 'data-action').join(','))
  const first = shape()
  for (const t of ['floor', 'path', 'cover', 'wall', 'zone', 'pan', 'select']) {
    host.buildDo({ type: 'tool', tool: t })
    host.buildUiKey = {}
    assert.deepEqual(shape(), first, t)
  }
})

test('the rail: 7 tools then 2 pages, each named by aria-label, its tooltip with its keys; the one on ringed', () => {
  const host = hostOf()
  const rail = region(host, 'rail')
  assert.deepEqual(attrs(rail, 'data-action'),
    ['pan', 'select', 'floor', 'path', 'cover', 'wall', 'zone', 'page-view', 'page-island'])
  const btns = nodes(rail, q => q['data-action'] !== undefined)
  btns.forEach((b, i) => {
    assert.ok(b.props['aria-label'], b.props['data-action'])
    assert.match(b.props.title, new RegExp('^' + b.props['aria-label'] + ' \\(.*\\b' + (i + 1) + '\\)$'), b.props.title)
  })
  assert.equal(one(rail, 'data-tool', 'floor').props.title, 'Floor (F · 3)')
  assert.equal(one(rail, 'data-tool', 'cover').props.title, 'Flowers (5)')
  assert.equal(one(rail, 'data-action', 'page-island').props.title, 'Island (9)')
  assert.equal(one(rail, 'data-tool', 'select').props['aria-pressed'], true)
  assert.match(one(rail, 'data-tool', 'select').props.style.outline, /#ffd166/)
  // icons alone at scale 1 with a mouse: the name in the tooltip
  assert.equal(nodes(rail, q => q['data-rail-name'] !== undefined).length, 0)
  assert.equal(rail.props.style.width, 44)
  // their height the stylesheet's (44 px on any touch screen): no inline min-height to beat it, folded too
  for (const b of btns) assert.equal(b.props.style.minHeight, undefined, b.props['data-action'])
  host.buildPanelMin = true
  for (const b of nodes(EditPanel.panel(host), q => q.className && /btn/.test(q.className)))
    assert.equal(b.props.style.minHeight, undefined, b.props['data-action'])
})

test('the rail names its tools under their icons on touch or from --build-ui 1.3, where two lines hold them', () => {
  const host = hostOf()
  host.buildScale = 1.3
  const named = () => nodes(region(host, 'rail'), q => q['data-rail-name'] !== undefined).map(n => texts(n).join(''))
  assert.deepEqual(named(), ['Pan', 'Select', 'Floor', 'Path', 'Flowers', 'Wall', 'Zone', 'View', 'Island'])
  host.buildScale = 1
  host.anyCoarseMq = { matches: true }
  host.buildUiKey = {}
  assert.equal(named().length, 9)
  assert.equal(region(host, 'rail').props.style.width, 52, 'its 44 px buttons')
  I18n.setLang('es', { persist: false })
  host.buildUiKey = {}
  assert.ok(!named().includes('Seleccionar'), 'a word wider than a line: the icon alone')
  I18n.setLang('vi', { persist: false })
  host.buildUiKey = {}
  assert.ok(named().includes('Di chuyển'), 'two words, two lines')
  I18n.setLang('en', { persist: false })
  assert.equal(EditRail.fitsTwo('Seleccionar'), false)
  assert.equal(EditRail.fitsTwo('移動'), true)
})

test('page-island: the sizes, the animals, Restore, Back to default, Clear all; its button again: the tool', () => {
  const host = hostOf()
  assert.equal(EditPanel.page(host), null)
  click(one(region(host, 'rail'), 'data-action', 'page-island'))
  assert.equal(EditPanel.page(host), 'island')
  const mid = region(host, 'middle')
  const acts = attrs(mid, 'data-action')
  assert.deepEqual(acts.filter(a => /^size-/.test(a)), ['size-xs', 'size-s', 'size-m', 'size-l'])
  assert.deepEqual(acts.filter(a => ['restore', 'reset-default', 'clear'].includes(a)),
    ['restore', 'reset-default', 'clear'])
  assert.equal(nodes(mid, q => q['data-section'] === 'animals').length, 1)
  assert.equal(nodes(mid, q => q['data-section'] === 'inventory').length, 0)
  assert.equal(one(region(host, 'rail'), 'data-action', 'page-island').props['aria-pressed'], true)
  assert.equal(one(region(host, 'rail'), 'data-tool', 'select').props['aria-pressed'], false)
  assert.ok(texts(mid).includes('Island size'))
  click(one(region(host, 'rail'), 'data-action', 'page-island'))
  assert.equal(EditPanel.page(host), null)
  assert.equal(nodes(region(host, 'middle'), q => q['data-section'] === 'inventory').length, 1)
})

test('page-view: Hide walls, Grid, Auto, Day, Night; Hide walls is no tool option any more', () => {
  const host = hostOf()
  click(one(region(host, 'rail'), 'data-action', 'page-view'))
  assert.equal(EditPanel.page(host), 'view')
  const mid = region(host, 'middle')
  for (const a of ['hide-walls', 'grid', 'light-auto', 'light-day', 'light-night']) one(mid, 'data-action', a)
  click(one(mid, 'data-action', 'hide-walls'))
  assert.equal(host.edit.view.hideWalls, true)
  assert.equal(EditPanel.page(host), 'view', 'a view switch keeps the page')
  // another tool's button closes the page, and Hide walls is in none of the tools' middles
  click(one(region(host, 'rail'), 'data-tool', 'select'))
  assert.equal(EditPanel.page(host), null)
  for (const t of ['pan', 'select', 'floor', 'path', 'cover', 'wall', 'zone']) {
    host.buildDo({ type: 'tool', tool: t })
    host.buildUiKey = {}
    assert.equal(nodes(EditPanel.panel(host), q => q['data-action'] === 'hide-walls').length, 0, t)
    assert.equal(nodes(EditShellUi.options(host) || {}, q => q['data-action'] === 'hide-walls').length, 0, t)
  }
})

test('a page closes with another tool (a key too) and stays closed when that tool comes back', () => {
  const host = hostOf()
  EditPanel.openPage(host, 'view')
  host.buildDo({ type: 'tool', tool: 'floor' })
  assert.equal(EditPanel.page(host), null)
  host.buildDo({ type: 'tool', tool: 'select' })
  assert.equal(EditPanel.page(host), null, 'not open again')
  // the page's own key, again: shut
  assert.equal(EditRail.key(host, '8'), true)
  assert.equal(EditPanel.page(host), 'view')
  EditRail.key(host, '8')
  assert.equal(EditPanel.page(host), null)
  // 1–7 the tools in the rail's order
  EditRail.key(host, '9')
  EditRail.key(host, '3')
  assert.equal(host.edit.tool, 'floor')
  assert.equal(EditPanel.page(host), null)
  assert.equal(EditRail.key(host, '0'), false)
  assert.deepEqual(Object.keys(EditRail.KEYS), ['1', '2', '3', '4', '5', '6', '7', '8', '9'])
  // the digits reach the rail from the builder's keys, after the text-entry guard
  const src = readFileSync(new URL('../web/office-build-input.js', import.meta.url), 'utf8')
  assert.ok(src.indexOf('EditRail.KEYS[k]') > src.indexOf('EditPanel.textEntry(t)'))
})

test('the page is in the render key (a page opened renders the panel again)', () => {
  const src = readFileSync(new URL('../web/office-build-ui.js', import.meta.url), 'utf8')
  assert.match(src, /K\.pg = this\.buildPage \|\| null/)
  assert.match(src, /k\.pg === \(this\.buildPage \|\| null\)/)
  const host = hostOf()
  const a = EditPanel.panel(host)
  EditPanel.openPage(host, 'island')
  assert.ok(host.renders > 0)
  assert.notEqual(EditPanel.panel(host), a)
})

test('the foot: the draft, the total, "N to fix" when Done is blocked; a click lists them and selects one', () => {
  const host = hostOf()
  let foot = region(host, 'foot')
  assert.match(texts(one(foot, 'data-draft', 'ok')).join(''), /Draft saved/)
  assert.deepEqual(attrs(foot, 'data-count'), ['total', 'desk', 'plant', 'lamp'])
  assert.equal(nodes(foot, q => q['data-action'] === 'issues').length, 0)
  // on the Floor tool the middle is no inventory: the total alone
  host.buildDo({ type: 'tool', tool: 'floor' })
  host.buildUiKey = {}
  assert.deepEqual(attrs(region(host, 'foot'), 'data-count'), ['total'])
  host.buildDo({ type: 'tool', tool: 'select' })
  // the scenery tab: its limits
  host.buildTab = 'scenery'
  host.buildUiKey = {}
  assert.deepEqual(attrs(region(host, 'foot'), 'data-count'), ['total', 'lake', 'mountain', 'falls'])
  delete host.buildTab
  // a save that failed: said in red
  host.buildNote = { key: 'build.saveFailed' }
  host.buildUiKey = {}
  assert.match(texts(one(region(host, 'foot'), 'data-draft', 'failed')).join(''), /Not saved/)
  host.buildNote = null
  // a pot on the dock (a previous island taken): one to fix
  const b = LayoutDefault.blank('s'), [x, y] = BuildLand.LANDING.s
  const old = { ...b, items: [...b.items, { id: 'i900', d: 'pot', x, y }], nextId: 901 }
  host.buildDo({ type: 'prevLoaded', prev: { layout: old, savedAt: 1 } })
  host.buildDo({ type: 'reset', how: 'prev' })
  host.buildDo({ type: 'confirmYes' })
  host.buildUiKey = {}
  foot = region(host, 'foot')
  const issues = one(foot, 'data-action', 'issues')
  assert.equal(texts(issues).join(''), '1 to fix')
  assert.match(issues.props.title, /^1 to fix before Done · /)
  assert.equal(one(region(host, 'head'), 'data-action', 'done').props.disabled, true)
  click(issues)
  assert.equal(EditPanel.page(host), 'issues')
  const mid = region(host, 'middle')
  one(mid, 'data-action', 'page-back')
  const listed = nodes(one(mid, 'data-page', 'issues'), q => typeof q.onClick === 'function' && !q['data-action'])
  assert.equal(listed.length, 1)
  listed[0].props.onClick()
  assert.deepEqual(host.edit.sel, ['i900'])
  assert.equal(EditPanel.page(host), null, 'the piece selected: its panel in the middle')
  assert.equal(nodes(region(host, 'middle'), q => q['data-section'] === 'item').length, 1)
})

test('the foot: a refusal takes the counters\' place (role="status"), red', () => {
  const host = hostOf()
  host.edit = { ...BASE, status: { code: 'edge.door', why: '' } }
  const foot = region(host, 'foot')
  const st = nodes(foot, q => q.role === 'status')[0]
  assert.equal(texts(st).join(''), 'A door is in the way: move or remove it first')
  assert.equal(st.props.style.color, '#ff8b8f')
  assert.deepEqual(attrs(foot, 'data-count'), [])
  // the place hint is the middle's hint line, not the foot's
  host.edit = EditState.reduce(BASE, { type: 'pick', d: 'pot' })
  host.buildUiKey = {}
  const hint = nodes(region(host, 'middle'), q => q['data-hint'] !== undefined)[0]
  assert.match(hint.props.title, /^Placing Plant pot/)
  assert.equal(texts(nodes(region(host, 'foot'), q => q.role === 'status')[0]).join(''), '')
  assert.deepEqual(EditPanel.status(host), [hint.props.title, 'var(--muted)'])
})

test('folded: Done, Undo, the 7 tools, Unfold; Floor opens the panel again, Pan does not; a selection does', () => {
  withStorage(m => {
    const host = hostOf()
    EditPanel.restore(host)
    click(one(region(host, 'head'), 'data-action', 'panel-fold'))
    assert.equal(host.buildPanelMin, true)
    assert.equal(m.get('ai-terrarium.buildPanel'), 'min')
    const strip = EditPanel.panel(host)
    assert.equal(strip.props['data-folded'], 'yes')
    assert.deepEqual(attrs(strip, 'data-action'),
      ['done', 'undo', 'pan', 'select', 'floor', 'path', 'cover', 'wall', 'zone', 'panel-fold'])
    click(one(strip, 'data-tool', 'pan'))
    assert.equal(host.edit.tool, 'pan')
    assert.equal(host.buildPanelMin, true, 'Pan has no options: still folded')
    click(one(EditPanel.panel(host), 'data-tool', 'floor'))
    assert.equal(host.edit.tool, 'floor')
    assert.equal(host.buildPanelMin, false, 'Floor opens it again')
    assert.equal(m.has('ai-terrarium.buildPanel'), false)
    // folded on a page: the page again once opened
    EditPanel.openPage(host, 'island')
    EditPanel.fold(host)
    EditPanel.fold(host)
    assert.equal(EditPanel.page(host), 'island')
    // a piece selected on the island while folded (office-build.js buildSet)
    EditPanel.fold(host)
    const was = host.edit
    host.buildDo({ type: 'tool', tool: 'select' })
    host.buildDo({ type: 'select', ids: ['lake'] })
    assert.equal(EditPanel.selected(host, was, host.edit), true)
    assert.equal(host.buildPanelMin, false)
    assert.equal(EditPanel.selected(host, host.edit, host.edit), false, 'nothing new')
    const src = readFileSync(new URL('../web/office-build.js', import.meta.url), 'utf8')
    assert.match(src, /EditPanel\.selected\(this, was, s\)/)
  })
})

test('the head: one row; A−, A+ and ? in a ⋮ menu where the row would not hold them', () => {
  const host = hostOf()
  let head = region(host, 'head')
  assert.equal(head.props.style.flexWrap, 'nowrap')
  for (const a of ['undo', 'redo', 'cancel', 'done', 'keys', 'ui-smaller', 'ui-bigger', 'panel-fold'])
    one(head, 'data-action', a)
  assert.equal(EditPanelFrame.headFits(host).all, nodes(head, q => q['data-menu'] === 'more').length === 0)
  // a touch screen's 44 px buttons never hold all nine: the menu
  host.anyCoarseMq = { matches: true }
  host.buildUiKey = {}
  head = region(host, 'head')
  const menu = one(head, 'data-menu', 'more')
  assert.equal(menu.type, 'details')
  for (const a of ['ui-smaller', 'ui-bigger', 'keys']) one(menu, 'data-action', a)
  assert.equal(one(menu, 'data-action', 'more').props['aria-label'], 'More')
  // the order around it stays: Done before, » last
  const acts = attrs(head, 'data-action')
  assert.ok(acts.indexOf('done') < acts.indexOf('more'))
  assert.equal(acts[acts.length - 1], 'panel-fold')
})

test('the new words in all 7 tables', () => {
  for (const l of I18n.CODES) {
    const t = loadWeb('i18n/' + l).default
    for (const k of ['build.issues', 'build.back', 'build.more', 'build.draft.failed', 'build.size.label'])
      assert.ok(t[k] && !/^build\./.test(t[k]), `${l} ${k}`)
    assert.match(t['build.issues'], /\{n\}/, l)
  }
})
