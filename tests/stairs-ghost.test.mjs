// GĐ3 Task 15 (fix 8a85440): the stairs' painter (web/office-draw-fixtures.js) draws a flight the scene does not hold,
// as the builder's ghost of a flight being placed on a blank island: no throw, at the flight's own cell, two cells
// long, both ways round (east: its top edge 'x,y,w'; flipped, south: 'x,y,n').
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

loadI18n('vi')
globalThis.React ??= { createElement: () => null, Component: class {} }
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
Stage = loadWeb('assets-stage').AssetsStage
for (const f of ['office', 'pantry', 'outdoor', 'blocks', 'scenery', 'event', 'build']) loadWeb('catalog-' + f)
loadWeb('office-draw-fixtures')
const { ItemPaint } = loadWeb('item-paint')
const { BuildArt } = loadWeb('build-art')
const { STAIRS } = loadWeb('office-scene')

test('a flight the scene does not hold is drawn at its own cell, two long, either way round', () => {
  const paint = ItemPaint.get('stairs'),
    real = BuildArt.stairs,
    drawn = []
  assert.equal(typeof paint, 'function')
  const at = [3, 3]
  assert.ok(!STAIRS.some(s => s.x === at[0] && s.y === at[1]), 'no flight of the scene there')
  BuildArt.stairs = (ctx, P, edge, th, o) => drawn.push({ edge, n: o.n })
  try {
    for (const flip of [0, 1]) {
      const scenes = [],
        K = { ctx: {}, G: { th: { _day: 1 } }, scene: (x, y, z, fn) => (scenes.push([x, y, z]), fn()) }
      assert.doesNotThrow(() => paint(K, { x: at[0], y: at[1], flip }, 0, { df: 1 }))
      assert.deepEqual(scenes, [[3, 3, 0]], 'flip ' + flip)
    }
  } finally {
    BuildArt.stairs = real
  }
  assert.deepEqual(drawn, [{ edge: '3,3,w', n: 2 }, { edge: '3,3,n', n: 2 }])
})
