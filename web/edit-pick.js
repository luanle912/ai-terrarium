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
//                     def.height; widened by def.overhang columns) holds the point; then what the bake draws under
//                     them all (flat and low items: rugs, rocks, mushrooms), last in the document first. A box's
//                     screen shape is the convex hull of the footprint raised by its height: the point is in it when
//                     some height between base and top puts it on the footprint (no polygon built). Its base: a
//                     top piece on its host's surface, else FLOOR on a raised cell, else 0. No allocation per call;
//                     what it needs from a build (bases, the bake's items) is worked out once per Built.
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

// Per Built: each draw node's base z (NaN: not an item, never picked) and the bake's items (back to front).
const PICK = new WeakMap();
function pickOf(built) {
  let c = PICK.get(built);
  if (c) return c;
  const nodes = built.draw.nodes,
    raised = raisedOf(built),
    FZ = built.legacy.FLOOR_Z,
    base = new Float64Array(nodes.length),
    drawn = new Set();
  nodes.forEach((n, i) => {
    const p = n.ref;
    if (!p || !p.it || !p.def || (n.kind !== 'item' && n.kind !== 'part') || n.wall) return (base[i] = NaN);
    drawn.add(p.it.id);
    // a top piece stands on its host's top (web/office-draw-paint.js: surface.z, else its height)
    const host = p.def.layer === 'top' && n.host && n.host.ref && n.host.ref.def,
      top = host ? (host.surface ? host.surface.z : host.height) : 0;
    base[i] = top + (raised(n.x0, n.y0) ? FZ : 0);
  });
  // flat and low items are in the bake, under every node; the default's blockers and the scenery are not items to pick
  const under = built.items.filter(
    p => !drawn.has(p.it.id) && !p.it.hide && !p.it.at && p.def.layer !== 'scenery' && p.def.id !== 'blocker',
  );
  c = { base, under: under.reverse(), raised, FZ };
  PICK.set(built, c);
  return c;
}

// Is the scene point (px, py) inside the box [x0, x1) x [y0, y1) raised from z0 to z0 + h, over columns widened by
// `over`? u = x - y is the screen column; at height z the point is on cell row v = x + y = (py - OY + z) / 8.
function inBox(px, py, OX, OY, x0, y0, x1, y1, z0, h, over) {
  const u = (px - OX) / TW;
  if (u < x0 - y1 - over || u > x1 - y0 + over) return false;
  const uc = Math.max(x0 - y1, Math.min(x1 - y0, u)),
    lo = Math.max(2 * x0 - uc, 2 * y0 + uc),
    hi = Math.min(2 * x1 - uc, 2 * y1 + uc),
    v0 = (py - OY + z0) / TH,
    v1 = (py - OY + z0 + h) / TH;
  return v0 <= hi && v1 >= lo;
}

function pickItem(built, view, sx, sy) {
  const c = pickOf(built),
    nodes = built.draw.nodes,
    { OX, OY } = built.frame;
  toScene(sx, sy, view, PT);
  const [px, py] = PT;
  for (let i = nodes.length - 1; i >= 0; i--) {
    const z0 = c.base[i];
    if (z0 !== z0) continue;
    const n = nodes[i],
      { it, def } = n.ref,
      nx = it.nudge ? it.nudge[0] : 0,
      ny = it.nudge ? it.nudge[1] : 0;
    if (inBox(px, py, OX, OY, n.x0 + nx, n.y0 + ny, n.x1 + nx, n.y1 + ny, z0, def.height, def.overhang || 0))
      return it.id;
  }
  for (let i = 0; i < c.under.length; i++) {
    const { it, def } = c.under[i],
      f = def.size,
      [w, h] = it.f ? [f[1], f[0]] : f,
      x0 = it.x + (it.nudge ? it.nudge[0] : 0),
      y0 = it.y + (it.nudge ? it.nudge[1] : 0);
    if (inBox(px, py, OX, OY, x0, y0, x0 + w, y0 + h, c.raised(it.x, it.y) ? c.FZ : 0, def.height, 0)) return it.id;
  }
  return null;
}

export const EditPick = { tileToScreen, screenToTile, raisedOf, pickItem, FLOOR };
