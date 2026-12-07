// GĐ5 fix wave FW5, the lakes and the animals (.superpowers/sdd/2026-11-24-island-builder-gd5-plan/po-fixwave.md, FW5;
// qa-report.md B5, B11, B12, B18):
//   - B5: a lake dragged so that the falls it carries would pour onto the land (its +y side, +x flipped, not the sea)
//     is refused: the ghost red, the status saying why (falls.carried); a drag that keeps it over the sea still fits
//   - B12: Ctrl+D copies a lake's switches (o); a copy is never put where it spills into the sea or where a falls of
//     it lands inland: the nearest step clear of that, else refused with a message
//   - B11: Clear all and a size change keep the animals' switches by one path: the dogs and the birds as they were,
//     the bears off when no igloo stands
//   - B18: the README says what the panel says of a lake meeting the sea on its east side (a waterfall, then R)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.document ??= { documentElement: {} }
const { I18n, tr } = loadWeb('i18n')
I18n.setLang('en', { persist: false })
const { EditState } = loadWeb('edit-state')
const { EditText } = loadWeb('edit-text')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutOps } = loadWeb('layout-ops')
const { LayoutReach } = loadWeb('layout-reach')
const { LayoutRules } = loadWeb('layout-rules')

const rebuild = (doc, prev) => {
  const built = LayoutBuild.build(doc, { own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, { before: prev ? LayoutReach.of(prev.built) : null }) }
}
const stateOf = doc => EditState.init({ base: doc, baseRev: 0, rebuild })
const reduce = (s, ...actions) => actions.reduce((q, a) => EditState.reduce(q, a), s)
const tile = (x, y) => ({ x, y, z: 0 })
const drag = (s, id, [x, y], [dx, dy]) => {
  s = reduce(s, { type: 'down', tile: tile(x, y), id })
  const n = Math.max(Math.abs(dx), Math.abs(dy))
  for (let i = 1; i <= n; i++)
    s = reduce(s, { type: 'move', tile: tile(x + Math.round((dx * i) / n), y + Math.round((dy * i) / n)), id })
  return s
}
const item = (doc, id) => doc.items.find(it => it.id === id)
// a cell of the default lake's water (row 8, column 3 of its mask)
const WATER = [3, 8]

// QA's island (B5): the medium island cleared, a large lake at (28, 14), its falls at its sea edge (41, 24, R)
function qaLake() {
  let doc = LayoutOps.reset(LayoutDefault.make(), 'blank')
  doc = LayoutOps.addItem(doc, { d: 'scenery.lake.l', x: 28, y: 14 }).doc
  const lake = doc.items.at(-1).id
  doc = LayoutOps.addItem(doc, { d: 'scenery.falls', x: 41, y: 24, f: 1 }).doc
  return { doc, lake, falls: doc.items.at(-1).id }
}

test('B5: a lake drag that would land its falls inland is refused, red, and the status says why', () => {
  const { doc, lake, falls } = qaLake()
  const s0 = stateOf(doc)
  assert.deepEqual(s0.issues.filter(q => q.cls !== 'warn').map(q => q.code), [], 'QA\'s island is sound')
  const it = item(doc, lake)
  const s = drag(s0, lake, [it.x + WATER[0], it.y + WATER[1]], [-1, -8])
  assert.equal(s.drag.ok, false, 'the ghost is red')
  assert.equal(s.drag.why.code, 'falls.carried')
  const text = EditText.issue(s.drag.why)
  assert.equal(text, tr('rules.falls.carried'))
  assert.notEqual(text, tr('build.refused'))
  // the drop does nothing
  const up = reduce(s, { type: 'up' })
  assert.equal(up.draft, s.draft)
  assert.deepEqual(item(up.draft, falls), item(doc, falls))
})

