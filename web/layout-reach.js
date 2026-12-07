// What people can walk to on a built layout (docs/specs/2026-11-20-island-builder-design.md §7.3): one flood from
// where people come onto the island, over the very steps they walk by (built.grid.canStep, web/build-grid.js), so
// "reachable" here is "a route exists" for bfs. Pure: no DOM, no canvas, no React; the server loads it (Node 18).
//   LayoutReach.of(built)  { seen, targets }, worked out whole each time (O(cells + items), nothing kept):
//     seen     Uint8Array over built.grid (grid.idx): 1 where the flood stood
//     targets  [{ kind, id, key, cell, ok }] what must stay reachable:
//                seat  each desk's seat cell (built.seats; id the desk's item, key the seat's key)
//                door  each door item's inner cell: of the two cells beside its edge the one on the floor
//                wc    the restroom's way in: its walk cells (WC.walk) that a step from outside the block reaches
//                      (from the lobby, the pantry's floor); ok when any one is (id the restroom's item); none when
//                      the document has no restroom
//              ok: the flood stood on the cell, or stepped next to it and may step onto it as a route's goal (a
//              seat is a goal nobody stands on, grid.canStep(a, b, to))
//   The flood starts where people appear (GĐ3 Task 9, spec 7.3): the island's landing (built.landing), every cell of
//   every flight of stairs (STAIRS), and the inner cell of every door (people appear at a door and start inside).
//   Four ways, by grid.canStep only. It runs in two parts over one seen: from the landing and the stairs first,
//   where a door is a target (a way out people walk to: the doors' targets are read then, so a door shut in by what
//   stands round it is still cut, and seeding it does not reach it), then on from the doors' inner cells, for the
//   seats and the restroom. A door of a raised building no flight climbs to is no target: nobody walks to it from
//   the lawn by design (building.stairs, pending, says what is missing)
//   LayoutReach.ok(built, reach, cell)  whether a cell [x, y] was reached the way a target is (above)
//   LayoutReach.seeds(built)            the cells the flood starts on: the landing, the doors' inner cells, the stairs
//   LayoutReach.cached(built)           of(built), once per build (kept weakly): the editor's check of the next edit
//                                       and the ghost compare with it
//   LayoutReach.ghost(built, it, def, ids)  [[x, y]] what a new piece `it` would cut, as check() after its build
//                                       would say reach.cut (GĐ4a fix wave, G9: the ghost was green, the click
//                                       refused): a target reached on the build and not with the piece's solid cells
//                                       taken ('#' and the holes of its box, as the build blocks them; a lake's water
//                                       but its bathing cells, a mountain's rock, pool and shadow but its walkable
//                                       cells), and the piece's own seats no one reaches; [] for a piece that blocks
//                                       nothing and has no seat (no flood). ids (GĐ4b Task 4, G9 for a move): the
//                                       items being moved (it.id and what rides it): their solid cells where they
//                                       stand now are free first (a cell nothing else takes, on a floor or the land),
//                                       and their own targets (a moved desk's seats) are not compared. One flood per
//                                       call: the ghost asks it when the hovered cell changes, never per mouse move
//   LayoutReach.ghostMany(built, list, ids)  the same for a group moved together (list [{ it, def }] each where it
//                                       would stand): one flood, every new cell taken, every old one of ids free
import { BuildGrid } from './build-grid.js';
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import { BuildSpots } from './build-spots.js';
import { SceneryStamp } from './scenery-stamp.js';

const { FLOOR } = BuildGrid;
const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

// The seeds stay walkable: fit.overlap (web/layout-rules.js) keeps a door's cells, both sides of its edge, clear of
// anything solid, and the stairs' cells are the stairs items' own (no other item's '#' on them).
// (a scene with no landing of its own, adopted from elsewhere: the cell outside its way in, ⌊DOOR.pt⌋)
const landingOf = built => built.landing || built.legacy.DOOR.pt.map(Math.floor);
function stairCells(built) {
  const out = [];
  for (const s of built.legacy.STAIRS)
    for (let i = 0; i < s.len; i++) out.push(s.side === 'east' ? [s.x, s.y + i] : [s.x + i, s.y]);
  return out;
}
const doorCells = built => (built.shell ? built.shell.doors.map(d => [d.inner[0], d.inner[1]]) : []);
function seeds(built) {
  const [x, y] = landingOf(built);
  return [[x, y], ...doorCells(built), ...stairCells(built)];
}

