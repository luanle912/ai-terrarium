// Drawing kit shared by the office decor: the pixel font, colour helpers and the kit of shapes (surfaces, pens,
// mounts).
export const FONT = {
  A: '010101111101101',
  B: '110101110101110',
  C: '011100100100011',
  D: '110101101101110',
  E: '111100110100111',
  F: '111100110100100',
  G: '011100101101011',
  H: '101101111101101',
  I: '111010010010111',
  J: '001001001101010',
  K: '101101110101101',
  L: '100100100100111',
  M: '101111111101101',
  N: '110101101101101',
  O: '010101101101010',
  P: '110101110100100',
  Q: '010101101110011',
  R: '110101110101101',
  S: '011100010001110',
  T: '111010010010010',
  U: '101101101101111',
  V: '101101101101010',
  W: '101101111111101',
  X: '101101010101101',
  Y: '101101010010010',
  Z: '111001010100111',
  '0': '111101101101111',
  '1': '010110010010111',
  '2': '110001010100111',
  '3': '110001010001110',
  '4': '101101111001001',
  '5': '111100110001110',
  '6': '011100111101111',
  '7': '111001010010010',
  '8': '111101111101111',
  '9': '111101111001110',
  '%': '101001010100101',
  ':': '000010000010000',
  '-': '000000111000000',
  '!': '010010010000010',
  '/': '001001010100100',
  '.': '000000000000010',
};
export function text3(g, str, x, y, col) {
  g.fillStyle = col;
  x = Math.round(x);
  y = Math.round(y);
  // (by index, not a list of its letters and a closure a call: a sleeper's Z's are drawn every frame, GĐ5 Task 14;
  // a letter of two units, past U+FFFF, one column, as the list of its letters had it)
  const s = String(str).toUpperCase();
  for (let i = 0, col = -1; i < s.length; i++) {
    col++;
    const u = s.charCodeAt(i);
    if (u >= 0xd800 && u < 0xdc00 && i + 1 < s.length) {
      i++;
      continue;
    }
    const f = FONT[s[i]];
    if (!f) continue;
    const gx = x + col * 4;
    for (let b = 0; b < 15; b++)
      if (f[b] === '1') {
        if (g.__wall) g.glyph(gx + 1, gx + (b % 3), y + Math.floor(b / 3), 1, 1);
        else g.fillRect(gx + (b % 3), y + Math.floor(b / 3), 1, 1);
      }
  }
}
export const textW = s => String(s).length * 4 - 1;
const shadeOf = (h, p) => {
  const n = parseInt(h.slice(1), 16),
    c = v => Math.max(0, Math.min(255, v));
  return (
    '#' +
    ((1 << 24) + (c((n >> 16) + p) << 16) + (c(((n >> 8) & 255) + p) << 8) + c((n & 255) + p)).toString(16).slice(1)
  );
};
// (each colour's shades made once and kept: the kit's box shades its top every frame, GĐ5 Q18; let go past SHADES
// colours, so colours made on the fly, a blend at dusk, do not pile up)
const SHADED = new Map(),
  SHADES = 2048;
