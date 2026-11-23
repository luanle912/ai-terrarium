// Where a path's tile or a flower may lie on each island size (GĐ4a fix wave, after 316bbc4's surface.land): the
// land's own cells, not the water (the lake, the mountain's pool), not the mountain, not a big scenery piece's cell
// (the lake, the mountain and the falls stand at their anchors, BuildLand.anchors). The same cells the rules' ctx
// marks bad 1–3 (web/layout-rules-shell.js offLand); the shore is land. Pure (the server's LayoutMigrate loads it).
//   LayoutLand.off(size)(x, y)  true when (x, y) is not such land on that size's island; made once per size from
//                               IslandLand.landOf(size): a byte a cell over the land's box, nothing made per call
//   LayoutLand.clean(doc)       doc without its paths' tiles (k 'tiles') and flowers off the land of doc.size: a run
//                               cut round them (a later piece of a cut run takes a fresh id, nextId moved on); the
//                               same doc when none is off, or its size or lists are not ones to read; an entry past
//                               the schema's bounds is left for LayoutSchema to refuse
import { IslandLand } from './island-land.js';
import { BuildLand } from './build-land.js';
import { Catalog } from './catalog.js';
import './catalog-scenery.js';
import { LayoutSchema } from './layout-schema.js';

const { CELL, RUN } = LayoutSchema.LIMITS;
// Each size's free land as one byte a cell over the land's box (1 free), made once.
const OFF = new Map();
function off(size) {
  let f = OFF.get(size);
  if (f) return f;
  const I = IslandLand.landOf(size),
    { minX, maxX, minY, maxY } = I.bounds,
    w = maxX - minX,
    h = maxY - minY,
    free = new Uint8Array(w * h),
    at = (x, y) => (x < minX || y < minY || x >= maxX || y >= maxY ? -1 : (y - minY) * w + (x - minX));
  for (const c of I.list) free[at(c.x, c.y)] = 1;
  const clear = (x, y) => {
    const i = at(x, y);
    if (i >= 0) free[i] = 0;
  };
  for (const cells of [I.pond.cells, I.mountain.pool.cells, I.mountain.cells])
    for (const k of cells) {
      const j = k.indexOf(',');
      clear(+k.slice(0, j), +k.slice(j + 1));
    }
  for (const [d, [x, y]] of Object.entries(BuildLand.anchors(I))) {
    const def = Catalog.get(d);
    if (def && def.layer === 'scenery') for (const [dx, dy] of Catalog.footprint(def, 0).cells) clear(x + dx, y + dy);
  }
  f = (x, y) => {
    const i = at(x, y);
    return i < 0 || free[i] === 0;
  };
  OFF.set(size, f);
  return f;
}

const SIZES = new Set(['s', 'm', 'l']);
const isInt = Number.isInteger;
function clean(doc) {
  if (!doc || !SIZES.has(doc.size)) return doc;
  const paths = Array.isArray(doc.paths) ? doc.paths : [],
    cover = Array.isArray(doc.cover) ? doc.cover : [];
  // (only what the schema takes: a run or a cell past its bounds is left as it is, for LayoutSchema to refuse, and no
  // loop here is longer than RUN)
  const inside = v => isInt(v) && Math.abs(v) <= CELL,
    tiles = p =>
      p &&
      p.k === 'tiles' &&
      inside(p.x) &&
      inside(p.y) &&
      isInt(p.n) &&
      p.n >= 1 &&
      p.n <= RUN &&
      inside(p.x + p.n - 1),
    flower = c => c && inside(c.x) && inside(c.y);
  if (!paths.some(tiles) && !cover.length) return doc;
  const out = off(doc.size);
  const bad = p => {
    for (let x = p.x; x < p.x + p.n; x++) if (out(x, p.y)) return true;
    return false;
  };
  const cut = paths.some(p => tiles(p) && bad(p)),
    gone = cover.some(c => flower(c) && out(c.x, c.y));
  if (!cut && !gone) return doc;
  const res = { ...doc };
  if (gone) res.cover = cover.filter(c => !(flower(c) && out(c.x, c.y)));
  if (cut) {
    const taken = new Set();
    for (const list of [doc.items, doc.paths]) if (Array.isArray(list)) for (const e of list) e && taken.add(e.id);
    let next = isInt(doc.nextId) ? doc.nextId : 1;
    const fresh = () => {
      while (taken.has('i' + next)) next++;
      taken.add('i' + next);
      return 'i' + next++;
    };
    const kept = [];
    for (const p of paths) {
      if (!tiles(p) || !bad(p)) {
        kept.push(p);
        continue;
      }
      let first = true;
      for (let x = p.x; x < p.x + p.n; ) {
        if (out(x, p.y)) {
          x++;
          continue;
        }
        let n = 0;
        while (x + n < p.x + p.n && !out(x + n, p.y)) n++;
        kept.push({ ...p, id: first ? p.id : fresh(), x, n });
        first = false;
        x += n;
      }
    }
    res.paths = kept;
    if (isInt(doc.nextId) || next !== 1) res.nextId = next;
  }
  return res;
}

export const LayoutLand = { off, clean };
