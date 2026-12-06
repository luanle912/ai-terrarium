// Where the animals go and where the events and the leaving play out (docs/specs/2026-11-20-island-builder-design.md
// §5.1, §11), worked out last, from the walking grid's lawn: the dogs' lawn and their places, the polar bears', the
// Christmas critters', where people idle during the event and where a leaving person's fate plays out. Pure: no DOM,
// no canvas, no React; the server can load it. The rules are today's (moved from buildLegacy), only their inputs come
// from the layout now.
//   BuildPlaces.make(s)  { DOG_ROAM, DOG_CLEAR, DOG_PLACES, BEARS, DOG_ROAM_WINTER, DOG_PLACES_WINTER, CRITTER_PLACES,
//                          EVENT_IDLE, FATE_PLACES }
//   BuildPlaces.fishPt(fish)  the angler's point at ISLAND.rest.fish (turned with the chair, restTurn), null for none
//     s = { W, H, TH, ISLAND, STAIRS, lawn, blocks, den, shade, gift, boxes, own }
//       lawn    the people's lawn before the bears' ring is taken off it (LAWN_WALK_ALL): what the dogs roam is cut
//               from it, so whatever an item takes off the lawn the dogs lose too
//       blocks  BuildSpots.blocks(): the kennels, the igloo, the block rectangles the dogs keep off
//       den     [x, y] the land's point the dogs sleep round (BuildLand.DEN of its size): the roam cell nearest it
//               (denCell) seeds their den
//       shade   the strip behind every tall wall (BuildWallShade.of, web/build-wall-shade.js): no dog there, where the
//               wall would hide it
//       gift    the spot beside the big tree (BuildEvent.gift: where its item stands), null for none (C10)
//       boxes   the scene's buildings' boxes [[x0, y0, x1, y1)...] (BuildShell's buildings; the default's one office
//               [0, 0, W, H)): the fates' lawn lies in front of and beside them, the snowball pitch south of them
//               (GĐ5 FW1 H2, L2); none given: the block W x H from the origin
//       own     the document is the user's own: the land's outdoor spots (the default's, ISLAND.spots) are not its
//               (FW1 L5)
//       deer    the reindeer items' cells standing ([[x, y]...]: the user's own island's homes for its reindeer, PO
//               01/12/2026), or null: the game picks the default's three (EventCritters.homes)
import { DogLogic } from './dog-logic.js';
import { PolarBears } from './polar-bears.js';
import { EventCritters } from './event-critters.js';
import { EventIdle } from './event-idle.js';
import { IslandScenery } from './island-scenery.js';
import { SceneryStamp } from './scenery-stamp.js';
import { Rot } from './rot.js';

// (a key 'x,y' read as [x, y] without a split: GĐ4a Task 7)
const cellOf = k => {
  const i = k.indexOf(',');
  return [+k.slice(0, i), +k.slice(i + 1)];
};
const cellList = set => [...set].map(cellOf);
// The roam cell nearest [x, y] (Manhattan; a tie to the smaller y, then x): the point itself when the dogs roam it.
function denCell(roam, [x, y]) {
  let best = null,
    bd = Infinity;
  for (const k of roam) {
    const [cx, cy] = cellOf(k),
      d = Math.abs(cx - x) + Math.abs(cy - y);
    if (d < bd || (d === bd && (cy < best[1] || (cy === best[1] && cx < best[0])))) (best = [cx, cy]), (bd = d);
  }
  return best;
}

