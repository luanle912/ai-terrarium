// R9 Task 4, the Select tool picks a path run (docs/specs/2026-11-25-build-panel-b-design.md §4.4): a click on a path
// cell with no item there selects its run (the 4-connected cells of one style); the panel says "Path · Stone · M
// cells" with "Change style" and "Delete this run"; Delete erases it, Esc unselects it, one Undo brings it back; a
// click on an item still selects the item; the overlay outlines the run from edges worked out once.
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

const { EditPanel } = loadWeb('edit-panel')
const { EditState } = loadWeb('edit-state')
const { EditPick } = loadWeb('edit-pick')
const { EditOverlayShell } = loadWeb('edit-overlay-shell')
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
const rebuild = (doc, prev) => {
  const built = LayoutBuild.build(doc, { events: [], own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, {}) }
}
const t = (x, y) => ({ x, y, z: 0 })
const R = (s, a) => EditState.reduce(s, a)
const stroke = (s, a, b) => R(R(R(s, { type: 'down', tile: a }), { type: 'move', tile: b }), { type: 'up' })
// stone (12..15, 22) and (12, 23): one run of 5; gravel (12..13, 21) beside it: its own; stone (17, 22): its own
const PAINTED = (() => {
  let s = EditState.init({ base: LayoutDefault.make(), baseRev: 0, rebuild })
  s = R(s, { type: 'tool', tool: 'path' })
  s = stroke(s, t(12, 22), t(15, 22))
  s = stroke(s, t(12, 23), t(12, 23))
  s = stroke(s, t(17, 22), t(17, 22))
  s = R(s, { type: 'brush', patch: { path: { st: 'gravel' } } })
  s = stroke(s, t(12, 21), t(13, 21))
  assert.equal(s.status, null)
  return R(s, { type: 'tool', tool: 'select' })
})()
const RUN = [[12, 22], [13, 22], [14, 22], [15, 22], [12, 23]]
const click = (s, tile, id = null, o = {}) => R(R(s, { type: 'down', tile, id, ...o }), { type: 'up', ...o })
const cells = doc => {
  const at = EditPick.pathCells(doc)
  return [...at].map(([k, st]) => `${Math.floor(k / 65536)},${k % 65536}:${st}`).sort()
}
const hostOf = s => {
  const host = {
    building: true, agents: [], edit: s,
    buildDo(a) { host.edit = EditState.reduce(host.edit, a) },
    buildUi() { host.buildUiKey = {} }, leaveBuild() {}, buildSay() {}, buildAnswer() {}, buildKeysShow() {},
  }
  return host
}
const middle = host => ((host.buildUiKey = {}), nodes(EditPanel.panel(host), p => p['data-panel'] === 'middle')[0])

test('a Select click on a path cell with no item selects its run: 4-connected cells of one style', () => {
  const s = click(PAINTED, t(13, 22))
  assert.deepEqual(s.pathSel.path, RUN)
  assert.equal(s.pathSel.st, 'stone')
  assert.deepEqual(s.sel, [])
  // from any of its cells, the same run
  assert.deepEqual(click(PAINTED, t(12, 23)).pathSel.path, RUN)
  // the gravel beside it and the stone past the gap are runs of their own
  assert.deepEqual(click(PAINTED, t(13, 21)).pathSel.path, [[12, 21], [13, 21]])
  assert.deepEqual(click(PAINTED, t(17, 22)).pathSel.path, [[17, 22]])
  // the lawn: nothing; a box drag (not a click): nothing; Shift: nothing
  assert.equal(click(s, t(20, 20)).pathSel, null)
  const box = R(R(R(PAINTED, { type: 'down', tile: t(12, 22) }), { type: 'move', tile: t(13, 23) }), { type: 'up' })
  assert.ok(!box.pathSel)
  assert.ok(!click(PAINTED, t(13, 22), null, { shift: true }).pathSel)
})

