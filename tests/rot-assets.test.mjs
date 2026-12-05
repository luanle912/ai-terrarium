// The /assets page shows every catalogue item in each of its rotations (docs/specs/2026-12-05-asset-4dir-rotation-
// design.md §1, §3, §5; plan Task 10): the drawer's angle selector offers 0°/90°/180°/270° for a rot 4 piece, 0°/90°
// for a rot 2 one and a lone, disabled 0° for a rot 1 or hung one; the chosen angle turns both the canvas preview
// (the definition's own painter, as the office paints a placed piece turned r, no canvas mirror) and the placement
// diagram (footprint cells and their '.' holes, agent tiles, top slots and the front arrow), every one of them read
// off the same Rot transforms the game uses.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb, readWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

const I18n = loadI18n('en')
globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })
let Stage = null
globalThis.document ??= {
  documentElement: {},
  addEventListener() {},
  createElement: () => {
    const cv = { width: 0, height: 0 }, ctx = Stage.recordingCtx(cv)
    cv.getContext = () => ctx
    return cv
  },
}
const { AssetsStage } = loadWeb('assets-stage')
Stage = AssetsStage
loadWeb('office')
const { AssetsRegistry: R } = loadWeb('assets-registry')
const { AssetsLogic: L } = loadWeb('assets-logic')
const { AssetsPaint } = loadWeb('assets-ui-paint')
const Place = loadWeb('assets-ui-place')
const { Catalog } = loadWeb('catalog')
const { Rot } = loadWeb('rot')
const { ItemPaint } = loadWeb('item-paint')
const { LayoutOps } = loadWeb('layout-ops')
const { LayoutSlots } = loadWeb('layout-slots')
const { EditOverlayDir } = loadWeb('edit-overlay-dir')

const ASYM = ['desk', 'pantry.armchair', 'partition', 'table.dining', 'fishing-chair']
const near = (a, b) => Math.abs(a - b) < 1e-9
const nearPt = (p, q, msg) => assert.ok(near(p[0], q[0]) && near(p[1], q[1]), `${msg}: ${p} vs ${q}`)
// every element of a stub React tree, function components run with their props
function walk(node, out = []) {
  if (Array.isArray(node)) {
    for (const n of node) walk(n, out)
    return out
  }
  if (!node || typeof node !== 'object') return out
  if (typeof node.type === 'function') return walk(node.type({ ...node.props, children: node.kids }), out)
  out.push(node)
  for (const k of node.kids || []) walk(k, out)
  return out
}

test('the angles a piece turns through: 4 for rot 4, 2 for rot 2, only 0 for rot 1 and hung pieces', () => {
  for (const d of Catalog.all()) {
    const m = Catalog.rotOf(d)
    assert.deepEqual(L.turns(d), [0, 1, 2, 3].slice(0, m), d.id)
  }
  assert.deepEqual(L.turns(Catalog.get('desk')), [0, 1, 2, 3])
  assert.deepEqual(L.turns(Catalog.get('table.dining')), [0, 1])
  assert.deepEqual(L.turns(Catalog.get('pot')), [0])
  assert.deepEqual(L.turns(Catalog.get('clock')), [0], 'a hung piece turns with its wall, not by r')
  assert.deepEqual(L.turns(null), [], 'an entry with no definition has no selector')
})

test('the selector shows 0°/90°/180°/270° for rot 4, 0°/90° for rot 2, a lone disabled 0° for rot 1 and mounts', () => {
  const opts = id => {
    const seg = Place.Turn({ def: Catalog.get(id), value: 0, onChange() {} })
    return seg.props.options
  }
  assert.deepEqual(opts('desk').map(o => o.label), ['0°', '90°', '180°', '270°'])
  assert.deepEqual(opts('desk').map(o => o.id), [0, 1, 2, 3])
  assert.ok(opts('desk').every(o => !o.disabled))
  assert.deepEqual(opts('desk').map(o => o.title), ['South-west', 'North-west', 'North-east', 'South-east'],
    'each angle names the way the piece faces then (the builder words)')
  assert.deepEqual(opts('pantry.armchair').map(o => o.title), ['North-west', 'North-east', 'South-east', 'South-west'],
    'face0 nw at 0°')
  assert.deepEqual(opts('table.dining').map(o => o.label), ['0°', '90°'])
  for (const id of ['pot', 'clock', 'wall.window']) {
    const o = opts(id)
    assert.equal(o.length, 1, id)
    assert.equal(o[0].label, '0°')
    assert.equal(o[0].disabled, true, id + ' cannot be turned')
    assert.equal(o[0].title, I18n.tr('build.rotate.none'))
  }
  assert.equal(Place.Turn({ def: null, value: 0, onChange() {} }), null, 'nothing for an entry with no definition')
  const picked = []
  Place.Turn({ def: Catalog.get('desk'), value: 0, onChange: r => picked.push(r) }).props.onChange(2)
  assert.deepEqual(picked, [2])
})

