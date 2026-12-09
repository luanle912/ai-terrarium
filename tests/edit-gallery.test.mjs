// The template gallery (web/edit-gallery.js, its reducer web/edit-gallery-state.js; spec 2026-12-09 §3): a tier
// switch, a card per template (name, desks at this size, greyed with no layout of this size), Try as one command with
// a Keep / Back bar, Back being that command's undo.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadPresets } from './load-presets.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })

for (const c of ['office', 'pantry', 'outdoor', 'scenery', 'build', 'event']) loadWeb('catalog-' + c)
const { EditGallery } = loadWeb('edit-gallery')
const { EditState } = loadWeb('edit-state')
const { LayoutSeed } = loadWeb('layout-seed')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { PresetStore } = loadWeb('preset-store')
const { I18n } = loadWeb('i18n')
I18n.setLang('en', { persist: false })

const nodes = (el, pred, out = []) => {
  if (!el || typeof el !== 'object') return out
  if (Array.isArray(el)) return (el.forEach(n => nodes(n, pred, out)), out)
  if (el.props && pred(el.props)) out.push(el)
  ;(el.kids || []).forEach(n => nodes(n, pred, out))
  return out
}
const texts = el => nodes(el, () => true).flatMap(n => n.kids.filter(k => typeof k === 'string' || typeof k === 'number')).join(' ')
const act = (el, a) => nodes(el, p => p['data-action'] === a)
const rebuild = doc => {
  const built = LayoutBuild.build(doc)
  return { built, issues: LayoutRules.check(doc, built) }
}
const start = (size = 'm') => EditState.init({ base: LayoutSeed.dflt([], size), baseRev: 1, draft: null, events: [], rebuild })
// a host whose buildDo runs the reducer, as web/office-build.js does
const hostOf = s => {
  const host = { edit: s, ownMode: false }
  host.buildDo = a => (host.edit = EditState.reduce(host.edit, a))
  return host
}
const click = (host, a) => {
  const b = act(EditGallery.view(host, host.edit, false), a)
  assert.equal(b.length, 1, a)
  assert.notEqual(b[0].props.disabled, true, a + ' is on')
  b[0].props.onClick()
}

loadPresets()

test('Try then Back gives the island back exactly, and the bar goes', () => {
  const host = hostOf(start())
  const before = host.edit.draft
  click(host, 'preset-try-cafe')
  assert.ok(host.edit.draft.items.some(it => it.d === 'pastry-case'))
  assert.equal(act(EditGallery.view(host, host.edit, false), 'preset-back').length, 1, 'the bar shows')
  click(host, 'preset-back')
  assert.equal(host.edit.draft, before)
  assert.equal(act(EditGallery.view(host, host.edit, false), 'preset-back').length, 0)
})

test('Try, Keep, then Ctrl+Z gives the island back too', () => {
  const host = hostOf(start())
  const before = host.edit.draft
  click(host, 'preset-try-techlab')
  click(host, 'preset-keep')
  assert.equal(act(EditGallery.view(host, host.edit, false), 'preset-keep').length, 0)
  host.buildDo({ type: 'undo' })
  assert.equal(host.edit.draft, before)
})

test('another edit after Try closes the bar; Back no longer undoes anything', () => {
  const host = hostOf(start())
  click(host, 'preset-try-cafe')
  const d = host.edit.draft.items.find(it => it.d === 'desk')
  host.buildDo({ type: 'select', ids: [d.id] })
  host.buildDo({ type: 'delete' })
  const after = host.edit.draft
  assert.equal(act(EditGallery.view(host, host.edit, false), 'preset-back').length, 0)
  host.buildDo({ type: 'presetBack' })
  assert.equal(host.edit.draft, after)
})

test('the tier switch is what Try applies: shell has no desk', () => {
  const host = hostOf(start())
  click(host, 'tier-shell')
  const on = nodes(EditGallery.view(host, host.edit, false), p => p['aria-pressed'] === true)
  assert.deepEqual(on.map(n => n.props['data-action']), ['tier-shell'])
  click(host, 'preset-try-techlab')
  assert.equal(host.edit.draft.items.filter(it => it.d === 'desk').length, 0)
  assert.ok(host.edit.draft.floors.length > 0)
})

test('each card says its desks at this size', () => {
  const card = (size, id) => nodes(EditGallery.view(hostOf(start(size)), start(size), false), p => p['data-preset'] === id)[0]
  assert.match(texts(card('m', 'techlab')), /\b16 desks\b/)
  assert.match(texts(card('xs', 'techlab')), /\b4 desks\b/)
})

test('a template without this size is greyed with the sizes it has', () => {
  const sOnly = { ...PresetStore.get('cafe'), id: 'u-cafe-s', name: 'Mine', sizes: { s: PresetStore.layout('cafe', 's') } }
  PresetStore.use({ v: 1, islands: ['classic', 'cafe', 'u-cafe-s'], kits: [] }, [
    PresetStore.get('classic'),
    PresetStore.get('cafe'),
    sOnly,
  ])
  const host = hostOf(start('l'))
  const card = nodes(EditGallery.view(host, host.edit, false), p => p['data-preset'] === 'u-cafe-s')[0]
  assert.equal(act(card, 'preset-try-u-cafe-s')[0].props.disabled, true)
  assert.match(texts(card), /Mine/)
  assert.match(texts(card), /Small/)
  loadPresets()
})

