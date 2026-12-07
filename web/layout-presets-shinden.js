// Preset 'shinden' — Authentic Heian Shinden-zukuri (寝殿造) U-shaped Courtyard Estate for 4–5 Agents (xs, s, m, l).
// Architecture: Raised Hinoki wood North Main Hall (Shinden) with 4–5 serene workstations, flanking West Wing
// (Nishi-no-tai: study & Chabudai meeting hall) & East Wing (Higashi-no-tai: Chashitsu tea bar, Irori hearth,
// Koto & Chōdai dais) embracing an open South Shirasu white-gravel courtyard & Jōdo Paradise Garden.
import { LayoutSchema } from './layout-schema.js';
import { LayoutRuns } from './layout-runs.js';

function docOf(size, critters = { dogs: 1, bears: 0, birds: true }) {
  return {
    v: LayoutSchema.VERSION,
    size,
    floors: [],
    paths: [],
    cover: [],
    walls: [],
    items: [],
    critters,
    zones: [],
    nextId: 1,
  };
}

// Helper to build a true U-shaped raised lv:1 Hinoki floor (North Shinden + West Wing + East Wing).
function uFloor(doc, x0, y0, w, mainH, wingW, wingH) {
  for (let y = y0; y < y0 + mainH; y++) {
    doc.floors.push({ y, x: x0, n: w, st: 'wood-light', lv: 1 });
  }
  for (let y = y0 + mainH; y < y0 + mainH + wingH; y++) {
    doc.floors.push({ y, x: x0, n: wingW, st: 'wood-light', lv: 1 });
    doc.floors.push({ y, x: x0 + w - wingW, n: wingW, st: 'wood-dark', lv: 1 });
  }
}

function addDesks(items, coords, lampIdx = []) {
  coords.forEach(([x, y], i) => items.push({ id: 'desk.' + i, d: 'desk', x, y }));
  lampIdx.forEach((di, i) =>
    items.push({ id: 'lamp.desk.' + i, d: 'lamp.desk', x: coords[di][0] + 1, y: coords[di][1], on: ['desk.' + di] }),
  );
}

// ---- XS: Tiny Shinden Hermitage (4 Agents, compact U-courtyard) ----
function makeXs() {
  const doc = docOf('xs');
  uFloor(doc, 11, 3, 11, 4, 3, 3); // Shinden (11..21, y:3..6), West Wing (11..13, y:7..9), East Wing (19..21, y:7..9)
  doc.walls = [
    { e: '11,3,n', n: 11, k: 'wall', st: 'white' },
    { e: '11,3,w', n: 5, k: 'wall', st: 'white' },
    { e: '11,8,w', n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: '11,9,w', n: 1, k: 'wall', st: 'white' },
  ].sort(LayoutRuns.wallOrder);
  doc.paths = [
    { id: 'p0', k: 'trail', pts: [[10, 8], [9, 8], [9, 11], [16, 11]] },
    { id: 'p1', k: 'trail', pts: [[16, 8], [16, 11], [18, 11]] },
  ];
  doc.cover = [[9, 1], [10, 1], [23, 1], [14, 13]].map(([x, y]) => ({ x, y, k: 'flower' }));
  // 4 serene Agent desks across the sunlit North Shinden Hall
  addDesks(doc.items, [[12, 4], [15, 4], [18, 4], [20, 4]], [0, 2]);
  doc.items.push(
    { id: 'shito.0', d: 'shinden.shitomido', at: '12,3,n' },
    { id: 'sudare.0', d: 'shinden.sudare', at: '15,3,n' },
    { id: 'shoji.0', d: 'shinden.shoji-door', at: '19,3,n' },
    { id: 'kake.0', d: 'shinden.kakejiku', at: '11,4,w' },
    { id: 'lwall.0', d: 'shinden.lantern-wall', at: '11,6,w' },
    { id: 'exit', d: 'door.exit', at: '11,8,w' },
    { id: 'ikebana.0', d: 'shinden.ikebana-stand', x: 11, y: 3 },
    { id: 'tatami.0', d: 'shinden.tatami-mat', x: 14, y: 3 },
    // West Wing (Nishi-no-tai): Quiet study
    { id: 'tansu.0', d: 'shinden.tansu-shelf', x: 11, y: 9 },
    { id: 'andon.0', d: 'shinden.andon-lamp', x: 13, y: 9 },
    // East Wing (Higashi-no-tai): Tea & Koto
    { id: 'tatami.1', d: 'shinden.tatami-mat', x: 19, y: 7 },
    { id: 'teabar.0', d: 'shinden.tea-bar', x: 19, y: 7 },
    { id: 'koto.0', d: 'shinden.koto-stand', x: 19, y: 9 },
    // Embraced South Shirasu Courtyard (x:14..18, y:7..10) + Jōdo Pond
    { id: 'stairs.south', d: 'stairs', x: 16, y: 7, f: 1 },
    { id: 'kare.0', d: 'shinden.karesansui', x: 14, y: 9 },
    { id: 'mountain.0', d: 'scenery.mountain.s', x: 14, y: -5 },
    { id: 'lake.0', d: 'scenery.lake.s', x: 19, y: 11 },
    { id: 'falls.0', d: 'scenery.falls', x: 23, y: 17 },
    { id: 'pavilion.0', d: 'pavilion', x: 22, y: 14 },
    { id: 'kennel.0', d: 'block.kennel', x: 23, y: 3 },
    { id: 'sakura.0', d: 'tree-sakura', x: 24, y: 2 },
    { id: 'maple.0', d: 'tree-maple', x: 10, y: 11 },
    { id: 'bamboo.0', d: 'bamboo-grove', x: 9, y: 0 },
    { id: 'lantern.0', d: 'stone-lantern', x: 15, y: 11 },
  );
  return doc;
}

