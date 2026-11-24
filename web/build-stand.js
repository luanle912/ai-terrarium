// Where people with no desk stand to work (docs/plans/2026-11-20-island-builder-gd2-plan.md, Task 5): a layout with
// fewer desks than people never sends anyone away. Pure: no DOM, no canvas, no React; the server can load it.
//   BuildStand.make(grid, { seats, spots, door, stairs, off, doors })  [{ tile, pt }]: built.places.stand
//     the office floor's cells people stand on (FLOOR and PERSON on the walking grid, web/build-grid.js), in (y, x)
//     order, but for the desks' seats, the idle spots (and a restroom spot's vanity), the EXIT door's cell and the one
//     just outside it, every door's inner and outer cell (`doors`, the shell's: FW3 B4), the stairs' cells and `off`
//     (keys: the restroom block's floor, nobody works in there). With no
//     floor at all: the lawn's cells people stand on within 6 cells of the door, nearest first, then (y, x). pt is the
//     cell's middle. Someone standing takes one by the groups' rules (web/office-rebuilt.js standGoal).
//   BuildStand.groups(stand)  [{ at: Int16Array(4), mid: [x, y] }]: built.places.groups (GĐ5 Q5), frozen, made once
//     per Built: the places cut into groups that stand and work together, in the list's order: every 2 × 2 block of
//     places nobody's group has yet (its top-left first in the list's order) is a group of four; then every pair side
//     by side (across first, then up and down) a group of two; the rest one each. `at` the group's places (indices
//     into stand, in the list's order, -1 past its size), `mid` the middle of its cells; the groups in the order of
//     their first place.
//   BuildStand.spare(grid, parts, stand, step)  the cells of those who find no place (FW3 B4; below)
//   BuildStand.spots(stand, groups)  { pt: [[x, y]], front: Uint8Array, group: Int16Array }: per place, where its
//     person stands (0.2 of a cell from the cell's middle toward the group's, on each axis that differs), whether they
//     face front (1: the back half of the group, by x + y then y, faces out toward the viewer; the front half faces
//     in; one alone faces front) and its group's index.
import { BuildGrid } from './build-grid.js';

const { FLOOR, PERSON } = BuildGrid,
  NEAR = 6;
const cellOf = p => Math.floor(p[0]) + ',' + Math.floor(p[1]);

// The cells nobody stands on to work (make, spare): the parts' cells as make says, and every door's two (FW3 B4).
function skipOf({ seats = [], spots = [], door = null, stairs = [], off = [], doors = [] } = {}) {
  const skip = new Set(off);
  for (const s of seats) skip.add(cellOf(s.tile));
  for (const s of spots) {
    skip.add(cellOf(s.tile));
    if (s.wash) skip.add(cellOf(s.wash.tile));
  }
  // the door's cell, and the one a person steps in from (0.9 of a tile outside it)
  if (door) skip.add(cellOf(door.tile)).add(cellOf(door.pt));
  // (every door of the shell: its inner and outer cell, the doorway people walk through, FW3 B4)
  for (const d of doors) skip.add(d.inner[0] + ',' + d.inner[1]).add(d.outer[0] + ',' + d.outer[1]);
  for (const s of stairs)
    for (let i = 0; i < s.len; i++) skip.add(s.side === 'east' ? s.x + ',' + (s.y + i) : s.x + i + ',' + s.y);
  return skip;
}

function make(grid, parts = {}) {
  const { door = null } = parts,
    skip = skipOf(parts);
  const { x0, y0, w, h, flags } = grid,
    floor = [],
    lawn = [];
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      const f = flags[(y - y0) * w + (x - x0)];
      if (!(f & PERSON) || skip.has(x + ',' + y)) continue;
      (f & FLOOR ? floor : lawn).push([x, y]);
    }
  let cells = floor;
  if (!floor.length && door) {
    const [dx, dy] = door.tile,
      far = c => Math.hypot(c[0] - dx, c[1] - dy);
    cells = lawn
      .filter(c => Math.abs(c[0] - dx) <= NEAR && Math.abs(c[1] - dy) <= NEAR)
      .sort((a, b) => far(a) - far(b) || a[1] - b[1] || a[0] - b[0]);
  }
  return cells.map(([x, y]) => ({ tile: [x, y], pt: [x + 0.5, y + 0.5] }));
}

