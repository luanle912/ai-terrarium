// LayoutBuild.build(layout, { events, own, prev }) -> Built (docs/specs/2026-11-20-island-builder-design.md §5.2): the
// scene a layout document (web/layout-schema.js) describes. Pure: no DOM, no canvas, no React; every call builds new
// objects (the land's generated parts aside, shared with prev below; never written to).
// `events` are the events on (['christmas']): an event is an input of the build (spec 5.3), so its items stand and its
// cells are taken only in a build made with it, and turning it on or off is a new build, never a rewrite in place.
// `own`: the document is the user's own (the server's, web/scene-layout.js own()), not the untouched default (spec 10,
// 12.2). `prev`: the Built before an edit (the editor's); when the new build's land is the same (rev.land, landKey) the
// generated land is taken from it (BuildLand.make's base) instead of made again, about half the build's time. The
// default gets today's event: the build adds the event's pieces (LayoutDefault.eventItems) and takes their cells by
// name (EventLogic.TREE_CELLS, EventLandmark.take). A user's own document gets nothing by itself: an event
// item it holds stands, and blocks its mask's cells like any item, only while its event is on; while it is off the
// item is in `hidden` and its cells are walked over.
//   hidden  [{ id, d, cells }]: the document's event items whose event is off: not built, blocking nothing, their
//           cells (keys of the mask's non-'.' cells) kept for the editor (the overlap check, a dashed outline)
//   rev     { all, land, shell, items, nav }: the build's numbers, by part: land stays the same from build to build
//           while the size and the scenery items (their definitions and places) do, so a bake of the land (web/
//           sky-render.js) keyed by it can be kept; shell likewise while the floors, the paths and the cover do
//           (BuildShell.key: what of the shell goes into the island's bake; the walls and what hangs on them are
//           nodes, not baked); every other part, and all, is new on every build.
//           LayoutBuild.revOf(scene) is rev.all of the build whose legacy view (or Built) the scene is; any other
//           scene (a SceneWire copy, one read from a file) gets a number of its own below zero, once
//   frame   { LW, LH, OX, OY, FH } of the island's size (web/layout-frame.js)
//   island  the land (web/build-land.js), the ISLAND of today's scene
//   shell   the buildings, their levels, walls by edge, wall strips, rims, faces, stairs, doors and ground
//           (web/build-shell.js); buildings is shell.buildings. legacy STAIRS is its stairs (without id and top), DOOR
//           the EXIT door's (else the first door's, else the landing's: BuildLand.LANDING), W and H the box from the
//           origin of DOOR's building (0 in none), DOORS (not enumerable) its doors
//   holiday Set of 'x,y': the trees standing as the holiday's tree (the tree items flagged holiday); legacy.holiday too
//   items   [{ it, def, light }]: the document's items with their catalogue definitions, in document order, and the
//           index of the device light each lights (props.light, -1 for none); byId by item id
//   zones   the desk zones' boxes ({ x0, y0, x1, y1 }, x1 and y1 past the last cell), in ZONES' order
//   zoneAt(x, y)  the zone a cell is in: a zone's index, zones.length for the pantry, -1 in none (zoner below)
//   desks   [{ id, gx, gy, zone }]: the desks in document order (legacy DESKS' order), zone -1 outside every zone
//   grid    the walking grid (web/build-grid.js): BLOCK, LAWN_WALK and LAWN_WALK_ALL are read from it; DOG and
//           CRITTER mark where the dogs and the critters roam (web/build-places.js); canStep, cost and start are the
//           way people path over it (BuildGrid.nav)
//   seats, spots, props   the desks' seats, the idle spots (keyed by item) and the table of device lights
//                         (web/build-spots.js)
//   places  { stand }: where people with no desk stand to work (web/build-stand.js)
//   critters  { dogs, bears, birds, why: { bears } }: the animals the document asks for (its critters), each held to
//           Catalog.ANIMALS; with no igloo item no bears (bears 0, why.bears 'need-igloo', else null). legacy.critters
//           and legacy.kennelIds (each kennel's item id, DOG_HOUSES' order) too: web/office-critters-sync.js
//   draw    the drawing order, a graph over the items' rectangles (web/build-order.js): nodes, pos, slot, issues
//   issues  what the document asks that this phase cannot build ({ code, id, why }); the build goes on without it
//           (a size other than 'm' is one: the island is built medium)
//   legacy  the scene in the shape and under the names web/office-scene.js exports (adopt reads it); it also carries
//           the build's items, its table of device lights and its zoning, not enumerable (legacy.items,
//           legacy.propNames: PropUse follows it; legacy.zoning: zoneAt; legacy.spotKeys and legacy.stand: what
//           people hold, web/office-rebuilt.js), so a scene adopted from its legacy view, or sent through SceneWire,
//           still has them
//
// Every key of `legacy` is worked out from the document (docs/plans/2026-11-20-island-builder-gd1-plan.md, Tasks 6
// and 7). buildLegacy(edit) below is today's scene: the default document's build.
import { Catalog } from './catalog.js';
import './catalog-office.js';
import './catalog-pantry.js';
import './catalog-outdoor.js';
import './catalog-blocks.js';
import './catalog-scenery.js';
import './catalog-event.js';
import { LayoutFrame } from './layout-frame.js';
import { BuildLand } from './build-land.js';
import { BuildShell } from './build-shell.js';
import { BuildGrid } from './build-grid.js';
import { LayoutDefault } from './layout-default.js';
import { BuildSpots } from './build-spots.js';
import { BuildPlaces } from './build-places.js';
import { EventLogic } from './event-logic.js';
import { EventLandmark } from './event-landmark.js';
import { BuildOrder } from './build-order.js';
import { BuildStand } from './build-stand.js';
import { LayoutSlots } from './layout-slots.js';

