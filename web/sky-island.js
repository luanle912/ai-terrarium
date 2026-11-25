// Baking the island: the lawn, its underside and outline, the lake, the mountain and the pool at its foot, the
// stepping stones, lotus and low decor in one picture, and the things that stand up off the lawn (bushes, lamps, the
// bench, the pavilion) as sprites the scene sorts with the people and dogs. The pieces' drawing lives in
// web/island-art.js, web/island-art-mountain.js and web/island-art-lake.js.
import {
  drawBench,
  drawLamp,
  bushSnowOnTop,
  drawMushroom,
  drawRock,
  drawUnderside,
  hex,
  mix,
  night,
  OUTLINE,
  painter,
  shoreFace,
  toHex,
} from './island-art.js';
import { drawMountain, drawPool } from './island-art-mountain.js';
import { drawLakeDecor, drawPavilion, drawWater, PAVILION_EXT } from './island-art-lake.js';
import { hash, WATER_Z } from './island-land.js';
import { drawLawnFlower, drawSeasonFlowers, drawSnowman, seasonC, SNOWMAN_EXT, TREE_EXT } from './island-art-season.js';
import { SeasonIsland } from './season-island.js';
import { SeasonLogic } from './season-logic.js';
import { SnowLogic } from './snow-logic.js';
import { CANE_EXT, drawCandyCane } from './island-art-xmas.js';
import { BARE, CATHEDRAL_EXT, drawCathedral } from './island-art-cathedral.js';
import { drawOurLady, LADY_EXT } from './island-art-cathedral-yard.js';
import { EventLandmark } from './event-landmark.js';
import { Paint } from './paint.js';
import { ItemPaint } from './item-paint.js';
import { drawIcicles, drawSnowEdge, drawSnowLawn, snowOnTop, snowTile } from './island-art-snow.js';
import { IslandScenery } from './island-scenery.js';
export { hash, hex, mix, toHex, WATER_Z };
// Night pulls every island colour toward the same deep blue the office uses after dark (web/island-art.js).
export { night };
export const SNOW = '#eef3f7';

// The island projection (lawn level) and its colours for one bake: through the island's light, toward snow white
// by `s` of the current snow cover, and the grass toward the season's tint. env.season is the season's key
// (SeasonLogic; summer, the standard, when missing), env.block the office block {W, H} the island is built round;
// env.church: { site, own } where the church stands (web/office-draw.js: SceneLayout.churchOf), false for none; the
// user's own (own) stands all year, dressed only while the look has the cathedral (the Christmas label); any other
// (and env.church left out) as today: on the free back lawn (EventLandmark.site) while the look has it.
const TW = 16,
  TH = 8;
export function bakeTools(frame, env) {
  const { OX, OY } = frame,
    look = SeasonLogic.look(env.season),
    P = (x, y, z = 0) => [OX + (x - y) * TW, OY + (x + y) * TH - z],
    C = seasonC((c, s = 0) => night(s ? mix(c, SNOW, env.snow * s) : c, env.df), look),
    // Lying snow (web/island-art-snow.js): its own colours, dimmed less than the grass after dark.
    depth = SnowLogic.depth(env.snow),
    S = c => SnowLogic.night(c, env.df);
  return { P, C, look, depth, S };
}

// The colour function of the Christmas event's outdoor pieces under daylight df: they keep more of their colour after
// dark than the lawn does.
export const eventTone = df => c => night(c, 1 - (1 - df) * 0.55);
// The cathedral and the statue are dressed in full from the event's first day (D1): their top dressing level.
export const DRESSED = 3;