test('the diagram at each angle: Catalog.footprint cells, the mask holes, agent tiles and slots turned by Rot', () => {
  for (const id of ASYM) {
    const def = Catalog.get(id), [w, h] = def.size
    for (const r of L.turns(def)) {
      const d = Place.diagram(def, r), fp = Catalog.footprint(def, r)
      assert.deepEqual(d.cells, fp.cells, `${id} r${r} cells`)
      // the holes: the '.' of the mask turned r, which no cell covers
      const holes = Rot.mask(def.mask, r).flatMap((row, y) => [...row].map((c, x) => (c === '.' ? x + ',' + y : null)))
        .filter(Boolean)
      for (const k of holes) assert.ok(!d.cells.some(([x, y]) => x + ',' + y === k), `${id} r${r} hole ${k}`)
      assert.equal(d.cells.length + holes.length, fp.w * fp.h, `${id} r${r} cells and holes fill the box`)
      // the agent tiles: each spot's (its basin's) and seat's tile turned as build-spots places it
      const tiles = [...def.spots.flatMap(s => [s.tile, ...(s.wash ? [s.wash.tile] : [])]), ...(def.seats || []).map(s => s.tile)]
      assert.deepEqual(d.dots, tiles.map(([x, y]) => Rot.cell(w, h, r, x, y)), `${id} r${r} agent tiles`)
      // the slots: where LayoutSlots stands a top piece on the item turned r (written by LayoutOps.turnOf)
      const host = { x: 0, y: 0, ...LayoutOps.turnOf(def, r) }
      const slots = def.surface ? def.surface.slots.map((_, i) => LayoutSlots.at(host, def, i)) : []
      assert.equal(d.slots.length, slots.length, `${id} r${r} slots`)
      d.slots.forEach((p, i) => nearPt(p, slots[i], `${id} r${r} slot ${i}`))
      // the box holds the footprint and every tile shown
      for (const [x, y] of [...d.cells, ...d.dots]) assert.ok(x >= d.x0 && x <= d.x1 && y >= d.y0 && y <= d.y1)
    }
  }
  assert.ok(Place.diagram(Catalog.get('table.dining'), 0).slots.length > 0, 'a host shows its slots')
  // the partition's L turns as a whole: its single hole moves corner to corner
  const P = Catalog.get('partition')
  assert.deepEqual([0, 1, 2, 3].map(r => Place.diagram(P, r).cells.length), [4, 4, 4, 4])
  assert.notDeepEqual(Place.diagram(P, 1).cells, Place.diagram(P, 3).cells)
})

