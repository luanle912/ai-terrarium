// R9 Task 2, the Build panel B's inventory (docs/history.md#build-panel-b §4.5), with its zones and shelves since
// docs/specs/2026-12-07-build-panel-ux-design.md: the zone tabs (Event only when there is one) and the zone's shelf
// chips, the search box (translated names by word, no case, no Vietnamese marks, every zone; the count line and the
// results under their shelves; the text in host.buildFind and the render key; Esc clears it, a second Esc leaves the
// box), "/" to the box, Tab and Shift+Tab between zones, the cards as many to a row as fit 78 px, a card at its max
// dimmed and aria-disabled, no Build key run while typing in the box.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

loadI18n('en')
globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })
const nop = new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4) : nop),
  apply: () => nop,
  set: () => true,
})
globalThis.document ??= {
  documentElement: {},
  addEventListener() {},
  createElement: () => ({ width: 0, height: 0, getContext: () => nop }),
}

const { ClaudeOffice } = loadWeb('office')
loadWeb('office-build-input')
loadWeb('office-build-ui')
const { EditInventory } = loadWeb('edit-inventory')
const { EditKeys } = loadWeb('edit-keys')
const { EditPanel } = loadWeb('edit-panel')
const { EditState } = loadWeb('edit-state')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { I18n } = loadWeb('i18n')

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
  return out.join('')
}
const rebuild = (doc, prev) => {
  const built = LayoutBuild.build(doc, { events: [], own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, {}) }
}
const BASE = EditState.init({ base: LayoutDefault.make(), baseRev: 0, rebuild })
const hostOf = () => {
  const host = {
    building: true, edit: BASE, look: 'inv-' + Math.random(), renders: 0,
    buildDo(a) { host.edit = EditState.reduce(host.edit, a) },
    buildUi() { host.renders++; host.buildUiKey = {}; host.panelEl = null },
  }
  return host
}
const cats = el => nodes(el, p => p.role === 'tab').map(n => n.props['data-zone'])
const chipsOf = el => nodes(el, p => p['data-shelf'] !== undefined).map(n => n.props['data-shelf'])
const heads = el => nodes(el, p => p['data-shelf-head'] !== undefined).map(n => n.props['data-shelf-head'])
const cards = el => nodes(el, p => p['data-d'] !== undefined)
const box = el => nodes(el, p => p['data-find'] !== undefined)[0]
const type = (host, v) => box(EditInventory.panel(host)).props.onChange({ target: { value: v } })

test('the zone tabs: Indoor, Walls, Outdoor, Event only when there is one; the shelves as chips and titles', () => {
  I18n.setLang('en', { persist: false })
  const host = hostOf()
  const p = EditInventory.panel(host)
  assert.deepEqual(cats(p), ['indoor', 'wall', 'outdoor'])
  assert.deepEqual(chipsOf(p), ['all', 'work', 'lounge', 'kitchen', 'bedroom', 'plants', 'decor'])
  assert.deepEqual(heads(p), ['work', 'lounge', 'kitchen', 'bedroom', 'plants', 'decor'], 'All: every shelf titled')
  // a chip: that shelf alone; the zone tab: all of them again
  nodes(p, q => q['data-shelf'] === 'bedroom')[0].props.onClick()
  assert.deepEqual([host.buildTab, host.buildShelf], ['indoor', 'bedroom'])
  host.invEl = null
  const bed = EditInventory.panel(host)
  assert.deepEqual(heads(bed), ['bedroom'])
  assert.ok(cards(bed).every(c => ['bed.single', 'bed.bunk', 'bed.double'].includes(c.props['data-d']) ||
    !c.props['data-d'].startsWith('desk')))
  assert.equal(cards(bed).length, 11) // (with the Shinden chōdai bed)
  nodes(bed, q => q['data-zone'] === 'outdoor')[0].props.onClick()
  assert.deepEqual([host.buildTab, host.buildShelf], ['outdoor', null])
  assert.deepEqual(heads(EditInventory.panel(host)), ['garden', 'scenery', 'places'])
  // a tab kept from before the zones: its zone, on the shelf it became
  Object.assign(host, { buildTab: 'block', buildShelf: undefined, invEl: null })
  assert.deepEqual(heads(EditInventory.panel(host)), ['places'])
  const s = EditState.init({ base: LayoutDefault.make(), baseRev: 0, rebuild, events: ['christmas'] })
  const h2 = { ...hostOf(), edit: s }
  assert.equal(cats(EditInventory.panel(h2)).at(-1), 'event')
})