// The island as one image the size of the scene canvas. The land (underside, lawn, lake, mountain) is painted first on
// its own canvas so it can be ringed with the 1 px outline; the pool at the mountain's foot, the stepping stones,
// lotus, paths and low decor (rocks, mushrooms, flowers) go on top. Whatever stands up off the lawn is left to
// renderProps. Moving water, falls and lamp light are drawn every frame over this image.
export function renderIsland(island, frame, k, env) {
  const { LW, LH, OX, OY } = frame;
  const canvas = () => {
    const c = document.createElement('canvas');
    c.width = Math.round(LW * k);
    c.height = Math.round(LH * k);
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    return [c, g];
  };
  const [cv, ctx] = canvas(),
    [land, lctx] = canvas();
  const { P, C, look, depth, S } = bakeTools(frame, env),
    frozen = look.frozen;
  const lp = painter(lctx, P),
    pt = painter(ctx, P);
  // (each lake, mountain, fall and pavilion of the island's lists, web/island-scenery.js)
  const has = (x, y) => island.cells.has(x + ',' + y),
    falls = IslandScenery.of(island).falls,
    mountains = IslandScenery.of(island).mountains;
  drawUnderside(lp, P, C, island, frame);
  // checker grass on every tile (the water is painted over it), the soil layer and the grass lip along the shore; under
  // a fall's lip only the soil
  for (const c of island.list) {
    const { x, y } = c,
      grass = (x + y) % 2 ? '#5eae4a' : '#5aa847';
    lp.poly(
      [P(x, y, 0), P(x + 1, y, 0), P(x + 1, y + 1, 0), P(x, y + 1, 0)],
      depth ? snowTile(S, C(grass), x, y, depth) : C(grass, 0.85),
    );
    if (!has(x, y + 1)) shoreFace(lp, P, C, x, y, 'y', IslandScenery.fallAt(falls, x, y));
    // (a flipped falls pours over the +x side: GĐ5 Q16)
    if (!has(x + 1, y)) shoreFace(lp, P, C, x, y, 'x', IslandScenery.fallAt(falls, x, y, 1));
  }
  // snow that lies: over the lawn and hanging over the edge (the water and the mountain are painted over it)
  if (depth) {
    drawSnowLawn(lp, P, S, C, island, env.block, depth);
    drawSnowEdge(lp, P, S, island, depth, falls);
  }
  drawWater(lp, P, C, island, frame, frozen);
  for (let i = 0; i < mountains.length; i++) drawMountain(lp, P, C, mountains[i], env.snow);
  // The 1 px outline: the land's silhouette pushed out a pixel each way and filled with the outline colour, straight
  // onto the still empty island image, then the land itself on top, so only the ring outside it shows.
  {
    const o = Math.max(1, Math.round(k));
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const [dx, dy] of [
      [o, 0],
      [-o, 0],
      [0, o],
      [0, -o],
    ])
      ctx.drawImage(land, dx, dy);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = C(OUTLINE);
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(land, 0, 0);
    ctx.restore();
    land.width = land.height = 0; // let the browser drop it now rather than at the next collection
  }
  if (depth) drawIcicles(ctx, P, S, island, depth);
  // the small pool the mountain fall drops into, in its stone rim, against the rock of the gap
  for (let i = 0; i < mountains.length; i++) drawPool(pt, P, C, mountains[i], frozen);
  drawLakeDecor(pt, P, C, island, frozen);
  // Garden paths (SkyLogic.lawnPaths): a faint worn strip in the grass where feet go, and flat stepping stones on it
  // that sit 1 px proud of the grass.
  if (island.paths) {
    // The worn strip is stroked in the ground plane: with the iso projection as the canvas transform a round-capped
    // line becomes a band lying on the lawn, joins and ends included.
    ctx.save();
    ctx.setTransform(k * TW, k * TH, -k * TW, k * TH, k * OX, k * OY);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.62;
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = C('#a8955a', 0.6);
    for (const l of island.paths.strips) {
      ctx.beginPath();
      l.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    ctx.restore();
    for (const st of island.paths.stones) {
      const top = C(hash(st.x * 5, st.y * 5, 11) > 0.5 ? '#c9c3b8' : '#bdb6aa', 0.55);
      pt.poly(
        st.outline.map(([x, y]) => P(x, y, 0)),
        mix(top, '#000000', 0.32),
      );
      pt.poly(
        st.outline.map(([x, y]) => P(x, y, 1)),
        top,
      );
    }
  }
  // The shell's still part (web/shell-paint-bake.js: the floors, the paths of tiles, the raised floors' faces), when
  // the office gives it (env.shell): on the land, under the low decor.
  if (env.shell) env.shell(ctx, P);
  // The low decor, back to front: rocks, mushrooms and flowers lie under anyone walking past. A season with fewer
  // flowers (look.flowers below 1) keeps that share of them; spring adds more over the open lawn.
  // (on the user's own island a flower the season hides shows as a bud, under snow in winter: drawLawnFlower)
  const own = !!(env.block && env.block.own),
    flower = d => drawLawnFlower(ctx, P, C, d, look, own, depth, S);
  const LOW = {
    rock: d => drawLow(ctx, P, C, d),
    mushroom: d => drawLow(ctx, P, C, d),
    flower,
  };
  for (const d of island.decor) if (LOW[d.kind]) LOW[d.kind](d);
  if (env.block) drawSeasonFlowers(ctx, P, C, island, env.block.W, env.block.H, look, own ? env.block.floor : null);
  return cv;
}

