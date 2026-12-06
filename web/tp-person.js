// The person as a teleport style draws them (web/tp-style-*.js through X.body / X.bodyAt / X.capture): the page's
// own drawPerson, run on the real agent with a few fields swapped for the pose, through a G whose rect is remapped
// round the feet onto whole pixels (tint, squeeze, legs, flip, quarter turns, mirror, clip, offset). No ctx.scale.
// A pass makes nothing (ux4, tests/tp-alloc.test.mjs): one remapped G kept, the feet worked out with no pair made.
import { OX, PA, THEMES, TW } from './office-scene.js';

const HIP = 8, // px above the feet: the pivot for flips and turns
  LEG = 4, // px of legs under the shirt (office-draw-people.js: the shirt ends 4 px above the feet)
  MAXCAP = 96;
const FIELDS = ['moving', 'stool', 'status', 'seated', 'armsUp', 'bare', 'dirFront'];
const SAVED = {};
let busy = false;

// The remap of one pass; fx, fy are the feet the agent stands on, ox, oy the whole-pixel move to where it is drawn.
const M = { ctx: null, o: null, fx: 0, fy: 0, ox: 0, oy: 0, cap: null };
const Q = [0, 0, 0, 0];
// Source rect to target rect in Q; false when clipped away.
function mapRect(x, y, w, h) {
  const { o, fx, fy } = M,
    sx = o.sx == null ? 1 : o.sx,
    sy = o.sy == null ? 1 : o.sy;
  let X = Math.round(x),
    Y = Math.round(y),
    Wd = w,
    Hd = h;
  if (o.legs != null && o.legs < 1) {
    const hip = fy - LEG,
      drop = Math.round(LEG * (1 - o.legs));
    if (Y >= hip) {
      Y = Math.round(fy - (fy - Y) * o.legs);
      Hd = Math.max(1, Math.round(Hd * o.legs));
    } else Y += drop;
  }
  if (o.clip) {
    const top = fy - o.clip[0],
      bot = fy - o.clip[1];
    const y0 = Math.max(Y, top),
      y1 = Math.min(Y + Hd, bot);
    if (y1 <= y0) return false;
    Y = y0;
    Hd = y1 - y0;
  }
  X = Math.round(fx + (X - fx) * sx);
  Y = Math.round(fy - (o.lift || 0) + (Y - fy) * sy);
  Wd = Math.max(1, Math.round(Wd * sx));
  Hd = Math.max(1, Math.round(Hd * sy));
  if (o.flip) Y = 2 * (fy - HIP) - (Y + Hd);
  const turns = ((o.rot || 0) % 4) + 4;
  for (let k = 0; k < turns % 4; k++) {
    const cx = fx,
      cy = fy - HIP,
      nx = cx - (Y + Hd - cy),
      ny = cy + (X - cx);
    X = nx;
    Y = ny;
    const w0 = Wd;
    Wd = Hd;
    Hd = w0;
  }
  if (o.mirror) X = 2 * fx - (X + Wd);
  Q[0] = X + M.ox;
  Q[1] = Y + M.oy;
  Q[2] = Wd;
  Q[3] = Hd;
  return true;
}
function rect(x, y, w, h, c) {
  if (!mapRect(x, y, w, h)) return;
  const cap = M.cap,
    col = M.o.tint || c;
  if (cap) {
    if (cap.n >= MAXCAP) return;
    let ci = cap.cols.indexOf(col);
    if (ci < 0 || ci >= cap.nc) ci = cap.nc++;
    cap.cols[ci] = col;
    const k = cap.n++;
    cap.x[k] = Q[0];
    cap.y[k] = Q[1];
    cap.w[k] = Q[2];
    cap.h[k] = Q[3];
    cap.c[k] = ci;
    return;
  }
  M.ctx.fillStyle = col;
  M.ctx.fillRect(Q[0], Q[1], Q[2], Q[3]);
}
let src = null,
  srcTh = null;