// The groups (above): blocks of four, then pairs, then one each.
function groups(stand) {
  const n = stand.length,
    at = new Map(),
    taken = new Uint8Array(n),
    found = [];
  stand.forEach((s, i) => at.set(s.tile[0] + ',' + s.tile[1], i));
  const free = (x, y) => {
    const i = at.get(x + ',' + y);
    return i !== undefined && !taken[i] ? i : -1;
  };
  const take = list => {
    list.sort((a, b) => a - b);
    for (const i of list) taken[i] = 1;
    found.push(list);
  };
  for (let i = 0; i < n; i++) {
    if (taken[i]) continue;
    const [x, y] = stand[i].tile,
      r = free(x + 1, y),
      d = free(x, y + 1),
      rd = free(x + 1, y + 1);
    if (r >= 0 && d >= 0 && rd >= 0) take([i, r, d, rd]);
  }
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
  ])
    for (let i = 0; i < n; i++) {
      if (taken[i]) continue;
      const j = free(stand[i].tile[0] + dx, stand[i].tile[1] + dy);
      if (j >= 0) take([i, j]);
    }
  for (let i = 0; i < n; i++) if (!taken[i]) take([i]);
  found.sort((a, b) => a[0] - b[0]);
  return Object.freeze(
    found.map(list => {
      const g = new Int16Array(4).fill(-1);
      let mx = 0,
        my = 0;
      list.forEach((i, k) => {
        g[k] = i;
        mx += stand[i].tile[0] + 0.5;
        my += stand[i].tile[1] + 0.5;
      });
      return Object.freeze({ at: g, mid: Object.freeze([mx / list.length, my / list.length]) });
    }),
  );
}

const IN = 0.2;
function spots(stand, gs) {
  const n = stand.length,
    pt = new Array(n),
    front = new Uint8Array(n),
    group = new Int16Array(n).fill(-1);
  gs.forEach((g, gi) => {
    const list = [...g.at].filter(i => i >= 0),
      [mx, my] = g.mid;
    for (const i of list) {
      const [cx, cy] = stand[i].pt;
      pt[i] = Object.freeze([cx + IN * Math.sign(mx - cx), cy + IN * Math.sign(my - cy)]);
      group[i] = gi;
    }
    const depth = i => stand[i].tile[0] + stand[i].tile[1];
    const order = list.sort((a, b) => depth(a) - depth(b) || stand[a].tile[1] - stand[b].tile[1]);
    const back = Math.max(1, Math.floor(order.length / 2));
    order.forEach((i, k) => (front[i] = k < back ? 1 : 0));
  });
  return { pt, front, group };
}

// FW3 B4: where those who find no place stand, one a cell (web/office-rebuilt.js standSpill): every cell a person may
// stand on (grid's PERSON) that is no place (`stand`) and none make leaves out, nearest the places first in the steps
// people walk (step(a, b): the walking grid's canStep, review 9; a tie (y, x)); a cell no place reaches on foot is
// left out. No step given (a grid that has none): steps across the grid's box, 4 ways. No place at all: every such
// cell in (y, x) order. [[x, y]], made once per scene, only when someone spills.
const SIDES = [1, 0, -1, 0, 0, 1, 0, -1];
function spare(grid, parts, stand, step = null) {
  const skip = skipOf(parts),
    { x0, y0, w, h, flags, idx } = grid,
    N = w * h,
    far = new Int32Array(N).fill(-1),
    queue = new Int32Array(N),
    place = new Set(stand.map(p => p.tile[0] + ',' + p.tile[1])),
    a = [0, 0],
    b = [0, 0];
  let tail = 0;
  for (const p of stand) {
    const i = idx(p.tile[0], p.tile[1]);
    if (i >= 0 && far[i] < 0) (far[i] = 0), (queue[tail++] = i);
  }
  for (let head = 0; head < tail; head++) {
    const i = queue[head];
    a[0] = x0 + (i % w);
    a[1] = y0 + ((i / w) | 0);
    for (let s = 0; s < 8; s += 2) {
      b[0] = a[0] + SIDES[s];
      b[1] = a[1] + SIDES[s + 1];
      const j = idx(b[0], b[1]);
      if (j < 0 || far[j] >= 0 || (step && !step(a, b))) continue;
      far[j] = far[i] + 1;
      queue[tail++] = j;
    }
  }
  const all = !tail,
    out = [];
  for (let i = 0; i < N; i++) {
    const x = x0 + (i % w),
      y = y0 + ((i / w) | 0),
      k = x + ',' + y;
    if (!(flags[i] & PERSON) || skip.has(k) || place.has(k) || (!all && far[i] < 0)) continue;
    out.push([x, y, far[i]]);
  }
  out.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  return out.map(c => [c[0], c[1]]);
}

export const BuildStand = { make, groups, spots, spare };
