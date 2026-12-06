// The person at a turned piece (final review I1, ruling C3 revised; ledger deferred #8). The furniture is never drawn
// as its mirror image (spec §1), but a person's pose art reaches to the right (drawFigure: the back pose's typing
// arms and an idle actor's reaching hand at sx + 4 .. + 13), so a person whose look a turn sends to the left of the
// screen is drawn mirrored round their own column, as the old flip drew every person at a flipped piece:
//   desk    r 0 seen from behind, looking NE: as drawn; r 1, 2 the seated front pose (drawSeatedFront, both hands
//           straight ahead): as drawn; r 3 (and a legacy f 1) seen from behind looking NW: mirrored
//   spots   mir when Rot.crosses(r, their r 0 look) (web/build-spots.js placed), e.g. a fridge's (NE at r 0): r 2, 3
// Each pinned with the real painters: which side the hands reach (the monitor's, the fridge's), mirrored or not, and
// where the person stands (their torso on their own seat's or spot's column, by the chair).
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
    ctx[k] = (...a) => LOG.push({ op: k, a, fs: ctx.fillStyle, c: ctx })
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
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutOps } = loadWeb('layout-ops')
const { OfficeDecor } = loadWeb('office-decor')
const { DeskAt } = loadWeb('desk-at')
const { ClaudeOffice } = loadWeb('office')
const { officeG } = loadWeb('office-util')
loadWeb('office-goals')
loadWeb('office-agents')
loadWeb('office-draw-people')
loadWeb('office-draw-walk')
loadWeb('office-draw-idle-xmas')

const SKIN = '#f2c9a0',
  SHIRT = '#3e8ed0'
// The office the painters run on: drawPerson, walkActor, with a frame's G
function office(ctx) {
  const me = Object.create(ClaudeOffice.prototype)
  me.state = { sel: null }
  me.env = { season: 'summer', snow: 0, fx: null, reduced: true }
  me.agents = []
  const G = Object.assign(officeG(ctx, S.P, S.THEMES.day), { t: 2.5, df: 1, look: null, cold: false })
  me.walkState = { G, t: 2.5 }
  return { me, G }
}
// The fills drawn on ctx between the markers P0 and P1, each as its screen columns [x0, x1) through the canvas's own
// transform (translate and scale, kept through save and restore), and whether the person was drawn mirrored. (A still
// part's image is drawn on a canvas of its own: its calls are not ctx's.)
function personFills(log, ctx) {
  let m = [1, 0]
  const stack = [],
    out = []
  let on = false,
    mirrored = null
  for (const e of log) {
    if (e.c && e.c !== ctx) continue
    if (e.op === 'save') stack.push(m.slice())
    else if (e.op === 'restore') m = stack.pop()
    else if (e.op === 'translate') m = [m[0], m[1] + m[0] * e.a[0]]
    else if (e.op === 'scale') m = [m[0] * e.a[0], m[1]]
    else if (e.op === 'setTransform') m = [e.a[0], e.a[4]]
    else if (e.op === 'P0') (on = true), (mirrored = m[0] < 0)
    else if (e.op === 'P1') on = false
    else if (on && e.op === 'fillRect') {
      const a = m[0] * e.a[0] + m[1],
        b = m[0] * (e.a[0] + e.a[2]) + m[1]
      out.push({ x0: Math.min(a, b), x1: Math.max(a, b), w: e.a[2], h: e.a[3], fs: e.fs })
    }
  }
  return { fills: out, mirrored }
}
const turnOf = v => (v === 'f' ? { f: 1 } : v ? { r: v } : {})
const screenX = (x, y) => S.P(x, y)[0]

test('the sitter at a desk r 0..3 (a legacy f 1 is r 3): seen from behind (r 0, 3) their hands reach the monitor\'s ' +
  'side, mirrored round their own seat\'s column at r 3 only; seen from the front (r 1, 2) as drawn, both hands ' +
  'ahead; their torso on the seat\'s column, by the chair (both paths: the frame\'s, the still images\')', () => {
  S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
  for (const still of [false, true])
    for (const v of [0, 1, 2, 3, 'f']) {
      const d = { gx: 6, gy: 6, c: [0, 0], ...turnOf(v) },
        at = `still ${still} ${v === 'f' ? 'f 1' : 'r ' + v}`,
        D = DeskAt.of(d),
        r = D.r
      assert.equal(r, v === 'f' ? 3 : v, at)
      const ctx = mockCtx(),
        { me, G } = office(ctx)
      const owner = {
        id: 3, sid: 'sess_mirror', x: D.seat[0], y: D.seat[1], skin: SKIN, hair: '#2d221c', shirt: SHIRT,
        status: 'working', tool: ['Edit', 'a.js'], seated: true, seatFront: Rot.isBack(r, 'sw'), sleeping: false,
      }
      LOG.length = 0
      const person = () => {
        LOG.push({ op: 'P0', a: [] })
        me.drawPerson(G, owner)
        LOG.push({ op: 'P1', a: [] })
      }
      OfficeDecor.deskWorkstation(ctx, S.P, d, owner, 2.5, person, 1, still).forEach(e => e.f())
      const { fills, mirrored } = personFills(LOG, ctx),
        col = Math.round(screenX(owner.x, owner.y))
      assert.ok(fills.length > 10, at + ': the sitter drawn')
      assert.equal(mirrored, r === 3, at + ': mirrored at r 3 only')
      // their torso (10 px of shirt) on their seat's column, mirrored or not; the chair's column beside it
      const torso = fills.find(f => f.fs === SHIRT && f.w === 10)
      assert.ok(torso, at + ': a torso')
      assert.deepEqual([torso.x0, torso.x1], [col - 5, col + 5], at + ': the torso on the seat\'s column')
      assert.ok(Math.abs(col - screenX(...D.chair)) <= 2, at + ': by the chair')
      const mon = Math.sign(screenX(...D.monitor) - col),
        far = fills.filter(f => f.x1 > col + 7 || f.x0 < col - 7)
      if (r === 1 || r === 2) {
        // the front pose: both hands straight ahead (2 px of skin each side of the column), nothing reaching aside
        const hands = fills.filter(f => f.fs === SKIN && f.w === 2 && f.h === 2)
        assert.deepEqual(hands.map(f => f.x0).sort((a, b) => a - b), [col - 3, col + 1], at + ': both hands ahead')
        assert.deepEqual(far, [], at + ': nothing reaching aside')
      } else {
        // seen from behind: the typing arm reaches out to one side, the monitor's
        assert.ok(far.length >= 2, at + ': an arm reaching out')
        for (const f of far) assert.equal(Math.sign((f.x0 + f.x1) / 2 - col), mon, at + ': toward the monitor')
      }
    }
})

