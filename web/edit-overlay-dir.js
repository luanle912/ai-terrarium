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
//   EditOverlayDir.OUT, HEAD, WING   the arrow's measures in cells (the /assets diagram draws the same arrow)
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

// The box being marked (cells: x0, y0, x1, y1), its floor (px), its front's vector (vx, vy), the frame's origin (OX,
// OY): numbers in one typed array (set by aim() and draw(), read by path()), so a draw boxes none of them.
const BX = new Float64Array(7),
  A = new Float64Array(9),
  X0 = 0,
  Y0 = 1,
  X1 = 2,
  Y1 = 3,
  Z = 4,
  VX = 5,
  VY = 6,
  OX = 7,
  OY = 8;
let both = false;
function aim(def, r) {
  const k = kind(def);
  if (!k) return false;
  const v = k === 'axis' ? Rot.frontVec(r, 'se') : Rot.frontVec(r, def.face0);
  if (!v) return false;
  A[VX] = v[0];
  A[VY] = v[1];
  both = k === 'axis';
  return true;
}
const X = (x, y) => A[OX] + (x - y) * TW,
  Y = (x, y) => A[OY] + (x + y) * TH - A[Z];
function line(ctx, move, x, y) {
  if (move) ctx.moveTo(X(x, y), Y(x, y));
  else ctx.lineTo(X(x, y), Y(x, y));
}
// one head at the tip (tx, ty), pointing along s * v
function head(ctx, tx, ty, s) {
  const vx = A[VX],
    vy = A[VY],
    bx = tx - s * vx * HEAD,
    by = ty - s * vy * HEAD;
  line(ctx, true, bx - vy * WING, by + vx * WING);
  line(ctx, false, tx, ty);
  line(ctx, false, bx + vy * WING, by - vx * WING);
}
function path(ctx) {
  const vx = A[VX],
    vy = A[VY],
    cx = (A[X0] + A[X1]) / 2,
    cy = (A[Y0] + A[Y1]) / 2,
    reach = (vx ? (A[X1] - A[X0]) / 2 : (A[Y1] - A[Y0]) / 2) + OUT,
    tx = cx + vx * reach,
    ty = cy + vy * reach,
    ax = both ? cx - vx * reach : cx,
    ay = both ? cy - vy * reach : cy;
  line(ctx, true, ax, ay);
  line(ctx, false, tx, ty);
  head(ctx, tx, ty, 1);
  if (both) head(ctx, ax, ay, -1);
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
  if (def && aim(def, r)) {
    const w = def.size[r & 1],
      h = def.size[1 - (r & 1)];
    if (p.at && EditPick.box(built, p.at.host, BX)) {
      (A[X0] = p.at.ax), (A[Y0] = p.at.ay), (A[Z] = BX[4] + BX[5]);
    } else (A[X0] = p.to.x), (A[Y0] = p.to.y), (A[Z] = raised(p.to.x, p.to.y) ? FLOOR : 0);
    (A[X1] = A[X0] + w), (A[Y1] = A[Y0] + h);
    path(ctx);
    any = true;
  }
  for (let i = 0; i < st.sel.length; i++) {
    const q = built.byId.get(st.sel[i]);
    if (!q || !aim(q.def, Rot.of(q.it, q.def)) || !EditPick.box(built, q.it.id, BX)) continue;
    (A[X0] = BX[0]), (A[Y0] = BX[1]), (A[X1] = BX[2]), (A[Y1] = BX[3]), (A[Z] = BX[4]);
    path(ctx);
    any = true;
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

export const EditOverlayDir = { kind, draw, feet, OUT, HEAD, WING };
