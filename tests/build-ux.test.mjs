// The Build panel's UX pass (docs/specs/2026-12-07-build-panel-ux-design.md §4–§6): one piece selected shows its card
// with what it is (shelf, cells, ground, count, its limit group) and the inventory under it; a size change starts from
// an island template at that size (Office, AI Lab, Cafe) or empty, asked in the dialog, one undoable command; the
// Island page's template cards, Clear all apart; the Quick start card until dismissed and the Guide page.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })

const { EditPanel } = loadWeb('edit-panel')
const { EditUi } = loadWeb('edit-ui')
const { EditOnboard } = loadWeb('edit-onboard')
const { EditState } = loadWeb('edit-state')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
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
const DEFAULT = LayoutDefault.make()
const BASE = EditState.init({ base: DEFAULT, baseRev: 0, rebuild })
function hostOf(o = {}) {
  const host = {
    building: true, agents: [], renders: 0, edit: BASE, look: 'ux-' + Math.random(),
    buildDo(a) { host.edit = EditState.reduce(host.edit, a) },
    buildUi() { host.renders++; host.buildUiKey = {} }, leaveBuild() {}, buildSay() {}, buildAnswer() {},
    buildKeysShow() {}, ...o,
  }
  return host
}
const middle = host => ((host.buildUiKey = {}), one(EditPanel.panel(host), 'data-panel', 'middle'))

test('a desk selected: its card says shelf, cells, ground, count and its group; the inventory stays under it', () => {
  const host = hostOf()
  const desk = DEFAULT.items.find(it => it.d === 'desk')
  host.buildDo({ type: 'select', ids: [desk.id] })
  const mid = middle(host)
  const row = k => texts(one(mid, 'data-info-row', k))
  assert.equal(row('shelf'), 'Work · Indoor')
  assert.equal(row('size'), '2 × 2 cells')
  assert.equal(row('ground'), 'Floor or grass')
  const n = DEFAULT.items.filter(it => it.d === 'desk').length
  assert.equal(row('count'), `${n}/32 · Medium`)
  assert.match(row('limit'), new RegExp(`: ${n}/32$`))
  const sections = nodes(mid, p => p['data-section'] !== undefined).map(x => x.props['data-section'])
  assert.ok(sections.indexOf('item') >= 0 && sections.indexOf('item') < sections.indexOf('inventory'), sections)
  // a hung piece says so; two selected: no inventory under them
  const win = DEFAULT.items.find(it => it.d === 'wall.window')
  if (win) {
    host.buildDo({ type: 'select', ids: [win.id] })
    assert.equal(texts(one(middle(host), 'data-info-row', 'ground')), 'Hung on a wall')
  }
  host.buildDo({ type: 'select', ids: [desk.id, DEFAULT.items.filter(it => it.d === 'desk')[1].id] })
  assert.equal(nodes(middle(host), p => p['data-section'] === 'inventory').length, 0)
})

const run = (s, ...as) => as.reduce((q, a) => EditState.reduce(q, a), s)
const { LayoutPresets } = loadWeb('layout-presets')
const { EditTemplates } = loadWeb('edit-templates')
test('a size change starts from a template at that size (Office unless another is asked) or empty; one command', () => {
  const s = run(BASE, { type: 'reset', how: 'size', size: 'xs' })
  assert.equal(s.confirmStart, 'classic')
  const yes = run(s, { type: 'confirmYes' })
  assert.equal(yes.draft.size, 'xs')
  assert.ok(yes.draft.items.length > 20, 'the Tiny Office stands')
  assert.ok(yes.draft.floors.length > 0)
  assert.deepEqual(yes.issues.filter(q => q.cls === 'reject'), [])
  assert.equal(yes.past.length, BASE.past.length + 1, 'one command')
  assert.equal(run(yes, { type: 'undo' }).draft.size, 'm')
  // the cafe asked: the Small cafe, its pastry case in it
  const cafe = run(BASE, { type: 'reset', how: 'size', size: 's' }, { type: 'confirmStart', start: 'cafe' },
    { type: 'confirmYes' })
  assert.equal(cafe.draft.size, 's')
  assert.ok(cafe.draft.items.some(it => it.d === 'pastry-case'))
  // asked empty
  const blank = run(BASE, { type: 'reset', how: 'size', size: 's' }, { type: 'confirmStart', start: 'blank' },
    { type: 'confirmYes' })
  assert.deepEqual([blank.draft.size, blank.draft.items.length, blank.draft.floors.length], ['s', 0, 0])
  // Large has its templates too; an unknown start is Office ('default', the older word, too)
  const big = run(BASE, { type: 'reset', how: 'size', size: 'l', start: 'techlab' }, { type: 'confirmYes' })
  assert.deepEqual([big.draft.size, big.draft.items.some(it => it.d === 'gpu-cluster')], ['l', true])
  assert.equal(run(BASE, { type: 'reset', how: 'size', size: 'l', start: 'default' }).confirmStart, 'classic')
  assert.equal(run(s, { type: 'confirmStart', start: 'nope' }).confirmStart, 'classic')
  // no question open: confirmStart is nothing
  assert.equal(run(BASE, { type: 'confirmStart', start: 'blank' }), BASE)
})

