import test from 'node:test'
import assert from 'node:assert/strict'

// A pure catalogue: loaded here with no React and no document on globalThis.
assert.equal(globalThis.React, undefined)
assert.equal(globalThis.document, undefined)
const { Catalog, resetCatalogForTest } = await import('../web/catalog.js')
const { ItemPaint } = await import('../web/item-paint.js')

const def = (id, over = {}) => ({
  id, group: 'office', name: 'catalog.' + id, size: [1, 1], mask: ['#'], ground: 'floor', layer: 'stand',
  block: 'mask', height: 20, surface: null, flip: 'none', colors: [], limit: 'total', spots: [], seats: [],
  props: [], light: null, label: null, asset: id, event: null, parts: null, entrances: null, rules: [],
  movable: false, max: 4, ...over,
})
// Registers the defs in a fresh catalogue and returns its problems.
const problemsOf = (...defs) => {
  resetCatalogForTest()
  Catalog.register(defs)
  return Catalog.problems()
}
const has = (list, re) => list.some(p => re.test(p))

test('a sound definition has no problems', () => {
  assert.deepEqual(problemsOf(def('t.ok')), [])
  assert.equal(Catalog.get('t.ok').id, 't.ok')
  assert.equal(Catalog.get('nope'), undefined)
  assert.equal(Catalog.all().length, 1)
  assert.equal(Catalog.byGroup('office').length, 1)
  assert.equal(Catalog.byGroup('pantry').length, 0)
})

test('problems: a null definition, one without an id, and a limit named like an inherited property are reported, not thrown', () => {
  assert.ok(has(problemsOf(null), /without an id/))
  const { id, ...noId } = def('t.x')
  assert.ok(has(problemsOf(noId), /without an id/))
  assert.ok(has(problemsOf(def('t.a', { limit: 'toString' })), /limit toString/))
})

test('problems: duplicate id', () => {
  assert.ok(has(problemsOf(def('t.a'), def('t.a')), /duplicate.*t\.a/))
})

test('problems: size against mask', () => {
  assert.ok(has(problemsOf(def('t.a', { size: [2, 1], mask: ['#'] })), /size.*mask/))
  assert.ok(has(problemsOf(def('t.a', { size: [1, 2], mask: ['#'] })), /size.*mask/))
  assert.ok(has(problemsOf(def('t.a', { mask: ['x'] })), /mask/))
  assert.deepEqual(problemsOf(def('t.a', { size: [2, 2], mask: ['#s', '..'] })), [])
})

test('problems: ground and layer outside the lists', () => {
  assert.ok(has(problemsOf(def('t.a', { ground: 'sky' })), /ground/))
  assert.ok(has(problemsOf(def('t.a', { layer: 'deep' })), /layer/))
})

test('problems: a top layer cannot carry a surface', () => {
  const surface = { z: 14, slots: [[0.2, 0.1]] }
  assert.ok(has(problemsOf(def('t.a', { layer: 'top', surface })), /top.*surface/))
  assert.deepEqual(problemsOf(def('t.a', { layer: 'stand', surface })), [])
})

test('problems: limit missing from LIMITS', () => {
  assert.ok(has(problemsOf(def('t.a', { limit: 'zeppelin' })), /limit/))
  for (const k of Object.keys(Catalog.LIMITS)) assert.deepEqual(problemsOf(def('t.a', { limit: k })), [])
})

test('problems: a spot on a solid cell needs host: true', () => {
  const spot = host => ({ act: 'x', tile: [0, 0], pt: [0.5, 0.5], front: false, prop: null, host })
  assert.ok(has(problemsOf(def('t.a', { spots: [spot(false)] })), /spot.*host/))
  assert.deepEqual(problemsOf(def('t.a', { spots: [spot(true)] })), [])
  const free = { ...spot(false), tile: [1, 0] }
  assert.deepEqual(problemsOf(def('t.a', { size: [2, 1], mask: ['#.'], spots: [free] })), [])
  // the footprint's one-cell ring is fine (a fridge's user stands in front of it), two cells out is not
  assert.deepEqual(problemsOf(def('t.a', { spots: [{ ...free }] })), [])
  assert.deepEqual(problemsOf(def('t.a', { spots: [{ ...free, tile: [-1, 1] }] })), [])
  assert.ok(has(problemsOf(def('t.a', { spots: [{ ...free, tile: [2, 0] }] })), /spot.*(ring|size)/))
  assert.ok(has(problemsOf(def('t.a', { spots: [{ ...free, tile: [0, -2] }] })), /spot.*(ring|size)/))
})

