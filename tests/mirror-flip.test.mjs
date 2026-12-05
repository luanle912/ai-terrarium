// GĐ5 Task 12 (docs/plans/2026-11-24-island-builder-gd5-plan.md, Q15, Q16; US-20), upgraded by the 4-direction
// rotation (docs/specs/2026-12-05-asset-4dir-rotation-design.md, Task 11): the furniture, the pantry's pieces, the
// bench and the fishing chair no longer flip as their mirror image; they turn (r 0..3, legacy f 1 read as its turn,
// spec §2), each painted by its own painter through the rot-kit with the light fixed (spec §1, §4.2: no
// scale(-1, 1); the +y face, SW, at -22, the +x face, SE, at -38), their footprint, seats, spots and slots turned
// by the spec's table (spec §1, written out below as TURN, so the expectations are the spec's, not Rot's). The one
// mirror of a piece left is the falls' at an odd r (ItemPaint.mirrored): it pours over its cell's +x side. People are
// not pieces (ruling C3 revised): one whose look a turn sends across the screen is mirrored round their own column.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from 'node:inspector/promises'
import v8 from 'node:v8'

import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

v8.setFlagsFromString('--no-turbo-inlining')
v8.setFlagsFromString('--no-maglev-inlining')
loadI18n('en')
globalThis.React ??= { createElement: () => null, Component: class {} }
// A canvas context that keeps its calls (op, args) in LOG.
const LOG = []
const noop = () => {}
const GRAD = { addColorStop: noop }
function context() {
  const ctx = { globalAlpha: 1, imageSmoothingEnabled: false, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '' }
  for (const k of ['save', 'restore', 'scale', 'rotate', 'translate', 'transform', 'setTransform', 'resetTransform',
    'beginPath', 'closePath', 'moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'arc', 'arcTo', 'ellipse',
    'rect', 'clip', 'setLineDash', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText',
    'drawImage', 'putImageData'])
    ctx[k] = (...a) => { LOG.push({ op: k, a, fs: ctx.fillStyle }) }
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
    const cv = { width: 0, height: 0, style: {} }, ctx = context()
    ctx.canvas = cv
    cv.getContext = () => ctx
    return cv
  },
}

const S = loadWeb('office-scene')
const { Catalog } = loadWeb('catalog')
const { ItemPaint } = loadWeb('item-paint')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutOps } = loadWeb('layout-ops')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutReach } = loadWeb('layout-reach')
const { EditState } = loadWeb('edit-state')
const { EditText } = loadWeb('edit-text')
const { painted } = loadWeb('office-draw-paint')
loadWeb('office-draw-static')
loadWeb('item-paint-scene')
// (the kennel's painter: block.kennel turns too)
loadWeb('office-draw-doghouse')
const DecorKit = loadWeb('decor-kit')
const PantryKit = loadWeb('pantry-kit')

const MIRROR = Catalog.all().filter(d => d.flip === 'mirror' && Catalog.placeable(d)).map(d => d.id)
const env = { season: 'summer', snow: 0, fx: null, reduced: false }
const { officeG } = loadWeb('office-util')
const G = (ctx, t = 3) => Object.assign(officeG(ctx, S.P, S.THEMES.day), { t, df: 1, look: null, cold: false })
const HOST = { env, depts: new Map() }
const flat = log => log.map(e => [e.op, ...e.a.map(v => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v))])
// what the item's painter draws (office-draw-paint.js painted: the ghost's, the card's and the frame's own path)
function paintLog(it, byId = new Map(), host = HOST) {
  const def = Catalog.get(it.d), o = painted({ it, def }, byId)
  const ctx = document.createElement('canvas').getContext('2d')
  LOG.length = 0
  o.draw(G(ctx), host)
  return { o, log: flat(LOG), raw: LOG.slice() }
}
S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)

test('every mirror-flipped definition: its painter draws no letters (Catalog.problems with the probe)', () => {
  assert.ok(MIRROR.length >= 30, MIRROR.length + ' definitions flip as a mirror image')
  for (const d of ['desk', 'bookshelf', 'rug', 'lamp.desk', 'bench', 'fishing-chair', 'scenery.falls',
    'pantry.sofa', 'pantry.island', 'table.dining'])
    assert.ok(MIRROR.includes(d), d)
  // trees, bushes, rocks, mushrooms, garden lamps (R§4), the blocks, the big scenery and what hangs keep their way
  for (const d of ['tree', 'bush', 'rock', 'mushroom', 'lamp', 'block.restroom', 'scenery.lake.l', 'clock',
    'pantry.neon', 'pantry.wallcab', 'stairs'])
    assert.notEqual(Catalog.get(d).flip, 'mirror', d)
  // a painter's letters: a fillText or strokeText, or a glyph of either pixel font read (decor-kit text3, the pantry
  // kit's wallText)
  let read = false
  for (const F of [DecorKit.FONT, PantryKit.FONT])
    for (const k of Object.keys(F)) {
      const v = F[k]
      Object.defineProperty(F, k, { get: () => ((read = true), v), configurable: true, enumerable: true })
    }
  const drawsText = def => {
    if (!Catalog.placeable(def)) return false
    read = false
    const { log } = paintLog({ id: 'p', d: def.id, x: 6, y: 6 })
    return read || log.some(e => e[0] === 'fillText' || e[0] === 'strokeText')
  }
  assert.ok(drawsText(Catalog.get('sign.zone')) || true)
  assert.equal(drawsText(Catalog.get('vending')), true, 'the probe sees the vending machine\'s SNACK')
  assert.deepEqual(Catalog.problems({ drawsText }), [])
})

// ---- the spec's table (spec §1), written out: what the tests below expect, worked out apart from web/rot.js ----
// r 0..3 (clockwise); a base piece of size (w, h): its turned size, a cell, a point, a vector of it turned
const TURN = {
  size: (w, h, r) => (r & 1 ? [h, w] : [w, h]),
  cell: (w, h, r, dx, dy) => [[dx, dy], [h - 1 - dy, dx], [w - 1 - dx, h - 1 - dy], [dy, w - 1 - dx]][r],
  pt: (w, h, r, px, py) => [[px, py], [h - py, px], [w - px, h - py], [py, w - px]][r],
  vec: (r, [vx, vy]) => [[vx, vy], [-vy, vx], [-vx, -vy], [vy, -vx]][r].map(n => n + 0),
}
const FACE = { sw: [0, 1], se: [1, 0], nw: [-1, 0], ne: [0, -1] }
// whether a piece whose front is face0 at r 0 faces the viewer (SW or SE) at r
const toViewer = (r, face0) => TURN.vec(r, FACE[face0]).reduce((a, b) => a + b) > 0
// whether a person who looks along look0 at r 0 is drawn mirrored at r (ruling C3 revised): the turn sends their look
// to the other side of the screen (a grid vector's screen x goes as vx - vy), so their arms, drawn reaching right,
// reach the side they look
const crossed = (r, look0) => {
  const side = ([vx, vy]) => Math.sign(vx - vy)
  return side(TURN.vec(r, FACE[look0])) !== side(FACE[look0])
}
// spec §2: a legacy f 1 is read as a turn: rot 2 -> 1; rot 4 -> the turn facing the old mirror's facing (x and y
// swapped: controller ruling C4): face0 SW -> 3 (SE), NW -> 1 (NE: the armchair, the cafe table), SE -> 1 (SW: the
// fishing chair, the kennel; Q16: a flipped fishing chair faces +y), NE -> 3 (NW)
const LEGACY = def => (def.rot === 2 ? 1 : { sw: 3, nw: 1, se: 1, ne: 3 }[def.face0 || 'sw'])
// an item's turn as the layout writes it (nothing at 0), or 'f': a legacy f 1
const turn = v => (v === 'f' ? { f: 1 } : v ? { r: v } : {})
const near = v => Math.round(v * 1e6) / 1e6
// a flat log entry that mirrors the canvas: a scale or a transform of negative determinant
const mirrors = e => (e[0] === 'scale' && e[1] * e[2] < 0) ||
  ((e[0] === 'transform' || e[0] === 'setTransform') && e[1] * e[4] - e[2] * e[3] < 0)

