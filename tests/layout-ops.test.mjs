// LayoutOps (web/layout-ops.js, GĐ2 Task 9): the editor's pure edits of a layout document. Every edit gives a
// document the schema takes, never touches the one handed in (the inputs here are deep-frozen), and refuses with an
// OpError code what it may not do. A move there and back draws the scene the default drew (the op-log,
// tests/layout-ops-draw.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { drawn } from './layout-ops-draw.mjs'
import { mulberry32 } from './scene-oplog.mjs'
import { heavy } from '../tools/fixtures/heavy-layout.js'
import { steady, timed } from './timing.mjs'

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

// Fix round 1: until LayoutBuild places a piece by on + slot (Task 16), a piece keeps x, y and its place on its host.
test('the pieces on a counter go with it, keeping their place on it: x, y along, nudge less the host\'s', () => {
  const d = D()
  const m = moveItems(d, ['pantry.cabinet.0'], 0, 1)
  const on = ['pantry.cabinet.0']
  // the cabinet's nudge [0.35, 0.05] is dropped, so each piece's nudge loses it; no slot, no s
  assert.deepEqual(get(m, 'pantry.cabinet.0'), { id: 'pantry.cabinet.0', d: 'pantry.cabinet', x: 21, y: 1, s: [21, 0] })
  assert.deepEqual(get(m, 'pantry.espresso'), { id: 'pantry.espresso', d: 'pantry.espresso', x: 22, y: 1,
    nudge: [-0.85, 0.07], on })
  assert.deepEqual(get(m, 'pantry.grinder'), { id: 'pantry.grinder', d: 'pantry.grinder', x: 22, y: 1,
    nudge: [-0.1, 0.13], on })
  // where each piece is drawn, off its host's drawn place, is what it was
  const place = (doc, id) => { const it = get(doc, id), [nx, ny] = it.nudge || [0, 0]; return [it.x + nx, it.y + ny] }
  const rel = (doc, id, host) => place(doc, id).map((v, i) => Math.round((v - place(doc, host)[i]) * 1e6) / 1e6)
  for (const id of ['pantry.espresso', 'pantry.grinder'])
    assert.deepEqual(rel(m, id, 'pantry.cabinet.0'), rel(d, id, 'pantry.cabinet.0'), id)
  // the microwave stands on cabinet 1 and the drinks fridge: both move, or neither; it takes cabinet 1's nudge off
  refused(() => moveItems(d, ['pantry.cabinet.1'], 0, 1), 'top.split')
  const both = moveItems(d, ['pantry.cabinet.1', 'pantry.drinkfridge'], 0, 1)
  assert.deepEqual(get(both, 'pantry.microwave'), { id: 'pantry.microwave', d: 'pantry.microwave', x: 25, y: 1,
    nudge: [-0.5, 0.07], on: ['pantry.cabinet.1', 'pantry.drinkfridge'] })
  assert.deepEqual(get(both, 'pantry.sink').nudge, [0.05, 0.07])
  refused(() => moveItems(d, ['pantry.espresso'], 0, 1), 'top.alone')
  // selected with its host, a piece moves once; a second move keeps it where it is on the host
  assert.deepEqual(moveItems(d, ['pantry.cabinet.0', 'pantry.espresso'], 0, 1), m)
  const m2 = moveItems(freeze(m), ['pantry.cabinet.0'], 2, 0)
  assert.deepEqual(get(m2, 'pantry.espresso'), { ...get(m, 'pantry.espresso'), x: 24 })
  // a copied counter gets copies of its pieces, on the copy, at their place on it
  const c = duplicate(d, ['pantry.cabinet.0'], 0, 2)
  assert.deepEqual(c.ids, ['i1'])
  assert.deepEqual(c.doc.items.slice(-3), [
    { id: 'i1', d: 'pantry.cabinet', x: 21, y: 2, s: [21, 0] },
    { id: 'i2', d: 'pantry.espresso', x: 22, y: 2, nudge: [-0.85, 0.07], on: ['i1'] },
    { id: 'i3', d: 'pantry.grinder', x: 22, y: 2, nudge: [-0.1, 0.13], on: ['i1'] },
  ])
  for (const doc of [m, both, m2, c.doc]) for (const it of doc.items) assert.ok(!('slot' in it), it.id)
})

