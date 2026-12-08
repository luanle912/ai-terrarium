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
  assert.deepEqual(s.view, { grid: true, light: 'auto', hideWalls: false })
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

// Whole-branch review of phase 2: undone back to the base, the state is clean (Cancel asks nothing); one step away
// from it, by undo or redo, it is dirty.
test('undo back to the base is clean; redo away from it is dirty', () => {
  let s = run(start(), { type: 'down', tile: T(1, 1), id: 'desk.0' }, { type: 'up' }, { type: 'dup' })
  s = run(s, { type: 'delete' })
  assert.equal(s.dirty, true)
  s = run(s, { type: 'undo' })
  assert.equal(s.dirty, true, 'one command still on: dirty')
  s = run(s, { type: 'undo' })
  assert.equal(s.draft, BASE)
  assert.equal(s.dirty, false, 'the base again: nothing to throw away')
  s = run(s, { type: 'redo' })
  assert.notEqual(s.draft, BASE)
  assert.equal(s.dirty, true)
  // after a draft save: undone to the base, clean; redone (not the base), dirty again
  const resumed = run(s, { type: 'saved', draft: s.draft })
  assert.equal(resumed.dirty, false)
  assert.equal(run(resumed, { type: 'undo' }).dirty, false, 'undone to the base')
  assert.equal(run(resumed, { type: 'undo' }, { type: 'redo' }).dirty, true, 'redone: dirty again')
})

