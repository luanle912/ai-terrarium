// The move test (docs/specs/2026-11-20-island-builder-design.md §5.3; docs/history.md#gd1
// Task 7 step 5): the default layout built with every item of one kind moved (+2, +1) cells, each keeping the shape of
// the cell it left (s, spec §3.3), must draw those items, through the live page's own drawing loops (the pots and the
// shelf with the Christmas look's overlays on them, the smoking corner with its string of lights),
// exactly as the default draws them shifted (+16, +24) px. A kind that passes may be moved by the editor (its definition movable); one that fails is listed in FAILS with why (mostly a
// painter that reads its tile: the phase-0 painter audit, docs/specs/2026-11-20-island-builder-painters.md) and left
// for phase 2. The lists are checked both ways, so a kind that starts passing, or stops, fails here.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { DEFS, FAILS, MOVABLE } from './move-kinds.mjs'

loadI18n('vi')
globalThis.React ??= { createElement: () => null, Component: class {} }

// A canvas context that writes down what it is told in device pixels: the transform is followed (translate, scale,
// setTransform, save, restore), every point argument mapped through it and rounded to 1e-6.
function recorder() {
  const ops = []
  let m = [1, 0, 0, 1, 0, 0]
  const stack = []
  const pt = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]].map(v => Math.round(v * 1e6) / 1e6)
  const PTS = {
    moveTo: [0], lineTo: [0], rect: [0], fillRect: [0], strokeRect: [0], clearRect: [0], arc: [0], ellipse: [0],
    arcTo: [0, 2], quadraticCurveTo: [0, 2], bezierCurveTo: [0, 2, 4], fillText: [1], strokeText: [1],
    createLinearGradient: [0, 2], createRadialGradient: [0, 3],
  }
  const state = { canvas: { width: 64, height: 64 }, globalAlpha: 1 }
  const own = {
    save: () => stack.push(m.slice()),
    restore: () => (m = stack.pop() || [1, 0, 0, 1, 0, 0]),
    translate: (x, y) => (m = [m[0], m[1], m[2], m[3], ...pt(x, y)]),
    scale: (sx, sy) => (m = [m[0] * sx, m[1] * sx, m[2] * sy, m[3] * sy, m[4], m[5]]),
    setTransform: (a, b, c, d, e, f) => (m = [a, b, c, d, e, f]),
    resetTransform: () => (m = [1, 0, 0, 1, 0, 0]),
    measureText: s => ({ width: String(s).length * 5 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData: (img, x, y) => {
      let hsh = 0
      for (const v of img.data) hsh = (Math.imul(hsh, 31) + v) | 0
      ops.push('putImageData(' + hsh + ',' + pt(x, y) + ')')
    },
    ops,
    origin: (x, y) => (m = [1, 0, 0, 1, x, y]),
  }
  const grad = name => ({ addColorStop: (o, c) => ops.push(name + '.stop ' + o + ' ' + c) })
  return new Proxy(state, {
    get(t, k) {
      if (k in own) return own[k]
      if (k in t) return t[k]
      return (...a) => {
        const args = a.map(v => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : typeof v === 'object' ? 'obj' : v))
        if (k === 'drawImage') {
          const at = a.length === 9 ? 5 : 1
          args.splice(at, 2, ...pt(a[at], a[at + 1]))
        } else for (const i of PTS[k] || []) args.splice(i, 2, ...pt(a[i], a[i + 1]))
        ops.push(k + '(' + args.join(',') + ')')
        if (k.startsWith('create') && k.endsWith('Gradient')) return grad(k)
        if (k === 'createPattern') return {}
      }
    },
    set(t, k, v) {
      t[k] = v
      ops.push(k + '=' + (typeof v === 'object' ? 'obj' : v))
      return true
    },
  })
}
let sprites = []
globalThis.document ??= {
  documentElement: {},
  addEventListener() {},
  createElement: () => {
    const ctx = recorder(), cv = { width: 0, height: 0, getContext: () => ctx, ctx }
    sprites.push(cv)
    return cv
  },
}

