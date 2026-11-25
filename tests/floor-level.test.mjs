// R7 (PO 2026-11-25): the Floor tool's Height row (Tự động / Phẳng / Nâng, web/edit-shell-ui.js floorRows): the brush's
// lv null / 0 / 1. A stroke at a level lays floor at it on bare lawn; next to a building of the other level it makes a
// building of both (LayoutOps.paintFloor's own rule, an explicit lv is laid as it is), which the check names.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })

const { EditShellUi } = loadWeb('edit-shell-ui')
const { EditState } = loadWeb('edit-state')
const { EditTools } = loadWeb('edit-tools')
const { EditText } = loadWeb('edit-text')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutRuns } = loadWeb('layout-runs')
const { LayoutOps } = loadWeb('layout-ops')
const { I18n, I18N_STRINGS: STRINGS } = loadWeb('i18n')
I18n.setLang('en', { persist: false })

// a text's width in columns: a CJK glyph two, a combining mark none (tests/text-fit.test.mjs cols)
const WIDE = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹯＀-｠￠-￦]/u
const cols = t => [...t].reduce((n, ch) => n + (/\p{M}/u.test(ch) ? 0 : WIDE.test(ch) ? 2 : 1), 0)

const DEFAULT = LayoutDefault.make()
const rebuild = (doc, prev) => {
  const built = LayoutBuild.build(doc, { events: [], own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, {}) }
}
const hostOf = () => {
  const host = {
    building: true, agents: [],
    edit: EditState.init({ base: DEFAULT, baseRev: 0, rebuild }),
    buildDo(a) { host.edit = EditState.reduce(host.edit, a) },
    buildAnswer() {}, buildUi() {}, leaveBuild() {}, buildSay() {},
  }
  return host
}
const nodes = (el, pred, out = []) => {
  if (!el || typeof el !== 'object') return out
  if (Array.isArray(el)) return (el.forEach(n => nodes(n, pred, out)), out)
  if (el.props && pred(el.props)) out.push(el)
  ;(el.kids || []).forEach(n => nodes(n, pred, out))
  return out
}
const chips = host => nodes(EditShellUi.options(host), p => p['data-floor-level'] !== undefined)
const chipOf = (host, k) => chips(host).find(c => c.props['data-floor-level'] === k)
const click = el => el.props.onClick()
const T = (x, y) => ({ x, y, z: 0 })
const cellsOf = doc => LayoutRuns.cells(doc.floors)

test('the Floor tool shows Height: three chips, Auto on at init, Auto / Flat / Raised in that order', () => {
  const host = hostOf()
  host.buildDo({ type: 'tool', tool: 'floor' })
  assert.deepEqual(chips(host).map(c => c.props['data-floor-level']), ['auto', 'flat', 'raised'])
  assert.deepEqual(chips(host).map(c => c.props['aria-pressed']), [true, false, false])
  assert.deepEqual(chips(host).map(c => c.kids.join('')), ['Auto', 'Flat', 'Raised'])
  for (const c of chips(host)) assert.ok(c.props.title && c.props.title.length > 10, 'a tooltip')
  assert.equal(host.edit.brush.floor.lv, null)
})

test('a click patches the brush: lv 1, 0, null; the chip on follows', () => {
  const host = hostOf()
  host.buildDo({ type: 'tool', tool: 'floor' })
  for (const [k, lv, on] of [['raised', 1, [false, false, true]], ['flat', 0, [false, true, false]],
    ['auto', null, [true, false, false]]]) {
    click(chipOf(host, k))
    assert.equal(host.edit.brush.floor.lv, lv, k)
    assert.deepEqual(chips(host).map(c => c.props['aria-pressed']), on, k)
  }
  assert.equal(EditTools.BRUSH.floor.lv, null, 'the default brush is not touched')
})

test('the chips are buttons (Tab and Enter) and the row hides while Erase is on', () => {
  const host = hostOf()
  host.buildDo({ type: 'tool', tool: 'floor' })
  assert.ok(chips(host).every(c => c.type === 'button'))
  click(chipOf(host, 'raised'))
  host.buildDo({ type: 'erase', on: true })
  assert.equal(chips(host).length, 0)
  host.buildDo({ type: 'erase', on: false })
  assert.equal(chips(host).length, 3)
  assert.equal(chipOf(host, 'raised').props['aria-pressed'], true, 'the level is kept')
})

// a blank island's w x h patch of lawn the stroke may take, and a stroke over it
const blank = LayoutOps.reset(DEFAULT, 'blank')
const stroke = (s, [x0, y0, x1, y1]) =>
  [
    { type: 'down', tile: T(x0, y0) },
    { type: 'move', tile: T(x1 - 1, y1 - 1) },
    { type: 'up' },
  ].reduce(EditState.reduce, s)
