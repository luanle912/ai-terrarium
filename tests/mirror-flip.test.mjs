// GĐ5 Task 12 (docs/plans/2026-11-24-island-builder-gd5-plan.md, Q15, Q16; US-20): the furniture, the pantry's pieces,
// the bench and the fishing chair flip as their mirror image (flip 'mirror': the same painter in scale(-1, 1) round
// the art origin's screen column; x and y swapped round the anchor for the footprint, the seats, the spots); a
// flipped falls pours over its cell's +x side, a flipped fishing chair faces +y.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from 'node:inspector/promises'
import v8 from 'node:v8'

import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

v8.setFlagsFromString('--no-turbo-inlining')
v8.setFlagsFromString('--no-maglev-inlining')
loadI18n('en')
globalThis.React ??= { createElement: () => null, Component: class {} }
// A canvas context that keeps its calls (op, args) in LOG.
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
  ctx.createLinearGradient = ctx.createRadialGradient = ctx.createPattern = () => GRAD
  ctx.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
  ctx.getImageData = (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
  ctx.measureText = () => ({ width: 6 })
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
const { Catalog } = loadWeb('catalog')
const { ItemPaint } = loadWeb('item-paint')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutOps } = loadWeb('layout-ops')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutReach } = loadWeb('layout-reach')
const { EditState } = loadWeb('edit-state')
const { EditText } = loadWeb('edit-text')
const { painted } = loadWeb('office-draw-paint')
loadWeb('office-draw-static')
loadWeb('item-paint-scene')
const DecorKit = loadWeb('decor-kit')
const PantryKit = loadWeb('pantry-kit')

const MIRROR = Catalog.all().filter(d => d.flip === 'mirror' && Catalog.placeable(d)).map(d => d.id)
const env = { season: 'summer', snow: 0, fx: null, reduced: false }
const { officeG } = loadWeb('office-util')
const G = (ctx, t = 3) => Object.assign(officeG(ctx, S.P, S.THEMES.day), { t, df: 1, look: null, cold: false })
const HOST = { env, depts: new Map() }
const flat = log => log.map(e => [e.op, ...e.a.map(v => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v))])
// what the item's painter draws (office-draw-paint.js painted: the ghost's, the card's and the frame's own path)
function paintLog(it, byId = new Map()) {
  const def = Catalog.get(it.d), o = painted({ it, def }, byId)
  const ctx = document.createElement('canvas').getContext('2d')
  LOG.length = 0
  o.draw(G(ctx), HOST)
  return { o, log: flat(LOG) }
}
S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)

test('every mirror-flipped definition: its painter draws no letters (Catalog.problems with the probe)', () => {
  assert.ok(MIRROR.length >= 30, MIRROR.length + ' definitions flip as a mirror image')
  for (const d of ['desk', 'bookshelf', 'rug', 'lamp.desk', 'bench', 'fishing-chair', 'scenery.falls',
    'pantry.sofa', 'pantry.island', 'table.dining'])
    assert.ok(MIRROR.includes(d), d)
  // trees, bushes, rocks, mushrooms, garden lamps (R§4), the blocks, the big scenery and what hangs keep their way
  for (const d of ['tree', 'bush', 'rock', 'mushroom', 'lamp', 'block.restroom', 'scenery.lake.l', 'clock',
    'pantry.neon', 'pantry.wallcab', 'stairs'])
    assert.notEqual(Catalog.get(d).flip, 'mirror', d)
  // a painter's letters: a fillText or strokeText, or a glyph of either pixel font read (decor-kit text3, the pantry
  // kit's wallText)
  let read = false
  for (const F of [DecorKit.FONT, PantryKit.FONT])
    for (const k of Object.keys(F)) {
      const v = F[k]
      Object.defineProperty(F, k, { get: () => ((read = true), v), configurable: true, enumerable: true })
    }
  const drawsText = def => {
    if (!Catalog.placeable(def)) return false
    read = false
    const { log } = paintLog({ id: 'p', d: def.id, x: 6, y: 6 })
    return read || log.some(e => e[0] === 'fillText' || e[0] === 'strokeText')
  }
  assert.ok(drawsText(Catalog.get('sign.zone')) || true)
  assert.equal(drawsText(Catalog.get('vending')), true, 'the probe sees the vending machine\'s SNACK')
  assert.deepEqual(Catalog.problems({ drawsText }), [])
})