test('the diagram arrow is the editor\'s own: EditOverlayDir.arrow, the points its overlay strokes', () => {
  // the overlay's ghost of def turned r at cell (x, y): the moveTo / lineTo points it strokes, back in cells
  const OX = 400, OY = 300
  const stroked = (def, r, x, y) => {
    const pts = []
    const ctx = new Proxy({}, {
      get: (t, k) => (k === 'moveTo' || k === 'lineTo' ? (sx, sy) => pts.push([k, sx, sy]) : () => {}),
      set: () => true,
    })
    const st = { built: { frame: { OX, OY }, byId: new Map() }, sel: [], tool: 'place',
      placing: { d: def.id, r, to: { x, y } } }
    EditOverlayDir.draw(ctx, st, () => false)
    // screen px -> cells: sx = OX + (cx - cy) * 16, sy = OY + (cx + cy) * 8
    return pts.map(([k, sx, sy]) => {
      const u = (sx - OX) / 16, v = (sy - OY) / 8
      return [k, (u + v) / 2 - x, (v - u) / 2 - y]
    })
  }
  for (const id of [...ASYM, 'bench', 'rug', 'pot', 'clock', 'pantry.booth', 'stairs']) {
    const def = Catalog.get(id)
    for (const r of L.turns(def)) {
      const a = Place.diagram(def, r).arrow, kind = EditOverlayDir.kind(def), got = stroked(def, r, 5, 3)
      if (!kind) {
        assert.equal(a, null, `${id} r${r} has no arrow`)
        assert.deepEqual(got, [], `${id} r${r} the overlay strokes none either`)
        continue
      }
      // the shaft, then each head as wing, point, wing: the very points (cells) the overlay strokes
      const want = [['moveTo', ...a.tail], ['lineTo', ...a.tip],
        ...a.heads.flatMap(([w1, p, w2]) => [['moveTo', ...w1], ['lineTo', ...p], ['lineTo', ...w2]])]
      assert.equal(got.length, want.length, `${id} r${r} as many strokes as the overlay`)
      got.forEach((g, i) => {
        assert.equal(g[0], want[i][0], `${id} r${r} stroke ${i}`)
        nearPt(g.slice(1), want[i].slice(1), `${id} r${r} stroke ${i}`)
      })
      assert.equal(a.both, kind === 'axis', `${id} r${r} double-headed for an axis`)
      // and it points the way the piece faces: Rot.frontVec(r, face0), an axis along its own x turned by r
      const v = kind === 'axis' ? Rot.frontVec(r, 'se') : Rot.frontVec(r, def.face0),
        dx = a.tip[0] - a.tail[0], dy = a.tip[1] - a.tail[1]
      assert.ok(near(dx * v[1] - dy * v[0], 0) && dx * v[0] + dy * v[1] > 0, `${id} r${r} along its front`)
      const d = Place.diagram(def, r)
      for (const p of [a.tip, a.tail]) assert.ok(p[0] >= d.x0 && p[0] <= d.x1 + 1 && p[1] >= d.y0 && p[1] <= d.y1 + 1,
        `${id} r${r} the arrow is inside the diagram`)
    }
  }
  // fishing-chair faces se at 0 (+x), sw at 1 (+y); the armchair nw at 0 (-x)
  const fc = Catalog.get('fishing-chair'), ac = Catalog.get('pantry.armchair')
  assert.ok(Place.diagram(fc, 0).arrow.tip[0] > 1 && Place.diagram(fc, 1).arrow.tip[1] > 1)
  assert.ok(Place.diagram(ac, 0).arrow.tip[0] < 0)
  assert.doesNotMatch(readWeb('assets-ui-place'), /HEAD|WING|OUT\b/, 'the diagram keeps no arrow geometry of its own')
})

