// The draw order as a graph over the items' rectangles (web/build-order.js; docs/specs/2026-11-20-island-builder-
// design.md §4.2; docs/plans/2026-11-20-island-builder-gd2-plan.md, Task 2). The two claims of the spec are checked
// by brute force on seeded random layouts (the default with 1-60 items moved to free cells): the order never breaks a
// pair (no cycle), and every actor finds a slot that draws it after what is behind it and before what is in front.
// Sizes: LAYOUTS layouts and POINTS actor points (2,000 and 5,000, the brief's). ORDER_RUNS=n multiplies both.
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { loadWeb } from './web.mjs'
import { heavy } from '../tools/fixtures/heavy-layout.js'
import { town } from '../tools/fixtures/town-layout.js'
import { lowest, timed } from './timing.mjs'
import { SHAPES, doc } from './fixtures/shell-shapes.mjs'

const { BuildOrder } = loadWeb('build-order')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { Catalog } = loadWeb('catalog')
const { BuildGrid } = loadWeb('build-grid')
const { BuildShell } = loadWeb('build-shell')
const { LayoutRules } = loadWeb('layout-rules')
const { Rot } = loadWeb('rot')

const RUNS = Number(process.env.ORDER_RUNS || 1)
const LAYOUTS = 2000 * RUNS,
  POINTS = 5000 * RUNS

let seed = 20261120
const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296)
const int = n => Math.floor(rnd() * n)

const DOC = LayoutDefault.make()
const B = LayoutBuild.build(DOC)
// make()'s inputs from a build of `doc` with these items
const input = (items, b = B) => ({
  items,
  shell: b.shell,
  segs: b.legacy.SEGS,
  grid: b.grid,
  legacyZ: BuildOrder.legacyZ(items),
})

const roots = draw => draw.nodes.filter(n => !n.host)
const colOf = n => {
  const w = n.tall ? 0.375 : 0
  return [n.x0 - n.y1 - n.over - w, n.x1 - n.y0 + n.over + w]
}
// where a node's last rider is drawn (the end of its block)
const ends = draw => {
  const end = new Map()
  draw.nodes.forEach((n, i) => {
    let r = n
    while (r.host) r = r.host
    end.set(r, i)
  })
  return end
}
// each child stands right after its host and the host's other children (its block is contiguous)
function checkChildren(draw) {
  draw.nodes.forEach((n, i) => {
    if (!n.host) return
    const h = draw.pos.get(n.host.id)
    assert.ok(h < i, `${n.id} after its host ${n.host.id}`)
    for (let j = h + 1; j < i; j++) {
      let a = draw.nodes[j]
      while (a && a !== n.host) a = a.host
      assert.ok(a, `${draw.nodes[j].id} between ${n.host.id} and its child ${n.id}`)
    }
  })
}
// Every pair of roots the graph orders (behind, or overlapping by (z, ins)) is drawn that way. A child's own rectangle
// against the roots: tallied (CHILD below) by what rides what, as a child takes its host's place.
function checkPairs(draw, child) {
  const r = roots(draw)
  let pairs = 0
  for (const a of r)
    for (const b of r)
      if (a !== b && BuildOrder.precedes(a, b)) {
        pairs++
        if (draw.pos.get(a.id) > draw.pos.get(b.id)) assert.fail(`${a.id} before ${b.id} but drawn after it`)
      }
  for (const c of draw.nodes) {
    if (!c.host || c.kind === 'rim') continue
    let h = c
    while (h.host) h = h.host
    for (const b of r)
      if (b !== h && ((BuildOrder.behind(c, b) && draw.pos.get(c.id) > draw.pos.get(b.id)) ||
        (BuildOrder.behind(b, c) && draw.pos.get(b.id) > draw.pos.get(c.id)))) {
        const k = `${c.ref.def.id} on ${h.ref.def ? h.ref.def.id : h.kind} / ${b.kind}`
        child[k] = (child[k] || 0) + 1
      }
  }
  return pairs
}
// The point P against a solid rectangle s: s wholly in front of it, wholly behind it.
const front = (s, x, y) => (x <= s[0] || y <= s[1]) && !(s[2] <= x || s[3] <= y)
const back = (s, x, y) => (s[2] <= x || s[3] <= y) && !(x <= s[0] || y <= s[1])
// a node against an actor at (x, y), by its solid rectangles: 'front', 'behind', or null (neither, or inside it)
function side(n, x, y) {
  const f = n.solid.some(s => front(s, x, y)),
    b = n.solid.some(s => back(s, x, y))
  return f && !b ? 'front' : b && !f ? 'behind' : null
}
// the cell's own test (the slot's): solid wholly behind the cell (cx, cy), none wholly in front
const cellBehind = (n, cx, cy) =>
  n.solid.some(s => (s[2] <= cx || s[3] <= cy) && !(cx + 1 <= s[0] || cy + 1 <= s[1])) &&
  !n.solid.some(s => (cx + 1 <= s[0] || cy + 1 <= s[1]) && !(s[2] <= cx || s[3] <= cy))
const cellFront = (n, cx, cy) =>
  n.solid.some(s => (cx + 1 <= s[0] || cy + 1 <= s[1]) && !(s[2] <= cx || s[3] <= cy)) &&
  !n.solid.some(s => (s[2] <= cx || s[3] <= cy) && !(cx + 1 <= s[0] || cy + 1 <= s[1]))

// A random valid layout: the default with k items (1-60) of those that stand moved to free cells: on the walking
// grid, under no other node's rectangle, crossed by no wall or partition. Their nudge goes (the editor's first move).
const STANDS = new Set(['stand', 'block', 'ceiling'])
const rectOf = ({ it, def }) => {
  const f = Catalog.footprint(def, it.f)
  return [it.x, it.y, it.x + f.w, it.y + f.h]
}
const lines = (() => {
  const out = []
  for (const n of BuildOrder.make(input(B.items)).nodes)
    if (n.x0 === n.x1 || n.y0 === n.y1) out.push([n.x0, n.y0, n.x1, n.y1])
  return out
})()
const crossed = ([x0, y0, x1, y1]) =>
  lines.some(([a, b, c, d]) =>
    a === c ? x0 < a && a < x1 && b < y1 && y0 < d : y0 < b && b < y1 && a < x1 && x0 < c,
  )
