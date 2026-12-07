// The lake at the bottom point as pixel art: soft rounded water (not the tile grid's steps) sunk WATER_Z below the
// grass, a far bank wall with a light waterline, and a raised ring of cobbles round it (the pool at the mountain's
// foot is web/island-art-mountain.js's); the lip where the lake spills into each of its falls runs right out to
// the shore. On the water: the stepping stones out to the pavilion and the lotus pads and flowers. The one-pillar
// pavilion itself (a stone pillar, a bracketed wooden platform with a small railing, a square hall and two tiers of
// curved roof, inspired by Hanoi's One Pillar Pagoda) is a sprite the scene sorts with the people. Moving water,
// ducks, fish and the lantern's glow are web/island-life.js's. lakeField is pure (tests/island-art.test.mjs).
import { WATER_Z, hash } from './island-land.js';
import {
  bayer,
  blob,
  fillPx,
  linePx,
  lit3,
  OUTLINE,
  outlinePx,
  PAVILION,
  lanternOf,
  paletteLayer,
  painter,
  perFrame,
  pixelLayer,
  rgbOf,
  stamp,
} from './island-art.js';
import { iceC, iceDetail } from './island-art-season.js';
import { ItemPaint } from './item-paint.js';
import { IslandScenery } from './island-scenery.js';

// The water's edge is where the field crosses WATER_T; the cobbles lie on the lawn where it is within RIM_T below.
export const WATER_T = 0.5;
const RIM_T = 0.13,
  KERNEL = [1, 2, 1, 2, 4, 2, 1, 2, 1],
  fields = new WeakMap(),
  NONE = [];
// A smooth field over the island, 1 deep in open water and 0 on dry land: every lake tile's share of a small
// blur round it, read between tile centres. Its WATER_T line is the water's soft edge: it runs along a straight bank's
// tile edge, rounds off the corners and never reaches a lawn tile's middle. At each fall's lip (ISLAND.falls) a channel
// the fall's width runs out to the shore. at(x, y) in tiles. One field for all the island's lakes (ISLAND.lakes).
export function lakeField(island) {
  if (fields.has(island)) return fields.get(island);
  const falls = IslandScenery.of(island).falls,
    wet = new Set();
  for (const l of IslandScenery.of(island).lakes) for (const k of l.cells) wet.add(k);
  // the island's tiles and their blur on typed grids over its bounds (a ring of sky round them)
  let gx0 = Infinity,
    gy0 = Infinity,
    gx1 = -Infinity,
    gy1 = -Infinity;
  for (const c of island.list) {
    gx0 = Math.min(gx0, c.x - 1);
    gy0 = Math.min(gy0, c.y - 1);
    gx1 = Math.max(gx1, c.x + 2);
    gy1 = Math.max(gy1, c.y + 2);
  }
  const GW = gx1 - gx0,
    land = new Uint8Array(GW * (gy1 - gy0)),
    blur = new Float32Array(GW * (gy1 - gy0)),
    gi = (x, y) => (x < gx0 || y < gy0 || x >= gx1 || y >= gy1 ? -1 : (y - gy0) * GW + x - gx0);
  for (const c of island.list) land[gi(c.x, c.y)] = 1;
  for (const c of island.list) {
    let v = 0;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) if (wet.has(c.x + i + ',' + (c.y + j))) v += KERNEL[(j + 1) * 3 + i + 1];
    blur[gi(c.x, c.y)] = v / 16; // past the shore is sky, not water: 0
  }
  // wetQ[i]: one of the four blur values the read at a point of cell i's quad weighs is not 0 (else the read is 0)
  const wetQ = new Uint8Array(blur.length);
  for (let i = 0; i + GW + 1 < blur.length; i++)
    wetQ[i] = blur[i] || blur[i + 1] || blur[i + GW] || blur[i + GW + 1] ? 1 : 0;
  const at = (x, y) => {
    for (let i = 0; i < falls.length; i++) {
      const f = falls[i];
      // (a flipped one's channel runs out over its +x side: GĐ5 Q16)
      if (
        f.f
          ? Math.abs(y - f.y - 0.5) <= 0.42 && x >= f.x + 0.3 && x <= f.x + 1.05
          : Math.abs(x - f.x - 0.5) <= 0.42 && y >= f.y + 0.3 && y <= f.y + 1.05
      )
        return 0.75;
    }
    const tx = Math.floor(x),
      ty = Math.floor(y);
    if (tx < gx0 || ty < gy0 || tx >= gx1 || ty >= gy1 || !land[(ty - gy0) * GW + tx - gx0]) return 0;
    // a land tile has the ring of sky round it inside the grid, so its four blur values are all on it
    const u = x - 0.5,
      v = y - 0.5,
      i = Math.floor(u),
      j = Math.floor(v),
      q = (j - gy0) * GW + i - gx0;
    if (!wetQ[q]) return 0;
    const a = u - i,
      b = v - j;
    return (blur[q] * (1 - a) + blur[q + 1] * a) * (1 - b) + (blur[q + GW] * (1 - a) + blur[q + GW + 1] * a) * b;
  };
  const out = { at, wet };
  fields.set(island, out);
  return out;
}

