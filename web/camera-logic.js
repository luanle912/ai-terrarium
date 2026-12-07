// Pan & zoom maths for the island view, kept DOM-free so tests/camera-logic.test.mjs can run it.
import { LayoutFrame } from './layout-frame.js';
// The view is the island wrapper laid out at (ox, oy) on the stage, cw × ch for its focus box (the island top),
// shown with transform translate(tx, ty) scale(z) from its top-left corner.

// DRAG_SPEED < 1: the view moves slower than the mouse (asked for: a 1:1 drag felt like it travelled too far).
// PAN_MARGIN_X: extra drag room left and right, as a share of the stage width. At 1× the island is usually exactly
// as wide as the stage, so without it there would be no horizontal drag at all.
const ZOOM_MIN = 1,
  ZOOM_MAX = 4,
  DRAG_THRESHOLD = 4,
  DRAG_SPEED = 0.5,
  PAN_MARGIN_X = 0.1,
  // edge-sliding while dragging (GĐ4a Q13): a band EDGE_PX deep along the view's sides, up to EDGE_STEP px a frame
  EDGE_PX = 32,
  EDGE_STEP = 12;
const clampN = (v, a, b) => Math.min(b, Math.max(a, v));
// Same curve as d3-zoom: 100 px of wheel ≈ 15 %, a pinch (ctrlKey, small deltas) 10× faster per pixel.
function wheelFactor(e) {
  const unit = e.deltaMode === 1 ? 0.05 : e.deltaMode === 2 ? 1 : 0.002;
  return Math.pow(2, -e.deltaY * unit * (e.ctrlKey ? 10 : 1));
}
// Like a photo viewer, per axis: an island smaller than the stage stays whole on screen (it only slides within
// the empty sky around it); one larger than the stage fills it. Left and right there is PAN_MARGIN_X more room.
// m widens the range by m on both sides; it is continuous where the island grows past the stage (s = S).
function clampAxis(t, z, o, c, S, m) {
  const s = z * c;
  return s <= S ? clampN(t, -o - m, S - o - s + m) : clampN(t, S - o - s - m, -o + m);
}
// The largest zoom of a frame (GĐ4a Q6): 4 on the medium island (ZOOM_MAX), scaled with a wider frame's width so a
// tile is as large at the top zoom on every size. b.zMax (camBox) is it for the current frame; without one, ZOOM_MAX.
const zoomMax = frame => ZOOM_MAX * Math.max(1, frame.LW / LayoutFrame.M.LW);
const zMaxOf = b => b.zMax || ZOOM_MAX;
// (into out: the same view, one object reused, for the edge-slide's frames)
function clampInto(z, tx, ty, b, out) {
  out.z = clampN(z, ZOOM_MIN, zMaxOf(b));
  out.tx = clampAxis(tx, out.z, b.ox, b.cw, b.stageW, b.stageW * PAN_MARGIN_X);
  out.ty = clampAxis(ty, out.z, b.oy, b.ch, b.stageH, 0);
  return out;
}
const clamp = (cam, b) => clampInto(cam.z, cam.tx, cam.ty, b, { z: 0, tx: 0, ty: 0 });
// Zoom by factor f keeping the stage point (px, py) — the cursor — over the same spot of the island.
function zoomAt(cam, px, py, f, b) {
  const z = clampN(cam.z * f, ZOOM_MIN, zMaxOf(b));
  if (z === cam.z) return cam;
  const qx = (px - b.ox - cam.tx) / cam.z,
    qy = (py - b.oy - cam.ty) / cam.z;
  return clamp({ z, tx: px - b.ox - z * qx, ty: py - b.oy - z * qy }, b);
}
function panBy(cam, dx, dy, b) {
  return clamp({ z: cam.z, tx: cam.tx + dx, ty: cam.ty + dy }, b);
}
// panBy into out (allocates nothing)
const panInto = (cam, dx, dy, b, out) => clampInto(cam.z, cam.tx + dx, cam.ty + dy, b, out);
// Where the camera goes when the island's frame is new (GĐ4a Q6): zoomed so a tile is as large as on the medium
// island (LW / LW_m, at least 1, at most zoomMax), with the land's middle (lx, ly, frame px: the hexagon's centre on
// the lawn) in the middle of the view, then held inside the limits. At zoom 1 (the medium and the small island) it is
// the wrapper's own layout, the whole island fitted, as before sizes: { z: 1, tx: 0, ty: 0 }.
function home(frame, b, lx = frame.LW / 2, ly = frame.FH / 2) {
  const z = clampN(frame.LW / LayoutFrame.M.LW, ZOOM_MIN, zoomMax(frame));
  if (z === ZOOM_MIN) return { z: 1, tx: 0, ty: 0 };
  const s = (z * b.cw) / frame.LW;
  return clamp({ z, tx: b.stageW / 2 - b.ox - s * lx, ty: b.stageH / 2 - b.oy - s * ly }, b);
}
// The edge-slide (GĐ4a Q13): the pointer (px, py, stage px) within EDGE_PX of a side of the view (stageW x stageH,
// the builder's panel left out) gives the pan of one frame into out = [dx, dy], up to EDGE_STEP px, linear in how
// deep it is in the band (past the side: all of it); the view moves toward that side (the island the other way).
// Anywhere else null. Allocates nothing.
function edgeAxis(p, S) {
  if (p < EDGE_PX) return (EDGE_STEP * Math.min(EDGE_PX, EDGE_PX - p)) / EDGE_PX;
  if (p > S - EDGE_PX) return -(EDGE_STEP * Math.min(EDGE_PX, p - S + EDGE_PX)) / EDGE_PX;
  return 0;
}
function edgePan(px, py, b, out) {
  const dx = edgeAxis(px, b.stageW),
    dy = edgeAxis(py, b.stageH);
  if (!dx && !dy) return null;
  out[0] = dx;
  out[1] = dy;
  return out;
}
// Two-finger pinch on a touch screen, from the view when the second finger landed (cam) and both fingers then
// (a0, b0) and now (a1, b1): zoom by how far the fingers spread, and keep the island point that was between them
// under their midpoint as it moves, so the island follows the fingers one to one (unlike the slowed mouse drag).
// pinchInto: the same into out (a finger's move makes nothing: office.js onDrag)
function pinchInto(cam, a0, b0, a1, b1, b, out) {
  const z = clampN(
    (cam.z * Math.hypot(b1[0] - a1[0], b1[1] - a1[1])) / Math.hypot(b0[0] - a0[0], b0[1] - a0[1]),
    ZOOM_MIN,
    zMaxOf(b),
  );
  const qx = ((a0[0] + b0[0]) / 2 - b.ox - cam.tx) / cam.z,
    qy = ((a0[1] + b0[1]) / 2 - b.oy - cam.ty) / cam.z;
  return clampInto(z, (a1[0] + b1[0]) / 2 - b.ox - z * qx, (a1[1] + b1[1]) / 2 - b.oy - z * qy, b, out);
}
const pinch = (cam, a0, b0, a1, b1, b) => pinchInto(cam, a0, b0, a1, b1, b, { z: 0, tx: 0, ty: 0 });
const isDrag = (dx, dy) => Math.hypot(dx, dy) >= DRAG_THRESHOLD;
const dragOffset = (dx, dy) => [dx * DRAG_SPEED, dy * DRAG_SPEED];
// Canvas pixels per scene pixel. At 1× it is exactly the screen's (as before zoom existed); zoomed in it follows
// the zoom in half steps (so the island bitmap is not re-baked on every wheel tick), capped at kMax: 4 like before on
// the medium island, less on a larger frame so no scene canvas passes about 16.4 MP (LayoutFrame.kMax, GĐ4a Q7).
function renderScale(clientW, dpr, z, LW, kMax = 4) {
  const base = (clientW * dpr) / LW;
  // (a hair under a half step is that step: the large island's home zoom is LW_l / LW_m, so base · z lands on a whole
  // half step up to rounding, and must not take the next one)
  return clampN(z <= 1 ? base : Math.ceil(base * z * 2 - 1e-9) / 2, 1, kMax);
}
// The island wrapper's fitted layout on the stage (a size container, the builder's panel its padding) for a frame:
// as wide as the stage or as the stage's height allows for the island top (FH of LH), centred on that top. Strings
// for its style (office-render.js; ClaudeOffice#followFrame writes them at once when the frame changes).
function fitStyle(LW, LH, FH) {
  return {
    width: 'min(100cqw, calc(100cqh * ' + LW + ' / ' + FH + '))',
    aspectRatio: LW + ' / ' + LH,
    marginTop: 'calc((100cqh - min(100cqw * ' + FH + ' / ' + LW + ', 100cqh)) / 2)',
  };
}
// The wrapper's transform as one map for the stage-sized sky canvases: stage point = (ax, ay) + z · p.
function skyView(cam, b) {
  return { z: cam.z, ax: b.ox + cam.tx - cam.z * b.ox, ay: b.oy + cam.ty - cam.z * b.oy };
}
// The view of a sky layer at depth k (0 = the fixed sky, 1 = moves with the island, >1 = nearer than it): zoom and
// pan scale with k around the same fixed point, so far layers drift less than near ones (parallax).
function parallax(v, k) {
  return { z: 1 + (v.z - 1) * k, ax: v.ax * k, ay: v.ay * k };
}
export const CameraLogic = {
  ZOOM_MIN,
  ZOOM_MAX,
  DRAG_THRESHOLD,
  DRAG_SPEED,
  PAN_MARGIN_X,
  EDGE_PX,
  EDGE_STEP,
  wheelFactor,
  zoomMax,
  home,
  clamp,
  zoomAt,
  panBy,
  panInto,
  edgePan,
  fitStyle,
  pinch,
  pinchInto,
  isDrag,
  dragOffset,
  renderScale,
  skyView,
  parallax,
};
