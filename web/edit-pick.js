// The builder's picking (docs/specs/2026-11-20-island-builder-design.md §7.4): the screen to a cell and back, and the
// item under the pointer. Pure: no office-scene, no React, no DOM; numbers in, numbers out.
//   view = { k, OX, OY, LW, LH, cam: { tx, ty, z }, rect: { left, top, width } }: rect the scene wrapper's own box
//          (offsetLeft/Top, before the camera's transform) in the space the pointer's sx, sy are in (stage or client
//          px); cam the wrapper's transform, translate(tx, ty) scale(z) about its top-left (web/office-draw.js setCam);
//          k the screen px per scene px at zoom 1 (rect.width / LW, fractional on the page; rect.width stands in when k
//          is left out). A scene px (px, py) is on the screen at rect + cam.t + cam.z * k * (px, py).
//   tileToScreen(x, y, z, view)       [sx, sy]: the point x, y (cells, the projection PG's) z px up
//   screenToTile(sx, sy, view, raised, prev) { x, y, z }: the cell under the point, PG turned round: u = (px - OX)
//                     / 16, v = (py - OY + z) / 8, x = (u + v) / 2, y = (v - u) / 2; tried at z = FLOOR (8) first,
//                     taken when raised(floor x, floor y) says that cell is on a raised floor, else z = 0. A lawn cell
//                     right behind a raised floor's back edge (x + 1, y + 1 raised) is under that floor's top as
//                     drawn, so the floor's cell comes back (the walls stand there anyway). prev (optional): that very
//                     record back when the cell is the same (a pointer move inside a cell makes nothing)
//   screenToEdge(sx, sy, view, raised) { e, side, x, y } | null: the nearest of the four edges of the cell under the
//                     point (screenToTile's) when under EDGE_NEAR (1/4) of a cell from it, as 'x,y,n' | 'x,y,w' (a
//                     south edge the next row's n, an east one the next column's w); one record reused, its key made
//                     again only when the edge changed (GĐ3 Task 13)
//   screenToWallEdge(sx, sy, view, built, def)  the same record for a hung piece of def: the edge whose wall face, at
//                     the band def.mount, is under the point (the frontmost); none: screenToEdge's (GĐ5 FW5)
//   raisedOf(built)    (x, y) => bool: a cell of a floor at level 1 (built.shell.level) or of a raised restroom block
//                     (legacy.WC.lv), from a typed array over the grid made once per Built (GĐ3 Task 13: lv 0
//                     buildings and a flat restroom are not raised)
//   pickItem(built, view, sx, sy)  id | null: the item drawn front-most under the point: built.draw.nodes back to
//                     front, the first item (or part) whose box (its footprint, nudge along, from its base up
//                     def.height; widened by def.overhang columns; a wall piece's and a pendant's as boxOf below says)
//                     holds the point (C27: a piece on a counter or a pendant found there yields to a host whose
//                     front, its south or east face, the point is on: hostFront); then what the bake draws under
//                     them all (flat and low items: rugs, rocks, mushrooms), last in the document first; then the big
//                     scenery by the cell under the point (on the lawn), as low items are (GĐ4b Task 4; the falls
//                     movable since Task 5): a falls, a fishing chair, then a lake's or a mountain's mask, then a
//                     mountain's shadow (its picture stands over it), the first of these the cell holds. Only what
//                     the editor may move (or an event's piece) is picked: a click on the stairs, a window or the
//                     restroom falls through to the movable item behind it. A box's
//                     screen shape is the convex hull of the footprint raised by its height: the point is in it when
//                     some height between base and top puts it on the footprint (no polygon built). Its base: a
//                     top piece on its host's surface, else FLOOR on a raised cell, else 0. No allocation per call;
//                     what it needs from a build (bases, the bake's items) is worked out once per Built.
//   pickAny(built, view, sx, sy)   the same over every item, the fixed ones too: what the pointer is on when pickItem
//                     finds nothing (the "can't move" hint)
//   box(built, id, out)  out (7 numbers: x0, y0, x1, y1, z0, h, overhang) the box the item is picked by (an item
//                     drawn as parts: the box of all of them; a lake or a mountain: its mask's box, its height up),
//                     or null when it has none (hidden, a blocker)
//   pickSlot(built, view, sx, sy, d, self)  { host, slot, ... } | null: where a counter-top piece of definition d
//                     (layer 'top') goes under the point: the nearest free slot (none holds it but `self`, the piece
//                     being dragged) of the front-most host (an item with a surface) whose pick box holds the point,
//                     else the nearest free slot of any host within SNAP scene px; null for no such slot or a d not
//                     'top'. The answer is one of slots(built)'s records (no allocation per call); O(hosts) per call,
//                     the hosts bounded by the catalogue's maxes (the surfaces' sum is 64, desks included), each
//                     first tried by its screen columns
//   slots(built)       the build's slots, worked out once per Built: [{ host, slot, ax, ay, px, py, by }]: ax, ay the
//                     piece's art origin (cells; web/layout-slots.js), px, py its foot in scene px (on the host's
//                     surface.z), by the piece holding it (id) or null
//   pathCells(doc)     Map cell key (x * 65536 + y) -> style of the document's path tiles (k 'tiles'), made once per
//                     paths array (every edit of them replaces it); pathRun(doc, x, y) { path, st, edges } | null: the
//                     run of the path cell x, y (R9 Task 4): its 4-connected cells of one style, path [[x, y]] in (y,
//                     x) order, edges its outline once (an Int32Array of x, y, a: a 1 the edge from (x, y) along +x,
//                     0 along +y); null where no tile lies. flood(at, k, seen, out) the run from key k into seen
//                     (and out, an array of keys, when given): its size
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import { LayoutSlots } from './layout-slots.js';
import { SceneryStamp } from './scenery-stamp.js';
import { sideOk, spanOf } from './mount-side.js';

