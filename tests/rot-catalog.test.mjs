// Explicit rot & face0 metadata for all 255 catalog definitions (docs/history.md#rotation §3).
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
  // the beds of 06/12/2026 (3)
  'bed.single', 'bed.bunk', 'bed.double',
  // Phase 1 of 07/12/2026 (18): tech lab, cafe and home pieces with a front
  'standing-desk', 'streaming-pod', 'gpu-cluster', 'printer-3d', 'soldering-bench', 'robot-arm', 'phone-booth',
  'podcast-desk', 'vr-stand', 'ups-battery', 'pastry-case', 'boba-counter', 'icecream-cart', 'popcorn-cart',
  'jukebox', 'bread-rack', 'menu-aframe', 'espresso-bench',
  // Outdoor Phase 2A of 07/12/2026 (5) and the Shinden-zukuri pieces (6) with a front
  'mini-greenhouse', 'wooden-signpost', 'glamping-tent', 'stargaze-telescope', 'outdoor-easel',
  'shinden.tsuijibei-corner', 'shinden.yarimizu-turn', 'desk.shinden', 'shinden.fuzukue-desk', 'shinden.tansu-shelf',
  'shinden.tea-bar',
])

const EXPECTED_ROT2 = new Set([
  'rug', 'pantry.rug', 'pantry.coffeetable', 'pantry.planter', 'bench',
  'table.dining', 'sign.zone', 'floor.aisle', 'floor.word', 'stairs',
  'scenery.falls', 'pantry.wallcab', 'pantry.neon',
  // the pieces of 06/12/2026 (36), two ways as their art is drawn; a one-sided one among them faces SW or SE only
  // (the asset design rules under review ask rot 4 of a piece with a front)
  'aquarium', 'bathroom', 'bbq-grill', 'bicycle', 'clothes-rack', 'drink-vending', 'fence', 'filing-cabinet',
  'fireplace', 'flower-bed', 'lounger-umbrella', 'mailbox', 'meeting-table', 'nightstand', 'piano', 'pool-table',
  'printer', 'reception-desk', 'room-divider', 'server-rack', 'shoe-cabinet', 'sideboard', 'sofa-l', 'speaker-tower',
  'standing-fan', 'stove', 'swing', 'toaster-kettle', 'tv-stand', 'vanity-table', 'wardrobe', 'washing-machine',
  'water-dispenser-home', 'whiteboard-stand', 'wooden-bridge',
  // Phase 1 of 07/12/2026 (4), two ways as their art is drawn
  'mech-kb-case', 'cafe-arch-lights', 'copper-pots', 'persian-rug',
  // Outdoor Phase 2A (9), Places Wave 1 (7) and the Shinden-zukuri pieces (15) of 07/12/2026, two ways as drawn
  'hedge-trim', 'veggie-patch', 'moss-boulders', 'garden-pergola', 'rose-arch', 'torii-gate', 'stone-wall',
  'picnic-table', 'tree-hammock',
  'place.coffee-kiosk', 'place.ramen-stall', 'place.night-market', 'place.onsen-ryokan', 'place.resort-pool',
  'place.amphitheater', 'place.tennis-court',
  'shinden.chumon-ro', 'shinden.shirasu-rock', 'shinden.watadono', 'shinden.tsuijibei', 'shinden.taikobashi',
  'shinden.yarimizu', 'shinden.koran-veranda', 'shinden.byobu-screen', 'shinden.kicho-curtain',
  'shinden.chabudai-meet', 'shinden.chodai-bed', 'shinden.koto-stand', 'place.tsuridono', 'place.chumon-gate',
  'place.shinden-pavilion',
])

const DOWNGRADED_ROUND = ['pantry.stool', 'pantry.pendant', 'pantry.floorlamp', 'pantry.potplant', 'table.pantry']

test('all 255 catalog definitions declare explicit valid rot and face0', () => {
  assert.equal(ALL.length, 255)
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
  assert.equal(got4.size + got2.size + got1.size, 255)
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