const walkable = (x, y) => {
  const i = B.grid.idx(x, y)
  return i >= 0 && (B.grid.flags[i] & BuildGrid.PERSON) !== 0
}
function randomLayout() {
  const items = B.items.slice(),
    z = BuildOrder.legacyZ(items),
    movable = []
  // (not what a counter-top piece stands on: the piece keeps its own x, y)
  const hosts = new Set(items.flatMap(p => p.it.on || []))
  items.forEach((p, i) => {
    if (STANDS.has(p.def.layer) && !p.it.hide && !p.it.at && z(p) != null && !hosts.has(p.it.id)) movable.push(i)
  })
  // how many rectangles take each cell (the default's pantry pieces overlap)
  const taken = new Map()
  const mark = (p, v) => {
    const [x0, y0, x1, y1] = rectOf(p)
    for (let x = x0; x < x1; x++)
      for (let y = y0; y < y1; y++) taken.set(x + ',' + y, (taken.get(x + ',' + y) || 0) + (v ? 1 : -1))
  }
  for (const i of movable) mark(items[i], true)
  const k = 1 + int(60)
  for (let m = 0; m < k; m++) {
    const i = movable[int(movable.length)],
      p = items[i]
    mark(p, false)
    let placed = false
    for (let tries = 0; tries < 30 && !placed; tries++) {
      const x = B.grid.x0 + int(B.grid.w),
        y = B.grid.y0 + int(B.grid.h)
      const q = { it: { ...p.it, x, y }, def: p.def }
      delete q.it.nudge
      const r = rectOf(q)
      let free = !crossed(r)
      for (let cx = r[0]; free && cx < r[2]; cx++)
        for (let cy = r[1]; free && cy < r[3]; cy++) free = walkable(cx, cy) && !taken.get(cx + ',' + cy)
      if (free) {
        items[i] = q
        placed = true
      }
    }
    mark(items[i], true)
  }
  return items
}

// The misses the property accepts, by kind, each counted (the seeded run gives exactly these; one more fails):
//   behind edge      a node wholly behind the actor whose columns meet the actor's (12 px) but not the cell's window
//                    [cx - cy - 1, cx - cy + 1] the slot reads: the actor stands at the cell's side edge (the
//                    pieces hung on walls are roots since phase 2 Task 3, so their ends count: 27, was 25)
//   behind fraction  a node whose solid is wholly behind the point but not the whole cell: a part's or a block
//                    tile's fractional rectangle ends inside the actor's cell
//   … block tile     an actor on the restroom's or the smoking corner's footprint against that block's own tiles:
//                    it goes among them by today's z (the tiles with z at most its x + y before it, the rest after),
//                    as today's merge drew it, whatever their rectangles say (the test below checks the sets)
//   block cap        on a block's own free cells (20 points a layout): the actor's tiles are not exactly today's
//                    set (z at most its own) because the first node outside the block wholly in front of the cell
//                    stops it there (asserted to be that cap, never anything else); GĐ3 Task 11: a piece hung on a
//                    wall caps by its art too where it reaches past its strip (the EXIT door's), 54, was 38
//   block front edge on a block's free cells, an outside node wholly in front of the point drawn before the actor, at
//                    the cell's side edge (as behind edge above); no other outside node is
// Nothing else: no walkable cell inside a node has solid both ways (order.inside), no child's own rectangle is out of
// order with a root (CHILD), no other kind of miss.
const MISSES = {
  'behind block tile': 566,
  'front block tile': 201,
  'block cap': 54,
  'behind edge': 27,
  'behind fraction': 1,
  'block front edge': 1,
}
const INSIDE = {}
const CHILD = {}

test('random valid layouts: the nodes are a permutation, every ordered pair drawn so, no cycle, actors in slot', () => {
  const t0 = performance.now()
  const points = POINTS / LAYOUTS
  let pairs = 0,
    pts = 0,
    moved = 0
  let blockPts = 0
  const miss = {},
    inside = {},
    child = {},
    tally = (o, k) => (o[k] = (o[k] || 0) + 1)
  for (let l = 0; l < LAYOUTS; l++) {
    const items = randomLayout()
    moved += items.filter((p, i) => p !== B.items[i]).length
    const draw = BuildOrder.make(input(items))
    for (const is of draw.issues) {
      assert.equal(is.code, 'order.inside', 'no cycle: ' + JSON.stringify(is))
      tally(inside, draw.nodes[draw.pos.get(is.id)].ref.def.id)
    }
    assert.equal(new Set(draw.nodes.map(n => n.id)).size, draw.nodes.length, 'each node once')
    draw.nodes.forEach((n, i) => assert.equal(draw.pos.get(n.id), i))
    checkChildren(draw)
    pairs += checkPairs(draw, child)
    // actor points: half on walkable cells, half on the walkable cells inside a node's rectangle that are not its
    // solid (a desk's chair row, the smoking pad, the restroom's floor)
    const r = roots(draw),
      end = ends(draw),
      within = r.filter(n => n.ref && n.ref.it && n.x1 > n.x0 && n.y1 > n.y0)
    for (let a = 0; a < points + (l % 2 ? 1 : 0) - 0.5; a++) {
      let x, y
      do {
        if (a % 2) {
          x = B.grid.x0 + rnd() * B.grid.w
          y = B.grid.y0 + rnd() * B.grid.h
        } else {
          const n = within[int(within.length)]
          x = n.x0 + rnd() * (n.x1 - n.x0)
          y = n.y0 + rnd() * (n.y1 - n.y0)
          if (n.solid.some(s => x >= s[0] && x < s[2] && y >= s[1] && y < s[3])) x = -1e9
        }
      } while (!walkable(Math.floor(x), Math.floor(y)))
      const cx = Math.floor(x),
        cy = Math.floor(y),
        c = x - y,
        slot = BuildOrder.actorSlot(draw, B.grid, x, y, x + y)
      pts++
      for (const n of r) {
        const [c0, c1] = colOf(n),
          sd = side(n, x, y)
        if (!sd || !(c - 0.375 < c1 && c0 < c + 0.375)) continue
        const wrong = sd === 'front' ? draw.pos.get(n.id) < slot : end.get(n) >= slot
        if (!wrong) continue
        // an actor on a block drawn a tile at a time goes among its tiles by today's z (a test below)
        if (n.blk !== undefined && draw.inBlock[B.grid.idx(cx, cy)] === n.blk) {
          tally(miss, `${sd} block tile`)
          continue
        }
        const edge = !(cx - cy - 1 < c1 && c0 < cx - cy + 1),
          frac = sd === 'behind' ? !cellBehind(n, cx, cy) : !n.solid.some(s => s[0] >= cx + 1 || s[1] >= cy + 1)
        tally(miss, `${sd} ${edge ? 'edge' : frac ? 'fraction' : 'OTHER ' + n.id}`)
      }
    }
    // on the restroom's and the smoking corner's own free cells: 20 points a layout. Outside the block, no node wholly
    // in front of the point (columns meeting) is drawn before it; among the block's tiles, those drawn before it are
    // exactly those of z at most its own (today's merge), but where the first node in front outside the block (the
    // cap) stops it short, counted in blockCap
    const free = []
    for (const n of r)
      if (n.blk !== undefined && !free.some(f => f.blk === n.blk)) {
        const { it, def } = n.ref,
          cells = Catalog.footprint(def, it.f).cells.filter(c => c[2] !== '#')
        free.push({ blk: n.blk, id: it.id, cells: cells.map(([dx, dy]) => [it.x + dx, it.y + dy]) })
      }
    for (let a = 0; free.length && a < 20; a++) {
      const f = free[a % free.length],
        [cx, cy] = f.cells[int(f.cells.length)],
        x = cx + rnd(),
        y = cy + rnd(),
        z = x + y,
        c = x - y,
        slot = BuildOrder.actorSlot(draw, B.grid, x, y, z)
      blockPts++
      const tiles = r.filter(n => n.blk === f.blk),
        got = tiles.filter(n => draw.pos.get(n.id) < slot).map(n => n.id),
        want = tiles.filter(n => n.z <= z).map(n => n.id)
      if (got.join() !== want.join()) {
        const i = B.grid.idx(cx, cy)
        assert.ok(i >= 0 && slot === Math.max(draw.slot[i], draw.cap[i]), `${f.id} at ${x}, ${y}: ${got} / ${want}`)
        tally(miss, 'block cap')
      }
      for (const n of r) {
        if (n.blk === f.blk || side(n, x, y) !== 'front') continue
        const [c0, c1] = colOf(n)
        if (c - 0.375 < c1 && c0 < c + 0.375 && draw.pos.get(n.id) < slot) {
          const edge = !(cx - cy - 1 < c1 && c0 < cx - cy + 1)
          tally(miss, `block front ${edge ? 'edge' : n.kind + ' ' + n.id}`)
        }
      }
    }
  }
  const ms = performance.now() - t0
  console.log(`${LAYOUTS} layouts (${moved} moves), ${pairs} ordered pairs, ${pts} actor points, ` +
    `${blockPts} on blocks: ${ms.toFixed(0)} ms`)
  console.log('misses', JSON.stringify(miss), 'inside', JSON.stringify(inside), 'children', JSON.stringify(child))
  if (RUNS === 1) {
    assert.deepEqual(miss, MISSES)
    assert.deepEqual(inside, INSIDE)
    assert.deepEqual(child, CHILD)
  } else assert.ok(Object.keys(miss).every(k => !k.includes('OTHER')))
})

