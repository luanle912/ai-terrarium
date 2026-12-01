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
// The town of each size (GĐ4a Task 4, docs/plans/2026-11-23-island-builder-gd4a-plan.md): town(size = 'm'). town()
// and town('m') are the medium town above, byte for byte (GĐ3's). The others start from LayoutDefault.blank(size) and
// are filled the same way, in the same order, to that size's caps (Catalog.limitsOf, Catalog.maxOf(d, size)):
//   town('l')  the four buildings at the medium town's coordinates (the large land holds them as they are: none
//      moved), and E [-5, -4, 5, 8) west of A, north of C: flat, wood-dark, wooden walls round, 6 desks in three rows
//      of two along its west and east walls, one wooden door on its south wall (-1, 8), a stone path from it to the
//      town's (E_BOX, E below). Holds desk 38, plant 144, lamp 24, kennel 3 at their limits; rocks (72), benches (14),
//      zone signs (8) and partitions (8) at their max. NOT REACHED, the most that fits: the total, 384 of 480 (what
//      counts only against the total and stands on the lawn is at its max, as on the medium island).
//   town('s')  A' (box A [16, -7, 26, 2): raised, 12 desks, a flight of stairs) on the north-east lawn and D' (box D
//      [4, 5, 14, 12): flat, the default's pantry, the toilet against its east edge) on the south-west one; the other
//      4 of the 16 desks on the lawn below D' (heavy()'s outdoor office). Holds desk 16, plant 64, lamp 10, kennel 3 at
//      their limits, benches (6) at their max. NOT REACHED, the most that fits: the total, 159 of 200, the zone signs,
//      6 of 8, and the rocks, 0 of 30: the lawn's free cells (the pattern above, and the cells both 3 mod 4 as well,
//      which this lawn needs for the groups' limits) run out, so lawn() gives up rocks first; no partition (no floor
//      has a free 3 x 2 box that leaves every seat reached). A bench the fillers shut in changes places with a rock or a
//      tree (lawn(), below). GĐ4b Task 3: the mountain's shadow (10..12, -10 on this land) is no lawn for anything
//      (fit.shadow): the town lost those cells (GĐ4a's held 161, zone signs 8).
//   GĐ4a Task 12 (PO, 23/11): the small and large islands a fifth smaller and their caps a fifth lower. Task 4's large
//      town had E at [-8, -4, 2, 8) with 16 desks (452 of 600); its small one 8 lawn desks (202 of 250, rocks 17).
//   Both: LayoutRules.check finds nothing to reject or mend, every seat is reached, built as the user's own and as a
//   document of the default's, the Christmas event on or off (its pieces left out as on the medium island).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import '../../web/catalog-build.js';
import { LayoutBuild } from '../../web/layout-build.js';
import { LayoutDefault } from '../../web/layout-default.js';
import { LayoutShrink } from '../../web/layout-shrink.js';
import { Catalog } from '../../web/catalog.js';
import { LayoutRules } from '../../web/layout-rules.js';
import { LayoutReach } from '../../web/layout-reach.js';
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

// The large island (GĐ4a Task 4, Task 12): the four buildings where the medium town has them (the large land holds
// them all as they are, so none is moved), and a fifth, E, west of A and north of C: flat, wood-dark, wooden walls
// round, 6 desks along its west and east walls (x -5, 3; y -4, -1, 2), a walkway between them down to its one door on
// the south wall (-1, 8); a stone path from the door down to y 12 and east to the town's path.
const E_BOX = Object.freeze([-5, -4, 5, 8]);
const E = {
  floors: rows(-5, -4, 5, 8, 'wood-dark', 0),
  walls: [
    wall('-5,-4,n', 10, 'wall', 'wood'),
    wall('-5,-4,w', 12, 'wall', 'wood'),
    wall('5,-4,w', 12, 'wall', 'wood'),
    wall('-5,8,n', 4, 'wall', 'wood'),
    wall('-1,8,n', 1, 'wall', 'wood', door),
    wall('0,8,n', 5, 'wall', 'wood'),
  ],
  shell: [{ id: 'door.E', d: 'door.plain', at: '-1,8,n' }],
  desks: [-4, -1, 2].flatMap(y => [-5, 3].map(x => [x, y])),
  paths: [...Array.from({ length: 4 }, (_, i) => [-1, 8 + i, 1]), [-1, 12, 7]],
  zones: [{ cell: [-4, -3], project: 'p4' }],
};

