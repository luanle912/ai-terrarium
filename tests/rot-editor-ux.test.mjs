// The builder's 4-direction rotation UX (docs/specs/2026-12-05-asset-4dir-rotation-design.md §1, §2, §4.4, §5;
// plan Task 9): R turns the ghost or the selection clockwise (step +1), Shift+R counter-clockwise (step -1), through
// Rot.next and LayoutOps.rotateItems; what is written carries r (omitted at 0) and no legacy f (a 2-way kit piece:
// f, as rotateItems writes it); undo and redo give back the exact r / f before. A piece that does not turn (rot 1)
// says rotate.none. The item panel: rotate CW / CCW buttons and the direction (SW / NW / NE / SE, localized), off
// with the rotate.none word for a rot 1 piece. The overlay's arrow (web/edit-overlay-dir.js) points along
// Rot.frontVec(r, def.face0) on the ghost and on each selected piece, a double-headed axis for a rot 2 piece with no
// front (face0 null), nothing for rot 1; drawing it allocates nothing.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from 'node:inspector/promises'
import { loadWeb, readWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

loadI18n('en')
globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })
const nop = new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4) : nop),
  apply: () => nop,
  set: () => true,
})
globalThis.document ??= {
  documentElement: {},
  addEventListener() {},
  createElement: () => ({ width: 0, height: 0, getContext: () => nop }),
}

const { I18n } = loadWeb('i18n')
const { ClaudeOffice } = loadWeb('office')
loadWeb('office-build-input')
const { EditState } = loadWeb('edit-state')
const { EditKeys } = loadWeb('edit-keys')
const { EditProps } = loadWeb('edit-props')
const { EditText } = loadWeb('edit-text')
const { EditUi } = loadWeb('edit-ui')
const { EditPick } = loadWeb('edit-pick')
const { EditOverlayDir } = loadWeb('edit-overlay-dir')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutOps } = loadWeb('layout-ops')
const { Catalog } = loadWeb('catalog')
const { Rot } = loadWeb('rot')

const BASE = LayoutDefault.make()
const BUILT = LayoutBuild.build(BASE)
const rebuild = () => ({ built: BUILT, issues: [] })
// (fits: every cell fits, so the reducer alone is under test)
const start = (base = BASE, fits = () => []) => EditState.init({ base, baseRev: 0, rebuild, fits })
const run = (s, ...actions) => actions.reduce(EditState.reduce, s)
const T = (x, y) => ({ x, y, z: 0 })
const item = (doc, id) => doc.items.find(it => it.id === id)
const CW = { type: 'rotate', step: 1 },
  CCW = { type: 'rotate', step: -1 }

const nodes = (el, pred, out = []) => {
  if (!el || typeof el !== 'object') return out
  if (Array.isArray(el)) return (el.forEach(n => nodes(n, pred, out)), out)
  if (el.props && pred(el.props)) out.push(el)
  ;(el.kids || []).forEach(n => nodes(n, pred, out))
  return out
}
const texts = el => nodes(el, () => true).flatMap(n => n.kids.filter(k => typeof k === 'string')).join(' ')
const panelHost = s => ({ building: true, agents: [], edit: s, buildDo() {}, buildUi() {}, leaveBuild() {} })

// ---- the keys ----
test('EditKeys.rotate: r is clockwise (step 1), Shift+R counter-clockwise (step -1); a modifier or another key: null', () => {
  assert.deepEqual(EditKeys.rotate({ key: 'r' }), CW)
  assert.deepEqual(EditKeys.rotate({ key: 'R', shiftKey: true }), CCW)
  assert.deepEqual(EditKeys.rotate({ key: 'r', shiftKey: true }), CCW)
  assert.equal(EditKeys.rotate({ key: 'r', ctrlKey: true }), null)
  assert.equal(EditKeys.rotate({ key: 'r', metaKey: true }), null)
  assert.equal(EditKeys.rotate({ key: 'r', altKey: true }), null)
  assert.equal(EditKeys.rotate({ key: 't' }), null)
})