test("the default's overlapping rectangles keep today's order: the booth before the café tables", () => {
  const r = roots(B.draw),
    at = id => B.draw.pos.get(id)
  for (const a of r)
    for (const b of r)
      if (a !== b && a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1 && (a.z - b.z || a.ins - b.ins) < 0)
        assert.ok(at(a.id) < at(b.id), `${a.id} before ${b.id}`)
  assert.ok(at('pantry.booth') < at('pantry.cafetable.0'))
  assert.ok(at('pantry.booth') < at('pantry.cafetable.1'))
})

test('the island counter: a stool south of it draws after it, a pot north-west of it before it', () => {
  const items = B.items.map(p => {
    if (p.it.id === 'pantry.stool.3') return { it: { ...p.it, x: 25, y: 4, nudge: undefined }, def: p.def }
    if (p.it.id === 'pot.0') return { it: { ...p.it, x: 21, y: 1 }, def: p.def }
    return p
  })
  const draw = BuildOrder.make(input(items)),
    at = id => draw.pos.get(id)
  assert.ok(at('pantry.stool.3') > at('pantry.island#0'), 'the stool after the counter')
  assert.ok(at('pot.0') < at('pantry.island#0'), 'the pot before the counter')
})

test('a counter-top piece rides the last drawn of its supports: the microwave after the cooler', () => {
  const draw = B.draw
  assert.equal(draw.pos.get('pantry.espresso'), draw.pos.get('pantry.cabinet.0#0') + 1)
  assert.equal(draw.nodes[draw.pos.get('pantry.espresso')].host.id, 'pantry.cabinet.0#0')
  // on the cabinet and the drinks cooler, drawn after both
  assert.equal(draw.nodes[draw.pos.get('pantry.microwave')].host.id, 'pantry.drinkfridge#0')
  assert.equal(draw.pos.get('pantry.microwave'), draw.pos.get('pantry.drinkfridge#0') + 1)
})

// On the restroom and the smoking corner, drawn a tile at a time today, an actor goes among the tiles exactly where
// today's z-merge put it: after the tiles whose z is at most its own (x + y, + 0.1 on a stool), before the rest.
test("the blocks drawn a tile at a time: an actor on one is among its tiles as today's merge drew it", () => {
  const draw = B.draw,
    L = B.legacy
  const check = (id, x, y, z) => {
    const slot = BuildOrder.actorSlot(draw, B.grid, x, y, z),
      tiles = draw.nodes.filter(n => n.id.startsWith(id + '#'))
    const got = tiles.filter(n => draw.pos.get(n.id) < slot).map(n => n.id),
      want = tiles.filter(n => n.z <= z).map(n => n.id)
    assert.deepEqual(got, want, `${id} at ${x}, ${y}`)
  }
  assert.equal(L.SMOKE.spots.length, 5)
  for (const sp of L.SMOKE.spots) check('smoke', sp.pt[0], sp.pt[1], sp.pt[0] + sp.pt[1] + (sp.stool ? 0.1 : 0))
  assert.ok(L.WC.walk.length > 10)
  for (const k of L.WC.walk) {
    const [x, y] = k.split(',').map(Number)
    check('wc', x + 0.5, y + 0.5, x + y + 1)
  }
})

test("walkable cells in a footprint: a desk's chair row and the smoking pad come after them", () => {
  const draw = B.draw,
    at = id => draw.pos.get(id)
  for (const d of B.items.filter(p => p.def.id === 'desk'))
    for (const dx of [0, 1])
      assert.ok(
        BuildOrder.actorSlot(draw, B.grid, d.it.x + dx + 0.5, d.it.y + 1.5, d.it.x + dx + d.it.y + 2) > at(d.it.id),
        d.it.id,
      )
  // the pavers are under everyone on the pad
  const s = B.byId.get('smoke').it
  for (let x = s.x + 1; x < s.x + 4; x++)
    for (let y = s.y; y < s.y + 4; y++)
      assert.ok(BuildOrder.actorSlot(draw, B.grid, x + 0.5, y + 0.5, x + y + 1) > at('smoke#0'))
})

