// GĐ5 R8 (.superpowers/sdd/2026-11-24-island-builder-gd5-plan/hung-brief.md; the PO: "đồng hồ lệch"): one truth for
// a hung piece's place, its edge, u along it and its mount. It takes [u, u + its length) along its edges (the rules'
// band, layout-rules-shell.js), and its art, its shadow while it is put up (edit-overlay-shell.js), its pick box and
// the outline drawn from it (edit-pick.js) all lie there:
//   (1) every hung kind the builder offers, on a back ('n') and a left ('w') wall, at the start, the middle and the
//       end of a long wall: the art ShellPaint draws (a recording canvas) inside its span and the wall, and centred
//       on it to 1 px; the shadow's and the pick box's middle the span's middle
//   (2) the default's own hung pieces draw where they did (their u less the art's shift, web/mount-side.js artU), and
//       their pick boxes now hold their art too; a document saved with the old default's u takes the new one
//   (3) the wall decor (its art has letters: it is not mirrored) hangs on back walls only: refused on a left wall by
//       the op and while it is put up or moved, a document saved with one there only warned (warn.mountSide)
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
const { artU } = loadWeb('mount-side')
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
  'door.plain': 0.3, 'door.glass': 0.3 }
const PX = 1 / 16, WALL = BuildArt.WALL_Z
const lenOf = def => (def.id.startsWith('door.') ? 1 : Math.max(...def.size))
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
  const t0 = Math.min(...ts) + (DEPTH[d] || 0), t1 = Math.max(...ts)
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
  return { def, u, t0, t1, z0: Math.min(...zs), z1: Math.max(...zs), n: pts.length, pick, lift, box,
    shadow: [Math.min(...shadow), Math.max(...shadow)] }
}

// the kinds the builder offers that hang on an edge (the usage board and the EXIT door are the default's own art, off
// their span as the default draws them: R8 report)
const KINDS = ['clock', 'wall.window', 'wall.books', 'wall.ledges', 'wall.decor', 'wall.window-wide',
  'wall.window-small', 'door.plain', 'door.glass']
const near = (a, b, tol = PX) => Math.abs(a - b) <= tol + 1e-9

test('(1) every hung kind on a back and a left wall, at a long wall\'s start, middle and end: its art inside its' +
  ' span, centred on it, where its shadow and its pick box are', () => {
  const rows = []
  for (const d of KINDS)
    for (const side of ['n', 'w']) {
      if (d === 'wall.decor' && side === 'w') continue // (3)
      const def = Catalog.get(d), len = lenOf(def), L = side === 'n' ? NX : NY
      for (const k of [0, Math.floor((L - len) / 2), L - len]) {
        const at = side === 'n' ? `${X0 + k},${Y0},n` : `${X0},${Y0 + k},w`
        const m = measure(d, at)
        const what = `${d} ${at}`
        assert.ok(m.n > 0, `${what}: drawn`)
        // inside its span (a part standing out into the room from its own start) and on the wall
        assert.ok(m.t0 >= -PX - 1e-9 && m.t1 <= len + PX + 1e-9, `${what}: art ${m.t0}..${m.t1} in 0..${len}`)
        assert.ok(m.z1 <= WALL + 1, `${what}: art up to ${m.z1} px, the wall ${WALL}`)
        assert.ok(m.z0 >= -16 * (DEPTH[d] || 0) - 1, `${what}: art from ${m.z0} px`)
        // its middle the span's, as the shadow's and the pick box's are
        assert.ok(near((m.t0 + m.t1) / 2, len / 2), `${what}: art's middle ${(m.t0 + m.t1) / 2}, the span's ${len / 2}`)
        assert.deepEqual(m.shadow, [0, len], `${what}: the shadow over its span`)
        assert.deepEqual(m.pick, [0, len], `${what}: the pick box over its span`)
        rows.push(d)
      }
    }
  assert.equal(rows.length, (KINDS.length * 2 - 1) * 3)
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
  for (const id of ['clock', 'books', 'window.0', 'ledges']) {
    const it = D.items.find(q => q.id === id), len = lenOf(Catalog.get(it.d))
    const m = measure(it.d, it.at, it.u, only(id))
    assert.ok(near(m.pick[0], it.u, 1e-9) && near(m.pick[1], it.u + len, 1e-9), `${id}: picked over ${m.pick}`)
    assert.ok(m.t0 >= it.u - PX && m.t1 <= it.u + len + PX, `${id}: art ${m.t0}..${m.t1}`)
    assert.ok(near((m.t0 + m.t1) / 2, it.u + len / 2), `${id}: art's middle ${(m.t0 + m.t1) / 2}`)
  }
})