const S = loadWeb('office-scene')
const { ClaudeOffice } = loadWeb('office')
for (const f of ['office-draw', 'office-draw-furniture', 'office-draw-doghouse']) loadWeb(f)
const { sceneItems } = loadWeb('office-draw-items')
const { staticDraw, drawFixture, OWN } = loadWeb('office-draw-static')
const { SceneLayout } = loadWeb('scene-layout')
const { BuildOrder } = loadWeb('build-order')
const { dressShelf, dressPots } = loadWeb('office-draw-festive')
const Xmas = loadWeb('office-draw-xmas')
loadWeb('office-draw-smoking')
loadWeb('office-draw-bears')
const { SeasonIsland } = loadWeb('season-island')
const { Theme } = loadWeb('theme')
const { Paint } = loadWeb('paint')
const { officeG } = loadWeb('office-util')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { renderProps, bakeTools, drawLow } = loadWeb('sky-island')
const { AssetsStage } = loadWeb('assets-stage')
const { painter } = loadWeb('island-art')
const { drawWater, drawLakeDecor } = loadWeb('island-art-lake')
const { drawMountain, drawPool } = loadWeb('island-art-mountain')

// The default, and one item of each of the kit's kinds no loop of today's page drew (DEFS.kit: drawn by their painters,
// web/office-draw-paint.js) on free lawn away from the office, with room to move.
const D = (() => {
  const d = LayoutDefault.make(),
    free = new Set(LayoutBuild.build(d).legacy.LAWN_WALK),
    cells = [...free].map(k => k.split(',').map(Number)).filter(([x, y]) => x >= 29 || y >= 16 || x < -1 || y < -1)
  cells.sort((p, q) => p[1] - q[1] || p[0] - q[0])
  // (the pieces' own cells apart and each one's (w+2)×(h+1) box on free lawn: the whole kind moves +2, +1 together,
  // so a piece may take a neighbour's old cells, never another piece's new ones)
  const used = new Set()
  const ok = (x, y, w, h) => {
    for (let i = 0; i < w + 2; i++) for (let j = 0; j < h + 1; j++) if (!free.has(x + i + ',' + (y + j))) return false
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if (used.has(x + i + ',' + (y + j))) return false
    return true
  }
  const cat = loadWeb('catalog').Catalog
  const byArea = [...DEFS.kit].sort((a, b) => {
    const [aw, ah] = cat.get(a).size, [bw, bh] = cat.get(b).size
    return bw * bh - aw * ah
  })
  for (const id of byArea) {
    const [w, h] = cat.get(id).size,
      at = cells.find(([x, y]) => ok(x, y, w, h))
    assert.ok(at, 'room for ' + id)
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) used.add(at[0] + i + ',' + (at[1] + j))
    d.items.push({ id: 'kit.' + id, d: id, x: at[0], y: at[1] })
  }
  // the fishing chair shown (GĐ4b Task 6: hidden in the default until its first edit, which drops hide), so the move
  // test sees it drawn
  delete d.items.find(it => it.d === 'fishing-chair').hide
  return d
})()
const T = 1.5
const th = S.THEMES.day
// The island's pieces read the season (blossoms, bare twigs, firs, snow on top): each drawn under all of these, the
// four seasons (winter by day and by night) and a Christmas night.
const ENVS = [
  { light: 'day' },
  { light: 'day', season: 'spring' },
  { light: 'day', season: 'autumn' },
  { light: 'night', snow: true, event: 'christmas' },
  { light: 'day', season: 'winter', snow: true },
  { light: 'night', season: 'winter', snow: true },
].map(o => ({ ...AssetsStage.envOf(o), block: { W: 27, H: 14 } }))
// The default built with every item whose definition is `def` (a test of the id) moved by (dx, dy), adopted. A moved
// item keeps its shape where it was, as the editor's first move writes it: s, the shape cell, the cell it left (spec
// §3.3).
function adoptMoved(isKind, dx = 2, dy = 1) {
  const d = structuredClone(D)
  for (const it of d.items)
    if (isKind(it.d) && (dx || dy)) Object.assign(it, { x: it.x + dx, y: it.y + dy, s: it.s || [it.x, it.y] })
  const b = LayoutBuild.build(d)
  S.adopt(b.legacy)
  return b
}
const office = () => Object.assign(Object.create(ClaudeOffice.prototype), { agents: [], dogs: [], propLit: null })

