// The editor's edits of a layout document's shell (docs/specs/2026-11-20-island-builder-design.md §2, §7.2; docs/plans/
// 2026-11-20-island-builder-gd3-plan.md, Task 8): floors, paths, cover, walls, doors, what hangs on the walls, and the
// zones' projects. Pure, as web/layout-ops.js (LayoutOps holds these too): each takes a document and returns a new one
// that shares what it did not change, the one handed in never touched. Every floor and wall edit goes through
// LayoutRuns (web/layout-runs.js), so the same shape is always written the same way. A rectangle is half open,
// [x0, y0, x1, y1]: the cells x0 <= x < x1, y0 <= y < y1 (OpError 'rect' otherwise). An edge is 'x,y,n' | 'x,y,w', a
// run of n edges from it along +x | +y.
//   paintFloor(doc, rect, { st, c = 0, lv = null })  the cells floor of style st (Catalog.FLOOR_STYLES), colour c;
//                     lv null: the level of the first building (in (y, x) order of its first cell, BuildShell's) the
//                     rectangle touches (a floor cell in it or beside it), of that building's first cell; none, 0
//   eraseFloor(doc, rect)   no floor there
//   setLevel(doc, [x, y], lv)  every cell of the building holding the cell at level lv (0 | 1); no floor there: value
//   paintPath(doc, rect, { st })  a path of tiles (Catalog.PATH_STYLES) over the rectangle: the tiles there cut away,
//                     then one run a row, each a new id (nextId)
//   erasePath(doc, rect)    no tiles there (a run cut in two keeps its id on the left part, the right one a new id);
//                     a trail is never cut
//   removePath(doc, id)     the path (tiles or trail) gone; item.unknown when there is none
//   paintCover(doc, rect, k | null)  the cover in the rectangle gone, then (k: one of Catalog.COVER, else value) one
//                     of k on each of its cells
//   drawWall(doc, e, n, { k, st, c = 0 })  those edges a wall of kind k (Catalog.WALL_KINDS), style st
//                     (Catalog.WALL_STYLES, or none: the kind's own look), colour c; a door edge among them: edge.door
//   eraseWall(doc, e, n)    no wall on those edges; the doors on them and every piece hung over any of them go too
//   addMount(doc, { d, at, u = 0 })  { doc, id }: a hung piece (layer 'mount', not a door, not the pantry's wall
//                     pieces, which stand on cells) on edge at, u along it; every edge it covers (hungEdges) a wall
//                     it hangs on (Catalog.hangsOn: 'wall', or 'low' for a piece hung low) and no door, else
//                     mount.wall; a piece that hangs on one side only (web/mount-side.js ONE_SIDE: the wall decor,
//                     back walls) on the other: mount.side (moveMount too)
//   addDoor(doc, { d, at })  { doc, id }: one edit: edge at, of a wall of kind 'wall' with no door (else door.wall),
//                     becomes an opening (its run cut in three: before, [at, n 1, open 'door'], after) and the door
//                     item d ('door.*') hangs in it
//   moveMount(doc, id, at)  the hung piece or door id onto edge at, u back to 0 (spec §2): a door leaves its opening a
//                     plain wall (joined to its neighbours of the same k, st, c) and opens the new one, in one edit;
//                     dropped back on its own edge: doc itself, its u kept (the default's EXIT at -0.5, GĐ5 final M2)
//   shutDoors(doc, ats)     the walls with the openings on edges ats made plain walls again (removeItems of a door)
//   setZone(doc, [x, y], project | null, zones)  the zone's project (zones: built.zones; the cell's work zone, else
//                     zone.cell): every seed in that zone dropped, then (project) { cell, project } added. With no
//                     zones the cell needs a floor (else zone.cell) and only a seed on that very cell is replaced;
//                     a name over LayoutSchema.PROJECT_MAX is cut to it (LayoutSchema.clipProject)
//   carryZones(doc, before, after)  the projects carried over an edit that changed the zones (before, after:
//                     built.zones of the builds before and after it): each old zone Z with a project goes to the new
//                     zone Z' it shares most cells with (ties: the smaller Z'.i) when Z' is a work zone and no old
//                     zone sharing more cells with Z' took it first (equal: the smaller Z.i); the seed is the old
//                     seed's cell if it is in Z', else Z'.seed; an old zone nobody takes loses its project, and a
//                     seed that was in no zone is dropped. Seeds in Z'.i order. Nothing is built: the page sets the
//                     projects again with BuildZones.assign(zones, doc.zones)
//   hungEdges(it, def)      the edges a hung piece covers: a door its one edge, else ceil(u + its longest side) from at
import { Catalog } from './catalog.js';
import './catalog-outdoor.js';
import { LayoutRuns } from './layout-runs.js';
import { LayoutOpBase } from './layout-op-base.js';
import { LayoutSchema } from './layout-schema.js';
import { sideOk, spanLen } from './mount-side.js';