test('a piece whose nudge reaches a whole cell carries it into x, y (each |nudge| < 1)', () => {
  const host = { id: 'h', d: 'pantry.cabinet', x: 30, y: 10, nudge: [0.9, -0.6] }
  const top = { id: 't', d: 'pantry.espresso', x: 31, y: 10, nudge: [-0.5, 0.7], on: ['h'] }
  const d = freeze({ ...LayoutDefault.blank('m'), items: [host, top] })
  const m = edit(d, x => moveItems(x, ['h'], 1, 0))
  // drawn at 30.5, 10.7 before (host 30.9, 9.4); after: host 31, 10, the piece 31 + 1 - 1.4, 10 + 1.3
  assert.deepEqual(get(m, 't'), { id: 't', d: 'pantry.espresso', x: 31, y: 11, nudge: [-0.4, 0.3], on: ['h'] })
})

// GĐ3 Task 8: the code 'mount' is gone. A wall piece standing on a cell (the pantry's) is edited like any piece on a
// cell; one on an edge moves along the walls (moveMount), never by cells (value).
test('a movable wall piece standing on a cell is edited on cells; one on an edge never moves by cells', () => {
  const d = D()
  for (const id of ['pantry.wallcab', 'pantry.neon']) {
    const it = get(d, id)
    assert.ok(it && !('at' in it) && Catalog.get(it.d).layer === 'mount' && Catalog.get(it.d).movable, id)
    const r = edit(d, x => removeItems(x, [id]))
    assert.equal(get(r, id), undefined)
    assert.equal(r.items.length, d.items.length - 1)
    const { nudge, ...rest } = it
    assert.deepEqual(get(edit(d, x => moveItems(x, [id], 1, 0)), id), { ...rest, x: it.x + 1, s: [it.x, it.y] })
    refused(() => addItem(d, { d: it.d, x: 30, y: 10, at: '1,0,n' }), 'value')
    // added on a cell (where the 'mount' refusal stood): a new item there, as any piece on a cell
    const add = edit(d, x => addItem(x, { d: it.d, x: 30, y: 10 }))
    assert.deepEqual(add.doc.items.at(-1), { id: add.id, d: it.d, x: 30, y: 10 })
  }
  for (const id of ['clock', 'window.0', 'exit'])
    for (const op of [moveItems, duplicate, flipItems]) refused(() => op(d, [id], 1, 0), 'value')
  refused(() => setItem(d, 'clock', { c: [] }), 'value')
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
  // no movable definition on a cell flips its own way ('kit') but the stairs (the shell's; what hangs on an edge never
  // flips); since GĐ5 Task 12 the furniture flips as its mirror image (tests/mirror-flip.test.mjs), the trees never:
  // one 'kit' piece for this test only, in this process
  assert.deepEqual(Catalog.all().filter(k => k.movable && k.flip === 'kit' && k.layer !== 'mount').map(k => k.id),
    ['stairs'])
  assert.equal(flipItems(d, ['tree.11.-12', 'tree.12.-13']), d)
  Catalog.register([item({ id: 'test.flip', group: 'office', flip: 'kit', size: [2, 1], mask: ['##'], movable: true })])
  const r = addItem(d, { d: 'test.flip', x: 40, y: 10, f: 1 })
  assert.equal(r.doc.items.at(-1).f, 1)
  const f = flipItems(freeze(r.doc), ['i1', 'tree.11.-12'])
  assert.deepEqual(f.items.at(-1), { id: 'i1', d: 'test.flip', x: 40, y: 10 })
  assert.equal(get(f, 'tree.11.-12'), get(d, 'tree.11.-12'))
  assert.deepEqual(flipItems(freeze(f), ['i1']), r.doc)
  assert.equal(get(setItem(freeze(f), 'i1', { f: 1 }), 'i1').f, 1)
})

