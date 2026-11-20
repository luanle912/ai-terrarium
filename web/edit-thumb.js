// The builder's pictures of the pieces (the inventory's cells, the item panel): each painted once by the piece's own
// painter (ItemPaint through office-draw-paint.js painted(), as the overlay's ghost and the /assets page draw it) into
// a small canvas in the day's light, kept as a data URL per (def, shape tile, colours, look, device scale); never per
// frame or per pointer move.
//   EditThumb.of(host, def, s, c)  the picture's URL (s the shape tile, c the colour choice: an item's own), or null
//                     (no document, no painter)
//   EditThumb.W, EditThumb.H       its size in CSS px
// The church: its catalogue painter lives with the scenery's (web/item-paint-scene.js), which only /assets loads (on
// the game page it would make the frame draw the lake, the mountain and the falls a second time), so the same drawing
// is done here for the picture alone, never registered: the landmark fully dressed round its site.
import { Catalog } from './catalog.js';
import { ItemPaint } from './item-paint.js';
import { EventLandmark } from './event-landmark.js';
import { drawCathedral } from './island-art-cathedral.js';
import { drawOurLady } from './island-art-cathedral-yard.js';
import { painter } from './island-art.js';
import { DRESSED, eventTone } from './sky-island.js';
import { painted } from './office-draw-paint.js';
import { P, PG, THEMES } from './office-scene.js';
import { officeG } from './office-util.js';

const W = 64,
  H = 44;
const SITE = EventLandmark.SITE;
// web/item-paint-scene.js's block.church, for the picture only
function church(K, inst, t, st) {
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
}
const OWN = { 'block.church': church };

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
    url = paint(host, def, s, c, k);
  } catch (e) {
    url = null;
  }
  THUMBS.set(key, { look, k, url });
  return url;
}
// The art's box round its origin (the anchor cell's top corner), from the footprint and the height, scaled to fit.
function paint(host, def, s, c, k) {
  const it = { id: '', d: def.id, x: 0, y: 0 };
  if (s) it.s = s;
  if (c && c.length) it.c = c;
  const p = painted({ it, def }, NO_HOSTS, OWN[def.id] || ItemPaint.get(def.id));
  if (!p) return null;
  const cv = document.createElement('canvas');
  cv.width = W * k;
  cv.height = H * k;
  const ctx = cv.getContext('2d'),
    { w, h: d } = Catalog.footprint(def, false),
    oh = (def.overhang || 0) * 16,
    x0 = -d * 16 - oh - 2,
    x1 = w * 16 + oh + 2,
    y0 = -Math.round((def.height || 12) * 1.2) - 6,
    y1 = (w + d) * 8 + 2,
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

export const EditThumb = { of, W, H };