const TW = 16,
  TH = 8,
  FLOOR = 8;

// Screen px per scene px, and the scene px the screen point is at (into out).
const scale = view => (view.k || view.rect.width / view.LW) * view.cam.z;
function toScene(sx, sy, view, out) {
  const s = scale(view);
  out[0] = (sx - view.rect.left - view.cam.tx) / s;
  out[1] = (sy - view.rect.top - view.cam.ty) / s;
  return out;
}
const PT = [0, 0];

function tileToScreen(x, y, z, view) {
  const s = scale(view),
    px = view.OX + (x - y) * TW,
    py = view.OY + (x + y) * TH - z;
  return [view.rect.left + view.cam.tx + s * px, view.rect.top + view.cam.ty + s * py];
}

// The point under the screen point into out ({ x, y, z, fx, fy }: the cell, its height, where in it 0..1).
function tileInto(sx, sy, view, raised, out) {
  toScene(sx, sy, view, PT);
  const u = (PT[0] - view.OX) / TW;
  for (let z = FLOOR; ; z = 0) {
    const v = (PT[1] - view.OY + z) / TH,
      x = Math.floor((u + v) / 2),
      y = Math.floor((v - u) / 2);
    if (!z || (raised && raised(x, y))) {
      out.x = x;
      out.y = y;
      out.z = z;
      out.fx = (u + v) / 2 - x;
      out.fy = (v - u) / 2 - y;
      return out;
    }
  }
}
const AT = { x: 0, y: 0, z: 0, fx: 0, fy: 0 };
function screenToTile(sx, sy, view, raised, prev = null) {
  const t = tileInto(sx, sy, view, raised, AT);
  if (prev && prev.x === t.x && prev.y === t.y && prev.z === t.z) return prev;
  return { x: t.x, y: t.y, z: t.z };
}
// The edge nearest the point among the four of the cell under it, when under EDGE_NEAR of a cell from it: the cell's
// own north (n) or west (w) edge, or its south (the next row's n) or east (the next column's w); else null. One record
// reused: e (the key 'x,y,n' | 'x,y,w') is made again only when the edge changed.
const EDGE_NEAR = 0.25,
  EDGE = { e: '', side: 'n', x: NaN, y: NaN };
function screenToEdge(sx, sy, view, raised) {
  const t = tileInto(sx, sy, view, raised, AT),
    n = t.fy,
    s = 1 - t.fy,
    w = t.fx,
    e = 1 - t.fx,
    min = Math.min(n, s, w, e);
  if (!(min < EDGE_NEAR)) return null;
  let x = t.x,
    y = t.y,
    side = 'n';
  if (min !== n) {
    if (min === s) y++;
    else if (min === w) side = 'w';
    else (side = 'w'), x++;
  }
  if (EDGE.x !== x || EDGE.y !== y || EDGE.side !== side) {
    EDGE.x = x;
    EDGE.y = y;
    EDGE.side = side;
    EDGE.e = x + ',' + y + ',' + side;
  }
  return EDGE;
}