// FW5 fix round 1 (review F1): the lake and its falls selected together (Shift-click, a box) are no way round it
test('B5: a lake and its falls selected together, dragged so the falls lands inland: red, the drop does nothing', () => {
  const { doc, lake, falls } = qaLake()
  const it = item(doc, lake)
  let s = reduce(stateOf(doc), { type: 'select', ids: [lake, falls] })
  assert.deepEqual(s.sel, [lake, falls])
  s = drag(s, lake, [it.x + WATER[0], it.y + WATER[1]], [-1, -8])
  assert.deepEqual(s.drag.ids, [lake, falls], 'both are dragged, the falls as a selected piece, not a rider')
  assert.equal(s.drag.ok, false, 'the ghost is red')
  assert.equal(s.drag.why.code, 'falls.carried')
  const up = reduce(s, { type: 'up' })
  assert.equal(up.draft, s.draft, 'the drop does nothing')
  // together a cell west (the falls still over the sea): green, one command
  const ok = reduce(drag(reduce(stateOf(doc), { type: 'select', ids: [lake, falls] }), lake,
    [it.x + WATER[0], it.y + WATER[1]], [0, 1]), { type: 'up' })
  assert.equal(ok.past.length, 1, 'a move keeping it over the sea goes through')
})

// FW5 review N1 (GĐ5 Task 14): the falls selected with another piece, not its lake, dragged off the island's edge: refused
// as before, the status saying a falls' own rule (falls.shore), not to move the lake (falls.carried)
test('B5 N1: a falls dragged with a piece other than its lake, inland: red, its own rule said', () => {
  const { doc, lake, falls } = qaLake()
  const d = LayoutOps.addItem(doc, { d: 'tree', x: 10, y: 4 }).doc, tree = d.items.at(-1).id
  const fl = item(d, falls)
  let s = reduce(stateOf(d), { type: 'select', ids: [falls, tree] })
  s = drag(s, falls, [fl.x, fl.y], [-1, -8])
  assert.deepEqual(s.drag.ids, [falls, tree])
  assert.equal(s.drag.ok, false, 'the ghost is red')
  assert.equal(s.drag.why.code, 'falls.shore')
  assert.equal(EditText.issue(s.drag.why), tr('rules.falls.shore'))
  assert.equal(reduce(s, { type: 'up' }).draft, s.draft, 'the drop does nothing')
  // its lake among those selected: the lake's message, as before
  let t = reduce(stateOf(d), { type: 'select', ids: [lake, falls, tree] })
  t = drag(t, falls, [fl.x, fl.y], [-1, -8])
  assert.equal(t.drag.why.code, 'falls.carried')
})

test('B5: a lake drag that keeps its falls over the sea still fits, and every one that fits keeps it so', () => {
  const { doc, lake, falls } = qaLake()
  const it = item(doc, lake),
    fl = item(doc, falls)
  const land = LayoutBuild.build(doc, { own: true }).island.cells
  let fit = 0
  for (const d of [[0, 1], [1, 0], [0, -1], [1, 1], [0, 2], [-1, 1]]) {
    const s = drag(stateOf(doc), lake, [it.x + WATER[0], it.y + WATER[1]], d)
    const x = fl.x + d[0], y = fl.y + d[1], past = fl.f ? x + 1 + ',' + y : x + ',' + (y + 1)
    if (s.drag.ok) fit++
    if (s.drag.ok) assert.ok(!land.has(past), `${d}: green, so its falls pours over the sea`)
    else if (!land.has(past)) assert.notEqual(s.drag.why.code, 'falls.carried', `${d}`)
  }
  assert.ok(fit > 0, 'some drag fits')
})

test('B12: Ctrl+D copies a lake with its switches', () => {
  let doc = LayoutOps.reset(LayoutDefault.make(), 'blank')
  doc = LayoutOps.addItem(doc, { d: 'scenery.lake.s', x: 18, y: 12 }).doc
  const id = doc.items[doc.items.length - 1].id
  doc = LayoutOps.setItem(doc, id, { o: { ducks: false, fish: false, weed: false, lotus: false } })
  let s = reduce(stateOf(doc), { type: 'select', ids: [id] })
  s = reduce(s, { type: 'dup' })
  assert.equal(s.draft.items.length, doc.items.length + 1, s.status && JSON.stringify(s.status))
  const copy = s.draft.items[s.draft.items.length - 1]
  assert.equal(copy.d, 'scenery.lake.s')
  assert.deepEqual(copy.o, { ducks: false, fish: false, weed: false, lotus: false })
  // (the op itself, too)
  const out = LayoutOps.duplicate(doc, [id], 0, 8)
  assert.deepEqual(out.doc.items.at(-1).o, { ducks: false, fish: false, weed: false, lotus: false })
})

