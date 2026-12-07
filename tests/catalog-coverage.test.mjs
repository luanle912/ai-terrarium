// The catalogue covers today's island (docs/history.md#gd0, Task 4): every pantry piece,
// every decor kind, every list of web/office-instances.js has a definition; the definitions placed where things stand
// today (tests/catalog-placements.mjs) block exactly today's BLOCK and give today's IDLE_SPOTS; every placeable
// definition and its /assets entry point at each other.
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { FIXTURE as F, NOT_DRAWN_TODAY, placements } from './catalog-placements.mjs'
// Task 7 step 5: a definition is movable once its kind passes the move test (tests/move-test.test.mjs)
import { MOVABLE_DEFS } from './move-kinds.mjs'

loadI18n('vi')
globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.document ??= { documentElement: {}, addEventListener() {}, createElement: () => ({ getContext: () => ({}) }) }

const { Catalog } = loadWeb('catalog')
const FILES = ['office', 'pantry', 'outdoor', 'blocks', 'scenery', 'event', 'build']
for (const f of FILES) loadWeb('catalog-' + f)
const { PantryItems } = loadWeb('pantry-items')
// painters are registered beside the art that draws them
for (const f of ['item-paint-scene', 'build-art', 'build-furniture']) loadWeb(f)
const { ItemPaint } = loadWeb('item-paint')
const { AssetsRegistry: R } = loadWeb('assets-registry')
const { W, H } = F

const TODAY = placements()
const ALL = placements({ events: true })
const key = (x, y) => x + ',' + y
const def = id => Catalog.get(id)

// Idle spots no definition owns today, each with why. (GĐ5 Task 6: the game corner's and the lounge's, phase 1's
// literal numbers, are the arcades' and the sofa's own late spots now: catalog-item.js late.)
const FREE_SPOTS = [
  { act: 'snowball', tile: [12, 20], why: 'EventIdle.layout picks the pitch from open lawn, not from an item' },
  { act: 'snowball', tile: [16, 20], why: 'EventIdle.layout picks the pitch from open lawn, not from an item' },
  { act: 'snowman', tile: [17, 23], why: 'EventIdle.layout picks the snowman lawn, not an item' },
  { act: 'skate', tile: [36, 29], why: 'EventIdle.layout puts the rink on the frozen lake, not on an item' },
]
// Placeable definitions with no /assets entry yet, each with why.
const NO_ASSET_YET = {}
// Definitions today's island does not use, each with why: what the user places from phase 2 on (Task 6).
const NEW = 'new in phase 0 (Task 6): the user places it from phase 2 on'
const NOT_PLACED_TODAY = Object.fromEntries([
  'door.plain', 'door.glass', 'wall.window-wide', 'table.dining', 'table.pantry', 'rug', 'lamp.desk', 'sign.zone',
  'bookshelf', 'coffee-bar', 'fridge', 'cooler', 'vending', 'partition', 'plants', 'wall.decor',
].map(id => [id, NEW]))
NOT_PLACED_TODAY['wall.window-small'] = 'new in GĐ3 (Task 8, C2): the one-edge window the user puts up on a wall'
for (const id of ['scenery.lake.s', 'scenery.mountain.s'])
  NOT_PLACED_TODAY[id] = 'new in GĐ4b (Task 7, Q9): the small lake and mountain the user places'
for (const id of ['plant.fern', 'plant.grass', 'plant.tree', 'bookshelf.one', 'island-bar'])
  NOT_PLACED_TODAY[id] = 'new in GĐ5 FW5 (R4): the pieces the inventory offers whose art sits on their cells'
