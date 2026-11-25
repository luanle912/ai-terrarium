// The seasons' still pieces of the office island, baked with the rest of it by web/sky-island.js: the island trees in
// spring (fresh green with pale blossom clusters), summer (deep green), autumn (gold and orange, a few leaves already
// on the lawn) and winter (bare branches with snow on them), the snowmen of winter, the extra flowers of spring and the
// grass tint of a season. The trees keep one round-canopy shape and size all year; only their colours change.
// Everything draws in the scene's logical px through P and takes its colours through C(colour, snowAmount), like
// web/island-art.js, so the island's light and snow reach it too.
import { hash, key } from './island-land.js';
import { blob, linePx, lit3, mix, OUTLINE, painter } from './island-art.js';
import { Labels } from './labels.js';
import { Paint } from './paint.js';
import { ItemPaint } from './item-paint.js';
import { IslandScenery } from './island-scenery.js';

// ---- the grass of a season ----
// Every grass colour of the island (the lawn's checker, the lip over the shore, the mountain's skirt) leans toward the
// season's tint by look.grass.mix; a season without a tint keeps C itself.
const GRASS = new Set([
  '#5eae4a',
  '#5aa847',
  '#4f9c40',
  '#3f8535',
  '#356f2d',
  '#62b24e',
  '#55a344',
  '#47903b',
  '#3c7d33',
]);
export function seasonC(C, look) {
  const g = look && look.grass;
  if (!g || !g.color || !g.mix) return C;
  const memo = new Map();
  return (c, s = 0) => {
    if (!GRASS.has(c)) return C(c, s);
    if (!memo.has(c)) memo.set(c, mix(c, g.color, g.mix));
    return C(memo.get(c), s);
  };
}

// ---- the island trees of the four seasons ----
// [left, up, right, down] px round the tree's foot that its sprite needs (web/sky-island.js renderProps).
export const TREE_EXT = [12, 32, 12, 4];
const CANOPY = [
  [-4.5, 1, 5.5, 4.5],
  [4.5, 1.5, 5.5, 4.5],
  [0, -3.5, 6.2, 5.2],
];
const TONES = {
  green: ['#5fb552', '#3e9a45', '#2b7036'],
  fresh: ['#a8e27c', '#7cc95a', '#55a544'],
  gold: ['#f2b134', '#e0703a', '#c0392b'],
};
const BLOSSOM = ['#fde6ef', '#f7c3d8'],
  FALLEN = ['#e0703a', '#f2b134', '#c0392b'];