test('an idle actor at a turned fridge (rot 4, its look NE at r 0): said mir at r 2, 3 and a legacy f 1 (r 3), not ' +
  'at r 0, 1; drawn so (walkActor), the reaching hand on the fridge\'s side, on their own spot\'s column', () => {
  const D = LayoutDefault.make(),
    it0 = D.items.find(it => it.id === 'pantry.fridge')
  const want = { 0: [false, false], 1: [true, false], 2: [true, true], 3: [false, true], f: [false, true] }
  for (const v of [0, 1, 2, 3, 'f']) {
    const at = v === 'f' ? 'f 1' : 'r ' + v
    const doc =
      v === 'f'
        ? { ...D, items: D.items.map(it => (it.id === it0.id ? (({ nudge, ...o }) => ({ ...o, f: 1 }))(it) : it)) }
        : v
          ? LayoutOps.rotateItems(D, [it0.id], v)
          : D
    const it = doc.items.find(i => i.id === it0.id),
      B = LayoutBuild.build(doc, { own: true }),
      sp = B.spots.find(q => q.key === it0.id + '#0')
    assert.ok(sp, at)
    assert.equal(sp.act, 'fridge', at)
    const [front, mir] = want[v]
    assert.equal(sp.front, front, at + ': front')
    assert.equal(!!sp.mir, mir, at + ': mir')
    if (!mir) assert.equal(sp.mir, undefined, at + ': none said')
    // drawn: arrived and idle at the spot (as office-agents.js walkAlong sets a.mir from the spot)
    const ctx = mockCtx(),
      { me } = office(ctx)
    const a = {
      id: 5, sid: 'sess_fridge', x: sp.pt[0], y: sp.pt[1], skin: SKIN, hair: '#2d221c', shirt: SHIRT,
      status: 'idle', actNow: sp.act, moving: false, dirFront: sp.front, mir: !!sp.mir,
    }
    const p0 = me.drawPerson
    me.drawPerson = function (G, p) {
      LOG.push({ op: 'P0', a: [] })
      p0.call(this, G, p)
      LOG.push({ op: 'P1', a: [] })
    }
    LOG.length = 0
    me.walkActor({ kind: 'person', ref: a })
    const { fills, mirrored } = personFills(LOG, ctx),
      col = Math.round(screenX(a.x, a.y))
    assert.equal(mirrored, mir, at + ': drawn mirrored as said')
    const torso = fills.find(f => f.fs === SHIRT && f.w === 8)
    assert.ok(torso, at + ': a torso')
    assert.deepEqual([torso.x0, torso.x1], [col - 4, col + 4], at + ': on their own column')
    // the reaching hand (skin, the far end of the arm, 7 px out) on the side of the fridge's middle
    const side = Math.sign(screenX(it.x + 0.5, it.y + 0.5) - col),
      hand = fills.filter(f => f.fs === SKIN && f.w === 1 && f.h === 1 && Math.abs(f.x0 + 0.5 - col) > 6)
    assert.equal(hand.length, 1, at + ': one reaching hand')
    assert.equal(Math.sign(hand[0].x0 + 0.5 - col), side, at + ': toward the fridge')
  }
})

// Final review M4: the bench (2-way) turns as its r 0 art transposed (web/island-art.js: r 1 long along y, SE-facing),
// so its sitter sits where the old flip put them: the point x <-> y, (0.66, 0.5) on the seat's front (SE) edge, not
// the CW turn's (0.34, 0.5) on its back edge; seen from the front still, and mirrored, as the old flip drew them. A
// legacy f 1 bench is r 1, exactly.
test('the bench\'s sitter: at r 0 as it was; at r 1 and a legacy f 1 its point transposed, (0.66, 0.5), from the ' +
  'front, mirrored', () => {
  const doc = v => {
    const d = LayoutDefault.blank('s')
    d.items.push({ id: 'b', d: 'bench', x: 8, y: 8, ...turnOf(v) })
    return d
  }
  const at = v => LayoutBuild.build(doc(v), { own: true }).spots.find(q => q.key === 'b#0')
  const s0 = at(0)
  assert.deepEqual(s0.pt, [8.5, 8.66])
  assert.equal(s0.front, true)
  assert.equal(s0.mir, undefined)
  for (const v of [1, 'f']) {
    const s = at(v)
    assert.deepEqual(s.tile, [8, 8], String(v))
    assert.deepEqual(s.pt, [8.66, 8.5], String(v))
    assert.equal(s.front, true, String(v))
    assert.equal(s.mir, true, String(v))
  }
  assert.deepEqual(at('f'), at(1))
})
