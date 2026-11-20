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
//   The flood starts (phase 2) on the cell just outside the EXIT door (⌊DOOR.pt⌋, where people step in from) and on
//   every cell of every flight of stairs (STAIRS): the ways onto the office floor from the lawn. Four ways, by
//   grid.canStep only.
//   LayoutReach.ok(built, reach, cell)  whether a cell [x, y] was reached the way a target is (above)
//   LayoutReach.seeds(built)            the cells the flood starts on
import { BuildGrid } from './build-grid.js';

const { FLOOR } = BuildGrid;
const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

// The seeds stay walkable: fit.overlap (web/layout-rules.js) keeps a door's cells, both sides of its edge, clear of
// anything solid, and the stairs' cells are the stairs items' own (no other item's '#' on them).
function seeds(built) {
  const L = built.legacy,
    out = [[Math.floor(L.DOOR.pt[0]), Math.floor(L.DOOR.pt[1])]];
  for (const s of L.STAIRS)
    for (let i = 0; i < s.len; i++) out.push(s.side === 'east' ? [s.x, s.y + i] : [s.x + i, s.y]);
  return out;
}

function flood(grid, starts) {
  const { x0, y0, w, h, idx } = grid,
    seen = new Uint8Array(w * h),
    queue = new Int32Array(w * h);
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
      if (j < 0 || seen[j] || !grid.canStep(a, b)) continue;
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

function targets(built, seen) {
  const g = built.grid,
    out = [];
  for (const s of built.seats) {
    const cell = [s.tile[0], s.tile[1]];
    out.push({ kind: 'seat', id: s.item, key: 'seat:' + s.key, cell, ok: reached(g, seen, cell) });
  }
  for (const { it, def } of built.items)
    if (def.id.startsWith('door.') && typeof it.at === 'string') {
      const cell = doorCell(g, it.at);
      out.push({ kind: 'door', id: it.id, key: 'door:' + it.id, cell, ok: reached(g, seen, cell) });
    }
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

function of(built) {
  const seen = flood(built.grid, seeds(built));
  return { seen, targets: targets(built, seen) };
}

const ok = (built, reach, cell) => reached(built.grid, reach.seen, cell);

export const LayoutReach = { of, ok, seeds };
