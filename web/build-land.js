// The land a layout document stands on (docs/specs/2026-11-20-island-builder-design.md §5.1): the island of its size,
// drawn by today's generators (web/island-land.js), and on it what the document says: the big scenery (the lakes with
// their pavilions, the mountains, the falls: their items, web/scenery-stamp.js), the decor (the tree, bush, rock and
// mushroom items, each with its shape cell s; the holiday's trees, HOLIDAY), the flowers (cover), the lamps, the rest
// corner (the bench and the fishing spot) and the garden paths (trails); the floors' highest level (FLOOR_Z). The
// buildings, their walls, stairs and doors are the shell's (web/build-shell.js). Pure: no DOM, no canvas, no React;
// the server can load it.
//   BuildLand.make(layout, placed, issues, own, base)  { FLOOR_Z, ISLAND, HOLIDAY, base }:
//                                           ISLAND.rest.bench is the first bench item, rest.fish the first fishing
//                                           chair's cell; with none, the land's own place in the default (issue
//                                           rest.missing), null in the user's own document and on a land drawn round
//                                           no office (own: no rest corner). base: this build's own land (a copy of
//                                           IslandLand.landOf of the size, generated once per size, with the scenery
//                                           built from the items over it), handed back; a later build with the same
//                                           land (the same size and LAND_DEFS items: LayoutBuild's landKey) may pass
//                                           it in (never written to: ISLAND is a copy over it). ISLAND carries base's
//                                           scenery lists (lakes, mountains, falls, pavilions, occluded: not
//                                           enumerable, web/island-scenery.js) and their merged view in its old fields
//   BuildLand.LAND_DEFS  Set of the definitions that go into the land (and so its key and its bake): the scenery's,
//                   the pavilion and the fishing chair (the lake's life follows them)
//   BuildLand.scenery(placed, land)  { lakes, mountains, falls, pavilions, occluded } of the items (below), frozen and
//                   shared (SceneryStamp keeps them): make() copies them into its base
//   BuildLand.LAND  { size: { office } } the office each size's land was drawn round: the medium island's W x H; the
//                   small and large islands have none (their hexagon is IslandLand.SHAPES[size], no annex)
//   BuildLand.DEN  { size: [x, y] } where each size's dogs sleep (web/build-places.js)
//   BuildLand.LANDING  { size: [x, y] } the boat dock (GĐ5 Q2): a shore cell people stand on, the sea off its -x
//                      side, kept clear (fit.dock, web/layout-rules-dock.js): where people come onto the island
//                      (built.landing, built.places.arrive.dock): the reach flood starts there, a mountain may not
//                      hide it (fit.shadow), a desk no door reaches is walked to from it, an island with no door at
//                      all has its way in there (legacy DOOR, round which the deskless stand). Nothing is drawn there
//                      but in the builder (a dashed cell, named) and while someone arrives by it (GĐ5 Task 3)
//   BuildLand.DOCK_SEA [dx, dy] the way out to sea from the dock: the boat's and the sky stairs' cell is dock + it
//     placed  the layout's items with their definitions ([{ it, def }], web/layout-build.js), in document order
//     issues  what the document asks that phase 1 cannot build is pushed here ({ code, id, why })
//
// The big scenery (GĐ4b Task 3) is built from the items, wherever they stand, by their stamps: each lake item a Lake
// (SceneryStamp.lakeAt) with the first pavilion standing on its water, the falls on its water that pour into the sea
// (their cell's +y side is no land: a falls anywhere else is not built, nor drawn; the rules say why, falls.shore) and
// the first fishing chair facing it (its +x cell its water, hidden or not: the default's is hidden); each mountain item
// a Mountain (SceneryStamp.mountainAt, once per item per build), its shadow in occluded. A pavilion on no lake is not
// built either (pavilion.stones). The medium island's land still has today's lake and mountain (its decor, paths and
// rest corner were laid out round them); their fields here are the items' view, so the default (whose items stand
// where the land has them) builds today's island, and a medium island without them has none.
//
// The small and large islands' DEN (GĐ4a Q8): the medium island's offset from the middle times R / 23, rounded:
// s [29, 8], l [35, 8], xs [25, 7] (R5; tests/island-land-sizes.test.mjs). The docks (GĐ5 Q2): the -x shore cell
// people stand on nearest the landing each size had before (s [5, 7], m [-1, 7], l [-4, 7]): l [-7, 7]; on the small
// island [2, 9], since the nearest, [3, 7], lies on town('s')'s path down x 3 (tests/dock.test.mjs); on the medium
// island [-5, 12] (GĐ5 Task 3, M8): the nearest, [-4, 7], stands behind the office's west wall on screen, which hid
// the arrivals there (tests/arrive.test.mjs: the sky stairs and the boat at the dock show in the home view on every
// size). The extra-small island's (R5, it had no landing before): [7, 9], the middle of its straight -x shore (x 7,
// y 7 to 11).
import { IslandLand } from './island-land.js';
import { IslandScenery } from './island-scenery.js';
import { SceneryStamp } from './scenery-stamp.js';
import { SCENERY_DEFS } from './catalog-scenery.js';
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';

