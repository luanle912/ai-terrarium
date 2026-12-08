// Every placeable catalogue definition has a painter (web/item-paint.js), registered beside the code that draws it
// (docs/history.md#gd0, Task 5; audit docs/specs/2026-11-20-island-builder-painters.md).
// Each painter draws today's instances on a canvas that only counts (AssetsStage.recordingCtx), by day, by night
// and on a winter's night, both ways round when its definition flips; moved to another origin, the same picture moved.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { placements } from './catalog-placements.mjs'

loadI18n('vi')
globalThis.React ??= { createElement: () => null, Component: class {} }
// Sprites and glows are painted on canvases of their own: give them counting contexts too.
let Stage = null
globalThis.document ??= {
  documentElement: {},
  addEventListener() {},
  createElement: () => {
    const cv = { width: 0, height: 0 }, ctx = Stage.recordingCtx(cv)
    cv.getContext = () => ctx
    return cv
  },
}
const { AssetsStage } = loadWeb('assets-stage')
Stage = AssetsStage
const { Catalog } = loadWeb('catalog')
for (const f of ['office', 'pantry', 'outdoor', 'blocks', 'scenery', 'event', 'build']) loadWeb('catalog-' + f)
loadWeb('item-paint-scene')
// Task 6: the build parts and the new furniture register their painters beside their art
loadWeb('build-art')
loadWeb('build-furniture')
// GĐ3 Task 6: the shell's fixed pieces (the ledges, the books, an aisle, a word) beside their art
loadWeb('shell-art')
const { ItemPaint } = loadWeb('item-paint')

// Placeable definitions with no painter to wrap yet, each with why (the audit's "not registered" list).
const UNREGISTERED = {}
// Definitions with flip 'kit' whose painter draws one way round only today, each with why.
const FLIP_TODO = {}

// Definitions whose colour axes the painter ignores today (inst.c is not read), each with why. Empty since GĐ2 Task 6
// (B8): the desk, its chair, the pot and the sofa draw every colour of their axes.
const COLOR_TODO = {}

const PLACEABLE = Catalog.all().filter(Catalog.placeable)
const ALL = placements({ events: true })
// An instance of the painter contract (web/item-paint.js) for each placement of the definition, or one at 0,0.
const instancesOf = d => {
  const ps = ALL.filter(p => p.id === d.id)
  const list = ps.length ? ps : [{ id: d.id, cell: [0, 0], flip: false, nudge: [0, 0] }]
  return list.map(({ id, cell, flip, nudge, n }) =>
    ({ id, x: cell[0], y: cell[1], flip, nudge, ...(n == null ? {} : { n }) }))
}
const T = 1.5
// by day, by night, and a winter's night under snow (the lake frozen, the Christmas look)
const SCENES = {
  day: { light: 'day' },
  night: { light: 'night' },
  winter: { light: 'night', snow: true, event: 'christmas' },
}
function draw(id, inst, scene, ox = 320, oy = 320) {
  const ctx = AssetsStage.recordingCtx(),
    view = { ox, oy, env: AssetsStage.envOf(SCENES[scene]), pick: {} },
    K = AssetsStage.stage(ctx, view, T)
  ItemPaint.get(id)(K, inst, T, view.env)
  return ctx
}

test('every placeable definition has a painter, but the ones listed with why', () => {
  const ids = PLACEABLE.map(d => d.id)
  assert.equal(ids.length, 254, 'placeable count (update when adding defs; the small lake and mountain: ' +
    'GĐ4b Task 7; the single plants, the one-cell bookshelf, the island bar: GĐ5 FW5; the snowman: R6; the reindeer: PO 01/12; ' +
    'the 58 pieces of 06/12; the 50 of Phase 1, 07/12; Outdoor 2A (25), Places W1 (10) and Shinden (33), 07/12)')
  assert.deepEqual(ItemPaint.missing(ids).sort(), Object.keys(UNREGISTERED).sort())
  for (const id of Object.keys(UNREGISTERED)) assert.ok(Catalog.get(id), id + ' is a definition')
})

