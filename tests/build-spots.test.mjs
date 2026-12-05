// The items' seats, idle spots and device lights, the blocks and the animals' places (docs/plans/
// 2026-11-20-island-builder-gd1-plan.md, Task 7): worked out from the layout document by LayoutBuild
// (web/build-spots.js, web/build-places.js), never from today's generators. The default layout builds exactly the scene
// the phase-0 fixture froze, order included.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { loadWeb } from './web.mjs'
import { snapshotValue } from './scene-snapshot.mjs'

const fixture = JSON.parse(readFileSync(new URL('./fixtures/scene-default.json', import.meta.url), 'utf8'))
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { PropUse } = loadWeb('prop-use')
const DATA = Object.keys(fixture.exports).filter(k => k !== 'probes' && k !== 'skipped')
const D = LayoutDefault.make()
const B = LayoutBuild.build(D)
const edit = fn => {
  const d = structuredClone(D)
  fn(d)
  return LayoutBuild.build(d)
}
const item = (d, id) => d.items.find(i => i.id === id)
// Pantry LAYOUT entry -> today's prop index (-1 for furniture that is not a device): arcades and cafe tables take
// their numbered props in LAYOUT order (what PropUse.layoutProps was, before the build's table replaced it).
const layoutProps = layout => {
  const seen = Object.create(null), ID = PropUse.ID
  return layout.map(([name]) => {
    const n = (seen[name] = (seen[name] || 0) + 1) - 1,
      key = name === 'arcade' ? 'arcade' + n : name === 'cafetable' ? 'cafe' + n : name
    return ID[key] != null && ID[key] >= 16 ? ID[key] : -1
  })
}

test('the idle spots are the items\' spots in document order, the event\'s last', () => {
  assert.deepStrictEqual(snapshotValue(B.legacy.IDLE_SPOTS), fixture.exports.IDLE_SPOTS)
  const ev = B.legacy.IDLE_SPOTS.findIndex(s => s.event)
  assert.ok(B.legacy.IDLE_SPOTS.slice(ev).every(s => s.event), 'the event\'s spots come last')
})

test('every key of the default build is what the fixture froze, in order', () => {
  for (const k of DATA) assert.deepStrictEqual(snapshotValue(B.legacy[k]), fixture.exports[k], k)
})

test('built.spots: the same spots, each keyed by its item and its number there', () => {
  assert.equal(B.spots.length, B.legacy.IDLE_SPOTS.length)
  B.spots.forEach((s, i) => {
    const { key, ...rest } = s
    assert.deepStrictEqual(snapshotValue(rest), fixture.exports.IDLE_SPOTS[i], key)
  })
  const keys = B.spots.map(s => s.key)
  assert.equal(new Set(keys).size, keys.length, 'keys are unique')
  assert.deepEqual(keys.slice(0, 3), ['pantry.fridge#0', 'pantry.drinkfridge#0', 'pantry.espresso#0'])
  assert.ok(keys.includes('pantry.island#3') && keys.includes('smoke#4') && keys.includes('wc#0'))
})

test('built.seats: one seat at each desk', () => {
  assert.equal(B.seats.length, 16)
  assert.deepEqual(B.seats[0], { key: 'desk.0#0', item: 'desk.0', tile: [1, 2], pt: [2, 2.45] })
})

test('built.props are PropUse\'s table: the 16 desks, then today\'s named devices, at the same indices', () => {
  assert.deepEqual(B.props.names, PropUse.NAMES)
  // today's 16 desks, then the 17 devices in today's document order (literally: PropUse's today is this build's)
  assert.deepEqual(B.props.names, [...Array.from({ length: 16 }, (_, i) => 'desk' + i),
    'fridge', 'drinkfridge', 'espresso', 'grinder', 'sink', 'microwave', 'island', 'cafe0', 'cafe1', 'cafe2',
    'arcade0', 'arcade1', 'foosball', 'basin-m0', 'basin-m1', 'basin-f0', 'basin-f1'])
  assert.equal(B.props.n, PropUse.N)
  for (let i = 0; i < 16; i++) assert.equal(B.props.index('desk.' + i, 'monitor'), PropUse.deskProp(i))
  assert.equal(B.props.index('pantry.fridge', 'fridge'), PropUse.ID.fridge)
  assert.equal(B.props.index('pantry.cafetable.1', 'cafe'), PropUse.ID.cafe1)
  assert.equal(B.props.index('pantry.arcade.1', 'arcade'), PropUse.ID.arcade1)
  assert.equal(B.props.index('wc', 'basin-f1'), PropUse.ID['basin-f1'])
  assert.equal(B.props.index('pantry.rug', 'x'), -1)
  // and each pantry piece lights what today's numbering (layoutProps above) gave it by its LAYOUT number
  const { PantryItems } = loadWeb('pantry-items')
  const want = layoutProps(PantryItems.LAYOUT)
  const got = B.items.filter(p => p.def.id.startsWith('pantry.')).map(p => B.props.light(p.it.id))
  assert.deepEqual(got, want)
})