// What the page's loop for that kind draws, in device px: the default's drawn on a canvas whose origin is moved
// (+16, +24), the moved one's on a plain canvas.
// byGraph: the kind's place in the drawing is the draw graph's (web/build-order.js), not its depth (the pantry's
// PantryItems.depths only breaks ties among the nodes the graph leaves free): the pairs of its pieces the graph
// orders (BuildOrder.precedes, each drawn so) are the same moved, instead of their depths moving by three.
// still: depths pushed whatever the place (the smoking corner's pavers at -1, build-order-blocks.js FIXED: drawn flat
// before anything stands on them); they stay.
// by: the move, (+2, +1) unless given (the pots: (+1, 0), so each stays on the office floor it stands on: one
// moved onto the lawn stands on the lawn's level since the GĐ4a fix wave, US-22, tests/pot-lawn.test.mjs)
function officeDraw(isKind, run, byGraph, still = [], [dx, dy] = [2, 1]) {
  const go = (moved, shift) => {
    const b = adoptMoved(isKind, moved ? dx : 0, moved ? dy : 0)
    const ctx = recorder()
    ctx.origin(...shift)
    const items = []
    run(ctx, items)
    items.forEach(it => it.f())
    // (the pieces hung on the wall are left out: moved a cell off it they hang on no wall, which the editor never
    // does; their pixels are still compared above)
    const own = b.draw.nodes.filter(n => n.ref && n.ref.it && isKind(n.ref.def.id) && n.ref.def.layer !== 'mount'),
      order = []
    for (const x of own)
      for (const y of own)
        if (x !== y && !x.host && !y.host && BuildOrder.precedes(x, y)) order.push(x.id + ' < ' + y.id)
    order.sort()
    return { ops: ctx.ops, z: byGraph ? order : items.map(it => Math.round(it.z * 1e9) / 1e9) }
  }
  // the depth it is sorted by moves with it: x + y, three more (dx + dy)
  const want = go(false, [(dx - dy) * 16, (dx + dy) * 8])
  return {
    want: {
      ...want,
      z: byGraph ? want.z : want.z.map(z => (still.includes(z) ? z : Math.round((z + dx + dy) * 1e9) / 1e9)),
    },
    got: go(true, [0, 0]),
  }
}
// The Christmas look: its bauble on every pot plant and its garland on the shelf (web/office-draw-festive.js).
const XMAS = Theme.resolve({ season: 'winter', holiday: null, event: { key: 'christmas', since: 14 }, key: 'mv-x' })
const G = ctx => Object.assign(officeG(ctx, S.P, th), { ctx, th, t: T, df: 1, look: XMAS })
// The page's own draw of the pots and the shelf: their nodes' own pieces (web/office-draw-static.js staticDraw over
// the scene's draw graph), each painted by drawFixture, then the look's overlays on them.
function fixtures(ctx, items, group, dress) {
  const g = G(ctx), of = S.currentScene(), none = { items: of.items, desks: [], pots: [], shelves: [], houses: [] }
  for (const list of staticDraw(SceneLayout.drawOf(of), SceneLayout.gridOf(of), [], [], () => false, none).own)
    for (const e of list || []) if (e.g === group) items.push({ z: e.z, f: () => drawFixture(g, th, e) })
  const n = items.length
  dress(g, items)
  assert.ok(items.length > n, 'the look dresses them')
}
// The Christmas look's strings of lights on what a kind is (the pergola's: the smoking corner's), as xmasItems pushes
// them.
function strings(G, items, label) {
  for (const s of Xmas.STRINGS)
    if (s.label === label)
      for (const f of Paint.overlaysOf(label, G.look)) items.push({ z: s.z, f: () => f(office(), G, s.inst, s) })
}
// The items drawn by their painters (web/office-draw-paint.js): the draw graph's nodes' own OWN.PAINT pieces, and what
// lies flat, as the walk draws them.
// The fishing chair, drawn by its painter as the walk draws it (its node's OWN.PAINT piece).
function chair(ctx, items) {
  const g = G(ctx), host = office(), of = S.currentScene(),
    none = { items: of.items, desks: [], pots: [], shelves: [], houses: [] },
    sd = staticDraw(SceneLayout.drawOf(of), SceneLayout.gridOf(of), [], [], () => false, none)
  const n = items.length
  for (const list of sd.own)
    for (const e of list || [])
      if (e.g === OWN.PAINT && e.o.inst.id === 'fishing-chair') items.push({ z: e.z, f: () => e.o.draw(g, host) })
  assert.equal(items.length - n, 1, 'the chair is drawn')
}
function painted(ctx, items) {
  const g = G(ctx), host = office(), of = S.currentScene(),
    none = { items: of.items, desks: [], pots: [], shelves: [], houses: [] },
    sd = staticDraw(SceneLayout.drawOf(of), SceneLayout.gridOf(of), [], [], () => false, none)
  const n = items.length
  for (const list of sd.own)
    for (const e of list || [])
      if (e.g === OWN.PAINT && KIND.kit(e.o.inst.id)) items.push({ z: e.z, f: () => e.o.draw(g, host) })
  for (const e of sd.flat) items.push({ z: e.z, f: () => e.o.draw(g, host) })
  assert.equal(items.length - n, DEFS.kit.length, 'every piece of the kit is drawn')
}
const LOOPS = {
  desk: (ctx, items) => office().deskItems(G(ctx), items),
  pot: (ctx, items) => fixtures(ctx, items, OWN.POT, dressPots),
  shelf: (ctx, items) => fixtures(ctx, items, OWN.SHELF, dressShelf),
  pantry: (ctx, items) => office().pantryItems(G(ctx), items),
  kennel: (ctx, items) => office().doghouseItems(G(ctx), items, 0, 10, 0),
  kit: painted,
  // by day without snow, then on a snowy winter's night with the pergola's string of lights
  smoking: (ctx, items) => {
    office().smokingItems(G(ctx), items, 0)
    const g = Object.assign(G(ctx), { df: 0 })
    office().smokingItems(g, items, 1)
    const n = items.length
    strings(g, items, 'pergola')
    assert.ok(items.length > n, 'the look strings the pergola')
  },
  // the igloo while the look has it (its extras' 'igloo'), by day and by night
  igloo: (ctx, items) => {
    for (const dfB of [10, 0]) {
      const o = Object.assign(office(), { bearWorld: { igloo: true }, bears: [{ away: true }] })
      o.bearItems(G(ctx), items, dfB)
    }
  },
}
// Each kind as a test of an item's d: its definitions (move-kinds.mjs DEFS), every pantry piece for the pantry.
const KIND = {
  ...Object.fromEntries(Object.entries(DEFS).map(([k, ids]) => [k, id => ids.includes(id)])),
  pantry: id => id.startsWith('pantry.'),
}
// The island's sprites (renderProps, the trees, bushes, lamps and the bench) of one kind: each moved (+16, +24) px, its
// picture the same.
function propsDraw(kind) {
  const go = moved => {
    const b = adoptMoved(KIND[kind], moved ? 2 : 0, moved ? 1 : 0)
    const own = pick(b.island, kind)
    return ENVS.flatMap(env => renderProps(b.island, b.frame, 1, env))
      .filter(p => !!p.tree === (kind === 'tree') && own.some(c => c.x === p.x && c.y === p.y))
      .map(p => ({ at: [p.dx + (moved ? 0 : 16), p.dy + (moved ? 0 : 24)], z: p.z + (moved ? 0 : 3), ops: p.img.ctx.ops }))
  }
  return { want: go(false), got: go(true) }
}
const pick = (I, kind) =>
  kind === 'lamp' ? I.lamps : kind === 'bench' ? [I.rest.bench]
    : kind === 'pavilion' ? I.pavilions.map(p => p.pillar) : I.decor.filter(d => d.kind === kind)
