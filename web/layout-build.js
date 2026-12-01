// LayoutBuild.build(layout, { events, own, prev }) -> Built (docs/specs/2026-11-20-island-builder-design.md §5.2): the
// scene a layout document (web/layout-schema.js) describes. Pure: no DOM, no canvas, no React; every call builds new
// objects (the land's generated parts aside, shared with prev below; never written to).
// `events` are the events on (['christmas']): an event is an input of the build (spec 5.3), so its items stand and its
// cells are taken only in a build made with it, and turning it on or off is a new build, never a rewrite in place.
// They carry the shown season too when a definition's `when` names it ('winter': SceneLayout.occasions, R6).
// `own`: the document is the user's own (the server's, web/scene-layout.js own()), not the untouched default (spec 10,
// 12.2). `prev`: the Built before an edit (the editor's); when the new build's land is the same (rev.land, landKey) the
// generated land is taken from it (BuildLand.make's base) instead of made again, about half the build's time. The
// default gets today's event: the build adds the event's pieces (LayoutDefault.eventItems) where they have room
// (web/build-event.js: one with none is left out, an issue event.blocked) and takes their cells by name (the big
// tree's, the church's EventLandmark.walkOff / roamOff). A user's own document gets nothing by itself: an event
// item it holds stands, and blocks its mask's cells like any item, only while its event is on; while it is off the
// item is in `hidden` and its cells are walked over. The church is no event's (GĐ3 Task 12): it stands all year where
// the document puts it, and its dogs keep off its roamOff.
//   hidden  [{ id, d, cells, x, y, f }]: the document's event items whose event is off (and those whose `when` is):
//           not built, blocking nothing, their cells (keys of the mask's non-'.' cells) kept for the editor (the
//           overlap check, a dashed outline)
//   rev     { all, land, art, shell, items, nav }: the build's numbers, by part: land stays the same from build to
//           build while the size and the land's items (BuildLand.LAND_DEFS: their definitions, places, s, a and o)
//           do; art likewise, but of a lake's options o only lotus (what the island's image draws: the ducks, the fish
//           and the duckweed are drawn every frame, GĐ4b Task 10), so the island's image (web/office-draw.js
//           imageKey) keyed by it is kept when they are switched; shell likewise while the floors, the paths
//           and the cover do (BuildShell.key: what of the shell goes into the island's bake; the walls and what hangs
//           on them are nodes, not baked); every other part, and all, is new on every build.
//           LayoutBuild.revOf(scene) is rev.all of the build whose legacy view (or Built) the scene is; any other
//           scene (a SceneWire copy, one read from a file) gets a number of its own below zero, once
//   frame   { LW, LH, OX, OY, FH } of the island's size (web/layout-frame.js)
//   island  the land (web/build-land.js), the ISLAND of today's scene
//   shell   the buildings, their levels, walls by edge, wall strips, rims, faces, stairs, doors and ground
//           (web/build-shell.js); buildings is shell.buildings. legacy STAIRS is its stairs (without id and top), DOOR
//           the EXIT door's (else the first door's, else the landing, below), W and H the box from the
//           origin of DOOR's building (0 in none), DOORS (not enumerable) its doors
//   holiday Set of 'x,y': the trees standing as the holiday's tree (the tree items flagged holiday); legacy.holiday too
//   items   [{ it, def, light }]: the document's items with their catalogue definitions, in document order, and the
//           index of the device light each lights (props.light, -1 for none), and for the default's big tree its
//           drawing parts as before (cover, BuildEvent.cover); byId by item id
//   zones   the zones the walls close off (web/build-zones.js Zone[]): the work zones (a desk's seat in them) first,
//           in legacy ZONES' order, then the rest; each with its project from the document's zones
//   zoneAt(x, y)  the zone a cell is in: a zone's index, -1 off the floor
//   zoneIssues  the document's zone seeds that give no work zone its project ({ code: 'zone.seed', id, cells }): the
//           source LayoutRules reads its zone.seed warnings from
//   onPath  (x, y) whether the cell is a path's (a trail's or a run of tiles'): what an off-path piece keeps off
//   landing  [x, y] the cell people come onto the island by, the boat dock (BuildLand.LANDING, GĐ5 Q2): where the
//           reach flood starts, the way in of an island with no door, the start of the walk to a desk no door or
//           stairs reach (web/office-zones.js entryFor)
//   desks   [{ id, gx, gy, zone }]: the desks in document order (legacy DESKS' order), zone the work zone its first
//           seat on the floor is in, -1 for none; deskIndex Map desk id -> its index there; entries (Int16Array by
//           desk) the index in shell.doors of the door its owner comes in by, -1 none (web/build-entries.js)
//   exits   (Int16Array by grid cell) the index in shell.doors of the door nearest by steps to someone starting at
//           that cell, -1 none: the door they leave by (web/build-exits.js, GĐ5 Q4)
//   grid    the walking grid (web/build-grid.js): BLOCK, LAWN_WALK and LAWN_WALK_ALL are read from it; DOG and
//           CRITTER mark where the dogs and the critters roam (web/build-places.js); canStep, cost and start are the
//           way people path over it (BuildGrid.nav)
//   seats, spots, props   the desks' seats, the idle spots (keyed by item) and the table of device lights
//                         (web/build-spots.js)
//   places  { stand, groups, arrive }: where people with no desk stand to work and in which groups (web/build-stand.js,
//           GĐ5 Q5); where people arrive (GĐ5 Q1, Task 3), frozen: dock the landing's cell (a copy), lawn the fates'
//           lawn (FATE_PLACES.lawn, the very list: the open lawn a parachute, a balloon, a beam or a bird sets someone
//           down on)
//   critters  { dogs, bears, birds, why: { bears } }: the animals the document asks for (its critters), each held to
//           Catalog.ANIMALS; with no igloo item no bears (bears 0, why.bears 'need-igloo', else null). legacy.critters
//           and legacy.kennelIds (each kennel's item id, DOG_HOUSES' order) too: web/office-critters-sync.js
//   draw    the drawing order, a graph over the items' rectangles (web/build-order.js): nodes, pos, slot, issues
//   issues  what the document asks that this phase cannot build ({ code, id, why }); the build goes on without it
//   size    the document's island size ('s' | 'm' | 'l'): its land (IslandLand.landOf), frame, LANDING and DEN
//   limits  the item limits of that size (Catalog.limitsOf(size))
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
import './catalog-build.js';
import { LayoutFrame } from './layout-frame.js';
import { BuildLand } from './build-land.js';
import { BuildShell } from './build-shell.js';
import { BuildZones } from './build-zones.js';
import { BuildGrid } from './build-grid.js';
import { LayoutDefault } from './layout-default.js';
import { BuildSpots } from './build-spots.js';
import { BuildPlaces } from './build-places.js';
import { BuildWallShade } from './build-wall-shade.js';
import { EventLandmark } from './event-landmark.js';
import { BuildEvent } from './build-event.js';
import { BuildOrder } from './build-order.js';
import { BuildStand } from './build-stand.js';
import { BuildExits } from './build-exits.js';
import { BuildEntries } from './build-entries.js';
import { LayoutSlots } from './layout-slots.js';
import { LayoutLand } from './layout-land.js';