// The trunk: three px wide from the lawn up `h` px, lit on the left, with the outline either side.
function trunk(pt, C, x, y, h) {
  const ctx = pt.ctx;
  ctx.fillStyle = C(OUTLINE);
  ctx.fillRect(x - 2, y - h, 1, h);
  ctx.fillRect(x + 2, y - h, 1, h);
  ctx.fillStyle = C('#7a5232');
  ctx.fillRect(x - 1, y - h, 1, h);
  ctx.fillStyle = C('#6b4a2a');
  ctx.fillRect(x, y - h, 1, h);
  ctx.fillStyle = C('#4e3420');
  ctx.fillRect(x + 1, y - h, 1, h);
}
// One island tree at its tile d: kind 'fresh' (spring), 'green' (summer), 'gold' (autumn), 'bare' (winter) or 'fir'
// (the Christmas event's look).
export function drawSeasonTree(pt, P, C, d, kind) {
  const [px, py] = P(d.x + 0.5, d.y + 0.5, 0),
    x = Math.round(px),
    y = Math.round(py),
    ctx = pt.ctx;
  pt.rows(
    x - 6,
    y - 1,
    [
      [1, 11],
      [0, 13],
      [1, 11],
    ],
    'rgba(0,0,0,0.18)',
  );
  if (kind === 'bare') return bareTree(pt, C, d, x, y);
  if (kind === 'fir') return firTree(pt, C, d, x, y);
  // a few leaves already down on the lawn round an autumn tree
  if (kind === 'gold')
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = C(FALLEN[i % 3]);
      ctx.fillRect(
        x - 8 + Math.floor(hash(d.x, d.y, 140 + i) * 17),
        y - 2 + Math.floor(hash(d.x, d.y, 150 + i) * 5),
        2,
        1,
      );
    }
  trunk(pt, C, x, y, 11);
  const [l, m, k] = TONES[kind] || TONES.fresh,
    tones = lit3(C(l, 0.25), C(m, 0.15), C(k, 0.1)),
    // snow settles as a cap on the canopy's top, so a snowy tree keeps its own colour underneath
    cap = C(l, 0.95);
  // spring: three or four pale blossom clusters on the canopy; autumn: light flecks where the sun catches it
  const flowers = [];
  if (kind === 'fresh')
    for (let i = 0, n = 3 + (hash(d.x, d.y, 160) > 0.5 ? 1 : 0); i < n; i++)
      flowers.push([Math.round((hash(d.x, d.y, 161 + i) - 0.5) * 12), Math.round(-6 + hash(d.x, d.y, 171 + i) * 7)]);
  blob(
    pt,
    x,
    y - 17,
    CANOPY,
    (u, v, i, j) => {
      for (const [fx, fy] of flowers) {
        const r = Math.abs(i - fx) + Math.abs(j - fy);
        if (r <= 1 || (r === 2 && hash(i, j, 162) > 0.5)) return C(BLOSSOM[(i + j) & 1]);
      }
      if (kind === 'gold' && u + v < 0 && hash(i, j, d.x * 13 + d.y) > 0.9) return C('#ffd98a');
      return v < -0.5 || u + v < -0.85 ? cap : tones(u, v);
    },
    C(OUTLINE),
  );
}
// The island trees are the tree.island label's variants: the look picks which one every tree is (web/sky-island.js).
for (const v of Labels.byId('tree.island').variants)
  Paint.variant('tree.island', v, (pt, P, C, d) => drawSeasonTree(pt, P, C, d, v));
// The catalogue's painter (web/item-paint.js): the island tree in the look's variant (tree.island), on its shape tile
// moved to the origin. Not the look's holiday tree, which the office puts on the tiles by it (office-draw.js).
ItemPaint.register('tree', (K, inst, t, st) => {
  const { d, P } = ItemPaint.onTile(K, inst);
  Paint.painter('tree.island', st.look.of('tree.island'))(painter(K.ctx, P), P, K.C, d);
});
// Winter: a bare trunk forking into a crown of twigs, each branch topped with a line of snow.
const BRANCHES = [
  [0, -12, -5, -19],
  [0, -13, 5, -21],
  [0, -14, 0, -24],
  [-5, -19, -8, -22],
  [-5, -19, -4, -25],
  [5, -21, 8, -24],
  [5, -21, 3, -27],
  [0, -24, -2, -28],
  [0, -24, 2, -29],
  [-3, -16, -7, -16],
];
// The snow on the twigs is speckled by hash of each pixel where the tree's shape cell would put it (d.moved: the px a
// moved tree is drawn off its shape cell, ItemPaint.shape), so a moved tree keeps its speckle.
const STILL = [0, 0];
function bareTree(pt, C, d, x, y) {
  const [mx, my] = d.moved || STILL,
    ctx = pt.ctx,
    flip = hash(d.x, d.y, 180) > 0.5 ? -1 : 1,
    on = new Set(),
    rec = { fillStyle: '', fillRect: (a, b) => on.add(a + ',' + b) };
  for (const [ax, ay, bx, by] of BRANCHES) linePx(rec, [x + ax * flip, y + ay], [x + bx * flip, y + by], '');
  // the outline round the branches first, then the wood, then snow on whatever has open air above it
  ctx.fillStyle = C(OUTLINE);
  for (const p of on) {
    const [a, b] = p.split(',').map(Number);
    for (const [i, j] of [
      [1, 0],
      [-1, 0],
      [0, 1],
    ])
      if (!on.has(a + i + ',' + (b + j))) ctx.fillRect(a + i, b + j, 1, 1);
  }
  trunk(pt, C, x, y, 13);
  ctx.fillStyle = C('#5e4029');
  for (const p of on) {
    const [a, b] = p.split(',').map(Number);
    ctx.fillRect(a, b, 1, 1);
  }
  ctx.fillStyle = C('#f4f8fc');
  for (const p of on) {
    const [a, b] = p.split(',').map(Number);
    if (!on.has(a + ',' + (b - 1)) && hash(a - mx, b - my, 181) < 0.8) ctx.fillRect(a, b - 1, 1, 1);
  }
  // a little drift of snow against the trunk's foot
  pt.rows(
    x - 3,
    y - 1,
    [
      [1, 5],
      [0, 7],
    ],
    C('#f4f8fc'),
  );
}