// The projection's tile (px) and the walls' height (px), as today.
const TW = 16,
  TH = 8,
  WALL = 56;
let REV = 0;
// the land's number by what it is made from (landKey): one per size and scenery
const LANDS = new Map();
// the shell's number by what of it goes into the island's bake (BuildShell.key): one per floors, paths and cover, the
// last SHELLS_KEPT kept (a key dropped and seen again gets a new number: a bake keyed by it is only made again)
const SHELLS = new Map(),
  SHELLS_KEPT = 4;
// a Built -> the generated land it was made on (BuildLand.make's base), for a later build with { prev } (weakly)
const BASES = new WeakMap();
// a legacy view built here -> its build's rev; any other scene (a copy, one read from a file) -> a number of its own,
// below zero, so no two scenes share one (revOf)
const REVS = new WeakMap();
let OTHER = 0;
function revOf(scene) {
  const L = scene.legacy || scene;
  let r = REVS.get(L);
  if (!r) REVS.set(L, (r = { all: --OTHER }));
  return r.all;
}
const landKey = (size, items) =>
  size +
  items
    .filter(p => p.def.layer === 'scenery')
    .map(({ it, def }) => `|${def.id}@${it.x},${it.y},${it.f || 0}`)
    .join('');

// The edges of the wall runs of kind k: { side, x, y }, a run's edges in order along it.
function edgesOf(walls, k) {
  const out = [];
  for (const w of walls) {
    if (w.k !== k) continue;
    const [x, y, side] = w.e.split(',');
    for (let i = 0; i < w.n; i++) out.push(side === 'n' ? { side, x: +x + i, y: +y } : { side, x: +x, y: +y + i });
  }
  return out;
}
// Runs of the numbers in `cuts` ([a, b) between neighbours) in which `inside` finds something.
const bands = (cuts, inside) =>
  cuts
    .slice(1)
    .map((b, i) => [cuts[i], b])
    .filter(([a, b]) => a < b && inside(a, b));
const uniq = list => [...new Set(list)].sort((a, b) => a - b);

