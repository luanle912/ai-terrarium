// A kit put into a layout document (docs/specs/2026-12-09-island-presets-foundation-design.md §4; D11, contract v0.2:
// a kit is a group of pieces, no floor or wall). Pure.
//   LayoutStamp.add(doc, kit, dx, dy)  { doc, ids }: a new document with every piece of the kit in, each a new id
//                     (LayoutOpBase.freshId, from doc.nextId), a standing piece at its kit cell + (dx, dy), a piece
//                     on a host on that host's new id (its slot kept); ids the new ones in the kit's order. Over a
//                     piece's own max (Catalog.maxOf): LayoutOps.OpError limit.item, as a copy would be
//   LayoutStamp.near(doc, kit)  the offsets to try, nearest the island's middle first (square rings round the middle
//                     of the floors, or the island's, 18, 6, with none, less half the kit's box, out to RING), those
//                     toward the viewer before those behind
import { LayoutOpBase } from './layout-op-base.js';

const { freshId, takenIds, overMax } = LayoutOpBase;
const RING = 26;
const MIDDLE = [18, 6];

function add(doc, kit, dx, dy) {
  const taken = takenIds(doc),
    newId = new Map();
  let next = doc.nextId;
  for (const it of kit.items) {
    const [id, n] = freshId(doc, taken, next);
    next = n;
    newId.set(it.id, id);
  }
  const out = kit.items.map(it => {
    const cp = { ...structuredClone(it), id: newId.get(it.id) };
    if (it.on) cp.on = it.on.map(h => newId.get(h));
    if (it.x !== undefined) (cp.x = it.x + dx), (cp.y = it.y + dy);
    return cp;
  });
  overMax(
    doc,
    out.map(it => it.d),
  );
  return { doc: { ...doc, items: [...doc.items, ...out], nextId: next }, ids: out.map(it => it.id) };
}

function middle(doc) {
  const fl = doc.floors || [];
  if (!fl.length) return MIDDLE;
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;
  for (const f of fl) {
    x0 = Math.min(x0, f.x);
    x1 = Math.max(x1, f.x + f.n - 1);
    y0 = Math.min(y0, f.y);
    y1 = Math.max(y1, f.y);
  }
  return [Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2)];
}

// A spot behind the middle (north-west: smaller x + y) stands behind the building from where the island is seen, its
// walls over it: it counts BEHIND rings farther, so the spots toward the viewer come first at a like distance.
const BEHIND = 6;
function near(doc, kit) {
  const [mx, my] = middle(doc),
    ox = mx - Math.floor(kit.box[0] / 2),
    oy = my - Math.floor(kit.box[1] / 2),
    out = [];
  for (let dy = -RING; dy <= RING; dy++)
    for (let dx = -RING; dx <= RING; dx++) {
      const ring = Math.max(Math.abs(dx), Math.abs(dy));
      out.push({ at: [ox + dx, oy + dy], key: ring + (dx + dy < 0 ? BEHIND : 0) - (dx + dy) / 1000 });
    }
  return out.sort((a, b) => a.key - b.key).map(o => o.at);
}

export const LayoutStamp = { add, near };
