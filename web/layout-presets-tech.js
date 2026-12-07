// Preset 'techlab' (AI Research & Maker Studio) for all 4 island sizes (xs, s, m, l):
// Zoned architecture: Dev Core (wood-light), Hardware/Robotics ESD Lab (wood-dark + cable-mat),
// Podcast/Stream & Call Pods (carpet-blue / glass), Fuel Nook (tile), and 3-layer outdoor courtyard.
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
    doc.floors.push({ y, x: 17, n: 5, st: y <= 6 ? 'wood-dark' : 'tile', lv: 1 });
  }
  doc.walls = [
    { e: '11,3,n', n: 11, k: 'wall', st: 'white' },
    { e: '11,3,w', n: 5, k: 'wall', st: 'white' },
    { e: '11,8,w', n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: '11,9,w', n: 1, k: 'wall', st: 'white' },
    { e: '17,3,w', n: 3, k: 'low', st: 'glass' },
    { e: '17,7,n', n: 3, k: 'low', st: 'glass' },
  ].sort(LayoutRuns.wallOrder);
  doc.paths = [
    { id: 'p0', k: 'trail', pts: [[10, 8], [9, 8], [9, 11], [16, 11]] },
    { id: 'p1', k: 'trail', pts: [[16, 10], [16, 11], [18, 11], [18, 12]] },
  ];
  doc.cover = [[9, 1], [10, 2], [23, 1], [14, 14], [15, 14]].map(([x, y]) => ({ x, y, k: 'flower' }));
  addDesks(doc.items, [[12, 3], [14, 3], [12, 6], [14, 6]], [0, 3]);
  doc.items.push(
    // Wall mounts
    { id: 'kanban.0', d: 'kanban-board', at: '12,3,n' },
    { id: 'neon.0', d: 'neon-code', at: '15,3,n' },
    { id: 'status.0', d: 'status-wall', at: '18,3,n' },
    { id: 'board', d: 'usage-board', at: '11,3,w' },
    { id: 'exit', d: 'door.exit', at: '11,8,w' },
    { id: 'clock', d: 'clock', at: '11,9,w' },
    // Dev Core accents
    { id: 'gpu.0', d: 'gpu-cluster', x: 11, y: 3 },
    { id: 'ups.0', d: 'ups-battery', x: 16, y: 3 },
    { id: 'monstera.0', d: 'plant-monstera', x: 11, y: 9 },
    { id: 'word.0', d: 'floor.word', x: 12, y: 8, o: { text: 'AI LAB', dx: 0.2, dy: 0.2 } },
    // Hardware & Robotics ESD Lab (North-East)
    { id: 'cablemat.0', d: 'cable-mat', x: 18, y: 4 },
    { id: 'solder.0', d: 'soldering-bench', x: 18, y: 3 },
    { id: 'printer3d.0', d: 'printer-3d', x: 20, y: 3 },
    { id: 'robot.0', d: 'robot-arm', x: 21, y: 4 },
    { id: 'vr.0', d: 'vr-stand', x: 21, y: 5 },
    // Studio & Fuel Nook (South-East)
    { id: 'phone.0', d: 'phone-booth', x: 21, y: 7 },
    { id: 'pantry.fridge', d: 'pantry.fridge', x: 17, y: 8 },
    { id: 'pantry.cabinet', d: 'pantry.cabinet', x: 18, y: 8 },
    { id: 'pantry.espresso', d: 'pantry.espresso', x: 18, y: 8, on: ['pantry.cabinet'] },
    { id: 'ebench.0', d: 'espresso-bench', x: 19, y: 9 },
    // Outdoor courtyard
    { id: 'stairs.south', d: 'stairs', x: 16, y: 10, f: 1 },
    { id: 'mountain.0', d: 'scenery.mountain.s', x: 14, y: -5 },
    { id: 'lake.0', d: 'scenery.lake.s', x: 19, y: 11 },
    { id: 'falls.0', d: 'scenery.falls', x: 23, y: 17 },
    { id: 'pavilion.0', d: 'pavilion', x: 22, y: 14 },
    { id: 'kennel.0', d: 'block.kennel', x: 23, y: 3 },
    { id: 'bench.0', d: 'bench', x: 13, y: 12 },
    { id: 'lamp.0', d: 'lamp', x: 12, y: 12 },
    { id: 'lamp.1', d: 'lamp', x: 17, y: 12 },
    { id: 'sakura.0', d: 'tree-sakura', x: 24, y: 2 },
  );
  addClusters(doc.items, [[9, 0, 10, 1, 8, 2], [22, 0, 23, 2, 24, 0], [9, 12, 10, 13], [26, 8, 25, 9]]);
  return doc;
}