// The wall edge whose face, where a hung piece of def hangs on it (the band def.mount up from its floor: FLOOR on a
// raised one, built.shell.edgeLv), is under the point (GĐ5 FW5: the hung pieces' ghost snaps to the wall being
// pointed at, not to the floor's edge under the point, which lies a cell or two behind the wall's face). Of the edges
// that hold a wall it may hang on (built.shell.edgeN, edgeW: a wall; a low one for a piece hung low enough,
// Catalog.hangsOn), the frontmost whose face holds the point; none: screenToEdge's (the floor's edge, so the ghost
// still follows and the rules say why). Never an edge on a side def does not hang on (the wall decor: back walls only,
// web/mount-side.js sideOk; null instead). The same reused record.
const E_WALL = 1, // BuildShell.E: WALL, LOW
  E_LOW = 2;
function screenToWallEdge(sx, sy, view, built, def) {
  const sh = built && built.shell,
    g = built && built.grid,
    m = def && def.mount,
    WALLED = E_WALL | (def && Catalog.hangsOn(def, 'low') ? E_LOW : 0);
  if (!sh || !g || !sh.edgeN || !m) return screenToEdge(sx, sy, view, built ? raisedOf(built) : null);
  toScene(sx, sy, view, PT);
  const c = (PT[0] - view.OX) / TW,
    Y = PT[1] - view.OY;
  let bx = 0,
    by = 0,
    bside = '',
    best = -Infinity;
  for (const side of SIDES) {
    // (a piece that hangs on one side only is offered no other: web/mount-side.js sideOk)
    if (!sideOk(def.id, side)) continue;
    // the edge's column k = x - y, how far along it the point lies (t, 0..1), its floor line there: 8 (x + y) + 8 t
    const k = side === 'n' ? Math.floor(c) : Math.ceil(c),
      t = side === 'n' ? c - k : k - c,
      lo = Math.ceil((Y + m[0] - TH * t) / TH),
      hi = Math.floor((Y + m[1] + FLOOR - TH * t) / TH);
    for (let s = hi; s >= lo; s--) {
      if ((s - k) % 2 || s <= best) continue;
      const x = (k + s) / 2,
        y = (s - k) / 2,
        i = g.idx(x, y);
      if (i < 0 || !((side === 'n' ? sh.edgeN[i] : sh.edgeW[i]) & WALLED)) continue;
      const f = sh.edgeLv && sh.edgeLv(x, y, side) >= 1 ? FLOOR : 0,
        line = TH * s + TH * t;
      if (Y <= line - m[0] - f && Y >= line - m[1] - f) {
        (best = s), (bx = x), (by = y), (bside = side);
        break;
      }
    }
  }
  if (best === -Infinity) {
    const e = screenToEdge(sx, sy, view, raisedOf(built));
    return e && sideOk(def.id, e.side) ? e : null;
  }
  if (EDGE.x !== bx || EDGE.y !== by || EDGE.side !== bside) {
    EDGE.x = bx;
    EDGE.y = by;
    EDGE.side = bside;
    EDGE.e = bx + ',' + by + ',' + bside;
  }
  return EDGE;
}
const SIDES = ['n', 'w'];