// The projection's tile (px) and the walls' height (px), as today.
const TW = 16,
  TH = 8,
  WALL = 56;
let REV = 0;
// the land's number by what it is made from (landKey): one per size and scenery, the last LANDS_KEPT kept (since
// GĐ4b every move of a lake, a mountain or what rides one is a new key: the fix wave, M7; a key dropped and seen again
// gets a new number, so its land is only built again)
const LANDS = new Map(),
  LANDS_KEPT = 16;
// the same of the land's art (landKey with art: rev.art)
const ARTS = new Map();
// k's number in map (rev when new), k made the newest, the oldest dropped past n
function kept(map, k, rev, n) {
  const v = map.has(k) ? map.get(k) : rev;
  map.delete(k);
  map.set(k, v);
  if (map.size > n) map.delete(map.keys().next().value);
  return v;
}
// the shell's number by what of it goes into the island's bake (BuildShell.key): one per floors, paths and cover, the
// last SHELLS_KEPT kept (a key dropped and seen again gets a new number: a bake keyed by it is only made again)
const SHELLS = new Map(),
  SHELLS_KEPT = 4;
// a Built -> the generated land it was made on with its scenery built (BuildLand.make's base), for a later build with
// { prev } and the same landKey (weakly)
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
// the land's key (BuildLand.LAND_DEFS: the scenery, the pavilions, the fishing chairs; their place, flip, shape tile
// s, options o and hide), so the land and its scenery are built again only when one of them changes; with art, of o
// only lotus (the art's key, rev.art: what the island's image draws)
const landKey = (size, items, art = false) =>
  size +
  items
    .filter(p => BuildLand.LAND_DEFS.has(p.def.id))
    .map(({ it, def }) => {
      const s = it.s ? it.s[0] + ',' + it.s[1] : '',
        a = it.a ? it.a[0] + ',' + it.a[1] : '',
        o = !it.o ? '' : art ? (it.o.lotus === false ? 'nolotus' : '') : JSON.stringify(it.o);
      return `|${def.id}@${it.x},${it.y},${it.f || 0},${s},${a},${o},${it.hide ? 1 : 0}`;
    })
    .join('');

