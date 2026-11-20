// Where the things of each label stand: the walls, doors, windows, pots, the clock and shelf, the desks, the kennels
// and the island's trees, in one place (docs/specs/2026-11-18-asset-labels-design.md §5.4). The drawing and the
// theme packs' overlays read these lists, so "a wreath on every door" needs no second copy of a door's place.
// Cells are scene cells (x right-down, y left-down), z in px up from the floor; the same numbers the drawing used.
import { Labels } from './labels.js';
import { SeasonIsland } from './season-island.js';
import { DESKS, DOG_HOUSES, H, ISLAND, W, WALL, WC, currentScene } from './office-scene.js';
import { SceneHooks, memoScene } from './scene-hooks.js';
import { OFFICE_PLACES as AT } from './office-places.js';

// A wall is a run a -> b on the floor plan, z0..z1 up, and the side that faces the camera ('back' the one along x,
// 'left' along y, 'front' the one at the foot of the restroom block, 'east' its far end). t: how far the face the
// camera sees stands off the run (the restroom's front and east walls are seen from outside, across their thickness).
const wall = (id, kind, a, b, z1, face, t = 0, z0 = 0) => ({ id, kind, a, b, z0, z1, face, t });
// The lists below are worked out from the scene adopted (web/office-scene.js) by place(), at load and again in
// SceneHooks.onBuilt, so an importer's live binding always reads the current scene's.
export let WALLS, EXIT, DOORS, WINDOWS, POTS, CLOCK, SHELF, KENNELS;
// A shelf item standing on (x, y): today's box (OFFICE_PLACES.shelf, the default's at x 9, y 0) moved with its cell; id
// its item's; z the depth the office sorts it and what the look lays on it by (its cell's x + y).
const SHELF_OFF = [AT.shelf[0] - Math.floor(AT.shelf[0]), AT.shelf[1] - Math.floor(AT.shelf[1]), AT.shelf[2]];
export const shelfOf = (id, x, y) => ({
  id,
  at: [x + SHELF_OFF[0], y + SHELF_OFF[1], SHELF_OFF[2]],
  size: [0.9, 0.4, 42],
  face: 'back',
  z: x + y,
});
function place() {
  const { walls: WW, heights: WH } = WC;
  WALLS = [
    wall('office.back', 'outer', [0, 0], [W, 0], WALL + 3, 'back'),
    wall('office.left', 'outer', [0, 0], [0, H], WALL + 3, 'left'),
    wall('wc.back', 'outer', [WC.x0, WC.y0], [WC.x1, WC.y0], WALL + 3, 'back'),
    wall('wc.front', 'outer', [WC.x0, WW.front.y], [WW.east.x, WW.front.y], WH.outer + 3, 'front', WW.front.t),
    wall('wc.east', 'outer', [WW.east.x, WW.east.y0], [WW.east.x, WW.east.y1], WH.outer + 3, 'east', WW.east.t),
    wall('wc.pantry', 'inner', [WW.pantry.x, WC.y0], [WW.pantry.x, WC.front], WH.room, 'left'),
    wall('wc.split', 'inner', [WW.split.x, WC.y0], [WW.split.x, WC.front], WH.room, 'left'),
  ];
  // The EXIT door: the kit stands on `kit` (the cell), the door's leaf and sign are drawn off it by F.door
  // (web/decor-wall.js). A door's `at` is where its wreath hangs: on the EXIT's leaf; on the restroom's front wall
  // over the middle of a doorway (the swing doors move, the wall above them does not), halfway between the door's top
  // and the wall's; a kennel's is its house's cell (the gable's spot is the kennel's own,
  // web/office-draw-doghouse.js).
  EXIT = { kit: [...AT.exit] };
  DOORS = [
    { id: 'door.exit', kind: 'exit', at: [0, 7.05, 24] },
    ...WC.doors.map(d => ({
      id: 'door.wc.' + d.room,
      kind: 'wc',
      at: [(d.x0 + d.x1) / 2, WW.front.y + WW.front.t + 0.01, (WH.door + WH.outer) / 2],
    })),
    ...DOG_HOUSES.map((h, i) => ({ id: 'door.kennel.' + i, kind: 'kennel', at: [h.x, h.y, 0] })),
  ];
  DOORS.forEach(d => Object.freeze(Object.freeze(d.at) && d));
  Object.freeze(DOORS);

  WINDOWS = AT.windows.map((x, i) => ({ id: 'window.' + i, x }));
  // The pots are the scene's pot items (a pot can be moved): the middle of each one's cell, in the items' order (the
  // default's is OFFICE_PLACES.pots'). A hidden pot, or one put on something (`at`), is not dressed.
  POTS = (currentScene().items || [])
    .filter(p => p.def.id === 'pot' && !p.it.hide && !p.it.at)
    .map(({ it }, i) => ({ id: 'pot.' + i, x: it.x + 0.5, y: it.y + 0.5 }));
  // The two things the live office draws inline on its walls (web/office-draw.js): the bookshelf-like shelf in the
  // corridor between the zones (a free-standing box on the back wall; the scene's shelf items, each where it stands)
  // and the round clock on the left wall. The kit's own bookshelf and wall-decor clock are catalogue pieces, not
  // instances.
  CLOCK = [{ id: 'clock.left', at: [...AT.clock], size: [16, 18], face: 'left' }];
  SHELF = (currentScene().items || [])
    .filter(p => p.def.id === 'shelf' && !p.it.hide && !p.it.at)
    .map(({ it }) => shelfOf(it.id, it.x, it.y));
  KENNELS = DOG_HOUSES;
}
place();
SceneHooks.onBuilt(place);

const islandTrees = memoScene(() => ISLAND.decor.filter(d => d.kind === 'tree'));
const holidayTrees = () => {
  const keys = SeasonIsland.holidayTrees(ISLAND, W, H, 3, currentScene().holiday);
  return islandTrees().filter(d => keys.has(d.x + ',' + d.y));
};

const LISTS = {
  'wall.outer': () => WALLS.filter(w => w.kind === 'outer'),
  'wall.inner': () => WALLS.filter(w => w.kind === 'inner'),
  door: () => DOORS,
  window: () => WINDOWS,
  desk: () => DESKS,
  'plant.pot': () => POTS,
  clock: () => CLOCK,
  shelf: () => SHELF,
  kennel: () => KENNELS,
  'tree.island': islandTrees,
  'tree.holiday': holidayTrees,
};
for (const [id, list] of Object.entries(LISTS)) Labels.setInstances(id, list);