// The lawn's low decor (renderIsland's loop, drawLow): each rock or mushroom on the island's bake projection.
function lowDraw(kind) {
  const go = (moved, shift) => {
    const b = adoptMoved(KIND[kind], moved ? 2 : 0, moved ? 1 : 0)
    const ctx = recorder()
    ctx.origin(...shift)
    for (const env of ENVS) {
      const { P, C } = bakeTools(b.frame, env)
      for (const d of b.island.decor) if (d.kind === kind) drawLow(ctx, P, C, d)
    }
    return { ops: ctx.ops }
  }
  return { want: go(false, [16, 24]), got: go(true, [0, 0]) }
}
// The big scenery (GĐ4b Task 4): a lake or a mountain alone in the middle of the large island (at its tip (+2, +1)
// would leave the land), drawn into the island's bake by its own functions (renderIsland's: the water, the stepping
// stones and lotus; the mountain and the pool at its foot) under every look; the layers the water and the pool are
// painted on (their putImageData, by a hash of their pixels) compared too. Moved, with its shape tile kept (s: the
// lake's life is worked out there, spec §3.3), the same calls (+16, +24) px along.
// (every definition of the kind, one after the other: the small ones since GĐ4b Task 7)
const MIDDLE = { 'scenery.lake.l': [-2, -6], 'scenery.mountain.l': [-4, -8], 'scenery.lake.s': [1, -3],
  'scenery.mountain.s': [0, -4] }
