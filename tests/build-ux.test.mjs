// The Build panel's UX pass (docs/specs/2026-12-07-build-panel-ux-design.md §4–§6): one piece selected shows its card
// with what it is (shelf, cells, ground, count, its limit group) and the inventory under it; a size change starts from
// that size's default (Tiny, Small, Medium) or empty, asked in the dialog, one undoable command; Back to default names
// its size, Clear all stands apart; the Quick start card until dismissed (storage that throws too) and the Guide page.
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
test('a size change starts from that size\'s default unless asked empty; Large starts empty; one command', () => {
  const s = run(BASE, { type: 'reset', how: 'size', size: 'xs' })
  assert.equal(s.confirmStart, 'default')
  const yes = run(s, { type: 'confirmYes' })
  assert.equal(yes.draft.size, 'xs')
  assert.ok(yes.draft.items.length > 20, 'the Tiny default stands')
  assert.ok(yes.draft.floors.length > 0)
  assert.deepEqual(yes.issues.filter(q => q.cls === 'reject'), [])
  assert.equal(yes.past.length, BASE.past.length + 1, 'one command')
  const back = run(yes, { type: 'undo' })
  assert.equal(back.draft.size, 'm')
  // asked empty
  const blank = run(BASE, { type: 'reset', how: 'size', size: 's' }, { type: 'confirmStart', start: 'blank' },
    { type: 'confirmYes' })
  assert.equal(blank.draft.size, 's')
  assert.deepEqual([blank.draft.items.length, blank.draft.floors.length], [0, 0])
  // Large has no default: empty whatever is asked
  const l = run(BASE, { type: 'reset', how: 'size', size: 'l', start: 'default' })
  assert.equal(l.confirmStart, 'blank')
  assert.equal(run(l, { type: 'confirmStart', start: 'default' }).confirmStart, 'blank')
  const big = run(l, { type: 'confirmYes' })
  assert.deepEqual([big.draft.size, big.draft.items.length], ['l', 0])
  // no question open: confirmStart is nothing
  assert.equal(run(BASE, { type: 'confirmStart', start: 'blank' }), BASE)
})

test('the size dialog: two radios, the default checked; Large says it starts empty', () => {
  const host = hostOf()
  host.buildDo({ type: 'reset', how: 'size', size: 's' })
  const d = EditUi.dialog(host)
  const def = one(d, 'data-action', 'start-default'),
    blank = one(d, 'data-action', 'start-blank')
  assert.equal(def.props['aria-checked'], true)
  assert.equal(blank.props['aria-checked'], false)
  assert.match(texts(def), /Start from the Small default/)
  assert.match(texts(one(d, 'data-line', 'ask')), /replaced/)
  blank.props.onClick()
  assert.equal(host.edit.confirmStart, 'blank')
  assert.match(texts(one(EditUi.dialog(host), 'data-line', 'ask')), /floors and walls too/)
  host.buildDo({ type: 'confirmNo' })
  host.buildDo({ type: 'reset', how: 'size', size: 'l' })
  const dl = EditUi.dialog(host)
  assert.equal(nodes(dl, p => p.role === 'radio').length, 0)
  assert.match(texts(one(dl, 'data-line', 'no-default')), /Large island has no default/)
})

test('the Island page: Back to default names the size; Clear all in its own red box at the end', () => {
  const host = hostOf()
  EditPanel.openPage(host, 'island')
  const mid = middle(host)
  assert.equal(texts(one(mid, 'data-action', 'reset-default')), 'Back to default · Medium')
  const danger = one(mid, 'data-part', 'danger')
  assert.equal(nodes(danger, p => p['data-action'] === 'clear').length, 1)
  assert.equal(nodes(one(mid, 'data-part', 'reset'), p => p['data-action'] === 'clear').length, 0)
  const xs = hostOf({ edit: EditState.init({ base: LayoutDefault.make({ size: 'xs' }), baseRev: 0, rebuild }) })
  EditPanel.openPage(xs, 'island')
  assert.equal(texts(one(middle(xs), 'data-action', 'reset-default')), 'Back to default · Tiny')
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
