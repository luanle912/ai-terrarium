// Preset 'shinden' — Authentic Heian Shinden-zukuri (寝殿造) Estate for 4–5 Agents (xs, s, m, l).
// Cohesive North-to-South, East-West symmetrical system: Tsuijibei tile-roofed perimeter -> raised Hinoki wood
// Shinden Main Hall (with desk.shinden workstations) + Nishi-no-tai & Higashi-no-tai wings + Kōran veranda ->
// unified Shirasu white-gravel Nan-tei courtyard (Sakon-no-Sakura East & Ukon-no-Tachibana West) ->
// Chūmon-rō corridors, Chūmon gate, continuous Yarimizu stream, Taikobashi bridge, Chisen pond & Tsuridono.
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

// Raised lv:1 Hinoki wood floor in symmetrical Shinden-zukuri U-courtyard plan (Shinden + West & East Tai-no-ya).
function uFloor(doc, x0, y0, w, mainH, wingW, wingH) {
  for (let y = y0; y < y0 + mainH; y++) {
    doc.floors.push({ y, x: x0, n: w, st: 'wood-light', lv: 1 });
  }
  for (let y = y0 + mainH; y < y0 + mainH + wingH; y++) {
    doc.floors.push({ y, x: x0, n: wingW, st: 'wood-light', lv: 1 });
    doc.floors.push({ y, x: x0 + w - wingW, n: wingW, st: 'wood-dark', lv: 1 });
  }
}

// Unified Shirasu white-gravel Nan-tei courtyard tiled seamlessly with native gravel path runs.
function gravelRect(doc, prefix, x0, y0, w, h) {
  for (let dy = 0; dy < h; dy++) {
    doc.paths.push({ id: `${prefix}.${dy}`, k: 'tiles', y: y0 + dy, x: x0, n: w, st: 'gravel' });
  }
}

// Authentic Heian Fuzukue workstations (desk.shinden, limit: 'desk') for 4-5 Agents.
function addShindenDesks(items, coords) {
  coords.forEach(([x, y], i) => items.push({ id: 'desk.' + i, d: 'desk.shinden', x, y }));
}

// Continuous North Tsuijibei earthen perimeter wall with optional L-corners.
function addNorthTsuijibei(items, xStart, count, y, withCorners = true) {
  if (withCorners) items.push({ id: 'tw.cnw', d: 'shinden.tsuijibei-corner', x: xStart - 2, y, r: 0 });
  for (let i = 0; i < count; i++) {
    items.push({ id: 'tw.n.' + i, d: 'shinden.tsuijibei', x: xStart + i * 3, y });
  }
  if (withCorners) items.push({ id: 'tw.cne', d: 'shinden.tsuijibei-corner', x: xStart + count * 3, y, r: 3 });
}

