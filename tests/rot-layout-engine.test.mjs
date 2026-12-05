// Wave 2 Task 4: unified 4-direction layout engine tests (Catalog, LayoutSlots, LayoutOps, BuildSpots,
// BuildOrder, LayoutRules, LayoutReach, EditPick).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadWeb } from './web.mjs'

const { Rot } = loadWeb('rot')
const { Catalog } = loadWeb('catalog')
for (const f of ['office', 'pantry', 'outdoor', 'blocks', 'scenery', 'event', 'build']) loadWeb('catalog-' + f)
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutOps } = loadWeb('layout-ops')
const { LayoutSlots } = loadWeb('layout-slots')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutReach } = loadWeb('layout-reach')
const { BuildGrid } = loadWeb('build-grid')
const { EditPick } = loadWeb('edit-pick')

const item = (doc, id) => doc.items.find(it => it.id === id)

// A clean open room on a blank medium island (16x12 raised floor, north/west walls, door + stairs so everything is reachable).
function roomDoc(extra = []) {
  const doc = LayoutDefault.blank('m')
  doc.floors = Array.from({ length: 12 }, (_, y) => ({ y: y + 1, x: 4, n: 16, st: 'wood-light', lv: 1 }))
  doc.walls = [
    { e: '4,1,n', n: 16, k: 'wall', st: 'white' },
    { e: '4,1,w', n: 5, k: 'wall', st: 'white' },
    { e: '4,6,w', n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: '4,7,w', n: 6, k: 'wall', st: 'white' },
  ]
  doc.items = [
    { id: 'exit', d: 'door.exit', at: '4,6,w' },
    { id: 'st', d: 'stairs', x: 20, y: 5 },
    ...extra,
  ]
  return doc
}

test('Catalog.footprint & Catalog.parts support r = 0..3 and boolean backward-compat', () => {
  const part = Catalog.get('partition')
  const cells = r => Catalog.footprint(part, r).cells.map(([x, y]) => `${x},${y}`)
  assert.deepEqual(cells(0), ['0,0', '1,0', '2,0', '2,1'])
  assert.deepEqual(cells(1), ['1,0', '1,1', '0,2', '1,2'])
  assert.deepEqual(cells(2), ['0,0', '0,1', '1,1', '2,1'])
  assert.deepEqual(cells(3), ['0,0', '1,0', '0,1', '0,2'])
  assert.deepEqual([Catalog.footprint(part, 1).w, Catalog.footprint(part, 1).h], [2, 3])
  assert.deepEqual([Catalog.footprint(part, 2).w, Catalog.footprint(part, 2).h], [3, 2])
  // boolean true maps rot=4 -> r=3, rot=2 -> r=1
  assert.deepEqual(Catalog.footprint(Catalog.get('desk'), true), Catalog.footprint(Catalog.get('desk'), 3))
  assert.deepEqual(Catalog.footprint(Catalog.get('table.dining'), true), Catalog.footprint(Catalog.get('table.dining'), 1))
  assert.deepEqual(Catalog.footprint(part, false), Catalog.footprint(part, 0))
  assert.equal(Catalog.parts(part, 1).length, 2)
  assert.equal(Catalog.parts(part, 2).length, 2)
})

test('LayoutOps.rotateItems: 4-step CW/CCW cycle, 2-step cycle, rot=1 no-op, flipItems alias', () => {
  let doc = roomDoc([
    { id: 'd1', d: 'desk', x: 8, y: 4 },
    { id: 't1', d: 'table.dining', x: 14, y: 4 },
    { id: 'st1', d: 'pantry.stool', x: 12, y: 8 },
  ])
  // rot=1 is a no-op returning the same document
  assert.equal(LayoutOps.rotateItems(doc, ['st1'], 1), doc)

  // 4-step CW cycle on desk (rot=4)
  const seq = []
  for (let i = 0; i < 4; i++) {
    doc = LayoutOps.rotateItems(doc, ['d1'], 1)
    seq.push(item(doc, 'd1').r ?? 0)
  }
  assert.deepEqual(seq, [1, 2, 3, 0])
  assert.equal('r' in item(doc, 'd1'), false, 'r omitted when 0')
  assert.equal('f' in item(doc, 'd1'), false)

  // CCW step (-1): 0 -> 3 -> 2
  doc = LayoutOps.rotateItems(doc, ['d1'], -1)
  assert.equal(item(doc, 'd1').r, 3)
  doc = LayoutOps.rotateItems(doc, ['d1'], -1)
  assert.equal(item(doc, 'd1').r, 2)

  // 2-step cycle on table.dining (rot=2) via flipItems alias
  doc = LayoutOps.flipItems(doc, ['t1'])
  assert.equal(item(doc, 't1').r, 1)
  doc = LayoutOps.flipItems(doc, ['t1'])
  assert.equal(item(doc, 't1').r, undefined)

  // legacy f=1 on desk (rot=4 -> r=3): rotating +1 wraps to r=0 and drops f
  const leg = roomDoc([{ id: 'd2', d: 'desk', x: 8, y: 4, f: 1 }])
  const after = LayoutOps.rotateItems(leg, ['d2'], 1)
  assert.equal(item(after, 'd2').r, undefined)
  assert.equal(item(after, 'd2').f, undefined)
})

