// What the office's draw (web/office-draw.js ClaudeOffice#draw) paints of its own fixtures, lifted out of it as they
// were, so the catalogue can call them (web/item-paint.js): the pot plants, the shelf in the corridor, the round clock
// on the left wall and a flight of stairs down from the floor to the lawn. Each draws in the scene's projection (P on
// the floor, PG on the lawn) with what the office's draw hands it: G's box, rect and poly, the theme, the canvas.
import { FLOOR_Z, OX, OY, P, PG, STAIRS, lerpHex } from './office-scene.js';
import { CLOCK, SHELF, shelfOf } from './office-instances.js';
import { Catalog } from './catalog.js';
import { OFFICE_PLACES } from './office-places.js';
import { BuildArt } from './build-art.js';
import { shade } from './office-util.js';
import { ItemPaint } from './item-paint.js';
import { Rot } from './rot.js';
import { ART, artU } from './mount-side.js';

// The pot's colours past today's (catalog-office.js pot colors; the first, today's, is the theme's th.pot): each by day
// and after dark, lerped by the theme's daylight (th._day) as the themes lerp theirs (office-themes.js). One remembered
// per colour, so a frame works it out once.
const POT_TONES = [null, ['#f6f4ee', '#c2b7b2'], ['#3d4970', '#303754']];
const potMemo = POT_TONES.map(() => ({ f: NaN, c: null }));
function potColour(th, c) {
  const tones = POT_TONES[c];
  if (!tones) return th.pot;
  const f = th._day ?? 1,
    m = potMemo[c];
  if (m.f !== f) (m.f = f), (m.c = lerpHex(tones[1], tones[0], f));
  return m.c;
}
// A pot plant standing at (x, y), the middle of its cell; c the pot's colour index (absent: today's).
// dz: how far up from the office floor it stands (-FLOOR_Z: on the lawn)
export function drawOfficePot(box, rect, th, x, y, c = 0, dz = 0) {
  box(x - 0.2, y - 0.2, 0.4, 0.4, dz, dz + 7, potColour(th, c));
  const [px, py] = P(x, y, dz + 7);
  [
    [-5, -8, 10, 8, 0],
    [-3, -14, 6, 6, 1],
    [-7, -5, 4, 4, 1],
    [3, -6, 4, 4, 0],
    [-1, -17, 3, 4, 0],
  ].forEach(([a, b, w, hh, v]) => rect(px + a, py + b, w, hh, v ? shade(th.plant, -25) : th.plant));
}

// A shelf (one of SHELF: today's in the corridor against the back wall), its books on three boards.
// Supports 4-direction rotation (r = 0..3): r=0 passthrough; r=3 SE front-facing open shelves; r=1,2 solid wood back.
export function drawOfficeShelf(box, th, s = SHELF[0], r = s.r || 0) {
  const [sx, sy, sz] = s.at,
    [sw, sd, sh] = s.size;
  if (!r) {
    box(sx, sy, sw, sd, sz, sh, shade(th.trim, -5)); // in the middle of the corridor between the zones
    [10, 20, 30, 40].forEach(z => box(sx + 0.03, sy + 0.01, sw - 0.06, sd - 0.02, z, z + 1, shade(th.trim, -30)));
    [
      [12, '#e5484d', '#3e8ed0', '#f5a524'],
      [22, '#46a758', '#e8e2d6', '#8e4ec6'],
      [32, '#12a594', '#5b5bd6', '#e93d82'],
    ].forEach(([z, ...cs]) =>
      cs.forEach((col, k) => box(sx + 0.1 + k * 0.24, sy + 0.07, 0.16, 0.28, z, z + 7 - (k % 2) * 2, col)),
    );
    return;
  }
  const cx = Math.floor(sx),
    cy = Math.floor(sy),
    ox = sx - cx,
    oy = sy - cy,
    rbox = (lx, ly, lw, ld, z0, z1, col) => {
      const [rx, ry, rw, rd] = Rot.rect(1, 1, r, lx, ly, lw, ld);
      box(cx + rx, cy + ry, rw, rd, z0, z1, col);
    };
  rbox(ox, oy, sw, sd, sz, sh, shade(th.trim, -5));
  if (Rot.isBack(r, 'sw')) {
    // Solid wooden back panel on r=1 (NW) and r=2 (NE)
    rbox(ox + 0.04, oy, sw - 0.08, 0.04, sz + 2, sh - 2, shade(th.trim, -24));
    [10, 20, 30, 40].forEach(z => rbox(ox + 0.04, oy, sw - 0.08, 0.04, z, z + 0.8, shade(th.trim, -34)));
    return;
  }
  [10, 20, 30, 40].forEach(z => rbox(ox + 0.03, oy + 0.01, sw - 0.06, sd - 0.02, z, z + 1, shade(th.trim, -30)));
  const order = Rot.backX(r) ? [2, 1, 0] : [0, 1, 2];
  [
    [12, '#e5484d', '#3e8ed0', '#f5a524'],
    [22, '#46a758', '#e8e2d6', '#8e4ec6'],
    [32, '#12a594', '#5b5bd6', '#e93d82'],
  ].forEach(([z, ...cs]) =>
    order.forEach(k => rbox(ox + 0.1 + k * 0.24, oy + 0.07, 0.16, 0.28, z, z + 7 - (k % 2) * 2, cs[k])),
  );
}