test('the page: R hands the builder rotate +1, Shift+R rotate -1', () => {
  const done = []
  const o = Object.assign(Object.create(ClaudeOffice.prototype), {
    building: true,
    edit: { tool: 'select' },
    buildDo: a => done.push(a),
    buildHeld: () => false,
    buildCursor() {},
  })
  const key = (k, more = {}) =>
    o.buildKey({ key: k, target: { tagName: 'DIV', closest: () => null }, preventDefault() {}, ...more }, true)
  key('r')
  key('R', { shiftKey: true })
  assert.deepEqual(done, [CW, CCW])
})

// ---- the ghost ----
test('the ghost: R turns a 4-way piece 0 → 1 → 2 → 3 → 0, Shift+R back; a 2-way one 0 ↔ 1; nothing put down', () => {
  let s = run(start(), { type: 'pick', d: 'desk' })
  assert.equal(s.placing.r, 0)
  assert.equal('f' in s.placing, false, 'the ghost carries r, not f')
  const seen = []
  for (let i = 0; i < 4; i++) seen.push((s = run(s, CW)).placing.r)
  assert.deepEqual(seen, [1, 2, 3, 0])
  assert.equal(run(s, CCW).placing.r, 3)
  assert.equal(run(s, CCW, CCW).placing.r, 2)
  assert.equal(s.past.length, 0, 'nothing put down')
  let b = run(start(), { type: 'pick', d: 'bench' })
  assert.deepEqual([run(b, CW).placing.r, run(b, CW, CW).placing.r, run(b, CCW).placing.r], [1, 0, 1])
})

test('the ghost is checked turned: fits is asked with its r', () => {
  const asked = []
  let s = run(start(BASE, (b, cand) => (asked.push(cand), [])), { type: 'pick', d: 'pantry.sofa' })
  s = run(s, { type: 'move', tile: T(3, -6) }, CW, CW)
  assert.equal(s.placing.ok, true)
  assert.deepEqual(asked.at(-1), { d: 'pantry.sofa', x: 3, y: -6, r: 2 })
})

test('a piece that does not turn (rot 1): rotate.none, said in the status line; the ghost stays as it was', () => {
  let s = run(start(), { type: 'pick', d: 'tree' })
  const r = run(s, CW)
  assert.equal(r.status && r.status.code, 'rotate.none')
  assert.equal(r.placing.r, 0)
  assert.equal(EditText.op(r.status.code), I18n.tr('build.rotate.none'))
  assert.equal(run(r, CCW), r, 'said once: the same state again')
  // a hung piece (r is always 0: it faces its wall)
  assert.equal(run(start(), { type: 'pick', d: 'clock' }, CW).status.code, 'rotate.none')
})

test('a turned ghost is put down with r (0 omitted), no f; a 2-way kit piece (the stairs) with f as rotateItems writes', () => {
  let s = run(start(), { type: 'pick', d: 'desk' }, CW, CW, CW, { type: 'move', tile: T(3, -6) })
  s = run(s, { type: 'down', tile: T(3, -6) })
  const add = s.draft.items.at(-1)
  assert.equal(add.d, 'desk')
  assert.equal(add.r, 3)
  assert.equal('f' in add, false)
  s = run(s, CW, { type: 'move', tile: T(3, -10) }, { type: 'down', tile: T(3, -10) })
  const zero = s.draft.items.at(-1)
  assert.equal('r' in zero || 'f' in zero, false, 'r 0 omitted')
  // the stairs: a ghost turned once is written as LayoutOps.rotateItems writes a turned one (f: 1)
  let k = run(start(), { type: 'pick', d: 'stairs' }, { type: 'move', tile: T(3, -6) })
  k = run(k, { type: 'rotate', step: k.placing.r ? -1 : 1 })
  assert.equal(k.placing.r, 1)
  k = run(k, { type: 'down', tile: T(3, -6) })
  const st = k.draft.items.at(-1),
    viaOps = LayoutOps.rotateItems({ ...BASE, items: [{ id: 'a', d: 'stairs', x: 3, y: -6 }] }, ['a'], 1).items[0]
  assert.deepEqual([st.f, st.r], [viaOps.f, viaOps.r])
  assert.equal(Rot.of(st, Catalog.get('stairs')), 1)
})

