// What can be placed shows (GĐ3 Task 15b, the owner's hand test of 21/11): every card of the builder's inventory has a
// picture (its own painter, as /assets draws it: C8), on an island with none of today's restroom, smoking corner,
// kennels or igloo too; and every definition the inventory offers, put down where the builder takes it on a user's
// island, draws: on 20/7 and on 20/12 the island with it makes painting calls the island without it does not
// (tests/placed-drawn.mjs). The igloo stands all year in a user's island (web/office-draw-bears.js); the stairs go
// only where the rules take them (a raised floor's south or east edge) and draw there.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { MOMENTS, TALL, base, drawnAt, ghostsOn, placements, tallestOn, thumbsOn, turnedPlacements }
  from './placed-drawn.mjs'

// (a card's painting calls counted only where they land inside it: a piece drawn off its card is an empty card; the
// clock hangs 33 to 51 px up, GĐ3 Task 15b review I3)
test('every inventory card has a picture: on the blank island with two buildings, and on the default', async () => {
  const { LayoutDefault } = loadWeb('layout-default')
  const [mine, today] = await Promise.all([thumbsOn(base()), thumbsOn(LayoutDefault.make())])
  for (const r of [mine, today]) {
    assert.ok(Object.keys(r).length > 50, 'every card asked')
    assert.deepEqual(Object.keys(r).filter(d => !(r[d].n >= 1)), [], 'cards with no painting call inside them')
    // most of the art's box on the card (the clock framed from its height alone: 0.08; the tall restroom, the hanging
    // pendant and the thin ledges just past their frames: 0.65 to 0.8)
    assert.deepEqual(Object.keys(r).filter(d => !(r[d].on >= 0.5)).map(d => d + ' ' + r[d].on), [],
      'cards with their art mostly off them')
  }
  for (const d of ['block.restroom', 'block.smoking', 'block.kennel', 'igloo', 'stairs', 'block.church', 'clock'])
    assert.ok(mine[d].n >= 1, d)
})

const SCENERY = ['scenery.lake.l', 'scenery.lake.s', 'scenery.mountain.l', 'scenery.mountain.s', 'scenery.falls',
  'pavilion', 'fishing-chair']
// (and on the small and large islands, GĐ4a Task 5: the same, each drawn inside its frame, within the frame's margin)
const sweep = size => async () => {
  const doc = base(size)
  const runs = await Promise.all(MOMENTS.map(async at => {
    const ps = placements(at, doc)
    const placed = ps.filter(p => p.doc)
    return { at, ps, placed, ...(await drawnAt(at, placed.map(p => p.doc), placed.map(p => p.base || null))) }
  }))
  const { LayoutFrame } = loadWeb('layout-frame'), M = LayoutFrame.MARGIN
  for (const { at, ps, placed, added, over } of runs) {
    assert.ok(placed.every(p => p.doc.size === size), size)
    assert.deepEqual(ps.filter(p => p.skip).map(p => p.d + ': ' + p.skip), [], at + ': each placed somewhere')
    assert.ok(placed.length >= 59, at + ': ' + placed.length)
    // (the reindeer item draws as its reindeer, a critter: drawCritter's calls are a mover's, left out here;
    // tests/reindeer-item.test.mjs has its reindeer about it, PO 01/12/2026)
    const drawnBy = d => d === 'event.reindeer'
    assert.deepEqual(placed.filter((p, i) => !(added[i] > 0) && !drawnBy(p.d)).map(p => p.d), [],
      at + ': placed but not drawn')
    for (const d of ['igloo', 'stairs']) assert.ok(placed.some(p => p.d === d), at + ': ' + d)
    // (GĐ4b Task 11 D10: every scenery definition among them, placed and drawn, on each size)
    for (const d of SCENERY) assert.ok(placed.some(p => p.d === d), `${size} ${at}: ${d} not placed`)
    const room = Math.min(M.left, M.top, M.right, M.bottom),
      past = placed.map((p, i) => [p.d, over[i]]).filter(([, o]) => !(o <= room))
    assert.deepEqual(past, [], at + ': drawn past the frame')
  }
}
test('every definition the inventory offers, placed, draws on 20/7 and on 20/12', sweep('m'))
// GĐ5 Task 12 (Q15, Q16), upgraded by the 4-direction rotation (Task 11, spec §1-§3): every definition that turns,
// put down at each of its turns (r 1, 2, 3 as far as it turns, written as the builder writes it: LayoutOps.turnOf;
// a falls pouring over its +x side, a fishing chair facing the lake), draws inside the frame on each size, in summer
// and in winter
const TURNS = [1, 2, 3]
// (at least so many put down at each turn: the 2-way and 4-way pieces at r 1, the 4-way at r 2 and 3)
const LEAST = { 1: 34, 2: 25, 3: 25 }
const turnedSweep = size => async () => {
  const doc = base(size)
  const { LayoutFrame } = loadWeb('layout-frame'), M = LayoutFrame.MARGIN
  const { Catalog } = loadWeb('catalog')
  const { LayoutOps } = loadWeb('layout-ops')
  const room = Math.min(M.left, M.top, M.right, M.bottom)
  const runs = await Promise.all(MOMENTS.map(async at => {
    const ps = TURNS.flatMap(r => turnedPlacements(at, r, doc)), placed = ps.filter(p => p.doc)
    return { at, ps, placed, ...(await drawnAt(at, placed.map(p => p.doc), placed.map(p => p.base || null))) }
  }))
  for (const { at, ps, placed, added, over } of runs) {
    const name = p => `${p.d} r ${p.r}`
    assert.deepEqual(ps.filter(p => p.skip).map(p => name(p) + ': ' + p.skip), [],
      `${size} ${at}: each put down turned`)
    for (const r of TURNS) {
      const n = placed.filter(p => p.r === r).length
      assert.ok(n >= LEAST[r], `${size} ${at} r ${r}: ${n}`)
    }
    for (const d of ['desk', 'pantry.sofa', 'fishing-chair', 'block.kennel', 'partition'])
      for (const r of TURNS) assert.ok(placed.some(p => p.d === d && p.r === r), `${size} ${at}: ${d} r ${r}`)
    for (const d of ['scenery.falls', 'bench', 'stairs', 'table.dining', 'rug'])
      assert.ok(placed.some(p => p.d === d && p.r === 1), `${size} ${at}: ${d} r 1`)
    // each stands turned as the builder writes it: r itself, or f 1 for a 2-way kit piece (the stairs, the aisle, the
    // floor's word: their painters read f)
    for (const p of placed) {
      const def = Catalog.get(p.d), w = LayoutOps.turnOf(def, p.r)
      assert.deepEqual(w, def.flip === 'kit' && def.rot === 2 ? { f: 1 } : { r: p.r }, `${size} ${name(p)}`)
      assert.ok(p.doc.items.some(it => it.d === p.d && (w.f ? it.f === 1 && it.r === undefined : it.r === p.r)),
        `${size} ${name(p)}: turned`)
    }
    assert.deepEqual(placed.filter((p, i) => !(added[i] > 0)).map(name), [], `${size} ${at}: turned, not drawn`)
    assert.deepEqual(placed.map((p, i) => [name(p), over[i]]).filter(([, o]) => !(o <= room)), [],
      `${size} ${at}: turned, drawn past the frame`)
  }
}
for (const size of ['s', 'm', 'l'])
  test(`every turnable definition, at each of its turns, draws inside the frame (${size})`, turnedSweep(size))
