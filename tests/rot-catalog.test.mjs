// Explicit rot & face0 metadata for all 79 catalog definitions (docs/specs/2026-12-05-asset-4dir-rotation-design.md §3).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

const { Catalog } = loadWeb('catalog')
for (const f of ['office', 'pantry', 'outdoor', 'blocks', 'scenery', 'event', 'build']) loadWeb('catalog-' + f)

const ALL = Catalog.all()
const FACES = new Set(['sw', 'nw', 'ne', 'se'])

const EXPECTED_ROT4 = new Set([
  // office (6)
  'desk', 'shelf', 'bookshelf', 'bookshelf.one', 'partition', 'lamp.desk',
  // pantry & kitchen (19)
  'pantry.fridge', 'pantry.cabinet', 'pantry.drinkfridge', 'pantry.espresso', 'pantry.grinder',
  'pantry.sink', 'pantry.microwave', 'pantry.island', 'island-bar', 'pantry.sofa',
  'pantry.armchair', 'pantry.booth', 'pantry.cafetable', 'pantry.arcade', 'pantry.foosball',
  'coffee-bar', 'fridge', 'cooler', 'vending',
  // outdoor & blocks (2)
  'fishing-chair', 'block.kennel',
])

const EXPECTED_ROT2 = new Set([
  'rug', 'pantry.rug', 'pantry.coffeetable', 'pantry.planter', 'bench',
  'table.dining', 'sign.zone', 'floor.aisle', 'floor.word', 'stairs',
  'scenery.falls', 'pantry.wallcab', 'pantry.neon',
])

const DOWNGRADED_ROUND = ['pantry.stool', 'pantry.pendant', 'pantry.floorlamp', 'pantry.potplant', 'table.pantry']

test('all 79 catalog definitions declare explicit valid rot and face0', () => {
  assert.equal(ALL.length, 79)
  assert.deepEqual(Catalog.problems(), [])
  for (const d of ALL) {
    assert.ok(Object.hasOwn(d, 'rot'), `${d.id} has own rot`)
    assert.ok(Object.hasOwn(d, 'face0'), `${d.id} has own face0`)
    assert.ok([1, 2, 4].includes(d.rot), `${d.id} rot=${d.rot}`)
    assert.ok(d.face0 === null || FACES.has(d.face0), `${d.id} face0=${d.face0}`)
    if (d.rot === 4) assert.ok(FACES.has(d.face0), `${d.id} rot=4 must have non-null face0`)
    if (d.rot === 1) assert.equal(d.face0, null, `${d.id} rot=1 must have face0=null`)
  }
})

test('exact classification of rot: 4, rot: 2, and rot: 1 definitions', () => {
  const got4 = new Set(ALL.filter(d => d.rot === 4).map(d => d.id))
  const got2 = new Set(ALL.filter(d => d.rot === 2).map(d => d.id))
  const got1 = new Set(ALL.filter(d => d.rot === 1).map(d => d.id))
  assert.deepEqual([...got4].sort(), [...EXPECTED_ROT4].sort())
  assert.deepEqual([...got2].sort(), [...EXPECTED_ROT2].sort())
  assert.equal(got4.size + got2.size + got1.size, 79)
})

test('5 round pantry items are downgraded to rot: 1, face0: null, flip: none', () => {
  for (const id of DOWNGRADED_ROUND) {
    const d = Catalog.get(id)
    assert.equal(d.rot, 1, id)
    assert.equal(d.face0, null, id)
    assert.equal(d.flip, 'none', id)
    assert.equal(Catalog.canRotate(d), false, id)
  }
})

test('special face0 and spot declarations match spec', () => {
  assert.equal(Catalog.get('pantry.armchair').rot, 4)
  assert.equal(Catalog.get('pantry.armchair').face0, 'nw')

  assert.equal(Catalog.get('fishing-chair').rot, 4)
  assert.equal(Catalog.get('fishing-chair').face0, 'se')

  assert.equal(Catalog.get('block.kennel').rot, 4)
  assert.equal(Catalog.get('block.kennel').face0, 'se')

  assert.equal(Catalog.get('pantry.booth').rot, 4)
  assert.equal(Catalog.get('pantry.booth').face0, 'se')

  assert.equal(Catalog.get('pantry.cafetable').rot, 4)
  assert.equal(Catalog.get('pantry.cafetable').face0, 'nw')

  const foos = Catalog.get('pantry.foosball')
  assert.equal(foos.rot, 4)
  assert.equal(foos.face0, 'sw')
  assert.deepEqual(foos.spots.map(s => s.tile), [[0, 1], [1, 1]])

  const dining = Catalog.get('table.dining')
  assert.equal(dining.rot, 2)
  assert.equal(dining.face0, null)
  assert.equal(dining.spots.length, 4)
  assert.deepEqual(dining.spots.map(s => s.tile), [[0, 1], [1, 1], [0, -1], [1, -1]])
})

test('edge-mounted wall items keep rot: 1 on r (orient via at)', () => {
  for (const d of ALL.filter(x => x.layer === 'mount' && !x.onCells)) {
    assert.equal(d.rot, 1, d.id)
    assert.equal(d.face0, null, d.id)
    assert.equal(Catalog.rotOf(d), 1, d.id)
    assert.equal(Catalog.canRotate(d), false, d.id)
  }
})

test('Catalog.rotOf and Catalog.canRotate accept def objects and string ids', () => {
  assert.equal(Catalog.rotOf('desk'), 4)
  assert.equal(Catalog.rotOf(Catalog.get('desk')), 4)
  assert.equal(Catalog.canRotate('desk'), true)

  assert.equal(Catalog.rotOf('rug'), 2)
  assert.equal(Catalog.canRotate('rug'), true)

  assert.equal(Catalog.rotOf('tree'), 1)
  assert.equal(Catalog.canRotate('tree'), false)

  assert.equal(Catalog.rotOf('no.such'), 1)
  assert.equal(Catalog.canRotate(null), false)
})
