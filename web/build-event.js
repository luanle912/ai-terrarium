// The event's pieces a build places itself, and what follows from where they stand (GĐ3 Task 12). Pure: no DOM, no
// canvas, no React; the server may load it.
// A document not the user's own (the default) gets the pieces the events on place themselves (LayoutDefault.eventItems:
// the big tree, the church) on their default spots. A document of that kind with floors, walls and items of its own (a
// town built as the default's, tests/town-layout.test.mjs) may hold something there: such a piece is left out (neither
// built nor drawn) and warns (event.blocked), so it never stands on a floor, across a wall or on another piece, where
// the draw order would close a ring.
//   BuildEvent.PIECES   the event's pieces' definitions: in a default reserved by name (EventLogic.TREE_CELLS, the
//                       church's walkOff), not by their masks; and what SceneLayout.stands asks about
//   BuildEvent.adds(docs, on, size)  the items the events on place themselves in the default
//                       (LayoutDefault.eventItems), on the medium island only (their spots are the medium's: none
//                       on 's' or 'l', GĐ4b D9); after the document's items `docs` ({ id, d }): those of a
//                       definition the document already has
//                       left out (a user's church wins over the default's); one whose id the document gives an item
//                       of another definition is added under a fresh id (its id with .2, .3, ...), so byId keeps
//                       both (LayoutBuild.eventAdds; scene-layout.js adds them so too, for a scene from elsewhere)
//   BuildEvent.fit(layout, adds, issues)  adds (LayoutBuild's eventAdds) less those with no room; for each of these an
//                       issue { code: 'event.blocked', id, d, cells (its box's), why }
//   BuildEvent.blocked(layout, it, def)  whether the piece at `it` has no room in `layout`: a cell of its box on a
//                       floor (one off the floor, for a piece of the floor's), a wall's edge on its box or inside it, a
//                       cell of a run of path tiles, or a cell of another item's box (one on an edge aside)
//   BuildEvent.gift(items, hidden, own, layout, free)  EventIdle's spot beside the big tree: its definition's 'gift'
//                       spot at the tree's item (standing, or kept hidden, so the spots stay the same whichever way
//                       the event turns; with none, in a medium default the default's own while it has room), else
//                       null (C10: no longer EventLogic.TREE_AT). The spot's cell lies out of the tree's box, in front
//                       of the presents (PO 01/12/2026); free(cell, from), when given, says whether a person may stand
//                       on that cell, come to it from the tree's cell `from`: when not, the nearest free cell beside
//                       the tree (one of the 4-neighbours of its box) takes the spot, the person standing in it as in
//                       the spot's own; none free, null. The default's tree (not own) keeps its spot as before, on its
//                       presents' cell ([1, 1], pt [1.3, 1.4]): its look is the PO's call
//   BuildEvent.foot(it)  [x, y] the big tree's foot, where its art stands: the middle of its trunk's column (its
//                       mask took the whole 2 x 2, PO 01/12/2026; the art stays where it was)
//   BuildEvent.trunk(it) the cells of its trunk's column, as keys (the runner keeps off them: office-draw-festive.js)
//   BuildEvent.TREE     the big tree's definition id; DEFAULT_GIFT the default's tree's gift spot ({ tile, pt })
//   BuildEvent.cover(it) the default's tree's drawing parts (relative rectangles, BuildOrder): its trunk's column, the
//                       presents' cells its walked holes, as before PO 01/12/2026
//   BuildEvent.lawn(items, own)  { tree, walk, church }: in a default the big tree's trunk cells (EventLogic.
//                       TREE_CELLS for the default's: the two in front stay walked, as before PO 01/12/2026) and the
//                       church's walkOff, which the build takes off the lawn by name; church the church's item
//                       standing (any document), whose roamOff the dogs keep off (C9)
//   BuildEvent.snowmen(built, on)  the untouched default's own snowmen (SeasonIsland.snowmanTiles, on the box of its
//                       build `built`) as snowman items on the same tiles in the same looks, while they show with `on`
//                       (winter or an event: the item's `when`), else []: what the default's Build base takes so they
//                       stay, the user's own, after Done (R6 fix round 1, as the event's pieces join it)
//   BuildEvent.reindeer(built, on)  the untouched default's own reindeer homes (EventCritters.homes on its build's
//                       CRITTER_PLACES) as reindeer items on the same cells while Christmas is on with `on` (the item's
//                       `when`), else []: what the default's Build base takes so its three stay after Done (PO 01/12)
//   BuildEvent.REINDEER  the reindeer item's definition id
import { Catalog } from './catalog.js';
import { LayoutDefault } from './layout-default.js';
import { EventLandmark } from './event-landmark.js';
import { SeasonIsland } from './season-island.js';
import { EventCritters } from './event-critters.js';
import { EventLogic } from './event-logic.js';

