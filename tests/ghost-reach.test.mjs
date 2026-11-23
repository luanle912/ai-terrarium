// G9 (GĐ4a fix wave): a ghost the rules would refuse at the click shows red first. The click's check (LayoutRules.check
// after the build) refuses a piece whose own seat nobody can reach, or one that cuts the way to a seat, a door or the
// restroom (reach.cut); fits(), the ghost's, checked the piece's own cells only, so a desk placed in a room with no
// door showed green and was refused on the click. fits() now floods the island once per hovered cell for a new piece that
// stands in the way or has a seat (LayoutReach.ghost: its solid cells taken, its seats goals), never per mouse move
// (EditState asks it when the cell changes), and the ghost says reach.cut as the click would.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { steady, timed } from './timing.mjs'
import { town } from '../tools/fixtures/town-layout.js'

const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutReach } = loadWeb('layout-reach')
const { LayoutOps } = loadWeb('layout-ops')
const { EditState } = loadWeb('edit-state')

// a 7 x 6 room walled round with no door, on the blank medium island (as the audit built it)
const X0 = 10, Y0 = 4
const room = () => {
  let doc = LayoutDefault.blank('m')
  doc = LayoutOps.paintFloor(doc, [X0, Y0, X0 + 6, Y0 + 5], { st: 'wood-light' })
  doc = LayoutOps.drawWall(doc, `${X0},${Y0},n`, 7, { k: 'wall', st: 'white' })
  doc = LayoutOps.drawWall(doc, `${X0},${Y0 + 6},n`, 7, { k: 'wall', st: 'white' })
  doc = LayoutOps.drawWall(doc, `${X0},${Y0},w`, 6, { k: 'wall', st: 'white' })
  doc = LayoutOps.drawWall(doc, `${X0 + 7},${Y0},w`, 6, { k: 'wall', st: 'white' })
  return doc
}
const codes = list => list.map(q => q.code)
const rebuild = (doc, prev) => {
  const built = LayoutBuild.build(doc, { own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, { before: prev ? LayoutReach.of(prev.built) : null }) }
}

test('a desk in a room with no door: the ghost says reach.cut, as the click does', () => {
  const doc = room(), B = LayoutBuild.build(doc, { own: true })
  const cand = { d: 'desk', x: X0 + 1, y: Y0 + 1, f: 0 }
  assert.deepEqual(codes(LayoutRules.fits(B, cand)), ['reach.cut'])
  // what the click's check says of the same desk
  const { doc: d2 } = LayoutOps.addItem(doc, cand)
  const B2 = LayoutBuild.build(d2, { own: true })
  assert.ok(codes(LayoutRules.check(d2, B2, { before: LayoutReach.of(B) })).includes('reach.cut'))
  // on the lawn outside it: green, and the click takes it
  assert.deepEqual(LayoutRules.fits(B, { d: 'desk', x: X0 - 6, y: Y0 + 1, f: 0 }), [])
})

test('the editor: the ghost is red where the click would be refused; green where it is taken', () => {
  let s = EditState.init({ base: room(), baseRev: 0, rebuild })
  s = EditState.reduce(s, { type: 'pick', d: 'desk' })
  s = EditState.reduce(s, { type: 'move', tile: { x: X0 + 1, y: Y0 + 1, z: 0 } })
  assert.equal(s.placing.ok, false)
  assert.equal(s.placing.why.code, 'reach.cut')
  const past = s.past.length
  s = EditState.reduce(s, { type: 'down', tile: { x: X0 + 1, y: Y0 + 1, z: 0 } })
  assert.equal(s.past.length, past, 'nothing placed')
  s = EditState.reduce(s, { type: 'move', tile: { x: X0 - 6, y: Y0 + 1, z: 0 } })
  assert.equal(s.placing.ok, true)
  s = EditState.reduce(s, { type: 'down', tile: { x: X0 - 6, y: Y0 + 1, z: 0 } })
  assert.equal(s.past.length, past + 1, 'green: placed')
})