// The raised cells, by level (Task 13 carry): a cell of a floor at level 1 (built.shell.level), the restroom block's
// cells at its own level (legacy.WC.lv: the floor it is set against), once per Built in a typed array over the grid.
// (the kept one looked up apart from the making: a function whose closures capture its locals allocates their
// context on every call, the early return too: a pointer move asks once or twice a move)
const RAISED = new WeakMap();
const raisedOf = built => RAISED.get(built) || makeRaised(built);
function makeRaised(built) {
  let f;
  const g = built.grid,
    lv = built.shell && built.shell.level,
    WC = built.legacy.WC;
  if (!g || !lv) {
    // a build with no shell (none made since GĐ3): the office's box and the restroom's
    const { W, H } = built.legacy;
    f = (x, y) => (x >= 0 && y >= 0 && x < W && y < H) || (!!WC && x >= WC.x0 && x < WC.x1 && y >= WC.y0 && y < WC.y1);
  } else {
    const up = new Uint8Array(g.w * g.h),
      idx = g.idx;
    for (let i = 0; i < up.length; i++) up[i] = lv[i] === 1 ? 1 : 0;
    if (WC && !WC.none)
      for (let y = WC.y0; y < WC.y1; y++)
        for (let x = WC.x0; x < WC.x1; x++) {
          const i = idx(x, y);
          if (i >= 0) up[i] = WC.lv === 0 ? 0 : 1;
        }
    f = (x, y) => {
      const i = idx(x, y);
      return i >= 0 && up[i] === 1;
    };
  }
  RAISED.set(built, f);
  return f;
}

// Per Built: each draw node's pick box (B: x0, y0, x1, y1, z0, h, over, fixed; z0 NaN: not an item, never picked;
// fixed 1: neither movable nor an event's piece, picked by pickAny only), the bake's items (back to front, each with
// its box in U) and where each item's box is (at: id -> [array, offset]: its node's, or for an item of several nodes,
// its parts, the box of them all, in M).
const PICK = new WeakMap(),
  STRIDE = 8;