// The shell (phase 1): the desk zones are the boxes the glass walls (k 'low') bound, still four rectangles as today
// (general zones come in phase 3): the office's columns between the walls' x lines, up to the pantry's planter, that a
// glass wall runs across, by its rows between the walls' y lines that a glass wall runs along. Each glass edge counts
// in the zone on either side of it, the planter's in the pantry (zone ZONES.length, which drawSeg paints as such);
// SEGS lists them by zone, upright ones first, along each line in turn, and EDGE closes both ways across each.
function shellOf(walls, W, H) {
  const low = edgesOf(walls, 'low'),
    planter = edgesOf(walls, 'planter');
  const up = low.filter(e => e.side === 'w'),
    across = low.filter(e => e.side === 'n');
  const end = planter.length ? Math.min(...planter.map(e => e.x)) : W;
  const cols = bands(uniq([0, ...up.map(e => e.x).filter(x => x > 0 && x < end), end]), (a, b) =>
    across.some(e => e.x >= a && e.x < b),
  );
  const rows = bands(uniq([0, ...across.map(e => e.y).filter(y => y > 0 && y < H), H]), (a, b) =>
    up.some(e => e.y >= a && e.y < b),
  );
  const boxes = rows.flatMap(([y0, y1]) => cols.map(([x0, x1]) => ({ x0, y0, x1, y1 })));
  const zoneOf = (x, y) => boxes.findIndex(z => x >= z.x0 && x < z.x1 && y >= z.y0 && y < z.y1);
  const either = (a, b) => (a >= 0 ? a : b);
  const SEGS = [
    ...low.map(e =>
      e.side === 'w'
        ? { zi: either(zoneOf(e.x - 1, e.y), zoneOf(e.x, e.y)), v: true, X: e.x, y: e.y }
        : { zi: either(zoneOf(e.x, e.y - 1), zoneOf(e.x, e.y)), v: false, Y: e.y, x: e.x },
    ),
    ...planter.map(e => ({ zi: boxes.length, v: true, X: e.x, y: e.y })),
  ].sort((a, b) => a.zi - b.zi || b.v - a.v || (a.v ? a.X - b.X || a.y - b.y : a.Y - b.Y || a.x - b.x));
  const EDGE = new Set(),
    both = (a, b) => EDGE.add(a + '|' + b).add(b + '|' + a);
  for (const sg of SEGS)
    if (sg.v) both(sg.X - 1 + ',' + sg.y, sg.X + ',' + sg.y);
    else both(sg.x + ',' + (sg.Y - 1), sg.x + ',' + sg.Y);
  return {
    ZONES: boxes.map(z => ({ zx: z.x0, zy: z.y0 })),
    boxes,
    zoneOf,
    SEGS,
    EDGE,
    zoning: { boxes, pantryX: end, W, H },
  };
}
// Which zone a cell is in, from a build's zoning ({ boxes, pantryX, W, H }): a desk zone's index (its box), the pantry
// (boxes.length: the office floor from the planter's line on; none without a planter) or -1 (in none: a corridor, the
// lawn, anywhere off the office floor). Nothing allocated per call.
function zoner({ boxes, pantryX, W, H }) {
  const n = boxes.length;
  return (x, y) => {
    for (let i = 0; i < n; i++) {
      const z = boxes[i];
      if (x >= z.x0 && x < z.x1 && y >= z.y0 && y < z.y1) return i;
    }
    return x >= pantryX && x < W && y >= 0 && y < H ? n : -1;
  };
}

// The way in (legacy DOOR): the EXIT door, else the first door (BuildShell's doors: its inner cell, a person stepping
// in from 0.9 of a tile outside the edge); with no door at all the island's landing (BuildLand.LANDING).
function doorOf(doors, landing) {
  const d = doors.find(q => q.d === 'door.exit') || doors[0];
  if (d) return { tile: [...d.inner], pt: [...d.pt] };
  return { tile: [...landing], pt: [landing[0] + 0.5, landing[1] + 0.5] };
}
// Legacy W, H, for the readers not moved onto the shell yet: the box from the origin of the building the way in is in,
// 0 x 0 when it is in none.
function boxOf(shell, grid, [x, y]) {
  const i = grid.idx(x, y),
    b = i >= 0 ? shell.bld[i] : -1;
  return b < 0 ? { W: 0, H: 0 } : { W: shell.buildings[b].box[2], H: shell.buildings[b].box[3] };
}

