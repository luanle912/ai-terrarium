// Preset 'shinden' (Shinden-zukuri Heian Aristocratic Estate & Studio) for all 4 island sizes (xs, s, m, l):
// Raised Hinoki wood Main Hall (Shinden), flanking Tea/Rest Wing (Tai-no-ya), Shitomido & Shoji walls,
// Tatami + Fuzukue workstations, Gold Byōbu & Kichō screens, Irori hearth, Chabudai meeting hall,
// South Shirasu gravel courtyard, Watadono covered corridor, Tsuijibei walls, Taikobashi bridge,
// Yarimizu stream, and Tsuridono / Chūmon Gate / Shinden Pavilion Mega Landmarks on M & L.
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

function makeXs() {
  const doc = docOf('xs');
  for (let y = 3; y <= 9; y++) {
    doc.floors.push({ y, x: 11, n: 6, st: 'wood-light', lv: 1 });
    doc.floors.push({ y, x: 17, n: 5, st: 'wood-dark', lv: 1 });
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
    { id: 'p1', k: 'trail', pts: [[16, 10], [16, 11], [18, 11]] },
  ];
  doc.cover = [[9, 1], [10, 2], [23, 1], [14, 14]].map(([x, y]) => ({ x, y, k: 'flower' }));
  addDesks(doc.items, [[12, 3], [14, 3], [12, 6], [14, 6]], [0, 3]);
  doc.items.push(
    { id: 'shito.0', d: 'shinden.shitomido', at: '12,3,n' },
    { id: 'sudare.0', d: 'shinden.sudare', at: '14,3,n' },
    { id: 'shoji.0', d: 'shinden.shoji-door', at: '18,3,n' },
    { id: 'kake.0', d: 'shinden.kakejiku', at: '11,4,w' },
    { id: 'lwall.0', d: 'shinden.lantern-wall', at: '11,6,w' },
    { id: 'exit', d: 'door.exit', at: '11,8,w' },
    { id: 'tatami.0', d: 'shinden.tatami-mat', x: 18, y: 4 },
    { id: 'tatami.1', d: 'shinden.tatami-mat', x: 18, y: 7 },
    { id: 'teabar.0', d: 'shinden.tea-bar', x: 18, y: 3 },
    { id: 'byobu.0', d: 'shinden.byobu-screen', x: 20, y: 3 },
    { id: 'irori.0', d: 'shinden.irori-hearth', x: 18, y: 5 },
    { id: 'koto.0', d: 'shinden.koto-stand', x: 18, y: 8 },
    { id: 'andon.0', d: 'shinden.andon-lamp', x: 21, y: 6 },
    { id: 'ikebana.0', d: 'shinden.ikebana-stand', x: 11, y: 3 },
    { id: 'word.0', d: 'floor.word', x: 12, y: 8, o: { text: 'SHINDEN', dx: 0.1, dy: 0.2 } },
    // South Jōdo Garden
    { id: 'stairs.south', d: 'stairs', x: 16, y: 10, f: 1 },
    { id: 'mountain.0', d: 'scenery.mountain.s', x: 14, y: -5 },
    { id: 'lake.0', d: 'scenery.lake.s', x: 19, y: 11 },
    { id: 'falls.0', d: 'scenery.falls', x: 23, y: 17 },
    { id: 'pavilion.0', d: 'pavilion', x: 22, y: 14 },
    { id: 'kennel.0', d: 'block.kennel', x: 23, y: 3 },
    { id: 'kare.0', d: 'shinden.karesansui', x: 11, y: 12 },
    { id: 'sakura.0', d: 'tree-sakura', x: 24, y: 2 },
    { id: 'maple.0', d: 'tree-maple', x: 9, y: 12 },
    { id: 'lantern.0', d: 'stone-lantern', x: 15, y: 11 },
    { id: 'bamboo.0', d: 'bamboo-grove', x: 9, y: 0 },
  );
  return doc;
}