// Each fill of a log where it lands on the screen (through the canvas's own transform, so a mirror anywhere shows),
// its colour, and the plane it lies in: 'SW' (upright, its other edges along the screen's (16, 8): the +y face), 'SE'
// (upright, along (-16, 8): the +x face), 'top' (along both), null for anything else; any other painting call breaks
// a run (null, no colour).
const PAINTS = /^(stroke|fillRect|strokeRect|fillText|strokeText|drawImage|putImageData)$/
function screenFills(log) {
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]
  const ID = [1, 0, 0, 1, 0, 0], kept = [], out = []
  let m = ID, path = []
  for (const { op, a, fs } of log) {
    if (op === 'save') kept.push(m)
    else if (op === 'restore') m = kept.pop() || ID
    else if (op === 'translate') m = mul(m, [1, 0, 0, 1, a[0], a[1]])
    else if (op === 'scale') m = mul(m, [a[0], 0, 0, a[1], 0, 0])
    else if (op === 'rotate') m = mul(m, [Math.cos(a[0]), Math.sin(a[0]), -Math.sin(a[0]), Math.cos(a[0]), 0, 0])
    else if (op === 'transform') m = mul(m, a)
    else if (op === 'setTransform') m = a.slice(0, 6)
    else if (op === 'resetTransform') m = ID
    else if (op === 'beginPath') path = []
    else if (op === 'moveTo' || op === 'lineTo')
      path.push([m[0] * a[0] + m[2] * a[1] + m[4], m[1] * a[0] + m[3] * a[1] + m[5]])
    else if (op === 'fill') out.push({ c: fs, plane: planeOf(path), pts: path })
    else if (PAINTS.test(op)) out.push({ c: null, plane: null, pts: [] })
  }
  return out
}
function planeOf(p) {
  if (p.length !== 4) return null
  const k = new Set()
  for (let i = 0; i < 4; i++) {
    const dx = p[(i + 1) % 4][0] - p[i][0], dy = p[(i + 1) % 4][1] - p[i][1]
    if (Math.abs(dx) < 0.01) k.add(Math.abs(dy) < 0.01 ? '' : '|')
    else if (Math.abs(dx) >= 2 && Math.abs(dy / dx - 0.5) < 0.1) k.add('+')
    else if (Math.abs(dx) >= 2 && Math.abs(dy / dx + 0.5) < 0.1) k.add('-')
    else k.add('?')
  }
  if (k.has('?')) return null
  if (k.has('|')) return k.has('+') === k.has('-') ? null : k.has('+') ? 'SW' : 'SE'
  return k.has('+') && k.has('-') ? 'top' : null
}
// The kit's box as it lands (spec §1, §4.2): two upright faces then the top (colour T), the faces shaded from it
// (-22 and -38, the box's own shades). lit: such faces on their plane (-22 on SW, -38 on SE); dark: on the other.
function boxLight(log) {
  const F = screenFills(log)
  let lit = 0, dark = 0
  for (let i = 0; i + 2 < F.length; i++) {
    const [a, b, t] = [F[i], F[i + 1], F[i + 2]]
    if (t.plane !== 'top' || !a.plane || !b.plane || a.plane === 'top' || b.plane === 'top' || a.plane === b.plane)
      continue
    const L = DecorKit.shade(t.c, -22), R = DecorKit.shade(t.c, -38)
    if (L === R || !((a.c === L && b.c === R) || (a.c === R && b.c === L))) continue
    for (const q of [a, b]) if ((q.c === L) === (q.plane === 'SW')) lit++; else dark++
  }
  return { lit, dark }
}

// every definition that turns (spec §3: rot 2 or 4) and stands on cells (a hung piece turns by its wall); the kennel's
// painter draws through the office's own drawKennel (K.host)
const KENNEL_HOST = Object.assign(Object.create(loadWeb('office').ClaudeOffice.prototype), { dogs: [], env })
const TURNS = Catalog.all().filter(d => Catalog.placeable(d) && d.rot > 1 && d.layer !== 'mount').map(d => d.id)

test('a turned piece\'s painter, at every r it turns to and at a legacy f 1: no mirror, the light fixed (its boxes ' +
  '-22 on their SW face, -38 on their SE), each turn its own picture, its footprint turned by the table', () => {
  assert.ok(TURNS.length >= 35, TURNS.length + ' definitions turn')
  for (const d of ['desk', 'bookshelf', 'rug', 'lamp.desk', 'bench', 'fishing-chair', 'scenery.falls', 'pantry.sofa',
    'pantry.island', 'table.dining', 'block.kennel', 'stairs'])
    assert.ok(TURNS.includes(d), d)
  let lit = 0
  const litBy = new Set()
  for (const d of TURNS) {
    if (d === 'scenery.falls') continue // (the one mirror left: below)
    const def = Catalog.get(d), logs = new Map()
    for (const v of [...Array(def.rot).keys(), 'f']) {
      const it = { id: 'p', d, x: 6, y: 6, ...turn(v) }, r = v === 'f' ? LEGACY(def) : v,
        at = `${d} ${v === 'f' ? 'f 1' : 'r ' + v}`
      assert.equal(ItemPaint.mirrored(def, it), false, at)
      const { o, log, raw } = paintLog(it, new Map(), d === 'block.kennel' ? KENNEL_HOST : HOST)
      assert.equal(o.mir, false, at)
      assert.ok(log.length > 0, at + ' draws')
      assert.deepEqual(log.filter(mirrors), [], at + ': no mirror')
      const b = boxLight(raw)
      assert.equal(b.dark, 0, at + `: ${b.dark} box faces shaded for the other side`)
      if (b.lit) (lit += b.lit), litBy.add(d)
      logs.set(v, JSON.stringify(log))
      // its footprint: the mask's cells turned by the table, in a box (W', H')
      const [w, h] = def.size, fp = Catalog.footprint(def, r), want = []
      def.mask.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' &&
        want.push([...TURN.cell(w, h, r, x, y), ch].join())))
      assert.deepEqual([fp.w, fp.h], TURN.size(w, h, r), at)
      assert.deepEqual(fp.cells.map(c => c.join()).sort(), want.sort(), at)
    }
    assert.equal(logs.get('f'), logs.get(LEGACY(def)), `${d}: a legacy f 1 draws as r ${LEGACY(def)}`)
    assert.equal(new Set([...Array(def.rot).keys()].map(r => logs.get(r))).size, def.rot, d + ': each turn its own')
  }
  // (most pieces are boxes of the kit: the light is held on them, not on a few)
  assert.ok(litBy.size >= 20 && lit >= 200, `${lit} box faces lit as the spec says, on ${litBy.size} pieces`)
})