// The default: the priority only decides between nodes the pairs leave free. Each node drawn is the first by
// (legacyZ, insertion) of those whose every predecessor is already drawn (brute force: Kahn's own choice at each
// step). A pair the graph leaves free can still come out of today's order when the earlier one waits for a
// predecessor; those are counted for the report (Task 3's golden gate weighs them).
test("the default: each node is the first by (legacyZ, insertion) of those free to draw in today's order", () => {
  const draw = B.draw,
    r = roots(draw),
    rank = (a, b) => a.z - b.z || a.ins - b.ins
  const preds = new Map(r.map(b => [b, r.filter(a => BuildOrder.precedes(a, b))]))
  const drawn = new Set(),
    seq = r.slice().sort((a, b) => draw.pos.get(a.id) - draw.pos.get(b.id))
  for (const n of seq) {
    const free = r.filter(b => !drawn.has(b) && preds.get(b).every(a => drawn.has(a))).sort(rank)
    assert.equal(n.id, free[0].id, `at ${draw.pos.get(n.id)}`)
    drawn.add(n)
  }
  // pairs drawn out of (legacyZ, insertion) order: bound (one reaches the other through the graph) or free
  const n = r.length,
    idx = new Map(r.map((a, i) => [a, i])),
    reach = r.map(() => new Uint8Array(n))
  for (const a of seq.slice().reverse()) {
    const ra = reach[idx.get(a)]
    for (const b of r)
      if (BuildOrder.precedes(a, b)) {
        const j = idx.get(b)
        ra[j] = 1
        for (let k = 0; k < n; k++) if (reach[j][k]) ra[k] = 1
      }
  }
  let bound = 0,
    free = 0
  for (const a of r)
    for (const b of r)
      if (rank(a, b) < 0 && draw.pos.get(a.id) > draw.pos.get(b.id)) reach[idx.get(b)][idx.get(a)] ? bound++ : free++
  console.log(`default: ${r.length} roots; out of (legacyZ, insertion) order: ${free} free pairs, ${bound} bound`)
})

test('the default has nodes of every kind, no issue, and a slot on every cell', () => {
  const draw = B.draw,
    kinds = {}
  for (const n of draw.nodes) kinds[n.kind] = (kinds[n.kind] || 0) + 1
  console.log('default nodes by kind:', JSON.stringify(kinds), 'of', draw.nodes.length)
  for (const k of ['item', 'part', 'wall', 'door', 'rim', 'seg']) assert.ok(kinds[k] > 0, k)
  assert.deepEqual(draw.issues, [])
  // the strips and rims of the shell (web/build-shell.js): a node per wall strip (ref the strip), a node per rim run
  // riding the strip on its edge (GD2 had a rim node per edge: 41)
  assert.deepEqual(draw.nodes.filter(n => n.kind === 'wall' || n.kind === 'door').map(n => [n.id, n.ref]),
    B.shell.strips.map(s => [(s.door ? 'door:' : 'wall:') + s.key, s]).sort((a, b) =>
      draw.pos.get(a[0]) - draw.pos.get(b[0])))
  const rims = draw.nodes.filter(n => n.kind === 'rim')
  assert.deepEqual(rims.map(n => n.id).sort(), ['rim:0,0,n', 'rim:0,0,w', 'rim:0,7,w', 'rim:0,8,w'])
  for (const n of rims) assert.equal(n.host.ref, B.shell.strips[n.ref.strip], n.id)
  assert.equal(rims.reduce((a, n) => a + n.x1 - n.x0 + n.y1 - n.y0, 0), 41)
  // (and GĐ3 Task 6's two pieces hung on the left wall: its glass ledges and its row of books, items now)
  assert.equal(draw.nodes.length, 292 - 41 + 4 + 2, "GD2's nodes, the 41 rims now 4, the ledges and the books")
  assert.equal(draw.slot.length, B.grid.w * B.grid.h)
  // what is out of the grid is drawn first; a cell south of the office comes after the office's back wall
  assert.equal(BuildOrder.actorSlot(draw, B.grid, B.grid.x0 - 5, 0.5, B.grid.x0 - 4.5), 0)
  assert.throws(() => BuildOrder.actorSlot(draw, B.grid, 4.5, 3.5), /z/)
  assert.ok(BuildOrder.actorSlot(draw, B.grid, 4.5, 3.5, 8) > draw.pos.get(roots(draw).find(n => n.kind === 'wall').id))
})

test('walk draws each actor before the node at its slot, by (slot, x + y), and the rest last', () => {
  const draw = { nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }
  const actors = [
    { slot: 3, d: 1, f: 'late' },
    { slot: 1, d: 5, f: 'one-far' },
    { slot: 0, d: 2, f: 'first' },
    { slot: 1, d: 2, f: 'one-near' },
    { slot: 9, d: 0, f: 'unused' },
  ]
  const out = []
  BuildOrder.walk(draw, actors, 4, n => out.push(n.id), a => out.push(a.f))
  assert.deepEqual(out, ['first', 'a', 'one-near', 'one-far', 'b', 'c', 'late'])
  assert.equal(actors[4].f, 'unused', 'past n is left alone')
})

test('a ring is reported and the page goes on: what is stuck in it is drawn last, by (z, insertion)', () => {
  // rectangles never make one (the property test above); a pair test that does: x before y, y before v, v before x
  const ring = new Set(['x>y', 'y>v', 'v>x'])
  const r = BuildOrder.order(
    [
      { id: 'x', z: 0, ins: 0 },
      { id: 'y', z: 1, ins: 1 },
      { id: 'v', z: 2, ins: 2 },
      { id: 'w', z: 3, ins: 3 },
    ],
    (a, b) => ring.has(a.id + '>' + b.id),
  )
  assert.deepEqual(
    r.order.map(n => n.id),
    ['w', 'x', 'y', 'v'],
  )
  assert.deepEqual(r.stuck, ['x', 'y', 'v'])
})

