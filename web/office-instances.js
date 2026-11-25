// Where the things of each label stand: the walls, doors, windows, pots, the clock and shelf, the desks, the kennels
// and the island's trees, in one place (docs/specs/2026-11-18-asset-labels-design.md §5.4). The drawing and the
// theme packs' overlays read these lists, so "a wreath on every door" needs no second copy of a door's place.
// Cells are scene cells (x right-down, y left-down), z in px up from the floor; the same numbers the drawing used.
import { Labels } from './labels.js';
import { SeasonIsland } from './season-island.js';
import { DESKS, DOG_HOUSES, FLOOR_Z, H, ISLAND, W, WALL, WC, currentScene, floorLift } from './office-scene.js';
import { SceneHooks, memoScene } from './scene-hooks.js';
import { SceneLayout } from './scene-layout.js';
import { ShellCut } from './shell-paint-cut.js';
import { OFFICE_PLACES as AT } from './office-places.js';
import { artU } from './mount-side.js';

// A wall is a run a -> b on the floor plan, z0..z1 up, and the side that faces the camera ('back' the one along x,
// 'left' along y, 'front' the one at the foot of the restroom block, 'east' its far end). t: how far the face the
// camera sees stands off the run (the restroom's front and east walls are seen from outside, across their thickness).
// lift: the px its foot stands over the lawn (a shell wall's its own floor's, strip.lv · FLOOR_Z, as
// web/shell-paint.js draws it: GĐ3 Task 14b; the restroom block's at its own level, WC.lv: GĐ3 Task 14 carry 1).
const wall = (id, kind, a, b, z1, face, t = 0, z0 = 0, lift = FLOOR_Z) => ({ id, kind, a, b, z0, z1, face, t, lift });
// The lift of what stands on the edge 'x,y,side' of the current scene's shell: its floor's (edgeLv: the higher cell
// beside it), FLOOR_Z raised, 0 flat or on the lawn.
const liftAt = (x, y, side) => (SceneLayout.shellOf(currentScene()).edgeLv(x, y, side) >= 1 ? FLOOR_Z : 0);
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
// Where the EXIT door's wreath hangs: on its leaf, whose middle stands u along its edge 'x,y,side' (web/decor-wall.js
// draws the leaf off a kit OFFICE_PLACES.exitLeaf back from it), a twentieth of a tile on, 24 px up.
const exitWreath = (x, y, side, u) => (side === 'n' ? [x + u + 0.05, y, 24] : [x, y + u + 0.05, 24]);
// The default's EXIT wreath (its leaf at OFFICE_PLACES.exit + exitLeaf, moved onto its opening by artU: GĐ5 R8 fix
// round 1, the PO): the catalogue's picture of the door (web/assets-cat-office.js, off EXIT.kit).
export const EXIT_WREATH = Object.freeze(
  exitWreath(AT.exit[0], AT.exit[1] + AT.exitLeaf, 'w', artU('door.exit', 0, 'w')),
);
// One door of the scene's shell ({ id, d, at }: web/build-shell.js doors) as a door instance: the EXIT (door.exit, its
// leaf u along the edge: its item's u) or a door (door.plain, door.glass, any later: its wreath over the edge's
// middle), lift its wall's (liftAt), lowered when the cutaway draws it as a sill outside Build mode (`cut`, a front
// edge: what the look hangs on it is left out then, as on the wall it stands in).
function shellDoor({ id, d, at }, cut) {
  const [x, y, side] = at.split(','),
    p = (currentScene().items || []).find(q => q.it && q.it.id === id),
    // (the EXIT's leaf at its art's point: artU, the opening's middle)
    u = artU(d, (p && p.it.u) || 0, side),
    exit = d === 'door.exit';
  return {
    id: exit ? 'door.exit' : 'door.' + id,
    kind: exit ? 'exit' : 'door',
    at: exit ? exitWreath(+x, +y, side, u) : side === 'n' ? [+x + 0.5, +y, 24] : [+x, +y + 0.5, 24],
    lift: liftAt(+x, +y, side),
    lowered: cut.has(at),
  };
}
// The shell's walls (its strips of kind 'wall', doors among them) as lines: the strips of one level that follow on
// along one row (seen from the front: 'back') or one column ('left'); the first of each today's office.back and
// office.left. lowered: a line of the walls the cutaway draws low outside Build mode (web/shell-paint-cut.js; a line
// never mixes them with others): what the look hangs on it (a garland) is left out while they are cut.
function shellWalls(cut) {
  const lines = [];
  let L = null;
  for (const s of SceneLayout.shellOf(currentScene()).strips) {
    if (s.k !== 'wall') {
      L = null;
      continue;
    }
    const n = s.side === 'n',
      front = cut.has(s.key);
    if (
      L &&
      L.n === n &&
      L.lv === s.lv &&
      L.front === front &&
      (n ? L.b[1] === s.y && L.b[0] === s.x : L.b[0] === s.x && L.b[1] === s.y)
    ) {
      L.b = n ? [s.x + s.n, s.y] : [s.x, s.y + s.n];
      continue;
    }
    lines.push((L = { n, lv: s.lv, front, a: [s.x, s.y], b: n ? [s.x + s.n, s.y] : [s.x, s.y + s.n] }));
  }
  const count = { true: 0, false: 0 };
  return lines.map(l => {
    const k = count[l.n]++,
      id = (l.n ? 'office.back' : 'office.left') + (k ? '.' + k : ''),
      w = wall(id, 'outer', l.a, l.b, WALL + 3, l.n ? 'back' : 'left', 0, 0, (l.lv >= 1 ? 1 : 0) * FLOOR_Z);
    if (l.front) w.lowered = true;
    return w;
  });
}
function place() {
  // the edges of the walls the cutaway lowers (a window, a clock on one: lowered, left undressed while cut)
  const cut = ShellCut.frontEdges(SceneLayout.paintOf(currentScene()));
  const { walls: WW, heights: WH } = WC,
    // the restroom block's floor (web/office-draw-restroom.js: its walls drawn from there)
    wcLift = (WC.lv ?? 1) * FLOOR_Z;
  WALLS = [
    ...shellWalls(cut),
    // (an island with no restroom, RestroomLogic.NONE: none of its walls)
    ...(WC.none
      ? []
      : [
          wall('wc.back', 'outer', [WC.x0, WC.y0], [WC.x1, WC.y0], WALL + 3, 'back', 0, 0, wcLift),
          wall(
            'wc.front',
            'outer',
            [WC.x0, WW.front.y],
            [WW.east.x, WW.front.y],
            WH.outer + 3,
            'front',
            WW.front.t,
            0,
            wcLift,
          ),
          wall(
            'wc.east',
            'outer',
            [WW.east.x, WW.east.y0],
            [WW.east.x, WW.east.y1],
            WH.outer + 3,
            'east',
            WW.east.t,
            0,
            wcLift,
          ),
          wall('wc.pantry', 'inner', [WW.pantry.x, WC.y0], [WW.pantry.x, WC.front], WH.room, 'left', 0, 0, wcLift),
          wall('wc.split', 'inner', [WW.split.x, WC.y0], [WW.split.x, WC.front], WH.room, 'left', 0, 0, wcLift),
        ]),
  ];
  // The EXIT door: the kit stands on `kit` (the cell), the door's leaf and sign are drawn off it by F.door
  // (web/decor-wall.js). The shell's doors are the scene's door items, wherever they stand (shellDoor; GĐ5 FW1 H1:
  // the list held only the default's EXIT, at its place). A door's `at` is where its wreath hangs: on the EXIT's leaf
  // or over a door's middle; on the restroom's front wall
  // over the middle of a doorway (the swing doors move, the wall above them does not), halfway between the door's top
  // and the wall's; a kennel's is its house's cell (the gable's spot is the kennel's own,
  // web/office-draw-doghouse.js).
  // (the default's kit where its door is drawn: moved with its leaf onto its opening, artU)
  EXIT = { kit: [AT.exit[0], artU('door.exit', AT.exit[1], 'w')] };
  // (lift as a wall's: the px over the lawn its `at` z counts from, the EXIT's its edge's floor's; a kennel's door is
  // the kennel's, on the lawn)
  DOORS = [
    ...SceneLayout.shellOf(currentScene()).doors.map(d => shellDoor(d, cut)),
    ...WC.doors.map(d => ({
      id: 'door.wc.' + d.room,
      kind: 'wc',
      at: [(d.x0 + d.x1) / 2, WW.front.y + WW.front.t + 0.01, (WH.door + WH.outer) / 2],
      lift: wcLift,
    })),
    ...DOG_HOUSES.map((h, i) => ({ id: 'door.kennel.' + i, kind: 'kennel', at: [h.x, h.y, 0], lift: 0 })),
  ];
  DOORS.forEach(d => Object.freeze(Object.freeze(d.at) && d));
  Object.freeze(DOORS);

  // The windows: the scene's wall.window items, those on a back wall ('x,y,n') in the items' order first (the
  // default's are OFFICE_PLACES.windows), then those on a left-hand wall ('x,y,w'; GĐ4b Task 9), so the default's
  // keep their places; x, y the point where the piece starts along its edge (its edge's x + u on a back wall, y + u on
  // a left-hand one), side its edge's side, lift its wall's (liftAt).
  const hung = d => (currentScene().items || []).filter(p => p.def.id === d && !p.it.hide && p.it.at);
  const wins = hung('wall.window').map(({ it }) => [...it.at.split(','), it.u || 0]);
  WINDOWS = [...wins.filter(e => e[2] === 'n'), ...wins.filter(e => e[2] === 'w')].map(([x, y, side, u], i) => ({
    id: 'window.' + i,
    x: side === 'n' ? +x + u : +x,
    y: side === 'n' ? +y : +y + u,
    side,
    lift: liftAt(+x, +y, side),
    lowered: cut.has(x + ',' + y + ',' + side),
  }));
  // The pots are the scene's pot items (a pot can be moved): the middle of each one's cell, in the items' order (the
  // default's is OFFICE_PLACES.pots'). A hidden pot, or one put on something (`at`), is not dressed.
  // dz: -FLOOR_Z for one on the lawn, off every floor run (US-22: drawn at the lawn's level, its dressing with it);
  // on a floor below the highest level, the difference
  const L = currentScene(),
    floors = L.shell && L.shell.floors,
    onFloor = (x, y) =>
      floors ? floors.some(f => f.y === y && x >= f.x && x < f.x + f.n) : x >= 0 && y >= 0 && x < L.W && y < L.H;
  POTS = (L.items || [])
    .filter(p => p.def.id === 'pot' && !p.it.hide && !p.it.at)
    .map(({ it }, i) => {
      const o = { id: 'pot.' + i, x: it.x + 0.5, y: it.y + 0.5 };
      // (on a floor, its own floor's level: floorLift, GĐ5 FW1 M5)
      const lift = onFloor(it.x, it.y) ? floorLift(it.x, it.y) : 0;
      if (lift !== FLOOR_Z) o.dz = lift - FLOOR_Z;
      return o;
    });
  // The two things the live office draws inline on its walls (web/office-draw.js): the bookshelf-like shelf in the
  // corridor between the zones (a free-standing box on the back wall; the scene's shelf items, each where it stands)
  // and the round clock on the left wall. The kit's own bookshelf and wall-decor clock are catalogue pieces, not
  // instances.
  // The clocks: the scene's clock items, each at its point artU(u) along its edge (the middle of its span:
  // web/mount-side.js), the middle of its mount (def.mount) up from its wall's floor (lift: liftAt); the first is
  // today's clock.left.
  CLOCK = hung('clock').map(({ it, def }, i) => {
    const [x, y, side] = it.at.split(','),
      u = artU('clock', it.u || 0),
      n = side === 'n';
    return {
      id: i ? 'clock.' + i : 'clock.left',
      at: [n ? +x + u : +x, n ? +y : +y + u, (def.mount[0] + def.mount[1]) / 2],
      size: [16, 18],
      face: n ? 'back' : 'left',
      lift: liftAt(+x, +y, side),
      lowered: cut.has(it.at),
    };
  });
  SHELF = (currentScene().items || [])
    .filter(p => p.def.id === 'shelf' && !p.it.hide && !p.it.at)
    .map(({ it }) => shelfOf(it.id, it.x, it.y));
  KENNELS = DOG_HOUSES;
}
place();
SceneHooks.onBuilt(place);

const islandTrees = memoScene(() => ISLAND.decor.filter(d => d.kind === 'tree'));
// The trees by the office that stand as the holiday's tree on a holiday (a Set of 'x,y', once per scene): round the
// office's legacy box (one of the two readers of it left, the scene module's header says), as SeasonIsland lays them.
export const holidayKeys = memoScene(() => SeasonIsland.holidayTrees(ISLAND, W, H, 3, currentScene().holiday));
const holidayTrees = () => {
  const keys = holidayKeys();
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
