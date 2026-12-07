// Preset 'cafe' (Artisan Cafe, Bakery & Co-working Bistro) for all 4 island sizes (xs, s, m, l):
// Zoned architecture: Co-working Wing (wood-light), Artisan Bakery & Boba Bar (tile + copper-pots),
// Cozy Rug & Jukebox Lounge (wood-dark + persian-rug / braided-rug), and Garden Bistro Patio.
import { LayoutSchema } from './layout-schema.js';
import { LayoutRuns } from './layout-runs.js';

function docOf(size) {
  return {
    v: LayoutSchema.VERSION,
    size,
    floors: [],
    paths: [],
    cover: [],
    walls: [],
    items: [],
    critters: { dogs: 1, bears: 0, birds: true },
    zones: [],
    nextId: 1,
  };
}

function addDesks(items, coords, lampIdx = []) {
  coords.forEach(([x, y], i) => items.push({ id: 'desk.' + i, d: 'desk', x, y }));
  lampIdx.forEach((di, i) =>
    items.push({ id: 'lamp.desk.' + i, d: 'lamp.desk', x: coords[di][0] + 1, y: coords[di][1], on: ['desk.' + di] }),
  );
}

function addClusters(items, pts) {
  pts.forEach(([tx, ty, bx, by, rx, ry], i) => {
    items.push({ id: 'tree.' + i, d: 'tree', x: tx, y: ty });
    items.push({ id: 'bush.' + i, d: 'bush', x: bx, y: by });
    if (rx != null) items.push({ id: 'rock.' + i, d: 'rock', x: rx, y: ry });
  });
}

function makeXs() {
  const doc = docOf('xs');
  for (let y = 3; y <= 9; y++) {
    doc.floors.push({ y, x: 11, n: 6, st: 'wood-light', lv: 1 });
    doc.floors.push({ y, x: 17, n: 5, st: y <= 5 ? 'tile' : 'wood-dark', lv: 1 });
  }
  doc.walls = [
    { e: '11,3,n', n: 11, k: 'wall', st: 'white' },
    { e: '11,3,w', n: 5, k: 'wall', st: 'white' },
    { e: '11,8,w', n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: '11,9,w', n: 1, k: 'wall', st: 'white' },
    { e: '17,3,w', n: 2, k: 'planter' },
    { e: '17,7,w', n: 3, k: 'planter' },
  ].sort(LayoutRuns.wallOrder);
  doc.paths = [
    { id: 'p0', k: 'trail', pts: [[10, 8], [9, 8], [9, 11], [16, 11]] },
    { id: 'p1', k: 'trail', pts: [[16, 10], [16, 11], [18, 11], [18, 12]] },
  ];
  doc.cover = [[9, 1], [10, 2], [23, 1], [14, 14], [15, 14]].map(([x, y]) => ({ x, y, k: 'flower' }));
  addDesks(doc.items, [[12, 3], [14, 3], [12, 6], [14, 6]], [0, 3]);
  doc.items.push(
    // Wall mounts
    { id: 'curtains.0', d: 'window-curtains', at: '12,3,n' },
    { id: 'chalk.0', d: 'chalkboard-menu', at: '17,3,n' },
    { id: 'awning.0', d: 'cafe-awning', at: '19,3,n' },
    { id: 'tapestry.0', d: 'wall-tapestry', at: '11,4,w' },
    { id: 'sconce.0', d: 'wall-sconce', at: '11,6,w' },
    { id: 'exit', d: 'door.exit', at: '11,8,w' },
    { id: 'clock', d: 'clock', at: '11,9,w' },
    // Co-working & Entrance
    { id: 'doormat.0', d: 'cafe-doormat', x: 11, y: 8 },
    { id: 'pot.0', d: 'pot', x: 11, y: 3 },
    { id: 'pothos.0', d: 'hanging-pothos', x: 15, y: 5 },
    { id: 'word.0', d: 'floor.word', x: 12, y: 8, o: { text: 'BISTRO', dx: 0.2, dy: 0.2 } },
    // Bakery & Boba Bar (North-East)
    { id: 'pastry.0', d: 'pastry-case', x: 18, y: 3 },
    { id: 'boba.0', d: 'boba-counter', x: 20, y: 3 },
    { id: 'copperpots.0', d: 'copper-pots', x: 18, y: 4 },
    { id: 'bread.0', d: 'bread-rack', x: 21, y: 5 },
    // Cozy Bistro Lounge (South-East)
    { id: 'braided.0', d: 'braided-rug', x: 18, y: 6 },
    { id: 'bistro.0', d: 'bistro-table', x: 19, y: 6 },
    { id: 'jukebox.0', d: 'jukebox', x: 21, y: 7 },
    { id: 'barrel.0', d: 'coffee-barrel', x: 17, y: 8 },
    { id: 'ebench.0', d: 'espresso-bench', x: 19, y: 9 },
    // Outdoor Garden Bistro Patio
    { id: 'stairs.south', d: 'stairs', x: 16, y: 10, f: 1 },
    { id: 'mountain.0', d: 'scenery.mountain.s', x: 14, y: -5 },
    { id: 'lake.0', d: 'scenery.lake.s', x: 19, y: 11 },
    { id: 'falls.0', d: 'scenery.falls', x: 23, y: 17 },
    { id: 'pavilion.0', d: 'pavilion', x: 22, y: 14 },
    { id: 'kennel.0', d: 'block.kennel', x: 23, y: 3 },
    { id: 'arch.0', d: 'cafe-arch-lights', x: 15, y: 12 },
    { id: 'patio.0', d: 'patio-umbrella-table', x: 12, y: 13 },
    { id: 'icecream.0', d: 'icecream-cart', x: 16, y: 13 },
    { id: 'aframe.0', d: 'menu-aframe', x: 18, y: 10 },
    { id: 'bench.0', d: 'bench', x: 13, y: 11 },
    { id: 'lamp.0', d: 'lamp', x: 12, y: 11 },
    { id: 'sakura.0', d: 'tree-sakura', x: 24, y: 2 },
  );
  addClusters(doc.items, [[9, 0, 10, 1, 8, 2], [22, 0, 23, 2, 24, 0], [9, 12, 10, 13], [26, 8, 25, 9]]);
  return doc;
}