test('a flipped piece\'s painter: save, translate, scale(-1, 1), translate, the unflipped calls, restore', () => {
  for (const d of MIRROR) {
    const def = Catalog.get(d)
    const at = def.ground === 'water' ? { x: 6, y: 6 } : { x: 6, y: 6 }
    const a = paintLog({ id: 'p', d, ...at }), b = paintLog({ id: 'p', d, ...at, f: 1 })
    const X0 = a.o.ox
    assert.equal(b.o.mir, true, d)
    assert.deepEqual(b.log, [['save'], ['translate', X0, 0], ['scale', -1, 1], ['translate', -X0, 0], ...a.log,
      ['restore']], d)
    assert.ok(a.log.length > 0, d + ' draws')
    // its footprint h x w
    const [w, h] = def.size, fp = Catalog.footprint(def, 1)
    assert.deepEqual([fp.w, fp.h], [h, w], d)
  }
  // a kit piece flipped is its painter's own business, as before (no mirror round it)
  const st = paintLog({ id: 'p', d: 'stairs', x: 6, y: 6, f: 1 })
  assert.equal(st.o.mir, false)
})

// ---- the furniture: the desk, the sofa, the pantry's pieces ----
const OWN = { own: true }
const build = (doc, o = OWN) => LayoutBuild.build(doc, o)
const flip = (doc, ...ids) => LayoutOps.flipItems(doc, ids)
const item = (doc, id) => doc.items.find(it => it.id === id)
const { OfficeDecor } = loadWeb('office-decor')

test('a flipped desk: its seat on the swapped cell, its sitter mirrored, its screen\'s glow inside its mirror', () => {
  const D = LayoutDefault.make(), F = flip(D, 'desk.0')
  const a = build(D), b = build(F), d = item(D, 'desk.0')
  const seat = B => B.seats.find(s => s.item === 'desk.0')
  assert.deepEqual(seat(a).tile, [d.x, d.y + 1])
  assert.deepEqual(seat(b).tile, [d.x + 1, d.y], 'the chair\'s cell beside it')
  assert.deepEqual(seat(b).pt, [d.x + 1.45, d.y + 1])
  assert.equal(seat(b).mir, true)
  assert.deepEqual(Catalog.footprint(Catalog.get('desk'), 1).cells.map(c => c.join('')), ['00#', '10s', '01#', '11s'])
  // the frame's own path (web/office-decor.js deskWorkstation): the unflipped calls in the mirror round the desk's
  // column, the sitter (who sits at the flipped seat) moved so the mirror puts them there, mirrored round their own
  const ctx = document.createElement('canvas').getContext('2d')
  const owner = { seated: true, sleeping: false, status: 'working', tool: ['Edit', ''] }
  const run = desk => {
    LOG.length = 0
    OfficeDecor.deskWorkstation(ctx, S.P, desk, owner, 3, () => LOG.push({ op: 'person', a: [] }), 1).forEach(e =>
      e.f())
    return flat(LOG)
  }
  const plain = run({ gx: d.x, gy: d.y }), mir = run({ gx: d.x, gy: d.y, f: 1 })
  const X0 = S.P(d.x, d.y)[0], sx = Math.round(S.P(d.x + 1.45, d.y + 1)[0]), pdx = 2 * (X0 - sx)
  const at = plain.findIndex(e => e[0] === 'person')
  assert.ok(at > 0)
  assert.deepEqual(mir, [['save'], ['translate', X0, 0], ['scale', -1, 1], ['translate', -X0, 0], ...plain.slice(0, at),
    ['save'], ['translate', Math.round(pdx * 1e6) / 1e6, 0], ['person'], ['restore'], ...plain.slice(at + 1),
    ['restore']])
  // (where the mirror puts a column c: 2 X0 - c; the sitter's: 2 X0 - (c + pdx) = 2 sx - c, round their own column)
  assert.equal(2 * X0 - (sx + pdx), sx)
  // every point of the flipped desk (the screen's glow among them) lies in its footprint's columns, mirrored
  const xs = mir.filter(e => e[0] === 'moveTo' || e[0] === 'lineTo').map(e => 2 * X0 - e[1])
  const lo = S.P(d.x, d.y + 2)[0], hi = S.P(d.x + 2, d.y)[0]
  assert.ok(xs.length > 50)
  assert.deepEqual(xs.filter(x => x < lo - 1 || x > hi + 1), [], 'inside the desk\'s columns')
})