NOT_PLACED_TODAY['event.snowman'] = 'new in GĐ5 R6: the snowman the user places; the default keeps the game\'s own'
NOT_PLACED_TODAY['event.reindeer'] = 'new (PO 01/12/2026): a reindeer home the user places; the default keeps its own'
for (const id of ['bed.single', 'bed.bunk', 'wardrobe', 'aircon', 'standing-fan', 'painting',
  'nightstand', 'rug.small', 'sideboard', 'room-divider', 'wall-shelf', 'ceiling-fan', 'fence', 'bathroom',
  'meeting-table', 'whiteboard-stand', 'printer', 'server-rack', 'filing-cabinet', 'trash-bin', 'coat-rack',
  'beanbag', 'reception-desk', 'wall-tv', 'bed.double', 'vanity-table', 'tv-stand', 'washing-machine',
  'dining-table-home', 'shoe-cabinet', 'clothes-rack', 'fireplace', 'piano', 'aquarium', 'stove',
  'toaster-kettle', 'pool-table', 'bar-shelf', 'drink-vending', 'sofa-l', 'water-dispenser-home',
  'speaker-tower', 'plant-monstera', 'plant-cactus', 'plant-bamboo', 'plant-bonsai', 'tree-sakura',
  'tree-palm', 'flower-bed', 'wooden-bridge', 'fountain', 'swing', 'lounger-umbrella', 'bbq-grill',
  'mailbox', 'stone-lantern', 'well', 'bicycle'])
  NOT_PLACED_TODAY[id] = 'new (PO 06/12/2026): bedroom furniture, appliances and wall paintings'
for (const id of ['standing-desk', 'streaming-pod', 'gpu-cluster', 'printer-3d', 'soldering-bench', 'robot-arm',
  'phone-booth',
  'podcast-desk', 'vr-stand', 'ups-battery', 'kanban-board', 'acoustic-panel', 'neon-code', 'status-wall',
  'mech-kb-case', 'desk-organizer', 'rubber-duck', 'mini-succulent', 'ring-light', 'cable-mat', 'pastry-case',
  'boba-counter', 'icecream-cart', 'popcorn-cart', 'jukebox', 'bistro-table', 'patio-umbrella-table', 'bread-rack',
  'coffee-barrel', 'menu-aframe', 'chalkboard-menu', 'cafe-awning', 'cafe-arch-lights', 'cake-stand', 'pourover-set',
  'waffle-maker', 'pos-register', 'copper-pots', 'cafe-doormat', 'espresso-bench', 'persian-rug', 'braided-rug',
  'wall-tapestry', 'window-curtains', 'wall-sconce', 'globe-stand', 'aroma-diffuser', 'hanging-pothos', 'rice-cooker',
  'fruit-bowl'])
  NOT_PLACED_TODAY[id] = 'Phase 1 (PO 07/12/2026): tech lab, cafe and home accents, placed only by the templates'
for (const id of ['tree-pine', 'tree-maple', 'tree-willow', 'hedge-trim', 'hedge-corner', 'wildflower-patch',
  'veggie-patch', 'moss-boulders', 'tree-stump', 'bamboo-grove', 'garden-pergola', 'rose-arch', 'torii-gate',
  'mini-greenhouse', 'garden-gazebo', 'stone-wall', 'wooden-signpost', 'stepping-stone-pad', 'campfire-pit',
  'glamping-tent', 'picnic-table', 'tree-hammock', 'stargaze-telescope', 'outdoor-easel', 'picnic-blanket'])
  NOT_PLACED_TODAY[id] = 'Outdoor Phase 2A (PO 07/12/2026): flora, garden architecture and camp/park pieces'
for (const id of ['place.coffee-kiosk', 'place.ramen-stall', 'place.night-market', 'place.onsen-ryokan',
  'place.resort-pool', 'place.amphitheater', 'place.pagoda-complex', 'place.tennis-court', 'place.ferris-fair',
  'place.observatory'])
  NOT_PLACED_TODAY[id] = 'Places Wave 1 (PO 07/12/2026): 10 architectural destination landmarks'
