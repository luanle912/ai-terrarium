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
// The default as it was saved before Task 6: one wood-light run per row, none of the new pieces.
function oldDefault(events) {
  const d = structuredClone(LayoutDefault.make({ events }))
  d.floors = Array.from({ length: 14 }, (_, y) => ({ y, x: 0, n: 27, st: 'wood-light', lv: 1 }))
  d.items = d.items.filter(it => !NEW.includes(it.d))
  return d
}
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
