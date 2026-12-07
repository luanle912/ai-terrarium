// Wave 2 Task 6: 2-wall mounts (wall.decor, pantry.wallcab, pantry.neon), readable sign.zone, 4-dir vending,
// and 2-dir floor.word — zero ctx.scale(-1, 1) calls across all orientations.
import { test } from 'node:test'
import assert from 'node:assert/strict'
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
    ctx[k] = (...a) => LOG.push({ op: k, a })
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
const { LayoutOps } = loadWeb('layout-ops')
const { LayoutRules } = loadWeb('layout-rules')
const { painted } = loadWeb('office-draw-paint')
const { officeG } = loadWeb('office-util')
const { sideOk } = loadWeb('mount-side')
loadWeb('decor-wall')
loadWeb('decor-furniture')
loadWeb('pantry-items')
loadWeb('build-furniture')
loadWeb('shell-art')

S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
const HOST = { env: { season: 'summer', snow: 0, fx: null, reduced: false }, depts: new Map() }

function renderItem(it, df = 1) {
  const ctx = mockCtx()
  const G = Object.assign(officeG(ctx, S.P, S.THEMES.day), { t: 2, df, look: null, cold: false })
  const def = Catalog.get(it.d)
  const o = painted({ it, def }, new Map())
  assert.ok(o, `${it.d} has painted instance`)
  assert.equal(o.mir, false, `${it.d} must never set mir=true`)
  LOG.length = 0
  o.draw(G, HOST)
  const mirrored = LOG.some(e => e.op === 'scale' && e.a[0] === -1)
  assert.equal(mirrored, false, `${it.d} must have 0 ctx.scale(-1, 1) calls`)
  assert.ok(LOG.length > 5, `${it.d} draws visible ops`)
  return LOG.slice()
}

test('wall.decor supports both n and w walls (sideOk, addMount, fitsShell) with 0 mirror', () => {
  assert.equal(sideOk('wall.decor', 'n'), true)
  assert.equal(sideOk('wall.decor', 'w'), true)

  const doc = LayoutDefault.blank('m')
  doc.floors = Array.from({ length: 8 }, (_, y) => ({ y: y + 1, x: 4, n: 8, st: 'wood-light', lv: 1 }))
  doc.walls = [
    { e: '4,1,n', n: 8, k: 'wall', st: 'white' },
    { e: '4,1,w', n: 8, k: 'wall', st: 'white' },
  ]
  const addedN = LayoutOps.addMount(doc, { d: 'wall.decor', at: '5,1,n' })
  assert.ok(addedN.id)
  const addedW = LayoutOps.addMount(doc, { d: 'wall.decor', at: '4,2,w' })
  assert.ok(addedW.id)

  const built = LayoutBuild.build(addedW.doc, { own: true })
  const sideIssues = LayoutRules.check(addedW.doc, built, {}).filter(
    q => q.code === 'fit.mount' || q.code === 'warn.mountSide',
  )
  assert.deepEqual(sideIssues, [])

  const logN = renderItem({ id: 'wdn', d: 'wall.decor', at: '5,1,n' })
  const logW = renderItem({ id: 'wdw', d: 'wall.decor', at: '4,2,w' })
  assert.notEqual(JSON.stringify(logN), JSON.stringify(logW), 'n and w wall decor render differently')
})

test('pantry.wallcab and pantry.neon have flip=kit and render on n (r=0) and w (r=1) walls with 0 mirror', () => {
  for (const id of ['pantry.wallcab', 'pantry.neon']) {
    const def = Catalog.get(id)
    assert.equal(def.flip, 'kit', `${id} flip is kit`)
    assert.equal(def.rot, 2, `${id} rot is 2`)
    const log0 = renderItem({ id: 'a', d: id, x: 6, y: 2 }, 0.1)
    const log1 = renderItem({ id: 'b', d: id, x: 6, y: 2, r: 1 }, 0.1)
    assert.notEqual(JSON.stringify(log0), JSON.stringify(log1), `${id} r=0 vs r=1 differ`)
  }
  // Verify pantry.neon at r=1 uses positive-x left-wall shear (1, -0.5, 0, 1) for readable CAFE
  const neonW = renderItem({ id: 'nw', d: 'pantry.neon', x: 6, y: 2, r: 1 })
  assert.ok(
    neonW.some(e => e.op === 'transform' && e.a[0] === 1 && e.a[1] === -0.5),
    'pantry.neon on w wall uses left-wall readable shear (1, -0.5)',
  )
})