const fixedOf = def => (Catalog.placeable(def) && (def.movable || def.event) ? 0 : 1);
// The box an item is picked by: its footprint (nudge along) from its base up def.height, as drawn. A piece hung on a
// wall (layer mount; its node a line along its strip) is drawn high on the wall, standing a little off it: half a cell
// deep, over the band its def.mount says it takes and 4 px over it (GĐ3 Task 14b: the clock's 33-55 where its face is,
// a window's 15-56, a door's 0-48; the wall cabinet's sprite, 38-51.5, in its 30-54; the neon sign, its tube
// 32.5-40 too, in its 32-58), or with no mount from 0.6 of its height to 4 px over it. A
// ceiling piece (the pendant) is picked by its shade only, round light.z (else just under its height), so it does not
// cover what stands under it. A hung piece's base is its wall's floor (shell.edgeLv: the higher cell beside its edge,
// as ShellPaint draws it, GĐ3 Task 14b), not the cell its node starts at (on a south or east wall, the lawn).
function boxOf(B, o, n, p, raised, FZ, shell) {
  const { it, def } = p,
    nx = it.nudge ? it.nudge[0] : 0,
    ny = it.nudge ? it.nudge[1] : 0,
    floor =
      def.layer === 'mount' && typeof it.at === 'string' && shell && shell.edgeLv
        ? wallLift(shell, it.at, FZ)
        : raised(Math.floor(n.x0), Math.floor(n.y0))
          ? FZ
          : 0;
  let [x0, y0, x1, y1] = [n.x0 + nx, n.y0 + ny, n.x1 + nx, n.y1 + ny],
    z0 = floor,
    h = def.height;
  if (def.layer === 'mount') {
    // one hung on an edge: its span [u, u + its length) along it (a door: its one edge), as the rules have it and its
    // art is centred on (web/mount-side.js artU), not its node's line (that one is its footprint's, unflipped)
    if (typeof it.at === 'string') {
      hungSpan(it, def);
      (x0 = SPAN[0]), (y0 = SPAN[1]), (x1 = SPAN[2]), (y1 = SPAN[3]);
    }
    if (y0 === y1) y1 += 0.5;
    if (x0 === x1) x1 += 0.5;
    const m0 = def.mount ? def.mount[0] : def.height * 0.6,
      m1 = def.mount ? def.mount[1] : def.height;
    [z0, h] = [floor + m0, m1 + 4 - m0];
  } else if (def.layer === 'ceiling') [z0, h] = [floor + (def.light ? def.light.z - 8 : def.height - 12), 12];
  else if (def.layer === 'top') {
    // a top piece stands on its host's top (web/office-draw-paint.js: surface.z, else its height); its art (the
    // espresso machine, the grinder: under half a cell) is far smaller than its cells, so it is picked by 0.6 of them
    // from where its art starts, and the counter under it stays pickable
    const host = n.host && n.host.ref && n.host.ref.def;
    if (host) z0 += host.surface ? host.surface.z : host.height;
    [x1, y1] = [x0 + (x1 - x0) * 0.6, y0 + (y1 - y0) * 0.6];
  }
  B[o] = x0;
  B[o + 1] = y0;
  B[o + 2] = x1;
  B[o + 3] = y1;
  B[o + 4] = z0;
  B[o + 5] = h;
  B[o + 6] = def.layer === 'mount' || def.layer === 'ceiling' ? 0 : def.overhang || 0;
  B[o + 7] = fixedOf(def);
}
// A hung piece's span along its edge (web/mount-side.js spanOf) into SPAN [x0, y0, x1, y1] (a line: x0 === x1 or
// y0 === y1).
const SPAN = [0, 0, 0, 0];
function hungSpan(it, def) {
  const a = it.at.indexOf(','),
    b = it.at.indexOf(',', a + 1),
    x = +it.at.slice(0, a),
    y = +it.at.slice(a + 1, b),
    [a0, a1] = spanOf(def, it.u || 0),
    n = it.at.slice(b + 1) === 'n';
  SPAN[0] = n ? x + a0 : x;
  SPAN[1] = n ? y : y + a0;
  SPAN[2] = n ? x + a1 : x;
  SPAN[3] = n ? y : y + a1;
}
// the lift of a wall's edge 'x,y,side' (FZ on a raised floor, else 0)
function wallLift(shell, at, FZ) {
  const a = at.indexOf(','),
    b = at.indexOf(',', a + 1);
  return shell.edgeLv(+at.slice(0, a), +at.slice(a + 1, b), at.slice(b + 1)) >= 1 ? FZ : 0;
}
// (apart from the making, as raisedOf)
const pickOf = built => PICK.get(built) || makePick(built);
function makePick(built) {
  let c;
  const nodes = built.draw.nodes,
    raised = raisedOf(built),
    FZ = built.legacy.FLOOR_Z,
    B = new Float64Array(nodes.length * STRIDE),
    drawn = new Set(),
    at = new Map(),
    many = new Map();
  nodes.forEach((n, i) => {
    const p = n.ref;
    if (!p || !p.it || !p.def || (n.kind !== 'item' && n.kind !== 'part')) return (B[i * STRIDE + 4] = NaN);
    drawn.add(p.it.id);
    boxOf(B, i * STRIDE, n, p, raised, FZ, built.shell);
    if (!at.has(p.it.id)) at.set(p.it.id, [B, i * STRIDE]);
    else (many.get(p.it.id) || many.set(p.it.id, [at.get(p.it.id)[1]]).get(p.it.id)).push(i * STRIDE);
  });
  // a piece drawn as parts: its box holds them all (the lowest base to the highest top; overhang, fixed: its first's)
  const M = new Float64Array(many.size * STRIDE);
  let m = 0;
  for (const [id, list] of many) {
    const o = m++ * STRIDE;
    for (let j = 0; j < STRIDE; j++) M[o + j] = B[list[0] + j];
    let top = M[o + 4] + M[o + 5];
    for (const b of list) {
      M[o] = Math.min(M[o], B[b]);
      M[o + 1] = Math.min(M[o + 1], B[b + 1]);
      M[o + 2] = Math.max(M[o + 2], B[b + 2]);
      M[o + 3] = Math.max(M[o + 3], B[b + 3]);
      M[o + 4] = Math.min(M[o + 4], B[b + 4]);
      top = Math.max(top, B[b + 4] + B[b + 5]);
    }
    M[o + 5] = top - M[o + 4];
    at.set(id, [M, o]);
  }
  // flat and low items are in the bake, under every node; the default's blockers and the scenery are not items to pick
  const under = built.items
    .filter(p => !drawn.has(p.it.id) && !p.it.hide && !p.it.at && p.def.layer !== 'scenery' && p.def.id !== 'blocker')
    .reverse();
  const U = new Float64Array(under.length * STRIDE);
  under.forEach((p, i) => {
    const [w, h] = Rot.size(p.def.size[0], p.def.size[1], Rot.of(p.it, p.def));
    boxOf(U, i * STRIDE, { x0: p.it.x, y0: p.it.y, x1: p.it.x + w, y1: p.it.y + h }, p, raised, FZ);
    at.set(p.it.id, [U, i * STRIDE]);
  });
  c = { B, U, under, at, ...sceneryOf(built, at) };
  PICK.set(built, c);
  return c;
}
// The big scenery by cell (GĐ4b Task 4): over the build's grid, the item each cell picks (index + 1 into ids, 0 none):
// top any, topM the first movable; ranked falls, a fishing chair (hidden too: the default's, GĐ4b Q8), a lake's or
// mountain's mask, a mountain's shadow. A lake's and a mountain's box goes into at (its mask's box, its definition's
// height).
const RANK = { falls: 0, chair: 1, mask: 2, shadow: 3 };
function sceneryOf(built, at) {
  const g = built.grid,
    ids = [],
    fixed = [],
    N = g ? g.w * g.h : 0,
    rank = new Uint8Array(N).fill(255),
    rankM = new Uint8Array(N).fill(255),
    top = new Int32Array(N),
    topM = new Int32Array(N);
  if (!g) return { SC: { ids, top, topM } };
  const put = (x, y, n, r) => {
    const i = g.idx(x, y);
    if (i < 0) return;
    if (r < rank[i]) (rank[i] = r), (top[i] = n);
    if (!fixed[n - 1] && r < rankM[i]) (rankM[i] = r), (topM[i] = n);
  };
  for (const { it, def } of built.items) {
    const chair = def.id === 'fishing-chair';
    // (a hidden fishing chair, the default's, is picked too: the builder shows it dashed, GĐ4b Q8)
    if ((it.hide && !chair) || it.at || !Number.isInteger(it.x) || !Number.isInteger(it.y)) continue;
    const S = def.layer === 'scenery' ? SceneryStamp.of(def.id) : null,
      falls = def.id === 'scenery.falls';
    if (!falls && !chair && !(S && (S.kind === 'lake' || S.kind === 'mountain'))) continue;
    ids.push(it.id);
    fixed.push(fixedOf(def) === 1);
    const n = ids.length;
    if (falls || chair) {
      put(it.x, it.y, n, falls ? RANK.falls : RANK.chair);
      // a hidden chair is no node: its box its cell, up its height
      if (chair && !at.has(it.id)) {
        const o = new Float64Array(STRIDE);
        o.set([it.x, it.y, it.x + 1, it.y + 1, 0, def.height || 0, 0, fixedOf(def)]);
        at.set(it.id, [o, 0]);
      }
      continue;
    }
    const cells = S.kind === 'lake' ? S.cells : [...S.cells, ...S.pool];
    for (const [dx, dy] of cells) put(it.x + dx, it.y + dy, n, RANK.mask);
    if (S.kind === 'mountain') for (const [dx, dy] of S.shadow) put(it.x + dx, it.y + dy, n, RANK.shadow);
    // its box: the mask's, from the lawn up its height
    const o = new Float64Array(STRIDE);
    o.set([it.x, it.y, it.x + S.w, it.y + S.h, 0, def.height || 0, 0, fixedOf(def)]);
    at.set(it.id, [o, 0]);
  }
  return { SC: { ids, top, topM } };
}

