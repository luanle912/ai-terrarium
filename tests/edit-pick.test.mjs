// EditPick (web/edit-pick.js, GĐ2 Task 12): the builder's screen <-> cell and the item under the pointer, at the
// page's own fractional scale and any zoom and pan of the camera.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { heavy } from '../tools/fixtures/heavy-layout.js'
import { town } from '../tools/fixtures/town-layout.js'

const { EditPick } = loadWeb('edit-pick')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutOps } = loadWeb('layout-ops')

const built = LayoutBuild.build(LayoutDefault.make())
const { OX, OY, LW, LH } = built.frame
const raised = EditPick.raisedOf(built)
const viewOf = (k, z, tx, ty) => ({
  ...{ k, OX, OY, LW, LH, cam: { z, tx, ty } },
  rect: { left: 37.5, top: 12.25, width: LW * k },
})
const CAMS = [
  [0, 0],
  [-412.5, 133.25],
  [903.75, -1288.5],
]

test('every cell of the island comes back from its own middle, at every k, zoom and camera place', () => {
  const { minX, maxX, minY, maxY } = built.island.bounds
  let n = 0,
    behind = 0
  for (const k of [1, 2, 4, 1.3478260869565217])
    for (const z of [1, 2.5, 4])
      for (const [tx, ty] of CAMS) {
        const view = viewOf(k, z, tx, ty)
        for (let y = minY; y < maxY; y++)
          for (let x = minX; x < maxX; x++) {
            const up = raised(x, y),
              [sx, sy] = EditPick.tileToScreen(x + 0.5, y + 0.5, up ? 8 : 0, view),
              r = EditPick.screenToTile(sx, sy, view, raised)
            n++
            if (up || r.z === 0) {
              assert.deepEqual(r, { x, y, z: up ? 8 : 0 }, `${x},${y} at k ${k}, z ${z}, cam ${tx},${ty}`)
              continue
            }
            // a lawn cell whose middle lies on the corner of a raised cell: that floor's top is drawn over it
            behind++
            const near = r.x - x <= 1 && r.y - y <= 1 && r.x >= x && r.y >= y
            assert.ok(raised(r.x, r.y) && near, `${x},${y} -> ${r.x},${r.y}`)
          }
      }
  assert.ok(n > 4 * 9 * 2000, `${n} cells tried`)
  // only the lawn's cells along a raised floor's back edges (the office's and the restroom block's), about 43 a view
  let edge = 0
  for (let y = minY; y < maxY; y++)
    for (let x = minX; x < maxX; x++)
      if (!raised(x, y) && (raised(x + 1, y) || raised(x, y + 1) || raised(x + 1, y + 1))) edge++
  assert.ok(behind <= 4 * 9 * edge, `${behind} behind a floor's back edge, ${edge} such cells a view`)
})

test('the office floor answers at z 8, the lawn at z 0', () => {
  const view = viewOf(1.3478260869565217, 2.5, -412.5, 133.25)
  const at = (x, y, z) => EditPick.screenToTile(...EditPick.tileToScreen(x + 0.5, y + 0.5, z, view), view, raised)
  assert.deepEqual(at(5, 5, 8), { x: 5, y: 5, z: 8 })
  assert.deepEqual(at(-3, 5, 0), { x: -3, y: 5, z: 0 })
  // with no floor at all, z 0
  assert.equal(EditPick.screenToTile(...EditPick.tileToScreen(5.5, 5.5, 0, view), view, () => false).z, 0)
})

// the screen point at the middle of an item's drawn box
const middle = (b, id, view, up = 0.5) => {
  const { it, def } = b.byId.get(id),
    [w, h] = it.f ? [def.size[1], def.size[0]] : def.size,
    [nx, ny] = it.nudge || [0, 0]
  const z = (raised(it.x, it.y) ? 8 : 0) + def.height * up
  return EditPick.tileToScreen(it.x + nx + w / 2, it.y + ny + h / 2, z, view)
}

