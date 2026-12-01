// Today's placements: which catalogue definition (web/catalog-*.js) stands at which anchor cell, flipped or not, and
// how far off the grid, read from today's generators (LayoutDefault's today(), web/layout-default.js, or the
// fixture of today's scene, tests/fixtures/scene-default.json), the office's fixed places (web/office-places.js) and
// PantryItems.LAYOUT. Moved here from tests/catalog-placements.mjs (phase 0), so the default layout
// (web/layout-default.js) and the coverage tests (tests/catalog-coverage.test.mjs) read one rule. Pure: no
// office-scene, no React, no document.
//   Placements.of(scene, { events })  [{ id, cell: [x, y], flip, nudge: [dx, dy], from, u?, n?, event?, why? }];
//                                     events adds what the Christmas event places while it is on (the big tree, the
//                                     cathedral)
//     id     the definition's id (a layout item's d)
//     cell   the anchor cell; for a wall-mounted piece the cell whose edge it hangs on (its side: item-paint.js)
//     nudge  today's off-grid offset of the art from the anchor (signed); the editor clears it on the first move
//     u      a wall-mounted piece's place along its edge, past the anchor (0..1)
//     n      the piece's number among its kind, for the devices whose light is numbered (cafe0.., arcade0..)
//   Placements.BLOCKERS               the blocked office cells no real item explains, each with why
import { PantryItems } from './pantry-items.js';
import { EventLandmark } from './event-landmark.js';
import { EventLogic } from './event-logic.js';
import { OFFICE_PLACES } from './office-places.js';
import { MOUNT_ART } from './mount-side.js';

// Cells of today's BLOCK that no item's mask covers. Phase 5 cleans them up.
const BLOCKERS = [
  [26, 0, 'the end of the kitchen row by the restroom wall: no piece stands there, BLOCK fills the row up to W'],
  [26, 13, 'left over from the first pantry layout (d696e7d): nothing stands there today'],
];

// A pantry piece's anchor: its position rounded to the nearest cell, so the tight mask lands on the cells the art
// covers most, the nudge (at most half a cell either way) is the rest. Two exceptions:
const ANCHOR = {
  // the sofa's back row (5) is the row BLOCK keeps people off; rounded, its y would be 6
  sofa: (x, y) => [Math.round(x), Math.floor(y)],
  // the bar stools stand 0.8 apart: rounded, two would share a cell; floored, each has its own
  stool: (x, y) => [Math.floor(x), Math.floor(y)],
};
const NUMBERED = new Set(['cafetable', 'arcade']);
const near = v => Math.round(v * 1e9) / 1e9;

const fl = Math.floor;
const frac = v => near(v - fl(v));
// a hung piece's u: where its art is drawn from (today's place) less how far past u its painter draws it from (GĐ5 R8:
// its art centred on its span, web/mount-side.js artU), so it draws where it did
const uOf = (id, v) => near(frac(v) - (MOUNT_ART[id] || 0));
const bbox = cells => {
  const c = [...cells].map(k => k.split(',').map(Number));
  return [Math.min(...c.map(p => p[0])), Math.min(...c.map(p => p[1]))];
};