function sceneryDraw(kind) {
  const go = (moved, shift) => {
    const ctx = recorder()
    ctx.origin(...shift)
    sprites = []
    for (const d of DEFS[kind]) {
      const [x, y] = MIDDLE[d]
      const doc = LayoutDefault.blank('l')
      doc.items.push(moved ? { id: 'sc', d, x: x + 2, y: y + 1, s: [x, y] } : { id: 'sc', d, x, y })
      const b = LayoutBuild.build(doc, { own: true })
      assert.deepEqual(b.issues, [], d + ' built')
      for (const env of ENVS) {
        const { P, C, look } = bakeTools(b.frame, env), pt = painter(ctx, P), I = b.island
        if (kind === 'lake') {
          drawWater(pt, P, C, I, b.frame, look.frozen)
          drawLakeDecor(pt, P, C, I, look.frozen)
        } else
          for (const m of I.mountains) {
            drawMountain(pt, P, C, m, env.snow)
            drawPool(pt, P, C, m, look.frozen)
          }
      }
    }
    // (the layers' own pixels: where they are stamped is in ops)
    return { ops: ctx.ops, layers: sprites.map(cv => cv.ctx.ops.filter(o => o.startsWith('putImageData')).join(';')) }
  }
  return { want: go(false, [16, 24]), got: go(true, [0, 0]) }
}
// The falls (GĐ4b Task 5): a lake on the large island's south-west edge (row 32 is its +y shore), its falls on one of
// its sea-edge cells, drawn by the island's life as drawLife pours each (its sheet; at full rainbow; frozen, its
// column of ice) under every look. Moved one cell along the shore (+1, 0), keeping its shape tile (s: its lip's
// depth sets the sheet's length, island-life-water.js fallSheet), the same calls (+16, +8) px along. (The sheet's
// gradient runs straight down: its x, 0 wherever the fall is, is left out of the comparison.)
const FALLS_LAKE = [12, 20], FALLS_AT = [23, 32]
const { IslandLife, lifePalette } = loadWeb('island-life')
const { drawFall, drawRainbow } = loadWeb('island-life-water')
const { iceColumn, seasonPalette } = loadWeb('island-season-life')
function fallsDraw() {
  const go = (moved, shift) => {
    const doc = LayoutDefault.blank('l'), [fx, fy] = FALLS_AT
    doc.items.push({ id: 'lake', d: 'scenery.lake.l', x: FALLS_LAKE[0], y: FALLS_LAKE[1] })
    doc.items.push(moved ? { id: 'f', d: 'scenery.falls', x: fx + 1, y: fy, s: [fx, fy] }
      : { id: 'f', d: 'scenery.falls', x: fx, y: fy })
    const b = LayoutBuild.build(doc, { own: true })
    assert.deepEqual(b.issues, [], 'falls built')
    assert.equal(b.island.falls.length, 1, 'the falls pours')
    const ctx = recorder()
    ctx.origin(...shift)
    for (const env of ENVS) {
      const { P, look } = bakeTools(b.frame, env), g = IslandLife.geometry(b.island, P)
      for (const f of g.falls)
        if (look.frozen) iceColumn(ctx, g.ox, g.oy, f, 0.22, true, seasonPalette(env.df).ice)
        else drawFall(ctx, g, f, lifePalette(env.df), T, 1.4, T)
      drawRainbow(ctx, g, 1)
    }
    const noX = /^createLinearGradient\([^,]*,([^,]*),[^,]*,/
    return { ops: ctx.ops.map(o => o.replace(noX, 'createLinearGradient($1,')) }
  }
  return { want: go(false, [16, 8]), got: go(true, [0, 0]) }
}
const DRAW = {
  ...Object.fromEntries(
    Object.keys(LOOPS).map(k => [
      k,
      () => officeDraw(KIND[k], LOOPS[k], k === 'pantry', k === 'smoking' ? [-1] : [], k === 'pot' ? [1, 0] : [2, 1]),
    ]),
  ),
  ...Object.fromEntries(['tree', 'bush', 'lamp', 'bench'].map(k => [k, () => propsDraw(k)])),
  rock: () => lowDraw('rock'),
  mushroom: () => lowDraw('mushroom'),
  lake: () => sceneryDraw('lake'),
  mountain: () => sceneryDraw('mountain'),
  falls: fallsDraw,
  pavilion: () => propsDraw('pavilion'),
  'fishing-chair': () => officeDraw(KIND['fishing-chair'], chair, false),
}


const results = {}
for (const kind of Object.keys(DRAW)) {
  sprites = []
  const { want, got } = DRAW[kind]()
  let why = null
  try {
    assert.deepStrictEqual(got, want)
  } catch (e) {
    const a = JSON.stringify(want), b = JSON.stringify(got)
    let i = 0
    while (i < a.length && a[i] === b[i]) i++
    why = `${a.length} / ${b.length} chars, first difference at ${i}: ${a.slice(Math.max(0, i - 60), i + 60)} | ${b.slice(Math.max(0, i - 60), i + 60)}`
  }
  results[kind] = why
}
S.adopt(LayoutBuild.build(D).legacy)
for (const [k, why] of Object.entries(results)) if (!why !== MOVABLE.includes(k)) console.log(k, why || 'passes')

// B8 (GĐ2 Task 6): the page's own loops draw an item in its colours (c): every index 0 is today's picture, another
// colour changes it (the desks and their chairs, the pots, the sofa).
test('the page draws the desks, the pots and the sofa in their items\' colours, index 0 today\'s', () => {
  const drawn = (c, loop) => {
    const d = structuredClone(D)
    for (const it of d.items) if (['desk', 'pot', 'pantry.sofa'].includes(it.d)) it.c = c(it.d)
    S.adopt(LayoutBuild.build(d).legacy)
    const ctx = recorder(), items = []
    LOOPS[loop](ctx, items)
    items.forEach(it => it.f())
    return ctx.ops.join(';')
  }
  for (const loop of ['desk', 'pot', 'pantry']) {
    const today = drawn(() => undefined, loop)
    assert.equal(drawn(id => (id === 'desk' ? [0, 0] : [0]), loop), today, loop + ': index 0 is today\'s')
    assert.notEqual(drawn(id => (id === 'desk' ? [1, 2] : [2]), loop), today, loop + ': another colour')
  }
  S.adopt(LayoutBuild.build(D).legacy)
})

// The holiday's trees are items (their flag, holiday: true, LayoutDefault.make writes it on today's three): moved, each
// is still the holiday's tree, drawn by the office where it now stands (office-draw.js, SeasonIsland.holidayTrees).
test('a holiday tree moved is still the holiday tree', () => {
  const keys = (dx, dy) => {
    const b = adoptMoved(KIND.tree, dx, dy)
    assert.equal(b.legacy.holiday, b.holiday, 'the scene carries the build\'s')
    return [...SeasonIsland.holidayTrees(b.island, 27, 14, 3, b.holiday)].sort()
  }
  const was = keys(0, 0)
  assert.equal(was.length, 3)
  const moved = was.map(k => k.split(',').map(Number)).map(([x, y]) => x + 2 + ',' + (y + 1)).sort()
  assert.deepEqual(keys(2, 1), moved)
  S.adopt(LayoutBuild.build(D).legacy)
})

test('the move test: the kinds that pass are MOVABLE, the others FAILS with why', () => {
  const pass = Object.keys(results).filter(k => !results[k])
  assert.deepEqual(pass, MOVABLE)
  assert.deepEqual(Object.keys(results).filter(k => results[k]), Object.keys(FAILS))
})
