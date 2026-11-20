// LayoutOps (web/layout-ops.js, GĐ2 Task 9): the editor's pure edits of a layout document. Every edit gives a
// document the schema takes, never touches the one handed in (the inputs here are deep-frozen), and refuses with an
// OpError code what it may not do. A move there and back draws the scene the default drew (the op-log,
// tests/layout-ops-draw.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { drawn } from './layout-ops-draw.mjs'
import { heavy } from '../tools/fixtures/heavy-layout.js'

const { LayoutOps } = loadWeb('layout-ops')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutSchema } = loadWeb('layout-schema')
const { Catalog } = loadWeb('catalog')
const { item } = loadWeb('catalog-item')
const { addItem, moveItems, flipItems, removeItems, duplicate, setItem, setCritters, reset, OpError } = LayoutOps

const freeze = o => {
  if (o && typeof o === 'object') Object.values(Object.freeze(o)).forEach(freeze)
  return o
}
const D = () => freeze(LayoutDefault.make())
// The edit's result passes the schema, and the input is what it was.
function edit(doc, fn) {
  const before = structuredClone(doc)
  const out = fn(doc)
  const next = out.doc || out
  const r = LayoutSchema.clean(next)
  assert.ok(r.ok, JSON.stringify(r.errors))
  assert.deepEqual(doc, before)
  return out
}
const get = (doc, id) => doc.items.find(it => it.id === id)
const refused = (fn, code) => assert.throws(fn, e => e instanceof OpError && e.code === code, code)

test('every edit gives a document the schema takes and leaves the one handed in', () => {
  let d = D()
  d = edit(d, x => addItem(x, { d: 'desk', x: 30, y: 20, c: [1, 0] })).doc
  d = edit(d, x => moveItems(x, ['desk.0', 'tree.11.-12', 'pantry.cabinet.0'], 1, 0))
  d = edit(d, x => flipItems(x, ['pantry.sofa', 'i1']))
  d = edit(d, x => duplicate(x, ['i1', 'pantry.cabinet.0'])).doc
  d = edit(d, x => setItem(x, 'i1', { c: [2], s: [3, 4] }))
  d = edit(d, x => removeItems(x, ['pantry.cabinet.1', 'pantry.drinkfridge']))
  d = edit(d, x => setCritters(x, { dogs: 1, birds: false }))
  edit(freeze(d), x => reset(x, 'default'))
  edit(freeze(d), x => reset(x, 'blank'))
})

test('a new item takes i + nextId, the next free id; nextId never goes down and no id comes back', () => {
  let d = D()
  assert.equal(d.nextId, 1)
  let r = addItem(d, { d: 'tree', x: 40, y: 10 })
  assert.equal(r.id, 'i1')
  assert.equal(r.doc.nextId, 2)
  d = removeItems(freeze(r.doc), ['i1'])
  assert.equal(d.nextId, 2)
  r = addItem(freeze(d), { d: 'tree', x: 40, y: 10 })
  assert.equal(r.id, 'i2', 'a removed id is not given again')
  // an id the document already holds (an item or a path) is skipped
  const path = { id: 'i2', k: 'tiles', y: 0, x: 0, n: 1, st: 'tile' }
  const taken = freeze({ ...D(), items: [...D().items, { id: 'i1', d: 'rock', x: 40, y: 12 }], paths: [path] })
  r = addItem(taken, { d: 'rock', x: 41, y: 12 })
  assert.deepEqual([r.id, r.doc.nextId], ['i3', 4])
  const dup = duplicate(freeze(r.doc), ['desk.0', 'desk.1'])
  assert.deepEqual(dup.ids, ['i4', 'i5'])
  assert.equal(dup.doc.nextId, 6)
  for (const kind of ['default', 'blank']) assert.equal(reset(freeze(dup.doc), kind).nextId, 6, kind)
  assert.equal(reset(D(), 'default').nextId, 1)
})