test('delete with nothing selected is no command', () => {
  const rb = fake()
  const s = run(start(rb), { type: 'delete' }, { type: 'rotate', step: 1 }, { type: 'dup' }, { type: 'prop', patch: { f: 1 } })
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

test('place: pick, ghost by fits, a drop adds and stays in place; R turns the ghost; esc goes back to select', () => {
  const rb = fake()
  let s = run(start(rb), { type: 'pick', d: 'pot' })
  assert.deepEqual([s.tool, s.placing.d, s.placing.r], ['place', 'pot', 0])
  s = run(s, { type: 'move', tile: T(1, 1) })
  assert.equal(s.placing.ok, false, 'on desk.0')
  s = run(s, { type: 'down', tile: T(1, 1) })
  assert.equal(s.draft, BASE, 'a red cell adds nothing')
  assert.equal(s.status.code, 'fit.overlap')
  s = run(s, { type: 'move', tile: T(0, 0) }, { type: 'down', tile: T(0, 0) })
  assert.equal(s.draft.items.length, BASE.items.length + 1)
  assert.equal(s.tool, 'place')
  assert.equal(rb.calls, 2)
  // R turns the ghost of what turns; a pot does not (rot 1: tests/rot-editor-ux.test.mjs has the rest)
  s = run(s, { type: 'rotate', step: 1 })
  assert.equal(s.placing.r, 0)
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
  assert.deepEqual(v.view, { grid: true, light: 'night', hideWalls: false })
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

// ---- Task 16: multi-select, copies, counter-top pieces (real builds and rules) ----
const { EditPick } = loadWeb('edit-pick')
const real = () => {
  const r = (doc, prev) => {
    r.calls++
    const built = LayoutBuild.build(doc, { prev: prev ? prev.built : null })
    return { built, issues: LayoutRules.check(doc, built, { before: null }) }
  }
  r.calls = 0
  return r
}
const item = (s, id) => s.draft.items.find(it => it.id === id)

test('a box round 5 trees, dragged (+3, 0): one command; undo brings all 5 back', () => {
  let s = start(real())
  s = run(s, { type: 'down', tile: T(11, -13) }, { type: 'move', tile: T(13, -12) }, { type: 'up' })
  const trees = ['tree.11.-12', 'tree.12.-13', 'tree.12.-12', 'tree.13.-13', 'tree.13.-12']
  assert.deepEqual(s.sel.slice().sort(), trees.slice().sort())
  s = run(s, { type: 'down', tile: T(12, -12), id: 'tree.12.-12' })
  assert.deepEqual(s.drag.ids, s.sel, 'the whole selection is dragged')
  s = run(s, { type: 'move', tile: T(14, -12) }, { type: 'move', tile: T(15, -12) })
  assert.equal(s.drag.ok, true, JSON.stringify(s.drag.why))
  s = run(s, { type: 'up' })
  assert.equal(s.past.length, 1, 'one command')
  for (const id of trees) assert.equal(item(s, id).x, BASE.items.find(it => it.id === id).x + 3, id)
  s = run(s, { type: 'undo' })
  assert.equal(s.draft, BASE)
  assert.deepEqual(s.sel.slice().sort(), trees.slice().sort())
  // Cmd/Ctrl-click (the page sends it as shift) toggles one out; flip and delete of the group are one command each
  s = run(s, { type: 'down', tile: T(12, -12), id: 'tree.12.-12', shift: true })
  assert.equal(s.sel.length, 4)
  s = run(s, { type: 'delete' })
  assert.equal(s.past.length, 1)
  assert.equal(s.draft.items.length, BASE.items.length - 4)
  s = run(s, { type: 'undo' })
  assert.equal(s.draft, BASE)
})

test('dup: 3 desks copied once, at the first step where every copy fits; limit.desk counts them', () => {
  let s = start(real())
  const ids = ['desk.0', 'desk.2', 'desk.3']
  s = run(s, { type: 'select', ids }, { type: 'dup' })
  assert.equal(s.status, null, JSON.stringify(s.status))
  assert.equal(s.past.length, 1)
  assert.equal(s.sel.length, 3)
  const copies = s.sel.map(id => item(s, id)),
    src = ids.map(id => item(s, id))
  // (1, 1), (1, 0), (0, 1), (2, 0), (0, 2) each put a copy on a desk or its chair row; (2, 2) is free for all three
  copies.forEach((c, i) => assert.deepEqual([c.d, c.x - src[i].x, c.y - src[i].y], ['desk', 2, 2]))
  assert.equal(LayoutRules.counts(s.draft).desk, 19)
  assert.equal(s.issues.filter(q => q.cls === 'reject').length, 0)
  s = run(s, { type: 'undo' })
  assert.equal(s.draft, BASE)
})

test('dup past the desks\' cap (32): refused, no command', () => {
  // 30 desks (where they stand does not matter to a fake build); the rules' limit is asked of the whole draft
  const many = { ...BASE, items: [...BASE.items] }
  for (let i = 0; i < 14; i++) many.items.push({ id: 'dk' + i, d: 'desk', x: 40 + i * 3, y: 40 })
  const rb = fake(doc => {
    const n = LayoutRules.counts(doc).desk
    return n > 32 ? [{ code: 'limit.desk', cls: 'reject', id: null, key: 'rules.limit.desk', args: { max: 32 } }] : []
  })
  let s = EditState.init({ base: many, baseRev: 1, draft: null, events: [], rebuild: rb, fits: () => [] })
  s = run(s, { type: 'select', ids: ['dk0', 'dk1'] }, { type: 'dup' })
  assert.equal(LayoutRules.counts(s.draft).desk, 32)
  const before = s.draft
  s = run(s, { type: 'select', ids: ['dk2'] }, { type: 'dup' })
  assert.equal(s.draft, before, '33 desks: refused')
  // the desk's own max (Catalog.maxOf, 32: LayoutOps refuses first) is the desks' group cap (the rules' limit.desk)
  assert.match(s.status.code, /^limit\.(item|desk)$/)
  assert.equal(rb.calls, 2, 'init and the 32-desk copy built; the refused one did not')
})

test('dup: nowhere free near (every step red) says fit.overlap and takes no command', () => {
  // a fake fits that finds every cell taken: no build is asked
  const rb = real()
  let s = start(rb, { fits: () => [{ code: 'fit.overlap', cls: 'reject', id: null, key: 'rules.fit.overlap' }] })
  s = run(s, { type: 'select', ids: ['desk.0'] }, { type: 'dup' })
  assert.equal(s.draft, BASE)
  assert.equal(s.past.length, 0)
  assert.equal(s.status.code, 'fit.overlap')
  assert.equal(rb.calls, 1, 'only init built')
})

test('a counter-top piece: placed into the slot under the pointer, dragged to another slot, off any surface refused', () => {
  let s = start(real())
  const slot = (host, i) => EditPick.slots(s.built).find(r => r.host === host && r.slot === i)
  s = run(s, { type: 'pick', d: 'pantry.espresso' }, { type: 'move', tile: T(5, -8), slot: null })
  assert.deepEqual([s.placing.ok, s.placing.why.code], [false, 'fit.surface'])
  s = run(s, { type: 'down', tile: T(5, -8) })
  assert.equal(s.draft, BASE, 'off every surface: nothing added')
  s = run(s, { type: 'move', tile: T(23, 2), slot: slot('pantry.island', 0) })
  assert.equal(s.placing.ok, true, JSON.stringify(s.placing.why))
  s = run(s, { type: 'down', tile: T(23, 2) })
  const id = s.draft.items.at(-1).id
  assert.deepEqual(item(s, id), { id, d: 'pantry.espresso', on: ['pantry.island'], slot: 0 })
  assert.ok(Number.isInteger(s.built.byId.get(id).it.x), 'the build stands it in the slot')
  // a held slot: the reducer takes what the page asks (pickSlot never gives a held one); the rules refuse it
  s = run(s, { type: 'move', tile: T(23, 2), slot: slot('pantry.island', 0) })
  assert.equal(s.placing.ok, false)
  s = run(s, { type: 'esc' }, { type: 'select', ids: [id] })
  // dragged: from slot 0 to slot 1 of the island, one command
  s = run(s, { type: 'down', tile: T(23, 2), id })
  assert.deepEqual([s.drag.top, s.drag.d], [true, 'pantry.espresso'])
  s = run(s, { type: 'move', tile: T(24, 2), slot: slot('pantry.island', 1) }, { type: 'up' })
  assert.deepEqual(item(s, id), { id, d: 'pantry.espresso', on: ['pantry.island'], slot: 1 })
  const past = s.past.length
  // a click on it (no move) changes nothing; a drop off every surface is refused: top.host, no command
  s = run(s, { type: 'down', tile: T(24, 2), id }, { type: 'up' })
  assert.equal(s.past.length, past)
  s = run(s, { type: 'down', tile: T(24, 2), id }, { type: 'move', tile: T(10, -6), slot: null })
  assert.deepEqual([s.drag.ok, s.drag.why.code], [false, 'fit.surface'])
  s = run(s, { type: 'up' })
  assert.deepEqual([s.status.code, s.past.length], ['top.host', past])
  // its copy goes into a free slot of the same host (slot 0 now); again: the island is full
  s = run(s, { type: 'dup' })
  assert.deepEqual(item(s, s.sel[0]), { id: s.sel[0], d: 'pantry.espresso', on: ['pantry.island'], slot: 0 })
  const full = run(s, { type: 'select', ids: [id] }, { type: 'dup' })
  assert.equal(full.status.code, 'top.full')
  // the island moved: both pieces ride it; undo all the way back to the default
  s = run(s, { type: 'select', ids: ['pantry.island'] }, { type: 'down', tile: T(23, 3), id: 'pantry.island' })
  s = run(s, { type: 'move', tile: T(23, 4) }, { type: 'up' })
  while (s.past.length) s = run(s, { type: 'undo' })
  assert.equal(s.draft, BASE)
})

// Task 16 fix round 1: a jittery click on a default counter piece (the pointer moves over its own slot) is a click
test('a click with a jitter on a counter piece changes nothing (the sink, the microwave: today\'s places)', () => {
  for (const id of ['pantry.sink', 'pantry.microwave', 'pantry.espresso']) {
    let s = start(real())
    const own = EditPick.slots(s.built).find(r => r.by === id),
      b = s.built.byId.get(id).it,
      T0 = T(b.x, b.y)
    s = run(s, { type: 'down', tile: T0, id }, { type: 'move', tile: T0, slot: own })
    assert.equal(s.drag.at, null, 'its own slot is no slot to go to')
    s = run(s, { type: 'move', tile: T(b.x + 1, b.y), slot: own }, { type: 'up' })
    assert.deepEqual([s.past.length, s.draft === BASE, s.status], [0, true, null], id)
  }
})

test('a group with a counter piece but not its host: the ghost is red (top.alone), the drop takes nothing', () => {
  let s = start(real())
  s = run(s, { type: 'select', ids: ['desk.0', 'pantry.espresso'] })
  s = run(s, { type: 'down', tile: T(1, 1), id: 'desk.0' }, { type: 'move', tile: T(1, -3) })
  assert.deepEqual([s.drag.ok, s.drag.why.code], [false, 'top.alone'])
  s = run(s, { type: 'up' })
  assert.deepEqual([s.past.length, s.draft === BASE], [0, true])
  // with its host it goes along: green
  s = run(s, { type: 'select', ids: ['pantry.cabinet.0', 'pantry.espresso', 'pantry.grinder'] })
  s = run(s, { type: 'down', tile: T(21, 0), id: 'pantry.cabinet.0' }, { type: 'move', tile: T(21, 1) })
  assert.notEqual(s.drag.why && s.drag.why.code, 'top.alone')
})

// GĐ3 Task 15b (the owner's hand test, 21/11): a placement that brings the piece to its max leaves place mode, so the
// pointer is the plain one again (no red ghost of a church that can no longer go anywhere); a copy (Ctrl+D) too
test('placing up to the max (the church, 0/1) leaves place for select; a copy up to its max too', () => {
  let s = run(start(real()), { type: 'pick', d: 'block.church' })
  let at = null
  for (let y = 0; y < 44 && !at; y++)
    for (let x = 0; x < 44 && !at; x++) {
      s = run(s, { type: 'move', tile: T(x, y) })
      if (s.placing && s.placing.ok) at = [x, y]
    }
  assert.ok(at, 'somewhere for the church')
  s = run(s, { type: 'down', tile: T(...at) })
  assert.equal(s.draft.items.filter(it => it.d === 'block.church').length, 1)
  assert.equal(s.tool, 'select')
  assert.equal(s.placing, null)
  assert.equal(EditState.atMax(s.draft, 'block.church'), true)
  // below the max place stays: a pot (0 of 120 on the default)
  let p = run(start(fake()), { type: 'pick', d: 'pot' }, { type: 'move', tile: T(0, 0) }, { type: 'down', tile: T(0, 0) })
  assert.equal(p.tool, 'place')
  // the vending machine (max 2): one put down (1 of 2: place stays), then copied while placing one: place is left
  p = run(start(real()), { type: 'pick', d: 'vending' })
  for (let y = 0; y < 44 && !(p.placing.ok && p.placing.to); y++)
    for (let x = 0; x < 44 && !(p.placing.ok && p.placing.to); x++) p = run(p, { type: 'move', tile: T(x, y) })
  p = run(p, { type: 'down', tile: p.placing.to })
  const one = p.draft.items.filter(it => it.d === 'vending')
  assert.deepEqual([one.length, p.tool], [1, 'place'])
  p = run(p, { type: 'select', ids: [one[0].id] }, { type: 'pick', d: 'vending' }, { type: 'dup' })
  assert.equal(p.status, null, JSON.stringify(p.status))
  assert.equal(p.draft.items.filter(it => it.d === 'vending').length, 2)
  assert.deepEqual([p.tool, p.placing], ['select', null])
})

test('the pan tool: the pointer takes nothing (no box, no stroke, no pick); Esc goes back to select', () => {
  let s = run(start(fake()), { type: 'tool', tool: 'pan' })
  assert.equal(s.tool, 'pan')
  const before = s
  s = run(s, { type: 'down', tile: T(5, 5), id: null, shift: false })
  assert.equal(s, before, 'the down takes nothing')
  for (let i = 0; i < 30; i++) s = run(s, { type: 'move', tile: T(5 + i, 5) })
  s = run(s, { type: 'up' })
  assert.deepEqual([s.drag, s.sel, s.draft], [null, [], BASE])
  s = run(s, { type: 'esc' })
  assert.equal(s.tool, 'select')
})

test("reset size: asks, confirmYes is one command, undo gives the old document; esc and no ask nothing done", () => {
  const rb = fake()
  // (asked empty: a template start is tests/build-ux.test.mjs')
  let s = run(start(rb), { type: 'reset', how: 'size', size: 'l', start: 'blank' })
  assert.deepEqual([s.confirm, s.confirmSize, s.draft], ['size', 'l', BASE])
  assert.equal(run(s, { type: 'esc' }).past.length, 0)
  assert.equal(run(s, { type: 'confirmNo' }).draft, BASE)
  assert.equal(run(start(), { type: 'reset', how: 'size', size: 'm' }).confirm, null, 'the same size asks nothing')
  assert.equal(run(start(), { type: 'reset', how: 'size', size: 'x' }).confirm, null)
  s = run(s, { type: 'confirmYes' })
  assert.deepEqual([s.confirm, s.past.length, s.tool, s.placing, s.sel], [null, 1, 'select', null, []])
  assert.equal(s.draft.size, 'l')
  assert.deepEqual(s.draft.items, LayoutDefault.blank('l').items)
  assert.equal(s.dirty, true)
  s = run(s, { type: 'undo' })
  assert.deepEqual(s.draft, BASE)
  assert.equal(s.draft.size, 'm')
})

test('reset size on the real build: l has the large frame, undo the medium one', () => {
  const rebuild = doc => ({ built: LayoutBuild.build(doc), issues: [] })
  let s = run(EditState.init({ base: BASE, baseRev: 1, events: [], rebuild }), { type: 'reset', how: 'size', size: 'l' })
  s = run(s, { type: 'confirmYes' })
  assert.deepEqual(s.built.frame, LayoutBuild.build(LayoutDefault.blank('l')).frame)
  s = run(s, { type: 'undo' })
  assert.deepEqual(s.built.frame, BUILT.frame)
  assert.notDeepEqual(LayoutBuild.build(LayoutDefault.blank('l')).frame, BUILT.frame)
})

// GĐ5 Task 9 (Q12): Restore previous, the island before the last Done (GET /api/layout/prev), asked, one command.
const { LayoutOps } = loadWeb('layout-ops')
test('restore: prev unknown until prevLoaded; reset prev asks only when there is one; Yes is one command', () => {
  const rb = fake()
  let s = start(rb)
  assert.equal(s.prev, undefined, 'not loaded yet')
  assert.equal(run(s, { type: 'reset', how: 'prev' }).confirm, null, 'nothing to restore yet')
  assert.equal(run(s, { type: 'prevLoaded', prev: null }, { type: 'reset', how: 'prev' }).confirm, null, 'none')
  const old = LayoutDefault.blank('s')
  s = run(s, { type: 'pick', d: 'pot' }, { type: 'move', tile: T(3, -4) }, { type: 'down', tile: T(3, -4) })
  const mine = s.draft
  assert.ok(mine.nextId > old.nextId, 'the draft has spent more ids than the previous island')
  s = run(s, { type: 'prevLoaded', prev: { layout: old, savedAt: 123 } })
  assert.deepEqual(s.prev, { layout: old, savedAt: 123 })
  const past = s.past.length
  s = run(s, { type: 'reset', how: 'prev' })
  assert.equal(s.confirm, 'prev')
  assert.equal(run(s, { type: 'confirmNo' }).draft, mine)
  assert.equal(run(s, { type: 'esc' }).draft, mine)
  s = run(s, { type: 'confirmYes' })
  assert.equal(s.confirm, null)
  assert.deepEqual({ ...s.draft, nextId: 0 }, { ...old, nextId: 0 }, 'the previous island')
  assert.equal(s.draft.nextId, mine.nextId, 'nextId never goes down')
  assert.deepEqual([s.past.length, s.tool, s.placing, s.sel, s.dirty], [past + 1, 'select', null, [], true])
  s = run(s, { type: 'undo' })
  assert.equal(s.draft, mine, 'undo gives the draft back')
})

test('restore: a previous island that was the default (layout null) restores the default', () => {
  let s = start(fake(), { base: LayoutDefault.blank('l') })
  s = run(s, { type: 'prevLoaded', prev: { layout: null, savedAt: 5 } }, { type: 'reset', how: 'prev' },
    { type: 'confirmYes' })
  assert.deepEqual({ ...s.draft, nextId: 0 }, { ...LayoutDefault.make({ events: [] }), nextId: 0 })
  assert.deepEqual(LayoutOps.restore(BASE, { layout: null, savedAt: 1 }), LayoutOps.reset(BASE, 'default'))
  // (null is the hub's default, the Medium one, from any size; Back to default keeps the draft's own size, Large too)
  const l = LayoutDefault.blank('l')
  assert.equal(LayoutOps.restore(l, { layout: null, savedAt: 1 }).size, 'm')
  assert.deepEqual({ ...LayoutOps.reset(l, 'default'), nextId: 0 }, { ...LayoutDefault.make({ size: 'l' }), nextId: 0 })
})

test('restore: a previous island the rules now find wrong is taken (as a loaded one); Done stays off', () => {
  const old = LayoutDefault.blank('s')
  const bad = [{ code: 'fit.dock', cls: 'reject', id: 'x' }, { code: 'reach.lost', cls: 'pending', id: 'y' }]
  const rb = fake(doc => (doc.size === 's' ? bad : []))
  let s = run(start(rb), { type: 'prevLoaded', prev: { layout: old, savedAt: 1 } }, { type: 'reset', how: 'prev' },
    { type: 'confirmYes' })
  assert.equal(s.draft.size, 's')
  assert.equal(s.status, null)
  assert.deepEqual(s.issues, bad, 'listed: what keeps Done off')
  assert.equal(s.past.length, 1)
  // an ordinary command onto a new reject is still refused
  s = run(s, { type: 'undo' })
  const r = run({ ...s, rebuild: fake(() => bad) }, { type: 'reset', how: 'blank' }, { type: 'confirmYes' })
  assert.equal(r.status.code, 'fit.dock')
})
