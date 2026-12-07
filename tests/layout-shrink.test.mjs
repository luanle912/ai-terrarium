// GĐ4a Task 12 (the product owner, 23/11): the small and large islands a fifth smaller (IslandLand.SHAPES s R 18 -> 16,
// l R 29 -> 26). A document saved on either before it shrank has its scenery where the old land had it, and may hold
// floors, walls, items and paths on the old edge, now in the sky. LayoutMigrate (LayoutShrink.fix) moves the scenery
// to the land's and drops what no longer stands, so the island still loads and builds; up() says shrunk, and the
// server tells the page as of a migrated file (tests/layout-store.test.mjs).
// tests/fixtures/town-l-task4.json is town('l') as Task 4 made it (48 desks on the old large island, E at x -8).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadWeb } from './web.mjs'
import { town } from '../tools/fixtures/town-layout.js'
import { oldBlank as gd4aBlank } from './gd4a-docs.mjs'

const { LayoutShrink } = loadWeb('layout-shrink')
const { LayoutMigrate } = loadWeb('layout-migrate')
const { LayoutSchema } = loadWeb('layout-schema')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutLand } = loadWeb('layout-land')
const { IslandLand } = loadWeb('island-land')

const TOWN4 = JSON.parse(readFileSync(new URL('./fixtures/town-l-task4.json', import.meta.url), 'utf8'))
// the lands as Task 1 drew them (the bare hexagons; the scenery moved by the old SHIFT)
const OLD_SHAPE = { s: { cx: 18.5, cy: 7, R: 18, K: 23.5 }, l: { cx: 18.5, cy: 7, R: 29, K: 38.5 } }
const oldLand = z => IslandLand.buildIsland({ shape: OLD_SHAPE[z] }).cells
// blank(size) as it was saved before Task 12: the kept pieces where the old land had them (GĐ4a's blank, its pieces at
// Task 12's places, LayoutShrink.AT, moved back by the SHIFT's change: GĐ4b Task 3 made blank(size) bare, and took
// IslandLand.SHIFT, s lake [-7, -7], mountain [7, 7], l [3, 3], [-3, -3], with it)
const SHIFT12 = { s: { lake: [-7, -7], mountain: [7, 7] }, l: { lake: [3, 3], mountain: [-3, -3] } }
const oldBlank = z => {
  const d = gd4aBlank(z),
    dl = SHIFT12[z].lake.map((v, i) => LayoutShrink.OLD[z].lake[i] - v),
    dm = SHIFT12[z].mountain.map((v, i) => LayoutShrink.OLD[z].mountain[i] - v)
  d.items = d.items.map(it => {
    const [dx, dy] = it.d === 'scenery.mountain.l' ? dm : dl
    return { ...it, x: it.x + dx, y: it.y + dy }
  })
  return d
}
const open = (doc, B) => LayoutRules.check(doc, B).filter(q => q.cls === 'reject' || q.cls === 'pending')
const loaded = doc => {
  const m = LayoutMigrate.up(doc),
    c = LayoutSchema.clean(m.doc)
  assert.ok(c.ok, JSON.stringify(c.errors))
  return { m, doc: c.doc, B: LayoutBuild.build(c.doc, { own: true }) }
}

test('OLD is the SHIFT before Task 12; a document of today (any size) is left as it is', () => {
  assert.deepEqual(LayoutShrink.OLD, { s: { lake: [-5, -5], mountain: [5, 5] }, l: { lake: [6, 6], mountain: [-6, -6] } })
  for (const d of [LayoutDefault.make(), LayoutDefault.blank('m'), LayoutDefault.blank('s'), LayoutDefault.blank('l'),
    gd4aBlank('m'), LayoutShrink.seed(gd4aBlank('s')), LayoutShrink.seed(gd4aBlank('l')), town(), town('s'),
    town('l')]) {
    assert.equal(LayoutShrink.fix(d), d, d.size)
    const m = LayoutMigrate.up(d)
    assert.equal(m.doc, d)
    assert.equal(m.shrunk, undefined)
  }
})