const F = Object.freeze;
// Each size's island, drawn round an office of this many cells (none: the bare hexagon of its size).
const LAND = F({
  xs: F({ office: null }),
  s: F({ office: null }),
  m: F({ office: F({ W: 27, H: 14 }) }),
  l: F({ office: null }),
});
// Each size's point the dogs curl up round at night (web/build-places.js: the roam cell nearest it seeds their den): on
// the medium island by the grove on the east lawn.
const DEN = F({ xs: F([25, 7]), s: F([29, 8]), m: F([33, 8]), l: F([35, 8]) });
// Each size's dock (LANDING above), and the way out to sea from it.
const LANDING = F({ xs: F([7, 9]), s: F([2, 9]), m: F([-5, 12]), l: F([-7, 7]) }),
  DOCK_SEA = F([-1, 0]);
// What goes into the land (LAND_DEFS above).
const LAND_DEFS = F(new Set([...SCENERY_DEFS.map(d => d.id), 'pavilion', 'fishing-chair']));
// The scenery's old single fields (the lists' merged view, IslandScenery.view).
const VIEW = F(['waterfall', 'pond', 'pavilion', 'lotus', 'duckweed', 'ducks', 'mountain']);
// A raised floor (lv 1) stands this many px above the lawn.
const LIFT = 8;
const DECOR = new Set(['tree', 'bush', 'rock', 'mushroom']);
// A tree, bush, rock or mushroom item as the land's decor: its cell and its shape cell s when it has one (spec §3.3,
// drawn by ItemPaint.shape).
const decorOf = it => {
  const d = { x: it.x, y: it.y, kind: it.d };
  if (it.s) d.s = [it.s[0], it.s[1]];
  return d;
};
const byDepth = (a, b) => a.x + a.y - (b.x + b.y) || a.x - b.x;

// The floors' height: the highest level's lift.
function floorsOf(floors) {
  let lv = 0;
  for (const f of floors) lv = Math.max(lv, f.lv || 0);
  return { FLOOR_Z: lv * LIFT };
}

// Whether a lake stamp S holds the cell (dx, dy) from its anchor: a byte a cell over its box, made once per stamp.
const HOLDS = new WeakMap();
function holds(S, dx, dy) {
  if (dx < 0 || dy < 0 || dx >= S.w || dy >= S.h) return false;
  let a = HOLDS.get(S);
  if (!a) {
    a = new Uint8Array(S.w * S.h);
    for (const [x, y] of S.cells) a[y * S.w + x] = 1;
    HOLDS.set(S, a);
  }
  return a[dy * S.w + dx] === 1;
}
const whole = it => Number.isInteger(it.x) && Number.isInteger(it.y);

