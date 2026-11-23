// The default layout: today's island written as a layout document (web/layout-schema.js) by today's own generators
// (today() below: the island, the stairs, the desk grid, the glass walls, the blocks' places) and the placements read
// from them (web/layout-placements.js), so a player who never built keeps exactly today's island. Pure: no
// office-scene, no React, no document; the server imports it.
//   make({ events })  the default; events (a list or Set of event names, e.g. ['christmas']) adds the pieces the
//                     game places itself while that event is on: the big tree indoors and the cathedral. The page
//                     never stores that: a document holds no event items, the build adds them (eventItems)
//   eventItems(name)  the items the game places itself while that event is on (frozen; LayoutBuild adds them to a
//                     build made with the event, unless the document has one of that definition already)
//   blank(size)       an empty island of that size ('s' | 'm' | 'l'): no floors, walls, paths or cover; the default's
//                     big scenery and fishing chair kept where that size's land has them (KEPT, below), so it saves
//   HIDDEN            {defId: why}: default placements today's island does not draw; their items say hide: true
//
// Ids are readable, never 'i' + n: desk.0.., pot.0.., window.0.., exit, clock, board, shelf, pantry.<name> (and
// pantry.<name>.<n> for a name used more than once), <kind>.<x>.<y> for what stands on the lawn (tree, bush, rock,
// mushroom, lamp) and the blockers, stairs.east, stairs.south, wc, smoke, kennel.0.., igloo, bench, fish, pavilion,
// lake, mountain, falls, ledges, books, aisle.0.., word; with Christmas xmas-tree and church. Trails are p0...
// Wall-mounted pieces (the item-paint.js mapping) hang on an edge: the windows on the back wall ('x,0,n'), the EXIT
// door, the clock, the usage board, the glass ledges and the books on the left one ('0,y,w'), each unflipped on that
// side; u is today's place along the edge. The floor's paint (the aisles' lines, the pantry's word) says its measure in
// its o (web/catalog-build.js). The EXIT door is the one record of the way out: it hangs on the edge of the left
// wall's opening (open: 'door'), which holds nothing else.
// The counter-top pieces of the pantry keep today's x, y and nudge and say what they stand on (on), the base units
// PantryItems.depths sorts them after (LayoutBuild trusts x, y + nudge while the nudge is there).
import { IslandLand } from './island-land.js';
import { BuildLand } from './build-land.js';
import { MOUNT_SIDE } from './mount-side.js';
import { RestroomLogic } from './restroom-logic.js';
import { Placements } from './layout-placements.js';
import { PantryItems } from './pantry-items.js';
import { DogLogic } from './dog-logic.js';
import { PolarBears } from './polar-bears.js';
import { LayoutSchema } from './layout-schema.js';
import { SeasonIsland } from './season-island.js';
import { LayoutRuns } from './layout-runs.js';

// B9, decided in GĐ2 Task 6: the fishing chair keeps hide and stays out of the editor's inventory (movable false,
// tests/move-kinds.mjs) until GĐ4b, which reworks the rest corner: its art draws a rod while the angler draws one too.
const HIDDEN = Object.freeze({
  'fishing-chair':
    'today the fishing spot is a bare bank cell; new art from phase 0 Task 6 — the default layout must not draw ' +
    'it until phase 4b (its art also draws a rod while the fisher draws one); not in the inventory until then',
});

// The idle spots no item owns yet (tests/catalog-coverage.test.mjs FREE_SPOTS says why each), written as today's
// numbers until phase 5 gives them owners. BuildSpots (web/build-spots.js) puts each group where today's list has it.
const deep = o => (typeof o === 'object' && o !== null ? Object.freeze(Object.values(o).forEach(deep) || o) : o);
const FREE_SPOTS = deep({
  // the game corner: playing the two arcades, tuned by hand past each cabinet
  arcade: [
    { act: 'arcade', tile: [25, 11], pt: [25.1, 10.5], front: false, prop: 'arcade0' },
    { act: 'arcade', tile: [26, 11], pt: [25.9, 10.5], front: false, prop: 'arcade1' },
  ],
  // the lounge: standing about on the rug, stretching beside the sofa, by the game corner's pot plant
  lounge: [
    { act: 'phone', tile: [24, 8], pt: [23.5, 7.3], front: true },
    { act: 'phone', tile: [26, 8], pt: [26.0, 7.3], front: true },
    { act: 'stretch', tile: [22, 6], pt: [22.8, 6.0], front: true },
    { act: 'phone', tile: [23, 13], pt: [24.0, 13.2], front: true },
  ],
});