test('the SVG draws the turned diagram: a diamond per cell where the tile projects, dots, slots and the arrow', () => {
  const CELL = 24, PAD = 6
  for (const id of ASYM) {
    const def = Catalog.get(id)
    const seen = new Set()
    for (const r of L.turns(def)) {
      const d = Place.diagram(def, r),
        rows = d.y1 - d.y0 + 1,
        at = (x, y) => [PAD + (rows + (x - d.x0) - (y - d.y0)) * CELL, PAD + (x - d.x0 + (y - d.y0)) * (CELL / 2)],
        els = walk(Place.Placement({ e: { def: id }, r })),
        svg = els.find(n => n.type === 'svg')
      assert.ok(svg, `${id} r${r} has its svg`)
      const polys = els.filter(n => n.type === 'polygon' && /^as-fp-(solid|clear)$/.test(n.props.className))
      assert.equal(polys.length, d.cells.length, `${id} r${r} one diamond per cell`)
      for (const [x, y, ch] of d.cells) {
        const [cx, cy] = at(x + 0.5, y + 0.5),
          want = `${cx},${cy - CELL / 2} ${cx + CELL},${cy} ${cx},${cy + CELL / 2} ${cx - CELL},${cy}`,
          p = polys.find(n => n.props.points === want)
        assert.ok(p, `${id} r${r} cell ${x},${y} drawn where it projects`)
        assert.equal(p.props.className, ch === '#' ? 'as-fp-solid' : 'as-fp-clear')
      }
      assert.equal(els.filter(n => n.props.className === 'as-fp-dot').length, d.dots.length, `${id} r${r} dots`)
      const slots = els.filter(n => n.props.className === 'as-fp-slot')
      assert.equal(slots.length, d.slots.length, `${id} r${r} slots`)
      d.slots.forEach(([x, y], i) => {
        const [sx, sy] = at(x, y)
        assert.ok(near(slots[i].props.cx, sx) && near(slots[i].props.cy, sy), `${id} r${r} slot ${i} at its point`)
      })
      const arrows = els.filter(n => n.props.className === 'as-fp-arrow')
      assert.equal(arrows.length, d.arrow ? 1 : 0, `${id} r${r} the arrow`)
      if (d.arrow) {
        const [tx, ty] = at(...d.arrow.tip)
        assert.ok(arrows[0].props.d.includes(`${tx} ${ty}`), `${id} r${r} the arrow ends at its projected tip`)
      }
      seen.add(polys.map(p => p.props.points).sort().join('|') + (d.arrow ? d.arrow.tip.join() : ''))
    }
    assert.equal(seen.size, L.turns(def).length, `${id}: every angle draws a different diagram`)
  }
  // the legend names the arrow and the slots only when they are shown
  const keys = id => walk(Place.Placement({ e: { def: id }, r: 0 })).filter(n => n.props.className === 'as-fp-key')
    .map(n => n.props.children ?? n.kids.at(-1))
  assert.ok(keys('desk').includes(I18n.tr('assets.place.legend.front')))
  assert.ok(keys('table.dining').includes(I18n.tr('build.dir.axis')))
  assert.ok(keys('table.dining').includes(I18n.tr('assets.place.legend.slot')))
  assert.ok(!keys('pot').includes(I18n.tr('assets.place.legend.front')))
})

test('the placement says how many directions a piece has, in place of the old flip rule', () => {
  const rows = id => walk(Place.Placement({ e: { def: id }, r: 0 })).filter(n => n.type === 'dd' || n.type === 'dt')
    .map(n => n.kids.filter(k => typeof k === 'string').join(''))
  const text = id => rows(id).join(' | ')
  assert.match(text('desk'), new RegExp(I18n.tr('assets.place.turns') + ' \\| ' + I18n.tr('assets.place.turns.n', { n: 4 })))
  assert.match(text('table.dining'), new RegExp(I18n.tr('assets.place.turns.n', { n: 2 })))
  assert.ok(text('pot').includes(I18n.tr('build.rotate.none')))
  assert.ok(text('clock').includes(I18n.tr('assets.place.turns.wall')))
  assert.doesNotMatch(readWeb('assets-ui-place'), /assets\.place\.flip|N\.flip/)
})

// what one turnable entry looks like, drawn on a counting canvas by the page's own path (AssetsPaint.drawEntry)
const ENV = AssetsStage.envOf(L.DEFAULTS)
const sig = (e, pick, r, { env = ENV, t = 1.25, turn = AssetsPaint.turned(e, pick, r) } = {}) => {
  const ctx = AssetsStage.recordingCtx()
  AssetsPaint.drawEntry(e, ctx, { ox: 120, oy: 120, env, pick, r, turn }, t)
  return ctx.signature()
}
const own = (e, pick, { env = ENV, t = 1.25 } = {}) => {
  const ctx = AssetsStage.recordingCtx()
  e.draw(ctx, { ox: 120, oy: 120, env, pick }, t)
  return ctx.signature()
}
const TURNABLE = () => R.entries().filter(e => e.def && L.turns(Catalog.get(e.def)).length > 1)
const ENVS = [ENV, AssetsStage.envOf({ ...L.DEFAULTS, light: 'night', snow: true, season: 'winter' })]

