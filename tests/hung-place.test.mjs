// GĐ5 R8 (.superpowers/sdd/2026-11-24-island-builder-gd5-plan/hung-brief.md; the PO: "đồng hồ lệch"): one truth for
// a hung piece's place, its edge, u along it and its mount. It takes [u, u + its length) along its edges (the rules'
// band, layout-rules-shell.js), and its art, its shadow while it is put up (edit-overlay-shell.js), its pick box and
// the outline drawn from it (edit-pick.js) all lie there:
//   (1) every hung kind the builder offers, on a back ('n') and a left ('w') wall, at the start, the middle and the
//       end of a long wall: the art ShellPaint draws (a recording canvas) inside its span and the wall, and centred
//       on it to 1 px; the shadow's and the pick box's middle the span's middle
//   (2) the default's own hung pieces draw where they did (their u less the art's shift, web/mount-side.js artU), and
//       their pick boxes now hold their art too; a document saved with the old default's u takes the new one
//   (3) the wall decor hangs on a left wall too (4-dir rotation spec §3: its letters drawn readable on either wall,
//       never mirrored; it was back walls only in GĐ5 R8): taken there by the op and while it is put up or moved, a
//       document saved with one there not warned, its ghost offered a left wall; no hung kind is one-sided now
// Fix round 1 (hung-review.md, the PO's rulings): every hung kind of the catalogue is measured (a new one too, or this
// fails); the spans come from one function (web/mount-side.js spanOf); the shifts from the art each painter draws
// (ART), checked against what it draws; the EXIT door's leaf on its opening; the usage board's mount and span its
// art's, the default passing check() with its board against its glass ledges (LEAN).
// Along a wall, a point's screen x gives how far along it is (t, in cells); a part standing out into the room (a
// sill, a shelf, a door's mat) is drawn that much nearer the wall's start (and 16 px a cell lower), so its span's
// start is read DEPTH later.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { recordingCanvas } from './scene-oplog.mjs'

globalThis.ReactDOM ??= { createRoot: () => ({ render() {} }) }
globalThis.document.getElementById ??= () => ({})
loadWeb('office')
loadWeb('office-draw-fixtures')
loadWeb('decor-wall')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutOps } = loadWeb('layout-ops')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutMigrate } = loadWeb('layout-migrate')
const { ShellPaint } = loadWeb('shell-paint')
const { EditPick } = loadWeb('edit-pick')
const { EditOverlayShell } = loadWeb('edit-overlay-shell')
const { Catalog } = loadWeb('catalog')
const { themeAt } = loadWeb('office-themes')
const { ART, MOUNT_ART, artU, sideOk, spanLen, spanOf } = loadWeb('mount-side')
const { BuildArt } = loadWeb('build-art')
const S = loadWeb('office-scene')

// the office: a raised floor NX x NY with a back wall along its north edge and a left wall along its west one
const X0 = 26, Y0 = -1, NX = 14, NY = 10
function office(items, walls = null) {
  const d = LayoutDefault.blank('m')
  for (let y = Y0; y < Y0 + NY; y++) d.floors.push({ y, x: X0, n: NX, st: 'wood-light', lv: 1 })
  d.walls.push(...(walls || [{ e: `${X0},${Y0},n`, n: NX, k: 'wall', st: 'white' },
    { e: `${X0},${Y0},w`, n: NY, k: 'wall', st: 'white' }]))
  d.items.push(...items)
  return d
}
// the walls with edge `at` opened for a door
function doorWalls(at) {
  const [x, y, side] = at.split(','), n = side === 'n', k = n ? +x - X0 : +y - Y0, L = n ? NX : NY
  const W = (a, len, more = {}) => ({ e: n ? `${X0 + a},${Y0},n` : `${X0},${Y0 + a},w`, n: len, k: 'wall', st: 'white',
    ...more })
  const other = n ? { e: `${X0},${Y0},w`, n: NY, k: 'wall', st: 'white' } : { e: `${X0},${Y0},n`, n: NX, k: 'wall',
    st: 'white' }
  return [other, W(0, k), W(k, 1, { open: 'door' }), ...(L - k - 1 ? [W(k + 1, L - k - 1)] : [])]
}

