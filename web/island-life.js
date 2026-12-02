// What moves or glows on the island, drawn every frame over the baked island image (web/sky-island.js renderIsland):
// glints and slow rings on the lake and the pool, the mountain fall into the pool and the main waterfall with foam,
// mist round the cone tip and where the main fall drops, lamp light after dark, a flock of birds now and then by day,
// fireflies round the lotus at night, vines and roots swaying under the rim, and a rainbow over the main fall for a
// while after rain. The lake's ducks, fish shadows, duckweed and the pavilion's lantern are in web/island-lake-life.js.
// Everything is slow and soft on purpose: the office stays the centre of attention. The per-frame path allocates
// nothing: positions are worked out once per island, colours once per light step, sprites once.
// lampGlow, fallFlow, rainbowLevel and creatures are pure (tests/island-life.test.mjs); drawLife needs a canvas.
import { hash, night } from './sky-island.js';
import { LAMP_Z, pavilionLantern } from './island-art.js';
import {
  drawMainFall,
  drawMist,
  drawMountainFall,
  drawRainbow,
  drawWater,
  mistSprites,
  sprite,
  sx,
  sy,
  waterGeometry,
} from './island-life-water.js';
import { IslandLakeLife } from './island-lake-life.js';
import { IslandSeasonLife } from './island-season-life.js';
import { SeasonIsland } from './season-island.js';
import { SeasonLogic } from './season-logic.js';
import { Light } from './light.js';
import { SceneHooks } from './scene-hooks.js';
import { IslandScenery } from './island-scenery.js';

const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const TW = 16,
  TH = 8;

// ---- pure logic ----
// Lamps light up as the day fades: off at df >= 0.8, full at df <= 0.2 (Light.lamp).
const lampGlow = Light.lamp;
// Wind for the vines: a breeze, more in rain, most in a storm.
const windOf = fx => Math.min(1.4, 0.15 + 0.6 * fx.rain + 0.8 * fx.storm);
// The falls run up to twice as hard in the rain.
const fallFlow = fx => Math.min(2, 1 + fx.rain);
// A rainbow by day once the rain has stopped (lastRainAt: the last time fx.rain was above 0.3), fading out linearly
// over three minutes. It eases in as the rain thins below 0.1 and as the day brightens past 0.6, so it never pops.
const RAINBOW_MS = 180000;
// Only in the sun after the rain: not while it rains, snows, storms or is foggy.
function rainbowLevel({ fx, df, lastRainAt, now }) {
  const wet = Math.max(fx.rain, fx.snow || 0, fx.storm || 0, fx.fog || 0);
  if (!(df > 0.6) || !(wet < 0.1)) return 0;
  const left = 1 - (now - lastRainAt) / RAINBOW_MS;
  if (!(left > 0)) return 0;
  return Math.min(1, left) * clamp01((df - 0.6) / 0.15) * clamp01((0.1 - wet) / 0.05);
}
// Flocks: start i is due at i * FLOCK_EVERY seconds, give or take FLOCK_JITTER / 2, so two flocks are 40-90 s apart;
// each takes FLOCK_FOR seconds to cross the scene.
const FLOCK_EVERY = 65,
  FLOCK_JITTER = 25,
  FLOCK_FOR = 26,
  FLIES = 8;
const LIFE = { birds: [], flies: [] },
  BIRD_POOL = [0, 1, 2, 3, 4].map(() => ({ x: 0, y: 0, lane: 0, dir: 1, wing: 0 })),
  FLY_POOL = Array.from({ length: FLIES }, () => ({ dx: 0, dy: 0, dz: 0, a: 0 }));