// ---- the selection ----
test('the selection: R is one command turning it CW, Shift+R CCW; undo and redo give back the exact r', () => {
  let s = run(start(), { type: 'select', ids: ['desk.0'] })
  const a = run(s, CW)
  assert.equal(a.past.length, 1)
  assert.equal(item(a.draft, 'desk.0').r, 1)
  assert.equal('f' in item(a.draft, 'desk.0'), false)
  const b = run(s, CCW)
  assert.equal(item(b.draft, 'desk.0').r, 3)
  const four = run(s, CW, CW, CW, CW)
  assert.equal('r' in item(four.draft, 'desk.0'), false, 'four turns: r 0, omitted')
  assert.equal(four.past.length, 4)
  const u = run(a, { type: 'undo' })
  assert.equal(u.draft, BASE, 'undo: the draft before, exactly')
  const re = run(u, { type: 'redo' })
  assert.equal(re.draft, a.draft, 'redo: the turned one, exactly')
  assert.deepEqual(re.sel, ['desk.0'])
})

test('a legacy f: 1 piece turned: r written, f dropped; undo gives the f back exactly', () => {
  const L = { ...BASE, items: BASE.items.map(it => (it.id === 'desk.0' ? { ...it, f: 1 } : it)) }
  assert.equal(Rot.of(item(L, 'desk.0'), Catalog.get('desk')), 3)
  let s = run(start(L), { type: 'select', ids: ['desk.0'] })
  const cw = run(s, CW)
  assert.deepEqual([item(cw.draft, 'desk.0').r, item(cw.draft, 'desk.0').f], [undefined, undefined], '3 + 1 = 0')
  const ccw = run(s, CCW)
  assert.deepEqual([item(ccw.draft, 'desk.0').r, item(ccw.draft, 'desk.0').f], [2, undefined])
  assert.deepEqual(item(run(ccw, { type: 'undo' }).draft, 'desk.0'), item(L, 'desk.0'))
})

test('a selection none of which turns: rotate.none, no command; a mix turns what turns', () => {
  const s = run(start(), { type: 'select', ids: ['tree.11.-12', 'pot.0'] })
  const r = run(s, CW)
  assert.equal(r.status.code, 'rotate.none')
  assert.equal(r.draft, s.draft)
  assert.equal(r.past.length, 0)
  const m = run(start(), { type: 'select', ids: ['tree.11.-12', 'desk.0'] }, CW)
  assert.equal(item(m.draft, 'desk.0').r, 1)
  assert.deepEqual(item(m.draft, 'tree.11.-12'), item(BASE, 'tree.11.-12'))
})

// ---- the item panel ----
test('the item panel: rotate CW / CCW buttons and the direction, localized; off with rotate.none for a rot 1 piece', () => {
  const at = (doc, ids) => ({ ...start(doc), sel: ids })
  const desk = EditProps.model(at(BASE, ['desk.0']))
  assert.deepEqual(desk.rot, { off: false, r: 0, dir: 'sw', axis: null })
  const D3 = { ...BASE, items: BASE.items.map(it => (it.id === 'desk.0' ? { ...it, r: 2 } : it)) }
  assert.equal(EditProps.model(at(D3, ['desk.0'])).rot.dir, 'ne')
  const bench = EditProps.model(at(BASE, ['bench']))
  assert.deepEqual(bench.rot, { off: false, r: 0, dir: null, axis: ['nw', 'se'] })
  const tree = EditProps.model(at(BASE, ['tree.11.-12']))
  assert.equal(tree.rot.off, true)
  assert.equal(EditProps.model(at(BASE, ['tree.11.-12', 'pot.0'])).rot.off, true)
  assert.equal(EditProps.model(at(BASE, ['tree.11.-12', 'desk.0'])).rot.off, false)

  for (const lang of I18n.CODES) {
    I18n.setLang(lang, { persist: false })
    const done = [],
      h = { ...panelHost(at(BASE, ['desk.0'])), buildDo: a => done.push(a) }
    const el = EditProps.panel(h)
    const cw = nodes(el, p => p['data-action'] === 'rotate')[0],
      ccw = nodes(el, p => p['data-action'] === 'rotateCcw')[0]
    assert.ok(cw && ccw, lang)
    assert.equal(cw.props.disabled, false)
    cw.props.onClick()
    ccw.props.onClick()
    assert.deepEqual(done, [CW, CCW], lang)
    assert.ok(cw.props.title.includes(I18n.tr('build.rotate')), lang)
    assert.ok(ccw.props.title.includes(I18n.tr('build.rotateCcw')), lang)
    const dir = nodes(el, p => p['data-dir'] !== undefined)[0]
    assert.equal(dir.props['data-dir'], 'sw')
    assert.ok(texts(dir).includes(I18n.tr('build.dir.sw')), lang + ': ' + texts(dir))
    const t = EditProps.panel(panelHost(at(BASE, ['tree.11.-12'])))
    for (const act of ['rotate', 'rotateCcw']) {
      const b = nodes(t, p => p['data-action'] === act)[0]
      assert.equal(b.props.disabled, true, lang + ' ' + act)
      assert.equal(b.props.title, I18n.tr('build.rotate.none'), lang + ' ' + act)
    }
    assert.equal(nodes(t, p => p['data-dir'] !== undefined).length, 0, 'no direction for a piece that does not turn')
  }
  I18n.setLang('en', { persist: false })
})