function of(F, { events = false } = {}) {
  const I = F.ISLAND,
    A = OFFICE_PLACES;
  const out = [];
  const put = (id, x, y, from, more = {}) => out.push({ id, cell: [x, y], flip: false, nudge: [0, 0], from, ...more });

  // the office
  F.DESKS.forEach((d, i) => put('desk', d.gx, d.gy, `DESKS[${i}]`));
  A.pots.forEach(([x, y], i) => put('pot', fl(x), fl(y), `pots[${i}]`));
  put('shelf', fl(A.shelf[0]), fl(A.shelf[1]), 'shelf');
  // on the edges: the windows along the back wall, the clock and the EXIT door on the left one
  put('clock', fl(A.clock[0]), fl(A.clock[1]), 'clock', { u: uOf('clock', A.clock[1]) });
  A.windows.forEach((x, i) => put('wall.window', fl(x), 0, `windows[${i}]`, { u: frac(x) }));
  // the EXIT door on the edge of the way out: the cell its leaf's middle stands on (F.door draws the leaf exitLeaf
  // cells along from today's kit), u -0.5: that leaf on the edge's start corner, where people step out, its span the
  // half edges either side (GĐ5 R8 fix round 2, the PO: its old look)
  const leaf = A.exit[1] + A.exitLeaf;
  put('door.exit', fl(A.exit[0]), fl(leaf), 'exit', { u: uOf('door.exit', leaf) });
  // web/office-draw.js draws the board at P(0, 4.9, 50) on the left wall, 78 px toward the back corner (-y)
  put('usage-board', 0, 0, 'office-draw.js usage board', { u: 0 });
  // the left wall's fixed pieces (GĐ3 Task 6): its two glass ledges and its row of books
  put('wall.ledges', 0, fl(A.ledges), 'office-draw-walls.js ledges', { u: frac(A.ledges) });
  put('wall.books', 0, fl(A.books), 'office-draw-walls.js books', { u: uOf('wall.books', A.books) });
  // the floor's paint: each aisle's dashed line (along y from its cell, `mid` across it; flipped along x), the word
  A.aisles.forEach(([x0, y0, x1, y1], i) => {
    const across = y0 === y1,
      o = { n: across ? x1 - x0 : y1 - y0, mid: frac(across ? y0 : x0) };
    put('floor.aisle', fl(x0), fl(y0), `aisles[${i}]`, { flip: across, o });
  });
  const [wx, wy] = A.word.at;
  put('floor.word', fl(wx), fl(wy), 'word', { o: { text: A.word.text, dx: frac(wx), dy: frac(wy) } });

  // the pantry, off the grid today (spec 12.1)
  const seen = {};
  PantryItems.LAYOUT.forEach(([name, rx, ry], i) => {
    const x = 20 + rx,
      [ax, ay] = (ANCHOR[name] || ((u, v) => [Math.round(u), Math.round(v)]))(x, ry);
    const n = (seen[name] = (seen[name] ?? -1) + 1);
    put('pantry.' + name, ax, ay, `LAYOUT[${i}]`, {
      nudge: [near(x - ax), near(ry - ay)],
      ...(NUMBERED.has(name) ? { n } : {}),
    });
  });

  // the lawn
  I.decor.forEach((d, i) => d.kind !== 'flower' && put(d.kind, d.x, d.y, `ISLAND.decor[${i}]`));
  I.lamps.forEach((l, i) => put('lamp', l.x, l.y, `ISLAND.lamps[${i}]`));
  put('bench', I.rest.bench.x, I.rest.bench.y, 'ISLAND.rest.bench');
  put('fishing-chair', I.rest.fish.x, I.rest.fish.y, 'ISLAND.rest.fish');
  put('pavilion', I.pavilion.pillar.x, I.pavilion.pillar.y, 'ISLAND.pavilion.pillar');
  put('igloo', F.BEARS.igloo.x, F.BEARS.igloo.y, 'BEARS.igloo');
  // east stairs unflipped (a run along x, the flight along y), the south ones flipped
  F.STAIRS.forEach((s, i) => put('stairs', s.x, s.y, `STAIRS[${i}]`, { flip: s.side === 'south' }));

  // blocks
  put('block.restroom', F.WC.x0, F.WC.y0, 'WC');
  put('block.smoking', F.SMOKE.x, F.SMOKE.y, 'SMOKE');
  F.DOG_HOUSES.forEach((h, i) => put('block.kennel', h.x, fl(h.y), `DOG_HOUSES[${i}]`));

  // scenery: anchored at the top-left corner of the cells' bounding box
  put('scenery.lake.l', ...bbox(I.pond.cells), 'ISLAND.pond');
  put('scenery.mountain.l', ...bbox([...I.mountain.cells, ...I.mountain.pool.cells]), 'ISLAND.mountain');
  put('scenery.falls', I.waterfall.x, I.waterfall.y, 'ISLAND.waterfall');

  BLOCKERS.forEach(([x, y, why]) => put('blocker', x, y, 'BLOCK', { why }));

  if (events) {
    const tree = EventLogic.TREE_CELLS.map(k => k.split(',').map(Number));
    put('event.big-tree', ...tree[0], 'EventLogic.TREE_CELLS', { event: 'christmas' });
    put('block.church', EventLandmark.SITE.x, EventLandmark.SITE.y, 'EventLandmark.SITE', { event: 'christmas' });
  }
  return out;
}

export const Placements = { of, BLOCKERS };