// ---- S: Small Shinden Residence (5 Agents, classic symmetrical U-shaped Palace) ----
function makeS() {
  const doc = docOf('s');
  // North Shinden (9..24, y:0..5), West Wing (9..13, y:6..11), East Wing (20..24, y:6..11), Courtyard (14..19, y:6..12)
  uFloor(doc, 9, 0, 16, 6, 5, 6);
  doc.walls = [
    { e: '9,0,n', n: 16, k: 'wall', st: 'white' },
    { e: '9,0,w', n: 6, k: 'wall', st: 'white' },
    { e: '9,6,w', n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: '9,7,w', n: 5, k: 'wall', st: 'white' },
  ].sort(LayoutRuns.wallOrder);
  doc.paths = [
    { id: 'p0', k: 'trail', pts: [[8, 6], [7, 6], [7, 13], [16, 13]] },
    { id: 'p1', k: 'trail', pts: [[16, 7], [16, 14], [18, 14]] },
  ];
  doc.cover = [[6, -1], [7, -2], [25, -3], [14, 14]].map(([x, y]) => ({ x, y, k: 'flower' }));
  // 5 serene Agent workstations evenly spaced in the sunlit North Shinden Hall
  addDesks(doc.items, [[10, 1], [13, 1], [16, 1], [19, 1], [22, 1]], [0, 2, 4]);
  doc.items.push(
    { id: 'shito.0', d: 'shinden.shitomido', at: '10,0,n' },
    { id: 'sudare.0', d: 'shinden.sudare', at: '14,0,n' },
    { id: 'ranma.0', d: 'shinden.ranma', at: '17,0,n' },
    { id: 'shoji.0', d: 'shinden.shoji-door', at: '21,0,n' },
    { id: 'kake.0', d: 'shinden.kakejiku', at: '9,2,w' },
    { id: 'lwall.0', d: 'shinden.lantern-wall', at: '9,4,w' },
    { id: 'exit', d: 'door.exit', at: '9,6,w' },
    { id: 'ikebana.0', d: 'shinden.ikebana-stand', x: 9, y: 0 },
    { id: 'tatami.0', d: 'shinden.tatami-mat', x: 15, y: 3 },
    { id: 'tatami.1', d: 'shinden.tatami-mat', x: 18, y: 3 },
    { id: 'byobu.0', d: 'shinden.byobu-screen', x: 16, y: 4 },
    { id: 'word.0', d: 'floor.word', x: 11, y: 4, o: { text: 'SHINDEN', dx: 0.2, dy: 0.2 } },
    // West Wing (Nishi-no-tai): Executive Study & Chabudai Meeting Hall
    { id: 'chabudai.0', d: 'shinden.chabudai-meet', x: 10, y: 7 },
    { id: 'tansu.0', d: 'shinden.tansu-shelf', x: 10, y: 10 },
    { id: 'kicho.0', d: 'shinden.kicho-curtain', x: 12, y: 10 },
    { id: 'andon.0', d: 'shinden.andon-lamp', x: 9, y: 11 },
    // East Wing (Higashi-no-tai): Chashitsu Tea Bar, Irori Hearth, Koto & Chōdai Bed
    { id: 'tatami.2', d: 'shinden.tatami-mat', x: 21, y: 6 },
    { id: 'tatami.3', d: 'shinden.tatami-mat', x: 21, y: 9 },
    { id: 'teabar.0', d: 'shinden.tea-bar', x: 22, y: 6 },
    { id: 'irori.0', d: 'shinden.irori-hearth', x: 20, y: 7 },
    { id: 'chodai.0', d: 'shinden.chodai-bed', x: 23, y: 9 },
    { id: 'koto.0', d: 'shinden.koto-stand', x: 20, y: 11 },
    { id: 'andon.1', d: 'shinden.andon-lamp', x: 24, y: 6 },
    // Embraced Central Shirasu Courtyard (x:14..19, y:6..12) & Jōdo Garden
    { id: 'stairs.south', d: 'stairs', x: 16, y: 6, f: 1 },
    { id: 'stairs.east', d: 'stairs', x: 25, y: 7 },
    { id: 'kare.0', d: 'shinden.karesansui', x: 14, y: 9 },
    { id: 'kare.1', d: 'shinden.karesansui', x: 17, y: 9 },
    { id: 'mountain.0', d: 'scenery.mountain.s', x: 13, y: -9 },
    { id: 'lake.0', d: 'scenery.lake.s', x: 19, y: 15 },
    { id: 'pavilion.0', d: 'pavilion', x: 22, y: 18 },
    { id: 'kennel.0', d: 'block.kennel', x: 27, y: 3 },
    { id: 'watadono.0', d: 'shinden.watadono', x: 26, y: 9 },
    { id: 'tsuijibei.0', d: 'shinden.tsuijibei', x: 9, y: -3 },
    { id: 'tsuijibei.1', d: 'shinden.tsuijibei', x: 21, y: -3 },
    { id: 'taikobashi.0', d: 'shinden.taikobashi', x: 13, y: 14 },
    { id: 'yarimizu.0', d: 'shinden.yarimizu', x: 13, y: 16 },
    { id: 'sakura.0', d: 'tree-sakura', x: 27, y: 0 },
    { id: 'maple.0', d: 'tree-maple', x: 6, y: 13 },
    { id: 'bamboo.0', d: 'bamboo-grove', x: 6, y: 1 },
    { id: 'lantern.0', d: 'stone-lantern', x: 14, y: 8 },
    { id: 'lantern.1', d: 'stone-lantern', x: 19, y: 8 },
  );
  return doc;
}

