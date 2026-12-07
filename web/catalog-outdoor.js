// The catalogue's outdoor group: what stands on the island's lawn today (ISLAND.decor, lamps, the rest corner, the
// bears' igloo, the stairs down from the office); the pavilion and the fishing chair, defined here, are in the scenery
// group (GĐ4b Task 6: the builder's "Lakes & mountains" tab). Flowers are no definition: a painted cover layer the
// limits do not count (spec 12.3), registered here as cover.
import { Catalog } from './catalog.js';
import { item } from './catalog-item.js';
import { OUTDOOR_P2_DEFS } from './catalog-outdoor-p2.js';
import { SHINDEN_GARDEN_DEFS } from './catalog-shinden.js';

const outdoor = o => item({ group: 'outdoor', ...o });
export const OUTDOOR_DEFS = [
  // ISLAND.decor: one cell each, never walked over (SkyLogic.lawnWalk); rocks and mushrooms lie in the lawn's bake.
  // A tree's crown is 12 px either side of its cell's middle (TREE_EXT, web/island-art-season.js), inside the cell's
  // own columns (16 px either side): no overhang.
  // Movable since GĐ2 Task 6: a moved one keeps the shape of the cell it left (s, spec 3.3; ItemPaint.shape).
  outdoor({
    id: 'tree',
    rot: 1,
    face0: null,
    max: 120,
    maxBy: { xs: 32, s: 64, l: 144 },
    movable: true,
    height: 40,
    limit: 'plant',
    overhang: 0,
    label: 'tree.island',
    asset: 'plants.island-tree',
  }),
  outdoor({
    id: 'bush',
    rot: 1,
    face0: null,
    max: 120,
    maxBy: { xs: 32, s: 64, l: 144 },
    movable: true,
    height: 14,
    limit: 'plant',
    label: 'bush',
    asset: 'plants.bush',
  }),
  outdoor({
    id: 'rock',
    rot: 1,
    face0: null,
    max: 60,
    maxBy: { xs: 15, s: 30, l: 72 },
    movable: true,
    layer: 'low',
    height: 6,
    label: 'rock',
    asset: 'outdoor.rock',
  }),
  outdoor({
    id: 'mushroom',
    rot: 1,
    face0: null,
    max: 120,
    maxBy: { xs: 32, s: 64, l: 144 },
    movable: true,
    layer: 'low',
    height: 6,
    limit: 'plant',
    label: 'mushroom',
    asset: 'plants.mushroom',
  }),
  // a lamp post: its glass at LAMP_Z (web/island-art.js), a 40 px halo round it
  outdoor({
    id: 'lamp',
    rot: 1,
    face0: null,
    max: 20,
    maxBy: { xs: 5, s: 10, l: 24 },
    movable: true,
    height: 25,
    limit: 'lamp',
    light: { z: 15, r: 20 },
    label: 'lamp',
    asset: 'outdoor.lamp',
  }),
  // the rest corner on the lake's bank: people sit on the bench and fish from the chair's cell, inside the footprint,
  // and walk past both (they block nothing today)
  outdoor({
    id: 'bench',
    rot: 2,
    face0: null,
    flip: 'mirror',
    max: 12,
    maxBy: { xs: 3, s: 6, l: 14 },
    movable: true,
    block: 'none',
    height: 8,
    spots: [{ act: 'bench', tile: [0, 0], pt: [0.5, 0.66], stool: 1, front: true, host: true }],
    label: 'bench',
    asset: 'outdoor.bench',
  }),
  // the fishing chair on a lake's bank, facing +x (GĐ4b Q8: in the scenery tab, movable; it is a fishing spot only
  // while its +x cell is a lake's water, chair.water, web/build-spots.js). Its art has no rod: the angler holds one.
  // As many as the size's lakes (Q3: s 2, m 3, l 4)
  outdoor({
    id: 'fishing-chair',
    rot: 4,
    face0: 'se',
    flip: 'mirror',
    group: 'scenery',
    max: 3,
    maxBy: { xs: 1, s: 2, l: 4 },
    movable: true,
    block: 'none',
    height: 8,
    rules: ['touches-water'],
    spots: [{ act: 'fish', tile: [0, 0], pt: [0.6, 0.5], front: true, host: true }],
    // its art is new (web/build-furniture.js): today the fishing spot is a bare bank cell (the default's chair is
    // hidden, LayoutDefault.HIDDEN, until its first edit)
    asset: 'outdoor.fishing-chair',
  }),
  // the one-pillar pavilion in the lake, on its pillar's cell (its stepping stones are the lake's); its roof is 31 px
  // either side of the pillar's middle (PAVILION_EXT, web/island-art-lake.js), 15 px (15/16 of a column) past the cell.
  // GĐ4b Q7: in the scenery tab, movable, one a lake (pavilion.one), as many as the size's lakes (Q3)
  outdoor({
    id: 'pavilion',
    rot: 1,
    face0: null,
    group: 'scenery',
    max: 3,
    maxBy: { xs: 1, s: 2, l: 4 },
    movable: true,
    ground: 'water',
    height: 44,
    overhang: 0.9375,
    label: 'pavilion',
    asset: 'outdoor.pavilion',
  }),
  // the polar bears' igloo: the bears need one (spec 12.9)
  outdoor({
    id: 'igloo',
    rot: 1,
    face0: null,
    max: 1,
    movable: true,
    size: [2, 2],
    mask: ['##', '##'],
    height: 20,
    asset: 'animals.igloo',
  }),
  // a flight down from the office floor to the lawn: one tile wide, two long. Unflipped it runs down along +x (the
  // east stairs); flipped, along +y (the south stairs). People walk on it. As many as a few raised buildings need,
  // by size (GĐ4a fix wave, US-13: the default's two left none for a second raised building)
  outdoor({
    id: 'stairs',
    rot: 2,
    face0: 'se',
    movable: true,
    max: 6,
    maxBy: { xs: 2, s: 3, l: 6 },
    size: [1, 2],
    mask: ['#', '#'],
    block: 'none',
    height: 8,
    flip: 'kit',
    rules: ['floor-edge'],
    label: 'stairs',
    asset: 'outdoor.stairs',
  }),
  ...OUTDOOR_P2_DEFS,
  ...SHINDEN_GARDEN_DEFS,
];
Catalog.register(OUTDOOR_DEFS);
Catalog.registerCover(['flower']);
