// The big scenery's stamps (docs/plans/2026-11-24-island-builder-gd4b-plan.md, "Tên mới chốt", Q1, Q7): each lake's
// and mountain's shape, the same data wherever its item stands. scenery.lake.l and scenery.mountain.l are cut once
// from the medium island (IslandLand.landOf('m')), relative to their anchor (the corner of the box round their cells,
// the item's x, y); scenery.lake.s and scenery.mountain.s are worked out from data (GĐ4b Task 7, Q9: below). A lake's
// life (its stepping stones, lotus, duckweed, the ducks' lanes) is worked out again for each lake from its own water,
// pavilion, falls and fishing chair, in the frame of its shape tile `s` (spec §3.3), so a lake moved with its `s`
// kept looks the same. A mountain carries a shadow (Q1): the cells behind its peaks that its
// picture covers on screen, where nothing may stand (worked out with stoneH, the one formula build-places.js uses for
// the dogs too). Pure: no DOM, no canvas, no React; the server can load it.
//   SceneryStamp.of(defId)  the definition's stamp, made once and frozen; null for a definition without one
//     lake      { kind: 'lake', w, h, cells: [[dx, dy]], baths: [[dx, dy]] }
//     mountain  { kind: 'mountain', w, h, cells: [[dx, dy]], peaks: [{ dx, dy, h, R, main }], gap: { dx, dy, z, w } |
//               null, pool: [[dx, dy]], rim: [[dx, dy]], shadow: [[dx, dy]], walkable: [[dx, dy]],
//               clear: [[dx, dy]] }
//               (cells and pool together are the definition's mask; rim the land round the pool; shadow outside the
//               mask, off the land too; walkable: shadow cells people may still walk, Q13; clear: the shadow's cells
//               but those, where nothing may stand: web/layout-rules-scenery.js fit.shadow)
//   SceneryStamp.make(defId)  the same, worked out afresh (not kept, not frozen; for the tests' timing)
//   SceneryStamp.lakeAt(p, { pavilion, falls, chair, seed })  -> Lake (web/island-scenery.js), frozen
//     p = { it, def } the lake's item; pavilion, chair: its pavilion's and fishing chair's items ({ it } or the item,
//     null: none); falls: the falls pouring off it ([items] or one, null: none); seed: its shape tile (default it.s,
//     else [it.x, it.y]). The pavilion's pillar is its item's cell, its stones stonesOf (none when they find no line:
//     the rules refuse that pavilion). The last 16 asked are kept (the oldest goes). o: the item's options (GĐ4b
//     Q10, all on unless it says otherwise): lotus off leaves the lake no lotus; ducks, fish and duckweed off are
//     left out by its life (web/island-lake-life.js)
//   SceneryStamp.mountainAt(p)  -> Mountain (web/island-scenery.js) with its shadow, frozen
//   A Lake's and a Mountain's shift [dx, dy]: its shape tile less its anchor (it.s), plus its art offset (it.a: a GĐ4a
//   small or large island's lake, LayoutShrink.seed, whose life is the medium lake's but whose picture was hashed
//   where it stands), whole cells; left out when 0, 0.
//   What their pictures hash by their cells or pixels is hashed where the shape tile would put it (spec §3.3), so one
//   moved with its s kept draws the same picture (web/island-art-lake.js, web/island-art-mountain.js; GĐ4b Task 4)
//   SceneryStamp.stoneH(M, x, y)  the height (px) of a Mountain M's stone over point (x, y): each cone as if it rose
//                                 straight from its foot to its tip, and the rock of the gap its falls pour from
//   SceneryStamp.shadowOf(M, row = 8)  the cells (Set 'x,y') behind M's cells that its stone hides: up to as many
//                                 diagonal rows behind a cell as the stone over it rises (row px a row, at least two),
//                                 one column either side
import { key, pos, N4 } from './island-grid.js';
import { IslandLand } from './island-land.js';
import { stonesOf, lifeOf, bathsOf, smoothLake, LAKE, LIP } from './island-lake.js';

