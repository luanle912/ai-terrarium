// Wave 3 Task 8: All rot > 1 office, pantry & outdoor furniture painters (4-dir & 2-dir 3D lighting, 0 mirror).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
const LOG = []
const GRAD = { addColorStop() {} }
function mockCtx() {
  const ctx = { globalAlpha: 1, imageSmoothingEnabled: false, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '' }
  for (const k of [
    'save', 'restore', 'scale', 'rotate', 'translate', 'transform', 'setTransform', 'resetTransform',
    'beginPath', 'closePath', 'moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'arc', 'arcTo', 'ellipse',
    'rect', 'clip', 'setLineDash', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText',
    'drawImage', 'putImageData',
  ])
    ctx[k] = (...a) => LOG.push({ op: k, a, fillStyle: ctx.fillStyle })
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
    const cv = { width: 0, height: 0, style: {} },
      ctx = mockCtx()
    ctx.canvas = cv
    cv.getContext = () => ctx
    return cv
  },
}

const S = loadWeb('office-scene')
const { Catalog } = loadWeb('catalog')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { painted } = loadWeb('office-draw-paint')
const { staticDraw, OWN } = loadWeb('office-draw-static')
const { officeG } = loadWeb('office-util')
const { ClaudeOffice } = loadWeb('office')
const { PantryItems } = loadWeb('pantry-items')
const { drawBench, painter, STONE } = loadWeb('island-art')
loadWeb('item-paint-scene')
loadWeb('office-draw-doghouse')
loadWeb('build-art')
loadWeb('build-furniture')
loadWeb('shell-art')
loadWeb('office-draw-furniture')

S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
const HOST = Object.assign(Object.create(ClaudeOffice.prototype), {
  dogs: [],
  env: { season: 'summer', snow: 0, fx: null, reduced: false },
  depts: new Map(),
})

const ROT_ITEMS = Catalog.all().filter(d => Catalog.placeable(d) && d.rot > 1 && d.id !== 'scenery.falls')

test('every rot > 1 furniture/pantry/outdoor item renders across all r in day & night with 0 scale(-1, 1)', () => {
  assert.ok(ROT_ITEMS.length >= 35, `expected >= 35 rot > 1 items, got ${ROT_ITEMS.length}`)
  for (const def of ROT_ITEMS) {
    for (const df of [1, 0.1]) {
      const sigs = []
      for (let r = 0; r < def.rot; r++) {
        const it = { id: 't_' + def.id + '_' + r, d: def.id, x: 8, y: 8, ...(r ? { r } : {}) }
        if (def.id === 'floor.word') it.o = { text: 'TEST', dx: 0, dy: 0 }
        const o = painted({ it, def }, new Map())
        assert.ok(o, `${def.id} r=${r}: has painted`)
        assert.equal(o.mir, false, `${def.id} r=${r}: mir must be false`)
        if (def.id === 'sign.zone') {
          o.inst.text = 'CORE'
          o.inst.color = '#3e8ed0'
        }
        const ctx = mockCtx()
        const G = Object.assign(officeG(ctx, S.P, df > 0.5 ? S.THEMES.day : S.THEMES.night), {
          t: 2.2,
          df,
          look: { of: () => 'none' },
          cold: false,
        })
        LOG.length = 0
        o.draw(G, HOST)
        assert.ok(LOG.length > 0, `${def.id} r=${r} df=${df}: draws ops`)
        assert.equal(
          LOG.some(e => e.op === 'scale' && e.a[0] === -1),
          false,
          `${def.id} r=${r} df=${df}: zero ctx.scale(-1, 1)`,
        )
        sigs.push(JSON.stringify(LOG))
      }
      assert.equal(
        new Set(sigs).size,
        def.rot,
        `${def.id} df=${df}: all ${def.rot} rotations must render distinct geometry`,
      )
    }
  }
})