// The round clock (today's on the left wall, CLOCK; at [x, y, z] its face's middle), showing the real time.
// (a scene with no clock item: today's place, for /assets)
const TODAY_CLOCK = { at: OFFICE_PLACES.clock };
// (its ticks, and one Date set to now each draw: a frame makes nothing)
// a face's point on the canvas, kept per face and projection
const FACES = new WeakMap();
function faceAt(at) {
  let f = FACES.get(at);
  if (!f || f.ox !== OX || f.oy !== OY || f.fz !== FLOOR_Z) {
    const p = P(at[0], at[1], at[2]);
    FACES.set(at, (f = { x: p[0], y: p[1], ox: OX, oy: OY, fz: FLOOR_Z }));
  }
  return f;
}
const TICKS = [0, -6, 5, 0, 0, 6, -5, 0],
  NOW = new Date(),
  // the face's rim, either side of its point (web/mount-side.js ART: half an edge, 8 px)
  RIM = ART.clock[2] * 16;
export function drawOfficeClock(ctx, at = (CLOCK[0] || TODAY_CLOCK).at) {
  const c = faceAt(at),
    cx = c.x,
    cy = c.y;
  ctx.fillStyle = '#1a1c24';
  ctx.beginPath();
  ctx.ellipse(cx, cy, RIM, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f6f4ee';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 6, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8b93a7';
  for (let i = 0; i < TICKS.length; i += 2) ctx.fillRect(cx + TICKS[i], cy + TICKS[i + 1], 1, 1);
  const d = NOW;
  d.setTime(Date.now());
  const mA = (d.getMinutes() / 60) * Math.PI * 2 - Math.PI / 2,
    hA = (((d.getHours() % 12) + d.getMinutes() / 60) / 12) * Math.PI * 2 - Math.PI / 2,
    sA = (d.getSeconds() / 60) * Math.PI * 2 - Math.PI / 2;
  ctx.strokeStyle = '#2d3142';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(hA) * 3, cy + Math.sin(hA) * 3.5);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(mA) * 4.5, cy + Math.sin(mA) * 5);
  ctx.stroke();
  ctx.strokeStyle = '#e5484d';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(sA) * 5, cy + Math.sin(sA) * 5.5);
  ctx.stroke();
}

