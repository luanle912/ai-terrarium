// R9 Task 3, the Build panel B's per-tool pages (docs/history.md#build-panel-b §4.2, §4.3): one hint
// line for every tool; Erase is the first swatch of the Style row (Grass ✕, Wall: Erase ✕), on with a click, off with
// any other style, Alt + drag still erases; the Floor page keeps Style, Colour, Height and the pinned building below;
// the Path page counts its runs and cells; a selected item has "← Inventory", which, like Esc, shows the inventory.
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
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

const { EditPanel } = loadWeb('edit-panel')
const { EditShellUi } = loadWeb('edit-shell-ui')
const { EditState } = loadWeb('edit-state')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { I18n, I18N_STRINGS: STRINGS } = loadWeb('i18n')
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
const rebuild = (doc, prev) => {
  const built = LayoutBuild.build(doc, { events: [], own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, {}) }
}
const BASE = EditState.init({ base: LayoutDefault.make(), baseRev: 0, rebuild })
const hostOf = () => {
  const host = {
    building: true, agents: [], edit: BASE,
    buildDo(a) { host.edit = EditState.reduce(host.edit, a) },
    buildUi() { host.buildUiKey = {} }, leaveBuild() {}, buildSay() {}, buildAnswer() {}, buildKeysShow() {},
  }
  return host
}
const middle = host => ((host.buildUiKey = {}), nodes(EditPanel.panel(host), p => p['data-panel'] === 'middle')[0])
const opts = host => EditShellUi.options(host)
const erasers = host => nodes(opts(host), p => p['data-action'] === 'erase')
const click = el => el.props.onClick()
const TOOLS = ['pan', 'select', 'floor', 'path', 'cover', 'wall', 'zone']

test('every tool has exactly one hint line, one fixed line', () => {
  const host = hostOf()
  for (const t of TOOLS) {
    host.buildDo({ type: 'tool', tool: t })
    const hints = nodes(middle(host), p => p['data-hint'] !== undefined)
    assert.equal(hints.length, 1, t)
    assert.equal(hints[0].props['data-hint'], t)
    assert.ok(hints[0].props.title.length > 10, t)
    assert.equal(hints[0].props.style.height, 16)
  }
})

test('Path, Flowers and Wall have no Erase chip: it is the first swatch of the Style row', () => {
  const host = hostOf()
  for (const [t, label] of [['floor', 'Grass ✕'], ['path', 'Grass ✕'], ['cover', 'Grass ✕'], ['wall', 'Erase ✕']]) {
    host.buildDo({ type: 'tool', tool: t })
    const e = erasers(host)
    assert.equal(e.length, 1, t)
    assert.equal(texts(e[0]), label, t)
    // the Style row's first control (Wall: after its Kind row)
    const row = nodes(opts(host), p => p.style && p.style.flexWrap === 'wrap')
      .find(r => nodes(r, p => p === e[0].props).length)
    assert.ok(texts(row).startsWith('Style'), t)
    assert.equal(nodes(row, p => p['data-action'] !== undefined)[0], e[0], t + ': first in the Style row')
  }
})