// The way in (legacy DOOR): the EXIT door, else the first door (BuildShell's doors: its inner cell, a person stepping
// in from 0.9 of a tile outside the edge); with no door at all the landing, the boat dock (BuildLand.LANDING).
function doorOf(doors, way) {
  const d = doors.find(q => q.d === 'door.exit') || doors[0];
  if (d) return { tile: [...d.inner], pt: [...d.pt] };
  return { tile: [...way], pt: [way[0] + 0.5, way[1] + 0.5] };
}
// Legacy W, H, for the readers not moved onto the shell yet: the box from the origin of the building the way in is in,
// 0 x 0 when it is in none. An island with no door has its way in at the dock since GĐ5 Task 3; its box is still
// read at the cell its way in had before (BOX_AT), so what W and H rule (the dogs' lawn, who is outdoors) stays put.
// (the extra-small island, R5, had no way in before: one cell in from its dock)
const BOX_AT = Object.freeze({ xs: [8, 9], s: [5, 7], m: [-1, 7], l: [-4, 7] });
// Whether a person may stand on cell c, come to it from its neighbour `from` across no wall (a door lets them by).
function standBy(grid, shell, c, from) {
  const i = grid.idx(c[0], c[1]);
  if (i < 0 || !(grid.flags[i] & BuildGrid.PERSON)) return false;
  const j = c[1] === from[1] ? grid.idx(Math.max(c[0], from[0]), c[1]) : grid.idx(c[0], Math.max(c[1], from[1])),
    e = j < 0 ? 0 : c[1] === from[1] ? shell.edgeW[j] : shell.edgeN[j],
    E = BuildShell.E;
  return !(e & (E.WALL | E.LOW | E.PLANTER)) || (e & E.DOOR) !== 0;
}
function boxOf(shell, grid, [x, y]) {
  const i = grid.idx(x, y),
    b = i >= 0 ? shell.bld[i] : -1;
  return b < 0 ? { W: 0, H: 0 } : { W: shell.buildings[b].box[2], H: shell.buildings[b].box[3] };
}

// Blocks whose ground their own logic works out (web/build-spots.js: SMOKE, WC, DOG_HOUSES, BEARS), not their masks.
const OWN = new Set(['block.restroom', 'block.smoking', 'block.kennel', 'igloo']);
// The cells an item's mask takes ('#'), as keys: none for a hidden item, a wall-mounted one, scenery (part of the
// land), a block of OWN, or an event's piece (BuildEvent.PIECES) in the default (whose cells are reserved by name);
// in a user's own document (own) an event's piece standing blocks its mask like any item. A mask drawn as parts of its
// cover (Catalog.parts: no parts of its own) blocks its '.' cells too unless its definition says holes: 'front'.
const cellsOf = (it, def, ok) =>
  Catalog.footprint(def, it.f)
    .cells.filter(c => ok(c[2]))
    .map(([dx, dy]) => it.x + dx + ',' + (it.y + dy));
