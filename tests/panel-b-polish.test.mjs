// R9 Task 5, the Build panel B's polish (the four task reviews' lists, .superpowers/sdd/2026-11-25-build-panel-b-plan):
// behaviour in place of the source greps (the render key driven through buildUi, the digit and letter keys through
// buildKey, a selection made folded through buildSet); the ⋮ menu shut by Esc, a press outside it and its own buttons;
// the focus handed to the rail when the control that had it goes; the foot's status line gone after 4 s (a fake
// clock) and cut at two lines; a language change on the Island page with text in the search box; the search in th,
// ja (half-width too) and zh; an input method's composition not searched until it ends.
import { test, mock } from 'node:test'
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
loadWeb('office-build')
loadWeb('office-build-input')
loadWeb('office-build-ui')
const { OfficeBuildDraft } = loadWeb('office-build-draft')
const { EditPanel } = loadWeb('edit-panel')
const { EditRail } = loadWeb('edit-rail')
const { EditInventory } = loadWeb('edit-inventory')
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
const one = (el, k, v) => {
  const got = nodes(el, p => p[k] === v)
  assert.equal(got.length, 1, `${k}=${v}: ${got.length}`)
  return got[0]
}
const rebuild = (doc, prev) => {
  const built = LayoutBuild.build(doc, { events: [], own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, {}) }
}
const BASE = EditState.init({ base: LayoutDefault.make(), baseRev: 0, rebuild })

// the office itself (its mixins), its React and its draft stubbed
function office(more = {}) {
  const o = Object.assign(Object.create(ClaudeOffice.prototype), {
    building: true, edit: BASE, done: [], renders: 0, look: 'polish-' + Math.random(),
    setState() { o.renders++ },
    buildHeld: () => false, buildCursor() {}, leaveBuild() {}, buildSay() {}, buildAnswer() {}, buildKeysShow() {},
  }, more)
  return o
}
// a plain host for the panel alone (a new render key each time)
function hostOf() {
  const host = {
    building: true, agents: [], renders: 0, edit: BASE, look: 'polish-' + Math.random(),
    buildDo(a) { host.edit = EditState.reduce(host.edit, a) },
    buildUi() { host.renders++; host.buildUiKey = {} }, leaveBuild() {}, buildSay() {}, buildAnswer() {},
    buildKeysShow() {},
  }
  return host
}
const region = (host, r) => ((host.buildUiKey = {}), one(EditPanel.panel(host), 'data-panel', r))
const el = (tagName, more = {}) => ({ tagName, closest: () => null, ...more })
const key = (o, k, target, more = {}) => {
  const e = { key: k, target, prevented: false, preventDefault() { this.prevented = true }, ...more }
  o.buildKey(e, true)
  return e
}

test('the render key, driven: a page opened, the search text typed, each renders once; nothing new, none', () => {
  const o = office()
  o.buildUi()
  const n = o.renders
  o.buildUi()
  assert.equal(o.renders, n, 'nothing changed: no render')
  EditRail.openPage(o, 'island')
  assert.equal(o.renders, n + 1, 'one render for a page opened (none twice)')
  o.buildUi()
  assert.equal(o.renders, n + 1)
  o.buildFind = 'desk'
  o.buildUi()
  assert.equal(o.renders, n + 2, 'the search text')
  o.buildUi()
  assert.equal(o.renders, n + 2)
  // a page closed by another tool since it opened: the key says none at once, no render later for it alone
  o.edit = EditState.reduce(o.edit, { type: 'tool', tool: 'floor' })
  o.buildUi()
  assert.equal(o.buildUiKey.pg, null)
  assert.equal(o.buildPage, null)
  const m = o.renders
  o.buildUi()
  assert.equal(o.renders, m)
})