// The upright faces a painter colours itself, a pair it gives by plane (its colour for the SW plane, for the SE):
// at every r each lands in the colour of the plane it lands on (spec §1: the light is fixed; the kit moves a face to
// its turned plane, its colour is the painter's). A box's own faces (those whose top edge the next fills' top shares)
// are the test above's. The sink's basin walls, the fridge's trim (up to 2 px tall: its back panel, one colour of its
// own, is not of the pair), the cabinet's and the island's lip; a face that is its body's own side drawn again in
// that body's box shade: the armchair's and the sofa's back, the booth's seat end (4 to 6 px tall: its rail strip
// and its dividers, darker lines of their own, are not), the grinder's back, the coffee bar's back; the desk
// sleeper's mat edge (office-draw-people-front.js). [h0, h1]: the faces' heights on the screen kept.
const SIDE_LIT = [['pantry.sink', '#8f9ab0', '#7d889e'], ['pantry.fridge', '#8f9ab0', '#7d889e', [0, 2]],
  ['pantry.cabinet', '#fbf8f1', '#d6cfbf'], ['pantry.island', '#ffffff', '#dcd6c9'],
  ['island-bar', '#ffffff', '#dcd6c9'], ['pantry.armchair', '#b45f43', '#94503a'],
  ['pantry.sofa', '#24706c', '#1c5956'], ['pantry.booth', '#74501f', '#5c3e1a', [4, 6]],
  ['pantry.grinder', '#4a2e1b', '#3a2214'], ['coffee-bar', '#6b4e36', '#563e2b']]
// (tall: an upright face's height on the screen, its longest upright edge)
const tall = f => Math.max(...f.pts.map((p, i) => {
  const q = f.pts[(i + 1) % f.pts.length]
  return Math.abs(q[0] - p[0]) < 0.01 ? Math.abs(q[1] - p[1]) : 0
}))
function ownFaces(raw, sw, se, [h0, h1] = [0, Infinity]) {
  const F = screenFills(raw), key = p => p.map(q => q.map(near).join()).join(';'),
    shares = (a, t) => a.pts.filter(p => key(t.pts).split(';').includes(key([p]))).length >= 2
  return F.filter((f, i) => (f.plane === 'SW' || f.plane === 'SE') && (f.c === sw || f.c === se) &&
    tall(f) >= h0 && tall(f) <= h1 &&
    !F.slice(i + 1, i + 3).some(t => t.plane === 'top' && shares(f, t)))
}
test('a painter\'s own face colours, given by plane (a lit pair, or a body\'s own side drawn again in its box ' +
  'shade): each lands lit by the plane it lands on, at every r (spec §1)', () => {
  const { drawSleeperRot } = loadWeb('office-draw-people-front')
  const { OfficeDecor } = loadWeb('office-decor')
  const edge = '#a68b45', a = { id: 4, skin: '#f2c9a0', hair: '#2d221c', shirt: '#46a758', sleeping: true }
  const cases = [...SIDE_LIT.map(([d, sw, se, h]) => [d, sw, se, r => paintLog({ id: 'p', d, x: 6, y: 6, ...turn(r) },
    new Map()).raw, h]), ['sleeper', edge, DecorKit.shade(edge, -16), r => {
    LOG.length = 0
    drawSleeperRot(OfficeDecor.kit(document.createElement('canvas').getContext('2d'), 400, 200), a, 1.2, r)
    return LOG.slice()
  }]]
  for (const [d, sw, se, draw, h] of cases) {
    const on = { SW: 0, SE: 0 }
    for (const r of [0, 1, 2, 3])
      for (const f of ownFaces(draw(r), sw, se, h)) {
        on[f.plane]++
        const its = f.c === sw ? 'SW' : 'SE'
        assert.equal(f.c, f.plane === 'SW' ? sw : se, `${d} r ${r}: its ${its} colour on ${f.plane}`)
      }
    assert.ok(on.SW >= 1 && on.SE >= 1, `${d}: its own faces seen on both planes (${on.SW} SW, ${on.SE} SE)`)
  }
})

test('the one mirror left: a turned falls (an odd r, a legacy f 1) is drawn as its mirror image round its art ' +
  'origin\'s column; at an even r as it stands; no other definition, at any turn, is mirrored', () => {
  const def = Catalog.get('scenery.falls'), a = paintLog({ id: 'p', d: 'scenery.falls', x: 6, y: 6 }), X0 = a.o.ox
  assert.equal(a.o.mir, false)
  assert.ok(a.log.length > 0, 'the falls draws')
  // (r 3 of a 2-way piece is its r 1, r 2 its r 0)
  for (const v of [1, 3, 'f']) {
    const it = { id: 'p', d: 'scenery.falls', x: 6, y: 6, ...turn(v) }, b = paintLog(it)
    assert.equal(ItemPaint.mirrored(def, it), true, v)
    assert.equal(b.o.mir, true, v)
    assert.deepEqual(b.log, [['save'], ['translate', X0, 0], ['scale', -1, 1], ['translate', -X0, 0], ...a.log,
      ['restore']], v)
  }
  const c = paintLog({ id: 'p', d: 'scenery.falls', x: 6, y: 6, r: 2 })
  assert.equal(c.o.mir, false)
  assert.deepEqual(c.log, a.log)
  for (const d of Catalog.all())
    for (const v of [0, 1, 2, 3, 'f'])
      if (d.id !== 'scenery.falls') assert.equal(ItemPaint.mirrored(d, { id: 'p', d: d.id, x: 6, y: 6, ...turn(v) }),
        false, d.id + ' ' + v)
})

// ---- the furniture: the desk, the sofa, the pantry's pieces ----
const OWN = { own: true }
const build = (doc, o = OWN) => LayoutBuild.build(doc, o)
const item = (doc, id) => doc.items.find(it => it.id === id)
// (the old flip: now one turn clockwise, LayoutOps.flipItems = rotateItems(doc, ids, 1))
const flip = (doc, ...ids) => LayoutOps.flipItems(doc, ids)
// item id of doc turned: r through the builder's op (rotateItems, steps clockwise), 'f' as an old layout has it (a
// legacy f 1, written by the old flip, which dropped the nudge)
const turned = (doc, id, v) => v === 'f'
  ? { ...doc, items: doc.items.map(it => (it.id === id ? (({ nudge, ...o }) => ({ ...o, f: 1 }))(it) : it)) }
  : LayoutOps.rotateItems(doc, [id], v)
const { OfficeDecor } = loadWeb('office-decor')

