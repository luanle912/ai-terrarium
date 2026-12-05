// The draw order as a graph over the items' rectangles (docs/specs/2026-11-20-island-builder-design.md §4.2;
// docs/plans/2026-11-20-island-builder-gd2-plan.md, Task 2). Pure: no DOM, no canvas, no React; the server may load it.
//   make({ items, shell, segs, grid, legacyZ }) -> Draw { nodes (drawing order; a partition's node, kind 'seg', says
//     planter: true on a planter's edge), pos (id -> index), slot
//     (Int16Array by grid.idx: an actor there goes before nodes[slot]), issues ('order.cycle' ids, 'order.inside' id,
//     cell, 'order.parts' id, by, cells: a node `by` not the piece's own drawn after its first part and behind a
//     later one, their columns meeting: it paints over the piece's art, drawn whole at the first part; cells the
//     later part's), inBlock, blocks (the restroom's and smoking corner's cells and tiles) }, once per
//     Built (built.draw)
//   Node { id, kind: item | part | wall | door | rim | seg, x0, y0, x1, y1, z, tall, over, host, ref, ins, c0, c1,
//     solid }: its rectangle (a wall's is a line), priority z, the Node it rides (host), what it draws (ref: an item's
//     { it, def }, a wall's or door's strip of shell.strips, a rim's run of shell.rims, a partition's segment),
//     insertion rank, screen columns (x - y) widened for actors, the rectangles that stand (an item's '#' cells, in a
//     part); a piece hung on a wall is a root of its own with `wall`, the strip it hangs on. A piece whose mask is
//     not a rectangle (Catalog.parts) is a part per rectangle of its mask's cover, drawn once, at the first of them
//     in the order (web/office-draw-static.js); the others only order it
//   behind(A, B) A is drawn before B; precedes(A, B) adds overlapping pairs and a block's tiles, by (z, ins), and a
//     piece hung on a wall after its strip and after what stands against that wall where their columns meet
//   actorSlot(draw, grid, x, y, z) an actor's slot; z (required) is its depth as today's frame pushes it: a walker's
//     x + y, + 0.1 on a stool (web/office-draw.js), which places it among a block's tiles;
//   hostSlot(draw, id) of one riding a node; walk(draw, actors, n, drawNode, drawActor) a frame: the first n of
//     `actors` ({ slot, d: x + y }, reused) sorted in place by (slot, d), each before nodes[slot]; no allocation
//   legacyZ(items) -> (p) => z the depth phase 1's frame pushes (null: none); order(nodes, pairTest) Kahn by (z, ins)
//     ({ order, stuck }); the restroom and the smoking corner: a node per entry their loops push (build-order-blocks)
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import { BuildGrid } from './build-grid.js';
import { BuildShell } from './build-shell.js';
import { BlockTiles, blockCells, legacyZ, rankOf, solidOf } from './build-order-blocks.js';
import { node, edgeKey, lineRect, wallNodes, rimNodes } from './build-order-nodes.js';

const { PLANTER } = BuildShell.E;

const NODE_LAYERS = new Set(['stand', 'block', 'ceiling']),
  TALL = 24,
  WALK = BuildGrid.PERSON;

const behind = (A, B) => (A.x1 <= B.x0 || A.y1 <= B.y0) && !(B.x1 <= A.x0 || B.y1 <= A.y0),
  before = (a, b) => a.z - b.z || a.ins - b.ins,
  overlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
// rectangles that overlap (the default's nudged pantry pieces) keep today's order, and so do the tiles of one block
// drawn a tile at a time (today's merge drew them by z alone)
// and a piece hung on a wall comes after that wall (its strip) and after what stands against that wall in front of it,
// its columns meeting the piece's, unless their rectangles say it goes first (the wall cabinet after the fridge
// beside it, before the cabinets under it, as phase 1 drew them); a partition's wing by its cells (core), not by what
// it paints past them
const against = (n, m, a = n.core || n) =>
  m.wall !== undefined &&
  m.wall !== null &&
  (a.kind === 'item' || a.kind === 'part') &&
  !a.wall &&
  (m.y0 === m.y1 ? a.y0 === m.y0 : a.x0 === m.x0) &&
  a.c0 < m.c1 &&
  m.c0 < a.c1 &&
  !behind(m, a);