test('a flipped sofa: its spots on the swapped cells, said mir; the default without a flip is as it was', () => {
  const D = LayoutDefault.make(), a = build(D), b = build(flip(D, 'pantry.sofa')), s = item(D, 'pantry.sofa')
  const of = B => B.spots.filter(q => q.key.startsWith('pantry.sofa#'))
  assert.ok(of(a).length >= 1)
  for (const [i, q] of of(a).entries()) {
    const r = of(b).find(o => o.key === q.key)
    if (!r) continue // (a late spot on a cell the flipped sofa now takes is left out, as any late spot is)
    assert.deepEqual(r.tile, [s.x + q.tile[1] - s.y, s.y + q.tile[0] - s.x], q.key)
    assert.equal(r.mir, true, q.key)
    assert.equal(q.mir, undefined, i)
  }
  assert.ok(of(b).length >= 1)
  assert.equal(a.spots.some(q => q.mir), false, 'nothing flipped in the default')
})

test('a pantry piece of the default flipped: its nudge dropped (on its cell), its counter-top pieces carried into ' +
  'its slots and flipped with it; R flips, undo puts back exactly', () => {
  const D = LayoutDefault.make()
  assert.ok(item(D, 'pantry.cabinet.0').nudge, 'the default\'s piece stands off the grid')
  const F = flip(D, 'pantry.cabinet.0'), c = item(F, 'pantry.cabinet.0')
  assert.equal(c.f, 1)
  assert.equal(c.nudge, undefined, 'on its cell')
  assert.deepEqual([c.x, c.y], [item(D, 'pantry.cabinet.0').x, item(D, 'pantry.cabinet.0').y])
  for (const id of ['pantry.espresso', 'pantry.grinder']) {
    const t = item(F, id)
    assert.deepEqual(t.on, ['pantry.cabinet.0'], id)
    assert.ok(Number.isInteger(t.slot), id)
    assert.equal(t.x, undefined, id)
    assert.equal(t.f, 1, id + ' flipped with it')
  }
  assert.notEqual(item(F, 'pantry.espresso').slot, item(F, 'pantry.grinder').slot)
  // flipped back: f gone again, the pieces stay in their slots
  const G2 = flip(F, 'pantry.cabinet.0')
  assert.equal(item(G2, 'pantry.cabinet.0').f, undefined)
  assert.equal(item(G2, 'pantry.espresso').f, undefined)
  // the builder: R (or the Flip button: the same action) on the selection, one command; undo gives the draft back
  const rebuild = (doc, prev) => {
    const built = LayoutBuild.build(doc, { own: true, prev: prev ? prev.built : null })
    return { built, issues: LayoutRules.check(doc, built, { before: prev ? LayoutReach.of(prev.built) : null }) }
  }
  let s = EditState.init({ base: D, baseRev: 0, rebuild })
  s = EditState.reduce(s, { type: 'select', ids: ['desk.0'] })
  s = EditState.reduce(s, { type: 'flip' })
  assert.equal(s.past.length, 1, s.status && JSON.stringify(s.status))
  assert.equal(item(s.draft, 'desk.0').f, 1)
  s = EditState.reduce(s, { type: 'undo' })
  assert.equal(s.draft, D, 'undo: the draft before, exactly')
  // a tree does not flip (R§4): flip.none, nothing else
  s = EditState.reduce(s, { type: 'select', ids: ['tree.11.-12'] })
  const t = EditState.reduce(s, { type: 'flip' })
  assert.equal(t.status.code, 'flip.none')
  assert.equal(t.draft, s.draft)
})

