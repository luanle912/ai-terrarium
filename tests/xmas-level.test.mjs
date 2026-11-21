// GĐ3 Task 14 carry 1: what the event hangs on a wall sits on that wall at its own level. The restroom block's walls
// stand on its floor (WC.lv: web/office-draw-restroom.js FLOOR_Z = lv · 8), so on a flat block (town(): D flat, the
// block against it, WC.lv 0) their garlands and its doors' wreaths come down 8 px; the shell's walls stand on their
// own floor (GĐ3 Task 14b: web/shell-paint.js draws a strip in its level's projection), so on a flat building (town()
// B) their strings hang under a top 8 px lower than a raised one's; the editor picks the flat block from the lawn
// (EditPick.raisedOf by WC.lv, Task 13). The default (everything at level 1) unchanged.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { loadWeb } from './web.mjs'
import { town, BOX } from '../tools/fixtures/town-layout.js'

const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { EditPick } = loadWeb('edit-pick')
const S = loadWeb('office-scene')
const X = loadWeb('office-draw-xmas')
const I = loadWeb('office-instances')

// The scene adopted from doc: its outer walls, their strings, its doors' wreaths, the restroom's box in the editor
function scene(doc) {
  const built = LayoutBuild.build(doc, { own: true })
  S.adopt(built)
  const box = new Float64Array(7)
  return {
    lv: S.WC.lv,
    lift: S.FLOOR_Z,
    walls: I.WALLS.filter(w => w.kind === 'outer').map(w => ({ ...w })),
    strings: X.STRINGS.filter(s => s.label === 'wall.outer').map(s => ({ id: s.id, at: [...s.at], fir: [...s.fir] })),
    wreaths: X.WREATHS.filter(w => w.door.kind === 'wc').map(w => ({ id: w.door.id, x: w.x, y: w.y, at: w.door.at })),
    wcBox: EditPick.box(built, 'wc', box) ? [...box] : null,
  }
}
// How far a point (sx, sy) of a string is under its wall's top: the face the camera sees, at z, as a screen line.
function under(w, z, sx, sy) {
  const ox = w.face === 'east' ? w.t : 0,
    oy = w.face === 'front' ? w.t : 0,
    [ax, ay] = S.PG(w.a[0] + ox, w.a[1] + oy, z),
    [bx, by] = S.PG(w.b[0] + ox, w.b[1] + oy, z)
  return sy - (ay + ((by - ay) * (sx - ax)) / (bx - ax || 1))
}
// every bulb of each wall's strings between 4 and 5.5 px under the wall's top (the string hangs 4 under the cap; a
// sag of 1 and rounding), the top at `top(w)` px over the lawn; the walls checked
function checkStrings(sc, ids, top) {
  let n = 0
  for (const w of sc.walls.filter(w => ids(w.id))) {
    const own = sc.strings.filter(s => s.id === w.id)
    assert.ok(own.length, w.id + ' has a string')
    for (const s of own)
      for (let i = 0; i < s.at.length; i += 2) {
        const d = under(w, top(w), s.at[i] + 0.5, s.at[i + 1])
        assert.ok(d >= 3 && d <= 6, `${w.id}: a bulb ${d.toFixed(2)} px under the top`)
        n++
      }
  }
  return n
}

const flat = town(),
  raisedDoc = town()
for (const f of raisedDoc.floors) if (f.x === 12 && f.n === 10) f.lv = 1 // D raised: the block at level 1

test('town(): the flat restroom\'s garlands and wreaths on its walls at its level, B\'s on its walls at lv 0', () => {
  const F = scene(flat),
    R = scene(raisedDoc)
  assert.deepEqual([F.lv, R.lv], [0, 1])
  const wc = id => id.startsWith('wc.')
  // a flat block: the wall's top z1 over the lawn; raised: z1 + 8 (the restroom's own FLOOR_Z, lv · 8)
  assert.ok(checkStrings(F, wc, w => F.lv * F.lift + w.z1) > 0)
  assert.ok(checkStrings(R, wc, w => R.lv * R.lift + w.z1) > 0)
  for (const w of F.walls.filter(w => wc(w.id))) assert.equal(w.lift, 0, w.id)
  // the same strings, 8 px apart
  const fs = F.strings.filter(s => wc(s.id)),
    rs = R.strings.filter(s => wc(s.id))
  assert.equal(fs.length, rs.length)
  fs.forEach((s, k) => {
    assert.deepEqual(s.at.filter((_, i) => i % 2 === 0), rs[k].at.filter((_, i) => i % 2 === 0), s.id + ' x')
    s.at.forEach((v, i) => i % 2 && assert.equal(rs[k].at[i] - v, -8, s.id + ' y'))
  })
  // B (lv 0, brick): its walls stand on the lawn's level (lift 0), their strings under that top; A (lv 1): FLOOR_Z
  const inBox = ([x0, y0, x1, y1]) => w => w.a[0] >= x0 && w.a[0] <= x1 && w.a[1] >= y0 && w.a[1] <= y1
  const bIds = F.walls.filter(w => w.id.startsWith('office.') && inBox(BOX.B)(w)).map(w => w.id),
    aIds = F.walls.filter(w => w.id.startsWith('office.') && inBox(BOX.A)(w)).map(w => w.id)
  assert.ok(bIds.length >= 4 && aIds.length >= 4, 'B\'s and A\'s walls')
  for (const w of F.walls.filter(w => bIds.includes(w.id))) assert.equal(w.lift, 0, w.id)
  for (const w of F.walls.filter(w => aIds.includes(w.id))) assert.equal(w.lift, F.lift, w.id)
  assert.ok(checkStrings(F, id => bIds.includes(id), w => w.z1) > 0)
  assert.ok(checkStrings(F, id => aIds.includes(id), w => F.lift + w.z1) > 0)
  // the doors' wreaths: halfway up the doorway's wall from the block's floor
  assert.equal(F.wreaths.length, 2)
  for (const [sc, lv] of [[F, 0], [R, 1]])
    for (const w of sc.wreaths) assert.equal(w.y, Math.round(S.PG(w.at[0], w.at[1], lv * sc.lift + w.at[2])[1]), w.id)
  assert.deepEqual(F.wreaths.map(w => w.y - 8), R.wreaths.map(w => w.y))
  // the editor's box of the block: from the lawn when flat, from 8 px when raised
  assert.equal(F.wcBox[4], 0)
  assert.equal(R.wcBox[4], 8)
})

test('the default (level 1 throughout): strings and wreaths where the office\'s P puts them, as before', () => {
  const D = scene(LayoutDefault.make())
  assert.equal(D.lv, 1)
  for (const w of D.walls) assert.equal(w.lift, 8, w.id)
  assert.ok(checkStrings(D, () => true, w => 8 + w.z1) > 0)
  for (const w of D.wreaths) assert.equal(w.y, Math.round(S.P(w.at[0], w.at[1], w.at[2])[1]), w.id)
})
