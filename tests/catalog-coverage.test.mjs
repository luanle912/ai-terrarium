// The catalogue covers today's island (docs/plans/2026-11-20-island-builder-gd0-plan.md, Task 4): every pantry piece,
// every decor kind, every list of web/office-instances.js has a definition; the definitions placed where things stand
// today (tests/catalog-placements.mjs) block exactly today's BLOCK and give today's IDLE_SPOTS; every placeable
// definition and its /assets entry point at each other.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { FIXTURE as F, placements } from './catalog-placements.mjs'

loadI18n('vi')
globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.document ??= { documentElement: {}, addEventListener() {}, createElement: () => ({ getContext: () => ({}) }) }

const { Catalog } = loadWeb('catalog')
const FILES = ['office', 'pantry', 'outdoor', 'blocks', 'scenery', 'event']
for (const f of FILES) loadWeb('catalog-' + f)
const { PantryItems } = loadWeb('pantry-items')
const { AssetsRegistry: R } = loadWeb('assets-registry')
const { W, H } = F

const TODAY = placements()
const ALL = placements({ events: true })
const key = (x, y) => x + ',' + y
const def = id => Catalog.get(id)

// Idle spots no definition owns today, each with why. Phase 1 keeps them as literal numbers in the default layout;
// phase 5 gives them owners.
const FREE_SPOTS = [
  ...[10, 11, 12].map(y => ({
    act: 'meal',
    tile: [22, y],
    why: 'the cafe tables stand .85/.05/.25 past their rows, so the seat is a different offset from each anchor',
  })),
  ...[25, 26].map(x => ({
    act: 'arcade',
    tile: [x, 11],
    why: 'the two arcade spots are tuned by hand (+.3 and +.2 past each cabinet), not one offset',
  })),
  { act: 'phone', tile: [24, 8], why: 'the lounge: standing about on the rug, no piece owns the spot' },
  { act: 'phone', tile: [26, 8], why: 'the lounge: standing about on the rug, no piece owns the spot' },
  { act: 'stretch', tile: [22, 6], why: 'the lounge: stretching beside the sofa, no piece owns the spot' },
  { act: 'phone', tile: [23, 13], why: 'the game corner: standing by the pot plant, no piece owns the spot' },
  { act: 'snowball', tile: [12, 20], why: 'EventIdle.layout picks the pitch from open lawn, not from an item' },
  { act: 'snowball', tile: [16, 20], why: 'EventIdle.layout picks the pitch from open lawn, not from an item' },
  { act: 'snowman', tile: [17, 23], why: 'EventIdle.layout picks the snowman lawn, not an item' },
  { act: 'skate', tile: [36, 29], why: 'EventIdle.layout puts the rink on the frozen lake, not on an item' },
]
// Placeable definitions with no /assets entry yet, each with why.
const NO_ASSET_YET = {
  'fishing-chair': 'the fishing spot is a bare bank cell today: there is no chair to draw yet',
}

// The cells of a placed definition's footprint, in scene cells, with their mask character.
const cellsOf = p => Catalog.footprint(def(p.def), p.flip).cells.map(([dx, dy, ch]) => [p.x + dx, p.y + dy, ch])
const onFloor = (x, y) => x >= 0 && y >= 0 && x < W && y < H

test('the six definition files register a sound catalogue', () => {
  assert.deepEqual(Catalog.problems(), [])
  for (const g of ['office', 'pantry', 'outdoor', 'block', 'scenery', 'event', 'internal'])
    assert.ok(Catalog.byGroup(g).length > 0, 'group ' + g + ' has definitions')
  for (const d of Catalog.all()) {
    assert.equal(d.movable, false, d.id + ' is not movable yet')
    assert.equal(d.name, 'catalog.' + d.id, d.id + ' name key')
    assert.match(d.id, /^[a-z]+([.-][a-z0-9]+)*$/, d.id + ' is lowercase and hyphenated')
  }
})

test('every definition is used by today\'s island (or the event)', () => {
  const used = new Set(ALL.map(p => p.def))
  assert.deepEqual(Catalog.all().map(d => d.id).filter(id => !used.has(id)), [])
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
  const count = id => TODAY.filter(p => p.def === id).length
  assert.equal(count('wall.window'), OI.WINDOWS.length)
  assert.equal(count('pot'), OI.POTS.length)
  assert.equal(count('block.kennel'), OI.KENNELS.length)
  assert.equal(count('desk'), F.DESKS.length)
})

test('the blocked cells: the masks placed today plus the blockers are exactly BLOCK', () => {
  const got = new Set()
  for (const p of TODAY) {
    if (def(p.def).block !== 'mask') continue
    for (const [x, y, ch] of cellsOf(p)) if (ch === '#' && onFloor(x, y)) got.add(key(x, y))
  }
  const want = new Set(F.BLOCK)
  const extra = [...got].filter(k => !want.has(k)),
    missing = [...want].filter(k => !got.has(k))
  assert.deepEqual({ extra, missing }, { extra: [], missing: [] })
  const blockers = TODAY.filter(p => p.def === 'blocker')
  for (const b of blockers) assert.ok(b.why, `blocker at ${b.x},${b.y} says why`)
  assert.ok(blockers.length <= 5, 'blockers stay few')
})

test('outdoors, a solid cell placed today is never walked on', () => {
  const walk = new Set(F.LAWN_WALK)
  const bad = []
  for (const p of TODAY) {
    if (def(p.def).block !== 'mask') continue
    for (const [x, y, ch] of cellsOf(p)) if (ch === '#' && !onFloor(x, y) && walk.has(key(x, y))) bad.push(p.def + '@' + key(x, y))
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
  for (const n of ['sofa', 'coffeetable', 'arcade', 'foosball', 'booth']) assert.equal(def('pantry.' + n).block, 'none', n)
  assert.equal(def('bench').block, 'none')
})

// A definition's spot placed at p: tile and pt (and a wash's) moved by the anchor, host left out.
const near = v => (typeof v === 'number' ? Math.round(v * 1e9) / 1e9 : Array.isArray(v) ? v.map(near) : v)
function placed(s, p) {
  const at = ([x, y]) => (p.flip ? [p.y + y, p.x + x] : [p.x + x, p.y + y]).map(near)
  const { host, ...o } = s
  const out = { ...o, tile: at(s.tile), pt: at(s.pt) }
  if (s.wash) out.wash = { ...s.wash, tile: at(s.wash.tile), pt: at(s.wash.pt) }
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
  const offered = ALL.flatMap(p => (def(p.def).spots || []).map(s => ({ s: placed(s, p), p })))
  const unexplained = []
  F.IDLE_SPOTS.forEach((spot, i) => {
    const want = roundSpot(spot)
    if (offered.some(o => same(o.s, want))) return
    if (FREE_SPOTS.some(f => f.act === spot.act && same(f.tile, spot.tile) && f.why)) return
    unexplained.push(`IDLE_SPOTS[${i}] ${spot.act} ${spot.tile}`)
  })
  assert.deepEqual(unexplained, [])
  // and nothing more: every spot a placed definition offers is one of today's
  const stray = offered.filter(o => !F.IDLE_SPOTS.some(s => same(o.s, roundSpot(s)))).map(o => o.p.def + ' ' + o.s.act)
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