test('the first move drops nudge and keeps the shape: s is the cell it left, unless set', () => {
  const d = D()
  const m = moveItems(d, ['pantry.cabinet.0', 'tree.11.-12'], 2, 1)
  assert.deepEqual(get(m, 'pantry.cabinet.0'), { id: 'pantry.cabinet.0', d: 'pantry.cabinet', x: 23, y: 1, s: [21, 0] })
  assert.deepEqual(get(m, 'tree.11.-12'), { id: 'tree.11.-12', d: 'tree', x: 13, y: -11, s: [11, -12] })
  const again = moveItems(freeze(m), ['tree.11.-12'], 1, 1)
  assert.deepEqual(get(again, 'tree.11.-12').s, [11, -12], 'the second move keeps the first s')
  assert.equal(moveItems(d, ['desk.0'], 0, 0), d, 'no step, the same document')
  // structural sharing: what did not move is the same object
  assert.equal(get(m, 'desk.0'), get(d, 'desk.0'))
})

test('a holiday tree moves as the holiday tree; its copy is a plain tree', () => {
  const d = D()
  const t = d.items.find(it => it.holiday)
  const m = moveItems(d, [t.id], 0, 1)
  assert.equal(get(m, t.id).holiday, true)
  const c = duplicate(d, [t.id])
  const cp = get(c.doc, c.ids[0])
  assert.deepEqual(cp, { id: 'i1', d: 'tree', x: t.x + 1, y: t.y + 1, s: [t.x, t.y] })
  assert.equal(addItem(d, { d: 'tree', x: 40, y: 10, holiday: true }).doc.items.at(-1).holiday, undefined)
})

test('the pieces on a counter go with it: x, y and nudge dropped, on kept, a slot each', () => {
  const d = D()
  const m = moveItems(d, ['pantry.cabinet.0'], 0, 1)
  const on = ['pantry.cabinet.0']
  assert.deepEqual(get(m, 'pantry.espresso'), { id: 'pantry.espresso', d: 'pantry.espresso', on, slot: 0 })
  assert.deepEqual(get(m, 'pantry.grinder'), { id: 'pantry.grinder', d: 'pantry.grinder', on, slot: 1 })
  // the microwave stands on cabinet 1 and the drinks fridge: both move, or neither
  refused(() => moveItems(d, ['pantry.cabinet.1'], 0, 1), 'top.split')
  const both = moveItems(d, ['pantry.cabinet.1', 'pantry.drinkfridge'], 0, 1)
  assert.deepEqual(get(both, 'pantry.microwave').on, ['pantry.cabinet.1', 'pantry.drinkfridge'])
  assert.ok(!('x' in get(both, 'pantry.microwave')) && !('nudge' in get(both, 'pantry.sink')))
  refused(() => moveItems(d, ['pantry.espresso'], 0, 1), 'top.alone')
  // selected with its host, a piece moves once
  assert.deepEqual(moveItems(d, ['pantry.cabinet.0', 'pantry.espresso'], 0, 1), m)
  // a copied counter gets copies of its pieces, on the copy
  const c = duplicate(d, ['pantry.cabinet.0'], 0, 2)
  assert.deepEqual(c.ids, ['i1'])
  assert.deepEqual(c.doc.items.slice(-3).map(it => [it.id, it.d, it.on, it.slot]), [
    ['i1', 'pantry.cabinet', undefined, undefined],
    ['i2', 'pantry.espresso', ['i1'], 0],
    ['i3', 'pantry.grinder', ['i1'], 1],
  ])
})

test('removing a counter removes what stands on it', () => {
  const d = D()
  const r = removeItems(d, ['pantry.cabinet.0'])
  for (const id of ['pantry.cabinet.0', 'pantry.espresso', 'pantry.grinder']) assert.equal(get(r, id), undefined, id)
  assert.equal(r.items.length, d.items.length - 3)
  const r1 = removeItems(d, ['pantry.cabinet.1'])
  assert.equal(get(r1, 'pantry.microwave'), undefined, 'a piece on two hosts goes with either')
  assert.equal(get(r1, 'pantry.drinkfridge'), get(d, 'pantry.drinkfridge'))
})