test('problems: seats only on a desk', () => {
  const seats = [{ tile: [0, 0], pt: [0.5, 0.5] }]
  assert.ok(has(problemsOf(def('t.a', { seats })), /seats.*desk/))
  assert.deepEqual(problemsOf(def('t.a', { seats, limit: 'desk' })), [])
})

test('problems: flip kind', () => {
  for (const f of ['kit', 'mirror', 'none']) assert.deepEqual(problemsOf(def('t.a', { flip: f })), [])
  assert.ok(has(problemsOf(def('t.a', { flip: 'spin' })), /flip/))
})

test('problems: colours are at most 4 axes of 2-4 colours', () => {
  const axis = n => Array.from({ length: n }, (_, i) => '#00000' + i)
  assert.deepEqual(problemsOf(def('t.a', { colors: [axis(2), axis(4), axis(3), axis(2)] })), [])
  assert.ok(has(problemsOf(def('t.a', { colors: [axis(2), axis(2), axis(2), axis(2), axis(2)] })), /colors/))
  assert.ok(has(problemsOf(def('t.a', { colors: [axis(1)] })), /colors/))
  assert.ok(has(problemsOf(def('t.a', { colors: [axis(5)] })), /colors/))
})

test('problems: group outside the list', () => {
  assert.ok(has(problemsOf(def('t.a', { group: 'zoo' })), /group/))
})

test('footprint: a 2x1 flips to 1x2 and its s cell moves with it', () => {
  const d = def('t.desk', { size: [2, 1], mask: ['#s'] })
  assert.deepEqual(Catalog.footprint(d, false), { w: 2, h: 1, cells: [[0, 0, '#'], [1, 0, 's']] })
  assert.deepEqual(Catalog.footprint(d, true), { w: 1, h: 2, cells: [[0, 0, '#'], [0, 1, 's']] })
})

test('footprint: 1x1 is unchanged by a flip and "." is omitted', () => {
  const one = def('t.one')
  assert.deepEqual(Catalog.footprint(one, true), Catalog.footprint(one, false))
  const l = def('t.l', { size: [2, 2], mask: ['#.', '##'] })
  assert.deepEqual(Catalog.footprint(l, false).cells, [[0, 0, '#'], [0, 1, '#'], [1, 1, '#']])
})

test('tables: limits, grounds, layers, groups, animals, cover', () => {
  assert.deepEqual(Catalog.LIMITS, {
    total: 400, desk: 32, plant: 120, lamp: 20, lake: 3, mountain: 2, falls: 2, restroom: 1, smoking: 1,
    church: 1, kennel: 3,
  })
  assert.deepEqual(Catalog.ANIMALS, { dog: 3, bear: 2, bird: 1 })
  assert.deepEqual([...Catalog.GROUNDS], ['floor', 'grass', 'both', 'water', 'shore'])
  assert.deepEqual([...Catalog.LAYERS], ['stand', 'low', 'flat', 'top', 'mount', 'ceiling', 'block', 'scenery'])
  assert.ok(Object.isFrozen(Catalog.GROUPS) && Object.isFrozen(Catalog.LIMITS))
  Catalog.registerCover(['flower'])
  assert.ok(Catalog.COVER instanceof Set && Catalog.COVER.has('flower'))
})

test('placeable: everything but the internal group', () => {
  assert.equal(Catalog.placeable(def('t.a')), true)
  assert.equal(Catalog.placeable(def('t.b', { group: 'internal' })), false)
})

test('the painter registry: register, get, missing, no second registration', () => {
  const fn = () => {}
  ItemPaint.register('t.painted', fn)
  assert.equal(ItemPaint.get('t.painted'), fn)
  assert.equal(ItemPaint.get('t.unpainted'), undefined)
  assert.deepEqual(ItemPaint.missing(['t.painted', 't.unpainted']), ['t.unpainted'])
  assert.throws(() => ItemPaint.register('t.painted', fn), /t\.painted/)
  assert.throws(() => ItemPaint.register('t.x', 'no'), /function/)
})

// Plan row B6: the server's checker imports the catalogue, so emptying it is no method of Catalog; only tests call
// resetCatalogForTest.
test('Catalog has no reset; nothing but the tests calls resetCatalogForTest', async () => {
  const fs = await import('node:fs')
  const path = await import('node:path')
  assert.equal('reset' in Catalog, false)
  const root = new URL('..', import.meta.url).pathname
  const files = ['server.js', ...['web', 'lib', 'tools', 'hub'].flatMap(d => fs.readdirSync(path.join(root, d),
    { recursive: true }).map(f => path.join(d, String(f))))].filter(f => /\.(m?js)$/.test(f))
  const callers = files.filter(f => fs.readFileSync(path.join(root, f), 'utf8').includes('resetCatalogForTest'))
  assert.deepEqual(callers, [path.join('web', 'catalog.js')])
})