test('the panel: "Path · Stone · 5 cells", Change style and Delete this run', () => {
  const host = hostOf(click(PAINTED, t(13, 22)))
  const m = middle(host)
  assert.equal(texts(nodes(m, p => p['data-path-run'] !== undefined)[0]), 'Path · Stone · 5 cells')
  const chips = nodes(m, p => p['data-path-style'] !== undefined)
  assert.deepEqual(chips.map(c => c.props['data-path-style']), ['stone', 'gravel', 'wood'])
  assert.deepEqual(chips.map(c => c.props['aria-pressed']), [true, false, false])
  assert.equal(nodes(m, p => p['data-action'] === 'delete-run').length, 1)
  assert.equal(nodes(m, p => p['data-section'] === 'inventory').length, 0, 'the run, not the inventory')
  // in Vietnamese
  I18n.setLang('vi', { persist: false })
  try {
    assert.equal(texts(nodes(middle(host), p => p['data-path-run'] !== undefined)[0]), 'Đường · Đá · 5 ô')
    const del = nodes(middle(host), p => p['data-action'] === 'delete-run')[0]
    assert.equal(texts(del), 'Xoá đoạn này')
  } finally {
    I18n.setLang('en', { persist: false })
  }
})

test('"Delete this run" erases its cells alone; one Undo brings them back, still selected', () => {
  const host = hostOf(click(PAINTED, t(13, 22)))
  const before = host.edit.draft,
    sel = host.edit.pathSel
  nodes(middle(host), p => p['data-action'] === 'delete-run')[0].props.onClick()
  const left = cells(host.edit.draft)
  assert.deepEqual(left, ['12,21:gravel', '13,21:gravel', '17,22:stone'])
  assert.equal(host.edit.pathSel, null)
  assert.equal(host.edit.past.length, PAINTED.past.length + 1, 'one command')
  host.buildDo({ type: 'undo' })
  assert.equal(host.edit.draft, before)
  assert.equal(host.edit.pathSel, sel, 'selected again')
  assert.ok(nodes(middle(host), p => p['data-path-run'] !== undefined).length, 'its panel again')
  host.buildDo({ type: 'redo' })
  assert.deepEqual(cells(host.edit.draft), left)
  assert.equal(host.edit.pathSel, null)
  // undone after leaving Select: the run is not selected under another tool
  host.buildDo({ type: 'tool', tool: 'path' })
  host.buildDo({ type: 'undo' })
  assert.equal(host.edit.draft, before)
  assert.equal(host.edit.pathSel, null)
})

// (T4 review 2: the gravel beside it joins the run, which is worked out again from its cells)
test('"Change style → Gravel" paints those cells alone, one command, the run kept in its new style', () => {
  const host = hostOf(click(PAINTED, t(13, 22)))
  const before = host.edit.draft
  nodes(middle(host), p => p['data-path-style'] === 'gravel')[0].props.onClick()
  assert.deepEqual(cells(host.edit.draft), [
    '12,21:gravel', '12,22:gravel', '12,23:gravel', '13,21:gravel', '13,22:gravel', '14,22:gravel', '15,22:gravel',
    '17,22:stone',
  ])
  assert.equal(host.edit.pathSel.st, 'gravel')
  assert.deepEqual(host.edit.pathSel.path, [[12, 21], [13, 21], [12, 22], [13, 22], [14, 22], [15, 22], [12, 23]])
  assert.equal(host.edit.past.length, PAINTED.past.length + 1)
  assert.equal(texts(nodes(middle(host), p => p['data-path-run'] !== undefined)[0]), 'Path · Gravel · 7 cells')
  // its own style again: nothing
  const s = host.edit
  host.buildDo({ type: 'pathStyle', st: 'gravel' })
  assert.equal(host.edit, s)
  host.buildDo({ type: 'undo' })
  assert.equal(host.edit.draft, before)
  assert.equal(host.edit.pathSel.st, 'stone')
})

