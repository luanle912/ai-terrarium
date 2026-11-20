// The builder's picking (docs/specs/2026-11-20-island-builder-design.md §7.4): the screen to a cell and back, and the
// item under the pointer. Pure: no office-scene, no React, no DOM; numbers in, numbers out.
//   view = { k, OX, OY, LW, LH, cam: { tx, ty, z }, rect: { left, top, width } }: rect the scene wrapper's own box
//          (offsetLeft/Top, before the camera's transform) in the space the pointer's sx, sy are in (stage or client
//          px); cam the wrapper's transform, translate(tx, ty) scale(z) about its top-left (web/office-draw.js setCam);
//          k the screen px per scene px at zoom 1 (rect.width / LW, fractional on the page; rect.width stands in when k
//          is left out). A scene px (px, py) is on the screen at rect + cam.t + cam.z * k * (px, py).
//   tileToScreen(x, y, z, view)       [sx, sy]: the point x, y (cells, the projection PG's) z px up
//   screenToTile(sx, sy, view, raised) { x, y, z }: the cell under the point, PG turned round: u = (px - OX) / 16,
//                     v = (py - OY + z) / 8, x = (u + v) / 2, y = (v - u) / 2; tried at z = FLOOR (8) first, taken when
//                     raised(floor x, floor y) says that cell is on a raised floor, else z = 0. A lawn cell right
//                     behind a raised floor's back edge (x + 1, y + 1 raised) is under that floor's top as drawn, so
//                     the floor's cell comes back (the walls stand there anyway)
//   raisedOf(built)    (x, y) => bool: the office's floor and the restroom block's, once per Built
//   pickItem(built, view, sx, sy)  id | null: the item drawn front-most under the point: built.draw.nodes back to
//                     front, the first item (or part) whose box (its footprint, nudge along, from its base up
//                     def.height; widened by def.overhang columns; a wall piece's and a pendant's as boxOf below says)
//                     holds the point; then what the bake draws under
//                     them all (flat and low items: rugs, rocks, mushrooms), last in the document first. Only what
//                     the editor may move (or an event's piece) is picked: a click on the stairs, a window or the
//                     restroom falls through to the movable item behind it. A box's
//                     screen shape is the convex hull of the footprint raised by its height: the point is in it when
//                     some height between base and top puts it on the footprint (no polygon built). Its base: a
//                     top piece on its host's surface, else FLOOR on a raised cell, else 0. No allocation per call;
//                     what it needs from a build (bases, the bake's items) is worked out once per Built.
//   pickAny(built, view, sx, sy)   the same over every item, the fixed ones too: what the pointer is on when pickItem
//                     finds nothing (the "can't move" hint)
//   box(built, id, out)  out (7 numbers: x0, y0, x1, y1, z0, h, overhang) the box the item is picked by (an item
//                     drawn as parts: the box of all of them), or null when it has none (hidden, scenery, a blocker)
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
import { Catalog } from './catalog.js';
import { LayoutSlots } from './layout-slots.js';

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

function screenToTile(sx, sy, view, raised) {
  toScene(sx, sy, view, PT);
  const u = (PT[0] - view.OX) / TW;
  for (let z = FLOOR; ; z = 0) {
    const v = (PT[1] - view.OY + z) / TH,
      x = Math.floor((u + v) / 2),
      y = Math.floor((v - u) / 2);
    if (!z || (raised && raised(x, y))) return { x, y, z };
  }
}

// The office's floor (0..W, 0..H) and the restroom block's (legacy.WC), raised FLOOR_Z.
const RAISED = new WeakMap();
function raisedOf(built) {
  let f = RAISED.get(built);
  if (f) return f;
  const { W, H, WC } = built.legacy;
  f = (x, y) => (x >= 0 && y >= 0 && x < W && y < H) || (!!WC && x >= WC.x0 && x < WC.x1 && y >= WC.y0 && y < WC.y1);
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
// deep, from 0.6 of its height to 4 px over it (the wall cabinet's sprite runs 38-51.5 px, the neon sign's 32.5-58). A
// ceiling piece (the pendant) is picked by its shade only, round light.z (else just under its height), so it does not
// cover what stands under it.
function boxOf(B, o, n, p, raised, FZ) {
  const { it, def } = p,
    nx = it.nudge ? it.nudge[0] : 0,
    ny = it.nudge ? it.nudge[1] : 0,
    floor = raised(Math.floor(n.x0), Math.floor(n.y0)) ? FZ : 0;
  let [x0, y0, x1, y1] = [n.x0 + nx, n.y0 + ny, n.x1 + nx, n.y1 + ny],
    z0 = floor,
    h = def.height;
  if (def.layer === 'mount') {
    if (y0 === y1) y1 += 0.5;
    if (x0 === x1) x1 += 0.5;
    [z0, h] = [floor + def.height * 0.6, def.height * 0.4 + 4];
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
function pickOf(built) {
  let c = PICK.get(built);
  if (c) return c;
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
    boxOf(B, i * STRIDE, n, p, raised, FZ);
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
    const [w, h] = p.it.f ? [p.def.size[1], p.def.size[0]] : p.def.size;
    boxOf(U, i * STRIDE, { x0: p.it.x, y0: p.it.y, x1: p.it.x + w, y1: p.it.y + h }, p, raised, FZ);
    at.set(p.it.id, [U, i * STRIDE]);
  });
  c = { B, U, under, at };
  PICK.set(built, c);
  return c;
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
    if (B[o + 4] === B[o + 4] && (any || !B[o + 7]) && inBox(px, py, OX, OY, B, o)) return nodes[i].ref.it.id;
  }
  for (let i = 0; i < under.length; i++) {
    const o = i * STRIDE;
    if ((any || !U[o + 7]) && inBox(px, py, OX, OY, U, o)) return under[i].it.id;
  }
  return null;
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

export const EditPick = { tileToScreen, screenToTile, raisedOf, pickItem, pickAny, box, pickSlot, slots, FLOOR };