const noPoly = () => {},
  mapped = {},
  mappedTh = {},
  // a theme's keys (every theme is THEMES' day or night, or a blend of the two, with its _day): a frame's theme is
  // made new each frame, often in dictionary mode, where a for-in makes the list of its keys every time
  TH_KEYS = [...new Set(['_day', ...Object.keys(THEMES.day), ...Object.keys(THEMES.night)])];
// The remapped G, refilled from each new source G (the scene's G changes each frame, a world island has its own):
// the same two objects every time.
function remapG(G) {
  if (src !== G) {
    src = G;
    for (const k in G) mapped[k] = G[k];
    mapped.rect = rect;
    mapped.poly = noPoly;
    mapped.th = mappedTh;
    mapped.cold = false;
  }
  if (srcTh !== G.th) {
    const th = G.th;
    srcTh = th;
    for (let j = 0; j < TH_KEYS.length; j++) mappedTh[TH_KEYS[j]] = th[TH_KEYS[j]];
    mappedTh.shadow = 'rgba(0,0,0,0)';
    mappedTh.stroke = null;
  }
  return mapped;
}
const REMAP = ['tint', 'sx', 'sy', 'lift', 'legs', 'flip', 'rot', 'mirror', 'clip'];
function needsMap(o, moved) {
  if (moved) return true;
  for (let j = 0; j < REMAP.length; j++) if (o[REMAP[j]] != null && o[REMAP[j]] !== false) return true;
  return false;
}
const POSE = {
  stand: { moving: false, seated: false, stool: false },
  walk: { moving: true, seated: false, stool: false },
  sit: { moving: false, seated: false, stool: 1 },
  sitHigh: { moving: false, seated: false, stool: 2 },
  up: { moving: false, seated: false, stool: false, armsUp: true },
};
// One body pass of X.a: o as in the contract; moved: drawn at (px, py) instead; cap to record instead of paint.
function pass(X, o, moved, px, py, cap) {
  if (busy) return false;
  const a = X.a,
    ctx = X.ctx;
  M.fx = Math.round(OX + (a.x - a.y) * TW); // (PA's point, x and y apart)
  M.fy = Math.round(PA.y(a.x, a.y));
  M.ox = moved ? Math.round(px) - M.fx : 0;
  M.oy = moved ? Math.round(py) - M.fy : 0;
  M.ctx = ctx;
  M.o = o;
  M.cap = cap;
  const G = cap || needsMap(o, moved) ? remapG(X.G) : X.G;
  for (let j = 0; j < FIELDS.length; j++) SAVED[FIELDS[j]] = a[FIELDS[j]];
  busy = true;
  try {
    if (o.pose) Object.assign(a, POSE[o.pose]);
    if (o.front != null) a.dirFront = o.front;
    if (o.status) a.status = o.status;
    a.bare = o.bare !== false;
    if (!cap) ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    X.page.drawPerson(G, a);
  } finally {
    for (let j = 0; j < FIELDS.length; j++) a[FIELDS[j]] = SAVED[FIELDS[j]];
    ctx.globalAlpha = 1;
    busy = false;
    M.cap = null;
  }
  return true;
}
const newCapture = () => ({
  n: 0,
  cols: [],
  nc: 0,
  x: new Int16Array(MAXCAP),
  y: new Int16Array(MAXCAP),
  w: new Int16Array(MAXCAP),
  h: new Int16Array(MAXCAP),
  c: new Uint8Array(MAXCAP),
});

export const TpPerson = {
  HIP,
  LEG,
  MAXCAP,
  isBusy: () => busy,
  body: (X, o) => pass(X, o, false, 0, 0, null),
  bodyAt: (X, px, py, o) => pass(X, o, true, px, py, null),
  // Records the remapped rects (whole px, colours by index) for shards; out from newCapture, refilled.
  capture(X, o, out) {
    out.n = 0;
    out.nc = 0;
    pass(X, o, !!o.at, o.at ? o.at[0] : 0, o.at ? o.at[1] : 0, out);
    // (the colours written over, then cut to the count: an array's length = 0 throws its store away)
    if (out.cols.length !== out.nc) out.cols.length = out.nc;
    return out;
  },
  newCapture,
};
