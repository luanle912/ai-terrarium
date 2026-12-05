// The office's shell as data (docs/specs/2026-11-20-island-builder-design.md §1, §2, §4.3; docs/plans/2026-11-20-
// island-builder-gd3-plan.md, Task 1): the buildings, their levels, the walls by edge, the wall strips with their
// corners, the raised floors' rims and faces, the flights of stairs and the doors, all worked out from a layout
// document once per build. Pure: no DOM, no canvas, no React; the server can load it.
//   BuildShell.make({ layout, items, grid, wc })  -> Shell
//     layout  the document (its floors and walls); items  the build's items ([{ it, def }]: the stairs and the doors)
//     grid    the walking grid (web/build-grid.js): every per-cell table is indexed by grid.idx; a cell or an edge off
//             the grid is left out (the island's box holds every cell anyone can stand on)
//     wc      the restroom's layout (RestroomLogic.layout: x0, y0, x1, y1) or null: its floor stands at the height of
//             the floor west of its way in (RestroomLogic.levelOf, as WC.lv; 8 px with no floor beside it)
//   BuildShell.key(layout)  what goes into the island's bake besides the land (floors, paths, cover): rev.shell's key;
//                           the walls and what hangs on them are drawn as nodes, not baked, so they are not in it
//   BuildShell.E            the bits of an edge (edgeN, edgeW)
//
// Shell = {
//   level   Int8Array  a cell's level: 0 flat, 1 raised (8 px), -1 no floor
//   bld     Int16Array the building a cell's floor is in, -1 none
//   style   Uint8Array the floor's style (Catalog.FLOOR_STYLES index + 1; an unknown name the first), 0 none
//   colour  Uint8Array the floor's colour index (its c, 0 by default)
//   edgeN, edgeW  Uint8Array  the bits (E) of edge 'x,y,n' / 'x,y,w', by grid.idx(x, y)
//   buildings [{ id, cells, box, lv, stairs, doors }]: the 4-connected regions of floor cells, walls and levels
//           ignored, in the (y, x) order of their first cell, id 'b' + that order; cells their grid indices (sorted),
//           box [x0, y0, x1, y1] (x1, y1 past the last cell), lv 0 or 1 when every cell has it, -1 when mixed;
//           stairs and doors the ids of those set on it
//   strips [{ key, side, x, y, n, k, st, c, door, lv, cap0, cap1, end1 }]: the walls of kind 'wall' as straight runs,
//           the n ones row by row, then the w ones column by column. A run is cut wherever a wall across it starts,
//           ends or passes, where its style, colour or level changes (lv: its edges' edgeLv, the floor it stands on;
//           GĐ3 Task 14b), and round each door edge (open 'door': a strip of its own,
//           door true, n 1). cap0 'mitre' on an n strip whose start meets a w strip's start at a corner, no other wall
//           strip touching it, and the cell behind the corner (x-1, y-1) no floor: that strip takes the corner square
//           [-WT, 0]^2 and its top starts at -WT; every other end is 'flat' (a w strip at such a corner starts at 0,
//           and at a T one strip starts at the other's face). end1: the +x end of an n strip, the +y end of a w strip
//           shows its cut face: no wall goes on along the line there, and for an n strip no w wall passes or starts
//           there, for a w strip no n wall touches it at all (where two strips end at one corner the n one takes it)
//   rims   [{ key, side, x, y, n, strip }]: the n and w edges of a raised cell whose cell behind is lower (no floor or
//           flat), as runs along each line, cut where the wall strip on them changes; strip the index of the strip on
//           them, -1 for none
//   faces  [{ side: 's' | 'e', x, y, n }]: the south and east edges of a raised cell whose cell in front is lower, as
//           runs (x, y the edge's 'x,y,n' / 'x,y,w' name: the row and the column past the cell)
//   stairs [{ id, side, x, y, len, top }]: the stairs items in document order, as today's STAIRS plus the item's id and
//           the edges at the flight's top (unflipped, east: 'x,y+i,w'; flipped, south: 'x+i,y,n')
//   doors  [{ id, d, at, inner, outer, pt, bld }]: the door items (d 'door.*') on their edges: inner the cell of the
//           two either side with a floor (both: the +x / +y one), outer the other, pt the point a person steps in
//           from (0.9 of a tile outside the edge: in the outer cell, ⌊pt⌋ = outer), bld inner's building (-1 none)
//   paths  [{ x, y, n, st }]: the document's paths of tiles (k 'tiles'), each a run along x, in document order
//   ground(x, y)  the height (px) of the ground at a point: 8 px a level on a floor cell, the slope of a flight within
//           STAIR_RUN out from its top, the restroom's floor, else 0 (SkyLogic.groundZ for any shell); allocates
//           nothing
//   edgeLv(x, y, side)  an edge's level ('x,y,n' | 'x,y,w'): the higher of the two cells beside it, 0 at the least
//           (a wall, a door and what hangs there stand on that floor: 8 px a level); allocates nothing
// }
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import { IslandLand } from './island-land.js';
import { RestroomLogic } from './restroom-logic.js';

