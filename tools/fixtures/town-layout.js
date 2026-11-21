// The town (docs/plans/2026-11-20-island-builder-gd3-plan.md, Task 5): four buildings in the four corners of the blank
// medium island (LayoutDefault.blank('m')), each kind of shell the builder makes, then items up to the limits as in
// heavy() (tools/fixtures/heavy-layout.js) where there is room: the stress case of the shell's gates (the bake, the
// walls' nodes, the zones, the walking grid). The buildings, their boxes [x0, y0, x1, y1) (BOX):
//   A (north, raised)  [14, -9, 30, -1) wood-light, white walls round. Two work zones of 8 desks, split by a glass
//      wall along x = 22 open over two edges (y -4, -3: the zones' gap rule shuts it); a glass door on the south wall
//      (25, -1); a flight of stairs south (flipped) at (18, -1) through the south wall's opening; windows (wide,
//      narrow) on the north wall, clocks and the wall decor on the west wall (MOUNTS).
//   B (east, L, flat)  [34, -1, 40, 3) u [34, 3, 37, 9) carpet-blue, brick walls, 8 desks, a wooden door on the
//      south wall (36, 9).
//   C (south-west, U, raised)  [1, 15, 11, 21) less [4, 15, 8, 18) concrete, wooden walls, 8 desks, a flight of
//      stairs east (unflipped) at (4, 16) from the west wing into the U's yard, a wooden door on the yard's wall
//      (6, 18). MOVED one cell west of the plan's [2, 15, 12, 21) less [5, 15, 9, 18): there it touches D along
//      x = 12, and the two are one building (the shell's buildings are the floor's 4-connected regions); the lawn
//      column x = 11 between them carries the path.
//   D (south-east, flat)  [12, 15, 22, 22) tile: the pantry, every piece of the default's pantry (as many of each, and
//      a third cabinet: PANTRY), the toilet (block.restroom) at (22, 15) against its east edge, a low glass wall on its
//      north and south edges, planter walls on its west edge open at y 18, 19 (its way in, KEEP).
// Then, in this order: the land's pieces the default has (the scenery on the land's anchors, the pavilion, the igloo,
// the hidden fishing chair), the toilet, the kennels against its east wall, the smoking corner (37, 11), the bench;
// the stone path of tiles joining the four buildings (PATHS); the 32 desks; D's pantry (heavy-layout.js indoor() over
// D's box, the counter-top pieces on its cabinets); the partitions (indoor() over A, D, C, B in turn); the office rugs
// and more pendants where there is room; what hangs on the walls (MOUNTS); then the lawn as heavy() fills it: lamps
// to their limit, the plant group to its limit (trees and bushes), benches and zone signs to their max, rocks up to the
// total or their max, on free lawn cells (LAWN_WALK, off the paths, a ring of one cell off every floor, the stairs'
// feet, the doors and every block) with even x and y or both 1 mod 4. zones: three projects, on A's west zone, B, C.
// What it holds (tests/town-layout.test.mjs): desk 32, plant 120, lamp 20, kennel 3 at their limits; rocks, benches
// and zone signs at their max. NOT REACHED, the most that fits: the total, 324 of 400 (what counts only against the
// total and stands on the lawn is at its max; the floors hold the desks, the pantry and their aisles), and the
// partitions, 2 of 8 (one in each of A's walkways; no other floor has a free 3 x 2 box that leaves every seat
// reached). LayoutRules.check finds nothing to reject or mend in it, every seat is reached (Task 9 makes it a test),
// as the user's own and as a document of the default's, the Christmas event on or off: built as the default's at
// Christmas, the event's pieces the build would place itself (the church under A, the big tree on the lawn) have no
// room and are left out, each warning event.blocked (GĐ3 Task 12, web/build-event.js).
// Node only (it builds the blank island to read the lawn). door.plain and door.glass are registered by
// web/catalog-build.js, which the layout modules load (the page too, since GĐ3 Task 6); imported here as well, so the
// file says where they come from; the page runs town-eval.js from Task 7. `node tools/fixtures/town-layout.js` writes town-eval.js again
// (tests/town-layout.test.mjs fails when it is stale).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import '../../web/catalog-build.js';
import { LayoutBuild } from '../../web/layout-build.js';
import { LayoutDefault } from '../../web/layout-default.js';
import { Catalog } from '../../web/catalog.js';
import { LayoutRules } from '../../web/layout-rules.js';
import { indoor, spread, evalOf } from './heavy-layout.js';