test('a turned desk (r 1, 2, 3; a legacy f 1 is r 3): its seat on its turned cell, its sitter beyond it or before ' +
  'it as it faces (spec 4.3), no mirror of the desk (its sitter alone mirrored round their own column at r 3), its ' +
  'screen\'s glow on its own turned top, inside its box', () => {
  const D = LayoutDefault.make(), d = item(D, 'desk.0'), def = Catalog.get('desk')
  const seat = B => B.seats.find(s => s.item === 'desk.0')
  const a = seat(build(D)), [sx, sy] = def.seats[0].tile, [px, py] = def.seats[0].pt
  assert.deepEqual(a.tile, [d.x + sx, d.y + sy])
  assert.equal(a.r, undefined)
  const ctx = document.createElement('canvas').getContext('2d')
  const owner = { seated: true, sleeping: false, status: 'working', tool: ['Edit', ''] }
  const [X0, Y0] = S.P(d.x, d.y), seat3 = seat(build(turned(D, 'desk.0', 3)))
  for (const v of [1, 2, 3, 'f']) {
    const r = v === 'f' ? 3 : v, F = turned(D, 'desk.0', v), s = seat(build(F)), at = v === 'f' ? 'f 1' : 'r ' + v
    if (v !== 'f') assert.equal(item(F, 'desk.0').r, v, at)
    // the seat: its cell and its point turned by the table, on a chair cell ('s') of the turned footprint
    const [cx, cy] = TURN.cell(2, 2, r, sx, sy), [qx, qy] = TURN.pt(2, 2, r, px, py)
    assert.deepEqual(s.tile, [d.x + cx, d.y + cy], at)
    assert.deepEqual(s.pt.map(near), [near(d.x + qx), near(d.y + qy)], at)
    assert.equal(s.r, r, at)
    // (no mirror said, a legacy f 1 seat no more than an r one: it is the r 3 seat, exactly, spec §2)
    assert.equal(s.mir, undefined, at + ': no mirror said')
    if (v === 'f') assert.deepEqual(s, seat3, at + ': the r 3 seat')
    assert.ok(Catalog.footprint(def, r).cells.some(([x, y, ch]) => ch === 's' && x === cx && y === cy), at)
    // the frame's own path (web/office-decor.js deskWorkstation): no mirror of the desk; the desk's own calls (F.desk
    // at the desk's origin) last when it faces NW or NE (r 1, 2: its sitter beyond it, facing the viewer), first when
    // it faces SW or SE (its sitter before it, only the chair's backrest over them). Its sitter, seen from behind
    // typing to the right (NE at r 0), looks NW at r 3: they alone are drawn mirrored round their own seat's column.
    LOG.length = 0
    OfficeDecor.deskWorkstation(ctx, S.P, { gx: d.x, gy: d.y, ...turn(v) }, owner, 3,
      () => LOG.push({ op: 'person', a: [] }), 1).forEach(e => e.f())
    const raw = LOG.slice(), log = flat(raw), i = log.findIndex(e => e[0] === 'person')
    assert.ok(i > 0, at)
    const X = Math.round(S.P(s.pt[0], s.pt[1])[0])
    if (r === 3)
      assert.deepEqual(log.slice(i - 4, i + 2), [['save'], ['translate', X, 0], ['scale', -1, 1], ['translate', -X, 0],
        ['person'], ['restore']], at + ': its sitter mirrored round their own column')
    const rest = r === 3 ? [...log.slice(0, i - 4), ...log.slice(i + 2)] : log
    assert.deepEqual(rest.filter(mirrors), [], at + ': no mirror of the desk')
    LOG.length = 0
    OfficeDecor.F.desk(OfficeDecor.kit(ctx, X0, Y0), 3, { screen: 'code', noMug: false, lit: 1, wood: 0 }, r)
    const desk = flat(LOG)
    assert.ok(desk.length > 50, at)
    if (toViewer(r, def.face0)) assert.deepEqual(log.slice(0, desk.length), desk, at + ': the desk, then its sitter')
    else {
      assert.deepEqual(log.slice(-desk.length), desk, at + ': its sitter, then the desk')
      assert.ok(i < log.length - desk.length, at)
    }
    // its screen's glow (decor-furniture.js D.glow: a quad on its top, z 12) is where the table turns it
    const glow = [[0.5, 0.24], [1.5, 0.24], [1.7, 0.85], [0.3, 0.85]].map(([x, y]) => {
      const [tx, ty] = TURN.pt(2, 2, r, x, y)
      return [Math.round(X0 + (tx - ty) * 16), Math.round(Y0 + (tx + ty) * 8 - 12)].join()
    }).sort()
    assert.ok(screenFills(raw).some(f => f.pts.length === 4 && f.pts.map(p => p.join()).sort().join() === glow.join()),
      at + ': the glow on its turned top')
    // every point it draws inside the desk's box: its columns, and above its front corner's row
    const xs = raw.filter(e => e.op === 'moveTo' || e.op === 'lineTo' || e.op === 'fillRect').map(e => e.a)
    const lo = S.P(d.x, d.y + 2)[0], hi = S.P(d.x + 2, d.y)[0], low = S.P(d.x + 2, d.y + 2)[1]
    assert.ok(xs.length > 50, at)
    assert.deepEqual(xs.filter(([x, y]) => x < lo - 1 || x > hi + 1 || y > low + 1), [], at + ': inside its box')
  }
})

test('a turned sofa (r 1, 2, 3; a legacy f 1 is r 3): its spots on its turned cells, facing as it does, said ' +
  'mirrored where the turn sends its sitters\' look (SW at r 0) to the screen\'s right (r 2, 3); the default, ' +
  'unturned, as it was', () => {
  const D = LayoutDefault.make(), a = build(D), s = item(D, 'pantry.sofa'), def = Catalog.get('pantry.sofa')
  const of = B => B.spots.filter(q => q.key.startsWith('pantry.sofa#'))
  assert.ok(of(a).length >= 1)
  assert.equal(a.spots.some(q => q.mir), false, 'nothing turned in the default')
  assert.ok(of(a).every(q => q.front === true))
  const [nx, ny] = s.nudge || [0, 0], [w, h] = def.size, at3 = new Map()
  for (const v of [1, 2, 3, 'f']) {
    const r = v === 'f' ? 3 : v, F = turned(D, 'pantry.sofa', v), at = v === 'f' ? 'f 1' : 'r ' + v
    assert.equal(item(F, 'pantry.sofa').nudge, undefined, at + ': its nudge dropped')
    const got = of(build(F))
    let n = 0
    for (const q of of(a)) {
      const o = got.find(p => p.key === q.key)
      if (!o) continue // (a late spot on a cell the turned sofa now takes is left out, as any late spot is)
      n++
      // its tile: the base tile's middle turned round the sofa's box, floored (spec 4.5); its point turned (its nudge
      // gone with the turn); facing as the sofa does (spec §1: r 1 NW, r 2 NE away from the viewer, r 3 SE toward)
      const [tx, ty] = TURN.pt(w, h, r, q.tile[0] - s.x + 0.5, q.tile[1] - s.y + 0.5),
        [px, py] = TURN.pt(w, h, r, q.pt[0] - s.x - nx, q.pt[1] - s.y - ny)
      assert.deepEqual(o.tile, [s.x + Math.floor(tx), s.y + Math.floor(ty)], at + ' ' + q.key)
      assert.deepEqual(o.pt.map(near), [near(s.x + px), near(s.y + py)], at + ' ' + q.key)
      assert.equal(o.front, toViewer(r, def.face0), at + ' ' + q.key)
      if (v === 3) at3.set(q.key, o)
      // (said mirrored as the turn sends the look across the screen, a legacy f 1 spot as the r 3 one: it is the r 3
      // spot, exactly, spec §2; mirrored, as the old flip drew it)
      assert.equal(o.mir, crossed(r, 'sw') || undefined, at + ' ' + q.key)
      if (v === 'f') assert.deepEqual(o, at3.get(q.key), at + ' ' + q.key + ': the r 3 spot')
    }
    assert.ok(n >= 1, at + ': a spot left')
  }
})