const TREE = 'event.big-tree',
  CHURCH = 'block.church',
  PIECES = new Set([TREE, CHURCH]);

const boxOf = (it, def) => {
  const { w, h } = Catalog.footprint(def, it.f);
  return [it.x, it.y, it.x + w, it.y + h];
};
const inBox = ([x0, y0, x1, y1], x, y) => x >= x0 && y >= y0 && x < x1 && y < y1;

function blocked(layout, it, def) {
  const b = boxOf(it, def),
    [x0, y0, x1, y1] = b,
    floor = def.ground === 'floor';
  // its cells on a floor (all of them for a piece of the floor's, none for any other)
  let on = 0;
  for (const r of layout.floors || [])
    if (r.y >= y0 && r.y < y1) on += Math.max(0, Math.min(x1, r.x + r.n) - Math.max(x0, r.x));
  if (floor ? on !== (x1 - x0) * (y1 - y0) : on > 0) return true;
  for (const w of layout.walls || []) {
    const [x, y, side] = w.e.split(','),
      n = w.n || 0;
    for (let k = 0; k < n; k++) {
      const cx = +x + (side === 'n' ? k : 0),
        cy = +y + (side === 'w' ? k : 0);
      if (inBox(b, cx, cy) || (side === 'w' ? inBox(b, cx - 1, cy) : inBox(b, cx, cy - 1))) return true;
    }
  }
  for (const p of layout.paths || [])
    if (p.k === 'tiles' && p.y >= y0 && p.y < y1 && p.x < x1 && x0 < p.x + p.n) return true;
  for (const o of layout.items || []) {
    const od = o !== it && !o.at && Number.isInteger(o.x) && Number.isInteger(o.y) && Catalog.get(o.d);
    if (!od) continue;
    const [a0, b0, a1, b1] = boxOf(o, od);
    if (a0 < x1 && x0 < a1 && b0 < y1 && y0 < b1) return true;
  }
  return false;
}

function adds(docs, on, size = 'm') {
  if (size !== 'm') return [];
  const ds = new Set(docs.map(it => it.d)),
    ids = new Set(docs.map(it => it.id)),
    out = [];
  for (const it of [...on].flatMap(e => LayoutDefault.eventItems(e))) {
    if (ds.has(it.d)) continue;
    let id = it.id;
    for (let n = 2; ids.has(id); n++) id = it.id + '.' + n;
    ids.add(id);
    out.push(id === it.id ? it : { ...it, id });
  }
  return out;
}

function fit(layout, adds, issues) {
  return adds.filter(it => {
    const def = Catalog.get(it.d);
    if (!def || !blocked(layout, it, def)) return true;
    const [x0, y0, x1, y1] = boxOf(it, def),
      cells = [];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) cells.push([x, y]);
    issues.push({ code: 'event.blocked', id: it.id, d: it.d, cells, why: `no room for ${it.d} at ${it.x},${it.y}` });
    return false;
  });
}