test('B12: a lake copy never lands where it spills into the sea or carries a falls inland', () => {
  // each one's first step east (small) or south (large) would put its copy over the sea's edge (before the fix: there)
  for (const [size, d, x, y] of [
    ['s', 'scenery.lake.s', 20, 6],
    ['s', 'scenery.lake.s', 20, 12],
    ['l', 'scenery.lake.l', 20, 6],
    ['l', 'scenery.lake.s', 38, 3],
  ]) {
    const doc = LayoutOps.addItem(LayoutDefault.blank(size), { d, x, y }).doc
    const id = doc.items.at(-1).id
    const s = reduce(stateOf(doc), { type: 'select', ids: [id] }, { type: 'dup' })
    if (s.draft.items.length === doc.items.length) {
      assert.ok(s.status && s.status.issue, `${size} ${d} at ${x},${y}: refused with a message`)
      assert.notEqual(EditText.issue(s.status.issue), tr('build.refused'))
      continue
    }
    const copy = s.draft.items.at(-1).id
    const bad = s.issues.filter(q => q.id === copy && (q.code === 'lake.spill' || q.code === 'falls.shore'))
    assert.deepEqual(bad, [], `${size} ${d} at ${x},${y}: its copy spills`)
  }
})

// (fix round 1, F4: on a case that spilled before the fix) the small island's lake.s at (20, 6): its first step east
// (28, 6) puts the copy over the sea's edge (lake.spill: where it landed before); the copy goes to the next step of
// the ring that does not, and carries no spill
test('B12: a copy that would spill is put at the nearest step that does not', () => {
  const doc = LayoutOps.addItem(LayoutDefault.blank('s'), { d: 'scenery.lake.s', x: 20, y: 6 }).doc
  const id = doc.items.at(-1).id
  // the first step spills
  const first = LayoutOps.duplicate(doc, [id], 8, 0)
  const b = LayoutBuild.build(first.doc, { own: true })
  assert.ok(LayoutRules.check(first.doc, b, {}).some(q => q.id === first.ids[0] && q.code === 'lake.spill'),
    'the first step east spills (the case)')
  const s = reduce(stateOf(doc), { type: 'select', ids: [id] }, { type: 'dup' })
  assert.equal(s.draft.items.length, doc.items.length + 1, 'a copy is put down')
  const copy = s.draft.items.at(-1)
  assert.notDeepEqual([copy.x, copy.y], [28, 6], 'not at the step that spills')
  assert.deepEqual([copy.x, copy.y], [20, 14], 'the next step of the ring: south')
  assert.deepEqual(s.issues.filter(q => q.id === copy.id && (q.code === 'lake.spill' || q.code === 'falls.shore')), [])
})

test('B11: Clear all and a size change keep the dogs and the birds, the bears off with no igloo, one path', () => {
  const doc = LayoutDefault.make()
  assert.deepEqual(doc.critters, { dogs: 3, bears: 2, birds: true })
  const blank = LayoutOps.reset(doc, 'blank'),
    big = LayoutOps.resize(doc, 'l')
  assert.deepEqual(blank.critters, { dogs: 3, bears: 0, birds: true }, 'Clear all')
  assert.deepEqual(big.critters, { dogs: 3, bears: 0, birds: true }, 'a size change')
  const few = LayoutOps.setCritters(doc, { dogs: 1, birds: false })
  assert.deepEqual(LayoutOps.reset(few, 'blank').critters, { dogs: 1, bears: 0, birds: false })
  assert.deepEqual(LayoutOps.resize(few, 's').critters, { dogs: 1, bears: 0, birds: false })
  assert.equal(typeof LayoutOps.keptCritters, 'function', 'one path for both')
  // an igloo standing keeps the bears (a document that has one)
  const withIgloo = { ...LayoutOps.reset(doc, 'blank'), items: [{ id: 'igloo', d: 'igloo', x: 7, y: -10 }] }
  assert.deepEqual(LayoutOps.keptCritters(doc, withIgloo), { dogs: 3, bears: 2, birds: true })
  // back to default is the default's own animals
  assert.deepEqual(LayoutOps.reset(few, 'default').critters, doc.critters)
})

test('B18: the README says a lake meeting the sea on its east side takes a waterfall and R, as the panel does', () => {
  const md = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  assert.doesNotMatch(md, /east side has to move/)
  assert.match(md, /east side[^.]*waterfall[^.]*\*\*R\*\*/)
  assert.match(tr('rules.lake.spill.east'), /R/)
})