test('the words: the 7 tables say rotate (none says flip in the builder); the keys list R and Shift+R', () => {
  const T7 = I18n.CODES.map(l => [l, loadWeb('i18n/' + l).default])
  const want = ['build.rotate', 'build.rotateCcw', 'build.rotate.none', 'build.dir', 'build.dir.axis',
    'build.dir.sw', 'build.dir.nw', 'build.dir.ne', 'build.dir.se']
  const en = T7.find(([l]) => l === 'en')[1]
  for (const [l, t] of T7) {
    for (const k of want) assert.ok(typeof t[k] === 'string' && t[k].length, l + ' ' + k)
    assert.equal(t['build.flip'], undefined, l)
    assert.equal(t['build.flip.none'], undefined, l)
    assert.match(t['build.placeHint'], /Shift\+R/, l)
    // a real translation, not English copied (the dir labels and the button words)
    if (l !== 'en') for (const k of want) assert.notEqual(t[k], en[k], l + ' ' + k)
  }
  const src = readWeb('edit-ui')
  assert.match(src, /\['R', \(\) => tr\('build\.rotate'\)\]/)
  assert.match(src, /\['Shift\+R', \(\) => tr\('build\.rotateCcw'\)\]/)
  assert.ok(EditUi, 'edit-ui loads')
})

// ---- the arrow ----
// a canvas context that records the path's points (in scene px) and the strokes
function recorder() {
  const pts = []
  let strokes = 0
  const ctx = {
    pts,
    get strokes() {
      return strokes
    },
    moveTo: (x, y) => pts.push([x, y]),
    lineTo: (x, y) => pts.push([x, y]),
    stroke: () => strokes++,
    beginPath() {},
    closePath() {},
    setLineDash() {},
    save() {},
    restore() {},
  }
  return ctx
}
const raised = EditPick.raisedOf(BUILT)
const sx = (x, y) => BUILT.frame.OX + (x - y) * 16
const sy = (x, y, z) => BUILT.frame.OY + (x + y) * 8 - z
// the screen direction of a facing: sw (-, +), nw (-, -), ne (+, -), se (+, +)
const SIGN = { sw: [-1, 1], nw: [-1, -1], ne: [1, -1], se: [1, 1] }
// the point farthest from c, as a direction's signs
function farSigns(pts, cx, cy) {
  let best = null, d = -1
  for (const [x, y] of pts) {
    const k = (x - cx) ** 2 + (y - cy) ** 2
    if (k > d) (d = k), (best = [x - cx, y - cy])
  }
  return best.map(Math.sign)
}

