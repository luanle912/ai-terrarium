// EditState (web/edit-state.js, GĐ2 Task 12): the builder's reducer. A drag is one command: the ghost under the
// mouse is checked by LayoutRules.fits alone, the document is built once, on the drop. Undo by snapshots ({ draft, sel
// }, at most 200); a refused command (an OpError, a rule that rejects) leaves the draft as it was and says why.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { heavy } from '../tools/fixtures/heavy-layout.js'

const { EditState } = loadWeb('edit-state')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutRules } = loadWeb('layout-rules')

const BASE = LayoutDefault.make()
const BUILT = LayoutBuild.build(BASE)
// a fake rebuild: counts its calls, hands back the default's build (the reducer only passes it on), and the issues
// `rejects(doc)` asks for
function fake(rejects = () => []) {
  const r = (doc, prev) => {
    r.calls++
    r.prev = prev
    return { built: BUILT, issues: rejects(doc) }
  }
  r.calls = 0
  return r
}
const start = (rebuild = fake(), more = {}) =>
  EditState.init({ base: BASE, baseRev: 3, draft: null, events: [], rebuild, ...more })
const run = (s, ...actions) => actions.reduce(EditState.reduce, s)
const T = (x, y) => ({ x, y, z: 8 })

test('init builds once; the state has the shape the builder reads', () => {
  const rb = fake(),
    s = start(rb)
  assert.equal(rb.calls, 1)
  assert.equal(s.draft, BASE, 'no draft: the base')
  assert.deepEqual(
    { past: s.past, future: s.future, sel: s.sel, tool: s.tool, placing: s.placing, drag: s.drag, confirm: s.confirm },
    { past: [], future: [], sel: [], tool: 'select', placing: null, drag: null, confirm: null },
  )
  assert.deepEqual(s.view, { grid: true, light: 'auto' })
  assert.equal(s.dirty, false)
  assert.equal(s.built, BUILT)
  const d = { ...BASE, items: BASE.items.slice(1) }
  assert.equal(start(fake(), { draft: d }).draft, d, 'a saved draft is taken up')
})

test('30 moves in one drag build nothing; the drop builds once and is one command', () => {
  const rb = fake()
  let s = run(start(rb), { type: 'down', tile: T(1, 1), id: 'desk.0' })
  assert.deepEqual(s.sel, ['desk.0'])
  assert.equal(s.drag.kind, 'move')
  // over the office, then out onto the free lawn behind it
  for (let i = 0; i < 30; i++) s = EditState.reduce(s, { type: 'move', tile: T(1 + (i % 10), 1 + (i % 3)) })
  assert.equal(rb.calls, 1, 'only init built')
  s = run(s, { type: 'move', tile: T(3, -4) })
  assert.equal(s.drag.ok, true, JSON.stringify(s.drag.why))
  s = run(s, { type: 'up' })
  assert.equal(rb.calls, 2, 'the drop built once')
  assert.equal(rb.prev.built, BUILT, 'the build before is handed to the rebuild')
  assert.equal(s.drag, null)
  assert.equal(s.past.length, 1)
  assert.deepEqual(s.past[0], { draft: BASE, sel: ['desk.0'] })
  const d = s.draft.items.find(it => it.id === 'desk.0')
  assert.deepEqual([d.x, d.y], [3, -4])
  assert.equal(s.dirty, true)
})

test('a drop on a red cell, or where it started, leaves the draft the very same', () => {
  const rb = fake()
  let s = run(start(rb), { type: 'down', tile: T(1, 1), id: 'desk.0' }, { type: 'move', tile: T(5, 1) })
  assert.equal(s.drag.ok, false, 'on desk.1')
  assert.equal(s.drag.why.code, 'fit.overlap')
  const before = s.draft
  s = run(s, { type: 'up' })
  assert.equal(s.draft, before)
  assert.equal(s.past.length, 0)
  assert.equal(rb.calls, 1)
  const there = { type: 'move', tile: T(4, 4) },
    back = { type: 'move', tile: T(1, 1) }
  s = run(s, { type: 'down', tile: T(1, 1), id: 'desk.0' }, there, back)
  s = run(s, { type: 'up' })
  assert.equal(s.draft, before, 'no step, no command')
  assert.equal(rb.calls, 1)
})

