// GĐ4b Task 5 (docs/plans/2026-11-24-island-builder-gd4b-plan.md, Q4, Q6): the falls is a piece of its own, one cell
// of a lake's water whose +y side is the sea (the island's edge), moved, put down and taken away in the builder:
//   - the default is today's: its one falls, its sheet as before (the op-log and the fixture: scene-oplog,
//     scene-default)
//   - a lake.l on the large island's south-west shore (row 32 is its +y edge) with two falls on two of its sea cells:
//     two channels in the bake's water (lakeField), two sheets in the island's life, 600 frames allocating nothing;
//     in winter a column of ice for each
//   - lake.spill goes with one falls on a sea cell of its lake and comes back when the falls is deleted
//   - a falls whose lake is moved inland is not drawn and is pending (falls.shore: Done is off); deleted, nothing is
//     open
//   - the builder: a falls put down by one click on a sea cell of a lake (its ghost green), red elsewhere with why;
//     moved a cell along the shore, deleted, each one command
//   - its painter draws at its own item's cell, as the island's life pours it there
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from 'node:inspector/promises'
import v8 from 'node:v8'

import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

// no inlining: an allocation is put on the frame that makes it (the trap below)
v8.setFlagsFromString('--no-turbo-inlining')
v8.setFlagsFromString('--no-maglev-inlining')
loadI18n('en')
globalThis.React ??= { createElement: () => null, Component: class {} }
// A canvas context that keeps its calls (op, args) in LOG; quiet() one whose every call is one shared function.
const LOG = []
const noop = () => {}
const GRAD = { addColorStop: noop }
function context() {
  const ctx = { globalAlpha: 1, imageSmoothingEnabled: false, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '' }
  for (const k of ['save', 'restore', 'scale', 'rotate', 'translate', 'transform', 'setTransform', 'resetTransform',
    'beginPath', 'closePath', 'moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'arc', 'arcTo', 'ellipse',
    'rect', 'clip', 'setLineDash', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText',
    'drawImage', 'putImageData'])
    ctx[k] = (...a) => { LOG.push({ op: k, a }) }
  ctx.createLinearGradient = ctx.createRadialGradient = () => GRAD
  ctx.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
  ctx.getImageData = (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
  ctx.measureText = () => ({ width: 6 })
  return ctx
}
function quiet() {
  const ctx = context()
  for (const k of Object.keys(ctx)) if (typeof ctx[k] === 'function') ctx[k] = noop
  ctx.createLinearGradient = ctx.createRadialGradient = () => GRAD
  return ctx
}
globalThis.document ??= {
  documentElement: {},
  addEventListener() {},
  createElement: () => {
    const cv = { width: 0, height: 0, style: {} }, ctx = context()
    ctx.canvas = cv
    cv.getContext = () => ctx
    return cv
  },
}

const S = loadWeb('office-scene')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutOps } = loadWeb('layout-ops')
const { LayoutReach } = loadWeb('layout-reach')
const { LayoutRules } = loadWeb('layout-rules')
const { EditState } = loadWeb('edit-state')
const { EditText } = loadWeb('edit-text')
const { IslandLife } = loadWeb('island-life')
const { lakeField } = loadWeb('island-art-lake')
const { SkyLogic } = loadWeb('sky-logic')
const { Theme } = loadWeb('theme')
const { ItemPaint } = loadWeb('item-paint')
loadWeb('item-paint-scene')
const SkyIsland = loadWeb('sky-island')
const { WATER_Z } = loadWeb('island-grid')

const OWN = { own: true }
// the lake on the large island's south-west shore: its sea cells are (23..25, 32), whose +y side is the sea
const LAKE = { id: 'lake', d: 'scenery.lake.l', x: 12, y: 20 }
const fall = (id, x, y) => ({ id, d: 'scenery.falls', x, y })
const docOf = (...items) => {
  const d = LayoutDefault.blank('l')
  d.items.push(...items.map(it => ({ ...it })))
  return d
}
const build = doc => LayoutBuild.build(doc, OWN)
// open: what keeps Done off (a second falls was over its definition's max, 1 until Task 8: limit.item, not looked at)
const open = (doc, b = build(doc)) =>
  LayoutRules.check(doc, b).filter(q => (q.cls === 'reject' || q.cls === 'pending') && q.code !== 'limit.item')