// The Christmas event: a plain fir in three tiers, lit from the left, with a little snow on the tip of each tier
// and along its upper edge. Each tree is a touch taller or shorter than its neighbour.
const FIR = [
  [10, 4, 10],
  [8, 11, 9],
  [5, 18, 9],
];
function firTree(pt, C, d, x, y) {
  const ctx = pt.ctx,
    tall = Math.floor(hash(d.x, d.y, 190) * 3),
    snow = C('#f4f8fc'),
    R = (a, b, w, h, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(x + a, y - b - h, w, h);
    };
  trunk(pt, C, x, y, 6);
  FIR.forEach(([hw, z0, h0], ti) => {
    const h = h0 + (ti === 2 ? tall : 0),
      lit = C(ti === 1 ? '#34965a' : '#3aa05a', 0.1),
      dark = C('#236f42', 0.05),
      under = C('#185030');
    for (let r = 0; r < h; r++) {
      const w = Math.max(1, Math.round((hw * (h - r)) / h)),
        z = z0 + r + (ti ? Math.min(tall, ti) : 0);
      R(-w - 1, z, 2 * w + 2, 1, C(OUTLINE));
      R(-w, z, w, 1, r < 2 ? under : lit);
      R(0, z, w, 1, r < 2 ? under : dark);
      // snow: the tier's tip, and here and there along the edge the light falls on
      if (r >= h - 2) R(-w, z, 2 * w - (r === h - 1 ? 0 : 1), 1, snow);
      else if (r > 1 && hash(d.x * 7 + r, d.y * 5 + ti, 191) < 0.45) R(-w, z, 2, 1, snow);
    }
  });
  pt.rows(
    x - 3,
    y - 1,
    [
      [1, 5],
      [0, 7],
    ],
    snow,
  );
}

