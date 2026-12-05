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