test('the grid fits as many 78 px cards to a row as the middle holds (four at 340 px)', () => {
  const p = EditInventory.panel(hostOf())
  const g = nodes(p, q => q.style && q.style.gridTemplateColumns && q.role !== 'tablist')[0]
  assert.equal(EditInventory.CELL_W, 78)
  assert.equal(g.props.style.gridTemplateColumns, 'repeat(auto-fill, minmax(78px, 1fr))')
  assert.ok(4 * 78 + 3 * 4 <= 340 - 12, 'four fit the middle')
})

test('search "cay" in Vietnamese finds every tree in every zone; the count line, the shelves titled', () => {
  I18n.setLang('vi', { persist: false })
  try {
    const host = hostOf()
    type(host, 'cay')
    assert.equal(host.buildFind, 'cay')
    assert.ok(host.renders > 0)
    const p = EditInventory.panel(host)
    const got = cards(p)
    assert.ok(got.length >= 2, 'several')
    // the names found by a word first; after them the pieces of a shelf whose keywords hold it (Cây trong nhà)
    const gs = EditInventory.groups({ doc: host.edit.draft, events: [] })
    const named = EditInventory.hits(gs, 'cay').filter(x => x.rank === 0).map(x => x.c.def.id)
    assert.ok(named.length >= 2)
    for (const c of got.filter(c => named.includes(c.props['data-d'])))
      assert.match(c.props.title.split(' · ')[0].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(), /(^|\s)cay/)
    // from more than one category
    assert.ok(new Set(EditInventory.find(gs, 'cay').map(c => c.group)).size >= 2)
    assert.equal(cats(p).length, 0, 'no zone tabs while searching')
    const n = nodes(p, q => q['data-find-count'] !== undefined)[0]
    assert.equal(n.props['data-find-count'], got.length)
    assert.equal(texts(n), got.length + ' kết quả ở ' + heads(p).length + ' kệ')
    assert.ok(heads(p).length >= 2)
    // the matched word marked in a name
    assert.ok(nodes(p, q => q.style && q.style.background && String(q.style.background).startsWith('rgba(255, 209'))
      .length >= 1)
    // the diacritic-bearing text and đ
    assert.equal(EditInventory.norm('Đường Cây'), 'duong cay')
    assert.equal(EditInventory.find(EditInventory.groups({ doc: host.edit.draft, events: [] }), 'CÂY').length,
      got.length)
  } finally {
    I18n.setLang('en', { persist: false })
  }
})

test('search covers every category and shows nothing found', () => {
  const host = hostOf()
  const gs = EditInventory.groups({ doc: host.edit.draft, events: [] })
  const total = gs.flatMap(g => g.items).length
  assert.equal(EditInventory.find(gs, ''), null)
  assert.equal(EditInventory.find(gs, '   '), null)
  type(host, 'a')
  assert.ok(cards(EditInventory.panel(host)).length > 5)
  assert.ok(cards(EditInventory.panel(host)).length <= total)
  type(host, 'zzzzq')
  const p = EditInventory.panel(host)
  assert.equal(cards(p).length, 0)
  assert.equal(nodes(p, q => q['data-find-none'] !== undefined).length, 1)
  // a zone tab leaves the search (none shows while searching: cleared by hand, then a tab)
  type(host, 'a')
  type(host, '')
  nodes(EditInventory.panel(host), q => q['data-zone'] === 'wall')[0].props.onClick()
  assert.equal(host.buildFind, '')
  assert.equal(host.buildTab, 'wall')
})

// (the render key itself, driven through buildUi: tests/panel-b-polish.test.mjs)
test('the search text redraws the inventory and survives a language change', () => {
  const host = hostOf()
  type(host, 'desk')
  const a = EditInventory.panel(host)
  assert.equal(EditInventory.panel(host), a, 'the same element while nothing changed')
  type(host, 'desks')
  assert.notEqual(EditInventory.panel(host), a)
  I18n.setLang('vi', { persist: false })
  try {
    const p = EditInventory.panel(host)
    assert.equal(box(p).props.value, 'desks')
    assert.equal(box(p).props.placeholder, 'Tìm món (/)')
  } finally {
    I18n.setLang('en', { persist: false })
  }
})