// The small island (GĐ4a Task 4, Task 12), in its two lawns: the north-east one holds A' (box A: raised, wood-light,
// white walls round, 12 desks in three rows of four either side of a walkway two cells wide, x 20, 21, a flight of
// stairs south, flipped, at (20, 2) through the south wall's opening), the south-west one D' (box D: the medium town's
// D moved by (-8, -10): the pantry, the toilet at (14, 5) against its east edge, the kennels against the toilet's east
// wall, low glass on the north and south edges, planters on the west edge open at y 8, 9) and, below it, the other 4
// desks on the lawn (heavy()'s outdoor office: a row of four at a 3-cell pitch, a lawn cell round each); the smoking
// corner east of A'. The stone path: along y 3 from the stairs' foot west, down x 21 east of the kennels, along y 12
// under D' and up x 3 past D''s way in (the mountain's foot shuts the west side at y 3, 4).
const S_BOX = Object.freeze({ A: Object.freeze([16, -7, 26, 2]), D: Object.freeze([4, 5, 14, 12]) });
const S = {
  floors: [...rows(16, -7, 26, 2, 'wood-light', 1), ...rows(4, 5, 14, 12, 'tile', 0)],
  walls: [
    wall('16,-7,n', 10, 'wall', 'white'),
    wall('16,-7,w', 9, 'wall', 'white'),
    wall('26,-7,w', 9, 'wall', 'white'),
    wall('16,2,n', 4, 'wall', 'white'),
    wall('22,2,n', 4, 'wall', 'white'),
    wall('4,5,n', 10, 'low', 'glass'),
    wall('4,12,n', 10, 'low', 'glass'),
    wall('4,5,w', 3, 'planter'),
    wall('4,10,w', 2, 'planter'),
  ],
  shell: [{ id: 'stairs.A', d: 'stairs', x: 20, y: 2, f: 1 }],
  blocks: [
    { id: 'wc', d: 'block.restroom', x: 14, y: 5 },
    { id: 'kennel.0', d: 'block.kennel', x: 20, y: 9 },
    { id: 'kennel.1', d: 'block.kennel', x: 20, y: 10 },
    { id: 'kennel.2', d: 'block.kennel', x: 20, y: 11 },
    { id: 'smoke', d: 'block.smoking', x: 28, y: -2 },
  ],
  desks: [...[-7, -4, -1].flatMap(y => [16, 18, 22, 24].map(x => [x, y])), ...[6, 9, 12, 15].map(x => [x, 14])],
  paths: [
    [6, 3, 16],
    ...Array.from({ length: 8 }, (_, i) => [21, 4 + i, 1]),
    ...Array.from({ length: 7 }, (_, i) => [3, 5 + i, 1]),
    [3, 12, 19],
  ],
  zones: [{ cell: [17, -6], project: 'p1' }],
  keep: [
    [4, 8],
    [4, 9],
    [13, 10],
  ],
};
// Each size's buildings by letter (A' and D' as A and D on the small island).
export const BOXES = Object.freeze({ s: S_BOX, m: BOX, l: Object.freeze({ ...BOX, E: E_BOX }) });
const tilesOf = runs => runs.map(([x, y, n]) => ({ id: `path.${x}.${y}`, k: 'tiles', y, x, n, st: 'stone' }));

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