test('on items stay attached to rotated host slots through all 4 rotations and rotate by +step', () => {
  let doc = roomDoc([
    { id: 'cab', d: 'pantry.cabinet', x: 8, y: 4 },
    { id: 'esp', d: 'pantry.espresso', on: ['cab'], slot: 0 },
    { id: 'grn', d: 'pantry.grinder', on: ['cab'], slot: 1 },
    { id: 'dk', d: 'desk', x: 14, y: 4 },
    { id: 'lmp', d: 'lamp.desk', on: ['dk'], slot: 0 },
  ])
  const cabDef = Catalog.get('pantry.cabinet')
  const seenEspPts = new Set()

  for (let expected = 1; expected <= 4; expected++) {
    doc = LayoutOps.rotateItems(doc, ['cab', 'dk'], 1)
    const expR = expected % 4
    const cab = item(doc, 'cab')
    const esp = item(doc, 'esp')
    const grn = item(doc, 'grn')
    const lmp = item(doc, 'lmp')
    assert.equal(cab.r ?? 0, expR)
    assert.equal(esp.r ?? 0, expR, 'espresso rotates with cabinet')
    assert.equal(grn.r ?? 0, expR, 'grinder rotates with cabinet')
    assert.equal(lmp.r ?? 0, expR, 'lamp.desk rotates with desk')
    assert.deepEqual(esp.on, ['cab'])
    assert.equal(esp.slot, 0)
    assert.equal(grn.slot, 1)
    assert.deepEqual(lmp.on, ['dk'])
    assert.equal(lmp.slot, 0)

    const built = LayoutBuild.build(doc, { own: true })
    assert.equal(built.issues.filter(i => i.code === 'top.place').length, 0)
    const [ax, ay] = LayoutSlots.at(cab, cabDef, 0)
    seenEspPts.add(`${ax},${ay}`)
    const placedEsp = built.byId.get('esp').it
    const expPlace = LayoutSlots.place(cab, cabDef, 0)
    assert.equal(placedEsp.x, expPlace.x)
    assert.equal(placedEsp.y, expPlace.y)
  }
  assert.equal(seenEspPts.size, 4, 'slot 0 visits 4 distinct rotated positions')
})

test('partition L-shape at all 4 angles: 2 empty cells walkable, 4 wing cells solid, 2 independent render nodes, EditPick hits wings only', () => {
  const px = 10, py = 5
  const partDef = Catalog.get('partition')
  for (const r of [0, 1, 2, 3]) {
    const doc = roomDoc([{ id: 'pt', d: 'partition', x: px, y: py, ...(r ? { r } : {}) }])
    const built = LayoutBuild.build(doc, { own: true })
    const issues = LayoutRules.check(doc, built, {})
    assert.deepEqual(
      issues.filter(i => i.cls === 'reject' || i.code === 'order.inside' || i.code === 'order.parts' || i.code === 'order.cycle'),
      [],
      `r=${r}: no reject or order issues`,
    )

    // 4 wing cells blocked, 2 concave '.' cells walkable in LayoutReach
    const fp = Catalog.footprint(partDef, r)
    const wings = new Set(fp.cells.map(([dx, dy]) => `${dx},${dy}`))
    assert.equal(wings.size, 4, `r=${r} has 4 wing cells`)
    const reach = LayoutReach.of(built)
    let holeCount = 0
    for (let dy = 0; dy < fp.h; dy++) {
      for (let dx = 0; dx < fp.w; dx++) {
        const cx = px + dx, cy = py + dy
        const idx = built.grid.idx(cx, cy)
        const walkable = (built.grid.flags[idx] & BuildGrid.PERSON) !== 0
        if (wings.has(`${dx},${dy}`)) {
          assert.equal(walkable, false, `r=${r} wing (${dx},${dy}) must be solid`)
        } else {
          holeCount++
          assert.equal(walkable, true, `r=${r} concave hole (${dx},${dy}) must be walkable`)
          assert.equal(LayoutReach.ok(built, reach, [cx, cy]), true, `r=${r} concave hole (${dx},${dy}) reachable`)
        }
      }
    }
    assert.equal(holeCount, 2, `r=${r} has 2 concave cells`)

    // 2 independent wing nodes (no sib linking them as whole)
    const pNodes = built.draw.nodes.filter(n => n.ref && n.ref.it && n.ref.it.id === 'pt')
    assert.equal(pNodes.length, 2, `r=${r}: 2 wing nodes`)
    assert.equal(pNodes[0].sib, null, `r=${r}: wing 0 independent`)
    assert.equal(pNodes[1].sib, null, `r=${r}: wing 1 independent`)

    // Verify concave cell Z-order on r=2 (hole (1,0) & (2,0) between back wing [0,0,1,1] and front wing [0,1,3,2])
    if (r === 2) {
      const i0 = built.draw.pos.get(pNodes[0].id)
      const i1 = built.draw.pos.get(pNodes[1].id)
      const lo = Math.min(i0, i1), hi = Math.max(i0, i1)
      const holeIdx = built.grid.idx(px + 1, py)
      const slot = built.draw.slot[holeIdx]
      assert.ok(slot > lo && slot <= hi, `r=2 hole slot ${slot} sorts strictly between wing ${lo} and wing ${hi}`)
    }

    // EditPick hits all 4 wing cells cleanly
    const { OX, OY, LW, LH } = built.frame
    const view = { k: 1, OX, OY, LW, LH, cam: { z: 1, tx: 0, ty: 0 }, rect: { left: 0, top: 0, width: LW } }
    for (const [dx, dy] of fp.cells) {
      const [sx, sy] = EditPick.tileToScreen(px + dx + 0.5, py + dy + 0.5, 8 + 10, view)
      assert.equal(EditPick.pickItem(built, view, sx, sy), 'pt', `r=${r} wing (${dx},${dy}) picked`)
    }
    // Front-side concave holes on r=0 (0,1) and r=3 (1,1),(1,2) must NOT be picked
    if (r === 0) {
      const [sx, sy] = EditPick.tileToScreen(px + 0.5, py + 1.5, 8, view)
      assert.equal(EditPick.pickItem(built, view, sx, sy), null, 'r=0 hole (0,1) not picked')
    }
    if (r === 3) {
      for (const [dx, dy] of [[1, 1], [1, 2]]) {
        const [sx, sy] = EditPick.tileToScreen(px + dx + 0.5, py + dy + 0.5, 8, view)
        assert.equal(EditPick.pickItem(built, view, sx, sy), null, `r=3 hole (${dx},${dy}) not picked`)
      }
    }
  }
})