test('flip turns f over where the definition flips; otherwise the same document', () => {
  const d = D()
  // no movable definition flips yet (every one is 'none'): one for this test only, in this process
  assert.deepEqual(Catalog.all().filter(k => k.movable && k.flip !== 'none'), [])
  assert.equal(flipItems(d, ['tree.11.-12', 'desk.0', 'pantry.cabinet.0']), d)
  Catalog.register([item({ id: 'test.flip', group: 'office', flip: 'kit', size: [2, 1], mask: ['##'], movable: true })])
  const r = addItem(d, { d: 'test.flip', x: 40, y: 10, f: 1 })
  assert.equal(r.doc.items.at(-1).f, 1)
  const f = flipItems(freeze(r.doc), ['i1', 'desk.0'])
  assert.deepEqual(f.items.at(-1), { id: 'i1', d: 'test.flip', x: 40, y: 10 })
  assert.equal(get(f, 'desk.0'), get(d, 'desk.0'))
  assert.deepEqual(flipItems(freeze(f), ['i1']), r.doc)
  assert.equal(get(setItem(freeze(f), 'i1', { f: 1 }), 'i1').f, 1)
})

test('a top piece is added onto a host slot; anything else stands on a cell', () => {
  const d = D()
  const r = addItem(d, { d: 'pantry.espresso', on: ['pantry.island'], slot: 1 })
  assert.deepEqual(r.doc.items.at(-1), { id: 'i1', d: 'pantry.espresso', on: ['pantry.island'], slot: 1 })
  refused(() => addItem(d, { d: 'pantry.espresso', on: ['pantry.island'], slot: 2 }), 'top.host')
  refused(() => addItem(d, { d: 'pantry.espresso', on: ['desk.0'], slot: 0 }), 'top.host')
  refused(() => addItem(d, { d: 'pantry.espresso', on: ['nope'], slot: 0 }), 'top.host')
  refused(() => addItem(d, { d: 'pantry.espresso', x: 1, y: 1 }), 'top.host')
  refused(() => addItem(d, { d: 'desk', x: 1, y: 1, on: ['pantry.island'], slot: 0 }), 'top.host')
  refused(() => addItem(d, { d: 'desk', x: 65, y: 1 }), 'range')
  refused(() => addItem(d, { d: 'desk', x: 1.5, y: 1 }), 'value')
  refused(() => addItem(d, { d: 'desk', x: 1, y: 1, c: [3] }), 'value')
  refused(() => addItem(d, { d: 'tree', x: 1, y: 1, f: 1 }), 'value')
  refused(() => moveItems(d, ['desk.0'], 64, 0), 'range')
})

test('what the editor may not touch is refused, by code', () => {
  const d = D()
  refused(() => addItem(d, { d: 'nothing', x: 1, y: 1 }), 'def.unknown')
  for (const k of ['blocker', 'fishing-chair', 'block.restroom', 'stairs', 'scenery.lake.l'])
    refused(() => addItem(d, { d: k, x: 1, y: 1 }), 'def.fixed')
  for (const k of ['door.exit', 'door.plain', 'door.glass', 'wall.window', 'pantry.wallcab', 'clock'])
    refused(() => addItem(d, { d: k, x: 1, y: 1 }), 'mount')
  // the way out stays one door on one opening (the door invariant): never moved, flipped, copied or removed
  for (const op of [moveItems, removeItems, flipItems, duplicate]) refused(() => op(d, ['exit'], 1, 0), 'mount')
  refused(() => moveItems(d, ['wc'], 1, 0), 'def.fixed')
  refused(() => removeItems(d, ['lake']), 'def.fixed')
  refused(() => moveItems(d, ['nope'], 1, 0), 'item.unknown')
  refused(() => setItem(d, 'desk.0', { x: 3 }), 'patch.key')
  refused(() => setItem(d, 'desk.0', { c: [0, 3] }), 'value')
  refused(() => setItem(d, 'desk.0', { s: [99, 0] }), 'value')
  refused(() => reset(d, 'size'), 'reset.kind')
  refused(() => setCritters(d, { dogs: 'many' }), 'value')
})

