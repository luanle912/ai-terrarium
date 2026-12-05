// Painting the /assets previews: one loop for every canvas on the page. A slot is a canvas showing one variant of one
// entry. Only slots on screen are painted (IntersectionObserver); a still entry is painted again only when what it
// shows changes, a moving one at most `fps` times a second (15 in the grid, 30 in the drawer) while motion
// is on; nothing runs while the tab is hidden. A draw that throws marks its slot broken instead of stopping the
// loop. The loop itself allocates nothing per frame.
// A slot may show its entry turned (the drawer's angle selector, view.r 1..3). An entry that turns itself (e.turns:
// its draw reads view.r, so what it shows at 0° turns with it, options and all) draws itself; any other is drawn by
// its catalogue definition's own painter, as the office paints a placed piece turned r (web/office-draw-paint.js
// painted). tests/rot-assets.test.mjs holds each of those to its painter: at 0° the painter draws what the entry's
// own draw does, in every variant. A scene card (e.frame: a cut of the office or the island) cannot turn the piece
// inside its scene, so turned it shows the piece alone, its painter's, in a card of the scene's size (frameOf).
import { AssetsLogic } from './assets-logic.js';
import { AssetsStage } from './assets-stage.js';
import { Catalog } from './catalog.js';
import { ItemPaint } from './item-paint.js';
import { LayoutOps } from './layout-ops.js';
import { Rot } from './rot.js';

// The clock a still page shows (motion off): a moment where the screens and lights are on.
export const STILL_T = 1.25;
const PAD = 2;
const slots = [];
let motion = true,
  raf = 0,
  observer = null;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// ---- the entry turned ----
// What its painter takes to draw entry e (with `pick`) turned r (0..3, 0 included): the painter, the inst it is handed
// and whether the game draws it mirrored; null for an entry that turns itself (e.turns), has no definition or painter,
// or whose definition does not turn (rot 1, a hung piece). The inst is made as painted() makes it, of a sample item at
// (0, 0) whose turn LayoutOps.turnOf writes (r, or f for a 2-way kit piece) and Rot.of reads back; a piece in use is
// in use (inst.use), and an entry hands its painter what else its pick sets (e.inst(pick): the partition's and the
// zone sign's colour). Only the falls is drawn mirrored turned (ItemPaint.mirrored, as in the game).
function pathOf(e, pick, r) {
  const def = !e.turns && e.def ? Catalog.get(e.def) : null,
    fn = def && Catalog.rotOf(def) > 1 && ItemPaint.get(def.id);
  if (!fn) return null;
  const it = { x: 0, y: 0, ...LayoutOps.turnOf(def, Rot.clamp(r, def)) },
    inst = { id: def.id, x: 0, y: 0, flip: !!it.f, r: Rot.of(it, def), nudge: [0, 0], use: 0, lit: 0 };
  if (pick && pick.use === 'use') inst.use = 1;
  if (e.inst) Object.assign(inst, e.inst(pick || {}));
  return { fn, inst, mir: ItemPaint.mirrored(def, it) };
}
// The painter's path for drawing e turned r when its painter draws it there: null at 0 (the entry's own draw) and
// for an entry that turns itself.
const turned = (e, pick, r) => (r && e.def && Rot.clamp(r, Catalog.get(e.def)) ? pathOf(e, pick, r) : null);
// Draws entry e for view ({ox, oy, env, pick, r, turn}): turn (from turned) null, its own draw (reading view.r when it
// turns itself); else the painter with the stage as its kit (AssetsStage.stage: the painters' K) and the view's env as
// its scene.
function drawEntry(e, ctx, view, t) {
  const tu = view.turn;
  if (!tu) return e.draw(ctx, view, t);
  const K = AssetsStage.stage(ctx, view, t);
  if (!tu.mir) return tu.fn(K, tu.inst, t, view.env);
  ItemPaint.mirrorOn(ctx, K.ox);
  try {
    tu.fn(K, tu.inst, t, view.env);
  } finally {
    ctx.restore();
  }
}

