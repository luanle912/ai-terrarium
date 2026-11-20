// web/office-draw-static.js: the static part of the island's drawing, sorted once, merged with the frame's own items,
// draws in the order one stable sort of everything (by z, ties in push order) gave before
// (docs/plans/2026-11-20-island-builder-gd1-plan.md, Task 10). The scene op-log (tests/scene-oplog.test.mjs) checks it
// on the real scenes; this checks it on lists with many ties.
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { loadWeb } from './web.mjs'

const { DRAW_GROUP: GR, drawMerged } = loadWeb('office-draw-static')

let seed = 7
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)

test('merging the sorted static entries with the frame items draws what one stable sort of both drew', () => {
  for (let round = 0; round < 200; round++) {
    // the groups in the order the frame pushes them; z on a coarse grid so ties are common
    const order = [GR.PROP, GR.TREE, GR.DESK, GR.SEG, GR.MID, GR.POT, GR.SHELF, GR.LIVE]
    const isStatic = g => [GR.PROP, GR.TREE, GR.SEG, GR.POT, GR.SHELF].includes(g)
    const all = []
    for (const g of order)
      for (let n = Math.floor(rnd() * 6); n > 0; n--) all.push({ g, z: Math.floor(rnd() * 8) / 2, id: all.length })
    const before = [...all].sort((p, q) => p.z - q.z).map(e => e.id)
    const drawn = []
    const stat = all.filter(e => isStatic(e.g)).map(e => ({ z: e.z, g: e.g, o: e })).sort((p, q) => p.z - q.z)
    const liveIds = all.filter(e => !isStatic(e.g)).map(e => e.id)
    const live = all
      .filter(e => !isStatic(e.g))
      // the frame tags its desk and middle groups; the late ones (people, dogs, critters) go untagged
      .map(e => (e.g === GR.LIVE ? { z: e.z } : { z: e.z, g: e.g }))
      .map((it, i) => Object.assign(it, { f: () => drawn.push(liveIds[i]) }))
    drawMerged(stat, live, s => drawn.push(s.o.id))
    assert.deepEqual(drawn, before)
  }
})
