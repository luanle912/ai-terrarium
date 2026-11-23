// The catalogue's outdoor group: what stands on the island's lawn today (ISLAND.decor, lamps, the rest corner, the
// pavilion, the bears' igloo, the stairs down from the office). Flowers are no definition: a painted cover layer the
// limits do not count (spec 12.3), registered here as cover.
import { Catalog } from './catalog.js';
import { item } from './catalog-item.js';

const outdoor = o => item({ group: 'outdoor', ...o });
export const OUTDOOR_DEFS = [
  // ISLAND.decor: one cell each, never walked over (SkyLogic.lawnWalk); rocks and mushrooms lie in the lawn's bake.
  // A tree's crown is 12 px either side of its cell's middle (TREE_EXT, web/island-art-season.js), inside the cell's
  // own columns (16 px either side): no overhang.
  // Movable since GĐ2 Task 6: a moved one keeps the shape of the cell it left (s, spec 3.3; ItemPaint.shape).
  outdoor({
    id: 'tree',
    max: 120,
    maxBy: { s: 80, l: 180 },
    movable: true,
    height: 40,
    limit: 'plant',
    overhang: 0,
    label: 'tree.island',
    asset: 'plants.island-tree',
  }),
  outdoor({
    id: 'bush',
    max: 120,
    maxBy: { s: 80, l: 180 },
    movable: true,
    height: 14,
    limit: 'plant',
    label: 'bush',
    asset: 'plants.bush',
  }),
  outdoor({
    id: 'rock',
    max: 60,
    maxBy: { s: 38, l: 90 },
    movable: true,
    layer: 'low',
    height: 6,
    label: 'rock',
    asset: 'outdoor.rock',
  }),
  outdoor({
    id: 'mushroom',
    max: 120,
    maxBy: { s: 80, l: 180 },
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
    max: 20,
    maxBy: { s: 12, l: 30 },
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
    max: 12,
    maxBy: { s: 8, l: 18 },
    movable: true,
    block: 'none',
    height: 8,
    spots: [{ act: 'bench', tile: [0, 0], pt: [0.5, 0.66], stool: 1, front: true, host: true }],
    label: 'bench',
    asset: 'outdoor.bench',
  }),
  outdoor({
    id: 'fishing-chair',
    max: 1,
    block: 'none',
    height: 8,
    rules: ['touches-water'],
    spots: [{ act: 'fish', tile: [0, 0], pt: [0.6, 0.5], front: true, host: true }],
    // its art is new (web/build-furniture.js): today the fishing spot is a bare bank cell
    asset: 'outdoor.fishing-chair',
  }),
  // the one-pillar pavilion in the lake, on its pillar's cell (its stepping stones are the lake's); its roof is 31 px
  // either side of the pillar's middle (PAVILION_EXT, web/island-art-lake.js), 15 px (15/16 of a column) past the cell
  outdoor({
    id: 'pavilion',
    max: 1,
    ground: 'water',
    height: 44,
    overhang: 0.9375,
    label: 'pavilion',
    asset: 'outdoor.pavilion',
  }),
  // the polar bears' igloo: the bears need one (spec 12.9)
  outdoor({ id: 'igloo', max: 1, movable: true, size: [2, 2], mask: ['##', '##'], height: 20, asset: 'animals.igloo' }),
  // a flight down from the office floor to the lawn: one tile wide, two long. Unflipped it runs down along +x (the
  // east stairs); flipped, along +y (the south stairs). People walk on it. As many as a few raised buildings need,
  // by size (GĐ4a fix wave, US-13: the default's two left none for a second raised building)
  outdoor({
    id: 'stairs',
    movable: true,
    max: 6,
    maxBy: { s: 4, l: 8 },
    size: [1, 2],
    mask: ['#', '#'],
    block: 'none',
    height: 8,
    flip: 'kit',
    rules: ['floor-edge'],
    label: 'stairs',
    asset: 'outdoor.stairs',
  }),
];
Catalog.register(OUTDOOR_DEFS);
Catalog.registerCover(['flower']);