// Every paint call's points (moveTo, lineTo, fillRect's corners, an ellipse round its rim) with the transform folded
// in, ShellPaint drawing only the hung pieces and the doors of the built (the walls left out), at scale 1.
const RIM = Array.from({ length: 32 }, (_, i) => [Math.cos((i * Math.PI) / 16), Math.sin((i * Math.PI) / 16)])
function artPoints(built) {
  const p = ShellPaint.plan(built)
  p.all = { ...p.all, lines: [], other: [] }
  const pts = []
  const tap = {
    put(s, m) {
      const op = s.slice(0, s.indexOf('('))
      const a = s.slice(op.length + 1, s.indexOf(')')).split(',').map(Number)
      const T = (x, y) => pts.push([m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]])
      if (op === 'moveTo' || op === 'lineTo') T(a[0], a[1])
      else if (op === 'fillRect') (T(a[0], a[1]), T(a[0] + a[2], a[1] + a[3]))
      else if (op === 'ellipse') for (const [c, s1] of RIM) T(a[0] + c * a[2], a[1] + s1 * a[3])
      else if (op === 'arc') for (const [c, s1] of RIM) T(a[0] + c * a[2], a[1] + s1 * a[2])
      else if (op === 'drawImage') throw new Error('a sprite: measure without SPRITES')
    },
    wipe() {},
  }
  const cv = recordingCanvas(null, tap)
  cv.width = 4000
  cv.height = 3000
  const host = { k: 1, snowShown: 0, xmasWallLights() {}, dressWalls() {}, usagePlan: true, usage: [], env: null }
  // (t 5: a window's clouds inside its pane; at 0 one starts 8 px off it, as it drifts in)
  const G = { ctx: cv.getContext('2d'), th: themeAt(10), df: 1, t: 5, look: null, built }
  ShellPaint.strip(G, null, { band: [-Infinity, Infinity], hide: true, cut: false, host, built })
  return pts
}
// screen (X, Y) as [t along the edge from its start, z up the wall from its floor] (a point on the wall's face)
function onWall(X, Y, x, y, side, lift) {
  const c = (X - S.OX) / 16, t = side === 'n' ? c - x + y : x - y - c
  return [t, S.OY + (x + y + t) * 8 - lift - Y]
}
// how far the part nearest the wall's start stands out into the room (cells)
const DEPTH = { 'wall.window': 0.3, 'wall.books': 0.28, 'wall.window-wide': 0.2, 'wall.window-small': 0.2,
  'door.plain': 0.3, 'door.glass': 0.3, aircon: 0.5, // (the air conditioner: its unit 0.36 and its breeze, 0.5)
  'shinden.shitomido': 0.5625, // (the Shinden shutter: its upper panel propped open half a cell into the room)
  'shinden.shoji-door': 0.16 } // (the shoji's frame, as deep as its painter's turn() box)
// how far under its floor a piece's art reaches besides its depth: the usage board's drop shadow, 4 px under its frame
const DROP = { 'usage-board': 5 }
const PX = 1 / 16, WALL = BuildArt.WALL_Z
// the art's span along its edge and its height, the shadow's and the pick box's middles along it, in cells from at
function measure(d, at, u = 0, doc = null) {
  const def = Catalog.get(d), id = 'h'
  const it = u ? { id, d, at, u } : { id, d, at }
  doc = doc || office([it], d.startsWith('door.') ? doorWalls(at) : null)
  const built = LayoutBuild.build(doc, { own: true })
  S.adopt(built.legacy)
  const [x, y, side] = at.split(',').map((v, i) => (i < 2 ? +v : v))
  const lift = built.shell.edgeLv(x, y, side) >= 1 ? S.FLOOR_Z : 0
  const pts = artPoints(built).map(([X, Y]) => onWall(X, Y, x, y, side, lift))
  const ts = pts.map(q => q[0]), zs = pts.map(q => q[1])
  const t0 = Math.min(...ts) + (DEPTH[d] || 0), t1 = Math.max(...ts), raw = Math.min(...ts)
  // the pick box (the outline): its face on the wall's line, from its start
  const box = new Float64Array(8)
  assert.ok(EditPick.box(built, doc.items.find(q => q.at === at && q.d === d).id, box), `${d} ${at}: a box`)
  const pick = side === 'n' ? [box[0] - x, box[2] - x] : [box[1] - y, box[3] - y]
  // the shadow while one is put up there: its quad's two ends along the wall
  const moves = []
  const ctx = new Proxy({}, { get: (t, k) => (k === 'moveTo' || k === 'lineTo' ? (a, b) => moves.push([a, b]) :
    t[k] || (() => {})), set: (t, k, v) => ((t[k] = v), true) })
  EditOverlayShell.draw(ctx, { built, tool: 'place', placing: { at, d, ok: true } }, EditPick.raisedOf(built))
  const shadow = moves.slice(0, 4).map(([X, Y]) => onWall(X, Y, x, y, side, lift)[0])
  return { def, u, t0, t1, raw, z0: Math.min(...zs), z1: Math.max(...zs), n: pts.length, pick, lift, box, built,
    shadow: [Math.min(...shadow), Math.max(...shadow)] }
}