test('a top piece stands in a free slot of a host, never on a cell; anything else stands on a cell', () => {
  const d = D()
  // Task 16: on + slot, no x, y; the slot held (cabinet 0: the espresso and grinder) or none free -> top.full
  assert.deepEqual(get(edit(d, x => addItem(x, { d: 'pantry.espresso', on: ['pantry.island'], slot: 1 })).doc, 'i1'),
    { id: 'i1', d: 'pantry.espresso', on: ['pantry.island'], slot: 1 })
  refused(() => addItem(d, { d: 'pantry.espresso', on: ['pantry.cabinet.0'], slot: 0 }), 'top.full')
  refused(() => addItem(d, { d: 'pantry.espresso', on: ['pantry.cabinet.0'] }), 'top.full')
  refused(() => addItem(d, { d: 'pantry.espresso', on: ['pantry.fridge'], slot: 0 }), 'top.host')
  refused(() => addItem(d, { d: 'pantry.espresso', on: ['pantry.grinder'], slot: 0 }), 'top.host')
  refused(() => addItem(d, { d: 'pantry.espresso', on: ['pantry.island'], slot: 2 }), 'value')
  refused(() => addItem(d, { d: 'pantry.espresso', x: 1, y: 1 }), 'top.host')
  refused(() => addItem(d, { d: 'desk', x: 1, y: 1, on: ['pantry.island'], slot: 0 }), 'top.host')
  refused(() => addItem(d, { d: 'desk', x: 65, y: 1 }), 'range')
  refused(() => addItem(d, { d: 'desk', x: 1.5, y: 1 }), 'value')
  refused(() => addItem(d, { d: 'desk', x: 1, y: 1, c: [3] }), 'value')
  refused(() => addItem(d, { d: 'tree', x: 1, y: 1, f: 1 }), 'value')
  // (f only where the definition flips, as clean keeps it: a piece that turns but does not flip, final review M1)
  refused(() => addItem(d, { d: 'vending', x: 1, y: 1, f: 1 }), 'value')
  const v = addItem(d, { d: 'vending', x: 1, y: 1, r: 1 })
  refused(() => setItem(v.doc, v.id, { f: 1 }), 'value')
  refused(() => moveItems(d, ['desk.0'], 64, 0), 'range')
})

test('what the editor may not touch is refused, by code', () => {
  const d = D()
  refused(() => addItem(d, { d: 'nothing', x: 1, y: 1 }), 'def.unknown')
  // (the restroom is movable since GĐ3 Task 11: tests/restroom-move.test.mjs)
  // (the lake and the mountain are movable since GĐ4b Task 4, tests/scenery-edit.test.mjs; the falls since Task 5,
  // tests/falls-item.test.mjs; the pavilion and the fishing chair since Task 6, tests/lake-pieces.test.mjs: the
  // blocker is the fixed piece left)
  for (const k of ['blocker']) refused(() => addItem(d, { d: k, x: 1, y: 1 }), 'def.fixed')
  // a door or a hung piece goes up on an edge (at), never on a cell
  for (const k of ['door.exit', 'door.plain', 'door.glass', 'wall.window', 'clock'])
    refused(() => addItem(d, { d: k, x: 1, y: 1 }), 'value')
  refused(() => moveItems(d, ['blocker.26.0'], 1, 0), 'def.fixed')
  refused(() => removeItems(d, ['blocker.26.0']), 'def.fixed')
  // (Task 6: the chair moves, and its first move shows it; the pavilion goes)
  assert.equal(moveItems(d, ['fish'], 1, 0).items.find(it => it.id === 'fish').hide, undefined)
  assert.ok(!removeItems(d, ['pavilion']).items.some(it => it.id === 'pavilion'))
  refused(() => setItem(d, 'desk.0', { o: { ducks: false } }), 'value')
  refused(() => setItem(d, 'lake', { o: { ducks: 'no' } }), 'value')
  refused(() => setItem(d, 'lake', { o: { boats: false } }), 'value')
  refused(() => moveItems(d, ['nope'], 1, 0), 'item.unknown')
  refused(() => setItem(d, 'desk.0', { x: 3 }), 'patch.key')
  refused(() => setItem(d, 'desk.0', { c: [0, 3] }), 'value')
  refused(() => setItem(d, 'desk.0', { s: [99, 0] }), 'value')
  refused(() => reset(d, 'size'), 'reset.kind')
  refused(() => setCritters(d, { dogs: 'many' }), 'value')
  for (const birds of [1, 'yes', null]) refused(() => setCritters(d, { birds }), 'value')
})