test('a piece that blocks nothing and has no seat floods nothing (a flower, a lamp on the default)', () => {
  const B = LayoutBuild.build(LayoutDefault.make())
  let n = 0
  const of = LayoutReach.ghost
  LayoutReach.ghost = (...a) => (n++, of(...a))
  try {
    LayoutRules.fits(B, { d: 'lamp.desk', on: ['desk.0'], slot: 0 })
  } finally {
    LayoutReach.ghost = of
  }
  assert.equal(n, 0)
})

// fix-wave re-review m2: the gate the fits budget meant. heavy() and town() never reach the flood (their desks stop
// at limit.desk first); here every call reaches it (no limit, no other reject: the flood is what fits runs) and the
// median of nine is at most 0.3 ms (measured about 0.1 ms; the plan's fits budget is 0.2 ms with the flood about half)
test('the ghost\'s flood is cheap: a desk on town(\'l\') at most 0.3 ms, every call a flood (median of nine)', t => {
  // (four of its desks out: the town is at the large island's desk cap)
  const T = town('l')
  let n = 0
  const doc = { ...T, items: T.items.filter(it => it.d !== 'desk' || n++ >= 4) }
  const B = LayoutBuild.build(doc, { own: true })
  // free north lawn (GĐ4a Task 12's smaller large island: Task 4's [13, -20], [21, -20], [6, -19] are shore or sea now)
  const spots = [[10, -20], [15, -20], [19, -20], [9, -18]]
  for (const [x, y] of spots) assert.deepEqual(LayoutRules.fits(B, { d: 'desk', x, y, f: 0 }), [], `${x},${y}`)
  let floods = 0,
    calls = 0,
    limited = 0
  const of = LayoutReach.ghost
  LayoutReach.ghost = (...a) => (floods++, of(...a))
  let k = 0
  try {
    const c = steady(timed(() => {
      const [x, y] = spots[k++ % spots.length]
      calls++
      if (LayoutRules.fits(B, { d: 'desk', x, y, f: 0 }).some(q => /^limit\./.test(q.code))) limited++
    }), 0.3)
    t.diagnostic(c.said)
    assert.ok(c.ok, c.said)
  } finally {
    LayoutReach.ghost = of
  }
  assert.equal(limited, 0, 'no call stopped at a limit')
  assert.equal(floods, calls, 'each call flooded')
})

// GĐ4b Task 4 (G9 for a move): fits() for a piece being moved (cand.id, with what rides it, cand.rides) floods too,
// the piece off its old cells first and its own old targets not compared (tests/scenery-edit.test.mjs drags desks
// across a room's only way in, and over their own old cells)
test('a moved piece asks the flood once, off its old cells: the default\'s desk where it stands is green', () => {
    const B = LayoutBuild.build(LayoutDefault.make())
    let n = 0
    const of = LayoutReach.ghost
    LayoutReach.ghost = (...a) => (n++, of(...a))
    try {
      const d0 = B.byId.get('desk.0').it
      assert.deepEqual(LayoutRules.fits(B, { id: 'desk.0', d: 'desk', x: d0.x, y: d0.y, f: 0 }), [])
      assert.equal(n, 1, 'one flood')
      // (asked as fits asks it: its own cells free first)
      const it = { id: 'desk.0', d: 'desk', x: d0.x, y: d0.y, f: 0 }
      assert.deepEqual(of(B, it, B.byId.get('desk.0').def, ['desk.0']), [])
    } finally {
      LayoutReach.ghost = of
    }
})

test('the ghost\'s flood for a moved desk on town(\'l\') at most 0.3 ms, every call a flood (median of nine)', t => {
  const T = town('l'), B = LayoutBuild.build(T, { own: true })
  const desk = T.items.find(it => it.d === 'desk' && !it.on)
  let floods = 0, calls = 0
  const of = LayoutReach.ghost
  LayoutReach.ghost = (...a) => (floods++, of(...a))
  try {
    const c = steady(timed(() => {
      calls++
      LayoutRules.fits(B, { id: desk.id, d: 'desk', x: desk.x, y: desk.y, f: desk.f || 0 })
    }), 0.3)
    t.diagnostic(c.said)
    assert.ok(c.ok, c.said)
  } finally {
    LayoutReach.ghost = of
  }
  assert.equal(floods, calls, 'each call flooded')
})