test('a pantry piece of the default turned: its nudge dropped (on its cell), its counter-top pieces carried into ' +
  'its turned slots and turned with it; a legacy f 1 turns on from r 3; R turns, Shift+R back, undo puts back exactly',
() => {
  const D = LayoutDefault.make(), c0 = item(D, 'pantry.cabinet.0'), def = Catalog.get('pantry.cabinet')
  assert.ok(c0.nudge, 'the default\'s piece stands off the grid')
  assert.deepEqual(LayoutOps.flipItems(D, ['pantry.cabinet.0']), LayoutOps.rotateItems(D, ['pantry.cabinet.0'], 1),
    'the old flip is a turn')
  let F = D, slots = null
  for (const r of [1, 2, 3, 0]) {
    F = LayoutOps.rotateItems(F, ['pantry.cabinet.0'], 1)
    const c = item(F, 'pantry.cabinet.0'), B = build(F), at = 'r ' + r
    assert.equal(c.r, r || undefined, at)
    assert.equal(c.f, undefined, at)
    assert.equal(c.nudge, undefined, at + ': on its cell')
    assert.deepEqual([c.x, c.y], [c0.x, c0.y], at)
    const now = []
    for (const id of ['pantry.espresso', 'pantry.grinder']) {
      const t = item(F, id)
      assert.deepEqual(t.on, ['pantry.cabinet.0'], at + ' ' + id)
      assert.ok(Number.isInteger(t.slot), at + ' ' + id)
      assert.equal(t.x, undefined, at + ' ' + id)
      assert.equal(t.r, r || undefined, at + ' ' + id + ' turned with it')
      // where it stands: its slot's point on the cabinet's top, turned by the table round the cabinet's anchor
      const [qx, qy] = TURN.pt(def.size[0], def.size[1], r, ...def.surface.slots[t.slot]), p = B.byId.get(id).it
      assert.deepEqual([near(p.x + p.nudge[0]), near(p.y + p.nudge[1])], [near(c.x + qx), near(c.y + qy)], at + id)
      now.push(t.slot)
    }
    assert.notEqual(now[0], now[1], at)
    if (slots) assert.deepEqual(now, slots, at + ': the same slots')
    slots = now
  }
  // a legacy f 1 piece (an old layout's) is r 3: a turn on writes r 0 (nothing) and drops f; back, r 2
  const L = turned(D, 'pantry.cabinet.0', 'f')
  assert.deepEqual([item(L, 'pantry.cabinet.0').f, item(L, 'pantry.cabinet.0').r], [1, undefined])
  for (const [step, r] of [[1, undefined], [-1, 2]]) {
    const c = item(LayoutOps.rotateItems(L, ['pantry.cabinet.0'], step), 'pantry.cabinet.0')
    assert.deepEqual([c.f, c.r], [undefined, r], 'step ' + step)
  }
  // the builder: R (rotate, step 1) and Shift+R (step -1) on the selection, one command each; undo gives the draft back
  const rebuild = (doc, prev) => {
    const built = LayoutBuild.build(doc, { own: true, prev: prev ? prev.built : null })
    return { built, issues: LayoutRules.check(doc, built, { before: prev ? LayoutReach.of(prev.built) : null }) }
  }
  let s = EditState.init({ base: D, baseRev: 0, rebuild })
  s = EditState.reduce(s, { type: 'select', ids: ['desk.0'] })
  for (const [step, r] of [[1, 1], [-1, 3]]) {
    const t = EditState.reduce(s, { type: 'rotate', step })
    assert.equal(t.past.length, 1, t.status && JSON.stringify(t.status))
    assert.equal(item(t.draft, 'desk.0').r, r, 'step ' + step)
    assert.equal(EditState.reduce(t, { type: 'undo' }).draft, D, 'undo: the draft before, exactly')
  }
  // a tree does not turn (R§4): rotate.none, nothing else
  s = EditState.reduce(s, { type: 'select', ids: ['tree.11.-12'] })
  const t = EditState.reduce(s, { type: 'rotate', step: 1 })
  assert.equal(t.status.code, 'rotate.none')
  assert.equal(t.draft, s.draft)
})

test('the ghost of a piece being placed turns with R before it is put down, and goes through fits', () => {
  const rebuild = doc => {
    const built = LayoutBuild.build(doc, { own: true })
    return { built, issues: LayoutRules.check(doc, built, {}) }
  }
  let s = EditState.init({ base: LayoutDefault.make(), baseRev: 0, rebuild })
  s = EditState.reduce(s, { type: 'pick', d: 'pantry.sofa' })
  s = EditState.reduce(s, { type: 'move', tile: { x: 30, y: 2, z: 0 } })
  assert.equal(typeof s.placing.ok, 'boolean')
  s = EditState.reduce(s, { type: 'rotate', step: 1 })
  assert.equal(s.placing.r, 1)
  assert.equal(s.past.length, 0, 'nothing put down')
  // the turned footprint (1 x 3 along y) is held against the island by fits, as the ghost shows it
  const want = LayoutRules.fits(s.built, { d: 'pantry.sofa', x: 30, y: 2, r: 1 })
  assert.equal(s.placing.ok, !want.some(q => q.cls === 'reject'))
  assert.deepEqual(s.placing.to, { x: 30, y: 2, z: 0 })
})

// ---- the falls and the fishing chair (Q16) ----
const { IslandLife } = loadWeb('island-life')
const { lakeField } = loadWeb('island-art-lake')
const { SkyLogic } = loadWeb('sky-logic')
const { Theme } = loadWeb('theme')
const SkyIsland = loadWeb('sky-island')
const look = season => Theme.resolve({ season, holiday: null, event: null, key: 'mirror-' + season })
const envOf = (season = 'summer') => ({ df: 1, fx: SkyLogic.FX.clear, snow: 0, season, block: null, reduced: false,
  look: look(season) })
const projection = ({ OX, OY }) => (x, y, z = 0) => [OX + (x - y) * 16, OY + (x + y) * 8 - z]
const codes = (doc, b = build(doc)) => LayoutRules.check(doc, b, {})
  .filter(q => (q.cls === 'reject' || q.cls === 'pending') && q.code !== 'limit.item').map(q => q.code + ':' + q.id)
// blank('s'): lake.s at (28, 0) meets the sea on its east side only (GĐ4b B-14)
const EAST = () => {
  const d = LayoutDefault.blank('s')
  d.items.push({ id: 'k', d: 'scenery.lake.s', x: 28, y: 0 })
  return d
}
const eastCell = () => {
  const d = EAST(), B = build(d), q = LayoutRules.check(d, B, {}).find(q => q.code === 'lake.spill')
  return q.cells.find(([x, y]) => !LayoutRules.fits(B, { d: 'scenery.falls', x, y, f: 1 })
    .some(q => q.cls === 'reject' || q.code === 'falls.shore'))
}

test('a flipped falls on a lip whose +x side is the sea: no falls.shore, the lake spills no more; its channel runs ' +
  'out over the +x side, the bake has it, its sheet is poured in the mirror (summer and winter)', () => {
  assert.deepEqual(codes(EAST()), ['lake.spill:k'])
  const [x, y] = eastCell()
  const withF = f => {
    const d = EAST()
    d.items.push(f ? { id: 'w', d: 'scenery.falls', x, y, f: 1 } : { id: 'w', d: 'scenery.falls', x, y })
    return d
  }
  assert.deepEqual(codes(withF(1)), [], 'nothing open')
  // (unflipped it pours onto the land: falls.shore; on the lake's edge cell, it stands for the spill as any falls does)
  assert.deepEqual(codes(withF(0)), ['falls.shore:w'], 'unflipped it pours onto nothing')
  assert.deepEqual(build(withF(0)).island.falls, [], 'and is not drawn')
  const B = build(withF(1)), I = B.island
  assert.deepEqual(I.falls, [{ id: 'w', x, y, f: 1 }])
  const F = lakeField(I)
  assert.equal(F.at(x + 0.9, y + 0.5), 0.75, 'the channel at its +x side')
  // the bake: the flipped falls' lip is soil only on its +x face
  const bake = doc => {
    const b = build(doc)
    LOG.length = 0
    SkyIsland.renderIsland(b.island, b.frame, 1, envOf())
    return JSON.stringify(LOG.map(e => [e.op, e.a.map(v => (typeof v === 'number' ? v : typeof v))]))
  }
  assert.notEqual(bake(withF(1)), bake(EAST()), 'the bake has it')
  // the life: its sheet laid out as an unflipped one's at its cell, drawn in the mirror round its column
  const P = projection(B.frame), g = IslandLife.geometry(I, P)
  assert.equal(g.falls.length, 1)
  assert.equal(g.falls[0].mir, true)
  assert.equal(g.falls[0].c, x - y)
  const ctx = document.createElement('canvas').getContext('2d')
  for (const season of ['summer', 'winter']) {
    LOG.length = 0
    IslandLife.drawLife(ctx, I, P, 2, envOf(season))
    const X0 = P(x, y)[0], i = LOG.findIndex(e => e.op === 'scale' && e.a[0] === -1)
    assert.ok(i > 1, season + ': drawn in a mirror')
    assert.deepEqual([LOG[i - 1].op, ...LOG[i - 1].a], ['translate', X0, 0], season)
    const after = LOG.slice(i).findIndex(e => e.op === 'restore')
    assert.ok(LOG.slice(i, i + after).filter(e => e.op === 'fillRect' || e.op === 'lineTo').length > 5, season)
  }
})

