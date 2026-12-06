// The glass partition at r = 0 paints as before the 4-dir rotation (docs/specs/2026-12-05-asset-4dir-rotation-design.md
// §1: r = 0 is identity; §4.5: its two wings are drawn apart, each at its own BuildOrder node, wing 0 then wing 1 at
// r = 0). The canvas calls of the two wings, one after the other, are the whole painter's, and the whole painter's are
// the pre-rotation painter's (1ecf4ce web/decor-furniture.js F.partition, copied below).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.document ??= {
  documentElement: {},
  addEventListener() {},
  createElement: () => ({ style: {}, getContext: () => recCtx([]) }),
}
function recCtx(log) {
  const ctx = { globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '' }
  for (const k of ['save', 'restore', 'translate', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'ellipse',
    'rect', 'clip', 'fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'drawImage'])
    ctx[k] = (...a) => log.push(`${k}(${a.join(',')}) ${ctx.fillStyle} ${ctx.strokeStyle} ${ctx.globalAlpha}`)
  ctx.createLinearGradient = ctx.createRadialGradient = () => ({ addColorStop() {} })
  ctx.measureText = () => ({ width: 6 })
  return ctx
}
const { makeKit, F } = loadWeb('decor-kit')
loadWeb('decor-furniture')

// 1ecf4ce's F.partition, verbatim but for its name
const partition1ecf = (K, t, o) => {
  const { box, faceL, faceR, alpha } = K,
    col = (o && o.color) || '#3e8ed0',
    base = '#3d4970'
  const seg = (x, y, w, h, alongX) => {
    box(x, y, w, h, 0, 4, base)
    alpha(0.32, () =>
      box(x + (alongX ? 0 : 0.02), y + (alongX ? 0.02 : 0), alongX ? w : 0.06, alongX ? 0.06 : h, 4, 19,
        '#bfe3ff', '#9fd3ff', '#7fbbea'))
    alpha(0.4, () =>
      alongX ? faceL(x, x + w, y + h - 0.02, 9, 12.5, '#ffffff') : faceR(x + w - 0.02, y, y + h, 9, 12.5, '#ffffff'))
    box(x, y, w, h, 19, 20.5, col)
  }
  seg(0, 0, 2.4, 0.1, true)
  box(-0.04, -0.02, 0.14, 0.14, 0, 21, '#8b93a7')
  box(1.16, -0.02, 0.12, 0.14, 0, 21, '#8b93a7')
  seg(2.3, 0.1, 0.1, 1.8, false)
  box(2.28, -0.02, 0.14, 0.14, 0, 21, '#8b93a7')
  box(2.28, 1.86, 0.14, 0.14, 0, 21, '#8b93a7')
}
// the canvas calls of painting `fn` once per instance in `insts`, on one kit (origin at 200, 100)
const calls = (fn, insts, r) => {
  const log = [],
    K = makeKit(recCtx(log), 200, 100)
  for (const o of insts) fn(K, 0, o, r)
  return log
}
const COL = '#e5484d'

test('an r = 0 partition, whole, makes the pre-rotation painter\'s canvas calls', () => {
  const now = calls(F.partition, [{ color: COL }], 0)
  assert.ok(now.length > 100)
  assert.deepEqual(now, calls(partition1ecf, [{ color: COL }]))
})

test('an r = 0 partition\'s two wings, wing 0 then wing 1 (BuildOrder\'s order), make the whole one\'s calls', () => {
  const wings = calls(F.partition, [{ color: COL, wing: 0 }, { color: COL, wing: 1 }], 0)
  assert.deepEqual(wings, calls(partition1ecf, [{ color: COL }]))
})

// At every angle the wing BuildOrder draws last owns the corner post (wing 1 at r = 0, 3; wing 0 at r = 1, 2, where
// BuildOrder draws wing 1 first): the post is drawn once, over both wings' glass, and the whole painter (the
// catalogue's) makes the calls of the two wings in BuildOrder's order. A post drawn twice thickens its anti-aliased
// outline, as it did at r = 0 (spec §1, §4.5).
const { LayoutBuild } = loadWeb('layout-build')
const { doc } = await import('./fixtures/shell-shapes.mjs')
const FLOORS = Array.from({ length: 14 }, (_, i) => ({ y: i, x: 0, n: 20, st: 'wood-light', lv: 0 }))
const wingOrder = r => {
  const items = [{ id: 'p', d: 'partition', x: 12, y: 10, r }],
    pos = LayoutBuild.build(doc({ floors: FLOORS, walls: [], items }), { own: true }).draw.pos
  return pos.get('p#0') < pos.get('p#1') ? [0, 1] : [1, 0]
}
// the corner post's middle (2.35, 0.05 of the 3 x 2 box) turned as rotKit turns a point, and the posts (21 high) of a
// painting that stand on it
const CORNER = [[2.35, 0.05], [1.95, 2.35], [0.65, 1.95], [0.05, 0.65]]
const cornerPosts = (insts, r) => {
  const K = makeKit(recCtx([]), 200, 100),
    box = K.box,
    [cx, cy] = CORNER[r]
  let n = 0
  K.box = (x, y, w, h, z0, z1, ...c) => {
    if (z0 === 0 && z1 === 21 && x < cx && cx < x + w && y < cy && cy < y + h) n++
    return box(x, y, w, h, z0, z1, ...c)
  }
  for (const o of insts) F.partition(K, 0, o, r)
  return n
}

test('at every angle the two wings, in BuildOrder\'s order, draw the corner post once and make the whole one\'s calls',
  () => {
    assert.deepEqual([0, 1, 2, 3].map(wingOrder), [[0, 1], [1, 0], [1, 0], [0, 1]])
    for (const r of [0, 1, 2, 3]) {
      const wings = wingOrder(r).map(k => ({ color: COL, wing: k }))
      assert.equal(cornerPosts(wings, r), 1, `r ${r}: the wings draw the corner post once`)
      assert.equal(cornerPosts([{ color: COL }], r), 1, `r ${r}: the whole painter draws it once`)
      assert.deepEqual(calls(F.partition, wings, r), calls(F.partition, [{ color: COL }], r), `r ${r}`)
    }
  })