test('more desks than 16: the others light props after the devices, as PropUse.deskProp numbers them', () => {
  const b = edit(d => {
    for (let i = 0; i < 4; i++) d.items.push({ id: 'i' + i, d: 'desk', x: 8, y: 1 + 3 * i })
  })
  assert.equal(b.props.n, PropUse.size(20))
  for (let i = 16; i < 20; i++) assert.equal(b.props.index('i' + (i - 16), 'monitor'), PropUse.deskProp(i))
})

test('the blocks are their items: the smoking corner, the restroom and the kennels follow their anchors', () => {
  const b = edit(d => {
    item(d, 'smoke').y += 1
    for (const k of ['kennel.0', 'kennel.1', 'kennel.2']) item(d, k).x += 1
  })
  const L = b.legacy
  assert.deepEqual([L.SMOKE.x, L.SMOKE.y], [33, 5])
  assert.ok(L.IDLE_SPOTS.some(s => s.act === 'smoke' && s.tile[1] === 5 + 1))
  assert.ok(L.PAVED.has('33,8') && !L.PAVED.has('33,4'))
  assert.deepEqual(L.DOG_HOUSES.map(h => [h.x, h.y]), [[34, 0.5], [34, 1.5], [34, 2.5]])
  assert.deepEqual(L.DOG_HOUSES[0].door, [35, 0])
  assert.ok(!L.LAWN_WALK.has('34,0') && B.legacy.LAWN_WALK.has('34,0'), 'a kennel\'s cell is off the lawn')
  assert.deepEqual(b.issues, [])
})

test('the polar bears\' igloo is its item', () => {
  const b = edit(d => { item(d, 'igloo').x -= 1 })
  assert.deepEqual(b.legacy.BEARS.igloo, { x: 6, y: -10 })
})

test('a pot or any solid piece on the lawn takes its cell off the dogs\' lawn too, and off the critters\'', () => {
  const k = [...B.legacy.DOG_ROAM].find(c => B.legacy.DOG_ROAM_WINTER.has(c))
  const [x, y] = k.split(',').map(Number)
  const b = edit(d => d.items.push({ id: 'i1', d: 'pot', x, y }))
  assert.ok(!b.legacy.LAWN_WALK.has(k), 'off the people\'s lawn')
  assert.ok(!b.legacy.DOG_ROAM.has(k), 'off the dogs\' lawn')
  assert.ok(!b.legacy.DOG_ROAM_WINTER.has(k), 'off the winter lawn')
  assert.ok(!b.legacy.DOG_PLACES.roamList.some(c => c[0] === x && c[1] === y), 'and their list')
  const c = edit(d => d.items.push({ id: 'i1', d: 'blocker', x, y }))
  assert.ok(!c.legacy.DOG_ROAM.has(k), 'a blocker too')
})