// A piece drawn as parts (sib: its parts) is drawn whole at the first of them, so it goes as a whole: what is behind
// any of its parts comes before all of them, and the piece before what any of its parts is behind (a wall along its
// box's outer edge, behind a later part though not the first)
const whole = (a, b) => a.sib !== b.sib && (a.sib || [a]).some(x => (b.sib || [b]).some(y => behind(x, y)));
// (a partition's two wings, whose rectangles overlap at the corner: by their cells)
const precedes = (a, b) =>
  a.core && b.core && a.ref === b.ref
    ? behind(a.core, b.core)
    : b.wall === a ||
      against(a, b) ||
      (a.wall !== b &&
        !against(b, a) &&
        (a.blk !== undefined && a.blk === b.blk
          ? before(a, b) < 0
          : behind(a, b) || (overlap(a, b) && before(a, b) < 0) || (a.sib !== b.sib && whole(a, b))));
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
// The two L-shape wings of a 3x2 glass partition (['###', '..#']), rotated independently via Rot.rect so actors in
// the 2 concave '.' cells sort between the back wing and front wing at all 4 angles: [its cells, what it paints]. A
// wing's rectangle is what it paints (web/decor-back.js drawPartition): wing 1's glass runs y 0.1..1.9 and the corner
// post stands in the top row, so the column x 2..3 over both rows, else what stands beside the corner is ordered by
// wing 0 alone and wing 1 paints over it. The two overlap at the corner: their cells (core) order them.
const PART_WINGS = [
  [
    [0, 0, 3, 1],
    [0, 0, 3, 1],
  ],
  [
    [2, 1, 1, 1],
    [2, 0, 1, 2],
  ],
];

// The nodes of what stands: an item, a node per part, or for the restroom and the smoking corner a node per entry
// their loops push (with that entry's z). All parts count as tall.
function itemNodes(p, z, r) {
  const { it, def } = p,
    rot = Rot.of(it, def),
    o = { tall: def.height >= TALL, over: def.overhang || 0, ref: p },
    part = (k, rect, pz, pr, extra = null) =>
      node(it.id + '#' + k, 'part', rect, pz, pr, { ...o, tall: true, solid: solidOf(p, rect), ...extra });
  // a tile's rectangle is kept inside the block's footprint (the pergola's beams and the east wall reach past it)
  const [w, h] = def.size,
    clip = ([a, b, c, d]) => [Math.max(a, it.x), Math.max(b, it.y), Math.min(c, it.x + w), Math.min(d, it.y + h)];
  if (BlockTiles[def.id]) return BlockTiles[def.id](p).map((t, k) => part(k, clip(t.r), t.z, r + k / 100));
  if (def.id === 'partition')
    return PART_WINGS.map((wing, k) => {
      const [[a, b, cw, ch], [pa, pb, pw, ph]] = wing.map(([rx, ry, rw, rh]) => Rot.rect(w, h, rot, rx, ry, rw, rh)),
        pz = it.x + a + cw / 2 + it.y + b + ch / 2,
        core = part(k, [it.x + a, it.y + b, it.x + a + cw, it.y + b + ch], pz, r + k / 100),
        rect = [it.x + pa, it.y + pb, it.x + pa + pw, it.y + pb + ph];
      return Object.assign(part(k, rect, pz, r + k / 100), { wing: k, core });
    });
  if (def.parts)
    return def.parts.map(([px, py, pw, ph], k) => {
      const [a, b, rw, rh] = Rot.rect(w, h, rot, px, py, pw, ph);
      return part(k, [it.x + a, it.y + b, it.x + a + rw, it.y + b + rh], z, r + k / 100);
    });
  // a mask with '.' cells: a part per rectangle of its cover (rotation applied)
  const cover = Catalog.parts(def, rot);
  if (cover) {
    const sib = cover.map(([a, b, c, d], k) => part(k, [it.x + a, it.y + b, it.x + c, it.y + d], z, r + k / 100));
    for (const n of sib) n.sib = sib;
    return sib;
  }
  const f = Catalog.footprint(def, rot),
    rect = [it.x, it.y, it.x + f.w, it.y + f.h];
  return [node(it.id, 'item', rect, z, r, { ...o, solid: solidOf(p, rect) })];
}

