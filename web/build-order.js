// The draw order as a graph over the items' rectangles (docs/specs/2026-11-20-island-builder-design.md §4.2;
// docs/plans/2026-11-20-island-builder-gd2-plan.md, Task 2). Pure: no DOM, no canvas, no React; the server may load it.
//   make({ items, walls, segs, floors, grid, legacyZ }) -> Draw { nodes (drawing order), pos (id -> index), slot
//     (Int16Array by grid.idx: an actor there goes before nodes[slot]), issues ('order.cycle' ids, 'order.inside' id,
//     cell), inBlock, blocks (the restroom's and smoking corner's cells and tiles) }, once per Built (built.draw)
//   Node { id, kind: item | part | wall | door | rim | seg, x0, y0, x1, y1, z, tall, over, host, ref, ins, c0, c1,
//     solid }: its rectangle (a wall's is a line), priority z, the Node it rides (host), what it draws (ref), insertion
//     rank, screen columns (x - y) widened for actors, the rectangles that stand (an item's '#' cells, in a part)
//   behind(A, B) A is drawn before B; precedes(A, B) adds overlapping pairs and a block's tiles, by (z, ins)
//   actorSlot(draw, grid, x, y, z = x + y) an actor's slot (z: today's, for a block drawn a tile at a time);
//   hostSlot(draw, id) of one riding a node; walk(draw, actors, n, drawNode, drawActor) a frame: the first n of
//     `actors` ({ slot, d: x + y }, reused) sorted in place by (slot, d), each before nodes[slot]; no allocation
//   legacyZ(items) -> (p) => z the depth phase 1's frame pushes (null: none); order(nodes, pairTest) Kahn by (z, ins)
//     ({ order, stuck }); the restroom and the smoking corner: a node per entry their loops push (build-order-blocks)
import { Catalog } from './catalog.js';
import { BuildGrid } from './build-grid.js';
import { BlockTiles, blockCells, legacyZ, rankOf, solidOf } from './build-order-blocks.js';

const NODE_LAYERS = new Set(['stand', 'block', 'ceiling']),
  SEG_KINDS = new Set(['low', 'planter']),
  TALL = 24,
  ACTOR = 0.375,
  WALK = BuildGrid.PERSON;

const behind = (A, B) => (A.x1 <= B.x0 || A.y1 <= B.y0) && !(B.x1 <= A.x0 || B.y1 <= A.y0),
  before = (a, b) => a.z - b.z || a.ins - b.ins,
  overlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
// rectangles that overlap (the default's nudged pantry pieces) keep today's order, and so do the tiles of one block
// drawn a tile at a time (today's merge drew them by z alone)
const precedes = (a, b) =>
  a.blk !== undefined && a.blk === b.blk ? before(a, b) < 0 : behind(a, b) || (overlap(a, b) && before(a, b) < 0);