const flockStart = (i, seed) => i * FLOCK_EVERY + (hash(i, seed, 21) - 0.5) * FLOCK_JITTER;
// Grows or shrinks a reused array to n items from its pool; only allocates (rarely) when the count changes.
function fill(arr, pool, n) {
  if (arr.length !== n) {
    arr.length = n;
    for (let i = 0; i < n; i++) arr[i] = pool[i];
  }
}
// Bird j of a flock's V: its rank behind the leader, its px off the flight line (alternate sides, 5 px per rank), and
// its wing at time t while flapping (0 up, 1 spread).
// The V of a flock: how far each rank trails the one before it, as a share of the crossing's width.
const V_GAP = 0.014;
const vRank = j => (j + 1) >> 1,
  vSide = j => (j % 2 ? -1 : 1) * vRank(j) * 5,
  wingAt = (t, j) => Math.floor(t * 4 + j * 0.6) & 1;
// Birds by day (df > 0.6) and fireflies at night (df < 0.3), as offsets the drawing places on the island.
// birds: x 0..1 along the crossing, y px off the flight line, lane 0..1 (how high the line runs), dir +1 / -1, wing
// 0 (up) / 1 (spread). flies: dx, dy in tiles off their anchor, dz px above the ground, a brightness 0..1.
// Always returns the same object and arrays.
function creatures(t, df, seed) {
  let n = 0,
    s = 0,
    fi = 0;
  if (df > 0.6) {
    const i0 = Math.floor(t / FLOCK_EVERY);
    for (let i = i0 - 1; i <= i0 + 1 && !n; i++) {
      s = flockStart(i, seed);
      if (t >= s && t < s + FLOCK_FOR) {
        n = 3 + Math.floor(hash(i, seed, 22) * 3);
        fi = i;
      }
    }
  }
  fill(LIFE.birds, BIRD_POOL, n);
  if (n) {
    const u = (t - s) / FLOCK_FOR,
      dir = hash(fi, seed, 23) < 0.5 ? 1 : -1,
      lane = hash(fi, seed, 24);
    for (let j = 0; j < n; j++) {
      // a loose V: the leader in front, the others trailing on alternate sides
      const b = LIFE.birds[j],
        rank = vRank(j),
        p = u - rank * V_GAP - hash(fi, j, 25) * 0.006;
      b.x = dir > 0 ? p : 1 - p;
      b.y = vSide(j) + Math.sin(t * 1.1 + j * 1.7) * 1.5;
      b.lane = lane;
      b.dir = dir;
      // flap in short bursts, glide in between
      const flapping = Math.sin(t * 0.45 + j * 1.3) > -0.3;
      b.wing = flapping ? wingAt(t, j) : 1;
    }
  }
  fill(LIFE.flies, FLY_POOL, df < 0.3 ? FLIES : 0);
  for (let j = 0; j < LIFE.flies.length; j++) {
    const f = LIFE.flies[j],
      h1 = hash(j, seed, 31),
      h2 = hash(j, seed, 32),
      h3 = hash(j, seed, 33);
    f.dx = 0.75 * Math.sin(t * (0.16 + 0.08 * h1) + h2 * 6.28);
    f.dy = 0.75 * Math.cos(t * (0.13 + 0.07 * h2) + h3 * 6.28);
    f.dz = 4 + 5 * (0.5 + 0.5 * Math.sin(t * 0.27 + h1 * 6.28));
    // a slow glow, mostly dim with a soft peak every 6-9 s
    const pulse = 0.5 + 0.5 * Math.sin(t * (0.7 + 0.35 * h3) + h1 * 6.28);
    f.a = pulse * pulse * pulse;
  }
  return LIFE;
}

// ---- drawing state ----
// lastRainAt is shared by every island on the page: they all see the same weather.
// Running phases of the moving water and the vines: each advances by elapsed time × its current speed, so a speed that
// changes during a weather blend changes how fast things move, never where they are (t × speed would jump).
const PHASES = { flow: 0, wind: 0, t: null };
const motionPhases = {
  reset() {
    PHASES.flow = 0;
    PHASES.wind = 0;
    PHASES.t = null;
  },
  step(t, fx) {
    if (t !== PHASES.t) {
      const dt = PHASES.t == null ? 0 : Math.max(0, Math.min(0.25, t - PHASES.t));
      PHASES.flow += dt * fallFlow(fx);
      PHASES.wind += dt * (0.5 + 0.7 * windOf(fx));
      PHASES.t = t;
    }
    return PHASES;
  },
};
const state = { lastRainAt: -Infinity },
  RAINBOW_ARGS = { fx: null, df: 1, lastRainAt: -Infinity, now: 0 };