function make({ items, shell, segs, grid, legacyZ: zOf }) {
  let count = 0;
  const ins = (rank = 0) => rank * 1e4 + count++;
  const nodes = [],
    byItem = new Map(),
    later = [],
    blocks = [],
    covers = [];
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
    if (own.length > 1 && own[0].sib) covers.push(own);
  });
  const W = wallNodes(shell, ins);
  nodes.push(...W.out);
  for (const sg of segs) {
    // today's z of a partition (web/office-draw-static.js); glass and planter are under 24 px: never tall
    const [x, y, side] = sg.v ? [sg.X, sg.y, 'w'] : [sg.x, sg.Y, 'n'],
      z = sg.v ? sg.X + sg.y + 0.5 : sg.x + 0.5 + sg.Y;
    // (planter: the edge is a planter's, drawn by the pantry's piece, not as a partition)
    const i = grid.idx(x, y),
      planter = i >= 0 && ((side === 'w' ? shell.edgeW[i] : shell.edgeN[i]) & PLANTER) !== 0;
    nodes.push(
      Object.assign(node('seg:' + edgeKey(x, y, side), 'seg', lineRect(x, y, side, 1), z, ins(30), { ref: sg }), {
        planter,
      }),
    );
  }
  const kids = rimNodes(shell, W.out, ins),
    tops = [];
  // a mount rides the strip its edge is on; a top piece one of the nodes it stands on, chosen once they are ordered
  for (const { p, doc } of later) {
    const { it, def } = p,
      rot = Rot.of(it, def),
      f = Catalog.footprint(def, rot);
    // a piece hung on a wall lies along its edge (at 'x,y,side', else its anchor's n edge, w on odd rotation)
    const [ax, ay, side] = it.at ? it.at.split(',') : [it.x, it.y, rot & 1 ? 'w' : 'n'],
      len = side === 'n' ? f.w : f.h,
      rect = def.layer === 'mount' ? lineRect(+ax, +ay, side, len) : [it.x, it.y, it.x + f.w, it.y + f.h];
    const o = { tall: def.height >= TALL, over: def.overhang || 0, ref: p },
      nd = node(it.id, 'item', rect, zOf(p) ?? rect[0] + rect[1], ins(rankOf(def.id)), o);
    Object.assign(nd, { slot: it.slot || 0, doc });
    if (def.layer === 'top') {
      nd.under = (it.on || []).flatMap(id => byItem.get(id) || []);
      if (nd.under.length) tops.push(nd);
      else nodes.push(nd);
    } else {
      // on a wall: a root of its own at its depth, after its strip (the wall cabinet goes after the fridge beside it,
      // as phase 1 drew it), its rectangle within its strip (the EXIT door's art is longer than its opening)
      const h = (nd.wall = W.edges.get(edgeKey(ax, ay, side)) || null);
      if (h) {
        [nd.x0, nd.y0] = [Math.max(nd.x0, h.x0), Math.max(nd.y0, h.y0)];
        [nd.x1, nd.y1] = [Math.max(nd.x0, Math.min(nd.x1, h.x1)), Math.max(nd.y0, Math.min(nd.y1, h.y1))];
      }
      nodes.push(nd);
    }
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
  for (const own of covers) partsIssue(own, out, pos, issues);
  const { inBlock, tiles } = blockCells(blocks, grid, pos);
  const { slot, cap } = slots(roots, end, pos, grid, issues, inBlock);
  return { nodes: out, pos, slot, issues, inBlock, blocks: tiles, cap };
}

// A piece drawn as parts (Catalog.parts) is drawn whole at the first of them: a node not its own drawn after that
// and behind a later part, their columns meeting, paints over the piece (issue 'order.parts', the first such node per
// part). The graph orders the piece as a whole (whole, above), so mostly a piece the rules refuse comes to this: a
// thing in its hole or on an edge inside its box is both behind a part and in front of another. It scans to the end
// of the order on purpose, not only to the later part: such a thing may be drawn after every part. A piece hung on a
// wall that one of the parts stands against (against, above: drawn after what stands against its wall, as for any
// rectangular piece there) is left out: drawn over the piece as it would be over a whole one, not a fault.
function partsIssue(own, out, pos, issues) {
  const at = own.map(n => pos.get(n.id)).sort((a, b) => a - b);
  for (let k = 1; k < at.length; k++) {
    const t = out[at[k]];
    for (let j = at[0] + 1; j < out.length; j++) {
      const n = out[j];
      if (own.includes(n) || !(n.x0 - n.y1 < t.x1 - t.y0 && t.x0 - t.y1 < n.x1 - n.y0) || !behind(n, t)) continue;
      if (own.some(a => against(a, n))) continue;
      const cells = [];
      for (let y = Math.floor(t.y0); y < t.y1; y++) for (let x = Math.floor(t.x0); x < t.x1; x++) cells.push([x, y]);
      issues.push({ code: 'order.parts', id: t.ref.it.id, by: n.id, cells });
      break;
    }
  }
}