test("an old blank small or large island: its scenery moved to the land's, nothing else changed", () => {
  for (const z of ['s', 'l']) {
    const old = oldBlank(z),
      before = structuredClone(old)
    assert.notDeepEqual(old.items, gd4aBlank(z).items)
    const m = LayoutMigrate.up(old)
    assert.deepEqual(old, before, 'the saved document is not written to')
    assert.equal(m.shrunk, true)
    // (GĐ4a's blank island: its pieces at Task 12's places, LayoutShrink.AT; since GĐ4b Task 3 they stay items there,
    // the lake with the medium lake's shape tile, LayoutShrink.seed)
    assert.deepEqual(m.doc, LayoutShrink.seed(gd4aBlank(z)), z)
    // run again: nothing more to do
    assert.equal(LayoutMigrate.up(m.doc).doc, m.doc)
  }
})

test('an old large island built on its old west edge: what stands off the land now is dropped; it loads, Done is on', () => {
  const was = oldLand('l'), now = IslandLand.landOf('l').cells
  // row 7: the old land's west end, ten cells east from there (the first ones gone with the shore)
  let x0 = 0
  while (was.has(`${x0 - 1},7`)) x0--
  x0++
  assert.ok(!now.has(`${x0},7`) && now.has(`${x0 + 6},7`), `old edge ${x0}`)
  const doc = oldBlank('l')
  doc.floors = [{ y: 6, x: x0, n: 10, st: 'wood-dark', lv: 0 }, { y: 7, x: x0, n: 10, st: 'wood-dark', lv: 0 }]
  doc.walls = [{ e: `${x0},6,n`, n: 10, k: 'wall', st: 'wood' }]
  doc.items.push(
    { id: 'i1', d: 'desk', x: x0, y: 6 },
    { id: 'i2', d: 'desk', x: x0 + 6, y: 6 },
    { id: 'i3', d: 'wall.window', at: `${x0},6,n` },
    { id: 'i4', d: 'wall.window', at: `${x0 + 5},6,n` },
    { id: 'i5', d: 'tree', x: x0, y: 10 },
    { id: 'i6', d: 'tree', x: x0 + 8, y: 10 },
  )
  doc.paths = [{ id: 'i7', k: 'tiles', y: 12, x: x0, n: 10, st: 'stone' }]
  doc.nextId = 8
  assert.ok(LayoutSchema.clean(doc).ok)
  const B0 = LayoutBuild.build(doc, { own: true })
  // (as saved: its scenery where the old land had it, built there since GĐ4b Task 3, and what stands off the land)
  assert.notDeepEqual(doc.items.filter(it => it.d.startsWith('scenery.')).map(it => [it.x, it.y]),
    gd4aBlank('l').items.filter(it => it.d.startsWith('scenery.')).map(it => [it.x, it.y]), 'as saved: elsewhere')
  assert.ok(open(doc, B0).length > 0, 'as saved: refused')
  const { m, doc: d, B } = loaded(doc)
  assert.equal(m.shrunk, true)
  assert.deepEqual(B.issues, [])
  assert.deepEqual(open(d, B), [], 'nothing to reject or mend: Done is on')
  const ids = d.items.map(it => it.id)
  assert.ok(!ids.includes('i1') && !ids.includes('i3') && !ids.includes('i5'), 'the edge\'s desk, window, tree gone')
  assert.ok(ids.includes('i2') && ids.includes('i4') && ids.includes('i6'), 'the rest kept')
  const off = LayoutLand.off(d)
  for (const f of d.floors) for (let x = f.x; x < f.x + f.n; x++) assert.ok(!off(x, f.y), `floor ${x},${f.y}`)
  for (const p of d.paths) for (let x = p.x; x < p.x + p.n; x++) assert.ok(!off(x, p.y), `tile ${x},${p.y}`)
  assert.ok(d.floors.every(f => f.x > x0 && f.x + f.n === x0 + 10), 'the runs cut at their west ends')
  assert.equal(new Set([...d.items, ...d.paths].map(e => e.id)).size, d.items.length + d.paths.length, 'ids unique')
  // the page: shown, not the default instead
  const { SceneLayout } = loadWeb('scene-layout')
  const { built, why } = SceneLayout.take(doc)
  assert.equal(why, null)
  assert.equal(built.size, 'l')
  assert.equal(LayoutMigrate.up(d).doc, d, 'once')
})

