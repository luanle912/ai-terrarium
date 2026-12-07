// Wave 3 Task 7: 4-direction desk, drawSeatedFront, drawSleeperRot, DeskSprite, DeskAt & office-goals.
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
const { Rot } = loadWeb('rot')
const { Catalog } = loadWeb('catalog')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { OfficeDecor } = loadWeb('office-decor')
const { DeskSprite } = loadWeb('desk-sprite')
const DeskAtMod = loadWeb('desk-at')
const PeopleFront = loadWeb('office-draw-people-front')
const { ClaudeOffice } = loadWeb('office')
const { officeG } = loadWeb('office-util')
const { painted } = loadWeb('office-draw-paint')
loadWeb('office-goals')
loadWeb('office-agents')
loadWeb('office-draw-people')

// Helper: solid '#' desk cells for a 2x2 desk at (gx, gy) rotated by r.
function deskSolidSet(gx, gy, r) {
  const fp = Catalog.footprint(Catalog.get('desk'), r)
  return new Set(fp.cells.filter(([, , ch]) => ch === '#').map(([dx, dy]) => `${gx + dx},${gy + dy}`))
}

test('DeskAt computes r, f, seat, sleep, monitor, chair, stand via Rot.pt(2, 2, r, ...) without desk overlap', () => {
  assert.ok(DeskAtMod.DeskAt, 'DeskAt export exists')
  const { DeskAt } = DeskAtMod
  for (const r of [0, 1, 2, 3]) {
    const d = { gx: 6, gy: 8, ...(r ? { r } : {}) }
    const info = DeskAt.of(d)
    assert.equal(info.r, r, `r=${r}`)
    assert.equal(info.f, r === 3 ? 1 : 0, `f compat at r=${r}`)
    const solid = deskSolidSet(d.gx, d.gy, r)
    const seatKey = `${Math.floor(info.seat[0])},${Math.floor(info.seat[1])}`
    const standKey = `${Math.floor(info.stand[0])},${Math.floor(info.stand[1])}`
    const tileKey = `${info.seatTile[0]},${info.seatTile[1]}`
    assert.equal(solid.has(seatKey), false, `r=${r}: seat ${seatKey} must not overlap desk surface`)
    assert.equal(solid.has(standKey), false, `r=${r}: stand ${standKey} must not overlap desk surface`)
    assert.equal(solid.has(tileKey), false, `r=${r}: seatTile ${tileKey} must not overlap desk surface`)
    const monKey = `${Math.floor(info.monitor[0])},${Math.floor(info.monitor[1])}`
    assert.equal(solid.has(monKey), true, `r=${r}: monitor ${monKey} sits on desk surface`)
  }
  // Legacy f: 1 maps to r = 3
  const leg = DeskAt.of({ gx: 6, gy: 8, f: 1 })
  assert.equal(leg.r, 3)
  assert.equal(leg.f, 1)
})