const { refuse, cellOk, freshId, takenIds, overMax } = LayoutOpBase;
const { CELL, RUN } = LayoutSchema.LIMITS;
const EDGE = /^-?\d+,-?\d+,[nw]$/;
const isDoor = d => typeof d === 'string' && d.startsWith('door.');
const isHung = def => def.layer === 'mount' && def.group !== 'pantry';

function rectOf(r) {
  const ok =
    Array.isArray(r) &&
    r.length === 4 &&
    r.every(Number.isInteger) &&
    r[0] < r[2] &&
    r[1] < r[3] &&
    r[0] >= -CELL &&
    r[1] >= -CELL &&
    r[2] - 1 <= CELL &&
    r[3] - 1 <= CELL;
  if (!ok) refuse('rect', `${JSON.stringify(r)} is not a rectangle of cells within ±${CELL}`);
  return r;
}
const edgeOf = at => {
  if (!(typeof at === 'string' && EDGE.test(at))) refuse('value', `${at} is not an edge 'x,y,n' or 'x,y,w'`);
  const p = at.split(',');
  if (!cellOk(+p[0]) || !cellOk(+p[1])) refuse('range', `edge ${at}`);
  return [+p[0], +p[1], p[2]];
};
// the n edge keys from e along its line
function edgeKeys(e, n) {
  const [x, y, side] = edgeOf(e);
  if (!(Number.isInteger(n) && n >= 1 && n <= RUN)) refuse('value', `${n} is not a number of edges, 1 to ${RUN}`);
  if (!cellOk((side === 'n' ? x : y) + n - 1)) refuse('range', `${n} edges from ${e}`);
  return Array.from({ length: n }, (_, i) => (side === 'n' ? `${x + i},${y},n` : `${x},${y + i},w`));
}
function hungEdges(it, def) {
  if (isDoor(def.id)) return [it.at];
  const [x, y, side] = it.at.split(','),
    n = Math.ceil((it.u || 0) + spanLen(def));
  return Array.from({ length: n }, (_, i) => (side === 'n' ? `${+x + i},${y},n` : `${x},${+y + i},w`));
}
const plainWall = v => v !== undefined && v.k === 'wall' && !v.open;
const colourIn = (axes, st, c) => {
  const n = st && axes[st] ? axes[st].length : 1;
  if (!(Number.isInteger(c) && c >= 0 && c < n)) refuse('value', `c ${c} is not a colour of ${st || 'the kind'}`);
};