// Blocks whose ground their own logic works out (web/build-spots.js: SMOKE, WC, DOG_HOUSES, BEARS), not their masks.
const OWN = new Set(['block.restroom', 'block.smoking', 'block.kennel', 'igloo']);
// The cells an item's mask takes ('#'), as keys: none for a hidden item, a wall-mounted one, scenery (part of the
// land), a block of OWN, or an event's piece in the default (whose cells the event reserves by name, see build); in a
// user's own document (own) an event's piece standing blocks its mask like any item.
const cellsOf = (it, def, ok) =>
  Catalog.footprint(def, it.f)
    .cells.filter(c => ok(c[2]))
    .map(([dx, dy]) => it.x + dx + ',' + (it.y + dy));
function solidOf({ it, def }, own) {
  if (def.block !== 'mask' || it.hide || it.at || def.layer === 'scenery' || OWN.has(def.id)) return [];
  if (def.event && !own) return [];
  return cellsOf(it, def, c => c === '#');
}
// The order today's code filled BLOCK in, after the desks: the shelf, the pots, the leftover
// cell at 26,13, the kitchen row, the bar (column by column) and the sofa's back row. BLOCK is only ever asked has();
// its order is kept so the phase-0 fixture holds (tests/fixtures/scene-default.json).
function todayOrder(W) {
  const out = ['9,0', '8,13', '19,13', '19,0', '26,13'];
  for (let x = 20; x < W; x++) out.push(x + ',0');
  for (let x = 22; x <= 25; x++) out.push(x + ',2', x + ',3');
  for (let x = 23; x <= 25; x++) out.push(x + ',5');
  return out;
}