// every kind the catalogue hangs on an edge (layer mount, placeable, not standing on cells), but the EXIT door: its art
// (the leaf, its mat and the EXIT sign over it) is wider than its one-edge opening; its own test below
const OWN_TEST = new Set(['door.exit'])
const HUNG = Catalog.all().filter(def => def.layer === 'mount' && !def.onCells && Catalog.placeable(def))
const KINDS = HUNG.map(def => def.id).filter(id => !OWN_TEST.has(id))
const near = (a, b, tol = PX) => Math.abs(a - b) <= tol + 1e-9

test('(1) every hung kind on a back and a left wall, at a long wall\'s start, middle and end: its art inside its' +
  ' span, centred on it, where its shadow and its pick box are', () => {
  const rows = []
  for (const d of KINDS)
    for (const side of ['n', 'w']) {
      if (d === 'wall.decor' && side === 'w') continue // (3)
      const def = Catalog.get(d), len = spanLen(def), L = side === 'n' ? NX : NY, [a0, a1] = spanOf(def, 0)
      for (const k of [0, Math.floor((L - len) / 2), L - len]) {
        const at = side === 'n' ? `${X0 + k},${Y0},n` : `${X0},${Y0 + k},w`
        const m = measure(d, at)
        const what = `${d} ${at}`
        assert.ok(m.n > 0, `${what}: drawn`)
        // inside its span (a part standing out into the room from its own start) and on the wall
        assert.ok(m.t0 >= a0 - PX - 1e-9 && m.t1 <= a1 + PX + 1e-9, `${what}: art ${m.t0}..${m.t1} in ${a0}..${a1}`)
        assert.ok(m.z1 <= WALL + 1, `${what}: art up to ${m.z1} px, the wall ${WALL}`)
        assert.ok(m.z0 >= -16 * (DEPTH[d] || 0) - (DROP[d] || 0) - 1, `${what}: art from ${m.z0} px`)
        // its middle the span's, as the shadow's and the pick box's are
        assert.ok(near((m.t0 + m.t1) / 2, (a0 + a1) / 2), `${what}: art's middle ${(m.t0 + m.t1) / 2}`)
        assert.deepEqual(m.shadow, [a0, a1], `${what}: the shadow over its span`)
        assert.deepEqual(m.pick, [a0, a1], `${what}: the pick box over its span`)
        // the art drawn as ART says (its painter's numbers): where it starts and ends, to a px
        if (ART[d] && !(d === 'wall.decor' && side === 'w')) {
          const sh = MOUNT_ART[d] || 0, [, s0, s1] = ART[d]
          assert.ok(near(m.raw + (DEPTH[d] || 0), s0 + sh, PX + 1e-9) && near(m.t1, s1 + sh, PX + 1e-9),
            `${what}: art ${m.raw}..${m.t1}, ART ${s0 + sh}..${s1 + sh}`)
        }
        rows.push(d)
      }
    }
  assert.equal(rows.length, (KINDS.length * 2 - 1) * 3)
  // (the catalogue's hung kinds, all of them: a new one is measured too)
  for (const id of ['clock', 'usage-board', 'wall.window', 'wall.decor', 'door.plain', 'door.glass', 'wall.window-wide',
    'wall.window-small', 'wall.ledges', 'wall.books']) assert.ok(KINDS.includes(id), id)
  assert.equal(KINDS.length + OWN_TEST.size, HUNG.length)
})