const codes = list => list.map(q => q.code + ':' + q.id)
const env = (df, fx, season = 'summer') => ({
  df, fx, snow: 0, season, block: null, reduced: false,
  look: Theme.resolve({ season, holiday: null, event: null, key: 'falls-' + season }),
})
const projection = ({ OX, OY }) => (x, y, z = 0) => [OX + (x - y) * 16, OY + (x + y) * 8 - z]
const near = (log, [X, Y], r) =>
  log.some(e => e.op === 'fillRect' && Math.abs(e.a[0] - X) <= r && Math.abs(e.a[1] - Y) <= r)
const TWO = docOf(LAKE, fall('fa', 23, 32), fall('fb', 25, 32))

test("the default's one falls, its sheet as the island's life laid it out before (the op-log: scene-oplog)", () => {
  const b = LayoutBuild.build(LayoutDefault.make())
  const [f] = b.island.falls
  assert.deepEqual(b.island.falls, [{ id: 'falls', x: f.x, y: f.y }], 'no shape tile: never moved')
  const g = IslandLife.geometry(b.island, projection(b.frame))
  assert.equal(g.falls.length, 1)
  const want = { Y: f.y + 1, xa: f.x + 0.12, xb: f.x + 0.88, top: WATER_Z,
    bot: -b.island.depth.get(f.x + ',' + f.y) - SkyLogic.WATERFALL_LEN, hx: 0 }
  for (const k of Object.keys(want)) assert.equal(g.falls[0][k], want[k], k)
})

test('two falls on a lake at the sea: two channels in the bake, two sheets poured; in winter a column of ice ' +
  'each', () => {
  const b = build(TWO), I = b.island
  assert.deepEqual(I.falls, [{ id: 'fa', x: 23, y: 32 }, { id: 'fb', x: 25, y: 32 }])
  assert.deepEqual(codes(open(TWO, b)), [], 'nothing open: the lake spills through its falls')
  // the bake's water: a channel out to the edge at each fall's lip, none between them
  const F = lakeField(I)
  for (const x of [23, 25]) assert.equal(F.at(x + 0.5, 32.9), 0.75, `the channel at ${x}`)
  assert.notEqual(F.at(24.5, 32.9), 0.75, 'none between')
  // each falls changes the bake (its channel and the soil-only lip under it)
  const bake = doc => {
    const B = build(doc)
    LOG.length = 0
    SkyIsland.renderIsland(B.island, B.frame, 1, env(1, SkyLogic.FX.clear))
    return JSON.stringify(LOG.map(e => [e.op, e.a.map(v => (typeof v === 'number' ? v : typeof v))]))
  }
  const both = bake(TWO)
  assert.notEqual(both, bake(docOf(LAKE, fall('fa', 23, 32))), 'fb is in the bake')
  assert.notEqual(both, bake(docOf(LAKE, fall('fb', 25, 32))), 'fa is in the bake')
  // the life: a sheet for each, foam at each lip; in winter a column of ice at each
  const P = projection(b.frame), g = IslandLife.geometry(I, P)
  assert.deepEqual(g.falls.map(f => [f.xa, f.Y]), [[23.12, 33], [25.12, 33]])
  const ctx = document.createElement('canvas').getContext('2d')
  for (const season of ['summer', 'winter']) {
    LOG.length = 0
    IslandLife.drawLife(ctx, I, P, 2, env(1, SkyLogic.FX.clear, season))
    for (const f of I.falls) {
      const top = P(f.x + 0.5, f.y + 1, WATER_Z)
      assert.ok(near(LOG, top, 6), `${season}: ${f.id} drawn at its lip`)
    }
  }
})