function makeS() {
  const doc = docOf('s');
  for (let y = 0; y <= 11; y++) {
    doc.floors.push({ y, x: 8, n: 11, st: 'wood-light', lv: 1 });
    doc.floors.push({ y, x: 19, n: 7, st: y <= 4 ? 'tile' : 'wood-dark', lv: 1 });
  }
  doc.walls = [
    { e: '8,0,n', n: 18, k: 'wall', st: 'white' },
    { e: '8,0,w', n: 6, k: 'wall', st: 'white' },
    { e: '8,6,w', n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: '8,7,w', n: 5, k: 'wall', st: 'white' },
    { e: '19,0,w', n: 3, k: 'planter' },
    { e: '19,6,w', n: 6, k: 'planter' },
  ].sort(LayoutRuns.wallOrder);
  doc.paths = [
    { id: 'p0', k: 'trail', pts: [[7, 6], [6, 6], [6, 12], [13, 12], [13, 14], [18, 14]] },
    { id: 'p1', k: 'trail', pts: [[26, 7], [27, 7], [27, 3]] },
  ];
  doc.cover = [[6, -1], [7, -2], [24, -4], [6, 13], [15, 15], [17, 15], [29, 13]].map(([x, y]) => ({
    x,
    y,
    k: 'flower',
  }));
  addDesks(doc.items, [[9, 1], [11, 1], [9, 7], [11, 7], [14, 1], [16, 1], [14, 7], [16, 7]], [0, 2, 4, 6]);
  doc.items.push(
    // Wall mounts
    { id: 'curtains.0', d: 'window-curtains', at: '9,0,n' },
    { id: 'curtains.1', d: 'window-curtains', at: '14,0,n' },
    { id: 'chalk.0', d: 'chalkboard-menu', at: '19,0,n' },
    { id: 'awning.0', d: 'cafe-awning', at: '22,0,n' },
    { id: 'tapestry.0', d: 'wall-tapestry', at: '8,2,w' },
    { id: 'sconce.0', d: 'wall-sconce', at: '8,4,w' },
    { id: 'exit', d: 'door.exit', at: '8,6,w' },
    { id: 'clock', d: 'clock', at: '8,9,w' },
    // Co-working accents
    { id: 'doormat.0', d: 'cafe-doormat', x: 8, y: 6 },
    { id: 'bookshelf.0', d: 'bookshelf.one', x: 18, y: 0 },
    { id: 'pot.0', d: 'pot', x: 8, y: 0 },
    { id: 'pothos.0', d: 'hanging-pothos', x: 13, y: 5 },
    { id: 'word.0', d: 'floor.word', x: 10, y: 5, o: { text: 'CAFE', dx: 0.2, dy: 0.2 } },
    // Bakery & Boba Bar (North-East)
    { id: 'pastry.0', d: 'pastry-case', x: 20, y: 0 },
    { id: 'boba.0', d: 'boba-counter', x: 23, y: 0 },
    { id: 'copperpots.0', d: 'copper-pots', x: 21, y: 1 },
    { id: 'bread.0', d: 'bread-rack', x: 25, y: 0 },
    { id: 'pantry.cabinet.0', d: 'pantry.cabinet', x: 20, y: 3 },
    { id: 'pourover.0', d: 'pourover-set', x: 20, y: 3, on: ['pantry.cabinet.0'] },
    { id: 'cake.0', d: 'cake-stand', x: 21, y: 3, on: ['pantry.cabinet.0'] },
    { id: 'pantry.fridge', d: 'pantry.fridge', x: 23, y: 3 },
    // Cozy Bistro Lounge (South-East)
    { id: 'persian.0', d: 'persian-rug', x: 20, y: 6 },
    { id: 'bistro.0', d: 'bistro-table', x: 20, y: 6 },
    { id: 'bistro.1', d: 'bistro-table', x: 22, y: 6 },
    { id: 'jukebox.0', d: 'jukebox', x: 24, y: 8 },
    { id: 'barrel.0', d: 'coffee-barrel', x: 25, y: 9 },
    { id: 'ebench.0', d: 'espresso-bench', x: 20, y: 10 },
    { id: 'ebench.1', d: 'espresso-bench', x: 23, y: 10 },
    { id: 'aframe.0', d: 'menu-aframe', x: 19, y: 5 },
    // Annexes & Garden Bistro Patio
    { id: 'stairs.east', d: 'stairs', x: 26, y: 7 },
    { id: 'stairs.south', d: 'stairs', x: 13, y: 12, f: 1 },
    { id: 'wc', d: 'block.restroom', x: 26, y: 0 },
    { id: 'smoke', d: 'block.smoking', x: 28, y: 8 },
    { id: 'kennel.0', d: 'block.kennel', x: 32, y: 1 },
    { id: 'kennel.1', d: 'block.kennel', x: 32, y: 2 },
    { id: 'mountain.0', d: 'scenery.mountain.s', x: 13, y: -9 },
    { id: 'lake.0', d: 'scenery.lake.s', x: 19, y: 15 },
    { id: 'pavilion.0', d: 'pavilion', x: 22, y: 18 },
    { id: 'arch.0', d: 'cafe-arch-lights', x: 15, y: 13 },
    { id: 'patio.0', d: 'patio-umbrella-table', x: 9, y: 14 },
    { id: 'icecream.0', d: 'icecream-cart', x: 15, y: 14 },
    { id: 'popcorn.0', d: 'popcorn-cart', x: 27, y: 11 },
    { id: 'bench.0', d: 'bench', x: 16, y: 12 },
    { id: 'lamp.0', d: 'lamp', x: 15, y: 12 },
    { id: 'lamp.1', d: 'lamp', x: 18, y: 12 },
    { id: 'sakura.0', d: 'tree-sakura', x: 27, y: 13 },
  );
  addClusters(doc.items, [
    [5, -3, 6, -2, 4, -1],
    [23, -6, 25, -5, 24, -7],
    [6, 14, 8, 15, 9, 16],
    [30, 14, 28, 15, 29, 16],
  ]);
  doc.critters = { dogs: 2, bears: 0, birds: true };
  return doc;
}