// --- floors
const cellsIn = ([x0, y0, x1, y1], f) => {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) f(x, y, `${x},${y}`);
};
const NEAR = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
// The building (4-connected floor cells) holding key: its cells' keys, its first cell [y, x] and that cell's level.
function building(m, key, seen) {
  const out = [key];
  seen.add(key);
  let first = key.split(',').map(Number).reverse();
  for (let h = 0; h < out.length; h++) {
    const [x, y] = out[h].split(',').map(Number);
    if (y < first[0] || (y === first[0] && x < first[1])) first = [y, x];
    for (const [dx, dy] of NEAR) {
      const k = `${x + dx},${y + dy}`;
      if (m.has(k) && !seen.has(k)) seen.add(k), out.push(k);
    }
  }
  return { cells: out, first, lv: m.get(`${first[1]},${first[0]}`).lv };
}
function levelNear(m, [x0, y0, x1, y1]) {
  const seen = new Set();
  let best = null;
  for (let y = y0 - 1; y <= y1; y++)
    for (let x = x0 - 1; x <= x1; x++) {
      const edgeX = x < x0 || x >= x1,
        edgeY = y < y0 || y >= y1,
        k = `${x},${y}`;
      if ((edgeX && edgeY) || seen.has(k) || !m.has(k)) continue;
      const b = building(m, k, seen);
      if (!best || b.first[0] < best.first[0] || (b.first[0] === best.first[0] && b.first[1] < best.first[1])) best = b;
    }
  return best ? best.lv : 0;
}
// The floors with f(m) done to the cells of rows y0..y1 - 1 (m: LayoutRuns.cells of those rows): the other rows' runs
// kept as they are when the floors are in LayoutRuns' own form (the same runs floors(cells(all)) gives: Task 13 carry,
// an edit costs its rows, not the island), else every row opened; null when f says nothing changed.
function rowsEdit(floors, [, y0, , y1], f) {
  const fl = floors || [];
  if (!LayoutRuns.canonical(fl)) {
    const m = LayoutRuns.cells(fl);
    return f(m) ? LayoutRuns.floors(m) : null;
  }
  let a = 0;
  while (a < fl.length && fl[a].y < y0) a++;
  let b = a;
  while (b < fl.length && fl[b].y < y1) b++;
  const m = LayoutRuns.cells(fl.slice(a, b));
  return f(m) ? [...fl.slice(0, a), ...LayoutRuns.floors(m), ...fl.slice(b)] : null;
}
function paintFloor(doc, rect, { st, c = 0, lv = null } = {}) {
  rectOf(rect);
  if (!Catalog.FLOOR_STYLES.includes(st)) refuse('value', `${st} is not a floor style`);
  colourIn(Catalog.FLOOR_COLORS, st, c);
  if (lv !== null && lv !== 0 && lv !== 1) refuse('value', `lv ${lv} is not 0, 1 or null`);
  if (lv === null) {
    const m = LayoutRuns.cells(doc.floors),
      v = { st, c, lv: levelNear(m, rect) };
    cellsIn(rect, (x, y, k) => m.set(k, v));
    return { ...doc, floors: LayoutRuns.floors(m) };
  }
  const v = { st, c, lv };
  return { ...doc, floors: rowsEdit(doc.floors, rect, m => (cellsIn(rect, (x, y, k) => m.set(k, v)), true)) };
}
function eraseFloor(doc, rect) {
  rectOf(rect);
  const floors = rowsEdit(doc.floors, rect, m => {
    let gone = 0;
    cellsIn(rect, (x, y, k) => (gone += m.delete(k)));
    return gone > 0;
  });
  return floors ? { ...doc, floors } : doc;
}
function setLevel(doc, cell, lv) {
  if (!(Array.isArray(cell) && cell.length === 2 && cell.every(cellOk))) refuse('value', `${cell} is not a cell`);
  if (lv !== 0 && lv !== 1) refuse('value', `lv ${lv} is not 0 or 1`);
  const m = LayoutRuns.cells(doc.floors),
    key = `${cell[0]},${cell[1]}`;
  if (!m.has(key)) refuse('value', `no floor at ${key}`);
  for (const k of building(m, key, new Set()).cells) m.set(k, { ...m.get(k), lv });
  return { ...doc, floors: LayoutRuns.floors(m) };
}

// --- paths and cover
// The tiles cut out of the rectangle: { paths, next, cut }.
function cutTiles(doc, [x0, y0, x1, y1], taken) {
  let next = doc.nextId,
    cut = false;
  const paths = [];
  for (const p of doc.paths || []) {
    if (p.k !== 'tiles' || p.y < y0 || p.y >= y1 || p.x + p.n <= x0 || p.x >= x1) {
      paths.push(p);
      continue;
    }
    cut = true;
    const left = x0 - p.x,
      right = p.x + p.n - x1;
    if (left > 0) paths.push({ ...p, n: left });
    if (right > 0) {
      let id = p.id;
      if (left > 0) [id, next] = freshId(doc, taken, next);
      paths.push({ ...p, id, x: x1, n: right });
    }
  }
  return { paths, next, cut };
}
const withNext = (doc, next) => (Number.isInteger(next) ? { nextId: next } : {});
function paintPath(doc, rect, { st } = {}) {
  const [x0, y0, x1, y1] = rectOf(rect);
  if (!Catalog.PATH_STYLES.includes(st)) refuse('value', `${st} is not a path style`);
  const taken = takenIds(doc);
  let { paths, next } = cutTiles(doc, rect, taken),
    id;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x += RUN) {
      [id, next] = freshId(doc, taken, next);
      paths.push({ id, k: 'tiles', y, x, n: Math.min(RUN, x1 - x), st });
    }
  return { ...doc, paths, nextId: next };
}
function erasePath(doc, rect) {
  rectOf(rect);
  const { paths, next, cut } = cutTiles(doc, rect, takenIds(doc));
  return cut ? { ...doc, paths, ...withNext(doc, next) } : doc;
}
function removePath(doc, id) {
  const paths = (doc.paths || []).filter(p => p.id !== id);
  if (paths.length === (doc.paths || []).length) refuse('item.unknown', `no path ${id}`);
  return { ...doc, paths };
}
function paintCover(doc, rect, k) {
  const [x0, y0, x1, y1] = rectOf(rect);
  if (k !== null && !Catalog.COVER.has(k)) refuse('value', `${k} is not a cover kind (Catalog.COVER)`);
  const cover = (doc.cover || []).filter(c => c.x < x0 || c.x >= x1 || c.y < y0 || c.y >= y1);
  if (k !== null) cellsIn(rect, (x, y) => cover.push({ x, y, k }));
  return { ...doc, cover };
}

