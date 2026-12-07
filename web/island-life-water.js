// The island's water as it moves, drawn every frame over the baked island by web/island-life.js drawLife: glints and
// slow rings on the lake and the pool, the mountain fall into the pool, the main waterfall with foam, mist round the
// cone tip and where the main fall drops, and a rainbow over the main fall for a while after rain. Moved whole out of
// web/island-life.js (GĐ4b Task 1); each lake, mountain and fall of the island's lists (web/island-scenery.js) has its
// own. The draws allocate nothing.
import { hash, WATER_Z } from './sky-island.js';
import { mistSprite, MIST_VARIANTS } from './sky-mist.js';
import { SkyLogic } from './sky-logic.js';
import { IslandScenery } from './island-scenery.js';
import { ItemPaint } from './item-paint.js';

const TW = 16,
  TH = 8;
const LAKE_GLINTS = 26,
  POOL_GLINTS = 4,
  RIPPLES = 10,
  FALL_STREAKS = 9;
// The light streaks sliding down a fall's sheet: the same for every fall, made once (read only).
const STREAKS = Object.freeze(
  Array.from({ length: FALL_STREAKS }, (_, i) => Object.freeze({ u: 0.08 + 0.84 * ((i * 0.37) % 1), ph: i * 0.11 })),
);
// A fall's sheet into f (and f itself back): the fall at cell (x, y), its sheet put at X across and in the plane Y of
// its front lip (the island's frame: X, Y = x, y + 1; a painter's, at its own origin: 0, 1), from the water down past
// the cone under the lip.
// A moved falls keeps the shape of the tile it left (its shape tile s, spec §3.3), so it draws the same wherever it
// is moved along the shore: its length follows the island's depth at s, and its ice's icicles (hashed on screen
// columns, island-season-life.js iceColumn) are hashed where s would put them (hx: the px to take off a column,
// in the island's frame), when s is a cell of the island over the sea; else its own cell's (hx 0). A falls whose
// cell is not over the sea either (a painter's ghost on the lawn, a card) hangs from a lip 10 px deep.
// A new sheet: its gradient is made again on its first draw.
// f.east (set by the caller): a flipped falls' (GĐ5 Q16), whose lip is its +x side: its length from the depth where
// that side is over the sea. Its sheet is laid out as the unflipped one's and drawn in the mirror round its cell's
// column (mirrorFall: f.mir, f.c its column x - y, set by waterGeometry; a painter's sheet is mirrored by its Painted).
function fallSheet(island, x, y, s, X, Y, f) {
  const east = !!f.east,
    over = (a, b) => island.cells.has(a + ',' + b) && !island.cells.has(east ? a + 1 + ',' + b : a + ',' + (b + 1)),
    lip = !!s && over(s[0], s[1]),
    k = lip ? s[0] + ',' + s[1] : over(x, y) ? x + ',' + y : null;
  f.Y = Y;
  f.xa = X + 0.12;
  f.xb = X + 0.88;
  f.top = WATER_Z;
  f.bot = -((k && island.depth.get(k)) || 10) - SkyLogic.WATERFALL_LEN;
  f.q = -1;
  f.grad = null;
  f.hx = lip ? (x - y - s[0] + s[1]) * TW : 0;
  return f;
}
// Where the water's parts are, into g (island-life.js geometry, once per island and scene), for each of the island's
// lakes, mountains and falls (web/island-scenery.js; an empty list: none of them): g.water[i] the glints and rings of
// lake i, g.poolGlints those of the mountains' pools, g.falls[i] the sheet of fall i, g.mfalls the mountains' falls.
// Hands back each lake's tiles, sorted.
function waterGeometry(island, g) {
  const lakes = IslandScenery.of(island).lakes,
    mountains = IslandScenery.of(island).mountains,
    falls = IslandScenery.of(island).falls;
  // lake: glints on a spread of its open tiles (not under the lotus, the pillar or its stones), rings on others; the
  // pool under the mountain fall has a few glints of its own
  const tilesOf = set => [...set].map(k => k.split(',').map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const pick = (tiles, n, s) =>
    Array.from({ length: n }, (_, i) => {
      const [x, y] = tiles[Math.floor(((i + hash(i, s, 42) * 0.9) * tiles.length) / n) % tiles.length];
      return { x: x + 0.2 + hash(i, s, 43) * 0.6, y: y + 0.2, ph: hash(i, s, 44), dx: hash(i, s, 45) * 0.6 };
    });
  const tiles = [];
  g.water = [];
  for (const l of lakes) {
    const lake = tilesOf(l.cells),
      pav = l.pavilion,
      covered = new Set([
        ...(pav ? [pav.pillar.x + ',' + pav.pillar.y, ...pav.path.map(p => p.x + ',' + p.y)] : []),
        ...l.lotus.map(l => l.x + ',' + l.y),
      ]),
      open = lake.filter(([x, y]) => !covered.has(x + ',' + y));
    tiles.push(lake);
    if (open.length) g.water.push({ glints: pick(open, LAKE_GLINTS, 5), ripples: pick(open, RIPPLES, 6) });
  }
  g.poolGlints = [];
  for (const m of mountains)
    if (m.pool.cells.size)
      for (const l of pick(tilesOf(m.pool.cells), POOL_GLINTS, 7)) g.poolGlints.push({ ...l, y: l.y + 0.3 });
  // each fall: a sheet in the plane of its lake's front lip (y = f.y + 1), from the water down past the cone
  // (a flipped one, f.f: the same sheet, drawn in the mirror round its cell's column, GĐ5 Q16)
  g.falls = falls.map(f =>
    fallSheet(island, f.x, f.y, f.s, f.x, f.y + 1, f.f ? { east: true, mir: true, c: f.x - f.y } : {}),
  );
  g.fallStreaks = STREAKS;
  // mountain falls: out of the gap between the peaks (Mountain.gap; none without one), down the rock into the pool at
  // its foot
  g.mfalls = [];
  for (const { gap } of mountains)
    if (gap)
      g.mfalls.push({ Y: gap.y, xa: gap.x - gap.w, xb: gap.x + gap.w, top: gap.z, bot: WATER_Z, q: -1, grad: null });
  return tiles;
}

// Soft sprites, rendered once: a warm lamp halo, its pool of light on the ground, a firefly glow and the rainbow.
const SPRITES = {};
function sprite(name, w, h, paint) {
  let c = SPRITES[name];
  if (!c) {
    c = SPRITES[name] = document.createElement('canvas');
    c.width = w;
    c.height = h;
    paint(c.getContext('2d'), w, h);
  }
  return c;
}
const RAINBOW_COLS = ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#9775fa'];
function paintRainbow(g, w, h) {
  const r = w / 2 - 2;
  g.lineWidth = 1.6;
  RAINBOW_COLS.forEach((c, i) => {
    g.strokeStyle = c;
    g.beginPath();
    g.arc(w / 2, h, r - i * 1.6, Math.PI, 0);
    g.stroke();
  });
  // the feet melt away into the spray
  g.globalCompositeOperation = 'destination-in';
  const lg = g.createLinearGradient(0, 0, 0, h);
  lg.addColorStop(0, 'rgba(0,0,0,1)');
  lg.addColorStop(0.45, 'rgba(0,0,0,0.8)');
  lg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = lg;
  g.fillRect(0, 0, w, h);
}

// ---- drawing helpers (scene px; g holds the projection origin) ----
// A quad in the vertical plane y = Y, between x = xa..xb and heights za..zb.
function quadY(ctx, g, Y, xa, xb, za, zb) {
  const ax = g.ox + (xa - Y) * TW,
    bx = g.ox + (xb - Y) * TW,
    ay = g.oy + (xa + Y) * TH,
    by = g.oy + (xb + Y) * TH;
  ctx.beginPath();
  ctx.moveTo(ax, ay - za);
  ctx.lineTo(bx, by - za);
  ctx.lineTo(bx, by - zb);
  ctx.lineTo(ax, ay - zb);
  ctx.closePath();
  ctx.fill();
}
const sx = (g, x, y) => g.ox + (x - y) * TW,
  sy = (g, x, y, z) => g.oy + (x + y) * TH - z;
// Mist sprites come tinted from sky-mist's cache; looked up again only when the sky's colours change.
const MIST = { lit: '', shade: '', a: [], b: [] };
function mistSprites(lit, shade) {
  if (MIST.lit !== lit || MIST.shade !== shade) {
    MIST.lit = lit;
    MIST.shade = shade;
    for (let v = 0; v < MIST_VARIANTS; v++) {
      MIST.a[v] = mistSprite(v, lit);
      MIST.b[v] = mistSprite(v, shade);
    }
  }
  return MIST;
}
function wisp(ctx, m, v, x, y, w, h, a) {
  if (a <= 0.01) return;
  ctx.globalAlpha = a * 0.35;
  ctx.drawImage(m.b[v], x - w / 2, y - h / 2 + h * 0.14, w, h);
  ctx.globalAlpha = a;
  ctx.drawImage(m.a[v], x - w / 2, y - h / 2, w, h);
}

// ---- the layers ----
// A flat ring on the water, rr px across each way.
function ring(ctx, x, y, rr) {
  ctx.fillRect(x - rr, y - 1, rr * 2, 1);
  ctx.fillRect(x - rr, y + 1, rr * 2, 1);
  ctx.fillRect(x - rr - 1, y, 1, 1);
  ctx.fillRect(x + rr, y, 1, 1);
}
// Slow glints drifting a little way across the water, each fading in and out.
function glints(ctx, g, list, t, a) {
  for (let i = 0; i < list.length; i++) {
    const l = list[i],
      p = (t * 0.2 + l.ph) % 1,
      y = l.y + p * 0.6;
    ctx.globalAlpha = a * Math.sin(p * Math.PI);
    ctx.fillRect(Math.round(sx(g, l.x, y)), Math.round(sy(g, l.x, y, WATER_Z)), 2, 1);
  }
}
// Frozen, the ice still glints but no rings spread on it.
function drawWater(ctx, g, P, t, df, rain, frozen) {
  const dim = 0.25 + 0.45 * df;
  ctx.fillStyle = P.glint;
  for (let k = 0; k < g.water.length; k++) glints(ctx, g, g.water[k].glints, t, dim * 0.8);
  glints(ctx, g, g.poolGlints, t, dim * 0.7);
  if (frozen) return;
  for (let k = 0; k < g.water.length; k++) rings(ctx, g, g.water[k].ripples, t, dim, rain);
  ctx.globalAlpha = 1;
}
// A lake's rings: in calm weather a slow ring now and then (two at a time, 9 s each), many quick ones in the rain.
function rings(ctx, g, ripples, t, dim, rain) {
  for (let i = 0; i < 2; i++) {
    const c = t / 9 + i / 2,
      l = ripples[(Math.floor(c) * 3 + i * 5) % ripples.length],
      p = c % 1;
    ctx.globalAlpha = dim * 0.35 * (1 - p) * Math.min(1, p * 6);
    ring(
      ctx,
      Math.round(sx(g, l.x + l.dx, l.y + 0.3)),
      Math.round(sy(g, l.x + l.dx, l.y + 0.3, WATER_Z)),
      (2 + p * 5) | 0,
    );
  }
  if (rain > 0.05)
    for (let i = 0; i < ripples.length; i++) {
      const l = ripples[i],
        p = (t * 0.8 + l.ph) % 1,
        rr = 1 + Math.floor(p * 4);
      ctx.globalAlpha = rain * dim * (1 - p) * 0.9;
      ring(ctx, Math.round(sx(g, l.x + l.dx, l.y + 0.3)), Math.round(sy(g, l.x + l.dx, l.y + 0.3, WATER_Z)), rr);
    }
}
// Each mountain's fall (g.mfalls), out of its gap into its pool.
function drawMountainFall(ctx, g, P, t, flow, fp) {
  for (let i = 0; i < g.mfalls.length; i++) mountainFall(ctx, g, g.mfalls[i], P, t, flow, fp);
}
function mountainFall(ctx, g, m, P, t, flow, fp) {
  const wide = (flow - 1) * 0.12;
  // the gradients are made again only when the light moves a step
  if (m.q !== P.q) {
    m.q = P.q;
    m.grad = ctx.createLinearGradient(0, sy(g, m.xa, m.Y, m.top), 0, sy(g, m.xa, m.Y, m.bot));
    m.grad.addColorStop(0, P.foam);
    m.grad.addColorStop(0.15, P.mfall);
    m.grad.addColorStop(1, P.current);
  }
  ctx.fillStyle = m.grad;
  ctx.globalAlpha = 0.9;
  quadY(ctx, g, m.Y, m.xa - wide, m.xb + wide, m.top, m.bot);
  ctx.fillStyle = P.foam;
  for (let i = 0; i < 4; i++) {
    const p = (fp * 0.7 + i * 0.25) % 1,
      z = m.top - (m.top - m.bot) * p,
      u = m.xa + 0.12 + (m.xb - m.xa - 0.3) * ((i * 0.43) % 1);
    ctx.globalAlpha = 0.6 * (1 - p);
    quadY(ctx, g, m.Y, u, u + 0.08, z, z - 6);
  }
  // foam where it lands in the pool, and rings spreading out from it
  const n = Math.round(4 + 3 * (flow - 1));
  for (let i = 0; i < n; i++) {
    const p = (t * 0.9 + i / n) % 1,
      x = m.xa - 0.15 + (m.xb - m.xa + 0.3) * ((i * 0.618) % 1),
      y = m.Y + 0.15 + 0.5 * p;
    ctx.globalAlpha = 0.85 * (1 - p);
    const s = 1 + (p < 0.5 ? 1 : 0);
    ctx.fillRect(Math.round(sx(g, x, y)), Math.round(sy(g, x, y, m.bot + 1)), s + 1, s);
  }
  const mx = (m.xa + m.xb) / 2,
    X = Math.round(sx(g, mx, m.Y + 0.45)),
    Y = Math.round(sy(g, mx, m.Y + 0.45, m.bot));
  for (let i = 0; i < 2; i++) {
    const p = (t * 0.45 + i / 2) % 1;
    ctx.globalAlpha = 0.45 * (1 - p);
    ring(ctx, X, Y, 3 + Math.floor(p * 6));
  }
  ctx.globalAlpha = 1;
}
// Each fall over the shore (g.falls); drawFall pours one of them (f, a sheet of g.falls).
function drawMainFall(ctx, g, P, t, flow, fp) {
  for (let i = 0; i < g.falls.length; i++) {
    const f = g.falls[i];
    if (f.mir) mirrorFall(ctx, g, f);
    drawFall(ctx, g, f, P, t, flow, fp);
    if (f.mir) ctx.restore();
  }
}
// A flipped falls' sheet (f.mir) drawn in the mirror round its cell's column; the caller restores (nothing made).
function mirrorFall(ctx, g, f) {
  ItemPaint.mirrorOn(ctx, g.ox + f.c * TW);
}
function drawFall(ctx, g, f, P, t, flow, fp) {
  const wide = (flow - 1) * 0.06;
  if (f.q !== P.q) {
    f.q = P.q;
    f.grad = ctx.createLinearGradient(0, sy(g, f.xa, f.Y, f.top), 0, sy(g, f.xa, f.Y, f.bot));
    f.grad.addColorStop(0, P.mfall);
    f.grad.addColorStop(0.6, P.current);
    f.grad.addColorStop(1, 'rgba(220,238,255,0)');
  }
  ctx.fillStyle = f.grad;
  ctx.globalAlpha = 0.92;
  quadY(ctx, g, f.Y, f.xa - wide, f.xb + wide, f.top, f.bot);
  // darker edges give the sheet some body; light streaks slide down it
  ctx.fillStyle = P.fallEdge;
  ctx.globalAlpha = 0.35;
  quadY(ctx, g, f.Y, f.xa - wide, f.xa - wide + 0.07, f.top, f.bot * 0.7);
  quadY(ctx, g, f.Y, f.xb + wide - 0.07, f.xb + wide, f.top, f.bot * 0.7);
  ctx.fillStyle = P.foam;
  for (let i = 0; i < g.fallStreaks.length; i++) {
    const s = g.fallStreaks[i],
      p = (fp * 0.45 + s.ph) % 1,
      z = f.top - (f.top - f.bot) * p,
      u = f.xa + (f.xb - f.xa) * s.u;
    ctx.globalAlpha = 0.7 * (1 - p);
    quadY(ctx, g, f.Y, u, u + 0.05, z, z - 14);
  }
  // foam where the lake spills over the lip, bubbling a little
  ctx.globalAlpha = 0.75;
  quadY(ctx, g, f.Y, f.xa - wide - 0.05, f.xb + wide + 0.05, f.top + 0.8, f.top - 1.6 - flow);
  const n = Math.round(3 + 3 * (flow - 1));
  for (let i = 0; i < n; i++) {
    const p = (t * 0.6 + i / n) % 1,
      x = f.xa + (f.xb - f.xa) * ((i * 0.618 + 0.1) % 1);
    ctx.globalAlpha = 0.8 * Math.sin(p * Math.PI);
    ctx.fillRect(Math.round(sx(g, x, f.Y)) - 1, Math.round(sy(g, x, f.Y, f.top + 1 + p * 2)), 2, 1);
  }
  ctx.globalAlpha = 1;
}
function drawMist(ctx, g, m, t, flow, still, frozen) {
  const tt = still ? 0 : t;
  for (let k = 0; k < g.falls.length; k++) {
    const f = g.falls[k];
    if (f.mir) mirrorFall(ctx, g, f);
    spray(ctx, g, f, m, tt, flow, frozen);
    if (f.mir) ctx.restore();
  }
  // thin bands drifting slowly round the lower cone; they stay above the tip, where the scene canvas ends
  for (let i = 0; i < 3; i++) {
    const x = g.tip.x + (i - 1) * (80 - i * 10) + Math.sin(tt * (0.045 + i * 0.01) + i * 2.1) * 45,
      y = g.tip.y - 100 + i * 30 + Math.sin(tt * 0.05 + i) * 4,
      br = 0.75 + 0.25 * Math.sin(tt * 0.12 + i * 1.9);
    wisp(ctx, m, (i + 1) % MIST_VARIANTS, x, y, 210 - i * 40, 44 - i * 8, 0.5 * br);
  }
  ctx.globalAlpha = 1;
}
// Where a fall (f, a sheet of g.falls) drops: the sheet frays into spray (none while it is frozen).
function spray(ctx, g, f, m, tt, flow, frozen) {
  const fx = sx(g, (f.xa + f.xb) / 2, f.Y),
    fy = sy(g, (f.xa + f.xb) / 2, f.Y, f.bot * 0.82);
  for (let i = 0; i < (frozen ? 0 : 2); i++) {
    const br = 0.5 + 0.5 * Math.sin(tt * 0.3 + i * 2.4);
    wisp(
      ctx,
      m,
      i,
      fx + (i ? 10 : -12) + Math.sin(tt * 0.07 + i) * 6,
      fy + i * 10,
      90,
      30,
      (0.4 + 0.15 * br) * flow * 0.7,
    );
  }
}
// A rainbow over each fall.
function drawRainbow(ctx, g, level) {
  if (level <= 0.01) return;
  const img = sprite('rainbow', 110, 56, paintRainbow);
  for (let k = 0; k < g.falls.length; k++) {
    const f = g.falls[k],
      x = sx(g, (f.xa + f.xb) / 2, f.Y),
      y = sy(g, (f.xa + f.xb) / 2, f.Y, f.bot * 0.75);
    // its left foot stands in the spray of the fall, the arc leans out over the open sky in front of the island (a
    // flipped one's: its mirror image)
    ctx.globalAlpha = 0.5 * level;
    if (f.mir) mirrorFall(ctx, g, f);
    ctx.drawImage(img, x - 8, y - 56);
    if (f.mir) ctx.restore();
    ctx.globalAlpha = 1;
  }
}

export {
  mirrorFall,
  STREAKS as FALL_STREAK_LIST,
  drawFall,
  fallSheet,
  drawMainFall,
  drawMist,
  drawMountainFall,
  drawRainbow,
  drawWater,
  mistSprites,
  quadY,
  ring,
  sprite,
  sx,
  sy,
  waterGeometry,
};