// One rock or mushroom of the lawn's low decor (renderIsland's loop), on its shape cell (ItemPaint.shape: a moved
// one keeps the shape of the cell it came from, spec §3.3).
export function drawLow(ctx, P, C, d) {
  const [e, Q] = ItemPaint.shape(d, P);
  (d.kind === 'rock' ? drawRock : drawMushroom)(painter(ctx, Q), Q, C, e);
}

// Where winter's snowmen stand by themselves on an island laid round `block` (web/office-draw.js blockOf): none on the
// user's own, whose snowmen are the items placed (event.snowman, drawn by their painter: R6, PO 2026-11-25); on any
// other (the untouched default), round the block W x H from the origin, as ever.
export const snowmenOf = (island, block) => (block.own ? [] : SeasonIsland.snowmanTiles(island, block.W, block.H));

// Everything that stands up off the lawn, each baked into its own small sprite at the island image's resolution and
// light: [{ x, y, z, img, dx, dy, lamp, lantern }]. (x, y) is its tile, z its depth among the scene's sorted sprites
// (x + y of the point that decides what it hides), dx, dy where the sprite goes in canvas px, lamp the lamp's index or
// -1, lantern true for a pavilion (pav its index in ISLAND.pavilions). The island's trees, in the look's variant
// (tree.island), are marked tree: true, so the office can draw the look's holiday tree (tree.holiday) in place of the
// few by it (web/office-draw.js); in winter the snowmen stand among them (snowmenOf: the default's alone).
// Someone behind a lamp post, a bush, the bench, a tree, a snowman or the pavilion is hidden by it.
export function renderProps(island, frame, k, env) {
  const { P, C, depth, S } = bakeTools(frame, env),
    out = [];
  // ext: [left, up, right, down] px round the point (x + 0.5, y + 0.5) on the lawn
  // (snowy: lying snow settles on its top; the snowmen are snow already)
  const add = (x, y, z, ext, draw, lamp = -1, snowy = true) => {
    const [ax, ay] = P(x + 0.5, y + 0.5, 0),
      dx = Math.floor((ax - ext[0]) * k),
      dy = Math.floor((ay - ext[1]) * k),
      img = document.createElement('canvas');
    img.width = Math.ceil((ax + ext[2]) * k) - dx;
    img.height = Math.ceil((ay + ext[3]) * k) - dy;
    const g = img.getContext('2d');
    g.setTransform(k, 0, 0, k, -dx, -dy);
    draw(painter(g, P), g);
    if (snowy) snowOnTop(img, k, S, depth);
    out.push({ x, y, z, img, dx, dy, lamp });
  };
  const { rest } = island,
    pavilions = IslandScenery.of(island).pavilions;
  // each pavilion stands in its lake on its pillar; its lantern glows right after it is drawn (web/office-draw-walk.js)
  pavilions.forEach((pav, i) => {
    const { x, y } = pav.pillar;
    add(x, y, x + y + 1, PAVILION_EXT, pt => drawPavilion(pt, P, C, pav));
    out[out.length - 1].lantern = true;
    out[out.length - 1].pav = i;
  });
  island.lamps.forEach((l, i) => add(l.x, l.y, l.x + l.y + 1, [9, 25, 8, 3], pt => drawLamp(pt, P, C, island, l), i));
  // the rest corner's bench (none on an island without a bench); flipped (f), its mirror image round its cell's column
  // in its own image (its box is as wide either side: GĐ5 Q15)
  const b = rest.bench;
  if (b)
    add(b.x, b.y, b.x + b.y + 1, [13, 15, 13, 8], (pt, g) =>
      b.f ? ItemPaint.mirror(g, P(b.x, b.y, 0)[0], () => drawBench(pt, P, C, b)) : drawBench(pt, P, C, b),
    );
  // Every bush and tree wears the look's variant of its label (env.look, web/theme.js), drawn by its painter
  // (web/paint.js): under the Christmas event holly and firs, the firs lightly snowed (they bring their own snow).
  // Holly lays its own small snow cap (bushSnowOnTop, web/island-art.js).
  const lk = env.look,
    bushSnow = bushSnowOnTop(lk.of('bush')),
    snow = { S, depth },
    bush = Paint.painter('bush', lk.of('bush')),
    tree = lk.of('tree.island'),
    paintTree = Paint.painter('tree.island', tree);
  // each on its shape cell (ItemPaint.shape): a moved one keeps the shape of the cell it came from (spec §3.3)
  const shaped = (d, draw) => pt => {
    const [e, Q] = ItemPaint.shape(d, P);
    draw(Q === P ? pt : painter(pt.ctx, Q), Q, e);
  };
  for (const d of island.decor)
    if (d.kind === 'bush')
      add(
        d.x,
        d.y,
        d.x + d.y + 0.5,
        [11, 15, 11, 4],
        shaped(d, (pt, Q, e) => bush(pt, Q, C, e, snow)),
        -1,
        bushSnow,
      );
  for (const d of island.decor)
    if (d.kind === 'tree') {
      add(
        d.x,
        d.y,
        d.x + d.y + 0.5,
        TREE_EXT,
        shaped(d, (pt, Q, e) => paintTree(pt, Q, C, e)),
        -1,
        tree !== 'fir',
      );
      out[out.length - 1].tree = true;
    }
  if (lk.extras.has('snowman.lawn') && env.block)
    for (const m of snowmenOf(island, env.block))
      add(m.x, m.y, m.x + m.y + 0.5, SNOWMAN_EXT, pt => drawSnowman(pt, P, C, m), -1, false);
  // The look's outdoor extras (the Christmas event's): they keep more of their colour after dark than the lawn. The
  // candy canes, and the cathedral with the statue before it where the back lawn is free, fully dressed (D1). The
  // user's own church stands where its item does all year: bare (BARE) while the look has none of it.
  const ch = env.church,
    mine = !!(ch && ch.own),
    cath = lk.extras.has('cathedral'),
    lady = lk.extras.has('ourlady');
  if (mine || (env.block && (lk.extras.has('cane') || cath || lady))) {
    const T = eventTone(env.df),
      lm = ch === false ? null : mine ? ch.site : EventLandmark.site(island, env.block);
    if (env.block && lk.extras.has('cane'))
      for (const l of island.lamps) add(l.x, l.y, l.x + l.y + 1.3, CANE_EXT, pt => drawCandyCane(pt, P, T, l));
    if (lm && (mine || cath)) {
      const [cx, cy] = lm.at,
        level = cath ? DRESSED : BARE;
      add(cx, cy, lm.z, CATHEDRAL_EXT, pt => drawCathedral(pt, P, T, S, depth, level, lm.at), -1, false);
    }
    if (lm && (mine || lady)) {
      const [lx, ly] = lm.lady,
        level = lady ? DRESSED : BARE;
      add(lx, ly, lm.ladyZ, LADY_EXT, pt => drawOurLady(pt, P, T, S, depth, level, lm.lady), -1, false);
    }
  }
  return out;
}
