// The default layout (docs/history.md#gd1, Task 5): LayoutDefault.make() writes today's
// island as a layout document from today's generators (buildLegacy and the placements of web/layout-placements.js).
// tests/fixtures/layout-default.json pins its hash, so the default cannot drift silently; after a deliberate change,
// rewrite it with WRITE_LAYOUT_FIXTURE=1 node --test tests/layout-default.test.mjs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { loadWeb, readWeb, allModuleGraphs } from './web.mjs'
import { NOT_DRAWN_TODAY } from './catalog-placements.mjs'

const { LayoutSchema } = loadWeb('layout-schema')
const { LayoutDefault } = loadWeb('layout-default')
const { Placements } = loadWeb('layout-placements')
const { buildLegacy } = loadWeb('layout-build')
const { PantryItems } = loadWeb('pantry-items')
const { Catalog } = loadWeb('catalog')
for (const f of ['office', 'pantry', 'outdoor', 'blocks', 'scenery', 'event', 'build']) loadWeb('catalog-' + f)

const FIXTURE_URL = new URL('./fixtures/layout-default.json', import.meta.url)
const XMAS = ['christmas']
const D = LayoutDefault.make()
const DX = LayoutDefault.make({ events: XMAS })
const S = buildLegacy()
const json = d => JSON.stringify(d)
const pin = d => ({ sha256: createHash('sha256').update(json(d)).digest('hex'), bytes: json(d).length })
const byId = (d, id) => d.items.find(i => i.id === id)
const ofDef = (d, def) => d.items.filter(i => i.d === def)

test('the default and the default with the Christmas event are valid documents', () => {
  for (const d of [D, DX]) {
    const r = LayoutSchema.clean(d)
    assert.deepEqual(r.errors, undefined)
    assert.equal(r.ok, true)
    assert.equal(d.v, LayoutSchema.VERSION)
    assert.equal(d.size, 'm')
  }
})

test('the default is pinned by tests/fixtures/layout-default.json', () => {
  const now = { default: pin(D), christmas: pin(DX) }
  if (process.env.WRITE_LAYOUT_FIXTURE) writeFileSync(FIXTURE_URL, JSON.stringify(now, null, 2) + '\n')
  assert.deepEqual(now, JSON.parse(readFileSync(FIXTURE_URL, 'utf8')))
})

test('make() builds a fresh, equal document each call', () => {
  const again = LayoutDefault.make()
  assert.notEqual(again, D)
  assert.notEqual(again.items, D.items)
  assert.equal(json(again), json(D))
})

// Spec §2 wants the default under 12 KB. The brief's content (169 items, 57 flowers as cover, 26 wall runs, 14 floor
// rows, 4 trails) written in the spec's own shape comes to about 12.6 KB, with nothing left out and every default
// omitted; the budget here is 13 KB until that is settled (the exact size is pinned in the fixture above). GĐ3 Task 6
// adds what was hard-coded in the walls and the floor (the pantry's own floor: 14 more floor runs; the ledges, the
// books, three aisles and the pantry's word: six items), about 1 KB: 14 KB.
const BUDGET = 14 * 1024
test('the default stays within its size budget', () => {
  assert.ok(json(D).length < BUDGET, `${json(D).length} bytes`)
  assert.ok(json(DX).length < BUDGET, `${json(DX).length} bytes`)
})

test('every d is a catalogue definition, and no limit group is over its limit', () => {
  for (const d of [D, DX]) {
    assert.deepEqual(d.items.filter(i => !Catalog.get(i.d)).map(i => i.d), [])
    const count = {}
    for (const i of d.items) count[Catalog.get(i.d).limit] = (count[Catalog.get(i.d).limit] || 0) + 1
    count.total = d.items.length
    for (const [g, n] of Object.entries(count)) assert.ok(n <= Catalog.LIMITS[g], `${g}: ${n} > ${Catalog.LIMITS[g]}`)
  }
})