// make() is a build-time step: about 1 ms on the default and 1.5 ms on the heavy layout alone, against the plan's
// target of 2 ms / 10 ms (GD2 Task 2, GD3 Task 4). This unit test runs beside the whole suite, where a median of nine
// carried the load (2.5-4.5 ms seen), so it reads the lowest of 40 samples after ten warm-ups (tests/timing.mjs
// lowest: load only adds time, code really slower is slower in every sample) and fails past 3 ms on the default and
// 10 ms on the heavy layout (town(), GD3 Task 5, adds its own 10 ms). The lowest reads about 1.8 ms, 5.7 ms and 3.6 ms
// (default, heavy, town) on this machine, so the default's limit is 3 ms, not the plan's 2: the plan's figure was
// the best case, and a gate with no slack failed on noise. 2x slower (3.6, 11.5, 7.2 ms) fails the default and the
// heavy layout, 3x all three.
test('make stays a build-time step: under 3 ms on the default and 10 ms on the heavy layout (lowest of 40)', () => {
  const H = heavy(),
    HB = LayoutBuild.build(H)
  // no ring, no walkable cell inside a footprint with solid both ways, no cap below a block cell's slot
  assert.deepEqual(B.draw.issues, [])
  assert.deepEqual(HB.draw.issues, [], 'heavy')
  assert.deepEqual(LayoutBuild.build(DOC, { events: ['christmas'] }).draw.issues, [], 'Christmas')
  const gate = (inp, limit) => lowest(timed(() => BuildOrder.make(inp)), limit)
  const dg = gate(input(B.items), 3),
    hg = gate(input(HB.items, HB), 10),
    d = dg.ms,
    h = hg.ms
  console.log(`make: default ${d.toFixed(2)} ms (${B.draw.nodes.length} nodes), heavy ${h.toFixed(2)} ms ` +
    `(${HB.draw.nodes.length} nodes)`)
  assert.ok(dg.ok, `default ${dg.said}`)
  assert.ok(hg.ok, `heavy ${hg.said}`)
})

// The town (tools/fixtures/town-layout.js, GD3 Task 5): four buildings' wall strips, rims and partitions besides its
// items, as the page builds it (the user's own); make() under 10 ms there too, read the same way.
test('make stays a build-time step on the town: under 10 ms (lowest of 40)', () => {
  const TB = LayoutBuild.build(town(), { own: true })
  assert.deepEqual(TB.draw.issues, [], 'town')
  const g = lowest(timed(() => BuildOrder.make(input(TB.items, TB))), 10)
  console.log(`make: town ${g.ms.toFixed(2)} ms (${TB.draw.nodes.length} nodes)`)
  assert.ok(g.ok, `town ${g.said}`)
})

// A piece hung on a wall is drawn after its wall's strip and after what stands against that wall where their columns
// meet, unless their rectangles put the piece first: the wall cabinet after the fridge beside it (its art covers the
// fridge's edge) and before the cabinets under it, as phase 1 drew them (PantryItems.depths 19.5 + rx / 100).
test('a piece on a wall comes after its strip, and the wall cabinet after the fridge', () => {
  const draw = BuildOrder.make(input(B.items))
  for (const n of draw.nodes)
    if (n.wall) assert.ok(draw.pos.get(n.wall.id) < draw.pos.get(n.id), `${n.id} after ${n.wall.id}`)
  assert.equal(draw.nodes[draw.pos.get('pantry.wallcab')].wall.id, 'wall:0,0,n')
  assert.ok(draw.pos.get('pantry.fridge#0') < draw.pos.get('pantry.wallcab'))
  assert.ok(draw.pos.get('pantry.wallcab') < draw.pos.get('pantry.cabinet.0#0'))
})

// GD3 Task 4: a piece whose mask is not a rectangle (it has '.') is a part per rectangle of its mask's greedy cover (row
// runs of its cells, merged down while [x0, x1) stays the same), drawn once at its first part. Its '.' cells inside
// its box are walkable only when its definition says holes: 'front' (each such cell in front of every part whose
// screen columns hold the cell's middle; Catalog.problems checks it), else they are blocked.
const floorBox = (x0, y0, x1, y1, lv = 0) =>
  Array.from({ length: y1 - y0 }, (_, i) => ({ y: y0 + i, x: x0, n: x1 - x0, st: 'wood-light', lv }))
const openRoom = items => doc({ floors: floorBox(0, 0, 20, 14), walls: [], items })
const walkOn = (b, x, y) => {
  const i = b.grid.idx(x, y)
  return i >= 0 && (b.grid.flags[i] & BuildGrid.PERSON) !== 0
}

// 4-dir rotation (docs/specs/2026-12-05-asset-4dir-rotation-design.md): a turned partition's footprint is its mask
// turned (§1, Rot.cell), a legacy f: 1 is r = 3 for a rot 4 piece (§2), and its two wings ('###' and the '#' under its
// end) are independent render segments (§4.5): someone in a hole goes after each wing behind it and before each wing
// in front of it (its columns meeting the cell's window), at all four angles. A wing's rectangle is what it paints: the
// second's holds the corner cell too (its glass and the corner post reach into it).
test('a partition on open floor: two parts, no order.inside, its holes walkable and drawn after its first part', () => {
  // [turn, its wings' rectangles, each hole with the wings it goes after and before]
  for (const [turn, parts, holes] of [
    [{}, [[12, 10, 15, 11], [14, 10, 15, 12]], [[12, 11, [0], []], [13, 11, [0], [1]]]],
    [{ f: 1 }, [[12, 10, 13, 13], [12, 10, 14, 11]], [[13, 11, [0, 1], []], [13, 12, [0], []]]],
    [{ r: 1 }, [[13, 10, 14, 13], [12, 12, 14, 13]], [[12, 10, [], [0]], [12, 11, [], [0, 1]]]],
    [{ r: 2 }, [[12, 11, 15, 12], [12, 10, 13, 12]], [[13, 10, [1], [0]], [14, 10, [], [0]]]],
    [{ r: 3 }, [[12, 10, 13, 13], [12, 10, 14, 11]], [[13, 11, [0, 1], []], [13, 12, [0], []]]],
  ]) {
    const it = { id: 'p', d: 'partition', x: 12, y: 10, ...turn },
      at = JSON.stringify(turn),
      b = LayoutBuild.build(openRoom([it]), { own: true }),
      draw = b.draw
    assert.deepEqual(draw.issues, [], at)
    const own = draw.nodes.filter(n => n.ref && n.ref.it && n.ref.it.id === 'p')
    assert.deepEqual(own.map(n => [n.id, n.kind]).sort(), [['p#0', 'part'], ['p#1', 'part']], at)
    assert.deepEqual(['p#0', 'p#1'].map(id => draw.nodes[draw.pos.get(id)]).map(n => [n.x0, n.y0, n.x1, n.y1]),
      parts, at)
    for (const [x, y, after, before] of holes) {
      assert.ok(walkOn(b, x, y), `${x},${y} walkable (${at})`)
      const slot = BuildOrder.actorSlot(draw, b.grid, x + 0.5, y + 0.5, x + y + 1)
      for (const k of after) assert.ok(slot > draw.pos.get('p#' + k), `${x},${y} after p#${k} (${at})`)
      for (const k of before) assert.ok(slot <= draw.pos.get('p#' + k), `${x},${y} before p#${k} (${at})`)
    }
    // its '#' cells are not, and the holes are the box's other cells
    const fp = Catalog.footprint(Catalog.get('partition'), turn.r ?? (turn.f ? 3 : 0))
    for (const [dx, dy] of fp.cells) assert.ok(!walkOn(b, 12 + dx, 10 + dy), at)
    assert.equal(fp.cells.length + holes.length, fp.w * fp.h, at)
  }
})

