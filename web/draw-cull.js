// DrawCull (GĐ4a Task 7): what of the frame lies off the view is not drawn. The view is the part of the scene's frame
// the stage shows through the camera (CameraLogic: the wrapper at (ox, oy), translate(tx, ty) scale(z) from its
// top-left), over the whole stage (the builder's panel does not count: the island shows beside and below it), in
// frame px, widened by PAD; null when the whole frame is seen across at zoom 1 (the medium island today, nothing
// culled, the frame's calls as before). A node of the draw graph is
// skipped when its box (frame px, worked out once per Built and bake: boxes) misses the view; an actor (a person, a
// dog, a sleeper) when the box round its foot does. Nothing here allocates per frame: view() fills the caller's
// buffer, the camera's box is one object reused.
//   boxes(draw, f)          Float64Array(4n), [x0, y0, x1, y1] per node: from the node's rectangle [x0, x1] × [y0, y1]
//       (cells), sx in [(x0 − y1)·TW + OX − r, (x1 − y0)·TW + OX + r], sy in [(x0 + y0)·TH + OY − h − TOP − lift,
//       (x1 + y1)·TH + OY + TH]; h the definition's height (a wall's WALL + 3, a block's tallest part), r its overhang
//       and ACTOR_HALF; f = { OX, OY, TW, TH, lift, wall }. A node with no rectangle (loose, flat): never culled
//   grow(box, i, x0, y0, x1, y1)  node i's box takes in that rectangle too (a sprite, a tree)
//   always(box, i)          node i is never culled
//   view(office, LW, out)   the view this frame into out (Float64Array(4)), or null: the whole stage, the builder's
//       panel over it or not
//   sees(v, box, i)         node i's box meets the view
//   actor(v, sx, sy, up)    an actor whose foot is at (sx, sy), up px tall, meets the view
//   cells(v, f, out)        the cells the view v can show, as their columns x − y and rows x + y, [c0, c1, r0, r1]
//       into out: a cell's floor (up to f.lift) in the view, a cell more each way; meets(c, x0, y0, x1, y1) whether
//       the cells [x0, x1] × [y0, y1] are among them
//   shell(p, wall)          what ShellPaint's plan p draws, each with its box vb (frame px) once a plan: a wall line or
//       run (its foot to its cap, TOP above), a hung piece or a door (its columns on its own line; one with no columns
//       its line's; one on no line none: never culled); strips skip what misses the view (ShellPaint.strip)
//   strip(lines, c0, c1, box, i)  a wall strip's box: every wall line or run (ShellPaint's plan) its screen columns
//       c0..c1 reach, cut to them (a strip draws in its columns whatever is on a wall there: the lines meeting its
//       own, the look's lights and dressing on any wall)
export const PAD = 32,
  TOP = 24,
  ACTOR_HALF = 16,
  ACTOR_UP = 48,
  ACTOR_DOWN = 16;
// the camera's box, filled by office.camBox each frame (one object)
const CAM = {};
const state = { off: false };

function boxes(draw, f) {
  const nodes = draw.nodes,
    n = nodes.length,
    box = new Float64Array(n * 4);
  for (let i = 0; i < n; i++) {
    const nd = nodes[i];
    if (!(nd.x1 > nd.x0 || nd.y1 > nd.y0) && nd.kind !== 'wall' && nd.kind !== 'door' && nd.kind !== 'rim') {
      always(box, i);
      continue;
    }
    const def = nd.ref && nd.ref.def,
      h = nd.kind === 'wall' || nd.kind === 'door' || nd.kind === 'seg' ? f.wall : (def && def.height) || 0,
      r = (nd.over || 0) * f.TW + ACTOR_HALF;
    box[i * 4] = (nd.x0 - nd.y1) * f.TW + f.OX - r;
    box[i * 4 + 1] = (nd.x0 + nd.y0) * f.TH + f.OY - h - TOP - f.lift;
    box[i * 4 + 2] = (nd.x1 - nd.y0) * f.TW + f.OX + r;
    box[i * 4 + 3] = (nd.x1 + nd.y1) * f.TH + f.OY + f.TH;
  }
  return box;
}
function always(box, i) {
  box[i * 4] = box[i * 4 + 1] = -Infinity;
  box[i * 4 + 2] = box[i * 4 + 3] = Infinity;
}
function grow(box, i, x0, y0, x1, y1) {
  if (x0 < box[i * 4]) box[i * 4] = x0;
  if (y0 < box[i * 4 + 1]) box[i * 4 + 1] = y0;
  if (x1 > box[i * 4 + 2]) box[i * 4 + 2] = x1;
  if (y1 > box[i * 4 + 3]) box[i * 4 + 3] = y1;
}
// A wall strip's box from the plan's lines and runs ({ n, x, y, x1, y1, Q }: a row or a column of edges, Q its floor's
// projection): each cut to the columns c0..c1 (± SLACK: the walls' thickness, the pieces' reach past a column), its
// foot and its cap's top projected; then TOP above (the snow, the lights, the hung pieces' tops).
const SLACK = 1;
function strip(lines, c0, c1, box, i, f) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  const a = c0 - SLACK,
    b = c1 + SLACK;
  for (const L of lines) {
    // the line's points by column: along x (n) c = x' − y, along y c = x − y'
    let p0, p1;
    if (L.n) (p0 = Math.max(L.x, a + L.y)), (p1 = Math.min(L.x1, b + L.y));
    else (p0 = Math.max(L.y, L.x - b)), (p1 = Math.min(L.y1, L.x - a));
    if (p0 > p1) continue;
    for (const p of [p0, p1])
      for (const z of [0, f.wall]) {
        const [sx, sy] = L.n ? L.Q(p, L.y, z) : L.Q(L.x, p, z);
        x0 = Math.min(x0, sx);
        x1 = Math.max(x1, sx);
        y0 = Math.min(y0, sy);
        y1 = Math.max(y1, sy);
      }
  }
  if (x0 === Infinity) {
    // nothing of a wall in its columns: it draws nothing there
    box[i * 4] = box[i * 4 + 1] = Infinity;
    box[i * 4 + 2] = box[i * 4 + 3] = -Infinity;
    return;
  }
  const cx0 = c0 === -Infinity ? -Infinity : f.OX + c0 * f.TW,
    cx1 = c1 === Infinity ? Infinity : f.OX + c1 * f.TW;
  box[i * 4] = Math.max(x0 - f.TW, cx0) - 8;
  box[i * 4 + 1] = y0 - TOP - 8;
  box[i * 4 + 2] = Math.min(x1 + f.TW, cx1) + 8;
  box[i * 4 + 3] = y1 + f.TH;
}