test('600 frames of two falls (sheets, spray, rainbow; ice in winter) allocate nothing', async () => {
  const b = build(TWO), I = b.island, P = projection(b.frame), ctx = quiet()
  let t = 1
  const frame = e => {
    t += 0.05
    IslandLife.drawLife(ctx, I, P, t, e)
  }
  const OWN_FILES = /\/web\/island-(life|life-water|lake-life|season-life)\.js$/
  const NUMERIC = new Set(['sx', 'sy'])
  // What a frame makes is made in every window of frames; a one-time event of the engine is not. FW5 fix round 1: a
  // window now and then caught one burst of ~33 samples (24 B to 4 KB, the same set every time, under drawFall >
  // quadY > noop) as the engine re-tiered the falls' code, at 05a7468 too (2 of 12 runs alone) as at f18799a (5 of
  // 12): a site counts only when it is sampled at the rate in both of two windows in a row, so a real allocation (n
  // samples a window) still fails here and a one-off burst does not.
  async function sampled(e, n) {
    for (let i = 0; i < 3000; i++) frame(e)
    const a = await sampleOnce(e, n), b = new Map(await sampleOnce(e, n))
    return a.filter(([site]) => b.has(site))
  }
  async function sampleOnce(e, n) {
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
    const under = new Map(), numeric = new Set()
    const mark = (nd, inside) => {
      const f = nd.callFrame, here = inside || OWN_FILES.test(f.url)
      if (here)
        under.set(nd.id, (inside ? inside + ' > ' : '') + (f.functionName || '(anon)') + ':' + (f.lineNumber + 1))
      if (here && NUMERIC.has(f.functionName) && OWN_FILES.test(f.url)) numeric.add(nd.id)
      for (const c of nd.children) mark(c, here && under.get(nd.id))
    }
    mark(profile.head, '')
    // (as tests/scenery-lists.test.mjs: by site, what a frame makes is sampled on every frame; the screen helpers sx
    // and sy only box a number)
    const by = new Map()
    for (const x of profile.samples)
      if (under.has(x.nodeId) && !numeric.has(x.nodeId) && x.size > 16)
        by.set(under.get(x.nodeId), (by.get(under.get(x.nodeId)) || 0) + 1)
    return [...by].filter(([, k]) => k >= n / 10)
  }
  assert.deepEqual(await sampled(env(1, SkyLogic.FX.rain), 300), [], 'nothing allocated by a rainy summer frame')
  assert.deepEqual(await sampled(env(1, SkyLogic.FX.clear, 'winter'), 300), [], 'nothing allocated by a winter frame')
})

test('lake.spill goes with one falls on a sea cell of its lake and comes back when the falls is deleted', () => {
  const alone = docOf(LAKE)
  assert.deepEqual(codes(open(alone)), ['lake.spill:lake'])
  const one = docOf(LAKE, fall('fa', 24, 32))
  assert.deepEqual(codes(open(one)), [])
  assert.deepEqual(codes(open(LayoutOps.removeItems(one, ['fa']))), ['lake.spill:lake'])
})

// the builder (as tests/scenery-edit.test.mjs drives it)
const rebuild = (doc, prev) => {
  const built = LayoutBuild.build(doc, { own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, { before: prev ? LayoutReach.of(prev.built) : null }) }
}
const stateOf = doc => EditState.init({ base: doc, baseRev: 0, rebuild })
const reduce = (s, ...actions) => actions.reduce((q, a) => EditState.reduce(q, a), s)
const tile = (x, y) => ({ x, y, z: 0 })
const drag = (s, id, [x, y], [dx, dy]) => {
  s = reduce(s, { type: 'down', tile: tile(x, y), id })
  const n = Math.max(Math.abs(dx), Math.abs(dy))
  for (let i = 1; i <= n; i++)
    s = reduce(s, { type: 'move', tile: tile(x + Math.round((dx * i) / n), y + Math.round((dy * i) / n)), id })
  return s
}
const pending = s => s.issues.filter(q => q.cls === 'pending' || q.cls === 'reject')
const item = (doc, id) => doc.items.find(it => it.id === id)

test('a falls whose lake is moved inland: not drawn, pending (falls.shore); deleted, nothing is open', () => {
  let s = stateOf(docOf(LAKE, fall('fa', 24, 32)))
  assert.deepEqual(pending(s), [])
  // dragged so, the drag is red and the drop does nothing (GĐ5 FW5 B5); the op still moves it (an older draft)
  const red = drag(s, 'lake', [15, 28], [0, -8])
  assert.equal(red.drag.ok, false)
  assert.equal(red.drag.why.code, 'falls.carried')
  assert.equal(reduce(red, { type: 'up' }).past.length, 0, 'no command')
  s = stateOf(LayoutOps.moveItems(s.draft, ['lake'], 0, -8))
  assert.deepEqual([item(s.draft, 'fa').x, item(s.draft, 'fa').y], [24, 24], 'the falls went with its lake')
  assert.deepEqual(pending(s).map(q => [q.code, q.cls, q.id]), [['falls.shore', 'pending', 'fa']])
  assert.deepEqual(s.built.island.falls, [], 'not drawn')
  assert.ok(EditText.issue(pending(s)[0]).length > 10, 'the status line says why')
  s = reduce(s, { type: 'select', ids: ['fa'] }, { type: 'delete' })
  assert.equal(s.past.length, 1)
  assert.equal(item(s.draft, 'fa'), undefined)
  assert.deepEqual(pending(s), [], 'nothing open: Done is on')
})

