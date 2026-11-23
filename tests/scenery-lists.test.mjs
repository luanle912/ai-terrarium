// GĐ4b Task 1 (docs/plans/2026-11-24-island-builder-gd4b-plan.md, Q2): the island's lake, mountain, falls and
// pavilion as lists (ISLAND.lakes, .mountains, .falls, .pavilions, .occluded: not enumerable, web/island-scenery.js),
// read by every reader; the old single fields stay as the lists' merged view. With one of each the scene is today's
// (the fixture, the op-log). A large island laid out here with two lakes and no mountain, and one with neither, bake,
// live 600 frames, and give their places and spots without throwing: four bathing spots for two lakes, none and no
// rink without a lake, and nobody leaves by a lake that is not there. 600 frames of two lakes' life allocate nothing.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Session } from 'node:inspector/promises'
import v8 from 'node:v8'

import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { snapshotScene } from './scene-snapshot.mjs'

// no inlining: an allocation is put on the frame that makes it (the trap below)
v8.setFlagsFromString('--no-turbo-inlining')
v8.setFlagsFromString('--no-maglev-inlining')
loadI18n('vi')
globalThis.React ??= { createElement: () => null, Component: class {} }
// A canvas context that keeps its calls (op, args) in LOG; quiet() one whose every call is one shared function (it
// allocates nothing: the trap below).
const LOG = []
const noop = () => {}
function quiet() {
  const ctx = context()
  for (const k of Object.keys(ctx)) if (typeof ctx[k] === 'function') ctx[k] = noop
  ctx.createLinearGradient = ctx.createRadialGradient = () => GRAD
  return ctx
}
const GRAD = { addColorStop: noop }
function context() {
  const ctx = { globalAlpha: 1, imageSmoothingEnabled: false, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '' }
  for (const k of ['save', 'restore', 'scale', 'rotate', 'translate', 'transform', 'setTransform', 'resetTransform',
    'beginPath', 'closePath', 'moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'arc', 'arcTo', 'ellipse',
    'rect', 'clip', 'setLineDash', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText',
    'drawImage', 'putImageData'])
    ctx[k] = (...a) => { LOG.push({ op: k, a }) }
  const grad = { addColorStop: noop }
  ctx.createLinearGradient = ctx.createRadialGradient = () => grad
  ctx.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
  ctx.getImageData = (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
  ctx.measureText = () => ({ width: 6 })
  return ctx
}
globalThis.document ??= {
  documentElement: {},
  createElement: () => {
    const cv = { width: 0, height: 0, style: {} }, ctx = context()
    ctx.canvas = cv
    cv.getContext = () => ctx
    return cv
  },
}

const { IslandLand } = loadWeb('island-land')
const { IslandLandSize } = loadWeb('island-land-size')
const { IslandScenery } = loadWeb('island-scenery')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { IslandLife } = loadWeb('island-life')
const { IslandLakeLife } = loadWeb('island-lake-life')
const { SkyLogic } = loadWeb('sky-logic')
const { Theme } = loadWeb('theme')
const { FateLogic } = loadWeb('fate-logic')
const SkyIsland = loadWeb('sky-island')
const { SeasonLogic } = loadWeb('season-logic')
const { WATER_Z } = loadWeb('island-grid')

const VIEW = ['pond', 'waterfall', 'pavilion', 'lotus', 'duckweed', 'ducks', 'mountain']
const fixture = JSON.parse(readFileSync(new URL('./fixtures/scene-default.json', import.meta.url), 'utf8'))

test('the medium land: one lake, mountain, falls and pavilion, not enumerable; the view is the old fields', () => {
  const I = IslandLand.landOf('m')
  for (const k of IslandScenery.KEYS) assert.equal(Object.getOwnPropertyDescriptor(I, k).enumerable, false, k)
  assert.deepEqual([I.lakes.length, I.mountains.length, I.falls.length, I.pavilions.length], [1, 1, 1, 1])
  const view = IslandScenery.view(I)
  for (const k of VIEW) assert.deepEqual(view[k], I[k], k)
  // the lists share the land's own Sets and arrays, frozen with it
  assert.equal(I.lakes[0].cells, I.pond.cells)
  assert.equal(I.mountains[0].pool, I.mountain.pool)
  assert.ok(Object.isFrozen(I.lakes) && Object.isFrozen(I.lakes[0]) && Object.isFrozen(I.pavilions[0]))
  assert.deepEqual([I.lakes[0].id, I.mountains[0].id, I.falls[0].id, I.pavilions[0].id],
    ['lake', 'mountain', 'falls', 'pavilion'])
  // each entry's x, y: the corner of its cells' box (the anchor rule of web/layout-placements.js)
  const corner = keys => {
    const c = [...keys].map(k => k.split(',').map(Number))
    return [Math.min(...c.map(p => p[0])), Math.min(...c.map(p => p[1]))]
  }
  assert.deepEqual([I.lakes[0].x, I.lakes[0].y], corner(I.pond.cells))
  assert.deepEqual([I.mountains[0].x, I.mountains[0].y], corner([...I.mountain.cells, ...I.mountain.pool.cells]))
  assert.deepEqual([I.falls[0].x, I.falls[0].y], [I.waterfall.x, I.waterfall.y])
  // (GĐ4b Task 3: the small and large lands are bare, their lists empty; the scenery is the document's items)
  for (const z of ['s', 'l']) {
    const J = IslandLand.landOf(z)
    assert.deepEqual([J.lakes.length, J.mountains.length, J.falls.length, J.pavilions.length], [0, 0, 0, 0], z)
  }
})

test("the default's ISLAND: the same enumerable fields, the lists carried over the build's copy; the scene unchanged", () => {
  const B = LayoutBuild.build(LayoutDefault.make())
  assert.deepEqual(Object.keys(B.island), Object.keys(fixture.exports.ISLAND))
  assert.deepEqual([B.island.lakes.length, B.island.mountains.length, B.island.falls.length, B.island.pavilions.length],
    [1, 1, 1, 1])
  assert.equal(B.island.lakes[0].cells, B.island.pond.cells)
  assert.deepEqual(snapshotScene(), fixture.exports)
})

// ---- a large island of our own: its land handed to the build in place of landOf('l') ----
const M = IslandLand.landOf('m'), L0 = IslandLand.landOf('l')
const ids = n => ({ lake: 'lake' + n, mountain: 'mountain' + n, falls: 'falls' + n, pavilion: 'pavilion' + n })
// a land of size l with these lakes (each the medium lake moved by d) and no mountain
function landWith(moves) {
  const parts = moves.map(d => IslandLandSize.lakeMoved(M, d)),
    each = parts.map((p, i) => IslandScenery.listsOf(p, ids(i ? '.' + (i + 1) : ''))),
    lists = { lakes: [], mountains: [], falls: [], pavilions: [], occluded: new Set() }
  for (const e of each) for (const k of ['lakes', 'falls', 'pavilions']) lists[k].push(...e[k])
  const rest = parts.length ? parts[0].rest : L0.rest
  return IslandLand.freeze(IslandScenery.attach({ ...L0, ...IslandScenery.view(lists), rest }, lists))
}
// (GĐ4b Task 3: the scenery is built from the items, so the land's lists are laid out as items on the bare large
// island: a lake item at each lake's corner, a pavilion at its pillar, a falls at each fall's cell, the chair of the
// first; the build makes the same lakes from their stamps)
function buildOn(land) {
  const doc = LayoutDefault.blank('l')
  for (const l of land.lakes) doc.items.push({ id: l.id, d: 'scenery.lake.l', x: l.x, y: l.y })
  for (const p of land.pavilions) doc.items.push({ id: p.id, d: 'pavilion', x: p.pillar.x, y: p.pillar.y })
  for (const f of land.falls) doc.items.push({ id: f.id, d: 'scenery.falls', x: f.x, y: f.y })
  if (land.rest.fish) doc.items.push({ id: 'fish', d: 'fishing-chair', x: land.rest.fish.x, y: land.rest.fish.y })
  return LayoutBuild.build(doc, { own: true })
}
const TWO = landWith([[3, 3], [-12, -12]]),
  NONE = landWith([])
const look = Theme.resolve({ season: 'summer', holiday: null, event: null, key: 'sl-s' })
const env = (df, fx) => ({ df, fx, snow: 0, season: 'summer', block: null, look, reduced: false })
// the scene px of a point of the island in a frame (the bake's P, drawLife's PG)
const projection = ({ OX, OY }) => (x, y, z = 0) => [OX + (x - y) * 16, OY + (x + y) * 8 - z]
const near = (log, [X, Y], r) =>
  log.some(e => e.op === 'fillRect' && Math.abs(e.a[0] - X) <= r && Math.abs(e.a[1] - Y) <= r)

test('two lakes, no mountain: built, baked and lived in; stones, lotus and ducks of both drawn; four bathing spots', () => {
  assert.deepEqual([TWO.lakes.length, TWO.mountains.length, TWO.falls.length, TWO.pavilions.length], [2, 0, 2, 2])
  const B = buildOn(TWO), I = B.island, S = B.legacy
  assert.deepEqual(I.lakes.map(l => l.id), ['lake', 'lake.2'])
  assert.equal(I.lakes[0].pavilion, I.pavilions[0])
  const baths = B.spots.filter(s => s.act === 'bath')
  assert.deepEqual(baths.map(s => s.key), ['lake#0', 'lake#1', 'lake.2#0', 'lake.2#1'])
  assert.equal(S.FATE_PLACES.lake.length, 4)
  // the ice of both lakes, a rink on it
  const onIce = l => S.CRITTER_PLACES.ice.some(([x, y]) => l.cells.has(x + ',' + y))
  assert.ok(onIce(I.lakes[0]) && onIce(I.lakes[1]), 'ice on both lakes')
  assert.ok(S.EVENT_IDLE.rink)
  // the bake: both pavilions' sprites, the stepping stones and lotus of both lakes
  const frame = B.frame, P = projection(frame)
  LOG.length = 0
  SkyIsland.renderIsland(I, frame, 1, env(1, SkyLogic.FX.clear))
  const bake = LOG.slice()
  const props = SkyIsland.renderProps(I, frame, 1, env(1, SkyLogic.FX.clear))
  assert.deepEqual(props.filter(p => p.lantern).map(p => p.pav), [0, 1])
  for (const l of I.lakes) {
    const s = l.pavilion.path[0], f = l.lotus[0]
    assert.ok(near(bake, P(s.x + 0.5, s.y + 0.5, WATER_Z), 8), `the stones of ${l.id}`)
    assert.ok(near(bake, P(f.x + 0.5, f.y + 0.5, WATER_Z), 8), `the lotus of ${l.id}`)
  }
  // 600 frames of life, by day and by night, in the rain too; the ducks swim on both lakes and are drawn there
  const ctx = document.createElement('canvas').getContext('2d')
  IslandLakeLife.reset(I)
  for (let i = 0; i < 600; i++) {
    LOG.length = 0
    const t = 1 + i * 0.05
    IslandLife.drawLife(ctx, I, P, t, env(i < 300 ? 1 : 0.15, i % 200 < 100 ? SkyLogic.FX.clear : SkyLogic.FX.rain))
    if (i === 100) {
      const ducks = IslandLakeLife.ducks(I, t, 1, false, false)
      for (const l of I.lakes) {
        const mine = ducks.filter(d => l.cells.has(Math.floor(d.x) + ',' + Math.floor(d.y)))
        assert.ok(mine.length >= 2, `ducks on ${l.id}: ${mine.length}`)
        assert.ok(near(LOG, P(mine[0].x, mine[0].y, WATER_Z), 12), `a duck of ${l.id} drawn`)
      }
    }
    if (i === 450) for (let k = 0; k < 2; k++) IslandLife.drawLanternLight(ctx, I, P, t, env(0.15, SkyLogic.FX.clear), k)
  }
})

test('no lake, no mountain: nothing to bathe in, no rink, nobody leaves by a lake; baked and lived in all the same', () => {
  assert.deepEqual([NONE.lakes.length, NONE.mountains.length, NONE.falls.length, NONE.pavilions.length], [0, 0, 0, 0])
  const B = buildOn(NONE), I = B.island, S = B.legacy
  assert.equal(B.spots.filter(s => s.act === 'bath').length, 0)
  assert.deepEqual(S.FATE_PLACES.lake, [])
  assert.deepEqual(S.CRITTER_PLACES.ice, [])
  assert.equal(S.EVENT_IDLE.rink, null)
  assert.ok(!S.EVENT_IDLE.spots.some(s => s.act === 'skate'))
  // the way out: never by the lake, whatever the weather and the season (the page says lake: false, FATE_PLACES)
  let r = 7
  const rand = () => ((r = (r * 1664525 + 1013904223) % 4294967296) / 4294967296)
  for (const season of ['summer', 'winter'])
    for (const fx of Object.values(SkyLogic.FX)) {
      const c = FateLogic.conditions({ fx, look: SeasonLogic.look(season), day: 1, summer: season === 'summer',
        lake: S.FATE_PLACES.lake.length > 0 })
      for (const k of FateLogic.KINDS) if (FateLogic.FATES[k].at === 'lake') assert.equal(FateLogic.weights(c)[k], 0, k)
      for (let i = 0; i < 200; i++) assert.notEqual(FateLogic.FATES[FateLogic.pick(c, rand)]?.at, 'lake')
    }
  const frame = B.frame, P = projection(frame)
  SkyIsland.renderIsland(I, frame, 1, env(1, SkyLogic.FX.clear))
  assert.equal(SkyIsland.renderProps(I, frame, 1, env(1, SkyLogic.FX.clear)).filter(p => p.lantern).length, 0)
  const ctx = document.createElement('canvas').getContext('2d')
  for (let i = 0; i < 600; i++)
    IslandLife.drawLife(ctx, I, P, 1 + i * 0.05, env(i < 300 ? 1 : 0.15, i % 200 < 100 ? SkyLogic.FX.clear : SkyLogic.FX.rain))
  IslandLife.drawLanternLight(ctx, I, P, 1, env(0.15, SkyLogic.FX.clear), 0)
  assert.deepEqual(IslandLakeLife.ducks(I, 1, 1, false, false), [])
})

// What a frame allocates, by site: frame(e) run n times under the heap sampler (after 3000 warm-up runs: laid out,
// coloured and optimized before the sampling starts); the sites under the lake's life and the water's
// (island-life*.js, island-lake-life.js) sampled on at least a tenth of the frames, a boxed number aside.
const OWN = /\/web\/island-(life|life-water|lake-life)\.js$/
const NUMERIC = new Set(['sx', 'sy'])
async function sampled(frame, e, n) {
  for (let i = 0; i < 3000; i++) frame(e)
  const s = new Session()
  s.connect()
  await s.post('HeapProfiler.enable')
  await s.post('HeapProfiler.startSampling', {
    samplingInterval: 1,
    includeObjectsCollectedByMajorGC: true,
    includeObjectsCollectedByMinorGC: true,
  })
  for (let i = 0; i < n; i++) frame(e)
  const { profile } = await s.post('HeapProfiler.stopSampling')
  s.disconnect()
  const under = new Map(),
    numeric = new Set()
  const mark = (nd, inside) => {
    const f = nd.callFrame,
      here = inside || OWN.test(f.url)
    if (here) under.set(nd.id, (inside ? inside + ' > ' : '') + (f.functionName || '(anon)') + ':' + (f.lineNumber + 1))
    if (here && NUMERIC.has(f.functionName) && OWN.test(f.url)) numeric.add(nd.id)
    for (const c of nd.children) mark(c, here && under.get(nd.id))
  }
  mark(profile.head, '')
  // by site: what the frame makes (an array, object, closure or context, a string) is sampled on every frame it
  // runs, once per lake, duck or fall; the engine's own now and then (a few of n, in functions that make nothing:
  // the canvas's noop) is not. The water's screen helpers sx and sy (island-life-water.js) only return a number:
  // what is sampled in them is the engine boxing that number, as often as the machine is loaded (32 of 300 once,
  // beside other test files: GĐ4b Task 1 review I1), so they are left out; a real allocation is still put on the
  // frame that makes it (no inlining), never on sx or sy.
  const by = new Map()
  for (const x of profile.samples)
    if (under.has(x.nodeId) && !numeric.has(x.nodeId) && x.size > 16)
      by.set(under.get(x.nodeId), (by.get(under.get(x.nodeId)) || 0) + 1)
  return [...by].filter(([, k]) => k >= n / 10)
}
// one frame of the island's life and its pavilions' lantern light
const lifeFrame = (I, P) => {
  const ctx = quiet()
  let t = 1
  return e => {
    t += 0.05
    IslandLife.drawLife(ctx, I, P, t, e)
    for (let k = 0; k < I.pavilions.length; k++) IslandLife.drawLanternLight(ctx, I, P, t, e, k)
  }
}

test('600 frames of two lakes\' life allocate nothing (no array, object, closure or string)', async () => {
  const B = buildOn(TWO), I = B.island, P = projection(B.frame)
  const frame = lifeFrame(I, P)
  // 300 by day in the sun (glints, rings, the falls, the ducks, the birds), 300 at night in the rain (the rain's rings,
  // the lanterns, the fireflies). (Before GĐ4b Task 1 four a frame: geometry's and the lake life's setup's contexts.)
  assert.deepEqual(await sampled(frame, env(1, SkyLogic.FX.clear), 300), [], 'nothing allocated by a day frame')
  assert.deepEqual(await sampled(frame, env(0.15, SkyLogic.FX.rain), 300), [], 'nothing allocated by a night frame')
})

// GĐ4b Task 8: the large island at its caps (tools/fixtures/terrain-layout.js terrain('l'): four lakes, two of them
// small, four pavilions, two falls, four fishing chairs): its 600 frames of life allocate nothing either
test('600 frames of four lakes\' life (terrain(\'l\')) allocate nothing', async () => {
  const { terrain } = await import('../tools/fixtures/terrain-layout.js')
  const B = LayoutBuild.build(terrain('l'), { own: true }), I = B.island, P = projection(B.frame)
  assert.deepEqual([I.lakes.length, I.pavilions.length, I.falls.length], [4, 4, 2])
  IslandLakeLife.reset(I)
  const frame = lifeFrame(I, P)
  // (the ducks swim the large lakes' lanes: a small lake with a pavilion has no room for a lane)
  assert.ok(IslandLakeLife.ducks(I, 1, 1, false, false).length > 0, 'ducks on the lakes')
  assert.deepEqual(await sampled(frame, env(1, SkyLogic.FX.clear), 300), [], 'nothing allocated by a day frame')
  assert.deepEqual(await sampled(frame, env(0.15, SkyLogic.FX.rain), 300), [], 'nothing allocated by a night frame')
})