test('(1) the clock, the PO\'s case: its face in the middle of its edge and of its mount, on both walls', () => {
  const M = Catalog.get('clock').mount
  for (const at of [`${X0 + 3},${Y0},n`, `${X0},${Y0 + 3},w`]) {
    const m = measure('clock', at)
    assert.equal((m.t0 + m.t1) / 2, 0.5, at)
    assert.ok(near((m.z0 + m.z1) / 2, (M[0] + M[1]) / 2, 1), `${at}: the face's middle ${(m.z0 + m.z1) / 2} px up`)
    // the box it is picked by, and outlined: [x, x + 1) along the edge, its mount up from the wall's floor
    assert.equal(m.box[4], m.lift + M[0])
  }
})

test('(2) the default\'s hung pieces draw where they did, and their pick boxes hold their art', () => {
  const D = LayoutDefault.make()
  const u = id => D.items.find(it => it.id === id).u
  // today's places, from the art's point: the clock's face at 12.8, the books' row from 9.6 (web/office-places.js)
  assert.equal(12 + artU('clock', u('clock')), 12.8)
  assert.equal(9 + artU('wall.books', u('books')), 9.6)
  for (const id of ['window.0', 'window.1', 'window.2', 'window.3', 'ledges'])
    assert.equal(artU(D.items.find(it => it.id === id).d, u(id)), u(id), id)
  // each one's art within its pick box's span (the default's own pieces, alone on the default's walls)
  const only = id => ({ ...D, items: D.items.filter(it => it.id === id || !it.at) })
  for (const id of ['clock', 'books', 'window.0', 'ledges', 'board']) {
    const it = D.items.find(q => q.id === id), [a0, a1] = spanOf(Catalog.get(it.d), it.u || 0)
    const m = measure(it.d, it.at, it.u, only(id))
    assert.ok(near(m.pick[0], a0, 1e-9) && near(m.pick[1], a1, 1e-9), `${id}: picked over ${m.pick}`)
    assert.ok(m.t0 >= a0 - PX && m.t1 <= a1 + PX, `${id}: art ${m.t0}..${m.t1}`)
    assert.ok(near((m.t0 + m.t1) / 2, (a0 + a1) / 2), `${id}: art's middle ${(m.t0 + m.t1) / 2}`)
  }
})

test('(2) the usage board: its mount and span its art\'s (z 2..50, from 2 px before u); the default with its board' +
  ' against its glass ledges passes check() with no reject, and nothing else may cross the board', () => {
  const def = Catalog.get('usage-board')
  assert.deepEqual(def.mount, [2, 50])
  const m = measure('usage-board', `${X0},${Y0 + 2},w`)
  assert.ok(near(m.z1, def.mount[1], 1), `its top ${m.z1} px`)
  assert.deepEqual(m.pick, [-0.125, 4.875])
  assert.equal(m.box[4], m.lift + def.mount[0])
  const D = LayoutDefault.make(), built = LayoutBuild.build(D, { own: true })
  assert.deepEqual(LayoutRules.check(D, built, {}).filter(q => q.cls === 'reject').map(q => [q.code, q.id]), [])
  // the default's board and ledges cross (the exception is needed, and narrow): a clock hung in the board's band
  // is refused
  const ledges = D.items.find(it => it.id === 'ledges')
  assert.ok(ledges.at === '0,1,w' && spanOf(Catalog.get('wall.ledges'), ledges.u)[0] < 4.875)
  const over = LayoutRules.fitsShell(built, { kind: 'mount', d: 'clock', at: '0,2,w', u: 0 })
  assert.ok(over.some(q => q.code === 'fit.mount' && q.args.why === 'overlap' && q.args.with === 'board'),
    JSON.stringify(over))
})

