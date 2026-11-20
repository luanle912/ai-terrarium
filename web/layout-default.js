// The default layout: today's island written as a layout document (web/layout-schema.js) by today's own generators,
// buildLegacy() (web/scene-legacy.js) and the placements read from it (web/layout-placements.js), so a player who
// never built keeps exactly today's island. Pure: no office-scene, no React, no document; the server imports it.
//   make({ events })  the default; events (a list or Set of event names, e.g. ['christmas']) adds the pieces the
//                     game places itself while that event is on: the big tree indoors and the cathedral
//   blank(size)       an empty island of that size ('s' | 'm' | 'l')
//   HIDDEN            {defId: why}: default placements today's island does not draw; their items say hide: true
//
// Ids are readable, never 'i' + n: desk.0.., pot.0.., window.0.., exit, clock, board, shelf, pantry.<name> (and
// pantry.<name>.<n> for a name used more than once), <kind>.<x>.<y> for what stands on the lawn (tree, bush, rock,
// mushroom, lamp) and the blockers, stairs.east, stairs.south, wc, smoke, kennel.0.., igloo, bench, fish, pavilion,
// lake, mountain, falls; with Christmas xmas-tree and church. Trails are p0... Wall-mounted pieces (the item-paint.js
// mapping) hang on an edge: the windows on the back wall ('x,0,n'), the EXIT door, the clock and the usage board on
// the left one ('0,y,w'), each unflipped on that side; u is today's place along the edge. The EXIT door is the one
// record of the way out: it hangs on the edge of the left wall's opening (open: 'door'), which holds nothing else.
// The counter-top pieces of the pantry keep today's x, y and nudge and say what they stand on (on), the base units
// PantryItems.depths sorts them after (LayoutBuild trusts x, y + nudge while the nudge is there).
import { buildLegacy } from './scene-legacy.js';
import { Placements } from './layout-placements.js';
import { PantryItems } from './pantry-items.js';
import { DogLogic } from './dog-logic.js';
import { PolarBears } from './polar-bears.js';
import { LayoutSchema } from './layout-schema.js';

const HIDDEN = Object.freeze({
  'fishing-chair':
    'today the fishing spot is a bare bank cell; new art from phase 0 Task 6 — the default layout must not draw ' +
    'it until phase 2/4b (its art also draws a rod while the fisher draws one)',
});

// The side of its cell's edges a wall-mounted piece hangs on unflipped (web/item-paint.js); flipped, the other one.
const MOUNT = { 'wall.window': 'n', 'door.exit': 'w', clock: 'w', 'usage-board': 'w' };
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

function items(placed) {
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
    const m = /^LAYOUT\[(\d+)\]$/.exec(p.from);
    if (m && under[m[1]]) it.on = under[m[1]].map(j => idOfLayout[j]);
    if (HIDDEN[p.id]) it.hide = true;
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
// pantry's planter (SEGS zone 4).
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
  return out;
}

function blank(size) {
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

function make({ events } = {}) {
  const on = new Set(events || []);
  const S = buildLegacy();
  const placed = Placements.of(S, { events: on.size > 0 }).filter(p => !p.event || on.has(p.event));
  const I = S.ISLAND;
  return {
    ...blank('m'),
    floors: Array.from({ length: S.H }, (_, y) => ({ y, x: 0, n: S.W, st: 'wood-light', lv: 1 })),
    paths: I.paths.lines.map((pts, i) => ({ id: 'p' + i, k: 'trail', pts: pts.map(p => [...p]) })),
    cover: I.decor.filter(d => d.kind === 'flower').map(d => ({ x: d.x, y: d.y, k: 'flower' })),
    walls: walls(S),
    items: items(placed),
    critters: { dogs: DogLogic.BREEDS.length, bears: PolarBears.create(S.BEARS).length, birds: true },
  };
}

export const LayoutDefault = { make, blank, HIDDEN };