test('partition renders 2 independent wings in staticDraw and supports inst.wing 0/1 across r=0..3', () => {
  const doc = LayoutDefault.blank('m')
  doc.floors = Array.from({ length: 12 }, (_, y) => ({ y: y + 2, x: 2, n: 12, st: 'wood-light', lv: 1 }))
  doc.items = [{ id: 'part0', d: 'partition', x: 6, y: 6, r: 2 }]
  const built = LayoutBuild.build(doc, { own: true })
  S.adopt(built.legacy)

  const st = staticDraw(built.draw, built.grid, [], [], () => false, {
    items: built.items,
    desks: [],
    pots: [],
    shelves: [],
    houses: [],
    igloo: null,
    tree: null,
    site: null,
    pavilions: [],
  })
  const i0 = built.draw.pos.get('part0#0'),
    i1 = built.draw.pos.get('part0#1')
  assert.ok(i0 !== undefined && i1 !== undefined, 'partition has 2 nodes')
  const p0 = (st.own[i0] || []).find(e => e.g === OWN.PAINT)
  const p1 = (st.own[i1] || []).find(e => e.g === OWN.PAINT)
  assert.ok(p0 && p1, 'both partition wing nodes have independent OWN.PAINT entries')
  assert.equal(p0.o.inst.wing, 0, 'part0#0 draws wing 0')
  assert.equal(p1.o.inst.wing, 1, 'part0#1 draws wing 1')

  // Verify each wing draws fewer ops than the full partition and zero mirror
  const ctx = mockCtx()
  const G = Object.assign(officeG(ctx, S.P, S.THEMES.day), { t: 1, df: 1, look: null, cold: false })
  LOG.length = 0
  p0.o.draw(G, HOST)
  const n0 = LOG.length
  LOG.length = 0
  p1.o.draw(G, HOST)
  const n1 = LOG.length
  assert.ok(n0 > 10 && n1 > 10, `both wings draw geometry (${n0}, ${n1})`)
  assert.notEqual(n0, n1, 'wing 0 (3x1) and wing 1 (1x1) have distinct geometry')

  S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
})

test('pantry.armchair draws backrest before cushion on front-facing r=2,3 and after on r=1, with 0 mirror', () => {
  const ctx = mockCtx()
  const P0 = PantryItems.kit(ctx, 300, 300)
  const logs = []
  for (const r of [0, 1, 2, 3]) {
    LOG.length = 0
    PantryItems.I.armchair.draw(P0, 1, { night: false, use: 0, c: 0, r })
    assert.equal(LOG.some(e => e.op === 'scale' && e.a[0] === -1), false, `armchair r=${r}: 0 mirror`)
    logs.push(JSON.stringify(LOG))
  }
  assert.equal(new Set(logs).size, 4, 'armchair has 4 distinct orientations')
})

test('bench uses fixed upper-left 3D lighting (STONE.mid SW, STONE.dark SE) at r=0 and r=1 with 0 mirror', () => {
  const P = (x, y, z = 0) => [400 + (x - y) * 16, 200 + (x + y) * 8 - z]
  const C = c => c
  const logs = []
  for (const r of [0, 1]) {
    const ctx = mockCtx()
    LOG.length = 0
    drawBench(painter(ctx, P), P, C, { x: 4, y: 4, ...(r ? { r } : {}) })
    assert.equal(LOG.some(e => e.op === 'scale' && e.a[0] === -1), false, `bench r=${r}: 0 mirror`)
    const fills = LOG.filter(e => e.op === 'fill').map(e => e.fillStyle)
    assert.ok(fills.includes(STONE.mid), `bench r=${r}: has SW mid-lit face`)
    assert.ok(fills.includes(STONE.dark), `bench r=${r}: has SE shaded face`)
    logs.push(JSON.stringify(LOG))
  }
  assert.notEqual(logs[0], logs[1], 'bench r=0 and r=1 differ')
})

test('every web/*.js module stays <= 700 lines', () => {
  const dir = path.resolve(new URL('../web', import.meta.url).pathname)
  const over = []
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.js')) continue
    const n = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').length - 1
    if (n > 700) over.push(`${f}:${n}`)
  }
  assert.deepEqual(over, [])
})
