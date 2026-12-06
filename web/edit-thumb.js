// The builder's pictures of the pieces (the inventory's cells, the item panel): each painted once by the piece's own
// painter (ItemPaint through office-draw-paint.js painted(), as the overlay's ghost and the /assets page draw it) into
// a small canvas in the day's light, kept as a data URL per (def, shape tile, colours, look, device scale); never per
// frame or per pointer move.
//   EditThumb.of(host, def, s, c)  the picture's URL (s the shape tile, c the colour choice: an item's own), or null
//                     (no document, no painter)
//   EditThumb.batch(host, defs)  the pictures of defs (no shape tile, no colours: the inventory's cards) not kept yet,
//                     painted in one withBuilt (D11: two adopts for a tab, not two per card); then `of` finds them
//   EditThumb.W, EditThumb.H       its size in CSS px
//   EditThumb.card(def, s)  what a card paints: { it, box } (the piece at the origin, the box round its art); the
//                     falls' from its lip on the scene island (D12)
//   EditThumb.standIn(def)  whether the builder's ghost of def must be this stand-in: a block that draws the scene's
//                     own one (the restroom, the smoking corner, the kennels) on an island that has none (always, for
//                     the first one: the restroom and the smoking corner are one each)
//   EditThumb.sprite(host, def, r, rk)  that ghost's picture: the piece turned r (0..3) painted once with the default
//                     island the scene (as the cards), at the overlay's scale rk in the light of the moment
//                     (host.theme), into a canvas of its own: { cv, x0, y0, w, h } (the box round the art's origin,
//                     scene px), or null. Kept per (def, r, rk, light step, look): made once, never per pointer move
//                     (GĐ3 Task 15b review I2)
// The box round the art: its footprint and its height, or the top of where it hangs (def.mount) when higher (the
// clock: hung 33 to 51 px up, 18 high).
// A lake's or a mountain's card is its definition's picture (web/scenery-ghost.js: its stamp on a small land, the
// bake's own drawing), made once per light and scale, scaled to fit the card.
// The church is drawn by its one painter (web/item-paint-church.js, C8), as /assets draws it: dressed while the look
// has the cathedral. Every picture is painted with the default island the scene (SceneLayout.withBuilt of
// defaultBuilt, as /assets's scene is): the painters of today's pieces (the restroom, the smoking corner, the kennels,
// the igloo, the stairs) draw the scene's own one, and an island with none of them (a blank one) would give an empty
// card (GĐ3 Task 15b). Two adopts per picture made (per tab of the inventory: batch), never per frame.
import { Catalog } from './catalog.js';
import { mountSide } from './mount-side.js';
import { ItemPaint } from './item-paint.js';
import './item-paint-church.js';
// (the falls' painter, for its card and its ghost: the builder's own page has it since GĐ4b Task 5)
import './item-paint-scene.js';
import { painted } from './office-draw-paint.js';
import { DOG_HOUSES, ISLAND, P, SMOKE, THEMES, WC } from './office-scene.js';
import { IslandScenery } from './island-scenery.js';
import { SkyLogic } from './sky-logic.js';
import { officeG } from './office-util.js';
import { SceneLayout } from './scene-layout.js';
import { SceneryGhost } from './scenery-ghost.js';

const W = 64,
  H = 44;

const THUMBS = new Map(); // key -> { look, k, url }
const NO_HOSTS = new Map();
const scaleNow = () =>
  Math.max(1, Math.min(3, Math.round((typeof window !== 'undefined' && window.devicePixelRatio) || 1)));