// The land's pieces of the default (LAND): the medium island's where the default has them; on another size where
// GĐ4a's blank island kept them (moved with its land: LayoutShrink.AT, frozen since GĐ4b Task 3 made the blank island
// bare), and the igloo against the mountain's foot where the medium one has it (12, 6 from the mountain's anchor).
function landItems(size) {
  const def = LayoutDefault.make();
  // (the igloo without its wn, the default's winter-only flag, GĐ5 Q17-B: the town's draws all year, as GĐ3's did)
  if (size === 'm') return LAND.map(id => (({ wn, ...it }) => it)(def.items.find(it => it.id === id)));
  const at = LayoutShrink.AT[size],
    kept = id => {
      const it = def.items.find(q => q.id === id);
      // (the lake with the medium lake's shape tile, and its art offset, as LayoutShrink.seed gives a GĐ4a
      // one: its life and picture drawn as then)
      const [x, y] = at[it.d],
        lake = it.d === 'scenery.lake.l' ? { s: [it.x, it.y], a: [x - it.x, y - it.y] } : {};
      return { ...it, x, y, ...lake };
    },
    mountain = kept('mountain'),
    // (moved: its wn, the default's winter-only igloo, GĐ5 Q17-B, is dropped, as the first edit drops it)
    { wn, ...igloo } = def.items.find(it => it.id === 'igloo');
  return LAND.map(id => (id === 'igloo' ? { ...igloo, x: mountain.x + 12, y: mountain.y + 6 } : kept(id)));
}

// What each size builds: its floors, walls, shell items, blocks, desks, paths and zones, the pantry's box and the
// cells kept free in it, the buildings the partitions and the rugs are tried in (in that order).
function plan(size) {
  if (size === 'm')
    return {
      floors: FLOORS,
      walls: WALLS,
      shell: SHELL_ITEMS,
      blocks: BLOCKS,
      desks: DESKS,
      paths: PATHS,
      zones: ZONES,
      box: BOX,
      keep: KEEP,
      parts: ['A', 'D', 'C', 'B'],
      rugs: ['A', 'B', 'C', 'D'],
    };
  if (size === 'l')
    return {
      floors: [...FLOORS, ...E.floors].sort((a, b) => a.y - b.y || a.x - b.x),
      walls: [...WALLS, ...E.walls],
      shell: [...SHELL_ITEMS, ...E.shell],
      blocks: BLOCKS,
      desks: [...DESKS, ...E.desks],
      paths: [...PATHS, ...tilesOf(E.paths)],
      zones: [...ZONES, ...E.zones],
      box: BOXES.l,
      keep: KEEP,
      parts: ['A', 'D', 'C', 'B', 'E'],
      rugs: ['A', 'B', 'C', 'D', 'E'],
    };
  if (size === 's')
    return {
      floors: [...S.floors].sort((a, b) => a.y - b.y || a.x - b.x),
      walls: S.walls,
      shell: S.shell,
      blocks: S.blocks,
      desks: S.desks,
      paths: tilesOf(S.paths),
      zones: S.zones,
      box: S_BOX,
      keep: S.keep,
      parts: ['A', 'D'],
      rugs: ['A', 'D'],
    };
  throw new Error(`town: no island size ${size}`);
}

