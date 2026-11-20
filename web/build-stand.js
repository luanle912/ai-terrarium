// Where people with no desk stand to work (docs/plans/2026-11-20-island-builder-gd2-plan.md, Task 5): a layout with
// fewer desks than people never sends anyone away. Pure: no DOM, no canvas, no React; the server can load it.
//   BuildStand.make(grid, { seats, spots, door, stairs, off })  [{ tile, pt }]: built.places.stand
//     the office floor's cells people stand on (FLOOR and PERSON on the walking grid, web/build-grid.js), in (y, x)
//     order, but for the desks' seats, the idle spots (and a restroom spot's vanity), the EXIT door's cell and the one
//     just outside it, the stairs' cells and `off` (keys: the restroom block's floor, nobody works in there). With no
//     floor at all: the lawn's cells people stand on within 6 cells of the door, nearest first, then (y, x). pt is the
//     cell's middle. Someone standing takes the first one nobody else holds (web/office-rebuilt.js).
import { BuildGrid } from './build-grid.js';

const { FLOOR, PERSON } = BuildGrid,
  NEAR = 6;
const cellOf = p => Math.floor(p[0]) + ',' + Math.floor(p[1]);

function make(grid, { seats = [], spots = [], door = null, stairs = [], off = [] } = {}) {
  const skip = new Set(off);
  for (const s of seats) skip.add(cellOf(s.tile));
  for (const s of spots) {
    skip.add(cellOf(s.tile));
    if (s.wash) skip.add(cellOf(s.wash.tile));
  }
  // the door's cell, and the one a person steps in from (0.9 of a tile outside it)
  if (door) skip.add(cellOf(door.tile)).add(cellOf(door.pt));
  for (const s of stairs)
    for (let i = 0; i < s.len; i++) skip.add(s.side === 'east' ? s.x + ',' + (s.y + i) : s.x + i + ',' + s.y);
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

export const BuildStand = { make };
