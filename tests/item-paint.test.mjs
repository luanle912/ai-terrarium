// Every placeable catalogue definition has a painter (web/item-paint.js), registered beside the code that draws it
// (docs/plans/2026-11-20-island-builder-gd0-plan.md, Task 5; audit docs/specs/2026-11-20-island-builder-painters.md).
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
for (const f of ['office', 'pantry', 'outdoor', 'blocks', 'scenery', 'event']) loadWeb('catalog-' + f)
loadWeb('item-paint-scene')
const { ItemPaint } = loadWeb('item-paint')

// Placeable definitions with no painter to wrap yet, each with why (the audit's "not registered" list).
const UNREGISTERED = {
  pot: 'painted inline in ClaudeOffice#draw (web/office-draw.js POTS.forEach): no function to wrap',
  shelf: 'painted inline in ClaudeOffice#draw (web/office-draw.js SHELF item): no function to wrap',
  clock: 'painted inline in ClaudeOffice#draw (web/office-draw.js CLOCK block): no function to wrap',
  stairs: 'painted inline in ClaudeOffice#draw (web/office-draw.js plinth block, step()): no function to wrap',
  'fishing-chair': 'the fishing spot is a bare bank cell today: there is no chair to draw yet',
}
// Definitions with flip 'kit' whose painter draws one way round only today, each with why.
const FLIP_TODO = {
  'wall.window': 'F.window mounts the pane on the back wall only (decor-wall.js)',
  'door.exit': 'F.door mounts the door on the left wall only (decor-wall.js)',
}

const PLACEABLE = Catalog.all().filter(Catalog.placeable)
const ALL = placements({ events: true })
// An instance of the painter contract (web/item-paint.js) for each placement of the definition, or one at 0,0.
const instancesOf = d => {
  const ps = ALL.filter(p => p.id === d.id)
  const list = ps.length ? ps : [{ id: d.id, at: [0, 0], flip: false, nudge: [0, 0] }]
  return list.map(({ id, at, flip, nudge, n }) =>
    ({ id, x: at[0], y: at[1], flip, nudge, ...(n == null ? {} : { n }) }))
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
  assert.equal(ids.length, 48)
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
        if (flips.length > 1 && !FLIP_TODO[d.id]) assert.notEqual(sigs[0], sigs[1], d.id + ' flipped draws otherwise')
        if (FLIP_TODO[d.id]) assert.equal(sigs[0], sigs[1], d.id + ' still draws one way round: update FLIP_TODO')
      }
  }
})

test('a painter moved to another origin draws the same picture, moved', () => {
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