// a lake's options (spec §2 `o`): all on unless the item says otherwise
const ON = Object.freeze({ ducks: true, fish: true, weed: true, lotus: true });
// Q13: the shadow cells people still walk, relative to the anchor. The main mountain's two shadow cells on the
// medium island's land (6,-16 and 7,-13) are both on today's lawn as the build first lays it (LAWN_WALK_ALL, which
// the dogs' lawn is cut from): 6,-16 is walked (LAWN_WALK, PERSON on the grid), 7,-13 is then taken off people's lawn
// by the polar bears' ring (BuildGrid.keep). Both stay lawn, so the default's walking grid, its lawn lists and its
// people's walks are kept bit for bit rather than recorded again (GĐ4b Task 3: with 6,-16 alone, LAWN_WALK_ALL lost
// 7,-13 and scene-default.json moved).
const WALKABLE = Object.freeze({
  'scenery.mountain.l': Object.freeze([Object.freeze([11, 0]), Object.freeze([12, 3])]),
});

function stoneH(M, x, y) {
  let h = 0;
  for (const p of M.peaks) {
    const v = p.h * (1 - Math.hypot(x - p.x - 0.5, y - p.y - 0.5) / (1.12 * p.R));
    if (v > h) h = v;
  }
  const g = M.gap;
  if (g && Math.abs(x - g.x) < 1.5 && Math.abs(y - g.y) < 1 && g.z + 7 > h) h = g.z + 7;
  return h;
}

function shadowOf(M, row = 8) {
  const out = new Set();
  for (const k of M.cells) {
    const [tx, ty] = pos(k),
      r = Math.max(2, Math.ceil(stoneH(M, tx + 0.5, ty + 0.5) / row));
    for (let d = tx - ty - 1; d <= tx - ty + 1; d++)
      for (let z = tx + ty - Math.floor(r); z < tx + ty; z++)
        if ((z + d) % 2 === 0) out.add((z + d) / 2 + ',' + (z - d) / 2);
  }
  return out;
}

// the shadow's cells nothing may stand on: all but the walkable ones (people walk there, so may what stands)
const shadowClear = (shadow, walkable) => shadow.filter(([a, b]) => !walkable.some(([c, d]) => a === c && b === d));
const rel = (cells, x0, y0) =>
  [...cells].map(k => {
    const [x, y] = pos(k);
    return [x - x0, y - y0];
  });
const boxOf = list => {
  let w = 0,
    h = 0;
  for (const [x, y] of list) (w = Math.max(w, x + 1)), (h = Math.max(h, y + 1));
  return [w, h];
};

// The small ones (GĐ4b Q9), worked out from data rather than cut from an island:
// the small lake: lakeOf's own superellipse (web/island-lake.js LAKE) with its back, ru and rv times SMALL, on a
// make-believe land, a corner of lawn whose point is the bottom one, so it is cut at the point as the large lake is
// at the medium island's (and the water runs to the shore there, LIP, where a falls may pour); its rim rounded off by
// smoothLake, its baths at its north tip (bathsOf): about 40 cells, 7 x 7
const SMALL = 0.55;
function smallLake() {
  const land = new Set(),
    n = 12;
  for (let y = -n; y <= 0; y++) for (let x = -n; x <= 0; x++) land.add(key(x, y));
  // (u down the screen from the corner's point, v across it, as lakeOf's uv)
  const uv = (x, y) => [x + y - 1, x - y],
    wettable = (x, y) =>
      land.has(key(x, y)) && (uv(x, y)[0] >= -LIP || N4.every(([a, b]) => land.has(key(x + a, y + b))));
  const lake = new Set();
  for (const k of land) {
    const [x, y] = pos(k),
      [u, v] = uv(x, y);
    const q =
      Math.abs((u + LAKE.back * SMALL) / (LAKE.ru * SMALL)) ** LAKE.p + Math.abs(v / (LAKE.rv * SMALL)) ** LAKE.p;
    if (q <= 1 && wettable(x, y)) lake.add(k);
  }
  smoothLake(lake, wettable);
  const list = [...lake].map(pos).sort((a, b) => a[1] - b[1] || a[0] - b[0]),
    x0 = Math.min(...list.map(c => c[0])),
    y0 = Math.min(...list.map(c => c[1])),
    cells = list.map(([x, y]) => [x - x0, y - y0]),
    [w, h] = boxOf(cells);
  return { kind: 'lake', w, h, cells, baths: bathsOf(lake, land, uv).map(b => [b.x - x0, b.y - y0]) };
}
// the small mountain: one peak (SMALL_PEAK, relative to the anchor), no falls (gap null), no pool. Its mask is the
// peak's foot (the cells within R of its middle) and the cells of its shadow inside its 7 x 7 box (the rock behind
// the peak out to the mask's edge); its shadow what the stone hides beyond that.
const SMALL_PEAK = Object.freeze({ dx: 3, dy: 3, h: 64, R: 3.6, main: true }),
  SMALL_BOX = 7;