test("Task 4's large town on the old land: loads, nothing off its land; only the lower caps are left to the user", () => {
  const before = JSON.stringify(TOWN4)
  const { m, doc: d, B } = loaded(TOWN4)
  assert.equal(JSON.stringify(TOWN4), before)
  assert.equal(m.shrunk, true)
  assert.deepEqual(B.issues, [], 'the scenery at its anchors, nothing the build cannot place')
  const codes = new Set(open(d, B).map(q => q.code))
  // the caps fell (desk 48 -> 38, plant 180 -> 144): the user picks what goes; nothing else is refused
  assert.deepEqual([...codes].filter(c => !c.startsWith('limit.')), [])
  assert.ok(d.items.length < TOWN4.items.length)
  const { SceneLayout } = loadWeb('scene-layout')
  assert.equal(SceneLayout.take(TOWN4).why, null)
})

// GĐ4b Task 3 review (Concern 4): GĐ4a's small or large lake at AT with no s takes the medium lake's anchor as its s,
// once and only there; no notice (shrunk stays unset); its life is then the medium lake's moved, as GĐ4a drew it
test('a GĐ4a lake at its place takes the medium lake\'s shape tile, once, nowhere else', () => {
  for (const z of ['s', 'l']) {
    const d = gd4aBlank(z), m = LayoutMigrate.up(d)
    assert.equal(m.shrunk, undefined)
    const lake = m.doc.items.find(it => it.d === 'scenery.lake.l')
    assert.deepEqual(lake.s, [28, 17], z)
    assert.deepEqual(m.doc.items.filter(it => it !== lake), d.items.filter(it => it.d !== 'scenery.lake.l'), z)
    assert.equal(LayoutMigrate.up(m.doc).doc, m.doc, z + ' once')
    // elsewhere, or with its own s: left as it is
    const moved = { ...d, items: d.items.map(it => (it.d === 'scenery.lake.l' ? { ...it, x: it.x + 1 } : it)) }
    assert.equal(LayoutShrink.seed(moved), moved)
    const own = { ...d, items: d.items.map(it => (it.d === 'scenery.lake.l' ? { ...it, s: [1, 2] } : it)) }
    assert.equal(LayoutShrink.seed(own), own)
  }
  const mb = gd4aBlank('m')
  assert.equal(LayoutShrink.seed(mb), mb, 'the medium island: none')
})

test('the fix-up is cheap: an old large town in a few ms', () => {
  LayoutShrink.fix(TOWN4)
  const t0 = performance.now()
  for (let i = 0; i < 5; i++) LayoutShrink.fix(TOWN4)
  assert.ok((performance.now() - t0) / 5 < 20, 'under 20 ms')
})

// Task 12 review I1 and I2: the medium default's office shifted onto the old large land's west edge (made at c0bd77c,
// valid there: no reject or pending but fit.overlap of the default's own pairs, moved off their places)
//   old-l-default-w7.json    shifted (-7, 0): its west floor column is cut, so the EXIT door's face goes and the door
//                            with it; the opening must become a plain wall, or LayoutSchema.clean refuses the document
//                            ("edge -7,7,w holds 0 door items") and the server resets the island to the default
//   old-l-default-w6s4.json  shifted (-6, 4): the clock at -6,16,w with u 0.8 covers the edges 16 and 17
//                            (LayoutOpsShell.hungEdges); the floor of (-6, 17) is cut, so it goes (not kept for fit.mount)
const OLD_W7 = JSON.parse(readFileSync(new URL('./fixtures/old-l-default-w7.json', import.meta.url), 'utf8'))
const OLD_W6S4 = JSON.parse(readFileSync(new URL('./fixtures/old-l-default-w6s4.json', import.meta.url), 'utf8'))
const shut = (d, B) => open(d, B).filter(q => q.code !== 'fit.overlap')

test('I1: an opening whose door went is a plain wall again: the old island cleans, loads and keeps its walls', () => {
  const { m, doc: d, B } = loaded(OLD_W7)
  assert.equal(m.shrunk, true)
  assert.deepEqual(B.issues, [])
  assert.deepEqual(shut(d, B), [])
  assert.ok(!d.items.some(it => it.d.startsWith('door.') && it.at === '-7,7,w'), 'the door went with its face')
  const w = d.walls.find(v => v.e === '-7,7,w')
  assert.ok(w, 'the wall is kept')
  assert.equal(w.open, undefined, 'a plain wall')
  // every other wall of the saved document still there (none of them had both sides off the land)
  const was = OLD_W7.walls.filter(v => v.e !== '-7,7,w').map(v => v.e)
  for (const e of was) assert.ok(d.walls.some(v => v.e === e), e)
  // every opening left holds its door
  for (const v of d.walls.filter(q => q.open)) assert.ok(d.items.some(it => it.at === v.e), v.e)
  const { SceneLayout } = loadWeb('scene-layout')
  assert.equal(SceneLayout.take(OLD_W7).why, null, 'shown, not the default instead')
})