// Where things are, in scene px, worked out once per island and scene (PG is the island projection: one function that
// reads the scene's OX, OY, which a new scene may move, so the scene adopt() last took is part of the key). Kept by
// island, then by scene (both WeakMaps): the hub's islands, drawn each with its own Built (SceneLayout.withBuilt) in
// turn, find theirs again, and a Built no longer referenced takes its own with it.
const GEO = new WeakMap();
const VINES = 18;
// (the scene before the first adopt: a key of its own)
const NO_SCENE = {};
// (the check alone in its own function: the layout's closures would otherwise make a context on every call)
function geometry(island, PG) {
  const by = GEO.get(island),
    hit = by && by.get(SceneHooks.scene() || NO_SCENE);
  if (hit && hit.PG === PG) return hit;
  return layOut(island, PG);
}
function layOut(island, PG) {
  const of = SceneHooks.scene(),
    o = PG(0, 0, 0),
    has = (x, y) => island.cells.has(x + ',' + y),
    g = { PG, of, ox: o[0], oy: o[1] };
  // the water: glints, rings, the falls and the mountains' falls (web/island-life-water.js)
  const tiles = waterGeometry(island, g),
    lakes = IslandScenery.of(island).lakes,
    falls = IslandScenery.of(island).falls,
    // (by a fall over its y edge; a flipped one's over its x edge, side 1: GĐ5 Q16)
    byFall = (c, side) =>
      falls.some(f =>
        side ? !!f.f && c.x === f.x && Math.abs(c.y - f.y) <= 1 : !f.f && c.y === f.y && Math.abs(c.x - f.x) <= 1,
      );
  // cone tip: the deepest column
  const tip = island.list.reduce((a, c) => (c.d > a.d ? c : a));
  g.tip = { x: o[0] + (tip.x - tip.y) * TW, y: o[1] + (tip.x + tip.y + 1) * TH + tip.d };
  // vines and roots under the rim: front-facing shore edges, spread out, none behind the main fall
  const edges = [];
  for (const c of island.list) {
    if (!has(c.x, c.y + 1) && !byFall(c, 0)) edges.push([c.x, c.y, 0]);
    if (!has(c.x + 1, c.y) && !byFall(c, 1)) edges.push([c.x, c.y, 1]);
  }
  edges.sort((a, b) => hash(a[0], a[1], 46 + a[2]) - hash(b[0], b[1], 46 + b[2]));
  g.vines = edges.slice(0, VINES).map(([x, y, side]) => {
    const u = 0.2 + 0.6 * hash(x, y, 47),
      ex = side ? x + 1 : x + u,
      ey = side ? y + u : y + 1,
      root = hash(x, y, 48) < 0.35;
    return {
      x: Math.round(o[0] + (ex - ey) * TW),
      y: Math.round(o[1] + (ex + ey) * TH + (root ? 5 : 2)),
      len: Math.round(root ? 4 + hash(x, y, 49) * 6 : 6 + hash(x, y, 49) * 13),
      root,
      ph: hash(x, y, 50) * 6.28,
      kink: Math.floor(hash(x, y, 51) * 6) + 2,
      lean: hash(x, y, 52) < 0.5 ? -1 : 1,
    };
  });
  g.lamps = island.lamps.map(l => ({ x: o[0] + (l.x - l.y) * TW, y: o[1] + (l.x + l.y + 1) * TH }));
  // fireflies gather round the lotus, the flowering ones first, and over the lakes' banks where there is none (no lake:
  // no fireflies)
  const shoreTiles = lakes.flatMap((l, i) =>
    tiles[i].filter(([x, y]) => !l.cells.has(x + ',' + (y - 1)) || !has(x, y + 1)),
  );
  const all = lakes.flatMap(l => l.lotus),
    lotus = all.filter(l => l.flower).concat(all.filter(l => !l.flower));
  g.anchors = Array.from({ length: shoreTiles.length ? FLIES : 0 }, (_, i) => {
    const l = i < FLIES - 2 && lotus.length ? lotus[Math.floor((i * lotus.length) / (FLIES - 2))] : null,
      s = l ? null : shoreTiles[Math.floor((i / FLIES) * shoreTiles.length)];
    return l ? { x: l.x + 0.5, y: l.y + 0.5 } : { x: s[0] + 0.5, y: s[1] + 0.5 };
  });
  // birds cross the sky over the back lawn, above the office roof
  const { minX, maxX, minY, maxY } = island.bounds;
  g.sky = { x0: o[0] + (minX - maxY) * TW - 40, x1: o[0] + (maxX - minY) * TW + 40, y: o[1] + (minX + minY) * TH };
  let by = GEO.get(island);
  if (!by) GEO.set(island, (by = new WeakMap()));
  by.set(of || NO_SCENE, g);
  return g;
}

