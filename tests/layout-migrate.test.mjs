// A document saved from the default before GĐ3 Task 6 (its floor all wood-light, no glass ledges, books, aisles or
// pantry word: today's painter drew those from fixed lists) is brought up on load to the default's shell and pieces,
// while its shell is still the old default's; a document whose walls or floors the user changed is left as it is
// (web/layout-migrate.js).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

const { LayoutMigrate } = loadWeb('layout-migrate')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutSchema } = loadWeb('layout-schema')

const NEW = ['wall.ledges', 'wall.books', 'floor.aisle', 'floor.word']
// The old default's walls in the order GĐ2 saved them (as shipped, before LayoutRuns' canonical order of GĐ3 Task 8):
// the back wall, the left wall round the EXIT door's opening, the glass partitions, then the planters.
const glass = (e, n) => ({ e, n, k: 'low', st: 'glass' })
const SHIPPED = [
  { e: '0,0,n', n: 27, k: 'wall', st: 'white' },
  { e: '0,0,w', n: 7, k: 'wall', st: 'white' },
  { e: '0,7,w', n: 1, k: 'wall', st: 'white', open: 'door' },
  { e: '0,8,w', n: 6, k: 'wall', st: 'white' },
  ...[['8,0,w', 3], ['8,4,w', 2], ['8,8,w', 3], ['8,12,w', 2], ['0,6,n', 3], ['5,6,n', 3], ['11,6,n', 3]]
    .map(([e, n]) => glass(e, n)),
  ...[['16,6,n', 3], ['11,0,w', 3], ['11,4,w', 2], ['11,8,w', 3], ['11,12,w', 2], ['19,0,w', 3], ['19,4,w', 2]]
    .map(([e, n]) => glass(e, n)),
  ...[['19,8,w', 3], ['19,12,w', 2], ['0,8,n', 3], ['5,8,n', 3], ['11,8,n', 3], ['16,8,n', 3]]
    .map(([e, n]) => glass(e, n)),
  { e: '20,0,w', n: 6, k: 'planter' },
  { e: '20,8,w', n: 6, k: 'planter' },
]
// The default as it was saved before Task 6: one wood-light run per row, none of the new pieces, its walls in the
// order they were saved in (carry from GĐ3 Task 8: real old files are recognised, not only the canonical order).
function oldDefault(events) {
  const d = structuredClone(LayoutDefault.make({ events }))
  d.floors = Array.from({ length: 14 }, (_, y) => ({ y, x: 0, n: 27, st: 'wood-light', lv: 1 }))
  d.walls = structuredClone(SHIPPED)
  d.items = d.items.filter(it => !NEW.includes(it.d))
  return d
}

test("the shipped walls are the default's, in another order than LayoutRuns' own", () => {
  const now = LayoutDefault.make().walls,
    sig = w => JSON.stringify([w.e, w.n, w.k, w.st, w.open])
  assert.deepEqual(SHIPPED.map(sig).sort(), now.map(sig).sort())
  assert.notDeepEqual(SHIPPED.map(sig), now.map(sig))
})
const place = it => JSON.stringify({ ...it, id: undefined })

for (const events of [[], ['christmas']])
  test(`an old default document (${events.join() || 'no event'}) takes the default's floors and pieces`, () => {
    const now = LayoutDefault.make({ events }),
      m = LayoutMigrate.up(oldDefault(events))
    assert.equal(m.from, 1)
    assert.deepEqual(m.doc.floors, now.floors)
    assert.deepEqual(m.doc.walls, now.walls)
    assert.deepEqual(m.doc.items.map(place).sort(), now.items.map(place).sort())
    assert.deepEqual(m.doc.items.map(it => it.id).sort(), now.items.map(it => it.id).sort())
    assert.ok(LayoutSchema.clean(m.doc).ok)
    // once brought up it is no longer the old default: up() again leaves it as it is
    const again = LayoutMigrate.up(m.doc)
    assert.equal(again.doc, m.doc)
  })

test('the new pieces take ids of their own when the default ids are used', () => {
  const d = oldDefault([])
  d.items.push({ id: 'ledges', d: 'pot', x: 2, y: 9 })
  d.nextId = 7
  const m = LayoutMigrate.up(d)
  const ledges = m.doc.items.filter(it => it.d === 'wall.ledges')
  assert.equal(ledges.length, 1)
  assert.equal(ledges[0].id, 'i7')
  assert.equal(m.doc.nextId, 8)
  assert.ok(LayoutSchema.clean(m.doc).ok)
})

test("a document whose walls or floors the user changed is not touched", () => {
  const walls = oldDefault([])
  walls.walls = walls.walls.filter(w => w.k !== 'planter')
  const floors = oldDefault([])
  floors.floors[3] = { ...floors.floors[3], st: 'tile' }
  const now = LayoutDefault.make()
  for (const d of [walls, floors, now]) {
    const before = structuredClone(d)
    const m = LayoutMigrate.up(d)
    assert.equal(m.doc, d)
    assert.deepEqual(d, before)
  }
})

// Carry from the GĐ3 final review: a project name over LayoutSchema.PROJECT_MAX (64) saved before the cap made the
// whole document fail clean, so the island fell back to the default. Loading cuts it to 64; the schema still refuses
// one over 64 (the hub's input).
test('a saved project name over 64 characters is cut to 64 on load, the document kept', () => {
  const { SceneLayout } = loadWeb('scene-layout')
  const long = 'p'.repeat(70)
  const d = structuredClone(LayoutDefault.make())
  d.zones = [{ cell: [2, 2], project: long }, { cell: [12, 2], project: 'short' }]
  assert.equal(LayoutSchema.clean(d).ok, false, 'the schema refuses it as it is')
  const before = structuredClone(d)
  const m = LayoutMigrate.up(d)
  assert.deepEqual(d, before, 'the saved document is not written to')
  assert.deepEqual(m.doc.zones, [{ cell: [2, 2], project: 'p'.repeat(64) }, { cell: [12, 2], project: 'short' }])
  assert.ok(LayoutSchema.clean(m.doc).ok)
  const { built, why } = SceneLayout.take(d)
  assert.equal(why, null, 'shown, not the default instead')
  assert.deepEqual(SceneLayout.doc().zones, m.doc.zones)
  assert.ok(built)
  // a surrogate pair is never cut in half; a document with no long name stays the same object
  const pair = structuredClone(d)
  pair.zones = [{ cell: [2, 2], project: 'a'.repeat(63) + '😀' + 'b' }]
  assert.equal(LayoutMigrate.up(pair).doc.zones[0].project, 'a'.repeat(63))
  const fine = LayoutDefault.make()
  assert.equal(LayoutMigrate.up(fine).doc, fine)
})
