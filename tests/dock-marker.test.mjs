// PO 01/12/2026: in Build the boat dock's marker (web/edit-overlay.js, built.landing) showed whatever the tool or tab.
// It shows only when it helps; the page's side of that: EditPanelFrame.places(host), handed to the overlay's draw,
// says whether the panel shows the inventory on the places (its Places tab, or a search whose results hold a place),
// open and not folded, no page over it, nothing selected. The overlay's side (a ghost near the dock, a fit.dock
// listed, the key) is tests/edit-overlay.test.mjs's "the dock's marker". Out of Build the overlay is hidden.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })

const { EditPanelFrame } = loadWeb('edit-panel-frame')
const { EditInventory } = loadWeb('edit-inventory')
const { EditState } = loadWeb('edit-state')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { CatalogNames } = loadWeb('catalog-names')
const { I18n } = loadWeb('i18n')
I18n.setLang('vi', { persist: false })

const rebuild = (doc, prev) => {
  const built = LayoutBuild.build(doc, { events: [], own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, {}) }
}
const BASE = EditState.init({ base: LayoutDefault.make(), baseRev: 0, rebuild })
const hostOf = o => ({ building: true, edit: BASE, buildTab: 'office', buildFind: '', buildPage: null, ...o })

test('the Places tab open: places; the Office tab (the first), another tab: none', () => {
  assert.equal(EditPanelFrame.places(hostOf({ buildTab: 'block' })), true)
  assert.equal(EditPanelFrame.places(hostOf({ buildTab: 'office' })), false)
  assert.equal(EditPanelFrame.places(hostOf({ buildTab: undefined })), false, 'none chosen: the first, Office')
  for (const t of ['pantry', 'outdoor', 'scenery', 'build']) assert.equal(EditPanelFrame.places(hostOf({ buildTab: t })), false)
  // placing a kennel from it: still the inventory on Places
  const placing = EditState.reduce(BASE, { type: 'pick', d: 'block.kennel' })
  assert.equal(EditPanelFrame.places(hostOf({ buildTab: 'block', edit: placing })), true)
})

test('the search ("Kết quả"): a place among its results: places, whatever the tab; none: no', () => {
  const kennel = CatalogNames.name('block.kennel'),
    tree = CatalogNames.name('tree')
  assert.equal(EditPanelFrame.places(hostOf({ buildTab: 'office', buildFind: kennel })), true, kennel)
  assert.equal(EditPanelFrame.places(hostOf({ buildTab: 'block', buildFind: tree })), false, tree)
  assert.equal(EditPanelFrame.places(hostOf({ buildTab: 'block', buildFind: 'zzzz' })), false, 'no result')
  // (while an input method composes, the text searched is the one before it began: EditInventory's queryOf)
  const ime = hostOf({ buildTab: 'office', buildFind: kennel + 'x', buildFindIme: true, buildFindQ: kennel })
  assert.equal(EditInventory.onPlaces(ime), true)
})

test('not shown: folded, a page open, a piece selected, the Floor or Zone tool, out of Build', () => {
  const on = { buildTab: 'block' }
  assert.equal(EditPanelFrame.places(hostOf({ ...on, buildPanelMin: true })), false, 'folded')
  const page = hostOf(on)
  page.buildPage = { p: 'view', at: 'select|' }
  assert.equal(EditPanelFrame.places(page), false, 'the View page')
  const sel = EditState.reduce(BASE, { type: 'select', ids: ['kennel.0'] })
  assert.equal(EditPanelFrame.places(hostOf({ ...on, edit: sel })), false, 'a kennel selected')
  for (const tool of ['floor', 'zone']) {
    const s = EditState.reduce(BASE, { type: 'tool', tool })
    assert.equal(EditPanelFrame.places(hostOf({ ...on, edit: s })), false, tool)
  }
  assert.equal(EditPanelFrame.places(hostOf({ ...on, building: false })), false, 'out of Build')
  assert.equal(EditPanelFrame.places(hostOf({ ...on, edit: null })), false, 'no state')
})