const key = (x, y) => x + ',' + y;
export const BOX = Object.freeze({
  A: Object.freeze([14, -9, 30, -1]),
  B: Object.freeze([34, -1, 40, 9]),
  C: Object.freeze([1, 15, 11, 21]),
  D: Object.freeze([12, 15, 22, 22]),
});

// floor runs over [x0, x1) x [y0, y1)
const rows = (x0, y0, x1, y1, st, lv) =>
  Array.from({ length: y1 - y0 }, (_, i) => ({ y: y0 + i, x: x0, n: x1 - x0, st, lv }));
const wall = (e, n, k, st, more = {}) => ({ e, n, k, ...(st ? { st } : {}), ...more });

const FLOORS = [
  ...rows(14, -9, 30, -1, 'wood-light', 1),
  ...rows(34, -1, 40, 3, 'carpet-blue', 0),
  ...rows(34, 3, 37, 9, 'carpet-blue', 0),
  ...rows(1, 15, 4, 18, 'concrete', 1),
  ...rows(8, 15, 11, 18, 'concrete', 1),
  ...rows(1, 18, 11, 21, 'concrete', 1),
  ...rows(12, 15, 22, 22, 'tile', 0),
].sort((a, b) => a.y - b.y || a.x - b.x);

const door = { open: 'door' };
const WALLS = [
  // A: white walls round, the stairs' opening (18, 19) and the glass door (25) on the south wall, the glass wall
  // between the two zones open at y -4, -3
  wall('14,-9,n', 16, 'wall', 'white'),
  wall('14,-9,w', 8, 'wall', 'white'),
  wall('30,-9,w', 8, 'wall', 'white'),
  wall('14,-1,n', 4, 'wall', 'white'),
  wall('20,-1,n', 5, 'wall', 'white'),
  wall('25,-1,n', 1, 'wall', 'white', door),
  wall('26,-1,n', 4, 'wall', 'white'),
  wall('22,-9,w', 5, 'low', 'glass'),
  wall('22,-2,w', 1, 'low', 'glass'),
  // B: brick round the L, the wooden door at (36, 9)
  wall('34,-1,n', 6, 'wall', 'brick'),
  wall('34,-1,w', 10, 'wall', 'brick'),
  wall('40,-1,w', 4, 'wall', 'brick'),
  wall('37,3,n', 3, 'wall', 'brick'),
  wall('37,3,w', 6, 'wall', 'brick'),
  wall('34,9,n', 2, 'wall', 'brick'),
  wall('36,9,n', 1, 'wall', 'brick', door),
  // C: wood round the U, the stairs' opening (y 16, 17) on the west wing's east wall, the door (6) on the yard's
  wall('1,15,n', 3, 'wall', 'wood'),
  wall('8,15,n', 3, 'wall', 'wood'),
  wall('1,15,w', 6, 'wall', 'wood'),
  wall('11,15,w', 6, 'wall', 'wood'),
  wall('4,15,w', 1, 'wall', 'wood'),
  wall('8,15,w', 3, 'wall', 'wood'),
  wall('4,18,n', 2, 'wall', 'wood'),
  wall('6,18,n', 1, 'wall', 'wood', door),
  wall('7,18,n', 1, 'wall', 'wood'),
  wall('1,21,n', 10, 'wall', 'wood'),
  // D: glass on the north and south edges, planters on the west edge open at y 18, 19, the toilet on the east
  wall('12,15,n', 10, 'low', 'glass'),
  wall('12,22,n', 10, 'low', 'glass'),
  wall('12,15,w', 3, 'planter'),
  wall('12,20,w', 2, 'planter'),
];

// The shell's own items: the doors in the walls' openings, the stairs, what hangs on A's walls.
const SHELL_ITEMS = [
  { id: 'door.A', d: 'door.glass', at: '25,-1,n' },
  { id: 'door.B', d: 'door.plain', at: '36,9,n' },
  { id: 'door.C', d: 'door.plain', at: '6,18,n' },
  { id: 'stairs.A', d: 'stairs', x: 18, y: -1, f: 1 },
  { id: 'stairs.C', d: 'stairs', x: 4, y: 16 },
  { id: 'window.A0', d: 'wall.window-wide', at: '15,-9,n' },
  { id: 'window.A1', d: 'wall.window-wide', at: '24,-9,n' },
  { id: 'window.A2', d: 'wall.window', at: '19,-9,n' },
  { id: 'clock.A', d: 'clock', at: '14,-6,w' },
];

