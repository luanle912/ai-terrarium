// EditKeys (web/edit-keys.js, GĐ5 Task 10, Q13): the arrows move the ghost being placed, or the selection, one cell
// along the grid's axes; Enter places (or drops the keyboard's move: one command); Esc backs out (EditState's esc).
// Every key is one or two of EditState's own actions (move, down, up): the same rules, the same ghost (fits) as the
// mouse. Nothing placed, nothing selected: no action (the page pans the camera, as ever); W A S D are never the
// editor's (they always pan).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

const { EditKeys } = loadWeb('edit-keys')
const { EditState } = loadWeb('edit-state')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutRules } = loadWeb('layout-rules')

let builds = 0
const rebuild = (doc, prev) => {
  builds++
  const built = LayoutBuild.build(doc, { events: [], own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, {}) }
}
const BLANK = LayoutDefault.blank('m')
const start = (base = BLANK) => EditState.init({ base, baseRev: 0, rebuild })
// The keys pressed in turn, as the page does: each key's actions reduced; the cursor the page's fallback (the cell in
// the middle of the view) when the state has none of its own.
function press(s, keys, mid = { x: 0, y: 0, z: 0 }) {
  for (const k of keys) {
    const r = EditKeys.actions(s, k, EditKeys.cursorOf(s) || mid)
    for (const a of r.actions) s = EditState.reduce(s, a)
  }
  return s
}
const L = 'ArrowLeft',
  R = 'ArrowRight',
  U = 'ArrowUp',
  D = 'ArrowDown'

test('step: the arrows along the grid axes (↑ -y, → +x, ↓ +y, ← -x); anything else null', () => {
  assert.deepEqual(EditKeys.step(U), [0, -1])
  assert.deepEqual(EditKeys.step(R), [1, 0])
  assert.deepEqual(EditKeys.step(D), [0, 1])
  assert.deepEqual(EditKeys.step(L), [-1, 0])
  for (const k of ['w', 'a', 's', 'd', 'Enter', 'toString', 'constructor', ' '])
    assert.equal(EditKeys.step(k), null, k)
})

test('a tree placed with ← ← ↓ Enter: one command, the tree at start + (-2, +1)', () => {
  let s = EditState.reduce(start(), { type: 'pick', d: 'tree' })
  const mid = { x: 2, y: 1, z: 0 }
  s = press(s, [L], mid)
  assert.deepEqual([s.placing.to.x, s.placing.to.y], [1, 1], 'the first arrow steps from the middle of the view')
  assert.equal(s.placing.ok, true, JSON.stringify(s.placing.why))
  s = press(s, [L, D, 'Enter'], mid)
  assert.equal(s.past.length, 1, 'one command')
  const trees = s.draft.items.filter(it => it.d === 'tree')
  assert.equal(trees.length, 1)
  assert.deepEqual([trees[0].x, trees[0].y], [0, 2])
  assert.equal(s.tool, 'place', 'below its max the tree is still being placed')
})

test('Enter with no ghost yet shows it in the middle of the view; it places nothing', () => {
  let s = EditState.reduce(start(), { type: 'pick', d: 'tree' })
  s = press(s, ['Enter'], { x: 2, y: 1, z: 0 })
  assert.equal(s.past.length, 0)
  assert.deepEqual([s.placing.to.x, s.placing.to.y], [2, 1])
  s = press(s, ['Enter'])
  assert.equal(s.past.length, 1, 'the second Enter places it')
})

test('placed up to its max with Enter: back to Select, as the mouse does', () => {
  let s = EditState.reduce(start(), { type: 'pick', d: 'igloo' })
  s = press(s, [R, 'Enter'], { x: 0, y: 0, z: 0 })
  assert.equal(s.draft.items.filter(it => it.d === 'igloo').length, 1, JSON.stringify(s.status))
  assert.equal(s.tool, 'select')
  assert.equal(s.placing, null)
})

test('a red cell: Enter takes no command; the status line says why', () => {
  let s = EditState.reduce(start(), { type: 'pick', d: 'tree' })
  // far out at sea
  s = press(s, [L, 'Enter'], { x: 40, y: 40, z: 0 })
  assert.equal(s.past.length, 0)
  assert.equal(s.placing.ok, false)
  assert.ok(s.status && s.status.issue && s.status.issue.cls === 'reject', JSON.stringify(s.status))
  assert.equal(s.status.code, s.placing.why.code)
})

// a desk on the blank island, selected (the inventory's add selects it)
const withDesk = () => EditState.reduce(start(), { type: 'add', d: 'desk', x: 0, y: 0 })