test('guard: a turnable entry drawn by its painter is, at 0°, exactly its own draw, in every variant and scene', () => {
  const painted = [], selfTurned = [], scenes = []
  for (const e of TURNABLE()) {
    if (e.frame) {
      scenes.push(e.id)
      continue
    }
    const forced = pick => AssetsPaint.pathOf(e, pick, 0)
    if (!forced({})) {
      assert.ok(e.turns, e.id + ' turns itself or has its painter draw it')
      selfTurned.push(e.id)
      continue
    }
    painted.push(e.id)
    for (const c of L.combos(e, L.DEFAULTS)) {
      const pick = L.fixPick(e, c.pick)
      for (const env of ENVS)
        assert.equal(sig(e, pick, 0, { env, turn: forced(pick) }), own(e, pick, { env }),
          `${e.id} ${JSON.stringify(pick)} at 0° its painter draws what its own draw does`)
    }
  }
  // the painter's own pieces, the ones that turn themselves, and the scene cards that show the piece alone turned
  assert.ok(painted.length >= 13, painted.join(' '))
  assert.deepEqual(selfTurned.sort(), ['animals.kennel', 'build.aisle', 'build.word', 'office.desk', 'outdoor.bench',
    ...TURNABLE().filter(e => e.cat === 'pantry' && e.turns).map(e => e.id)].sort())
  assert.deepEqual(scenes.sort(), ['island.waterfall', 'office.shelf', 'outdoor.stairs'])
})

test('at 0° every turnable entry draws as it always did; at another angle it draws turned', () => {
  for (const e of TURNABLE()) {
    const def = Catalog.get(e.def), pick = L.fixPick(e, {})
    assert.equal(AssetsPaint.turned(e, pick, 0), null, `${e.id}: 0° keeps the entry's own draw`)
    assert.equal(sig(e, pick, 0), own(e, pick), `${e.id} at 0° draws as it did`)
    for (const r of L.turns(def).slice(1)) {
      assert.notEqual(sig(e, pick, r), sig(e, pick, 0), `${e.id} r${r} looks turned`)
      const tr = AssetsPaint.turned(e, pick, r)
      assert.equal(!!tr, !e.turns, `${e.id} r${r}: drawn by its painter unless it turns itself`)
      if (!tr) continue
      const it = { x: 0, y: 0, ...LayoutOps.turnOf(def, r) }
      assert.equal(tr.inst.r, Rot.of(it, def), `${e.id} r${r} the inst's r is read back from the turned item`)
      assert.equal(tr.inst.flip, !!it.f, `${e.id} r${r} flip as the office's painted() sets it`)
      assert.equal(tr.mir, ItemPaint.mirrored(def, it), `${e.id} r${r} mirrored only where the game mirrors (the falls)`)
    }
  }
  // a hung piece, or a piece that does not turn, keeps its own draw at any angle asked for
  const byDef = new Map(R.entries().filter(e => e.def).map(e => [e.def, e]))
  assert.equal(AssetsPaint.turned(byDef.get('clock'), {}, 1), null)
  assert.equal(AssetsPaint.turned(byDef.get('pot'), {}, 2), null)
})

test('every option row shown at an angle takes effect there; one that cannot is hidden at that angle', () => {
  // how many of an axis's values look different from each other turned r (each over a few moments)
  const kinds = (e, a, r) => new Set(a.values.map(v => {
    const pick = L.fixPick(e, { [a.id]: v.id })
    return [0.4, 1.25, 2.6].map(t => sig(e, pick, r, { t })).join()
  })).size
  const hidden = []
  for (const e of TURNABLE()) {
    const def = Catalog.get(e.def)
    for (const a of e.axes) {
      const full = kinds(e, a, 0)
      assert.equal(full, a.values.length, `${e.id}: every ${a.id} value looks its own at 0°`)
      for (const r of L.turns(def).slice(1)) {
        const n = kinds(e, a, r)
        if (L.axesAt(e, r).includes(a)) assert.equal(n, full, `${e.id} r${r}: every ${a.id} value still shows`)
        else {
          assert.ok(n < full, `${e.id} r${r}: its ${a.id} row is hidden only where some values cannot show`)
          hidden.push(`${e.id} ${a.id} r${r}`)
        }
      }
    }
  }
  // the dog asleep or awake inside, seen with the door turned away; the microwave's and the drinks cooler's lit
  // fronts, turned away
  assert.deepEqual(hidden.sort(), ['animals.kennel dog r2', 'animals.kennel dog r3', 'pantry.drinkfridge use r1',
    'pantry.drinkfridge use r2', 'pantry.microwave use r1', 'pantry.microwave use r2'])
  const desk = R.byId('office.desk')
  assert.deepEqual(L.axesAt(desk, 0), desk.axes, 'at 0° every row shows')
  assert.deepEqual(L.axesAt(R.byId('pantry.microwave'), 1), [], 'turned away, the microwave has no row')
})