test('a command the rules reject is not taken: draft and history stay, the reason is shown', () => {
  const rb = fake(doc => (doc === BASE ? [] : [{ code: 'reach.cut', cls: 'reject', id: null, key: 'rules.reach.cut' }]))
  const grab = { type: 'down', tile: T(1, 1), id: 'desk.0' }
  let s = run(start(rb), grab, { type: 'move', tile: T(3, -4) }, { type: 'up' })
  assert.equal(rb.calls, 2)
  assert.equal(s.draft, BASE)
  assert.equal(s.past.length, 0)
  assert.equal(s.status.code, 'reach.cut')
  assert.equal(s.built, BUILT)
  // an OpError is a status too, never thrown
  s = run(s, { type: 'down', tile: T(0, 7), id: 'door.exit' }, { type: 'move', tile: T(0, 8) }, { type: 'up' })
  assert.equal(s.draft, BASE)
  assert.ok(s.status && s.status.code, JSON.stringify(s.status))
})

test('250 commands keep the last 200; an undo then a new command drops the redo', () => {
  const rb = fake()
  let s = run(start(rb), { type: 'down', tile: T(1, 1), id: 'desk.0' }, { type: 'up' })
  assert.deepEqual(s.sel, ['desk.0'])
  const drafts = [s.draft],
    paint = i => ({ type: 'prop', patch: { c: [i % 3] } })
  for (let i = 0; i < 250; i++) drafts.push((s = EditState.reduce(s, paint(i))).draft)
  assert.equal(s.past.length, 200)
  assert.equal(s.past[0].draft, drafts[50], 'the oldest dropped')
  assert.equal(rb.calls, 251)
  s = run(s, { type: 'undo' }, { type: 'undo' })
  assert.equal(s.draft, drafts[248])
  assert.equal(s.future.length, 2)
  s = run(s, { type: 'redo' })
  assert.equal(s.draft, drafts[249])
  assert.equal(s.future.length, 1)
  s = run(s, paint(250))
  assert.deepEqual(s.future, [])
  assert.equal(s.past.length, 200)
})

test('undo brings the selection back with the draft', () => {
  let s = run(start(), { type: 'down', tile: T(1, 1), id: 'desk.0' }, { type: 'up' }, { type: 'dup' })
  const copy = s.sel
  assert.equal(copy.length, 1)
  assert.notEqual(copy[0], 'desk.0')
  assert.ok(s.draft.items.some(it => it.id === copy[0]))
  s = run(s, { type: 'delete' })
  assert.deepEqual(s.sel, [])
  assert.ok(!s.draft.items.some(it => it.id === copy[0]))
  s = run(s, { type: 'undo' })
  assert.deepEqual(s.sel, copy)
  s = run(s, { type: 'undo' })
  assert.deepEqual(s.sel, ['desk.0'])
  assert.equal(s.draft, BASE)
})

test('delete with nothing selected is no command', () => {
  const rb = fake()
  const s = run(start(rb), { type: 'delete' }, { type: 'flip' }, { type: 'dup' }, { type: 'prop', patch: { f: 1 } })
  assert.equal(s.draft, BASE)
  assert.equal(s.past.length, 0)
  assert.equal(rb.calls, 1)
})

test("reset('blank') changes the draft only on confirmYes; esc or confirmNo leave it", () => {
  const rb = fake()
  let s = run(start(rb), { type: 'reset', how: 'blank' })
  assert.equal(s.confirm, 'blank')
  assert.equal(s.draft, BASE)
  assert.equal(run(s, { type: 'confirmNo' }).draft, BASE)
  assert.equal(run(s, { type: 'esc' }).confirm, null)
  s = run(s, { type: 'confirmYes' })
  assert.equal(s.confirm, null)
  assert.equal(s.draft.items.length, LayoutDefault.blank(BASE.size).items.length)
  assert.equal(s.past.length, 1, 'one command, undoable')
  assert.equal(rb.calls, 2)
  s = run(s, { type: 'undo' })
  assert.equal(s.draft, BASE)
  // cancel: back to the base, the history gone
  s = run(s, { type: 'redo' }, { type: 'reset', how: 'cancel' }, { type: 'confirmYes' })
  assert.equal(s.draft, BASE)
  assert.deepEqual([s.past.length, s.future.length, s.dirty, s.closed], [0, 0, false, 'cancel'])
})

test('place: pick, ghost by fits, a drop adds and stays in place; R flips the ghost; esc goes back to select', () => {
  const rb = fake()
  let s = run(start(rb), { type: 'pick', d: 'pot' })
  assert.deepEqual([s.tool, s.placing.d, s.placing.f], ['place', 'pot', 0])
  s = run(s, { type: 'move', tile: T(1, 1) })
  assert.equal(s.placing.ok, false, 'on desk.0')
  s = run(s, { type: 'down', tile: T(1, 1) })
  assert.equal(s.draft, BASE, 'a red cell adds nothing')
  assert.equal(s.status.code, 'fit.overlap')
  s = run(s, { type: 'move', tile: T(0, 0) }, { type: 'down', tile: T(0, 0) })
  assert.equal(s.draft.items.length, BASE.items.length + 1)
  assert.equal(s.tool, 'place')
  assert.equal(rb.calls, 2)
  // R turns the ghost of what flips; a pot does not (no movable definition flips yet: Catalog's flip 'none')
  s = run(s, { type: 'flip' })
  assert.equal(s.placing.f, 0)
  s = run(s, { type: 'esc' })
  assert.deepEqual([s.tool, s.placing], ['select', null])
})