test('on the small island too, inside its frame', sweep('s'))
test('on the large island too, inside its frame', sweep('l'))

// GĐ4a Task 5: the tallest pieces (the church, a tree) at the cell highest on the screen the rules take on each size:
// nothing past the frame. GĐ4b Task 11 (D10): the old "highest cell refused for the frame alone" held by construction;
// now each piece there must also draw, inside the frame (its own calls, on the scene or in the island's image), and
// none of its calls may reach past its canvas. The same for every lake and mountain (the mountain is the tallest).
test('the tallest pieces and every lake and mountain at the highest cell each size takes: drawn inside the frame',
  async () => {
  const sizes = ['s', 'm', 'l']
  const runs = await Promise.all(sizes.flatMap(size => MOMENTS.map(at => tallestOn(size, at))))
  runs.forEach((r, i) => {
    const at = `${sizes[Math.floor(i / MOMENTS.length)]} ${MOMENTS[i % MOMENTS.length]}`
    assert.deepEqual(Object.keys(r), TALL)
    for (const d of TALL) {
      const { top, ok } = r[d]
      assert.ok(ok, `${at} ${d}: nowhere`)
      assert.ok(ok.stands, `${at} ${d}: not placed`)
      // the cells above it the rules refuse only for the frame are no higher than it is (the frame is what stops it)
      if (top) assert.ok(top.x + top.y <= ok.x + ok.y, `${at} ${d}`)
      assert.ok(ok.inside > 0, `${at} ${d} at ${ok.x},${ok.y}: no call of its own inside the frame`)
      // (a sprite's own canvas may lose an antialiased edge: 2 px at most, as the church's shadow and the snow's
      // drifts on 20/12 do with or without a scenery piece)
      assert.ok(ok.past <= 2, `${at} ${d} at ${ok.x},${ok.y}: drawn ${ok.past} px past its canvas: ${ok.pastAt}`)
      assert.deepEqual(ok.over, { left: 0, top: 0, right: 0, bottom: 0 }, `${at} ${d} at ${ok.x},${ok.y}: ` +
        JSON.stringify(ok.worst))
    }
  })
})

// GĐ3 Task 15b review I2: the ghost of the first restroom, smoking corner or kennel (the island has none) is the
// piece's picture, made once (not per pointer move) and stamped where it would stand
test('the ghost of the first restroom, smoking corner, kennel: its picture, made once, stamped', async () => {
  const r = await ghostsOn(base())
  for (const d of ['block.restroom', 'block.smoking', 'block.kennel']) {
    const g = r[d]
    assert.equal(g.standIn, true, d)
    assert.ok(g.cells >= 1, d + ': somewhere it may go')
    assert.ok(g.paints >= 1, d + ': an empty picture')
    assert.equal(g.stamped, true, d + ': not stamped')
    assert.deepEqual([g.again, g.same], [0, true], d + ': made again')
  }
})