function makeS() {
  const doc = docOf('s');
  for (let y = 0; y <= 11; y++) {
    doc.floors.push({ y, x: 8, n: 12, st: 'wood-light', lv: 1 });
    doc.floors.push({ y, x: 20, n: 6, st: y <= 5 ? 'wood-dark' : y <= 8 ? 'carpet-blue' : 'tile', lv: 1 });
  }
  doc.walls = [
    { e: '8,0,n', n: 18, k: 'wall', st: 'white' },
    { e: '8,0,w', n: 6, k: 'wall', st: 'white' },
    { e: '8,6,w', n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: '8,7,w', n: 5, k: 'wall', st: 'white' },
    { e: '14,0,w', n: 4, k: 'low', st: 'glass' },
    { e: '14,7,w', n: 5, k: 'low', st: 'glass' },
    { e: '20,0,w', n: 4, k: 'low', st: 'glass' },
    { e: '20,6,n', n: 4, k: 'low', st: 'glass' },
    { e: '20,9,w', n: 3, k: 'planter' },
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
  addDesks(doc.items, [[9, 1], [11, 1], [9, 7], [11, 7], [15, 1], [17, 1], [15, 7], [17, 7]], [0, 2, 4, 6]);
  doc.items.push(
    // Wall mounts
    { id: 'kanban.0', d: 'kanban-board', at: '9,0,n' },
    { id: 'neon.0', d: 'neon-code', at: '12,0,n' },
    { id: 'status.0', d: 'status-wall', at: '15,0,n' },
    { id: 'aircon.0', d: 'aircon', at: '18,0,n' },
    { id: 'acoustic.0', d: 'acoustic-panel', at: '21,0,n' },
    { id: 'board', d: 'usage-board', at: '8,1,w' },
    { id: 'exit', d: 'door.exit', at: '8,6,w' },
    { id: 'clock', d: 'clock', at: '8,9,w' },
    // Dev Core tech props
    { id: 'standdesk.0', d: 'standing-desk', x: 9, y: 11 },
    { id: 'streampod.0', d: 'streaming-pod', x: 15, y: 11 },
    { id: 'gpu.0', d: 'gpu-cluster', x: 19, y: 0 },
    { id: 'ups.0', d: 'ups-battery', x: 19, y: 1 },
    { id: 'pot.0', d: 'pot', x: 8, y: 0 },
    { id: 'monstera.0', d: 'plant-monstera', x: 8, y: 11 },
    { id: 'word.0', d: 'floor.word', x: 10, y: 5, o: { text: 'TECH LAB', dx: 0.2, dy: 0.2 } },
    // Hardware & Robotics Lab (North-East)
    { id: 'cablemat.0', d: 'cable-mat', x: 21, y: 2 },
    { id: 'solder.0', d: 'soldering-bench', x: 21, y: 0 },
    { id: 'printer3d.0', d: 'printer-3d', x: 24, y: 0 },
    { id: 'robot.0', d: 'robot-arm', x: 25, y: 2 },
    { id: 'vr.0', d: 'vr-stand', x: 24, y: 4 },
    // Media & Call Studio (Mid-East)
    { id: 'podcast.0', d: 'podcast-desk', x: 21, y: 7 },
    { id: 'ring.0', d: 'ring-light', x: 24, y: 7 },
    { id: 'phone.0', d: 'phone-booth', x: 25, y: 6 },
    // Fuel Nook (South-East)
    { id: 'pantry.fridge', d: 'pantry.fridge', x: 21, y: 9 },
    { id: 'pantry.cabinet.0', d: 'pantry.cabinet', x: 22, y: 9 },
    { id: 'pantry.espresso', d: 'pantry.espresso', x: 22, y: 9, on: ['pantry.cabinet.0'] },
    { id: 'vending.0', d: 'drink-vending', x: 25, y: 9 },
    { id: 'ebench.0', d: 'espresso-bench', x: 21, y: 11 },
    // Annexes & Scenery
    { id: 'stairs.east', d: 'stairs', x: 26, y: 7 },
    { id: 'stairs.south', d: 'stairs', x: 13, y: 12, f: 1 },
    { id: 'wc', d: 'block.restroom', x: 26, y: 0 },
    { id: 'smoke', d: 'block.smoking', x: 28, y: 8 },
    { id: 'kennel.0', d: 'block.kennel', x: 32, y: 1 },
    { id: 'kennel.1', d: 'block.kennel', x: 32, y: 2 },
    { id: 'mountain.0', d: 'scenery.mountain.s', x: 13, y: -9 },
    { id: 'lake.0', d: 'scenery.lake.s', x: 19, y: 15 },
    { id: 'pavilion.0', d: 'pavilion', x: 22, y: 18 },
    { id: 'fountain.0', d: 'fountain', x: 10, y: 14 },
    { id: 'bench.0', d: 'bench', x: 15, y: 13 },
    { id: 'lamp.0', d: 'lamp', x: 14, y: 13 },
    { id: 'lamp.1', d: 'lamp', x: 18, y: 13 },
    { id: 'bicycle.0', d: 'bicycle', x: 10, y: 12 },
    { id: 'sakura.0', d: 'tree-sakura', x: 27, y: 12 },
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
    doc.floors.push({
      y,
      x: splitX,
      n: x0 + w - splitX,
      st: y < y0 + 6 ? 'wood-dark' : y < y0 + 10 ? 'carpet-blue' : 'tile',
      lv: 1,
    });
  }
  doc.walls = [
    { e: `${x0},${y0},n`, n: w, k: 'wall', st: 'white' },
    { e: `${x0},${y0},w`, n: doorY - y0, k: 'wall', st: 'white' },
    { e: `${x0},${doorY},w`, n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: `${x0},${doorY + 1},w`, n: y0 + h - doorY - 1, k: 'wall', st: 'white' },
    { e: `${x0 + 8},${y0},w`, n: 5, k: 'low', st: 'glass' },
    { e: `${x0 + 8},${y0 + 8},w`, n: h - 8, k: 'low', st: 'glass' },
    { e: `${splitX},${y0},w`, n: 5, k: 'low', st: 'glass' },
    { e: `${splitX},${y0 + 6},n`, n: 5, k: 'low', st: 'glass' },
    { e: `${splitX},${y0 + 10},w`, n: h - 10, k: 'planter' },
  ].sort(LayoutRuns.wallOrder);
  doc.paths = cfg.paths;
  doc.cover = cfg.cover.map(([x, y]) => ({ x, y, k: 'flower' }));
  addDesks(doc.items, cfg.desks, cfg.lampIdx);
  doc.items.push(
    // Back wall mounts
    { id: 'kanban.0', d: 'kanban-board', at: `${x0 + 1},${y0},n` },
    { id: 'neon.0', d: 'neon-code', at: `${x0 + 4},${y0},n` },
    { id: 'status.0', d: 'status-wall', at: `${x0 + 9},${y0},n` },
    { id: 'window.0', d: 'wall.window-wide', at: `${x0 + 12},${y0},n` },
    { id: 'aircon.0', d: 'aircon', at: `${splitX - 2},${y0},n` },
    { id: 'acoustic.0', d: 'acoustic-panel', at: `${splitX + 1},${y0},n` },
    { id: 'neon.1', d: 'neon-code', at: `${splitX + 4},${y0},n` },
    { id: 'board', d: 'usage-board', at: `${x0},${y0 + 1},w` },
    { id: 'exit', d: 'door.exit', at: `${x0},${doorY},w` },
    { id: 'clock', d: 'clock', at: `${x0},${doorY + 3},w` },
    // Dev Core stations
    { id: 'standdesk.0', d: 'standing-desk', x: x0 + 2, y: y0 + 6 },
    { id: 'streampod.0', d: 'streaming-pod', x: x0 + 10, y: y0 + 6 },
    { id: 'meeting.0', d: 'meeting-table', x: x0 + 13, y: y0 + 6 },
    { id: 'gpu.0', d: 'gpu-cluster', x: splitX - 1, y: y0 },
    { id: 'gpu.1', d: 'gpu-cluster', x: splitX - 1, y: y0 + 2 },
    { id: 'ups.0', d: 'ups-battery', x: splitX - 1, y: y0 + 4 },
    { id: 'pot.0', d: 'pot', x: x0, y: y0 },
    { id: 'monstera.0', d: 'plant-monstera', x: x0, y: y0 + h - 1 },
    { id: 'word.0', d: 'floor.word', x: x0 + 4, y: y0 + 6, o: { text: 'AI LAB', dx: 0.2, dy: 0.2 } },
    // Hardware & Robotics Lab (North-East)
    { id: 'cablemat.0', d: 'cable-mat', x: splitX + 1, y: y0 + 2 },
    { id: 'cablemat.1', d: 'cable-mat', x: splitX + 4, y: y0 + 2 },
    { id: 'solder.0', d: 'soldering-bench', x: splitX + 1, y: y0 },
    { id: 'printer3d.0', d: 'printer-3d', x: splitX + 4, y: y0 },
    { id: 'printer3d.1', d: 'printer-3d', x: splitX + 6, y: y0 },
    { id: 'robot.0', d: 'robot-arm', x: splitX + 2, y: y0 + 4 },
    { id: 'vr.0', d: 'vr-stand', x: splitX + 5, y: y0 + 4 },
    // Media & Focus Pods (Mid-East)
    { id: 'podcast.0', d: 'podcast-desk', x: splitX + 1, y: y0 + 7 },
    { id: 'ring.0', d: 'ring-light', x: splitX + 4, y: y0 + 7 },
    { id: 'phone.0', d: 'phone-booth', x: splitX + 6, y: y0 + 7 },
    { id: 'phone.1', d: 'phone-booth', x: splitX + 6, y: y0 + 9 },
    // Fuel Nook (South-East)
    { id: 'pantry.fridge', d: 'pantry.fridge', x: splitX + 1, y: y0 + 10 },
    { id: 'pantry.cabinet.0', d: 'pantry.cabinet', x: splitX + 2, y: y0 + 10 },
    { id: 'pantry.espresso', d: 'pantry.espresso', x: splitX + 2, y: y0 + 10, on: ['pantry.cabinet.0'] },
    { id: 'pantry.sink', d: 'pantry.sink', x: splitX + 3, y: y0 + 10, on: ['pantry.cabinet.0'] },
    { id: 'vending.0', d: 'drink-vending', x: splitX + 5, y: y0 + 10 },
    { id: 'ebench.0', d: 'espresso-bench', x: splitX + 1, y: y0 + h - 1 },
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
      { id: 'fountain.0', d: 'fountain', x: 6, y: 17 },
      { id: 'bench.0', d: 'bench', x: 12, y: 16 },
      { id: 'lamp.0', d: 'lamp', x: 11, y: 16 },
      { id: 'lamp.1', d: 'lamp', x: 15, y: 16 },
      { id: 'bicycle.0', d: 'bicycle', x: 2, y: 15 },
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
      { id: 'fountain.0', d: 'fountain', x: 6, y: 18 },
      { id: 'bench.0', d: 'bench', x: 12, y: 16 },
      { id: 'bench.1', d: 'bench', x: 15, y: 16 },
      { id: 'lamp.0', d: 'lamp', x: 11, y: 16 },
      { id: 'lamp.1', d: 'lamp', x: 17, y: 16 },
      { id: 'lamp.2', d: 'lamp', x: 32, y: 12 },
      { id: 'bicycle.0', d: 'bicycle', x: 2, y: 15 },
      { id: 'sakura.0', d: 'tree-sakura', x: 34, y: 10 },
      { id: 'palm.0', d: 'tree-palm', x: -3, y: 16 },
    ],
    clusters: [[-5, -5, -4, -4, -6, -3], [34, -8, 35, -7, 33, -9], [2, 21, 3, 22], [38, 14, 39, 15]],
    critters: { dogs: 3, bears: 2, birds: true },
  });

export const LayoutPresetsTech = {
  make(size) {
    if (size === 'xs') return makeXs();
    if (size === 's') return makeS();
    if (size === 'l') return makeL();
    return makeM();
  },
};