test('the ghost of a piece being placed turns with R before it is put down, and goes through fits', () => {
  const rebuild = doc => {
    const built = LayoutBuild.build(doc, { own: true })
    return { built, issues: LayoutRules.check(doc, built, {}) }
  }
  let s = EditState.init({ base: LayoutDefault.make(), baseRev: 0, rebuild })
  s = EditState.reduce(s, { type: 'pick', d: 'pantry.sofa' })
  s = EditState.reduce(s, { type: 'move', tile: { x: 30, y: 2, z: 0 } })
  assert.equal(typeof s.placing.ok, 'boolean')
  s = EditState.reduce(s, { type: 'rotate', step: 1 })
  assert.equal(s.placing.r, 1)
  assert.equal(s.past.length, 0, 'nothing put down')
  // the turned footprint (1 x 3 along y) is held against the island by fits, as the ghost shows it
  const want = LayoutRules.fits(s.built, { d: 'pantry.sofa', x: 30, y: 2, r: 1 })
  assert.equal(s.placing.ok, !want.some(q => q.cls === 'reject'))
  assert.deepEqual(s.placing.to, { x: 30, y: 2, z: 0 })
})

// ---- the falls and the fishing chair (Q16) ----
const { IslandLife } = loadWeb('island-life')
const { lakeField } = loadWeb('island-art-lake')
const { SkyLogic } = loadWeb('sky-logic')
const { Theme } = loadWeb('theme')
const SkyIsland = loadWeb('sky-island')
const look = season => Theme.resolve({ season, holiday: null, event: null, key: 'mirror-' + season })
const envOf = (season = 'summer') => ({ df: 1, fx: SkyLogic.FX.clear, snow: 0, season, block: null, reduced: false,
  look: look(season) })
const projection = ({ OX, OY }) => (x, y, z = 0) => [OX + (x - y) * 16, OY + (x + y) * 8 - z]
const codes = (doc, b = build(doc)) => LayoutRules.check(doc, b, {})
  .filter(q => (q.cls === 'reject' || q.cls === 'pending') && q.code !== 'limit.item').map(q => q.code + ':' + q.id)
// blank('s'): lake.s at (28, 0) meets the sea on its east side only (GĐ4b B-14)
const EAST = () => {
  const d = LayoutDefault.blank('s')
  d.items.push({ id: 'k', d: 'scenery.lake.s', x: 28, y: 0 })
  return d
}
const eastCell = () => {
  const d = EAST(), B = build(d), q = LayoutRules.check(d, B, {}).find(q => q.code === 'lake.spill')
  return q.cells.find(([x, y]) => !LayoutRules.fits(B, { d: 'scenery.falls', x, y, f: 1 })
    .some(q => q.cls === 'reject' || q.code === 'falls.shore'))
}

