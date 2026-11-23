// The zones from any walls (docs/plans/2026-11-20-island-builder-gd3-plan.md, Task 2): the floor's regions the walls
// close off, the work zones (a desk's seat in them) first. Pure (no DOM, canvas, React; the server can load it); once
// per build from the shell (web/build-shell.js), never per frame.
//   BuildZones.make({ shell, grid, desks, seeds }) -> { zones, zoneAt, cellZone, work, issues }
//     shell   the build's shell (its levels, building numbers, styles and edge bits)
//     grid    the walking grid (web/build-grid.js): cellZone and a zone's cells are by grid.idx
//     desks   [{ id, seats: [[x, y]] }] in built.desks' order: a zone holding a seat's cell is a work zone
//     seeds   the document's zones ([{ cell: [x, y], project }])
//   1. An edge is shut when it has a wall, a low wall, a planter or a door (BuildShell.E). Along each line (each row of
//      n edges, each column of w edges) a run of at most GAP open edges between floor cells with a wall right at both
//      its ends (a shut edge on the line, or one across it at that point: a corner), one of them on the line, is shut
//      too (the zones' own `gap` bits, not the shell's); a run up to the floor's edge is not one (gapsOf).
//   2. The zones are the 4-connected floor cells across edges not shut, seeded in (y, x) order; a zone holding a seat
//      is a work zone (desks the ids in desks' order). Work zones come first by (y0, x0) of their box, then the others
//      by their first cell.
//   3. A seed's project goes to the work zone its cell is in, the first seed there winning; any other seed is an
//      issue { code: 'zone.seed', id: null, cells: [cell] }.
//   zoneAt(x, y)  the zone's index, -1 off the floor; cellZone the same by grid.idx (Int16Array)
//   Zone = { i, bld, cells, x0, y0, x1, y1, desks, work, seed, label, runs, wood, project }: cells the grid indices
//     (sorted), the box x1, y1 past the last cell, seed its first cell, label the point its name is written at
//     ([x0 + ⌊w/2⌋ − 0.88, y0 + h/2], else the middle of the zone's cell nearest it: Manhattan, ties by (y, x)),
//     runs (y, xa, xb) each row's runs of cells (xb past the last), wood every cell 'wood-light'
//   BuildZones.relabel(zones, cellZone, grid, taken)  a work zone's label on a cell taken(x, y) (a desk's) moved to
//     a free one (below); the build calls it once the walking grid is made
//   BuildZones.assign(zones, seeds) -> Zone[]  a shallow copy of each zone with the projects of `seeds` set again
//     (nothing flooded again; for carryZones)
//   BuildZones.reseed(zones, seeds) -> { zones, issues }: the same, with the zone.seed issues make() would give
//   BuildZones.legacy({ zones, cellZone, work }, shell, grid) -> { ZONES, cellZone, SEGS, box }: today's
//     names for the readers not moved yet: ZONES the work zones' { zx, zy }; cellZone a work zone's index, ZONES.length
//     (the pantry) in a zone with no desk whose floor is not all wood-light (today's pantry: its tiles and planks),
//     else -1; SEGS the low
//     walls' and the planters' edges ({ zi, v, X, y } upright, { zi, v, Y, x } across) as today: zi the work zone on
//     either side (the -x / -y one first), a planter's ZONES.length, by zi, upright first, along each line; box the
//     grid's { x0, y0, w, h } cellZone is over
import { Catalog } from './catalog.js';
import { BuildShell } from './build-shell.js';

const { WALL, LOW, PLANTER, DOOR } = BuildShell.E;
const SHUT = WALL | LOW | PLANTER | DOOR,
  GAP = 2,
  WOOD = Catalog.FLOOR_STYLES.indexOf('wood-light') + 1;