// What an item says, as a placement of web/layout-placements.js: its definition, anchor cell, flip and nudge.
const SIDE_FLIP = { 'wall.window': 'w', 'door.exit': 'n', clock: 'n', 'usage-board': 'n' }
function asPlacement(i) {
  if (i.at) {
    const [x, y, side] = i.at.split(',')
    return { id: i.d, cell: [+x, +y], flip: side === SIDE_FLIP[i.d], nudge: [0, 0], u: i.u || 0 }
  }
  return { id: i.d, cell: [i.x, i.y], flip: i.f === 1, nudge: i.nudge || [0, 0] }
}
const strip = p => {
  const o = { id: p.id, cell: p.cell, flip: p.flip, nudge: p.nudge }
  if (SIDE_FLIP[p.id]) o.u = p.u || 0
  return o
}
const sortKey = p => json(strip(p))

test('the items are today\'s placements, one each, and nothing more', () => {
  for (const [d, events] of [[D, false], [DX, true]]) {
    const want = Placements.of(S, { events }).map(strip).map(json).sort()
    const got = d.items.map(asPlacement).map(strip).map(json).sort()
    assert.deepEqual(got, want)
  }
  const window0 = { id: 'wall.window', cell: [1, 0], flip: false, nudge: [0, 0], u: 0.6 }
  assert.deepEqual(sortKey(asPlacement(byId(D, 'window.0'))), sortKey(window0))
})

test('the Christmas event adds the big tree and the cathedral, nothing else', () => {
  const ids = new Set(D.items.map(i => i.id))
  const added = DX.items.filter(i => !ids.has(i.id))
  assert.deepEqual(added.map(i => i.d).sort(), ['block.church', 'event.big-tree'])
  assert.equal(json({ ...DX, items: DX.items.filter(i => ids.has(i.id)) }), json(D))
  assert.equal(json(LayoutDefault.make({ events: [] })), json(D))
})

test('the office: 16 desks, the pantry with nudges and what stands on what, the wall-mounted things', () => {
  assert.deepEqual(ofDef(D, 'desk').map(i => i.id), [...Array(16).keys()].map(n => 'desk.' + n))
  assert.deepEqual(ofDef(D, 'desk').map(i => [i.x, i.y]), S.DESKS.map(d => [d.gx, d.gy]))
  const pantry = D.items.filter(i => i.d.startsWith('pantry.'))
  assert.equal(pantry.length, PantryItems.LAYOUT.length)
  assert.ok(pantry.some(i => i.nudge), 'the pantry is off the grid')
  for (const i of pantry) if (i.nudge) assert.ok(i.nudge.some(v => v !== 0), i.id + ' stores no zero nudge')
  // the counter-top pieces stand on the base units under them; the microwave on two
  const tops = pantry.filter(i => i.on)
  assert.deepEqual(tops.map(i => i.d).sort(), ['pantry.espresso', 'pantry.grinder', 'pantry.microwave', 'pantry.sink'])
  for (const t of tops) for (const id of t.on) assert.ok(byId(D, id) && !byId(D, id).on, `${t.id} on ${id}`)
  assert.equal(byId(D, 'pantry.microwave').on.length, 2)
  assert.deepEqual(
    ofDef(D, 'wall.window').map(i => [i.at, i.u]),
    [['1,0,n', 0.6], ['4,0,n', 0.8], ['11,0,n', 0.6], ['14,0,n', 0.8]],
  )
  // the one record of the way out: on the opening's edge, today's DOOR tile, the leaf's middle at the edge's start
  // (u -0.5: its span the half edges either side of the edge's start, where its leaf stands: GĐ5 R8 fix round 2)
  assert.deepEqual(byId(D, 'exit'), { id: 'exit', d: 'door.exit', at: `0,${S.DOOR.tile[1]},w`, u: -0.5 })
  // (its face at today's 12.8: u 0.3, the clock's art drawn half an edge past u, the middle of its span: GĐ5 R8)
  assert.deepEqual([byId(D, 'clock').at, byId(D, 'clock').u], ['0,12,w', 0.3])
  assert.equal(byId(D, 'board').at, '0,0,w')
})

