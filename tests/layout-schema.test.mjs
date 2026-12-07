// The layout document's shape (docs/specs/2026-11-20-island-builder-design.md §2): LayoutSchema.clean checks types,
// ranges and unique ids, nothing about geometry or the catalogue; LayoutMigrate.up brings an older document up to
// LayoutSchema.VERSION.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

const { LayoutSchema } = loadWeb('layout-schema')
const { LayoutMigrate } = loadWeb('layout-migrate')

const MIN = { v: 1, size: 'm', items: [] }
const doc = (more = {}) => ({ ...MIN, ...more })
const item = (more = {}) => ({ id: 'i1', d: 'desk', x: 1, y: 1, ...more })
const errorsOf = d => {
  const r = LayoutSchema.clean(d)
  assert.equal(r.ok, false, 'expected errors for ' + JSON.stringify(d).slice(0, 200))
  return r.errors
}
const hasPath = (d, path) => {
  const errs = errorsOf(d)
  assert.ok(
    errs.some(e => e.startsWith(path + ':') || e.startsWith(path + ' ')),
    `an error at ${path}, got ${JSON.stringify(errs)}`,
  )
}

test('the constants', () => {
  assert.equal(LayoutSchema.VERSION, 1)
  assert.equal(LayoutSchema.MAX_BYTES, 262144)
})

test('the smallest valid document passes and comes back equal, not the same object', () => {
  const r = LayoutSchema.clean(MIN)
  assert.deepEqual(r, { ok: true, doc: MIN })
  assert.notEqual(r.doc, MIN)
})

test('a full document with every kind of entry passes', () => {
  const full = {
    v: 1,
    size: 'm',
    floors: [{ y: 0, x: 0, n: 27, st: 'wood-light', lv: 1 }],
    paths: [
      { id: 'p1', k: 'tiles', y: 15, x: 22, n: 2, st: 'stone' },
      { id: 'p0', k: 'trail', pts: [[22, 15], [24.5, 19]] },
    ],
    cover: [{ x: 8, y: -9, k: 'flower' }],
    walls: [
      { e: '0,0,n', n: 27, k: 'wall', st: 'white' },
      { e: '8,0,w', n: 3, k: 'low', st: 'glass' },
      { e: '20,0,w', n: 6, k: 'planter' },
      { e: '0,7,w', n: 1, k: 'wall', st: 'white', open: 'door' },
    ],
    items: [
      { id: 'desk.0', d: 'desk', x: 1, y: 1 },
      { id: 'i31', d: 'pantry.cabinet', x: 21, y: 0, c: [2, 0], f: 1, s: [21, 0] },
      { id: 'i32', d: 'pantry.espresso', on: ['i31'], slot: 0 },
      { id: 'i33', d: 'pantry.fridge', x: 20, y: 0, nudge: [0.45, -0.95] },
      { id: 'i40', d: 'wall.window', at: '1,0,n', u: 0.6 },
      { id: 'exit', d: 'door.exit', at: '0,7,w' },
      { id: 'i50', d: 'scenery.lake.l', x: 21, y: 16, o: { ducks: true, fish: true, weed: true, lotus: true } },
      { id: 'tree.-3.-12', d: 'tree', x: -3, y: -12 },
      { id: 'fish', d: 'fishing-chair', x: 28, y: 20, hide: true },
    ],
    critters: { dogs: 3, bears: 2, birds: true },
    zones: [{ cell: [3, 2], project: 'ai-terrarium' }],
    nextId: 71,
  }
  const r = LayoutSchema.clean(full)
  assert.deepEqual(r.errors, undefined)
  assert.deepEqual(r.doc, full)
})

test('not an object, a wrong version or size, a missing item list', () => {
  for (const bad of [null, 3, 'x', []]) assert.ok(errorsOf(bad).length)
  hasPath(doc({ v: 2 }), 'v')
  hasPath(doc({ v: '1' }), 'v')
  hasPath(doc({ size: 'xl' }), 'size')
  hasPath({ v: 1, size: 'm' }, 'items')
})

