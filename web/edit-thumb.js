// The builder's pictures of the pieces (the inventory's cells, the item panel): each painted once by the piece's own
// painter (ItemPaint through office-draw-paint.js painted(), as the overlay's ghost and the /assets page draw it) into
// a small canvas in the day's light, kept as a data URL per (def, shape tile, colours, look, device scale); never per
// frame or per pointer move.
//   EditThumb.of(host, def, s, c)  the picture's URL (s the shape tile, c the colour choice: an item's own), or null
//                     (no document, no painter)
//   EditThumb.W, EditThumb.H       its size in CSS px
//   EditThumb.standIn(def)  whether the builder's ghost of def must be this stand-in: a block that draws the scene's
//                     own one (the restroom, the smoking corner, the kennels) on an island that has none (always, for
//                     the first one: the restroom and the smoking corner are one each)
//   EditThumb.sprite(host, def, f, rk)  that ghost's picture: the piece painted once with the default island the scene
//                     (as the cards), at the overlay's scale rk in the light of the moment (host.theme), into a canvas
//                     of its own: { cv, x0, y0, w, h } (the box round the art's origin, scene px), or null. Kept per
//                     (def, flip, rk, light step, look): made once, never per pointer move (GĐ3 Task 15b review I2)
// The box round the art: its footprint and its height, or the top of where it hangs (def.mount) when higher (the
// clock: hung 33 to 51 px up, 18 high).
// The church is drawn by its one painter (web/item-paint-church.js, C8), as /assets draws it: dressed while the look
// has the cathedral. Every picture is painted with the default island the scene (SceneLayout.withBuilt of
// defaultBuilt, as /assets's scene is): the painters of today's pieces (the restroom, the smoking corner, the kennels,
// the igloo, the stairs) draw the scene's own one, and an island with none of them (a blank one) would give an empty
// card (GĐ3 Task 15b). Two adopts per picture made, never per frame.
import { Catalog } from './catalog.js';
import { ItemPaint } from './item-paint.js';
import './item-paint-church.js';
import { painted } from './office-draw-paint.js';
import { DOG_HOUSES, P, SMOKE, THEMES, WC } from './office-scene.js';
import { officeG } from './office-util.js';
import { SceneLayout } from './scene-layout.js';

const W = 64,
  H = 44;

const THUMBS = new Map(); // key -> { look, k, url }
const NO_HOSTS = new Map();
function of(host, def, s = null, c = null) {
  if (!host || typeof document === 'undefined') return null;
  const k = Math.max(1, Math.min(3, Math.round((typeof window !== 'undefined' && window.devicePixelRatio) || 1))),
    look = host.look || null,
    key = def.id + (s ? '|' + s[0] + ',' + s[1] : '|') + (c && c.length ? '|' + c.join(',') : ''),
    had = THUMBS.get(key);
  if (had && had.look === look && had.k === k) return had.url;
  let url = null;
  try {
    url = SceneLayout.withBuilt(SceneLayout.defaultBuilt(), () => paint(host, def, s, c, k));
  } catch (e) {
    url = null;
  }
  THUMBS.set(key, { look, k, url });
  return url;
}
// The art's box round its origin (the anchor cell's top corner), from the footprint and the height (or the mount's
// top), in scene px.
function boxOf(def, f) {
  const { w, h: d } = Catalog.footprint(def, !!f),
    oh = (def.overhang || 0) * 16,
    top = Math.max(def.height || 12, def.mount ? def.mount[1] : 0);
  return [-d * 16 - oh - 2, w * 16 + oh + 2, -Math.round(top * 1.2) - 6, (w + d) * 8 + 2];
}
// scaled to fit the card
function paint(host, def, s, c, k) {
  const it = { id: '', d: def.id, x: 0, y: 0 };
  if (s) it.s = s;
  if (c && c.length) it.c = c;
  const p = painted({ it, def }, NO_HOSTS, ItemPaint.get(def.id));
  if (!p) return null;
  const cv = document.createElement('canvas');
  cv.width = W * k;
  cv.height = H * k;
  const ctx = cv.getContext('2d'),
    [x0, x1, y0, y1] = boxOf(def, false),
    sc = Math.min(W / (x1 - x0), H / (y1 - y0), 2) * k,
    dx = (W * k - (x1 - x0) * sc) / 2,
    dy = (H * k - (y1 - y0) * sc) / 2;
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(sc, 0, 0, sc, dx - (x0 + p.ox) * sc, dy - (y0 + p.oy) * sc);
  const G = officeG(ctx, P, THEMES.day);
  G.t = 0;
  G.df = 1;
  G.look = host.look;
  G.cold = false;
  p.draw(G, host);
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
function sprite(host, def, f, rk) {
  if (!host || typeof document === 'undefined') return null;
  const th = host.theme || THEMES.day,
    df = th._day != null ? th._day : 1,
    key = def.id + '|' + (f ? 1 : 0) + '|' + rk + '|' + Math.round(df * 10),
    look = host.look || null,
    had = SPRITES.get(key);
  if (had && had.look === look) return had.s;
  let out = null;
  try {
    out = SceneLayout.withBuilt(SceneLayout.defaultBuilt(), () => {
      const p = painted({ it: { id: '', d: def.id, x: 0, y: 0, f: f ? 1 : 0 }, def }, NO_HOSTS, ItemPaint.get(def.id));
      if (!p) return null;
      const [x0, x1, y0, y1] = boxOf(def, f),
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

export const EditThumb = { of, standIn, sprite, W, H };