test('(2) a document saved with the old default\'s clock and books takes their new u, once; a built clock is kept',
  () => {
  const D = LayoutDefault.make()
  const old = { ...D, items: [...D.items.map(it => (it.id === 'clock' ? { ...it, u: 0.8 } : it.id === 'books' ?
    { ...it, u: 0.6 } : it)), { id: 'c2', d: 'clock', at: '0,3,w' }] }
  const up = LayoutMigrate.up(old)
  assert.ok(up.doc)
  const u = id => up.doc.items.find(it => it.id === id).u
  assert.deepEqual([u('clock'), u('books'), u('c2')], [0.3, 0.2875, undefined])
  assert.equal(up.doc.items.filter(it => it.d === 'wall.books').length, 1, 'no second row of books')
  assert.equal(LayoutMigrate.up(D).doc, D, 'today\'s default untouched')
  assert.equal(LayoutMigrate.up(up.doc).doc, up.doc, 'runs once')
})

test('(3) the wall decor hangs on back walls only: refused on a left wall, a saved one there only warned', () => {
  const doc = office([])
  // the op
  assert.ok(LayoutOps.addMount(doc, { d: 'wall.decor', at: `${X0 + 2},${Y0},n` }).id)
  assert.throws(() => LayoutOps.addMount(doc, { d: 'wall.decor', at: `${X0},${Y0 + 2},w` }), /mount\.side/)
  const { doc: on, id } = LayoutOps.addMount(doc, { d: 'wall.decor', at: `${X0 + 2},${Y0},n` })
  assert.throws(() => LayoutOps.moveMount(on, id, `${X0},${Y0 + 2},w`), /mount\.side/)
  // while it is put up or dragged there: red, why 'side'
  const built = LayoutBuild.build(doc, { own: true })
  const left = LayoutRules.fitsShell(built, { kind: 'mount', d: 'wall.decor', at: `${X0},${Y0 + 2},w`, u: 0 })
  assert.deepEqual(left.map(q => [q.code, q.cls, q.args && q.args.why]), [['fit.mount', 'reject', 'side']])
  assert.deepEqual(LayoutRules.fitsShell(built, { kind: 'mount', d: 'wall.decor', at: `${X0 + 2},${Y0},n`, u: 0 }),
    [])
  // a document saved with one on a left wall: a warning, no reject
  const saved = office([{ id: 'dec', d: 'wall.decor', at: `${X0},${Y0 + 2},w` }])
  const issues = LayoutRules.check(saved, LayoutBuild.build(saved, { own: true }), {})
  assert.deepEqual(issues.filter(q => q.cls === 'reject'), [])
  assert.deepEqual(issues.filter(q => q.code === 'warn.mountSide').map(q => [q.cls, q.id]), [['warn', 'dec']])
  // and drawn as it was (its art from u, not moved along as on a back wall)
  assert.equal(artU('wall.decor', 0, 'w'), 0)
  assert.equal(artU('wall.decor', 0, 'n'), 0.09375)
  // its words, in each table
  const { I18n } = loadWeb('i18n')
  const { EditText } = loadWeb('edit-text')
  const w = issues.find(q => q.code === 'warn.mountSide')
  for (const [lang, want] of [['en', 'This piece hangs only on a back wall'],
    ['vi', 'Tranh này chỉ treo được ở tường sau']]) {
    I18n.setLang(lang, { persist: false })
    assert.equal(EditText.issue(w), want, lang)
    assert.equal(EditText.issue(left[0]), want, lang)
  }
})
