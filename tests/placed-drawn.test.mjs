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
import { MOMENTS, base, drawnAt, placements, thumbsOn } from './placed-drawn.mjs'

test('every inventory card has a picture: on the blank island with two buildings, and on the default', async () => {
  const { LayoutDefault } = loadWeb('layout-default')
  const [mine, today] = await Promise.all([thumbsOn(base()), thumbsOn(LayoutDefault.make())])
  for (const r of [mine, today]) {
    assert.ok(Object.keys(r).length > 50, 'every card asked')
    assert.deepEqual(Object.keys(r).filter(d => !(r[d] >= 1)), [], 'cards with no painting call')
  }
  for (const d of ['block.restroom', 'block.smoking', 'block.kennel', 'igloo', 'stairs', 'block.church'])
    assert.ok(mine[d] >= 1, d)
})

test('every definition the inventory offers, placed, draws on 20/7 and on 20/12', async () => {
  const runs = await Promise.all(MOMENTS.map(async at => {
    const ps = placements(at)
    const placed = ps.filter(p => p.doc)
    return { at, ps, placed, added: await drawnAt(at, placed.map(p => p.doc)) }
  }))
  for (const { at, ps, placed, added } of runs) {
    assert.deepEqual(ps.filter(p => p.skip).map(p => p.d + ': ' + p.skip), [], at + ': each placed somewhere')
    assert.ok(placed.length >= 59, at + ': ' + placed.length)
    assert.deepEqual(placed.filter((p, i) => !(added[i] > 0)).map(p => p.d), [], at + ': placed but not drawn')
    for (const d of ['igloo', 'stairs']) assert.ok(placed.some(p => p.d === d), at + ': ' + d)
  }
})