test('the frame of a turned preview holds what the painter draws there; 0° keeps its frame', () => {
  const env = AssetsStage.envOf(L.DEFAULTS)
  for (const e of R.entries().filter(x => x.def && L.turns(Catalog.get(x.def)).length > 1)) {
    const f0 = AssetsPaint.frameOf(e, {})
    assert.equal(AssetsPaint.frameOf(e, {}, 0), f0, e.id + ' 0° is the frame it had')
    for (const r of L.turns(Catalog.get(e.def)).slice(1)) {
      const f = AssetsPaint.frameOf(e, {}, r), pick = L.fixPick(e, {}),
        ctx = AssetsStage.recordingCtx()
      AssetsPaint.drawEntry(e, ctx, { ox: 0, oy: 0, env, pick, r, turn: AssetsPaint.turned(e, pick, r) }, AssetsPaint.STILL_T)
      const b = ctx.bounds()
      assert.ok(b.x0 >= f.x0 && b.y0 >= f.y0 && b.x1 <= f.x0 + f.w && b.y1 <= f.y0 + f.h, `${e.id} r${r} fits its frame`)
    }
  }
})

test('a slot set at an angle paints the turned drawing', () => {
  let frame = null
  globalThis.requestAnimationFrame = f => ((frame = f), 1)
  const e = R.entries().find(x => x.def === 'desk')
  const canvas = { width: 0, height: 0, style: { setProperty() {} } }, ctx = AssetsStage.recordingCtx(canvas)
  canvas.getContext = () => ctx
  try {
    AssetsPaint.setMotion(false)
    const slot = AssetsPaint.attach(canvas, { fps: 15 })
    const sigAt = r => {
      AssetsPaint.setSlot(slot, e, {}, L.DEFAULTS, 1, r)
      ctx.reset()
      frame()
      return ctx.signature()
    }
    const s0 = sigAt(0), s1 = sigAt(1)
    assert.notEqual(s0, s1, 'the angle reaches the canvas')
    assert.equal(AssetsPaint.setSlot(slot, e, {}, L.DEFAULTS, 1, 1), false, 'the same angle paints nothing again')
    assert.equal(sigAt(0), s0, 'back to 0° is the drawing it had')
    AssetsPaint.detach(slot)
  } finally {
    AssetsPaint.setMotion(true)
    delete globalThis.requestAnimationFrame
  }
})

test('nothing the /assets page adds mirrors the canvas; its modules stay within 700 lines', () => {
  for (const name of ['assets-ui-place', 'assets-ui-paint', 'assets-ui-detail', 'assets-logic', 'assets-ui-parts']) {
    const code = readWeb(name)
    assert.doesNotMatch(code, /scale\(\s*-1/, name + ' has no canvas mirror')
    assert.ok(code.split('\n').length <= 700, name + ' is at most 700 lines')
  }
})

test('the new words are in every language', () => {
  const keys = ['assets.detail.turn', 'assets.place.turns', 'assets.place.turns.n', 'assets.place.turns.wall',
    'assets.place.legend.front', 'assets.place.legend.slot']
  const en = Object.fromEntries(keys.map(k => [k, I18n.tr(k)]))
  for (const lang of ['vi', 'en', 'ja', 'ko', 'zh', 'es', 'th']) {
    I18n.setLang(lang, { persist: false })
    for (const k of keys) {
      const v = I18n.tr(k, { n: 4 })
      assert.ok(v && v !== k, `${lang} ${k}`)
      if (lang !== 'en') assert.notEqual(I18n.tr(k), en[k], `${lang} ${k} is translated`)
    }
    for (const k of ['assets.place.flip', 'catalog.flip.kit', 'catalog.flip.mirror', 'catalog.flip.none'])
      assert.equal(I18n.tr(k), k, `${lang} no longer has ${k}`)
  }
  I18n.setLang('en', { persist: false })
})
