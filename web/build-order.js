// The draw order as a graph over the items' rectangles (docs/specs/2026-11-20-island-builder-design.md §4.2;
// docs/plans/2026-11-20-island-builder-gd2-plan.md, Task 2). Pure: no DOM, no canvas, no React; the server may load it.
//   make({ items, walls, segs, floors, grid, legacyZ }) -> Draw, once per Built (built.draw):
//     nodes  Node[] in drawing order; pos Map(id -> index in nodes); slot Int16Array by grid.idx: where an actor on
//            that cell goes (before nodes[slot]); issues [{ code: 'order.cycle', ids }]
//     Node   { id, kind: 'item' | 'part' | 'wall' | 'door' | 'rim' | 'seg', x0, y0, x1, y1, z, tall, over, host, ref,
//            ins, c0, c1 }: its rectangle in cells (a wall's is a line), the priority z, the node it rides on (host, a
//            Node, or null), what it draws (ref: the item { it, def }, the wall run, the SEGS entry), the insertion
//            rank and its screen columns (x - y) widened for actors
//   behind(A, B)   A must be drawn before B
//   actorSlot(draw, grid, x, y)   the slot of the actor standing at (x, y); hostSlot(draw, id) of one riding a node
//   walk(draw, actors, n, drawNode, drawActor)   a frame: the first n of `actors` ({ slot, d: x + y }, reused) sorted
//            in place by (slot, d), each drawn before nodes[slot]; no allocation
//   legacyZ(items) -> (p) => z   the depth phase 1's frame pushes for the item p (null: not in that sorted list)
//   order(nodes, before)   Kahn over `nodes` by (z, ins) under the pair test before(a, b): { order, stuck }
import { Catalog } from './catalog.js';
import { PantryItems } from './pantry-items.js';

const NODE_LAYERS = new Set(['stand', 'block', 'ceiling']),
  SEG_KINDS = new Set(['low', 'planter']);
const TALL = 24,
  ACTOR = 0.375;

// ---- legacyZ: the z phase 1's frame pushes per item (web/office-draw*.js, web/sky-island.js renderProps) ----
// z = x + y + PLUS[d]: renderProps (bush, tree +0.5; lamp, bench, pavilion +1), the pots (cell middle), the shelf,
// deskWorkstation (+1.5), the igloo (bearItems, +2), the kennels (h.x + X1 + h.y + HW, h.y the cell's middle), the
// restroom (its first and smallest push: X + Y + 0.3), the cathedral (SITE.z, 4 past its cell), the big tree
// (TREE_AT, the 2 x 2's middle, + 0.02). FIXED: the smoking corner's first and smallest push (its pavers, -1).
// prettier-ignore
const PLUS = { 'tree': 0.5, 'bush': 0.5, 'lamp': 1, 'bench': 1, 'pavilion': 1, 'shelf': 0, 'igloo': 2,
  'block.church': 4, 'block.restroom': 0.3 };
const FIXED = { 'block.smoking': -1 };
// Not in the sorted list today: the stairs are drawn with the plinth, under everything; the blocker draws nothing;
// the low decor and the scenery are in the island's bake, a hung piece is drawn with its wall.
const NONE = new Set(['stairs', 'blocker']);
const near = v => Math.round(v * 1e9) / 1e9;

// The pantry's pieces by PantryItems.depths, exactly as web/office-draw-items.js pantryOf feeds it.
function pantryZ(items) {
  const byId = new Map(items.map(p => [p.it.id, p])),
    list = items.filter(p => p.def.id.startsWith('pantry.') && !p.it.hide);
  const rows = list.map(({ it, def }) => {
    const [nx, ny] = it.nudge || [0, 0],
      on = (it.on || []).map(id => byId.get(id)).filter(Boolean);
    return [def.id.slice(7), near(it.x + nx - 20), it.y + ny, on.length ? Math.max(...on.map(h => h.def.height)) : 0];
  });
  const Z = PantryItems.depths(rows);
  return new Map(list.map((p, i) => [p.it.id, Z[i]]));
}

function legacyZ(items) {
  const pantry = pantryZ(items);
  return ({ it, def }) => {
    const d = def.id,
      { x, y } = it;
    if (it.hide || it.at || NONE.has(d) || def.layer === 'low' || def.layer === 'scenery') return null;
    if (pantry.has(it.id)) return pantry.get(it.id);
    if (d in FIXED) return FIXED[d];
    if (d === 'desk') return x + y + 1.5;
    if (d === 'pot') return x + 0.5 + (y + 0.5);
    if (d === 'block.kennel') return x + 0.9 + (y + 0.5) + 0.36;
    if (d === 'event.big-tree') return x + 0.5 + (y + 1) + 0.02;
    if (d in PLUS) return x + y + PLUS[d];
    // no loop draws it today: its rectangle's middle
    const f = Catalog.footprint(def, it.f);
    return x + y + (f.w + f.h) / 2;
  };
}
// Ties at an equal z keep today's push order: renderProps (pavilion, lamps, bench, bushes, trees), the desks, the
// partitions, the frame's middle groups (pantry, smoking, kennels, big tree, restroom), the pots, the shelf, the rest.
// prettier-ignore
const RANK = { 'pavilion': 0, 'lamp': 1, 'bench': 2, 'bush': 3, 'tree': 4, 'desk': 20, 'block.smoking': 41,
  'block.kennel': 42, 'event.big-tree': 44, 'block.restroom': 45, 'pot': 50, 'shelf': 60 };
const rankOf = d => RANK[d] ?? (d.startsWith('pantry.') ? 40 : 70);