test('I2: a hung piece goes when any edge it covers (u counts) lost its face floor', () => {
  const clock = OLD_W6S4.items.find(it => it.id === 'clock')
  assert.deepEqual([clock.at, clock.u], ['-6,16,w', 0.8])
  const { m, doc: d, B } = loaded(OLD_W6S4)
  assert.equal(m.shrunk, true)
  assert.ok(!d.items.some(it => it.id === 'clock'), 'the clock went')
  assert.ok(d.floors.some(f => f.y === 16 && f.x <= -6 && f.x + f.n > -6), 'its first edge kept its floor')
  assert.ok(!d.floors.some(f => f.y === 17 && f.x <= -6 && f.x + f.n > -6), 'its second lost it')
  assert.deepEqual(shut(d, B), [], 'no fit.mount left to refuse')
  assert.ok(d.items.some(it => it.id === 'books'), 'what still hangs whole is kept')
})

// Ruling (regfix5 round 1): fix() checks an item with the footprint it stands in, Rot.of(it, def): its r, or a legacy
// f: 1 read as its turn (spec §2: a face0 sw rot 4 piece's f 1 is r 3), never f 1 taken as r 1 nor r ignored. A
// partition (mask '###' '..#', not the same under a half turn) on floors laid under its true footprint only: kept
// whole, where the old check (f 1 as r 1, r 1 as unturned) put a cell off the floor and dropped it. Desks turned r 1
// and f 1 are checked too (a full 2 x 2 mask: the same cells at every turn, kept).
test('a turned piece is checked in its own footprint: an r 1 and an f 1 partition and desk kept on their ' +
  'floors', () => {
  const { Catalog } = loadWeb('catalog')
  const { Rot } = loadWeb('rot')
  const was = oldLand('l')
  let x0 = 0
  while (was.has(`${x0 - 1},7`)) x0--
  x0++
  const doc = oldBlank('l'), want = new Map(), cells = new Set()
  const put = (id, d, x, y, turn) => {
    const it = { id, d, x, y, ...turn }, def = Catalog.get(d)
    for (const [dx, dy] of Catalog.footprint(def, Rot.of(it, def)).cells) cells.add(`${x + dx},${y + dy}`)
    doc.items.push(it)
    want.set(id, it)
  }
  // (f 1 is r 3 for a face0 sw piece; the r 1 footprint and the unturned one each leave a cell off these floors)
  put('p1', 'partition', x0 + 8, 6, { f: 1 })
  put('p2', 'partition', x0 + 11, 6, { r: 1 })
  put('d1', 'desk', x0 + 14, 6, { r: 1 })
  put('d2', 'desk', x0 + 17, 6, { f: 1 })
  for (const id of ['p1', 'p2']) {
    const it = want.get(id), def = Catalog.get('partition'),
      at = r => Catalog.footprint(def, r).cells.map(([dx, dy]) => `${it.x + dx},${it.y + dy}`)
    assert.ok(at(it.f ? 1 : 0).some(c => !cells.has(c)), id + ': the old check\'s footprint leaves the floor')
  }
  doc.floors = [...cells].map(k => k.split(',').map(Number)).map(([x, y]) => ({ y, x, n: 1, st: 'wood-dark', lv: 0 }))
  doc.nextId = 100
  const d = LayoutShrink.fix(doc)
  assert.notEqual(d, doc, 'an old document: fixed')
  const floor = new Set(d.floors.flatMap(f => Array.from({ length: f.n }, (_, i) => `${f.x + i},${f.y}`)))
  assert.deepEqual([...cells].filter(c => !floor.has(c)), [], 'the floors under them kept')
  for (const [id, it] of want) assert.deepEqual(d.items.find(q => q.id === id), it, id + ' kept as it was')
})