function make(size) {
  const P = plan(size);
  const doc = {
    ...LayoutDefault.blank(size),
    floors: P.floors.map(f => ({ ...f })),
    paths: P.paths.map(p => ({ ...p })),
    walls: P.walls.map(w => ({ ...w })),
    items: [
      ...P.shell.map(it => ({ ...it })),
      ...landItems(size),
      ...P.blocks.map(it => ({ ...it })),
      ...P.desks.map(([x, y, f], i) => ({ id: 'desk.' + i, d: 'desk', x, y, ...(f ? { f } : {}) })),
    ],
    critters: { dogs: 3, bears: 2, birds: true },
    zones: P.zones.map(z => ({ cell: [...z.cell], project: z.project })),
  };
  // the pantry, the default's count of each
  const want = d => (PANTRY.get(d) || 0) - countOf(doc, d);
  indoor(doc, own(doc), [...PANTRY_FLOOR], { box: P.box.D, count: want, tops: PANTRY_TOPS, keep: P.keep });
  // the partitions, up to their max (eight), wherever a building has room (the header)
  const toMax = d => Catalog.maxOf(d, size) - countOf(doc, d);
  for (const b of P.parts) indoor(doc, own(doc), ['partition'], { box: P.box[b], count: toMax, tops: [] });
  // what lies on the floor or hangs from the ceiling where there is still room: the office rugs, the pantry's pendants
  for (const b of P.rugs) indoor(doc, own(doc), ['rug'], { box: P.box[b], count: toMax, tops: [] });
  indoor(doc, own(doc), ['pantry.pendant'], { box: P.box.D, count: toMax, tops: [], keep: P.keep });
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
    let n = Catalog.maxOf(d, doc.size) - countOf(doc, d);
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
    // a block and a desk (the small island's on the lawn) keep a ring of lawn round them
    const mark = def.layer === 'block' || it.d === 'desk' ? ring : (x, y) => off.add(key(x, y));
    for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) mark(it.x + dx, it.y + dy);
  }
  const mod = (v, m) => ((v % m) + m) % m;
  const free = [...L.LAWN_WALK].filter(k => !L.PAVED.has(k) && !off.has(k)).map(k => k.split(',').map(Number));
  const pick = more =>
    free
      .filter(
        ([x, y]) =>
          (mod(x, 2) === 0 && mod(y, 2) === 0) ||
          (mod(x, 4) === 1 && mod(y, 4) === 1) ||
          (more && mod(x, 4) === 3 && mod(y, 4) === 3),
      )
      .sort((p, q) => p[1] - q[1] || p[0] - q[0]);
  let slots = pick(false);
  const c = counts(doc),
    lim = Catalog.limitsOf(doc.size),
    toMax = d => Catalog.maxOf(d, doc.size) - countOf(doc, d),
    plants = lim.plant - (c.plant || 0),
    add = [
      ['lamp', lim.lamp - (c.lamp || 0)],
      ['tree', Math.ceil(plants / 2)],
      ['bush', Math.floor(plants / 2)],
      ['bench', toMax('bench')],
      ['sign.zone', toMax('sign.zone')],
    ];
  const before = c.total + add.reduce((n, [, q]) => n + q, 0);
  add.push(['rock', Math.min(toMax('rock'), lim.total - before)]);
  // a lawn with fewer of those cells than the groups' limits and the benches need (the small island since GĐ4a Task
  // 12) takes the cells both 3 mod 4 as well: still never two side by side
  if (slots.length < add.reduce((n, [d, q]) => n + (d === 'rock' || d === 'sign.zone' ? 0 : q), 0)) slots = pick(true);
  // where the lawn has fewer free cells than that (the small island): the most that fits, the rocks given up first,
  // then the zone signs (they count only against the total; the groups' limits and the benches are the fixture's)
  for (const d of ['rock', 'sign.zone']) {
    const short = add.reduce((n, [, q]) => n + q, 0) - slots.length,
      e = add.find(([k]) => k === d);
    if (short > 0) e[1] = Math.max(0, e[1] - short);
  }
  const total = add.reduce((n, [, q]) => n + q, 0);
  if (slots.length < total) throw new Error(`only ${slots.length} free lawn cells for ${total} items`);
  const kinds = spread(add, total);
  const at = Array.from({ length: total }, (_, i) => slots[Math.floor((i * slots.length) / total)]);
  const first = doc.items.length;
  kinds.forEach((d, i) => doc.items.push({ id: `${d}.${at[i][0]}.${at[i][1]}`, d, x: at[i][0], y: at[i][1] }));
  // a bench the lawn's fillers shut in (on the small island a strip of lawn between the mountain and the north shore)
  // changes places with the first rock after it beside a cell the flood reached (none on the medium and large islands)
  for (let left = 8; left > 0; left--) {
    const B = own(doc),
      reach = LayoutReach.of(B),
      cut = LayoutRules.check(doc, B, { before: reach }).find(i => i.code === 'warn.unreached');
    if (!cut) break;
    const i = doc.items.findIndex(it => it.id === cut.id),
      open = (x, y) =>
        [x - 1, x + 1].some(a => reach.seen[B.grid.idx(a, y)]) ||
        [y - 1, y + 1].some(b => reach.seen[B.grid.idx(x, b)]),
      later = d => doc.items.findIndex((it, k) => k > i && it.d === d && open(it.x, it.y)),
      // a rock, else (a small lawn with few: GĐ4a Task 12's small island) a tree, else the last such before it
      before = doc.items.findLastIndex((it, k) => k >= first && k < i && it.d === 'tree' && open(it.x, it.y)),
      j = [later('rock'), later('tree'), before].find(k => k >= 0) ?? -1;
    if (i < first || j < 0) throw new Error(`town: ${cut.id} is not reached`);
    const [a, b] = [doc.items[i], doc.items[j]];
    [a.d, b.d] = [b.d, a.d];
    [a.id, b.id] = [`${a.d}.${a.x}.${a.y}`, `${b.d}.${b.x}.${b.y}`];
  }
}