// slot[cell] = 1 + the last index of the blocks (a node and what rides it) behind the cell whose columns meet the
// cell's [cx - cy - 1, cx - cy + 1]; each node visits only the diagonal band its columns cover. Out of a node's
// rectangle that is the rectangle wholly behind the cell; in it, some solid rectangle wholly behind and none wholly in
// front (an actor in a desk's chair row, on the smoking pad). A walkable cell with solid both ways, not itself under
// the node's solid, is an issue.
const sBehind = (s, cx, cy) => (s[2] <= cx || s[3] <= cy) && !(cx + 1 <= s[0] || cy + 1 <= s[1]);
const sFront = (s, cx, cy) => (cx + 1 <= s[0] || cy + 1 <= s[1]) && !(s[2] <= cx || s[3] <= cy);
function slots(roots, end, pos, grid, issues, inBlock) {
  const slot = new Int16Array(grid.w * grid.h),
    cap = new Int16Array(grid.w * grid.h).fill(0x7fff);
  for (const n of roots) {
    const s = end.get(n) + 1,
      p = pos.get(n.id),
      blk = n.blk ?? -1;
    for (let cy = grid.y0; cy < grid.y0 + grid.h; cy++) {
      const lo = Math.max(grid.x0, Math.floor(n.c0 - 1 + cy) + 1),
        hi = Math.min(grid.x0 + grid.w - 1, Math.ceil(n.c1 + 1 + cy) - 1);
      for (let cx = lo; cx <= hi; cx++) {
        const i = (cy - grid.y0) * grid.w + (cx - grid.x0);
        if (blk >= 0 && inBlock[i] === blk) continue;
        let back = false,
          front = false;
        if (cx + 1 <= n.x0 || cy + 1 <= n.y0) front = !(n.x1 <= cx || n.y1 <= cy);
        else if (n.x1 <= cx || n.y1 <= cy) back = true;
        else {
          const b = n.solid.some(r => sBehind(r, cx, cy)),
            f = n.solid.some(r => sFront(r, cx, cy)),
            own = n.solid.some(r => r[0] < cx + 1 && cx < r[2] && r[1] < cy + 1 && cy < r[3]);
          if (b && f && !own && grid.flags[i] & WALK) issues.push({ code: 'order.inside', id: n.id, cell: [cx, cy] });
          [back, front] = [b && !f, f && !b];
        }
        if (back && slot[i] < s) slot[i] = s;
        // on a block's cell: the first node outside it wholly in front, which no actor there may pass; by its art too
        // (a piece hung on a wall keeps its art's solid past the strip its rectangle is cut to: the EXIT door's, GĐ3
        // Task 11, a block moved right behind it)
        else if (inBlock[i] >= 0 && p < cap[i] && (front || (!back && n.wall && n.solid.some(r => sFront(r, cx, cy)))))
          cap[i] = p;
      }
    }
  }
  for (let i = 0; i < cap.length; i++)
    if (inBlock[i] >= 0 && cap[i] < slot[i])
      issues.push({ code: 'order.cap', cell: [grid.x0 + (i % grid.w), grid.y0 + Math.floor(i / grid.w)] });
  return { slot, cap };
}

// Off the grid (-1): 0, under everything. On a block drawn a tile at a time (its tiles left out of the cell's slot
// above), after each tile whose z is at most the actor's z, as today's merge drew it; never before what the cell's
// slot puts behind it, never past the first node outside the block wholly in front of the cell (cap).
function actorSlot(draw, grid, x, y, z) {
  if (typeof z !== 'number') throw new TypeError("actorSlot: z (the actor's depth of today) is required");
  const i = grid.idx(Math.floor(x), Math.floor(y));
  if (i < 0) return 0;
  const cell = draw.slot[i],
    b = draw.inBlock[i];
  if (b < 0) return cell;
  let s = cell;
  const t = draw.blocks[b];
  for (let k = 0; k < t.z.length; k++) if (t.z[k] <= z && t.pos[k] >= s) s = t.pos[k] + 1;
  return Math.max(cell, Math.min(s, draw.cap[i]));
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