// --- walls, doors and what hangs on them
function drawWall(doc, e, n, { k, st, c = 0 } = {}) {
  const keys = edgeKeys(e, n);
  if (!Catalog.WALL_KINDS.includes(k)) refuse('value', `${k} is not a wall kind`);
  if (st !== undefined && !Catalog.WALL_STYLES.includes(st)) refuse('value', `${st} is not a wall style`);
  colourIn(Catalog.WALL_COLORS, st, c);
  const m = LayoutRuns.edges(doc.walls),
    v = { k, st, c, open: undefined };
  for (const key of keys) if (m.get(key)?.open) refuse('edge.door', `edge ${key} holds a door`);
  for (const key of keys) m.set(key, v);
  return { ...doc, walls: LayoutRuns.walls(m) };
}
function eraseWall(doc, e, n) {
  const keys = new Set(edgeKeys(e, n)),
    m = LayoutRuns.edges(doc.walls);
  let gone = 0;
  for (const key of keys) gone += m.delete(key);
  const items = doc.items.filter(it => {
    const def = it.at && Catalog.get(it.d);
    return !def || !hungEdges(it, def).some(k => keys.has(k));
  });
  if (!gone && items.length === doc.items.length) return doc;
  return { ...doc, walls: LayoutRuns.walls(m), items };
}
// The definition of a hung piece or door d the editor may put up (door: whether d is one).
function hungDef(d, door) {
  const def = Catalog.get(d);
  if (!def) refuse('def.unknown', `no definition ${d}`);
  if (!isHung(def) || isDoor(d) !== door) refuse('value', `${d} is not ${door ? 'a door' : 'a hung piece'}`);
  if (!Catalog.placeable(def) || !def.movable) refuse('def.fixed', `${d} is not movable`);
  return def;
}
// every edge a wall the piece may hang on (Catalog.hangsOn: the rule fit.mount asks the same), none a door's; on a side
// it hangs on (sideOk: the rule fit.mount's why 'side')
function onWall(m, it, def) {
  const side = it.at.slice(it.at.lastIndexOf(',') + 1);
  if (!sideOk(def.id, side)) refuse('mount.side', `${it.d} hangs on a back wall ('n') only, not on ${it.at}`);
  for (const k of hungEdges(it, def)) {
    const v = m.get(k);
    if (!v || v.open || !Catalog.hangsOn(def, v.k)) refuse('mount.wall', `${it.d} over ${k}: no wall it hangs on`);
  }
}
function addMount(doc, { d, at, u = 0 } = {}) {
  const def = hungDef(d, false);
  edgeOf(at);
  if (!(typeof u === 'number' && u >= 0 && u < 1)) refuse('value', `u ${u} is not in 0..1`);
  const it = { id: null, d, at };
  if (u) it.u = u;
  onWall(LayoutRuns.edges(doc.walls), it, def);
  overMax(doc, [d]);
  const [id, nextId] = freshId(doc, takenIds(doc));
  it.id = id;
  return { doc: { ...doc, items: [...doc.items, it], nextId }, id };
}
// Edge at opened for a door in m (the walls' edges), door.wall when it is no plain wall.
function open(m, at) {
  const v = m.get(at);
  if (!plainWall(v)) refuse('door.wall', `edge ${at} has no wall of kind 'wall' without a door`);
  m.set(at, { ...v, open: 'door' });
}
function addDoor(doc, { d, at } = {}) {
  hungDef(d, true);
  edgeOf(at);
  const m = LayoutRuns.edges(doc.walls);
  open(m, at);
  overMax(doc, [d]);
  const [id, nextId] = freshId(doc, takenIds(doc));
  return { doc: { ...doc, walls: LayoutRuns.walls(m), items: [...doc.items, { id, d, at }], nextId }, id };
}
function shut(m, at) {
  const v = m.get(at);
  if (v && v.open) m.set(at, { ...v, open: undefined });
}
function shutDoors(doc, ats) {
  const m = LayoutRuns.edges(doc.walls);
  ats.forEach(at => shut(m, at));
  return { ...doc, walls: LayoutRuns.walls(m) };
}
function moveMount(doc, id, at) {
  const i = doc.items.findIndex(it => it.id === id);
  if (i < 0) refuse('item.unknown', `no item ${id}`);
  const it = doc.items[i];
  if (!it.at) refuse('value', `${id} hangs on no edge`);
  const def = hungDef(it.d, isDoor(it.d));
  edgeOf(at);
  if (at === it.at) return doc;
  const { u, ...rest } = it,
    next = { ...rest, at },
    m = LayoutRuns.edges(doc.walls),
    items = doc.items.slice();
  items[i] = next;
  if (isDoor(it.d)) {
    shut(m, it.at);
    open(m, at);
    return { ...doc, walls: LayoutRuns.walls(m), items };
  }
  onWall(m, next, def);
  return { ...doc, items };
}

