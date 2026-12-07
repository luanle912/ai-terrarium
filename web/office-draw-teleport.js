// The teleport on the canvas (the clock is web/teleport-logic.js, the styles' data web/tp-styles.js): every frame each
// teleport playing gets its style's items (web/tp-style-<id>.js through web/tp-style-index.js) at the right depths,
// the person is drawn the way the style shows them, and lasting marks (a scorch) fade on the floor.
// A style without a draw object and every teleport under reduced motion are drawn by the magic circle.
// Frame after frame nothing is made (ux4, the GĐ5 Q18 rule; tests/tp-alloc.test.mjs): the frame's entries come from a
// pool (Entry) whose f runs what the entry says, the teleport list is one array refilled, and points are worked out
// without pairs.
import { TeleportLogic } from './teleport-logic.js';
import { TpStyles } from './tp-styles.js';
import { DRAW } from './tp-style-index.js';
import { STYLE as CIRCLE, sigilPixels, ringPixels } from './tp-style-circle.js';
import { Kit } from './tp-kit.js';
import { TpPerson } from './tp-person.js';
import { SnowLogic } from './snow-logic.js';
import { DESKS, FLOOR_Z, OX, OY, PA, TH, TW } from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';
import { deskRot, deskX, deskY } from './desk-at.js';

export { sigilPixels, ringPixels };
const { CAP, LITE, T, DEP, ARR, core } = TeleportLogic;
// Styles import the bits from tp-kit.js: importing this module from a style would be a cycle.
export const TP_PART = Kit.PART;
const MARKS = 2 * CAP, // lasting marks kept per scene, oldest dropped first
  LOW = 24; // px: an air trip lower than this sorts with the furniture at its ground point
// Whether this frame draws below 1x (smoothing on): the frame's scale, as the transform the frame set says (the
// transform itself only when a caller has no k: a DOMMatrix each time).
const loOf = G => (G.k > 0 ? G.k < 1 : G.ctx.getTransform().a < 1);

// Reduced motion as the page reads it (office.js env.reduced), but also where no scene draws, e.g. at planning.
let MQ = null;
TpStyles.useCalm(() => {
  if (MQ === null) MQ = (globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)')) || false;
  return !!MQ && MQ.matches;
});

// (PA's point, x and y apart: no pair made)
const sxOf = (x, y) => OX + (x - y) * TW;
const feetInto = (x, y, o, k) => {
  o[k] = Math.round(sxOf(x, y));
  o[k + 1] = Math.round(PA.y(x, y));
};
// A tile direction as a unit vector on screen.
function screenDir(dx, dy, out) {
  const sx = (dx - dy) * TW,
    sy = (dx + dy) * TH,
    n = Math.hypot(sx, sy);
  out[0] = n > 1e-9 ? sx / n : 1;
  out[1] = n > 1e-9 ? sy / n : 0;
}
const E = [0, 0, 0, 0],
  NONE = [],
  OVER = Object.freeze({ u: T.END, d: null, cut: null }); // a mark's clock: its teleport over