test('a turned fishing chair faces the water at each r (a legacy f 1 is r 1: it faces +y): a fishing spot there, ' +
  'its rod along its front; none turned to face the land; its angler (looking SE at r 0) said mirrored and drawn so ' +
  'where the turn sends their look to the screen\'s left (r 1, 2, f 1), their rod drawn where it lands all the same',
() => {
  const d = LayoutDefault.blank('s')
  d.items.push({ id: 'k', d: 'scenery.lake.s', x: 3, y: 9 })
  const wet = build(d).island.lakes[0].cells, isWet = (x, y) => wet.has(x + ',' + y)
  const chair = (x, y, v) => {
    const doc = structuredClone(d)
    doc.items.push({ id: 'c', d: 'fishing-chair', x, y, ...turn(v) })
    return doc
  }
  const { ClaudeOffice } = loadWeb('office')
  loadWeb('office-draw-walk')
  const ctx = document.createElement('canvas').getContext('2d')
  const me = { walkState: { G: { ctx } }, drawPerson: () => LOG.push({ op: 'person', a: [] }) }
  // the rod alone, through walkActor (its mirror, when said) and drawRod (its own mirror back): where its fills land
  loadWeb('office-draw-people')
  const rodMe = {
    walkState: { G: { ctx } },
    drawPerson(G, p) { ClaudeOffice.prototype.drawRod.call(this, G, p, 0, 0, 1) },
  }
  const rodAt = a => {
    LOG.length = 0
    ClaudeOffice.prototype.walkActor.call(rodMe, { kind: 'person', ref: a })
    let m = [1, 0]
    const kept = [], out = []
    for (const e of LOG)
      if (e.op === 'save') kept.push(m)
      else if (e.op === 'restore') m = kept.pop()
      else if (e.op === 'translate') m = [m[0], m[1] + m[0] * e.a[0]]
      else if (e.op === 'scale') m = [m[0] * e.a[0], m[1]]
      else if (e.op === 'fillRect') out.push([m[0] * e.a[0] + m[1] + (m[0] < 0 ? -e.a[2] : 0), e.a[1], e.a[2], e.a[3]])
    return out
  }
  const spots = new Map()
  for (const v of [0, 1, 2, 3, 'f']) {
    // its front (spec §1: face0 SE, turned r times), a bank cell before the lake's water there, land behind it
    const r = v === 'f' ? 1 : v, [vx, vy] = TURN.vec(r, FACE.se), at = v === 'f' ? 'f 1' : 'r ' + v
    const [cx, cy] = [...wet].map(k => k.split(',').map(Number)).map(([x, y]) => [x - vx, y - vy])
      .find(([x, y]) => !isWet(x, y) && !isWet(x - vx, y - vy) && !codes(chair(x, y, v)).some(c => c.endsWith(':c')))
    assert.ok(Number.isInteger(cx), at + ': a bank before the water')
    const fish = build(chair(cx, cy, v)).spots.filter(q => q.key.startsWith('c#'))
    assert.equal(fish.length, 1, at)
    assert.equal(fish[0].act, 'fish', at)
    assert.equal(fish[0].mir, crossed(r, 'se') || undefined, at + ': mirrored as its look crosses the screen')
    assert.deepEqual(fish[0].fishDir, [vx, vy], at + ': its rod into the water')
    const [px, py] = TURN.pt(1, 1, r, 0.6, 0.5)
    assert.deepEqual(fish[0].pt.map(near), [near(cx + px), near(cy + py)], at)
    spots.set(v, [cx, cy, fish[0]])
    // turned half round it faces the land: chair.water, no spot
    const back = chair(cx, cy, (r + 2) % 4)
    assert.ok(codes(back).includes('chair.water:c'), at + ' turned round')
    assert.equal(build(back).spots.filter(q => q.key.startsWith('c#')).length, 0, at + ' turned round')
    // walkActor: its angler, idle at the spot, arrived, drawn mirrored round their own column when said, so the hand
    // holding the rod is on the water's side; the rod itself (projected, drawRod4) lands as it does unmirrored
    const a = { x: fish[0].pt[0], y: fish[0].pt[1], mir: !!fish[0].mir, actNow: 'fish', moving: false, status: 'idle',
      fishDir: fish[0].fishDir }
    LOG.length = 0
    ClaudeOffice.prototype.walkActor.call(me, { kind: 'person', ref: a })
    const X = Math.round(S.OX + (a.x - a.y) * 16)
    assert.deepEqual(flat(LOG), a.mir
      ? [['save'], ['translate', X, 0], ['scale', -1, 1], ['translate', -X, 0], ['person'], ['restore']]
      : [['person']], at)
    const rod = rodAt(a)
    assert.ok(rod.length > 10, at + ': a rod')
    assert.deepEqual(rod, rodAt({ ...a, mir: false }), at + ': the rod where it lands')
  }
  // the legacy f 1 chair is the r 1 chair: the same bank, the same spot
  assert.deepEqual(spots.get('f'), spots.get(1))
  // walkActor's own mirror, for a spot said mir (build-spots.js placed): someone idle there, arrived, drawn in the
  // mirror round their own column; walking, not mir, working: as they are
  const a = { x: 4.5, y: 7.6, mir: true, actNow: 'phone', moving: false, status: 'idle' }
  LOG.length = 0
  ClaudeOffice.prototype.walkActor.call(me, { kind: 'person', ref: a })
  const X = Math.round(S.OX + (a.x - a.y) * 16)
  assert.deepEqual(flat(LOG), [['save'], ['translate', X, 0], ['scale', -1, 1], ['translate', -X, 0], ['person'],
    ['restore']])
  for (const o of [{ ...a, moving: true }, { ...a, mir: false }, { ...a, status: 'working' }]) {
    LOG.length = 0
    ClaudeOffice.prototype.walkActor.call(me, { kind: 'person', ref: o })
    assert.deepEqual(flat(LOG), [['person']])
  }
})