for (const id of ['desk.shinden', 'shinden.koran-veranda', 'shinden.shitomido', 'shinden.shoji-door', 'shinden.sudare',
  'shinden.kakejiku', 'shinden.ranma', 'shinden.lantern-wall', 'shinden.fuzukue-desk', 'shinden.tatami-mat',
  'shinden.byobu-screen', 'shinden.kicho-curtain', 'shinden.chabudai-meet', 'shinden.irori-hearth',
  'shinden.tansu-shelf', 'shinden.tea-bar', 'shinden.chodai-bed', 'shinden.andon-lamp', 'shinden.ikebana-stand',
  'shinden.koto-stand', 'shinden.watadono', 'shinden.tsuijibei', 'shinden.tsuijibei-corner', 'shinden.chumon-ro',
  'shinden.taikobashi', 'shinden.yarimizu', 'shinden.yarimizu-turn', 'shinden.karesansui', 'shinden.shirasu-rock',
  'shinden.tachibana', 'place.tsuridono', 'place.chumon-gate', 'place.shinden-pavilion'])
  NOT_PLACED_TODAY[id] = 'Shinden-zukuri Estate (PO 08/12/2026): 33 Heian Japanese architecture & interior pieces'

// The cells of a placed definition's footprint, in scene cells, with their mask character.
const cellsOf = p =>
  Catalog.footprint(def(p.id), p.flip).cells.map(([dx, dy, ch]) => [p.cell[0] + dx, p.cell[1] + dy, ch])
const onFloor = (x, y) => x >= 0 && y >= 0 && x < W && y < H

test('the seven definition files register a sound catalogue', () => {
  assert.deepEqual(Catalog.problems(), [])
  for (const g of ['office', 'pantry', 'outdoor', 'block', 'scenery', 'event', 'build', 'internal'])
    assert.ok(Catalog.byGroup(g).length > 0, 'group ' + g + ' has definitions')
  for (const d of Catalog.all()) {
    assert.equal(d.movable, MOVABLE_DEFS.includes(d.id), d.id + ' is movable exactly when its kind passes the move test')
    assert.equal(d.name, 'catalog.' + d.id, d.id + ' name key')
    assert.match(d.id, /^[a-z]+([.-][a-z0-9]+)*$/, d.id + ' is lowercase and hyphenated')
  }
})

test('every definition is used by today\'s island (or the event), but the new ones listed with why', () => {
  const used = new Set(ALL.map(p => p.id))
  assert.deepEqual(Catalog.all().map(d => d.id).filter(id => !used.has(id)).sort(), Object.keys(NOT_PLACED_TODAY).sort())
  assert.deepEqual([...used].filter(id => !def(id)), [], 'every placement names a definition')
})

test('every pantry piece has a pantry.<name> definition', () => {
  const missing = [...new Set(PantryItems.LAYOUT.map(([n]) => n))].filter(n => !def('pantry.' + n))
  assert.deepEqual(missing, [])
  for (const n of PantryItems.ORDER) assert.ok(def('pantry.' + n), 'pantry.' + n)
})

test('every decor kind has a definition; flowers are a cover layer', () => {
  const kinds = [...new Set(F.ISLAND.decor.map(d => d.kind))]
  for (const k of kinds) {
    if (k === 'flower') {
      assert.ok(Catalog.COVER.has(k), 'flower is cover')
      assert.equal(def(k), undefined, 'a cover is not a definition')
    } else assert.ok(def(k), k)
  }
  assert.equal(def('rock').layer, 'low')
  assert.equal(def('mushroom').layer, 'low')
})

test('every list of web/office-instances.js has a definition', () => {
  const OI = loadWeb('office-instances')
  const DOOR_DEF = { exit: 'door.exit', wc: 'block.restroom', kennel: 'block.kennel' }
  const lists = {
    DOORS: OI.DOORS.map(d => DOOR_DEF[d.kind]),
    WINDOWS: OI.WINDOWS.map(() => 'wall.window'),
    POTS: OI.POTS.map(() => 'pot'),
    CLOCK: OI.CLOCK.map(() => 'clock'),
    SHELF: OI.SHELF.map(() => 'shelf'),
    KENNELS: OI.KENNELS.map(() => 'block.kennel'),
  }
  for (const [name, ids] of Object.entries(lists)) {
    assert.ok(ids.length > 0, name)
    for (const id of ids) assert.ok(id && def(id), `${name}: ${id}`)
  }
  const count = id => TODAY.filter(p => p.id === id).length
  assert.equal(count('wall.window'), OI.WINDOWS.length)
  assert.equal(count('pot'), OI.POTS.length)
  assert.equal(count('block.kennel'), OI.KENNELS.length)
  assert.equal(count('desk'), F.DESKS.length)
})