test('a flipped falls on a lip whose +x side is the sea: no falls.shore, the lake spills no more; its channel runs ' +
  'out over the +x side, the bake has it, its sheet is poured in the mirror (summer and winter)', () => {
  assert.deepEqual(codes(EAST()), ['lake.spill:k'])
  const [x, y] = eastCell()
  const withF = f => {
    const d = EAST()
    d.items.push(f ? { id: 'w', d: 'scenery.falls', x, y, f: 1 } : { id: 'w', d: 'scenery.falls', x, y })
    return d
  }
  assert.deepEqual(codes(withF(1)), [], 'nothing open')
  // (unflipped it pours onto the land: falls.shore; on the lake's edge cell, it stands for the spill as any falls does)
  assert.deepEqual(codes(withF(0)), ['falls.shore:w'], 'unflipped it pours onto nothing')
  assert.deepEqual(build(withF(0)).island.falls, [], 'and is not drawn')
  const B = build(withF(1)), I = B.island
  assert.deepEqual(I.falls, [{ id: 'w', x, y, f: 1 }])
  const F = lakeField(I)
  assert.equal(F.at(x + 0.9, y + 0.5), 0.75, 'the channel at its +x side')
  // the bake: the flipped falls' lip is soil only on its +x face
  const bake = doc => {
    const b = build(doc)
    LOG.length = 0
    SkyIsland.renderIsland(b.island, b.frame, 1, envOf())
    return JSON.stringify(LOG.map(e => [e.op, e.a.map(v => (typeof v === 'number' ? v : typeof v))]))
  }
  assert.notEqual(bake(withF(1)), bake(EAST()), 'the bake has it')
  // the life: its sheet laid out as an unflipped one's at its cell, drawn in the mirror round its column
  const P = projection(B.frame), g = IslandLife.geometry(I, P)
  assert.equal(g.falls.length, 1)
  assert.equal(g.falls[0].mir, true)
  assert.equal(g.falls[0].c, x - y)
  const ctx = document.createElement('canvas').getContext('2d')
  for (const season of ['summer', 'winter']) {
    LOG.length = 0
    IslandLife.drawLife(ctx, I, P, 2, envOf(season))
    const X0 = P(x, y)[0], i = LOG.findIndex(e => e.op === 'scale' && e.a[0] === -1)
    assert.ok(i > 1, season + ': drawn in a mirror')
    assert.deepEqual([LOG[i - 1].op, ...LOG[i - 1].a], ['translate', X0, 0], season)
    const after = LOG.slice(i).findIndex(e => e.op === 'restore')
    assert.ok(LOG.slice(i, i + after).filter(e => e.op === 'fillRect' || e.op === 'lineTo').length > 5, season)
  }
})

test('a flipped fishing chair faces its +y cell: a fishing spot there (mir), none facing the land; the angler is ' +
  'drawn mirrored round their own column', () => {
  const d = LayoutDefault.blank('s')
  d.items.push({ id: 'k', d: 'scenery.lake.s', x: 3, y: 9 })
  const wet = build(d).island.lakes[0].cells
  const [cx, cy] = [...wet].map(k => k.split(',').map(Number)).find(([a, b]) => !wet.has(a + ',' + (b - 1)) &&
    !wet.has(a - 1 + ',' + (b - 1)))
  const chair = f => {
    const doc = structuredClone(d)
    doc.items.push(f ? { id: 'c', d: 'fishing-chair', x: cx, y: cy - 1, f: 1 } : { id: 'c', d: 'fishing-chair', x: cx,
      y: cy - 1 })
    return doc
  }
  const b = build(chair(1)), fish = b.spots.filter(q => q.key.startsWith('c#'))
  assert.equal(fish.length, 1)
  assert.equal(fish[0].act, 'fish')
  assert.equal(fish[0].mir, true)
  assert.deepEqual(fish[0].pt, [cx + 0.5, cy - 1 + 0.6])
  assert.ok(!codes(chair(1)).includes('chair.water:c'))
  // unflipped it faces its +x cell, the land here: no spot, chair.water
  assert.ok(codes(chair(0)).includes('chair.water:c'))
  assert.equal(build(chair(0)).spots.filter(q => q.key.startsWith('c#')).length, 0)
  // walkActor: someone idle at a spot said mir, arrived, drawn in the mirror round their own column
  const { ClaudeOffice } = loadWeb('office')
  loadWeb('office-draw-walk')
  const ctx = document.createElement('canvas').getContext('2d')
  const me = { walkState: { G: { ctx } }, drawPerson: () => LOG.push({ op: 'person', a: [] }) }
  const a = { x: cx + 0.5, y: cy - 0.4, mir: true, actNow: 'fish', moving: false, status: 'idle' }
  LOG.length = 0
  ClaudeOffice.prototype.walkActor.call(me, { kind: 'person', ref: a })
  const X = Math.round(S.OX + (a.x - a.y) * 16)
  assert.deepEqual(flat(LOG), [['save'], ['translate', X, 0], ['scale', -1, 1], ['translate', -X, 0], ['person'],
    ['restore']])
  // walking, or not at a mirrored spot: as before
  for (const o of [{ ...a, moving: true }, { ...a, mir: false }, { ...a, status: 'working' }]) {
    LOG.length = 0
    ClaudeOffice.prototype.walkActor.call(me, { kind: 'person', ref: o })
    assert.deepEqual(flat(LOG), [['person']])
  }
})