test('the templates the panel shows are LayoutPresets\' own, in its order', () => {
  assert.deepEqual(EditTemplates.LIST.map(t => t.id), [...LayoutPresets.LIST])
  for (const t of EditTemplates.LIST) assert.ok(t.name() && t.note(), t.id)
})

test('the size dialog: the three templates and Empty as radios, Office checked; the ask follows', () => {
  const host = hostOf()
  host.buildDo({ type: 'reset', how: 'size', size: 'l' })
  const d = EditUi.dialog(host)
  const radios = nodes(d, p => p.role === 'radio')
  assert.deepEqual(radios.map(r => r.props['data-action']),
    ['start-classic', 'start-techlab', 'start-cafe', 'start-shinden', 'start-blank'])
  assert.deepEqual(radios.map(r => r.props['aria-checked']), [true, false, false, false, false])
  assert.match(texts(one(d, 'data-action', 'start-cafe')), /Cafe.*bakery/i)
  assert.match(texts(one(d, 'data-line', 'ask')), /replaced/)
  one(d, 'data-action', 'start-blank').props.onClick()
  assert.equal(host.edit.confirmStart, 'blank')
  assert.match(texts(one(EditUi.dialog(host), 'data-line', 'ask')), /floors and walls too/)
})

test('the Island page: a card per template, asked by name and size; no Back to default; Clear all apart in red', () => {
  const host = hostOf()
  EditPanel.openPage(host, 'island')
  const mid = middle(host)
  assert.equal(nodes(mid, p => p['data-action'] === 'reset-default').length, 0)
  assert.match(texts(one(mid, 'data-action', 'preset-techlab')), /AI Lab.*hardware lab/)
  one(mid, 'data-action', 'preset-cafe').props.onClick()
  assert.deepEqual([host.edit.confirm, host.edit.confirmPreset], ['preset', 'cafe'])
  assert.match(texts(one(EditUi.dialog(host), 'data-line', 'ask')), /Cafe Bistro template, Medium/)
  host.buildDo({ type: 'confirmYes' })
  assert.ok(host.edit.draft.items.some(it => it.d === 'pastry-case'))
  assert.equal(host.edit.draft.size, 'm')
  const danger = one(middle(host), 'data-part', 'danger')
  assert.equal(nodes(danger, p => p['data-action'] === 'clear').length, 1)
  // busy (saving): the cards soft off, aria-disabled and no click
  host.buildBusy = true
  const off = one(middle(host), 'data-action', 'preset-classic')
  assert.deepEqual([off.props['aria-disabled'], off.props.onClick], [true, undefined])
})

test('Quick start: shown until dismissed, kept in storage; a storage that throws closes it for the visit', () => {
  const m = new Map()
  const host = hostOf({ storage: { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) } })
  const card = one(middle(host), 'data-section', 'tour')
  assert.equal(nodes(card, p => p['data-step'] !== undefined).length, 4)
  one(card, 'data-action', 'tour-ok').props.onClick()
  assert.equal(m.get(EditOnboard.KEY), 'done')
  assert.ok(host.renders > 0)
  assert.equal(nodes(middle(host), p => p['data-section'] === 'tour').length, 0)
  // read back on the next page load
  assert.equal(EditOnboard.seen(hostOf({ storage: { getItem: k => m.get(k) ?? null } })), true)
  const bad = hostOf({ storage: { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } } })
  assert.equal(EditOnboard.seen(bad), false)
  assert.doesNotThrow(() => EditOnboard.dismiss(bad))
  assert.equal(EditOnboard.card(bad), null)
  // no storage at all: shown
  assert.notEqual(EditOnboard.card(hostOf({ storage: null })), null)
})

test('the Guide page: the four steps and the keys, from the rail any time', () => {
  const host = hostOf({ buildToured: true })
  EditPanel.openPage(host, 'help')
  assert.equal(EditPanel.page(host), 'help')
  const mid = middle(host)
  const page = one(mid, 'data-page', 'help')
  assert.equal(nodes(page, p => p['data-step'] !== undefined).length, 4)
  assert.ok(nodes(page, p => p['data-keys'] !== undefined).length === 1)
  assert.match(texts(page), /Ctrl\+D/)
  assert.equal(texts(one(mid, 'data-hint', 'help')), 'Guide')
})