function makeLargeScale(size, cfg) {
  const doc = docOf(size);
  const { x0, y0, w, h, splitX, doorY } = cfg;
  for (let y = y0; y < y0 + h; y++) {
    doc.floors.push({ y, x: x0, n: splitX - x0, st: 'wood-light', lv: 1 });
    doc.floors.push({ y, x: splitX, n: x0 + w - splitX, st: y < y0 + 5 ? 'tile' : 'wood-dark', lv: 1 });
  }
  doc.walls = [
    { e: `${x0},${y0},n`, n: w, k: 'wall', st: 'white' },
    { e: `${x0},${y0},w`, n: doorY - y0, k: 'wall', st: 'white' },
    { e: `${x0},${doorY},w`, n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: `${x0},${doorY + 1},w`, n: y0 + h - doorY - 1, k: 'wall', st: 'white' },
    { e: `${x0 + 8},${y0},w`, n: 5, k: 'low', st: 'glass' },
    { e: `${x0 + 8},${y0 + 8},w`, n: h - 8, k: 'low', st: 'glass' },
    { e: `${splitX},${y0},w`, n: 4, k: 'planter' },
    { e: `${splitX},${y0 + 7},w`, n: h - 7, k: 'planter' },
  ].sort(LayoutRuns.wallOrder);
  doc.paths = cfg.paths;
  doc.cover = cfg.cover.map(([x, y]) => ({ x, y, k: 'flower' }));
  addDesks(doc.items, cfg.desks, cfg.lampIdx);
  doc.items.push(
    // Wall mounts
    { id: 'curtains.0', d: 'window-curtains', at: `${x0 + 1},${y0},n` },
    { id: 'curtains.1', d: 'window-curtains', at: `${x0 + 9},${y0},n` },
    { id: 'aircon.0', d: 'aircon', at: `${splitX - 3},${y0},n` },
    { id: 'chalk.0', d: 'chalkboard-menu', at: `${splitX + 1},${y0},n` },
    { id: 'awning.0', d: 'cafe-awning', at: `${splitX + 4},${y0},n` },
    { id: 'tapestry.0', d: 'wall-tapestry', at: `${x0},${y0 + 2},w` },
    { id: 'sconce.0', d: 'wall-sconce', at: `${x0},${y0 + 5},w` },
    { id: 'exit', d: 'door.exit', at: `${x0},${doorY},w` },
    { id: 'clock', d: 'clock', at: `${x0},${doorY + 3},w` },
    // Co-working wing accents
    { id: 'doormat.0', d: 'cafe-doormat', x: x0, y: doorY },
    { id: 'bookshelf.0', d: 'bookshelf.one', x: splitX - 1, y: y0 },
    { id: 'pot.0', d: 'pot', x: x0, y: y0 },
    { id: 'monstera.0', d: 'plant-monstera', x: x0, y: y0 + h - 1 },
    { id: 'pothos.0', d: 'hanging-pothos', x: x0 + 6, y: y0 + 6 },
    { id: 'pothos.1', d: 'hanging-pothos', x: splitX + 3, y: y0 + 6 },
    { id: 'word.0', d: 'floor.word', x: x0 + 4, y: y0 + 6, o: { text: 'BISTRO', dx: 0.2, dy: 0.2 } },
    // Bakery & Boba Bar (North-East)
    { id: 'pastry.0', d: 'pastry-case', x: splitX + 1, y: y0 },
    { id: 'boba.0', d: 'boba-counter', x: splitX + 4, y: y0 },
    { id: 'copperpots.0', d: 'copper-pots', x: splitX + 2, y: y0 + 1 },
    { id: 'bread.0', d: 'bread-rack', x: splitX + 7, y: y0 },
    { id: 'pantry.fridge', d: 'pantry.fridge', x: splitX + 6, y: y0 + 3 },
    { id: 'pantry.cabinet.0', d: 'pantry.cabinet', x: splitX + 1, y: y0 + 3 },
    { id: 'pourover.0', d: 'pourover-set', x: splitX + 1, y: y0 + 3, on: ['pantry.cabinet.0'] },
    { id: 'cake.0', d: 'cake-stand', x: splitX + 2, y: y0 + 3, on: ['pantry.cabinet.0'] },
    { id: 'pantry.cabinet.1', d: 'pantry.cabinet', x: splitX + 4, y: y0 + 3 },
    { id: 'waffle.0', d: 'waffle-maker', x: splitX + 4, y: y0 + 3, on: ['pantry.cabinet.1'] },
    { id: 'pos.0', d: 'pos-register', x: splitX + 5, y: y0 + 3, on: ['pantry.cabinet.1'] },
    // Cozy Rug & Music Lounge (South-East)
    { id: 'persian.0', d: 'persian-rug', x: splitX + 1, y: y0 + 6 },
    { id: 'braided.0', d: 'braided-rug', x: splitX + 5, y: y0 + 7 },
    { id: 'bistro.0', d: 'bistro-table', x: splitX + 2, y: y0 + 7 },
    { id: 'bistro.1', d: 'bistro-table', x: splitX + 5, y: y0 + 7 },
    { id: 'jukebox.0', d: 'jukebox', x: splitX + 5, y: y0 + 9 },
    { id: 'barrel.0', d: 'coffee-barrel', x: splitX + 7, y: y0 + 9 },
    { id: 'aframe.0', d: 'menu-aframe', x: splitX, y: y0 + 5 },
    { id: 'ebench.0', d: 'espresso-bench', x: splitX + 1, y: y0 + h - 2 },
    { id: 'ebench.1', d: 'espresso-bench', x: splitX + 4, y: y0 + h - 2 },
    { id: 'bamboo.0', d: 'plant-bamboo', x: x0 + w - 1, y: y0 + h - 1 },
    ...cfg.outdoors,
  );
  addClusters(doc.items, cfg.clusters);
  doc.critters = cfg.critters;
  return doc;
}

