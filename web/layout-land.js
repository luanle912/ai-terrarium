// Where a path's tile or a flower may lie on each island size (GĐ4a fix wave, after 316bbc4's surface.land): the
// land's own cells, not the water (the lakes, the mountains' pools), not the mountains or their shadows (but the
// cells people still walk: SceneryStamp's clear), not a big scenery piece's cell. Since GĐ4b Task 3 the scenery is
// the document's items (web/build-land.js), so what is off depends on the document: off(doc) reads its scenery
// items' stamps (web/scenery-stamp.js) over the bare land. The same cells the rules' ctx marks bad 1–3
// (web/layout-rules-shell.js offLand); the shore is land. Pure (the server's LayoutMigrate loads it).
//   LayoutLand.off(doc)(x, y)   true when (x, y) is not such land on doc's island with doc's scenery; the last few
//                               kept by the scenery they stand for (a byte a cell over the land's box, nothing made per
//                               call)
//   LayoutLand.off(size)(x, y)  the same for the bare land of that size ('s' | 'm' | 'l': no scenery at all; the medium
//                               island's lake and mountain are items too), made once per size
//   LayoutLand.clean(doc)       doc without its paths' tiles (k 'tiles') and flowers off the land of doc (off(doc)): a
//                               run cut round them (a later piece of a cut run takes a fresh id, nextId moved on); the
//                               same doc when none is off, or its size or lists are not ones to read; an entry past
//                               the schema's bounds is left for LayoutSchema to refuse
import { IslandLand } from './island-land.js';
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import './catalog-scenery.js';
import { LayoutSchema } from './layout-schema.js';
import { SceneryStamp } from './scenery-stamp.js';

const { CELL, RUN } = LayoutSchema.LIMITS;
// Each size's bare land as one byte a cell over the land's box (1 free), made once.
const BARE = new Map();
function bare(size) {
  let b = BARE.get(size);
  if (b) return b;
  const I = IslandLand.landOf(size),
    { minX, maxX, minY, maxY } = I.bounds,
    w = maxX - minX,
    h = maxY - minY,
    free = new Uint8Array(w * h),
    at = (x, y) => (x < minX || y < minY || x >= maxX || y >= maxY ? -1 : (y - minY) * w + (x - minX));
  for (const c of I.list) free[at(c.x, c.y)] = 1;
  b = { free, at, f: (x, y) => test(free, at(x, y)) };
  BARE.set(size, b);
  return b;
}
const test = (free, i) => i < 0 || free[i] === 0;
// a document's scenery items (the scenery layer's, standing on whole cells, not hidden), as a key
const isInt = Number.isInteger;
function sceneryOf(items) {
  const out = [];
  for (const it of Array.isArray(items) ? items : []) {
    const def = it && !it.hide && isInt(it.x) && isInt(it.y) && Catalog.get(it.d);
    if (def && def.layer === 'scenery') out.push({ it, def });
  }
  return out;
}
const KEPT = new Map(),
  KEEP = 8;
function off(arg) {
  const size = typeof arg === 'string' ? arg : arg && arg.size,
    b = bare(size);
  if (typeof arg === 'string') return b.f;
  const sc = sceneryOf(arg.items);
  if (!sc.length) return b.f;
  const key = size + sc.map(({ it, def }) => `|${def.id}@${it.x},${it.y},${Rot.of(it, def)}`).join('');
  let f = KEPT.get(key);
  if (f) return f;
  const free = b.free.slice(),
    clear = (x, y) => {
      const i = b.at(x, y);
      if (i >= 0) free[i] = 0;
    };
  for (const { it, def } of sc) {
    const S = SceneryStamp.of(def.id);
    for (const [dx, dy] of Catalog.footprint(def, Rot.of(it, def)).cells) clear(it.x + dx, it.y + dy);
    if (S && S.kind === 'mountain') for (const [dx, dy] of S.clear) clear(it.x + dx, it.y + dy);
  }
  f = (x, y) => test(free, b.at(x, y));
  if (KEPT.size >= KEEP) KEPT.delete(KEPT.keys().next().value);
  KEPT.set(key, f);
  return f;
}

const SIZES = new Set(['xs', 's', 'm', 'l']);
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
  const out = off(doc);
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