// The gaps along every line: bit 1 an n edge, bit 2 a w edge, by grid.idx. A run of open edges between floor cells ends
// in a wall at a point when the next edge on the line is shut, or an edge across the line at that point is (a corner:
// the n line's point (x, y) meets w edges (x, y) and (x, y - 1), the w line's n edges (x, y) and (x - 1, y)). It is a
// gap when it is at most GAP long, both its ends are walls and one of them is on its own line (two walls across, a
// corridor between parallel walls, are no gap).
function gapsOf(shell, w, h) {
  const { level, edgeN, edgeW } = shell,
    gap = new Uint8Array(w * h);
  // one line: cell of edge k at + k * by; across, back: the edges across it at point k are cells i and i - back
  const line = (at, by, len, edges, inner, bit, across, back) => {
    let run = 0,
      fromLine = false,
      walled = false;
    for (let k = 0; k <= len; k++) {
      const i = at + k * by,
        shut = k < len && (edges[i] & SHUT) !== 0,
        open = k < len && !shut && inner(i),
        corner = k < len && ((across[i] & SHUT) !== 0 || (back > 0 && (across[i - back] & SHUT) !== 0));
      if (run > 0 && (!open || corner)) {
        if (walled && run <= GAP && (shut || corner) && (fromLine || shut))
          for (let j = 1; j <= run; j++) gap[i - j * by] |= bit;
        run = 0;
      }
      if (!open) continue;
      if (run === 0) {
        fromLine = k > 0 && (edges[i - by] & SHUT) !== 0;
        walled = fromLine || corner;
      }
      run++;
    }
  };
  const innerN = i => i >= w && level[i] >= 0 && level[i - w] >= 0,
    innerW = i => i % w > 0 && level[i] >= 0 && level[i - 1] >= 0;
  for (let v = 0; v < h; v++) line(v * w, 1, w, edgeN, innerN, 1, edgeW, v > 0 ? w : 0);
  for (let u = 0; u < w; u++) line(u, w, h, edgeW, innerW, 2, edgeN, u > 0 ? 1 : 0);
  return gap;
}

function make({ shell, grid, desks = [], seeds = [] }) {
  const { x0, y0, w, h } = grid,
    N = w * h,
    { level, edgeN, edgeW } = shell;
  const gap = gapsOf(shell, w, h),
    openN = i => !(edgeN[i] & SHUT) && !(gap[i] & 1),
    openW = i => !(edgeW[i] & SHUT) && !(gap[i] & 2);
  // 2. the flood: zone k's cells are queue[from[k] .. from[k + 1])
  const raw = new Int16Array(N).fill(-1),
    queue = new Int32Array(N),
    from = [0];
  let tail = 0;
  const step = (j, k) => {
    if (level[j] < 0 || raw[j] >= 0) return;
    raw[j] = k;
    queue[tail++] = j;
  };
  for (let s = 0; s < N; s++) {
    if (level[s] < 0 || raw[s] >= 0) continue;
    const k = from.length - 1;
    let head = tail;
    raw[s] = k;
    queue[tail++] = s;
    while (head < tail) {
      const i = queue[head++],
        cx = i % w;
      if (cx > 0 && openW(i)) step(i - 1, k);
      if (cx < w - 1 && openW(i + 1)) step(i + 1, k);
      if (i >= w && openN(i)) step(i - w, k);
      if (i + w < N && openN(i + w)) step(i + w, k);
    }
    from.push(tail);
  }
  const n = from.length - 1,
    parts = [];
  for (let k = 0; k < n; k++) {
    const cells = queue.slice(from[k], from[k + 1]).sort();
    let bx0 = w,
      by0 = h,
      bx1 = 0,
      by1 = 0,
      wood = true,
      rn = 0;
    for (let c = 0; c < cells.length; c++) {
      const i = cells[c],
        cx = i % w,
        cy = (i - cx) / w;
      if (cx < bx0) bx0 = cx;
      if (cx >= bx1) bx1 = cx + 1;
      if (cy < by0) by0 = cy;
      by1 = cy + 1;
      if (shell.style[i] !== WOOD) wood = false;
      if (c === 0 || cells[c - 1] !== i - 1 || cx === 0) rn++;
    }
    const runs = new Int16Array(rn * 3);
    for (let c = 0, r = -1; c < cells.length; c++) {
      const i = cells[c],
        cx = i % w;
      if (c === 0 || cells[c - 1] !== i - 1 || cx === 0) {
        r++;
        runs[r * 3] = (i - cx) / w + y0;
        runs[r * 3 + 1] = cx + x0;
      }
      runs[r * 3 + 2] = cx + x0 + 1;
    }
    const first = cells[0],
      fx = first % w;
    parts.push({
      ...{ i: -1, bld: shell.bld[first], cells, x0: bx0 + x0, y0: by0 + y0, x1: bx1 + x0, y1: by1 + y0 },
      ...{ desks: [], work: false, seed: [fx + x0, (first - fx) / w + y0], label: null, runs, wood, project: null },
    });
  }
  for (const d of desks)
    for (const [sx, sy] of d.seats || []) {
      const i = grid.idx(sx, sy),
        k = i >= 0 ? raw[i] : -1;
      if (k < 0) continue;
      const z = parts[k];
      z.work = true;
      if (!z.desks.includes(d.id)) z.desks.push(d.id);
    }
  // the order: work zones by (y0, x0), the rest by first cell (the flood's order)
  const before = (a, b) => b.work - a.work || (a.work && (a.y0 - b.y0 || a.x0 - b.x0)),
    order = parts.map((z, k) => k).sort((ka, kb) => before(parts[ka], parts[kb]) || ka - kb);
  const rank = new Int16Array(n),
    zones = order.map((k, i) => {
      rank[k] = i;
      parts[k].i = i;
      return parts[k];
    });
  const cellZone = new Int16Array(N).fill(-1);
  for (let i = 0; i < N; i++) if (raw[i] >= 0) cellZone[i] = rank[raw[i]];
  for (const z of zones) z.label = labelOf(z, cellZone, grid);
  const zoneAt = (x, y) => {
    const i = grid.idx(Math.floor(x), Math.floor(y));
    return i < 0 ? -1 : cellZone[i];
  };
  const issues = seedInto(zones, seeds, ([x, y]) => zoneAt(x, y));
  return { zones, zoneAt, cellZone, work: zones.filter(z => z.work).length, issues };
}