test('the blocked cells: the masks placed today plus the blockers are exactly BLOCK', () => {
  const got = new Set()
  for (const p of TODAY) {
    if (def(p.id).block !== 'mask') continue
    for (const [x, y, ch] of cellsOf(p)) if (ch === '#' && onFloor(x, y)) got.add(key(x, y))
  }
  const want = new Set(F.BLOCK)
  const extra = [...got].filter(k => !want.has(k)),
    missing = [...want].filter(k => !got.has(k))
  assert.deepEqual({ extra, missing }, { extra: [], missing: [] })
  const blockers = TODAY.filter(p => p.id === 'blocker')
  for (const b of blockers) assert.ok(b.why, `blocker at ${b.cell} says why`)
  assert.equal(blockers.length, 2, 'blockers stay few (update when adding blockers)')
})

test('outdoors, a solid cell placed today is never walked on', () => {
  const walk = new Set(F.LAWN_WALK)
  const bad = []
  for (const p of TODAY) {
    if (def(p.id).block !== 'mask') continue
    for (const [x, y, ch] of cellsOf(p)) if (ch === '#' && !onFloor(x, y) && walk.has(key(x, y))) bad.push(p.id + '@' + key(x, y))
  }
  assert.deepEqual(bad, [])
})

test('the desk: two cells, the chair row kept, its seat and monitor', () => {
  const d = def('desk')
  assert.deepEqual([d.size, d.mask, d.limit, d.ground], [[2, 2], ['##', 'ss'], 'desk', 'both'])
  assert.deepEqual(d.seats, [{ tile: [0, 1], pt: [1, 1.45] }])
  assert.deepEqual(d.props, ['monitor'])
})

test('the pantry: layers and blocking as the brief has them', () => {
  assert.equal(def('pantry.island').layer, 'block')
  assert.ok(def('pantry.island').parts?.length)
  assert.equal(def('pantry.microwave').layer, 'top')
  assert.equal(def('pantry.pendant').layer, 'ceiling')
  // the sofa's back row is in today's BLOCK; the rest are walked past
  assert.equal(def('pantry.sofa').block, 'mask')
  for (const n of ['coffeetable', 'arcade', 'foosball', 'booth']) assert.equal(def('pantry.' + n).block, 'none', n)
  assert.equal(def('bench').block, 'none')
})

// A definition's spot placed at p: its tile moved by the anchor, its pt (and a wash's) by the anchor plus the nudge
// (catalog-item.js), a numbered device's prop numbered, host left out.
const near = v => (typeof v === 'number' ? Math.round(v * 1e9) / 1e9 : Array.isArray(v) ? v.map(near) : v)
function placed(s, p) {
  const [ax, ay] = p.cell,
    [nx, ny] = p.nudge
  const move = (ox, oy) => ([x, y]) => (p.flip ? [oy + y, ox + x] : [ox + x, oy + y]).map(near)
  const cell = move(ax, ay),
    point = move(ax + nx, ay + ny)
  const { host, late, pts, ...o } = s
  // (a late spot's pt by the piece's number: today's hand tuning, catalog-item.js pts)
  const out = { ...o, tile: cell(s.tile), pt: point(pts ? pts[(p.n ?? 0) % pts.length] : s.pt) }
  if (p.n !== undefined && s.prop) out.prop = s.prop + p.n
  if (s.wash) out.wash = { ...s.wash, tile: cell(s.wash.tile), pt: point(s.wash.pt) }
  return out
}
const roundSpot = s => {
  const o = { ...s, tile: near(s.tile), pt: near(s.pt) }
  if (s.wash) o.wash = { ...s.wash, tile: near(s.wash.tile), pt: near(s.wash.pt) }
  return o
}
const same = (a, b) => {
  try {
    assert.deepStrictEqual(a, b)
    return true
  } catch {
    return false
  }
}