test('the builder: a falls put down on a sea cell of a lake (green), red elsewhere with why; moved along the shore ' +
  'and deleted, one command each', () => {
  let s = stateOf(docOf(LAKE))
  s = reduce(s, { type: 'pick', d: 'scenery.falls' })
  // on the grass, on the lake's water away from the sea: red, falls.shore
  for (const [x, y] of [[8, 10], [18, 26]]) {
    s = reduce(s, { type: 'move', tile: tile(x, y) })
    assert.equal(s.placing.ok, false, `${x},${y}`)
    assert.equal(s.placing.why.code, 'falls.shore')
    assert.ok(EditText.issue(s.placing.why).length > 10)
  }
  s = reduce(s, { type: 'move', tile: tile(23, 32) })
  assert.equal(s.placing.ok, true, s.placing.why && s.placing.why.code)
  s = reduce(s, { type: 'down', tile: tile(23, 32) })
  assert.equal(s.past.length, 1)
  // (GĐ4b Task 8: the large island holds two falls: 1 of 2, still placing; Esc puts Select back)
  assert.equal(s.tool, 'place', '1 of 2: still placing')
  s = reduce(s, { type: 'esc' })
  assert.equal(s.tool, 'select')
  const id = s.draft.items.find(it => it.d === 'scenery.falls').id
  assert.deepEqual(pending(s), [], 'the lake spills through it')
  assert.deepEqual(s.built.island.falls.map(f => [f.x, f.y]), [[23, 32]])
  // moved a cell along the shore: one command, still pouring; its shape tile kept
  s = reduce(drag(s, id, [23, 32], [1, 0]), { type: 'up' })
  assert.equal(s.past.length, 2)
  assert.deepEqual(s.built.island.falls, [{ id, x: 24, y: 32, s: [23, 32] }])
  assert.deepEqual(pending(s), [])
  // dragged alone off the sea onto the lake's water: red (falls.shore), the drop does nothing
  s = drag(s, id, [24, 32], [-4, -4])
  assert.equal(s.drag.ok, false)
  assert.equal(s.drag.why.code, 'falls.shore')
  s = reduce(s, { type: 'up' })
  assert.equal(s.past.length, 2, 'no command')
  s = reduce(s, { type: 'select', ids: [id] }, { type: 'delete' })
  assert.equal(s.past.length, 3)
  assert.deepEqual(codes(pending(s)), ['lake.spill:lake'])
})

test('its painter draws the falls at its own cell, as the island\'s life pours it there', () => {
  const b = build(docOf(LAKE, fall('fa', 24, 32)))
  S.adopt(b.legacy)
  const PG = S.PG, f = b.island.falls[0]
  const g = IslandLife.geometry(b.island, PG)
  const st = { df: 1, season: 'summer', fx: SkyLogic.FX.clear, reduced: false, snow: 0 }
  const rects = (draw, dx = 0, dy = 0) => {
    LOG.length = 0
    draw()
    let ox = 0, oy = 0
    const out = []
    for (const e of LOG) {
      if (e.op === 'translate') (ox += e.a[0]), (oy += e.a[1])
      if (e.op === 'fillRect') out.push([e.op, e.a[0] + ox + dx, e.a[1] + oy + dy, e.a[2], e.a[3]])
      if (e.op === 'moveTo' || e.op === 'lineTo') out.push([e.op, e.a[0] + ox + dx, e.a[1] + oy + dy])
    }
    // (to a millionth of a px: the painter adds its origin once, the island's frame per point)
    return out.map(([op, ...a]) => [op, ...a.map(v => Math.round(v * 1e6) / 1e6)])
  }
  const ctx = document.createElement('canvas').getContext('2d')
  const { drawFall } = loadWeb('island-life-water')
  const { lifePalette } = loadWeb('island-life')
  const life = rects(() => drawFall(ctx, g, g.falls[0], lifePalette(1), 3, IslandLife.fallFlow(st.fx), 3))
  const [ox, oy] = PG(f.x, f.y, 0)
  const painted = rects(() => ItemPaint.get('scenery.falls')({ ctx, ox, oy }, { id: 'scenery.falls', x: f.x, y: f.y },
    3, st))
  assert.ok(life.length > 20, life.length + ' points')
  assert.deepEqual(painted, life)
})
