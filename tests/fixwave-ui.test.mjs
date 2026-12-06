// GĐ4a fix wave, the builder's words and badges: US-33 the Clear all question says what stays (the lake, the mountain,
// the waterfall, the pagoda; the restroom goes, LayoutDefault.blank) in all 7 tables; G8 R / Rotate on a piece that does
// not rotate says why (the status line; the greyed Rotate button's tooltip); US-43 the Build button carries a badge while
// an event brings new pieces (the Event tab's dot: the same source); M1 the dialogs' buttons are a finger's size on a
// touch screen, as the panel's.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })

const { I18n } = loadWeb('i18n')
const { EditState } = loadWeb('edit-state')
const { EditPanel } = loadWeb('edit-panel')
const { EditProps } = loadWeb('edit-props')
const { EditUi } = loadWeb('edit-ui')
const { EditInventory } = loadWeb('edit-inventory')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { SceneLayout } = loadWeb('scene-layout')
I18n.setLang('en', { persist: false })

const nodes = (el, pred, out = []) => {
  if (!el || typeof el !== 'object') return out
  if (Array.isArray(el)) return (el.forEach(n => nodes(n, pred, out)), out)
  if (el.props && pred(el.props)) out.push(el)
  ;(el.kids || []).forEach(n => nodes(n, pred, out))
  return out
}
const texts = el => nodes(el, () => true).flatMap(n => n.kids.filter(k => typeof k === 'string')).join(' ')

// GĐ4b Task 3 (Q11, US-L6): Clear all takes the lake, the mountain, the waterfall and the pagoda too, and says so
test('US-33: Clear all names the lake, the mountain, the waterfall and the pagoda, and the restroom; all go', () => {
  const kept = LayoutDefault.blank('m').items.map(it => it.d).sort()
  assert.ok(!kept.includes('block.restroom'), 'blank() drops the restroom')
  for (const l of I18n.CODES) {
    I18n.setLang(l, { persist: false })
    const t = I18n.tr('build.clear.confirm').toLowerCase()
    for (const k of ['catalog.pavilion', 'catalog.scenery.falls'])
      assert.ok(t.includes(I18n.tr(k).toLowerCase()), `${l}: ${k}`)
  }
  I18n.setLang('en', { persist: false })
  assert.match(I18n.tr('build.clear.confirm'), /the restroom too/)
  assert.doesNotMatch(I18n.tr('build.clear.confirm'), /stay/)
  assert.deepEqual(kept, [], 'blank() keeps nothing')
})

const rebuild = doc => {
  const built = LayoutBuild.build(doc, { events: [], own: true })
  return { built, issues: LayoutRules.check(doc, built, {}) }
}
const D = LayoutDefault.make()
const host = s => ({ building: true, agents: [], edit: s, buildDo() {}, buildUi() {}, leaveBuild() {}, buildSay() {} })

test('G8: R on a piece that does not rotate says why; the greyed Rotate button says it too', () => {
  const R = { type: 'rotate', step: 1 }
  let s = EditState.init({ base: D, baseRev: 0, rebuild })
  // placing a tree (rot 1: a tree never turns; a desk does): R
  s = EditState.reduce(s, { type: 'pick', d: 'tree' })
  const r = EditState.reduce(s, R)
  assert.equal(r.status && r.status.code, 'rotate.none')
  assert.equal(r.placing.r, 0)
  const line = nodes(EditPanel.panel(host(r)), p => p.role === 'status')[0]
  assert.equal(texts(line), I18n.tr('build.rotate.none'))
  // a tree selected: R, and its panel's Rotate button
  s = EditState.reduce(EditState.reduce(s, { type: 'esc' }), { type: 'select', ids: ['tree.11.-12'] })
  const r2 = EditState.reduce(s, R)
  assert.equal(r2.status && r2.status.code, 'rotate.none')
  assert.equal(r2.draft, s.draft, 'nothing changed')
  const rot = nodes(EditProps.panel(host(s)), p => p['data-action'] === 'rotate')[0]
  assert.equal(rot.props.disabled, true)
  assert.equal(rot.props.title, I18n.tr('build.rotate.none'))
  // a piece that turns (the stairs): no such word
  const st = EditState.reduce(EditState.reduce(s, { type: 'esc' }), { type: 'pick', d: 'stairs' })
  const r3 = EditState.reduce(st, R)
  assert.equal(r3.placing.r, 1)
  assert.equal(r3.status, null)
})

test('US-43: the Build button has a badge while an event brings new pieces to the user\'s own island', () => {
  const h = { building: false, canBuild: () => true, enterBuild() {} }
  const B = SceneLayout.use(LayoutDefault.make(), true)
  SceneLayout.sceneFor(B.legacy, [])
  assert.equal(EditInventory.eventNew(), false)
  let b = EditUi.button(h)
  assert.equal(b.props['data-badge'], undefined)
  SceneLayout.sceneFor(B.legacy, ['christmas'])
  assert.equal(EditInventory.eventNew(), true, 'the Event tab\'s dot')
  b = EditUi.button(h)
  assert.equal(b.props['data-badge'], 'event')
  assert.ok(texts(b).includes('•'))
  assert.ok(b.props.title.includes(I18n.tr('build.event.badge')))
  // the default (not the user's own): the event's pieces stand by themselves, no badge
  const B0 = SceneLayout.use(LayoutDefault.make())
  SceneLayout.sceneFor(B0.legacy, ['christmas'])
  assert.equal(EditUi.button(h).props['data-badge'], undefined)
  SceneLayout.sceneFor(B0.legacy, [])
})

test('M1: a dialog\'s buttons are 36 px on a touch screen, as the panel\'s', () => {
  const css = readFileSync(new URL('../web/styles.css', import.meta.url), 'utf8')
  const coarse =
    /@media \(any-pointer: coarse\) \{[^}]*\}\s*(\/\*[^*]*\*\/\s*)?\[data-section='dialog'\] button \{([^}]*)\}/
  const m = coarse.exec(css)
  assert.ok(m, 'a rule for the dialogs\' buttons in the touch screen\'s block')
  assert.match(m[2], /min-height: 44px;\s*min-width: 44px/)
})
