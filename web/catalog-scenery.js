// The catalogue's scenery: the lake, the mountain and the waterfall at the island's edge, in today's large size
// ('l'; the small ones are new art for phase 4b). Their masks are today's cells (ISLAND.pond, ISLAND.mountain), from
// the top-left corner of the cells' bounding box; the lake's life (lotus, duckweed, ducks, the pavilion's stepping
// stones) and the mountain's own falls and pool belong to them. The lake and the mountain move, are placed and are
// removed in the builder (GĐ4b Task 4: what stands on a lake goes with it, LayoutOps.riders); the falls too, on its own
// (Task 5: one cell of a lake's water whose +y side is the sea, plan Q4; its rules are web/layout-rules-scenery.js's).
import { Catalog } from './catalog.js';
import { item } from './catalog-item.js';

const scenery = o => item({ group: 'scenery', layer: 'scenery', ...o });
export const SCENERY_DEFS = [
  // the lake: 's' are the two cells of the inner bank where people bathe (ISLAND.pond.spots)
  scenery({
    id: 'scenery.lake.l',
    max: 1,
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
  // the mountain: its two peaks and the pool under its falls (the pool's four cells are part of the mask)
  scenery({
    id: 'scenery.mountain.l',
    max: 1,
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
  // the waterfall pouring off the island's edge from a lake's lip: one cell of its water whose +y side is the sea
  // (falls.shore, lake.spill: web/layout-rules-scenery.js)
  scenery({
    id: 'scenery.falls',
    max: 1,
    movable: true,
    ground: 'water',
    block: 'none',
    limit: 'falls',
    rules: [],
    asset: 'island.waterfall',
  }),
];
Catalog.register(SCENERY_DEFS);