// The catalogue's painters (web/item-paint.js), scene-pinned (K.scene): each draws in the scene's projection with the
// anchor cell moved to the origin. A pot stands in the middle of its anchor cell, as today's do (POTS), and so does the
// shelf on its anchor (shelfOf); the clock is today's (CLOCK); a flight is today's on the side inst.flip names (south
// flipped, east not), the one on the anchor if there is one there.
ItemPaint.register('pot', (K, inst) =>
  K.scene(inst.x, inst.y, 0, () =>
    drawOfficePot(K.G.box, K.G.rect, K.G.th, inst.x + 0.5, inst.y + 0.5, (inst.c && inst.c[0]) || 0),
  ),
);
ItemPaint.register('shelf', (K, inst) =>
  K.scene(inst.x, inst.y, 0, () =>
    drawOfficeShelf(K.G.box, K.G.th, shelfOf(null, inst.x, inst.y), ItemPaint.rotOf(inst, Catalog.get('shelf'))),
  ),
);
// The clock's face is flat (not skewed to its wall), so flipped it hangs on the back wall: the same face, its offset
// from the anchor's corner (0, 0.8 today) swapped to (0.8, 0). The clock is the current scene's. A hung clock of a
// build (inst.side: office-draw-paint.js hung) hangs at its point artU(u) along its edge (the middle of its span,
// web/mount-side.js), the middle of its mount up (the clock's def.mount: CLOCK's height), drawn there through
// K.scene (C24: ShellPaint draws the wall's clock so, web/shell-paint.js), its face and the run made once.
// (the hung clock apart from the catalogue's: a frame that draws it makes no closure context)
ItemPaint.register('clock', (K, inst) => (inst.side ? hungClock(K, inst) : catalogueClock(K, inst)));
// On a flat wall (inst.flat, GĐ3 Task 14b) the face is laid out FLOOR_Z lower (drawOfficeClock draws in the office's
// P) and K.scene is told the point is on the lawn: either way it lands on the origin and fn runs with no transform.
function hungClock(K, inst) {
  if (!inst.face) layClock(K, inst);
  return K.scene(inst.face[0], inst.face[1], 0, inst.run, !!inst.flat);
}
function layClock(K, inst) {
  const M = Catalog.get('clock').mount,
    n = inst.side === 'n',
    a = artU('clock', inst.u),
    at = [n ? inst.x + a : inst.x, n ? inst.y : inst.y + a, (M[0] + M[1]) / 2 - (inst.flat ? FLOOR_Z : 0)];
  inst.face = at;
  inst.run = () => drawOfficeClock(K.ctx, at);
}
function catalogueClock(K, inst) {
  const C = (CLOCK[0] || TODAY_CLOCK).at,
    CX = C[0],
    CY = C[1],
    CDX = CX - Math.floor(CX),
    CDY = CY - Math.floor(CY);
  return inst.flip
    ? K.scene(CX - CDY, CY - CDX, 0, () => drawOfficeClock(K.ctx))
    : K.scene(CX - CDX, CY - CDY, 0, () => drawOfficeClock(K.ctx));
}
// A flight is BuildArt.stairs on its top edge (the east flight's 'x,y,w', the south one's 'x,y,n'), at the lawn's
// level, in the light of st.df (as the island's image bakes the scene's own: web/shell-paint-bake.js). A flight the
// scene does not hold (the builder's ghost being placed: on a blank island there is none) is drawn where it stands,
// two cells long (the catalogue's stairs).
ItemPaint.register('stairs', (K, inst, t, st) => {
  const south = !!(ItemPaint.rotOf(inst, Catalog.get('stairs')) & 1),
    side = STAIRS.filter(s => (s.side === 'south') === south),
    s = side.find(f => f.x === inst.x && f.y === inst.y) || {
      side: south ? 'south' : 'east',
      x: inst.x,
      y: inst.y,
      len: 2,
    },
    edge = s.side === 'east' ? `${s.x},${s.y},w` : `${s.x},${s.y},n`,
    th = K.G.th._day === st.df ? K.G.th : { ...K.G.th, _day: st.df };
  K.scene(s.x, s.y, 0, () => BuildArt.stairs(K.ctx, PG, edge, th, { n: s.len }), true);
});