// ---- the pair relation and Kahn ----
const behind = (A, B) => (A.x1 <= B.x0 || A.y1 <= B.y0) && !(B.x1 <= A.x0 || B.y1 <= A.y0);
const before = (a, b) => a.z - b.z || a.ins - b.ins;

// Kahn over every pair (n², only at build time); what is left stuck is a cycle, drawn by (z, ins) after the rest.
function order(nodes, pairTest = behind) {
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
function node(id, kind, [x0, y0, x1, y1], z, ins, o = {}) {
  const tall = o.tall || false,
    over = o.over || 0,
    w = tall ? ACTOR : 0;
  const nd = { id, kind, x0, y0, x1, y1, z, tall, over, host: null, ref: o.ref || null, ins, kids: [], slot: 0 };
  return Object.assign(nd, { c0: x0 - y1 - over - w, c1: x1 - y0 + over + w, doc: 0 });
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

function make({ items, walls, segs, floors, grid, legacyZ: zOf }) {
  let count = 0;
  const ins = (rank = 0) => rank * 1e4 + count++;
  const nodes = [],
    byItem = new Map(),
    later = [];
  // the items that stand, by layer; what rides something (top, mount) once the hosts are known
  items.forEach((p, doc) => {
    const { it, def } = p;
    if (it.hide) return;
    if (def.layer === 'top' || def.layer === 'mount') return later.push({ p, doc });
    if (!NODE_LAYERS.has(def.layer) || it.at) return;
    const z = zOf(p);
    if (z == null) return;
    const f = Catalog.footprint(def, it.f),
      o = { tall: def.height >= TALL, over: def.overhang || 0, ref: p },
      r = ins(rankOf(def.id));
    if (def.parts) {
      const own = def.parts.map(([px, py, pw, ph], k) => {
        const [a, b, w, h] = it.f ? [py, px, ph, pw] : [px, py, pw, ph];
        const rect = [it.x + a, it.y + b, it.x + a + w, it.y + b + h];
        return node(it.id + '#' + k, 'part', rect, z, r + k / 100, { ...o, tall: true });
      });
      nodes.push(...own);
      byItem.set(it.id, own);
    } else {
      const nd = node(it.id, 'item', [it.x, it.y, it.x + f.w, it.y + f.h], z, r, o);
      nodes.push(nd);
      byItem.set(it.id, [nd]);
    }
  });
  const W = wallNodes(walls, ins);
  nodes.push(...W.out);
  for (const sg of segs) {
    // today's z of a partition (web/office-draw-static.js)
    const [x, y, side] = sg.v ? [sg.X, sg.y, 'w'] : [sg.x, sg.Y, 'n'],
      z = sg.v ? sg.X + sg.y + 0.5 : sg.x + 0.5 + sg.Y;
    nodes.push(node('seg:' + edgeKey(x, y, side), 'seg', lineRect(x, y, side, 1), z, ins(30), { ref: sg }));
  }
  const kids = rimNodes(floors, W.edges, ins);
  // a top piece rides the node of what it stands on (the part under its cell), a mount the strip its edge is on
  for (const { p, doc } of later) {
    const { it, def } = p,
      f = Catalog.footprint(def, it.f);
    // a piece hung by its edge (at 'x,y,side') lies along it
    const [ax, ay, side] = it.at ? it.at.split(',') : [it.x, it.y, it.f ? 'w' : 'n'],
      rect = it.at ? lineRect(+ax, +ay, side, side === 'n' ? f.w : f.h) : [it.x, it.y, it.x + f.w, it.y + f.h];
    let host = null;
    if (def.layer === 'top') {
      const under = byItem.get((it.on || [])[0]) || [];
      host = under.find(n => it.x >= n.x0 && it.x < n.x1 && it.y >= n.y0 && it.y < n.y1) || under[0] || null;
    } else host = W.edges.get(edgeKey(ax, ay, side)) || null;
    const o = { tall: def.height >= TALL, over: def.overhang || 0, ref: p },
      nd = node(it.id, 'item', rect, zOf(p) ?? rect[0] + rect[1], ins(rankOf(def.id)), o);
    nd.slot = it.slot || 0;
    nd.doc = doc;
    nd.host = host;
    kids.push(nd);
  }
  // children right after their host: the rims first, then by the surface's slot, then in document order
  for (const k of kids)
    if (k.host) k.host.kids.push(k);
    else nodes.push(k);
  const { order: roots, stuck } = order(nodes);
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
  return { nodes: out, pos, slot: slots(roots, end, grid), issues };
}

// slot[cell] = 1 + the last index of the blocks (a node and what rides it) wholly behind the cell whose columns meet
// the cell's [cx - cy - 1, cx - cy + 1]; each node visits only the diagonal band its columns cover.
function slots(roots, end, grid) {
  const slot = new Int16Array(grid.w * grid.h);
  for (const n of roots) {
    const s = end.get(n) + 1;
    for (let cy = grid.y0; cy < grid.y0 + grid.h; cy++) {
      const lo = Math.max(grid.x0, Math.floor(n.c0 - 1 + cy) + 1),
        hi = Math.min(grid.x0 + grid.w - 1, Math.ceil(n.c1 + 1 + cy) - 1);
      for (let cx = lo; cx <= hi; cx++) {
        if (!(n.x1 <= cx || n.y1 <= cy) || cx + 1 <= n.x0 || cy + 1 <= n.y0) continue;
        const i = (cy - grid.y0) * grid.w + (cx - grid.x0);
        if (slot[i] < s) slot[i] = s;
      }
    }
  }
  return slot;
}

// off the grid (-1): 0, under everything
const actorSlot = (draw, grid, x, y) => draw.slot[grid.idx(Math.floor(x), Math.floor(y))] ?? 0;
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

export const BuildOrder = { make, behind, actorSlot, hostSlot, walk, legacyZ, order };