// (flip swaps x and y)
const flip = (it, [a, b]) => (it.f ? [b, a] : [a, b]);
function gift(items, hidden, own, layout, free = null) {
  const def = Catalog.get(TREE),
    p = items.find(q => q.def.id === TREE);
  let it = p ? p.it : hidden.find(h => h.d === TREE);
  if (!it && !own && (layout.size || 'm') === 'm') {
    const d = LayoutDefault.eventItems(def.event).find(e => e.d === TREE);
    it = d && !blocked(layout, d, def) ? d : null;
  }
  const s = it && Number.isInteger(it.x) && (own ? def.spots.find(q => q.act === 'gift') : DEFAULT_GIFT);
  if (!s) return null;
  if (!own) free = null;
  const [tx, ty] = flip(it, s.tile),
    [px, py] = flip(it, s.pt),
    c = free ? beside(it, def, [it.x + tx, it.y + ty], free) : [it.x + tx, it.y + ty];
  if (!c) return null;
  return { act: 'gift', tile: c, pt: [c[0] + px - tx, c[1] + py - ty], front: false, event: true };
}
// The cell `want` (beside the tree's box) when free, else the free 4-neighbour of the box nearest it (ties: the one
// further in front, x + y, then x), else null.
function beside(it, def, want, free) {
  const [x0, y0, x1, y1] = boxOf(it, def),
    out = [];
  const add = (x, y, fx, fy) => out.push({ c: [x, y], from: [fx, fy] });
  for (let x = x0; x < x1; x++) add(x, y0 - 1, x, y0), add(x, y1, x, y1 - 1);
  for (let y = y0; y < y1; y++) add(x0 - 1, y, x0, y), add(x1, y, x1 - 1, y);
  const d = ({ c }) => (c[0] - want[0]) ** 2 + (c[1] - want[1]) ** 2;
  out.sort((a, b) => d(a) - d(b) || b.c[0] + b.c[1] - (a.c[0] + a.c[1]) || b.c[0] - a.c[0]);
  const hit = out.find(o => free(o.c, o.from));
  return hit ? hit.c : null;
}
// The default's tree (a document not the user's own) as before its mask took the 2 x 2: its trunk's cells reserved
// by name (lawn, EventLogic.TREE_CELLS), the two in front walked, drawn as the trunk's part with the presents' cells
// its holes (cover), the gift spot on its presents' cell. Its look is the PO's call (PO 01/12/2026: the user's own
// island's tree takes the 4 cells; the default's crossing would close its corridor).
const DEFAULT_GIFT = Object.freeze({ tile: [1, 1], pt: [1.3, 1.4] });
const cover = it => (it.f ? [[0, 0, 2, 1]] : [[0, 0, 1, 2]]);
// The tree's foot and its trunk's column (web/event-logic.js).
const foot = it => EventLogic.treeFoot(it),
  trunk = it => EventLogic.treeTrunk(it);

function lawn(items, own) {
  const tree = [];
  let church = null;
  for (const { it, def } of items)
    if (def.id === CHURCH) church = church || it;
    else if (!own && def.id === TREE)
      tree.push(...trunk(it));
  return { tree, walk: !own && church ? EventLandmark.walkOff(church) : [], church };
}

const SNOWMAN = 'event.snowman';
function snowmen(built, on) {
  const def = Catalog.get(SNOWMAN);
  if (!def || !Catalog.shownIn(def, on)) return [];
  return SeasonIsland.snowmanTiles(built.island, built.legacy.W, built.legacy.H).map(({ x, y, look }) => ({
    id: `snowman.${x}.${y}`,
    d: SNOWMAN,
    x,
    y,
    ...(look ? { c: [look] } : {}),
  }));
}

const REINDEER = 'event.reindeer';
function reindeer(built, on) {
  const def = Catalog.get(REINDEER),
    pl = built.legacy.CRITTER_PLACES;
  if (!def || !pl || !Catalog.shownIn(def, on)) return [];
  return EventCritters.homes({ ...pl, deer: null }).map(([x, y]) => ({ id: `reindeer.${x}.${y}`, d: REINDEER, x, y }));
}

export const BuildEvent = {
  ...{ PIECES, REINDEER, TREE, DEFAULT_GIFT, adds, fit, blocked, gift, foot, trunk, cover },
  ...{ lawn, snowmen, reindeer },
};