function make({
  W,
  H,
  TH,
  ISLAND,
  STAIRS,
  lawn,
  blocks,
  den,
  shade = new Set(),
  gift = null,
  boxes = null,
  own = false,
  deer = null,
}) {
  const { DOG_HOUSES, igloo, rects } = blocks;
  // The office dogs live on the lawn all round the office, by the lake and on the back lawn; never in the lake, the
  // pool under the mountain falls, on the mountain, the bench, the smoking corner, the restroom or the kennels. They
  // drink at the lake and, where they can reach it, at the pool. The mountain is part of the island picture under
  // every sprite, so no dog stands where it would be drawn over it: up to as many rows behind a mountain cell as the
  // stone above that cell rises (8 px a row), and at least the two rows behind its grassy foot. The strip right behind
  // every tall wall is left out too (shade): web/office-draw.js would draw a dog there correctly, before the walls,
  // but they would hide it whole.
  // (each lake, mountain and pavilion of the island's lists, web/island-scenery.js; an empty list: none)
  const REST = ISLAND.rest,
    LAKES = IslandScenery.of(ISLAND).lakes,
    MOUNTAINS = IslandScenery.of(ISLAND).mountains,
    PAVILIONS = IslandScenery.of(ISLAND).pavilions,
    WATER = new Set(),
    // (no fishing chair: no fishing spot, GĐ4b Task 3)
    FISH_PT = fishPt(REST.fish);
  for (const l of LAKES) for (const k of l.cells) WATER.add(k);
  for (const m of MOUNTAINS) for (const k of m.pool.cells) WATER.add(k);
  // (the cells the stone hides, DogLogic's hidden() for its `tall`, taken off the lawn first: a set, not every
  // mountain cell tried at every lawn cell, GĐ4a Task 7: the mountains' shadows, ISLAND.occluded, each worked out by
  // its stamp with SceneryStamp.stoneH at TH px a row, web/scenery-stamp.js; an island whose lists come from its old
  // fields has none, so they are worked out here as before)
  const OCC = IslandScenery.of(ISLAND).occluded;
  let behind = OCC;
  if (!OCC.size && MOUNTAINS.length) {
    behind = new Set();
    for (const M of MOUNTAINS) for (const k of SceneryStamp.shadowOf(M, TH)) behind.add(k);
  }
  const DOG_ROAM = DogLogic.roamCells(new Set([...lawn].filter(k => !behind.has(k))), {
    pond: WATER,
    avoid: [
      rects.wc,
      rects.smoke,
      REST.bench && { x: REST.bench.x, y: REST.bench.y, w: 1, h: 1 },
      ...rects.kennels,
    ].filter(Boolean),
    shade,
    tall: [],
  });
  // They run across the stone paths and past the stairs but never lie, sit, sniff or sleep on them (the stairs' foot
  // and the tile beyond it stay free), nor on the fishing spot. At night they curl up round the land's den point (den:
  // (33, 8) on the medium island, by the grove on the east lawn), or the roam cell nearest it when an item stands
  // there. While someone sits on the bench, one dog lies on the cell beside it (DOG_PLACES.rest).
  const DOG_CLEAR = new Set(ISLAND.paths.cells);
  if (REST.fish) DOG_CLEAR.add(REST.fish.x + ',' + REST.fish.y);
  STAIRS.forEach(s => {
    for (let i = 0; i < s.len; i++)
      for (let o = 0; o < 2; o++)
        DOG_CLEAR.add(s.side === 'east' ? s.x + o + ',' + (s.y + i) : s.x + i + ',' + (s.y + o));
  });
  const STONES = new Set(PAVILIONS.flatMap(p => p.path.map(q => q.x + ',' + q.y))),
    BATHS = new Set(LAKES.flatMap(l => l.baths.map(q => q.x + ',' + q.y)));
  const DOG_PLACES = {
    W,
    H,
    roam: DOG_ROAM,
    roamList: cellList(DOG_ROAM),
    clear: DOG_CLEAR,
    den: DogLogic.denCells(DOG_ROAM, denCell(DOG_ROAM, den) || den, DOG_CLEAR),
    houses: DOG_HOUSES,
    // not at a pavilion's stepping stones or where an agent bathes
    drink: DogLogic.drinkSpots(DOG_ROAM, new Set([...WATER].filter(k => !STONES.has(k) && !BATHS.has(k))), DOG_CLEAR),
    // (no bench, no rest corner: null, DogLogic's w.rest)
    // (a bench turned to lie along y, r 1: its tie broken along y, besideCell's f)
    rest: REST.bench
      ? DogLogic.besideCell(
          DOG_ROAM,
          [REST.bench.x, REST.bench.y],
          DOG_CLEAR,
          FISH_PT ? [FISH_PT] : [],
          restTurn(REST.bench) & 1,
        )
      : null,
  };
  // The polar bears' igloo (its item; none: no bears), right up against the mountain's foot. They walk where a dog
  // could. Their lawn
  // and a ring round it are taken off everyone else's ground: off the people's lawn for good (the grid, web/
  // build-grid.js), off the dogs' in winter, when the bears are about, and off the Christmas critters'.
  const BEARS = PolarBears.layout({ walk: DOG_ROAM, at: igloo });
  const DOG_ROAM_WINTER = new Set([...DOG_ROAM].filter(k => !BEARS.keep.has(k)));
  const DOG_PLACES_WINTER = {
    ...DOG_PLACES,
    roam: DOG_ROAM_WINTER,
    roamList: cellList(DOG_ROAM_WINTER),
    drink: DOG_PLACES.drink.filter(d => DOG_ROAM_WINTER.has(d.x + ',' + d.y)),
  };
  // Where the Christmas critters go (web/event-critters.js): the dogs' winter lawn, a spot for the presents by the
  // front stairs, the island's front edge, and the lakes' ice away from their pavilions, the stepping stones and the
  // bathers (no lake: no ice). The reindeer live by their items on the user's own island (deer), else where the game
  // puts them.
  const ICE_WATER = LAKES.length === 1 ? LAKES[0].cells : new Set(LAKES.flatMap(l => [...l.cells]));
  const CRITTER_PLACES = EventCritters.places({
    roam: DOG_ROAM_WINTER,
    roamList: DOG_PLACES_WINTER.roamList,
    clear: DOG_CLEAR,
    houses: DOG_HOUSES,
    stairs: STAIRS,
    water: ICE_WATER,
    deer,
    skip: [
      ...STONES,
      ...BATHS,
      ...LAKES.flatMap(l => {
        const PAV = l.pavilion && l.pavilion.pillar;
        return PAV
          ? [...l.cells].filter(k => {
              const [x, y] = k.split(',').map(Number);
              return Math.abs(x - PAV.x) <= 2 && Math.abs(y - PAV.y) <= 2;
            })
          : [];
      }),
    ],
  });
  // Where people idle during the Christmas event (web/event-idle.js): a snowball pitch and a spot to roll a snowball
  // on the front lawn, a rink on the lake and a place beside the big tree (where it stands).
  // (the front lawn: south of every building, y past the lowest box's far side; the whole lawn with none)
  const BOXES = boxes || [[0, 0, W, H]],
    frontY = BOXES.length ? Math.max(...BOXES.map(b => b[3])) : -Infinity;
  const EVENT_IDLE = EventIdle.layout({
    ...CRITTER_PLACES,
    H: frontY,
    gift,
    avoid: EventCritters.elfRoute({ ...CRITTER_PLACES }) || [],
    huddle: EventCritters.huddle(CRITTER_PLACES.ice),
  });
  // Where a leaving person's fate plays out (web/fate-logic.js): open lawn in front of the buildings and beside them
  // (each building's box [x0, y0, x1, y1): past its far side or end, x0 + 2 .. x1 + 7 and y0 + 2 .. y1 + 7; the
  // default's office the box W x H from the origin), in view and off the paths, and the bathing spots in the lake. With
  // no building, or no such lawn, the whole of the dogs' lawn off the paths (GĐ5 FW1 H2: the window was the default
  // office's, from the origin, on every island).
  const outdoor = own
    ? [rects.smoke, rects.wc].filter(Boolean)
    : ISLAND.spots
        .map(s => (s.id === 'east-front' ? rects.smoke : s.id === 'east-back' ? rects.wc : s))
        .filter(Boolean);
  // not on a path, nor right behind the smoking corner's pergola, the restroom or the land's other outdoor spot, which
  // would hide the scene
  const free = ([x, y]) =>
    !DOG_CLEAR.has(x + ',' + y) &&
    !outdoor.some(s => x >= s.x - 3 && x < s.x + s.w + 1 && y >= s.y - 3 && y < s.y + s.h + 1);
  const ahead = ([x, y]) =>
    BOXES.some(([x0, y0, x1, y1]) => (x > x1 || y > y1) && x >= x0 + 2 && y >= y0 + 2 && x <= x1 + 7 && y <= y1 + 7);
  let lawnFates = DOG_PLACES.roamList.filter(c => ahead(c) && free(c));
  if (!lawnFates.length) lawnFates = DOG_PLACES.roamList.filter(free);
  const FATE_PLACES = {
    lawn: lawnFates,
    lake: LAKES.flatMap(l => l.baths.map(s => [s.x, s.y])),
  };
  return {
    DOG_ROAM,
    DOG_CLEAR,
    DOG_PLACES,
    BEARS,
    DOG_ROAM_WINTER,
    DOG_PLACES_WINTER,
    CRITTER_PLACES,
    EVENT_IDLE,
    FATE_PLACES,
  };
}

// The turn of the rest corner's bench or fishing chair (ISLAND.rest, web/build-land.js: r, Rot.of's, on a turned
// item, the new editor's r or a legacy f: 1 read as its turn; a record with only f, as the old flip's, 1).
const restTurn = p => (Number.isInteger(p.r) ? p.r : p.f ? 1 : 0);
const near = v => Math.round(v * 1e9) / 1e9;
// The angler's point at the rest corner's fishing chair (ISLAND.rest.fish; its spot's pt, catalog-outdoor.js 0.6, 0.5,
// turned with the chair as web/build-spots.js turns it: Rot.pt; a legacy f: 1 is r 1, (0.5, 0.6), GĐ5 Q16); null for
// none.
function fishPt(fish) {
  if (!fish) return null;
  const [px, py] = Rot.pt(1, 1, restTurn(fish), 0.6, 0.5);
  return [near(fish.x + px), near(fish.y + py)];
}

export const BuildPlaces = { make, fishPt };
