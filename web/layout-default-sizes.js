// Default island layouts for Tiny ('xs') and Small ('s') sizes: three-layer composition (back mountain, framed
// office + living/nap rooms separated by planters and anchored by rugs, front lake + clustered greenery).
import { LayoutSchema } from './layout-schema.js';
import { LayoutRuns } from './layout-runs.js';

function base(size) {
  return {
    v: LayoutSchema.VERSION,
    size,
    floors: [],
    paths: [],
    cover: [],
    walls: [],
    items: [],
    critters: { dogs: 0, bears: 0, birds: false },
    zones: [],
    nextId: 1,
  };
}

function makeXs() {
  const doc = base('xs');
  for (let y = 3; y <= 9; y++) {
    doc.floors.push({ y, x: 11, n: 6, st: 'wood-light', lv: 1 });
    doc.floors.push({ y, x: 17, n: 5, st: y <= 5 ? 'wood-dark' : 'tile', lv: 1 });
  }
  doc.walls = [
    { e: '11,3,n', n: 11, k: 'wall', st: 'white' },
    { e: '11,3,w', n: 5, k: 'wall', st: 'white' },
    { e: '11,8,w', n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: '11,9,w', n: 1, k: 'wall', st: 'white' },
    { e: '17,3,w', n: 2, k: 'wall', st: 'white' },
    { e: '17,6,n', n: 3, k: 'low', st: 'glass' },
    { e: '17,7,w', n: 3, k: 'planter' },
  ].sort(LayoutRuns.wallOrder);

  doc.paths = [
    {
      id: 'p0',
      k: 'trail',
      pts: [
        [10, 7],
        [9, 7],
        [9, 11],
        [16, 11],
      ],
    },
    {
      id: 'p1',
      k: 'trail',
      pts: [
        [16, 10],
        [16, 11],
        [18, 11],
        [18, 12],
      ],
    },
  ];
  // Clustered wildflowers around trees/rocks/path
  doc.cover = [
    [9, 1],
    [10, 2],
    [23, 1],
    [24, 2],
    [8, 10],
    [9, 11],
    [14, 14],
    [15, 14],
  ].map(([x, y]) => ({ x, y, k: 'flower' }));

  doc.items = [
    // Work zone (4 desks + lamps + shelf + plants)
    { id: 'desk.0', d: 'desk', x: 12, y: 3 },
    { id: 'desk.1', d: 'desk', x: 14, y: 3 },
    { id: 'desk.2', d: 'desk', x: 12, y: 6 },
    { id: 'desk.3', d: 'desk', x: 14, y: 6 },
    { id: 'lamp.desk.0', d: 'lamp.desk', x: 13, y: 3, on: ['desk.0'] },
    { id: 'lamp.desk.1', d: 'lamp.desk', x: 15, y: 6, on: ['desk.3'] },
    { id: 'pot.0', d: 'pot', x: 11, y: 3 },
    { id: 'pot.1', d: 'pot', x: 11, y: 9 },
    { id: 'server.0', d: 'server-rack', x: 16, y: 3 },
    { id: 'printer.0', d: 'printer', x: 16, y: 7 },
    { id: 'coat.0', d: 'coat-rack', x: 12, y: 9 },
    { id: 'trash.0', d: 'trash-bin', x: 11, y: 4 },
    { id: 'monstera.0', d: 'plant-monstera', x: 15, y: 9 },
    { id: 'window.0', d: 'wall.window', at: '12,3,n' },
    { id: 'aircon.0', d: 'aircon', at: '15,3,n' },
    { id: 'board', d: 'usage-board', at: '11,3,w' },
    { id: 'exit', d: 'door.exit', at: '11,8,w' },
    { id: 'clock', d: 'clock', at: '11,9,w' },
    // Living / Nap corner anchored by rug.small + nightstand + ceiling-fan
    { id: 'rug.0', d: 'rug.small', x: 18, y: 4 },
    { id: 'wardrobe.0', d: 'wardrobe', x: 18, y: 3 },
    { id: 'bed.single.0', d: 'bed.single', x: 20, y: 3 },
    { id: 'nightstand.0', d: 'nightstand', x: 21, y: 3 },
    { id: 'painting.0', d: 'painting', at: '20,3,n' },
    { id: 'fan.0', d: 'standing-fan', x: 21, y: 5 },
    { id: 'cfan.0', d: 'ceiling-fan', x: 14, y: 5 },
    { id: 'word.0', d: 'floor.word', x: 12, y: 8, o: { text: 'STUDIO', dx: 0.2, dy: 0.2 } },
    // Mini pantry corner
    { id: 'pantry.fridge', d: 'pantry.fridge', x: 21, y: 6 },
    { id: 'pantry.cabinet', d: 'pantry.cabinet', x: 18, y: 8 },
    { id: 'pantry.espresso', d: 'pantry.espresso', x: 18, y: 8, on: ['pantry.cabinet'] },
    { id: 'pantry.armchair', d: 'pantry.armchair', x: 21, y: 8 },
    { id: 'aquarium.0', d: 'aquarium', x: 18, y: 6 },
    { id: 'beanbag.0', d: 'beanbag', x: 20, y: 8 },
    { id: 'bonsai.0', d: 'plant-bonsai', x: 17, y: 5 },
    // Stairs & outdoors (3-layer: back mountain, front lake + falls + pavilion, clustered trees/bushes/rocks)
    { id: 'stairs.south', d: 'stairs', x: 16, y: 10, f: 1 },
    { id: 'mountain.0', d: 'scenery.mountain.s', x: 14, y: -5 },
    { id: 'lake.0', d: 'scenery.lake.s', x: 19, y: 11 },
    { id: 'falls.0', d: 'scenery.falls', x: 23, y: 17 },
    { id: 'pavilion.0', d: 'pavilion', x: 22, y: 14 },
    { id: 'kennel.0', d: 'block.kennel', x: 23, y: 3 },
    { id: 'fence.0', d: 'fence', x: 23, y: 5 },
    { id: 'fence.1', d: 'fence', x: 24, y: 5 },
    { id: 'mailbox.0', d: 'mailbox', x: 8, y: 8 },
    { id: 'sakura.0', d: 'tree-sakura', x: 24, y: 2 },
    { id: 'flowerbed.0', d: 'flower-bed', x: 22, y: 7 },
    { id: 'fountain.0', d: 'fountain', x: 14, y: 13 },
    { id: 'lounger.0', d: 'lounger-umbrella', x: 17, y: 13 },
    { id: 'lantern.0', d: 'stone-lantern', x: 21, y: 10 },
    { id: 'bench.0', d: 'bench', x: 13, y: 12 },
    { id: 'lamp.0', d: 'lamp', x: 12, y: 12 },
    { id: 'lamp.1', d: 'lamp', x: 17, y: 12 },
    // Cluster 1: left-back
    { id: 'tree.0', d: 'tree', x: 9, y: 0 },
    { id: 'bush.0', d: 'bush', x: 10, y: 1 },
    { id: 'rock.0', d: 'rock', x: 8, y: 2 },
    // Cluster 2: right-back
    { id: 'tree.1', d: 'tree', x: 22, y: 0 },
    { id: 'bush.1', d: 'bush', x: 23, y: 2 },
    { id: 'rock.1', d: 'rock', x: 24, y: 0 },
    // Cluster 3: left-front
    { id: 'tree.2', d: 'tree', x: 9, y: 12 },
    { id: 'bush.2', d: 'bush', x: 10, y: 13 },
    // Cluster 4: right-side
    { id: 'tree.3', d: 'tree', x: 26, y: 8 },
    { id: 'bush.3', d: 'bush', x: 25, y: 9 },
  ];
  doc.critters = { dogs: 1, bears: 0, birds: true };
  return doc;
}