// Colours follow the island's light; worked out again only when the light moves a step.
let PAL = null;
function palette(df) {
  const q = Math.round(df * 20);
  if (PAL && PAL.q === q) return PAL;
  const d = q / 20;
  PAL = {
    q,
    glint: night('#ffffff', d),
    current: night('#d6efff', d),
    fallEdge: night('#3c82c8', d),
    foam: night('#ffffff', d),
    mfall: night('#7cc3f2', d),
    vine: night('#3f7f33', d),
    leaf: night('#5aa046', d),
    root: night('#6b4a2a', d),
    bird: night('#3a3550', d),
  };
  return PAL;
}
const radial = (stops, scaleY) => (g, w, h) => {
  g.translate(w / 2, h / 2);
  g.scale(1, scaleY);
  const rg = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
  for (const [at, col] of stops) rg.addColorStop(at, col);
  g.fillStyle = rg;
  g.beginPath();
  g.arc(0, 0, w / 2, 0, 7);
  g.fill();
};
const HALO = radial(
    [
      [0, 'rgba(255,214,130,0.75)'],
      [0.35, 'rgba(255,190,100,0.28)'],
      [1, 'rgba(255,170,80,0)'],
    ],
    1,
  ),
  POOL = radial(
    [
      [0, 'rgba(255,205,120,0.45)'],
      [1, 'rgba(255,190,100,0)'],
    ],
    0.5,
  ),
  GLOW = radial(
    [
      [0, 'rgba(230,255,140,0.9)'],
      [0.4, 'rgba(200,250,110,0.3)'],
      [1, 'rgba(180,240,100,0)'],
    ],
    1,
  );

