// The arrival scenes (GĐ5 Q1; who plays one: web/office-arrive.js): the sky stairs and the cloud boat at the boat
// dock (a little wooden pier shows there while they play, and only then), the parachute, the balloon, the beam and the
// big bird on an open lawn cell. Each scene is one entry of the frame's list (arriveItems, beside fateItems), made
// once when it starts and pushed again each frame while it plays: sorted by depth like a person, at the place it plays.
// Nothing here allocates per frame: the entries, their bound draw functions and the colours are made beforehand (the
// see-through ones as palettes, one colour per 1/16 of alpha); each frame only reads them and the person's numbers.
//   arriveItems(G, items)  the scenes playing (at most 12), their entries pushed to items; ended ones dropped in place
//   drawArrive(e)          one scene's frame, e its entry (e.a the person, e.r their a.arrive)
import { GROUND, OX, OY, TH, TW } from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';

// the way out to sea from the dock (BuildLand.DOCK_SEA: tests/arrive.test.mjs holds them equal; the page imports no
// layout module but through main.js)
export const SEA = Object.freeze([-1, 0]);
const clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v),
  ease = v => {
    const p = clamp(v);
    return p * p * (3 - 2 * p);
  },
  // a colour at 17 strengths, 0 to 1 by 1/16
  steps = rgb => Object.freeze(Array.from({ length: 17 }, (_, k) => 'rgba(' + rgb + ',' + k / 16 + ')')),
  at = (pal, q) => pal[Math.round(clamp(q) * 16)];
const SHADOW = steps('20,24,40'),
  CLOUD = steps('248,250,255'),
  CLOUD_D = steps('206,216,232'),
  BEAM = steps('150,220,255'),
  BEAM_CORE = steps('236,250,255');
// the balloon's envelope, its stripes' widths top to bottom
const ENVELOPE = Object.freeze([8, 14, 18, 20, 20, 18, 14, 10, 6]);
// the big bird: its outline, body, wings, the near wing and its light edge, the underside
const BIRD_LINE = '#1f2533',
  BIRD_BODY = '#6b7c96',
  BIRD_WING = '#4f5d75',
  BIRD_NEAR = '#8796ad',
  BIRD_LIGHT = '#c3ccda',
  BIRD_UNDER = '#e6ebf2';
const WOOD = '#a0703c',
  WOOD_D = '#6f4a24',
  WOOD_L = '#c08c52',
  ROPE = '#7a6a58';

function R(ctx, x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}
// screen px of a point of the island at ground height z (PG, inlined: no pair made)
const sx = (x, y) => OX + (x - y) * TW,
  sy = (x, y, z) => OY + (x + y) * TH - z;
function shadow(ctx, x, y, rx, q) {
  ctx.fillStyle = at(SHADOW, q);
  ctx.beginPath();
  ctx.ellipse(Math.round(x), Math.round(y), rx, rx / 2, 0, 0, Math.PI * 2);
  ctx.fill();
}
// The person as they stand, moved by (dx, dy) screen px, walking or not, facing front or not (their own numbers put
// back after).
function person(S, G, a, dx, dy, moving, front) {
  const { ctx } = G,
    m = a.moving,
    f = a.dirFront;
  a.moving = moving;
  a.dirFront = front;
  ctx.save();
  ctx.translate(Math.round(dx), Math.round(dy));
  S.drawPerson(G, a);
  ctx.restore();
  a.moving = m;
  a.dirFront = f;
}
// A puff of cloud, w px wide, its top at y.
function puff(ctx, x, y, w, q) {
  const c = at(CLOUD, q),
    d = at(CLOUD_D, q);
  R(ctx, x - w / 2 + 2, y, w - 4, 2, c);
  R(ctx, x - w / 2, y + 2, w, 2, c);
  R(ctx, x - w / 2 + 1, y + 4, w - 2, 1, d);
}
// The pier on the dock cell (tx, ty), out over the sea (SEA), its posts down into the sky.
function pier(ctx, tx, ty, z, q) {
  if (q <= 0) return;
  ctx.globalAlpha = Math.round(q * 16) / 16;
  const x0 = tx + 0.55,
    x1 = tx + SEA[0] * 0.75,
    y0 = ty + 0.2,
    y1 = ty + 0.8;
  ctx.fillStyle = WOOD;
  ctx.beginPath();
  ctx.moveTo(sx(x0, y0), sy(x0, y0, z));
  ctx.lineTo(sx(x0, y1), sy(x0, y1, z));
  ctx.lineTo(sx(x1, y1), sy(x1, y1, z));
  ctx.lineTo(sx(x1, y0), sy(x1, y0, z));
  ctx.fill();
  ctx.strokeStyle = WOOD_D;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let k = 1; k < 5; k++) {
    const x = x0 + ((x1 - x0) * k) / 5;
    ctx.moveTo(sx(x, y0), sy(x, y0, z));
    ctx.lineTo(sx(x, y1), sy(x, y1, z));
  }
  ctx.stroke();
  // its two posts at the sea end, and the edge's light board
  R(ctx, sx(x1, y0) - 1, sy(x1, y0, z), 2, 9, WOOD_D);
  R(ctx, sx(x1, y1) - 1, sy(x1, y1, z), 2, 9, WOOD_D);
  ctx.fillStyle = WOOD_L;
  ctx.beginPath();
  ctx.moveTo(sx(x1, y0), sy(x1, y0, z));
  ctx.lineTo(sx(x1, y1), sy(x1, y1, z));
  ctx.lineTo(sx(x1, y1), sy(x1, y1, z) + 2);
  ctx.lineTo(sx(x1, y0), sy(x1, y0, z) + 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}
