// The shell's runs as cells and edges and back (docs/plans/2026-11-20-island-builder-gd3-plan.md, Task 8): every edit
// of floors and walls (web/layout-ops-shell.js) opens the runs into one entry per cell or edge, changes those, and
// closes them again here, so a shape is written one way only. Pure: no DOM, no canvas, no catalogue.
//   cells(floors)  Map<'x,y', { st, c, lv }>: each floor cell (a later run over an earlier one wins)
//   floors(map)    the runs, by (y, x): cells next along x with the same st, c and lv in one run (at most
//                  LIMITS.RUN long); { y, x, n, st, lv } and c when it is not 0
//   edges(walls)   Map<'x,y,n' | 'x,y,w', { k, st, c, open }>: each wall edge (a later run over an earlier one wins);
//                  st undefined when the run has none, c 0 by default, open 'door' or undefined
//   walls(map)     the runs: edges next along their line with the same k, st, c, none a door, in one run (at most
//                  LIMITS.RUN long); a door edge is always a run of its own (n 1). The runs come in the order their
//                  edges first stand in the map, so an edit that changes some edges leaves the others' runs where they
//                  were (the default's walls are their own runs: walls(edges(w)) is w); { e, n, k } and st, c (not 0),
//                  open when there
// Both ways are linear in the cells or edges (floors sorts the cells once).
import { LayoutSchema } from './layout-schema.js';

const { RUN } = LayoutSchema.LIMITS;

function cells(floors) {
  const m = new Map();
  for (const f of floors || []) {
    const v = { st: f.st, c: f.c | 0, lv: f.lv === 1 ? 1 : 0 };
    for (let k = 0; k < f.n; k++) m.set(`${f.x + k},${f.y}`, v);
  }
  return m;
}

function floors(map) {
  const all = [];
  for (const [key, v] of map) {
    const i = key.indexOf(',');
    all.push([+key.slice(i + 1), +key.slice(0, i), v]);
  }
  all.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out = [];
  let last = null;
  for (const [y, x, v] of all) {
    if (last && last.y === y && last.x + last.n === x && last.n < RUN && same(last, v)) {
      last.n++;
      continue;
    }
    last = { y, x, n: 1, st: v.st, lv: v.lv };
    if (v.c) last.c = v.c;
    out.push(last);
  }
  return out;
}
const same = (r, v) => r.st === v.st && (r.c | 0) === (v.c | 0) && r.lv === v.lv;

function edges(walls) {
  const m = new Map();
  for (const w of walls || []) {
    const p = w.e.split(','),
      x = +p[0],
      y = +p[1],
      v = { k: w.k, st: w.st, c: w.c | 0, open: w.open === 'door' ? 'door' : undefined };
    for (let k = 0; k < w.n; k++) m.set(p[2] === 'n' ? `${x + k},${y},n` : `${x},${y + k},w`, v);
  }
  return m;
}

const alike = (a, b) => a.k === b.k && a.st === b.st && (a.c | 0) === (b.c | 0) && !a.open && !b.open;
function walls(map) {
  const out = [],
    done = new Set();
  for (const [key, v] of map) {
    if (done.has(key)) continue;
    const p = key.split(','),
      x = +p[0],
      y = +p[1],
      side = p[2],
      at = i => (side === 'n' ? `${x + i},${y},n` : `${x},${y + i},w`),
      joins = i => {
        const o = map.get(at(i));
        return o !== undefined && !done.has(at(i)) && alike(o, v);
      };
    let a = 0,
      b = 1;
    if (!v.open) {
      while (joins(a - 1)) a--;
      while (joins(b)) b++;
    }
    for (let i = a; i < b; i++) done.add(at(i));
    for (let i = a; i < b; i += RUN) {
      const r = { e: at(i), n: Math.min(RUN, b - i), k: v.k };
      if (v.st !== undefined) r.st = v.st;
      if (v.c) r.c = v.c;
      if (v.open) r.open = v.open;
      out.push(r);
    }
  }
  return out;
}

export const LayoutRuns = { cells, floors, edges, walls };