// The side of its cell's edges a wall-mounted piece hangs on unflipped (web/mount-side.js); flipped, the other one.
const MOUNT = MOUNT_SIDE;
const NAME = {
  'wall.window': 'window',
  'door.exit': 'exit',
  'usage-board': 'board',
  'fishing-chair': 'fish',
  'block.restroom': 'wc',
  'block.smoking': 'smoke',
  'block.kennel': 'kennel',
  'scenery.lake.l': 'lake',
  'scenery.mountain.l': 'mountain',
  'scenery.falls': 'falls',
  'event.big-tree': 'xmas-tree',
  'block.church': 'church',
  'wall.ledges': 'ledges',
  'wall.books': 'books',
  'floor.aisle': 'aisle',
  'floor.word': 'word',
};
const BY_CELL = new Set(['tree', 'bush', 'rock', 'mushroom', 'lamp', 'blocker']);

// For each LAYOUT entry standing on the counter (rz > 0), the indices of the base units under it: floor pieces at
// rz 0 whose footprint it overlaps, not a rug, a wall piece or a planter (PantryItems.depths, the same rule).
function supports(layout) {
  const I = PantryItems.I;
  return layout.map(([n, rx, ry, rz]) => {
    if (!(rz > 0) || !I[n]) return null;
    const [w, h] = I[n].size;
    const on = [];
    layout.forEach(([m, bx, by, bz], j) => {
      const b = I[m];
      if (!b || bz || b.flat || b.wall || m === 'planter') return;
      const [bw, bh] = b.size;
      if (rx < bx + bw && bx < rx + w && ry < by + bh && by < ry + h) on.push(j);
    });
    return on;
  });
}

function ids(placed) {
  const count = {},
    seen = {};
  for (const p of placed) count[p.id] = (count[p.id] || 0) + 1;
  return placed.map(p => {
    const base = NAME[p.id] || p.id;
    const k = (seen[p.id] = (seen[p.id] ?? -1) + 1);
    if (BY_CELL.has(p.id)) return `${base}.${p.cell[0]}.${p.cell[1]}`;
    if (p.id === 'stairs') return p.flip ? 'stairs.south' : 'stairs.east';
    return count[p.id] > 1 ? `${base}.${k}` : base;
  });
}

// holiday: the 'x,y' of the trees that stand as the holiday's tree (SeasonIsland.holidayTrees, today's nearest the
// office); their items say holiday: true, so the flag moves with them.
function items(placed, holiday) {
  const id = ids(placed);
  const LAYOUT = PantryItems.LAYOUT,
    under = supports(LAYOUT);
  const idOfLayout = {};
  placed.forEach((p, i) => {
    const m = /^LAYOUT\[(\d+)\]$/.exec(p.from);
    if (m) idOfLayout[m[1]] = id[i];
  });
  return placed.map((p, i) => {
    const it = { id: id[i], d: p.id };
    const [x, y] = p.cell;
    if (MOUNT[p.id]) {
      const side = p.flip ? (MOUNT[p.id] === 'n' ? 'w' : 'n') : MOUNT[p.id];
      it.at = `${x},${y},${side}`;
      if (p.u) it.u = p.u;
    } else {
      it.x = x;
      it.y = y;
      if (p.flip) it.f = 1;
    }
    if (p.nudge[0] || p.nudge[1]) it.nudge = [...p.nudge];
    if (p.o) it.o = { ...p.o };
    const m = /^LAYOUT\[(\d+)\]$/.exec(p.from);
    if (m && under[m[1]]) it.on = under[m[1]].map(j => idOfLayout[j]);
    if (HIDDEN[p.id]) it.hide = true;
    if (p.id === 'tree' && holiday.has(x + ',' + y)) it.holiday = true;
    return it;
  });
}