// Each wing's node holds what it paints (web/decor-back.js drawPartition): wing 0 the glass along x (0..2.4, y 0..0.1)
// in the top row, wing 1 the glass along y (x 2.3..2.4, y 0.1..1.9) and the corner post at (2.28, -0.02), so the
// column x 2..3 over both rows, the corner cell (2, 0) in both. A pot on any cell round the box goes after each wing
// it stands in front of and before each it is behind, at all four angles: else a wing's glass or post paints over a
// piece in front of it (the heavy layout's cafe table beside a partition's corner, at r = 0 a pixel change).
test("a partition's wings hold what they paint: a pot round its box sorts by both, at all four angles", () => {
  const PAINTS = [[0, 0, 3, 1], [2, 0, 1, 2]]
  for (const r of [0, 1, 2, 3]) {
    const [w, h] = Rot.size(3, 2, r)
    for (let y = 9; y <= 10 + h; y++)
      for (let x = 11; x <= 12 + w; x++) {
        if (x >= 12 && x < 12 + w && y >= 10 && y < 10 + h) continue
        const items = [{ id: 'p', d: 'partition', x: 12, y: 10, r }, { id: 'q', d: 'pot', x, y }],
          b = LayoutBuild.build(openRoom(items), { own: true }),
          pos = id => b.draw.pos.get(id),
          pot = { x0: x, y0: y, x1: x + 1, y1: y + 1 }
        PAINTS.forEach(([rx, ry, rw, rh], k) => {
          const [a, c, pw, ph] = Rot.rect(3, 2, r, rx, ry, rw, rh),
            e = { x0: 12 + a, y0: 10 + c, x1: 12 + a + pw, y1: 10 + c + ph }
          if (BuildOrder.behind(e, pot)) assert.ok(pos('p#' + k) < pos('q'), `r ${r}: pot ${x},${y} after wing ${k}`)
          if (BuildOrder.behind(pot, e)) assert.ok(pos('q') < pos('p#' + k), `r ${r}: pot ${x},${y} before wing ${k}`)
        })
      }
  }
})

test("a piece with '.' cells that does not declare holes: 'front' blocks them", () => {
  const P = Catalog.get('partition'),
    was = P.holes
  delete P.holes
  try {
    const b = LayoutBuild.build(openRoom([{ id: 'p', d: 'partition', x: 12, y: 10 }]), { own: true })
    assert.ok(!walkOn(b, 12, 11) && !walkOn(b, 13, 11), 'the holes are blocked')
    assert.ok(walkOn(b, 11, 11) && walkOn(b, 12, 12), 'the cells round it are not')
  } finally {
    P.holes = was
  }
  assert.equal(P.holes, 'front')
})

// The property on shells other than the default's: L, U and two (tests/fixtures/shell-shapes.mjs) with random walls on
// their inner edges (cutting the strips and the rims) and random partitions (at all four angles, 4-dir rotation spec
// §4.5, now and then a legacy f: 1) and pots, each on cells
// no other's '#' takes (the layouts the rules refuse, a piece in a hole or a wall in a box, are made too, counted, and
// must not slip past both the rules and the build: each such is refused by fit.overlap / fit.edge, as LayoutRules
// itself says on a sample, and the build reports some of them as order.cycle),
// each layout's shell made by BuildShell over one grid per shape (its flags filled per layout: the floor walkable, the
// pieces' '#' cells not, the partitions' holes walkable). Each layout: no issue (no cycle, no order.inside), the nodes
// a permutation, every pair the graph orders (behind, or overlapping by (z, ins)) drawn so; actor points on walkable
// cells, half in a partition's hole where there is one (after each of its wings behind the hole, before each in
// front): every root whose columns meet the cell's window
// [cx - cy - 1, cx - cy + 1] (the slot's own) and whose solid is wholly behind the cell is drawn (its block) before the
// actor, every root wholly in front of it after. Fix round 2: pieces of more cells (a desk with its chair row, 2 x 2
// plants, a booth, a coffee table, either way round) and pieces hung on the walls (clock, wall cabinet, neon) too; an
// accepted layout with them has no issue at all (no order.parts, no cycle). A hung piece is left out of the actor
// check (its line meets other rectangles only corner to corner at its ends, pairs the graph leaves free, as the
// default's own property counts them under 'behind edge').
const MULTI = ['pantry.coffeetable', 'plants', 'desk', 'pantry.booth'],
  MOUNTS = ['clock', 'pantry.wallcab', 'pantry.neon']