function makeS() {
  const doc = base('s');
  for (let y = 0; y <= 11; y++) {
    doc.floors.push({ y, x: 8, n: 12, st: 'wood-light', lv: 1 });
    doc.floors.push({
      y,
      x: 20,
      n: 6,
      st: y <= 4 ? 'carpet-blue' : y <= 7 ? 'tile' : 'wood-dark',
      lv: 1,
    });
  }
  doc.walls = [
    { e: '8,0,n', n: 18, k: 'wall', st: 'white' },
    { e: '8,0,w', n: 6, k: 'wall', st: 'white' },
    { e: '8,6,w', n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: '8,7,w', n: 5, k: 'wall', st: 'white' },
    { e: '13,0,w', n: 4, k: 'low', st: 'glass' },
    { e: '13,7,w', n: 5, k: 'low', st: 'glass' },
    { e: '20,0,w', n: 4, k: 'wall', st: 'white' },
    { e: '20,4,w', n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: '20,5,n', n: 4, k: 'low', st: 'glass' },
    { e: '20,7,w', n: 5, k: 'planter' },
  ].sort(LayoutRuns.wallOrder);

  doc.paths = [
    {
      id: 'p0',
      k: 'trail',
      pts: [
        [7, 6],
        [6, 6],
        [6, 12],
        [13, 12],
        [13, 14],
        [18, 14],
      ],
    },
    {
      id: 'p1',
      k: 'trail',
      pts: [
        [26, 7],
        [27, 7],
        [27, 3],
      ],
    },
  ];
  doc.cover = [
    [6, -1],
    [7, -2],
    [24, -4],
    [25, -3],
    [6, 13],
    [7, 14],
    [15, 15],
    [17, 15],
    [29, 13],
    [30, 14],
  ].map(([x, y]) => ({ x, y, k: 'flower' }));

  doc.items = [
    // 2 Work zones (8 desks)
    { id: 'desk.0', d: 'desk', x: 9, y: 1 },
    { id: 'desk.1', d: 'desk', x: 11, y: 1 },
    { id: 'desk.2', d: 'desk', x: 9, y: 7 },
    { id: 'desk.3', d: 'desk', x: 11, y: 7 },
    { id: 'desk.4', d: 'desk', x: 15, y: 1 },
    { id: 'desk.5', d: 'desk', x: 17, y: 1 },
    { id: 'desk.6', d: 'desk', x: 15, y: 7 },
    { id: 'desk.7', d: 'desk', x: 17, y: 7 },
    { id: 'lamp.desk.0', d: 'lamp.desk', x: 10, y: 1, on: ['desk.0'] },
    { id: 'lamp.desk.1', d: 'lamp.desk', x: 16, y: 1, on: ['desk.4'] },
    { id: 'lamp.desk.2', d: 'lamp.desk', x: 10, y: 7, on: ['desk.2'] },
    { id: 'lamp.desk.3', d: 'lamp.desk', x: 16, y: 7, on: ['desk.6'] },
    { id: 'bookshelf.one', d: 'bookshelf.one', x: 14, y: 0 },
    { id: 'pot.0', d: 'pot', x: 8, y: 0 },
    { id: 'pot.1', d: 'pot', x: 8, y: 11 },
    { id: 'pot.2', d: 'pot', x: 19, y: 0 },
    { id: 'window.0', d: 'wall.window', at: '9,0,n' },
    { id: 'aircon.0', d: 'aircon', at: '12,0,n' },
    { id: 'wshelf.0', d: 'wall-shelf', at: '14,0,n' },
    { id: 'window.1', d: 'wall.window', at: '16,0,n' },
    { id: 'board', d: 'usage-board', at: '8,1,w' },
    { id: 'exit', d: 'door.exit', at: '8,6,w' },
    { id: 'door.nap', d: 'door.glass', at: '20,4,w' },
    { id: 'clock', d: 'clock', at: '8,9,w' },
    { id: 'sideboard.0', d: 'sideboard', x: 9, y: 11 },
    { id: 'server.0', d: 'server-rack', x: 18, y: 0 },
    { id: 'printer.0', d: 'printer', x: 19, y: 1 },
    { id: 'filing.0', d: 'filing-cabinet', x: 19, y: 7 },
    { id: 'coat.0', d: 'coat-rack', x: 8, y: 5 },
    { id: 'trash.0', d: 'trash-bin', x: 12, y: 11 },
    { id: 'meeting.0', d: 'meeting-table', x: 15, y: 10 },
    { id: 'whiteboard.0', d: 'whiteboard-stand', x: 18, y: 9 },
    { id: 'monstera.0', d: 'plant-monstera', x: 19, y: 11 },
    { id: 'cfan.0', d: 'ceiling-fan', x: 11, y: 5 },
    { id: 'cfan.1', d: 'ceiling-fan', x: 16, y: 5 },
    { id: 'word.0', d: 'floor.word', x: 10, y: 5, o: { text: 'OFFICE', dx: 0.2, dy: 0.2 } },
    // Nap room anchored by rug.small + nightstand
    { id: 'rug.0', d: 'rug.small', x: 22, y: 2 },
    { id: 'wardrobe.0', d: 'wardrobe', x: 20, y: 0 },
    { id: 'bed.bunk.0', d: 'bed.bunk', x: 22, y: 0 },
    { id: 'nightstand.0', d: 'nightstand', x: 23, y: 0 },
    { id: 'bed.bunk.1', d: 'bed.bunk', x: 24, y: 0 },
    { id: 'painting.0', d: 'painting', at: '22,0,n' },
    { id: 'painting.1', d: 'painting', at: '24,0,n' },
    { id: 'aircon.1', d: 'aircon', at: '20,0,n' },
    { id: 'fan.0', d: 'standing-fan', x: 25, y: 3 },
    // Pantry & Lounge anchored by pantry.rug
    { id: 'pantry.fridge', d: 'pantry.fridge', x: 20, y: 5 },
    { id: 'pantry.cabinet.0', d: 'pantry.cabinet', x: 21, y: 5 },
    { id: 'pantry.espresso', d: 'pantry.espresso', x: 21, y: 5, on: ['pantry.cabinet.0'] },
    { id: 'pantry.sink', d: 'pantry.sink', x: 22, y: 5, on: ['pantry.cabinet.0'] },
    { id: 'pantry.cabinet.1', d: 'pantry.cabinet', x: 23, y: 5 },
    { id: 'pantry.microwave', d: 'pantry.microwave', x: 23, y: 5, on: ['pantry.cabinet.1'] },
    { id: 'pantry.drinkfridge', d: 'pantry.drinkfridge', x: 20, y: 6 },
    { id: 'pantry.rug', d: 'pantry.rug', x: 20, y: 7 },
    { id: 'pantry.coffeetable', d: 'pantry.coffeetable', x: 21, y: 8 },
    { id: 'pantry.sofa', d: 'pantry.sofa', x: 21, y: 9 },
    { id: 'pantry.floorlamp', d: 'pantry.floorlamp', x: 20, y: 9 },
    { id: 'pantry.arcade', d: 'pantry.arcade', x: 24, y: 7 },
    { id: 'aquarium.0', d: 'aquarium', x: 23, y: 10 },
    { id: 'piano.0', d: 'piano', x: 20, y: 11 },
    { id: 'beanbag.0', d: 'beanbag', x: 24, y: 9 },
    { id: 'bamboo.0', d: 'plant-bamboo', x: 25, y: 11 },
    // Stairs & Annexes
    { id: 'stairs.east', d: 'stairs', x: 26, y: 7 },
    { id: 'stairs.south', d: 'stairs', x: 13, y: 12, f: 1 },
    { id: 'wc', d: 'block.restroom', x: 26, y: 0 },
    { id: 'smoke', d: 'block.smoking', x: 28, y: 8 },
    { id: 'kennel.0', d: 'block.kennel', x: 32, y: 1 },
    { id: 'kennel.1', d: 'block.kennel', x: 32, y: 2 },
    { id: 'fence.0', d: 'fence', x: 32, y: 3 },
    { id: 'fence.1', d: 'fence', x: 33, y: 3 },
    { id: 'mailbox.0', d: 'mailbox', x: 7, y: 7 },
    { id: 'bicycle.0', d: 'bicycle', x: 10, y: 12 },
    { id: 'fountain.0', d: 'fountain', x: 10, y: 14 },
    { id: 'flowerbed.0', d: 'flower-bed', x: 9, y: 13 },
    { id: 'swing.0', d: 'swing', x: 28, y: 12 },
    { id: 'bbq.0', d: 'bbq-grill', x: 32, y: 9 },
    { id: 'sakura.0', d: 'tree-sakura', x: 27, y: 12 },
    { id: 'palm.0', d: 'tree-palm', x: 4, y: 12 },
    { id: 'lounger.0', d: 'lounger-umbrella', x: 17, y: 17 },
    { id: 'lantern.0', d: 'stone-lantern', x: 12, y: 13 },
    { id: 'lantern.1', d: 'stone-lantern', x: 27, y: 13 },
    // 3-layer scenery: Back mountain + Front lake/pavilion + symmetrical benches/lamps + 4 greenery clusters
    { id: 'mountain.0', d: 'scenery.mountain.s', x: 13, y: -9 },
    { id: 'lake.0', d: 'scenery.lake.s', x: 19, y: 15 },
    { id: 'pavilion.0', d: 'pavilion', x: 22, y: 18 },
    { id: 'bench.0', d: 'bench', x: 15, y: 13 },
    { id: 'lamp.0', d: 'lamp', x: 14, y: 13 },
    { id: 'lamp.1', d: 'lamp', x: 18, y: 13 },
    // Cluster 1: left-back
    { id: 'tree.0', d: 'tree', x: 5, y: -3 },
    { id: 'bush.0', d: 'bush', x: 6, y: -2 },
    { id: 'rock.0', d: 'rock', x: 4, y: -1 },
    // Cluster 2: right-back
    { id: 'tree.1', d: 'tree', x: 23, y: -6 },
    { id: 'bush.1', d: 'bush', x: 25, y: -5 },
    { id: 'rock.1', d: 'rock', x: 24, y: -7 },
    // Cluster 3: left-front
    { id: 'tree.2', d: 'tree', x: 6, y: 14 },
    { id: 'bush.2', d: 'bush', x: 8, y: 15 },
    { id: 'rock.2', d: 'rock', x: 9, y: 16 },
    // Cluster 4: right-front
    { id: 'tree.3', d: 'tree', x: 30, y: 14 },
    { id: 'bush.3', d: 'bush', x: 28, y: 15 },
    { id: 'rock.3', d: 'rock', x: 29, y: 16 },
  ];
  doc.critters = { dogs: 2, bears: 0, birds: true };
  return doc;
}