// GD3 Task 4: a mask with '.' cells may declare holes: 'front' only when each '.' cell is in front of (behind(part,
// cell)) every part of the mask's greedy cover whose screen columns hold the cell's middle, either way round. 4-dir
// rotation (docs/specs/2026-12-05-asset-4dir-rotation-design.md §1-§3): the ways round are the turns r the definition
// takes (Rot.cell; r 0 alone for rot 1, 0 and 1 for rot 2, 0..3 for rot 4), no longer a swap of x and y, and the
// partition, whose two wings BuildOrder draws apart (§4.5), is not held to it.
test("problems: holes 'front' only where every hole is in front of the parts over it, either way round", () => {
  const L = ['###', '..#'], TREE = ['#.', '#.'], BACK = ['#..', '###']
  assert.deepEqual(problemsOf(def('t.l', { rot: 1, size: [3, 2], mask: L, holes: 'front' })), [])
  assert.deepEqual(problemsOf(def('t.tree', { rot: 1, size: [2, 2], mask: TREE, holes: 'front' })), [])
  // turned r = 1 the column is a row ('##' over '..'): its holes still in front
  assert.deepEqual(problemsOf(def('t.tree', { rot: 2, size: [2, 2], mask: TREE, holes: 'front' })), [])
  // turned r = 1 the L is '.#', '.#', '##': its holes 0,0 and 0,1 behind the column and the row
  assert.deepEqual(problemsOf(def('t.l', { rot: 2, size: [3, 2], mask: L, holes: 'front' })),
    ['t.l: holes 0,0 0,1 r=1 are behind a part'])
  // the hole (1, 0) behind the bottom row; turned r = 1 ('##', '#.', '#.') and r = 2 (the L) in front, r = 3 ('.#',
  // '.#', '##') the holes 0,0 and 0,1 behind: each turn reported on its own, and only the turns it takes
  assert.deepEqual(problemsOf(def('t.back', { rot: 1, size: [3, 2], mask: BACK, holes: 'front' })),
    ['t.back: holes 1,0 are behind a part'])
  assert.deepEqual(problemsOf(def('t.back', { rot: 4, size: [3, 2], mask: BACK, holes: 'front' })),
    ['t.back: holes 1,0 are behind a part', 't.back: holes 0,0 0,1 r=3 are behind a part'])
  // a piece that does not turn is held to r = 0 alone (the column turned r = 3 would hide its holes)
  assert.deepEqual(problemsOf(def('t.tree', { size: [2, 2], mask: TREE, holes: 'front' })), [])
  // the partition turns all four ways, its holes behind a wing at r = 1 and 2: drawn as two wings, no problem
  assert.deepEqual(problemsOf(def('partition', { rot: 4, size: [3, 2], mask: L, holes: 'front' })), [])
  assert.ok(has(problemsOf(def('t.dot', { size: [2, 2], mask: ['.#', '##'], holes: 'front' })), /t\.dot: holes/))
  assert.ok(has(problemsOf(def('t.what', { size: [2, 1], mask: ['#.'], holes: 'back' })), /t\.what: holes/))
  assert.deepEqual(problemsOf(def('t.none', { size: [2, 1], mask: ['#.'] })), [])
  // the cover at each turn (r applied), and a legacy flip (true) of a rot 4 piece is r = 3 (§2)
  const l4 = def('t.l', { rot: 4, size: [3, 2], mask: L })
  assert.deepEqual(Catalog.parts(l4, false), [[0, 0, 3, 1], [2, 1, 3, 2]])
  assert.deepEqual(Catalog.parts(l4, 0), [[0, 0, 3, 1], [2, 1, 3, 2]])
  assert.deepEqual(Catalog.parts(l4, 1), [[1, 0, 2, 2], [0, 2, 2, 3]])
  assert.deepEqual(Catalog.parts(l4, 2), [[0, 0, 1, 1], [0, 1, 3, 2]])
  assert.deepEqual(Catalog.parts(l4, 3), [[0, 0, 2, 1], [0, 1, 1, 3]])
  assert.deepEqual(Catalog.parts(l4, true), Catalog.parts(l4, 3))
  assert.deepEqual(Catalog.parts(def('t.u', { size: [3, 3], mask: ['#.#', '#.#', '###'] }), false),
    [[0, 0, 1, 2], [2, 0, 3, 2], [0, 2, 3, 3]])
})