// ---- M & L Shared Builder: Grand Symmetrical U-Shaped Shinden-zukuri Palace (5 Agents) ----
function makeGrand(size, cfg) {
  const doc = docOf(size, cfg.critters);
  const { x0, y0, w, mainH, wingW, wingH, doorY } = cfg;
  const ex = x0 + w - wingW; // East Wing start x
  const midX = x0 + Math.floor(w / 2);
  uFloor(doc, x0, y0, w, mainH, wingW, wingH);
  doc.walls = [
    { e: `${x0},${y0},n`, n: w, k: 'wall', st: 'white' },
    { e: `${x0},${y0},w`, n: doorY - y0, k: 'wall', st: 'white' },
    { e: `${x0},${doorY},w`, n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: `${x0},${doorY + 1},w`, n: mainH + wingH - (doorY - y0) - 1, k: 'wall', st: 'white' },
  ].sort(LayoutRuns.wallOrder);
  doc.paths = cfg.paths;
  doc.cover = cfg.cover.map(([x, y]) => ({ x, y, k: 'flower' }));
  // 5 spacious Agent desks arrayed symmetrically along the sunlit North Shinden Hall
  addDesks(doc.items, cfg.desks, [0, 2, 4]);
  doc.items.push(
    // Authentic Heian North & West Wall Openings & Hangings
    { id: 'shito.0', d: 'shinden.shitomido', at: `${x0 + 2},${y0},n` },
    { id: 'sudare.0', d: 'shinden.sudare', at: `${x0 + 6},${y0},n` },
    { id: 'ranma.0', d: 'shinden.ranma', at: `${midX - 1},${y0},n` },
    { id: 'sudare.1', d: 'shinden.sudare', at: `${midX + 3},${y0},n` },
    { id: 'shoji.0', d: 'shinden.shoji-door', at: `${ex + 1},${y0},n` },
    { id: 'shito.1', d: 'shinden.shitomido', at: `${ex + 4},${y0},n` },
    { id: 'kake.0', d: 'shinden.kakejiku', at: `${x0},${y0 + 2},w` },
    { id: 'lwall.0', d: 'shinden.lantern-wall', at: `${x0},${y0 + 4},w` },
    { id: 'exit', d: 'door.exit', at: `${x0},${doorY},w` },
    { id: 'lwall.1', d: 'shinden.lantern-wall', at: `${x0},${doorY + 3},w` },
    // North Main Shinden Hall: Open Moya with brocade Tatami, gold Byōbu & low Fuzukue
    { id: 'ikebana.0', d: 'shinden.ikebana-stand', x: x0, y: y0 },
    { id: 'ikebana.1', d: 'shinden.ikebana-stand', x: x0 + w - 1, y: y0 },
    { id: 'tatami.0', d: 'shinden.tatami-mat', x: midX - 2, y: y0 + 3 },
    { id: 'tatami.1', d: 'shinden.tatami-mat', x: midX + 1, y: y0 + 3 },
    { id: 'byobu.0', d: 'shinden.byobu-screen', x: midX - 1, y: y0 + 4 },
    { id: 'fuzukue.0', d: 'shinden.fuzukue-desk', x: x0 + 2, y: y0 + 4 },
    { id: 'fuzukue.1', d: 'shinden.fuzukue-desk', x: ex + 2, y: y0 + 4 },
    { id: 'word.0', d: 'floor.word', x: midX - 2, y: y0 + 5, o: { text: 'SHINDEN', dx: 0.2, dy: 0.2 } },
    // West Wing (Nishi-no-tai): Executive Study, Chabudai Meeting Hall & Kaidan-dansu
    { id: 'tatami.2', d: 'shinden.tatami-mat', x: x0 + 1, y: y0 + mainH + 1 },
    { id: 'tatami.3', d: 'shinden.tatami-mat', x: x0 + 1, y: y0 + mainH + 4 },
    { id: 'chabudai.0', d: 'shinden.chabudai-meet', x: x0 + 1, y: y0 + mainH + 1 },
    { id: 'kicho.0', d: 'shinden.kicho-curtain', x: x0 + 3, y: y0 + mainH + 4 },
    { id: 'tansu.0', d: 'shinden.tansu-shelf', x: x0 + 1, y: y0 + mainH + 6 },
    { id: 'andon.0', d: 'shinden.andon-lamp', x: x0, y: y0 + mainH + wingH - 1 },
    // East Wing (Higashi-no-tai): Chashitsu Tea Bar, Irori Hearth, Koto & Chōdai Dais Bed
    { id: 'tatami.4', d: 'shinden.tatami-mat', x: ex + 1, y: y0 + mainH + 1 },
    { id: 'tatami.5', d: 'shinden.tatami-mat', x: ex + 1, y: y0 + mainH + 4 },
    { id: 'teabar.0', d: 'shinden.tea-bar', x: ex + 2, y: y0 + mainH },
    { id: 'irori.0', d: 'shinden.irori-hearth', x: ex + 1, y: y0 + mainH + 2 },
    { id: 'chodai.0', d: 'shinden.chodai-bed', x: ex + 3, y: y0 + mainH + 4 },
    { id: 'koto.0', d: 'shinden.koto-stand', x: ex + 1, y: y0 + mainH + 6 },
    { id: 'andon.1', d: 'shinden.andon-lamp', x: ex + wingW - 1, y: y0 + mainH + 1 },
    // Grand South Ceremonial Stairs into the Embraced Shirasu Courtyard
    { id: 'stairs.south', d: 'stairs', x: midX, y: y0 + mainH, f: 1 },
    { id: 'stairs.east', d: 'stairs', x: x0 + w, y: y0 + 9 },
    // Symmetrical Embraced Shirasu Courtyard (Karesansui + Sakon-no-Sakura + Ukon-no-Maple + Lanterns)
    { id: 'kare.0', d: 'shinden.karesansui', x: x0 + wingW + 1, y: y0 + mainH + 2 },
    { id: 'kare.1', d: 'shinden.karesansui', x: ex - 4, y: y0 + mainH + 2 },
    { id: 'lantern.0', d: 'stone-lantern', x: midX - 2, y: y0 + mainH + 1 },
    { id: 'lantern.1', d: 'stone-lantern', x: midX + 2, y: y0 + mainH + 1 },
    { id: 'sakura.in', d: 'tree-sakura', x: x0 + wingW + 1, y: y0 + mainH + 6 },
    { id: 'maple.in', d: 'tree-maple', x: ex - 2, y: y0 + mainH + 6 },
    ...cfg.outdoors,
  );
  return doc;
}