const makeM = () =>
  makeLargeScale('m', {
    x0: 0,
    y0: 0,
    w: 27,
    h: 14,
    splitX: 19,
    doorY: 7,
    desks: [
      [1, 1], [4, 1], [1, 3], [4, 3], [1, 9], [4, 9], [1, 12], [4, 12],
      [9, 1], [12, 1], [9, 3], [12, 3], [9, 9], [12, 9], [9, 12], [12, 12],
    ],
    lampIdx: [0, 4, 8, 12],
    paths: [
      { id: 'p0', k: 'trail', pts: [[-1, 7], [-2, 7], [-2, 16], [10, 16], [10, 19], [16, 19]] },
      { id: 'p1', k: 'trail', pts: [[27, 8], [29, 8], [29, 15]] },
    ],
    cover: [[-3, -2], [-2, -3], [29, -4], [12, 17], [14, 17], [31, 14]],
    outdoors: [
      { id: 'stairs.east', d: 'stairs', x: 27, y: 7 },
      { id: 'stairs.south', d: 'stairs', x: 10, y: 14, f: 1 },
      { id: 'wc', d: 'block.restroom', x: 27, y: 0 },
      { id: 'smoke', d: 'block.smoking', x: 33, y: 4 },
      { id: 'kennel.0', d: 'block.kennel', x: 33, y: 0 },
      { id: 'kennel.1', d: 'block.kennel', x: 33, y: 1 },
      { id: 'igloo', d: 'igloo', x: 7, y: -10, wn: 1 },
      { id: 'mountain.0', d: 'scenery.mountain.l', x: -5, y: -16 },
      { id: 'lake.0', d: 'scenery.lake.l', x: 28, y: 17 },
      { id: 'fish', d: 'fishing-chair', x: 28, y: 20 },
      { id: 'falls.0', d: 'scenery.falls', x: 41, y: 29 },
      { id: 'pavilion.0', d: 'pavilion', x: 35, y: 23 },
      { id: 'arch.0', d: 'cafe-arch-lights', x: 9, y: 15 },
      { id: 'patio.0', d: 'patio-umbrella-table', x: 5, y: 17 },
      { id: 'patio.1', d: 'patio-umbrella-table', x: 29, y: 12 },
      { id: 'icecream.0', d: 'icecream-cart', x: 1, y: 15 },
      { id: 'popcorn.0', d: 'popcorn-cart', x: 4, y: 15 },
      { id: 'bench.0', d: 'bench', x: 12, y: 16 },
      { id: 'lamp.0', d: 'lamp', x: 11, y: 16 },
      { id: 'lamp.1', d: 'lamp', x: 15, y: 16 },
      { id: 'sakura.0', d: 'tree-sakura', x: 31, y: 10 },
    ],
    clusters: [[-3, 2, -4, 3, -3, 4], [31, -6, 32, -5, 30, -7], [3, 20, 4, 21], [35, 13, 36, 14]],
    critters: { dogs: 2, bears: 1, birds: true },
  });