// A line's points p0..p1 along it (a row's x, a column's y) from its foot to z up, as a box (frame px).
function lineBox(L, p0, p1, z, side, top) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of [p0, p1])
    for (const h of [0, z]) {
      const [sx, sy] = L.n ? L.Q(p, L.y, h) : L.Q(L.x, p, h);
      (b[0] = Math.min(b[0], sx - side)), (b[2] = Math.max(b[2], sx + side));
      (b[1] = Math.min(b[1], sy - top)), (b[3] = Math.max(b[3], sy + 8));
    }
  return b;
}
function shell(p, wall) {
  for (const L of [...p.lines, ...p.other]) L.vb = lineBox(L, L.n ? L.x : L.y, L.n ? L.x1 : L.y1, wall, 8, TOP + 8);
  for (const pc of [...p.hung, ...p.doors]) {
    const S = pc.seg;
    pc.vb = !S
      ? null
      : !pc.cols
        ? S.vb
        : S.n
          ? lineBox(S, pc.cols[0] + S.y, pc.cols[1] + S.y, wall, 16, TOP + 16)
          : lineBox(S, S.x - pc.cols[1], S.x - pc.cols[0], wall, 16, TOP + 16);
  }
}
function view(office, LW, out) {
  if (state.off) return null;
  const cam = office.cam,
    b = cam && office.camBox ? office.camBox(CAM) : null;
  if (!b || !b.cw) return null;
  const s = LW / b.cw / cam.z,
    top = b.oy + (office.wrapTop || 0),
    x0 = (-b.ox - cam.tx) * s,
    // (the whole stage: the builder's panel, camBox's stagePad, is set in from the stage's edge and only as tall as
    // what it holds, so the island shows beside and below it; camBox leaves it out for the camera's clamp only)
    x1 = (b.stageW + (office.stagePad || 0) - b.ox - cam.tx) * s;
  if (cam.z <= 1 + 1e-6 && x0 <= 0 && x1 >= LW) return null;
  out[0] = x0 - PAD;
  out[1] = (-top - cam.ty) * s - PAD;
  out[2] = x1 + PAD;
  out[3] = (b.stageH - top - cam.ty) * s + PAD;
  return out;
}
function cells(v, f, out) {
  out[0] = (v[0] - f.OX) / f.TW - 1;
  out[1] = (v[2] - f.OX) / f.TW + 1;
  out[2] = (v[1] - f.OY) / f.TH - 1;
  out[3] = (v[3] - f.OY + f.lift) / f.TH + 1;
  return out;
}
// whether the cells [x0, x1] × [y0, y1] meet cells(): their columns x − y and rows x + y
const meets = (c, x0, y0, x1, y1) => x1 - y0 >= c[0] && x0 - y1 <= c[1] && x1 + y1 >= c[2] && x0 + y0 <= c[3];
const sees = (v, box, i) =>
  box[i * 4] <= v[2] && box[i * 4 + 2] >= v[0] && box[i * 4 + 1] <= v[3] && box[i * 4 + 3] >= v[1];
const actor = (v, sx, sy, up) =>
  sx + ACTOR_HALF >= v[0] && sx - ACTOR_HALF <= v[2] && sy + ACTOR_DOWN >= v[1] && sy - up <= v[3];

export const DrawCull = {
  PAD,
  TOP,
  ACTOR_HALF,
  ACTOR_UP,
  boxes,
  grow,
  always,
  strip,
  shell,
  cells,
  meets,
  view,
  sees,
  actor,
  // tests: never cull (the frame drawn whole, to compare)
  set off(v) {
    state.off = !!v;
  },
  get off() {
    return state.off;
  },
};
