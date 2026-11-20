// Today's placements: which catalogue definition (web/catalog-*.js) stands at which anchor cell, flipped or not, and
// how far off the grid, rebuilt from the scene fixture (tests/fixtures/scene-default.json), web/office-instances.js
// and PantryItems.LAYOUT. Evidence for tests/catalog-coverage.test.mjs that the catalogue can describe today's island;
// phase 1 builds the real default layout (LayoutDefault.make): it must MOVE the anchor rule and the signed nudge below
// into web/ and reuse them, not re-derive them (docs/plans/2026-11-20-island-builder-gd1-plan.md, "Bàn giao từ GĐ0").
//   placements({ events })  [{ id, cell: [x, y], flip, nudge: [dx, dy], from, n?, event?, why? }]; events adds what the
//                           Christmas event places while it is on (the big tree, the cathedral)
//     nudge  today's off-grid offset of the art from the anchor (signed); the editor clears it on the first move
//     n      the piece's number among its kind, for the devices whose light is numbered (cafe0.., arcade0..)
//   BLOCKERS                the blocked office cells no real item explains, each with why
import { readFileSync } from 'node:fs'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

export const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/scene-default.json', import.meta.url), 'utf8'))
  .exports

// Cells of today's BLOCK (web/office-scene.js) that no item's mask covers. Phase 5 cleans them up.
export const BLOCKERS = [
  [26, 0, 'the end of the kitchen row by the restroom wall: no piece stands there, BLOCK fills the row up to W'],
  [26, 13, 'left over from the first pantry layout (d696e7d): nothing stands there today'],
]

// Default placements today's island does not draw, each with why: the default layout must keep them undrawn to stay
// bit-exact. tests/catalog-coverage.test.mjs checks each is a default placement with a registered painter.
export const NOT_DRAWN_TODAY = {
  'fishing-chair':
    "today the fishing spot is a bare bank cell; new art from GĐ0 Task 6 — the default layout must not draw it until GĐ2/4b (its art also draws a rod while the fisher draws one)",
}

// A pantry piece's anchor: its position rounded to the nearest cell, so the tight mask lands on the cells the art
// covers most, the nudge (at most half a cell either way) is the rest. Two exceptions:
const ANCHOR = {
  // the sofa's back row (5) is the row BLOCK keeps people off; rounded, its y would be 6
  sofa: (x, y) => [Math.round(x), Math.floor(y)],
  // the bar stools stand 0.8 apart: rounded, two would share a cell; floored, each has its own
  stool: (x, y) => [Math.floor(x), Math.floor(y)],
}
const NUMBERED = new Set(['cafetable', 'arcade'])
const near = v => Math.round(v * 1e9) / 1e9

const fl = Math.floor
const bbox = keys => {
  const c = keys.map(k => k.split(',').map(Number))
  return [Math.min(...c.map(p => p[0])), Math.min(...c.map(p => p[1]))]
}

export function placements({ events = false } = {}) {
  loadI18n('vi')
  globalThis.React ??= { createElement: () => null }
  const { POTS, SHELF, CLOCK, WINDOWS, DOORS, KENNELS, EXIT } = loadWeb('office-instances')
  const { PantryItems } = loadWeb('pantry-items')
  const { EventLandmark } = loadWeb('event-landmark')
  const { EventLogic } = loadWeb('event-logic')
  const F = FIXTURE, I = F.ISLAND
  const out = []
  const put = (id, x, y, from, more = {}) => out.push({ id, cell: [x, y], flip: false, nudge: [0, 0], from, ...more })

  // the office
  F.DESKS.forEach((d, i) => put('desk', d.gx, d.gy, `DESKS[${i}]`))
  POTS.forEach(p => put('pot', fl(p.x), fl(p.y), p.id))
  SHELF.forEach(s => put('shelf', fl(s.at[0]), fl(s.at[1]), s.id))
  CLOCK.forEach(c => put('clock', fl(c.at[0]), fl(c.at[1]), c.id))
  WINDOWS.forEach(w => put('wall.window', fl(w.x), 0, w.id))
  put('door.exit', fl(EXIT.kit[0]), fl(EXIT.kit[1]), DOORS.find(d => d.kind === 'exit').id)
  // web/office-draw.js draws the board at P(0, 4.9, 50) on the left wall, 78 px toward the back corner (-y)
  put('usage-board', 0, 0, 'office-draw.js usage board')

  // the pantry, off the grid today (spec 12.1)
  const seen = {}
  PantryItems.LAYOUT.forEach(([name, rx, ry], i) => {
    const x = 20 + rx,
      [ax, ay] = (ANCHOR[name] || ((u, v) => [Math.round(u), Math.round(v)]))(x, ry)
    const n = (seen[name] = (seen[name] ?? -1) + 1)
    put('pantry.' + name, ax, ay, `LAYOUT[${i}]`, {
      nudge: [near(x - ax), near(ry - ay)],
      ...(NUMBERED.has(name) ? { n } : {}),
    })
  })

  // the lawn
  I.decor.forEach((d, i) => d.kind !== 'flower' && put(d.kind, d.x, d.y, `ISLAND.decor[${i}]`))
  I.lamps.forEach((l, i) => put('lamp', l.x, l.y, `ISLAND.lamps[${i}]`))
  put('bench', I.rest.bench.x, I.rest.bench.y, 'ISLAND.rest.bench')
  put('fishing-chair', I.rest.fish.x, I.rest.fish.y, 'ISLAND.rest.fish')
  put('pavilion', I.pavilion.pillar.x, I.pavilion.pillar.y, 'ISLAND.pavilion.pillar')
  put('igloo', F.BEARS.igloo.x, F.BEARS.igloo.y, 'BEARS.igloo')
  // east stairs unflipped (a run along x, the flight along y), the south ones flipped
  F.STAIRS.forEach((s, i) => put('stairs', s.x, s.y, `STAIRS[${i}]`, { flip: s.side === 'south' }))

  // blocks
  put('block.restroom', F.WC.x0, F.WC.y0, 'WC')
  put('block.smoking', F.SMOKE.x, F.SMOKE.y, 'SMOKE')
  KENNELS.forEach((h, i) => put('block.kennel', h.x, fl(h.y), `DOG_HOUSES[${i}]`))

  // scenery: anchored at the top-left corner of the cells' bounding box
  put('scenery.lake.l', ...bbox(I.pond.cells), 'ISLAND.pond')
  put('scenery.mountain.l', ...bbox([...I.mountain.cells, ...I.mountain.pool.cells]), 'ISLAND.mountain')
  put('scenery.falls', I.waterfall.x, I.waterfall.y, 'ISLAND.waterfall')

  BLOCKERS.forEach(([x, y, why]) => put('blocker', x, y, 'BLOCK', { why }))

  if (events) {
    const tree = EventLogic.TREE_CELLS.map(k => k.split(',').map(Number))
    put('event.big-tree', ...tree[0], 'EventLogic.TREE_CELLS', { event: 'christmas' })
    put('block.church', EventLandmark.SITE.x, EventLandmark.SITE.y, 'EventLandmark.SITE', { event: 'christmas' })
  }
  return out
}
