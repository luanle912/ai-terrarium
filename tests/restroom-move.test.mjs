// The restroom moves as one block against a floor's edge (docs/plans/2026-11-20-island-builder-gd3-plan.md, Task 11):
// attach-floor (LayoutRules block.attach: the cell west of its way in a floor, of one building and one level), its
// level that floor's (WC.lv: drawn and walked at 8 · lv px), people in and out by its lobby's west side only
// (RestroomLogic.step, BuildGrid.nav); with no restroom nobody goes to one. Step 2: the smoking corner and the kennel
// placed at random valid cells keep the draw order's property (no order.inside, every ordered pair drawn so, actors in
// slot) with BlockTiles and the kennel's one part, so neither needs more parts.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { loadWeb } from './web.mjs'
import { town } from '../tools/fixtures/town-layout.js'
import { run } from './absent-places.mjs'
import { recordingCanvas } from './scene-oplog.mjs'

const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutReach } = loadWeb('layout-reach')
const { LayoutOps } = loadWeb('layout-ops')
const { RestroomLogic } = loadWeb('restroom-logic')
const { SkyLogic } = loadWeb('sky-logic')
const { BuildShell } = loadWeb('build-shell')
const { BuildGrid } = loadWeb('build-grid')
const { BuildOrder } = loadWeb('build-order')
const { Catalog } = loadWeb('catalog')

let seed = 20261121
const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296)
const int = n => Math.floor(rnd() * n)
const { WALL, LOW, PLANTER, DOOR } = BuildShell.E
const SHUT = WALL | LOW | PLANTER
const D = LayoutDefault.make()
const B = LayoutBuild.build(D)
const own = doc => LayoutBuild.build(doc, { own: true })
const T = town()
const TB = own(T)
// the edge's bits between neighbours a and b (BuildGrid's edge)
const edgeOf = (built, a, b) => {
  const g = built.grid,
    i = a[1] === b[1] ? g.idx(Math.max(a[0], b[0]), a[1]) : g.idx(a[0], Math.max(a[1], b[1]))
  return i < 0 ? 0 : a[1] === b[1] ? built.shell.edgeW[i] : built.shell.edgeN[i]
}
const bldAt = (built, x, y) => built.shell.bld[built.grid.idx(x, y)]

test('the default: the restroom stays where it was, raised as the office (WC.lv 1), the back wall run on to it', () => {
  const L = B.legacy
  assert.deepEqual([L.WC.x0, L.WC.y0, L.WC.lv], [27, 0, 1])
  assert.deepEqual(L.WC.entry, [27, 5])
  assert.equal(L.BACK_X1, 33)
  assert.equal(B.shell.ground(29.5, 3.5), 8)
  assert.deepEqual(LayoutRules.check(D, B).filter(i => i.code === 'block.attach'), [])
  // (the op-log, tests/scene-oplog.test.mjs, and every step, tests/nav-shell.test.mjs, are the GĐ2 head's)
})

test('town(): the restroom against D (flat) is at level 0, its five stalls reached, nothing to reject', () => {
  const L = TB.legacy
  assert.deepEqual([L.WC.x0, L.WC.y0, L.WC.lv], [22, 15, 0])
  assert.equal(TB.shell.ground(24.5, 17.5), 0, 'walked at 8 · 0 px')
  assert.equal(L.BACK_X1, L.W, 'it continues no back wall')
  const reach = LayoutReach.of(TB),
    wc = TB.spots.filter(s => s.act === 'wc')
  assert.equal(wc.length, 5)
  for (const s of wc) assert.ok(LayoutReach.ok(TB, reach, s.tile), s.key)
  assert.deepEqual(LayoutRules.check(T, TB).filter(i => i.cls === 'reject'), [])
})

