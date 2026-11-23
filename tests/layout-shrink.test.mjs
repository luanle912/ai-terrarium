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
// blank(size) as it was saved before Task 12: the kept pieces where the old land had them
const oldBlank = z => {
  const d = LayoutDefault.blank(z),
    dl = IslandLand.SHIFT[z].lake.map((v, i) => LayoutShrink.OLD[z].lake[i] - v),
    dm = IslandLand.SHIFT[z].mountain.map((v, i) => LayoutShrink.OLD[z].mountain[i] - v)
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
    town(), town('s'), town('l')]) {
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
    assert.notDeepEqual(old.items, LayoutDefault.blank(z).items)
    const m = LayoutMigrate.up(old)
    assert.deepEqual(old, before, 'the saved document is not written to')
    assert.equal(m.shrunk, true)
    assert.deepEqual(m.doc, LayoutDefault.blank(z), z)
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
  assert.ok(B0.issues.some(i => i.code === 'scenery.anchor'), 'as saved: its scenery off the land\'s')
  assert.ok(open(doc, B0).length > 0, 'as saved: refused')
  const { m, doc: d, B } = loaded(doc)
  assert.equal(m.shrunk, true)
  assert.deepEqual(B.issues, [])
  assert.deepEqual(open(d, B), [], 'nothing to reject or mend: Done is on')
  const ids = d.items.map(it => it.id)
  assert.ok(!ids.includes('i1') && !ids.includes('i3') && !ids.includes('i5'), 'the edge\'s desk, window, tree gone')
  assert.ok(ids.includes('i2') && ids.includes('i4') && ids.includes('i6'), 'the rest kept')
  const off = LayoutLand.off('l')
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

test('the fix-up is cheap: an old large town in a few ms', () => {
  LayoutShrink.fix(TOWN4)
  const t0 = performance.now()
  for (let i = 0; i < 5; i++) LayoutShrink.fix(TOWN4)
  assert.ok((performance.now() - t0) / 5 < 20, 'under 20 ms')
})
