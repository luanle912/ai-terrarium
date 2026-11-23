// The catalogue's painters (web/item-paint.js) that draw a piece of today's scene from the scene's own data
// (web/office-scene.js). Their own module: the art modules must not import the scene, and a test loads
// web/office-draw-cathedral.js twice. Each draws in the scene's projection with the anchor cell of its definition
// (tests/catalog-placements.mjs) moved to the origin, so it draws today's shape wherever it is asked to; a new shape is
// new art (phase 4b).
//   the lake and the mountain: their definition's stamp (web/scenery-ghost.js, GĐ4b Task 4), anchored at the corner
//     of their mask's box, as the island's bake (web/sky-island.js renderIsland) draws each of ISLAND.lakes and
//     .mountains
//   the main waterfall: the scene's first falls as its life (web/island-life.js drawLife) pours it
// (the church's painter is web/office-draw-cathedral.js paintChurch since GĐ3 Task 12: one for /assets and the
// builder's inventory, C8)
import { ItemPaint } from './item-paint.js';
import { IslandLife, lifePalette } from './island-life.js';
import { drawFall } from './island-life-water.js';
import { iceColumn, seasonPalette } from './island-season-life.js';
import { SeasonLogic } from './season-logic.js';
import { ISLAND, PG } from './office-scene.js';
import { memoScene } from './scene-hooks.js';
import { IslandScenery } from './island-scenery.js';
import { SceneryGhost } from './scenery-ghost.js';
import { Catalog } from './catalog.js';
import './catalog-scenery.js';

// The scene's first falls (ISLAND.falls, built from the items, web/build-land.js), worked out once per scene; null
// when the island has none (its painter then draws nothing).
const at = memoScene(() => ({ falls: IslandScenery.of(ISLAND).falls[0] || null }));
const frozenIn = st => SeasonLogic.look(st.season).frozen;

// the lake and the mountain: their definition's stamp on a small land of their own (web/scenery-ghost.js), drawn by
// the bake's own functions at the art's origin, whatever the scene's island holds (GĐ4b Task 4)
const stamped = def => (K, inst, t, st) =>
  SceneryGhost.paint(K.ctx, K.PG, K.C, Catalog.get(def), { frozen: frozenIn(st), snow: st.snow || 0 });
ItemPaint.register('scenery.lake.l', stamped('scenery.lake.l'));
ItemPaint.register('scenery.mountain.l', stamped('scenery.mountain.l'));
// the main fall as drawLife pours it; frozen, its column of ice as drawIceFalls stands it
ItemPaint.register(
  'scenery.falls',
  (K, inst, t, st) =>
    at().falls &&
    K.scene(
      at().falls.x,
      at().falls.y,
      0,
      () => {
        const g = IslandLife.geometry(ISLAND, PG),
          f = g.falls[0],
          tw = st.reduced ? 0 : t;
        if (!f) return;
        if (frozenIn(st)) {
          K.ctx.globalAlpha = 0.95;
          iceColumn(K.ctx, g.ox, g.oy, f, 0.22, true, seasonPalette(st.df).ice);
          K.ctx.globalAlpha = 1;
        } else drawFall(K.ctx, g, f, lifePalette(st.df), tw, IslandLife.fallFlow(st.fx), tw);
      },
      true,
    ),
);