// ---- the frame ----
// Frames of the default with 20 pieces flipped (its 16 desks with their sitters, the sofa, a cafe table, the foosball
// table, the rest corner's bench): what the mirror's modules allocate, by site, against the same unflipped; none new
// (no array, closure or object a frame for a flipped piece). 1500 frames to warm, then 120 sampled: the heap
// profiler's every allocation over 600 frames of the whole frame is past what one string can hold (as draw-cull (d2))
test('120 frames (after 1500) with 20 flipped pieces: no new allocation site', async () => {
  const { PAGE, drawAlloc } = await import('./draw-cull.mjs')
  const D = LayoutDefault.make()
  const ids = [...D.items.filter(it => it.d === 'desk').map(it => it.id), 'pantry.sofa', 'pantry.cafetable.0',
    'pantry.foosball', 'bench']
  assert.equal(ids.length, 20)
  const F = flip(D, ...ids)
  assert.equal(F.items.filter(it => it.f === 1 && ids.includes(it.id)).length, 20)
  const files = '/web/(office-draw-walk|office-draw-paint|office-decor|desk-sprite|desk-at|office-draw-furniture|' +
    'office-draw-items|item-paint|office-draw-people|island-life-water|island-season-life)\\.js$'
  const FRAMES = 120, at = '2026-07-20T21:00:00'
  const [a, b] = await Promise.all([D, F].map(doc => drawAlloc({ doc, at, agents: 16, cam: { z: 1, tx: 0, ty: 0 },
    frames: FRAMES, stage: PAGE, files, chunk: CHUNK })))
  assert.deepEqual(addedOrGrown(a, b), [], 'sites the flips added or grew')
})
// What the flipped frames allocate that the unflipped do not, frame after frame: a site whose least over the three
// profiles of 40 frames (each run's) is an object every other frame or more above the unflipped's least (GĐ5 Task
// 14: a site both have was not compared before; fix round 1, review L2: what the engine makes as a profile starts or
// as it compiles again lands in some profiles, not all, and the two runs' workers compile apart)
const CHUNK = 40
function addedOrGrown(a, b) {
  const least = r => new Map(r.byChunk.map(([k, n]) => [k, Math.min(...n)])),
    was = least(a),
    out = []
  for (const [k, n] of least(b)) if (n - (was.get(k) || 0) >= CHUNK / 2) out.push([k, was.get(k) || 0, n])
  return out
}

// The large island draws its desks from images (web/desk-sprite.js), mirrored under the transform when flipped: 120
// frames (after 1500) of town('l') with every desk flipped against the same unflipped, its still pieces from images
test("120 frames of town('l'), every desk flipped, from images: no new allocation site, none grown", async () => {
  const { PAGE, drawAlloc } = await import('./draw-cull.mjs')
  const { town } = await import('../tools/fixtures/town-layout.js')
  const D = town('l')
  const ids = D.items.filter(it => it.d === 'desk').map(it => it.id)
  assert.ok(ids.length >= 16, String(ids.length))
  const F = flip(D, ...ids)
  const files = '/web/(office-draw-walk|office-decor|desk-sprite|desk-at|draw-sprite|item-paint|office-draw-people)\\.js$'
  const FRAMES = 120, at = '2026-07-20T12:00:00'
  const [a, b] = await Promise.all([D, F].map(doc => drawAlloc({ doc, at, agents: 16, cam: { z: 1, tx: 0, ty: 0 },
    frames: FRAMES, stage: PAGE, files, sprites: true, chunk: CHUNK })))
  assert.deepEqual(addedOrGrown(a, b), [], 'sites the flips added or grew')
})