// Runs of consecutive edges along one line: [{ side, line, from, n }] in the order the lines first appear.
function runs(edges) {
  const lines = new Map();
  for (const [side, line, at] of edges) {
    const k = side + line;
    if (!lines.has(k)) lines.set(k, { side, line, at: [] });
    lines.get(k).at.push(at);
  }
  const out = [];
  for (const { side, line, at } of lines.values()) {
    at.sort((a, b) => a - b);
    at.forEach((v, i) =>
      i && v === at[i - 1] + 1 ? out[out.length - 1].n++ : out.push({ side, line, from: v, n: 1 }),
    );
  }
  return out;
}
const edgeKey = ({ side, line, from }) => (side === 'n' ? `${from},${line},n` : `${line},${from},w`);

// The two outer walls (the way out an opening in the left one), the glass partitions between the desk zones and the
// pantry's planter (SEGS zone 4), in LayoutRuns' order.
function walls(S) {
  const white = { k: 'wall', st: 'white' };
  const [, dy] = S.DOOR.tile;
  const out = [
    { e: '0,0,n', n: S.W, ...white },
    { e: '0,0,w', n: dy, ...white },
    { e: `0,${dy},w`, n: 1, ...white, open: 'door' },
    { e: `0,${dy + 1},w`, n: S.H - dy - 1, ...white },
  ];
  const seg = sg => (sg.v ? ['w', sg.X, sg.y] : ['n', sg.Y, sg.x]);
  for (const r of runs(S.SEGS.filter(sg => sg.zi < 4).map(seg)))
    out.push({ e: edgeKey(r), n: r.n, k: 'low', st: 'glass' });
  for (const r of runs(S.SEGS.filter(sg => sg.zi === 4).map(seg))) out.push({ e: edgeKey(r), n: r.n, k: 'planter' });
  // in the one order every edit writes walls in (LayoutRuns.wallOrder: the same shape, the same document)
  return out.sort(LayoutRuns.wallOrder);
}

// The office's floor, row by row: the boards up to the pantry's planter, then the pantry's own (GĐ3 Task 6): its
// kitchen tiles in the back rows, warm planks from row PLANKS on, where people sit (today's look, drawn as these
// styles with no colour: web/build-art.js).
const PLANKS = 9;
function floors(S) {
  const px = S.SEGS.find(sg => sg.zi === 4).X;
  return Array.from({ length: S.H }, (_, y) => [
    { y, x: 0, n: px, st: 'wood-light', lv: 1 },
    { y, x: px, n: S.W - px, st: y < PLANKS ? 'tile' : 'wood-dark', lv: 1 },
  ]).flat();
}