// The items the events on place themselves in the default (LayoutDefault.eventItems: the big tree and the cathedral),
// after the document's items `docs` ({ id, d }): those of a definition the document already has left out. One whose id
// the document gives an item of another definition is added under a fresh id (its id with .2, .3, ...), so byId
// keeps both. (scene-layout.js adds them so too, for a scene from elsewhere.)
function eventAdds(docs, on) {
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
// The document's items with their definitions, then (the default only, not own) the items the events on place
// themselves (eventAdds): the default document never holds them, an event is an input of the build. An item of an
// event stands only while that event is on; one the document holds while its event is off goes to `hidden`.
function place(layout, on, issues, own, hidden) {
  const out = [];
  let ids = null;
  for (let it of [...layout.items, ...(own ? [] : eventAdds(layout.items, on))]) {
    const def = Catalog.get(it.d);
    if (!def) {
      issues.push({ code: 'item.def', id: it.id, why: `no catalogue definition ${it.d}` });
      continue;
    }
    // a piece placed by on + slot alone (no x, y: the editor's) stands in its host's slot: the build's item is a copy
    // with the whole cell and the rest (nudge) worked out, so everything downstream reads x, y + nudge as for the
    // default's pieces; z is the host's surface.z (office-draw-paint.js painted)
    if (!it.at && !Number.isInteger(it.x) && !Number.isInteger(it.y) && Array.isArray(it.on)) {
      ids ??= new Map(layout.items.map(q => [q.id, q]));
      const host = ids.get(it.on[0]),
        hd = host && !host.on && Catalog.get(host.d),
        at = hd && Number.isInteger(it.slot) ? LayoutSlots.place(host, hd, it.slot) : null;
      if (at) it = { ...it, ...at };
    }
    // a place the build cannot work out (no x, y and no host's slot) is left out, never a NaN
    if (!it.at && !(Number.isInteger(it.x) && Number.isInteger(it.y)))
      issues.push({ code: 'top.place', id: it.id, why: 'no x, y and no slot of a host (on + slot) to stand in' });
    else if (!def.event || on.has(def.event)) out.push({ it, def });
    else hidden.push({ id: it.id, d: it.d, cells: it.at ? [] : cellsOf(it, def, c => c !== '.') });
  }
  return out;
}

// The animals a document asks for, as its scene has them (built.critters above).
function crittersOf(c, igloo) {
  const A = Catalog.ANIMALS,
    n = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
  return Object.freeze({
    dogs: n(c && c.dogs, A.dog),
    bears: igloo ? n(c && c.bears, A.bear) : 0,
    birds: A.bird > 0 && !!c && c.birds === true,
    why: Object.freeze({ bears: igloo ? null : 'need-igloo' }),
  });
}

function build(layout, { events, own = false, prev = null } = {}) {
  const on = new Set(events || []),
    issues = [],
    hidden = [];
  // Only the medium island is built until phase 4a: a document of another size is built as a medium one (the page
  // never stops on a size a later version wrote), the document itself left as it is.
  if (layout.size !== 'm') {
    issues.push({ code: 'size', id: null, why: `size ${layout.size} is built as the medium island in this version` });
    layout = { ...layout, size: 'm' };
  }
  const items = place(layout, on, issues, own, hidden);
  const frame = LayoutFrame.of(layout.size),
    lk = landKey(layout.size, items),
    same = prev && prev.rev && LANDS.has(lk) && LANDS.get(lk) === prev.rev.land;
  const land = BuildLand.make(layout, items, issues, own, (same && BASES.get(prev)) || null),
    { FLOOR_Z, ISLAND, HOLIDAY } = land;
  // The walls rise this many tiles' worth up the screen (16 px a tile): a sprite standing on a cell that close behind
  // either wall, in a screen column the wall covers, is (partly) hidden by it, so the scene draws such sprites before
  // the walls (web/office-draw.js). For the drawing order one row more: what stands on a cell has its foot at the
  // cell's middle, and the walls' outer faces are set back from the cells' edge.
  const WALL_REACH = Math.floor((WALL + 3 + FLOOR_Z) / (2 * TH)),
    DRAW_REACH = WALL_REACH + 1;
  // The blocks (the smoking corner, the restroom, the kennels, the igloo), each by its own logic on its item's
  // rectangle; the smoking corner's pad is entered only through its entrance. In the user's own document a smoking
  // corner, an igloo (and a bench, BuildLand) it does not hold is not there (SMOKE NO_SMOKE, no bears); the default
  // gets the land's own.
  const blocks = BuildSpots.blocks(items, ISLAND, WALL, issues, own),
    { SMOKE, WC, DOG_HOUSES } = blocks;
  // Where people may stand: the walking grid over the island, read back as today's sets. The shell over it: the
  // buildings, their walls by edge, stairs and doors (web/build-shell.js); legacy STAIRS, DOOR, W and H from it.
  const grid = BuildGrid.make(ISLAND.bounds),
    solid = items.flatMap(p => solidOf(p, own));
  const SHELL = BuildShell.make({ layout, items, grid, wc: WC }),
    STAIRS = SHELL.stairs.map(({ side, x, y, len }) => ({ side, x, y, len })),
    DOOR = doorOf(SHELL.doors, BuildLand.LANDING[layout.size]),
    { W, H } = boxOf(SHELL, grid, DOOR.tile);
  const shell = shellOf(layout.walls, W, H);
  SMOKE.shut.forEach(e => shell.EDGE.add(e));
  const desks = items.filter(p => p.def.limit === 'desk'),
    DESKS = desks.map(({ it }) => ({ gx: it.x, gy: it.y, zone: shell.zoneOf(it.x, it.y) }));
  // The Christmas event, while on, takes the big tree's cells indoors and the cathedral's ground in the default (by
  // name: its items are not in the document): nobody walks over them, and the dogs and critters keep off the
  // cathedral. A user's own document takes only what its own event items' masks take (solid, above).
  const xmas = !own && on.has('christmas'),
    tree = xmas ? EventLogic.TREE_CELLS : [];
  const LAWN_WALK_ALL = BuildGrid.walk(grid, {
    floors: layout.floors,
    island: ISLAND,
    solid: [...solid, ...tree],
    blocks: { smoke: SMOKE, wc: WC, houses: DOG_HOUSES },
  });
  // The animals' places, the event's idle spots and the fates' lawn: last, from that lawn.
  const den = BuildLand.DEN[layout.size];
  const places = BuildPlaces.make({ W, H, TH, WALL_REACH, ISLAND, STAIRS, lawn: LAWN_WALK_ALL, blocks, den });
  const { DOG_ROAM, DOG_PLACES, DOG_ROAM_WINTER, DOG_PLACES_WINTER } = places;
  const LAWN_WALK = BuildGrid.keep(grid, ISLAND, { bears: places.BEARS, off: xmas ? EventLandmark.WALK_OFF : [] });
  const blocked = f => (f & (BuildGrid.FLOOR | BuildGrid.PERSON)) === BuildGrid.FLOOR;
  const BLOCK = grid.keys([...desks.flatMap(p => solidOf(p)), ...todayOrder(W), ...solid, ...tree], blocked);
  // The lawn the Christmas landmark stands on (web/event-landmark.js): the very collections people and dogs path over.
  const EVENT_LAND = {
    walk: LAWN_WALK,
    roam: DOG_ROAM,
    roamList: DOG_PLACES.roamList,
    also: [{ roam: DOG_ROAM_WINTER, roamList: DOG_PLACES_WINTER.roamList }],
  };
  if (xmas) EventLandmark.take(EVENT_LAND);
  for (const k of DOG_ROAM) grid.set(k, BuildGrid.DOG);
  for (const k of DOG_ROAM_WINTER) grid.set(k, BuildGrid.CRITTER);
  // The spot beside the big tree (EventIdle's 'gift', the last) is the tree's: a user's own document with no big tree
  // (standing or hidden: the spots stay the same whichever way the event turns) has none.
  if (own && ![...items, ...hidden].some(p => (p.def ? p.def.id : p.d) === 'event.big-tree')) {
    const E = places.EVENT_IDLE;
    places.EVENT_IDLE = { ...E, spots: E.spots.filter(s => s.act !== 'gift') };
  }
  const { spots, idle } = BuildSpots.spots(items, { blocks, island: ISLAND, eventIdle: places.EVENT_IDLE });
  const props = BuildSpots.props(items, blocks.extra),
    seats = BuildSpots.seats(items);
  // where people with no desk stand to work (web/build-stand.js)
  const stand = BuildStand.make(grid, { seats, spots: idle, door: DOOR, stairs: STAIRS, off: WC ? WC.floor : [] });
  for (const p of items) p.light = props.light(p.it.id);
  const draw = BuildOrder.make({
    items,
    walls: layout.walls,
    segs: shell.SEGS,
    floors: layout.floors,
    grid,
    legacyZ: BuildOrder.legacyZ(items),
  });
  for (const d of draw.issues)
    issues.push({
      id: null,
      why: d.ids ? `a ring in the drawing order: ${d.ids}` : `a walkable cell in ${d.id}`,
      ...d,
    });
  const rev = ++REV,
    sk = BuildShell.key(layout);
  if (!LANDS.has(lk)) LANDS.set(lk, rev);
  // the last few shells only (an editor session makes one per floor edit): a key used again moves to the newest
  const shellRev = SHELLS.has(sk) ? SHELLS.get(sk) : rev;
  SHELLS.delete(sk);
  SHELLS.set(sk, shellRev);
  if (SHELLS.size > SHELLS_KEPT) SHELLS.delete(SHELLS.keys().next().value);
  const legacy = {
    ...{ W, H, TW, TH, WALL, ISLAND, FLOOR_Z, ...frame, STAIRS, LAWN_WALK, WALL_REACH, DRAW_REACH },
    ...{ SMOKE, WC, WC_WALK: new Set(WC.walk), BACK_X1: WC.x1, DOG_HOUSES, LAWN_WALK_ALL, PAVED: new Set(SMOKE.paved) },
    ...places,
    EVENT_LAND,
    ...{ ZONES: shell.ZONES, PANTRY_ZONE: shell.boxes.length, DESKS, BLOCK, IDLE_SPOTS: idle, SEGS: shell.SEGS },
    ...{ EDGE: shell.EDGE, DOOR },
  };
  // The way people walk it, from the sets just built (web/office-util.js bfs and startCell read it).
  BuildGrid.nav(grid, legacy);
  Object.defineProperty(legacy, 'items', { value: items });
  Object.defineProperty(legacy, 'propNames', { value: props.names });
  // the zones' boxes and the pantry's line, for zoneAt (web/office-scene.js: zoner over them)
  Object.defineProperty(legacy, 'zoning', { value: shell.zoning });
  // what the draw order is made from besides the items, for a scene adopted from elsewhere (SceneLayout.drawOf)
  Object.defineProperty(legacy, 'shell', { value: { walls: layout.walls, floors: layout.floors } });
  // every door on its edge (BuildShell's doors; DOOR above is the way in among them)
  Object.defineProperty(legacy, 'DOORS', { value: SHELL.doors });
  // what people hold across layouts (web/office-rebuilt.js): each idle spot's key, and where the deskless stand
  Object.defineProperty(legacy, 'spotKeys', { value: spots.map(s => s.key) });
  Object.defineProperty(legacy, 'stand', { value: stand });
  // the holiday's trees, for SeasonIsland.holidayTrees through the scene (web/office-draw.js, web/office-instances.js)
  Object.defineProperty(legacy, 'holiday', { value: HOLIDAY });
  // whether the document is the user's own: then the event's pieces stand only as its items (SceneLayout.stands)
  Object.defineProperty(legacy, 'own', { value: own });
  // the animals, and each kennel's item id (a dog keeps its kennel by it: web/office-critters-sync.js)
  const critters = crittersOf(layout.critters, blocks.igloo);
  Object.defineProperty(legacy, 'critters', { value: critters });
  Object.defineProperty(legacy, 'kennelIds', { value: blocks.kennelIds });
  // the build's numbers (rev below), for what is keyed by the scene's build (revOf)
  const revs = { all: rev, land: LANDS.get(lk), shell: shellRev, items: rev, nav: rev };
  REVS.set(legacy, revs);
  const built = {
    rev: revs,
    frame: { ...frame },
    island: ISLAND,
    holiday: HOLIDAY,
    shell: SHELL,
    buildings: SHELL.buildings,
    zones: shell.boxes,
    zoneAt: zoner(shell.zoning),
    desks: desks.map(({ it }, i) => ({ id: it.id, ...DESKS[i] })),
    grid,
    items,
    byId: new Map(items.map(p => [p.it.id, p])),
    seats,
    spots,
    places: { stand },
    critters,
    props,
    draw,
    issues,
    hidden,
    legacy,
  };
  BASES.set(built, land.base);
  return built;
}

// Today's scene in the legacy shape: build(LayoutDefault.make()).legacy. `edit` (tests/fixtures/perturb.mjs,
// tests/layout-frame.test.mjs) changes the default document first, each a function from today's value to the one to
// build: edit.island(ISLAND) the land (the decor it hands back stands as items), edit.desks(DESKS) the desks (as desk
// items, in their place in the document), edit.door(DOOR) the way in (the EXIT door and the left wall's opening).
const DECOR = new Set(['tree', 'bush', 'rock', 'mushroom']);
export function buildLegacy(edit = {}) {
  const doc = LayoutDefault.make();
  if (edit.island || edit.desks || edit.door) {
    const L = build(doc).legacy;
    if (edit.island) {
      const I = edit.island({ ...L.ISLAND, decor: L.ISLAND.decor.slice() }),
        want = I.decor.filter(d => DECOR.has(d.kind)),
        has = (d, it) => d.kind === it.d && d.x === it.x && d.y === it.y;
      doc.items = doc.items.filter(it => !DECOR.has(it.d) || want.some(d => has(d, it)));
      for (const d of want)
        if (!doc.items.some(it => has(d, it)))
          doc.items.push({ id: `${d.kind}.${d.x}.${d.y}`, d: d.kind, x: d.x, y: d.y });
    }
    if (edit.desks) {
      const first = doc.items.findIndex(it => it.d === 'desk'),
        desks = edit
          .desks(L.DESKS.map(d => ({ ...d })))
          .map((d, i) => ({ id: 'desk.' + i, d: 'desk', x: d.gx, y: d.gy }));
      doc.items = doc.items.filter(it => it.d !== 'desk');
      doc.items.splice(first, 0, ...desks);
    }
    if (edit.door) {
      const [x, y] = edit.door({ tile: [...L.DOOR.tile], pt: [...L.DOOR.pt] }).tile;
      doc.items.find(it => it.d === 'door.exit').at = `${x},${y},w`;
      const white = { k: 'wall', st: 'white' },
        left = [
          { e: '0,0,w', n: y, ...white },
          { e: `0,${y},w`, n: 1, ...white, open: 'door' },
          { e: `0,${y + 1},w`, n: L.H - y - 1, ...white },
        ];
      doc.walls = [...doc.walls.filter(w => !(w.k === 'wall' && w.e.endsWith(',w'))), ...left];
    }
  }
  return build(doc).legacy;
}

export const LayoutBuild = { build, zoner, eventAdds, revOf };