// ---- XS: Compact Shinden Hermitage (4 Agents) ----
function makeXs() {
  const doc = docOf('xs');
  uFloor(doc, 11, 3, 11, 4, 3, 3);
  doc.walls = [
    { e: '11,3,n', n: 11, k: 'wall', st: 'wood', c: 1 },
    { e: '11,3,w', n: 5, k: 'wall', st: 'wood', c: 1 },
    { e: '11,8,w', n: 1, k: 'wall', st: 'wood', c: 1, open: 'door' },
    { e: '11,9,w', n: 1, k: 'wall', st: 'wood', c: 1 },
  ].sort(LayoutRuns.wallOrder);
  gravelRect(doc, 'shirasu', 14, 7, 5, 5);
  doc.paths.push({ id: 'p0', k: 'trail', pts: [[10, 8], [9, 8], [9, 12], [15, 12]] });
  doc.cover = [[9, 1], [10, 1], [23, 1], [13, 13]].map(([x, y]) => ({ x, y, k: 'flower' }));
  addShindenDesks(doc.items, [[12, 4], [15, 4], [18, 4], [20, 4]]);
  doc.items.push(
    { id: 'shito.0', d: 'shinden.shitomido', at: '12,3,n' },
    { id: 'sudare.0', d: 'shinden.sudare', at: '15,3,n' },
    { id: 'shoji.0', d: 'shinden.shoji-door', at: '19,3,n' },
    { id: 'kake.0', d: 'shinden.kakejiku', at: '11,4,w' },
    { id: 'lwall.0', d: 'shinden.lantern-wall', at: '11,6,w' },
    { id: 'door.0', d: 'door.plain', at: '11,8,w' },
    { id: 'ikebana.0', d: 'shinden.ikebana-stand', x: 11, y: 3 },
    { id: 'tatami.0', d: 'shinden.tatami-mat', x: 14, y: 3 },
    // West Wing (Nishi-no-tai)
    { id: 'tansu.0', d: 'shinden.tansu-shelf', x: 11, y: 9 },
    { id: 'andon.0', d: 'shinden.andon-lamp', x: 13, y: 9 },
    // East Wing (Higashi-no-tai)
    { id: 'tatami.1', d: 'shinden.tatami-mat', x: 19, y: 7 },
    { id: 'teabar.0', d: 'shinden.tea-bar', x: 19, y: 7 },
    { id: 'koto.0', d: 'shinden.koto-stand', x: 19, y: 9 },
    // Unified Shirasu Nan-tei Courtyard + Sakon-no-Sakura & Ukon-no-Tachibana + Water Garden
    { id: 'stairs.south', d: 'stairs', x: 16, y: 7, f: 1 },
    { id: 'rock.0', d: 'shinden.shirasu-rock', x: 14, y: 9 },
    { id: 'lantern.0', d: 'stone-lantern', x: 18, y: 8 },
    { id: 'tachibana.0', d: 'shinden.tachibana', x: 10, y: 11 },
    { id: 'sakura.0', d: 'tree-sakura', x: 24, y: 2 },
    { id: 'taikobashi.0', d: 'shinden.taikobashi', x: 15, y: 12 },
    { id: 'mountain.0', d: 'scenery.mountain.s', x: 14, y: -5 },
    { id: 'lake.0', d: 'scenery.lake.s', x: 19, y: 11 },
    { id: 'falls.0', d: 'scenery.falls', x: 23, y: 17 },
    { id: 'pavilion.0', d: 'pavilion', x: 22, y: 14 },
    { id: 'kennel.0', d: 'block.kennel', x: 23, y: 3 },
    { id: 'bamboo.0', d: 'bamboo-grove', x: 9, y: 0 },
  );
  return doc;
}