test('a field of the wrong type is caught with its path', () => {
  const items = [item({ id: 'a' }), item({ id: 'b' }), item({ id: 'c' }), item({ id: 'd', x: '1' })]
  hasPath(doc({ items }), 'items[3].x')
  hasPath(doc({ items: [item({ d: 5 })] }), 'items[0].d')
  hasPath(doc({ items: [item({ d: '' })] }), 'items[0].d')
  hasPath(doc({ items: [item({ id: 7 })] }), 'items[0].id')
  hasPath(doc({ items: [item({ f: 2 })] }), 'items[0].f')
  hasPath(doc({ items: [item({ c: [1, -1] })] }), 'items[0].c')
  hasPath(doc({ items: [item({ s: [1] })] }), 'items[0].s')
  hasPath(doc({ items: [item({ on: 'a' })] }), 'items[0].on')
  hasPath(doc({ items: [item({ hide: 1 })] }), 'items[0].hide')
  hasPath(doc({ items: [item({ o: [] })] }), 'items[0].o')
  hasPath(doc({ items: ['x'] }), 'items[0]')
  hasPath(doc({ floors: [{ y: 0, x: 0, n: 27, st: 'wood-light', lv: 2 }] }), 'floors[0].lv')
  hasPath(doc({ floors: [{ y: 0, x: 0, n: 0, st: 'wood-light', lv: 1 }] }), 'floors[0].n')
  hasPath(doc({ walls: [{ e: '0,0,s', n: 1, k: 'wall' }] }), 'walls[0].e')
  hasPath(doc({ walls: [{ e: '0,0,n', n: 1, k: 3 }] }), 'walls[0].k')
  hasPath(doc({ walls: [{ e: '0,0,n', n: 1, k: 'wall', open: 'window' }] }), 'walls[0].open')
  hasPath(doc({ cover: [{ x: 1, y: 1, k: 4 }] }), 'cover[0].k')
  hasPath(doc({ paths: [{ id: 'p0', k: 'trail', pts: [[1, 'a']] }] }), 'paths[0].pts')
  hasPath(doc({ paths: [{ id: 'p0', k: 7 }] }), 'paths[0].k')
  hasPath(doc({ paths: [{ id: 'p0', k: 'tiles', x: 0, y: 0, n: 1 }] }), 'paths[0].st')
  hasPath(doc({ critters: { dogs: -1, bears: 0, birds: false } }), 'critters.dogs')
  hasPath(doc({ critters: { dogs: 1, bears: 0, birds: 'yes' } }), 'critters.birds')
  hasPath(doc({ zones: [{ cell: [1.5, 2], project: 'x' }] }), 'zones[0].cell')
  hasPath(doc({ zones: [{ at: [1, 2], project: 'x' }] }), 'zones[0].cell')
  hasPath(doc({ nextId: -1 }), 'nextId')
})

test('x and y are whole cells', () => {
  hasPath(doc({ items: [item({ x: 1.5 })] }), 'items[0].x')
  hasPath(doc({ items: [item({ y: -0.25 })] }), 'items[0].y')
  hasPath(doc({ cover: [{ x: 1.5, y: 1, k: 'flower' }] }), 'cover[0].x')
  // negative whole cells are fine: the lawn behind the office
  assert.equal(LayoutSchema.clean(doc({ items: [item({ x: -3, y: -12 })] })).ok, true)
})

test('an item stands somewhere: on a cell, on an edge or on other items', () => {
  hasPath(doc({ items: [{ id: 'a', d: 'desk' }] }), 'items[0]')
  hasPath(doc({ items: [{ id: 'a', d: 'desk', x: 1 }] }), 'items[0].y')
  hasPath(doc({ items: [{ id: 'a', d: 'clock', at: '0,12,e' }] }), 'items[0].at')
  hasPath(doc({ items: [{ id: 'a', d: 'clock', at: '0,12,w', u: 1 }] }), 'items[0].u')
  hasPath(doc({ items: [{ id: 'a', d: 'clock', at: '0,12,w', x: 0, y: 12 }] }), 'items[0].at')
  assert.equal(LayoutSchema.clean(doc({ items: [{ id: 'a', d: 'clock', at: '0,12,w', u: 0.8 }] })).ok, true)
})

