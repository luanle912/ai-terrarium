// The builder's direction arrows (docs/specs/2026-12-05-asset-4dir-rotation-design.md §4.4): split out of
// web/edit-overlay.js, which draws them over its other marks. On the ghost of the piece being placed and on each
// selected piece, an arrow on the floor from the piece's middle out past its front, along Rot.frontVec(r, def.face0);
// a 2-way piece with no front (def.rot 2, face0 null: a bench, a rug) a double-headed one along the axis it lies on
// (its own x axis turned by r: Rot.frontVec(r, 'se')); nothing for a piece that does not turn (rot 1).
//   EditOverlayDir.kind(def) -> 'arrow' | 'axis' | null   what def's pieces show
//   EditOverlayDir.draw(ctx, st, raised)  the arrows of state st (an EditState state: its built, sel, tool,
//                     placing) on ctx (the overlay's, in scene px); raised(x, y) whether the cell is on a raised floor
//                     (EditPick.raisedOf). A selected piece's arrow lies on its pick box's floor (EditPick.box), the
//                     ghost's on the cell under the pointer (a counter-top piece's on its host's top)
//   EditOverlayDir.feet(def, r) -> [[dx, dy, ch]]  def's footprint cells turned r (Catalog.footprint), kept per
//                     definition and r: the overlay's ghost and hidden cells
//   EditOverlayDir.arrow(def, r, x0, y0, x1, y1, out) -> 0 | 1 | 2   the arrow's points on a box (cells) into out (12
//                     numbers): the one geometry of these arrows and the /assets diagram's (see arrow below)
//   EditOverlayDir.OUT, HEAD, WING   the arrow's measures in cells
// Cost: a few path calls per arrow; nothing allocated per draw (module scratch, Rot's frozen vectors).
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import { EditPick } from './edit-pick.js';

const TW = 16,
  TH = 8,
  FLOOR = EditPick.FLOOR,
  OUT = 0.45, // (how far past the piece's front edge the tip reaches, cells)
  HEAD = 0.42, // (the head's length and half its width, cells)
  WING = 0.26,
  INK = '#1b1f2a',
  LIT = '#ffd166',
  SOLID = Object.freeze([]);

const kind = def => {
  const m = Catalog.rotOf(def);
  return m < 2 ? null : def.face0 ? 'arrow' : m === 2 ? 'axis' : null;
};

// The box being marked (cells: x0, y0, x1, y1), its floor (px) and the frame's origin (OX, OY): numbers in one typed
// array (set by draw(), read by path()), so a draw boxes none of them.
const BX = new Float64Array(7),
  A = new Float64Array(7),
  X0 = 0,
  Y0 = 1,
  X1 = 2,
  Y1 = 3,
  Z = 4,
  OX = 5,
  OY = 6,
  // the arrow's points (arrow() writes them, path() strokes them)
  G = new Float64Array(12);

// The arrow of def turned r on the box (x0, y0)-(x1, y1) (cells), written into out (12 numbers, cells): the tail
// (out[0], out[1]) and the tip (out[2], out[3]) of its line, from the middle out past the front edge along
// Rot.frontVec(r, def.face0) (an axis: from end to end along Rot.frontVec(r, 'se')); the tip's head, its two wings
// HEAD back from the tip and WING to either side (out[4..7]); an axis's head at its tail (out[8..11]). Returns 0 (no
// arrow: kind null), 1 (an arrow) or 2 (a double-headed axis). The one geometry of the builder's arrows and the
// /assets diagram's (web/assets-ui-place.js arrowOf); it allocates nothing.
function arrow(def, r, x0, y0, x1, y1, out) {
  const k = kind(def);
  if (!k) return 0;
  const v = k === 'axis' ? Rot.frontVec(r, 'se') : Rot.frontVec(r, def.face0);
  if (!v) return 0;
  const vx = v[0],
    vy = v[1],
    both = k === 'axis',
    cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2,
    reach = (vx ? (x1 - x0) / 2 : (y1 - y0) / 2) + OUT;
  out[2] = cx + vx * reach;
  out[3] = cy + vy * reach;
  out[0] = both ? cx - vx * reach : cx;
  out[1] = both ? cy - vy * reach : cy;
  wings(out, 4, out[2], out[3], vx, vy, 1);
  if (both) wings(out, 8, out[0], out[1], vx, vy, -1);
  return both ? 2 : 1;
}
// a head's two wings at the point (tx, ty), pointing along s * v, into out[i..i+3]
function wings(out, i, tx, ty, vx, vy, s) {
  const bx = tx - s * vx * HEAD,
    by = ty - s * vy * HEAD;
  out[i] = bx - vy * WING;
  out[i + 1] = by + vx * WING;
  out[i + 2] = bx + vy * WING;
  out[i + 3] = by - vx * WING;
}