test('a box drag selects the items anchored in it; Shift adds to the selection; Shift-click toggles', () => {
  let s = run(start(), { type: 'down', tile: T(0, 0) }, { type: 'move', tile: T(6, 2) }, { type: 'up' })
  for (const id of ['desk.0', 'desk.1']) assert.ok(s.sel.includes(id), id)
  assert.ok(!s.sel.includes('desk.2'))
  s = run(s, { type: 'down', tile: T(1, 4), shift: true }, { type: 'move', tile: T(1, 4) }, { type: 'up', shift: true })
  assert.ok(s.sel.includes('desk.0') && s.sel.includes('desk.2'))
  s = run(s, { type: 'down', tile: T(1, 1), id: 'desk.0', shift: true })
  assert.ok(!s.sel.includes('desk.0'))
  assert.equal(s.drag, null)
  s = run(s, { type: 'esc' })
  assert.deepEqual(s.sel, [])
})

test('prop sets each selected item; view changes only the view', () => {
  let s = run(start(), { type: 'down', tile: T(1, 1), id: 'desk.0' }, { type: 'up' })
  s = run(s, { type: 'prop', patch: { c: [1] } })
  assert.deepEqual(s.draft.items.find(it => it.id === 'desk.0').c, [1])
  assert.equal(s.past.length, 1)
  const v = run(s, { type: 'view', patch: { light: 'night' } })
  assert.deepEqual(v.view, { grid: true, light: 'night' })
  assert.equal(v.draft, s.draft)
})

test('a mouse move while dragging costs well under 0.3 ms on heavy()', () => {
  const doc = heavy(),
    built = LayoutBuild.build(doc, { own: true }),
    rb = (d, prev) => ({ built, issues: [] })
  const desk = doc.items.find(it => it.d === 'desk')
  let s = EditState.init({ base: doc, baseRev: 1, draft: null, events: [], rebuild: rb })
  s = run(s, { type: 'down', tile: T(desk.x, desk.y), id: desk.id })
  const per = []
  for (let round = 0; round < 3; round++) {
    const t0 = performance.now()
    for (let i = 0; i < 300; i++) s = EditState.reduce(s, { type: 'move', tile: T(-3 + (i % 30), 5 + (i % 7)) })
    per.push((performance.now() - t0) / 300)
  }
  per.sort((a, b) => a - b)
  assert.ok(per[0] < 0.3, `${per.map(v => v.toFixed(4)).join(', ')} ms a move`)
  assert.ok(LayoutRules.fits, 'fits is what the ghost is checked by')
})

test('saved { draft } marks the state clean only while that draft is still the state\'s', () => {
  const grab = { type: 'down', tile: T(1, 1), id: 'desk.0' }
  let s = run(start(), grab, { type: 'up' }, { type: 'prop', patch: { c: [1] } })
  const sent = s.draft
  assert.equal(s.dirty, true)
  // the debounced save was sent, then another edit came before it answered
  s = run(s, { type: 'prop', patch: { c: [2] } })
  s = run(s, { type: 'saved', draft: sent })
  assert.equal(s.dirty, true, 'a newer edit stays dirty')
  s = run(s, { type: 'saved', draft: s.draft })
  assert.equal(s.dirty, false)
  assert.equal(run(s, { type: 'saved' }).dirty, false)
  s = run(s, { type: 'prop', patch: { c: [0] } }, { type: 'saved' })
  assert.equal(s.dirty, true, 'no draft named: nothing is clean')
})

test('hover: the fixed item under the pointer (lock) kept beside the movable one; the same hover is the same object', () => {
  const s = run(start(), { type: 'move', tile: T(27, 7), id: null, lock: 'stairs.east' })
  assert.deepEqual(s.hover, { tile: T(27, 7), id: null, lock: 'stairs.east' })
  assert.equal(EditState.reduce(s, { type: 'move', tile: T(27, 7), id: null, lock: 'stairs.east' }), s)
  const t = EditState.reduce(s, { type: 'move', tile: T(27, 7), id: 'pantry.rug' })
  assert.deepEqual(t.hover, { tile: T(27, 7), id: 'pantry.rug', lock: null })
})
