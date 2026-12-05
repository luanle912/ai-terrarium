// Zero-allocation 3D isometric rotation wrapper for both decor-kit.js and pantry-kit.js.
// Keeps upper-left lighting fixed (SW +y = -22 mid-lit, SE +x = -38 shaded, top = 0) across all 4 angles,
// culls back-facing vertical planes, remaps SW<->SE faces, and draws readable left-to-right text without mirroring.
import { FONT, text3 as drawFont3, textW, wallPen } from './decor-kit.js';

const FLOOR_Z = 8;

function drawGlyphs(ctx, s, sz) {
  const str = String(s).toUpperCase();
  for (let i = 0; i < str.length; i++) {
    const f = FONT[str[i]];
    if (!f) continue;
    const gx = i * 4 * sz;
    for (let b = 0; b < 15; b++)
      if (f[b] === '1') ctx.fillRect(gx + (b % 3) * sz, Math.floor(b / 3) * sz, sz, sz);
  }
}

export function makeRotKit(K) {
  let W = 1,
    H = 1,
    r = 0,
    tx = 0,
    ty = 0;

  const drawL = K.faceL || K.fL;
  const drawR = K.faceR || K.fR;

  const P = (x, y, z = 0) => {
    if (r === 1) return K.P(H - y, x, z);
    if (r === 2) return K.P(W - x, H - y, z);
    if (r === 3) return K.P(y, W - x, z);
    return K.P(x, y, z);
  };

  const PG = (x, y, z = 0) => {
    const nx = r === 1 ? H - y : r === 2 ? W - x : r === 3 ? y : x;
    const ny = r === 1 ? x : r === 2 ? H - y : r === 3 ? W - x : y;
    return K.PG ? K.PG(nx, ny, z) : K.P(nx, ny, z - FLOOR_Z);
  };

  const box = (x, y, w, h, z0, z1, top, l, ri) => {
    if (r === 1) K.box(H - y - h, x, h, w, z0, z1, top, l, ri);
    else if (r === 2) K.box(W - x - w, H - y - h, w, h, z0, z1, top, l, ri);
    else if (r === 3) K.box(y, W - x - w, h, w, z0, z1, top, l, ri);
    else K.box(x, y, w, h, z0, z1, top, l, ri);
  };

  const top = (x, y, w, h, z, c) => {
    if (r === 1) K.top(H - y - h, x, h, w, z, c);
    else if (r === 2) K.top(W - x - w, H - y - h, w, h, z, c);
    else if (r === 3) K.top(y, W - x - w, h, w, z, c);
    else K.top(x, y, w, h, z, c);
  };

  const cyl = (x, y, z0, z1, rad, t, side) => {
    if (r === 1) K.cyl(H - y, x, z0, z1, rad, t, side);
    else if (r === 2) K.cyl(W - x, H - y, z0, z1, rad, t, side);
    else if (r === 3) K.cyl(y, W - x, z0, z1, rad, t, side);
    else K.cyl(x, y, z0, z1, rad, t, side);
  };

  const shadow = (x, y, w, h, a) => {
    if (!K.shadow) return;
    if (r === 1) K.shadow(H - y - h, x, h, w, a);
    else if (r === 2) K.shadow(W - x - w, H - y - h, w, h, a);
    else if (r === 3) K.shadow(y, W - x - w, h, w, a);
    else K.shadow(x, y, w, h, a);
  };

  // 16-case vertical face culling & SW<->SE remapping:
  //   faceL/fL (+y):    r=0 SW, r=1 cull, r=2 cull, r=3 SE
  //   faceR/fR (+x):    r=0 SE, r=1 SW,   r=2 cull, r=3 cull
  //   faceBack (-y):    r=0 cull, r=1 SE, r=2 SW,   r=3 cull
  //   faceLeft (-x):    r=0 cull, r=1 cull, r=2 SE, r=3 SW
  const faceL = (x0, x1, y, z0, z1, c) => {
    if (r === 0) drawL(x0, x1, y, z0, z1, c);
    else if (r === 3) drawR(y, W - x1, W - x0, z0, z1, c);
  };

  const faceR = (x, y0, y1, z0, z1, c) => {
    if (r === 0) drawR(x, y0, y1, z0, z1, c);
    else if (r === 1) drawL(H - y1, H - y0, x, z0, z1, c);
  };

  const faceBack = (x0, x1, y, z0, z1, c) => {
    if (r === 1) drawR(H - y, x0, x1, z0, z1, c);
    else if (r === 2) drawL(W - x1, W - x0, H - y, z0, z1, c);
  };

  const faceLeft = (x, y0, y1, z0, z1, c) => {
    if (r === 2) drawR(W - x, H - y1, H - y0, z0, z1, c);
    else if (r === 3) drawL(y0, y1, W - x, z0, z1, c);
  };

  // Resolves a local text face ('L'|'R'|'B'|'W') into world 'SW' or 'SE' (null if back-facing).
  // Sets closure locals (tx, ty) to the screen-leftmost anchor so text always reads left-to-right.
  function textAnchor(face, x, y, span) {
    if (face === 'L') {
      if (r === 0) return (tx = x), (ty = y), 'SW';
      if (r === 3) return (tx = y), (ty = W - x), 'SE';
      return null;
    }
    if (face === 'R') {
      if (r === 0) return (tx = x), (ty = y + span), 'SE';
      if (r === 1) return (tx = H - y - span), (ty = x), 'SW';
      return null;
    }
    if (face === 'B') {
      if (r === 1) return (tx = H - y), (ty = x + span), 'SE';
      if (r === 2) return (tx = W - x - span), (ty = H - y), 'SW';
      return null;
    }
    if (face === 'W') {
      if (r === 2) return (tx = W - x), (ty = H - y), 'SE';
      if (r === 3) return (tx = y), (ty = W - x), 'SW';
      return null;
    }
    return null;
  }

  const text3 = (str, x, y, z, col, face = 'L') => {
    const wf = textAnchor(face, x, y, textW(str) / 16);
    if (!wf) return;
    const p = K.P(tx, ty, z);
    drawFont3(wallPen(K.ctx, p[0], p[1], wf === 'SE' ? 'left' : 'back'), str, 0, 0, col);
  };

  const wallText = (s, x, z, col, sz = 1, y = 0, face = 'L') => {
    const wf = textAnchor(face, x, y, (textW(s) * sz) / 16);
    if (!wf) return;
    const p = K.P(tx, ty, z);
    const ctx = K.ctx;
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.transform(1, wf === 'SE' ? -0.5 : 0.5, 0, 1, 0, 0);
    ctx.fillStyle = col;
    drawGlyphs(ctx, s, sz);
    ctx.restore();
  };

  const out = {
    ctx: K.ctx,
    P,
    PG,
    box,
    cyl,
    poly: K.poly,
    top,
    faceL,
    faceR,
    faceBack,
    faceLeft,
    fL: faceL,
    fR: faceR,
    fBack: faceBack,
    fLeft: faceLeft,
    line: K.line,
    rect: K.rect,
    R: K.R,
    ell: K.ell,
    blob: K.blob,
    alpha: K.alpha,
    al: K.al,
    fade: K.fade,
    shadow,
    text3,
    wallText,
    r: 0,
    backX: false,
    backY: false,
    at(w, h, rot) {
      W = w;
      H = h;
      r = ((rot % 4) + 4) % 4;
      out.r = r;
      out.backX = r === 2 || r === 3;
      out.backY = r === 1 || r === 2;
      return out;
    },
  };
  return out;
}

// A face's colour by the plane it lands on (spec §1: the light is fixed, SW lit, SE shaded), for a painter that gives
// a face its own colours (box() shades its own): a face along x (faceL, faceBack: a plane of fixed y) lands on SW at
// an even r and on SE at an odd one; a face along y (faceR, faceLeft) the other way round. K: the kit the painter
// draws with (rotKit's, or the plain kit at r = 0); sw, se: the face's colour on each plane. Picks, makes nothing.
export const litY = (K, sw, se) => (K.r & 1 ? se : sw);
export const litX = (K, sw, se) => (K.r & 1 ? sw : se);

const WRAPPERS = new WeakMap();

export function rotKit(K, W, H, r) {
  const k = ((r % 4) + 4) % 4;
  if (k === 0) return K;
  let rk = WRAPPERS.get(K);
  if (rk === undefined) WRAPPERS.set(K, (rk = makeRotKit(K)));
  return rk.at(W, H, k);
}
