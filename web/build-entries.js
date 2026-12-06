// The way each desk's owner comes in (docs/plans/2026-11-20-island-builder-gd3-plan.md, Task 10): the door of the
// desk's building whose route to the seat is the shortest. Pure: no DOM, no canvas, no React; once per build, never per
// frame.
//   BuildEntries.make(shell, grid, desks) -> Int16Array, one per desk (desks [{ gx, gy }], built.desks' order): the
//     index in shell.doors of the door whose inner cell has the shortest route to the desk's seat ([gx, gy + 1]), -1
//     when no door of the seat's building reaches it (or the seat is on no building's floor). One flood per door
//     (O(doors x cells), doors <= 17), from its inner cell over the cells of its own building only (a door is the way
//     into its building: a route out over the lawn and in by another way is that way's, the stairs'), by the very
//     steps people walk by (grid.canStep, web/build-grid.js); the seat is a route's goal (stood on, or stepped onto as
//     the goal). Ties go to the first door in shell.doors' order. A door between two rooms of one building (its outer
//     cell on that building's floor too) is no way in.
//   BuildEntries.foot(shell, b, cell) -> { tile, pt } | null: the foot of the flight of stairs of building b
//     nearest `cell` (Manhattan, to the foot): tile the flight's cell (where the route starts), pt the middle of the
//     cell below it (where a person steps onto it from); null when b has no stairs
import { deskCellX, deskCellY } from './desk-at.js';

const SIDES = [1, 0, -1, 0, 0, 1, 0, -1];

function make(shell, grid, desks) {
  const { x0, y0, w, h, idx } = grid,
    N = w * h,
    n = desks.length,
    out = new Int16Array(n).fill(-1),
    best = new Int32Array(n).fill(0x7fffffff),
    seat = new Int32Array(n),
    bldOf = new Int16Array(n),
    dist = new Int32Array(N),
    queue = new Int32Array(N),
    a = [0, 0],
    b = [0, 0],
    to = [0, 0];
  for (let k = 0; k < n; k++) {
    // (the seat's cell: the row in front, the column beside a flipped desk: web/desk-at.js)
    const i = idx(deskCellX(desks[k], 0, 1), deskCellY(desks[k], 0, 1));
    seat[k] = i;
    bldOf[k] = i >= 0 ? shell.bld[i] : -1;
  }
  for (let e = 0; e < shell.doors.length; e++) {
    const d = shell.doors[e],
      own = d.bld,
      start = idx(d.inner[0], d.inner[1]),
      o = idx(d.outer[0], d.outer[1]);
    // (a door between two rooms of one building is no way in)
    if (own < 0 || start < 0 || (o >= 0 && shell.bld[o] === own)) continue;
    let any = false;
    for (let k = 0; k < n; k++) if (bldOf[k] === own) any = true;
    if (!any) continue;
    dist.fill(-1);
    dist[start] = 0;
    queue[0] = start;
    let head = 0,
      tail = 1;
    while (head < tail) {
      const i = queue[head++];
      a[0] = x0 + (i % w);
      a[1] = y0 + ((i / w) | 0);
      for (let s = 0; s < 8; s += 2) {
        b[0] = a[0] + SIDES[s];
        b[1] = a[1] + SIDES[s + 1];
        const j = idx(b[0], b[1]);
        if (j < 0 || dist[j] >= 0 || shell.bld[j] !== own || !grid.canStep(a, b)) continue;
        dist[j] = dist[i] + 1;
        queue[tail++] = j;
      }
    }
    for (let k = 0; k < n; k++) {
      const i = seat[k];
      if (bldOf[k] !== own) continue;
      let far = dist[i];
      if (far < 0) {
        // the seat as a route's goal: a step onto it from a cell the flood stood on
        to[0] = b[0] = x0 + (i % w);
        to[1] = b[1] = y0 + ((i / w) | 0);
        for (let s = 0; s < 8; s += 2) {
          a[0] = b[0] - SIDES[s];
          a[1] = b[1] - SIDES[s + 1];
          const j = idx(a[0], a[1]);
          if (j >= 0 && dist[j] >= 0 && (far < 0 || dist[j] + 1 < far) && grid.canStep(a, b, to)) far = dist[j] + 1;
        }
      }
      if (far >= 0 && far < best[k]) (best[k] = far), (out[k] = e);
    }
  }
  return out;
}

function foot(shell, b, cell) {
  if (b < 0 || !shell.buildings[b]) return null;
  const ids = shell.buildings[b].stairs;
  let got = null,
    near = Infinity;
  for (const s of shell.stairs) {
    if (!ids.includes(s.id)) continue;
    for (let i = 0; i < s.len; i++) {
      const [x, y] = s.side === 'east' ? [s.x, s.y + i] : [s.x + i, s.y],
        [fx, fy] = s.side === 'east' ? [x + 1, y] : [x, y + 1],
        far = Math.abs(fx - cell[0]) + Math.abs(fy - cell[1]);
      if (far < near) (near = far), (got = { tile: [x, y], pt: [fx + 0.5, fy + 0.5] });
    }
  }
  return got;
}

export const BuildEntries = { make, foot };