// The 32 desks: A three rows in each zone (y -9, -6, -3; seats in front, an aisle below each row) of three desks
// either side of a walkway two cells wide (x 18, 19 from the stairs; x 24, 25 from the door), less the row -3 desk by
// the glass wall's gap; B three along its north wall, two below, three down the stem turned (desk west, chair east,
// the aisle by the east wall); C two in each wing and four along the south wall.
const DESKS = [
  ...[-9, -6, -3].flatMap(y => [14, 16, 20, 22, 26, 28].filter(x => y < -3 || (x !== 20 && x !== 22)).map(x => [x, y])),
  [34, -1],
  [36, -1],
  [38, -1],
  [34, 1],
  [38, 1],
  [34, 3, 1],
  [34, 5, 1],
  [34, 7, 1],
  [1, 15],
  [1, 17],
  [8, 15],
  [8, 17],
  [1, 19],
  [3, 19],
  [5, 19],
  [7, 19],
];

// The land's pieces of the default, where it has them (the scenery on the land's anchors), then the blocks of the
// town: the toilet against D's east edge, the kennels against its east wall, the smoking corner east of B's stem, the
// bench by the lake.
const LAND = ['lake', 'mountain', 'falls', 'pavilion', 'igloo', 'fish'];
const BLOCKS = [
  { id: 'wc', d: 'block.restroom', x: 22, y: 15 },
  { id: 'kennel.0', d: 'block.kennel', x: 28, y: 15 },
  { id: 'kennel.1', d: 'block.kennel', x: 28, y: 16 },
  { id: 'kennel.2', d: 'block.kennel', x: 28, y: 17 },
  { id: 'smoke', d: 'block.smoking', x: 37, y: 11 },
  { id: 'bench', d: 'bench', x: 30, y: 16 },
];

// The stone path of tiles (one entry a row's run): along y 12 from C's yard to B's door; up from it to A's stairs'
// foot (x 19); down to B's door (x 36); into C's yard to its stairs (x 6); down the lawn between C and D past D's way
// in (x 11).
const PATH_RUNS = [
  [6, 12, 31],
  ...Array.from({ length: 12 }, (_, i) => [19, i, 1]),
  ...Array.from({ length: 3 }, (_, i) => [36, 9 + i, 1]),
  ...Array.from({ length: 5 }, (_, i) => [6, 13 + i, 1]),
  ...Array.from({ length: 9 }, (_, i) => [11, 13 + i, 1]),
];
const PATHS = PATH_RUNS.map(([x, y, n]) => ({ id: `path.${x}.${y}`, k: 'tiles', y, x, n, st: 'stone' }));

// The projects of three work zones: A's west one, B's, C's (a cell of each).
const ZONES = [
  { cell: [15, -4], project: 'p1' },
  { cell: [36, 1], project: 'p2' },
  { cell: [5, 18], project: 'p3' },
];

const TOTAL = Catalog.LIMITS.total;
const countOf = (doc, d) => doc.items.filter(it => it.d === d).length;
const counts = doc => LayoutRules.counts(doc);
// the default's pantry: each definition and how many it has, and a third cabinet: the default's microwave rests on its
// second cabinet and the drink fridge by its nudge; on a slot of its own (heavy-layout.js indoor()) the four
// counter-top pieces, the sink taking two, need five slots
const PANTRY = (() => {
  const n = new Map();
  for (const it of LayoutDefault.make().items) if (it.d.startsWith('pantry.')) n.set(it.d, (n.get(it.d) || 0) + 1);
  n.set('pantry.cabinet', n.get('pantry.cabinet') + 1);
  return n;
})();
// on the floor (heavy-layout.js INDOOR's order, the larger first), then the counter-tops; what hangs on the wall
// (wallcab, neon) is placed by MOUNTS
const PANTRY_FLOOR = [
  'pantry.island',
  'pantry.sofa',
  'pantry.cabinet',
  'pantry.booth',
  'pantry.cafetable',
  'pantry.coffeetable',
  'pantry.foosball',
  'pantry.planter',
  'pantry.fridge',
  'pantry.drinkfridge',
  'pantry.armchair',
  'pantry.floorlamp',
  'pantry.arcade',
  'pantry.stool',
  'pantry.potplant',
  'pantry.rug',
  'pantry.pendant',
];
const PANTRY_TOPS = ['pantry.sink', 'pantry.espresso', 'pantry.grinder', 'pantry.microwave'];