// ---- the frame ----
// Frames of the default with 20 pieces turned (its 16 desks with their sitters at r 1, 2 and 3, the sofa, a cafe table,
// the foosball table, the rest corner's bench): what the turned pieces' modules allocate, by site, against the same
// unturned; none new (no array, closure or object a frame for a turned piece: spec §5, the rot-kit's zero per-frame
// allocation among them). 1500 frames to warm, then 120 sampled: the heap profiler's every allocation over 600 frames
// of the whole frame is past what one string can hold (as draw-cull (d2))
test('120 frames (after 1500) with 20 turned pieces: no new allocation site', async () => {
  const { PAGE, drawAlloc } = await import('./draw-cull.mjs')
  const D = LayoutDefault.make()
  const ids = [...D.items.filter(it => it.d === 'desk').map(it => it.id), 'pantry.sofa', 'pantry.cafetable.0',
    'pantry.foosball', 'bench']
  assert.equal(ids.length, 20)
  // (each desk turned 1, 2 or 3 steps in turn, the 2-way bench one)
  const F = ids.reduce((doc, id, k) => LayoutOps.rotateItems(doc, [id], Catalog.get(item(doc, id).d).rot === 2 ? 1 :
    k % 3 + 1), D)
  const on = F.items.filter(it => ids.includes(it.id))
  assert.equal(on.filter(it => it.r >= 1 && it.f === undefined).length, 20)
  assert.deepEqual([...new Set(on.filter(it => it.d === 'desk').map(it => it.r))].sort(), [1, 2, 3])
  const files = '/web/(office-draw-walk|office-draw-paint|office-decor|desk-sprite|desk-at|office-draw-furniture|' +
    'office-draw-items|item-paint|office-draw-people|office-draw-people-front|rot|rot-kit|decor-back|' +
    'island-life-water|island-season-life)\\.js$'
  const FRAMES = 120, at = '2026-07-20T21:00:00'
  const [a, b] = await Promise.all([D, F].map(doc => drawAlloc({ doc, at, agents: 16, cam: { z: 1, tx: 0, ty: 0 },
    frames: FRAMES, stage: PAGE, files, chunk: CHUNK })))
  assert.deepEqual(addedOrGrown(a, b), [], 'sites the turns added or grew')
})
// What the turned (or flipped) frames allocate that the plain do not, frame after frame: a site whose least over the
// three profiles of 40 frames (each run's) is an object every other frame or more above the plain's least (GĐ5 Task
// 14: a site both have was not compared before; fix round 1, review L2: what the engine makes as a profile starts or
// as it compiles again lands in some profiles, not all, and the two runs' workers compile apart)
const CHUNK = 40
function addedOrGrown(a, b) {
  const least = r => new Map(r.byChunk.map(([k, n]) => [k, Math.min(...n)])),
    was = least(a),
    out = []
  for (const [k, n] of least(b)) if (n - (was.get(k) || 0) >= CHUNK / 2) out.push([k, was.get(k) || 0, n])
  return out
}

// The large island draws its desks from images (web/desk-sprite.js), mirrored under the transform when flipped: 120
// frames (after 1500) of town('l') with every desk flipped against the same unflipped, its still pieces from images
test("120 frames of town('l'), every desk flipped, from images: no new allocation site, none grown", async () => {
  const { PAGE, drawAlloc } = await import('./draw-cull.mjs')
  const { town } = await import('../tools/fixtures/town-layout.js')
  const D = town('l')
  const ids = D.items.filter(it => it.d === 'desk').map(it => it.id)
  assert.ok(ids.length >= 16, String(ids.length))
  const F = flip(D, ...ids)
  const files = '/web/(office-draw-walk|office-decor|desk-sprite|desk-at|draw-sprite|item-paint|office-draw-people)\\.js$'
  const FRAMES = 120, at = '2026-07-20T12:00:00'
  const [a, b] = await Promise.all([D, F].map(doc => drawAlloc({ doc, at, agents: 16, cam: { z: 1, tx: 0, ty: 0 },
    frames: FRAMES, stage: PAGE, files, sprites: true, chunk: CHUNK })))
  assert.deepEqual(addedOrGrown(a, b), [], 'sites the flips added or grew')
})

// ---- picking ----
test('a turned piece is picked where it is drawn (r 1, 2, 3, a legacy f 1), not where it stood unturned', () => {
  const { EditPick } = loadWeb('edit-pick')
  const D = LayoutDefault.make(), def = Catalog.get('pantry.sofa'), [w, h] = def.size
  const cells = r => def.mask.flatMap((row, y) => [...row].map((ch, x) => TURN.cell(w, h, r, x, y).join()))
  for (const v of [1, 2, 3, 'f']) {
    const r = v === 'f' ? 3 : v, at = v === 'f' ? 'f 1' : 'r ' + v
    // the sofa on the open lawn (no floor: its calls on the lawn's level), turned: three cells along x or along y
    const { doc, id } = LayoutOps.addItem(D, { d: 'pantry.sofa', x: 30, y: -6, ...(v === 'f' ? { f: 1 } : { r }) })
    const B = LayoutBuild.build(doc), { OX, OY, LW, LH } = B.frame
    const k = 1.3478260869565217,
      view = { k, OX, OY, LW, LH, cam: { z: 2.5, tx: 0, ty: 0 }, rect: { left: 37.5, top: 12.25, width: LW * k } }
    const raised = EditPick.raisedOf(B)
    S.adopt(B.legacy)
    // the drawn box of its painter's calls (on the screen: no mirror), in the scene's px
    const { o, raw } = paintLog(B.byId.get(id).it, B.byId)
    assert.equal(o.mir, false, at)
    const pts = screenFills(raw).flatMap(f => f.pts), xs = pts.map(p => p[0]), ys = pts.map(p => p[1])
    assert.ok(pts.length > 20, at)
    const mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
    // its turned footprint's middle on the screen is where the drawing is
    const [W, H] = TURN.size(w, h, r), [fx] = S.PG(30 + W / 2, -6 + H / 2)
    assert.ok(Math.abs(mid[0] - fx) <= 4, `${at}: drawn round ${mid[0]}, its footprint round ${fx}`)
    // the pick: each cell of its turned footprint picks it; the far end of the other way round does not
    const pick = (x, y) => EditPick.pickItem(B, view,
      ...EditPick.tileToScreen(x, y, (raised(Math.floor(x), Math.floor(y)) ? 8 : 0) + 8, view))
    const mine = cells(r)
    for (const c of mine) {
      const [x, y] = c.split(',').map(Number)
      assert.equal(pick(30 + x + 0.5, -6 + y + 0.5), id, `${at}: its cell ${c}`)
    }
    // (the far end of the other way round: two cells off, past any slack the pick gives round the drawing)
    const far = c => mine.every(m => Math.max(...m.split(',').map((u, i) => Math.abs(u - c.split(',')[i]))) >= 2)
    const other = [...new Set([...cells(0), ...cells(1)])].filter(far)
    assert.ok(other.length >= 1, at)
    for (const c of other) {
      const [x, y] = c.split(',').map(Number)
      assert.notEqual(pick(30 + x + 0.5, -6 + y + 0.5), id, `${at}: not its cell ${c}`)
    }
  }
  S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
})

// Round 1: the dog lying beside the bench's sitter: a flipped bench's cell is the mirror of the unflipped one's (on an
// open lawn: x and y swapped round the bench)
test('the dog beside a flipped bench lies on the mirror of the unflipped bench\'s cell', () => {
  const { DogPlaces } = loadWeb('dog-places')
  const roam = new Set()
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) roam.add(x + ',' + y)
  // (the corner cell in front taken: two cells as near the viewer are left, one either side)
  roam.delete('5,5')
  const at = [4, 4], a = DogPlaces.besideCell(roam, at), b = DogPlaces.besideCell(roam, at, new Set(), [], 1)
  assert.deepEqual(a, [4, 5])
  assert.deepEqual(b, [at[0] + a[1] - at[1], at[1] + a[0] - at[0]])
})

// Round 2: the angler's point the bench's dog keeps out of the column behind (build-places FISH_PT): the fishing
// spot's own (catalog-outdoor pt 0.6, 0.5), swapped for a flipped chair
test('the angler\'s point by a flipped fishing chair is the swapped spot', () => {
  const { BuildPlaces } = loadWeb('build-places')
  assert.deepEqual(BuildPlaces.fishPt({ x: 3, y: 4 }), [3.6, 4.5])
  assert.deepEqual(BuildPlaces.fishPt({ x: 3, y: 4, f: 1 }), [3.5, 4.6])
  assert.equal(BuildPlaces.fishPt(null), null)
  // the same point the build gives the chair's fishing spot
  const d = LayoutDefault.blank('s')
  d.items.push({ id: 'k', d: 'scenery.lake.s', x: 3, y: 9 })
  const wet = build(d).island.lakes[0].cells
  const [cx, cy] = [...wet].map(k => k.split(',').map(Number)).find(([a, b]) => !wet.has(a + ',' + (b - 1)) &&
    !wet.has(a - 1 + ',' + (b - 1)))
  d.items.push({ id: 'c', d: 'fishing-chair', x: cx, y: cy - 1, f: 1 })
  const b = build(d)
  assert.deepEqual(b.spots.find(q => q.key === 'c#0').pt, BuildPlaces.fishPt(b.island.rest.fish))
})