// Kahn over every pair (n², only at build time); what is left stuck is a cycle, drawn by (z, ins) after the rest.
function order(nodes, pairTest = precedes) {
  const n = nodes.length,
    succ = nodes.map(() => []),
    indeg = new Int32Array(n);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (pairTest(nodes[i], nodes[j])) succ[i].push(j), indeg[j]++;
      else if (pairTest(nodes[j], nodes[i])) succ[j].push(i), indeg[i]++;
    }
  // the ready nodes, the first by (z, ins) taken each time (a scan: the ready set stays small)
  const ready = [],
    out = [];
  for (let i = 0; i < n; i++) if (!indeg[i]) ready.push(i);
  while (ready.length) {
    let m = 0;
    for (let k = 1; k < ready.length; k++) if (before(nodes[ready[k]], nodes[ready[m]]) < 0) m = k;
    const i = ready[m];
    ready[m] = ready[ready.length - 1];
    ready.pop();
    out.push(nodes[i]);
    for (const j of succ[i]) if (!--indeg[j]) ready.push(j);
  }
  const stuck = nodes.filter((_, i) => indeg[i] > 0).sort(before);
  return { order: out.concat(stuck), stuck: stuck.map(s => s.id) };
}
// ---- the nodes ----
function node(id, kind, r, z, ins, o = {}) {
  const [x0, y0, x1, y1] = r,
    tall = o.tall || false,
    over = o.over || 0,
    w = tall ? ACTOR : 0;
  const nd = { id, kind, x0, y0, x1, y1, z, tall, over, host: null, ref: o.ref || null, ins, kids: [], slot: 0 };
  return Object.assign(nd, { c0: x0 - y1 - over - w, c1: x1 - y0 + over + w, doc: 0, solid: o.solid || [r] });
}
const edgeKey = (x, y, side) => x + ',' + y + ',' + side;
const lineRect = (x, y, side, n) => (side === 'n' ? [x, y, x + n, y] : [x, y, x, y + n]);
// The wall runs that are not partitions, as strips: cut where another such run meets them, at a change of style and
// at each door edge (a door node of its own). edges: Map(edge key -> its strip or door node).
function wallNodes(walls, ins) {
  const out = [],
    edges = new Map(),
    runs = walls.filter(w => !SEG_KINDS.has(w.k));
  const ends = new Set();
  for (const w of runs) {
    const [x, y, side] = w.e.split(','),
      r = lineRect(+x, +y, side, w.n);
    ends.add(side + r[0] + ',' + r[1]).add(side + r[2] + ',' + r[3]);
  }
  // a point where a run of the other side starts or ends
  const corner = (side, x, y) => ends.has((side === 'n' ? 'w' : 'n') + x + ',' + y);
  for (const w of runs) {
    const [sx, sy, side] = w.e.split(','),
      door = w.open === 'door';
    let from = 0;
    const flush = to => {
      if (to <= from) return;
      const x = side === 'n' ? +sx + from : +sx,
        y = side === 'n' ? +sy : +sy + from;
      const kind = door ? 'door' : 'wall',
        rect = lineRect(x, y, side, to - from),
        nd = node(kind + ':' + edgeKey(x, y, side), kind, rect, -Infinity, ins(), { tall: true, ref: w });
      out.push(nd);
      for (let k = 0; k < to - from; k++)
        edges.set(side === 'n' ? edgeKey(x + k, y, side) : edgeKey(x, y + k, side), nd);
      from = to;
    };
    for (let k = 1; k < w.n; k++)
      if (door || corner(side, side === 'n' ? +sx + k : +sx, side === 'n' ? +sy : +sy + k)) flush(k);
    flush(w.n);
  }
  return { out, edges };
}

// The raised floor's back edges: an n or w edge of a lv 1 cell whose neighbour behind is lower. On a wall it rides it.
function rimNodes(floors, edges, ins) {
  const up = new Set(),
    out = [];
  for (const f of floors) if (f.lv === 1) for (let k = 0; k < f.n; k++) up.add(f.x + k + ',' + f.y);
  for (const f of floors) {
    if (f.lv !== 1) continue;
    for (let k = 0; k < f.n; k++) {
      const x = f.x + k,
        y = f.y;
      for (const side of ['n', 'w'])
        if (!up.has(side === 'n' ? x + ',' + (y - 1) : x - 1 + ',' + y)) {
          const key = edgeKey(x, y, side),
            nd = node('rim:' + key, 'rim', lineRect(x, y, side, 1), -Infinity, ins(), { ref: f });
          nd.host = edges.get(key) || null;
          out.push(nd);
        }
    }
  }
  return out;
}

// The nodes of what stands: an item, a node per part, or for the restroom and the smoking corner a node per entry
// their loops push (with that entry's z). All parts count as tall.
function itemNodes(p, z, r) {
  const { it, def } = p,
    o = { tall: def.height >= TALL, over: def.overhang || 0, ref: p },
    part = (k, rect, pz, pr) =>
      node(it.id + '#' + k, 'part', rect, pz, pr, { ...o, tall: true, solid: solidOf(p, rect) });
  // a tile's rectangle is kept inside the block's footprint (the pergola's beams and the east wall reach past it)
  const [w, h] = def.size,
    clip = ([a, b, c, d]) => [Math.max(a, it.x), Math.max(b, it.y), Math.min(c, it.x + w), Math.min(d, it.y + h)];
  if (BlockTiles[def.id]) return BlockTiles[def.id](p).map((t, k) => part(k, clip(t.r), t.z, r + k / 100));
  if (def.parts)
    return def.parts.map(([px, py, pw, ph], k) => {
      const [a, b, w, h] = it.f ? [py, px, ph, pw] : [px, py, pw, ph];
      return part(k, [it.x + a, it.y + b, it.x + a + w, it.y + b + h], z, r + k / 100);
    });
  const f = Catalog.footprint(def, it.f),
    rect = [it.x, it.y, it.x + f.w, it.y + f.h];
  return [node(it.id, 'item', rect, z, r, { ...o, solid: solidOf(p, rect) })];
}

