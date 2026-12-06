// The builder's keys and the panel's focus (GĐ4a fix wave: US-28 / G1, US-47 / G2). A checkbox or a radio in the panel
// (Raised floor) is no text field: R, T, Ctrl+Z, Esc still reach the builder while it has focus (only a text entry,
// a textarea, a select or an editable element keeps the keys), and Space on it is its own click, as on a button. A
// mouse press on the panel's or a dialog's buttons and checkboxes takes no focus (so Space then pans and never clicks
// that button again); a text field still takes it.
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
const { EditPanel } = loadWeb('edit-panel')
const { EditUi } = loadWeb('edit-ui')
const { EditState } = loadWeb('edit-state')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')

const host = () => {
  const done = []
  const o = Object.assign(Object.create(ClaudeOffice.prototype), {
    building: true,
    edit: { tool: 'select' },
    done,
    buildDo(a) {
      done.push(a)
    },
    buildHeld: () => false,
    buildCursor() {},
  })
  return o
}
const el = (tagName, more = {}) => ({ tagName, closest: () => null, ...more })
const key = (o, k, target, more = {}) => {
  const e = { key: k, target, prevented: false, preventDefault() { this.prevented = true }, ...more }
  o.buildKey(e, true)
  return e
}

test('US-28: the builder\'s keys work while a checkbox or a radio has focus; a text field keeps them', () => {
  for (const type of ['checkbox', 'radio']) {
    const o = host(), box = el('INPUT', { type })
    key(o, 't', box)
    key(o, 'z', box, { ctrlKey: true })
    key(o, 'r', box)
    key(o, 'Escape', box)
    assert.deepEqual(o.done.map(a => a.type + (a.tool ? ':' + a.tool : '')), ['tool:wall', 'undo', 'rotate', 'esc'], type)
  }
  for (const target of [el('INPUT', { type: 'text' }), el('INPUT', { type: 'search' }), el('INPUT', {}),
    el('TEXTAREA'), el('SELECT'), el('DIV', { isContentEditable: true })]) {
    const o = host()
    key(o, 't', target)
    key(o, 'Escape', target)
    assert.deepEqual(o.done, [], `${target.tagName} ${target.type}`)
  }
})

test('US-47: Space on a focused checkbox is its click (not a pan); on the island it pans', () => {
  const o = host(), box = el('INPUT', { type: 'checkbox' })
  box.closest = sel => (/input\[type="checkbox"\]/.test(sel) ? box : null)
  const e = key(o, ' ', box, { code: 'Space' })
  assert.equal(e.prevented, false)
  assert.ok(!o.buildSpace, 'no pan held')
  const g = key(o, ' ', el('CANVAS'), { code: 'Space' })
  assert.equal(g.prevented, true)
  assert.equal(o.buildSpace, true)
})

// R9 T1 review I1: the head's ⋮ menu is a <details>; Enter and Space on its <summary> open it (its own toggle), never
// the island's keyboard cursor or a pan, so A− and A+ in it are reached by the keyboard with the Select tool on
test('R9: Enter and Space on a focused <summary> are its own toggle, not the island\'s', () => {
  for (const [k, code] of [['Enter', 'Enter'], [' ', 'Space']]) {
    const o = host(), sum = el('SUMMARY')
    sum.closest = sel => (/(^|, )summary(,|$)/.test(sel) ? sum : null)
    const e = key(o, k, sum, { code })
    assert.equal(e.prevented, false, k)
    assert.ok(!o.buildSpace, 'no pan held')
    assert.ok(!o.done.some(a => /kcur|arrow/i.test(a.type)), `${k}: no keyboard cursor`)
  }
})

// the panel and a dialog: a mouse press on a button or a checkbox is kept from taking focus
const nodes = (n, pred, out = []) => {
  if (!n || typeof n !== 'object') return out
  if (Array.isArray(n)) return (n.forEach(k => nodes(k, pred, out)), out)
  if (n.props && pred(n.props)) out.push(n)
  ;(n.kids || []).forEach(k => nodes(k, pred, out))
  return out
}
const press = (root, target) => {
  const e = { button: 0, target, prevented: false, preventDefault() { this.prevented = true } }
  root.props.onMouseDown(e)
  return e.prevented
}

test('US-47 / G2: a mouse press on the panel\'s or a dialog\'s buttons takes no focus; a text field takes it', () => {
  const D = LayoutDefault.make()
  const rebuild = doc => {
    const built = LayoutBuild.build(doc, { events: [], own: true })
    return { built, issues: LayoutRules.check(doc, built, {}) }
  }
  const h = {
    building: true, agents: [], edit: EditState.init({ base: D, baseRev: 0, rebuild }),
    buildDo() {}, buildUi() {}, leaveBuild() {}, buildSay() {}, buildAnswer() {}, buildKeysShow() {},
  }
  const panel = EditPanel.panel(h)
  h.buildKeys = true
  const dialog = EditUi.dialog(h)
  for (const [name, root] of [['panel', panel], ['dialog', dialog]]) {
    assert.equal(typeof root.props.onMouseDown, 'function', name)
    const button = { tagName: 'BUTTON', closest: s => (/button/.test(s) ? button : null) }
    const check = { tagName: 'INPUT', type: 'checkbox', closest: s => (/checkbox/.test(s) ? check : null) }
    const text = { tagName: 'INPUT', type: 'text', closest: () => text }
    assert.equal(press(root, button), true, name + ': a button')
    assert.equal(press(root, check), true, name + ': a checkbox')
    assert.equal(press(root, text), false, name + ': a text field')
    assert.equal(press(root, { tagName: 'DIV', closest: () => null }), false, name + ': the panel\'s own ground')
  }
})