// The pier's sea end (screen px): where the stairs and the boat meet it.
const endX = (tx, ty) => sx(tx + SEA[0] * 0.6, ty + 0.5),
  endY = (tx, ty, z) => sy(tx + SEA[0] * 0.6, ty + 0.5, z);
// The sky stairs' step k (0 the top), its middle at the top of its puff: k + 1 steps of 0.45 of a tile out to sea
// from the pier's end along SEA, 6 px lower each.
const stepX = (tx, ty, k) =>
    sx(tx + 0.5 + SEA[0] * (0.75 + 0.45 * (k + 1)), ty + 0.5 + SEA[1] * (0.75 + 0.45 * (k + 1))),
  stepY = (tx, ty, z, k) =>
    sy(tx + 0.5 + SEA[0] * (0.75 + 0.45 * (k + 1)), ty + 0.5 + SEA[1] * (0.75 + 0.45 * (k + 1)), z) + 6 * (k + 1);
// a little boat of cloud, its keel's middle at (x, y), a mast and a sail
function boat(ctx, x, y, q, sail) {
  puff(ctx, x, y - 6, 26, q);
  R(ctx, x - 10, y - 1, 20, 2, at(CLOUD_D, q));
  if (!sail) return;
  ctx.globalAlpha = Math.round(q * 16) / 16;
  R(ctx, x + 4, y - 26, 1, 20, WOOD_D);
  for (let k = 0; k < 7; k++) R(ctx, x + 5, y - 25 + k * 2, 1 + k, 2, k % 3 ? '#fdfdfd' : '#e8eef6');
  ctx.globalAlpha = 1;
}