// lean: px the season's breeze pushes a vine's tip aside (autumn), its sway going on round it.
function drawVines(ctx, g, P, wp, wind, still, lean) {
  const amp = still ? 0 : 0.7 + 2.2 * wind;
  for (let i = 0; i < g.vines.length; i++) {
    const v = g.vines[i],
      sway = lean + amp * (Math.sin(wp + v.ph) + 0.35 * wind * Math.sin(wp * 2.3 + v.ph * 1.7)),
      stiff = v.root ? 0.3 : 1;
    let run = 0,
      runX = 0;
    ctx.fillStyle = v.root ? P.root : P.vine;
    for (let j = 0; j <= v.len; j++) {
      const k = j / v.len,
        off = j === v.len ? NaN : Math.round(sway * stiff * k * k + (v.root && j >= v.kink ? v.lean : 0));
      if (j && off === runX) continue;
      if (j) ctx.fillRect(v.x + runX, v.y + run, 1, j - run);
      run = j;
      runX = off;
    }
    if (!v.root) {
      ctx.fillStyle = P.leaf;
      for (let j = 3; j < v.len; j += 4) {
        const k = j / v.len;
        ctx.fillRect(v.x + Math.round(sway * k * k) + (j & 4 ? 1 : -1), v.y + j, 1, 1);
      }
    }
  }
}
// The lamps' light: a warm pool on the lawn under each (with the rest of the island life, under everyone walking
// past) and the glow round its glass (drawLampLight, right after the scene draws that lamp's post among the sorted
// sprites, so the post never covers its own light).
const lampLevel = (glow, t, i, still) => glow * (still ? 1 : 0.94 + 0.06 * Math.sin(t * 0.6 + i * 1.9));
function drawPools(ctx, g, t, glow, still) {
  if (glow <= 0.01) return;
  const pool = sprite('pool', 40, 40, POOL);
  for (let i = 0; i < g.lamps.length; i++) {
    const l = g.lamps[i];
    ctx.globalAlpha = lampLevel(glow, t, i, still);
    ctx.drawImage(pool, l.x - 20, l.y - 20);
  }
  ctx.globalAlpha = 1;
}
function drawLampLight(ctx, island, PG, i, t, env) {
  const glow = lampGlow(env.df);
  if (glow <= 0.01) return;
  const l = geometry(island, PG).lamps[i],
    halo = sprite('halo', 40, 40, HALO),
    smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = lampLevel(glow, t, i, !!env.reduced);
  ctx.drawImage(halo, l.x - 20, l.y - LAMP_Z - 20);
  ctx.fillStyle = '#ffe7a3';
  ctx.fillRect(Math.round(l.x) - 1, Math.round(l.y - LAMP_Z) - 1, 3, 2);
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = smooth;
}
// The lantern of pavilion i (ISLAND.pavilions) and its halo, drawn right after that pavilion's sorted sprite
// (web/office-draw-walk.js) so the roof never covers it; it hangs where the art puts it (pavilionLantern).
function drawLanternLight(ctx, island, PG, t, env, i = 0) {
  const at = pavilionLantern(island, i),
    glow = lampGlow(env.df);
  if (!at || glow <= 0.01) return;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  const g = geometry(island, PG);
  IslandLakeLife.drawLanternLight(ctx, g, at, lampLevel(glow, t, 7, !!env.reduced), sprite('halo', 40, 40, HALO));
  ctx.imageSmoothingEnabled = smooth;
}
function drawFlies(ctx, g, life, dark, still) {
  // (as many as there are places for: none without a lake)
  const n = Math.min(life.flies.length, g.anchors.length);
  if (!n || dark <= 0.01) return;
  const glow = sprite('fly', 16, 16, GLOW);
  for (let i = 0; i < n; i++) {
    const f = life.flies[i],
      an = g.anchors[i],
      x = sx(g, an.x + f.dx, an.y + f.dy),
      y = sy(g, an.x + f.dx, an.y + f.dy, f.dz),
      a = dark * (still ? 0.7 : 0.15 + 0.85 * f.a);
    ctx.globalAlpha = a * 0.9;
    ctx.drawImage(glow, x - 8, y - 8);
    ctx.globalAlpha = a;
    ctx.fillStyle = '#f4ffb4';
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  ctx.globalAlpha = 1;
}
function drawBirds(ctx, g, P, life) {
  if (!life.birds.length) return;
  const s = g.sky;
  ctx.fillStyle = P.bird;
  ctx.globalAlpha = 0.85;
  for (let i = 0; i < life.birds.length; i++) {
    const b = life.birds[i],
      x = Math.round(s.x0 + (s.x1 - s.x0) * b.x),
      y = Math.round(s.y + 25 + b.lane * 50 + b.y - b.x * b.dir * 18);
    ctx.fillRect(x, y, 1, 1);
    if (b.wing) {
      ctx.fillRect(x - 2, y - 1, 2, 1);
      ctx.fillRect(x + 1, y - 1, 2, 1);
    } else {
      ctx.fillRect(x - 1, y - 1, 1, 1);
      ctx.fillRect(x + 1, y - 1, 1, 1);
      ctx.fillRect(x - 2, y - 2, 1, 1);
      ctx.fillRect(x + 2, y - 2, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

// Everything that moves or glows, over the baked island. PG is the island projection, t seconds, env the frame's
// {df, fx, reduced, col, snow?, season?} (col: SkyLogic.skyColors, for the mist; season: SeasonLogic's key, whose
// look freezes the water and the falls in winter and leans the vines on the autumn breeze); birds false: no flock.
function drawLife(ctx, island, PG, t, env, birds = true) {
  const look = SeasonLogic.look(env.season),
    frozen = look.frozen,
    g = geometry(island, PG),
    df = env.df,
    fx = env.fx,
    still = !!env.reduced,
    now = Date.now();
  if (fx.rain > 0.3) state.lastRainAt = now;
  const P = palette(df),
    flow = fallFlow(fx),
    tw = still ? 0 : t,
    wind = windOf(fx),
    ph = motionPhases.step(t, fx),
    fp = still ? 0 : ph.flow,
    life = creatures(tw, df, 7);
  drawWater(ctx, g, P, tw, df, still ? 0 : fx.rain, frozen);
  // the lake's life: fish under the water, duckweed and ducks on it, the lantern's light on it
  const L = IslandLakeLife,
    glow = lampGlow(df);
  L.drawFish(ctx, g, L.fish(island, tw, env.frozen), df);
  L.drawWeed(ctx, g, L.weed(island, tw, env.frozen), df);
  L.drawDucks(ctx, g, L.ducks(island, t, df, still, env.frozen), df, tw);
  for (let i = 0; i < IslandScenery.of(island).pavilions.length; i++) L.drawLanternWater(ctx, g, island, glow, tw, i);
  if (frozen) IslandSeasonLife.drawIceFalls(ctx, g, df);
  else drawMountainFall(ctx, g, P, tw, flow, fp);
  drawVines(ctx, g, P, ph.wind, wind, still, look.wind * 9 * SeasonIsland.breeze(still ? 0 : t));
  if (!frozen) drawMainFall(ctx, g, P, tw, flow, fp);
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  const col = env.col,
    m = mistSprites(col ? col.cloud : '#f2f5fa', col ? col.cloudShade : '#c9d2e3');
  drawMist(ctx, g, m, t, 0.7 + 0.3 * flow, still, frozen);
  RAINBOW_ARGS.fx = fx;
  RAINBOW_ARGS.df = df;
  RAINBOW_ARGS.lastRainAt = state.lastRainAt;
  RAINBOW_ARGS.now = now;
  drawRainbow(ctx, g, rainbowLevel(RAINBOW_ARGS));
  drawPools(ctx, g, t, glow, still);
  // no fireflies over the ice of a winter night
  drawFlies(ctx, g, life, frozen ? 0 : clamp01((0.3 - df) / 0.1), still);
  ctx.imageSmoothingEnabled = smooth;
  // the birds sit out heavy rain and storms
  if (birds && !still && fx.rain < 0.5 && fx.storm < 0.3) drawBirds(ctx, g, P, life);
}

// for the /assets catalogue (web/assets-cat-animals.js): the flock and the fireflies on their own; the main fall for
// the catalogue's painter (web/item-paint-scene.js)
export { drawBirds, drawFlies, drawMainFall, palette as lifePalette, V_GAP, vRank, vSide, wingAt };

export const IslandLife = {
  lampGlow,
  fallFlow,
  rainbowLevel,
  creatures,
  motionPhases,
  drawLife,
  drawLampLight,
  drawLanternLight,
  // for the /assets catalogue: the scene px of the island's moving parts, and the rainbow over the main fall
  geometry,
  drawRainbow,
};