// GĐ3 Task 12: the event's pieces the default places itself, the big tree and the church (no event's now), are
// movable: placed and moved anywhere (the rules say where they may stand), one of each (their max), never flipped
test("the event's pieces are placed and moved like any movable piece; reset never brings one", () => {
  const d = D()
  for (const fixed of LayoutDefault.eventItems('christmas')) {
    const r = addItem(d, { d: fixed.d, x: fixed.x, y: fixed.y })
    assert.deepEqual(r.doc.items.at(-1), { id: 'i1', d: fixed.d, x: fixed.x, y: fixed.y })
    assert.deepEqual(addItem(d, { d: fixed.d, x: fixed.x + 1, y: fixed.y }).doc.items.at(-1).x, fixed.x + 1)
    assert.equal(get(moveItems(freeze(r.doc), ['i1'], 1, 0), 'i1').x, fixed.x + 1)
    refused(() => duplicate(freeze(r.doc), ['i1'], 1, 0), 'limit.item')
    const doc = freeze(r.doc)
    assert.equal(flipItems(doc, ['i1']), doc, 'never flipped')
    // restyled like any movable piece (neither has a colour axis: no colour but none; the shape tile is kept)
    assert.deepEqual(get(setItem(doc, 'i1', { c: [], s: [fixed.x, fixed.y] }), 'i1'), {
      ...r.doc.items.at(-1),
      c: [],
      s: [fixed.x, fixed.y],
    })
    refused(() => setItem(doc, 'i1', { c: [0] }), 'value')
    assert.equal(removeItems(freeze(r.doc), ['i1']).items.length, d.items.length, 'the user may take it away')
  }
  const event = new Set(LayoutDefault.eventItems('christmas').map(it => it.d))
  const back = reset(d, 'default', { events: ['christmas'] })
  assert.deepEqual(back.items.filter(it => event.has(it.d)), [])
  assert.deepEqual(back, { ...LayoutDefault.make(), nextId: 1 })
  const blank = reset({ ...d, size: 's' }, 'blank')
  // (Clear all keeps the dogs and the birds, the bears off with no igloo: GĐ5 FW5 B11)
  assert.deepEqual(blank, { ...LayoutDefault.blank('s'), critters: { ...d.critters, bears: 0 } })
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
  // (GĐ2 Task 10 fix round 1: heavy() holds every definition at its own max where it can, desks and cabinets too, so
  // the copies are of 16 trees: Catalog.maxOf refuses a 33rd desk or a 9th cabinet)
  const trees = H.items.filter(it => it.d === 'tree').slice(0, 16).map(it => it.id)
  const ops = {
    addItem: () => addItem(H, { d: 'rock', x: 40, y: 10 }),
    moveItems: () => moveItems(H, [...desks, ...rocks, 'pantry.cabinet.0'], 1, 1),
    flipItems: () => flipItems(H, ['pantry.sofa', ...rocks]),
    removeItems: () => removeItems(H, [...rocks, 'pantry.cabinet.1']),
    duplicate: () => duplicate(H, trees),
    setItem: () => setItem(H, desks[0], { c: [1, 1] }),
    setCritters: () => setCritters(H, { dogs: 1 }),
    reset: () => reset(H, 'default'),
  }
  ops.reset()
  // each op read as the suite's timing gates read (tests/timing.mjs): the median of nine, up to three batches
  for (const [name, fn] of Object.entries(ops)) {
    const g = steady(timed(fn), 2)
    console.log(`  ${name}: p50 ${g.said}`)
    assert.ok(g.ok, `${name} p50 ${g.said}`)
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

// Fix round 1: what LayoutBuild cannot place (on + slot without x, y on no host's slot) is an issue and left out,
// never a NaN. Task 16: on + slot of a host stands in that slot (the next test).
test("the build leaves out an item it cannot place: issue 'top.place', no NaN in the drawing order", () => {
  const { LayoutBuild } = loadWeb('layout-build')
  const d = structuredClone(LayoutDefault.make())
  const e = get(d, 'pantry.espresso')
  for (const k of ['x', 'y', 'nudge']) delete e[k]
  e.slot = 5
  assert.ok(LayoutSchema.clean(d).ok)
  const B = LayoutBuild.build(d)
  assert.deepEqual(B.issues.map(i => [i.code, i.id]), [['top.place', 'pantry.espresso']])
  assert.equal(B.byId.get('pantry.espresso'), undefined)
  assert.equal(B.draw.nodes.find(n => n.id === 'pantry.espresso'), undefined)
  assert.deepEqual(badNodes(B), [])
})

// a node with a rectangle or depth that is not a number (a wall's z is -Infinity by design: it goes first)
const notNumber = v => typeof v !== 'number' || Number.isNaN(v)
const badNodes = B => B.draw.nodes.filter(n => [n.x0, n.y0, n.x1, n.y1, n.z].some(notNumber)).map(n => n.id)

// Fix round 1: random sequences of edits, on the default and on the heavy layout. Each edit's input is deep-frozen,
// its output passes the schema and builds with no 'top.place' issue and no NaN rectangle; a refusal is an OpError.
test('random edits of the default and the heavy layout stay sound', () => {
  const { LayoutBuild } = loadWeb('layout-build')
  const defs = Catalog.all().filter(k => k.movable && k.layer !== 'top' && k.layer !== 'mount').map(k => k.id)
  for (const [name, start, seed] of [['default', LayoutDefault.make(), 7], ['heavy', heavy(), 11]]) {
    const rnd = mulberry32(seed),
      int = (a, b) => a + Math.floor(rnd() * (b - a + 1)),
      pick = a => a[int(0, a.length - 1)]
    let doc = freeze(start),
      done = 0,
      refusedN = 0,
      tops = 0
    for (let step = 0; step < 60; step++) {
      // half the picks among the counters, the pieces on them and the wall pieces, where the edits are subtle
      const subtle = doc.items.filter(it => it.on || Catalog.get(it.d)?.surface || Catalog.get(it.d)?.layer === 'mount')
      const ids = Array.from({ length: int(1, 3) }, () => pick(rnd() < 0.5 && subtle.length ? subtle : doc.items).id)
      const k = int(0, 7)
      let out
      try {
        // Task 16: now and then a piece into a slot (a new one, or one moved there), anywhere a host has a top
        const hostIds = doc.items.filter(it => Catalog.get(it.d)?.surface && !it.on).map(it => it.id)
        const topIds = doc.items.filter(it => Catalog.get(it.d)?.layer === 'top').map(it => it.id)
        if (k === 0 && rnd() < 0.3 && topIds.length && hostIds.length)
          out = LayoutOps.moveOn(doc, pick(topIds), pick(hostIds))
        else if (k === 6 && rnd() < 0.3 && hostIds.length)
          out = addItem(doc, { d: pick(['pantry.espresso', 'pantry.grinder', 'pantry.sink']), on: [pick(hostIds)] }).doc
        else if (k === 0) out = moveItems(doc, ids, int(-2, 2), int(-2, 2))
        else if (k === 1) out = flipItems(doc, ids)
        else if (k === 2) out = removeItems(doc, ids)
        else if (k === 3) out = duplicate(doc, ids, int(-2, 2), int(-2, 2)).doc
        else if (k === 4)
          out = setItem(doc, ids[0], rnd() < 0.5 ? { c: [int(0, 2)] } : { s: [int(-5, 40), int(-5, 30)] })
        else if (k === 5) out = setCritters(doc, { dogs: int(-1, 5), bears: int(0, 3), birds: rnd() < 0.5 })
        else if (k === 6) out = addItem(doc, { d: pick(defs), x: int(-5, 40), y: int(-15, 30) }).doc
        else if (step === 30) out = reset(doc, pick(['default', 'blank']))
        else {
          // a host with everything its pieces stand on, moved or copied: the pieces go with it
          const hosts = doc.items.filter(it => Catalog.get(it.d)?.surface && doc.items.some(t => t.on?.includes(it.id)))
          if (!hosts.length) continue
          const group = new Set([pick(hosts).id])
          for (const t of doc.items) if (t.on?.some(h => group.has(h))) t.on.forEach(h => group.add(h))
          const [dx, dy] = [int(-2, 2), int(-2, 2) || 1]
          out = rnd() < 0.5 ? moveItems(doc, [...group], dx, dy) : duplicate(doc, [...group], dx, dy).doc
        }
      } catch (e) {
        assert.ok(e instanceof OpError, `${name} step ${step}: ${e.stack}`)
        refusedN++
        continue
      }
      const r = LayoutSchema.clean(out)
      assert.ok(r.ok, `${name} step ${step}: ${JSON.stringify(r.errors)}`)
      const B = LayoutBuild.build(out)
      assert.deepEqual(B.issues.filter(i => i.code === 'top.place'), [], `${name} step ${step}`)
      assert.deepEqual(badNodes(B), [], `${name} step ${step}`)
      if (out.items.some(it => it.on && !doc.items.includes(it))) tops++
      doc = freeze(out)
      done++
    }
    assert.ok(done >= 20 && refusedN >= 1 && tops >= 1, `${name}: ${done} edits, ${refusedN} refused, ${tops} carried`)
  }
})

// ---- Task 16: pieces in slots (on + slot), moved from slot to slot, copied; LayoutBuild stands them there ----
const { LayoutSlots } = loadWeb('layout-slots')
const { moveOn } = LayoutOps
const slotted = (doc, id, slot) => {
  const { x, y, nudge, ...rest } = get(doc, id)
  return { ...rest, slot }
}

test("the default's espresso and grinder in cabinet 0's slots 0 and 1 draw today's picture (op-log): z = surface.z", async () => {
  const d = D()
  const s = { ...d, items: d.items.map(it => (it.id === 'pantry.espresso' ? slotted(d, it.id, 0)
    : it.id === 'pantry.grinder' ? slotted(d, it.id, 1) : it)) }
  assert.ok(LayoutSchema.clean(s).ok)
  const { LayoutBuild } = loadWeb('layout-build')
  const B = LayoutBuild.build(s)
  assert.deepEqual(B.issues, [])
  const art = p => [p.it.x + p.it.nudge[0], p.it.y + p.it.nudge[1]].map(v => Math.round(v * 1e6) / 1e6)
  assert.deepEqual(art(B.byId.get('pantry.espresso')), [21.5, 0.12])
  assert.deepEqual(art(B.byId.get('pantry.grinder')), [22.25, 0.18])
  const [a, b] = await Promise.all([drawn(d), drawn(s)])
  assert.deepEqual(b, a, 'the same picture: the cabinet top (surface.z 14) is the counter pieces\' rz 14')
})

test('an espresso into slot 1 of a cabinet stands there, right after its host; the cabinet moved, it follows', () => {
  const { LayoutBuild } = loadWeb('layout-build')
  const d0 = freeze(removeItems(D(), ['pantry.grinder']))
  const { doc, id } = edit(d0, x => addItem(x, { d: 'pantry.espresso', on: ['pantry.cabinet.0'], slot: 1 }))
  assert.deepEqual(get(doc, id), { id, d: 'pantry.espresso', on: ['pantry.cabinet.0'], slot: 1 })
  const where = (B, host) => {
    const p = B.byId.get(id), h = B.byId.get(host)
    return { art: [p.it.x + p.it.nudge[0], p.it.y + p.it.nudge[1]], want: LayoutSlots.at(h.it, h.def, 1) }
  }
  let B = LayoutBuild.build(doc)
  let w = where(B, 'pantry.cabinet.0')
  w.art.forEach((v, i) => assert.ok(Math.abs(v - w.want[i]) < 1e-9, `${w.art} ${w.want}`))
  assert.deepEqual(w.want, [22.25, 0.18])
  // drawn as a child of the cabinet: right after it and its earlier children
  const ids = B.draw.nodes.map(n => n.id),
    at = ids.indexOf(id),
    host = ids.findLastIndex(n => n === 'pantry.cabinet.0' || n.startsWith('pantry.cabinet.0#'))
  const between = ids.slice(host + 1, at)
  assert.ok(host >= 0 && at > host && between.every(n => n === 'pantry.espresso'), ids.slice(host, at + 1).join())
  // the cabinet moved two cells along y: the piece in its slot follows (its document entry unchanged)
  const m = edit(freeze(doc), x => moveItems(x, ['pantry.cabinet.0'], 0, 2))
  assert.deepEqual(get(m, id), get(doc, id))
  B = LayoutBuild.build(m)
  w = where(B, 'pantry.cabinet.0')
  assert.deepEqual(w.want, [21.9, 2.13])
  w.art.forEach((v, i) => assert.ok(Math.abs(v - w.want[i]) < 1e-9, `${w.art} ${w.want}`))
  assert.deepEqual(B.issues, [])
})

test('moveOn: a piece into another slot or host; held -> top.full, no top -> top.host; x, y and nudge dropped', () => {
  const d = D()
  const m = edit(d, x => moveOn(x, 'pantry.espresso', 'pantry.island', 1))
  assert.deepEqual(get(m, 'pantry.espresso'), { id: 'pantry.espresso', d: 'pantry.espresso', on: ['pantry.island'],
    slot: 1 })
  assert.equal(moveOn(freeze(m), 'pantry.espresso', 'pantry.island', 1), m, 'where it is: the same document')
  assert.equal(get(edit(freeze(m), x => moveOn(x, 'pantry.espresso', 'pantry.island')), 'pantry.espresso').slot, 0)
  refused(() => moveOn(d, 'pantry.espresso', 'pantry.cabinet.1', 0), 'top.full')
  // into its own slot, by number: it leaves today's x, y + nudge for the slot
  assert.deepEqual(get(moveOn(d, 'pantry.espresso', 'pantry.cabinet.0', 0), 'pantry.espresso').slot, 0)
  refused(() => moveOn(d, 'pantry.espresso', 'pantry.cabinet.0', 1), 'top.full')
  refused(() => moveOn(d, 'pantry.espresso', 'pantry.fridge', 0), 'top.host')
  refused(() => moveOn(d, 'pantry.espresso', 'nope', 0), 'top.host')
  refused(() => moveOn(d, 'desk.0', 'pantry.island', 0), 'top.host')
  // by cells, alone, still refused
  refused(() => moveItems(m, ['pantry.espresso'], 1, 0), 'top.alone')
})

test('duplicate: a host copies its slotted pieces into the copy; a lone piece takes a free slot of its host', () => {
  const { doc: d1, id } = addItem(D(), { d: 'pantry.espresso', on: ['pantry.island'], slot: 0 })
  const d = freeze(d1)
  // the island with its piece: the copy's piece in the same slot of the copy
  const c = edit(d, x => duplicate(x, ['pantry.island'], 0, 3))
  const [isl, pc] = c.doc.items.slice(-2)
  assert.deepEqual(c.ids, [isl.id])
  assert.deepEqual(pc, { id: pc.id, d: 'pantry.espresso', on: [isl.id], slot: 0 })
  // the piece alone: into slot 1 of the island; again: the island is full
  const one = edit(d, x => duplicate(x, [id]))
  assert.deepEqual(one.doc.items.at(-1), { id: one.ids[0], d: 'pantry.espresso', on: ['pantry.island'], slot: 1 })
  refused(() => duplicate(freeze(one.doc), [id]), 'top.full')
  refused(() => duplicate(d, ['pantry.sink']), 'top.full')
  // its max (3 espresso machines) holds for the copies too
  const two = edit(freeze(one.doc), x => moveOn(x, id, 'shelf', 0))
  refused(() => duplicate(freeze(two), [one.ids[0]]), 'limit.item')
})

test('the top pieces the editor offers, and the hosts with a surface they go to', () => {
  const tops = Catalog.all().filter(k => k.layer === 'top' && k.movable)
  // (Phase 1 of 07/12/2026: twelve desk and counter pieces)
  assert.deepEqual(tops.map(k => k.id).sort(), ['aroma-diffuser', 'cake-stand', 'desk-organizer', 'fruit-bowl',
    'globe-stand', 'lamp.desk', 'mech-kb-case', 'mini-succulent', 'pantry.espresso', 'pantry.grinder',
    'pantry.microwave', 'pantry.sink', 'pos-register', 'pourover-set', 'rice-cooker', 'rubber-duck', 'waffle-maker'])
  const hosts = Catalog.all().filter(k => k.surface).map(k => k.id).sort()
  // (GĐ5 FW5: the one-cell bookshelf and the island bar the inventory offers, the old ones kept; the Shinden desk
  // holds a top piece as the desk does, 07/12/2026)
  assert.deepEqual(hosts, ['bookshelf', 'bookshelf.one', 'coffee-bar', 'desk', 'desk.shinden', 'island-bar',
    'pantry.cabinet', 'pantry.island', 'shelf', 'table.dining', 'table.pantry'])
})

// ---- Task 16 fix round 1 ----
test('a copy of a device has its own prop: its own light and the prop its spot names', () => {
  const { LayoutBuild } = loadWeb('layout-build')
  const d0 = freeze(removeItems(D(), ['pantry.grinder']))
  const { doc } = duplicate(d0, ['pantry.espresso'])
  const copy = doc.items.at(-1).id
  const B = LayoutBuild.build(doc), P = B.props
  const a = P.light('pantry.espresso'), b = P.light(copy)
  assert.ok(a >= 0 && b >= 0 && a !== b, `${a} ${b}`)
  assert.equal(P.names[a], 'espresso', "the first keeps today's name")
  assert.equal(P.names[b], 'espresso.1')
  // each one's spot names its own prop: using the copy lights the copy
  const spotOf = id => B.spots.find(sp => sp.key.startsWith(id + '#'))
  assert.equal(P.names.indexOf(spotOf('pantry.espresso').prop), a)
  assert.equal(P.names.indexOf(spotOf(copy).prop), b)
  // the default's table is today's
  assert.deepEqual(LayoutBuild.build(D()).props.names, loadWeb('layout-build').buildLegacy().propNames)
})

test("a piece's spot never stands on its host's footprint: on the island and on a pantry table", () => {
  const { LayoutBuild } = loadWeb('layout-build')
  let doc = addItem(D(), { d: 'table.pantry', x: 23, y: 10 }).doc
  const table = doc.items.at(-1).id
  doc = addItem(doc, { d: 'pantry.espresso', on: [table], slot: 0 }).doc
  const onTable = doc.items.at(-1).id
  doc = addItem(removeItems(doc, ['pantry.grinder']), { d: 'pantry.espresso', on: ['pantry.island'], slot: 0 }).doc
  const onIsland = doc.items.at(-1).id
  const B = LayoutBuild.build(doc)
  const solid = id => {
    const p = B.byId.get(id)
    return new Set(Catalog.footprint(p.def, p.it.f).cells.filter(c => c[2] === '#').map(c => (p.it.x + c[0]) + ',' + (p.it.y + c[1])))
  }
  const cells = new Set([...solid(table), ...solid('pantry.island')])
  for (const id of [onTable, onIsland]) {
    const sp = B.spots.filter(q => q.key.startsWith(id + '#'))
    assert.ok(sp.length, id)
    for (const q of sp) {
      assert.ok(!cells.has(Math.floor(q.pt[0]) + ',' + Math.floor(q.pt[1])), `${id} stands at ${q.pt}`)
      assert.ok(!cells.has(q.tile.join(',')), `${id} walks to ${q.tile}`)
    }
  }
  // the default's counter pieces stand where they stood
  const D0 = LayoutBuild.build(D())
  for (const id of ['pantry.espresso', 'pantry.sink', 'pantry.microwave'])
    assert.deepEqual(D0.spots.find(q => q.key === id + '#0'), loadWeb('layout-build').LayoutBuild.build(D()).spots.find(q => q.key === id + '#0'))
})

test('a desk lamp stands on a desk (one slot on its top), counted with the lamps', () => {
  const { LayoutBuild } = loadWeb('layout-build')
  const { LayoutRules } = loadWeb('layout-rules')
  const d = D()
  const { doc, id } = edit(d, x => addItem(x, { d: 'lamp.desk', on: ['desk.0'] }))
  assert.deepEqual(get(doc, id), { id, d: 'lamp.desk', on: ['desk.0'], slot: 0 })
  refused(() => addItem(doc, { d: 'lamp.desk', on: ['desk.0'] }), 'top.full')
  const B = LayoutBuild.build(doc), p = B.byId.get(id)
  assert.deepEqual([p.it.x + p.it.nudge[0], p.it.y + p.it.nudge[1]], [2.15, 1])
  assert.equal(LayoutRules.counts(doc).lamp, LayoutRules.counts(d).lamp + 1)
  assert.deepEqual(LayoutRules.check(doc, B).filter(q => q.cls === 'reject'), [])
  // the desk moved, its lamp rides it
  const m = moveItems(freeze(doc), ['desk.0'], 0, -3)
  const q = LayoutBuild.build(m).byId.get(id)
  assert.deepEqual([q.it.x + q.it.nudge[0], q.it.y + q.it.nudge[1]], [2.15, -2])
})

// Whole-branch review of phase 2: a top piece in a slot (on + slot, no x, y) has no cell. Moved with its host it is
// left in its slot; one that reaches a move by cells without a host is refused top.place (a code the user can be told
// of), never 'range' on a cell NaN,NaN.
test('a slot piece moves with its host, left in its slot; one with no host and no cell is top.place, not range', () => {
  const d = freeze(LayoutOps.moveOn(D(), 'pantry.espresso', 'pantry.island'))
  assert.deepEqual(get(d, 'pantry.espresso'), { id: 'pantry.espresso', d: 'pantry.espresso', on: ['pantry.island'],
    slot: 0 })
  const moved = moveItems(d, ['pantry.island'], 1, 0)
  assert.equal(get(moved, 'pantry.espresso'), get(d, 'pantry.espresso'), 'the very item: it stands in the slot')
  refused(() => moveItems(d, ['pantry.espresso'], 1, 0), 'top.alone')
  // its host lost (a document that never went through the schema): no cell to move by
  const { on, ...lost } = get(d, 'pantry.espresso')
  const orphan = freeze({ ...d, items: d.items.map(it => (it.id === lost.id ? lost : it)) })
  refused(() => moveItems(orphan, ['pantry.espresso'], 1, 0), 'top.place')
  assert.ok(LayoutOps.CODES['top.place'])
})

test("resize: blank(size), the animals kept, nextId never down; the same size is refused (GĐ4a Task 8)", () => {
  const { LayoutRules } = loadWeb('layout-rules')
  const { LayoutBuild } = loadWeb('layout-build')
  let d = D()
  d = setCritters(addItem(d, { d: 'tree', x: 40, y: 10 }).doc, { dogs: 2, birds: false })
  assert.equal(d.nextId, 2)
  for (const size of ['l', 's']) {
    const out = edit(freeze(d), x => LayoutOps.resize(x, size))
    assert.equal(out.size, size)
    assert.deepEqual(out.items, LayoutDefault.blank(size).items)
    // (the bears off: no igloo on a blank island, GĐ5 FW5 B11)
    assert.deepEqual(out.critters, { ...d.critters, bears: 0 })
    assert.ok(out.nextId >= d.nextId)
    const b = LayoutBuild.build(out)
    assert.deepEqual(LayoutRules.check(out, b).filter(q => q.cls === 'reject' || q.cls === 'pending'), [])
  }
  const big = { ...d, nextId: 900 }
  assert.equal(LayoutOps.resize(big, 'l').nextId, 900)
  refused(() => LayoutOps.resize(d, 'm'), 'size.same')
  refused(() => LayoutOps.resize(d, 'xl'), 'reset.kind')
})