// What a style hook receives: one per drawn teleport index, refilled every frame, never kept by a style.
class TpX {
  constructor() {
    this.L = TeleportLogic.newPhase();
    this.dir0 = [1, 0];
    this.dir1 = [1, 0];
    this.gnd = [0, 0, 0, 1];
    this.look = null;
  }
  fill(page, G, a, k, all, calm, lite, lo, snow) {
    const tp = a.tp,
      id = calm ? 'circle' : tp.style || 'circle',
      own = DRAW[id];
    this.S = own || CIRCLE;
    this.kind = own ? TpStyles.BY_ID[id].kind : 'air';
    this.page = page;
    this.G = G;
    this.ctx = G.ctx;
    this.a = a;
    this.tp = tp;
    this.k = k;
    this.all = all;
    this.calm = calm;
    this.lite = lite;
    this.lo = lo;
    this.env(G, snow, a.id);
    TeleportLogic.phase(tp, calm, this.L);
    const pts = tp.route;
    this.start = pts ? Kit.seen(pts, tp.hide) : 0;
    // A hidden starter leaves from its first point off the restroom floor, in the air too.
    const o = pts && tp.hide ? pts[this.start] : null;
    this.ends(o ? o[0] : tp.x0, o ? o[1] : tp.y0, tp.x1, tp.y1);
    if (pts && this.kind === 'ground' && pts.length - this.start > 1) {
      const s = pts[this.start],
        s1 = pts[this.start + 1],
        e0 = pts[pts.length - 2],
        e1 = pts[pts.length - 1];
      screenDir(s1[0] - s[0], s1[1] - s[1], this.dir0);
      screenDir(e1[0] - e0[0], e1[1] - e0[1], this.dir1);
    } else {
      screenDir(tp.x1 - this.tx0, tp.y1 - this.ty0, this.dir0);
      screenDir(tp.x1 - this.tx0, tp.y1 - this.ty0, this.dir1);
    }
    return this;
  }
  // A mark outlives its teleport: no agent, no tp, a neutral phase, both ends at the mark.
  fillMark(page, G, m, lo, snow) {
    this.S = DRAW[m.id] || CIRCLE;
    this.kind = 'none';
    this.page = page;
    this.G = G;
    this.ctx = G.ctx;
    this.a = null;
    this.tp = null;
    this.k = -1;
    this.all = NONE;
    this.calm = false;
    this.lite = false;
    this.lo = lo;
    this.env(G, snow, m.seed);
    TeleportLogic.phase(OVER, false, this.L);
    this.ends(m.x, m.y, m.x, m.y);
    this.dir0[0] = this.dir1[0] = m.dir[0];
    this.dir0[1] = this.dir1[1] = m.dir[1];
    this.start = 0;
    return this;
  }
  env(G, snow, id) {
    this.t = G.t || 0;
    this.df = G.df == null ? 1 : G.df;
    this.night = this.df < 0.35;
    this.snow = snow;
    this.gLook = G.look || null;
    this.seed = id * 0.37;
  }
  ends(x0, y0, x1, y1) {
    this.tx0 = x0;
    this.ty0 = y0;
    this.tx1 = x1;
    this.ty1 = y1;
    feetInto(x0, y0, E, 0);
    feetInto(x1, y1, E, 2);
    this.x0 = E[0];
    this.y0 = E[1];
    this.x1 = E[2];
    this.y1 = E[3];
  }
  // [px, py, tx, ty, front] at arc fraction p of a ground style's route (the chord for the other kinds).
  route(p, out = [0, 0, 0, 0, false]) {
    const pts = this.kind === 'ground' && this.tp && this.tp.route;
    if (pts) return Kit.along(pts, this.start, p, out);
    const q = Kit.clamp(p),
      tx = Kit.lerp(this.tx0, this.tx1, q),
      ty = Kit.lerp(this.ty0, this.ty1, q);
    feetInto(tx, ty, out, 0);
    out[2] = tx;
    out[3] = ty;
    out[4] = this.tx1 - this.tx0 + this.ty1 - this.ty0 >= 0;
    return out;
  }
  // [px, py, z]: the middle of the landing desk's monitor screen and a depth just over the desk.
  desk(out = [0, 0, 0]) {
    const d = this.a && DESKS[this.tp.desk == null ? this.a.desk : this.tp.desk];
    if (!d) {
      out[0] = this.x1;
      out[1] = this.y1 - 20;
      out[2] = this.tx1 + this.ty1 + 0.01;
      return out;
    }
    // (the screen turns with the desk, web/desk-at.js; at r=0 the point and depth are the unturned desk's)
    // (P's point: on the office floor, FLOOR_Z over the lawn)
    const mx = deskX(d, 1, 0.22),
      my = deskY(d, 1, 0.22);
    out[0] = Math.round(sxOf(mx, my));
    out[1] = Math.round(OY + (mx + my) * TH - (23.6 + FLOOR_Z));
    out[2] = (deskRot(d) ? mx + my + 0.28 : d.gx + d.gy + 1.5) + 0.01;
    return out;
  }
  hash(k, salt) {
    return Kit.hash(Math.round(this.seed / 0.37), k, salt);
  }
  stamp(img, sx, sy, sw, sh, dx, dy, dw, dh) {
    Kit.stamp(this.ctx, this.lo, img, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  text(str, px, py, col, s) {
    Kit.text(this.ctx, str, px, py, col, s);
  }
  body(o) {
    return TpPerson.body(this, o);
  }
  bodyAt(px, py, o) {
    return TpPerson.bodyAt(this, px, py, o);
  }
  capture(o, out) {
    return TpPerson.capture(this, o, out);
  }
}
const XS = [],
  MX = [],
  DZ = [0, 0, 0],
  PX = new TpX();
// The last frame's teleport list and crowd flag, for tpPerson in the same frame.
const FRAME = { page: null, all: NONE, lite: false };
// The agents teleporting, into one array refilled each frame (TPS2: tpPerson's own, for a page with no list yet).
const TPS = [],
  TPS2 = [];
// (written over and cut to the count: an array's length = 0 throws its store away, the next push makes another)
function teleporting(agents, out) {
  let n = 0;
  for (let j = 0; j < agents.length; j++) if (agents[j].tp) out[n++] = agents[j];
  if (n < out.length) out.length = n;
  return out;
}

// The style's items this frame: its own need, else every hook it has (the trip only while travelling); every drawn
// style has a need, the fallback serves the tests' recorder styles.
function needOf(S, X) {
  if (S.need) return S.need(X);
  return (
    (S.back ? 3 : 0) |
    (S.floor ? 12 : 0) |
    (S.stand ? 48 : 0) |
    (S.trip && X.L.trip >= 0 ? 64 : 0) |
    (S.ground ? 128 : 0)
  );
}
// One entry of the frame's list, as web/office-draw-walk.js reads it: flat ones go to the flat pass by depth, one
// with x, y is slotted among the walls and pieces by its place, one with host is drawn with that desk, one on top
// after every node. Made once in a pool and refilled each frame: f, made with the entry, runs what `part` says with
// the entry's own fields (a style's hook, a plinth clip, a shadow), so a frame makes no entry and no closure.
const BACK = 1,
  FLOOR = 2,
  STAND = 3,
  TRIP = 4,
  SHADOW = 5,
  RUG = 6,
  DESK = 7,
  MARK = 8;
class Entry {
  constructor() {
    this.flat = false;
    this.top = false;
    this.z = 0;
    this.x = undefined;
    this.y = undefined;
    this.host = undefined;
    this.node = undefined;
    this.part = 0;
    this.X = null;
    this.end = false;
    this.side = 0; // a floor item's plinth face (Kit.plinth), 0: none
    this.px = 0;
    this.py = 0;
    this.al = 0;
    this.m = null;
    this.age = 0;
    this.f = () => this.run();
  }
  run() {
    const X = this.X,
      S = X.S;
    switch (this.part) {
      case BACK:
        return S.back(X, this.end);
      case STAND:
        return S.stand(X, this.end);
      case TRIP:
        return S.trip(X);
      case SHADOW:
        return Kit.shadow(X.ctx, this.px, this.py, 14, this.al);
      case RUG:
        return S.rug(X);
      case DESK:
        return S.desk(X);
    }
    // a floor item (FLOOR, or a mark on the floor), kept off the plinth's face on the lawn just in front
    if (!this.side) return this.paint();
    Kit.plinthClip(X.ctx, this.side, this.px, this.py);
    try {
      this.paint();
    } finally {
      X.ctx.restore();
    }
  }
  paint() {
    if (this.part === MARK) this.X.S.drawMark(this.X, this.m, this.age);
    else this.X.S.floor(this.X, this.end);
  }
}
const POOL = [];
let used = 0;
// The next entry of the pool, cleared to an item standing at nothing.
function take(items, part, X) {
  const e = POOL[used] || (POOL[used] = new Entry());
  used++;
  e.flat = false;
  e.top = false;
  e.x = e.y = e.host = undefined;
  e.part = part;
  e.X = X;
  e.side = 0;
  e.m = null;
  items.push(e);
  return e;
}
const at = (e, x, y, z) => {
  e.x = x;
  e.y = y;
  e.z = z;
  return e;
};
// Flat on the floor: just over the rug when on it, and kept off the plinth's face on the lawn just in front.
function floorItem(items, part, X, tx, ty, px, py) {
  const e = take(items, part, X);
  e.flat = true;
  e.z = Kit.floorZ(tx, ty);
  e.side = Kit.plinth(tx, ty);
  e.px = px;
  e.py = py;
  return e;
}
function endItems(X, items, n, end) {
  const S = X.S,
    tx = end ? X.tx1 : X.tx0,
    ty = end ? X.ty1 : X.ty0;
  if (n & (end ? 2 : 1) && S.back) at(take(items, BACK, X), tx, ty, tx + ty - 0.01).end = end;
  if (n & (end ? 8 : 4) && S.floor) floorItem(items, FLOOR, X, tx, ty, end ? X.x1 : X.x0, end ? X.y1 : X.y0).end = end;
  if (n & (end ? 32 : 16) && S.stand) at(take(items, STAND, X), tx, ty, tx + ty + 0.01).end = end;
}
const RP = [0, 0, 0, 0, false];
// The travelling thing: on the ground at its route point; in the air in the overlay, or low with the furniture.
function tripItems(X, items, n) {
  const S = X.S,
    L = X.L;
  if (!(n & 64) || !S.trip || X.kind === 'none') return;
  if (X.kind === 'ground') {
    X.route(L.trip >= 0 ? L.trip : L.v < ARR ? 0 : 1, RP);
    at(take(items, TRIP, X), RP[2], RP[3], RP[2] + RP[3] + 0.01);
    return;
  }
  const g = X.gnd;
  g[3] = 1; // the pool keeps last frame's fade
  const has = !!(S.ground && S.ground(X, g));
  const z = !has ? 1e9 : g[2] < LOW ? g[0] + g[1] + 0.01 : 1e9 + (g[0] + g[1]) / 1e3;
  const e = take(items, TRIP, X);
  if (z < 1e9) at(e, g[0], g[1], z);
  else {
    e.top = true;
    e.z = z;
  }
  if (has && n & 128) {
    const gx = g[0],
      gy = g[1],
      s = take(items, SHADOW, X);
    s.flat = true;
    s.z = Kit.floorZ(gx, gy);
    s.px = Math.round(sxOf(gx, gy));
    s.py = Math.round(PA.y(gx, gy));
    s.al = 0.9 * g[3] * (1 - Math.min(1, g[2] / 160));
  }
}
// A lasting mark is born on the first drawn frame past its point, once per teleport, never in a cut or calm. Its age
// counts from the point itself, so the live end hands over to it without a frame's gap. (A birth makes the mark: once
// per teleport, not per frame.)
function birth(page, X, now) {
  const marks = X.S.marks,
    tp = X.tp;
  if (!marks || !marks.length || X.calm || tp.cut != null || X.S === CIRCLE) return;
  for (let k = 0; k < marks.length; k++) {
    const m = marks[k],
      at = m.at === 'dep' ? DEP : m.at === 'arr' ? ARR : T.RELEASE;
    if (tp.mk & (1 << k) || X.L.u < at) continue;
    tp.mk = (tp.mk || 0) | (1 << k);
    const list = page.tpMarks || (page.tpMarks = []);
    if (list.length >= MARKS) list.shift();
    const dir = m.end ? X.dir1 : X.dir0;
    list.push({
      id: tp.style,
      k,
      x: m.end ? tp.x1 : X.tx0,
      y: m.end ? tp.y1 : X.ty0,
      dir: [dir[0], dir[1]],
      t0: now - (tp.u - TeleportLogic.real(at, tp.d)),
      ttl: m.ttl,
      seed: X.a.id,
      hide: !!tp.hide,
    });
  }
}
function markItems(page, G, items, now, lo, calm, snow) {
  const list = page.tpMarks;
  for (let j = list.length - 1; j >= 0; j--) if (now - list[j].t0 >= list[j].ttl) list.splice(j, 1);
  if (calm) return;
  for (let j = 0; j < list.length; j++) {
    const m = list[j],
      S = DRAW[m.id],
      decl = S && S.marks && S.marks[m.k];
    if (!decl || !S.drawMark) continue;
    const X = (MX[j] || (MX[j] = new TpX())).fillMark(page, G, m, lo, snow);
    let e;
    if (decl.layer === 'floor') e = floorItem(items, MARK, X, m.x, m.y, X.x0, X.y0);
    else if (decl.layer === 'air') {
      e = take(items, MARK, X);
      e.top = true;
      e.z = 1e9;
    } else e = at(take(items, MARK, X), m.x, m.y, m.x + m.y + (decl.layer === 'back' ? -0.01 : 0.01));
    e.m = m;
    e.age = now - m.t0;
  }
}
const calmOf = page => !!(page.env && page.env.reduced) || TpStyles.calm();
const bright = a => a.tp.cut == null && a.tp.u >= 0 && core(a.tp.u, a.tp.d) < T.END;

mixin(
  ClaudeOffice,
  class {
    // Every teleport's items (queued ones only their dim circle) and the lasting marks still fading.
    tpItems(G, items) {
      used = 0;
      const tps = teleporting(this.agents, TPS);
      if (!(this.tpMarks && this.tpMarks.length) && !tps.length) return;
      const calm = calmOf(this),
        lo = loOf(G),
        now = this.printNow || 0,
        snow = SnowLogic.depth(this.snowShown || 0);
      let n = 0;
      for (let j = 0; j < tps.length; j++) if (bright(tps[j])) n++;
      const lite = n > LITE;
      FRAME.page = this;
      FRAME.all = tps;
      FRAME.lite = lite;
      for (let k = 0; k < tps.length && k < CAP; k++) {
        const a = tps[k],
          X = (XS[k] || (XS[k] = new TpX())).fill(this, G, a, k, tps, calm, lite, lo, snow),
          tp = a.tp,
          need = needOf(X.S, X);
        birth(this, X, now);
        if (!tp.hide) endItems(X, items, need, 0);
        endItems(X, items, need, 1);
        tripItems(X, items, need);
        if (need & Kit.PART.RUG && X.S.rug) {
          const e = take(items, RUG, X);
          e.flat = true;
          e.z = Kit.rugZ();
        }
        // (drawn with its desk's node, merged by depth with what the desk draws; no desk: at the landing)
        if (need & Kit.PART.DESK && X.S.desk)
          at(take(items, DESK, X), X.tx1, X.ty1, X.desk(DZ)[2]).host = DESKS[tp.desk == null ? a.desk : tp.desk];
      }
      // read again: a mark born this frame is drawn this frame
      if (this.tpMarks && this.tpMarks.length) markItems(this, G, items, now, lo, calm, snow);
    }
    // Draws the person as the teleport shows them; false leaves drawPerson to draw them as usual. Runs at the walker's
    // depth, which is the landing from a traveller's switch: its body in flight belongs to trip(), so this hides it.
    tpPerson(G, a) {
      if (TpPerson.isBusy()) return false;
      const own = FRAME.page === this,
        all = own ? FRAME.all : teleporting(this.agents || NONE, TPS2),
        snow = SnowLogic.depth(this.snowShown || 0),
        X = PX.fill(this, G, a, CAP, all, calmOf(this), own && FRAME.lite, loOf(G), snow);
      return !!(X.S.person && X.S.person(X));
    }
  },
);