// The point a zone's name is written at (above).
function labelOf(z, cellZone, { x0, y0, w, idx }) {
  const lx = z.x0 + Math.floor((z.x1 - z.x0) / 2) - 0.88,
    ly = z.y0 + (z.y1 - z.y0) / 2,
    cx = Math.floor(lx),
    cy = Math.floor(ly),
    at = idx(cx, cy);
  if (at >= 0 && cellZone[at] === z.i) return [lx, ly];
  let best = -1,
    far = Infinity;
  for (let c = 0; c < z.cells.length; c++) {
    const i = z.cells[c],
      x = (i % w) + x0,
      y = Math.floor(i / w) + y0,
      dd = Math.abs(x - cx) + Math.abs(y - cy);
    if (dd < far) (far = dd), (best = i);
  }
  return [(best % w) + x0 + 0.5, Math.floor(best / w) + y0 + 0.5];
}

// A work zone's label off what stands on the floor (GĐ4a fix wave, US-39: the name was written under a desk). Once
// per build, after the walking grid: taken(x, y) whether a cell is taken (BLOCK). A label whose cell is free stays;
// else it goes to the zone's free cell with the longest run of free zone cells down its column (the word runs along
// y), nearest the label's cell on ties (Manhattan, then the zone's order), written at the same place in its cell.
const RUN_MAX = 6;
function relabel(zones, cellZone, { x0, y0, w, idx }, taken) {
  for (const z of zones) {
    if (!z.work || !z.label) continue;
    const cx = Math.floor(z.label[0]),
      cy = Math.floor(z.label[1]);
    if (!taken(cx, cy)) continue;
    const free = (x, y) => {
      const i = idx(x, y);
      return i >= 0 && cellZone[i] === z.i && !taken(x, y);
    };
    let best = -1,
      most = 0,
      far = Infinity;
    for (let c = 0; c < z.cells.length; c++) {
      const i = z.cells[c],
        x = (i % w) + x0,
        y = Math.floor(i / w) + y0;
      if (taken(x, y)) continue;
      let run = 1;
      for (let d = 1; d < RUN_MAX && free(x, y - d); d++) run++;
      for (let d = 1; d < RUN_MAX && free(x, y + d); d++) run++;
      const dd = Math.abs(x - cx) + Math.abs(y - cy);
      if (run > most || (run === most && dd < far)) (best = i), (most = run), (far = dd);
    }
    if (best < 0) continue;
    const bx = (best % w) + x0,
      by = Math.floor(best / w) + y0;
    z.label = [bx + (z.label[0] - cx), by === cy ? z.label[1] : by + 0.5];
  }
}

