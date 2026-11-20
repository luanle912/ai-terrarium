// The walking grid (docs/specs/2026-11-20-island-builder-design.md §5.5): one byte of flags per cell over the island's
// box, the one source the walking sets of today's scene (BLOCK, LAWN_WALK...) are read from, in the order today's code
// filled them. Pure: no DOM, no canvas, no React, so the server can load it.
//   BuildGrid.make(bounds)   an empty grid over { minX, maxX, minY, maxY } (max exclusive, as ISLAND.bounds)
//     grid.idx(x, y)         the cell's index in grid.flags, -1 outside the box
//     grid.has(k, f) / set(k, f) / clear(k, f)   by cell key 'x,y'
//     grid.keys(order, test) the keys of `order` (keys or { x, y } cells) whose flags pass test(flags), as a Set
//   BuildGrid.walk(grid, w)  fills it from a layout's parts (see there)
//   BuildGrid.keep(grid, island, k)  then takes the bears' ring and an event's cells off the people's lawn
//   BuildGrid.nav(grid, scene)       then the way people walk it, once per scene (see there): grid.canStep(a, b, to),
//                                    grid.cost(cell) and grid.start(x, y), what web/office-util.js paths by
//   PERSON DOG BEAR CRITTER FLOOR PAVED WATER   the flags: who may stand on a cell, and what the cell is
import { RestroomLogic } from './restroom-logic.js';
const PERSON = 1,
  DOG = 2,
  BEAR = 4,
  CRITTER = 8,
  FLOOR = 16,
  PAVED = 32,
  WATER = 64;

function make({ minX, maxX, minY, maxY }) {
  const x0 = minX,
    y0 = minY,
    w = maxX - minX,
    h = maxY - minY,
    flags = new Uint8Array(w * h);
  const idx = (x, y) => (x < x0 || y < y0 || x >= x0 + w || y >= y0 + h ? -1 : (y - y0) * w + (x - x0));
  const at = k => {
    const c = k.indexOf(',');
    return idx(+k.slice(0, c), +k.slice(c + 1));
  };
  const has = (k, f) => {
    const i = at(k);
    return i >= 0 && (flags[i] & f) !== 0;
  };
  const set = (k, f) => {
    const i = at(k);
    if (i >= 0) flags[i] |= f;
  };
  const clear = (k, f) => {
    const i = at(k);
    if (i >= 0) flags[i] &= ~f;
  };
  const keys = (order, test) => {
    const out = new Set();
    for (const c of order) {
      const k = typeof c === 'string' ? c : c.x + ',' + c.y,
        i = at(k);
      if (i >= 0 && test(flags[i])) out.add(k);
    }
    return out;
  };
  return { x0, y0, w, h, flags, idx, has, set, clear, keys };
}

// Fills `grid` the way today's scene worked out where people may stand (SkyLogic.lawnWalk and the cells
// today's generators took off it), from:
//   floors     the document's floor runs: FLOOR, and PERSON until something stands there
//   island     the land: its lawn is PERSON but for the mountain, the pool under it and the lake (its bathing spots
//              stay); the lake and the pool are WATER, the garden paths PAVED
//   solid      the cells the items' masks take ('#'), in document order: no PERSON
//   blocks     { smoke, wc, houses } (SMOKE, WC, DOG_HOUSES): the smoking corner's trough, the restroom's floor
//              (FLOOR, PERSON only where WC walks), the dogs' houses
// Returns LAWN_WALK_ALL, the lawn's cells in the island's order; keep() takes the rest off after.
function walk(grid, { floors, island, solid, blocks }) {
  for (const f of floors) for (let x = f.x; x < f.x + f.n; x++) grid.set(x + ',' + f.y, FLOOR | PERSON);
  const bath = new Set(island.pond.spots.map(s => s.x + ',' + s.y)),
    { mountain } = island;
  for (const k of island.pond.cells) grid.set(k, WATER);
  for (const k of mountain.pool.cells) grid.set(k, WATER);
  for (const k of island.paths.cells) grid.set(k, PAVED);
  for (const k of blocks.smoke.paved) grid.set(k, PAVED);
  for (const c of island.list) {
    const k = c.x + ',' + c.y;
    if (grid.has(k, FLOOR) || mountain.cells.has(k) || mountain.pool.cells.has(k)) continue;
    if (!island.pond.cells.has(k) || bath.has(k)) grid.set(k, PERSON);
  }
  for (const k of solid) grid.clear(k, PERSON);
  for (const k of blocks.smoke.blocked) grid.clear(k, PERSON);
  for (const k of blocks.wc.floor) {
    grid.set(k, FLOOR);
    grid.clear(k, PERSON);
  }
  for (const k of blocks.wc.walk) grid.set(k, PERSON);
  for (const h of blocks.houses) grid.clear(h.x + ',' + Math.floor(h.y), PERSON);
  return grid.keys(island.list, lawn);
}
const lawn = f => (f & (PERSON | FLOOR)) === PERSON;

// The polar bears' lawn and the ring round it (bears: BEARS, PolarBears.layout) off the people's lawn, BEAR where the
// bears walk, then `off`, the cells nobody walks over while an event is on. Returns LAWN_WALK.
function keep(grid, island, { bears, off = [] }) {
  for (const k of bears.keep) grid.clear(k, PERSON);
  for (const [x, y] of bears.zone) grid.set(x + ',' + y, BEAR);
  for (const k of off) grid.clear(k, PERSON);
  return grid.keys(island.list, lawn);
}

