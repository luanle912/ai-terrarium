// A kept list of canvas calls (web/draw-list.js) drawn as one image (GĐ4a Task 11, the plan's lever 3: what stands
// still drawn from an image of it). On the large island the walls' runs, the doors, the wide windows and a window's
// view are each kept as a list and replayed call for call in every strip they reach, every frame: tens of thousands
// of calls. Here a list is drawn once into an image of its own at the frame's scale, at the same sub-pixel place as on
// the frame, and the frame copies that image a device px to a device px, under the strip's clip as the replay was.
// (The image may be rasterised elsewhere than the frame, on the CPU or the GPU: its antialiased edges can differ by a
// few levels from the replay's. The medium and small islands never take this path.)
//   DrawSprite.on(built)  whether the Built's still things are drawn so (the large island's)
//   DrawSprite.frame(built, k)  at the start of a frame: state.now (on(built)) and state.k for what it draws
//   DrawSprite.draw(ctx, holder, list, k, xa, xb)  the list on ctx (whose transform is (k, 0, 0, k, 0, 0)) from
//       holder's image (holder: the piece the list is of, its image kept on it as `spr`); drawn again into that image
//       only when the list, k or what the list takes from the canvas it is drawn on (INHERIT, read before it sets
//       them) changes; only its device columns xa..xb (the strip's clip) copied. false: the list cannot be drawn so
//       (it moves the canvas, clips, writes text, draws an image, clears, dashes or composites other than
//       source-over, or its image would pass MAX_PX): replay it.
// After the copy the canvas's state is the replay's: what the list left set (outside its save/restore) is set.
// Nothing is made per frame: one canvas per piece, made the first time, drawn into again on a change (its image taken
// off as an ImageBitmap where the browser has OffscreenCanvas: the frame copies from one far faster than from a
// canvas).
import { DrawList } from './draw-list.js';

// the largest image a list is drawn into (device px)
const MAX_PX = 4e6;
const NO = new Set(['translate', 'scale', 'rotate', 'transform', 'setTransform', 'resetTransform', 'clip']);
const NO_TOO = new Set(['drawImage', 'fillText', 'strokeText', 'clearRect', 'setLineDash']);
const DRAWS = new Set(['fill', 'stroke', 'fillRect', 'strokeRect']);
// what a list may take from the canvas it is drawn on
const INHERIT = ['fillStyle', 'strokeStyle', 'globalAlpha', 'lineWidth', 'lineCap', 'lineJoin', 'miterLimit'];

// What a list is, worked out once (kept on the list): its box in css px (b: [x0, y0, x1, y1]) or null when it cannot be
// drawn as an image; what it leaves set (end: [[name, value]]); which of INHERIT it reads before it sets them (inh).
function shape(list) {
  if (list.spr !== undefined) return list.spr;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity,
    ok = !list.moves,
    lw = 1;
  const pt = (x, y, r) => {
    if (x - r < x0) x0 = x - r;
    if (y - r < y0) y0 = y - r;
    if (x + r > x1) x1 = x + r;
    if (y + r > y1) y1 = y + r;
  };
  const inh = [],
    stack = [];
  let top = new Map();
  for (let i = 0; i < list.length && ok; i++) {
    const c = list[i],
      n = c[0];
    if (NO.has(n) || NO_TOO.has(n)) ok = false;
    else if (n === '=') {
      if (c[1] === 'globalCompositeOperation' && c[2] !== 'source-over') ok = false;
      if (c[1] === 'lineWidth') lw = Math.max(lw, c[2]);
      top.set(c[1], c[2]);
    } else if (n === 'save') stack.push(new Map(top));
    else if (n === 'restore') top = stack.length ? stack.pop() : top;
    else if (n === 'moveTo' || n === 'lineTo') pt(c[1], c[2], 0);
    else if (n === 'rect' || n === 'fillRect' || n === 'strokeRect') pt(c[1], c[2], 0), pt(c[1] + c[3], c[2] + c[4], 0);
    else if (n === 'arc') pt(c[1], c[2], Math.abs(c[3]));
    else if (n === 'ellipse') pt(c[1], c[2], Math.max(Math.abs(c[3]), Math.abs(c[4])));
    else if (n === 'quadraticCurveTo') pt(c[1], c[2], 0), pt(c[3], c[4], 0);
    else if (n === 'bezierCurveTo') pt(c[1], c[2], 0), pt(c[3], c[4], 0), pt(c[5], c[6], 0);
    else if (n === 'arcTo') pt(c[1], c[2], 0), pt(c[3], c[4], Math.abs(c[5]));
    if (DRAWS.has(n)) for (const p of INHERIT) if (!top.has(p) && !inh.includes(p)) inh.push(p);
  }
  // (a stroke's half width and a pixel of antialiasing round the box)
  const m = lw / 2 + 1;
  list.spr = ok && x1 >= x0 ? { b: [x0 - m, y0 - m, x1 + m, y1 + m], end: [...top], inh } : null;
  return list.spr;
}