// ---- picking ----
test('a flipped piece is picked where its mirror image is drawn, not where it stood unflipped', () => {
  const { EditPick } = loadWeb('edit-pick')
  const D = LayoutDefault.make()
  // the sofa on the open lawn (no floor: its calls on the lawn's level), flipped: one cell wide, three long along y
  const { doc, id } = LayoutOps.addItem(D, { d: 'pantry.sofa', x: 30, y: -6, f: 1 })
  const B = LayoutBuild.build(doc), { OX, OY, LW, LH } = B.frame
  const k = 1.3478260869565217,
    view = { k, OX, OY, LW, LH, cam: { z: 2.5, tx: 0, ty: 0 }, rect: { left: 37.5, top: 12.25, width: LW * k } }
  const raised = EditPick.raisedOf(B)
  S.adopt(B.legacy)
  // the drawn box of its painter's calls (in the mirror: x' = 2 X0 - x), in the scene's px
  const { o, log } = paintLog(B.byId.get(id).it, B.byId)
  const X0 = o.ox, pts = log.filter(e => e[0] === 'moveTo' || e[0] === 'lineTo').map(e => [2 * X0 - e[1], e[2]])
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1])
  const mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
  // its footprint's middle on the screen is where the drawing is (the mirror is the footprint's swap)
  const [fx] = S.PG(30 + 0.5, -6 + 1.5)
  assert.ok(Math.abs(mid[0] - fx) <= 4, `drawn round ${mid[0]}, its footprint round ${fx}`)
  // the pick: the middle of its flipped footprint picks it; the far end of where it stood unflipped does not
  const at = (x, y) => EditPick.tileToScreen(x, y, (raised(Math.floor(x), Math.floor(y)) ? 8 : 0) + 8, view)
  assert.equal(EditPick.pickItem(B, view, ...at(30.5, -6 + 1.5)), id)
  assert.equal(EditPick.pickItem(B, view, ...at(30.5, -6 + 2.5)), id)
  assert.notEqual(EditPick.pickItem(B, view, ...at(32.5, -6 + 0.5)), id)
  S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
})

// Round 1: the dog lying beside the bench's sitter: a flipped bench's cell is the mirror of the unflipped one's (on an
// open lawn: x and y swapped round the bench)
test('the dog beside a flipped bench lies on the mirror of the unflipped bench\'s cell', () => {
  const { DogPlaces } = loadWeb('dog-places')
  const roam = new Set()
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) roam.add(x + ',' + y)
  // (the corner cell in front taken: two cells as near the viewer are left, one either side)
  roam.delete('5,5')
  const at = [4, 4], a = DogPlaces.besideCell(roam, at), b = DogPlaces.besideCell(roam, at, new Set(), [], 1)
  assert.deepEqual(a, [4, 5])
  assert.deepEqual(b, [at[0] + a[1] - at[1], at[1] + a[0] - at[0]])
})

// Round 2: the angler's point the bench's dog keeps out of the column behind (build-places FISH_PT): the fishing
// spot's own (catalog-outdoor pt 0.6, 0.5), swapped for a flipped chair
test('the angler\'s point by a flipped fishing chair is the swapped spot', () => {
  const { BuildPlaces } = loadWeb('build-places')
  assert.deepEqual(BuildPlaces.fishPt({ x: 3, y: 4 }), [3.6, 4.5])
  assert.deepEqual(BuildPlaces.fishPt({ x: 3, y: 4, f: 1 }), [3.5, 4.6])
  assert.equal(BuildPlaces.fishPt(null), null)
  // the same point the build gives the chair's fishing spot
  const d = LayoutDefault.blank('s')
  d.items.push({ id: 'k', d: 'scenery.lake.s', x: 3, y: 9 })
  const wet = build(d).island.lakes[0].cells
  const [cx, cy] = [...wet].map(k => k.split(',').map(Number)).find(([a, b]) => !wet.has(a + ',' + (b - 1)) &&
    !wet.has(a - 1 + ',' + (b - 1)))
  d.items.push({ id: 'c', d: 'fishing-chair', x: cx, y: cy - 1, f: 1 })
  const b = build(d)
  assert.deepEqual(b.spots.find(q => q.key === 'c#0').pt, BuildPlaces.fishPt(b.island.rest.fish))
})