function makeL() {
  const doc = base('l');
  // Grand 32x16 Executive Campus (x: -2..29, y: -2..13) with 3 architectural zones:
  // West & Center Work Wings (wood-light), North-East Executive & Nap Suite (carpet-blue),
  // South-East Pantry & Piano/Pool Lounge (tile + wood-dark).
  for (let y = -2; y <= 13; y++) {
    doc.floors.push({ y, x: -2, n: 22, st: 'wood-light', lv: 1 });
    doc.floors.push({
      y,
      x: 20,
      n: 10,
      st: y <= 3 ? 'carpet-blue' : y <= 7 ? 'tile' : 'wood-dark',
      lv: 1,
    });
  }
  doc.walls = [
    { e: '-2,-2,n', n: 32, k: 'wall', st: 'white' },
    { e: '-2,-2,w', n: 9, k: 'wall', st: 'white' },
    { e: '-2,7,w', n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: '-2,8,w', n: 6, k: 'wall', st: 'white' },
    { e: '8,-2,w', n: 5, k: 'low', st: 'glass' },
    { e: '8,8,w', n: 6, k: 'low', st: 'glass' },
    { e: '20,-2,w', n: 5, k: 'wall', st: 'white' },
    { e: '20,3,w', n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: '20,4,n', n: 7, k: 'low', st: 'glass' },
    { e: '20,8,w', n: 6, k: 'planter' },
  ].sort(LayoutRuns.wallOrder);

  doc.paths = [
    {
      id: 'p0',
      k: 'trail',
      pts: [
        [-3, 7],
        [-5, 7],
        [-5, 16],
        [10, 16],
        [10, 19],
        [18, 19],
      ],
    },
    {
      id: 'p1',
      k: 'trail',
      pts: [
        [30, 8],
        [33, 8],
        [33, 18],
        [24, 18],
      ],
    },
  ];
  doc.cover = [
    [-5, -4],
    [-4, -5],
    [32, -6],
    [33, -5],
    [-3, 18],
    [-2, 19],
    [13, 17],
    [15, 17],
    [34, 16],
    [35, 17],
  ].map(([x, y]) => ({ x, y, k: 'flower' }));

  const desks = [
    // West Wing (8 desks)
    [0, 0],
    [3, 0],
    [0, 3],
    [3, 3],
    [0, 9],
    [3, 9],
    [0, 12],
    [3, 12],
    // Center Wing (8 desks)
    [10, 0],
    [13, 0],
    [10, 3],
    [13, 3],
    [10, 9],
    [13, 9],
    [10, 12],
    [13, 12],
    // Focus Row (4 desks)
    [16, 0],
    [16, 3],
    [16, 9],
    [16, 12],
  ];
  doc.items = [
    ...desks.map(([x, y], i) => ({ id: 'desk.' + i, d: 'desk', x, y })),
    ...[0, 4, 8, 12, 16, 18].map((di, i) => ({
      id: 'lamp.desk.' + i,
      d: 'lamp.desk',
      x: desks[di][0] + 1,
      y: desks[di][1],
      on: ['desk.' + di],
    })),
    // Architectural walls & windows
    { id: 'window.0', d: 'wall.window-wide', at: '0,-2,n' },
    { id: 'window.1', d: 'wall.window-wide', at: '10,-2,n' },
    { id: 'aircon.0', d: 'aircon', at: '5,-2,n' },
    { id: 'aircon.1', d: 'aircon', at: '16,-2,n' },
    { id: 'aircon.2', d: 'aircon', at: '22,-2,n' },
    { id: 'painting.0', d: 'painting', at: '25,-2,n' },
    { id: 'painting.1', d: 'painting', at: '27,-2,n' },
    { id: 'board', d: 'usage-board', at: '-2,0,w' },
    { id: 'exit', d: 'door.exit', at: '-2,7,w' },
    { id: 'door.exec', d: 'door.glass', at: '20,3,w' },
    { id: 'clock', d: 'clock', at: '-2,11,w' },
    // Work wing support & meeting zone
    { id: 'reception.0', d: 'reception-desk', x: 1, y: 6 },
    { id: 'meeting.0', d: 'meeting-table', x: 10, y: 6 },
    { id: 'whiteboard.0', d: 'whiteboard-stand', x: 14, y: 6 },
    { id: 'server.0', d: 'server-rack', x: 19, y: -2 },
    { id: 'printer.0', d: 'printer', x: 19, y: 0 },
    { id: 'filing.0', d: 'filing-cabinet', x: 19, y: 2 },
    { id: 'bookshelf.0', d: 'bookshelf.one', x: 7, y: -2 },
    { id: 'bookshelf.1', d: 'bookshelf.one', x: 18, y: -2 },
    { id: 'coat.0', d: 'coat-rack', x: -1, y: 5 },
    { id: 'trash.0', d: 'trash-bin', x: -1, y: 9 },
    { id: 'pot.0', d: 'pot', x: -2, y: -2 },
    { id: 'pot.1', d: 'pot', x: -2, y: 13 },
    { id: 'monstera.0', d: 'plant-monstera', x: 7, y: 13 },
    { id: 'cfan.0', d: 'ceiling-fan', x: 4, y: 6 },
    { id: 'cfan.1', d: 'ceiling-fan', x: 14, y: 6 },
    { id: 'word.0', d: 'floor.word', x: 4, y: 7, o: { text: 'CAMPUS', dx: 0.2, dy: 0.2 } },
    // North-East Executive & Nap Suite
    { id: 'wardrobe.0', d: 'wardrobe', x: 21, y: -2 },
    { id: 'bed.double.0', d: 'bed.double', x: 24, y: -2 },
    { id: 'nightstand.0', d: 'nightstand', x: 27, y: -2 },
    { id: 'vanity.0', d: 'vanity-table', x: 28, y: 0, r: 1 },
    { id: 'rug.0', d: 'rug.small', x: 22, y: 1 },
    { id: 'fan.0', d: 'standing-fan', x: 29, y: 2 },
    // Mid-East Pantry Hall
    { id: 'pantry.fridge', d: 'pantry.fridge', x: 21, y: 5 },
    { id: 'pantry.cabinet.0', d: 'pantry.cabinet', x: 22, y: 5 },
    { id: 'pantry.espresso', d: 'pantry.espresso', x: 22, y: 5, on: ['pantry.cabinet.0'] },
    { id: 'pantry.sink', d: 'pantry.sink', x: 23, y: 5, on: ['pantry.cabinet.0'] },
    { id: 'pantry.cabinet.1', d: 'pantry.cabinet', x: 24, y: 5 },
    { id: 'pantry.microwave', d: 'pantry.microwave', x: 24, y: 5, on: ['pantry.cabinet.1'] },
    { id: 'pantry.drinkfridge', d: 'pantry.drinkfridge', x: 26, y: 5 },
    { id: 'aquarium.0', d: 'aquarium', x: 27, y: 5 },
    // South-East Executive Lounge (Fireplace + Piano + Sofa-L + Pool Table)
    { id: 'fireplace.0', d: 'fireplace', x: 21, y: 8 },
    { id: 'persian.0', d: 'persian-rug', x: 21, y: 10 },
    { id: 'sofa-l.0', d: 'sofa-l', x: 21, y: 11 },
    { id: 'piano.0', d: 'piano', x: 27, y: 8 },
    { id: 'pool.0', d: 'pool-table', x: 26, y: 11 },
    { id: 'bamboo.0', d: 'plant-bamboo', x: 29, y: 13 },
    // Stairs & Annexes
    { id: 'stairs.east', d: 'stairs', x: 30, y: 7 },
    { id: 'stairs.south', d: 'stairs', x: 10, y: 14, f: 1 },
    { id: 'wc', d: 'block.restroom', x: 30, y: 0 },
    { id: 'smoke', d: 'block.smoking', x: 36, y: 4 },
    { id: 'kennel.0', d: 'block.kennel', x: 36, y: 0 },
    { id: 'kennel.1', d: 'block.kennel', x: 36, y: 1 },
    { id: 'kennel.2', d: 'block.kennel', x: 36, y: 2 },
    { id: 'igloo', d: 'igloo', x: 9, y: -13, wn: 1 },
    // Grand Scenery & Plaza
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
    { id: 'swing.0', d: 'swing', x: 33, y: 14 },
    { id: 'bbq.0', d: 'bbq-grill', x: 36, y: 13 },
    { id: 'lounger.0', d: 'lounger-umbrella', x: 25, y: 22 },
    { id: 'sakura.0', d: 'tree-sakura', x: 34, y: 10 },
    { id: 'palm.0', d: 'tree-palm', x: -3, y: 16 },
    { id: 'lantern.0', d: 'stone-lantern', x: 9, y: 17 },
    { id: 'lantern.1', d: 'stone-lantern', x: 25, y: 18 },
    { id: 'mailbox.0', d: 'mailbox', x: -4, y: 8 },
    { id: 'bicycle.0', d: 'bicycle', x: 2, y: 15 },
    // 4 Peripheral Greenery Clusters
    { id: 'tree.0', d: 'tree', x: -5, y: -5 },
    { id: 'bush.0', d: 'bush', x: -4, y: -4 },
    { id: 'rock.0', d: 'rock', x: -6, y: -3 },
    { id: 'tree.1', d: 'tree', x: 34, y: -8 },
    { id: 'bush.1', d: 'bush', x: 35, y: -7 },
    { id: 'rock.1', d: 'rock', x: 33, y: -9 },
    { id: 'tree.2', d: 'tree', x: 2, y: 21 },
    { id: 'bush.2', d: 'bush', x: 3, y: 22 },
    { id: 'tree.3', d: 'tree', x: 38, y: 14 },
    { id: 'bush.3', d: 'bush', x: 39, y: 15 },
  ];
  doc.critters = { dogs: 3, bears: 2, birds: true };
  return doc;
}

export const LayoutDefaultSizes = { makeXs, makeS, makeL };