const keyOf = (def, s, c) => def.id + (s ? '|' + s[0] + ',' + s[1] : '|') + (c && c.length ? '|' + c.join(',') : '');
// the picture kept for (def, s, c) in this look and device scale, else undefined
function kept(def, s, c, look, k) {
  const had = THUMBS.get(keyOf(def, s, c));
  return had && had.look === look && had.k === k ? had.url : undefined;
}
// painted (the default island the scene already) and kept; a painter that throws gives no picture
function make(host, def, s, c, look, k) {
  let url = null;
  try {
    url = paint(host, def, s, c, k);
  } catch (e) {
    url = null;
  }
  THUMBS.set(keyOf(def, s, c), { look, k, url });
  return url;
}
function of(host, def, s = null, c = null) {
  if (!host || typeof document === 'undefined') return null;
  const k = scaleNow(),
    look = host.look || null,
    had = kept(def, s, c, look, k);
  if (had !== undefined) return had;
  try {
    return SceneLayout.withBuilt(SceneLayout.defaultBuilt(), () => make(host, def, s, c, look, k));
  } catch (e) {
    THUMBS.set(keyOf(def, s, c), { look, k, url: null });
    return null;
  }
}
// The pictures of a list shown at once (the inventory's tab, D11): every one not kept yet painted in one withBuilt
// (two adopts for the whole list, not two per picture). How many were painted.
function batch(host, defs) {
  if (!host || typeof document === 'undefined') return 0;
  const k = scaleNow(),
    look = host.look || null,
    miss = defs.filter(def => kept(def, null, null, look, k) === undefined);
  if (!miss.length) return 0;
  try {
    SceneLayout.withBuilt(SceneLayout.defaultBuilt(), () => {
      for (const def of miss) make(host, def, null, null, look, k);
    });
  } catch (e) {
    for (const def of miss)
      if (kept(def, null, null, look, k) === undefined) THUMBS.set(keyOf(def), { look, k, url: null });
  }
  return miss.length;
}
// The art's box round its origin (the anchor cell's top corner), from the footprint and the height (or the mount's
// top), in scene px; the falls' sheet hangs from its cell's front lip down past the island (the ghost's cell is no
// lip: 10 px deep, then SkyLogic.WATERFALL_LEN 140, web/island-life-water.js fallSheet; its card's is: below).
const HANG = Object.freeze({ 'scenery.falls': Object.freeze([-18, 2, 4, 168]) });
function boxOf(def, r) {
  const hb = HANG[def.id];
  // (a falls turned once pours east: its box is its mirror, GĐ5 Q15)
  if (hb) return r & 1 && def.flip === 'mirror' ? [-hb[1], -hb[0], hb[2], hb[3]] : hb;
  const { w, h: d } = Catalog.footprint(def, r),
    oh = (def.overhang || 0) * 16,
    top = Math.max(def.height || 12, def.mount ? def.mount[1] : 0);
  return [-d * 16 - oh - 2, w * 16 + oh + 2, -Math.round(top * 1.2) - 6, (w + d) * 8 + 2];
}
// A sliver of a piece (D12: the glass ledges, half a px thick, nearly invisible at the card's scale): drawn about
// three times as large (THIN_K x the footprint box's scale; its ends may pass the card's) about the box round its art
// alone (along its wall, mountSide, at the height it hangs), on a dark card, painted THIN_COATS times over so the
// faint glass (30% alpha) reads (GĐ4b D13).
const THIN = new Set(['wall.ledges']),
  THIN_K = 3,
  THIN_COATS = 3,
  THIN_BG = '#141a26',
  THIN_NUDGE = Object.freeze([1 / 32, 1 / 32]);