// ---- the frame an entry is drawn in ----
// Measured, not declared: the box everything the entry draws covers (with the game's own code, on a counting canvas)
// over a spread of its variants and two moments, so the frame holds every variant without jumping between them.
// An entry that sweeps its axes (a person: poses as different as lying asleep and standing) is framed per pick, over
// the scenes it reacts to, so each pose fills its card instead of sitting small in the union of them all. A scene
// card declares its `frame` ({w, h} from (ox, oy)) instead. Turned r (1..3) it is measured turned, a frame per angle
// (a scene card's too: turned, its painter draws the piece alone, not the scene its frame clips).
const FRAMES = new Map();
function frameOf(e, pick, r = 0) {
  const own = e.sweep && pick ? AssetsLogic.fixPick(e, pick) : null,
    key = (own ? e.id + '|' + JSON.stringify(own) : e.id) + (r ? '|r' + r : '');
  let f = FRAMES.get(key);
  if (f) return f;
  // a scene card declares its frame (what it draws is clipped to it): nothing to measure
  if (e.frame && !r) {
    f = { x0: -PAD, y0: -PAD, w: e.frame.w + 2 * PAD, h: e.frame.h + 2 * PAD };
    FRAMES.set(key, f);
    return f;
  }
  const all = AssetsLogic.combos(e, AssetsLogic.DEFAULTS),
    cells = own ? AssetsLogic.combos({ ...e, axes: [], sweep: null }, AssetsLogic.DEFAULTS) : all,
    step = Math.max(1, Math.floor(cells.length / 12)),
    rec = AssetsStage.recordingCtx(),
    view = { ox: 0, oy: 0, env: null, pick: null, r, turn: null };
  for (let i = 0; i < cells.length; i += step)
    for (const t of [0.4, STILL_T, 2.6]) {
      view.env = AssetsStage.envOf(AssetsLogic.sceneOf(e, cells[i].controls));
      view.pick = own || AssetsLogic.fixPick(e, cells[i].pick);
      view.turn = turned(e, view.pick, r);
      try {
        drawEntry(e, rec, view, t);
      } catch (err) {
        // the slot shows the error when it paints
      }
    }
  const b = rec.bounds();
  f = b
    ? { x0: b.x0 - PAD, y0: b.y0 - PAD, w: b.x1 - b.x0 + 2 * PAD, h: b.y1 - b.y0 + 2 * PAD }
    : { x0: -16, y0: -16, w: 32, h: 32 };
  // a scene card turned: the piece alone, in the middle of a card as large as the scene's (larger only where the
  // piece itself is: the falls' sheet is taller than the waterfall's cut), so the card keeps its size
  if (e.frame) {
    const w = Math.max(f.w, e.frame.w + 2 * PAD),
      h = Math.max(f.h, e.frame.h + 2 * PAD);
    f = { x0: Math.round(f.x0 + f.w / 2 - w / 2), y0: Math.round(f.y0 + f.h / 2 - h / 2), w, h };
  }
  FRAMES.set(key, f);
  return f;
}
// The zoom at which a frame fits a box of css px, its aspect kept: the largest whole one (at most `max`) when it fits
// at ×1 or more, otherwise the fraction that shrinks it to fit.
function fitZoom(f, boxW, boxH, max) {
  const fit = Math.min(boxW / f.w, boxH / f.h);
  if (!(fit > 0)) return 1;
  return fit >= 1 ? Math.min(max, Math.floor(fit)) : fit;
}

