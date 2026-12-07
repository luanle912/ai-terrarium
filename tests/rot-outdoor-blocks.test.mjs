// Wave 2 Task 5: fishing-chair 4 shores + drawRod4 & block.kennel 4 directions.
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
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutReach } = loadWeb('layout-reach')
const { Catalog } = loadWeb('catalog')
const { ItemPaint } = loadWeb('item-paint')
const { painted } = loadWeb('office-draw-paint')
const { officeG } = loadWeb('office-util')
const { WATER_Z } = loadWeb('island-land')
loadWeb('office-draw-doghouse')
loadWeb('build-furniture')
const { ClaudeOffice } = loadWeb('office')
const { DogLogic } = loadWeb('dog-logic')

const lakeDoc = () => {
  const d = LayoutDefault.blank('m')
  d.items.push({ id: 'lk', d: 'scenery.lake.s', x: 10, y: 10 })
  return d
}

// Find one dry shore cell on each of W (+x water), N (+y water), E (-x water), S (-y water) shores of a lake.
function fourShores(built) {
  const wet = built.island.lakes[0].cells
  const land = new Set(built.island.list.map(c => `${c.x},${c.y}`))
  const findShore = (dx, dy) => {
    for (const k of wet) {
      const [wx, wy] = k.split(',').map(Number)
      const sx = wx - dx, sy = wy - dy
      const sk = `${sx},${sy}`
      if (land.has(sk) && !wet.has(sk)) return [sx, sy]
    }
    return null
  }
  return [
    { r: 0, dir: [1, 0], pos: findShore(1, 0) },   // W shore -> water at +x (SE)
    { r: 1, dir: [0, 1], pos: findShore(0, 1) },   // N shore -> water at +y (SW)
    { r: 2, dir: [-1, 0], pos: findShore(-1, 0) }, // E shore -> water at -x (NW)
    { r: 3, dir: [0, -1], pos: findShore(0, -1) }, // S shore -> water at -y (NE)
  ]
}

test('4 fishing-chairs on W/N/E/S shores (r=0..3): valid, fishDir points into water; facing away fails chair.water', () => {
  const base = lakeDoc()
  const baseBuilt = LayoutBuild.build(base, { own: true })
  const shores = fourShores(baseBuilt)
  for (const s of shores) assert.ok(s.pos, `found shore for r=${s.r}`)

  // Place each chair on its matching shore: valid + fishDir matches shore direction
  for (const s of shores) {
    const d = structuredClone(base)
    const [x, y] = s.pos
    d.items.push({ id: 'ch', d: 'fishing-chair', x, y, ...(s.r ? { r: s.r } : {}) })
    const b = LayoutBuild.build(d, { own: true })
    const issues = LayoutRules.check(d, b, {}).filter(q => q.code === 'chair.water')
    assert.deepEqual(issues, [], `r=${s.r} on shore (${x},${y}) must have no chair.water`)
    const sp = b.spots.find(q => q.key === 'ch#0')
    assert.ok(sp, `r=${s.r} produces fishing spot`)
    assert.deepEqual(sp.fishDir, s.dir, `r=${s.r} fishDir`)
    assert.equal(b.island.lakes[0].cells.has(`${x + sp.fishDir[0]},${y + sp.fishDir[1]}`), true, `r=${s.r} aims at water`)

    // Facing opposite direction (r ^ 2) away from water fails chair.water and gives 0 spots
    const away = structuredClone(base)
    const badR = (s.r + 2) % 4
    away.items.push({ id: 'ch', d: 'fishing-chair', x, y, ...(badR ? { r: badR } : {}) })
    const bAway = LayoutBuild.build(away, { own: true })
    assert.ok(
      LayoutRules.check(away, bAway, {}).some(q => q.code === 'chair.water' && q.id === 'ch'),
      `r=${badR} facing away from water must trigger chair.water`,
    )
    assert.equal(bAway.spots.find(q => q.key === 'ch#0'), undefined, `r=${badR} produces no fishing spot`)
  }
})

test('drawRod4 projects rod tip and bobber into water for all 4 directions with 0 scale(-1, 1)', async () => {
  const { drawRod4 } = await import('../web/office-draw-people-front.js')
  const P = (x, y, z = 0) => [400 + (x - y) * 16, 200 + (x + y) * 8 - z]
  for (const dir of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const ctx = mockCtx()
    LOG.length = 0
    const a = { x: 10.5, y: 10.5, fishDir: dir }
    drawRod4(ctx, a, 2.0, P, true)
    assert.equal(LOG.some(e => e.op === 'scale' && e.a[0] === -1), false, `dir=${dir}: no mirror`)
    const [expBx, expBy] = P(a.x + dir[0] * 1.5, a.y + dir[1] * 1.5, WATER_Z).map(Math.round)
    const bobRects = LOG.filter(e => e.op === 'fillRect' && e.a[0] === expBx - 1 && e.a[1] === expBy - 1)
    assert.ok(bobRects.length >= 1, `dir=${dir}: bobber drawn at (${expBx}, ${expBy})`)
    const lineStart = LOG.find(e => e.op === 'moveTo')
    const lineCurve = LOG.find(e => e.op === 'quadraticCurveTo')
    assert.ok(lineStart && lineCurve, `dir=${dir}: fishing line drawn`)
    assert.equal(lineCurve.a[2], expBx + 0.5, `dir=${dir}: line ends at bobber x`)
  }
})