// D's ways in kept free: its west opening and the cell before the toilet's way in
const KEEP = [
  [12, 18],
  [12, 19],
  [21, 20],
];
const own = doc => LayoutBuild.build(doc, { own: true });

function make() {
  const def = LayoutDefault.make();
  const doc = {
    ...LayoutDefault.blank('m'),
    floors: FLOORS.map(f => ({ ...f })),
    paths: PATHS.map(p => ({ ...p })),
    walls: WALLS.map(w => ({ ...w })),
    items: [
      ...SHELL_ITEMS.map(it => ({ ...it })),
      ...LAND.map(id => ({ ...def.items.find(it => it.id === id) })),
      ...BLOCKS.map(it => ({ ...it })),
      ...DESKS.map(([x, y, f], i) => ({ id: 'desk.' + i, d: 'desk', x, y, ...(f ? { f } : {}) })),
    ],
    critters: { dogs: 3, bears: 2, birds: true },
    zones: ZONES.map(z => ({ cell: [...z.cell], project: z.project })),
  };
  // D's pantry, the default's count of each
  const want = d => (PANTRY.get(d) || 0) - countOf(doc, d);
  indoor(doc, own(doc), [...PANTRY_FLOOR], { box: BOX.D, count: want, tops: PANTRY_TOPS, keep: KEEP });
  // the partitions, up to their max (eight), wherever a building has room (two do: the header)
  for (const b of ['A', 'D', 'C', 'B'])
    indoor(doc, own(doc), ['partition'], { box: BOX[b], count: d => Catalog.maxOf(d) - countOf(doc, d), tops: [] });
  // what lies on the floor or hangs from the ceiling where there is still room: the office rugs, D's pendants
  const toMax = d => Catalog.maxOf(d) - countOf(doc, d);
  for (const b of ['A', 'B', 'C', 'D']) indoor(doc, own(doc), ['rug'], { box: BOX[b], count: toMax, tops: [] });
  indoor(doc, own(doc), ['pantry.pendant'], { box: BOX.D, count: toMax, tops: [], keep: KEEP });
  mounts(doc);
  lawn(doc);
  return doc;
}

// What hangs on the walls, up to each definition's max: the windows (wide, narrow), the wall decor, the usage board
// and the clocks, along the buildings' north walls, then their west walls (the side picks the art's way round), each
// on edges of a wall run (kind 'wall', no opening, the floor on its inner side) no other piece hangs on, from the
// run's start; the pantry's wall cabinets and neon signs on D's new cabinets (x, y, as the default writes them).
const MOUNT_ON = ['wall.window-wide', 'wall.window', 'wall.decor', 'usage-board', 'clock'];
function mounts(doc) {
  const used = new Set();
  const span = (d, at) => {
    const [x, y, side] = at.split(','),
      def = Catalog.get(d),
      n = Math.max(def.size[0], def.size[1]);
    return Array.from({ length: n }, (_, i) => (side === 'n' ? key(+x + i, +y) + 'n' : key(+x, +y + i) + 'w'));
  };
  for (const it of doc.items) if (it.at) span(it.d, it.at).forEach(k => used.add(k));
  // the edges of the outer walls, by side: a building's north wall has floor below it, its west wall floor east of it
  const floor = new Set();
  for (const f of doc.floors) for (let i = 0; i < f.n; i++) floor.add(key(f.x + i, f.y));
  const runs = { n: [], w: [] };
  for (const w of doc.walls) {
    if (w.k !== 'wall' || w.open) continue;
    const [x, y, side] = w.e.split(',');
    const edges = Array.from({ length: w.n }, (_, i) => (side === 'n' ? [+x + i, +y] : [+x, +y + i]));
    const inside = ([ex, ey]) => floor.has(key(ex, ey)) && !floor.has(side === 'n' ? key(ex, ey - 1) : key(ex - 1, ey));
    if (edges.every(inside)) runs[side].push(edges);
  }
  for (const d of MOUNT_ON) {
    let n = Catalog.maxOf(d) - countOf(doc, d);
    for (const side of ['n', 'w'])
      for (const edges of runs[side])
        for (const [x, y] of edges) {
          if (n <= 0) break;
          const at = `${x},${y},${side}`,
            cells = span(d, at);
          const ok = cells.every((k, i) => {
            const [ex, ey] = side === 'n' ? [x + i, y] : [x, y + i];
            return !used.has(k) && edges.some(([a, b]) => a === ex && b === ey);
          });
          if (!ok) continue;
          cells.forEach(k => used.add(k));
          doc.items.push({ id: `${d}.${x}.${y}.${side}`, d, at });
          n--;
        }
  }
  // the pantry's own wall pieces over D's new cabinets (the default's count of each)
  const cabinets = doc.items.filter(it => it.d === 'pantry.cabinet');
  for (const d of ['pantry.wallcab', 'pantry.neon'])
    for (let n = (PANTRY.get(d) || 0) - countOf(doc, d), i = 0; n > 0 && i < cabinets.length; n--, i++) {
      const c = cabinets[d === 'pantry.wallcab' ? i : cabinets.length - 1 - i];
      doc.items.push({ id: `${d}.${c.x}.${c.y}`, d, x: c.x, y: c.y });
    }
}