test('pantry.foosball outer spots rotate cleanly across all 4 sides with accurate front', () => {
  const x = 10, y = 5
  const want = {
    0: { tiles: [[10, 6], [11, 6]], front: true },
    1: { tiles: [[9, 5], [9, 6]], front: false },
    2: { tiles: [[11, 4], [10, 4]], front: false },
    3: { tiles: [[11, 6], [11, 5]], front: true },
  }
  for (const r of [0, 1, 2, 3]) {
    const doc = roomDoc([{ id: 'fb', d: 'pantry.foosball', x, y, ...(r ? { r } : {}) }])
    const built = LayoutBuild.build(doc, { own: true })
    const sps = built.spots.filter(s => s.key.startsWith('fb#'))
    assert.equal(sps.length, 2, `r=${r} has 2 spots`)
    assert.deepEqual(sps.map(s => s.tile), want[r].tiles, `r=${r} tiles`)
    assert.deepEqual(sps.map(s => s.front), [want[r].front, want[r].front], `r=${r} front`)
  }
})

test('table.dining has 4 spots on both long sides at r=0 and r=1 with accurate front', () => {
  const x = 10, y = 5
  const b0 = LayoutBuild.build(roomDoc([{ id: 'td', d: 'table.dining', x, y }]), { own: true })
  const s0 = b0.spots.filter(s => s.key.startsWith('td#'))
  assert.deepEqual(s0.map(s => s.tile), [[10, 6], [11, 6], [10, 4], [11, 4]])
  assert.deepEqual(s0.map(s => s.front), [false, false, true, true])

  const b1 = LayoutBuild.build(roomDoc([{ id: 'td', d: 'table.dining', x, y, r: 1 }]), { own: true })
  const s1 = b1.spots.filter(s => s.key.startsWith('td#'))
  assert.deepEqual(s1.map(s => s.tile), [[9, 5], [9, 6], [11, 5], [11, 6]])
  assert.deepEqual(s1.map(s => s.front), [true, true, false, false])
})

test('BuildSpots.blocks sets DOG_HOUSES r and door along Rot.frontVec(r, se) for all 4 directions', () => {
  const doc = LayoutDefault.blank('m')
  doc.items = [
    { id: 'k0', d: 'block.kennel', x: 10, y: 10 },
    { id: 'k1', d: 'block.kennel', x: 14, y: 10, r: 1 },
    { id: 'k2', d: 'block.kennel', x: 18, y: 10, r: 2 },
    { id: 'k3', d: 'block.kennel', x: 22, y: 10, r: 3 },
  ]
  const built = LayoutBuild.build(doc, { own: true })
  const H = built.legacy.DOG_HOUSES
  assert.equal(H.length, 4)
  assert.deepEqual(H[0].door, [11, 10])
  assert.deepEqual(H[1].door, [14, 11])
  assert.deepEqual(H[2].door, [17, 10])
  assert.deepEqual(H[3].door, [22, 9])
  assert.equal(H[1].r, 1)
  assert.equal(H[2].r, 2)
  assert.equal(H[3].r, 3)
})

test('all web/*.js modules stay <= 700 lines', () => {
  const webDir = new URL('../web', import.meta.url).pathname
  const over = []
  for (const name of readdirSync(webDir)) {
    if (!name.endsWith('.js')) continue
    const lines = readFileSync(join(webDir, name), 'utf8').split('\n').length
    if (lines > 700) over.push(`${name}: ${lines}`)
  }
  assert.deepEqual(over, [])
})
