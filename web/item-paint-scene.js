// The catalogue's painters (web/item-paint.js) that draw a piece of today's scene from the scene's own data
// (web/office-scene.js). Their own module: the art modules must not import the scene, and a test loads
// web/office-draw-cathedral.js twice. Each draws in the scene's projection with the anchor cell of its definition
// (tests/catalog-placements.mjs) moved to the origin, so it draws today's shape wherever it is asked to; a new shape is
// new art (phase 4b).
//   the lake and the mountain: their definition's stamp (web/scenery-ghost.js, GĐ4b Task 4), anchored at the corner
//     of their mask's box, as the island's bake (web/sky-island.js renderIsland) draws each of ISLAND.lakes and
//     .mountains
//   the falls: one sheet as the island's life (web/island-life.js drawLife) pours each, at the item's own cell
// (the church's painter is web/office-draw-cathedral.js paintChurch since GĐ3 Task 12: one for /assets and the
// builder's inventory, C8)
import { ItemPaint } from './item-paint.js';
import { IslandLife, lifePalette } from './island-life.js';
import { drawFall, fallSheet, FALL_STREAK_LIST } from './island-life-water.js';
import { iceColumn, seasonPalette } from './island-season-life.js';
import { SeasonLogic } from './season-logic.js';
import { ISLAND, PG } from './office-scene.js';
import { SceneryGhost } from './scenery-ghost.js';
import { Catalog } from './catalog.js';
import './catalog-scenery.js';

// The falls' sheet in its own frame (its cell's corner on the art's origin: fallSheet), its length the scene island's
// lip at the item's cell (at its shape tile s when it was moved), so it draws as the island's falls there would. One
// per painted piece (inst: a ghost's lasts while it is shown), laid out again only when the scene's island changes:
// the ghosts under the mouse (two falls riding a moved lake too) make nothing a frame.
const SHEETS = new WeakMap(),
  FALL_G = { ox: 0, oy: 0, fallStreaks: FALL_STREAK_LIST };
// (a flipped one's lip is its +x side, east: its length from there; its Painted draws it in the mirror, GĐ5 Q16)
function sheetOf(inst) {
  let e = SHEETS.get(inst);
  if (!e || e.island !== ISLAND || e.x !== inst.x || e.y !== inst.y || e.flip !== !!inst.flip) {
    const east = inst.flip ? { east: true } : {};
    e = { island: ISLAND, x: inst.x, y: inst.y, flip: !!inst.flip };
    e.f = fallSheet(ISLAND, inst.x, inst.y, inst.s || null, 0, 1, east);
    // (its icicles hashed on the scene's columns, as the island's own falls there: its cell's corner at the origin)
    e.f.hx -= PG(0, 0, 0)[0] + (inst.x - inst.y) * 16;
    SHEETS.set(inst, e);
  }
  return e.f;
}
const frozenIn = st => SeasonLogic.look(st.season).frozen;

// the lake and the mountain: their definition's stamp on a small land of their own (web/scenery-ghost.js), drawn by
// the bake's own functions at the art's origin, whatever the scene's island holds (GĐ4b Task 4)
const stamped = def => (K, inst, t, st) =>
  SceneryGhost.paint(K.ctx, K.PG, K.C, Catalog.get(def), { frozen: frozenIn(st), snow: st.snow || 0 });
ItemPaint.register('scenery.lake.l', stamped('scenery.lake.l'));
ItemPaint.register('scenery.mountain.l', stamped('scenery.mountain.l'));
ItemPaint.register('scenery.lake.s', stamped('scenery.lake.s'));
ItemPaint.register('scenery.mountain.s', stamped('scenery.mountain.s'));
// the falls as drawLife pours one, at the item's own cell (GĐ4b Task 5: any falls, placed, moved or a ghost under the
// mouse); frozen, its column of ice as drawIceFalls stands it
ItemPaint.register('scenery.falls', (K, inst, t, st) => {
  const f = sheetOf(inst),
    ctx = K.ctx,
    tw = st.reduced ? 0 : t;
  ctx.save();
  ctx.translate(K.ox, K.oy);
  if (frozenIn(st)) {
    ctx.globalAlpha = 0.95;
    iceColumn(ctx, 0, 0, f, 0.22, true, seasonPalette(st.df).ice);
    ctx.globalAlpha = 1;
  } else drawFall(ctx, FALL_G, f, lifePalette(st.df), tw, st.fx ? IslandLife.fallFlow(st.fx) : 1, tw);
  ctx.restore();
});