const makeM = () =>
  makeGrand('m', {
    x0: 2,
    y0: 0,
    w: 25,
    mainH: 6,
    wingW: 6,
    wingH: 8,
    doorY: 7,
    desks: [[4, 1], [8, 1], [13, 1], [18, 1], [22, 1]],
    paths: [
      { id: 'p0', k: 'trail', pts: [[1, 7], [0, 7], [0, 16], [14, 16]] },
      { id: 'p1', k: 'trail', pts: [[14, 8], [14, 16], [19, 16]] },
    ],
    cover: [[-2, -2], [-1, -3], [29, -4], [12, 15], [16, 15]],
    outdoors: [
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
      { id: 'bench.0', d: 'bench', x: 14, y: 15 },
      { id: 'watadono.0', d: 'shinden.watadono', x: 29, y: 10 },
      { id: 'taikobashi.0', d: 'shinden.taikobashi', x: 11, y: 17 },
      { id: 'yarimizu.0', d: 'shinden.yarimizu', x: 11, y: 20 },
      { id: 'tsuijibei.0', d: 'shinden.tsuijibei', x: 3, y: -4 },
      { id: 'tsuijibei.1', d: 'shinden.tsuijibei', x: 22, y: -4 },
      { id: 'tsuridono.0', d: 'place.tsuridono', x: 18, y: -11 },
      { id: 'sakura.0', d: 'tree-sakura', x: 31, y: 13 },
      { id: 'maple.0', d: 'tree-maple', x: -2, y: 12 },
      { id: 'bamboo.0', d: 'bamboo-grove', x: -3, y: 2 },
    ],
    critters: { dogs: 2, bears: 1, birds: true },
  });