test('the walls: the two outer walls with the way out, the partitions, the pantry planter', () => {
  const at = e => D.walls.find(w => w.e === e)
  assert.deepEqual(at('0,0,n'), { e: '0,0,n', n: 27, k: 'wall', st: 'white' })
  assert.deepEqual(at('0,7,w'), { e: '0,7,w', n: 1, k: 'wall', st: 'white', open: 'door' })
  assert.deepEqual(D.walls.filter(w => w.open).length, 1, 'one opening')
  assert.equal(at('0,0,w').n + at('0,8,w').n + 1, S.H)
  assert.deepEqual(at('8,0,w'), { e: '8,0,w', n: 3, k: 'low', st: 'glass' })
  // every partition segment of today's SEGS is on exactly one run
  const covered = []
  for (const w of D.walls) {
    const [x, y, side] = w.e.split(',')
    for (let i = 0; i < w.n; i++) covered.push(side === 'w' ? `${x},${+y + i},w` : `${+x + i},${y},n`)
  }
  assert.equal(new Set(covered).size, covered.length, 'no edge twice')
  const segs = S.SEGS.map(sg => (sg.v ? `${sg.X},${sg.y},w` : `${sg.x},${sg.Y},n`))
  for (const k of segs) assert.ok(covered.includes(k), k)
  assert.equal(covered.length, segs.length + S.W + S.H)
  assert.deepEqual(D.walls.filter(w => w.k === 'planter').map(w => [w.e, w.n]), [['20,0,w', 6], ['20,8,w', 6]])
})

test('the floor, the stairs, the garden paths, the flowers, the lawn and the blocks', () => {
  // each row: the boards up to the pantry's planter (x 20), then the pantry's tiles (rows 0-8) or planks (GĐ3 Task 6)
  assert.deepEqual(D.floors, [...Array(S.H).keys()].flatMap(y => [
    { y, x: 0, n: 20, st: 'wood-light', lv: 1 },
    { y, x: 20, n: S.W - 20, st: y < 9 ? 'tile' : 'wood-dark', lv: 1 },
  ]))
  assert.deepEqual(ofDef(D, 'stairs').map(i => [i.id, i.f || 0]), [['stairs.east', 0], ['stairs.south', 1]])
  assert.deepEqual(D.paths.map(p => p.k), S.ISLAND.paths.lines.map(() => 'trail'))
  assert.deepEqual(D.paths.map(p => p.pts), S.ISLAND.paths.lines)
  const flowers = S.ISLAND.decor.filter(d => d.kind === 'flower')
  assert.deepEqual(D.cover, flowers.map(f => ({ x: f.x, y: f.y, k: 'flower' })))
  for (const d of S.ISLAND.decor.filter(d => d.kind !== 'flower'))
    assert.equal(byId(D, `${d.kind}.${d.x}.${d.y}`)?.d, d.kind, `${d.kind} at ${d.x},${d.y}`)
  const named = ['wc', 'smoke', 'kennel.0', 'kennel.1', 'kennel.2', 'igloo', 'bench', 'pavilion', 'lake', 'mountain']
  for (const id of [...named, 'falls'])
    assert.ok(byId(D, id), id)
  assert.deepEqual(ofDef(D, 'blocker').map(i => i.id), ['blocker.26.0', 'blocker.26.13'])
  assert.deepEqual(D.critters, { dogs: 3, bears: 2, birds: true })
  assert.deepEqual([D.zones, typeof D.nextId], [[], 'number'])
})

test('the fishing chair is placed but kept undrawn: the hidden items are NOT_DRAWN_TODAY', () => {
  assert.deepEqual(D.items.filter(i => i.hide).map(i => i.d), Object.keys(NOT_DRAWN_TODAY))
  assert.equal(NOT_DRAWN_TODAY, LayoutDefault.HIDDEN, 'the tests read the reasons from the default layout')
  assert.equal(byId(D, 'fish').hide, true)
})

// GĐ3 Task 8 kept the default's big scenery and fishing chair on the medium island's blank (the land built round them
// until phase 4b); GĐ3 Task 11 let the restroom go; GĐ4a Task 2 kept the same items on the small and large islands.
// GĐ4b Task 3 (Q11, US-L6): the scenery is items built wherever they stand, so a blank island is bare, on every size,
// and still saves.
test('blank(size): an empty island of that size; an unknown size throws', () => {
  for (const size of ['s', 'm', 'l']) {
    const b = LayoutDefault.blank(size)
    assert.equal(LayoutSchema.clean(b).ok, true)
    assert.equal(b.size, size)
    assert.deepEqual([b.walls, b.floors, b.paths, b.cover, b.items], [[], [], [], [], []])
  }
  assert.notEqual(LayoutDefault.blank('m').items, LayoutDefault.blank('m').items, 'each its own copy')
  assert.throws(() => LayoutDefault.blank('xl'))
})