test('the erase swatch turns Erase on, any style swatch turns it off; the red dashed outline shows it', () => {
  const host = hostOf()
  const styles = { floor: 'data-floor-style', path: 'data-path-style', cover: 'data-cover-style',
    wall: 'data-wall-style' }
  const other = { floor: 'tile', path: 'gravel', cover: 'flower', wall: 'brick' }
  for (const t of ['floor', 'path', 'cover', 'wall']) {
    host.buildDo({ type: 'tool', tool: t })
    assert.equal(host.edit.erase, false, t)
    assert.equal(erasers(host)[0].props.style.outline, 'none')
    click(erasers(host)[0])
    assert.equal(host.edit.erase, true, t)
    click(erasers(host)[0])
    assert.equal(host.edit.erase, true, t + ': clicking again keeps it on')
    const e = erasers(host)[0]
    assert.equal(e.props['aria-pressed'], true)
    assert.match(e.props.style.outline, /dashed #ff6b6b/)
    const sw = nodes(opts(host), p => p[styles[t]] === other[t])[0]
    assert.equal(sw.props['aria-pressed'], false, t + ': the style is off while erasing')
    click(sw)
    assert.equal(host.edit.erase, false, t)
    assert.equal(nodes(opts(host), p => p[styles[t]] === other[t])[0].props['aria-pressed'], true, t)
    assert.equal(erasers(host)[0].props['aria-pressed'], false)
    assert.equal(erasers(host)[0].props.style.outline, 'none')
    assert.equal(host.edit.tool, t)
  }
  assert.equal(host.edit.brush.wall.st, 'brick')
})

test('Alt + drag still erases with Erase off', () => {
  const host = hostOf()
  host.buildDo({ type: 'tool', tool: 'path' })
  const tile = { x: 20, y: 20, z: 0 }
  host.buildDo({ type: 'down', tile, id: null, shift: false, edge: null, erase: true })
  assert.equal(host.edit.erase, false)
  assert.equal(host.edit.drag.erase, true)
  host.buildDo({ type: 'cancelDrag' })
  host.buildDo({ type: 'down', tile, id: null, shift: false, edge: null, erase: false })
  assert.equal(host.edit.drag.erase, false)
})

test('the Floor page: Style, Colour, Height, then the pinned building below', () => {
  const host = hostOf()
  host.buildDo({ type: 'tool', tool: 'floor' })
  const { grid, shell } = host.edit.built
  let pin = null
  for (let y = -40; y < 80 && !pin; y++)
    for (let x = -40; x < 80 && !pin; x++) if (grid.idx(x, y) >= 0 && shell.bld[grid.idx(x, y)] >= 0) pin = { x, y }
  assert.ok(pin, 'the default island has a building')
  host.edit = { ...host.edit, pin }
  const m = middle(host)
  const o = nodes(m, p => p['data-section'] === 'tool-options')[0]
  const rows = nodes(o, p => p.style && p.style.flexWrap === 'wrap')
    .map(r => texts(r).match(/^(Style|Colour|Height)/)[0])
  assert.deepEqual(rows, ['Style', 'Colour', 'Height'])
  const b = nodes(m, p => p['data-section'] === 'building')
  assert.equal(b.length, 1)
  const all = nodes(m, p => p['data-section'] === 'tool-options' || p['data-section'] === 'building')
  assert.deepEqual(all.map(n => n.props['data-section']), ['tool-options', 'building'], 'below the options')
})

test('the Path page counts runs (4-connected, one style) and cells, once per document change', () => {
  const host = hostOf()
  host.buildDo({ type: 'tool', tool: 'path' })
  const count = () => texts(nodes(opts(host), p => p['data-path-count'] !== undefined)[0])
  const doc = host.edit.draft
  const t = (id, y, x, n, st) => ({ id, k: 'tiles', y, x, n, st })
  host.edit = { ...host.edit, draft: { ...doc, paths: [] } }
  assert.equal(count(), 'On the island: 0 paths · 0 cells')
  const paths = [
    t('a', 0, 0, 3, 'stone'), t('b', 1, 2, 2, 'stone'), // one run of 5: (2,0) touches (2,1)
    t('c', 0, 4, 1, 'stone'), // a gap at x 3: its own
    t('d', 1, 0, 1, 'gravel'), // touches stone at (0,0) but another style: its own
    { id: 'tr', k: 'trail', pts: [[1, 1], [5, 5]] }, // the default's trails: not the user's tiles
  ]
  host.edit = { ...host.edit, draft: { ...doc, paths } }
  assert.equal(count(), 'On the island: 3 paths · 7 cells')
  assert.deepEqual(EditShellUi.pathStats(host.edit.draft), { runs: 3, cells: 7 })
  assert.equal(EditShellUi.pathStats(host.edit.draft), EditShellUi.pathStats(host.edit.draft), 'cached per paths array')
  // not on the other pages
  host.buildDo({ type: 'tool', tool: 'cover' })
  assert.equal(nodes(opts(host), p => p['data-path-count'] !== undefined).length, 0)
})

test('a selected item: "← Inventory" at the top; it and Esc deselect and show the inventory', () => {
  const host = hostOf()
  const id = host.edit.draft.items.find(it => it.d === 'desk').id
  host.buildDo({ type: 'select', ids: [id] })
  let m = middle(host)
  const back = nodes(m, p => p['data-action'] === 'back')
  assert.equal(back.length, 1)
  assert.equal(texts(back[0]), '← Inventory')
  // (the card first, the inventory kept under it since spec 2026-12-07 §4)
  assert.equal(nodes(m, p => p['data-find'] !== undefined).length, 1, 'the properties, the inventory under them')
  // (first in the properties' panel)
  const sec = nodes(m, p => p['data-section'] === 'item')[0]
  assert.equal(sec.kids[0], back[0])
  click(back[0])
  assert.deepEqual(host.edit.sel, [])
  m = middle(host)
  assert.equal(nodes(m, p => p['data-action'] === 'back').length, 0)
  assert.equal(nodes(m, p => p['data-find'] !== undefined).length, 1, 'the inventory is back')
  // Esc does the same
  host.buildDo({ type: 'select', ids: [id] })
  host.buildDo({ type: 'esc' })
  assert.deepEqual(host.edit.sel, [])
})

test('the new strings are in all 7 tables, as literal keys', () => {
  for (const k of ['build.back', 'build.path.onIsland'])
    for (const l of ['en', 'vi', 'es', 'ja', 'ko', 'th', 'zh']) {
      const src = readFileSync(new URL(`../web/i18n/${l}.js`, import.meta.url), 'utf8')
      assert.ok(src.includes(`"${k}":`), `${l} ${k}`)
    }
  for (const f of ['edit-props', 'edit-shell-ui']) {
    const src = readFileSync(new URL(`../web/${f}.js`, import.meta.url), 'utf8')
    assert.match(src, /tr\('build\.(back|path\.onIsland)'/)
  }
  assert.ok(STRINGS)
})