// --- zones
// The zones' runs by row: Map y -> [[xa, xb, k]] (k the index into zones).
function rowsOf(zones) {
  const rows = new Map();
  zones.forEach((z, k) => {
    const r = z.runs;
    for (let j = 0; j < r.length; j += 3) {
      let l = rows.get(r[j]);
      if (!l) rows.set(r[j], (l = []));
      l.push([r[j + 1], r[j + 2], k]);
    }
  });
  return rows;
}
function zoneIn(rows, cell) {
  if (!Array.isArray(cell)) return -1;
  const x = Math.floor(cell[0]),
    l = rows.get(Math.floor(cell[1]));
  if (l) for (const [a, b, k] of l) if (x >= a && x < b) return k;
  return -1;
}
function setZone(doc, cell, project, zones = null) {
  if (!(Array.isArray(cell) && cell.length === 2 && cell.every(cellOk))) refuse('value', `${cell} is not a cell`);
  if (project !== null && !(typeof project === 'string' && project)) refuse('value', `${project} is not a project`);
  const [x, y] = cell;
  let mine;
  if (zones) {
    const rows = rowsOf(zones),
      k = zoneIn(rows, cell);
    if (k < 0 || !zones[k].work) refuse('zone.cell', `${x},${y} is in no work zone`);
    mine = s => zoneIn(rows, s && s.cell) === k;
  } else {
    if (!LayoutRuns.cells(doc.floors).has(`${x},${y}`)) refuse('zone.cell', `no floor at ${x},${y}`);
    mine = s => Array.isArray(s && s.cell) && s.cell[0] === x && s.cell[1] === y;
  }
  const kept = (doc.zones || []).filter(s => !mine(s));
  const name = project === null ? null : LayoutSchema.clipProject(project);
  return { ...doc, zones: name === null ? kept : [...kept, { cell: [x, y], project: name }] };
}
function carryZones(doc, before, after) {
  const was = rowsOf(before),
    now = rowsOf(after),
    seedOf = new Map();
  // the seed that gave each old zone its project (the first in it)
  for (const s of doc.zones || []) {
    const k = zoneIn(was, s && s.cell);
    if (k >= 0 && before[k].project != null && !seedOf.has(k)) seedOf.set(k, s);
  }
  const claims = [];
  before.forEach((z, k) => {
    if (z.project == null) return;
    const shared = new Map(),
      r = z.runs;
    for (let j = 0; j < r.length; j += 3)
      for (const [a, b, k2] of now.get(r[j]) || []) {
        const n = Math.min(b, r[j + 2]) - Math.max(a, r[j + 1]);
        if (n > 0) shared.set(k2, (shared.get(k2) || 0) + n);
      }
    let to = -1,
      most = 0;
    for (const [k2, n] of shared) if (n > most || (n === most && after[k2].i < after[to].i)) (to = k2), (most = n);
    if (to >= 0) claims.push({ k, to, n: most });
  });
  claims.sort((p, q) => q.n - p.n || before[p.k].i - before[q.k].i);
  const got = new Map();
  for (const { k, to } of claims) {
    const z = after[to];
    if (!z.work || got.has(to)) continue;
    const s = seedOf.get(k),
      cell = s && zoneIn(now, s.cell) === to ? [s.cell[0], s.cell[1]] : [z.seed[0], z.seed[1]];
    got.set(to, { cell, project: before[k].project });
  }
  const zones = [...got].sort((a, b) => after[a[0]].i - after[b[0]].i).map(e => e[1]);
  return JSON.stringify(zones) === JSON.stringify(doc.zones || []) ? doc : { ...doc, zones };
}

export const LayoutOpsShell = {
  paintFloor,
  eraseFloor,
  setLevel,
  paintPath,
  erasePath,
  removePath,
  paintCover,
  drawWall,
  eraseWall,
  addMount,
  addDoor,
  moveMount,
  shutDoors,
  setZone,
  carryZones,
  hungEdges,
  isHung,
};