test('office-goals: seat, sleep, SUB_SPOTS (with overflow), VISIT_SPOTS & moved() across r=0..3', () => {
  for (const r of [0, 1, 2, 3]) {
    const doc = LayoutDefault.blank('m')
    doc.floors = Array.from({ length: 12 }, (_, y) => ({ y: y + 2, x: 2, n: 12, st: 'wood-light', lv: 1 }))
    doc.items = [{ id: 'd0', d: 'desk', x: 6, y: 6, ...(r ? { r } : {}) }]
    const built = LayoutBuild.build(doc, { own: true })
    S.adopt(built.legacy)
    const solid = deskSolidSet(6, 6, r)
    const seatBuild = built.seats.find(s => s.item === 'd0')

    const office = Object.create(ClaudeOffice.prototype)
    office.agents = []
    office.depts = new Map()
    office.env = { season: 'summer', snow: 0, fx: null, reduced: false }
    office.seasonNow = () => 'summer'
    office.idleCtx = () => ({ look: null, snow: 0, frozen: false })

    const parent = { id: 1, desk: 0, status: 'working', leaving: false, parent: null }
    office.agents.push(parent)
    const sg = office.goalFor(parent)
    assert.equal(sg.key, 'seat')
    assert.deepEqual(sg.tile, seatBuild.tile, `r=${r}: seat goal tile matches BuildSpots`)
    assert.equal(sg.seatFront, r === 1 || r === 2, `r=${r}: seatFront === (r===1||r===2)`)
    assert.equal(solid.has(`${Math.floor(sg.pt[0])},${Math.floor(sg.pt[1])}`), false, `r=${r}: seat pt off desk`)

    // Sub-agents: all 5 SUB_SPOTS + overflow slot 5 pushed along frontVec(r, 'sw')
    const subs = []
    for (let k = 0; k < 7; k++) {
      const sub = { id: 10 + k, desk: 0, parent: 1, subDesk: false, status: 'working', leaving: false }
      office.agents.push(sub)
      subs.push(sub)
    }
    const pts = subs.map(s => office.goalFor(s).pt.slice())
    for (let k = 0; k < pts.length; k++) {
      const ck = `${Math.floor(pts[k][0])},${Math.floor(pts[k][1])}`
      assert.equal(solid.has(ck), false, `r=${r}: sub slot ${k} (${ck}) must not overlap desk surface`)
    }
    // Overflow row 1 (slot 5) is slot 0 shifted by 1.2 * Rot.frontVec(r, 'sw')
    const [fx, fy] = Rot.frontVec(r, 'sw')
    assert.ok(Math.abs(pts[5][0] - (pts[0][0] + fx * 1.2)) < 1e-6, `r=${r}: overflow dx along frontVec`)
    assert.ok(Math.abs(pts[5][1] - (pts[0][1] + fy * 1.2)) < 1e-6, `r=${r}: overflow dy along frontVec`)

    // Visitors: all 3 VISIT_SPOTS never overlap desk surface
    for (let k = 0; k < 3; k++) {
      const vis = { id: 30 + k, desk: -1, parent: null, status: 'talking', target: 1, leaving: false }
      office.agents.push(vis)
      const vg = office.goalFor(vis)
      const ck = `${Math.floor(vg.pt[0])},${Math.floor(vg.pt[1])}`
      assert.equal(solid.has(ck), false, `r=${r}: visit slot ${k} (${ck}) must not overlap desk surface`)
    }
  }

  // moved() detects rotation change in place (same gx, gy, different r)
  const doc0 = LayoutDefault.blank('m')
  doc0.floors = Array.from({ length: 12 }, (_, y) => ({ y: y + 2, x: 2, n: 12, st: 'wood-light', lv: 1 }))
  doc0.items = [{ id: 'd0', d: 'desk', x: 6, y: 6 }]
  S.adopt(LayoutBuild.build(doc0, { own: true }).legacy)
  const office = Object.create(ClaudeOffice.prototype)
  const parent = { id: 1, desk: 0, status: 'working', leaving: false, parent: null }
  const sub = { id: 2, desk: 0, parent: 1, subDesk: false, status: 'working', leaving: false }
  office.agents = [parent, sub]
  const pt0 = office.goalFor(sub).pt.slice()

  const doc2 = structuredClone(doc0)
  doc2.items[0].r = 2
  S.adopt(LayoutBuild.build(doc2, { own: true }).legacy)
  const pt2 = office.goalFor(sub).pt.slice()
  assert.notDeepEqual(pt0, pt2, 'subGoal recalculates when desk rotates in place')

  S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
})

test('drawSeatedFront and drawSleeperRot render all poses/rotations with 0 scale(-1, 1)', () => {
  assert.equal(typeof PeopleFront.drawSeatedFront, 'function', 'drawSeatedFront exported')
  assert.equal(typeof PeopleFront.drawSleeperRot, 'function', 'drawSleeperRot exported')

  const P = (x, y, z = 0) => [400 + (x - y) * 16, 200 + (x + y) * 8 - z]
  const statuses = [
    ['working', ['Edit', 'a.js']],
    ['working', ['Bash', 'npm test']],
    ['reading', ['Read', 'b.js']],
    ['thinking', null],
    ['permission', null],
    ['error', null],
    ['done', null],
    ['talking', null],
    ['waiting', null],
    ['idle', null],
  ]
  for (const [status, tool] of statuses) {
    const ctx = mockCtx()
    LOG.length = 0
    const a = {
      id: 3,
      sid: 'sess_front_test',
      x: 7,
      y: 6.55,
      skin: '#f2c9a0',
      hair: '#2d221c',
      shirt: '#3e8ed0',
      acc: 'glasses',
      status,
      tool,
      seated: true,
      seatFront: true,
    }
    PeopleFront.drawSeatedFront(ctx, a, 2.3, P, S.THEMES.day)
    assert.ok(LOG.length > 15, `drawSeatedFront draws for ${status}`)
    assert.equal(LOG.some(e => e.op === 'scale' && e.a[0] === -1), false, `drawSeatedFront ${status}: 0 mirror`)
  }

  // drawSleeperRot renders all 4 rotations distinctly with 0 scale(-1, 1)
  const sleepLogs = []
  for (const r of [0, 1, 2, 3]) {
    const ctx = mockCtx()
    LOG.length = 0
    const K = OfficeDecor.kit(ctx, 400, 200)
    const a = { id: 4, sid: 'sess_sleep_test', skin: '#f2c9a0', hair: '#2d221c', shirt: '#46a758', sleeping: true }
    PeopleFront.drawSleeperRot(K, a, 1.2, r)
    assert.ok(LOG.length > 20, `drawSleeperRot r=${r} draws geometry`)
    assert.equal(LOG.some(e => e.op === 'scale' && e.a[0] === -1), false, `drawSleeperRot r=${r}: 0 mirror`)
    sleepLogs.push(JSON.stringify(LOG))
  }
  assert.equal(new Set(sleepLogs).size, 4, 'drawSleeperRot produces 4 distinct orientations')
})

