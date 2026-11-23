// The big scenery's own pictures (docs/plans/2026-11-24-island-builder-gd4b-plan.md, Task 4): a lake or a mountain
// drawn from its definition's stamp (web/scenery-stamp.js), never from the scene's ISLAND, on a small land of its own
// (its mask and a ring of grass one cell wide) by the very functions the island's bake uses (web/sky-island.js:
// drawWater, drawMountain, drawPool, drawLakeDecor). The builder's ghost under the pointer and the inventory's card
// are a sprite of it, painted once per (definition, look, scale) and stamped: moving the pointer paints no water.
//   SceneryGhost.has(def)  whether def is a lake or a mountain with a stamp (drawn here)
//   SceneryGhost.paint(ctx, P, C, def, { frozen, snow })  the small land, its anchor's top corner at P(0, 0, 0) (P the
//                     lawn-level projection, C the island's colours: sky-island.js bakeTools); what /assets' painters
//                     draw (web/item-paint-scene.js)
//   SceneryGhost.sprite(def, look, k)  { cv, x0, y0, w, h } | null: the same painted into a canvas of its own at k
//                     device px per scene px, x0, y0 its top-left from the anchor's top corner (scene px), w, h its
//                     size in scene px. look { df, season, snow } the island's light (bakeTools' env); kept per
//                     (def, season, light step, snow step, k): the last KEEP made are kept
//   SceneryGhost.box(def)  [x0, y0, x1, y1] the sprite's box from the anchor's top corner (scene px)
//   SceneryGhost.STATS  { painted }: how many times a land was painted (a test counts the pointer's moves paint none)
// It is the definition's picture, not a given lake's: the lake's life (lotus, duckweed) is worked out at the
// definition's home (HOME: its place on the medium island), with no pavilion (its stones and pillar are the
// pavilion's own), and an item's s and a (its art offset) are not read.
import { painter } from './island-art.js';
import { drawLakeDecor, drawWater } from './island-art-lake.js';
import { drawMountain, drawPool } from './island-art-mountain.js';
import { bakeTools } from './sky-island.js';
import { IslandScenery } from './island-scenery.js';
import { SceneryStamp } from './scenery-stamp.js';

const TW = 16,
  TH = 8,
  // the shape tile of each lake's picture: where the medium island has it (LayoutDefault.make)
  HOME = Object.freeze({ 'scenery.lake.l': Object.freeze([28, 17]) }),
  RING = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
  ],
  KEEP = 12;
const STATS = { painted: 0 };

const has = def => {
  const S = def && def.layer === 'scenery' ? SceneryStamp.of(def.id) : null;
  return !!S && (S.kind === 'lake' || S.kind === 'mountain');
};

// Each definition's small land: { island, lake | mountain, box }, made once (frozen stamps, kept lists: the water's
// field and layer are worked out once per land and frame, web/island-art-lake.js).
const MODELS = new Map();
function modelOf(def) {
  let m = MODELS.get(def.id);
  if (m) return m;
  const S = SceneryStamp.of(def.id),
    it = { id: '', d: def.id, x: 0, y: 0 },
    lake = S.kind === 'lake' ? SceneryStamp.lakeAt({ it, def }, { seed: HOME[def.id] || null }) : null,
    mountain = S.kind === 'mountain' ? SceneryStamp.mountainAt({ it, def }) : null,
    cells = new Set(),
    list = [];
  const own = S.kind === 'lake' ? S.cells : [...S.cells, ...S.pool, ...(S.shadow || [])];
  for (const [x, y] of own) cells.add(x + ',' + y);
  for (const [x, y] of own)
    for (const [a, b] of RING) {
      const k = x + a + ',' + (y + b);
      if (!cells.has(k)) cells.add(k);
    }
  for (const k of cells) {
    const c = k.indexOf(',');
    list.push({ x: +k.slice(0, c), y: +k.slice(c + 1) });
  }
  list.sort((p, q) => p.x + p.y - (q.x + q.y) || p.x - q.x);
  const island = IslandScenery.attach(
    { cells, list },
    { lakes: lake ? [lake] : [], mountains: mountain ? [mountain] : [], falls: [], pavilions: [], occluded: new Set() },
  );
  // the box round its tiles, and up to its peaks
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;
  for (const { x, y } of list) {
    x0 = Math.min(x0, (x - y - 1) * TW);
    x1 = Math.max(x1, (x - y + 1) * TW);
    y0 = Math.min(y0, (x + y) * TH);
    y1 = Math.max(y1, (x + y + 2) * TH);
  }
  if (mountain) for (const p of mountain.peaks) y0 = Math.min(y0, (p.x + p.y + 1) * TH - p.h);
  m = { island, lake, mountain, box: [x0 - 2, y0 - 6, x1 + 2, y1 + 4] };
  MODELS.set(def.id, m);
  return m;
}
const box = def => (has(def) ? modelOf(def).box.slice() : null);

// The small land under P and C (above).
function paint(ctx, P, C, def, { frozen = false, snow = 0 } = {}) {
  if (!has(def)) return;
  STATS.painted++;
  const { island, lake, mountain } = modelOf(def),
    pt = painter(ctx, P),
    [OX, OY] = P(0, 0, 0),
    frame = { LW: 0, LH: 0, OX, OY };
  for (const { x, y } of island.list)
    pt.poly(
      [P(x, y, 0), P(x + 1, y, 0), P(x + 1, y + 1, 0), P(x, y + 1, 0)],
      C((x + y) % 2 ? '#5eae4a' : '#5aa847', 0.85),
    );
  if (lake) drawWater(pt, P, C, island, frame, frozen);
  if (mountain) {
    drawMountain(pt, P, C, mountain, snow);
    drawPool(pt, P, C, mountain, frozen);
  }
  if (lake) drawLakeDecor(pt, P, C, island, frozen);
}

// The sprites kept, by key; the oldest goes past KEEP.
const SPRITES = new Map();
function sprite(def, look, k) {
  if (!has(def) || typeof document === 'undefined') return null;
  const L = look || {},
    df = L.df == null ? 1 : L.df,
    snow = L.snow || 0,
    key = def.id + '|' + (L.season || '') + '|' + Math.round(df * 10) + '|' + Math.round(snow * 4) + '|' + k;
  const had = SPRITES.get(key);
  if (had !== undefined) return had;
  let out = null;
  try {
    const [x0, y0, x1, y1] = modelOf(def).box,
      cv = document.createElement('canvas');
    cv.width = Math.ceil((x1 - x0) * k);
    cv.height = Math.ceil((y1 - y0) * k);
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    const { P, C, look: sl } = bakeTools({ OX: 0, OY: 0 }, { df, season: L.season, snow });
    paint(ctx, P, C, def, { frozen: sl.frozen, snow });
    out = { cv, x0, y0, w: x1 - x0, h: y1 - y0 };
  } catch (e) {
    out = null;
  }
  if (SPRITES.size >= KEEP) SPRITES.delete(SPRITES.keys().next().value);
  SPRITES.set(key, out);
  return out;
}
export const SceneryGhost = { has, paint, sprite, box, STATS };