function make({ items, walls, segs, floors, grid, legacyZ: zOf }) {
  let count = 0;
  const ins = (rank = 0) => rank * 1e4 + count++;
  const nodes = [],
    byItem = new Map(),
    later = [],
    blocks = [];
  // the items that stand, by layer; what rides something (top, mount) once the hosts are known
  items.forEach((p, doc) => {
    const { it, def } = p;
    if (it.hide) return;
    if (def.layer === 'top' || def.layer === 'mount') return later.push({ p, doc });
    if (!NODE_LAYERS.has(def.layer) || it.at) return;
    const z = zOf(p);
    if (z == null) return;
    const own = itemNodes(p, z, ins(rankOf(def.id)));
    // a block drawn a tile at a time: its tiles know it (an actor on its footprint is placed among them by z)
    if (BlockTiles[def.id]) own.forEach(n => (n.blk = blocks.length)), blocks.push({ p, own });
    nodes.push(...own);
    byItem.set(it.id, own);
  });
  const W = wallNodes(walls, ins);
  nodes.push(...W.out);
  for (const sg of segs) {
    // today's z of a partition (web/office-draw-static.js); glass and planter are under 24 px: never tall
    const [x, y, side] = sg.v ? [sg.X, sg.y, 'w'] : [sg.x, sg.Y, 'n'],
      z = sg.v ? sg.X + sg.y + 0.5 : sg.x + 0.5 + sg.Y;
    nodes.push(node('seg:' + edgeKey(x, y, side), 'seg', lineRect(x, y, side, 1), z, ins(30), { ref: sg }));
  }
  const kids = rimNodes(floors, W.edges, ins),
    tops = [];
  // a mount rides the strip its edge is on; a top piece one of the nodes it stands on, chosen once they are ordered
  for (const { p, doc } of later) {
    const { it, def } = p,
      f = Catalog.footprint(def, it.f);
    // a piece hung on a wall lies along its edge (at 'x,y,side', else its anchor's n edge, w flipped)
    const [ax, ay, side] = it.at ? it.at.split(',') : [it.x, it.y, it.f ? 'w' : 'n'],
      len = side === 'n' ? f.w : f.h,
      rect = def.layer === 'mount' ? lineRect(+ax, +ay, side, len) : [it.x, it.y, it.x + f.w, it.y + f.h];
    const o = { tall: def.height >= TALL, over: def.overhang || 0, ref: p },
      nd = node(it.id, 'item', rect, zOf(p) ?? rect[0] + rect[1], ins(rankOf(def.id)), o);
    Object.assign(nd, { slot: it.slot || 0, doc });
    if (def.layer === 'top') {
      nd.under = (it.on || []).flatMap(id => byItem.get(id) || []);
      if (nd.under.length) tops.push(nd);
      else nodes.push(nd);
    } else if ((nd.host = W.edges.get(edgeKey(ax, ay, side)) || null)) {
      // within its strip (the EXIT door's art is longer than its one-edge opening)
      const h = nd.host;
      [nd.x0, nd.y0] = [Math.max(nd.x0, h.x0), Math.max(nd.y0, h.y0)];
      [nd.x1, nd.y1] = [Math.max(nd.x0, Math.min(nd.x1, h.x1)), Math.max(nd.y0, Math.min(nd.y1, h.y1))];
      kids.push(nd);
    } else nodes.push(nd);
  }
  for (const k of kids)
    if (k.host) k.host.kids.push(k);
    else nodes.push(k);
  const { order: roots, stuck } = order(nodes);
  // a top piece rides the last drawn of its supports whose rectangle holds its anchor (else the last drawn of them)
  const at = new Map(roots.map((n, i) => [n, i])),
    rank = n => (at.has(n) ? at.get(n) : rank(n.host) + 0.5),
    holds = (n, t) => t.x0 >= n.x0 && t.x0 < n.x1 && t.y0 >= n.y0 && t.y0 < n.y1;
  for (const t of tops) {
    const by = t.under.slice().sort((a, b) => rank(b) - rank(a));
    t.host = by.find(n => holds(n, t)) || by[0];
    t.host.kids.push(t);
  }
  // children right after their host: the rims first, then by the surface's slot, then in document order
  const out = [],
    end = new Map();
  const emit = n => {
    out.push(n);
    n.kids.sort((a, b) => (a.kind === 'rim' ? 0 : 1) - (b.kind === 'rim' ? 0 : 1) || a.slot - b.slot || a.doc - b.doc);
    for (const k of n.kids) emit(k);
  };
  for (const n of roots) {
    emit(n);
    end.set(n, out.length - 1);
  }
  const pos = new Map(out.map((n, i) => [n.id, i]));
  const issues = stuck.length ? [{ code: 'order.cycle', ids: stuck }] : [];
  const { inBlock, tiles } = blockCells(blocks, grid, pos);
  return { nodes: out, pos, slot: slots(roots, end, grid, issues, inBlock), issues, inBlock, blocks: tiles };
}