// ---- S: Symmetrical Shinden Residence (5 Agents) ----
function makeS() {
  const doc = docOf('s');
  uFloor(doc, 9, 0, 16, 6, 5, 6);
  doc.walls = [
    { e: '9,0,n', n: 16, k: 'wall', st: 'wood', c: 1 },
    { e: '9,0,w', n: 6, k: 'wall', st: 'wood', c: 1 },
    { e: '9,6,w', n: 1, k: 'wall', st: 'wood', c: 1, open: 'door' },
    { e: '9,7,w', n: 5, k: 'wall', st: 'wood', c: 1 },
  ].sort(LayoutRuns.wallOrder);
  gravelRect(doc, 'shirasu', 14, 6, 6, 8);
  doc.paths.push({ id: 'p0', k: 'trail', pts: [[8, 6], [7, 6], [7, 13], [14, 13]] });
  doc.cover = [[6, -1], [7, -2], [25, -3], [13, 14]].map(([x, y]) => ({ x, y, k: 'flower' }));
  addShindenDesks(doc.items, [[10, 1], [13, 1], [16, 1], [19, 1], [22, 1]]);
  doc.items.push(
    { id: 'shito.0', d: 'shinden.shitomido', at: '10,0,n' },
    { id: 'sudare.0', d: 'shinden.sudare', at: '14,0,n' },
    { id: 'ranma.0', d: 'shinden.ranma', at: '17,0,n' },
    { id: 'shoji.0', d: 'shinden.shoji-door', at: '21,0,n' },
    { id: 'kake.0', d: 'shinden.kakejiku', at: '9,2,w' },
    { id: 'lwall.0', d: 'shinden.lantern-wall', at: '9,4,w' },
    { id: 'door.0', d: 'door.plain', at: '9,6,w' },
    { id: 'ikebana.0', d: 'shinden.ikebana-stand', x: 9, y: 0 },
    { id: 'tatami.0', d: 'shinden.tatami-mat', x: 15, y: 3 },
    { id: 'tatami.1', d: 'shinden.tatami-mat', x: 18, y: 3 },
    { id: 'byobu.0', d: 'shinden.byobu-screen', x: 16, y: 3 },
    { id: 'koran.0', d: 'shinden.koran-veranda', x: 13, y: 5 },
    { id: 'koran.1', d: 'shinden.koran-veranda', x: 18, y: 5 },
    // West Wing (Nishi-no-tai): Chabudai Study & Kichō
    { id: 'chabudai.0', d: 'shinden.chabudai-meet', x: 10, y: 7 },
    { id: 'tansu.0', d: 'shinden.tansu-shelf', x: 10, y: 10 },
    { id: 'kicho.0', d: 'shinden.kicho-curtain', x: 12, y: 10 },
    { id: 'andon.0', d: 'shinden.andon-lamp', x: 9, y: 11 },
    // East Wing (Higashi-no-tai): Chashitsu Tea, Irori, Koto & Chōdai
    { id: 'tatami.2', d: 'shinden.tatami-mat', x: 21, y: 6 },
    { id: 'tatami.3', d: 'shinden.tatami-mat', x: 21, y: 9 },
    { id: 'teabar.0', d: 'shinden.tea-bar', x: 22, y: 6 },
    { id: 'irori.0', d: 'shinden.irori-hearth', x: 20, y: 7 },
    { id: 'chodai.0', d: 'shinden.chodai-bed', x: 23, y: 9 },
    { id: 'koto.0', d: 'shinden.koto-stand', x: 20, y: 11 },
    { id: 'andon.1', d: 'shinden.andon-lamp', x: 24, y: 6 },
    // Unified Shirasu Nan-tei Courtyard + Symmetrical Sakon-no-Sakura & Ukon-no-Tachibana
    { id: 'stairs.south', d: 'stairs', x: 16, y: 6, f: 1 },
    { id: 'stairs.east', d: 'stairs', x: 25, y: 7 },
    { id: 'tachibana.in', d: 'shinden.tachibana', x: 14, y: 7 },
    { id: 'sakura.in', d: 'tree-sakura', x: 19, y: 7 },
    { id: 'kare.0', d: 'shinden.karesansui', x: 15, y: 9 },
    { id: 'lantern.0', d: 'stone-lantern', x: 14, y: 12 },
    { id: 'lantern.1', d: 'stone-lantern', x: 19, y: 12 },
    // Connected Chūmon-rō Corridor + Water System (Taikobashi -> Yarimizu -> Chisen Pond)
    { id: 'chumonro.e', d: 'shinden.chumon-ro', x: 25, y: 9 },
    { id: 'taikobashi.0', d: 'shinden.taikobashi', x: 14, y: 14, r: 1 },
    { id: 'yarimizu.0', d: 'shinden.yarimizu', x: 16, y: 14 },
    { id: 'mountain.0', d: 'scenery.mountain.s', x: 13, y: -9 },
    { id: 'lake.0', d: 'scenery.lake.s', x: 19, y: 15 },
    { id: 'pavilion.0', d: 'pavilion', x: 22, y: 18 },
    { id: 'kennel.0', d: 'block.kennel', x: 27, y: 3 },
    { id: 'sakura.0', d: 'tree-sakura', x: 27, y: 0 },
    { id: 'maple.0', d: 'tree-maple', x: 6, y: 13 },
    { id: 'bamboo.0', d: 'bamboo-grove', x: 6, y: 1 },
  );
  addNorthTsuijibei(doc.items, 9, 5, -2, true);
  return doc;
}