const X = (x, y) => A[OX] + (x - y) * TW,
  Y = (x, y) => A[OY] + (x + y) * TH - A[Z];
function line(ctx, move, x, y) {
  if (move) ctx.moveTo(X(x, y), Y(x, y));
  else ctx.lineTo(X(x, y), Y(x, y));
}
// one head: the wings at G[i..i+3] round the point (tx, ty)
function head(ctx, i, tx, ty) {
  line(ctx, true, G[i], G[i + 1]);
  line(ctx, false, tx, ty);
  line(ctx, false, G[i + 2], G[i + 3]);
}
// the arrow of def turned r on the box in A, as arrow() lays it out; false when it has none
function path(ctx, def, r) {
  const n = arrow(def, r, A[X0], A[Y0], A[X1], A[Y1], G);
  if (!n) return false;
  line(ctx, true, G[0], G[1]);
  line(ctx, false, G[2], G[3]);
  head(ctx, 4, G[2], G[3]);
  if (n === 2) head(ctx, 8, G[0], G[1]);
  return true;
}
// the path stroked twice: a dark rim, then the light line on it (the overlay's line state kept)
function ink(ctx) {
  ctx.save();
  ctx.setLineDash(SOLID);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = LIT;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function draw(ctx, st, raised) {
  const built = st.built;
  A[OX] = built.frame.OX;
  A[OY] = built.frame.OY;
  let any = false;
  ctx.beginPath();
  const p = st.tool === 'place' ? st.placing : null,
    def = p && p.to ? Catalog.get(p.d) : null,
    r = def ? Rot.clamp(p.r, def) : 0;
  if (def && kind(def)) {
    const w = def.size[r & 1],
      h = def.size[1 - (r & 1)];
    if (p.at && EditPick.box(built, p.at.host, BX)) {
      (A[X0] = p.at.ax), (A[Y0] = p.at.ay), (A[Z] = BX[4] + BX[5]);
    } else (A[X0] = p.to.x), (A[Y0] = p.to.y), (A[Z] = raised(p.to.x, p.to.y) ? FLOOR : 0);
    (A[X1] = A[X0] + w), (A[Y1] = A[Y0] + h);
    any = path(ctx, def, r) || any;
  }
  for (let i = 0; i < st.sel.length; i++) {
    const q = built.byId.get(st.sel[i]);
    if (!q || !kind(q.def) || !EditPick.box(built, q.it.id, BX)) continue;
    (A[X0] = BX[0]), (A[Y0] = BX[1]), (A[X1] = BX[2]), (A[Y1] = BX[3]), (A[Z] = BX[4]);
    any = path(ctx, q.def, Rot.of(q.it, q.def)) || any;
  }
  if (any) ink(ctx);
}

// A definition's footprint cells turned r (0..3), kept per definition.
const FEET = new WeakMap();
function feet(def, r) {
  let a = FEET.get(def);
  if (!a) FEET.set(def, (a = [null, null, null, null]));
  const k = Rot.clamp(r, def);
  return a[k] || (a[k] = Catalog.footprint(def, k).cells);
}

export const EditOverlayDir = { kind, arrow, draw, feet, OUT, HEAD, WING };