// Fix round 2 (the PO: the default's EXIT keeps its old look): the default's EXIT is laid out with u -0.5, its span the
// half edges either side of its opening's start corner, where its leaf has always stood and people step out; one
// moved in Build lands with no u, its leaf on its opening's middle. Either way its leaf and mat stand on its span's
// middle.
test('(2) the EXIT door: its leaf and mat on its span\'s middle, the default\'s where it always was, one moved in' +
  ' Build on its opening', () => {
  const S2 = S, { ShellPaint: SP } = { ShellPaint }
  const leafAt = (doc, id) => {
    const built = LayoutBuild.build(doc, { own: true })
    S2.adopt(built.legacy)
    const p = SP.plan(built), it = built.byId.get(id).it, [x, y, side] = it.at.split(',')
    const q = p.doors.find(d => d.at0 === it.at)
    // its kit's point, then the leaf's middle OFFICE_PLACES.exitLeaf along: in cells along the edge from its start
    const lift = built.shell.edgeLv(+x, +y, side) >= 1 ? S2.FLOOR_Z : 0
    const [t] = onWall(q.at[0], q.at[1], +x, +y, side, lift)
    const mat = p.floor.mats[0].box
    return { leaf: t + loadWeb('office-places').OFFICE_PLACES.exitLeaf, mat: side === 'n' ? (mat[0] + mat[2]) / 2 - +x
      : (mat[1] + mat[3]) / 2 - +y }
  }
  const D = LayoutDefault.make()
  assert.equal(D.items.find(it => it.id === 'exit').u, -0.5)
  assert.deepEqual(leafAt(D, 'exit'), { leaf: 0, mat: 0 }, 'the default\'s: on its opening\'s start corner, as ever')
  assert.deepEqual(spanOf(Catalog.get('door.exit'), -0.5), [-0.5, 0.5], 'its span round it')
  // the way people leave and arrive by: the edge's start corner, 0.9 of a tile outside, the same cell (0, 7)
  const B = LayoutBuild.build(D, {})
  assert.deepEqual([B.legacy.DOOR.tile, B.legacy.DOOR.pt], [[0, 7], [-0.9, 7]])
  const moved = LayoutOps.moveMount(D, 'exit', '0,5,w')
  assert.deepEqual(leafAt(moved, 'exit'), { leaf: 0.5, mat: 0.5 }, 'moved in Build')
  // its ghost (painted at its origin): the opening's middle too
  const def = Catalog.get('door.exit')
  assert.equal(artU('door.exit', 0, 'w'), (ART['door.exit'][1] + ART['door.exit'][2]) / 2 + 0.5)
  assert.equal(spanLen(def), 1)
})

test('(2) a document saved with the old default\'s clock and books takes their new u, once; a built clock is kept',
  () => {
  const D = LayoutDefault.make()
  // (a user's own clocks on the default's clock's edge: one put up in Build, one written with the old default's u;
  // neither is the default's, so neither is touched: review M2, M3)
  const old = { ...D, items: [...D.items.map(it => (it.id === 'clock' ? { ...it, u: 0.8 } : it.id === 'books' ?
    { ...it, u: 0.6 } : it)), { id: 'c2', d: 'clock', at: '0,12,w' }, { id: 'i7', d: 'clock', at: '0,12,w', u: 0.8 },
  { id: 'b2', d: 'wall.books', at: '0,9,w', u: 0.6 }] }
  // (the old default's EXIT: no u; fix round 2)
  old.items = old.items.map(it => (it.id === 'exit' ? { id: it.id, d: it.d, at: it.at } : it))
  const up = LayoutMigrate.up(old)
  assert.ok(up.doc)
  const u = id => up.doc.items.find(it => it.id === id).u
  assert.deepEqual([u('clock'), u('books'), u('c2'), u('i7'), u('b2'), u('exit')],
    [0.3, 0.2875, undefined, 0.8, 0.6, -0.5])
  assert.equal(up.doc.items.filter(it => it.d === 'wall.books').length, 2, 'no third row of books')
  assert.equal(LayoutMigrate.up(D).doc, D, 'today\'s default untouched')
  assert.equal(LayoutMigrate.up(up.doc).doc, up.doc, 'runs once')
  // the schema takes a door's u from -0.5 (the default's EXIT), any other piece's from 0
  const { LayoutSchema } = loadWeb('layout-schema')
  assert.ok(LayoutSchema.clean(D).ok, 'the default, its EXIT at u -0.5')
  const bad = { ...D, items: D.items.map(it => (it.id === 'clock' ? { ...it, u: -0.5 } : it)) }
  assert.equal(LayoutSchema.clean(bad).ok, false, 'a clock at u -0.5')
})