test('deskWorkstation & DeskSprite: reversed Z-order at r=1,2 (sitter before desk), no scale(-1, 1) but the r=3 ' +
  'sitter\'s own (tests/rot-people-mirror.test.mjs)', () => {
  S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
  const owner = { seated: true, sleeping: false, status: 'working', tool: ['Edit', ''] }

  for (const still of [false, true]) {
    const logs = []
    for (const r of [0, 1, 2, 3]) {
      const ctx = mockCtx()
      LOG.length = 0
      const d = { gx: 6, gy: 6, c: [0, 0], ...(r ? { r } : {}) }
      let personIdx = -1
      const drawPerson = () => {
        personIdx = LOG.length
        LOG.push({ op: 'PERSON', a: [] })
      }
      OfficeDecor.deskWorkstation(ctx, S.P, d, owner, 2.5, drawPerson, 1, still).forEach(e => e.f())

      assert.ok(personIdx > 0, `still=${still} r=${r}: sitter drawn after chair/desk setup`)
      // (the furniture never; at r=3 the sitter alone, the scale right before them)
      assert.deepEqual(
        LOG.flatMap((e, i) => (e.op === 'scale' && e.a[0] === -1 ? [LOG[i + 2].op] : [])),
        r === 3 ? ['PERSON'] : [],
        `still=${still} r=${r}: ctx.scale(-1, 1) only round the r=3 sitter`,
      )
      const afterCount = LOG.length - 1 - personIdx
      if (r === 1 || r === 2) {
        // At r=1,2: chair drawn before sitter, entire desk + monitor back housing drawn AFTER sitter
        assert.ok(afterCount > personIdx, `still=${still} r=${r}: desk+monitor (${afterCount}) > chair (${personIdx})`)
      } else {
        // At r=0,3: desk + screen + chair drawn BEFORE sitter; only backrest drawn after sitter
        assert.ok(personIdx > afterCount, `still=${still} r=${r}: desk+chair (${personIdx}) > backrest (${afterCount})`)
        assert.ok(afterCount > 10, `still=${still} r=${r}: backrest drawn AFTER sitter (${afterCount})`)
      }
      logs.push(JSON.stringify(LOG))
    }
    assert.equal(new Set(logs).size, 4, `still=${still}: all 4 desk rotations render distinctly`)
  }

  // ItemPaint.get('desk') via painted() has mir=false and 0 scale(-1, 1) across r=0..3
  const def = Catalog.get('desk')
  const ctx = mockCtx()
  const G = Object.assign(officeG(ctx, S.P, S.THEMES.day), { t: 2, df: 1, look: null, cold: false })
  const HOST = { env: { season: 'summer', snow: 0, fx: null, reduced: false }, depts: new Map() }
  for (const r of [0, 1, 2, 3]) {
    const o = painted({ it: { id: 'dk', d: 'desk', x: 6, y: 6, ...(r ? { r } : {}) }, def }, new Map())
    assert.equal(o.mir, false, `painted desk r=${r}: mir is false`)
    LOG.length = 0
    o.draw(G, HOST)
    assert.equal(LOG.some(e => e.op === 'scale' && e.a[0] === -1), false, `painted desk r=${r}: 0 mirror`)
  }
})

// kit(ctx, ...) is one kit per canvas moved to each origin: a chair kit taken before F.desk drew the desk at the chair's
// origin (the default scene's desks all moved (-7, +13) px, the scene op-log broke). The desk's calls in the workstation
// are F.desk's at the desk's own origin: first at r = 0, 3, last at r = 1, 2.
test('deskWorkstation draws the desk at its own origin, not the chair kit taken for its chair, across r=0..3', () => {
  S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
  const owner = { seated: true, sleeping: false, status: 'working', tool: ['Edit', ''] },
    o = { screen: 'code', noMug: false, lit: 1, wood: 0 },
    // (a call, its numbers and, for a fill, its colour: a path's style is whatever the last part left)
    calls = list => JSON.stringify(list.map(e => [e.op, e.a, /^fill/.test(e.op) ? e.fillStyle : '']))
  for (const r of [0, 1, 2, 3]) {
    const d = { gx: 6, gy: 6, c: [0, 0], ...(r ? { r } : {}) }
    LOG.length = 0
    OfficeDecor.F.desk(OfficeDecor.kit(mockCtx(), ...S.P(d.gx, d.gy)), 2.5, o, r)
    const desk = calls(LOG)
    const n = LOG.length
    LOG.length = 0
    OfficeDecor.deskWorkstation(mockCtx(), S.P, d, owner, 2.5, () => LOG.push({ op: 'PERSON', a: [] }), 1).forEach(e => e.f())
    const got = calls(r === 1 || r === 2 ? LOG.slice(-n) : LOG.slice(0, n))
    assert.equal(got, desk, `r=${r}: the workstation's desk is F.desk at (gx, gy)`)
  }
})

test('web/office-draw-people.js and web/office-draw-people-front.js stay <= 700 lines', () => {
  const root = path.resolve(new URL('..', import.meta.url).pathname)
  for (const f of ['web/office-draw-people.js', 'web/office-draw-people-front.js']) {
    const lines = fs.readFileSync(path.join(root, f), 'utf8').split('\n').length - 1
    assert.ok(lines <= 700, `${f} has ${lines} lines (max 700)`)
  }
})
