// The walking grid (docs/specs/2026-11-20-island-builder-design.md §5.5): one byte of flags per cell over the island's
// box, the one source the walking sets of today's scene (BLOCK, LAWN_WALK...) are read from, in the order today's code
// filled them. Pure: no DOM, no canvas, no React.
//   BuildGrid.make(bounds)   an empty grid over { minX, maxX, minY, maxY } (max exclusive, as ISLAND.bounds)
//     grid.idx(x, y)         the cell's index in grid.flags, -1 outside the box
//     grid.has(k, f) / set(k, f) / clear(k, f)   by cell key 'x,y'
//     grid.keys(order, test) the keys of `order` (keys or { x, y } cells) whose flags pass test(flags), as a Set
//   BuildGrid.walk(grid, w)  fills it from a layout's parts (see there)
//   PERSON DOG BEAR CRITTER FLOOR PAVED WATER   the flags: who may stand on a cell, and what the cell is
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
// web/scene-legacy.js took off it), from:
//   floors     the document's floor runs: FLOOR, and PERSON until something stands there
//   island     the land: its lawn is PERSON but for the mountain, the pool under it and the lake (its bathing spots
//              stay); the lake and the pool are WATER, the garden paths PAVED
//   solid      the cells the items' masks take ('#'), in document order: no PERSON
//   blocks     { smoke, wc, houses, bears } (SMOKE, WC, DOG_HOUSES, BEARS): the smoking corner's trough, the
//              restroom's floor (FLOOR, PERSON only where WC walks), the dogs' houses; the polar bears' lawn and the
//              ring round it are taken off the people's after lawnAll is read, and are BEAR where the bears walk
//   off        cells nobody walks over while an event is on (taken last)
// Returns { lawnAll, lawn }: LAWN_WALK_ALL and LAWN_WALK, the lawn's cells in the island's order.
function walk(grid, { floors, island, solid, blocks, off = [] }) {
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
  const lawn = f => (f & (PERSON | FLOOR)) === PERSON;
  const lawnAll = grid.keys(island.list, lawn);
  for (const k of blocks.bears.keep) grid.clear(k, PERSON);
  for (const [x, y] of blocks.bears.zone) grid.set(x + ',' + y, BEAR);
  for (const k of off) grid.clear(k, PERSON);
  return { lawnAll, lawn: grid.keys(island.list, lawn) };
}

export const BuildGrid = { make, walk, PERSON, DOG, BEAR, CRITTER, FLOOR, PAVED, WATER };