function holesOf({ it, def }) {
  if (def.parts || def.holes === 'front' || !Catalog.parts(def, it.f)) return [];
  const { w, h, cells } = Catalog.footprint(def, it.f),
    taken = new Set(cells.map(([dx, dy]) => dx + ',' + dy)),
    out = [];
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++) if (!taken.has(dx + ',' + dy)) out.push(it.x + dx + ',' + (it.y + dy));
  return out;
}
function solidOf(p, own) {
  const { it, def } = p;
  if (def.block !== 'mask' || it.hide || it.at || def.layer === 'scenery' || OWN.has(def.id)) return [];
  if ((def.event || BuildEvent.PIECES.has(def.id)) && !own) return [];
  return [...cellsOf(it, def, c => c === '#'), ...holesOf(p)];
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

// The document's items with their definitions, then (the default only, not own) the items the events on place
// themselves (BuildEvent.adds: on the medium island only) where they have room (BuildEvent.fit): the default document
// never holds them, an event is an input of the build. An item of an event stands only while that event is on; one
// the document holds while its event is off goes to `hidden`. So does one of a definition shown only at times (`when`,
// the snowman: Catalog.shownIn) while none of them is on.
const placeOf = ({ x, y, f }) => ({ x, y, f: f || 0 });
function place(layout, on, issues, own, hidden) {
  const out = [];
  let ids = null;
  const adds = own ? [] : BuildEvent.fit(layout, BuildEvent.adds(layout.items, on, layout.size), issues);
  for (let it of [...layout.items, ...adds]) {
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
    // (the default's big tree drawn as before its mask took the 2 x 2: BuildEvent.cover, the PO's call)
    else if (Catalog.shownIn(def, on))
      out.push(!own && def.id === BuildEvent.TREE ? { it, def, cover: BuildEvent.cover(it) } : { it, def });
    else hidden.push({ id: it.id, d: it.d, cells: it.at ? [] : cellsOf(it, def, c => c !== '.'), ...placeOf(it) });
  }
  return out;
}

// The cells the paths take, as 'x,y': the trails' (the land's paths) and the runs of tiles' (the shell's).
function pathCells(island, shell) {
  const out = new Set(island.paths.cells);
  for (const p of shell.paths) for (let x = p.x; x < p.x + p.n; x++) out.add(x + ',' + p.y);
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
  const items = place(layout, on, issues, own, hidden);
  const frame = LayoutFrame.of(layout.size),
    lk = landKey(layout.size, items),
    ak = landKey(layout.size, items, true),
    same = prev && prev.rev && LANDS.has(lk) && LANDS.get(lk) === prev.rev.land;
  // The land's own places (the bench, the smoking corner's, the restroom's) stand in for a missing item only in the
  // default on the medium island, the land drawn round today's office: the small and large islands have none (GĐ4a,
  // PO: a place people act at is there only once placed)
  const office = !!BuildLand.LAND[layout.size].office,
    bare = own || !office;
  const land = BuildLand.make(layout, items, issues, bare, (same && BASES.get(prev)) || null),
    { FLOOR_Z, ISLAND, HOLIDAY } = land;
  // a flower off the land (a document saved before surface.land, not brought up by LayoutMigrate): never drawn
  if (layout.cover.length) {
    const off = LayoutLand.off(layout);
    if (layout.cover.some(c => off(c.x, c.y)))
      ISLAND.decor = ISLAND.decor.filter(d => !Catalog.COVER.has(d.kind) || !off(d.x, d.y));
  }
  // The walls rise this many tiles' worth up the screen (16 px a tile): a sprite standing on a cell that close behind
  // either wall, in a screen column the wall covers, is (partly) hidden by it, so the scene draws such sprites before
  // the walls (web/office-draw.js). For the drawing order one row more: what stands on a cell has its foot at the
  // cell's middle, and the walls' outer faces are set back from the cells' edge.
  const WALL_REACH = Math.floor((WALL + 3 + FLOOR_Z) / (2 * TH)),
    DRAW_REACH = WALL_REACH + 1;
  // The blocks (the smoking corner, the restroom, the kennels, the igloo), each by its own logic on its item's
  // rectangle; the smoking corner's pad is entered only through its entrance. In the user's own document a smoking
  // corner, an igloo (and a bench, BuildLand) it does not hold is not there (SMOKE NO_SMOKE, no bears); the default
  // gets the land's own on the medium island (bare above).
  const blocks = BuildSpots.blocks(items, ISLAND, WALL, issues, bare, layout.floors),
    { SMOKE, WC, DOG_HOUSES } = blocks;
  // Where people may stand: the walking grid over the island, read back as today's sets. The shell over it: the
  // buildings, their walls by edge, stairs and doors (web/build-shell.js); legacy STAIRS, DOOR, W and H from it.
  const grid = BuildGrid.make(ISLAND.bounds),
    solid = items.flatMap(p => solidOf(p, own));
  const SHELL = BuildShell.make({ layout, items, grid, wc: WC }),
    STAIRS = SHELL.stairs.map(({ side, x, y, len }) => ({ side, x, y, len })),
    DOOR = doorOf(SHELL.doors, BuildLand.LANDING[layout.size]),
    { W, H } = boxOf(SHELL, grid, SHELL.doors.length ? DOOR.tile : BOX_AT[layout.size]);
  // The zones from the shell's walls (web/build-zones.js): a desk is in the work zone its seat is in. Legacy ZONES,
  // SEGS and the zoning (zoneAt; the pantry one past the work zones) from them, as today; EDGE closes both ways across
  // each of SEGS.
  const desks = items.filter(p => p.def.limit === 'desk'),
    seats = BuildSpots.seats(items),
    seatsOf = new Map(desks.map(({ it }) => [it.id, []]));
  for (const s of seats) if (seatsOf.has(s.item)) seatsOf.get(s.item).push(s.tile);
  const Z = BuildZones.make({
      shell: SHELL,
      grid,
      desks: desks.map(({ it }) => ({ id: it.id, seats: seatsOf.get(it.id) })),
      seeds: layout.zones,
    }),
    LZ = BuildZones.legacy(Z, SHELL, grid);
  const EDGE = new Set(),
    both = (a, b) => EDGE.add(a + '|' + b).add(b + '|' + a);
  for (const sg of LZ.SEGS)
    if (sg.v) both(sg.X - 1 + ',' + sg.y, sg.X + ',' + sg.y);
    else both(sg.x + ',' + (sg.Y - 1), sg.x + ',' + sg.Y);
  SMOKE.shut.forEach(e => EDGE.add(e));
  // a desk's zone: its first seat's on the floor (a work zone, as a seat is in it), -1 with none
  const zoneOfDesk = id => {
    for (const [x, y] of seatsOf.get(id)) if (Z.zoneAt(x, y) >= 0) return Z.zoneAt(x, y);
    return -1;
  };
  // (f: a flipped desk, its chair on the +x side: web/desk-at.js; only then, so today's DESKS stay as they were)
  const DESKS = desks.map(({ it }) =>
    it.f ? { gx: it.x, gy: it.y, zone: zoneOfDesk(it.id), f: 1 } : { gx: it.x, gy: it.y, zone: zoneOfDesk(it.id) },
  );
  // The event's pieces in the default take the big tree's cells indoors and the church's ground by name (their items
  // are not the document's): nobody walks over them. A user's own document takes what its items' masks take (solid,
  // above). Wherever a church stands the dogs and critters keep off its roamOff (below).
  const ev = BuildEvent.lawn(items, own),
    tree = ev.tree;
  const LAWN_WALK_ALL = BuildGrid.walk(grid, {
    floors: layout.floors,
    island: ISLAND,
    solid: [...solid, ...tree],
    blocks: { smoke: SMOKE, wc: WC, houses: DOG_HOUSES },
  });
  // The animals' places, the event's idle spots and the fates' lawn: last, from that lawn.
  const den = BuildLand.DEN[layout.size],
    landing = BuildLand.LANDING[layout.size];
  // (legacy BACK_X1 only, for the readers of the default's strip: the back wall's line runs on along the restroom only
  // while it continues it, as the default's, GĐ3 Task 11; the dogs keep out of the strip behind every tall wall, shade)
  const backX1 = !WC.none && WC.x0 === W && WC.y0 === 0 ? WC.x1 : W,
    shade = BuildWallShade.of(SHELL, blocks, WALL_REACH);
  // (the spot beside the big tree: where its item stands, none without one; on a cell a person may stand on, come to
  // from the tree's cell across no wall: PO 01/12/2026)
  // (the reindeer's homes on the user's own island: its reindeer items standing, PO 01/12/2026; the default: none)
  const gift = BuildEvent.gift(items, hidden, own, layout, (c, from) => standBy(grid, SHELL, c, from)),
    deer = own ? items.filter(p => p.def.id === BuildEvent.REINDEER && !p.it.hide).map(({ it }) => [it.x, it.y]) : null,
    s = { W, H, TH, ISLAND, STAIRS, blocks, den, shade, gift, boxes: SHELL.buildings.map(b => b.box), own, deer },
    places = BuildPlaces.make({ ...s, lawn: LAWN_WALK_ALL });
  const { DOG_ROAM, DOG_PLACES, DOG_ROAM_WINTER, DOG_PLACES_WINTER } = places;
  const LAWN_WALK = BuildGrid.keep(grid, ISLAND, { bears: places.BEARS, off: ev.walk });
  const blocked = f => (f & (BuildGrid.FLOOR | BuildGrid.PERSON)) === BuildGrid.FLOOR;
  const BLOCK = grid.keys([...desks.flatMap(p => solidOf(p)), ...todayOrder(W), ...solid, ...tree], blocked);
  // a zone's name written where nothing stands over it (US-39)
  BuildZones.relabel(Z.zones, Z.cellZone, grid, (x, y) => BLOCK.has(x + ',' + y));
  // The lawn the Christmas landmark stands on (web/event-landmark.js): the very collections people and dogs path over.
  const EVENT_LAND = {
    walk: LAWN_WALK,
    roam: DOG_ROAM,
    roamList: DOG_PLACES.roamList,
    also: [{ roam: DOG_ROAM_WINTER, roamList: DOG_PLACES_WINTER.roamList }],
  };
  // (the church's cells the dogs keep off, for EventLandmark.shoo; with none, and on a copy of the scene, SITE's)
  if (ev.church) {
    Object.defineProperty(EVENT_LAND, 'off', { value: EventLandmark.roamOff(ev.church) });
    EventLandmark.take(EVENT_LAND, EventLandmark.walkOff(ev.church), EVENT_LAND.off);
  }
  for (const k of DOG_ROAM) grid.set(k, BuildGrid.DOG);
  for (const k of DOG_ROAM_WINTER) grid.set(k, BuildGrid.CRITTER);
  const { spots, idle } = BuildSpots.spots(items, {
    blocks,
    island: ISLAND,
    eventIdle: places.EVENT_IDLE,
    // (a late spot only where a person may stand: GĐ5 Task 6)
    stand: (x, y) => {
      const i = grid.idx(x, y);
      return i >= 0 && (grid.flags[i] & BuildGrid.PERSON) !== 0;
    },
  });
  const props = BuildSpots.props(items, blocks.extra);
  // where people with no desk stand to work (web/build-stand.js)
  const standParts = { seats, spots: idle, door: DOOR, stairs: STAIRS, off: WC ? WC.floor : [], doors: SHELL.doors },
    stand = BuildStand.make(grid, standParts);
  for (const p of items) p.light = props.light(p.it.id);
  const draw = BuildOrder.make({
    items,
    shell: SHELL,
    segs: LZ.SEGS,
    grid,
    legacyZ: BuildOrder.legacyZ(items),
  });
  for (const d of draw.issues)
    issues.push({
      id: null,
      why: d.ids
        ? `a ring in the drawing order: ${d.ids}`
        : d.by
          ? `${d.by} drawn over a part of ${d.id}`
          : `a walkable cell in ${d.id}`,
      ...d,
    });
  const rev = ++REV,
    sk = BuildShell.key(layout);
  let offLand = null,
    onPath = null;
  const landRev = kept(LANDS, lk, rev, LANDS_KEPT),
    artRev = kept(ARTS, ak, rev, LANDS_KEPT);
  // the last few shells only (an editor session makes one per floor edit): a key used again moves to the newest
  const shellRev = kept(SHELLS, sk, rev, SHELLS_KEPT);
  const legacy = {
    ...{ W, H, TW, TH, WALL, ISLAND, FLOOR_Z, ...frame, STAIRS, LAWN_WALK, WALL_REACH, DRAW_REACH },
    ...{
      SMOKE,
      WC,
      WC_WALK: new Set(WC.walk),
      BACK_X1: backX1,
      DOG_HOUSES,
      LAWN_WALK_ALL,
      PAVED: new Set(SMOKE.paved),
    },
    ...places,
    EVENT_LAND,
    ...{ ZONES: LZ.ZONES, DESKS, BLOCK, IDLE_SPOTS: idle, SEGS: LZ.SEGS },
    ...{ EDGE, DOOR },
  };
  // The way people walk it, from the sets just built (web/office-util.js bfs and startCell read it).
  BuildGrid.nav(grid, legacy, SHELL, landing);
  Object.defineProperty(legacy, 'items', { value: items });
  Object.defineProperty(legacy, 'propNames', { value: props.names });
  // each cell's legacy zone (a work zone's index, the pantry's ZONES.length, -1) over the grid's box, for
  // office-scene's zoneAt
  Object.defineProperty(legacy, 'zoning', { value: { ...LZ.box, cellZone: LZ.cellZone } });
  // what the draw order is made from besides the items, for a scene adopted from elsewhere (SceneLayout.drawOf)
  Object.defineProperty(legacy, 'shell', { value: { walls: layout.walls, floors: layout.floors } });
  // every door on its edge (BuildShell's doors; DOOR above is the way in among them)
  Object.defineProperty(legacy, 'DOORS', { value: SHELL.doors });
  // the landing, the boat dock (a scene from elsewhere walks with it: SceneLayout.gridOf)
  Object.defineProperty(legacy, 'landing', { value: [...landing] });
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
  // whether its igloo is the default's winter-only one (wn: web/office-draw-bears.js draws it in winter alone)
  Object.defineProperty(legacy, 'iglooWn', { value: items.some(p => p.def.id === 'igloo' && p.it.wn === 1) });
  Object.defineProperty(legacy, 'kennelIds', { value: blocks.kennelIds });
  // the build's numbers (rev below), for what is keyed by the scene's build (revOf)
  const revs = { all: rev, land: landRev, art: artRev, shell: shellRev, items: rev, nav: rev };
  REVS.set(legacy, revs);
  const built = {
    rev: revs,
    size: layout.size,
    limits: Catalog.limitsOf(layout.size),
    frame: { ...frame },
    island: ISLAND,
    holiday: HOLIDAY,
    shell: SHELL,
    buildings: SHELL.buildings,
    zones: Z.zones,
    zoneAt: Z.zoneAt,
    zoneIssues: Z.issues,
    landing: [...landing],
    // whether a cell is off the land a path's tile or a flower may lie on (LayoutLand.off, made on first ask): the
    // bake draws no tile there (web/shell-paint-bake.js)
    offLand: (x, y) => (offLand ??= LayoutLand.off(layout))(x, y),
    // whether a cell is a path's, a trail's or a run of tiles' (made on first ask): a piece whose rules say off-path
    // (the snowman, R6) stands on none (LayoutRules fit.ground)
    onPath: (x, y) => (onPath ??= pathCells(ISLAND, SHELL)).has(x + ',' + y),
    desks: desks.map(({ it }, i) => ({ id: it.id, ...DESKS[i] })),
    deskIndex: new Map(desks.map(({ it }, i) => [it.id, i])),
    entries: BuildEntries.make(SHELL, grid, DESKS),
    exits: BuildExits.make(SHELL, grid),
    grid,
    items,
    byId: new Map(items.map(p => [p.it.id, p])),
    seats,
    spots,
    // (what the places to stand leave out: BuildStand.spare reads it, FW3 B4)
    standParts,
    places: {
      stand,
      groups: BuildStand.groups(stand),
      arrive: Object.freeze({ dock: Object.freeze([...landing]), lawn: places.FATE_PLACES.lawn }),
    },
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

export const LayoutBuild = { build, eventAdds: BuildEvent.adds, revOf };
