// The land a layout document stands on (docs/specs/2026-11-20-island-builder-design.md §5.1): the island of its size,
// drawn by today's generators (web/island-land.js), and on it what the document says: the decor (the tree, bush, rock
// and mushroom items, each with its shape cell s; the holiday's trees, HOLIDAY), the flowers (cover), the
// lamps, the rest corner (the bench and the fishing spot) and the garden paths (trails); the floors' highest level
// (FLOOR_Z). The buildings, their walls, stairs and doors are the shell's (web/build-shell.js). Pure: no DOM, no
// canvas, no React; the server can load it.
//   BuildLand.make(layout, placed, issues, own, base)  { FLOOR_Z, ISLAND, HOLIDAY, base }:
//                                           ISLAND.rest.bench is the first bench item; with none, the land's own place
//                                           in the default (issue rest.missing), null in the user's own document (own:
//                                           no rest corner). base: this build's own copy of the land of the size
//                                           (IslandLand.landOf, generated once per size), handed back; a later build
//                                           of the same land may pass it in (never written to: ISLAND is a copy over
//                                           it). ISLAND carries base's scenery lists (lakes, mountains, falls,
//                                           pavilions, occluded: not enumerable, web/island-scenery.js)
//   BuildLand.LAND  { size: { office } } the office each size's land was drawn round: the medium island's W x H; the
//                   small and large islands have none (their hexagon is IslandLand.SHAPES[size], no annex)
//   BuildLand.DEN  { size: [x, y] } where each size's dogs sleep (web/build-places.js)
//   BuildLand.LANDING  { size: [x, y] } the cell people come onto the island by when no building has a door (until
//                      phase 5's boat landing): on the medium island today's step outside the EXIT door
//   BuildLand.anchors(island)  { 'scenery.lake.l', 'scenery.mountain.l', 'scenery.falls', pavilion: [x, y] } where
//                      the land has its scenery (the anchor rule of web/layout-placements.js)
//     placed  the layout's items with their definitions ([{ it, def }], web/layout-build.js), in document order
//     issues  what the document asks that phase 1 cannot build is pushed here ({ code, id, why })
//
// The big scenery (the lake with its pavilion, the mountain, the falls) is part of each size's land: on the medium
// island lakeOf and mountainOf run as today, at today's anchors; on the small and large ones the same lake and mountain
// moved whole (IslandLand.SHIFT, GĐ4a Q2), until phase 4b makes them items. An item of the scenery found elsewhere is
// reported, not moved (the editor cannot move scenery before phase 3). The land's paths still start at today's flights
// of stairs wherever the stairs items stand (the shell's stairs follow the items).
//
// The small and large islands' LANDING and DEN (GĐ4a Q8): the medium island's offset from the middle times R / 23,
// rounded. Each passes as it is (tests/island-land-sizes.test.mjs): LANDING s [5, 7] (2 cells from the shore), l
// [-4, 7] (3); DEN s [29, 8], l [35, 8]. None had to move to the nearest passing cell, nor did IslandLand.SHIFT
// (Task 12's R: s 16, l 26; Task 1's were s [3, 7] / [30, 8] and l [-6, 7] / [37, 8] at R 18 and 29).
import { IslandLand } from './island-land.js';
import { IslandScenery } from './island-scenery.js';

const F = Object.freeze;
// Each size's island, drawn round an office of this many cells (none: the bare hexagon of its size).
const LAND = F({ s: F({ office: null }), m: F({ office: F({ W: 27, H: 14 }) }), l: F({ office: null }) });
// Each size's point the dogs curl up round at night (web/build-places.js: the roam cell nearest it seeds their den): on
// the medium island by the grove on the east lawn.
const DEN = F({ s: F([29, 8]), m: F([33, 8]), l: F([35, 8]) });
// Each size's landing (LANDING above).
const LANDING = F({ s: F([5, 7]), m: F([-1, 7]), l: F([-4, 7]) });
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

// Where today's land has its scenery, by the anchor rule of web/layout-placements.js: the first of each of its lists
// (web/island-scenery.js: x, y the corner of the cells' box; a land without one has no anchor for it).
function anchors(I) {
  const { lakes, mountains, falls, pavilions } = IslandScenery.of(I),
    out = {};
  if (lakes.length) out['scenery.lake.l'] = [lakes[0].x, lakes[0].y];
  if (mountains.length) out['scenery.mountain.l'] = [mountains[0].x, mountains[0].y];
  if (falls.length) out['scenery.falls'] = [falls[0].x, falls[0].y];
  if (pavilions.length) out.pavilion = [pavilions[0].pillar.x, pavilions[0].pillar.y];
  return out;
}

// A land's own copy, its scenery's lists (not enumerable) with it.
function cloneLand(L) {
  const lists = {};
  for (const k of IslandScenery.KEYS) lists[k] = L[k];
  const c = structuredClone({ L, lists });
  return IslandScenery.attach(c.L, c.lists);
}

function make(layout, placed, issues, own = false, base = null) {
  if (!LAND[layout.size]) throw new Error(`LayoutBuild: no island of size ${layout.size}`);
  const office = floorsOf(layout.floors);
  // the size's land is generated once (IslandLand.landOf, ~10 ms for the medium one) and each build takes its own copy
  // (~1.5 ms): two builds share nothing (a module holding the old one never sees the new: tests/adopt-poison.test.mjs)
  // (a clone keeps no property that is not enumerable: the scenery's lists go in the same clone, sharing what they
  // share with the land's fields, and are put back on it)
  const I = base || cloneLand(IslandLand.landOf(layout.size));
  for (const [d, [x, y]] of Object.entries(anchors(I))) {
    const at = placed.filter(p => p.def.id === d);
    for (const { it } of at)
      if (it.x !== x || it.y !== y) issues.push({ code: 'scenery.anchor', id: it.id, why: `${d} stands at ${x},${y}` });
    if (!at.length) issues.push({ code: 'scenery.missing', id: null, why: `${d} is part of the land` });
  }
  const one = d => placed.find(p => p.def.id === d);
  const cell = (d, fallback, none) => {
    const p = one(d);
    if (p) return { x: p.it.x, y: p.it.y };
    if (none) return null;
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
      rest: { bench: cell('bench', I.rest.bench, own), fish: cell('fishing-chair', I.rest.fish) },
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

export const BuildLand = { make, anchors, LAND, DEN, LANDING };