test('town(): 500 routes in and out of the restroom by RestroomLogic.step: no wall crossed, in by its lobby', () => {
  const L = TB.legacy,
    WC = L.WC,
    g = TB.grid,
    reach = LayoutReach.of(TB),
    dB = bldAt(TB, WC.entry[0] - 1, WC.entry[1])
  const onWc = ([x, y]) => RestroomLogic.onFloor(WC, x, y)
  const floorOfD = (x, y) => g.idx(x, y) >= 0 && bldAt(TB, x, y) === dB && TB.shell.level[g.idx(x, y)] === WC.lv
  // where people stand and the flood reaches, off the restroom
  const from = []
  for (let y = g.y0; y < g.y0 + g.h; y++)
    for (let x = g.x0; x < g.x0 + g.w; x++) {
      const i = g.idx(x, y)
      if (reach.seen[i] && g.flags[i] & BuildGrid.PERSON && !onWc([x, y])) from.push([x, y])
    }
  const spots = TB.spots.filter(s => s.act === 'wc')
  let steps = 0,
    crossings = 0
  for (let r = 0; r < 500; r++) {
    const a = from[int(from.length)],
      s = spots[r % spots.length],
      [src, dst] = r % 2 ? [s.tile, a] : [a, s.tile]
    const path = SkyLogic.cheapestPath(src, dst, (c, n) => g.canStep(c, n, dst), g.cost)
    assert.ok(path.length > 0, `a route ${src} -> ${dst}`)
    let p = src
    for (const q of path) {
      steps++
      assert.notEqual(RestroomLogic.step(WC, p, q, floorOfD), false, `${p} -> ${q} by RestroomLogic.step`)
      const e = edgeOf(TB, p, q)
      assert.ok(!(e & SHUT) || e & DOOR, `${p} -> ${q} through a wall`)
      if (onWc(p) !== onWc(q)) {
        crossings++
        const [i, o] = onWc(p) ? [p, q] : [q, p]
        assert.ok(i[0] === WC.x0 && o[0] === WC.x0 - 1 && i[1] >= WC.front && i[1] < WC.y1, `${p} -> ${q}: the lobby`)
        assert.ok(floorOfD(o[0], o[1]), `${o}: D's floor`)
      }
      p = q
    }
    assert.deepEqual(p, dst)
  }
  assert.equal(crossings, 500, 'each route in or out once')
  assert.ok(steps > 5000, String(steps))
})

test('placed one cell off the floor\'s edge: block.attach, in check() and under the mouse (fits)', () => {
  const d = town()
  d.items.find(it => it.id === 'wc').x = 23
  const out = LayoutRules.check(d, own(d)).filter(i => i.code === 'block.attach')
  assert.deepEqual(out.map(i => [i.id, i.cls, i.cells]), [['wc', 'reject', [[23, 20]]]])
  const fits = cand => LayoutRules.fits(TB, { id: 'wc', d: 'block.restroom', ...cand }).map(i => i.code)
  assert.ok(fits({ x: 23, y: 15 }).includes('block.attach'))
  assert.ok(!fits({ x: 22, y: 15 }).includes('block.attach'))
  // a new one on the open lawn, and one whose way in meets a floor only at a corner
  assert.ok(LayoutRules.fits(TB, { d: 'block.restroom', x: 44, y: 20 }).some(i => i.code === 'block.attach'))
  assert.ok(fits({ x: 22, y: 21 }).includes('block.attach'))
})

test('against a raised floor\'s edge: WC.lv 1, walked and drawn 8 px up as the default, in from it only', () => {
  // town()'s D raised: the restroom against its east edge takes its level
  const d = town()
  for (const f of d.floors) if (f.x === 12 && f.n === 10) f.lv = 1
  const b = own(d),
    WC = b.legacy.WC
  assert.equal(WC.lv, 1)
  assert.equal(WC.lv, B.legacy.WC.lv, 'as the default')
  assert.equal(b.shell.ground(24.5, 17.5), B.shell.ground(29.5, 3.5))
  assert.deepEqual(LayoutRules.check(d, b).filter(i => i.code === 'block.attach'), [])
  // in and out across the lobby's west side: D's floor, at its level
  assert.ok(b.grid.canStep([21, 20], [22, 20]) && b.grid.canStep([22, 20], [21, 20]))
  assert.ok(!b.grid.canStep([21, 17], [22, 17]), 'the men\'s room\'s west wall')
  // a floor of another level beside the block (D flat again, the block pinned at level 1) is no way in
  const flat = RestroomLogic.layout({ x: 22, y: 15, w: 6, h: 7 }, 56, 1),
    isLv1 = (x, y) => TB.shell.level[TB.grid.idx(x, y)] === 1
  assert.equal(RestroomLogic.step(flat, [21, 20], [22, 20], isLv1), false)
})