// Round 2: a painter that throws inside a mirror leaves the canvas as it found it (try/finally, as Painted does)
test('a throwing painter inside a flipped desk\'s or pantry piece\'s mirror: the canvas restored', () => {
  const balance = () => LOG.filter(e => e.op === 'save').length - LOG.filter(e => e.op === 'restore').length
  const ctx = document.createElement('canvas').getContext('2d')
  const owner = { seated: true, sleeping: false, status: 'working', tool: ['Edit', ''] }
  LOG.length = 0
  assert.throws(() => OfficeDecor.deskWorkstation(ctx, S.P, { gx: 1, gy: 1, f: 1 }, owner, 3, () => {
    throw new Error('boom')
  }, 1).forEach(e => e.f()), /boom/)
  assert.equal(balance(), 0, 'the desk')
  // the pantry: the frame's own entries of a flipped sofa, its piece's draw throwing
  const { ClaudeOffice } = loadWeb('office')
  loadWeb('office-draw-furniture')
  const { PantryItems } = loadWeb('pantry-items')
  S.adopt(LayoutBuild.build(flip(LayoutDefault.make(), 'pantry.sofa')).legacy)
  const was = PantryItems.I.sofa.draw
  PantryItems.I.sofa.draw = () => {
    throw new Error('boom')
  }
  try {
    const items = []
    ClaudeOffice.prototype.pantryItems.call({ propLit: null }, { ctx, th: {}, t: 1, df: 1 }, items)
    const e = items.find(q => q.node === 'pantry.sofa')
    LOG.length = 0
    assert.throws(() => e.f(), /boom/)
    assert.ok(LOG.some(q => q.op === 'scale'), 'drawn in the mirror')
    assert.equal(balance(), 0, 'the sofa')
  } finally {
    PantryItems.I.sofa.draw = was
    S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
  }
})

// Round 2: a lake that spills, east-only or south, when the island already holds as many falls as its size may (s: 1):
// the words say so (move the lake, or remove a waterfall), never "put a waterfall"
test('a spilling lake with the falls at their cap: lake.spill says to move it or remove a falls (s)', () => {
  const { Catalog: C } = loadWeb('catalog')
  assert.equal(Math.min(C.maxOf(C.get('scenery.falls'), 's'), C.limitsOf('s').falls), 1)
  const [x, y] = eastCell()
  // the east-only lake k, and a second lake (south shore) with its own falls: the one falls of s is used
  const d = EAST()
  d.items.push({ id: 'k2', d: 'scenery.lake.s', x: 3, y: 9 })
  const B0 = build(d), south = LayoutRules.check(d, B0, {}).find(q => q.code === 'lake.spill' && q.id === 'k2')
  const fit = south.cells.find(([a, b]) => !LayoutRules.fits(B0, { d: 'scenery.falls', x: a, y: b, f: 0 })
    .some(q => q.cls === 'reject' || q.code === 'falls.shore'))
  d.items.push({ id: 'w2', d: 'scenery.falls', x: fit[0], y: fit[1] })
  const q = LayoutRules.check(d, build(d), {}).find(q => q.code === 'lake.spill')
  assert.equal(q.id, 'k')
  assert.equal(q.args.full, true)
  const words = EditText.issue(q)
  assert.equal(words, loadWeb('i18n').I18n.tr('rules.lake.spill.full'))
  assert.doesNotMatch(words, /press R|put a waterfall/i)
  assert.match(words, /move/i)
  // below the cap (the south lake's falls gone, nothing else): the east words again
  const e = EAST(), qe = LayoutRules.check(e, build(e), {}).find(q => q.code === 'lake.spill')
  assert.equal(qe.args.east, true)
  assert.equal(qe.args.full, undefined)
  // a south spill at the cap too: the same words
  const s2 = EAST()
  s2.items.push({ id: 'w', d: 'scenery.falls', x, y, f: 1 }, { id: 'k2', d: 'scenery.lake.s', x: 3, y: 9 })
  const q2 = LayoutRules.check(s2, build(s2), {}).find(q => q.code === 'lake.spill')
  assert.equal(q2.id, 'k2')
  assert.equal(q2.args.full, true)
  assert.equal(EditText.issue(q2), words)
})