function empty(size) {
  if (!LayoutSchema.SIZES.includes(size)) throw new Error(`LayoutDefault.blank: no island size ${size}`);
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

// What a blank island keeps of the default (GĐ3 Task 8): the land's big scenery (the lake, the mountain, the falls, the
// pavilion) and the fishing chair by the lake, which the land builds round until phase 4b: without them the build
// stands the land's own in and a blank document could not be saved. Not the restroom since GĐ3 Task 11: it moves and
// goes like any block (a user's island without one has none), and with no floor to stand against it would be refused
// (block.attach). The small and large islands keep the same items, with the same ids (the fishing chair hidden as on
// the medium one), where their land has the scenery (GĐ4a Q2: today's lake and mountain moved whole):
// BuildLand.anchors of IslandLand.landOf(size), the chair at its rest.fish.
const KEPT = new Set(['scenery.lake.l', 'scenery.mountain.l', 'scenery.falls', 'pavilion', 'fishing-chair']);
let keptJson = null;
function blank(size) {
  const doc = empty(size);
  keptJson ??= JSON.stringify(make().items.filter(it => KEPT.has(it.d)));
  const items = JSON.parse(keptJson);
  if (size !== 'm') {
    const I = IslandLand.landOf(size),
      at = { ...BuildLand.anchors(I), 'fishing-chair': [I.rest.fish.x, I.rest.fish.y] };
    for (const it of items) [it.x, it.y] = at[it.d];
  }
  return { ...doc, items };
}

// Today's island as its generators lay it out, the parts the placements and the walls are read from: the office
// W x H on the hexagon island, the two flights of stairs, the four desk zones (8 tiles by 6: a corridor three tiles
// wide between the left and the right pair, one two tiles wide between the back and the front pair) with four desks
// each, the glass walls round them and the pantry's planter (SEGS, zone 4), the way in on the left wall, the restroom
// block on the east-back outdoor spot, the smoking corner on the east-front one, the three kennels against the
// restroom's east wall, the polar bears' igloo against the mountain's foot.
const IGLOO = [7, -10],
  WALL = 56;
function today() {
  const W = 27,
    H = 14,
    // the medium land made once (IslandLand.landOf), this document's own copy: the generators no longer run again
    ISLAND = structuredClone(IslandLand.landOf('m')),
    spot = id => ISLAND.spots.find(s => s.id === id);
  const ZONES = [
    { zx: 0, zy: 0 },
    { zx: 11, zy: 0 },
    { zx: 0, zy: 8 },
    { zx: 11, zy: 8 },
  ];
  const DESKS = [];
  ZONES.forEach((z, zi) =>
    [
      [1, 1],
      [5, 1],
      [1, 4],
      [5, 4],
    ].forEach(([dx, dy]) => DESKS.push({ gx: z.zx + dx, gy: z.zy + dy, zone: zi })),
  );
  const SEGS = [];
  ZONES.forEach((z, zi) => {
    const Y = z.zy === 0 ? 6 : 8;
    (z.zx === 0 ? [8] : [z.zx, z.zx + 8]).forEach(X => {
      for (let y = z.zy; y <= z.zy + 5; y++) if (y !== z.zy + 3) SEGS.push({ zi, v: true, X, y });
    });
    for (let x = z.zx; x <= z.zx + 7; x++) if (x !== z.zx + 3 && x !== z.zx + 4) SEGS.push({ zi, v: false, Y, x });
  });
  for (let y = 0; y < H; y++) if (y !== 6 && y !== 7) SEGS.push({ zi: 4, v: true, X: 20, y });
  const WC = RestroomLogic.layout(spot('east-back'), WALL),
    SMOKE = spot('east-front');
  const DOG_HOUSES = [0, 1, 2].map(i => ({ x: WC.x1, y: WC.y0 + 0.5 + i }));
  return {
    W,
    H,
    ISLAND,
    STAIRS: IslandLand.stairs(W, H),
    DESKS,
    SEGS,
    DOOR: { tile: [0, 7] },
    WC,
    SMOKE,
    DOG_HOUSES,
    BEARS: { igloo: { x: IGLOO[0], y: IGLOO[1] } },
  };
}

function make({ events } = {}) {
  const on = new Set(events || []);
  const S = today();
  const placed = Placements.of(S, { events: on.size > 0 }).filter(p => !p.event || on.has(p.event));
  const I = S.ISLAND;
  return {
    ...empty('m'),
    floors: floors(S),
    paths: I.paths.lines.map((pts, i) => ({ id: 'p' + i, k: 'trail', pts: pts.map(p => [...p]) })),
    cover: I.decor.filter(d => d.kind === 'flower').map(d => ({ x: d.x, y: d.y, k: 'flower' })),
    walls: walls(S),
    items: items(placed, SeasonIsland.holidayTrees(I, S.W, S.H)),
    critters: {
      dogs: DogLogic.BREEDS.length,
      bears: PolarBears.create(PolarBears.layout({ walk: new Set(), at: IGLOO })).length,
      birds: true,
    },
  };
}

// The event's own items: those make({ events: [name] }) has and make() has not (worked out once per event).
const eventMemo = new Map();
function eventItems(name) {
  if (!eventMemo.has(name)) {
    const base = new Set(make().items.map(it => it.id));
    const own = make({ events: [name] }).items.filter(it => !base.has(it.id));
    eventMemo.set(name, Object.freeze(own.map(it => Object.freeze(it))));
  }
  return eventMemo.get(name);
}

export const LayoutDefault = { make, blank, eventItems, HIDDEN, FREE_SPOTS };