test('every painter draws each instance by day, night and in winter, both ways round when its definition flips', () => {
  for (const d of PLACEABLE) {
    if (!ItemPaint.get(d.id)) continue
    const flips = d.flip === 'none' ? [false] : [false, true]
    for (const inst of instancesOf(d))
      for (const light of Object.keys(SCENES)) {
        const sigs = flips.map(flip => {
          const ctx = draw(d.id, { ...inst, flip }, light)
          assert.ok(ctx.drawn > 0, `${d.id} at ${inst.x},${inst.y} ${light} flip ${flip} draws something`)
          return ctx.signature()
        })
        // (a 'mirror' piece's painter draws one way round: its mirror is its Painted's, round it, GĐ5 Q15:
        // tests/mirror-flip.test.mjs)
        if (flips.length > 1 && d.flip === 'kit' && !FLIP_TODO[d.id])
          assert.notEqual(sigs[0], sigs[1], d.id + ' flipped draws otherwise')
        if (FLIP_TODO[d.id]) assert.equal(sigs[0], sigs[1], d.id + ' still draws one way round: update FLIP_TODO')
      }
  }
})

test('a painter drawn at a shifted screen origin draws the same picture shifted (the real move test is phase 2)', () => {
  for (const d of PLACEABLE) {
    if (!ItemPaint.get(d.id)) continue
    const inst = instancesOf(d)[0],
      a = draw(d.id, inst, 'night'),
      b = draw(d.id, inst, 'night', 320 + 48, 320 + 24),
      A = a.bounds(),
      B = b.bounds()
    assert.equal(b.drawn, a.drawn, d.id + ' draws as many commands')
    assert.deepEqual([B.x0 - A.x0, B.y0 - A.y0, B.x1 - A.x1, B.y1 - A.y1], [48, 24, 48, 24], d.id + ' moved')
  }
})

test('a colour axis changes the picture, but for the definitions listed in COLOR_TODO', () => {
  for (const d of PLACEABLE) {
    if (!ItemPaint.get(d.id) || !d.colors?.length) continue
    const inst = instancesOf(d)[0]
    d.colors.forEach((axis, a) => {
      const sigs = axis.map((_, i) => {
        const c = d.colors.map(() => 0)
        c[a] = i
        return draw(d.id, { ...inst, c }, 'day').signature()
      })
      const distinct = new Set(sigs).size
      if (COLOR_TODO[d.id]) assert.equal(distinct, 1, `${d.id} axis ${a} now changes the picture: drop it from COLOR_TODO`)
      else assert.ok(distinct >= 2, `${d.id} axis ${a} draws the same for every colour`)
    })
  }
  for (const id of Object.keys(COLOR_TODO)) assert.ok(Catalog.get(id)?.colors?.length, `${id} declares colours`)
})

// The EXIT door's item hangs on the edge of the way out (its leaf's middle at the edge's start: u -0.5, its span the
// half edges either side, GĐ5 R8 fix round 2), not on today's kit cell: the painter draws today's door from a kit
// OFFICE_PLACES.exitLeaf cells back along the wall from its art's point (artU), so the picture is the one F.door draws
// from today's kit, both ways round.
test('the EXIT door drawn from the opening\'s edge is today\'s door, drawn from today\'s kit', () => {
  const { F, kit } = loadWeb('decor-kit')
  const { doorBack } = loadWeb('decor-wall')
  const { OFFICE_PLACES } = loadWeb('office-places')
  const p = ALL.find(q => q.id === 'door.exit')
  const { artU } = loadWeb('mount-side')
  assert.deepEqual([p.cell, p.u], [[0, 7], -0.5], 'on the edge of the DOOR tile, the leaf\'s middle at its start')
  assert.equal(artU('door.exit', p.u), 0)
  const back = OFFICE_PLACES.exitLeaf - artU('door.exit', p.u)
  for (const flip of [false, true]) {
    const a = draw('door.exit', { id: 'door.exit', x: 0, y: 7, u: p.u, flip }, 'day')
    const ctx = AssetsStage.recordingCtx()
    // the kit `back` cells along -y (or -x flipped): on screen +16 px, -8 px a cell (or -16, -8)
    const [dx, dy] = flip ? [-16 * back, -8 * back] : [16 * back, -8 * back]
    ;(flip ? doorBack : F.door)(kit(ctx, 320 + dx, 320 + dy), T)
    assert.equal(a.signature(), ctx.signature(), 'flip ' + flip)
  }
})

// GĐ2 Task 6 (B8): a colour axis's first colour is today's: an item with every index 0 draws exactly what one with no c
// draws, by day, by night and in winter.
test('colour index 0 on every axis draws today\'s picture', () => {
  for (const d of PLACEABLE) {
    if (!ItemPaint.get(d.id) || !d.colors?.length) continue
    const inst = instancesOf(d)[0],
      c = d.colors.map(() => 0)
    for (const light of Object.keys(SCENES))
      assert.equal(draw(d.id, { ...inst, c }, light).signature(), draw(d.id, inst, light).signature(), d.id + ' ' + light)
  }
})