// Each seed's project onto the work zone find(cell) gives (the first seed there winning); the issues of the rest.
function seedInto(zones, seeds, find) {
  const issues = [],
    taken = new Set();
  for (const s of seeds || []) {
    const cell = s && s.cell,
      k = Array.isArray(cell) ? find(cell) : -1;
    if (k >= 0 && zones[k].work && !taken.has(k)) {
      taken.add(k);
      zones[k].project = s.project ?? null;
    } else issues.push({ code: 'zone.seed', id: null, cells: [Array.isArray(cell) ? [cell[0], cell[1]] : cell] });
  }
  return issues;
}

// The zone a cell is in by the zones' runs (no grid needed).
function inRuns(zones, cell) {
  const x = Math.floor(cell[0]),
    y = Math.floor(cell[1]);
  for (let k = 0; k < zones.length; k++) {
    const r = zones[k].runs;
    for (let j = 0; j < r.length; j += 3) if (r[j] === y && x >= r[j + 1] && x < r[j + 2]) return k;
  }
  return -1;
}

function reseed(zones, seeds) {
  const out = zones.map(z => ({ ...z, project: null }));
  return { zones: out, issues: seedInto(out, seeds, cell => inRuns(out, cell)) };
}
const assign = (zones, seeds) => reseed(zones, seeds).zones;

function legacy({ zones, cellZone, work }, shell, grid) {
  const { x0, y0, w, h } = grid,
    N = w * h,
    { edgeN, edgeW } = shell;
  const ZONES = zones.slice(0, work).map(z => ({ zx: z.x0, zy: z.y0 }));
  // the pantry: a zone with no desk whose floor is not all wood-light
  const pantry = new Uint8Array(zones.length);
  for (const z of zones) if (!z.work && !z.wood) pantry[z.i] = 1;
  const cells = new Int16Array(N).fill(-1);
  for (let i = 0; i < N; i++) {
    const z = cellZone[i];
    if (z >= 0) cells[i] = z < work ? z : pantry[z] ? work : -1;
  }
  const workAt = i => (i >= 0 && cellZone[i] >= 0 && cellZone[i] < work ? cellZone[i] : -1),
    either = (a, b) => (a >= 0 ? a : b);
  const SEGS = [];
  for (let i = 0; i < N; i++) {
    const cx = i % w,
      x = cx + x0,
      y = (i - cx) / w + y0;
    if (edgeW[i] & LOW) SEGS.push({ zi: either(workAt(cx > 0 ? i - 1 : -1), workAt(i)), v: true, X: x, y });
    else if (edgeW[i] & PLANTER) SEGS.push({ zi: work, v: true, X: x, y });
    if (edgeN[i] & LOW) SEGS.push({ zi: either(workAt(i - w), workAt(i)), v: false, Y: y, x });
    else if (edgeN[i] & PLANTER) SEGS.push({ zi: work, v: false, Y: y, x });
  }
  SEGS.sort((a, b) => a.zi - b.zi || b.v - a.v || (a.v ? a.X - b.X || a.y - b.y : a.Y - b.Y || a.x - b.x));
  return { ZONES, cellZone: cells, SEGS, box: { x0, y0, w, h } };
}

export const BuildZones = { make, assign, reseed, legacy, relabel, GAP };