// The most-drawn opaque colours of a variant read off a real canvas: for an entry that only stamps sprites (a dog, a
// critter), whose colours the counting canvas cannot see. Once per drawer view, not per frame.
const hex2 = n => (n < 16 ? '0' : '') + n.toString(16);
function pixelPalette(e, view, t, b, n = 8) {
  if (typeof document === 'undefined') return [];
  const w = Math.min(512, Math.ceil(b.x1 - b.x0)),
    hh = Math.min(512, Math.ceil(b.y1 - b.y0));
  if (!(w > 0 && hh > 0)) return [];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = hh;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return [];
  try {
    drawEntry(e, g, { ...view, ox: view.ox - b.x0, oy: view.oy - b.y0 }, t);
  } catch (err) {
    return [];
  }
  const px = g.getImageData(0, 0, w, hh).data,
    tally = new Map();
  for (let i = 0; i < px.length; i += 4)
    if (px[i + 3] > 200) {
      const k = '#' + hex2(px[i]) + hex2(px[i + 1]) + hex2(px[i + 2]);
      tally.set(k, (tally.get(k) || 0) + 1);
    }
  c.width = c.height = 0;
  return [...tally.entries()]
    .sort((x, y) => y[1] - x[1])
    .slice(0, n)
    .map(x => x[0]);
}

// What one variant looks like on the counting canvas: its palette (most-drawn solid colours) and its size in px; turned
// view.r when given.
function inspect(e, view, t = STILL_T) {
  const rec = AssetsStage.recordingCtx(),
    r = view.r || 0,
    v = { ox: 0, oy: 0, env: view.env, pick: view.pick, r, turn: turned(e, view.pick, r) };
  try {
    drawEntry(e, rec, v, t);
  } catch (err) {
    return { palette: [], size: null };
  }
  const b = rec.bounds();
  let palette = rec.palette(8);
  if (!palette.length && b && !e.palette) palette = pixelPalette(e, v, t, b);
  if (e.palette)
    try {
      palette = e.palette(v);
    } catch (err) {
      // keep the measured one
    }
  return { palette, size: b && { w: b.x1 - b.x0, h: b.y1 - b.y0 } };
}

// ---- slots ----
// opts: {fps, still, onError(err|null), onShow()}: onShow is called once, the first time the canvas comes near the
// screen (a card off screen is not even measured until then). Set what it shows with setSlot; the canvas is sized
// there.
function attach(canvas, opts = {}) {
  const slot = {
    canvas,
    ctx: canvas.getContext('2d'),
    entry: null,
    view: { ox: 0, oy: 0, env: null, pick: {}, r: 0, turn: null },
    frame: null,
    k: 1,
    zoom: 0,
    fps: opts.fps || 15,
    still: !!opts.still,
    onError: opts.onError || null,
    onShow: opts.onShow || null,
    visible: typeof IntersectionObserver === 'undefined',
    dirty: true,
    last: -1e9,
    broken: null,
  };
  slots.push(slot);
  if (slot.visible && slot.onShow) {
    const show = slot.onShow;
    slot.onShow = null;
    show();
  }
  if (typeof IntersectionObserver !== 'undefined') {
    if (!observer)
      observer = new IntersectionObserver(
        list => {
          for (const it of list) {
            const s = slots.find(x => x.canvas === it.target);
            if (!s) continue;
            s.visible = it.isIntersecting;
            if (s.visible) s.dirty = true;
            if (s.visible && s.onShow) {
              const show = s.onShow;
              s.onShow = null;
              show();
            }
          }
          wake();
        },
        { rootMargin: '120px 0px' },
      );
    observer.observe(canvas);
  }
  return slot;
}
function detach(slot) {
  const i = slots.indexOf(slot);
  if (i >= 0) slots.splice(i, 1);
  if (observer) observer.unobserve(slot.canvas);
}
const samePick = (a, b) => {
  for (const k in b) if (a[k] !== b[k]) return false;
  for (const k in a) if (!(k in b)) return false;
  return true;
};
const dprNow = () => (typeof devicePixelRatio !== 'undefined' && devicePixelRatio) || 1;
const kOf = zoom => Math.max(1, Math.round(zoom * dprNow()));
// Sizes the slot's canvas for frame f at `zoom` on the screen it is on now; true when it changed (and was cleared).
function size(slot, f, zoom) {
  const k = kOf(zoom);
  if (slot.k === k && slot.frame === f && slot.zoom === zoom) return false;
  const css = zoom >= 1 ? k / dprNow() : zoom;
  slot.canvas.width = f.w * k;
  slot.canvas.height = f.h * k;
  slot.canvas.style.width = f.w * css + 'px';
  slot.canvas.style.height = f.h * css + 'px';
  slot.canvas.style.setProperty('--cell', 4 * css + 'px');
  slot.k = k;
  slot.zoom = zoom;
  slot.frame = f;
  return true;
}
// Shows entry e in the scene of `controls` (only the controls it uses reach it) with `pick`, at `zoom` css px per
// pixel (a fraction shrinks it), turned r (0..3); the canvas gets the screen's own resolution so it stays sharp, and
// below ×1 it is drawn at one device px per pixel or more and shrunk by css (pixelated), its aspect kept.
function setSlot(slot, e, pick, controls, zoom, r = 0) {
  const p = AssetsLogic.fixPick(e, pick),
    f = frameOf(e, p, r),
    env = AssetsStage.envOf(AssetsLogic.sceneOf(e, controls));
  // the same variant in the same scene at the same size and resolution: nothing to paint again (a still card stays
  // as it is)
  if (
    slot.entry === e &&
    slot.view.env === env &&
    slot.zoom === zoom &&
    slot.k === kOf(zoom) &&
    slot.frame === f &&
    slot.view.r === r &&
    samePick(slot.view.pick, p)
  )
    return false;
  size(slot, f, zoom);
  slot.entry = e;
  slot.view.ox = -f.x0;
  slot.view.oy = -f.y0;
  slot.view.env = env;
  slot.view.pick = p;
  slot.view.r = r;
  slot.view.turn = turned(e, p, r);
  slot.broken = null;
  slot.dirty = true;
  wake();
  return true;
}