test('(3) the wall decor hangs on a left wall too (spec §3, readable text): taken there, a saved one not warned', () => {
  const doc = office([])
  // the op: on a back wall and on a left one
  assert.ok(LayoutOps.addMount(doc, { d: 'wall.decor', at: `${X0 + 2},${Y0},n` }).id)
  const onLeft = LayoutOps.addMount(doc, { d: 'wall.decor', at: `${X0},${Y0 + 2},w` })
  assert.equal(onLeft.doc.items.find(it => it.id === onLeft.id).at, `${X0},${Y0 + 2},w`)
  // moved from a back wall to a left one and back
  const { doc: on, id } = LayoutOps.addMount(doc, { d: 'wall.decor', at: `${X0 + 2},${Y0},n` })
  const moved = LayoutOps.moveMount(on, id, `${X0},${Y0 + 2},w`)
  assert.equal(moved.items.find(it => it.id === id).at, `${X0},${Y0 + 2},w`)
  assert.equal(LayoutOps.moveMount(moved, id, `${X0 + 4},${Y0},n`).items.find(it => it.id === id).at,
    `${X0 + 4},${Y0},n`)
  // while it is put up or dragged there: no red on either wall
  const built = LayoutBuild.build(doc, { own: true })
  assert.deepEqual(LayoutRules.fitsShell(built, { kind: 'mount', d: 'wall.decor', at: `${X0},${Y0 + 2},w`, u: 0 }),
    [])
  assert.deepEqual(LayoutRules.fitsShell(built, { kind: 'mount', d: 'wall.decor', at: `${X0 + 2},${Y0},n`, u: 0 }),
    [])
  // a document saved with one on a left wall: no reject, no warn.mountSide
  const saved = office([{ id: 'dec', d: 'wall.decor', at: `${X0},${Y0 + 2},w` }])
  const issues = LayoutRules.check(saved, LayoutBuild.build(saved, { own: true }), {})
  assert.deepEqual(issues.filter(q => q.cls === 'reject'), [])
  assert.deepEqual(issues.filter(q => q.code === 'warn.mountSide' || q.code === 'fit.mount'), [])
  // no hung kind of the catalogue is one-sided any more: each is taken by the op on a left and a back wall alike
  for (const def of HUNG) {
    assert.ok(sideOk(def.id, 'n') && sideOk(def.id, 'w'), `${def.id} hangs on both walls`)
    if (OWN_TEST.has(def.id)) continue
    // (a door by its own op, on a wall with no door yet)
    for (const at of [`${X0},${Y0 + 2},w`, `${X0 + 2},${Y0},n`])
      assert.ok((def.id.startsWith('door.') ? LayoutOps.addDoor : LayoutOps.addMount)(doc, { d: def.id, at }).id,
        `${def.id} at ${at}`)
  }
  // its ghost offered on a left wall's face as on a back wall's: the pointer there gives the decor that edge, as a window
  const { OX, OY, LW, LH } = built.frame
  const view = { k: 2, OX, OY, LW, LH, cam: { z: 1, tx: 0, ty: 0 }, rect: { left: 0, top: 0, width: LW * 2 } }
  for (const k of [1, 3, 5]) {
    const pt = EditPick.tileToScreen(X0, Y0 + k + 0.5, EditPick.FLOOR + 40, view)
    const win = EditPick.screenToWallEdge(...pt, view, built, Catalog.get('wall.window'))
    assert.equal(win && win.e, `${X0},${Y0 + k},w`, `a window at ${k}`)
    const dec = EditPick.screenToWallEdge(...pt, view, built, Catalog.get('wall.decor'))
    assert.equal(dec && dec.e, `${X0},${Y0 + k},w`, `the decor at ${k}`)
    // and on a back wall's face, its edge
    const bp = EditPick.tileToScreen(X0 + k + 0.5, Y0, EditPick.FLOOR + 40, view)
    assert.equal(EditPick.screenToWallEdge(...bp, view, built, Catalog.get('wall.decor')).e, `${X0 + k},${Y0},n`)
  }
  // and drawn with its art's shift on either wall (as every two-wall piece: (1) measures it there)
  assert.equal(artU('wall.decor', 0, 'w'), 0.09375)
  assert.equal(artU('wall.decor', 0, 'n'), 0.09375)
  // the rule's words stay for a one-sided piece (the op's mount.side, the rule's why 'side', warn.mountSide)
  const { I18n } = loadWeb('i18n')
  const { EditText } = loadWeb('edit-text')
  for (const [lang, want] of [['en', 'This piece hangs only on a back wall'],
    ['vi', 'Tranh này chỉ treo được ở tường sau']]) {
    I18n.setLang(lang, { persist: false })
    assert.equal(EditText.issue({ code: 'warn.mountSide', cls: 'warn', id: 'dec' }), want, lang)
    assert.equal(EditText.issue({ code: 'fit.mount', cls: 'reject', args: { why: 'side' } }), want, lang)
    assert.equal(EditText.op('mount.side'), want, lang)
  }
})