function smallMountain() {
  const p = SMALL_PEAK,
    peaks = [{ x: p.dx, y: p.dy, h: p.h, R: p.R, main: p.main }],
    inBox = (x, y) => x >= 0 && y >= 0 && x < SMALL_BOX && y < SMALL_BOX,
    mask = new Set();
  for (let y = 0; y < SMALL_BOX; y++)
    for (let x = 0; x < SMALL_BOX; x++) if (Math.hypot(x - p.dx, y - p.dy) <= p.R) mask.add(key(x, y));
  for (const k of shadowOf({ cells: new Set(mask), peaks, gap: null })) if (inBox(...pos(k))) mask.add(k);
  const shadow = [];
  for (const k of shadowOf({ cells: mask, peaks, gap: null })) if (!mask.has(k)) shadow.push(pos(k));
  const cells = [...mask].map(pos).sort((a, b) => a[1] - b[1] || a[0] - b[0]),
    [w, h] = boxOf(cells);
  return {
    kind: 'mountain',
    w,
    h,
    cells,
    peaks: [{ ...p }],
    gap: null,
    pool: [],
    rim: [],
    shadow,
    walkable: [],
    clear: shadow.map(c => [...c]),
  };
}

const MAKERS = {
  'scenery.lake.l'() {
    const L = IslandLand.landOf('m').lakes[0],
      cells = rel(L.cells, L.x, L.y),
      [w, h] = boxOf(cells);
    return { kind: 'lake', w, h, cells, baths: L.baths.map(b => [b.x - L.x, b.y - L.y]) };
  },
  'scenery.mountain.l'() {
    const M = IslandLand.landOf('m').mountains[0],
      { x, y } = M,
      cells = rel(M.cells, x, y),
      pool = rel(M.pool.cells, x, y),
      [w, h] = boxOf([...cells, ...pool]),
      shadow = [];
    for (const k of shadowOf(M)) if (!M.cells.has(k) && !M.pool.cells.has(k)) shadow.push(pos(k));
    return {
      kind: 'mountain',
      w,
      h,
      cells,
      peaks: M.peaks.map(p => ({ dx: p.x - x, dy: p.y - y, h: p.h, R: p.R, main: p.main })),
      gap: M.gap ? { dx: M.gap.x - x, dy: M.gap.y - y, z: M.gap.z, w: M.gap.w } : null,
      pool,
      rim: M.pool.rim.map(q => [q.x - x, q.y - y]),
      shadow: shadow.map(([a, b]) => [a - x, b - y]),
      walkable: WALKABLE['scenery.mountain.l'].map(c => [...c]),
      clear: shadowClear(
        shadow.map(([a, b]) => [a - x, b - y]),
        WALKABLE['scenery.mountain.l'],
      ),
    };
  },
  'scenery.lake.s': smallLake,
  'scenery.mountain.s': smallMountain,
};

function make(defId) {
  const m = MAKERS[defId];
  return m ? m() : null;
}
const STAMPS = new Map();
function of(defId) {
  if (STAMPS.has(defId)) return STAMPS.get(defId);
  const s = make(defId);
  STAMPS.set(defId, s && IslandLand.freeze(s));
  return STAMPS.get(defId);
}

const itemOf = q => (q ? q.it || q : null);
// { shift } of a shape tile s away from the anchor x, y; {} at it
const shiftOf = (s, x, y, a) => {
  const dx = s[0] - x + (a ? a[0] : 0),
    dy = s[1] - y + (a ? a[1] : 0);
  return dx || dy ? { shift: [dx, dy] } : {};
};
const cellSet = (list, x, y) => {
  const out = new Set();
  for (const [a, b] of list) out.add(key(a + x, b + y));
  return out;
};