// From starts over grid, on from seen (a flood before: every cell in it has been stepped out of already); a cell
// block marks is never stepped on; one open marks may be stepped onto wherever the edge between lets a step cross
// (grid.canStep with the cell as its goal: what stood there has gone).
function flood(grid, starts, seen = new Uint8Array(grid.w * grid.h), block = null, open = null) {
  const { x0, y0, w, idx } = grid,
    queue = new Int32Array(seen.length);
  let head = 0,
    tail = 0;
  for (const [x, y] of starts) {
    const i = idx(x, y);
    if (i >= 0 && !seen[i]) (seen[i] = 1), (queue[tail++] = i);
  }
  // one pair of cells, reused: canStep keeps neither
  const a = [0, 0],
    b = [0, 0];
  while (head < tail) {
    const i = queue[head++];
    a[0] = x0 + (i % w);
    a[1] = y0 + ((i / w) | 0);
    for (let s = 0; s < 4; s++) {
      b[0] = a[0] + SIDES[s][0];
      b[1] = a[1] + SIDES[s][1];
      const j = idx(b[0], b[1]);
      if (j < 0 || seen[j] || (block && block[j])) continue;
      if (!grid.canStep(a, b) && !(open && open[j] && grid.canStep(a, b, b))) continue;
      seen[j] = 1;
      queue[tail++] = j;
    }
  }
  return seen;
}

// Reached as a route's goal: stood on, or a step onto it from a cell stood on.
function reached(grid, seen, cell) {
  const i = grid.idx(cell[0], cell[1]);
  if (i < 0) return false;
  if (seen[i]) return true;
  for (const [dx, dy] of SIDES) {
    const n = [cell[0] - dx, cell[1] - dy],
      j = grid.idx(n[0], n[1]);
    if (j >= 0 && seen[j] && grid.canStep(n, cell, cell)) return true;
  }
  return false;
}

// The inner cell of a door on edge 'x,y,n' | 'x,y,w': the one of the two beside it on the floor (the grid's FLOOR
// flag), else (x, y).
function doorCell(grid, at) {
  const [x, y, side] = at.split(','),
    X = +x,
    Y = +y,
    out = side === 'n' ? [X, Y - 1] : [X - 1, Y],
    floor = (cx, cy) => {
      const i = grid.idx(cx, cy);
      return i >= 0 && (grid.flags[i] & FLOOR) !== 0;
    };
  return !floor(X, Y) && floor(out[0], out[1]) ? out : [X, Y];
}

// The targets; doors: the door targets read off the first part of the flood (above).
function targets(built, seen, doors) {
  const g = built.grid,
    out = [];
  for (const s of built.seats) {
    const cell = [s.tile[0], s.tile[1]];
    out.push({ kind: 'seat', id: s.item, key: 'seat:' + s.key, cell, ok: reached(g, seen, cell) });
  }
  out.push(...doors);
  // the restroom's way in: only when the document has a restroom (a build without one has the land's standing in)
  const WC = built.legacy.WC,
    wc = built.items.find(p => p.def.id === 'block.restroom'),
    ways = [];
  for (const k of (wc && WC && WC.walk) || []) {
    const [x, y] = k.split(',').map(Number);
    const n = [0, 0];
    for (const [dx, dy] of SIDES) {
      (n[0] = x + dx), (n[1] = y + dy);
      if (!WC.floorSet.has(n[0] + ',' + n[1]) && g.canStep(n, [x, y], [x, y])) {
        ways.push([x, y]);
        break;
      }
    }
  }
  if (ways.length) {
    const hit = ways.find(c => reached(g, seen, c));
    out.push({ kind: 'wc', id: wc.it.id, key: 'wc:' + wc.it.id, cell: hit || ways[0], ok: !!hit });
  }
  return out;
}

// The doors as targets on the flood so far (above).
function doorTargets(built, seen) {
  const g = built.grid,
    sh = built.shell,
    out = [];
  for (const { it, def } of built.items)
    if (def.id.startsWith('door.') && typeof it.at === 'string') {
      const d = sh && sh.doors.find(q => q.id === it.id),
        b = d && d.bld >= 0 ? sh.buildings[d.bld] : null;
      if (b && b.lv === 1 && !b.stairs.length) continue;
      const cell = doorCell(g, it.at);
      out.push({ kind: 'door', id: it.id, key: 'door:' + it.id, cell, ok: reached(g, seen, cell) });
    }
  return out;
}

function of(built, block = null, open = null) {
  const g = built.grid,
    seen = flood(g, [landingOf(built), ...stairCells(built)], undefined, block, open),
    doors = doorTargets(built, seen);
  flood(g, doorCells(built), seen, block, open);
  return { seen, targets: targets(built, seen, doors) };
}

const ok = (built, reach, cell) => reached(built.grid, reach.seen, cell);