test('the digits and the letters: none while typing in a text field; on the stage the rail\'s tool, a page', () => {
  const o = office({ buildUi() {} })
  o.buildDo = a => (o.done.push(a), (o.edit = EditState.reduce(o.edit, a)))
  const input = el('INPUT', { type: 'text' })
  for (const k of ['3', '8', 'f', 'z']) assert.equal(key(o, k, input).prevented, false, k)
  assert.deepEqual(o.done, [])
  assert.equal(key(o, '3', el('CANVAS')).prevented, true)
  assert.equal(o.edit.tool, 'floor')
  key(o, '9', el('CANVAS'))
  assert.equal(EditPanel.page(o), 'island')
  // folded: F, L, T, Z open the panel as their digits and their buttons do (T1 review P4); H (Pan) does not
  for (const [k, tool] of [['l', 'path'], ['t', 'wall'], ['z', 'zone'], ['f', 'floor']]) {
    o.buildPanelMin = true
    assert.equal(key(o, k, el('CANVAS')).prevented, true, k)
    assert.equal(o.edit.tool, tool)
    assert.equal(o.buildPanelMin, false, k + ' unfolds')
  }
  o.buildPanelMin = true
  key(o, 'h', el('CANVAS'))
  assert.equal(o.edit.tool, 'pan')
  assert.equal(o.buildPanelMin, true, 'Pan has no options')
  // a letter closes a page as the digit does
  o.buildPanelMin = false
  EditRail.openPage(o, 'view')
  key(o, 'h', el('CANVAS'))
  assert.equal(EditPanel.page(o), null)
})

test('a piece selected on the island while folded opens the panel (buildSet)', () => {
  const o = office({ buildUi() {}, buildPanelMin: true })
  const desk = BASE.draft.items.find(it => it.d === 'desk')
  o.buildSet(EditState.reduce(BASE, { type: 'select', ids: [desk.id] }))
  assert.equal(o.buildPanelMin, false)
  o.buildPanelMin = true
  o.buildSet(EditState.reduce(o.edit, { type: 'view', patch: { grid: true } }))
  assert.equal(o.buildPanelMin, true, 'the same selection: still folded')
  // a press on a piece while folded (T1 review P7): picked and dragged, the panel opens only once the drag is let go
  // (opened mid-press, the island laid out again under the pointer and the piece jumped cells)
  o.buildSet(EditState.reduce(o.edit, { type: 'select', ids: [] }))
  const t = { x: desk.x, y: desk.y, z: 0 }
  o.buildSet(EditState.reduce(o.edit, { type: 'down', tile: t, id: desk.id }))
  assert.deepEqual(o.edit.sel, [desk.id])
  assert.ok(o.edit.drag, 'a drag')
  assert.equal(o.buildPanelMin, true, 'still folded mid-press')
  o.buildSet(EditState.reduce(o.edit, { type: 'move', tile: t, id: desk.id }))
  assert.equal(o.buildPanelMin, true)
  o.buildSet(EditState.reduce(o.edit, { type: 'up' }))
  assert.equal(o.edit.drag, null)
  assert.equal(o.buildPanelMin, false, 'open once let go')
})

// a <details> open, its summary and a button in it
function menu() {
  const doc = { activeElement: null }
  const sum = { focused: 0, focus() { sum.focused++; doc.activeElement = sum } }
  const inner = { tagName: 'BUTTON' }
  const d = {
    open: true, ownerDocument: doc,
    querySelector: q => (q === 'summary' ? sum : null),
    contains: t => t === sum || t === inner || t === d,
  }
  inner.closest = q => (/details/.test(q) && d.open ? d : null)
  const root = { querySelector: q => (/\[data-menu="more"\]\[open\]/.test(q) && d.open ? d : null) }
  return { doc, d, sum, inner, root }
}

test('the ⋮ menu: Esc shuts it (and does nothing else), a press outside shuts it, one inside does not', () => {
  const m = menu()
  const o = office({ stageEl: m.root })
  o.buildDo = a => o.done.push(a)
  key(o, 'Escape', el('DIV'))
  assert.equal(m.d.open, false)
  assert.deepEqual(o.done, [], 'no Esc of the island')
  key(o, 'Escape', el('DIV'))
  assert.deepEqual(o.done.map(a => a.type), ['esc'])
  m.d.open = true
  assert.equal(EditPanel.shutMenu(m.root, m.inner), false)
  assert.equal(m.d.open, true)
  assert.equal(EditPanel.shutMenu(m.root, el('CANVAS')), true)
  assert.equal(m.d.open, false)
  assert.equal(EditPanel.shutMenu(m.root, el('CANVAS')), false, 'shut already')
  // the focus that was in it goes to its ⋮
  m.d.open = true
  m.doc.activeElement = m.inner
  EditPanel.shutMenu(m.root)
  assert.equal(m.sum.focused, 1)
})