test('every idle spot is a definition\'s spot where it stands today, or a free spot with a reason', () => {
  const offered = ALL.flatMap(p => (def(p.id).spots || []).map(s => ({ s: placed(s, p), p })))
  const unexplained = []
  F.IDLE_SPOTS.forEach((spot, i) => {
    const want = roundSpot(spot)
    if (offered.some(o => same(o.s, want))) return
    if (FREE_SPOTS.some(f => f.act === spot.act && same(f.tile, spot.tile) && f.why)) return
    unexplained.push(`IDLE_SPOTS[${i}] ${spot.act} ${spot.tile}`)
  })
  assert.deepEqual(unexplained, [])
  // and nothing more: every spot a placed definition offers is one of today's
  const stray = offered.filter(o => !F.IDLE_SPOTS.some(s => same(o.s, roundSpot(s)))).map(o => o.p.id + ' ' + o.s.act)
  assert.deepEqual(stray, [])
  // a free spot names a real idle spot that no definition already gives
  for (const f of FREE_SPOTS) {
    const hits = F.IDLE_SPOTS.filter(s => s.act === f.act && same(s.tile, f.tile))
    assert.equal(hits.length, 1, `free spot ${f.act} ${f.tile}`)
    assert.ok(!offered.some(o => same(o.s, roundSpot(hits[0]))), `free spot ${f.act} ${f.tile} has an owner`)
  }
})

test('every placeable definition and its /assets entry point at each other', () => {
  const problems = []
  for (const d of Catalog.all()) {
    if (!Catalog.placeable(d)) continue
    if (NO_ASSET_YET[d.id]) {
      if (d.asset) problems.push(`${d.id}: listed in NO_ASSET_YET but has asset ${d.asset}`)
      continue
    }
    const e = R.byId(d.asset)
    if (!e) problems.push(`${d.id}: no /assets entry ${d.asset}`)
    else if (e.def !== d.id) problems.push(`${d.asset}: def is ${e.def}, not ${d.id}`)
  }
  for (const e of R.entries()) {
    if (e.def === undefined) continue
    const d = def(e.def)
    if (!d) problems.push(`${e.id}: def ${e.def} is not in the catalogue`)
    else if (d.asset !== e.id) problems.push(`${e.id}: def ${e.def} points at ${d.asset}`)
  }
  assert.deepEqual(problems, [])
  assert.equal(def('blocker').group, 'internal')
  assert.equal(Catalog.placeable(def('blocker')), false)
})

test('the blocks\' masks are today\'s walk and blocked cells exactly', () => {
  const at = id => TODAY.find(p => p.id === id)
  const cells = (id, ch) =>
    cellsOf(at(id))
      .filter(c => c[2] === ch)
      .map(([x, y]) => key(x, y))
      .sort()
  assert.deepEqual(cells('block.restroom', 's'), [...F.WC.walk].sort(), 'restroom walk = WC.walk')
  assert.deepEqual(cells('block.smoking', '#'), [...F.SMOKE.blocked].sort(), 'smoking solid = SMOKE.blocked')
})

test('a placement is a whole anchor cell and a nudge under one cell', () => {
  for (const p of ALL) {
    assert.ok(p.cell.every(Number.isInteger), `${p.id} ${p.from} anchor`)
    assert.ok(p.nudge.every(v => Math.abs(v) < 1), `${p.id} ${p.from} nudge ${p.nudge}`)
    if (!p.id.startsWith('pantry.')) assert.deepEqual(p.nudge, [0, 0], p.id)
  }
})