// The scenes: S the office, G the frame, a the person, r a.arrive, (X, Y) the screen px of r.pt, u the seconds played,
// z the ground's height there.
const SCENES = {
  // Steps of cloud rise out of the sky below the pier's end, one after another; the person climbs them, steps onto
  // the pier and walks in to where they stand; the steps melt away behind them.
  walk(S, G, a, r, X, Y, u, z) {
    const { ctx } = G,
      tx = r.tile[0],
      ty = r.tile[1],
      ex = endX(tx, ty),
      ey = endY(tx, ty, z),
      fade = clamp((r.dur - u) / 0.4);
    pier(ctx, tx, ty, z, Math.min(clamp(u / 0.3), fade));
    // four steps out to sea (SEA) and down from the pier's end, hanging in the open sky
    for (let k = 3; k >= 0; k--) {
      const q = Math.min(clamp((u - 0.1 * (4 - k)) / 0.3), clamp((r.dur - 0.3 - u + 0.1 * k) / 0.4));
      if (q > 0) puff(ctx, stepX(tx, ty, k), stepY(tx, ty, z, k), 12, q);
    }
    // up the steps from the lowest (0.5 to 1.6 s), along the pier to their place (to 2.1 s)
    const c = ease((u - 0.5) / 1.1),
      w = ease((u - 1.6) / 0.5),
      lx = stepX(tx, ty, 3),
      ly = stepY(tx, ty, z, 3),
      px = u < 1.6 ? lx + (ex - lx) * c : ex + (X - ex) * w,
      py = u < 1.6 ? ly + (ey - ly) * c : ey + (Y - ey) * w;
    if (u >= 0.45) person(S, G, a, px - X, py - Y, u < 2.1, true);
  },
  // A cloud boat sails in out of the sky to the pier's end; the person steps off it onto the pier and walks in; the
  // boat sails off and fades.
  boat(S, G, a, r, X, Y, u, z) {
    const { ctx } = G,
      tx = r.tile[0],
      ty = r.tile[1],
      ex = endX(tx, ty),
      ey = endY(tx, ty, z),
      bob = Math.round(Math.sin(u * 3) * 1),
      come = 1 - ease(u / 1.6),
      go = ease((u - 2.6) / 1.4),
      off = come > 0 ? come : go,
      bx = ex - 14 - 40 * off,
      by = ey + 6 - 20 * off + bob;
    pier(ctx, tx, ty, z, Math.min(clamp(u / 0.3), clamp((r.dur - u) / 0.4)));
    const inBoat = u < 1.9,
      w = ease((u - 1.9) / 0.4),
      v = ease((u - 2.3) / 0.6);
    if (inBoat) person(S, G, a, bx - X, by - 3 - Y, false, true);
    boat(ctx, bx, by, 1 - clamp((u - 3.2) / 0.8), true);
    if (!inBoat) {
      const px = u < 2.3 ? bx + (ex - bx) * w : ex + (X - ex) * v,
        py = u < 2.3 ? by - 3 + (ey - by + 3) * w - 4 * Math.sin(Math.PI * w) : ey + (Y - ey) * v;
      person(S, G, a, px - X, py - Y, u < 2.9, true);
    }
  },
  // Down under a striped canopy, swaying; it lands and the canopy sinks behind them and fades.
  parachute(S, G, a, r, X, Y, u) {
    const { ctx } = G,
      d = ease(u / 3),
      h = 96 * (1 - d),
      sway = Math.sin(u * 2.4) * 5 * (1 - d),
      px = X + sway,
      py = Y - h,
      down = clamp((u - 3) / 0.6);
    shadow(ctx, X, Y, 3 + 4 * d, 0.15 + 0.25 * d);
    // the canopy: over the head while falling, then sinking behind and fading
    const cx = px + 6 * down,
      cy = py - 40 + 30 * down;
    ctx.globalAlpha = Math.round((1 - down) * 16) / 16;
    ctx.strokeStyle = ROPE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy + 8);
    ctx.lineTo(px - 4, py - 14);
    ctx.moveTo(cx + 11, cy + 8);
    ctx.lineTo(px + 4, py - 14);
    ctx.stroke();
    for (let k = 0; k < 5; k++) {
      const w = 12 + 3 * k - (k > 2 ? 2 * (k - 2) : 0);
      for (let s = 0; s < 4; s++)
        R(ctx, cx - w + (s * w) / 2, cy + k * 2 - 2, Math.ceil(w / 2), 2, s % 2 ? '#fdfdfd' : '#e5484d');
    }
    R(ctx, cx - 12, cy + 8, 24, 1, '#b8323a');
    ctx.globalAlpha = 1;
    person(S, G, a, px - X, py - Y, false, true);
  },
  // A balloon comes down with them in its basket; they hop out, and it rises off and fades.
  balloon(S, G, a, r, X, Y, u) {
    const { ctx } = G,
      d = ease(u / 2.6),
      rise = ease((u - 3.4) / 1),
      h = 110 * (1 - d) + 90 * rise,
      bx = X - 12 + Math.sin(u * 1.7) * 3 * (1 - d),
      by = Y - 4 - h,
      q = 1 - clamp((u - 3.6) / 0.8);
    shadow(ctx, bx, Y - 4, 4 + 5 * d * (1 - rise), (0.15 + 0.25 * d) * q);
    const out = ease((u - 2.7) / 0.5);
    if (u < 2.7) person(S, G, a, bx - X, by - 2 - Y, false, true);
    ctx.globalAlpha = Math.round(q * 16) / 16;
    // the envelope (stripes), its ropes, the basket
    const ey = by - 34;
    for (let k = 0; k < 9; k++) {
      const w = ENVELOPE[k];
      R(ctx, bx - w / 2, ey - 14 + k * 3, w, 3, k % 2 ? '#f5a524' : '#e5484d');
      R(ctx, bx - 1, ey - 14 + k * 3, 2, 3, '#fdfdfd');
    }
    ctx.strokeStyle = ROPE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx - 5, ey + 13);
    ctx.lineTo(bx - 5, by - 8);
    ctx.moveTo(bx + 5, ey + 13);
    ctx.lineTo(bx + 5, by - 8);
    ctx.stroke();
    R(ctx, bx - 6, by - 8, 12, 7, '#8a5a2b');
    R(ctx, bx - 6, by - 8, 12, 1, '#b07a43');
    R(ctx, bx + 3, by - 7, 3, 6, '#6f4520');
    ctx.globalAlpha = 1;
    if (u >= 2.7)
      person(S, G, a, (bx - X) * (1 - out), (by - 2 - Y) * (1 - out) - 6 * Math.sin(Math.PI * out), out < 1, true);
  },
  // A column of light comes down; the person appears in it from the feet up, and it fades.
  beam(S, G, a, r, X, Y, u) {
    const { ctx } = G,
      q = Math.min(clamp(u / 0.3), clamp((r.dur - u) / 0.6)),
      show = ease((u - 0.35) / 0.9);
    shadow(ctx, X, Y, 8, 0.25 * q);
    R(ctx, X - 9, Y - 120, 18, 121, at(BEAM, 0.22 * q));
    R(ctx, X - 4, Y - 120, 8, 121, at(BEAM, 0.45 * q));
    if (show > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(X - 14, Y + 4 - 32 * show, 28, 32 * show + 2);
      ctx.clip();
      person(S, G, a, 0, 0, false, true);
      ctx.restore();
    }
    R(ctx, X - 1, Y - 120, 2, 121, at(BEAM_CORE, 0.8 * q));
    // sparks rising round them
    for (let k = 0; k < 8; k++) {
      const p = (u * 0.9 + k * 0.125) % 1;
      R(ctx, X - 8 + ((k * 7) % 16), Y - 4 - 40 * p, 1, 1, at(BEAM_CORE, q * (1 - p)));
    }
  },
  // A big bird flies in with them riding on its back, comes down beside their place, lets them hop off and flies off.
  bird(S, G, a, r, X, Y, u) {
    const { ctx } = G,
      come = 1 - ease(u / 1.8),
      down = ease((u - 1.8) / 0.4),
      hop = ease((u - 2.2) / 0.3),
      go = ease((u - 2.5) / 0.9),
      bx = X + 14 + 76 * come - 94 * go,
      by = Y - 40 - 50 * come + 32 * down - 32 * go - 50 * go,
      flap = Math.floor(u * 8) % 2,
      q = 1 - clamp((u - 2.9) / 0.5),
      riding = u < 2.2;
    shadow(ctx, bx, Y, 10 - 4 * go, 0.3 * q * (1 - 0.5 * come));
    ctx.globalAlpha = Math.round(q * 16) / 16;
    // the far wing, behind the rider: up or down
    if (flap) {
      R(ctx, bx - 13, by - 27, 22, 17, BIRD_LINE);
      R(ctx, bx - 12, by - 26, 20, 15, BIRD_WING);
      R(ctx, bx - 12, by - 26, 20, 3, BIRD_LIGHT);
    } else {
      R(ctx, bx - 19, by - 1, 24, 13, BIRD_LINE);
      R(ctx, bx - 18, by, 22, 11, BIRD_WING);
    }
    // the tail, the body (outlined, its underside light), the head, the eye and the beak
    R(ctx, bx - 27, by - 5, 12, 8, BIRD_LINE);
    R(ctx, bx - 26, by - 4, 11, 6, BIRD_WING);
    R(ctx, bx - 17, by - 7, 34, 15, BIRD_LINE);
    R(ctx, bx - 16, by - 6, 32, 13, BIRD_BODY);
    R(ctx, bx - 14, by + 2, 28, 4, BIRD_UNDER);
    R(ctx, bx + 13, by - 16, 14, 13, BIRD_LINE);
    R(ctx, bx + 14, by - 15, 12, 11, BIRD_BODY);
    R(ctx, bx + 20, by - 13, 3, 3, '#fdfdfd');
    R(ctx, bx + 21, by - 12, 1, 1, BIRD_LINE);
    R(ctx, bx + 26, by - 11, 8, 4, '#f5a524');
    R(ctx, bx + 26, by - 8, 6, 1, '#c98a2a');
    ctx.globalAlpha = 1;
    // the rider sits on its back (the near wing folded over their legs); then hops down to their place
    if (riding) person(S, G, a, bx - 3 - X, by - 3 - Y, false, true);
    else
      person(S, G, a, (bx - 3 - X) * (1 - hop), (by - 3 - Y) * (1 - hop) - 8 * Math.sin(Math.PI * hop), hop < 1, true);
    ctx.globalAlpha = Math.round(q * 16) / 16;
    R(ctx, bx - 13, by - 9, 22, 9, BIRD_LINE);
    R(ctx, bx - 12, by - 8, 20, 7, BIRD_NEAR);
    R(ctx, bx - 12, by - 8, 20, 2, BIRD_LIGHT);
    ctx.globalAlpha = 1;
  },
};

mixin(
  ClaudeOffice,
  class {
    arriveItems(G, items) {
      const L = this.arrivals;
      if (!L || !L.length) return;
      this.arriveG = G;
      let j = 0;
      for (let i = 0; i < L.length; i++) {
        const e = L[i],
          a = e.a;
        if (a.arrive !== e.r || a.gone || a.leaving) continue;
        L[j++] = e;
        items.push(e);
      }
      L.length = j;
    }
    drawArrive(e) {
      const G = this.arriveG,
        r = e.r,
        px = r.pt[0],
        py = r.pt[1],
        z = GROUND(px, py);
      SCENES[r.kind](this, G, e.a, r, Math.round(sx(px, py)), Math.round(sy(px, py, z)), r.u, z);
    }
  },
);