const E = Object.freeze({ WALL: 1, LOW: 2, PLANTER: 4, DOOR: 8, STAIR: 16 });
const KIND = { wall: E.WALL, low: E.LOW, planter: E.PLANTER };
// a raised floor (lv 1) stands this many px above the lawn (FLOOR_Z today)
const LIFT = 8;
const RUN = IslandLand.STAIR_RUN;

const key = layout => JSON.stringify([layout.floors || [], layout.paths || [], layout.cover || []]);
const edgeOf = e => {
  const p = e.split(',');
  return [+p[0], +p[1], p[2]];
};

function make({ layout, items, grid, wc = null }) {
  const { x0, y0, w, h } = grid,
    N = w * h,
    idx = grid.idx;
  const level = new Int8Array(N).fill(-1),
    bld = new Int16Array(N).fill(-1),
    style = new Uint8Array(N),
    colour = new Uint8Array(N);
  const lv = (x, y) => {
    const i = idx(x, y);
    return i < 0 ? -1 : level[i];
  };
  // an edge's level (x, y, side 'n' | 'w'): the higher of the two cells beside it, at the least 0 (the lawn's)
  const edgeLv = (x, y, side) => Math.max(0, lv(x, y), side === 'n' ? lv(x, y - 1) : lv(x - 1, y));
  // 1. the cells
  for (const f of layout.floors || []) {
    const s = Math.max(1, Catalog.FLOOR_STYLES.indexOf(f.st) + 1);
    for (let x = f.x; x < f.x + f.n; x++) {
      const i = idx(x, f.y);
      if (i < 0) continue;
      level[i] = f.lv === 1 ? 1 : 0;
      style[i] = s;
      colour[i] = f.c | 0;
    }
  }
  // the buildings: 4-connected floor, in (y, x) order of the first cell (grid.idx is row-major)
  const buildings = [],
    queue = new Int32Array(N);
  const near = (j, b, tail) => {
    if (level[j] < 0 || bld[j] >= 0) return tail;
    bld[j] = b;
    queue[tail] = j;
    return tail + 1;
  };
  for (let s = 0; s < N; s++) {
    if (level[s] < 0 || bld[s] >= 0) continue;
    const b = buildings.length;
    let head = 0,
      tail = 0,
      lvl = level[s],
      bx0 = Infinity,
      by0 = Infinity,
      bx1 = -Infinity,
      by1 = -Infinity;
    bld[s] = b;
    queue[tail++] = s;
    while (head < tail) {
      const i = queue[head++],
        cx = i % w,
        cy = (i - cx) / w;
      if (level[i] !== lvl) lvl = -1;
      bx0 = Math.min(bx0, cx);
      bx1 = Math.max(bx1, cx + 1);
      by0 = Math.min(by0, cy);
      by1 = Math.max(by1, cy + 1);
      if (cx > 0) tail = near(i - 1, b, tail);
      if (cx < w - 1) tail = near(i + 1, b, tail);
      if (cy > 0) tail = near(i - w, b, tail);
      if (cy < h - 1) tail = near(i + w, b, tail);
    }
    buildings.push({
      id: 'b' + b,
      cells: queue.slice(0, tail).sort(),
      box: [bx0 + x0, by0 + y0, bx1 + x0, by1 + y0],
      lv: lvl,
      stairs: [],
      doors: [],
    });
  }
  // 2. the edges; the wall record each 'wall' edge comes from (its st and c), for the strips
  const edgeN = new Uint8Array(N),
    edgeW = new Uint8Array(N),
    recN = new Int16Array(N).fill(-1),
    recW = new Int16Array(N).fill(-1);
  const walls = layout.walls || [];
  walls.forEach((r, ri) => {
    const [ex, ey, side] = edgeOf(r.e),
      bit = (KIND[r.k] || 0) | (r.open === 'door' ? E.DOOR : 0);
    for (let k = 0; k < r.n; k++) {
      const i = side === 'n' ? idx(ex + k, ey) : idx(ex, ey + k);
      if (i < 0) continue;
      (side === 'n' ? edgeN : edgeW)[i] |= bit;
      if (r.k === 'wall') (side === 'n' ? recN : recW)[i] = ri;
    }
  });
  const bitN = (x, y, b) => {
      const i = idx(x, y);
      return i >= 0 && (edgeN[i] & b) !== 0;
    },
    bitW = (x, y, b) => {
      const i = idx(x, y);
      return i >= 0 && (edgeW[i] & b) !== 0;
    };
  // 3. the wall strips
  const strips = [],
    stripN = new Int16Array(N).fill(-1),
    stripW = new Int16Array(N).fill(-1);
  const same = (a, b) => walls[a].st === walls[b].st && (walls[a].c | 0) === (walls[b].c | 0);
  // (lvAt(u, v): the level of the edge at (u, v) along the line, edgeLv)
  const runs = (side, edges, rec, at, across) => {
    const lvAt = (u, v) => (side === 'n' ? edgeLv(u + x0, v + y0, 'n') : edgeLv(v + x0, u + y0, 'w'));
    // along: (u, v) -> cell; across(u, v): a wall across the line touches the point before cell (u, v)
    const [U, V] = side === 'n' ? [w, h] : [h, w];
    for (let v = 0; v < V; v++)
      for (let u = 0; u < U; u++) {
        const i = at(u, v);
        if (rec[i] < 0) continue;
        const door = (edges[i] & E.DOOR) !== 0,
          el = lvAt(u, v);
        let n = 1;
        if (!door)
          while (u + n < U) {
            const j = at(u + n, v);
            if (rec[j] < 0 || edges[j] & E.DOOR || !same(rec[i], rec[j]) || across(u + n, v)) break;
            if (lvAt(u + n, v) !== el) break;
            n++;
          }
        const r = walls[rec[i]],
          x = side === 'n' ? u + x0 : v + x0,
          y = side === 'n' ? v + y0 : u + y0;
        for (let k = 0; k < n; k++) (side === 'n' ? stripN : stripW)[at(u + k, v)] = strips.length;
        strips.push({
          key: `${x},${y},${side}`,
          side,
          x,
          y,
          n,
          k: 'wall',
          st: Catalog.WALL_STYLES.includes(r.st) ? r.st : 'white',
          c: r.c | 0,
          door,
          lv: el,
        });
        u += n - 1;
      }
  };
  const WL = E.WALL;
  runs(
    'n',
    edgeN,
    recN,
    (u, v) => v * w + u,
    (u, v) => bitW(u + x0, v + y0, WL) || bitW(u + x0, v + y0 - 1, WL),
  );
  runs(
    'w',
    edgeW,
    recW,
    (u, v) => u * w + v,
    (u, v) => bitN(v + x0, u + y0, WL) || bitN(v + x0 - 1, u + y0, WL),
  );
  for (const s of strips) {
    const { x, y, n } = s;
    let mitre = false;
    if (s.side === 'n') {
      const wi = idx(x, y);
      mitre =
        wi >= 0 &&
        stripW[wi] >= 0 &&
        strips[stripW[wi]].y === y &&
        !bitN(x - 1, y, WL) &&
        !bitW(x, y - 1, WL) &&
        lv(x - 1, y - 1) < 0;
      s.end1 = !bitN(x + n, y, WL) && !bitW(x + n, y, WL);
    } else s.end1 = !bitW(x, y + n, WL) && !bitN(x, y + n, WL) && !bitN(x - 1, y + n, WL);
    s.cap0 = mitre ? 'mitre' : 'flat';
    s.cap1 = 'flat';
  }
  // 4. the rims (behind a raised cell) and the faces (in front of it)
  const rims = [],
    faces = [];
  const lower = (x, y) => lv(x, y) < 1;
  const edgeRuns = (U, V, test, strip, push) => {
    for (let v = 0; v < V; v++)
      for (let u = 0; u < U; u++) {
        if (!test(u, v)) continue;
        const s = strip(u, v);
        let n = 1;
        while (u + n < U && test(u + n, v) && strip(u + n, v) === s) n++;
        push(u, v, n, s);
        u += n - 1;
      }
  };
  const none = () => -1;
  edgeRuns(
    w,
    h,
    (u, v) => level[v * w + u] === 1 && lower(u + x0, v + y0 - 1),
    (u, v) => stripN[v * w + u],
    (u, v, n, strip) => {
      const x = u + x0,
        y = v + y0;
      rims.push({ key: `${x},${y},n`, side: 'n', x, y, n, strip });
    },
  );
  edgeRuns(
    h,
    w,
    (u, v) => level[u * w + v] === 1 && lower(v + x0 - 1, u + y0),
    (u, v) => stripW[u * w + v],
    (u, v, n, strip) => {
      const x = v + x0,
        y = u + y0;
      rims.push({ key: `${x},${y},w`, side: 'w', x, y, n, strip });
    },
  );
  edgeRuns(
    w,
    h,
    (u, v) => level[v * w + u] === 1 && lower(u + x0, v + y0 + 1),
    none,
    (u, v, n) => faces.push({ side: 's', x: u + x0, y: v + y0 + 1, n }),
  );
  edgeRuns(
    h,
    w,
    (u, v) => level[u * w + v] === 1 && lower(v + x0 + 1, u + y0),
    none,
    (u, v, n) => faces.push({ side: 'e', x: v + x0 + 1, y: u + y0, n }),
  );
  // 5. the stairs: their top edges, the building they climb to and its height
  const stairs = [],
    stairZ = [];
  for (const { it, def } of items) {
    if (def.id !== 'stairs' || it.at) continue;
    const south = Rot.of(it, def) === 1,
      len = Math.max(...def.size),
      top = [];
    for (let k = 0; k < len; k++) {
      const [ex, ey] = south ? [it.x + k, it.y] : [it.x, it.y + k],
        i = idx(ex, ey);
      top.push(`${ex},${ey},${south ? 'n' : 'w'}`);
      if (i >= 0) (south ? edgeN : edgeW)[i] |= E.STAIR;
    }
    const [ix, iy] = south ? [it.x, it.y - 1] : [it.x - 1, it.y],
      ii = idx(ix, iy);
    if (ii >= 0 && bld[ii] >= 0) buildings[bld[ii]].stairs.push(it.id);
    stairs.push({ id: it.id, side: south ? 'south' : 'east', x: it.x, y: it.y, len, top });
    stairZ.push(LIFT * Math.max(0, lv(ix, iy)));
  }
  // 6. the doors
  const doors = [];
  for (const { it, def } of items) {
    if (!def.id.startsWith('door.') || !it.at) continue;
    const [ex, ey, side] = edgeOf(it.at),
      a = side === 'n' ? [ex, ey - 1] : [ex - 1, ey],
      b = [ex, ey];
    const inB = lv(b[0], b[1]) >= 0 || lv(a[0], a[1]) < 0,
      inner = inB ? b : a,
      outer = inB ? a : b,
      // 0.9 of a tile outside the edge, so ⌊pt⌋ is the outer cell: outer + 0.1 when outside is -x / -y (today's
      // west door, [-0.9, 7]), outer + 0.9 when it is +x / +y
      step = inB ? 0.1 : 0.9,
      pt = side === 'n' ? [outer[0], outer[1] + step] : [outer[0] + step, outer[1]];
    const ii = idx(inner[0], inner[1]),
      bi = ii >= 0 ? bld[ii] : -1;
    if (bi >= 0) buildings[bi].doors.push(it.id);
    doors.push({ id: it.id, d: def.id, at: it.at, inner, outer, pt, bld: bi });
  }
  // 7. the ground: the restroom's floor at the height of the floor it is set against
  // (RestroomLogic.levelOf: the floor west of its way in, the level LayoutBuild gives the block as WC.lv)
  let wcZ = LIFT;
  if (wc && !wc.none)
    wcZ = LIFT * RestroomLogic.levelOf({ x: wc.x0, y: wc.y0, w: wc.x1 - wc.x0, h: wc.y1 - wc.y0 }, lv);
  const ns = stairs.length;
  function ground(x, y) {
    if (wc && x >= wc.x0 && x < wc.x1 && y >= wc.y0 && y < wc.y1) return wcZ;
    const i = idx(Math.floor(x), Math.floor(y));
    if (i >= 0 && level[i] >= 0) return LIFT * level[i];
    for (let k = 0; k < ns; k++) {
      const s = stairs[k],
        z = stairZ[k];
      if (s.side === 'east' && x >= s.x && x < s.x + RUN && y >= s.y && y < s.y + s.len)
        return z * (1 - (x - s.x) / RUN);
      if (s.side === 'south' && y >= s.y && y < s.y + RUN && x >= s.x && x < s.x + s.len)
        return z * (1 - (y - s.y) / RUN);
    }
    return 0;
  }
  const paths = (layout.paths || []).filter(p => p.k === 'tiles').map(({ x, y, n, st }) => ({ x, y, n, st }));
  return {
    level,
    bld,
    style,
    colour,
    edgeN,
    edgeW,
    buildings,
    strips,
    rims,
    faces,
    stairs,
    doors,
    paths,
    ground,
    edgeLv,
  };
}

export const BuildShell = { make, key, E, LIFT };