test('the ⋮ menu shuts after A−, A+ and ? in it; ? hands the dialog its ⋮ as the opener', () => {
  const host = hostOf()
  host.anyCoarseMq = { matches: true }
  let opener = 'none'
  host.buildKeysShow = (on, from) => (opener = from)
  for (const a of ['ui-bigger', 'ui-smaller', 'keys']) {
    const m = menu()
    m.doc.activeElement = m.inner
    const b = one(one(region(host, 'head'), 'data-menu', 'more'), 'data-action', a)
    b.props.onClick({ currentTarget: m.inner })
    assert.equal(m.d.open, false, a)
    if (a === 'keys') assert.equal(opener, m.sum)
  }
  assert.equal(host.buildScalePick, 0, 'A+ then A−')
})

test('the focus lost with its control ("← Back" gone with the page) goes to the rail\'s button on', () => {
  const was = globalThis.document
  const body = { tagName: 'BODY' }
  const doc = { body, activeElement: null }
  const on = { focused: 0, focus() { on.focused++ } }
  const panel = { querySelector: q => (/\[data-panel="rail"\] \[aria-pressed="true"\]/.test(q) ? on : null) }
  const back = { isConnected: true, closest: q => (q === '[data-section="panel"]' ? panel : null) }
  globalThis.document = doc
  try {
    const o = office({ stageEl: { querySelector: () => panel } })
    doc.activeElement = back
    o.buildUi(true)
    assert.equal(o.buildFocusAt, back)
    assert.equal(o.buildFocusDue, true)
    // rendered: the button gone, the focus on the body
    back.isConnected = false
    doc.activeElement = body
    o.buildFocusIn()
    assert.equal(on.focused, 1)
    assert.equal(o.buildFocusDue, false)
    // still there, or the focus moved elsewhere: left alone
    back.isConnected = true
    doc.activeElement = back
    o.buildUi(true)
    o.buildFocusIn()
    assert.equal(on.focused, 1)
    assert.equal(EditPanel.focusKeep(doc, panel, { isConnected: false }), false, 'the focus not on the body')
  } finally {
    globalThis.document = was
  }
})

test('the foot\'s status line clears after 4 s (a fake clock); a new one starts its own seconds', () => {
  mock.timers.enable({ apis: ['Date'], now: 1000 })
  try {
    const o = office({ buildSaving: true, buildSavedAt: 1000, buildUi() {} })
    o.buildDo = a => (o.edit = EditState.reduce(o.edit, a))
    const door = { code: 'edge.door', why: '' }
    o.edit = { ...BASE, status: door }
    assert.equal(OfficeBuildDraft.STATUS_MS, 4000)
    o.buildTick()
    mock.timers.tick(3999)
    o.buildTick()
    assert.equal(o.edit.status, door, 'still there at 3.999 s')
    // another status meanwhile: its own 4 s
    const other = { code: 'fit.overlap', why: '' }
    o.edit = { ...o.edit, status: other }
    o.buildTick()
    mock.timers.tick(1)
    o.buildTick()
    assert.equal(o.edit.status, other)
    mock.timers.tick(3999)
    o.buildTick()
    assert.equal(o.edit.status, null, 'gone at 4 s')
    assert.equal(o.edit.past, BASE.past, 'no command')
  } finally {
    mock.timers.reset()
  }
})

test('the foot\'s status line: a long refusal shares the row, at most two lines, the whole in its tooltip', () => {
  const host = hostOf()
  host.edit = { ...BASE, status: { code: 'edge.door', why: '' } }
  const st = nodes(region(host, 'foot'), q => q.role === 'status')[0]
  assert.equal(st.props.style.WebkitLineClamp, 2)
  assert.equal(st.props.style.overflow, 'hidden')
  assert.equal(st.props.title, texts(st))
  host.edit = BASE
  assert.equal(nodes(region(host, 'foot'), q => q.role === 'status')[0].props.style.WebkitLineClamp, undefined)
})