// Is the scene point (px, py) inside the box [x0, x1) x [y0, y1) raised from z0 to z0 + h, over columns widened by
// `over`? u = x - y is the screen column; at height z the point is on cell row v = x + y = (py - OY + z) / 8.
function inBox(px, py, OX, OY, B, o) {
  const x0 = B[o],
    y0 = B[o + 1],
    x1 = B[o + 2],
    y1 = B[o + 3],
    z0 = B[o + 4],
    h = B[o + 5],
    over = B[o + 6];
  const u = (px - OX) / TW;
  if (u < x0 - y1 - over || u > x1 - y0 + over) return false;
  const uc = Math.max(x0 - y1, Math.min(x1 - y0, u)),
    lo = Math.max(2 * x0 - uc, 2 * y0 + uc),
    hi = Math.min(2 * x1 - uc, 2 * y1 + uc),
    v0 = (py - OY + z0) / TH,
    v1 = (py - OY + z0 + h) / TH;
  return v0 <= hi && v1 >= lo;
}

// Is the scene point on the box's front: its south face (y = y1) or its east one (x = x1), from z0 to z0 + h?
function onFront(px, py, OX, OY, B, o) {
  const x0 = B[o],
    y0 = B[o + 1],
    x1 = B[o + 2],
    y1 = B[o + 3],
    z0 = B[o + 4],
    top = z0 + B[o + 5],
    u = (px - OX) / TW,
    q = py - OY;
  if (u >= x0 - y1 && u <= x1 - y1) {
    const z = TH * (u + 2 * y1) - q;
    if (z >= z0 && z <= top) return true;
  }
  if (u >= x1 - y1 && u <= x1 - y0) {
    const z = TH * (2 * x1 - u) - q;
    if (z >= z0 && z <= top) return true;
  }
  return false;
}
// C27: a piece on a counter or hanging from the ceiling is never in front of a counter's face: a point on the front of
// a host (an item with a surface, front-most first) picks the host, not the sink on it or the pendant over it.
function hostFront(built, px, py, OX, OY, any) {
  const { hosts } = slotsOf(built);
  for (let i = 0; i < hosts.length; i++) {
    const hb = hosts[i].box;
    if (hb && (any || !hb[0][hb[1] + 7]) && onFront(px, py, OX, OY, hb[0], hb[1])) return hosts[i].id;
  }
  return null;
}
const OVER = new Set(['top', 'ceiling']);

