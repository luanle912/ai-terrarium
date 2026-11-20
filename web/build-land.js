// The land a layout document stands on (docs/specs/2026-11-20-island-builder-design.md §5.1): the island of its size,
// drawn by today's generators (web/island-land.js), and on it what the document says: the decor (the tree, bush, rock
// and mushroom items, each with its shape cell s; the holiday's trees, HOLIDAY), the flowers (cover), the
// lamps, the rest corner (the bench and the fishing spot) and the garden paths (trails); the office's floors (W, H,
// FLOOR_Z) and the flights of stairs down from them. Pure: no DOM, no canvas, no React; the server can load it.
//   BuildLand.make(layout, placed, issues, own, base)  { W, H, FLOOR_Z, STAIRS, ISLAND, HOLIDAY, base }:
//                                           ISLAND.rest.bench is the first bench item; with none, the land's own place
//                                           in the default (issue rest.missing), null in the user's own document (own:
//                                           no rest corner). base: the generated land of the size (IslandLand
//                                           .buildIsland, ~8 ms), handed back; a later build of the same land may pass
//                                           it in to skip the generators (never written to: ISLAND is a copy over it)
//   BuildLand.DEN  { size: [x, y] } where each size's dogs sleep (web/build-places.js)
//     placed  the layout's items with their definitions ([{ it, def }], web/layout-build.js), in document order
//     issues  what the document asks that phase 1 cannot build is pushed here ({ code, id, why })
//
// Phase 1 builds the medium island only, and its big scenery (the lake with its pavilion, the mountain, the falls) is
// part of that land: lakeOf and mountainOf run as today, at today's anchors. An item of the scenery found elsewhere is
// reported, not moved (the editor cannot move scenery before phase 3); so is a flight of stairs away from today's: the
// stairs follow their items, but the land's paths still start at today's.
import { IslandLand } from './island-land.js';

// Each size's island, drawn round an office of this many cells.
const LAND = { m: { W: 27, H: 14 } };
// Each size's point the dogs curl up round at night (web/build-places.js: the roam cell nearest it seeds their den): on
// the medium island by the grove on the east lawn.
const DEN = { m: [33, 8] };
// A raised floor (lv 1) stands this many px above the lawn.
const LIFT = 8;
const DECOR = new Set(['tree', 'bush', 'rock', 'mushroom']);
const bbox = cells => {
  const c = [...cells].map(k => k.split(',').map(Number));
  return [Math.min(...c.map(p => p[0])), Math.min(...c.map(p => p[1]))];
};
// A tree, bush, rock or mushroom item as the land's decor: its cell and its shape cell s when it has one (spec §3.3,
// drawn by ItemPaint.shape).
const decorOf = it => {
  const d = { x: it.x, y: it.y, kind: it.d };
  if (it.s) d.s = [it.s[0], it.s[1]];
  return d;
};
const byDepth = (a, b) => a.x + a.y - (b.x + b.y) || a.x - b.x;

// The office's size and height: the box of its floors from the origin, the highest level's lift.
function floorsOf(floors) {
  let W = 0,
    H = 0,
    lv = 0;
  for (const f of floors) {
    W = Math.max(W, f.x + f.n);
    H = Math.max(H, f.y + 1);
    lv = Math.max(lv, f.lv || 0);
  }
  return { W, H, FLOOR_Z: lv * LIFT };
}

// A flight of stairs is the run of its footprint: unflipped it runs along y (the east flight, on the office's east
// edge), flipped along x (the south one, on its front edge). Same shape as IslandLand.stairs.
const stairsOf = placed =>
  placed
    .filter(p => p.def.id === 'stairs')
    .map(({ it, def }) => ({ side: it.f ? 'south' : 'east', x: it.x, y: it.y, len: Math.max(...def.size) }));

// Where today's land has its scenery, by the anchor rule of web/layout-placements.js.
const anchors = I => ({
  'scenery.lake.l': bbox(I.pond.cells),
  'scenery.mountain.l': bbox([...I.mountain.cells, ...I.mountain.pool.cells]),
  'scenery.falls': [I.waterfall.x, I.waterfall.y],
  pavilion: [I.pavilion.pillar.x, I.pavilion.pillar.y],
});

function make(layout, placed, issues, own = false, base = null) {
  const size = LAND[layout.size];
  if (!size) throw new Error(`LayoutBuild: phase 1 builds the medium island only, not size ${layout.size}`);
  const office = floorsOf(layout.floors);
  if (office.W !== size.W || office.H !== size.H)
    issues.push({ code: 'floors.office', id: null, why: `the floors are not the ${size.W} x ${size.H} office` });
  const I = base || IslandLand.buildIsland(size);
  for (const [d, [x, y]] of Object.entries(anchors(I))) {
    const at = placed.filter(p => p.def.id === d);
    for (const { it } of at)
      if (it.x !== x || it.y !== y) issues.push({ code: 'scenery.anchor', id: it.id, why: `${d} stands at ${x},${y}` });
    if (!at.length) issues.push({ code: 'scenery.missing', id: null, why: `${d} is part of the land` });
  }
  // the land is drawn round today's flights (its paths start at their feet): a flight elsewhere is reported
  const today = IslandLand.stairs(size.W, size.H),
    STAIRS = stairsOf(placed);
  placed
    .filter(p => p.def.id === 'stairs')
    .forEach(({ it }, i) => {
      const s = STAIRS[i];
      if (!today.some(t => t.side === s.side && t.x === s.x && t.y === s.y && t.len === s.len))
        issues.push({ code: 'stairs.anchor', id: it.id, why: "the land's paths start at today's flights" });
    });
  const one = d => placed.find(p => p.def.id === d);
  const cell = (d, fallback, none) => {
    const p = one(d);
    if (p) return { x: p.it.x, y: p.it.y };
    if (none) return null;
    issues.push({ code: 'rest.missing', id: null, why: `no ${d}: the land's own place stands in` });
    return { ...fallback };
  };
  const ISLAND = {
    ...I,
    decor: [
      ...placed.filter(p => DECOR.has(p.def.id)).map(({ it }) => decorOf(it)),
      ...layout.cover.map(c => ({ x: c.x, y: c.y, kind: c.k })),
    ].sort(byDepth),
    paths: IslandLand.trailsOf(layout.paths.filter(p => p.k === 'trail').map(p => p.pts.map(q => [...q]))),
    rest: { bench: cell('bench', I.rest.bench, own), fish: cell('fishing-chair', I.rest.fish) },
    lamps: placed.filter(p => p.def.id === 'lamp').map(({ it }) => ({ x: it.x, y: it.y })),
  };
  // the trees that stand as the holiday's tree ('x,y'): the tree items flagged holiday (built.holiday)
  const HOLIDAY = new Set(
    placed.filter(p => p.def.id === 'tree' && p.it.holiday === true).map(({ it }) => it.x + ',' + it.y),
  );
  return { ...office, STAIRS, ISLAND, HOLIDAY, base: I };
}

export const BuildLand = { make, LAND, DEN };
