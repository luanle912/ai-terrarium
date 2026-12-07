// The walking grid (docs/specs/2026-11-20-island-builder-design.md §5.5): one byte of flags per cell over the island's
// box, the one source the walking sets of today's scene (BLOCK, LAWN_WALK...) are read from, in the order today's code
// filled them. Pure: no DOM, no canvas, no React, so the server can load it.
//   BuildGrid.make(bounds)   an empty grid over { minX, maxX, minY, maxY } (max exclusive, as ISLAND.bounds)
//     grid.idx(x, y)         the cell's index in grid.flags, -1 outside the box
//     grid.has(k, f) / set(k, f) / clear(k, f)   by cell key 'x,y'
//     grid.keys(order, test) the keys of `order` (keys or { x, y } cells) whose flags pass test(flags), as a Set
//   BuildGrid.walk(grid, w)  fills it from a layout's parts (see there)
//   BuildGrid.keep(grid, island, k)  then takes the bears' ring and an event's cells off the people's lawn
//   BuildGrid.nav(grid, L, shell, landing)  then the way people walk it over the shell (web/build-shell.js), once
//                                    per scene (see there): grid.canStep(a, b, to), grid.cost(cell) and
//                                    grid.start(x, y), what web/office-util.js paths by (grid.startIx(x, y): its
//                                    cell's index, -1 off the grid)
//   PERSON DOG BEAR CRITTER FLOOR PAVED WATER   the flags: who may stand on a cell, and what the cell is
import { RestroomLogic } from './restroom-logic.js';
import { BuildShell } from './build-shell.js';
import { IslandScenery } from './island-scenery.js';
import { SceneryStamp } from './scenery-stamp.js';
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
  // (each lake and mountain of the island's lists, web/island-scenery.js)
  const bath = new Set(),
    rock = new Set(),
    lake = new Set(),
    lakes = IslandScenery.of(island).lakes,
    mountains = IslandScenery.of(island).mountains;
  for (const l of lakes) for (const s of l.baths) bath.add(s.x + ',' + s.y);
  for (const l of lakes) for (const k of l.cells) lake.add(k);
  for (const m of mountains) for (const k of m.pool.cells) rock.add(k);
  for (const k of lake) grid.set(k, WATER);
  for (const k of rock) grid.set(k, WATER);
  for (const m of mountains) for (const k of m.cells) rock.add(k);
  // the mountains' shadows (occluded): nobody stands where a mountain is drawn over them, but for the cells its stamp
  // says people still walk (Q13: the default's lawn as it was), unless another mountain's shadow hides them: each
  // mountain's clear cells (its shadow but those), all of them taken off
  if (IslandScenery.of(island).occluded.size)
    for (const m of mountains) {
      const S = SceneryStamp.of(m.d);
      if (S && S.clear) for (const [dx, dy] of S.clear) rock.add(m.x + dx + ',' + (m.y + dy));
      else for (const k of m.shadow) rock.add(k);
    }
  for (const k of island.paths.cells) grid.set(k, PAVED);
  for (const k of blocks.smoke.paved) grid.set(k, PAVED);
  for (const c of island.list) {
    const k = c.x + ',' + c.y;
    if (grid.has(k, FLOOR) || rock.has(k)) continue;
    if (!lake.has(k) || bath.has(k)) grid.set(k, PERSON);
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

// What one step costs (SkyLogic.cheapestPath): 1 on the office and restroom floors, the garden paths, the user's
// paths of tiles and the smoking corner's pad, GRASS on the lawn (SkyLogic.GRASS_COST: tests/nav-parity.test.mjs
// holds the two the same), so people keep to the paths unless it is a long way round.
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
const CHEAP = 1;
// how far start() looks for a cell stood on: this many steps that cross (GĐ5 Q19: no wall, no change of height but
// by a flight), the nearest by steps, then y, then x
const NEAR = 3;
const rectOf = L => ({ x: L.x0, y: L.y0, w: L.x1 - L.x0, h: L.y1 - L.y0 });
const { WALL, LOW, PLANTER, DOOR, STAIR } = BuildShell.E,
  SHUT = WALL | LOW | PLANTER;
// Fills `grid` with the way people walk a scene `L` (the legacy view: BLOCK, LAWN_WALK, WC, WC_WALK, SMOKE,
// ISLAND.paths, PAVED) over its `shell` (web/build-shell.js: the floors' levels, the edges' bits, the doors), worked
// out once here instead of on every step:
//   stand   a cell is stood on when it is floor (the shell's) off BLOCK, restroom floor on WC_WALK, else on LAWN_WALK
//   cross   a step from a to b across edge E: (1) not when E has a WALL, LOW or PLANTER and no DOOR, nor across the
//           smoking corner's rail (SMOKE.shut); one onto or off the restroom floor goes as RestroomLogic.step says
//           (its walls; out of its lobby's west side onto the building it is set against only, at its level); (2)
//           between cells of one height (the lawn and a flat floor 0, a
//           raised floor LIFT) it goes; (3) between heights only when E has STAIR (the top of a flight)
// way[i] has bit s set when the step out of cell i across side s crosses and lands on a cell stood on, and bit 4 + s
// when it crosses at all (the goal of a route may be a cell nobody stands on, a seat or a bed). cheap[i]: the cell
// costs 1 (see GRASS). from[i]: the index of the cell someone at cell i paths from (start), -1 for none near. The grid
// then answers (canStep, cost and start allocate nothing but start's answer):
//   grid.canStep(a, b, to)  may one step go from a to b (neighbours), b being the route's goal `to` or not
//   grid.cost(b)            what stepping onto b costs
//   grid.start(x, y)        the cell someone standing at (x, y) paths from: the outer cell of a door that door's inner
//                           cell; a cell anyone may be on (a floor, the restroom's, the lawn walked) itself; else
//                           the nearest cell anyone may be on, at most NEAR steps away by steps that cross (no wall,
//                           no change of height but by a flight: someone by a wall starts on its own side, GĐ5 Q19;
//                           ties by y, then x); else, and off the grid, the landing (the boat dock: nav's `landing`;
//                           none given, the nearest cell of the box [0, W) x [0, H))
function nav(grid, L, shell, landing = null) {
  const { W, H, BLOCK, LAWN_WALK, WC, WC_WALK, SMOKE, PAVED: pad, ISLAND } = L,
    { x0, y0, w, h, idx } = grid,
    { level, edgeN, edgeW } = shell,
    N = w * h;
  const isFloor = (x, y) => {
    const i = idx(x, y);
    return i >= 0 && level[i] >= 0;
  };
  const height = (x, y) => {
    const i = idx(x, y);
    return i >= 0 && level[i] > 0 ? level[i] : 0;
  };
  const stand = (x, y) => {
    const k = x + ',' + y;
    return isFloor(x, y) ? !BLOCK.has(k) : WC.floorSet.has(k) ? WC_WALK.has(k) : LAWN_WALK.has(k);
  };
  // the bits of the edge between neighbours a and b: 'x,y,w' between (x - 1, y) and (x, y), 'x,y,n' above (x, y)
  const edge = (a, b) => {
    const i = a[1] === b[1] ? idx(Math.max(a[0], b[0]), a[1]) : idx(a[0], Math.max(a[1], b[1]));
    return i < 0 ? 0 : a[1] === b[1] ? edgeW[i] : edgeN[i];
  };
  const rail = new Set(SMOKE.shut);
  // the restroom steps onto the floor it is set against only: the building west of its way in (WC.entry), at its
  // level (WC.lv); a scene from elsewhere whose WC lost its step table (sides) is laid out again on its rectangle
  const wc = WC.none || WC.sides ? WC : RestroomLogic.layout(rectOf(WC), WC.heights.full, WC.lv ?? 1),
    wi = wc.none ? -1 : idx(wc.entry[0] - 1, wc.entry[1]),
    wb = wi >= 0 ? shell.bld[wi] : -1,
    wl = wi >= 0 ? level[wi] : -1;
  const wcFloor = (x, y) => {
    const i = idx(x, y);
    return i >= 0 && wb >= 0 && shell.bld[i] === wb && level[i] === wl;
  };
  const cross = (a, b) => {
    const e = edge(a, b);
    if (e & SHUT && !(e & DOOR)) return false;
    if (rail.size && rail.has(a[0] + ',' + a[1] + '|' + b[0] + ',' + b[1])) return false;
    const s = RestroomLogic.step(wc, a, b, wcFloor);
    if (s !== null) return s;
    return height(a[0], a[1]) === height(b[0], b[1]) || (e & STAIR) !== 0;
  };
  const way = new Uint8Array(N),
    cheap = new Uint8Array(N),
    here = new Uint8Array(N),
    from = new Int32Array(N).fill(-1),
    // whether each cell is stood on (1 no, 2 yes), worked out once, not once for each of its neighbours (GĐ4a Task 7)
    stood = new Uint8Array(N),
    standAt = (x, y) => {
      const i = idx(x, y);
      if (i < 0) return stand(x, y);
      if (!stood[i]) stood[i] = stand(x, y) ? 2 : 1;
      return stood[i] === 2;
    },
    a = [0, 0],
    b = [0, 0];
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      const i = idx(x, y),
        k = x + ',' + y;
      (a[0] = x), (a[1] = y);
      for (let s = 0; s < 4; s++) {
        (b[0] = x + SIDES[s][0]), (b[1] = y + SIDES[s][1]);
        if (!cross(a, b)) continue;
        way[i] |= 16 << s;
        if (standAt(b[0], b[1])) way[i] |= 1 << s;
      }
      const wc = WC.floorSet.has(k),
        floor = level[i] >= 0;
      if (floor || wc || ISLAND.paths.cells.has(k) || pad.has(k)) cheap[i] = CHEAP;
      if (floor || wc || LAWN_WALK.has(k)) here[i] = 1;
    }
  // the user's paths of tiles (shell.paths, k 'tiles') cost 1 as the land's trails do, PAVED as they are (US-12)
  for (const p of shell.paths || [])
    for (let x = p.x; x < p.x + p.n; x++) {
      const i = idx(x, p.y);
      if (i >= 0) (cheap[i] = CHEAP), (grid.flags[i] |= PAVED);
    }
  // start's table: a door's outer cell its inner (before all: someone coming in by the door appears outside it, on
  // the lawn, and starts inside, as today), here itself, else the nearest here within NEAR
  for (let i = 0; i < N; i++) if (here[i]) from[i] = i;
  for (const d of shell.doors) {
    const o = idx(d.outer[0], d.outer[1]),
      n = idx(d.inner[0], d.inner[1]);
    if (o >= 0 && n >= 0) from[o] = n;
  }
  // (a flood of at most NEAR steps from each cell nobody stands on: 25 cells at most, its queue made once)
  const seen = new Int32Array(N).fill(-1),
    q = new Int32Array(32);
  for (let i = 0; i < N; i++) {
    if (from[i] >= 0) continue;
    let head = 0,
      tail = 1,
      best = -1;
    q[0] = i;
    seen[i] = i;
    for (let d = 0; d < NEAR && best < 0 && head < tail; d++)
      for (const end = tail; head < end; head++) {
        const c = q[head],
          cx = c % w,
          cy = (c - cx) / w;
        (a[0] = cx + x0), (a[1] = cy + y0);
        for (let s = 0; s < 4; s++) {
          const nx = cx + SIDES[s][0],
            ny = cy + SIDES[s][1],
            n = ny * w + nx;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[n] === i) continue;
          (b[0] = nx + x0), (b[1] = ny + y0);
          if (!cross(a, b)) continue;
          seen[n] = i;
          q[tail++] = n;
          if (here[n] && (best < 0 || n < best)) best = n;
        }
      }
    from[i] = best;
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
    return i >= 0 && cheap[i] ? 1 : GRASS;
  };
  grid.start = (x, y) => {
    const fx = Math.floor(x),
      fy = Math.floor(y),
      i = idx(fx, fy),
      j = i >= 0 ? from[i] : -1;
    if (j >= 0) return [(j % w) + x0, Math.floor(j / w) + y0];
    if (landing) return [landing[0], landing[1]];
    return [Math.min(W - 1, Math.max(0, fx)), Math.min(H - 1, Math.max(0, fy))];
  };
  // (start's cell as its index in the grid, -1 when it is off the grid: allocates nothing; office-zones.js exitFor)
  grid.startIx = (x, y) => {
    const fx = Math.floor(x),
      fy = Math.floor(y),
      i = idx(fx, fy),
      j = i >= 0 ? from[i] : -1;
    if (j >= 0) return j;
    if (landing) return idx(landing[0], landing[1]);
    return idx(Math.min(W - 1, Math.max(0, fx)), Math.min(H - 1, Math.max(0, fy)));
  };
  return grid;
}

export const BuildGrid = { make, walk, keep, nav, GRASS, PERSON, DOG, BEAR, CRITTER, FLOOR, PAVED, WATER };