const makeL = () =>
  makeLargeScale('l', {
    x0: -2,
    y0: -2,
    w: 32,
    h: 16,
    splitX: 20,
    doorY: 7,
    desks: [
      [0, 0], [3, 0], [0, 2], [3, 2], [0, 9], [3, 9], [0, 12], [3, 12],
      [9, 0], [12, 0], [9, 2], [12, 2], [9, 9], [12, 9], [9, 12], [12, 12],
      [15, 0], [15, 2], [15, 9], [15, 12],
    ],
    lampIdx: [0, 4, 8, 12, 16, 18],
    paths: [
      { id: 'p0', k: 'trail', pts: [[-3, 7], [-5, 7], [-5, 16], [10, 16], [10, 19], [18, 19]] },
      { id: 'p1', k: 'trail', pts: [[30, 8], [33, 8], [33, 18], [24, 18]] },
    ],
    cover: [[-5, -4], [-4, -5], [32, -6], [13, 17], [15, 17], [34, 16]],
    outdoors: [
      { id: 'stairs.east', d: 'stairs', x: 30, y: 7 },
      { id: 'stairs.south', d: 'stairs', x: 10, y: 14, f: 1 },
      { id: 'wc', d: 'block.restroom', x: 30, y: 0 },
      { id: 'smoke', d: 'block.smoking', x: 36, y: 4 },
      { id: 'kennel.0', d: 'block.kennel', x: 36, y: 0 },
      { id: 'kennel.1', d: 'block.kennel', x: 36, y: 1 },
      { id: 'kennel.2', d: 'block.kennel', x: 36, y: 2 },
      { id: 'igloo', d: 'igloo', x: 9, y: -13, wn: 1 },
      { id: 'mountain.0', d: 'scenery.mountain.l', x: -6, y: -19 },
      { id: 'lake.0', d: 'scenery.lake.l', x: 31, y: 20 },
      { id: 'falls.0', d: 'scenery.falls', x: 44, y: 32 },
      { id: 'pavilion.0', d: 'pavilion', x: 38, y: 26 },
      { id: 'arch.0', d: 'cafe-arch-lights', x: 9, y: 15 },
      { id: 'arch.1', d: 'cafe-arch-lights', x: 31, y: 13 },
      { id: 'patio.0', d: 'patio-umbrella-table', x: 5, y: 18 },
      { id: 'patio.1', d: 'patio-umbrella-table', x: 31, y: 15 },
      { id: 'icecream.0', d: 'icecream-cart', x: 1, y: 15 },
      { id: 'popcorn.0', d: 'popcorn-cart', x: 4, y: 15 },
      { id: 'fountain.0', d: 'fountain', x: 8, y: 18 },
      { id: 'bench.0', d: 'bench', x: 12, y: 16 },
      { id: 'bench.1', d: 'bench', x: 15, y: 16 },
      { id: 'lamp.0', d: 'lamp', x: 11, y: 16 },
      { id: 'lamp.1', d: 'lamp', x: 17, y: 16 },
      { id: 'lamp.2', d: 'lamp', x: 32, y: 12 },
      { id: 'sakura.0', d: 'tree-sakura', x: 34, y: 10 },
      { id: 'palm.0', d: 'tree-palm', x: -3, y: 16 },
    ],
    clusters: [[-5, -5, -4, -4, -6, -3], [34, -8, 35, -7, 33, -9], [2, 21, 3, 22], [38, 14, 39, 15]],
    critters: { dogs: 3, bears: 2, birds: true },
  });

export const LayoutPresetsCafe = {
  make(size) {
    if (size === 'xs') return makeXs();
    if (size === 's') return makeS();
    if (size === 'l') return makeL();
    return makeM();
  },
};