test('the rail: the tools and the pages are two named groups; the head\'s ↶ ↷ a size up', () => {
  const host = hostOf()
  const groups = nodes(region(host, 'rail'), q => q.role === 'group')
  assert.deepEqual(groups.map(g => g.props['aria-label']), ['Tools', 'Pages'])
  assert.equal(nodes(groups[0], q => q['data-tool'] !== undefined).length, 7)
  assert.deepEqual(nodes(groups[1], q => q['data-action']).map(n => n.props['data-action']),
    ['page-view', 'page-island'])
  const head = region(host, 'head')
  assert.equal(one(head, 'data-action', 'undo').props.style.fontSize, 15)
  assert.equal(one(head, 'data-action', 'redo').props.style.fontSize, 15)
  for (const l of I18n.CODES) assert.ok(loadWeb('i18n/' + l).default['build.pages'], l)
})

// Cần soát kỹ #1 (T1 review P6): the language changed on the Island page, with text in the search box
test('a language change on the Island page keeps the page, its middle and the search text', () => {
  const host = hostOf()
  host.buildFind = host.buildFindQ = 'pot'
  EditPanel.openPage(host, 'island')
  I18n.setLang('vi', { persist: false })
  try {
    const mid = region(host, 'middle')
    assert.equal(EditPanel.page(host), 'island')
    assert.equal(nodes(mid, q => q['data-page'] === 'island').length, 1)
    assert.equal(nodes(mid, q => q['data-hint'] === 'island')[0].props.title, 'Đảo')
    // back to the tool: the box holds the text, searched in Vietnamese now
    EditPanel.openPage(host, 'island')
    const inv = region(host, 'middle')
    assert.equal(nodes(inv, q => q['data-find'] !== undefined)[0].props.value, 'pot')
    assert.equal(nodes(inv, q => q['data-group'] === '@find').length, 1)
  } finally {
    I18n.setLang('en', { persist: false })
  }
})

test('search in th, ja (half-width kana too) and zh; full-width Latin in en', () => {
  const ids = (l, q) => {
    I18n.setLang(l, { persist: false })
    const gs = EditInventory.groups({ doc: BASE.draft, events: [] })
    return EditInventory.find(gs, q).map(c => c.def.id)
  }
  try {
    assert.ok(ids('th', 'ต้นไม้').includes('pot'), 'th: a word with its tone mark')
    assert.ok(ids('th', 'โต๊ะทำงาน').includes('desk'))
    assert.ok(ids('ja', 'デスク').includes('desk'))
    assert.ok(ids('ja', 'ﾃﾞｽｸ').includes('desk'), 'ja: half-width')
    assert.ok(ids('ja', '植木').includes('pot'))
    assert.ok(ids('zh', '花盆').includes('pot'))
    assert.ok(ids('zh', '办公').includes('desk'))
    assert.ok(ids('en', 'ＤＥＳＫ').includes('desk'), 'en: full-width')
    assert.equal(EditInventory.norm('Đường'), 'duong', 'đ still d')
  } finally {
    I18n.setLang('en', { persist: false })
  }
})

test('an input method composing: the box shows the text, the search waits for compositionend', () => {
  I18n.setLang('ja', { persist: false })
  try {
    const host = hostOf()
    const box = () => nodes(EditInventory.panel(host), q => q['data-find'] !== undefined)[0]
    const results = () => nodes(EditInventory.panel(host), q => q['data-group'] === '@find').length
    box().props.onCompositionStart()
    box().props.onChange({ target: { value: 'でｓ' } })
    assert.equal(host.buildFind, 'でｓ')
    assert.equal(box().props.value, 'でｓ', 'shown as typed')
    assert.equal(results(), 0, 'not searched mid-composition')
    box().props.onCompositionEnd({ target: { value: 'デスク' } })
    assert.equal(host.buildFind, 'デスク')
    assert.equal(results(), 1)
    assert.ok(nodes(EditInventory.panel(host), q => q['data-d'] === 'desk').length >= 1)
    // typed on once the composition ended: searched at once
    box().props.onChange({ target: { value: '植木' } })
    assert.ok(nodes(EditInventory.panel(host), q => q['data-d'] === 'pot').length >= 1)
  } finally {
    I18n.setLang('en', { persist: false })
  }
})