test('Esc in the box clears the text, a second Esc gives the focus to the stage', () => {
  const host = hostOf()
  let stage = 0
  host.stageEl = { focus: () => stage++ }
  type(host, 'desk')
  const e = { key: 'Escape', preventDefault() {}, stopPropagation() {} }
  box(EditInventory.panel(host)).props.onKeyDown(e)
  assert.equal(host.buildFind, '')
  assert.equal(stage, 0)
  box(EditInventory.panel(host)).props.onKeyDown(e)
  assert.equal(stage, 1)
  box(EditInventory.panel(host)).props.onKeyDown({ key: 'a', preventDefault() {}, stopPropagation() {} })
  assert.equal(stage, 1)
})

test('"/" focuses the box, and no Build key runs while typing in it', () => {
  const o = Object.assign(Object.create(ClaudeOffice.prototype), {
    building: true, edit: { tool: 'select', sel: [] }, done: [], buildHeld: () => false, buildCursor() {},
    buildDo(a) { this.done.push(a) }, buildUi() {},
  })
  let focused = 0
  o.stageEl = { querySelector: q => (q.includes('[data-find]') ? { focus: () => focused++ } : null) }
  const press = (k, target, more = {}) => {
    const e = { key: k, target, prevented: false, preventDefault() { this.prevented = true }, ...more }
    o.buildKey(e, true)
    return e
  }
  const div = { tagName: 'DIV', closest: () => null }
  const input = { tagName: 'INPUT', type: 'text', closest: () => null }
  assert.equal(press('/', div).prevented, true)
  assert.equal(focused, 1)
  // typing in a text field: "/", V, F, R, Delete, Backspace, digits all stay with the field
  for (const k of ['/', 'v', 'f', 'r', 'Delete', 'Backspace', '1', '8'])
    assert.equal(press(k, input).prevented, false, k)
  assert.equal(focused, 1)
  assert.deepEqual(o.done, [])
  assert.ok(EditPanel.textEntry(input))
  // no box on the page (another tool, a page): Select, the focus to the box once rendered (spec 2026-12-07 §2)
  o.stageEl = { querySelector: () => null }
  o.edit = { tool: 'floor', sel: [] }
  assert.equal(press('/', div).prevented, true)
  assert.deepEqual(o.done, [{ type: 'tool', tool: 'select' }])
  assert.equal(o.buildFocusTo, '[data-find]')
  // Ctrl+/ and Alt+/ are not the box's
  assert.equal(EditKeys.isFind({ key: '/', ctrlKey: true }), false)
  assert.equal(EditKeys.isFind({ key: '/' }), true)
})

test('Tab and Shift+Tab walk the zones', () => {
  const ids = ['office', 'pantry', 'outdoor']
  assert.equal(EditKeys.catStep(ids, 'office', { key: 'Tab' }), 'pantry')
  assert.equal(EditKeys.catStep(ids, 'pantry', { key: 'Tab', shiftKey: true }), 'office')
  assert.equal(EditKeys.catStep(ids, 'office', { key: 'Tab', shiftKey: true }), null)
  assert.equal(EditKeys.catStep(ids, 'outdoor', { key: 'Tab' }), null)
  assert.equal(EditKeys.catStep(ids, 'office', { key: 'a' }), null)
  const host = hostOf()
  let focus = null
  const b = { focus: () => (focus = 'wall') }
  const row = { querySelector: q => (q === '[data-zone="wall"]' ? b : null) }
  const indoor = nodes(EditInventory.panel(host), q => q['data-zone'] === 'indoor')[0]
  let prevented = false
  indoor.props.onKeyDown({ key: 'Tab', currentTarget: { parentNode: row }, preventDefault: () => (prevented = true) })
  assert.ok(prevented)
  assert.equal(host.buildTab, 'wall')
  assert.equal(focus, 'wall')
})

test('a card at its max is dimmed, aria-disabled, and puts nothing', () => {
  const host = hostOf()
  const gs = EditInventory.groups({ doc: host.edit.draft, events: [] })
  const base = gs[0].items[0]
  let picked = 0
  const mk = off => EditInventory.grid({ items: [{ ...base, off, n: base.max }] },
    { thumb: () => null, active: null, onPick: () => picked++ })
  const full = nodes(mk(true), q => q['data-d'] !== undefined)[0]
  assert.equal(full.props['aria-disabled'], true)
  assert.ok(full.props.style.opacity < 1)
  full.props.onClick({ detail: 1 })
  assert.equal(picked, 0)
  const free = nodes(mk(false), q => q['data-d'] !== undefined)[0]
  assert.equal(free.props['aria-disabled'], false)
  assert.equal(free.props.style.opacity, 1)
  free.props.onClick({ detail: 1 })
  assert.equal(picked, 1)
})
