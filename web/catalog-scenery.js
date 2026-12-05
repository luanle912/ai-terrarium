// The catalogue's scenery: the lake, the mountain and the waterfall at the island's edge, the lake and the mountain in
// today's large size ('l') and a small one each ('s', GĐ4b Task 7, plan Q9: drawn by the same painters from their
// stamps, web/scenery-stamp.js). Their masks are today's cells (ISLAND.pond, ISLAND.mountain), from
// the top-left corner of the cells' bounding box; the lake's life (lotus, duckweed, ducks, the pavilion's stepping
// stones) and the mountain's own falls and pool belong to them. The lake and the mountain move, are placed and are
// removed in the builder (GĐ4b Task 4: what stands on a lake goes with it, LayoutOps.riders); the falls too, on its own
// (Task 5: one cell of a lake's water whose +y side is the sea, plan Q4; its rules are web/layout-rules-scenery.js's).
// GĐ4b Task 8 (Q3): each definition may be as many as its group's cap of the size (lake s 2 / m 3 / l 4, mountain and
// falls 1 / 2 / 2: Catalog.SIZE_LIMITS), so its max is the medium cap and its maxBy the others (Catalog.problems()).
import { Catalog } from './catalog.js';
import { item } from './catalog-item.js';

const scenery = o => item({ group: 'scenery', layer: 'scenery', ...o });
export const SCENERY_DEFS = [
  // the lake: 's' are the two cells of the inner bank where people bathe (ISLAND.pond.spots)
  scenery({
    id: 'scenery.lake.l',
    rot: 1,
    face0: null,
    max: 3,
    maxBy: { xs: 1, s: 2, l: 4 },
    movable: true,
    size: [14, 13],
    mask: [
      '....s#####....',
      '...#s######...',
      '..##########..',
      '.############.',
      '.############.',
      '#############.',
      '#############.',
      '#############.',
      '.############.',
      '.############.',
      '..############',
      '...###########',
      '...........###',
    ],
    limit: 'lake',
    spots: [
      { act: 'bath', tile: [4, 0], pt: [4.5, 0.5], front: true },
      { act: 'bath', tile: [4, 1], pt: [4.5, 1.5], front: true },
    ],
    asset: 'island.lake',
  }),
  // the small lake (GĐ4b Q9): lakeOf's own shape at 0.55 (web/scenery-stamp.js), about 40 cells; its two bathing
  // cells at its north tip
  scenery({
    id: 'scenery.lake.s',
    rot: 1,
    face0: null,
    max: 3,
    maxBy: { xs: 1, s: 2, l: 4 },
    movable: true,
    size: [7, 7],
    mask: ['.s####.', '#s####.', '######.', '######.', '#######', '#######', '....###'],
    limit: 'lake',
    spots: [
      { act: 'bath', tile: [1, 0], pt: [1.5, 0.5], front: true },
      { act: 'bath', tile: [1, 1], pt: [1.5, 1.5], front: true },
    ],
    asset: 'island.lake-small',
  }),
  // the mountain: its two peaks and the pool under its falls (the pool's four cells are part of the mask)
  scenery({
    id: 'scenery.mountain.l',
    rot: 1,
    face0: null,
    max: 2,
    maxBy: { xs: 1, s: 1, l: 2 },
    movable: true,
    size: [13, 14],
    mask: [
      '###########..',
      '############.',
      '############.',
      '############.',
      '#############',
      '############.',
      '############.',
      '############.',
      '###########..',
      '########.....',
      '#####........',
      '#####........',
      '####.........',
      '###..........',
    ],
    height: 102,
    limit: 'mountain',
    asset: 'island.mountain',
  }),
  // the small mountain (Q9): one peak 64 px tall, the rock behind it out to its 7 x 7 box; no falls, no pool
  scenery({
    id: 'scenery.mountain.s',
    rot: 1,
    face0: null,
    max: 2,
    maxBy: { xs: 1, s: 1, l: 2 },
    movable: true,
    size: [7, 7],
    mask: ['######.', '#######', '#######', '#######', '#######', '######.', '.####..'],
    height: 64,
    limit: 'mountain',
    asset: 'island.mountain-small',
  }),
  // the waterfall pouring off the island's edge from a lake's lip: one cell of its water whose +y side is the sea
  // (falls.shore, lake.spill: web/layout-rules-scenery.js)
  scenery({
    id: 'scenery.falls',
    rot: 2,
    face0: null,
    flip: 'mirror',
    max: 2,
    maxBy: { xs: 1, s: 1, l: 2 },
    movable: true,
    ground: 'water',
    block: 'none',
    limit: 'falls',
    rules: [],
    asset: 'island.waterfall',
  }),
];
Catalog.register(SCENERY_DEFS);