// PO 01/12 (1): the panel always as tall as the stage; the head and the foot pinned, the middle filling the rest (its
// content from the top), the strip too when folded
test('the panel is as tall as the stage whatever the tool; the middle fills it, the content at its top', () => {
  const host = hostOf()
  for (const t of ['select', 'floor', 'zone', 'pan']) {
    host.buildDo({ type: 'tool', tool: t })
    const p = (host.buildUiKey = {}, EditPanel.panel(host))
    assert.equal(p.props.style.height, 'calc(100% - 20px)', t)
    assert.equal(nodes(p, q => q['data-row'] !== undefined)[0].props.style.flex, '1 1 auto', t)
    const scroll = nodes(one(p, 'data-panel', 'middle'), q => q['data-scroll'] !== undefined)[0]
    assert.equal(scroll.props.style.flex, '1 1 auto', t)
    assert.equal(scroll.props.style.justifyContent, undefined, 'from the top')
    assert.equal(one(p, 'data-panel', 'head').props.style.flex, '0 0 auto')
    assert.equal(one(p, 'data-panel', 'foot').props.style.flex, '0 0 auto')
  }
  host.buildPanelMin = true
  assert.equal(EditPanel.panel(host).props.style.height, 'calc(100% - 20px)', 'folded')
  // on any touch screen the rail's 8 px more widen the panel: the middle keeps its 340
  host.buildPanelMin = false
  host.anyCoarseMq = { matches: true }
  assert.equal((host.buildUiKey = {}, EditPanel.panel(host)).props.style.width, 392)
  assert.equal(EditPanel.pad(host), 392 + 20)
})

// PO 01/12 (2): a category's name breaks only at its spaces, never inside a word; a word too wide at 11 px, 10 px
test('the category column: names whole words, one step smaller where a word is too wide, in all 7 languages', () => {
  const host = hostOf()
  try {
    for (const l of I18n.CODES) {
      I18n.setLang(l, { persist: false })
      host.buildFind = host.buildFindQ = l === 'es' ? 'a' : ''
      host.invEl = null
      const tabs = nodes(EditInventory.panel(host), q => q.role === 'tab')
      assert.ok(tabs.length >= 6, l)
      for (const b of tabs) {
        const st = b.props.style, label = texts(b)
        assert.notEqual(st.overflowWrap, 'anywhere', l + ' ' + label)
        assert.ok(!['break-all', 'break-word'].includes(st.wordBreak), l + ' ' + label)
        // every word (Thai, Chinese and Japanese aside: the browser's own breaks) fits the 60 px inside at its size
        for (const w of label.split(/\s+/).filter(w => !/[฀-๿　-鿿]/.test(w))) {
          const px = [...w].reduce((n, ch) => n + (/[가-힣]/.test(ch) ? 1 : 0.6) * st.fontSize, 0)
          assert.ok(px <= 60 + 1e-9, `${l} "${w}" ${px} px at ${st.fontSize}`)
        }
      }
      const sizes = Object.fromEntries(tabs.map(b => [b.props['data-group'], b.props.style.fontSize]))
      if (l === 'en') assert.equal(sizes.scenery, 11, 'mountains: 9 letters, 59.4 px')
      if (l === 'es') assert.equal(sizes['@find'], 10, 'Resultados: 10 letters')
      if (l === 'ko') assert.ok(tabs.every(b => b.props.style.wordBreak === 'keep-all'))
    }
  } finally {
    I18n.setLang('en', { persist: false })
  }
})

// the sweep's tablet (R9 Task 5): the search box and the Birds row a finger's size on any touch screen
test('on any touch screen the search box and the Birds row are 44 px', async () => {
  const { readFileSync } = await import('node:fs')
  const css = readFileSync(new URL('../web/styles.css', import.meta.url), 'utf8')
  const coarse = css.slice(css.indexOf('@media (any-pointer: coarse)'))
  for (const sel of ["[data-section='panel'] input[data-find]", "[data-section='panel'] [data-check-row]"]) {
    const at = coarse.indexOf(sel + ' {')
    assert.ok(at >= 0, sel)
    assert.match(coarse.slice(at, coarse.indexOf('}', at)), /min-height: 44px;/, sel)
  }
  const host = hostOf()
  EditPanel.openPage(host, 'island')
  assert.equal(nodes(region(host, 'middle'), q => q['data-check-row'] === 'birds').length, 1)
})