test('the arrow points along Rot.frontVec(r, face0) on a selected piece, at each of its 4 turns', () => {
  const BX = new Float64Array(7)
  for (let r = 0; r < 4; r++) {
    const D = { ...BASE, items: BASE.items.map(it => (it.id === 'desk.0' ? { ...it, r } : it)) },
      B = r ? LayoutBuild.build(D) : BUILT,
      ctx = recorder()
    EditOverlayDir.draw(ctx, { built: B, sel: ['desk.0'], tool: 'select', placing: null }, EditPick.raisedOf(B))
    assert.ok(ctx.strokes > 0, 'r ' + r)
    EditPick.box(B, 'desk.0', BX)
    const cx = (BX[0] + BX[2]) / 2, cy = (BX[1] + BX[3]) / 2,
      dir = Rot.facing(r, 'sw')
    assert.deepEqual(farSigns(ctx.pts, sx(cx, cy), sy(cx, cy, BX[4])), SIGN[dir], 'r ' + r + ' ' + dir)
  }
})

test('the ghost has its arrow too; a 2-way piece with no front a double-headed axis; a rot 1 piece none', () => {
  // the ghost of a desk turned twice: north-east
  const ctx = recorder(),
    g = { built: BUILT, sel: [], tool: 'place', placing: { d: 'desk', r: 2, to: T(3, -6), ok: true } }
  EditOverlayDir.draw(ctx, g, raised)
  const [w, h] = Catalog.get('desk').size
  assert.ok(ctx.strokes > 0)
  assert.deepEqual(farSigns(ctx.pts, sx(3 + w / 2, -6 + h / 2), sy(3 + w / 2, -6 + h / 2, 0)), SIGN.ne)
  // the stairs (rot 2, face0 se): one arrow, south-east at r 0
  const st = recorder()
  EditOverlayDir.draw(st, { ...g, placing: { d: 'stairs', r: 0, to: T(3, -6) } }, raised)
  const [sw, shh] = Catalog.get('stairs').size
  assert.deepEqual(farSigns(st.pts, sx(3 + sw / 2, -6 + shh / 2), sy(3 + sw / 2, -6 + shh / 2, 0)), SIGN.se)
  // the bench (rot 2, no front): heads at both ends of its axis
  const b = recorder()
  EditOverlayDir.draw(b, { built: BUILT, sel: ['bench'], tool: 'select', placing: null }, raised)
  const BX = new Float64Array(7)
  EditPick.box(BUILT, 'bench', BX)
  const cx = sx((BX[0] + BX[2]) / 2, (BX[1] + BX[3]) / 2)
  assert.ok(b.pts.some(([x]) => x < cx - 8) && b.pts.some(([x]) => x > cx + 8), 'both ways')
  assert.equal(EditOverlayDir.kind(Catalog.get('bench')), 'axis')
  assert.equal(EditOverlayDir.kind(Catalog.get('desk')), 'arrow')
  assert.equal(EditOverlayDir.kind(Catalog.get('tree')), null)
  // a tree selected, a pot's ghost: nothing drawn
  const n = recorder()
  EditOverlayDir.draw(n, { built: BUILT, sel: ['tree.11.-12'], tool: 'select', placing: null }, raised)
  EditOverlayDir.draw(n, { ...g, placing: { d: 'pot', r: 0, to: T(3, -6) } }, raised)
  assert.deepEqual([n.pts.length, n.strokes], [0, 0])
})

test('the overlay draws the arrows (web/edit-overlay-dir.js, reachable from web/main.js); edit-overlay.js ≤ 700', () => {
  const ov = readWeb('edit-overlay')
  assert.match(ov, /^import \{ EditOverlayDir \} from '\.\/edit-overlay-dir\.js';$/m)
  assert.match(ov, /EditOverlayDir\.draw\(ctx, st, raised\)/)
  assert.match(readWeb('main'), /^import '\.\/edit-overlay-dir\.js';$/m)
  for (const f of ['edit-overlay', 'edit-overlay-dir', 'edit-state', 'edit-props', 'edit-keys', 'edit-thumb', 'edit-ui'])
    assert.ok(readWeb(f).split('\n').length <= 700, f)
})