// The front-most item under the point; any: the fixed ones too.
function pick(built, view, sx, sy, any) {
  const { B, U, under } = pickOf(built),
    nodes = built.draw.nodes,
    { OX, OY } = built.frame;
  toScene(sx, sy, view, PT);
  const px = PT[0],
    py = PT[1];
  for (let i = nodes.length - 1; i >= 0; i--) {
    const o = i * STRIDE;
    if (!(B[o + 4] === B[o + 4] && (any || !B[o + 7]) && inBox(px, py, OX, OY, B, o))) continue;
    const ref = nodes[i].ref;
    return (OVER.has(ref.def.layer) && hostFront(built, px, py, OX, OY, any)) || ref.it.id;
  }
  for (let i = 0; i < under.length; i++) {
    const o = i * STRIDE;
    if ((any || !U[o + 7]) && inBox(px, py, OX, OY, U, o)) return under[i].it.id;
  }
  // the big scenery: by the lawn's cell under the point
  const { SC } = pickOf(built);
  if (!SC.ids.length) return null;
  const u = (px - OX) / TW,
    v = (py - OY) / TH,
    j = built.grid.idx(Math.floor((u + v) / 2), Math.floor((v - u) / 2)),
    n = j < 0 ? 0 : any ? SC.top[j] : SC.topM[j];
  return n ? SC.ids[n - 1] : null;
}
const pickItem = (built, view, sx, sy) => pick(built, view, sx, sy, false);
const pickAny = (built, view, sx, sy) => pick(built, view, sx, sy, true);

function box(built, id, out) {
  const a = pickOf(built).at.get(id);
  if (!a) return null;
  for (let j = 0; j < 7; j++) out[j] = a[0][a[1] + j];
  return out;
}

// Per Built: every host's slots (records, front-most host first) and each host's pick box.
const SLOTS = new WeakMap(),
  SNAP = 12;
function slotsOf(built) {
  let c = SLOTS.get(built);
  if (c) return c;
  const { OX, OY } = built.frame,
    raised = raisedOf(built),
    FZ = built.legacy.FLOOR_Z,
    pos = built.draw.pos,
    at = pickOf(built).at,
    hosts = [],
    list = [],
    byHost = new Map();
  for (const { it, def } of built.items) {
    if (!def.surface || it.on || it.at || it.hide || !at.has(it.id)) continue;
    const z = (raised(it.x, it.y) ? FZ : 0) + def.surface.z,
      own = [];
    for (let i = 0; i < def.surface.slots.length; i++) {
      const [ax, ay] = LayoutSlots.at(it, def, i),
        r = { host: it.id, slot: i, ax, ay, px: OX + (ax - ay) * TW, py: OY + (ax + ay) * TH - z, by: null };
      own.push(r);
      list.push(r);
    }
    byHost.set(it.id, own);
    hosts.push({ id: it.id, box: at.get(it.id), own, pos: pos.has(it.id) ? pos.get(it.id) : -1 });
  }
  // the slot each piece on a host holds (its own, else the nearest: the default's pieces)
  for (const { it } of built.items) {
    const own = it.on && byHost.get(it.on[0]);
    if (!own) continue;
    const h = built.byId.get(it.on[0]),
      r = own[LayoutSlots.slotOf(it, h.it, h.def)];
    if (r && r.by === null) r.by = it.id;
  }
  hosts.sort((a, b) => b.pos - a.pos);
  SLOTS.set(built, (c = { hosts, list }));
  return c;
}
const slots = built => slotsOf(built).list;