const SHAPE_BASE = ['L', 'U', 'two'].map(name => {
  const d = doc(SHAPES[name]),
    cells = []
  for (const f of d.floors) for (let x = f.x; x < f.x + f.n; x++) cells.push([x, f.y])
  return { name, d, cells, on: new Set(cells.map(c => c.join())), grid: BuildGrid.make(B.island.bounds) }
})
function shapeLayout() {
  const S = SHAPE_BASE[int(SHAPE_BASE.length)],
    on = (x, y) => S.on.has(x + ',' + y),
    walls = S.d.walls.slice(),
    edges = new Set()
  // an inner edge: a floor cell on each side
  const inner = (x, y, side) => on(x, y) && (side === 'n' ? on(x, y - 1) : on(x - 1, y))
  for (let k = int(5); k > 0; k--) {
    const [x, y] = S.cells[int(S.cells.length)],
      side = int(2) ? 'n' : 'w',
      at = i => (side === 'n' ? [x + i, y] : [x, y + i])
    if (!inner(x, y, side)) continue
    let n = 1
    while (n < 4 && inner(...at(n), side) && rnd() < 0.7) n++
    walls.push({ e: `${x},${y},${side}`, n, k: 'wall', st: 'white' })
  }
  for (const w of walls) {
    const [x, y, side] = w.e.split(',')
    for (let i = 0; i < w.n; i++) edges.add(side === 'n' ? `${+x + i},${y},n` : `${x},${+y + i},w`)
  }
  // pieces: their '#' cells on the floor and on no other's '#' cell (so a pot may land in a partition's hole, a
  // partition's '#' in another's hole, a wall inside a partition's box: what LayoutRules refuses); `accepted` says
  // whether the rules take the layout: no piece's cells or holes on another's, no wall on an edge inside a box
  const solidAt = new Set(),
    items = []
  // (turn: { f: 1 } a legacy flip, { r } a turn, read as the build reads them: Rot.of)
  const place = (d, turn) => {
    const def = Catalog.get(d),
      fp = Catalog.footprint(def, Rot.of(turn, def))
    for (let tries = 0; tries < 30; tries++) {
      const [x, y] = S.cells[int(S.cells.length)]
      if (!fp.cells.every(([dx, dy]) => on(x + dx, y + dy) && !solidAt.has(x + dx + ',' + (y + dy)))) continue
      for (const [dx, dy, c] of fp.cells) if (c === '#') solidAt.add(x + dx + ',' + (y + dy))
      const it = { id: d + '.' + items.length, d, x, y, ...turn }
      return items.push({ it, def })
    }
  }
  // partitions at all four angles (spec 4.5), now and then a legacy f: 1 (r = 3)
  for (let k = 1 + int(4); k > 0; k--) place('partition', int(5) === 4 ? { f: 1 } : { r: int(4) })
  for (let k = int(4); k > 0; k--) place('pot', {})
  // pieces of more cells, either way round (the desk's chair row 's' kept free, walkable)
  for (let k = int(3); k > 0; k--) place(MULTI[int(MULTI.length)], int(2) ? { f: 1 } : {})
  // pieces hung on the walls: on 1-3 edges of one wall line (a w run's piece turned, so it lies along it)
  for (let k = int(4); k > 0; k--) {
    const [x, y, side] = [...edges][int(edges.size)].split(','),
      d = MOUNTS[int(MOUNTS.length)],
      def = Catalog.get(d),
      len = def.size[0],
      along = i => (side === 'n' ? `${+x + i},${y},n` : `${x},${+y + i},w`)
    if (!Array.from({ length: len }, (_, i) => along(i)).every(q => edges.has(q))) continue
    const it = { id: d + '.' + items.length, d, at: `${x},${y},${side}`, x: +x, y: +y, ...(side === 'w' ? { f: 1 } : {}) }
    items.push({ it, def })
  }
  // what the rules take: no '#' or hole of a piece on another's cell ('s' on 's' may), no wall inside a box
  const cellsAt = new Map()
  let accepted = true
  for (const { it, def } of items) {
    if (it.at) continue
    const fp = Catalog.footprint(def, Rot.of(it, def)),
      ch = new Map(fp.cells.map(([dx, dy, c]) => [dx + ',' + dy, c]))
    for (let dx = 0; dx < fp.w; dx++)
      for (let dy = 0; dy < fp.h; dy++) {
        const cx = it.x + dx,
          cy = it.y + dy,
          k = cx + ',' + cy,
          c = ch.get(dx + ',' + dy) || 'h'
        for (const o of cellsAt.get(k) || []) if (c !== 's' || o !== 's') accepted = false
        cellsAt.set(k, [...(cellsAt.get(k) || []), c])
        if ((dy > 0 && edges.has(`${cx},${cy},n`)) || (dx > 0 && edges.has(`${cx},${cy},w`))) accepted = false
      }
  }
  const shell = BuildShell.make({ layout: { floors: S.d.floors, walls }, items: [], grid: S.grid }),
    g = S.grid
  g.flags.fill(0)
  for (const [x, y] of S.cells) g.flags[g.idx(x, y)] = BuildGrid.FLOOR | BuildGrid.PERSON
  for (const { it, def } of items)
    if (!it.at)
      for (const [dx, dy, c] of Catalog.footprint(def, Rot.of(it, def)).cells)
        if (c === '#') g.flags[g.idx(it.x + dx, it.y + dy)] &= ~BuildGrid.PERSON
  const holes = []
  for (const { it, def } of items) {
    if (it.d !== 'partition') continue
    const fp = Catalog.footprint(def, Rot.of(it, def)),
      solid = new Set(fp.cells.map(([dx, dy]) => dx + ',' + dy))
    for (let dx = 0; dx < fp.w; dx++)
      for (let dy = 0; dy < fp.h; dy++)
        if (!solid.has(dx + ',' + dy) && g.flags[g.idx(it.x + dx, it.y + dy)] & BuildGrid.PERSON)
          holes.push([it.x + dx, it.y + dy, it.id])
  }
  return { S, items, walls, shell, holes, accepted }
}