// B5 (GĐ2 Task 6): the dogs' den is seeded at the roam cell nearest the land's den point (BuildLand.DEN), no literal.
test('the dogs\' den: the default\'s is the fixture\'s; a tree on the den point moves it to the nearest roam cell', () => {
  const { BuildLand } = loadWeb('build-land')
  const { DogLogic } = loadWeb('dog-logic')
  assert.deepEqual(BuildLand.DEN, { xs: [25, 7], s: [29, 8], m: [33, 8], l: [35, 8] })
  assert.deepEqual(snapshotValue(B.legacy.DOG_PLACES.den), fixture.exports.DOG_PLACES.den)
  assert.ok(B.legacy.DOG_ROAM.has('33,8'), 'the default\'s dogs roam the den point')
  const b = edit(d => d.items.push({ id: 'i1', d: 'tree', x: 33, y: 8 }))
  const roam = b.legacy.DOG_ROAM
  assert.ok(!roam.has('33,8'), 'the tree takes the cell')
  // the nearest roam cell, Manhattan, a tie to the smaller (y, x)
  const near = [...roam]
    .map(k => k.split(',').map(Number))
    .sort((p, q) => {
      const d = ([x, y]) => Math.abs(x - 33) + Math.abs(y - 8)
      return d(p) - d(q) || p[1] - q[1] || p[0] - q[0]
    })[0]
  assert.deepEqual(b.legacy.DOG_PLACES.den, DogLogic.denCells(roam, near, b.legacy.DOG_CLEAR))
  assert.equal(b.legacy.DOG_PLACES.den.length, 3)
})

// GĐ3 Task 1: a flight elsewhere is no longer reported (stairs.anchor is gone): the shell's stairs follow the item.
test('a flight of stairs off today\'s place is no issue: the shell\'s stairs follow the item', () => {
  const b = edit(d => { item(d, 'stairs.east').y += 1 })
  assert.deepEqual(b.issues.map(i => [i.code, i.id]), [])
  assert.deepEqual(b.legacy.STAIRS[0], { side: 'east', x: 27, y: 8, len: 2 })
  assert.deepEqual(b.shell.stairs[0].top, ['27,8,w', '27,9,w'])
})

test('two builds share nothing the scene can reach (a module holding the old one reads nothing of the new)', () => {
  const reach = root => {
    const seen = new Set()
    const go = v => {
      if (typeof v !== 'object' || v === null || seen.has(v)) return
      seen.add(v)
      if (v instanceof Set || v instanceof Map) [...v].flat().forEach(go)
      else Object.values(v).forEach(go)
    }
    go(root)
    return seen
  }
  const a = reach(LayoutBuild.build(D).legacy), b = reach(LayoutBuild.build(D).legacy)
  assert.deepEqual([...a].filter(o => b.has(o)), [])
})

test('one rule for a block built once: a second one is an issue and gives nothing; a missing one stands in whole', () => {
  // a second smoking corner on the free south-left outdoor spot
  const b = edit(d => d.items.push({ id: 'smoke2', d: 'block.smoking', x: 5, y: 15 }))
  assert.deepEqual(b.issues.map(i => [i.code, i.id]), [['block.extra', 'smoke2']])
  assert.deepStrictEqual(snapshotValue(b.legacy.IDLE_SPOTS), fixture.exports.IDLE_SPOTS, 'no spots of its own')
  assert.ok(!b.spots.some(s => s.key.startsWith('smoke2#')))
  assert.deepEqual(b.props.names, B.props.names)
  // no restroom: today's place stands in, the restroom and its spots and basins whole, keyed by its kind
  const c = edit(d => { d.items = d.items.filter(i => i.id !== 'wc') })
  assert.deepEqual(c.issues.map(i => [i.code, i.id]), [['block.missing', null]])
  const asSet = list => snapshotValue(list).map(s => JSON.stringify(s)).sort()
  assert.deepStrictEqual(asSet(c.legacy.IDLE_SPOTS), asSet(fixture.exports.IDLE_SPOTS), 'every spot, the restroom\'s too')
  assert.deepStrictEqual(snapshotValue(c.legacy.WC), fixture.exports.WC)
  assert.ok(c.spots.some(s => s.key === 'block.restroom#0'))
  // in document order, a block with no item after the items (before the late spots, GĐ5 Task 6): the same spots, the
  // restroom's moved there whole
  const wc = c.spots.findIndex(s => s.key === 'block.restroom#0'),
    free = c.spots.findIndex(s => s.key === 'pantry.arcade.0#0')
  assert.deepEqual(c.spots.slice(wc, wc + 5).map(s => s.key), [0, 1, 2, 3, 4].map(i => 'block.restroom#' + i))
  assert.equal(wc + 5, free)
  assert.deepEqual(c.props.names, B.props.names, 'its basins still light')
})