test('the middle of desk.0 picks desk.0; a pot standing in front of the desk wins over it', () => {
  for (const [tx, ty] of CAMS) {
    const view = viewOf(2, 2.5, tx, ty)
    assert.equal(EditPick.pickItem(built, view, ...middle(built, 'desk.0', view)), 'desk.0')
    const { doc, id } = LayoutOps.addItem(LayoutDefault.make(), { d: 'pot', x: 3, y: 3 })
    const b = LayoutBuild.build(doc),
      pt = middle(b, id, view, 0.8)
    assert.equal(EditPick.pickItem(built, view, ...pt), 'desk.0', 'without the pot the point is on the desk')
    assert.equal(EditPick.pickItem(b, view, ...pt), id)
  }
})

test('a tree is picked well above its cell, where its crown is drawn; open lawn picks nothing', () => {
  const view = viewOf(1.3478260869565217, 1, 0, 0)
  assert.equal(EditPick.pickItem(built, view, ...middle(built, 'tree.11.-12', view, 0.9)), 'tree.11.-12')
  assert.equal(EditPick.pickItem(built, view, ...EditPick.tileToScreen(-200, -200, 0, view)), null)
  // a rock lies in the bake under every node: still picked
  assert.equal(EditPick.pickItem(built, view, ...middle(built, 'rock.8.-5', view)), 'rock.8.-5')
})

test('a pick and a cell under the pointer cost well under 0.3 ms on heavy()', () => {
  const b = LayoutBuild.build(heavy(), { own: true }),
    view = viewOf(1.3478260869565217, 2.5, -412.5, 133.25),
    rb = EditPick.raisedOf(b)
  EditPick.pickItem(b, view, 0, 0)
  const pts = []
  for (let i = 0; i < 400; i++) pts.push(EditPick.tileToScreen(-5 + (i % 48), -17 + ((i * 7) % 47), 0, view))
  const per = []
  for (let round = 0; round < 3; round++) {
    const t0 = performance.now()
    for (const [sx, sy] of pts) {
      EditPick.pickItem(b, view, sx, sy)
      EditPick.screenToTile(sx, sy, view, rb)
    }
    per.push((performance.now() - t0) / pts.length)
  }
  per.sort((a, c) => a - c)
  assert.ok(per[0] < 0.1, `${per.map(v => v.toFixed(4)).join(', ')} ms a move`)
})

test('the pantry: wall pieces, pendants, the counter and what stands on it are picked where they are drawn', () => {
  for (const [tx, ty] of CAMS) {
    const view = viewOf(1.3478260869565217, 2.5, tx, ty),
      at = (x, y, z) => EditPick.pickItem(built, view, ...EditPick.tileToScreen(x, y, z, view))
    // the wall cabinet's sprite (38-51.5 px up the back wall, from x 21.45) and the neon sign's (40-52, from 23.6)
    assert.equal(at(22.45, 0.2, 8 + 45), 'pantry.wallcab')
    assert.equal(at(25.05, 0.05, 8 + 46), 'pantry.neon')
    // its tube, under the sign, 32.5-40 px up (its mount [32, 54] since GĐ3 Task 15)
    // (just off the wall, where the old 40-58 box missed its foot)
    for (const x of [24.2, 25.2, 25.7])
      for (const z of [32.5, 33, 36, 40]) assert.equal(at(x, 0.1, 8 + z), 'pantry.neon', `tube at ${x}, ${z}`)
    // each pendant's shade, round light.z 32 at its art's middle
    assert.equal(at(22.3, 2.85, 8 + 32), 'pantry.pendant.0')
    assert.equal(at(24.1, 2.85, 8 + 32), 'pantry.pendant.1')
    // under the pendants the bar island; along the back the fridge and the counter
    for (const id of ['pantry.island', 'pantry.fridge', 'pantry.cabinet.0'])
      assert.equal(EditPick.pickItem(built, view, ...middle(built, id, view)), id, id)
    // the espresso machine and the grinder on the counter's top (14 px), at their art's middle
    for (const id of ['pantry.espresso', 'pantry.grinder']) {
      const { it, def } = built.byId.get(id)
      assert.equal(at(it.x + it.nudge[0] + 0.3, it.y + it.nudge[1] + 0.3, 8 + 14 + def.height / 2), id, id)
    }
  }
})