// ---- snowmen ----
export const SNOWMAN_EXT = [15, 35, 15, 5];
// A snowman at its tile m ({x, y, look}): three balls of snow lit from the upper left with the outline, coal eyes and
// buttons, a carrot nose, twig arms and a blue shadow on the snow. Three of them by look: (0) tall, in a top hat and a
// red scarf; (1) stout, a bucket on its head and a broom in its arm, in a blue scarf; (2) small, its head to one side,
// in a green scarf, one arm up.
const SNOWMEN = [
  { r: [7, 5.2, 4], scarf: ['#d94a5a', '#a83444'], tilt: 0 },
  { r: [7.6, 5.6, 4.2], scarf: ['#3e8ed0', '#2c6aa0'], tilt: 0 },
  { r: [5.4, 4.1, 3.4], scarf: ['#46a758', '#2f7d42'], tilt: 2 },
];
export function drawSnowman(pt, P, C, m) {
  const [px, py] = P(m.x + 0.5, m.y + 0.5, 0),
    x = Math.round(px),
    y = Math.round(py),
    ctx = pt.ctx,
    look = m.look % 3,
    { r, scarf, tilt } = SNOWMEN[look],
    snow = lit3(C('#ffffff'), C('#e6eef7'), C('#c4d3e6')),
    twig = C('#5e4029'),
    dot = (a, b, c, w = 1, h = 1) => {
      ctx.fillStyle = C(c);
      ctx.fillRect(x + a, y + b, w, h);
    },
    // the middles of the three balls, each sitting a little into the one below
    y0 = -Math.round(r[0] * 0.85),
    y1 = y0 - Math.round(r[0] * 0.75 + r[1] * 0.8),
    y2 = y1 - Math.round(r[1] * 0.7 + r[2] * 0.85),
    hx = tilt,
    w0 = Math.round(r[0]);
  pt.rows(
    x - w0 - 1,
    y - 1,
    [
      [2, 2 * w0 + 4],
      [0, 2 * w0 + 9],
      [3, 2 * w0 + 4],
    ],
    'rgba(60,90,150,0.24)',
  );
  // twig arms behind the middle ball: out and up, the small one waves, the stout one holds a broom
  const ar = Math.round(r[1]);
  linePx(ctx, [x - ar, y + y1], [x - ar - 5, y + y1 - (look === 2 ? 6 : 3)], twig);
  linePx(ctx, [x + ar, y + y1], [x + ar + 5, y + y1 - 4], twig);
  dot(-ar - 6, y1 - (look === 2 ? 8 : 4), '#5e4029', 1, 2);
  dot(ar + 5, y1 - 6, '#5e4029', 1, 2);
  if (look === 1) {
    linePx(ctx, [x + ar + 6, y - 1], [x + ar + 6, y + y2 - 4], C('#8a5a3a'));
    dot(ar + 4, y2 - 9, '#d8b25a', 5, 5);
    dot(ar + 4, y2 - 5, '#b08a3a', 5, 1);
  }
  blob(pt, x, y + y0, [[0, 0, r[0], r[0] * 0.84]], snow, C(OUTLINE));
  blob(pt, x, y + y1, [[0, 0, r[1], r[1] * 0.86]], snow, C(OUTLINE));
  blob(pt, x + hx, y + y2, [[0, 0, r[2], r[2] * 0.92]], snow, C(OUTLINE));
  // face, buttons, scarf
  dot(hx - 2, y2 - 1, '#2b2838');
  dot(hx + 1, y2 - 1, '#2b2838');
  dot(hx, y2, '#f08a24', 3);
  dot(hx + 3, y2 + 1, '#c96a1a');
  dot(hx - 1, y2 + 2, '#2b2838', 3);
  dot(0, y1 - 1, '#2b2838');
  dot(0, y1 + 2, '#2b2838');
  dot(0, y0 - 1, '#2b2838');
  const sy = y2 + Math.round(r[2] * 0.8),
    sw = Math.round(r[2]) + 1;
  dot(hx - sw, sy, scarf[0], 2 * sw + 1);
  dot(hx - sw + 1, sy + 1, scarf[1], 2 * sw - 1);
  dot(hx + sw - 2, sy + 1, scarf[0], 2, 4);
  dot(hx + sw - 2, sy + 4, scarf[1], 2);
  // on its head: a top hat, a bucket, or nothing but a tuft of twigs
  const ty = y2 - Math.round(r[2] * 0.92);
  if (look === 0) {
    dot(-5, ty, OUTLINE, 11);
    dot(-4, ty - 7, OUTLINE, 9, 7);
    dot(-3, ty - 6, '#3a3550', 7, 5);
    dot(-3, ty - 2, '#d94a5a', 7, 2);
    dot(-4, ty, '#3a3550', 9);
  } else if (look === 1) {
    dot(-4, ty - 5, OUTLINE, 9, 6);
    dot(-3, ty - 4, '#9aa3b5', 7, 4);
    dot(-3, ty - 4, '#c3cad8', 2, 4);
    dot(-4, ty, '#6f7889', 9);
    dot(3, ty - 6, '#6f7889', 1, 2);
  } else {
    dot(hx - 1, ty - 2, '#5e4029', 1, 3);
    dot(hx + 1, ty - 3, '#5e4029', 1, 3);
    dot(hx, ty - 1, '#5e4029', 2);
  }
}
// The catalogue's painter (web/item-paint.js): the snowman item (event.snowman, R6) on its cell moved to the origin,
// in the look its colour picks (inst.c[0]: 0 tall, 1 stout, 2 small). Drawn live, as the item stands, never baked.
ItemPaint.register('event.snowman', (K, inst) => {
  const { d, P } = ItemPaint.onTile(K, inst);
  drawSnowman(painter(K.ctx, P), P, K.C, { x: d.x, y: d.y, look: (inst.c && inst.c[0]) || 0 });
});