export const WATER = { shallow: '#62b8ea', mid: '#4aa3df', deep: '#3b8fcf', line: '#a9dcf7' },
  BANK = { wall: '#6a6474', foot: '#57516a' },
  COBBLE = ['#cfc9bd', '#bdb6aa', '#aaa397'],
  MORTAR = '#8a8478',
  COBBLE_SIDE = '#7e776c';
// The lake on the land canvas: every pixel of its box is looked at twice, at the lawn's level and at
// the water's (WATER_Z lower). Water where both are in; the far bank's wall where the lawn level is in and the water
// level is not; cobbles on the lawn at the edge, with their side showing on the near banks.
// Frozen (winter), the water is pale ice with cracks and drifts of snow on it (web/island-art-season.js). Each lake
// of the island's list on a layer of its own.
export function drawWater(pt, P, C, island, frame, frozen) {
  const lakes = IslandScenery.of(island).lakes;
  for (let i = 0; i < lakes.length; i++) lakeWater(pt, P, C, island, lakes[i], frame, frozen);
}
function lakeWater(pt, P, C, island, lake, frame, frozen) {
  const w = perFrame(waters, lake, frame, () => paintWater(P, island, lake));
  if (!frozen) return stamp(pt.ctx, w.L.paint(C), w.sx0, w.sy0);
  stamp(pt.ctx, w.L.paint(iceC(C)), w.sx0, w.sy0);
  if (!w.ice) {
    w.ice = paletteLayer(w.L.w, w.L.h);
    iceDetail(w.ice, w.kind, w.L.w, w.L.h, 3);
  }
  stamp(pt.ctx, w.ice.paint(C), w.sx0, w.sy0);
}
const waters = new WeakMap();
// A lake's pixels in palette keys, worked out once per lake and frame (only the light changes between bakes).
function paintWater(P, island, lake) {
  const [ox, oy] = IslandScenery.shiftOf(lake),
    { at } = lakeField(island),
    [OX, OY] = P(0, 0, 0),
    tiles = [...lake.cells].map(k => k.split(',').map(Number)),
    sx0 = Math.floor(OX + Math.min(...tiles.map(([x, y]) => x - y - 1)) * 16) - 2,
    sx1 = Math.ceil(OX + Math.max(...tiles.map(([x, y]) => x - y + 1)) * 16) + 2,
    sy0 = Math.floor(OY + Math.min(...tiles.map(([x, y]) => x + y)) * 8) - 4,
    sy1 = Math.ceil(OY + Math.max(...tiles.map(([x, y]) => x + y + 2)) * 8) + 6,
    W = sx1 - sx0,
    H = sy1 - sy0,
    L = paletteLayer(W, H),
    kind = new Uint8Array(W * H), // 0 nothing, 1 water, 2 bank wall, 3 cobble, 4 cobble side
    deep = new Float32Array(W * H),
    cell = new Int32Array(W * H);
  // each pixel's lawn tile at the lawn's level (x0, y0) and the water's (x1, y1), worked out inline (no pair per pixel)
  for (let y = 0; y < H; y++) {
    const b0 = (sy0 + y + 0.5 - OY + 0) / 8,
      b1 = (sy0 + y + 0.5 - OY + WATER_Z) / 8;
    for (let x = 0; x < W; x++) {
      const i = y * W + x,
        a = (sx0 + x + 0.5 - OX) / 16,
        x0 = (a + b0) / 2,
        y0 = (b0 - a) / 2,
        f0 = at(x0, y0),
        f1 = at((a + b1) / 2, (b1 - a) / 2);
      if (f0 >= WATER_T || (f1 >= WATER_T && !island.cells.has(Math.floor(x0) + ',' + Math.floor(y0)))) {
        kind[i] = f1 >= WATER_T ? 1 : 2;
        deep[i] = f1;
      } else if (f0 >= WATER_T - RIM_T) {
        kind[i] = 3;
        // (the cobbles laid where its shape tile would put them: a lake moved keeps them, spec §3.3)
        const r = Math.floor((y0 + oy) * 3);
        cell[i] = Math.floor((x0 + ox) * 3 + (r & 1) * 0.5) * 1009 + r;
      }
    }
  }
  // the cobbles' side: two pixels under a cobble on the lawn
  for (let y = H - 1; y > 0; y--)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (kind[i] === 0 && (kind[i - W] === 3 || (y > 1 && kind[i - W] === 4 && kind[i - 2 * W] === 3))) kind[i] = 4;
    }
  // each colour's key once (each colour here has one snow level), in the order the pixels first ask for them
  const ids = new Map(),
    rgb = (c, s) => {
      let k = ids.get(c);
      if (k === undefined) ids.set(c, (k = L.key(c, s)));
      return k;
    },
    idx = L.idx;
  let ya = H,
    yb = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x,
        k = kind[i];
      if (!k) continue;
      let c;
      if (k === 1) {
        const d = deep[i] + (bayer(x, y) - 0.5) * 0.08;
        c = d < WATER_T + 0.09 ? WATER.shallow : d < 0.82 ? WATER.mid : WATER.deep;
        if (y > 0 && kind[i - W] === 2) c = WATER.line;
        c = rgb(c, 0.6);
      } else if (k === 2) c = rgb(y + 1 < H && kind[i + W] === 1 ? BANK.foot : BANK.wall, 0.3);
      else if (k === 3) {
        const n = cell[i],
          edge = (x + 1 < W && kind[i + 1] === 3 && cell[i + 1] !== n) || (kind[i + W] === 3 && cell[i + W] !== n);
        c = rgb(edge ? MORTAR : COBBLE[Math.floor(hash(n, 7, 81) * 3)], 0.8);
        if (!edge && y > 0 && kind[i - W] === 3 && cell[i - W] !== n) c = rgb('#ddd8cd', 0.8);
      } else c = rgb(COBBLE_SIDE, 0.3);
      idx[i] = c; // the layer is W × H: every pixel is on it (L.set's own test)
      if (y < ya) ya = y;
      yb = y + 1;
    }
  if (yb > ya) L.mark(ya, yb);
  return { L, sx0, sy0, kind };
}