// GĐ3 Task 8: the stairs, the clock and the usage board are movable (the shell's edits move them), so a click picks
// them as it picks any movable item; until then they were fixed and a click fell through to the item behind.
test('a click on the stairs picks them; the clock and the board on the walls are picked too', () => {
  const { Catalog } = loadWeb('catalog')
  for (const id of ['stairs.east', 'stairs.south']) {
    const view = viewOf(1.3478260869565217, 2.5, -412.5, 133.25),
      { it, def } = built.byId.get(id),
      [w, h] = it.f ? [def.size[1], def.size[0]] : def.size
    let any = 0,
      picked = 0
    // a fine grid over the stairs' drawn box
    for (let i = 0; i <= 20; i++)
      for (let j = 0; j <= 20; j++)
        for (const z of [0, 4, 8]) {
          const pt = EditPick.tileToScreen(it.x + (w * i) / 20, it.y + (h * j) / 20, z, view),
            got = EditPick.pickItem(built, view, ...pt),
            all = EditPick.pickAny(built, view, ...pt)
          // whatever a click picks there is movable or an event's piece (a fixed item is never picked)
          if (got) {
            const d = Catalog.get(built.byId.get(got).it.d)
            assert.ok(d.movable || d.event, `${got} is movable`)
          }
          if (all !== id) continue
          any++
          if (got === id) picked++
        }
    assert.ok(any > 50, `${id}: pickAny finds the stairs (${any} points)`)
    assert.equal(picked, any, `${id}: wherever pickAny finds the stairs, a click picks them`)
  }
  const view = viewOf(2, 1, 0, 0)
  for (const id of ['clock', 'usage-board'])
    for (const p of built.items.filter(q => q.def.id === id)) {
      const b = EditPick.box(built, p.it.id, new Float64Array(7))
      assert.ok(b, `${p.it.id} has a box`)
      const pt = EditPick.tileToScreen((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[4] + b[5] / 2, view)
      assert.equal(EditPick.pickAny(built, view, ...pt), p.it.id)
      assert.equal(EditPick.pickItem(built, view, ...pt), p.it.id)
    }
})

test('box: the box an item is picked by; a lake\'s and a mountain\'s their mask\'s, none for the falls or a blocker',
  () => {
  const out = new Float64Array(7)
  assert.ok(EditPick.box(built, 'desk.0', out))
  const { it, def } = built.byId.get('desk.0')
  assert.equal(out[0], it.x + (it.nudge ? it.nudge[0] : 0))
  assert.equal(out[5], def.height)
  // (GĐ4b Task 4: the lake and the mountain are picked by their masks, their box the mask's, up their height)
  for (const id of ['lake', 'mountain']) {
    const p = built.byId.get(id)
    assert.ok(EditPick.box(built, id, out), id)
    assert.deepEqual([...out], [p.it.x, p.it.y, p.it.x + p.def.size[0], p.it.y + p.def.size[1], 0, p.def.height, 0], id)
  }
  for (const p of built.items.filter(q => q.def.id === 'scenery.falls' || q.def.id === 'blocker'))
    assert.equal(EditPick.box(built, p.it.id, out), null, p.it.id)
})

// Task 16: the free slot under the pointer, for a counter-top piece being placed or dragged.
test('pickSlot: the free slot of the host under the pointer; a held one only for the piece holding it', () => {
  const view = viewOf(2, 1.5, -40, 25),
    s = (view.k || 1) * view.cam.z
  const scr = r => [view.rect.left + view.cam.tx + s * r.px, view.rect.top + view.cam.ty + s * r.py]
  const slots = EditPick.slots(built)
  const at = (host, slot) => slots.find(r => r.host === host && r.slot === slot)
  // the default's pieces hold their nearest slots: the espresso and the grinder cabinet 0's, the sink and microwave 1's
  assert.deepEqual(['pantry.cabinet.0', 'pantry.cabinet.1'].flatMap(h => [0, 1].map(i => at(h, i).by)),
    ['pantry.espresso', 'pantry.grinder', 'pantry.sink', 'pantry.microwave'])
  for (const r of slots.filter(r => r.by === null)) {
    assert.equal(EditPick.pickSlot(built, view, ...scr(r), 'pantry.espresso'), r, `${r.host} ${r.slot}`)
  }
  // a held slot: none for a new piece, its own for the piece being dragged; nothing for a piece that is not 'top'
  const held = at('pantry.cabinet.0', 0)
  const got = EditPick.pickSlot(built, view, ...scr(held), 'pantry.espresso')
  assert.ok(got === null || got.by === null, 'never a held slot')
  assert.equal(EditPick.pickSlot(built, view, ...scr(held), 'pantry.espresso', 'pantry.espresso'), held)
  assert.equal(EditPick.pickSlot(built, view, ...scr(at('pantry.island', 0)), 'desk'), null)
  // open lawn: no host, no slot
  assert.equal(EditPick.pickSlot(built, view, ...EditPick.tileToScreen(5.5, -8.5, 0, view), 'pantry.espresso'), null)
  // the island's slot comes back where the island moved to (a new build, its records anew)
  const B2 = LayoutBuild.build(LayoutOps.moveItems(LayoutDefault.make(), ['pantry.island'], 0, 2))
  const r2 = EditPick.slots(B2).find(r => r.host === 'pantry.island' && r.slot === 0)
  assert.deepEqual([r2.ax, r2.ay], [23.15, 4.45])
})

test('pickSlot costs well under 0.05 ms a pointer move on heavy() (O(hosts), records made once per Built)', () => {
  const B = LayoutBuild.build(heavy(), { own: true }),
    view = viewOf(2, 1, 0, 0)
  EditPick.pickSlot(B, view, 0, 0, 'pantry.espresso')
  const per = []
  for (let round = 0; round < 3; round++) {
    const t0 = performance.now()
    for (let i = 0; i < 1000; i++) EditPick.pickSlot(B, view, 300 + (i % 200) * 3, 100 + (i % 70) * 4, 'pantry.espresso')
    per.push((performance.now() - t0) / 1000)
  }
  per.sort((a, b) => a - b)
  assert.ok(per[0] < 0.05, `${per.map(v => v.toFixed(4)).join(', ')} ms a call`)
})

// GD3 Task 4 (C25): a piece whose mask is not a rectangle is a node per part; it is picked on any of them, and its box
// is the box of all of them together.
test('a partition: picked at the middle of its second part; its box holds both parts', () => {
  const floors = Array.from({ length: 14 }, (_, y) => ({ y, x: 0, n: 20, st: 'wood-light', lv: 0 }))
  for (const f of [0, 1]) {
    const d = { ...LayoutDefault.blank('m'), floors, walls: [], items: [{ id: 'p', d: 'partition', x: 12, y: 10, f }] },
      b = LayoutBuild.build(d, { own: true }),
      second = b.draw.nodes[b.draw.pos.get('p#1')],
      view = viewOf(2, 1.5, -40, 25),
      out = new Float64Array(7)
    assert.equal(second.kind, 'part')
    const pt = EditPick.tileToScreen((second.x0 + second.x1) / 2, (second.y0 + second.y1) / 2, 10, view)
    // the partition is not movable (pickItem leaves it): pickAny, the same pick over every item
    assert.equal(EditPick.pickAny(b, view, ...pt), 'p', `flip ${f}`)
    assert.ok(EditPick.box(b, 'p', out))
    assert.deepEqual([...out.slice(0, 4)], f ? [12, 10, 14, 13] : [12, 10, 15, 12], `flip ${f}`)
    assert.equal(out[5], 21)
  }
})

// --- GĐ3 Task 13: the level of each cell (carry 1), the edge under the pointer, a host's front (C27)
const TB = LayoutBuild.build(town())
const viewAt = (b, k) => {
  const { OX, OY, LW, LH } = b.frame
  return { k, OX, OY, LW, LH, cam: { z: 1.5, tx: -40.25, ty: 18.5 }, rect: { left: 12.5, top: 7.25, width: LW * k } }
}

test('carry 1: every floor cell of town() (both levels) and its flat restroom come back from their middles', () => {
  const raised = EditPick.raisedOf(TB),
    WC = TB.legacy.WC,
    g = TB.grid
  assert.equal(WC.lv, 0, 'the town restroom is flat')
  let n = 0,
    up = 0
  const check = (x, y, lv) => {
    assert.equal(raised(x, y), lv === 1, `${x},${y}`)
    for (const k of [1, 2, 4]) {
      const view = viewAt(TB, k),
        r = EditPick.screenToTile(...EditPick.tileToScreen(x + 0.5, y + 0.5, lv ? 8 : 0, view), view, raised)
      assert.deepEqual(r, { x, y, z: lv ? 8 : 0 }, `${x},${y} lv ${lv} k ${k}`)
    }
    n++
    up += lv
  }
  for (let y = g.y0; y < g.y0 + g.h; y++)
    for (let x = g.x0; x < g.x0 + g.w; x++) {
      const lv = TB.shell.level[g.idx(x, y)]
      if (lv >= 0) check(x, y, lv)
    }
  for (let y = WC.y0; y < WC.y1; y++) for (let x = WC.x0; x < WC.x1; x++) check(x, y, 0)
  assert.ok(n > 280 && up > 100 && n - up > 100, `${n} cells, ${up} raised`)
  // the default's restroom stands raised, as its office
  const DB = LayoutBuild.build(LayoutDefault.make()),
    R = DB.legacy.WC
  assert.equal(EditPick.raisedOf(DB)(R.x0, R.y0), R.lv !== 0)
})

test('screenToEdge: every edge of the island box comes back, at k 1, 2, 4; one record reused', () => {
  for (const b of [TB, LayoutBuild.build(LayoutDefault.make())]) {
    const raised = EditPick.raisedOf(b),
      { minX, maxX, minY, maxY } = b.island.bounds
    let n = 0,
      hidden = 0,
      rec = null
    for (const k of [1, 2, 4]) {
      const view = viewAt(b, k)
      for (let y = minY; y <= maxY; y++)
        for (let x = minX; x <= maxX; x++)
          for (const [side, fx, fy] of [
            ['n', 0.5, 0.1],
            ['w', 0.1, 0.5],
          ]) {
            const z = raised(x, y) ? 8 : 0,
              [sx, sy] = EditPick.tileToScreen(x + fx, y + fy, z, view),
              t = EditPick.screenToTile(sx, sy, view, raised)
            // behind a raised floor's back edge the floor's top is drawn: its own edge is not the one under the point
            if (t.x !== x || t.y !== y) {
              hidden++
              continue
            }
            const e = EditPick.screenToEdge(sx, sy, view, raised)
            assert.deepEqual({ ...e }, { e: `${x},${y},${side}`, side, x, y }, `${x},${y},${side} k ${k}`)
            rec ??= e
            assert.equal(e, rec, 'the same record')
            n++
            // the far side of the same edge (the cell before it), when that cell is at the same height
            const bx = side === 'n' ? x : x - 1,
              by = side === 'n' ? y - 1 : y
            if (raised(bx, by) !== raised(x, y)) continue
            const [px, py] = side === 'n' ? [x + 0.5, y - 0.1] : [x - 0.1, y + 0.5],
              [ox, oy] = EditPick.tileToScreen(px, py, z, view),
              o = EditPick.screenToTile(ox, oy, view, raised)
            if (o.x !== bx || o.y !== by) continue
            assert.equal(EditPick.screenToEdge(ox, oy, view, raised).e, `${x},${y},${side}`)
          }
      // the middle of a cell is no edge's
      const [mx, my] = EditPick.tileToScreen(minX + 10.5, minY + 10.5, raised(minX + 10, minY + 10) ? 8 : 0, view)
      assert.equal(EditPick.screenToEdge(mx, my, view, raised), null)
    }
    assert.ok(n > 3 * 2 * 1500, `${n} edges`)
    assert.ok(hidden < n / 20, `${hidden} hidden behind a raised floor`)
  }
})

test('C27: a point on the front of a counter or a desk picks it, not the piece on it or the pendant over it', () => {
  const b = LayoutBuild.build(LayoutDefault.make()),
    view = viewAt(b, 2),
    hosts = [...new Set(EditPick.slots(b).map(r => r.host))],
    B = new Array(7)
  assert.ok(hosts.length >= 18)
  let n = 0
  for (const id of hosts) {
    const [x0, , x1, y1, z0, h] = EditPick.box(b, id, B)
    for (let i = 0; i < 20; i++)
      for (const zf of [0.1, 0.5, 0.9]) {
        const at = EditPick.tileToScreen(x0 + ((i + 0.5) / 20) * (x1 - x0), y1 - 0.001, z0 + h * zf, view),
          got = EditPick.pickItem(b, view, ...at)
        const layer = got && b.byId.get(got).def.layer
        assert.ok(layer !== 'top' && layer !== 'ceiling', `${id}: ${got}`)
        n += got === id
      }
  }
  assert.ok(n > hosts.length * 60 * 0.85, `${n} of ${hosts.length * 60} on the host itself`)
})

// GĐ4b Task 4: the big scenery is picked by its masks, as low items are: the water picks the lake, the rock the
// mountain; what stands on the lake (its falls, its pavilion) first, never the lake under them. On town('l').
test('the big scenery by its masks: a lake by its water, a mountain by its rock and shadow; the falls before the lake',
  () => {
    const T = LayoutBuild.build(town('l'), { own: true })
    const { OX, OY, LW, LH } = T.frame
    const view = { k: 1.5, OX, OY, LW, LH, cam: { z: 2, tx: -100, ty: 30 }, rect: { left: 0, top: 0, width: LW * 1.5 } }
    const at = (x, y) => EditPick.tileToScreen(x + 0.5, y + 0.5, 0, view)
    const L = T.island.lakes[0], M = T.island.mountains[0]
    const water = [...L.cells].map(k => k.split(',').map(Number)).find(([x, y]) =>
      T.island.falls.every(f => Math.abs(f.x - x) + Math.abs(f.y - y) > 3) &&
      (!L.pavilion || Math.abs(L.pavilion.pillar.x - x) + Math.abs(L.pavilion.pillar.y - y) > 4))
    assert.equal(EditPick.pickItem(T, view, ...at(...water)), L.id)
    const rock = [...M.cells][0].split(',').map(Number)
    assert.equal(EditPick.pickItem(T, view, ...at(...rock)), M.id)
    for (const f of T.island.falls) {
      // fixed (until GĐ4b Task 5): the hint's, and the lake is not picked through it
      assert.equal(EditPick.pickAny(T, view, ...at(f.x, f.y)), f.id)
    }
    const out = new Float64Array(7)
    assert.ok(EditPick.box(T, L.id, out))
    assert.deepEqual([out[0], out[1]], [L.x, L.y])
  })