// ---- spring flowers ----
const PETALS = ['#ff9ec4', '#ffffff', '#c9a7f0', '#ffd166'];
// The tiles drawSeasonFlowers puts a flower on ([[x, y]...]), none outside spring.
const N9 = [-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => [a, b]));
export function seasonFlowerCells(island, W, H, look, floor = null) {
  const extra = look.flowers - 1,
    out = [];
  if (!(extra > 0)) return out;
  const busy = new Set();
  for (const l of IslandScenery.of(island).lakes) for (const k of l.cells) busy.add(k);
  for (const m of IslandScenery.of(island).mountains) for (const k of m.cells) busy.add(k);
  for (const m of IslandScenery.of(island).mountains) for (const k of m.pool.cells) busy.add(k);
  for (const k of island.paths.cells) busy.add(k);
  for (const d of island.decor) busy.add(key(d.x, d.y));
  for (const l of island.lamps) busy.add(key(l.x, l.y));
  const near = (x, y) => busy.has(key(x, y)) || busy.has(key(x + 1, y)) || busy.has(key(x, y + 1)),
    office = floor
      ? (x, y) => N9.some(([a, b]) => floor.has(key(x + a, y + b)))
      : (x, y) => x >= -1 && x <= W + 10 && y >= -1 && y <= H;
  for (const c of island.list) {
    const { x, y } = c;
    if (c.shore < 1 || office(x, y) || near(x, y)) continue;
    if (hash(x, y, 130) >= 0.07 * extra) continue;
    out.push([x, y]);
  }
  return out;
}
// Extra small flowers over open lawn in spring (look.flowers above 1): a yellow heart with four petals, now and then a
// bud beside it, on tiles away from the water, the mountain, the paths, the decor and the office. `floor` (the user's
// own island: the scene's floor cells, web/office-draw.js blockOf): the office is its floors wherever they stand, not
// the block W x H from the origin; no flower on a floor cell or a cell beside one (the bake lays them over the floors:
// GĐ5 FW1 M1).
export function drawSeasonFlowers(ctx, P, C, island, W, H, look, floor = null) {
  for (const [x, y] of seasonFlowerCells(island, W, H, look, floor)) {
    const [px, py] = P(x + 0.3 + hash(x, y, 131) * 0.4, y + 0.3 + hash(x, y, 132) * 0.4, 0),
      X = Math.round(px),
      Y = Math.round(py),
      petal = C(PETALS[Math.floor(hash(x, y, 133) * PETALS.length)]);
    ctx.fillStyle = petal;
    ctx.fillRect(X - 1, Y - 1, 3, 1);
    ctx.fillRect(X, Y - 2, 1, 3);
    ctx.fillStyle = C('#ffcf4a');
    ctx.fillRect(X, Y - 1, 1, 1);
    if (hash(x, y, 134) > 0.5) {
      ctx.fillStyle = petal;
      ctx.fillRect(X + 4, Y + 1, 1, 1);
    }
  }
}