// On the water of each lake, back to front: the stepping stones out to its pavilion, then the lotus pads with their
// flowers (not on a frozen lake).
export function drawLakeDecor(pt, P, C, island, frozen) {
  const lakes = IslandScenery.of(island).lakes;
  for (let i = 0; i < lakes.length; i++) lakeDecor(pt, P, C, lakes[i], frozen);
}
// What it hashes, it hashes where its shape tile would put it (shift: a lake moved keeps its picture, spec §3.3).
function lakeDecor(pt, P, C, lake, frozen) {
  const pav = lake.pavilion,
    [ox, oy] = IslandScenery.shiftOf(lake),
    px = (ox - oy) * 16,
    py = (ox + oy) * 8;
  if (pav)
    for (const s of pav.path) {
      const hx = s.x + ox,
        hy = s.y + oy,
        [x, y] = P(s.x + 0.4 + 0.2 * hash(hx, hy, 82), s.y + 0.4 + 0.2 * hash(hx, hy, 83), WATER_Z),
        w = 5 + hash(hx, hy, 84) * 1.5;
      blob(pt, x, y + 1, [[0, 0, w, w * 0.5]], () => C('#7e776c', 0.3), C(OUTLINE));
      blob(pt, x, y - 1, [[0, 0, w, w * 0.5]], lit3(C('#dcd6ca', 0.85), C('#c4bdb0', 0.85), C('#aaa397', 0.6)));
    }
  for (const l of frozen ? NONE : lake.lotus) {
    const hx = l.x + ox,
      hy = l.y + oy,
      n = 2 + (hash(hx, hy, 85) > 0.5 ? 1 : 0),
      pads = [];
    for (let i = 0; i < n; i++) {
      const [x, y] = P(l.x + 0.2 + 0.6 * hash(hx, hy, 86 + i), l.y + 0.2 + 0.6 * hash(hx, hy, 90 + i), WATER_Z);
      pads.push([Math.round(x), Math.round(y), 3 + hash(hx + i, hy, 94) * 1.5]);
    }
    pads.sort((a, b) => a[1] - b[1]);
    for (const [x, y, r] of pads) {
      const notch = hash(x + px, y + py, 95) > 0.5 ? 1 : -1;
      blob(
        pt,
        x,
        y,
        [[0, 0, r, r * 0.5]],
        (u, v, i, j) =>
          i * notch >= 1 && Math.abs(j + 0.5) < i * notch * 0.3
            ? C('#2c6a2e')
            : lit3(C('#6cbf55'), C('#4a9a3e'), C('#357a32'))(u, v),
        C('#24402c'),
      );
    }
    if (l.flower) flower(pt, C, pads[0][0], pads[0][1] - 1, l.flower);
  }
}
// A lotus flower standing on its pad: pink or white petals round a yellow heart, ringed with the outline.
const FLOWER = ['..P..', '.PpP.', 'PpypP', '.ppp.'];
function flower(pt, C, x, y, kind) {
  const pal = {
      P: C(kind === 'pink' ? '#f8b8d4' : '#ffffff'),
      p: C(kind === 'pink' ? '#e2689a' : '#dde3ec'),
      y: C('#ffd34d'),
    },
    X = x - 2,
    Y = y - FLOWER.length,
    ctx = pt.ctx,
    on = (i, j) => j >= 0 && j < FLOWER.length && i >= 0 && i < 5 && FLOWER[j][i] !== '.';
  ctx.fillStyle = C(OUTLINE);
  for (let j = -1; j <= FLOWER.length; j++)
    for (let i = -1; i <= 5; i++)
      if (!on(i, j) && (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1))) ctx.fillRect(X + i, Y + j, 1, 1);
  FLOWER.forEach((r, j) => {
    for (let i = 0; i < 5; i++)
      if (pal[r[i]]) {
        ctx.fillStyle = pal[r[i]];
        ctx.fillRect(X + i, Y + j, 1, 1);
      }
  });
}