// The nearest record of `own` free for self to (px, py) within `max` scene px, or null.
function nearest(own, px, py, self, max) {
  let best = null,
    bd = max * max;
  for (let i = 0; i < own.length; i++) {
    const r = own[i];
    if (r.by !== null && r.by !== self) continue;
    const d = (r.px - px) * (r.px - px) + (r.py - py) * (r.py - py);
    if (d < bd) (bd = d), (best = r);
  }
  return best;
}
function pickSlot(built, view, sx, sy, d, self = null) {
  const def = Catalog.get(d);
  if (!def || def.layer !== 'top') return null;
  const { hosts } = slotsOf(built),
    { OX, OY } = built.frame;
  toScene(sx, sy, view, PT);
  const px = PT[0],
    py = PT[1];
  for (let i = 0; i < hosts.length; i++) {
    const hb = hosts[i].box;
    if (hb && inBox(px, py, OX, OY, hb[0], hb[1])) return nearest(hosts[i].own, px, py, self, Infinity);
  }
  let best = null;
  for (let i = 0; i < hosts.length; i++) {
    const r = nearest(hosts[i].own, px, py, self, SNAP);
    if (r && (!best || Math.hypot(r.px - px, r.py - py) < Math.hypot(best.px - px, best.py - py))) best = r;
  }
  return best;
}

// ---- the paths' runs (R9 Task 4): 4-connected cells of one style
const PCELLS = new WeakMap(),
  NO_CELLS = new Map(),
  KEY = 65536,
  N4 = [1, 0, -1, 0, 0, 1, 0, -1];
function pathCells(doc) {
  const list = doc.paths;
  if (!list || !list.length) return NO_CELLS;
  let at = PCELLS.get(list);
  if (at) return at;
  at = new Map();
  for (const p of list) if (p.k === 'tiles') for (let i = 0; i < p.n; i++) at.set((p.x + i) * KEY + p.y, p.st);
  PCELLS.set(list, at);
  return at;
}
function flood(at, k, seen, out = null) {
  const st = at.get(k),
    todo = [k];
  let n = 0;
  seen.add(k);
  while (todo.length) {
    const c = todo.pop(),
      x = Math.floor(c / KEY),
      y = c % KEY;
    n++;
    if (out) out.push(c);
    for (let i = 0; i < 8; i += 2) {
      const qx = x + N4[i],
        qy = y + N4[i + 1],
        q = qx * KEY + qy;
      // (no cell below 0: the island's cells never are, and a key x * KEY + y is one cell's only for 0 <= y < KEY)
      if (qx >= 0 && qy >= 0 && !seen.has(q) && at.get(q) === st) seen.add(q), todo.push(q);
    }
  }
  return n;
}
function pathRun(doc, x, y) {
  const at = pathCells(doc),
    k = x * KEY + y;
  if (x < 0 || y < 0 || !at.has(k)) return null;
  const seen = new Set(),
    keys = [];
  flood(at, k, seen, keys);
  keys.sort((a, b) => (a % KEY) - (b % KEY) || a - b);
  const path = keys.map(c => [Math.floor(c / KEY), c % KEY]),
    e = [];
  for (const [cx, cy] of path) {
    if (!seen.has(cx * KEY + cy - 1)) e.push(cx, cy, 1);
    if (!seen.has(cx * KEY + cy + 1)) e.push(cx, cy + 1, 1);
    if (!seen.has((cx - 1) * KEY + cy)) e.push(cx, cy, 0);
    if (!seen.has((cx + 1) * KEY + cy)) e.push(cx + 1, cy, 0);
  }
  return { path, st: at.get(k), edges: Int32Array.from(e) };
}

export const EditPick = {
  ...{ tileToScreen, screenToTile, screenToEdge, screenToWallEdge, raisedOf, pickItem, pickAny, box, pickSlot, slots },
  ...{ pathCells, pathRun, flood, FLOOR, EDGE_NEAR },
};