// ---- the lawn's flowers (cover) ----
// One flower of the lawn's low decor (web/sky-island.js renderIsland): a dot of its colour. A season with fewer flowers
// (look.flowers below 1) keeps that share of them. On the user's own island (own) a flower the season hides is still
// there, as a bud: a green dot, under a cap of snow while snow lies (depth, SnowLogic.depth; S its colours), so a
// flower bed placed in winter shows (GĐ5 FW1 B8, spec §7.4 "placeable must be visible"). Returns what it drew:
// 'flower', 'bud' or null.
const BUD = '#4f8a3c',
  BUD_SNOW = '#eef3f7';
export function drawLawnFlower(ctx, P, C, d, look, own = false, depth = 0, S = null) {
  const hidden = look.flowers < 1 && hash(d.x, d.y, 135) >= look.flowers;
  if (hidden && !own) return null;
  const [px, py] = P(d.x + 0.5, d.y + 0.5, 0),
    X = Math.round(px),
    Y = Math.round(py);
  if (!hidden) {
    ctx.fillStyle = C(d.colour || ['#ffd166', '#ff8fab', '#ffffff'][(d.x + d.y + 99) % 3]);
    ctx.fillRect(X, Y - 1, 1, 1);
    return 'flower';
  }
  ctx.fillStyle = C(BUD);
  ctx.fillRect(X, Y - 1, 1, 1);
  if (depth > 0 && S) {
    ctx.fillStyle = S(BUD_SNOW);
    ctx.fillRect(X - 1, Y - 2, 3, 1);
  }
  return 'bud';
}

// ---- ice ----
// The lake's and the pool's water colours frozen over: pale ice, lighter in the shallows.
export const ICE = {
  '#62b8ea': '#d6ecf8',
  '#4aa3df': '#bfe0f3',
  '#3b8fcf': '#a6cfe9',
  '#a9dcf7': '#eef8ff',
  '#5FB8F0': '#cfe8f6',
};
export const iceC =
  C =>
  (c, s = 0) =>
    C(ICE[c] || c, s);
// Cracks and drifts of snow on the ice, worked out once per lake (kind: 1 where the layer is open ice) into a palette
// layer's keys: a few cracks wandering across it with a light edge under each, and soft patches of snow.
export function iceDetail(L, kind, W, H, seed) {
  const ice = (x, y) => x >= 0 && y >= 0 && x < W && y < H && kind[y * W + x] === 1,
    spots = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ice(x, y)) spots.push([x, y]);
  if (!spots.length) return;
  const pick = (i, s) => spots[Math.floor(hash(i, seed, s) * spots.length)];
  // snow patches: flat ellipses with a dithered rim
  const nSnow = Math.max(2, Math.round(spots.length / 1500));
  for (let i = 0; i < nSnow; i++) {
    const [cx, cy] = pick(i, 190),
      rx = 5 + hash(i, seed, 191) * 9,
      ry = rx * 0.45;
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const r = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (!ice(x, y) || r > 1) continue;
        L.set(x, y, L.key(r > 0.6 ? '#e3edf6' : '#f6f9fc'));
      }
  }
  // cracks: short walks across the ice, mostly sideways, each pixel with a lighter one under it
  const nCrack = Math.max(2, Math.round(spots.length / 2500));
  for (let i = 0; i < nCrack; i++) {
    let [x, y] = pick(i, 192);
    const dir = hash(i, seed, 193) > 0.5 ? 1 : -1,
      len = 14 + Math.floor(hash(i, seed, 194) * 16);
    for (let j = 0; j < len && ice(x, y); j++) {
      L.set(x, y, L.key('#86b4d0'));
      if (ice(x, y + 1)) L.set(x, y + 1, L.key('#f2f9ff'));
      x += dir;
      const h = hash(i * 31 + j, seed, 195);
      if (h < 0.18) y -= 1;
      else if (h > 0.82) y += 1;
      // now and then a short branch off it
      if (h > 0.93 && ice(x, y - 1)) L.set(x, y - 1, L.key('#86b4d0'));
    }
  }
}