test('a desk selected, → → Enter: one move command by (+2, 0); one undo puts it back', () => {
  let s = withDesk()
  const id = s.sel[0],
    at = s.draft.items.find(it => it.id === id)
  assert.equal(s.past.length, 1)
  s = press(s, [R])
  assert.equal(s.drag && s.drag.kind, 'move', 'the first arrow picks the selection up')
  assert.deepEqual([s.drag.to.x - s.drag.from.x, s.drag.to.y - s.drag.from.y], [1, 0])
  assert.deepEqual(EditKeys.cursorOf(s), s.drag.to, 'the cursor is the drag')
  s = press(s, [R, 'Enter'])
  assert.equal(s.drag, null)
  assert.equal(s.past.length, 2, 'one command for the move')
  const it = s.draft.items.find(q => q.id === id)
  assert.deepEqual([it.x - at.x, it.y - at.y], [2, 0])
  s = EditState.reduce(s, { type: 'undo' })
  const back = s.draft.items.find(q => q.id === id)
  assert.deepEqual([back.x, back.y], [at.x, at.y])
  assert.deepEqual(s.sel, [id])
})

test('Esc in the middle: no command, the desk where it was', () => {
  let s = withDesk()
  const draft = s.draft
  s = press(s, [R, D])
  assert.ok(s.drag)
  s = EditState.reduce(s, { type: 'esc' })
  assert.equal(s.drag, null)
  assert.equal(s.draft, draft)
  assert.equal(s.past.length, 1)
})

test('a keyboard move onto a red cell: Enter drops nothing; the drag stays, red, its why shown', () => {
  let s = withDesk()
  s = EditState.reduce(s, { type: 'add', d: 'desk', x: 3, y: 0 })
  const first = s.draft.items.find(it => it.d === 'desk' && it.x === 0)
  s = EditState.reduce(s, { type: 'select', ids: [first.id] })
  s = press(s, [R, R, R])
  assert.equal(s.drag.ok, false, 'onto the other desk')
  const past = s.past.length
  s = press(s, ['Enter'])
  assert.equal(s.past.length, past, 'no command')
  assert.equal(s.drag && s.drag.ok, false, 'the drag stays (the status line reads its why)')
  assert.ok(s.drag.why && s.drag.why.cls === 'reject', JSON.stringify(s.drag.why))
  s = press(s, [L, L, L, 'Enter'])
  assert.equal(s.past.length, past, 'back where it stood: no command')
  assert.equal(s.drag, null)
})

test('Select many on (a touch screen): the arrows still pick the selection up, they toggle nothing', () => {
  let s = withDesk()
  const sel = s.sel
  s = EditState.reduce(s, { type: 'view', patch: { multi: true } })
  s = press(s, [R])
  assert.deepEqual(s.sel, sel)
  assert.equal(s.drag && s.drag.kind, 'move')
})

test('W A S D are never the editor’s; no piece, no selection: the arrows are none of its either (they pan)', () => {
  const placing = EditState.reduce(start(), { type: 'pick', d: 'tree' })
  for (const k of ['w', 'a', 's', 'd', 'W'])
    assert.deepEqual(EditKeys.actions(placing, k, { x: 0, y: 0, z: 0 }).actions, [], k)
  const idle = start()
  for (const k of [U, R, D, L, 'Enter']) assert.deepEqual(EditKeys.actions(idle, k, { x: 0, y: 0, z: 0 }).actions, [])
  assert.equal(EditKeys.cursorOf(idle), null)
})

test('a piece hung on a wall or set on a counter is the mouse’s: the arrows pan', () => {
  const doc = LayoutDefault.make()
  const hung = EditState.reduce(start(doc), { type: 'pick', d: 'wall.window' })
  const top = EditState.reduce(start(doc), { type: 'pick', d: 'lamp.desk' })
  for (const s of [hung, top]) {
    assert.equal(s.tool, 'place', s.placing && s.placing.d)
    assert.deepEqual(EditKeys.actions(s, R, { x: 0, y: 0, z: 0 }).actions, [], s.placing.d)
  }
  // the shell tools' own: no keyboard placing
  const floor = EditState.reduce(start(doc), { type: 'tool', tool: 'floor' })
  assert.deepEqual(EditKeys.actions(floor, R, { x: 0, y: 0, z: 0 }).actions, [])
})

test('a mouse drag in progress (a box) is none of the keys’', () => {
  let s = EditState.reduce(start(), { type: 'down', tile: { x: 0, y: 0, z: 0 }, id: null })
  assert.equal(s.drag.kind, 'box')
  assert.deepEqual(EditKeys.actions(s, R, { x: 0, y: 0, z: 0 }).actions, [])
})