// review I2: the polys restroomItems draws at once (before every sprite) with the scene adopted from doc
function restroomPolys(doc) {
  const S = loadWeb('office-scene'),
    { ClaudeOffice } = loadWeb('office'),
    { officeG } = loadWeb('office-util')
  loadWeb('office-draw-restroom')
  S.adopt(own(doc).legacy)
  const out = [],
    G = { ...officeG(recordingCanvas().getContext('2d'), S.P, S.THEMES.day), t: 0, df: 1, th: S.THEMES.day }
  G.poly = (pts, fill) => out.push(fill)
  const host = Object.assign(Object.create(ClaudeOffice.prototype), { agents: [], propLit: null })
  ClaudeOffice.prototype.restroomItems.call(host, G, [], 0)
  return { out, lv: S.WC.lv, east: S.STAIRS.filter(s => s.side === 'east').length }
}
test('a flat restroom (lv 0) draws no plinth: no slab shadow, faces, stripes or east stairs over the ground', () => {
  // (the slab's outer shadow band is the only rgba(0,0,0,0.07) the block draws)
  const shadow = f => f === 'rgba(0,0,0,0.07)'
  const flat = restroomPolys(town()),
    d = town()
  for (const f of d.floors) if (f.x === 12 && f.n === 10) f.lv = 1
  const raised = restroomPolys(d)
  assert.deepEqual([flat.lv, raised.lv, flat.east], [0, 1, 1])
  assert.equal(flat.out.filter(shadow).length, 0, 'no slab shadow')
  assert.equal(raised.out.filter(shadow).length, 2, 'the raised one keeps its slab (the detector works)')
  // the raised one's plinth: 4 shadows, 4 faces, 3 stripes (x 25; y 17, 21), the east flight's 2 steps x 3 faces
  assert.equal(raised.out.length - flat.out.length, 4 + 4 + 3 + 6)
})

test('the restroom removed from the user\'s island: no restroom, no wc spot, nothing in the way of Done', () => {
  const doc = LayoutOps.removeItems(D, ['wc']),
    b = own(doc)
  assert.equal(b.legacy.WC, RestroomLogic.NONE)
  assert.ok(!b.legacy.IDLE_SPOTS.some(s => s.act === 'wc'))
  assert.equal(b.legacy.WC_WALK.size, 0)
  assert.equal(b.legacy.BACK_X1, b.legacy.W)
  assert.ok(!RestroomLogic.onFloor(b.legacy.WC, 29, 3))
  assert.deepEqual(LayoutRules.check(doc, b).filter(i => i.cls !== 'warn'), [])
  assert.deepEqual(b.issues, [])
  // what was the restroom's floor is lawn again (the grass under it walked like any)
  assert.ok(b.legacy.LAWN_WALK.has('29,6'))
})

test('the restroom removed: the island lives on, and nobody ever goes for the restroom (2,000 steps)', async () => {
  const r = await run(LayoutOps.removeItems(D, ['wc']), '2026-07-20T12:00:00', { steps: 2000 })
  assert.ok(r.count > 10000, 'drawn')
  assert.ok(r.longest <= 20, `someone stood still on a route for ${r.longest} steps`)
  assert.ok(!r.acts.includes('wc'), 'no wc goal')
  for (const a of ['coffee', 'smoke', 'bench']) assert.ok(r.acts.includes(a), a)
})

// ---- Step 2: the smoking corner and the kennel, moved at random, against the draw order's property ----

const roots = draw => draw.nodes.filter(n => !n.host)
const colOf = n => {
  const w = n.tall ? 0.375 : 0
  return [n.x0 - n.y1 - n.over - w, n.x1 - n.y0 + n.over + w]
}
const front = (s, x, y) => (x <= s[0] || y <= s[1]) && !(s[2] <= x || s[3] <= y)
const back = (s, x, y) => (s[2] <= x || s[3] <= y) && !(x <= s[0] || y <= s[1])
function side(n, x, y) {
  const f = n.solid.some(s => front(s, x, y)),
    b = n.solid.some(s => back(s, x, y))
  return f && !b ? 'front' : b && !f ? 'behind' : null
}
const cellBehind = (n, cx, cy) =>
  n.solid.some(s => (s[2] <= cx || s[3] <= cy) && !(cx + 1 <= s[0] || cy + 1 <= s[1])) &&
  !n.solid.some(s => (cx + 1 <= s[0] || cy + 1 <= s[1]) && !(s[2] <= cx || s[3] <= cy))