function paint(slot, t) {
  const { ctx, canvas } = slot;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(slot.k, 0, 0, slot.k, 0, 0);
  ctx.imageSmoothingEnabled = false;
  try {
    drawEntry(slot.entry, ctx, slot.view, t);
  } catch (err) {
    slot.broken = err;
    if (typeof ctx.reset === 'function') ctx.reset();
    else ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (slot.onError) slot.onError(err);
  }
}

// One pass over the slots: what is on screen and due gets painted. Keeps running only while something moves.
function tick() {
  raf = 0;
  if (typeof document !== 'undefined' && document.hidden) return;
  const ms = now(),
    t = motion ? ms / 1000 : STILL_T;
  let moving = false;
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (!s.entry || !s.visible || s.broken) continue;
    const anim = motion && !s.still && s.entry.tags.includes('animated');
    if (anim) moving = true;
    if (s.dirty || (anim && ms - s.last >= 1000 / s.fps - 4)) {
      s.dirty = false;
      s.last = ms;
      paint(s, t);
    }
  }
  if (moving) raf = requestAnimationFrame(tick);
}
function wake() {
  if (!raf && typeof requestAnimationFrame !== 'undefined') raf = requestAnimationFrame(tick);
}
function setMotion(on) {
  motion = !!on;
  for (const s of slots) s.dirty = true;
  wake();
}
// The window moved to a screen of another pixel ratio (or the page was zoomed): every canvas takes the new resolution.
function watchRatio() {
  if (typeof matchMedia === 'undefined') return;
  const mq = matchMedia('(resolution: ' + dprNow() + 'dppx)'),
    on = () => {
      mq.removeEventListener('change', on);
      for (const s of slots) if (s.entry && size(s, s.frame, s.zoom)) s.dirty = true;
      wake();
      watchRatio();
    };
  if (mq && mq.addEventListener) mq.addEventListener('change', on);
}
watchRatio();
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      for (const s of slots) s.dirty = true;
      wake();
    }
  });

export const AssetsPaint = {
  pathOf,
  turned,
  drawEntry,
  frameOf,
  fitZoom,
  inspect,
  attach,
  detach,
  setSlot,
  setMotion,
  STILL_T,
};