// ---- M & L Shared Builder: Grand Symmetrical Shinden-zukuri Palace Compound (5 Agents) ----
function makeGrand(size, cfg) {
  const doc = docOf(size, cfg.critters);
  const { x0, y0, w, mainH, wingW, wingH, doorY } = cfg;
  const ex = x0 + w - wingW;
  const midX = x0 + Math.floor(w / 2);
  uFloor(doc, x0, y0, w, mainH, wingW, wingH);
  doc.walls = [
    { e: `${x0},${y0},n`, n: w, k: 'wall', st: 'wood', c: 1 },
    { e: `${x0},${y0},w`, n: doorY - y0, k: 'wall', st: 'wood', c: 1 },
    { e: `${x0},${doorY},w`, n: 1, k: 'wall', st: 'wood', c: 1, open: 'door' },
    { e: `${x0},${doorY + 1},w`, n: mainH + wingH - (doorY - y0) - 1, k: 'wall', st: 'wood', c: 1 },
  ].sort(LayoutRuns.wallOrder);
  gravelRect(doc, 'shirasu', x0 + wingW, y0 + mainH, w - wingW * 2, cfg.courtH);
  doc.paths.push(...cfg.paths);
  doc.cover = cfg.cover.map(([x, y]) => ({ x, y, k: 'flower' }));
  addShindenDesks(doc.items, cfg.desks);
  doc.items.push(
    // Authentic Heian North & West Timber Wall Openings & Hangings
    { id: 'shito.0', d: 'shinden.shitomido', at: `${x0 + 2},${y0},n` },
    { id: 'sudare.0', d: 'shinden.sudare', at: `${x0 + 6},${y0},n` },
    { id: 'ranma.0', d: 'shinden.ranma', at: `${midX - 1},${y0},n` },
    { id: 'sudare.1', d: 'shinden.sudare', at: `${midX + 3},${y0},n` },
    { id: 'shoji.0', d: 'shinden.shoji-door', at: `${ex + 1},${y0},n` },
    { id: 'shito.1', d: 'shinden.shitomido', at: `${ex + 4},${y0},n` },
    { id: 'kake.0', d: 'shinden.kakejiku', at: `${x0},${y0 + 2},w` },
    { id: 'lwall.0', d: 'shinden.lantern-wall', at: `${x0},${y0 + 4},w` },
    { id: 'door.0', d: 'door.plain', at: `${x0},${doorY},w` },
    { id: 'lwall.1', d: 'shinden.lantern-wall', at: `${x0},${doorY + 3},w` },
    // North Main Shinden Hall: Moya, brocade Tatami, gold Byōbu, Fuzukue & Kōran veranda
    { id: 'ikebana.0', d: 'shinden.ikebana-stand', x: x0, y: y0 },
    { id: 'ikebana.1', d: 'shinden.ikebana-stand', x: x0 + w - 1, y: y0 },
    { id: 'tatami.0', d: 'shinden.tatami-mat', x: midX - 2, y: y0 + 3 },
    { id: 'tatami.1', d: 'shinden.tatami-mat', x: midX + 1, y: y0 + 3 },
    { id: 'byobu.0', d: 'shinden.byobu-screen', x: midX - 1, y: y0 + 3 },
    { id: 'koran.0', d: 'shinden.koran-veranda', x: midX - 6, y: y0 + mainH - 1 },
    { id: 'koran.1', d: 'shinden.koran-veranda', x: midX - 3, y: y0 + mainH - 1 },
    { id: 'koran.2', d: 'shinden.koran-veranda', x: midX + 2, y: y0 + mainH - 1 },
    { id: 'koran.3', d: 'shinden.koran-veranda', x: midX + 5, y: y0 + mainH - 1 },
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
    // Grand Ceremonial Stairs into Unified Shirasu Nan-tei Courtyard
    { id: 'stairs.south', d: 'stairs', x: midX, y: y0 + mainH, f: 1 },
    { id: 'stairs.east', d: 'stairs', x: x0 + w, y: y0 + mainH + 2 },
    // Symmetrical Imperial Trees: Ukon-no-Tachibana (West) & Sakon-no-Sakura (East) + Lanterns
    { id: 'tachibana.in', d: 'shinden.tachibana', x: x0 + wingW + 1, y: y0 + mainH + 2 },
    { id: 'sakura.in', d: 'tree-sakura', x: ex - 2, y: y0 + mainH + 2 },
    { id: 'lantern.0', d: 'stone-lantern', x: midX - 2, y: y0 + mainH + 1 },
    { id: 'lantern.1', d: 'stone-lantern', x: midX + 2, y: y0 + mainH + 1 },
    ...cfg.outdoors,
  );
  addNorthTsuijibei(doc.items, cfg.wallX, cfg.wallN, cfg.wallY, true);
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
    courtH: 11,
    doorY: 7,
    wallX: 2,
    wallN: 8,
    wallY: -4,
    desks: [[4, 1], [8, 1], [13, 1], [18, 1], [22, 1]],
    paths: [{ id: 'p0', k: 'trail', pts: [[1, 7], [0, 7], [0, 16], [8, 16]] }],
    cover: [[-2, -2], [-1, -3], [29, -4], [11, 16], [17, 16]],
    outdoors: [
      // Borderless Shirasu Zen rock clusters in Nan-tei
      { id: 'rock.0', d: 'shinden.shirasu-rock', x: 10, y: 11 },
      { id: 'rock.1', d: 'shinden.shirasu-rock', x: 17, y: 11 },
      // Symmetrical Chūmon-rō Corridors extending South from both wings
      { id: 'chumonro.w', d: 'shinden.chumon-ro', x: 5, y: 14 },
      { id: 'chumonro.e', d: 'shinden.chumon-ro', x: 22, y: 14 },
      // East Watadono connecting East Wing stairs to the East Bamboo & Sakura garden
      { id: 'watadono.e', d: 'shinden.watadono', x: 28, y: 8 },
      // Connected South Water System: Taikobashi -> Yarimizu -> Tsuridono cantilevered at Chisen Pond!
      { id: 'taikobashi.0', d: 'shinden.taikobashi', x: 13, y: 17, r: 1 },
      { id: 'yarimizu.0', d: 'shinden.yarimizu', x: 15, y: 17 },
      { id: 'yarimizu.1', d: 'shinden.yarimizu', x: 18, y: 17 },
      { id: 'tsuridono.0', d: 'place.tsuridono', x: 21, y: 17 },
      { id: 'lake.0', d: 'scenery.lake.l', x: 28, y: 17 },
      { id: 'fish', d: 'fishing-chair', x: 28, y: 20 },
      { id: 'falls.0', d: 'scenery.falls', x: 41, y: 29 },
      { id: 'pavilion.0', d: 'pavilion', x: 35, y: 23 },
      { id: 'bench.0', d: 'bench', x: 14, y: 15 },
      { id: 'mountain.0', d: 'scenery.mountain.l', x: -5, y: -16 },
      { id: 'igloo', d: 'igloo', x: 15, y: -11, wn: 1 },
      { id: 'kennel.0', d: 'block.kennel', x: 32, y: 0 },
      { id: 'kennel.1', d: 'block.kennel', x: 32, y: 1 },
      { id: 'sakura.0', d: 'tree-sakura', x: 32, y: 12 },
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
    courtH: 14,
    doorY: 7,
    wallX: 0,
    wallN: 10,
    wallY: -6,
    desks: [[2, -1], [7, -1], [13, -1], [19, -1], [24, -1]],
    paths: [{ id: 'p0', k: 'trail', pts: [[-1, 7], [-3, 7], [-3, 17], [7, 17]] }],
    cover: [[-5, -4], [-4, -5], [33, -6], [12, 18], [18, 18]],
    outdoors: [
      // Symmetrical borderless Karesansui zen rock compositions in grand Nan-tei
      { id: 'kare.0', d: 'shinden.karesansui', x: 9, y: 10 },
      { id: 'kare.1', d: 'shinden.karesansui', x: 18, y: 10 },
      // Symmetrical Chūmon-rō Corridors extending South from West & East Wings
      { id: 'chumonro.w', d: 'shinden.chumon-ro', x: 4, y: 14 },
      { id: 'chumonro.e', d: 'shinden.chumon-ro', x: 25, y: 14 },
      // East Watadono connecting East Wing stairs to the East Garden
      { id: 'watadono.e', d: 'shinden.watadono', x: 31, y: 7 },
      // Chūmon Ceremonial Middle Gate at South-West axis + Tsuridono at South-East Chisen Pond edge!
      { id: 'chumon.0', d: 'place.chumon-gate', x: 4, y: 18 },
      { id: 'taikobashi.0', d: 'shinden.taikobashi', x: 14, y: 19, r: 1 },
      { id: 'yarimizu.0', d: 'shinden.yarimizu', x: 16, y: 19 },
      { id: 'yarimizu.1', d: 'shinden.yarimizu', x: 19, y: 19 },
      { id: 'yarimizu.turn', d: 'shinden.yarimizu-turn', x: 12, y: 19, r: 0 },
      { id: 'tsuridono.0', d: 'place.tsuridono', x: 24, y: 18 },
      { id: 'lake.0', d: 'scenery.lake.l', x: 31, y: 20 },
      { id: 'falls.0', d: 'scenery.falls', x: 44, y: 32 },
      { id: 'pavilion.0', d: 'pavilion', x: 38, y: 26 },
      { id: 'bench.0', d: 'bench', x: 13, y: 16 },
      { id: 'bench.1', d: 'bench', x: 17, y: 16 },
      { id: 'mountain.0', d: 'scenery.mountain.l', x: -6, y: -19 },
      { id: 'igloo', d: 'igloo', x: 17, y: -14, wn: 1 },
      { id: 'kennel.0', d: 'block.kennel', x: 35, y: 0 },
      { id: 'kennel.1', d: 'block.kennel', x: 35, y: 1 },
      { id: 'kennel.2', d: 'block.kennel', x: 35, y: 2 },
      { id: 'sakura.0', d: 'tree-sakura', x: 35, y: 10 },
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