// 50 valid cells for item `id` of the default (fits: nothing to reject), at random; the default with it moved there
function placements(id, n) {
  const it = D.items.find(q => q.id === id),
    out = [],
    seen = new Set()
  for (let tries = 0; out.length < n && tries < 20000; tries++) {
    const x = B.grid.x0 + int(B.grid.w),
      y = B.grid.y0 + int(B.grid.h)
    if (seen.has(x + ',' + y) || (x === it.x && y === it.y)) continue
    seen.add(x + ',' + y)
    if (LayoutRules.fits(B, { id, d: it.d, x, y }).some(i => i.cls === 'reject')) continue
    out.push({ ...D, items: D.items.map(q => (q.id === id ? { ...q, x, y } : q)) })
  }
  return out
}

for (const [name, id] of [['smoking corner', 'smoke'], ['kennel', 'kennel.1']])
  test(`the ${name} at 50 random valid cells: no order.inside, pairs in order, actors in slot (no other miss)`, () => {
    seed = id === 'smoke' ? 11 : 12
    const docs = placements(id, 50)
    assert.equal(docs.length, 50)
    const miss = {}
    let pairs = 0
    for (const doc of docs) {
      const b = LayoutBuild.build(doc),
        draw = b.draw,
        p = b.byId.get(id).it
      assert.deepEqual(draw.issues, [], `${id} at ${p.x}, ${p.y}`)
      assert.deepEqual(b.issues.filter(i => i.code.startsWith('order.')), [])
      assert.equal(new Set(draw.nodes.map(q => q.id)).size, draw.nodes.length, 'each node once')
      const r = roots(draw)
      for (const a of r)
        for (const c of r)
          if (a !== c && BuildOrder.precedes(a, c)) {
            pairs++
            assert.ok(draw.pos.get(a.id) < draw.pos.get(c.id), `${a.id} before ${c.id}`)
          }
      // actors round the block (3 cells), as the property's: every root wholly behind drawn before, in front after,
      // but at the cell's side edge, a fraction of a cell, or among a block's own tiles (today's z)
      const def = Catalog.get(doc.items.find(q => q.id === id).d),
        fp = Catalog.footprint(def, 0),
        end = new Map()
      draw.nodes.forEach((n, i) => {
        let h = n
        while (h.host) h = h.host
        end.set(h, i)
      })
      for (let k = 0; k < 40; k++) {
        const x = p.x - 3 + rnd() * (fp.w + 6),
          y = p.y - 3 + rnd() * (fp.h + 6),
          cx = Math.floor(x),
          cy = Math.floor(y),
          i = b.grid.idx(cx, cy)
        if (i < 0 || !(b.grid.flags[i] & BuildGrid.PERSON)) continue
        const slot = BuildOrder.actorSlot(draw, b.grid, x, y, x + y),
          c = x - y
        for (const n of r) {
          const [c0, c1] = colOf(n),
            sd = side(n, x, y)
          if (!sd || !(c - 0.375 < c1 && c0 < c + 0.375)) continue
          if (!(sd === 'front' ? draw.pos.get(n.id) < slot : end.get(n) >= slot)) continue
          if (n.blk !== undefined && draw.inBlock[i] === n.blk) continue
          const edge = !(cx - cy - 1 < c1 && c0 < cx - cy + 1),
            frac = sd === 'behind' ? !cellBehind(n, cx, cy) : !n.solid.some(s => s[0] >= cx + 1 || s[1] >= cy + 1)
          const kind = `${sd} ${edge ? 'edge' : frac ? 'fraction' : 'OTHER ' + n.id}`
          miss[kind] = (miss[kind] || 0) + 1
        }
      }
    }
    assert.ok(pairs > 1000, String(pairs))
    assert.deepEqual(Object.keys(miss).filter(k => k.includes('OTHER')), [], JSON.stringify(miss))
  })