export const shade = (h, p) => {
  if (!h || h[0] !== '#' || h.length !== 7) return h;
  let by = SHADED.get(h);
  if (by === undefined) {
    if (SHADED.size >= SHADES) SHADED.clear();
    SHADED.set(h, (by = new Map()));
  }
  let s = by.get(p);
  if (s === undefined) by.set(p, (s = shadeOf(h, p)));
  return s;
};
export const mix = (a, b, p) => {
  const A = parseInt(a.slice(1), 16),
    B = parseInt(b.slice(1), 16),
    f = s => Math.round(((A >> s) & 255) * (1 - p) + ((B >> s) & 255) * p);
  return '#' + ((1 << 24) + (f(16) << 16) + (f(8) << 8) + f(0)).toString(16).slice(1);
};
export const pool = {};
export function surf(key, w, h) {
  let s = pool[key];
  if (!s || s.c.width !== w || s.c.height !== h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    s = { c, g: c.getContext('2d') };
    pool[key] = s;
  }
  s.g.setTransform(1, 0, 0, 1, 0, 0);
  s.g.clearRect(0, 0, w, h);
  s.g.imageSmoothingEnabled = false;
  return s;
}
// While the office's walls are drawn a strip at a time (ShellPaint.strip), the strip's device-px columns
// [xa, xb) at scale k: a wall pen's 1 px columns wholly outside them are left out (the strip's clip would drop them;
// the strip they fall in draws them). Open the rest of the time.
export const WALL_BAND = { k: 1, xa: -Infinity, xb: Infinity };
// whether css px x .. x + w reach the strip's device columns
export const inBand = (x, w) => (x + w) * WALL_BAND.k > WALL_BAND.xa && x * WALL_BAND.k < WALL_BAND.xb;
export const dyOf = (c, dir) => (dir === 'left' ? -1 : 1) * Math.floor(c / 2);
export const al = x => Math.round(x);
export function wallPen(ctx, X0, Y0, dir) {
  X0 = Math.round(X0);
  Y0 = Math.round(Y0);
  return {
    __wall: true,
    fillStyle: '#000',
    fillRect(x, y, w, h) {
      ctx.fillStyle = this.fillStyle;
      x = Math.round(x);
      y = Math.round(y);
      for (let c = 0; c < w; c++) if (inBand(X0 + x + c, 1)) ctx.fillRect(X0 + x + c, Y0 + y + dyOf(x + c, dir), 1, h);
    },
    glyph(ax, x, y, w, h) {
      ctx.fillStyle = this.fillStyle;
      if (inBand(X0 + x, w)) ctx.fillRect(X0 + x, Y0 + y + dyOf(ax, dir), w, h);
    },
    clearRect() {},
    setTransform() {},
  };
}
export function skewRect(ctx, X0, Y0, w, h, dir, col) {
  ctx.fillStyle = col;
  X0 = Math.round(X0);
  Y0 = Math.round(Y0);
  for (let c = 0; c < w; c++) if (inBand(X0 + c, 1)) ctx.fillRect(X0 + c, Y0 + dyOf(c, dir), 1, h);
}
export function mount(ctx, draw, w, h, X0, Y0, dir, edge, glow) {
  const dx = dir === 'left' ? 2 : -2;
  if (glow) skewRect(ctx, X0 - 4, Y0 - 4, w + 10, h + 9, dir, glow);
  skewRect(ctx, X0 + dx * 0.5 + 1, Y0 + 4, w, h, dir, 'rgba(0,0,0,0.22)');
  skewRect(ctx, X0, Y0, w, h, dir, edge);
  draw(wallPen(ctx, X0 + dx, Y0 + 1, dir));
}
// The kit of shapes on ctx with its origin at (ox, oy), drawn in the island's tile units (x, y along the floor, z up,
// in px). makeKit builds one; kit(ctx, ox, oy) is the one kit of that ctx, built once (GĐ5 Q18: the frame drew with a
// new one, its closures and every point an array, about forty times a frame), its origin set by kit.at(ox, oy):
// a kit kept for later (a painter's own, a piece's) is made with makeKit, as kit's next call moves the ctx's one.
// P(x, y, z) is the point [sx, sy], written to one of P_RING pairs taken in turn (read it, or hand a few to poly,
// before as many more are asked for); box, faceL and faceR draw from the numbers, no points made.
const P_RING = 64;
export function makeKit(ctx, ox = 0, oy = 0) {
  // (pairs of doubles from the first: a pair written a double first would be made again as one)
  const ring = Array.from({ length: P_RING }, () => [0.5, 0.5]);
  let r = 0;
  const P = (x, y, z = 0) => {
    const p = ring[r];
    r = (r + 1) % P_RING;
    p[0] = ox + (x - y) * 16;
    p[1] = oy + (x + y) * 8 - z;
    return p;
  };
  const paint = (fill, st) => {
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (st) {
      ctx.strokeStyle = st;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  };
  const poly = (pts, fill, st) => {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i) ctx.lineTo(Math.round(p[0]), Math.round(p[1]));
      else ctx.moveTo(Math.round(p[0]), Math.round(p[1]));
    }
    paint(fill, st);
  };
  // (the four corners (xa, ya, za) .. (xd, yd, zd) of a face, as poly draws P's of them)
  const quad = (xa, ya, za, xb, yb, zb, xc, yc, zc, xd, yd, zd, fill) => {
    ctx.beginPath();
    ctx.moveTo(Math.round(ox + (xa - ya) * 16), Math.round(oy + (xa + ya) * 8 - za));
    ctx.lineTo(Math.round(ox + (xb - yb) * 16), Math.round(oy + (xb + yb) * 8 - zb));
    ctx.lineTo(Math.round(ox + (xc - yc) * 16), Math.round(oy + (xc + yc) * 8 - zc));
    ctx.lineTo(Math.round(ox + (xd - yd) * 16), Math.round(oy + (xd + yd) * 8 - zd));
    paint(fill, undefined);
  };
  const box = (x, y, w, h, z0, z1, top, l, r) => {
    quad(x, y + h, z0, x + w, y + h, z0, x + w, y + h, z1, x, y + h, z1, l || shade(top, -22));
    quad(x + w, y, z0, x + w, y + h, z0, x + w, y + h, z1, x + w, y, z1, r || shade(top, -38));
    quad(x, y, z1, x + w, y, z1, x + w, y + h, z1, x, y + h, z1, top);
  };
  const rect = (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const PG = (x, y, z = 0) => P(x, y, z - 8);
  const top = (x, y, w, h, z, c) => quad(x, y, z, x + w, y, z, x + w, y + h, z, x, y + h, z, c);
  const faceL = (x0, x1, y, z0, z1, c) => quad(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1, c);
  const faceR = (x, y0, y1, z0, z1, c) => quad(x, y0, z0, x, y1, z0, x, y1, z1, x, y0, z1, c);
  const noop = () => {};
  const drawText3 = (str, x, y, z, col, face = 'L') => {
    if (face !== 'L' && face !== 'R') return;
    const p = face === 'R' ? P(x, y + textW(str) / 16, z) : P(x, y, z);
    text3(wallPen(ctx, p[0], p[1], face === 'R' ? 'left' : 'back'), str, 0, 0, col);
  };
  const line = (a, b, c, w = 1) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(Math.round(a[0]) + 0.5, Math.round(a[1]) + 0.5);
    ctx.lineTo(Math.round(b[0]) + 0.5, Math.round(b[1]) + 0.5);
    ctx.stroke();
  };
  const ell = (sx, sy, rx, ry, c) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(Math.round(sx), Math.round(sy), rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const cyl = (x, y, z0, z1, r, top, side) => {
    const px = ox + (x - y) * 16,
      py = oy + (x + y) * 8 - z0,
      rx = r * 22.6,
      ry = rx / 2,
      h = z1 - z0;
    side = side || shade(top, -25);
    ell(px, py, rx, ry, side);
    rect(px - rx, py - h, rx * 2, h, side);
    rect(px + rx * 0.25, py - h, rx * 0.75, h, shade(side, -15));
    ell(px, py - h, rx, ry, top);
  };
  const blob = (cx, cy, r, c) => {
    for (let dy = -r; dy <= r; dy++) {
      const w = Math.round(Math.sqrt(r * r - dy * dy)) * 2;
      rect(cx - w / 2, cy + dy, w, 1, c);
    }
  };
  const alpha = (a, fn) => {
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = a;
    fn();
    ctx.globalAlpha = prev;
  };
  const K = {
    ctx,
    P,
    PG,
    poly,
    top,
    box,
    rect,
    faceL,
    faceR,
    faceBack: noop,
    faceLeft: noop,
    text3: drawText3,
    line,
    ell,
    cyl,
    blob,
    alpha,
    r: 0,
    backX: false,
    backY: false,
  };
  // (not one of the kit's own keys: a kit spread into another, web/decor-wall.js along, carries no `at`)
  Object.defineProperty(K, 'at', {
    value: (x, y) => {
      ox = x;
      oy = y;
      return K;
    },
  });
  return K;
}
const KITS = new WeakMap();
export function kit(ctx, ox, oy) {
  let K = KITS.get(ctx);
  if (K === undefined) KITS.set(ctx, (K = makeKit(ctx)));
  return K.at(ox, oy);
}

export const F = {};