test('sign.zone renders readable project text at r=0 (SW) and r=1 (SE) with 0 mirror', () => {
  const ctx = mockCtx()
  const G = Object.assign(officeG(ctx, S.P, S.THEMES.day), { t: 1, df: 1, look: null, cold: false })
  const def = Catalog.get('sign.zone')
  const logs = []
  for (const r of [0, 1]) {
    const o = painted({ it: { id: 'sz', d: 'sign.zone', x: 6, y: 6, ...(r ? { r } : {}) }, def }, new Map())
    o.inst.text = 'CORE'
    o.inst.color = '#3e8ed0'
    assert.equal(o.mir, false)
    LOG.length = 0
    o.draw(G, HOST)
    assert.equal(LOG.some(e => e.op === 'scale' && e.a[0] === -1), false, `sign.zone r=${r}: 0 mirror`)
    assert.ok(LOG.filter(e => e.op === 'fillRect').length > 10, `sign.zone r=${r} draws text glyphs`)
    logs.push(JSON.stringify(LOG))
  }
  assert.notEqual(logs[0], logs[1], 'sign.zone r=0 and r=1 render distinctly')
})

test('vending renders across all 4 directions (r=0..3): front+SNACK on r=0,3, closed back+vents on r=1,2, 0 mirror', () => {
  const logs = []
  const rectCounts = []
  for (const r of [0, 1, 2, 3]) {
    const log = renderItem({ id: 'v', d: 'vending', x: 8, y: 8, ...(r ? { r } : {}) })
    logs.push(JSON.stringify(log))
    rectCounts.push(log.filter(e => e.op === 'fillRect').length)
  }
  assert.equal(new Set(logs).size, 4, 'all 4 vending orientations render distinctly')
  // r=0 (SW) and r=3 (SE) draw SNACK glyphs (many fillRects); r=1,2 (NW/NE) show closed back panel (no SNACK glyphs)
  assert.ok(rectCounts[0] > 15, `vending r=0 draws SNACK text (${rectCounts[0]} rects)`)
  assert.ok(rectCounts[3] > 15, `vending r=3 draws SNACK text (${rectCounts[3]} rects)`)
  assert.equal(rectCounts[1], 0, 'vending r=1 culls front SNACK text')
  assert.equal(rectCounts[2], 0, 'vending r=2 culls front SNACK text')
})

test('vending r=3: the SNACK label is drawn under a clip to the front face (no glyph past its edge)', () => {
  const log = renderItem({ id: 'v', d: 'vending', x: 8, y: 8, r: 3 })
  const ci = log.findIndex(e => e.op === 'clip')
  assert.ok(ci > 0, 'a clip is applied before the label')
  const pts = []
  for (let i = ci - 1; i >= 0 && log[i].op !== 'beginPath'; i--) if (log[i].a.length === 2) pts.push(log[i].a)
  const xs = pts.map(p => p[0]),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs)
  const ri = log.findIndex((e, i) => i > ci && e.op === 'restore')
  const glyphs = log.slice(ci, ri).filter(e => e.op === 'fillRect')
  assert.ok(glyphs.length > 15, 'SNACK glyphs are inside the clip scope')
  // the unclipped label reaches past the face's right edge, so the clip must be what holds it in
  assert.ok(Math.max(...glyphs.map(e => e.a[0] + e.a[2])) > x1, 'label overflows the face unclipped (clip needed)')
  assert.equal(pts.length, 4, 'clip is the face quad')
  assert.ok(x1 > x0)
})

test('floor.word supports r=0 (ALONG_X) and r=1 (ALONG_Y) with 0 mirror', () => {
  assert.equal(Catalog.get('floor.word').rot, 2)
  const log0 = renderItem({ id: 'fw0', d: 'floor.word', x: 6, y: 6, o: { text: 'LOUNGE', dx: 0, dy: 0 } })
  const log1 = renderItem({ id: 'fw1', d: 'floor.word', x: 6, y: 6, r: 1, o: { text: 'LOUNGE', dx: 0, dy: 0 } })
  const t0 = log0.find(e => e.op === 'transform')
  const t1 = log1.find(e => e.op === 'transform')
  assert.deepEqual(t0.a, [1, 0.5, -1, 0.5, 0, 0], 'r=0 uses ALONG_X')
  assert.deepEqual(t1.a, [1, -0.5, 1, 0.5, 0, 0], 'r=1 uses ALONG_Y')
})