const KEPT = new WeakMap();
function cached(built) {
  let r = KEPT.get(built);
  if (!r) KEPT.set(built, (r = of(built)));
  return r;
}
// the blocks of web/layout-build.js solidOf: what draws itself (the restroom, the smoking corner, a kennel, the igloo)
// has its own logic and is left out here
const OWN = new Set(['block.restroom', 'block.smoking', 'block.kennel', 'igloo']);
const NO_CELLS = Object.freeze([]);
// The cells an item takes from people, relative to its anchor, made once per definition and flip: '#' and the holes of
// its box (an L's corner, blocked as the build does); a lake's water but its bathing cells; a mountain's rock, pool
// and shadow but its walkable cells (web/build-grid.js walk).
const SOLID = new Map();
function solidOf(def, r) {
  const k = def.id + '|' + r;
  let out = SOLID.get(k);
  if (out) return out;
  out = NO_CELLS;
  const S = def.layer === 'scenery' ? SceneryStamp.of(def.id) : null;
  if (S && S.kind === 'lake')
    out = S.cells.filter(([a, b]) => !S.baths.some(([c, d]) => a === c && b === d)).map(q => [q[0], q[1]]);
  else if (S && S.kind === 'mountain') out = [...S.cells, ...S.pool, ...S.clear].map(q => [q[0], q[1]]);
  else if (def.block === 'mask' && def.layer !== 'scenery' && !OWN.has(def.id)) {
    const { w, h, cells } = Catalog.footprint(def, r),
      inMask = new Uint8Array(w * h);
    out = [];
    for (const [dx, dy, ch] of cells) {
      inMask[dy * w + dx] = 1;
      if (ch === '#') out.push([dx, dy]);
    }
    if (!def.parts && def.holes !== 'front' && Catalog.parts(def, r))
      for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) if (!inMask[dy * w + dx]) out.push([dx, dy]);
  }
  SOLID.set(k, out);
  return out;
}
const standing = it => !it.hide && !it.at && !it.on && Number.isInteger(it.x) && Number.isInteger(it.y);
// Into a (over the grid) v more on each solid cell of `it`.
function solidInto(g, a, it, def, v) {
  for (const [dx, dy] of solidOf(def, Rot.of(it, def))) {
    const i = g.idx(it.x + dx, it.y + dy);
    if (i >= 0) a[i] += v;
  }
}
// Per build: how many items take each cell, the land's cells, and a scratch count (zero between calls).
const TAKEN = new WeakMap();
function takenOf(built) {
  let t = TAKEN.get(built);
  if (t) return t;
  const g = built.grid,
    n = new Uint8Array(g.w * g.h),
    land = new Uint8Array(g.w * g.h);
  for (const { it, def } of built.items) if (standing(it)) solidInto(g, n, it, def, 1);
  for (const c of built.island.list) {
    const i = g.idx(c.x, c.y);
    if (i >= 0) land[i] = 1;
  }
  TAKEN.set(built, (t = { n, land, own: new Uint8Array(g.w * g.h) }));
  return t;
}
// The cells the items ids free where they stand: those no other item takes, on a floor or the land (their own cells
// only are looked at: no pass over the grid).
function freed(built, ids) {
  const g = built.grid,
    { n, land, own } = takenOf(built),
    open = new Uint8Array(g.w * g.h),
    at = [];
  for (const id of ids) {
    const p = built.byId.get(id);
    if (!p || !standing(p.it)) continue;
    for (const [dx, dy] of solidOf(p.def, Rot.of(p.it, p.def))) {
      const i = g.idx(p.it.x + dx, p.it.y + dy);
      if (i >= 0) own[i]++, at.push(i);
    }
  }
  for (const i of at) if (n[i] <= own[i] && (land[i] || (g.flags[i] & FLOOR) !== 0)) open[i] = 1;
  for (const i of at) own[i] = 0;
  return open;
}
const ghost = (built, it, def, ids = null) => ghostMany(built, [{ it, def }], ids);
// A group of pieces at once (list [{ it, def }] where each would stand; ids every item being moved, what rides and
// stands on them too): their old cells free, all their new ones taken, their own targets left out, one flood.
function ghostMany(built, list, ids = null) {
  const g = built.grid;
  let block = null,
    seats = [];
  for (const { it, def } of list) {
    if (solidOf(def, Rot.of(it, def)).length) solidInto(g, (block ??= new Uint8Array(g.w * g.h)), it, def, 1);
    if (def.seats && def.seats.length) seats = seats.concat(BuildSpots.seats([{ it, def }]));
  }
  if (!block && !seats.length) return [];
  const base = cached(built),
    moved = !!ids && ids.length > 0,
    now = block || moved ? of(built, block, moved ? freed(built, ids) : null) : base,
    out = [];
  if (block || moved)
    for (let k = 0; k < now.targets.length; k++)
      if (base.targets[k].ok && !now.targets[k].ok && !(moved && ids.includes(now.targets[k].id)))
        out.push(now.targets[k].cell);
  for (const s of seats) if (!reached(g, now.seen, s.tile)) out.push([s.tile[0], s.tile[1]]);
  return out;
}

export const LayoutReach = { of, ok, seeds, cached, ghost, ghostMany };