// The big scenery of the items (above). land: the land they stand on (its cells: where the sea is).
function scenery(placed, land) {
  const lakes = [],
    mountains = [],
    falls = [],
    pavilions = [],
    occluded = new Set();
  const lakeItems = [],
    pavs = [],
    fallItems = [],
    chairs = [];
  for (const p of placed) {
    const { it, def } = p;
    if (!LAND_DEFS.has(def.id) || !whole(it)) continue;
    if (def.id === 'fishing-chair') chairs.push(p);
    else if (it.hide) continue;
    else if (def.id === 'pavilion') pavs.push(p);
    else if (def.id === 'scenery.falls') fallItems.push(p);
    else {
      const S = SceneryStamp.of(def.id);
      if (S && S.kind === 'lake') lakeItems.push({ p, S });
      else if (S && S.kind === 'mountain') {
        const M = SceneryStamp.mountainAt(p);
        mountains.push(M);
        for (const k of M.shadow) occluded.add(k);
      }
    }
  }
  // a falls pours into the sea: its cell's +y side is no land (+x at r=1 / f=1)
  const fallsDef = Catalog.get('scenery.falls'),
    sea = it => !land.cells.has(Rot.of(it, fallsDef) === 1 ? it.x + 1 + ',' + it.y : it.x + ',' + (it.y + 1)),
    built = new Set(),
    taken = new Set();
  for (const { p, S } of lakeItems) {
    const { x, y } = p.it,
      on = it => holds(S, it.x - x, it.y - y),
      pav = pavs.find(q => !taken.has(q) && on(q.it)) || null,
      fl = fallItems.filter(q => on(q.it) && sea(q.it)),
      chair =
        chairs.find(q => {
          const [dx, dy] = Rot.frontVec(Rot.of(q.it, q.def), 'se');
          return holds(S, q.it.x + dx - x, q.it.y + dy - y);
        }) || null;
    if (pav) taken.add(pav);
    for (const q of fl) built.add(q);
    const lake = SceneryStamp.lakeAt(p, { pavilion: pav, falls: fl, chair });
    lakes.push(lake);
    if (lake.pavilion) pavilions.push(lake.pavilion);
  }
  // (s: a moved falls' shape tile, whose lip sets its sheet's length: web/island-life-water.js fallSheet)
  // (f: 1 a flipped one, pouring over its +x side: GĐ5 Q16)
  for (const q of fallItems)
    if (built.has(q)) {
      const { id, x, y, s } = q.it,
        o = s ? { id, x, y, s } : { id, x, y };
      if (Rot.of(q.it, q.def) === 1) o.f = 1;
      falls.push(o);
    }
  return { lakes, mountains, falls, pavilions, occluded };
}

// The land of the size with the items' scenery over it: one copy, nothing shared with the land kept in IslandLand or
// with the stamps' kept lakes (a build's lists are its own: tests/adopt-poison.test.mjs empties a scene's Sets).
function baseOf(size, placed) {
  const L = IslandLand.landOf(size),
    land = {};
  for (const k of Object.keys(L)) land[k] = VIEW.includes(k) ? null : L[k];
  const c = structuredClone({ land, lists: scenery(placed, L) }),
    view = IslandScenery.view(c.lists);
  for (const k of VIEW) if (k in c.land) c.land[k] = view[k];
  return IslandScenery.attach(c.land, c.lists);
}

function make(layout, placed, issues, own = false, base = null) {
  if (!LAND[layout.size]) throw new Error(`LayoutBuild: no island of size ${layout.size}`);
  const office = floorsOf(layout.floors);
  // the size's land is generated once (IslandLand.landOf, ~10 ms for the medium one) and each build takes its own copy
  // (~1.5 ms) with its scenery: two builds share nothing (a module holding the old one never sees the new:
  // tests/adopt-poison.test.mjs); a build with the same land (prev) takes the one before's
  const I = base || baseOf(layout.size, placed);
  const one = d => placed.find(p => p.def.id === d);
  // (r: a turned bench's or fishing chair's, Rot.of: what build-places reads, fishPt and the bench's dog; f kept beside
  // it on a legacy f: 1 one, GĐ5 Q15, Q16)
  const cell = (d, fallback, none) => {
    const p = one(d);
    if (p) {
      const r = Rot.of(p.it, p.def);
      if (!r) return { x: p.it.x, y: p.it.y };
      return p.it.f ? { x: p.it.x, y: p.it.y, f: 1, r } : { x: p.it.x, y: p.it.y, r };
    }
    if (none || !fallback) return null;
    issues.push({ code: 'rest.missing', id: null, why: `no ${d}: the land's own place stands in` });
    return { ...fallback };
  };
  const ISLAND = IslandScenery.attach(
    {
      ...I,
      decor: [
        ...placed.filter(p => DECOR.has(p.def.id)).map(({ it }) => decorOf(it)),
        ...layout.cover.map(c => ({ x: c.x, y: c.y, kind: c.k })),
      ].sort(byDepth),
      paths: IslandLand.trailsOf(layout.paths.filter(p => p.k === 'trail').map(p => p.pts.map(q => [...q]))),
      rest: { bench: cell('bench', I.rest.bench, own), fish: cell('fishing-chair', I.rest.fish, own) },
      lamps: placed.filter(p => p.def.id === 'lamp').map(({ it }) => ({ x: it.x, y: it.y })),
    },
    I,
  );
  // the trees that stand as the holiday's tree ('x,y'): the tree items flagged holiday (built.holiday)
  const HOLIDAY = new Set(
    placed.filter(p => p.def.id === 'tree' && p.it.holiday === true).map(({ it }) => it.x + ',' + it.y),
  );
  return { ...office, ISLAND, HOLIDAY, base: I };
}

export const BuildLand = { make, scenery, LAND, DEN, LANDING, DOCK_SEA, LAND_DEFS };