test('u only with at; an item on an edge stands on no other item', () => {
  hasPath(doc({ items: [item({ u: 0.5 })] }), 'items[0].u')
  hasPath(doc({ items: [{ id: 'a', d: 'pantry.sink', on: ['b'], u: 0.5 }] }), 'items[0].u')
  hasPath(doc({ items: [{ id: 'a', d: 'clock', at: '0,12,w', on: ['b'] }] }), 'items[0].on')
})

test('a kind of path or wall it does not know passes (forward compatible); a known one is checked', () => {
  const d = doc({ paths: [{ id: 'p0', k: 'bridge', span: 3 }], walls: [{ e: '0,0,n', n: 2, k: 'fence' }] })
  assert.equal(LayoutSchema.clean(d).ok, true)
})

// One door, one record: an opening is filled by a door item on its edge, and a door hangs only in an opening.
const opening = (e = '0,7,w', n = 1) => ({ e, n, k: 'wall', st: 'white', open: 'door' })
const door = (at, id = 'exit') => ({ id, d: 'door.exit', at })
test('every edge of an opening holds exactly one door item', () => {
  assert.equal(LayoutSchema.clean(doc({ walls: [opening()], items: [door('0,7,w')] })).ok, true)
  hasPath(doc({ walls: [opening()] }), 'walls[0].open')
  hasPath(doc({ walls: [opening()], items: [door('0,7,w'), door('0,7,w', 'd2')] }), 'walls[0].open')
  // a two-edge opening needs a door on each edge
  hasPath(doc({ walls: [opening('0,7,w', 2)], items: [door('0,7,w')] }), 'walls[0].open')
  assert.equal(
    LayoutSchema.clean(doc({ walls: [opening('3,0,n', 2)], items: [door('3,0,n'), door('4,0,n', 'd2')] })).ok,
    true,
  )
  // a window in an opening is not a door: the opening stays empty
  hasPath(doc({ walls: [opening()], items: [{ id: 'w', d: 'wall.window', at: '0,7,w' }] }), 'walls[0].open')
})

test('every door item hangs on an opening', () => {
  hasPath(doc({ items: [door('0,7,w')] }), 'items[0].at')
  hasPath(doc({ walls: [opening()], items: [door('0,7,w'), door('0,3,w', 'd2')] }), 'items[1].at')
  hasPath(doc({ walls: [{ ...opening(), open: undefined }], items: [door('0,7,w')] }), 'items[0].at')
  hasPath(doc({ walls: [opening()], items: [{ id: 'exit', d: 'door.exit', x: 0, y: 7 }] }), 'items[0].at')
})

test('a nudge is under one cell either way', () => {
  hasPath(doc({ items: [item({ nudge: [1, 0] })] }), 'items[0].nudge')
  hasPath(doc({ items: [item({ nudge: [0, -1] })] }), 'items[0].nudge')
  hasPath(doc({ items: [item({ nudge: [0.5] })] }), 'items[0].nudge')
  assert.equal(LayoutSchema.clean(doc({ items: [item({ nudge: [-0.99, 0.5] })] })).ok, true)
})

test('ids are unique across items and paths', () => {
  hasPath(doc({ items: [item({ id: 'a' }), item({ id: 'a' })] }), 'items[1].id')
  hasPath(doc({ items: [item({ id: 'p0' })], paths: [{ id: 'p0', k: 'trail', pts: [[0, 0], [1, 1]] }] }), 'paths[0].id')
})

test('a document over MAX_BYTES is refused', () => {
  const big = doc({ items: [item({ note: 'x'.repeat(LayoutSchema.MAX_BYTES) })] })
  assert.ok(errorsOf(big).some(e => /MAX_BYTES/.test(e)))
})