test('fishing-chair painter draws all 4 directions with 0 scale(-1, 1) and r=0 backrest faces +x (SE)', () => {
  const d = LayoutDefault.make()
  S.adopt(LayoutBuild.build(d).legacy)
  const ctx = mockCtx()
  const G = Object.assign(officeG(ctx, S.P, S.THEMES.day), { t: 1, df: 1, look: null, cold: false })
  const HOST = { env: { season: 'summer', snow: 0, fx: null, reduced: false }, depts: new Map() }
  const def = Catalog.get('fishing-chair')

  const logs = []
  for (const r of [0, 1, 2, 3]) {
    LOG.length = 0
    const o = painted({ it: { id: 'fc', d: 'fishing-chair', x: 8, y: 8, ...(r ? { r } : {}) }, def }, new Map())
    assert.equal(o.mir, false, `r=${r}: no mirror flag`)
    o.draw(G, HOST)
    assert.ok(LOG.length > 10, `r=${r}: draws geometry`)
    assert.equal(LOG.some(e => e.op === 'scale' && e.a[0] === -1), false, `r=${r}: zero scale(-1, 1)`)
    logs.push(JSON.stringify(LOG))
  }
  assert.equal(new Set(logs).size, 4, 'all 4 rotations produce distinct geometry')
})

test('4 block.kennels (r=0..3): DOG_HOUSES.door in 4 dirs, LayoutReach checks door cell, painter draws all 4 with 0 mirror', () => {
  const doc = LayoutDefault.blank('m')
  doc.items = [
    { id: 'k0', d: 'block.kennel', x: 10, y: 10 },
    { id: 'k1', d: 'block.kennel', x: 14, y: 10, r: 1 },
    { id: 'k2', d: 'block.kennel', x: 18, y: 10, r: 2 },
    { id: 'k3', d: 'block.kennel', x: 22, y: 10, r: 3 },
  ]
  const built = LayoutBuild.build(doc, { own: true })
  const H = built.legacy.DOG_HOUSES
  assert.deepEqual(H.map(h => h.door), [[11, 10], [14, 11], [17, 10], [22, 9]])
  const reach = LayoutReach.of(built)
  for (let i = 0; i < 4; i++) {
    assert.equal(LayoutReach.ok(built, reach, H[i].door), true, `kennel r=${i} door reachable`)
  }

  // DogLogic entry face follows h.dir
  for (const [r, dir, wantFace] of [[0, [1, 0], 1], [1, [0, 1], -1], [2, [-1, 0], -1], [3, [0, -1], 1]]) {
    const front = [10.5 + dir[0] * 0.5, 10.5 + dir[1] * 0.5]
    const dog = { id: 0, breed: 'corgi', act: 'home', x: front[0], y: front[1], path: [[...front]], face: 1, speed: 2 }
    const w = {
      now: 1,
      df: 0.1,
      rand: () => 0.5,
      roam: new Set(),
      roamList: [],
      people: [],
      wet: true,
      houses: [{ x: 10, y: 10.5, r, dir, door: [10 + dir[0], 10 + dir[1]], front }],
    }
    DogLogic.step([dog], w, 0.2)
    assert.equal(dog.act, 'inside', `r=${r} enters kennel`)
    assert.equal(dog.face, wantFace, `r=${r} faces along h.dir`)
  }

  // Painter draws all 4 directions with 0 errors and 0 scale(-1, 1)
  S.adopt(built.legacy)
  const ctx = mockCtx()
  const G = Object.assign(officeG(ctx, S.P, S.THEMES.day), { t: 1, df: 1, look: { of: () => 'none' }, cold: false })
  const host = Object.create(ClaudeOffice.prototype)
  host.dogs = []
  host.env = { season: 'summer', snow: 0, fx: null, reduced: false }
  const def = Catalog.get('block.kennel')
  const logs = []
  for (let r = 0; r < 4; r++) {
    LOG.length = 0
    const it = doc.items[r]
    const o = painted({ it, def }, new Map())
    assert.equal(o.mir, false, `kennel r=${r}: no mirror`)
    o.draw(G, host)
    assert.ok(LOG.length > 20, `kennel r=${r} draws geometry`)
    assert.equal(LOG.some(e => e.op === 'scale' && e.a[0] === -1), false, `kennel r=${r}: zero scale(-1, 1)`)
    logs.push(JSON.stringify(LOG))
  }
  assert.equal(new Set(logs).size, 4, 'all 4 kennel orientations render distinctly')
  S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
})