// What one step costs (SkyLogic.cheapestPath): 1 on the office and restroom floors, the garden paths and the smoking
// corner's pad, GRASS on the lawn (SkyLogic.GRASS_COST: tests/nav-parity.test.mjs holds the two the same), so people
// keep to the paths unless it is a long way round.
const GRASS = 2;
// The four sides of a cell, by the step (dx, dy) across it: 0 east, 1 west, 2 south, 3 north; -1 for no neighbour.
const side = (dx, dy) =>
  dy === 0 ? (dx === 1 ? 0 : dx === -1 ? 1 : -1) : dx === 0 ? (dy === 1 ? 2 : dy === -1 ? 3 : -1) : -1;
const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const CHEAP = 1,
  START = 2;
// Fills `grid` with the way people walk a scene `L` (the legacy view: W, H, BLOCK, LAWN_WALK, WC, WC_WALK, EDGE,
// STAIRS, ISLAND.paths, PAVED), worked out once here instead of on every step:
//   stand   a cell is stood on when it is office floor off BLOCK, restroom floor on WC_WALK, else on LAWN_WALK
//   cross   a step crosses no edge of EDGE (the glass walls, the smoking corner's rail); one onto or off the restroom
//           floor goes as RestroomLogic.step says (its walls; to and from the office floor only); any other step
//           between the office floor and the lawn only down or up the stairs
// way[i] has bit s set when the step out of cell i across side s crosses and lands on a cell stood on, and bit 4 + s
// when it crosses at all (the goal of a route may be a cell nobody stands on, a seat or a bed). cell[i] has CHEAP
// (costs 1, see GRASS) and START (startCell: someone here paths from this very cell, on the lawn in front of or
// beside the office or in the restroom block). The grid then answers (canStep and cost allocate nothing):
//   grid.canStep(a, b, to)  may one step go from a to b (neighbours), b being the route's goal `to` or not
//   grid.cost(b)            what stepping onto b costs
//   grid.start(x, y)        the cell someone standing at (x, y) paths from (startCell)
function nav(grid, L) {
  const { W, H, BLOCK, LAWN_WALK, WC, WC_WALK, EDGE, STAIRS, PAVED: pad, ISLAND } = L,
    { x0, y0, w, h, idx } = grid;
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const stand = (x, y) => {
    const k = x + ',' + y;
    return inside(x, y) ? !BLOCK.has(k) : WC.floorSet.has(k) ? WC_WALK.has(k) : LAWN_WALK.has(k);
  };
  const stairs = (o, l) =>
    STAIRS.some(s =>
      s.side === 'east'
        ? o[0] === W - 1 && l[0] === W && o[1] === l[1] && l[1] >= s.y && l[1] < s.y + s.len
        : o[1] === H - 1 && l[1] === H && o[0] === l[0] && l[0] >= s.x && l[0] < s.x + s.len,
    );
  const cross = (a, b) => {
    if (EDGE.has(a[0] + ',' + a[1] + '|' + b[0] + ',' + b[1])) return false;
    const s = RestroomLogic.step(WC, a, b, inside);
    if (s !== null) return s;
    const ia = inside(a[0], a[1]);
    return ia === inside(b[0], b[1]) || (ia ? stairs(a, b) : stairs(b, a));
  };
  const way = new Uint8Array(w * h),
    cell = new Uint8Array(w * h);
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      const i = idx(x, y),
        k = x + ',' + y,
        a = [x, y];
      for (let s = 0; s < 4; s++) {
        const b = [x + SIDES[s][0], y + SIDES[s][1]];
        if (!cross(a, b)) continue;
        way[i] |= 16 << s;
        if (stand(b[0], b[1])) way[i] |= 1 << s;
      }
      const wc = WC.floorSet.has(k);
      if (inside(x, y) || wc || ISLAND.paths.cells.has(k) || pad.has(k)) cell[i] |= CHEAP;
      if ((LAWN_WALK.has(k) || wc) && y >= 0 && (x >= 0 || y >= H)) cell[i] |= START;
    }
  grid.canStep = (a, b, to) => {
    const i = idx(a[0], a[1]),
      s = side(b[0] - a[0], b[1] - a[1]);
    if (i < 0 || s < 0) return false;
    if ((way[i] >> s) & 1) return true;
    return to !== undefined && b[0] === to[0] && b[1] === to[1] && ((way[i] >> (4 + s)) & 1) === 1;
  };
  grid.cost = b => {
    const i = idx(b[0], b[1]);
    return i >= 0 && cell[i] & CHEAP ? 1 : GRASS;
  };
  grid.start = (x, y) => {
    const fx = Math.floor(x),
      fy = Math.floor(y),
      i = idx(fx, fy);
    if (i >= 0 && cell[i] & START) return [fx, fy];
    return [Math.min(W - 1, Math.max(0, fx)), Math.min(H - 1, Math.max(0, fy))];
  };
  return grid;
}

export const BuildGrid = { make, walk, keep, nav, GRASS, PERSON, DOG, BEAR, CRITTER, FLOOR, PAVED, WATER };
