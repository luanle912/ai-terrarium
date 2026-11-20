// EditPick (web/edit-pick.js, GĐ2 Task 12): the builder's screen <-> cell and the item under the pointer, at the
// page's own fractional scale and any zoom and pan of the camera.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { heavy } from '../tools/fixtures/heavy-layout.js'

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
    [w, h] = it.f ? [def.size[1], def.size[0]] : def.size
  return EditPick.tileToScreen(it.x + w / 2, it.y + h / 2, (raised(it.x, it.y) ? 8 : 0) + def.height * up, view)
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