const start = lv => {
  let s = EditState.init({ base: blank, baseRev: 0, rebuild })
  s = EditState.reduce(s, { type: 'tool', tool: 'floor' })
  return EditState.reduce(s, { type: 'brush', patch: { floor: { lv } } })
}
const lvs = (doc, [x0, y0, x1, y1]) => {
  const m = cellsOf(doc), out = new Set()
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) out.add(m.get(`${x},${y}`)?.lv)
  return [...out]
}
const lawn = () => {
  const { minX, maxX, minY, maxY } = LayoutBuild.build(blank, { events: [], own: true }).island.bounds
  const whole = (doc, [x0, y0, x1, y1]) => lvs(doc, [x0, y0, x1, y1]).every(v => v !== undefined)
  for (let y = minY; y < maxY - 4; y++)
    for (let x = minX; x < maxX - 12; x++) {
      const a = stroke(start(null), [x, y, x + 4, y + 3])
      if (!a.past.length || !whole(a.draft, [x, y, x + 4, y + 3])) continue
      const b = stroke(a, [x + 6, y, x + 10, y + 3])
      if (b.past.length === 2 && whole(b.draft, [x + 6, y, x + 10, y + 3])) return [x, y]
    }
  throw new Error('no lawn')
}

test('Raised on bare lawn: a 4 x 3 floor of level 1; Flat: level 0; Auto: level 0 (as before)', () => {
  const [x, y] = lawn(), r = [x, y, x + 4, y + 3]
  for (const [lv, want] of [[1, 1], [0, 0], [null, 0]]) {
    const s = stroke(start(lv), r)
    assert.equal(s.past.length, 1, `lv ${lv}`)
    assert.deepEqual(lvs(s.draft, r), [want], `lv ${lv}`)
    assert.equal(s.built.shell.buildings.length, 1)
    assert.equal(s.built.shell.buildings[0].lv, want)
  }
})

test('Raised then Flat beside each other, apart: a raised building and a flat one', () => {
  const [x, y] = lawn(), a = [x, y, x + 4, y + 3], b = [x + 6, y, x + 10, y + 3]
  let s = stroke(start(1), a)
  s = EditState.reduce(s, { type: 'brush', patch: { floor: { lv: 0 } } })
  s = stroke(s, b)
  assert.deepEqual(lvs(s.draft, a), [1])
  assert.deepEqual(lvs(s.draft, b), [0])
  assert.deepEqual(s.built.shell.buildings.map(q => q.lv), [1, 0])
})

test('Auto next to a raised building takes its level (unchanged); Flat next to it: mixed, the check says so', () => {
  const [x, y] = lawn(), a = [x, y, x + 4, y + 3], side = [x + 4, y, x + 6, y + 3]
  const raised = stroke(start(1), a)
  const auto = stroke(EditState.reduce(raised, { type: 'brush', patch: { floor: { lv: null } } }), side)
  assert.deepEqual(lvs(auto.draft, side), [1])
  assert.deepEqual(auto.built.shell.buildings.map(q => q.lv), [1])
  const flat = stroke(EditState.reduce(raised, { type: 'brush', patch: { floor: { lv: 0 } } }), side)
  assert.equal(flat.past.length, 2, 'laid as asked')
  assert.deepEqual(flat.built.shell.buildings.map(q => q.lv), [-1])
  const q = flat.issues.find(i => i.code === 'building.levels')
  assert.ok(q, 'the check names it')
  assert.match(EditText.open(q), /one height/)
})

test('the 7 tables have the Height row, its three chips, their tooltips and the longer Floor hint', () => {
  const keys = ['build.floor.level', ...['auto', 'flat', 'raised'].flatMap(k => ['build.floor.level.' + k,
    'build.floor.level.' + k + '.tip'])]
  assert.equal(Object.keys(STRINGS).length, 7)
  for (const [lang, t] of Object.entries(STRINGS)) {
    for (const k of keys) assert.ok(t[k] && t[k].length, `${lang} ${k}`)
    assert.ok(t['build.building.hint'].length > t['build.building.raised'].length + 20, `${lang} hint`)
    // the chips fit the panel (340 px, a row wraps): each name 10 columns or fewer, the label 12
    for (const k of ['auto', 'flat', 'raised']) assert.ok(cols(t['build.floor.level.' + k]) <= 10, `${lang} ${k}`)
    assert.ok(cols(t['build.floor.level']) <= 12, `${lang} label`)
  }
  assert.equal(STRINGS.vi['build.floor.level'], 'Độ cao')
  assert.deepEqual(['auto', 'flat', 'raised'].map(k => STRINGS.vi['build.floor.level.' + k]), ['Tự động', 'Phẳng', 'Nâng'])
  assert.equal(STRINGS.vi['build.building.hint'],
    'Trỏ vào một toà để xem; kéo để lát sàn. Bấm vào sàn để ghim toà, rồi bật Nền nâng')
})