test('Delete erases the run, Esc unselects it', () => {
  const s = click(PAINTED, t(13, 22))
  const del = R(s, { type: 'delete' })
  assert.deepEqual(cells(del.draft), ['12,21:gravel', '13,21:gravel', '17,22:stone'])
  const esc = R(s, { type: 'esc' })
  assert.equal(esc.pathSel, null)
  assert.equal(esc.draft, s.draft)
  assert.equal(esc.tool, 'select')
  // "← Inventory" does what Esc does
  const host = hostOf(s)
  nodes(middle(host), p => p['data-action'] === 'back')[0].props.onClick()
  assert.equal(host.edit.pathSel, null)
  // another tool, a pointer move: the run dropped; kept
  assert.equal(R(s, { type: 'tool', tool: 'floor' }).pathSel, null)
  assert.equal(R(s, { type: 'move', tile: t(3, 3) }).pathSel, s.pathSel)
})

test('a click on a cell holding an item still selects the item', () => {
  const bush = PAINTED.draft.items.find(it => it.d === 'bush' && it.x === 15 && it.y === 22)
  assert.ok(bush, 'a bush stands on the path')
  const s = click(PAINTED, t(15, 22), bush.id)
  assert.deepEqual(s.sel, [bush.id])
  assert.ok(!s.pathSel)
  // with a run selected: the item, the run dropped
  const r = click(click(PAINTED, t(13, 22)), t(15, 22), bush.id)
  assert.deepEqual(r.sel, [bush.id])
  assert.equal(r.pathSel, null)
})

test('the overlay outlines the run from edges worked out once at the click (nothing allocated per draw)', () => {
  const s = click(PAINTED, t(13, 22))
  const e = s.pathSel.edges
  assert.ok(e instanceof Int32Array)
  assert.equal(e.length, 12 * 3, 'the outline of 4 + 1 cells: 12 edges')
  const calls = { moveTo: 0, lineTo: 0, stroke: 0 }
  const ctx = new Proxy({}, {
    get: (o, k) => (k in calls ? () => calls[k]++ : o[k] ?? (() => {})),
    set: (o, k, v) => ((o[k] = v), true),
  })
  const raised = EditPick.raisedOf(s.built)
  EditOverlayShell.draw(ctx, s, raised)
  assert.deepEqual(calls, { moveTo: 12, lineTo: 12, stroke: 1 })
  assert.equal(ctx.strokeStyle, EditOverlayShell.PALETTE.selected)
  // the same record (the same edges) while the run stays: a pointer move, a redraw
  const moved = R(s, { type: 'move', tile: t(5, 5) })
  assert.equal(moved.pathSel.edges, e)
  // not drawn under another tool
  for (const k in calls) calls[k] = 0
  EditOverlayShell.draw(ctx, { ...s, tool: 'path' }, raised)
  assert.equal(calls.moveTo, 0)
})

// T4 review 3: a stroke over part of the selected run changes the draft: the run is dropped, never left stale
test('painting over part of a selected run drops it; a click then picks the run as it is now', () => {
  const { EditPathSel } = loadWeb('edit-path-sel')
  const s = click(PAINTED, t(13, 22))
  // the path tool's stroke (the tool changed: dropped already) ...
  let p = R(s, { type: 'tool', tool: 'path' })
  assert.equal(p.pathSel, null)
  p = R(p, { type: 'brush', patch: { path: { st: 'wood' } } })
  p = stroke(p, t(14, 22), t(15, 22))
  // ... and the rule itself: any draft change but undo or redo drops a run, whatever the tool
  assert.equal(EditPathSel.after(s, { type: 'up' }, { ...s, draft: p.draft }).pathSel, null)
  assert.equal(EditPathSel.after(s, { type: 'undo' }, { ...s, draft: p.draft }).pathSel, s.pathSel)
  // back on Select: the stone run is the three cells left
  const again = click(R(p, { type: 'tool', tool: 'select' }), t(13, 22))
  assert.deepEqual(again.pathSel.path, [[12, 22], [13, 22], [12, 23]])
  assert.equal(again.pathSel.st, 'stone')
})