test('before the templates load only classic can be tried; a failed load says so', () => {
  PresetStore.reset()
  const host = hostOf(start())
  const v = EditGallery.view(host, host.edit, false)
  assert.equal(act(v, 'preset-try-classic').length, 1)
  assert.equal(nodes(v, p => p['data-note'] === 'gallery-loading').length, 1)
  PresetStore.use({ v: 1, islands: [], kits: [] }, [])
  loadPresets()
})

test('busy turns every Try off', () => {
  const host = hostOf(start())
  for (const b of nodes(EditGallery.view(host, host.edit, true), p => /^preset-try-/.test(p['data-action'] || '')))
    assert.equal(b.props.disabled, true)
})

test('the kits list each shipped kit with its pieces; Place puts it down selected', () => {
  const host = hostOf(EditState.init({ base: LayoutSeed.dflt([], 'm', 'techlab', 'shell'), baseRev: 1, events: [], rebuild }))
  const v = EditGallery.kits(host, host.edit, false)
  const rows = nodes(v, p => typeof p['data-kit'] === 'string')
  assert.deepEqual(rows.map(r => r.props['data-kit']), PresetStore.list('kit').map(k => k.id))
  assert.match(texts(rows.find(r => r.props['data-kit'] === 'kit-garden')), /\b7 pieces\b/)
  const before = host.edit.draft.items.length
  const b = act(EditGallery.kits(host, host.edit, false), 'kit-place-kit-garden')[0]
  b.props.onClick()
  assert.equal(host.edit.draft.items.length, before + 7)
  assert.equal(host.edit.sel.length, 7)
  for (const x of nodes(EditGallery.kits(host, host.edit, true), p => /^kit-place-/.test(p['data-action'] || '')))
    assert.equal(x.props.disabled, true, 'busy')
})

// ---- the user's own (web/office-build-presets.js host methods, stubbed here) ----
const mineHost = (extra = {}) => {
  const host = hostOf(start())
  host.presetsMine = 'ok'
  host.calls = []
  for (const k of ['presetSave', 'presetDelete', 'presetExport', 'presetImport'])
    host[k] = (...a) => host.calls.push([k, ...a])
  return Object.assign(host, extra)
}
const minePreset = { v: 1, kind: 'island', id: 'u-mine', name: 'My island', sizes: { m: LayoutSeed.dflt([], 'm') } }

test('the local page offers Save as template, Save as kit and Import; saving reads the name typed', () => {
  const host = mineHost()
  const v = EditGallery.mine(host, host.edit, false)
  const input = nodes(v, p => p['data-input'] === 'preset-name')[0]
  let blurred = 0
  input.props.ref({ value: '  Đảo DS2 ', blur: () => blurred++ })
  act(v, 'preset-save-island')[0].props.onClick()
  assert.deepEqual(host.calls[0], ['presetSave', 'island', '  Đảo DS2 '])
  assert.equal(blurred, 1, 'the focus leaves the name box, so Ctrl+Z is the builder\'s again')
  assert.equal(act(v, 'preset-save-kit')[0].props.disabled, true, 'no selection: no kit')
  assert.equal(act(v, 'preset-import-file').length, 1)
  host.edit = { ...host.edit, sel: [host.edit.draft.items[0].id] }
  assert.notEqual(act(EditGallery.mine(host, host.edit, false), 'preset-save-kit')[0].props.disabled, true)
})

test('a saved template\'s card has Export and Delete; a shipped one has neither', () => {
  loadPresets()
  PresetStore.addMine(minePreset)
  const host = mineHost()
  const v = EditGallery.view(host, host.edit, false)
  const card = nodes(v, p => p['data-preset'] === 'u-mine')[0]
  assert.match(texts(card), /My island/)
  act(card, 'preset-export-u-mine')[0].props.onClick()
  act(card, 'preset-delete-u-mine')[0].props.onClick()
  assert.deepEqual(host.calls, [['presetExport', 'u-mine'], ['presetDelete', 'u-mine']])
  const shipped = nodes(v, p => p['data-preset'] === 'techlab')[0]
  assert.equal(act(shipped, 'preset-export-techlab').length + act(shipped, 'preset-delete-techlab').length, 0)
  loadPresets()
})

test('on the hub\'s owner page, or a server without the routes, no save, import, export or delete', () => {
  loadPresets()
  PresetStore.addMine(minePreset)
  for (const extra of [{ ownMode: true }, { presetsMine: 'off' }]) {
    const host = mineHost(extra)
    assert.equal(EditGallery.mine(host, host.edit, false), null)
    const v = EditGallery.view(host, host.edit, false)
    assert.equal(act(v, 'preset-delete-u-mine').length, 0)
  }
  loadPresets()
})
