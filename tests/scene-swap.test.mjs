// What three modules work out from the scene, kept per Built (GĐ6b Task 5): the hub draws its islands each with its
// own Built (SceneLayout.withBuilt), so swapping between two Builts must not rebuild the island's geometry
// (web/island-life.js), its lakes' life (web/island-lake-life.js) or the props' table (web/prop-use.js) on every swap;
// each is laid out once per Built and found again, in a WeakMap (a Built no longer referenced can be collected).
// The tables of one Built are the ones the modules worked out before (tests/fixtures/scene-swap-tables.json, written
// from the code before this task).
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import v8 from 'node:v8'
import vm from 'node:vm'
import { loadWeb } from './web.mjs'

const S = loadWeb('office-scene')
const { SceneLayout } = loadWeb('scene-layout')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { IslandLife } = loadWeb('island-life')
const { IslandLakeLife: L } = loadWeb('island-lake-life')
const { IslandLand } = loadWeb('island-land')
const { PropUse } = loadWeb('prop-use')

const FIXTURE = new URL('./fixtures/scene-swap-tables.json', import.meta.url)
const noop = () => {}
const moved = () => {
  const d = LayoutDefault.make()
  d.items.find(it => it.id === 'desk.0').x += 1
  return d
}
const more = () => {
  const d = LayoutDefault.make()
  for (let i = 0; i < 4; i++) d.items.push({ id: 'x' + i, d: 'desk', x: 8, y: 1 + 3 * i })
  return d
}

// One island object for every scene: what tells the tables apart is the scene alone.
const island = IslandLand.buildIsland({ W: 27, H: 14 })

// Each module's table for the current scene, by identity: a new object is a table built again.
const seen = () => ({ geo: new Set(), lake: new Set(), propUse: new Set(), dark: new Set() })
function look(into) {
  into.geo.add(IslandLife.geometry(island, S.PG))
  into.lake.add(L.ducks(island, 0, 1, false))
  into.propUse.add(PropUse.ID)
  into.dark.add(PropUse.DARK)
}

test('swapping between two Builts 1000 times builds each table once', () => {
  S.adopt(LayoutBuild.build(LayoutDefault.make()))
  const a = LayoutBuild.build(moved(), { own: true }),
    b = LayoutBuild.build(more()),
    calls = seen()
  for (let i = 0; i < 1000; i++) {
    SceneLayout.withBuilt(a, () => look(calls))
    SceneLayout.withBuilt(b, () => look(calls))
    SceneLayout.withBuilt(a, noop)
    SceneLayout.withBuilt(b, noop)
  }
  assert.equal(calls.geo.size, 2, 'the island geometry: once per Built')
  assert.equal(calls.lake.size, 2, "the lakes' life: once per Built")
  assert.equal(calls.propUse.size, 2, "the props' table: once per Built")
  assert.equal(calls.dark.size, 2, 'DARK: once per Built (b has more desks)')
  // and each Built still sees its own
  SceneLayout.withBuilt(b, () => {
    assert.deepEqual(PropUse.NAMES, b.props.names)
    assert.equal(PropUse.DARK.length, PropUse.size(20))
  })
  SceneLayout.withBuilt(a, () => assert.deepEqual(PropUse.NAMES, a.props.names))
})

test('a Built that is no longer referenced can be collected', async () => {
  v8.setFlagsFromString('--expose-gc')
  const gc = vm.runInNewContext('gc')
  let collected = false
  const registry = new FinalizationRegistry(() => (collected = true))
  S.adopt(LayoutBuild.build(LayoutDefault.make()))
  ;(() => {
    const x = LayoutBuild.build(moved(), { own: true })
    // (its scene, the key the modules keep their tables by: a Built's legacy view, which withBuilt adopts)
    registry.register(x.legacy, 'x.legacy')
    SceneLayout.withBuilt(x, () => look(seen()))
  })()
  // other modules remember the scene before the last adopt (web/office-rebuilt.js): move them on past x
  const y = LayoutBuild.build(moved(), { own: true })
  SceneLayout.withBuilt(y, () => look(seen()))
  SceneLayout.withBuilt(y, noop)
  for (let i = 0; i < 50 && !collected; i++) {
    gc()
    await new Promise(r => setTimeout(r, 10))
  }
  assert.ok(collected, "x's scene was collected: nothing holds it strongly")
})

// The tables of one Built (the default's), as plain data.
function tables() {
  const g = IslandLife.geometry(S.ISLAND, S.PG),
    geo = {}
  for (const k in g) if (k !== 'PG' && k !== 'of') geo[k] = g[k]
  L.reset(S.ISLAND)
  const lake = [0, 7.5, 61].map(t => ({
    ducks: L.ducks(S.ISLAND, t, 1, false).map(o => ({ ...o })),
    fish: L.fish(S.ISLAND, t).map(o => ({ ...o })),
    weed: L.weed(S.ISLAND, t).map(o => ({ ...o })),
  }))
  const props = {
    names: [...PropUse.NAMES],
    ID: { ...PropUse.ID },
    N: PropUse.N,
    dark: PropUse.DARK.length,
    desks: Array.from({ length: 20 }, (_, i) => PropUse.deskProp(i)),
  }
  return JSON.parse(JSON.stringify({ geo, lake, props }))
}

test('with one Built the tables equal what the module computed before', () => {
  S.adopt(LayoutBuild.build(moved(), { own: true }))
  const one = LayoutBuild.build(LayoutDefault.make())
  const got = SceneLayout.withBuilt(one, tables)
  // (written once, from the code before GĐ6b Task 5: WRITE_SCENE_SWAP=1)
  if (process.env.WRITE_SCENE_SWAP) return writeFileSync(FIXTURE, JSON.stringify(got))
  const want = JSON.parse(readFileSync(FIXTURE, 'utf8'))
  assert.deepEqual(got, want)
  // and again after swapping away and back (found, not worked out anew)
  SceneLayout.withBuilt(LayoutBuild.build(more()), noop)
  assert.deepEqual(SceneLayout.withBuilt(one, tables), want)
})