test('unknown keys are kept, at the top and in an item (forward compatible)', () => {
  const d = doc({ future: { a: 1 }, items: [item({ glow: 3 })] })
  const r = LayoutSchema.clean(d)
  assert.equal(r.ok, true)
  assert.deepEqual(r.doc.future, { a: 1 })
  assert.equal(r.doc.items[0].glow, 3)
})

test('LayoutMigrate.up: the current version passes through, others are refused', () => {
  const d = doc({ items: [item()] })
  assert.deepEqual(LayoutMigrate.up(d), { doc: d, from: 1 })
  assert.match(LayoutMigrate.up(doc({ v: 2 })).error, /newer/)
  for (const bad of [null, 'x', {}, doc({ v: 0 }), doc({ v: 1.5 })]) assert.ok(LayoutMigrate.up(bad).error)
})

// Counter-top precedence (web/layout-schema.js header): nudge is an offset off x, y and slot a slot of what the item
// stands on, so each needs its anchor; with both x, y + nudge and on + slot, x, y + nudge places it in phase 1.
test('nudge only with x, y; slot only with on; both pairs together pass', () => {
  hasPath(doc({ items: [{ id: 'a', d: 'pantry.sink', on: ['b'], nudge: [0.5, 0] }] }), 'items[0].nudge')
  hasPath(doc({ items: [{ id: 'a', d: 'clock', at: '0,12,w', nudge: [0.5, 0] }] }), 'items[0].nudge')
  hasPath(doc({ items: [item({ slot: 0 })] }), 'items[0].slot')
  const both = { id: 'a', d: 'pantry.espresso', x: 21, y: 0, nudge: [0.4, 0.2], on: ['b'], slot: 1 }
  assert.equal(LayoutSchema.clean(doc({ items: [{ id: 'b', d: 'pantry.cabinet', x: 21, y: 0 }, both] })).ok, true)
})

// A desk is a seat: hide on a desk is refused rather than half-honoured (whole-branch review of phase 1).
test('a desk may not be hidden; another item may', () => {
  hasPath(doc({ items: [item({ hide: true })] }), 'items[0].hide')
  hasPath(doc({ items: [item({ d: 'desk.l', hide: true })] }), 'items[0].hide')
  assert.equal(LayoutSchema.clean(doc({ items: [item({ hide: false })] })).ok, true)
  assert.equal(LayoutSchema.clean(doc({ items: [item({ d: 'desk-lamp', hide: true })] })).ok, true)
})

// GĐ2 Task 6: holiday says a tree stands as the holiday's tree; on anything else it is refused.
test('holiday only on a tree, and only true or false', () => {
  const tree = { id: 't', d: 'tree', x: 30, y: 2 }
  assert.equal(LayoutSchema.clean(doc({ items: [{ ...tree, holiday: true }] })).ok, true)
  assert.equal(LayoutSchema.clean(doc({ items: [{ ...tree, holiday: false }] })).ok, true)
  hasPath(doc({ items: [{ ...tree, holiday: 1 }] }), 'items[0].holiday')
  hasPath(doc({ items: [item({ holiday: true })] }), 'items[0].holiday')
  hasPath(doc({ items: [{ id: 'b', d: 'bush', x: 30, y: 2, holiday: false }] }), 'items[0].holiday')
})

// GĐ3 Task 1: a floor and a wall may name their colour, an index into their style's colour axis.
test('c on a floor or a wall is optional, a whole number >= 0', () => {
  const floor = c => ({ y: 0, x: 0, n: 2, st: 'tile', lv: 0, c })
  const wall = c => ({ e: '0,0,n', n: 2, k: 'wall', st: 'brick', c })
  assert.equal(LayoutSchema.clean(doc({ floors: [floor(0), floor(2)], walls: [wall(1)] })).ok, true)
  assert.equal(LayoutSchema.clean(doc({ floors: [{ y: 0, x: 0, n: 2, st: 'tile', lv: 0 }] })).ok, true)
  for (const bad of [-1, 1.5, '1', null]) {
    hasPath(doc({ floors: [floor(bad)] }), 'floors[0].c')
    hasPath(doc({ walls: [wall(bad)] }), 'walls[0].c')
  }
})