function makeS() {
  const doc = docOf('s');
  for (let y = 0; y <= 11; y++) {
    doc.floors.push({ y, x: 8, n: 11, st: 'wood-light', lv: 1 });
    doc.floors.push({ y, x: 19, n: 7, st: 'wood-dark', lv: 1 });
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
  doc.cover = [[6, -1], [7, -2], [24, -4], [6, 13], [15, 15]].map(([x, y]) => ({ x, y, k: 'flower' }));
  addDesks(doc.items, [[9, 1], [11, 1], [9, 7], [11, 7], [14, 1], [16, 1], [14, 7], [16, 7]], [0, 2, 4, 6]);
  doc.items.push(
    { id: 'shito.0', d: 'shinden.shitomido', at: '9,0,n' },
    { id: 'sudare.0', d: 'shinden.sudare', at: '14,0,n' },
    { id: 'shoji.0', d: 'shinden.shoji-door', at: '20,0,n' },
    { id: 'ranma.0', d: 'shinden.ranma', at: '23,0,n' },
    { id: 'kake.0', d: 'shinden.kakejiku', at: '8,2,w' },
    { id: 'lwall.0', d: 'shinden.lantern-wall', at: '8,4,w' },
    { id: 'exit', d: 'door.exit', at: '8,6,w' },
    { id: 'ikebana.0', d: 'shinden.ikebana-stand', x: 8, y: 0 },
    { id: 'word.0', d: 'floor.word', x: 10, y: 5, o: { text: 'SHINDEN', dx: 0.2, dy: 0.2 } },
    // East Tai-no-ya Wing
    { id: 'tatami.0', d: 'shinden.tatami-mat', x: 20, y: 1 },
    { id: 'tatami.1', d: 'shinden.tatami-mat', x: 23, y: 1 },
    { id: 'tatami.2', d: 'shinden.tatami-mat', x: 20, y: 6 },
    { id: 'teabar.0', d: 'shinden.tea-bar', x: 20, y: 0 },
    { id: 'tansu.0', d: 'shinden.tansu-shelf', x: 23, y: 0 },
    { id: 'chabudai.0', d: 'shinden.chabudai-meet', x: 20, y: 3 },
    { id: 'byobu.0', d: 'shinden.byobu-screen', x: 24, y: 3 },
    { id: 'irori.0', d: 'shinden.irori-hearth', x: 20, y: 6 },
    { id: 'kicho.0', d: 'shinden.kicho-curtain', x: 23, y: 6 },
    { id: 'chodai.0', d: 'shinden.chodai-bed', x: 23, y: 8 },
    { id: 'koto.0', d: 'shinden.koto-stand', x: 20, y: 10 },
    { id: 'andon.0', d: 'shinden.andon-lamp', x: 25, y: 6 },
    // Outdoor Shinden Jōdo Garden
    { id: 'stairs.east', d: 'stairs', x: 26, y: 7 },
    { id: 'stairs.south', d: 'stairs', x: 15, y: 12, f: 1 },
    { id: 'mountain.0', d: 'scenery.mountain.s', x: 13, y: -9 },
    { id: 'lake.0', d: 'scenery.lake.s', x: 19, y: 15 },
    { id: 'pavilion.0', d: 'pavilion', x: 22, y: 18 },
    { id: 'kennel.0', d: 'block.kennel', x: 28, y: 3 },
    { id: 'kare.0', d: 'shinden.karesansui', x: 9, y: 14 },
    { id: 'watadono.0', d: 'shinden.watadono', x: 27, y: 9 },
    { id: 'tsuijibei.0', d: 'shinden.tsuijibei', x: 8, y: -3 },
    { id: 'tsuijibei.1', d: 'shinden.tsuijibei', x: 21, y: -3 },
    { id: 'yarimizu.0', d: 'shinden.yarimizu', x: 14, y: 15 },
    { id: 'sakura.0', d: 'tree-sakura', x: 28, y: 0 },
    { id: 'maple.0', d: 'tree-maple', x: 6, y: 14 },
    { id: 'bamboo.0', d: 'bamboo-grove', x: 5, y: 1 },
    { id: 'lantern.0', d: 'stone-lantern', x: 14, y: 13 },
  );
  return doc;
}

function makeLargeScale(size, cfg) {
  const doc = docOf(size);
  const { x0, y0, w, h, splitX, doorY } = cfg;
  for (let y = y0; y < y0 + h; y++) {
    doc.floors.push({ y, x: x0, n: splitX - x0, st: 'wood-light', lv: 1 });
    doc.floors.push({ y, x: splitX, n: x0 + w - splitX, st: 'wood-dark', lv: 1 });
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
    { id: 'shito.0', d: 'shinden.shitomido', at: `${x0 + 1},${y0},n` },
    { id: 'sudare.0', d: 'shinden.sudare', at: `${x0 + 9},${y0},n` },
    { id: 'ranma.0', d: 'shinden.ranma', at: `${splitX - 4},${y0},n` },
    { id: 'shoji.0', d: 'shinden.shoji-door', at: `${splitX + 1},${y0},n` },
    { id: 'shito.1', d: 'shinden.shitomido', at: `${splitX + 4},${y0},n` },
    { id: 'kake.0', d: 'shinden.kakejiku', at: `${x0},${y0 + 2},w` },
    { id: 'lwall.0', d: 'shinden.lantern-wall', at: `${x0},${y0 + 5},w` },
    { id: 'exit', d: 'door.exit', at: `${x0},${doorY},w` },
    { id: 'lwall.1', d: 'shinden.lantern-wall', at: `${x0},${doorY + 3},w` },
    // Main Shinden Studio Hall
    { id: 'ikebana.0', d: 'shinden.ikebana-stand', x: x0, y: y0 },
    { id: 'andon.0', d: 'shinden.andon-lamp', x: x0, y: y0 + h - 1 },
    { id: 'fuzukue.0', d: 'shinden.fuzukue-desk', x: splitX - 4, y: y0 + 1 },
    { id: 'fuzukue.1', d: 'shinden.fuzukue-desk', x: splitX - 4, y: y0 + 9 },
    { id: 'word.0', d: 'floor.word', x: x0 + 4, y: y0 + 6, o: { text: 'SHINDEN', dx: 0.2, dy: 0.2 } },
    // East Tai-no-ya Tea & Aristocratic Lounge
    { id: 'tatami.0', d: 'shinden.tatami-mat', x: splitX + 1, y: y0 + 1 },
    { id: 'tatami.1', d: 'shinden.tatami-mat', x: splitX + 4, y: y0 + 1 },
    { id: 'tatami.2', d: 'shinden.tatami-mat', x: splitX + 1, y: y0 + 6 },
    { id: 'tatami.3', d: 'shinden.tatami-mat', x: splitX + 4, y: y0 + 6 },
    { id: 'teabar.0', d: 'shinden.tea-bar', x: splitX + 1, y: y0 },
    { id: 'tansu.0', d: 'shinden.tansu-shelf', x: splitX + 4, y: y0 },
    { id: 'byobu.0', d: 'shinden.byobu-screen', x: splitX + 6, y: y0 + 2 },
    { id: 'chabudai.0', d: 'shinden.chabudai-meet', x: splitX + 1, y: y0 + 3 },
    { id: 'irori.0', d: 'shinden.irori-hearth', x: splitX + 1, y: y0 + 7 },
    { id: 'kicho.0', d: 'shinden.kicho-curtain', x: splitX + 4, y: y0 + 6 },
    { id: 'chodai.0', d: 'shinden.chodai-bed', x: splitX + 5, y: y0 + 8 },
    { id: 'koto.0', d: 'shinden.koto-stand', x: splitX + 1, y: y0 + h - 2 },
    { id: 'andon.1', d: 'shinden.andon-lamp', x: splitX + 7, y: y0 + 6 },
    ...cfg.outdoors,
  );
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
      { id: 'p0', k: 'trail', pts: [[-1, 7], [-2, 7], [-2, 16], [10, 16], [10, 19]] },
      { id: 'p1', k: 'trail', pts: [[27, 8], [29, 8], [29, 15]] },
    ],
    cover: [[-3, -2], [-2, -3], [29, -4], [12, 17], [14, 17]],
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
      { id: 'bench.0', d: 'bench', x: 12, y: 16 },
      { id: 'kare.0', d: 'shinden.karesansui', x: 1, y: 16 },
      { id: 'kare.1', d: 'shinden.karesansui', x: 5, y: 16 },
      { id: 'watadono.0', d: 'shinden.watadono', x: 29, y: 10 },
      { id: 'taikobashi.0', d: 'shinden.taikobashi', x: 15, y: 16 },
      { id: 'yarimizu.0', d: 'shinden.yarimizu', x: 15, y: 19 },
      { id: 'tsuijibei.0', d: 'shinden.tsuijibei', x: 1, y: -4 },
      { id: 'tsuijibei.1', d: 'shinden.tsuijibei', x: 5, y: -4 },
      { id: 'tsuridono.0', d: 'place.tsuridono', x: 18, y: -11 },
      { id: 'sakura.0', d: 'tree-sakura', x: 31, y: 13 },
      { id: 'maple.0', d: 'tree-maple', x: -3, y: 12 },
      { id: 'bamboo.0', d: 'bamboo-grove', x: -4, y: 2 },
      { id: 'lantern.0', d: 'stone-lantern', x: 9, y: 15 },
      { id: 'lantern.1', d: 'stone-lantern', x: 12, y: 15 },
    ],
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
    ],
    lampIdx: [0, 4, 8, 12],
    paths: [
      { id: 'p0', k: 'trail', pts: [[-3, 7], [-5, 7], [-5, 16], [10, 16], [10, 19], [18, 19]] },
      { id: 'p1', k: 'trail', pts: [[30, 8], [33, 8], [33, 18], [24, 18]] },
    ],
    cover: [[-5, -4], [-4, -5], [32, -6], [13, 17], [15, 17]],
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
      { id: 'bench.0', d: 'bench', x: 12, y: 16 },
      { id: 'bench.1', d: 'bench', x: 15, y: 16 },
      { id: 'kare.0', d: 'shinden.karesansui', x: 1, y: 16 },
      { id: 'kare.1', d: 'shinden.karesansui', x: 5, y: 16 },
      { id: 'watadono.0', d: 'shinden.watadono', x: 32, y: 11 },
      { id: 'taikobashi.0', d: 'shinden.taikobashi', x: 18, y: 16 },
      { id: 'yarimizu.0', d: 'shinden.yarimizu', x: 18, y: 20 },
      { id: 'tsuijibei.0', d: 'shinden.tsuijibei', x: 0, y: -6 },
      { id: 'tsuijibei.1', d: 'shinden.tsuijibei', x: 4, y: -6 },
      { id: 'tsuridono.0', d: 'place.tsuridono', x: 20, y: -14 },
      { id: 'chumon.0', d: 'place.chumon-gate', x: 10, y: 21 },
      { id: 'shindenpav.0', d: 'place.shinden-pavilion', x: 21, y: 21 },
      { id: 'sakura.0', d: 'tree-sakura', x: 34, y: 10 },
      { id: 'maple.0', d: 'tree-maple', x: -5, y: 14 },
      { id: 'bamboo.0', d: 'bamboo-grove', x: -6, y: 1 },
      { id: 'lantern.0', d: 'stone-lantern', x: 11, y: 16 },
      { id: 'lantern.1', d: 'stone-lantern', x: 17, y: 16 },
    ],
    critters: { dogs: 3, bears: 2, birds: true },
  });

function make(size = 'm') {
  if (size === 'xs') return makeXs();
  if (size === 's') return makeS();
  if (size === 'l') return makeL();
  return makeM();
}

export const LayoutPresetsShinden = { make };