// a lake's switches as booleans: each on unless false (as the island image's key reads them, web/layout-build.js
// landKey; the schema takes booleans only, the fix wave's M5)
const optionsOf = o => ({
  ducks: o.ducks !== false,
  fish: o.fish !== false,
  weed: o.weed !== false,
  lotus: o.lotus !== false,
});
// the last lakes asked, by everything they are made from
const LAKES = new Map(),
  KEEP = 16;
function lakeAt(p, { pavilion = null, falls = null, chair = null, seed = null } = {}) {
  const { it, def } = p,
    S = of(def.id);
  if (!S || S.kind !== 'lake') throw new Error(`SceneryStamp: ${def.id} is no lake`);
  const pav = itemOf(pavilion),
    ch = itemOf(chair),
    fl = (Array.isArray(falls) ? falls : falls ? [falls] : []).map(itemOf),
    s = seed || it.s || [it.x, it.y],
    o = it.o ? optionsOf(it.o) : ON;
  const k =
    `${def.id}|${it.id}|${it.x},${it.y}|${s[0]},${s[1]}|${it.a ? it.a[0] + ',' + it.a[1] : ''}|` +
    `${pav ? pav.id + ':' + pav.x + ',' + pav.y : '-'}|` +
    `${fl.map(f => f.x + ',' + f.y + (f.f ? 'f' : '')).join(';')}|${ch ? ch.x + ',' + ch.y : '-'}|` +
    `${+o.ducks}${+o.fish}${+o.weed}${+o.lotus}`;
  const hit = LAKES.get(k);
  if (hit) return hit;
  const { x, y } = it,
    cells = cellSet(S.cells, x, y),
    baths = S.baths.map(([a, b]) => ({ x: a + x, y: b + y })),
    pillar = pav ? { x: pav.x, y: pav.y } : null,
    // (no line of stones: none; the rules refuse such a pavilion, pavilion.stones)
    path = pillar ? stonesOf(cells, pillar, baths) || [] : null;
  const life = lifeOf({
    cells,
    baths,
    pillar,
    path,
    falls: fl.map(f => ({ x: f.x, y: f.y })),
    fish: ch ? { x: ch.x, y: ch.y } : null,
    at: [x, y],
    seed: s,
  });
  const lake = IslandLand.freeze({
    id: it.id,
    d: def.id,
    x,
    y,
    ...shiftOf(s, x, y, it.a),
    cells,
    baths,
    o,
    pavilion: pav ? { id: pav.id, x: pillar.x + 0.5, y: pillar.y + 0.5, pillar, path } : null,
    // (lotus off, Q10: none on the water, so the bake draws none and the fireflies, glints and fish do not keep to
    // them; the life round them is laid out as with them, so switching them back changes nothing else)
    lotus: o.lotus ? life.lotus : [],
    duckweed: life.duckweed,
    lanes: life.lanes,
  });
  if (LAKES.size >= KEEP) LAKES.delete(LAKES.keys().next().value);
  LAKES.set(k, lake);
  return lake;
}

function mountainAt(p) {
  const { it, def } = p,
    S = of(def.id);
  if (!S || S.kind !== 'mountain') throw new Error(`SceneryStamp: ${def.id} is no mountain`);
  const { x, y } = it,
    g = S.gap,
    s = it.s || [x, y];
  return IslandLand.freeze({
    id: it.id,
    d: def.id,
    x,
    y,
    ...shiftOf(s, x, y, it.a),
    cells: cellSet(S.cells, x, y),
    peaks: S.peaks.map(q => ({ x: q.dx + x, y: q.dy + y, h: q.h, R: q.R, main: q.main })),
    gap: g ? { x: g.dx + x, y: g.dy + y, z: g.z, w: g.w } : null,
    pool: { cells: cellSet(S.pool, x, y), rim: S.rim.map(([a, b]) => ({ x: a + x, y: b + y })) },
    shadow: cellSet(S.shadow, x, y),
  });
}

export const SceneryStamp = { of, make, lakeAt, mountainAt, stoneH, shadowOf };