test('random shells (L, U, two) with inner walls and partitions: no issue, pairs in order, actors in slot', () => {
  seed = 20261121
  const t0 = performance.now()
  let pairs = 0,
    pts = 0,
    holePts = 0,
    parts = 0,
    rimRuns = 0
  const child = {},
    refused = { layouts: 0, ruled: 0 }
  let mountPts = 0,
    withMount = 0,
    withMulti = 0
  // LAYOUTS layouts the rules take, and the ones they refuse on the way
  for (let l = 0, made = 0; l < LAYOUTS; made++) {
    const { S, items, walls, shell, holes, accepted } = shapeLayout(),
      g = S.grid,
      draw = BuildOrder.make({ items, shell, segs: [], grid: g, legacyZ: BuildOrder.legacyZ(items) })
    // now and then: the rules say the same (fit.overlap or fit.edge exactly when not accepted)
    if (made % 100 === 0) {
      const d = { ...S.d, walls, items: items.map(p => p.it) },
        fit = LayoutRules.check(d, LayoutBuild.build(d, { own: true })).filter(i => /^fit\.(overlap|edge)$/.test(i.code))
      assert.equal(fit.length === 0, accepted, `${S.name} #${l}: ${JSON.stringify(fit)}`)
      refused.ruled++
    }
    if (!accepted) {
      // refused by the rules: the build's safety net may report it, the property is not asked of it
      refused.layouts++
      for (const is of draw.issues) refused[is.code] = (refused[is.code] || 0) + 1
      continue
    }
    l++
    if (items.some(p => p.it.at)) withMount++
    if (items.some(p => MULTI.includes(p.it.d))) withMulti++
    assert.deepEqual(draw.issues, [], `${S.name} #${l}`)
    assert.equal(new Set(draw.nodes.map(n => n.id)).size, draw.nodes.length, 'each node once')
    draw.nodes.forEach((n, i) => assert.equal(draw.pos.get(n.id), i))
    checkChildren(draw)
    pairs += checkPairs(draw, child)
    parts += draw.nodes.filter(n => n.kind === 'part').length
    rimRuns += draw.nodes.filter(n => n.kind === 'rim').length
    const r = roots(draw),
      end = ends(draw)
    for (let a = 0; a < POINTS / LAYOUTS + (l % 2 ? 1 : 0) - 0.5; a++) {
      let cx, cy, i
      do {
        ;[cx, cy] = a % 2 && holes.length ? holes[int(holes.length)] : S.cells[int(S.cells.length)]
        i = g.idx(cx, cy)
      } while (!(g.flags[i] & BuildGrid.PERSON))
      const x = cx + rnd(),
        y = cy + rnd(),
        slot = BuildOrder.actorSlot(draw, g, x, y, x + y)
      pts++
      if (holes.some(h => h[0] === cx && h[1] === cy)) {
        holePts++
        // (its two wings drawn apart, spec 4.5: after each wing behind the hole, before each in front, and one of
        // them always by it)
        const id = holes.find(h => h[0] === cx && h[1] === cy)[2]
        let by = 0
        for (const k of [0, 1]) {
          const n = draw.nodes[draw.pos.get(id + '#' + k)]
          if (!(n.c0 < cx - cy + 1 && cx - cy - 1 < n.c1)) continue
          if (cellBehind(n, cx, cy)) by++, assert.ok(end.get(n) < slot, `in ${id}'s hole ${cx},${cy}: after #${k}`)
          else if (cellFront(n, cx, cy)) by++, assert.ok(draw.pos.get(n.id) >= slot, `${id} ${cx},${cy}: before #${k}`)
        }
        assert.ok(by > 0, `in ${id}'s hole ${cx},${cy}: by a wing`)
      }
      for (const n of r) {
        // (a piece hung on a wall: its line meets others only at its ends, which the graph leaves free; counted)
        if (!(n.c0 < cx - cy + 1 && cx - cy - 1 < n.c1)) continue
        if (n.wall !== undefined) {
          mountPts++
          continue
        }
        const back = cellBehind(n, cx, cy),
          fore = n.solid.some(s => (cx + 1 <= s[0] || cy + 1 <= s[1]) && !(s[2] <= cx || s[3] <= cy)) &&
            !n.solid.some(s => (s[2] <= cx || s[3] <= cy) && !(cx + 1 <= s[0] || cy + 1 <= s[1]))
        if (back) assert.ok(end.get(n) < slot, `${S.name} #${l}: ${n.id} behind ${cx},${cy} but drawn after the actor`)
        if (fore) assert.ok(draw.pos.get(n.id) >= slot, `${S.name} #${l}: ${n.id} in front of ${cx},${cy} drawn before`)
      }
    }
  }
  assert.deepEqual(child, {})
  console.log(`${LAYOUTS} shell layouts: ${pairs} ordered pairs, ${parts} parts, ${rimRuns} rim runs, ${pts} actor ` +
    `points (${holePts} in holes, ${mountPts} pairs with a hung piece left out); with a hung piece ${withMount}, ` +
    `a piece of more cells ${withMulti}; refused by the rules ${JSON.stringify(refused)}: ` +
    `${(performance.now() - t0).toFixed(0)} ms`)
  assert.ok(pts >= POINTS && holePts > POINTS / 5, `${pts} points, ${holePts} in holes`)
  // (a partition's wings drawn apart, spec 4.5, nothing paints over one: no order.parts; the net still reports cycles)
  assert.ok(refused['order.cycle'] > 0 && !refused['order.parts'], 'the safety net reports some refused layout')
  assert.ok(withMount > LAYOUTS / 4 && withMulti > LAYOUTS / 4, `${withMount} with a hung piece, ${withMulti} multi`)
})

// Fix round 1: a piece drawn as parts goes as a whole (what is behind any part before all of them); what the rules
// refuse and still reaches the build (a pot in the partition's hole: behind its second part, in front of its first)
// is reported as order.parts. 4-dir rotation (docs/specs/2026-12-05-asset-4dir-rotation-design.md §4.5): the
// partition's two wings are independent render segments, each drawn at its own node, so a pot forced into its hole
// is drawn between them (after the wing behind it, before the wing in front) and nothing paints over a wing: no
// order.parts; the rules alone refuse it (fit.overlap). A legacy f: 1 is r = 3 (§2), its wings x = 12, y 10..13 and
// the row y = 10, x 12..14 (the cell (13, 10) and the corner it paints into).
test('a partition goes as a whole; a pot forced into its hole is order.parts', () => {
  const wall = { e: '12,12,w', n: 2, k: 'wall', st: 'white' },
    turned = LayoutBuild.build({ ...openRoom([{ id: 'p', d: 'partition', x: 12, y: 10, f: 1 }]), walls: [wall] },
      { own: true }),
    at = id => turned.draw.pos.get(id)
  // the wall along x = 12 from y 12 is behind the wing [12, 10, 13, 13]: before it, and that wing before the other
  assert.deepEqual(['p#0', 'p#1'].map(id => turned.draw.nodes[at(id)]).map(n => [n.x0, n.y0, n.x1, n.y1]),
    [[12, 10, 13, 13], [12, 10, 14, 11]])
  assert.ok(at('wall:12,12,w') < at('p#0') && at('p#0') < at('p#1'))
  assert.deepEqual(turned.draw.issues, [])
  const potDoc = openRoom([{ id: 'p', d: 'partition', x: 12, y: 10 }, { id: 'q', d: 'pot', x: 13, y: 11 }]),
    potted = LayoutBuild.build(potDoc, { own: true }),
    pos = id => potted.draw.pos.get(id)
  assert.ok(pos('p#0') < pos('q') && pos('q') < pos('p#1'), 'the pot between the wing behind it and the one before')
  assert.deepEqual(potted.draw.issues, [])
  assert.ok(!potted.issues.some(i => i.code === 'order.parts'))
  assert.deepEqual(LayoutRules.check(potDoc, potted).filter(i => /^fit\./.test(i.code)).map(i => [i.code, i.id]),
    [['fit.overlap', 'q']])
})