const thinBase = def => {
  const [x0, x1, y0, y1] = boxOf(def, 0);
  return Math.min(W / (x1 - x0), H / (y1 - y0), 2);
};
function tightOf(def) {
  const { w } = Catalog.footprint(def, false),
    [lo, hi] = def.mount || [0, def.height || 12],
    y0 = -hi - 3,
    y1 = w * 8 - lo + 3;
  return mountSide(def.id) === 'w' ? [-w * 16 - 2, 2, y0, y1] : [-2, w * 16 + 2, y0, y1];
}
// a lake's or a mountain's picture (SceneryGhost.sprite at the card's scale) fitted to the card
function sceneryCard(host, def, k) {
  const env = host.env || {},
    spr = SceneryGhost.sprite(def, { df: 1, season: env.season, snow: 0 }, k);
  if (!spr) return null;
  const cv = document.createElement('canvas');
  cv.width = W * k;
  cv.height = H * k;
  const ctx = cv.getContext('2d'),
    sc = Math.min(W / spr.w, H / spr.h) * k;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(spr.cv, (W * k - spr.w * sc) / 2, (H * k - spr.h * sc) / 2, spr.w * sc, spr.h * sc);
  return cv.toDataURL();
}
// What a card paints (D12, GĐ5 Task 11): the piece at the origin and the box round its art. The falls' card pours
// from the lip of the scene island's own falls (its shape tile s: fallSheet takes that cell's depth), as long as the
// island's falls there, its box round that sheet; with none on the island, the ghost's 10 px lip.
function card(def, s = null) {
  const it = { id: '', d: def.id, x: 0, y: 0 };
  if (s) it.s = s;
  if (def.id !== 'scenery.falls' || s) return { it, box: boxOf(def, 0) };
  const fl = IslandScenery.of(ISLAND).falls[0],
    depth = fl && ISLAND.depth.get(fl.x + ',' + fl.y);
  if (!fl || !depth) return { it, box: boxOf(def, 0) };
  it.s = [fl.x, fl.y];
  const [x0, x1, y0] = HANG[def.id];
  return { it, box: [x0, x1, y0, Math.ceil(depth + SkyLogic.WATERFALL_LEN) + 18] };
}
// scaled to fit the card
function paint(host, def, s, c, k) {
  if (SceneryGhost.has(def)) return sceneryCard(host, def, k);
  const { it, box } = card(def, s);
  if (c && c.length) it.c = c;
  // a sliver: half a px lower, where the painter's rounded corners give each ledge its 1 px (at 0 the second rounds
  // to nothing)
  if (THIN.has(def.id)) it.nudge = THIN_NUDGE;
  const p = painted({ it, def }, NO_HOSTS, ItemPaint.get(def.id));
  if (!p) return null;
  const cv = document.createElement('canvas');
  cv.width = W * k;
  cv.height = H * k;
  const ctx = cv.getContext('2d'),
    thin = THIN.has(def.id),
    [x0, x1, y0, y1] = thin ? tightOf(def) : box,
    fit = Math.min(W / (x1 - x0), H / (y1 - y0)),
    sc = (thin ? THIN_K * thinBase(def) : Math.min(fit, 2)) * k,
    dx = (W * k - (x1 - x0) * sc) / 2,
    dy = (H * k - (y1 - y0) * sc) / 2;
  ctx.imageSmoothingEnabled = false;
  if (thin) {
    // a dark card under it: the pale glass shows
    ctx.fillStyle = THIN_BG;
    ctx.fillRect(0, 0, cv.width, cv.height);
  }
  ctx.setTransform(sc, 0, 0, sc, dx - (x0 + p.ox) * sc, dy - (y0 + p.oy) * sc);
  const G = officeG(ctx, P, THEMES.day);
  G.t = 0;
  G.df = 1;
  G.look = host.look;
  G.cold = false;
  for (let n = thin ? THIN_COATS : 1; n > 0; n--) p.draw(G, host);
  return cv.toDataURL();
}

// ---- the ghost's stand-in ----
const STAND_IN = {
  'block.restroom': () => !!WC.none,
  'block.smoking': () => SMOKE.x === null,
  'block.kennel': () => !DOG_HOUSES.length,
};
const standIn = def => !!STAND_IN[def.id] && STAND_IN[def.id]();
const SPRITES = new Map(); // key -> { look, s }
function sprite(host, def, r, rk) {
  if (!host || typeof document === 'undefined') return null;
  const th = host.theme || THEMES.day,
    df = th._day != null ? th._day : 1,
    key = def.id + '|' + (r | 0) + '|' + rk + '|' + Math.round(df * 10),
    look = host.look || null,
    had = SPRITES.get(key);
  if (had && had.look === look) return had.s;
  let out = null;
  try {
    out = SceneLayout.withBuilt(SceneLayout.defaultBuilt(), () => {
      const p = painted({ it: { id: '', d: def.id, x: 0, y: 0, r: r | 0 }, def }, NO_HOSTS, ItemPaint.get(def.id));
      if (!p) return null;
      const [x0, x1, y0, y1] = boxOf(def, r | 0),
        cv = document.createElement('canvas');
      cv.width = Math.ceil((x1 - x0) * rk);
      cv.height = Math.ceil((y1 - y0) * rk);
      const ctx = cv.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.setTransform(rk, 0, 0, rk, -(x0 + p.ox) * rk, -(y0 + p.oy) * rk);
      const G = officeG(ctx, P, th);
      G.th = th;
      G.t = 0;
      G.df = df;
      G.look = look;
      G.cold = false;
      p.draw(G, host);
      return { cv, x0, y0, w: x1 - x0, h: y1 - y0 };
    });
  } catch (e) {
    out = null;
  }
  SPRITES.set(key, { look, s: out });
  return out;
}

export const EditThumb = { of, batch, standIn, sprite, card, W, H };
