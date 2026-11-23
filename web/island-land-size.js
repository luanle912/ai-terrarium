// The small and large islands' land (docs/plans/2026-11-24-island-builder-gd4b-plan.md, Task 3): the bare hexagon
// of the size (IslandLand.buildIsland({ shape })). No lake, no mountain, no falls, no pavilion (since GĐ4b they are
// items, built where the document puts them: web/build-land.js), no office, outdoor spots, decor, lamps, paths or
// rest corner: the user builds those. Its scenery's fields are the merged view of no scenery (an empty pond and
// mountain, no falls or pavilion) and its lists are empty, so every reader of a land reads one shape. Pure;
// IslandLand.landOf calls it once per size and keeps the result (never written to). (GĐ4a's land had the medium
// island's lake and mountain moved whole onto it, IslandLand.SHIFT; that is gone: a document saved then keeps them
// as its own items, at the places LayoutShrink.AT froze.)
//   sizedLand(shape, { buildIsland, trailsOf })  -> Island
//   lakeMoved(m, d)  the medium island's lake moved whole by d = [dx, dy]: { pond, waterfall, pavilion, lotus,
//                    duckweed, ducks, rest }, new objects (tests/scenery-lists.test.mjs lays two of them on one land)
// The helpers come in as arguments so this module imports nothing of web/island-land.js (no import cycle).
import { key, pos } from './island-grid.js';
import { IslandScenery } from './island-scenery.js';

const moved = (cells, [dx, dy]) => {
  const out = new Set();
  for (const k of cells) {
    const [x, y] = pos(k);
    out.add(key(x + dx, y + dy));
  }
  return out;
};
const at = (p, [dx, dy]) => ({ ...p, x: p.x + dx, y: p.y + dy });
// a duck lane's points are kept to hundredths of a tile (island-lake.js)
const lane = ([x, y], [dx, dy]) => [Math.round((x + dx) * 100) / 100, Math.round((y + dy) * 100) / 100];

// The medium island's lake, every cell and point moved by d: new objects, nothing shared with m.
function lakeMoved(m, d) {
  return {
    pond: { cells: moved(m.pond.cells, d), spots: m.pond.spots.map(p => at(p, d)) },
    waterfall: at(m.waterfall, d),
    pavilion: {
      ...at(m.pavilion, d),
      pillar: at(m.pavilion.pillar, d),
      path: m.pavilion.path.map(p => at(p, d)),
    },
    lotus: m.lotus.map(p => at(p, d)),
    duckweed: m.duckweed.map(p => at(p, d)),
    ducks: { lanes: m.ducks.lanes.map(l => l.map(p => lane(p, d))) },
    rest: { bench: at(m.rest.bench, d), fish: at(m.rest.fish, d) },
  };
}

function sizedLand(shape, { buildIsland, trailsOf }) {
  const { cells, list, depth, bounds } = buildIsland({ shape }),
    lists = { lakes: [], mountains: [], falls: [], pavilions: [], occluded: new Set() },
    view = IslandScenery.view(lists);
  // (the medium land's keys, in its order)
  return IslandScenery.attach(
    {
      cells,
      list,
      depth,
      bounds,
      spots: [],
      decor: [],
      waterfall: view.waterfall,
      pond: view.pond,
      pavilion: view.pavilion,
      lotus: view.lotus,
      duckweed: view.duckweed,
      ducks: view.ducks,
      paths: trailsOf([]),
      shape,
      mountain: view.mountain,
      rest: { bench: null, fish: null },
      lamps: [],
    },
    lists,
  );
}

export const IslandLandSize = { sizedLand, lakeMoved };
