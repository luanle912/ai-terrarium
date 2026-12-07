// The catalogue's blocks: the restroom, the smoking corner, the kennels and the cathedral, each one item
// whose logic already takes a rectangle (RestroomLogic.layout, SmokeLogic.layout, DOG_HOUSES, EventLandmark.SITE);
// and the internal blocker. The spots and masks are today's, measured from the block's anchor; phase 1 calls the
// blocks' own logic with the anchor's rectangle (spec 11), so these are the record of what it must give.
// GĐ3 Task 11, the draw order of the blocks that move: BlockTiles thay `parts` (BlockTiles instead of parts). The
// smoking corner is ordered by BlockTiles (web/build-order-blocks.js, a node per piece its loop pushes) and a kennel
// by its one part; at 50 random valid cells each (tests/restroom-move.test.mjs) no order.inside and the draw order's
// property holds, so neither declares more parts. The restroom keeps BlockTiles too (in the draw order they take the
// place of its `parts` below, its rooms' and lobby's boxes).
import { Catalog } from './catalog.js';
import { item } from './catalog-item.js';
import { PLACES_W1_DEFS } from './catalog-places.js';
import { SHINDEN_PLACE_DEFS } from './catalog-shinden.js';

const block = o => item({ group: 'block', layer: 'block', ...o });
// A stall's spot and the basin its user washes at after (RestroomLogic.layout); pts as it gives them.
const stall = (room, n, x, ptx, wash) => ({
  act: 'wc',
  room,
  stall: n,
  tile: [x, 1],
  pt: [ptx, 1.63],
  front: false,
  wash,
});
const basin = (x, y, ptx, pty, prop) => ({ tile: [x, y], pt: [ptx, pty], prop });
const M0 = basin(1, 3, 1.15, 3.55, 'basin-m0'),
  M1 = basin(1, 4, 1.15, 4.35, 'basin-m1'),
  F0 = basin(4, 3, 4.08, 3.35, 'basin-f0'),
  F1 = basin(4, 4, 4.08, 4.15, 'basin-f1');
const smoke = (x, y, ptx, pty, stool) => ({ act: 'smoke', tile: [x, y], pt: [ptx, pty], ...stool, front: true });

export const BLOCK_DEFS = [
  // the restroom block (6 x 7, the default's from the east-back spot): the men's and the women's rooms with their
  // stalls and basins, the lobby along the front. 's' is its walk (WC.walk), '#' the fixtures and walls. Movable since
  // GĐ3 Task 11, as one block against a floor's edge (attach-floor: the floor west of its way in, entered from there
  // only, its level the block's, WC.lv); never flipped (its way in is always on the west).
  block({
    id: 'block.restroom',
    rot: 1,
    face0: null,
    max: 1,
    movable: true,
    flip: 'none',
    size: [6, 7],
    mask: ['######', '#sssss', '#ss#ss', '#ss#ss', '#s##s#', 'ss##s#', '#sssss'],
    height: 39,
    limit: 'restroom',
    rules: ['attach-floor'],
    parts: [
      [0, 0, 3, 5],
      [3, 0, 3, 5],
      [0, 5, 6, 2],
    ],
    entrances: [[0, 5]],
    spots: [
      stall('m', 0, 1, 1.54, M0),
      stall('m', 1, 2, 2.465, M1),
      stall('f', 2, 3, 3.538333333333334, F0),
      stall('f', 3, 4, 4.475, F1),
      stall('f', 4, 5, 5.411666666666667, F0),
    ],
    props: ['basin-m0', 'basin-m1', 'basin-f0', 'basin-f1'],
    label: 'floor.wc',
    asset: 'rooms.restroom',
  }),
  // the smoking corner (4 x 4 from the east-front spot): the planted trough down its west side is solid, the paved
  // pad is walked on, entered from its front row; three on the bench, two standing. Movable since GĐ2 Task 6: its
  // logic (SmokeLogic.layout) and drawing read the build's SMOKE, the rectangle of its item.
  block({
    id: 'block.smoking',
    rot: 1,
    face0: null,
    max: 1,
    movable: true,
    size: [4, 4],
    mask: ['#sss', '#sss', '#sss', 'ssss'],
    height: 40,
    limit: 'smoking',
    entrances: [
      [0, 3],
      [1, 3],
    ],
    spots: [
      smoke(1, 0, 1.8, 0.45, { stool: 1 }),
      smoke(2, 0, 2.7, 0.45, { stool: 1 }),
      smoke(3, 0, 3.6, 0.45, { stool: 1 }),
      smoke(1, 1, 1.55, 1.95),
      smoke(2, 1, 2.95, 1.95),
    ],
    label: 'pergola',
    asset: 'rooms.smoking',
  }),
  // one dog's house against the restroom's east wall; its dog comes and goes by the cell east of it
  block({
    id: 'block.kennel',
    rot: 4,
    face0: 'se',
    max: 3,
    movable: true,
    height: 20,
    limit: 'kennel',
    parts: [[0, 0, 1, 1]],
    label: 'kennel',
    asset: 'animals.kennel',
  }),
  // Notre-Dame of Saigon (EventLandmark): the 4 x 4 building (its MASS boxes) and, two rows in front, the bed of the
  // statue of Our Lady. No event's since GĐ3 Task 12: an item like any, placed all year and moved as one block (never
  // flipped: its art faces one way); the Christmas label dresses it (web/office-draw-cathedral.js). The default holds
  // none and gets it while Christmas is on, as today (LayoutDefault.eventItems, where it has room: web/build-event.js).
  // Its height is its spires' (52 px: GĐ4b Task 3, when the small island's bare top point let it stand there first, its
  // art rose 4 px past the 48 fit.frame took, past the frame)
  block({
    id: 'block.church',
    rot: 1,
    face0: null,
    max: 1,
    movable: true,
    flip: 'none',
    size: [4, 6],
    mask: ['####', '####', '####', '####', '....', '.##.'],
    height: 52,
    limit: 'church',
    parts: [
      [0.375, 0.375, 3.25, 2.625],
      [0.25, 3, 1, 1],
      [2.75, 3, 1, 1],
      [1.25, 3, 1.5, 0.875],
      [1, 5, 2, 1],
    ],
    asset: 'event.cathedral',
  }),
  // A cell people may not walk over though no item stands there: what today's BLOCK holds that no item explains.
  // Today's two (tests/catalog-placements.mjs BLOCKERS, phase 5 cleans them up):
  //   26,0         the end of the kitchen row by the restroom wall, no piece there
  //   26,13        left over from the first pantry layout, nothing there
  item({ id: 'blocker', rot: 1, face0: null, group: 'internal', ground: 'both' }),
  ...PLACES_W1_DEFS,
  ...SHINDEN_PLACE_DEFS,
];
Catalog.register(BLOCK_DEFS);