// The server loads these with await import() (Node 18): no office-scene, no React, no DOM anywhere they reach. The
// page reaches them through main.js's bare import (every web/ module is on a page) and, since Task 6, through
// web/scene-layout.js, the holder of the page's layout document (LayoutDefault.make() by default).
// and the build's (the server loads them too: Node 18, await import()); the builder's reducer and picking are as pure
const LAYOUT_MODULES = ['layout-schema', 'layout-migrate', 'layout-default', 'layout-placements',
  'layout-build', 'build-land', 'build-grid', 'build-spots', 'build-places', 'build-order', 'build-order-blocks',
  'build-order-nodes', 'build-stand', 'layout-ops', 'layout-rules', 'layout-reach', 'edit-state', 'edit-pick',
  'layout-slots', 'layout-ops-shell', 'layout-op-base', 'layout-runs', 'layout-rules-shell', 'build-event',
  'edit-commit', 'edit-tools', 'edit-overlay-shell', 'layout-land', 'layout-shrink', 'edit-keys',
  'edit-path-sel', 'layout-seed', 'layout-default-sizes', 'layout-presets',
  'preset-schema', 'preset-store', 'preset-tier', 'edit-gallery-state',
  'layout-stamp']
const importsOf = name => [...readWeb(name).matchAll(/^import (?:[^'"]* from )?'\.\/([^']+)\.js';$/gm)].map(m => m[1])
function reach(name, seen = new Set()) {
  if (seen.has(name)) return seen
  seen.add(name)
  for (const m of importsOf(name)) reach(m, seen)
  return seen
}
test('the layout modules are pure, and the page only imports them, from main.js', () => {
  for (const name of LAYOUT_MODULES) {
    const all = [...reach(name)]
    assert.deepEqual(all.filter(n => /^office-(scene|instances|draw|render)|^main$|^office$/.test(n)), [], name)
    for (const n of all) assert.doesNotMatch(readWeb(n), /\bReact\.|^\s*document\./m, `${name} reaches ${n}`)
  }
  const importers = allModuleGraphs().filter(n => importsOf(n).some(m => LAYOUT_MODULES.includes(m)))
  // (own-boot: a layout file imported on the hub is stripped with LayoutSchema.strip, GĐ6b Task 11; assets-ui-paint:
  // /assets turns a sample item through LayoutOps.turnOf, as the builder writes a turn, 4-dir rotation Task 10;
  // edit-gallery: the template gallery reads the templates and their tiers; preset-sync and office-build-presets:
  // the user's own templates, checked and kept in the store, 2026-12-09)
  assert.deepEqual(importers.filter(n => !LAYOUT_MODULES.includes(n)).sort(),
    ['assets-ui-paint', 'edit-inventory', 'edit-overlay', 'edit-overlay-dir', 'edit-panel-frame', 'main', 'office-build',
      'office-build-input', 'scene-layout', 'edit-shell-ui', 'own-boot', 'edit-gallery',
      'preset-sync', 'office-build-presets'].sort())
  assert.match(readWeb('main'), /^import '\.\/layout-default\.js';$/m, 'a bare import, no binding')
})

// GĐ2 Task 6: the holiday's trees are items. The default flags today's three (the nearest the office on the land's own
// island), and the build hands them back as the ones SeasonIsland.holidayTrees picks.
test('the default flags today\'s three holiday trees, and the build picks them', () => {
  const { IslandLand } = loadWeb('island-land')
  const { SeasonIsland } = loadWeb('season-island')
  const { LayoutBuild } = loadWeb('layout-build')
  const today = SeasonIsland.holidayTrees(IslandLand.buildIsland({ W: 27, H: 14 }), 27, 14)
  const flagged = D.items.filter(it => it.holiday).map(it => it.x + ',' + it.y)
  assert.equal(flagged.length, 3)
  assert.ok(D.items.filter(it => it.holiday).every(it => it.d === 'tree' && it.holiday === true))
  assert.deepEqual(flagged.sort(), [...today].sort())
  const b = LayoutBuild.build(D)
  assert.deepEqual([...b.holiday].sort(), [...today].sort())
  assert.deepEqual([...SeasonIsland.holidayTrees(b.island, 27, 14, 3, b.holiday)].sort(), [...today].sort())
})