// The lawn as heavy() fills it: lamps to their limit, the plant group to its limit (trees and bushes), benches and zone
// signs to their max, then rocks up to the total (or their own max). On the free lawn cells (LAWN_WALK, not paved,
// under no footprint, off the paths), a ring of one cell off every floor, flight of stairs, door's outer cell and
// block; with even x and y, or both 1 mod 4 (never two side by side), in row order; the kinds spread evenly.
function lawn(doc) {
  const b = own(doc),
    L = b.legacy,
    off = new Set();
  const ring = (x, y) => {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) off.add(key(x + dx, y + dy));
  };
  for (const f of doc.floors) for (let i = 0; i < f.n; i++) ring(f.x + i, f.y);
  for (const p of doc.paths) for (let i = 0; i < p.n; i++) off.add(key(p.x + i, p.y));
  for (const s of b.shell.stairs)
    for (let i = 0; i < s.len; i++) s.side === 'east' ? ring(s.x + 1, s.y + i) : ring(s.x + i, s.y + 1);
  for (const d of b.shell.doors) ring(d.outer[0], d.outer[1]);
  for (const { it, def } of b.items) {
    if (!Number.isInteger(it.x) || it.at) continue;
    const [w, h] = it.f ? [def.size[1], def.size[0]] : def.size;
    const mark = def.layer === 'block' ? ring : (x, y) => off.add(key(x, y));
    for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) mark(it.x + dx, it.y + dy);
  }
  const mod = (v, m) => ((v % m) + m) % m;
  const slots = [...L.LAWN_WALK]
    .filter(k => !L.PAVED.has(k) && !off.has(k))
    .map(k => k.split(',').map(Number))
    .filter(([x, y]) => (mod(x, 2) === 0 && mod(y, 2) === 0) || (mod(x, 4) === 1 && mod(y, 4) === 1))
    .sort((p, q) => p[1] - q[1] || p[0] - q[0]);
  const c = counts(doc),
    plants = Catalog.LIMITS.plant - (c.plant || 0),
    add = [
      ['lamp', Catalog.LIMITS.lamp - (c.lamp || 0)],
      ['tree', Math.ceil(plants / 2)],
      ['bush', Math.floor(plants / 2)],
      ['bench', Catalog.maxOf('bench') - countOf(doc, 'bench')],
      ['sign.zone', Catalog.maxOf('sign.zone') - countOf(doc, 'sign.zone')],
    ];
  const before = c.total + add.reduce((n, [, q]) => n + q, 0);
  add.push(['rock', Math.min(Catalog.maxOf('rock') - countOf(doc, 'rock'), TOTAL - before)]);
  const total = add.reduce((n, [, q]) => n + q, 0);
  if (slots.length < total) throw new Error(`only ${slots.length} free lawn cells for ${total} items`);
  const kinds = spread(add, total);
  const at = Array.from({ length: total }, (_, i) => slots[Math.floor((i * slots.length) / total)]);
  kinds.forEach((d, i) => doc.items.push({ id: `${d}.${at[i][0]}.${at[i][1]}`, d, x: at[i][0], y: at[i][1] }));
}

// made once per process, handed out as a fresh copy each call
let MADE = null;
export function town() {
  if (!MADE) MADE = JSON.stringify(make());
  return JSON.parse(MADE);
}

// The eval for tools/perf-frame.mjs (--eval @tools/fixtures/town-eval.js, the page loaded with ?debug), as
// heavy-eval.js: a plain script, the document inline, 32 simulated agents.
export function evalSource() {
  return evalOf(town(), 'town');
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  writeFileSync(new URL('./town-eval.js', import.meta.url), evalSource());