test("an event's piece is placed only on its fixed cell, never moved or copied; reset never brings one", () => {
  const d = D()
  for (const fixed of LayoutDefault.eventItems('christmas')) {
    const r = addItem(d, { d: fixed.d, x: fixed.x, y: fixed.y })
    assert.deepEqual(r.doc.items.at(-1), { id: 'i1', d: fixed.d, x: fixed.x, y: fixed.y })
    refused(() => addItem(d, { d: fixed.d, x: fixed.x + 1, y: fixed.y }), 'event.fixed')
    for (const op of [moveItems, duplicate, flipItems]) refused(() => op(freeze(r.doc), ['i1'], 1, 0), 'event.fixed')
    refused(() => setItem(freeze(r.doc), 'i1', { c: [] }), 'event.fixed')
    assert.equal(removeItems(freeze(r.doc), ['i1']).items.length, d.items.length, 'the user may take it away')
  }
  const event = new Set(LayoutDefault.eventItems('christmas').map(it => it.d))
  const back = reset(d, 'default', { events: ['christmas'] })
  assert.deepEqual(back.items.filter(it => event.has(it.d)), [])
  assert.deepEqual(back, { ...LayoutDefault.make(), nextId: 1 })
  const blank = reset({ ...d, size: 's' }, 'blank')
  assert.deepEqual(blank, LayoutDefault.blank('s'))
  assert.notEqual(reset(d, 'default').items, reset(d, 'default').items, 'each reset its own copy')
})

test('setItem sets f, c and s; setCritters holds each animal to Catalog.ANIMALS', () => {
  const d = D()
  const s = setItem(d, 'desk.0', { c: [2, 1], s: [5, 5] })
  assert.deepEqual(get(s, 'desk.0'), { id: 'desk.0', d: 'desk', x: 1, y: 1, c: [2, 1], s: [5, 5] })
  assert.deepEqual(get(setItem(freeze(s), 'desk.0', { c: null, s: null }), 'desk.0'), get(d, 'desk.0'))
  const A = Catalog.ANIMALS
  const held = setCritters(d, { dogs: 9, bears: -1, birds: false }).critters
  assert.deepEqual(held, { dogs: A.dog, bears: 0, birds: false })
  assert.deepEqual(setCritters(d, { bears: 1 }).critters, { ...d.critters, bears: 1 })
  assert.deepEqual(setCritters(d, { dogs: 1.6 }).critters.dogs, 2)
})

test('each edit takes at most 2 ms on the heavy layout', () => {
  const H = freeze(heavy())
  const desks = H.items.filter(it => it.d === 'desk').slice(0, 16).map(it => it.id)
  const rocks = H.items.filter(it => it.d === 'rock').slice(0, 40).map(it => it.id)
  const ops = {
    addItem: () => addItem(H, { d: 'rock', x: 40, y: 10 }),
    moveItems: () => moveItems(H, [...desks, ...rocks, 'pantry.cabinet.0'], 1, 1),
    flipItems: () => flipItems(H, ['pantry.sofa', ...rocks]),
    removeItems: () => removeItems(H, [...rocks, 'pantry.cabinet.1']),
    duplicate: () => duplicate(H, [...desks, 'pantry.cabinet.0']),
    setItem: () => setItem(H, desks[0], { c: [1, 1] }),
    setCritters: () => setCritters(H, { dogs: 1 }),
    reset: () => reset(H, 'default'),
  }
  ops.reset()
  for (const [name, fn] of Object.entries(ops)) {
    const t = []
    for (let i = 0; i < 25; i++) {
      const t0 = performance.now()
      fn()
      t.push(performance.now() - t0)
    }
    t.sort((a, b) => a - b)
    const p50 = t[12]
    console.log(`  ${name}: p50 ${p50.toFixed(3)} ms, max ${t.at(-1).toFixed(3)} ms`)
    assert.ok(p50 <= 2, `${name} p50 ${p50} ms`)
  }
})

test('a move there and back draws what the default drew (op-log)', async () => {
  const d = D()
  const ids = [d.items.find(it => it.holiday).id, 'desk.0', d.items.find(it => it.d === 'bush').id]
  for (const id of ids) assert.ok(!('nudge' in get(d, id)), id)
  const there = moveItems(d, ids, 3, 2)
  const back = moveItems(freeze(there), ids, -3, -2)
  assert.notDeepEqual(back, d, 'the moved items now carry s')
  const [a, b, moved] = await Promise.all([drawn(d), drawn(back), drawn(there)])
  assert.deepEqual(b, a)
  assert.notDeepEqual(moved, a, 'the op-log sees the move')
})
