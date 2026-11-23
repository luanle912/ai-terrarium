// The small and large islands' land (docs/plans/2026-11-23-island-builder-gd4a-plan.md, Q1 and Q2): the bare hexagon
// of the size (IslandLand.buildIsland({ shape })), with the medium island's lake (its water, falls, pavilion, lotus,
// duckweed, ducks and rest corner) and mountain moved whole by whole cells, so they keep their shape, their art and
// the masks of scenery.lake.l and scenery.mountain.l. No office, no outdoor spots, decor, lamps or paths: the user
// builds those. Pure; IslandLand.landOf calls it once per size and keeps the result (never written to).
//   sizedLand(m, shape, shift, { buildIsland, mountainOf, trailsOf })  -> Island
//     m      the medium island (IslandLand.landOf('m')), only read
//     shift  { lake: [dx, dy], mountain: [dx, dy] } (IslandLand.SHIFT[size])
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

function sizedLand(m, shape, shift, { buildIsland, mountainOf, trailsOf }) {
  const land = buildIsland({ shape }),
    // the mountain's own rule on this land with its peaks moved (everything behind the ridge out to the shore, so
    // nobody stands where the peaks hide them), and every cell of the medium island's mountain moved
    mountain = mountainOf(land.cells, shift.mountain);
  for (const k of moved(m.mountain.cells, shift.mountain)) mountain.cells.add(k);
  // the big scenery as lists too, not enumerable (web/island-scenery.js, GĐ4b Q2)
  return IslandScenery.attach({
    ...land,
    spots: [],
    decor: [],
    ...lakeMoved(m, shift.lake),
    paths: trailsOf([]),
    mountain,
    lamps: [],
  });
}

export const IslandLandSize = { sizedLand, lakeMoved };