// slot[cell] = 1 + the last index of the blocks (a node and what rides it) behind the cell whose columns meet the
// cell's [cx - cy - 1, cx - cy + 1]; each node visits only the diagonal band its columns cover. Out of a node's
// rectangle that is the rectangle wholly behind the cell; in it, some solid rectangle wholly behind and none wholly in
// front (an actor in a desk's chair row, on the smoking pad). A walkable cell with solid both ways, not itself under
// the node's solid, is an issue.
const sBehind = (s, cx, cy) => (s[2] <= cx || s[3] <= cy) && !(cx + 1 <= s[0] || cy + 1 <= s[1]);
const sFront = (s, cx, cy) => (cx + 1 <= s[0] || cy + 1 <= s[1]) && !(s[2] <= cx || s[3] <= cy);
function slots(roots, end, grid, issues, inBlock) {
  const slot = new Int16Array(grid.w * grid.h);
  for (const n of roots) {
    const s = end.get(n) + 1,
      blk = n.blk ?? -1;
    for (let cy = grid.y0; cy < grid.y0 + grid.h; cy++) {
      const lo = Math.max(grid.x0, Math.floor(n.c0 - 1 + cy) + 1),
        hi = Math.min(grid.x0 + grid.w - 1, Math.ceil(n.c1 + 1 + cy) - 1);
      for (let cx = lo; cx <= hi; cx++) {
        if (cx + 1 <= n.x0 || cy + 1 <= n.y0) continue;
        const i = (cy - grid.y0) * grid.w + (cx - grid.x0);
        if (blk >= 0 && inBlock[i] === blk) continue;
        if (!(n.x1 <= cx || n.y1 <= cy)) {
          const b = n.solid.some(r => sBehind(r, cx, cy)),
            f = n.solid.some(r => sFront(r, cx, cy)),
            own = n.solid.some(r => r[0] < cx + 1 && cx < r[2] && r[1] < cy + 1 && cy < r[3]);
          if (b && f && !own && grid.flags[i] & WALK) issues.push({ code: 'order.inside', id: n.id, cell: [cx, cy] });
          if (!b || f) continue;
        }
        if (slot[i] < s) slot[i] = s;
      }
    }
  }
  return slot;
}

// Off the grid (-1): 0, under everything. On a block drawn a tile at a time (its tiles left out of the cell's slot
// above), after each tile whose z is at most the actor's own z of today (z: a walker's x + y, + 0.1 on a stool), as
// today's merge drew it; never before what the cell's slot puts behind it.
function actorSlot(draw, grid, x, y, z = x + y) {
  const i = grid.idx(Math.floor(x), Math.floor(y));
  if (i < 0) return 0;
  let s = draw.slot[i];
  const b = draw.inBlock[i];
  if (b >= 0) {
    const t = draw.blocks[b];
    for (let k = 0; k < t.z.length; k++) if (t.z[k] <= z && t.pos[k] >= s) s = t.pos[k] + 1;
  }
  return s;
}
const hostSlot = (draw, id) => (draw.pos.has(id) ? draw.pos.get(id) + 1 : 0);

function walk(draw, actors, n, drawNode, drawActor) {
  for (let i = 1; i < n; i++) {
    const a = actors[i];
    let j = i - 1;
    for (; j >= 0 && (actors[j].slot > a.slot || (actors[j].slot === a.slot && actors[j].d > a.d)); j--)
      actors[j + 1] = actors[j];
    actors[j + 1] = a;
  }
  const nodes = draw.nodes;
  let j = 0;
  for (let i = 0; i < nodes.length; i++) {
    while (j < n && actors[j].slot <= i) drawActor(actors[j++]);
    drawNode(nodes[i], i);
  }
  while (j < n) drawActor(actors[j++]);
}

export const BuildOrder = { make, behind, precedes, actorSlot, hostSlot, walk, legacyZ, order };