// an OffscreenCanvas where there is one (its image taken off as an ImageBitmap), else a canvas
const canvas = (w, h) =>
  typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
function draw(ctx, holder, list, k, xa = -Infinity, xb = Infinity) {
  const s = shape(list);
  if (!s) return false;
  const b = s.b,
    X = Math.floor(b[0] * k) - 1,
    Y = Math.floor(b[1] * k) - 1,
    W = Math.ceil(b[2] * k) + 1 - X,
    H = Math.ceil(b[3] * k) + 1 - Y;
  if (W * H > MAX_PX) return false;
  let h = holder.spr;
  if (!h) holder.spr = h = { c: null, g: null, img: null, W: 0, H: 0, list: null, k: 0, X: 0, Y: 0, inh: [] };
  let fresh = h.list !== list || h.k !== k;
  for (let i = 0; !fresh && i < s.inh.length; i++) if (h.inh[i] !== ctx[s.inh[i]]) fresh = true;
  if (fresh) {
    if (!h.c) (h.c = canvas(W, H)), (h.g = h.c.getContext('2d'));
    const g = h.g;
    if (h.c.width !== W || h.c.height !== H) (h.c.width = W), (h.c.height = H);
    else g.setTransform(1, 0, 0, 1, 0, 0), g.clearRect(0, 0, W, H);
    for (let i = 0; i < s.inh.length; i++) g[s.inh[i]] = h.inh[i] = ctx[s.inh[i]];
    h.inh.length = s.inh.length;
    g.globalCompositeOperation = 'source-over';
    g.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
    g.setTransform(k, 0, 0, k, -X, -Y);
    DrawList.replay(g, list);
    // (an ImageBitmap where there is one: the frame copies from it far faster than from a canvas)
    if (h.img && h.img !== h.c && h.img.close) h.img.close();
    h.img = h.c.transferToImageBitmap ? h.c.transferToImageBitmap() : h.c;
    (h.W = W), (h.H = H), (h.list = list), (h.k = k), (h.X = X), (h.Y = Y);
  }
  // (only its columns in the strip's: the clip drops the rest)
  const x0 = Math.max(h.X, Math.floor(xa)),
    x1 = Math.min(h.X + h.W, Math.ceil(xb));
  if (x1 > x0) {
    // (under the frame's scale: a device px to a device px, no setTransform, which costs as much as the copy)
    const a = ctx.globalAlpha;
    ctx.globalAlpha = 1;
    ctx.drawImage(h.img, x0 - h.X, 0, x1 - x0, h.H, x0 / k, h.Y / k, (x1 - x0) / k, h.H / k);
    ctx.globalAlpha = a;
  }
  for (let i = 0; i < s.end.length; i++) ctx[s.end[i][0]] = s.end[i][1];
  return true;
}

// Whether a Built's still things are drawn from images: the large island's only (GĐ4a Q11: its town at the home
// zoom). The medium and the small island draw as before, call for call (their op-log and golden pictures unchanged).
// state.force (tests, the A/B in the page): true on every size, false on none, null by size.
// now, k: the frame being drawn's (frame(built, k), at the start of each frame): whether its still things are drawn
// so, at what scale.
const state = { force: null, now: false, k: 1 };
const on = built => (state.force === null ? !!built && built.size === 'l' : state.force);
const frame = (built, k) => ((state.now = on(built)), (state.k = k));

export const DrawSprite = { draw, shape, on, frame, state, MAX_PX };