// C29 (GĐ3 Task 11): a block's spots stand where its definition puts them on the rectangle of its item in the build
// (built.items: anchor x, y and the definition's size), wherever the block is moved: the tile by the anchor, the stand
// point and the basin washed at after (the restroom's) by the anchor too, as RestroomLogic.layout and
// SmokeLogic.layout give them.
test('C29: the blocks\' spots relative to their item\'s rectangle in built.items, the default\'s and moved', () => {
  const { Catalog } = loadWeb('catalog')
  const near = v => Math.round(v * 1e9) / 1e9
  const rel = ([x, y], it) => [near(x - it.x), near(y - it.y)]
  const moved = edit(d => {
    Object.assign(item(d, 'smoke'), { x: 24, y: 16 })
    Object.assign(item(d, 'wc'), { x: 24, y: 9 })
  })
  for (const [label, b] of [['default', B], ['moved', moved]])
    for (const id of ['wc', 'smoke']) {
      const p = b.items.find(q => q.it.id === id),
        def = Catalog.get(p.def.id),
        got = b.spots.filter(s => s.key.startsWith(id + '#'))
      assert.equal(got.length, def.spots.length, `${label} ${id}`)
      assert.deepEqual(p.def.size, def.size)
      got.forEach((s, i) => {
        const want = def.spots[i]
        assert.deepEqual(rel(s.tile, p.it), want.tile, `${label} ${s.key} tile`)
        assert.deepEqual(rel(s.pt, p.it), want.pt.map(near), `${label} ${s.key} pt`)
        assert.equal(s.act, want.act)
        if (want.wash) {
          assert.deepEqual(rel(s.wash.tile, p.it), want.wash.tile, `${label} ${s.key} basin tile`)
          assert.deepEqual(rel(s.wash.pt, p.it), want.wash.pt.map(near), `${label} ${s.key} basin`)
          assert.equal(s.wash.prop, want.wash.prop)
        }
        // every spot inside the rectangle
        assert.ok(s.tile[0] >= p.it.x && s.tile[0] < p.it.x + def.size[0], `${label} ${s.key} x`)
        assert.ok(s.tile[1] >= p.it.y && s.tile[1] < p.it.y + def.size[1], `${label} ${s.key} y`)
      })
    }
})

// Spec: no canvas mirror for turned furniture; a legacy f: 1 piece is exactly its Rot.of turn (spec §2, regfix C3):
// each piece of the default with seats or spots, set f: 1 as an old layout has it, builds the very seats and spots of
// the same piece written r = Rot.of({ f: 1 }, def). Its people are drawn as the old flip drew them (ruling C3
// revised): every spot of a 4-way piece (and the bench's) said mirrored (mir: walkActor draws its person mirrored
// round their own column), since the legacy turn sends each look to the other side of the screen; no seat says it
// (a desk's sitter is mirrored by the workstation, web/office-decor.js).
test('a legacy f: 1 piece\'s seats and spots are those of its Rot.of turn written as r; its spots\' people said ' +
  'mirrored, as the old flip drew them, its seats not', () => {
  const { Catalog } = loadWeb('catalog')
  const { Rot } = loadWeb('rot')
  const mine = (b, id) => [...b.seats, ...b.spots].filter(q => q.key.startsWith(id + '#'))
  let n = 0
  for (const it of D.items) {
    const def = Catalog.get(it.d)
    if (!def || Rot.of({ f: 1 }, def) === 0 || !(def.seats?.length || def.spots?.length)) continue
    const r = Rot.of({ f: 1 }, def),
      set = v => d => {
        const o = item(d, it.id)
        delete o.nudge
        delete o.r
        delete o.f
        Object.assign(o, v)
      }
    const f1 = mine(edit(set({ f: 1 })), it.id), rr = mine(edit(set({ r })), it.id)
    // (the fishing chair turned to the land has no spot either way)
    assert.deepEqual(f1, rr, it.id + ': f 1 builds as r ' + r)
    const said = q => ('mir' in q ? q.mir : 'none')
    for (const q of f1)
      // (a seat is the one with its item's id)
      assert.equal(said(q), !('item' in q) && (def.rot === 4 || def.id === 'bench') ? true : 'none',
        it.id + ' ' + q.key)
    if (rr.length) n++
  }
  assert.ok(n >= 5, n + ' pieces with seats or spots compared')
})