// Spec 12.8: colours only on what is drawn from a palette (the desk and its chair, the sofa, the pot; floors and walls
// in Catalog.FLOOR_COLORS / WALL_COLORS), 2-4 colours an axis, today's colour first, read from the code that draws it.
test('colour axes only on the palette-drawn items, today\'s colour first', () => {
  const src = f => readFileSync(new URL('../web/' + f, import.meta.url), 'utf8')
  const withColours = Catalog.all().filter(d => d.colors.length).map(d => d.id).sort()
  assert.deepEqual(withColours, ['desk', 'event.snowman', 'pantry.sofa', 'pot'])
  for (const id of withColours) for (const a of def(id).colors) assert.ok(a.length >= 2 && a.length <= 4, id)
  // (GĐ2 Task 6: the painters draw every colour of an axis from a table, one row a colour in the axis's order, today's
  // first: each row starts with the axis's colour)
  const rows = (file, table) => {
    const body = new RegExp(`const ${table} = \\[([\\s\\S]*?)\\];`).exec(src(file))
    assert.ok(body, `${file} ${table}`)
    return [...body[1].matchAll(/\[\s*'(#[0-9a-f]{6})'/g)].map(m => m[1])
  }
  const [wood, fabric] = def('desk').colors
  assert.deepEqual(rows('decor-furniture.js', 'DESK_WOOD'), wood, 'the desk\'s wood')
  assert.deepEqual(rows('decor-furniture.js', 'CHAIR_FAB'), fabric, 'the chair\'s fabric')
  assert.deepEqual(rows('pantry-lounge.js', 'VELVET'), def('pantry.sofa').colors[0], 'the sofa\'s velvet')
  // the pot's first colour is the theme's (below); POT_TONES holds the others, null for the first
  assert.deepEqual(rows('office-draw-fixtures.js', 'POT_TONES'), def('pot').colors[0].slice(1), 'the pot\'s others')
  assert.match(src('office-draw-fixtures.js'), /const POT_TONES = \[null, /, 'the first is the theme\'s')
  assert.match(src('decor-furniture.js'), new RegExp(`\\['${wood[0]}', '#9c7148', '#86603c', '#b88a5c'\\]`), 'today\'s')
  const { THEMES } = loadWeb('office-scene')
  assert.equal(def('pot').colors[0][0], THEMES.day.pot, 'the pot by day')
  // (R6: the snowman's axis is its look, named by its scarf: SNOWMEN's scarves in look order, the tall one's first)
  const scarves = /const SNOWMEN = \[([\s\S]*?)\];/.exec(src('island-art-season.js'))[1]
  assert.deepEqual([...scarves.matchAll(/scarf: \['(#[0-9a-f]{6})'/g)].map(m => m[1]), def('event.snowman').colors[0])
})

test('the new definitions: doors and the wide window on a wall, the pantry tables\' tops, the rug, the desk lamp', () => {
  for (const id of ['door.plain', 'door.glass', 'wall.window-wide']) {
    const d = def(id)
    assert.deepEqual([d.group, d.layer, d.block, d.flip], ['build', 'mount', 'none', 'kit'], id)
  }
  assert.ok(def('table.pantry').surface?.slots.length, 'the pantry table has a top')
  assert.ok(def('table.dining').surface?.slots.length, 'the dining table has a top')
  assert.equal(def('rug').layer, 'flat')
  assert.deepEqual([def('lamp.desk').layer, def('lamp.desk').limit], ['top', 'lamp'])
  assert.ok(def('lamp.desk').light, 'the desk lamp glows')
  for (const d of Catalog.all()) assert.equal(d.movable, MOVABLE_DEFS.includes(d.id), d.id)
})

test('NOT_DRAWN_TODAY lists only default placements that have a painter, so it cannot go stale silently', () => {
  for (const id of Object.keys(NOT_DRAWN_TODAY)) {
    assert.ok(TODAY.some(p => p.id === id), `${id} is a default placement`)
    assert.ok(ItemPaint.get(id), `${id} has a registered painter`)
  }
})