test('drawing the arrows allocates nothing (300 draws sampled after 3000)', async () => {
  const D = { ...BASE, items: BASE.items.map(it => (it.id === 'desk.0' ? { ...it, r: 1 } : it)) },
    B = LayoutBuild.build(D),
    ra = EditPick.raisedOf(B),
    ctx = { moveTo() {}, lineTo() {}, stroke() {}, beginPath() {}, closePath() {}, setLineDash() {}, save() {}, restore() {} },
    st = {
      built: B,
      sel: ['desk.0', 'bench', 'tree.11.-12', 'stairs.east'],
      tool: 'place',
      placing: { d: 'pantry.sofa', r: 3, to: T(3, -6), ok: true },
    }
  const draw = () => EditOverlayDir.draw(ctx, st, ra)
  for (let i = 0; i < 3000; i++) draw()
  const s = new Session()
  s.connect()
  await s.post('HeapProfiler.enable')
  await s.post('HeapProfiler.startSampling', {
    samplingInterval: 1,
    includeObjectsCollectedByMajorGC: true,
    includeObjectsCollectedByMinorGC: true,
  })
  const N = 300
  for (let i = 0; i < N; i++) draw()
  const { profile } = await s.post('HeapProfiler.stopSampling')
  s.disconnect()
  const own = new Map()
  const mark = (nd, inside) => {
    const f = nd.callFrame,
      here = inside || /\/web\/edit-overlay-dir\.js$/.test(f.url)
    if (here) own.set(nd.id, (f.functionName || '(anon)') + ':' + (f.lineNumber + 1))
    for (const c of nd.children) mark(c, here)
  }
  mark(profile.head, false)
  const by = new Map()
  for (const x of profile.samples)
    if (own.has(x.nodeId) && x.size > 16) by.set(own.get(x.nodeId), (by.get(own.get(x.nodeId)) || 0) + 1)
  // (an object made per draw is sampled N times or more, one per arrow; what the engine makes now and then, a page
  // for boxed numbers and the like, a few dozen at most, wherever it happens to run)
  assert.deepEqual([...by].filter(([, k]) => k >= N / 2), [])
})

// ---- fix round 1 ----
// I1: a turned falls (r 1, or legacy f 1) is drawn as its mirror (pouring east), as its cells and the rules have it;
// r 0 as before; a 4-way piece (painted turned by rot-kit since Task 8) is never mirrored
test('a turned falls is drawn mirrored, its ghost too; r 0 not; a 4-way piece never', () => {
  const { painted } = loadWeb('office-draw-paint')
  const { ItemPaint } = loadWeb('item-paint')
  const falls = Catalog.get('scenery.falls'), desk = Catalog.get('desk')
  const it = more => ({ id: 'q', d: 'scenery.falls', x: 3, y: -6, ...more })
  assert.equal(ItemPaint.mirrored(falls, it({ r: 1 })), true)
  assert.equal(ItemPaint.mirrored(falls, it({ f: 1 })), true, 'legacy f behaves as r 1')
  assert.equal(ItemPaint.mirrored(falls, it({})), false)
  for (const r of [0, 1, 2, 3]) assert.equal(ItemPaint.mirrored(desk, { d: 'desk', x: 0, y: 0, r }), false, 'desk r ' + r)
  const o = painted({ it: it({ r: 1 }), def: falls }, BUILT.byId)
  assert.ok(o)
  assert.equal(o.mir, true)
  assert.equal(painted({ it: it({}), def: falls }, BUILT.byId).mir, false)
  // the editor's ghost of a falls turned with R, and what it puts down
  let s = run(start(), { type: 'pick', d: 'scenery.falls' }, CW, { type: 'move', tile: T(3, -6) })
  assert.equal(s.placing.r, 1)
  s = run(s, { type: 'down', tile: T(3, -6) })
  const put = s.draft.items.at(-1)
  assert.equal(Rot.of(put, falls), 1)
  assert.equal(painted({ it: put, def: falls }, BUILT.byId).mir, true)
})