const makeL = () =>
  makeGrand('l', {
    x0: 0,
    y0: -2,
    w: 30,
    mainH: 7,
    wingW: 7,
    wingH: 9,
    doorY: 7,
    desks: [[2, -1], [7, -1], [13, -1], [19, -1], [24, -1]],
    paths: [
      { id: 'p0', k: 'trail', pts: [[-1, 7], [-3, 7], [-3, 17], [15, 17]] },
      { id: 'p1', k: 'trail', pts: [[15, 7], [15, 19], [20, 19]] },
    ],
    cover: [[-5, -4], [-4, -5], [32, -6], [13, 16], [17, 16]],
    outdoors: [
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
      { id: 'bench.0', d: 'bench', x: 13, y: 15 },
      { id: 'bench.1', d: 'bench', x: 17, y: 15 },
      { id: 'watadono.0', d: 'shinden.watadono', x: 32, y: 11 },
      { id: 'taikobashi.0', d: 'shinden.taikobashi', x: 12, y: 17 },
      { id: 'yarimizu.0', d: 'shinden.yarimizu', x: 17, y: 17 },
      { id: 'tsuijibei.0', d: 'shinden.tsuijibei', x: 1, y: -6 },
      { id: 'tsuijibei.1', d: 'shinden.tsuijibei', x: 25, y: -6 },
      { id: 'tsuridono.0', d: 'place.tsuridono', x: 20, y: -14 },
      { id: 'chumon.0', d: 'place.chumon-gate', x: 10, y: 21 },
      { id: 'shindenpav.0', d: 'place.shinden-pavilion', x: 21, y: 21 },
      { id: 'sakura.0', d: 'tree-sakura', x: 34, y: 10 },
      { id: 'maple.0', d: 'tree-maple', x: -5, y: 14 },
      { id: 'bamboo.0', d: 'bamboo-grove', x: -6, y: 1 },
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