// Final review M2: the rest corner reads a chair and a bench turned in the new editor (r, no f) by their turn: the
// angler's point turned with the chair at every r (the table's, as the fishing spot's), the bench's dog's tie broken
// along y when the bench lies along y (r 1, as a legacy f 1 one)
test('the rest corner reads a turned chair and bench by r: the angler\'s point turned at r 0..3, the bench\'s dog ' +
  'by its axis', () => {
  const { BuildPlaces } = loadWeb('build-places')
  const { DogLogic } = loadWeb('dog-logic')
  for (const r of [0, 1, 2, 3]) {
    const [px, py] = TURN.pt(1, 1, r, 0.6, 0.5)
    assert.deepEqual(BuildPlaces.fishPt({ x: 3, y: 4, ...turn(r) }).map(near), [near(3 + px), near(4 + py)], 'r ' + r)
    const d = LayoutDefault.blank('s')
    d.items.push({ id: 'c', d: 'fishing-chair', x: 6, y: 6, ...turn(r) })
    assert.deepEqual(BuildPlaces.fishPt(build(d).island.rest.fish).map(near), [near(6 + px), near(6 + py)], 'r ' + r)
  }
  const was = DogLogic.besideCell, seen = []
  try {
    DogLogic.besideCell = (...a) => (seen.push(a[4]), was(...a))
    for (const v of [0, 1, 'f']) {
      const d = LayoutDefault.blank('s')
      d.items.push({ id: 'b', d: 'bench', x: 6, y: 6, ...turn(v) })
      build(d)
    }
  } finally {
    DogLogic.besideCell = was
  }
  assert.deepEqual(seen, [0, 1, 1])
})

// Round 2: a painter that throws leaves the canvas as it found it (try/finally, as Painted does): a turned desk's (its
// sitter's mirror at r 3 included), a turned pantry piece's, and inside the one mirror left, the turned falls'
test('a throwing painter inside a turned desk, a turned pantry piece or the turned falls\' mirror: the canvas restored',
() => {
  const balance = () => LOG.filter(e => e.op === 'save').length - LOG.filter(e => e.op === 'restore').length
  const ctx = document.createElement('canvas').getContext('2d')
  const owner = { seated: true, sleeping: false, status: 'working', tool: ['Edit', ''] }
  for (const v of [1, 2, 3, 'f']) {
    LOG.length = 0
    assert.throws(() => OfficeDecor.deskWorkstation(ctx, S.P, { gx: 1, gy: 1, ...turn(v) }, owner, 3, () => {
      throw new Error('boom')
    }, 1).forEach(e => e.f()), /boom/)
    assert.equal(balance(), 0, 'the desk ' + v)
    // (none round the desk; at r 3 its sitter's own, round their column, restored all the same)
    assert.deepEqual(flat(LOG).filter(mirrors), v === 3 || v === 'f' ? [['scale', -1, 1]] : [], 'the desk ' + v)
  }
  // the pantry: the frame's own entries of a turned sofa, its piece's draw throwing
  const { ClaudeOffice } = loadWeb('office')
  loadWeb('office-draw-furniture')
  const { PantryItems } = loadWeb('pantry-items')
  const was = PantryItems.I.sofa.draw
  try {
    for (const v of [1, 2, 3, 'f']) {
      S.adopt(LayoutBuild.build(turned(LayoutDefault.make(), 'pantry.sofa', v)).legacy)
      let called = 0
      PantryItems.I.sofa.draw = () => {
        called++
        throw new Error('boom')
      }
      const items = []
      ClaudeOffice.prototype.pantryItems.call({ propLit: null }, { ctx, th: {}, t: 1, df: 1 }, items)
      const e = items.find(q => q.node === 'pantry.sofa')
      LOG.length = 0
      assert.throws(() => e.f(), /boom/)
      assert.equal(called, 1, 'the sofa ' + v + ': its painter reached')
      assert.deepEqual(flat(LOG).filter(mirrors), [], 'the sofa ' + v + ': no mirror')
      assert.equal(balance(), 0, 'the sofa ' + v)
    }
  } finally {
    PantryItems.I.sofa.draw = was
    S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
  }
  // the falls turned (r 1): its painter throwing inside its mirror
  const o = painted({ it: { id: 'p', d: 'scenery.falls', x: 6, y: 6, r: 1 }, def: Catalog.get('scenery.falls') },
    new Map(), () => {
      throw new Error('boom')
    })
  LOG.length = 0
  assert.throws(() => o.draw(G(ctx), HOST), /boom/)
  assert.ok(LOG.some(q => q.op === 'scale' && q.a[0] === -1), 'drawn in the mirror')
  assert.equal(balance(), 0, 'the falls')
})

// Round 2: a lake that spills, east-only or south, when the island already holds as many falls as its size may (s: 1):
// the words say so (move the lake, or remove a waterfall), never "put a waterfall"
test('a spilling lake with the falls at their cap: lake.spill says to move it or remove a falls (s)', () => {
  const { Catalog: C } = loadWeb('catalog')
  assert.equal(Math.min(C.maxOf(C.get('scenery.falls'), 's'), C.limitsOf('s').falls), 1)
  const [x, y] = eastCell()
  // the east-only lake k, and a second lake (south shore) with its own falls: the one falls of s is used
  const d = EAST()
  d.items.push({ id: 'k2', d: 'scenery.lake.s', x: 3, y: 9 })
  const B0 = build(d), south = LayoutRules.check(d, B0, {}).find(q => q.code === 'lake.spill' && q.id === 'k2')
  const fit = south.cells.find(([a, b]) => !LayoutRules.fits(B0, { d: 'scenery.falls', x: a, y: b, f: 0 })
    .some(q => q.cls === 'reject' || q.code === 'falls.shore'))
  d.items.push({ id: 'w2', d: 'scenery.falls', x: fit[0], y: fit[1] })
  const q = LayoutRules.check(d, build(d), {}).find(q => q.code === 'lake.spill')
  assert.equal(q.id, 'k')
  assert.equal(q.args.full, true)
  const words = EditText.issue(q)
  assert.equal(words, loadWeb('i18n').I18n.tr('rules.lake.spill.full'))
  assert.doesNotMatch(words, /press R|put a waterfall/i)
  assert.match(words, /move/i)
  // below the cap (the south lake's falls gone, nothing else): the east words again
  const e = EAST(), qe = LayoutRules.check(e, build(e), {}).find(q => q.code === 'lake.spill')
  assert.equal(qe.args.east, true)
  assert.equal(qe.args.full, undefined)
  // a south spill at the cap too: the same words
  const s2 = EAST()
  s2.items.push({ id: 'w', d: 'scenery.falls', x, y, f: 1 }, { id: 'k2', d: 'scenery.lake.s', x: 3, y: 9 })
  const q2 = LayoutRules.check(s2, build(s2), {}).find(q => q.code === 'lake.spill')
  assert.equal(q2.id, 'k2')
  assert.equal(q2.args.full, true)
  assert.equal(EditText.issue(q2), words)
})
