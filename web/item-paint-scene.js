// The catalogue's painters (web/item-paint.js) that draw a piece of today's scene from the scene's own data
// (web/office-scene.js). Their own module: the art modules must not import the scene, and a test loads
// web/office-draw-cathedral.js twice. Each draws in the scene's projection with the anchor cell of its definition
// (tests/catalog-placements.mjs) moved to the origin, so it draws today's shape wherever it is asked to; a new shape is
// new art (phase 4b).
//   the lake, the mountain and the main waterfall: only in the island's bake (web/sky-island.js renderIsland) and its
//     life (web/island-life.js drawLife); anchored at the corner of their cells' box
//   the Christmas landmark: the cathedral and the statue as the bake stamps them, sorted with their lights
//     (office-draw-cathedral.js cathedralItems); anchored at EventLandmark.SITE
import { ItemPaint } from './item-paint.js';
import { painter } from './island-art.js';
import { drawLakeDecor, drawWater } from './island-art-lake.js';
import { drawMountain, drawPool } from './island-art-mountain.js';
import { IslandLife, drawMainFall, lifePalette } from './island-life.js';
import { iceColumn, seasonPalette } from './island-season-life.js';
import { SeasonLogic } from './season-logic.js';
import { ISLAND, LH, LW, OX, OY, PG } from './office-scene.js';
import { EventLandmark } from './event-landmark.js';
import { drawCathedral } from './island-art-cathedral.js';
import { drawOurLady } from './island-art-cathedral-yard.js';
import { DRESSED, eventTone } from './sky-island.js';
import { memoScene } from './scene-hooks.js';

// the corner of the box round cells given as 'x,y' keys
const corner = keys => {
  const c = [...keys].map(k => k.split(',').map(Number));
  return [Math.min(...c.map(p => p[0])), Math.min(...c.map(p => p[1]))];
};
// The scene's frame and the anchors of its lake, mountain and main fall, worked out once per scene.
const at = memoScene(() => ({
  frame: { LW, LH, OX, OY },
  lake: corner(ISLAND.pond.cells),
  mountain: corner([...ISLAND.mountain.cells, ...ISLAND.mountain.pool.cells]),
  falls: ISLAND.waterfall,
}));
const frozenIn = st => SeasonLogic.look(st.season).frozen;

// the lake as the bake paints it (its water, then the stepping stones and lotus on it); its life is drawLife's
ItemPaint.register('scenery.lake.l', (K, inst, t, st) =>
  K.scene(
    at().lake[0],
    at().lake[1],
    0,
    () => {
      const pt = painter(K.ctx, PG),
        frozen = frozenIn(st);
      drawWater(pt, PG, K.C, ISLAND, at().frame, frozen);
      drawLakeDecor(pt, PG, K.C, ISLAND, frozen);
    },
    true,
  ),
);
// the mountain and the pool at its foot as the bake paints them; the fall between them is drawLife's
ItemPaint.register('scenery.mountain.l', (K, inst, t, st) =>
  K.scene(
    at().mountain[0],
    at().mountain[1],
    0,
    () => {
      const pt = painter(K.ctx, PG);
      drawMountain(pt, PG, K.C, ISLAND, st.snow || 0);
      drawPool(pt, PG, K.C, ISLAND, frozenIn(st));
    },
    true,
  ),
);
// the main fall as drawLife pours it; frozen, its column of ice as drawIceFalls stands it
ItemPaint.register('scenery.falls', (K, inst, t, st) =>
  K.scene(
    at().falls.x,
    at().falls.y,
    0,
    () => {
      const g = IslandLife.geometry(ISLAND, PG),
        tw = st.reduced ? 0 : t;
      if (frozenIn(st)) {
        K.ctx.globalAlpha = 0.95;
        iceColumn(K.ctx, g.ox, g.oy, g.fall, 0.22, true, seasonPalette(st.df).ice);
        K.ctx.globalAlpha = 1;
      } else drawMainFall(K.ctx, g, lifePalette(st.df), tw, IslandLife.fallFlow(st.fx), tw);
    },
    true,
  ),
);
// the landmark fully dressed (D1), the building and the statue at their bake depths among its lights
const SITE = EventLandmark.SITE;
ItemPaint.register('block.church', (K, inst, t, st) => {
  const T = eventTone(st.df),
    pt = painter(K.ctx, PG);
  K.scene(
    SITE.x,
    SITE.y,
    0,
    () =>
      ItemPaint.drawSorted(items => {
        items.push({ z: SITE.z, f: () => drawCathedral(pt, PG, T, K.S, K.depth, DRESSED, SITE.at) });
        items.push({ z: SITE.ladyZ, f: () => drawOurLady(pt, PG, T, K.S, K.depth, DRESSED, SITE.lady) });
        K.host.cathedralItems(K.G, items, true);
      }),
    true,
  );
});