// I2: one rule for how a turn is written (LayoutOps.turnOf, on isKit2): addItem, addTop, setItem and rotateItems all
// write it so; the editor passes r
test('LayoutOps.turnOf: r 0 nothing, a 2-way kit piece f 1, any other r; addItem / setItem / rotateItems agree', () => {
  const stairs = Catalog.get('stairs'), desk = Catalog.get('desk'), bench = Catalog.get('bench')
  assert.deepEqual(LayoutOps.turnOf(stairs, 0), {})
  assert.deepEqual(LayoutOps.turnOf(stairs, 1), { f: 1 })
  assert.deepEqual(LayoutOps.turnOf(desk, 3), { r: 3 })
  assert.deepEqual(LayoutOps.turnOf(bench, 1), { r: 1 })
  const doc = { ...BASE, items: [] }
  for (const [d, r] of [['stairs', 1], ['desk', 2], ['bench', 1], ['desk', 0]]) {
    const def = Catalog.get(d),
      { doc: a, id } = LayoutOps.addItem(doc, { d, x: 3, y: -6, r }),
      added = item(a, id),
      viaRot = item(LayoutOps.rotateItems(LayoutOps.addItem(doc, { d, x: 3, y: -6 }).doc, [id], r || 4), id),
      viaSet = item(LayoutOps.setItem(LayoutOps.addItem(doc, { d, x: 3, y: -6 }).doc, id, { r }), id)
    const pick = q => ({ f: q.f, r: q.r })
    assert.deepEqual(pick(added), pick(viaRot), d + ' ' + r + ' addItem vs rotateItems')
    assert.deepEqual(pick(viaSet), pick(added), d + ' ' + r + ' setItem vs addItem')
    assert.equal(Rot.of(added, def), Rot.clamp(r, def), d + ' ' + r)
  }
  // a counter-top piece in its slot takes r too
  const host = BASE.items.find(q => Catalog.get(q.d)?.surface)
  const lamp = LayoutOps.addItem(BASE, { d: 'lamp.desk', on: [host.id], r: 2 })
  assert.equal(item(lamp.doc, lamp.id).r, 2)
  // the editor writes nothing of its own: it hands addItem r
  assert.doesNotMatch(readWeb('edit-state'), /flip === 'kit'/)
  assert.doesNotMatch(readWeb('edit-overlay'), /flip === 'kit'/)
})

// Final review M5: a lone fishing chair turned off its lake's edge is refused (its ghost there is red, GĐ5 Q16), but R
// steps on, the same way, to the next turn whose result passes: a chair between two lakes (water at +x and -x) goes
// r 0 -> 2 -> 0 with R, and 0 -> 2 with Shift+R; one with water on one side alone is refused, nothing changed.
test('R on a lone fishing chair steps past a refused turn to the next that passes, the same way; refused only when ' +
  'none does', () => {
  const { LayoutRules } = loadWeb('layout-rules')
  const real = doc => {
    const built = LayoutBuild.build(doc, { own: true })
    return { built, issues: LayoutRules.check(doc, built) }
  }
  const chairAt = (...lakes) => {
    const d = LayoutDefault.blank('s')
    lakes.forEach(([x, y], i) => d.items.push({ id: 'k' + i, d: 'scenery.lake.s', x, y }))
    d.items.push({ id: 'c', d: 'fishing-chair', x: 9, y: 11 })
    const s = EditState.init({ base: d, baseRev: 0, rebuild: real })
    assert.equal(s.issues.some(q => q.id === 'c' && q.code === 'chair.water'), false, 'it faces water at r 0')
    return { ...s, sel: ['c'] }
  }
  // (two lakes, a strip of land one cell wide between them: the chair's +x and -x cells water, its +y and -y not)
  let s = chairAt([3, 9], [10, 9])
  s = run(s, CW)
  assert.equal(item(s.draft, 'c').r, 2, 'R: past r 1 (facing land) to r 2')
  assert.equal(s.status?.code === 'chair.water', false)
  s = run(s, CW)
  assert.equal(item(s.draft, 'c').r, undefined, 'R again: past r 3 to r 0')
  s = run(s, CCW)
  assert.equal(item(s.draft, 'c').r, 2, 'Shift+R: past r 3 to r 2')
  // one lake, at +x alone: every other turn faces land, refused, nothing changed
  const one = chairAt([10, 9])
  for (const a of [CW, CCW]) {
    const t = run(one, a)
    assert.equal(t.draft, one.draft, 'refused')
    assert.equal(t.status.code, 'chair.water')
  }
})