// made once per process and size, handed out as a fresh copy each call
const MADE = new Map();
export function town(size = 'm') {
  if (!MADE.has(size)) MADE.set(size, JSON.stringify(make(size)));
  return JSON.parse(MADE.get(size));
}

// The evals for tools/perf-frame.mjs (--eval @tools/fixtures/town-eval.js, the page loaded with ?debug), as
// heavy-eval.js: a plain script, the document inline, 32 simulated agents (48 on the large island: a seat each in
// Task 4; since Task 12 its 38 desks leave 10 standing, kept at 48 so the frame gate is no lighter).
// EVALS: each file's name, its document and how it shows it; town-l-fit-eval.js shows town('l') with the camera at
// zoom 1 (the whole island), town-l-eval.js at the page's own (the home zoom from GĐ4a Task 6).
const FIT = '__office.setCam({ z: 1, tx: 0, ty: 0 });';
// arrive-eval.js (GĐ5 Task 15): town('m') with two arrival scenes of each of the six ways in playing all the time, the
// twelve the page plays at most (ARRIVE_MAX, web/office-arrive.js): every 100 ms (a timer of its own, not the frame's)
// a way in with fewer than two scenes playing gets one more, someone not arriving made to arrive that way again
const ARRIVE_KEEP = `const o = __office, ways = ['walk', 'boat', 'parachute', 'balloon', 'beam', 'bird'];
  const keep = () => {
    o.arriveLive();
    const n = {};
    for (const e of o.arrivals || []) n[e.r.kind] = (n[e.r.kind] || 0) + 1;
    const free = o.agents.filter(a => !a.parent && !a.gone && !a.leaving && !a.arrive);
    for (const k of ways)
      for (let i = n[k] || 0; i < 2 && free.length; i++) {
        const a = free.shift(), was = o.state.arriveChoice;
        o.state.arriveChoice = k;
        o.arriveStart(a);
        o.state.arriveChoice = was;
      }
  };
  keep();
  setInterval(keep, 100);
  await new Promise(r => setTimeout(r, 1000));`;
export const EVALS = Object.freeze({
  town: { size: 'm' },
  arrive: { size: 'm', after: ARRIVE_KEEP },
  'town-s': { size: 's', call: "town('s')" },
  'town-l': { size: 'l', call: "town('l')", agents: 48 },
  'town-l-fit': { size: 'l', call: "town('l')", agents: 48, after: FIT },
});
export function evalSource(file = 'town') {
  const { size, ...o } = EVALS[file];
  return evalOf(town(size), 'town', { file, ...o });
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  for (const file of Object.keys(EVALS)) writeFileSync(new URL(`./${file}-eval.js`, import.meta.url), evalSource(file));