test('a zone assignment names a project of at most PROJECT_MAX characters', () => {
  const zone = project => doc({ zones: [{ cell: [1, 1], project }] })
  const P = LayoutSchema.PROJECT_MAX
  assert.equal(P, 64)
  assert.equal(LayoutSchema.clean(zone('p'.repeat(P))).ok, true)
  hasPath(zone('p'.repeat(P + 1)), 'zones[0].project')
  hasPath(zone('p'.repeat(100000)), 'zones[0].project')
})

// GĐ5 Task 12 round 2: f only on a piece whose definition flips (plan: "f chỉ khi flip !== 'none'"); a hand-edited
// document with f on one that does not (a tree) is kept, its f dropped, never the whole island refused
test('f on a piece that does not flip is dropped, the document kept; on one that flips it stays', () => {
  const r = LayoutSchema.clean(doc({ items: [{ id: 't', d: 'tree', x: 1, y: 1, f: 1 }, item({ id: 'k', f: 1 }),
    { id: 's', d: 'stairs', x: 4, y: 4, f: 1 }, { id: 'u', d: 'no.such', x: 6, y: 6, f: 1 }] }))
  assert.equal(r.ok, true, JSON.stringify(r.errors))
  assert.deepEqual(r.doc.items.map(it => [it.id, it.f]), [['t', undefined], ['k', 1], ['s', 1], ['u', 1]])
  assert.equal('f' in r.doc.items[0], false)
})

test('clean with maxErrors stops at that many errors; without, it lists them all', () => {
  const doc = { v: 1, size: 'm', items: Array.from({ length: 50 }, () => ({})) }
  const all = LayoutSchema.clean(doc)
  assert.equal(all.errors.length, 150)
  const some = LayoutSchema.clean(doc, { maxErrors: 20 })
  assert.equal(some.ok, false)
  assert.deepEqual(some.errors, all.errors.slice(0, 20))
})

// (a 2-way kit piece's turn written by the one rule, Catalog.turnOf: f 1, its painters' and an older page's reading)
test('r: validates 0..3 integer, omits 0 and strips r on non-rotatable pieces; a 2-way kit piece\'s r written f 1',
() => {
  for (const bad of [-1, 4, 1.5, '1', null, true]) hasPath(doc({ items: [item({ r: bad })] }), 'items[0].r')
  const r = LayoutSchema.clean(doc({
    items: [
      item({ id: 'd0', r: 0 }),
      item({ id: 'd1', r: 1 }),
      item({ id: 'd2', r: 2 }),
      item({ id: 'd3', r: 3 }),
      { id: 't', d: 'tree', x: 1, y: 1, r: 2 },
      { id: 'c', d: 'clock', at: '0,5,w', r: 1 },
      { id: 's', d: 'stairs', x: 4, y: 4, r: 3 },
      { id: 's0', d: 'stairs', x: 5, y: 4, r: 2 },
      { id: 'u', d: 'no.such', x: 6, y: 6, r: 2 },
    ],
  }))
  assert.equal(r.ok, true, JSON.stringify(r.errors))
  assert.deepEqual(r.doc.items.map(it => [it.id, it.r, it.f]), [
    ['d0', undefined, undefined],
    ['d1', 1, undefined],
    ['d2', 2, undefined],
    ['d3', 3, undefined],
    ['t', undefined, undefined],
    ['c', undefined, undefined],
    ['s', undefined, 1],
    ['s0', undefined, undefined],
    ['u', 2, undefined],
  ])
  assert.equal('r' in r.doc.items[0], false)
  assert.equal('r' in r.doc.items[4], false)
  assert.equal('r' in r.doc.items[5], false)
})