// The pavilion's sprite reach round the point under the middle of its hall, in px: [left, up, right, down].
export const PAVILION_EXT = [31, 59, 31, 8];
const WOOD = { top: '#b98149', left: '#8e5d33', right: '#6b4426', dark: '#4a2e1a' },
  PILLAR = { left: '#a39d92', right: '#78736b', ring: '#5f5a55' },
  HALL = { left: '#e2cfa3', right: '#b9a379', red: '#b2523c', redDark: '#8c3c2c', door: '#6e2b22', lattice: '#d9a441' },
  ROOF = { left: '#5d5a7d', right: '#45425f', top: '#6f6c92', course: '#4b486a', tip: '#8784aa', fascia: '#34314c' },
  GOLD = '#e8c35a';
// The one-pillar pavilion, painted on a pixel layer the size of its sprite and ringed with the outline, then stamped
// onto pt (its sprite's canvas). Heights (z) and half-widths (r, tiles) are PAVILION's. pav: { x, y } the middle of
// its hall (a pavilion of ISLAND.pavilions).
export function drawPavilion(pt, P, C, pav) {
  const cx = pav.x,
    cy = pav.y,
    [ax, ay] = P(cx, cy, 0),
    ox = Math.round(ax) - PAVILION_EXT[0],
    oy = Math.round(ay) - PAVILION_EXT[1],
    L = pixelLayer(PAVILION_EXT[0] + PAVILION_EXT[2], PAVILION_EXT[1] + PAVILION_EXT[3]),
    g = L.g,
    { z: Z, r: R } = PAVILION,
    Q = (x, y, z) => {
      const [sx, sy] = P(x, y, z);
      return [sx - ox, sy - oy];
    },
    // s: how much of the snow cover settles on this face (the roof's slopes; 0 elsewhere)
    poly = (pts, c, s = 0) =>
      fillPx(
        g,
        pts.map(v => Q(...v)),
        C(c, s),
      ),
    line = (a, b, c) => linePx(g, Q(...a), Q(...b), C(c));
  // the lit (y + 1) and shaded (x + 1) faces of a square r tiles either side of the middle, from z0 up to z1
  const faces = (r, z0, z1, left, right) => {
    poly(
      [
        [cx - r, cy + r, z0],
        [cx + r, cy + r, z0],
        [cx + r, cy + r, z1],
        [cx - r, cy + r, z1],
      ],
      left,
    );
    poly(
      [
        [cx + r, cy - r, z0],
        [cx + r, cy + r, z0],
        [cx + r, cy + r, z1],
        [cx + r, cy - r, z1],
      ],
      right,
    );
  };
  const square = (r, z, c, s = 0) =>
    poly(
      [
        [cx - r, cy - r, z],
        [cx + r, cy - r, z],
        [cx + r, cy + r, z],
        [cx - r, cy + r, z],
      ],
      c,
      s,
    );
  // a hipped roof of curved tiles: eaves r0 out at z0 up to a top r1 out at z1, a dark fascia under the eaves, two
  // courses of tiles across each face and the four corners turned up in little horns
  const roof = (r0, z0, r1, z1) => {
    const E = (sx, sy, z = z0) => [cx + sx * r0, cy + sy * r0, z],
      T = (sx, sy) => [cx + sx * r1, cy + sy * r1, z1];
    poly([E(-1, -1), E(1, -1), T(1, -1), T(-1, -1)], ROOF.top, 0.85);
    poly([E(-1, -1), E(-1, 1), T(-1, 1), T(-1, -1)], ROOF.top, 0.85);
    square(r1, z1, ROOF.top, 0.85);
    faces(r0, z0 - 1.5, z0, ROOF.fascia, ROOF.fascia);
    poly([E(-1, 1), E(1, 1), T(1, 1), T(-1, 1)], ROOF.left, 0.75);
    poly([E(1, -1), E(1, 1), T(1, 1), T(1, -1)], ROOF.right, 0.6);
    for (const t of [0.34, 0.67]) {
      const at = (sx, sy) => {
        const e = E(sx, sy),
          q = T(sx, sy);
        return [e[0] + (q[0] - e[0]) * t, e[1] + (q[1] - e[1]) * t, z0 + (z1 - z0) * t];
      };
      line(at(-1, 1), at(1, 1), ROOF.course);
      line(at(1, 1), at(1, -1), ROOF.course);
    }
    for (const [sx, sy] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ]) {
      const tip = [cx + sx * (r0 + 0.14), cy + sy * (r0 + 0.14), z0 + 4.5];
      poly([[cx + sx * (r0 - 0.2), cy + sy * r0, z0], E(sx, sy, z0 + 2), tip], ROOF.tip);
      poly([[cx + sx * r0, cy + sy * (r0 - 0.2), z0], E(sx, sy, z0 + 2), tip], ROOF.tip);
    }
  };
  // a low railing along the platform's edge from a to b: posts every quarter and a rail on top
  const rail = (a, b) => {
    for (let t = 0; t <= 1.001; t += 0.25) {
      const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      line([p[0], p[1], Z.deck], [p[0], p[1], Z.deck + 3], HALL.redDark);
    }
    line([a[0], a[1], Z.deck + 3], [b[0], b[1], Z.deck + 3], HALL.red);
  };
  const e = R.deck - 0.05;
  // a short wooden stair down from the platform's back edge to the stepping stones (they come in from -y)
  for (let s = 0; s < 3; s++) {
    const y0 = cy - R.deck - 0.13 * (s + 1),
      z = Z.deck - 4 * (s + 1);
    poly(
      [
        [cx - 0.14, y0, z + 2],
        [cx + 0.14, y0, z + 2],
        [cx + 0.14, y0 + 0.13, z + 2],
        [cx - 0.14, y0 + 0.13, z + 2],
      ],
      WOOD.top,
    );
    poly(
      [
        [cx + 0.14, y0, z],
        [cx + 0.14, y0 + 0.13, z],
        [cx + 0.14, y0 + 0.13, z + 2],
        [cx + 0.14, y0, z + 2],
      ],
      WOOD.right,
    );
  }
  // the stone pillar standing in the water, a darker ring where it meets it, and the brackets that spread from it to
  // the platform's corners and sides
  faces(R.pillar + 0.04, WATER_Z, WATER_Z + 2, PILLAR.ring, PILLAR.ring);
  faces(R.pillar, WATER_Z + 2, Z.floor, PILLAR.left, PILLAR.right);
  for (const [sx, sy] of [
    [-1, 1],
    [1, 1],
    [1, -1],
    [0, 1],
    [1, 0],
  ])
    line([cx + sx * R.pillar, cy + sy * R.pillar, Z.floor - 8], [cx + sx * e, cy + sy * e, Z.floor], WOOD.dark);
  // the platform, the railing behind the hall, the hall with its red posts and beam, a door and a lattice window,
  // then the railing in front
  faces(R.deck, Z.floor, Z.deck, WOOD.left, WOOD.right);
  square(R.deck, Z.deck, WOOD.top);
  rail([cx - e, cy - e], [cx + e, cy - e]);
  rail([cx - e, cy - e], [cx - e, cy + e]);
  const h = R.hall;
  faces(h, Z.deck, Z.eave, HALL.left, HALL.right);
  faces(h, Z.eave - 3, Z.eave, HALL.red, HALL.redDark);
  poly(
    [
      [cx - 0.15, cy + h, Z.deck],
      [cx + 0.15, cy + h, Z.deck],
      [cx + 0.15, cy + h, Z.deck + 9],
      [cx - 0.15, cy + h, Z.deck + 9],
    ],
    HALL.door,
  );
  line([cx, cy + h, Z.deck], [cx, cy + h, Z.deck + 9], HALL.red);
  poly(
    [
      [cx + h, cy - 0.18, Z.deck + 3],
      [cx + h, cy + 0.18, Z.deck + 3],
      [cx + h, cy + 0.18, Z.deck + 9],
      [cx + h, cy - 0.18, Z.deck + 9],
    ],
    HALL.door,
  );
  for (const t of [-0.06, 0.06]) line([cx + h, cy + t, Z.deck + 4], [cx + h, cy + t, Z.deck + 8], HALL.lattice);
  for (const [sx, sy] of [
    [-1, 1],
    [1, 1],
    [1, -1],
  ])
    line([cx + sx * h, cy + sy * h, Z.deck], [cx + sx * h, cy + sy * h, Z.eave], HALL.red);
  rail([cx - e, cy + e], [cx + e, cy + e]);
  rail([cx + e, cy - e], [cx + e, cy + e]);
  // two tiers of roof with the small upper hall between, a gold finial on top
  roof(R.eave, Z.eave, R.top, Z.roof);
  faces(R.upper, Z.roof, Z.eave2, HALL.red, HALL.redDark);
  roof(R.eave2, Z.eave2, R.top2, Z.roof2);
  line([cx, cy, Z.roof2], [cx, cy, Z.roof2 + 3], GOLD);
  const [fx, fy] = Q(cx, cy, Z.roof2 + 4);
  g.fillStyle = C(GOLD);
  g.fillRect(Math.round(fx) - 1, Math.round(fy) - 1, 2, 2);
  // the lantern under the front corner of the lower eaves: a red paper lantern on a string, unlit
  const l = lanternOf(pav),
    [lx, ly] = Q(l.x, l.y, l.z).map(Math.round);
  line([l.x, l.y, Z.eave - 1], [l.x, l.y, l.z + 3], WOOD.dark);
  g.fillStyle = C('#5a2a22');
  g.fillRect(lx - 1, ly - 3, 3, 1);
  g.fillRect(lx - 1, ly + 3, 3, 1);
  g.fillStyle = C('#c8402e');
  g.fillRect(lx - 2, ly - 2, 5, 5);
  g.fillStyle = C('#f0b070');
  g.fillRect(lx, ly - 2, 1, 5);
  outlinePx(L.cv, C(OUTLINE));
  stamp(pt.ctx, L.cv, ox, oy);
}

// The catalogue's painter (web/item-paint.js): the pavilion on the pillar's tile moved to the origin, its hall over
// the pillar as on today's island. Its lantern's glow is island-life.js's.
const PAVILIONS = new Map(); // 'x,y' -> the pavilion drawPavilion reads
ItemPaint.register('pavilion', (K, inst) => {
  const { d, P } = ItemPaint.onTile(K, inst),
    at = d.x + ',' + d.y;
  if (!PAVILIONS.has(at)) PAVILIONS.set(at, { x: d.x + 0.5, y: d.y + 0.5, pillar: { x: d.x, y: d.y } });
  drawPavilion(painter(K.ctx, P), P, K.C, PAVILIONS.get(at));
});
