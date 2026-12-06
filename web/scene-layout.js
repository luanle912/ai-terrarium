// The layout document the page shows (web/layout-schema.js) and the events its scene is built with: the default
// (LayoutDefault.make()) until the server's copy is used (web/layout-sync.js). Building is LayoutBuild's and adopting
// is web/office-scene.js's: this module remembers what each scene was built from, so whatever changes one of its inputs
// (a new document, an event coming or going) builds the scene again from all of them, and nothing is rewritten in
// place (docs/specs/2026-11-20-island-builder-design.md §5.3: the event is an input of the build).
//   SceneLayout.doc()             the document (the default until one is used)
//   SceneLayout.build()           a new build of it with the current events (a Built, web/layout-build.js; the page
//                                 adopts its legacy view)
//   SceneLayout.built()           the last build made here (the user's: never the hub's default below)
//   SceneLayout.defaultBuilt()    the default document's build with the events now, for the hub (whose islands are
//                                 the default until the "Hub" phase): built once per set of events and kept, never
//                                 taken as built(); its scene follows the events to the default's build with them
//                                 (sceneFor). The page adopts it once on entering the hub, and built() once on leaving
//                                 (web/world-draw.js hubPin), not back and forth each frame.
//   SceneLayout.withBuilt(b, fn)  fn() with b's scene the current one: at once when it is; else adopt(b.legacy), fn(),
//                                 and the scene before adopted again (try/finally). Each adopt fires every onBuilt
//                                 handler: what an island draws per frame with its own Built finds its memoScene
//                                 values kept (web/scene-hooks.js), but the handlers' rebuilds are not free
//   SceneLayout.revOf(scene)      the scene's build's rev.all (LayoutBuild.revOf): a key for bakes per Built
//   SceneLayout.builtOf(scene)    the Built a scene built here was adopted from (its legacy view), else null
//   SceneLayout.paintOf(scene)    what its shell is drawn from (web/shell-paint.js): its Built (a copy with the events
//                                 on: its base's), else made once from what the scene kept: { rev, shell, grid, items,
//                                 byId, zones, legacy } (shellOf, gridOf, its items, its zones from that shell)
//   SceneLayout.use(doc, own)     takes doc as the document and returns its build (a doc whose build throws is not
//                                 taken: the default is, and the build's first issue is { code: 'build.failed' });
//                                 own: doc is the user's own (take() passes it for the server's document)
//   SceneLayout.own()             whether the document is the user's own (the server's), not the untouched default:
//                                 then the event's pieces stand only as its items, and nothing is reserved by name
//                                 (LayoutBuild's `own`; spec 10, 12.2)
//   SceneLayout.stands(scene, d)  whether `scene` shows the event piece of definition d ('event.big-tree',
//                                 'block.church') while the look has it: a user's own scene only where it stands as an
//                                 item, any other (the default, a scene from elsewhere) as today, but for a piece its
//                                 build left out, its spot taken (BuildEvent.fit: event.blocked). Once per scene.
//   SceneLayout.churchOf(scene)   where the church stands in `scene`: EventLandmark.siteAt of its item (one object per
//                                 anchor); with none, null in the user's own (and where the build left it out), SITE
//                                 in any other as today (drawn where its lawn is free, EventLandmark.site, while the
//                                 look has it). The user's own draws it all year, any other while the look has it
//                                 (web/office-draw-cathedral.js, web/sky-island.js). Once per scene
//   SceneLayout.ownOf(scene)      whether `scene` is the user's own (a copy of one too: its base's). Once per scene
//   SceneLayout.treeOf(scene)     the big tree's item standing in `scene` ({ it, def }), null with none. Once per scene
//   SceneLayout.eventCells(scene) the cells the event's pieces take in `scene` (a Set; once per scene): by name in
//                                 the default and in a scene from elsewhere (the church's walkOff), the standing event
//                                 items' masks that block (block 'mask') in a user's own (the church is no event's, it
//                                 stands all year; the big tree blocks nobody, PO 01/12/2026)
//   SceneLayout.events()          the events the scene is built with now (with the season a `when` asks for, below)
//   SceneLayout.occasions(event, season)  what a scene is built with for the moment's event key (or null) and its
//                                 shown season: the event, then the season when some definition's `when` names it
//                                 (['christmas', 'winter'], ['winter']: the snowman, R6); never a season no piece
//                                 asks for, so the other seasons build nothing again
//   SceneLayout.take(doc)         use() for a document from elsewhere: { built, why } (below)
//   SceneLayout.vet(doc)          a document from elsewhere brought up to this version and cleaned, as take() does,
//                                 without building or taking it: the clean document, or null (GĐ5 Q12: the previous
//                                 island, web/layout-sync.js pullPrev)
//   SceneLayout.sceneFor(scene, events)  the legacy scene to adopt instead of `scene` so that it has `events` on, or
//                                 null when it already has: a scene built here is built again from its document; a
//                                 scene adopted from elsewhere (a test hands in a buildLegacy() result, or one read
//                                 from a file) has no document, so it gets a copy of itself with the events' cells
//                                 taken, and back without them
//   SceneLayout.gridOf(scene)     the walking grid people path over in `scene` (web/build-grid.js BuildGrid.nav): a
//                                 build's own grid for a scene built here, else one made once from its sets over
//                                 its shell (shellOf)
//   SceneLayout.shellOf(scene)    its shell (web/build-shell.js: levels, edges, doors, ground): a build's own for a
//                                 scene built here, else made once from what the scene kept (foreignShell)
//   SceneLayout.order             the draw order's functions (web/build-order.js BuildOrder: walk, actorSlot), for
//                                 the frame (the page reaches the layout modules only through here and main.js)
//   SceneLayout.standOf(scene)    where people with no desk stand to work in `scene` (web/build-stand.js): a build's
//                                 own (legacy.stand), else made once from the scene's own sets (personGrid)
//   SceneLayout.spareOf(scene)    [[x, y]]: where those who find no place stand, one a cell (BuildStand.spare, FW3 B4)
//   SceneLayout.groupsOf(scene)   { groups, spots } of standOf(scene)'s places (BuildStand.groups and .spots, GĐ5 Q5):
//                                 a build's own places.groups, else made; once per scene
//   SceneLayout.todayProps()      the default document's table of device lights (built.props.names of its build, from
//                                 its items alone: PropUse's today, web/prop-use.js)
//   SceneLayout.preview(b, doc)   the builder's draft (web/office-build.js): b, a build of doc (own) it made, known
//                                 here (its grid and draw order are its own) but never taken as doc() or built();
//                                 while it is shown an event coming or going builds nothing (sceneFor: null)
//   SceneLayout.island(d, on)    an island's owner's layout on the hub, built as its own with events `on` and known
//                                 here as preview() makes it known, never taken (web/world-layouts.js)
//   SceneLayout.vetIsland(d)     vet() for an island's layout as the hub keeps it: its zone seeds carry no project
//                                 name (LayoutSchema.strip, zoneProjects false), and a seed gives its work zone only
//                                 a project (web/build-zones.js), so those are left out first; the document handed in
//                                 is not changed (GĐ6b Task 7)
//   SceneLayout.MAX_BYTES         the largest document the server takes (LayoutSchema.MAX_BYTES)
//   SceneLayout.drawOf(scene)     its draw order (web/build-order.js, a Built's `draw`, over gridOf(scene)'s cells): a
//                                 build's own for a scene built here (or the one a copy was made from), else made once
//                                 from the scene's items over its shell (shellOf)
import { LayoutDefault } from './layout-default.js';
import { LayoutSchema } from './layout-schema.js';
import { LayoutMigrate } from './layout-migrate.js';
import { LayoutBuild } from './layout-build.js';
import { BuildGrid } from './build-grid.js';
import { BuildShell } from './build-shell.js';
import { BuildOrder } from './build-order.js';
import { BuildSpots } from './build-spots.js';
import { BuildStand } from './build-stand.js';
import { BuildZones } from './build-zones.js';
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import { SceneWire } from './scene-wire.js';
import { EventLandmark } from './event-landmark.js';
import { SceneHooks } from './scene-hooks.js';
import { BuildEvent } from './build-event.js';

let doc = null,
  own = false,
  events = [],
  last = null;
// legacy scene -> { doc, grid, draw } or { base: the scene from elsewhere it is a copy of }, and the events it has on;
// a scene from elsewhere -> the draw order made for it
const made = new WeakMap(),
  foreign = new WeakMap(),
  stands = new WeakMap(),
  standGroups = new WeakMap(),
  spares = new WeakMap(),
  pieces = new WeakMap();
// a scene from elsewhere -> its walking grid and its shell, made once
const grids = new WeakMap(),
  shells = new WeakMap(),
  views = new WeakMap();
const keyOf = list => (list.length < 2 ? list.join(',') : [...new Set(list)].sort().join(','));

// A scene from elsewhere: who may stand where, as flags on a grid of its own (BuildGrid's FLOOR and PERSON) read from
// its sets as BuildGrid.nav reads them, and the rest of what BuildStand leaves out.
function personGrid(L) {
  const g = BuildGrid.make(L.ISLAND.bounds),
    { FLOOR, PERSON } = BuildGrid;
  for (let y = g.y0; y < g.y0 + g.h; y++)
    for (let x = g.x0; x < g.x0 + g.w; x++) {
      const k = x + ',' + y;
      if (x >= 0 && y >= 0 && x < L.W && y < L.H) g.set(k, L.BLOCK.has(k) ? FLOOR : FLOOR | PERSON);
      else if (L.WC.floorSet.has(k)) g.set(k, L.WC_WALK.has(k) ? FLOOR | PERSON : FLOOR);
      else if (L.LAWN_WALK.has(k)) g.set(k, PERSON);
    }
  return g;
}
// A scene from elsewhere: its shell (web/build-shell.js) made again from the floors and walls its build kept (legacy
// `shell`) and its stairs and doors (legacy items, of B: the scene a copy was made from); a scene with none of those
// (an older file) gets today's office: one raised floor W x H, its partitions (SEGS, each a low wall on its edge), its
// STAIRS, and the way in (DOOR) on its edge.
function foreignShell(L, B) {
  const grid = BuildGrid.make(L.ISLAND.bounds);
  if (B.shell && B.items) {
    const items = B.items.filter(p => p.def.id === 'stairs' || p.def.id.startsWith('door.'));
    return BuildShell.make({ layout: B.shell, items, grid, wc: L.WC });
  }
  const floors = Array.from({ length: L.H }, (_, y) => ({ y, x: 0, n: L.W, st: 'wood-light', lv: 1 })),
    stairs = L.STAIRS.map((s, i) => ({
      it: { id: 'stairs.' + i, x: s.x, y: s.y, f: s.side === 'south' ? 1 : 0 },
      // (rot 2 as the catalogue's stairs: Rot.of reads the legacy f: 1 as r = 1, the south run BuildShell turns)
      def: { id: 'stairs', rot: 2, size: [1, s.len] },
    })),
    [tx, ty] = L.DOOR.tile,
    px = Math.floor(L.DOOR.pt[0]),
    at = px !== tx ? `${Math.max(tx, px)},${ty},w` : `${tx},${Math.max(ty, Math.floor(L.DOOR.pt[1]))},n`;
  const door = { it: { id: 'exit', at }, def: { id: 'door.exit' } };
  const walls = (L.SEGS || []).map(g => ({
    e: g.v ? `${g.X},${g.y},w` : `${g.x},${g.Y},n`,
    n: 1,
    k: 'low',
    st: 'glass',
  }));
  return BuildShell.make({ layout: { floors, walls }, items: [...stairs, door], grid, wc: L.WC });
}
// (nobody works on the big tree's trunk, walked through only: PO 01/12/2026)
const standParts = L => ({
  seats: L.DESKS.map(d => ({ tile: [d.gx, d.gy + 1] })),
  spots: L.IDLE_SPOTS,
  door: L.DOOR,
  stairs: L.STAIRS,
  off: [...L.WC.floor, ...BuildEvent.trunkOff(itemsOf(L) || [])],
  // (every door's two cells, FW3 B4)
  doors: SceneLayout.shellOf(L).doors,
});

// One rule for the default: the document is LayoutDefault.make(), never with an event's items; the build adds those
// while the event is on (LayoutBuild, LayoutDefault.eventItems).
// A document whose build throws is not shown: the default (with the events' pieces) is built instead, and the failure
// is the first issue of that build (web/layout-sync.js tells it once). The page never stops on a document.
// A user's own document (mine) is built as such (LayoutBuild's `own`); the default standing in for one that throws is
// not.
function build(d, on, mine) {
  return (last = make(d, on, mine));
}
// build() without taking it as the last build: the hub's default (defaultBuilt) is made so, and its scene says so
// (made's `pinned`), so that the events coming or going build the default again for it (sceneFor), never into `last`.
function make(d, on, mine, pinned = false) {
  let b;
  try {
    b = LayoutBuild.build(d, { events: on, own: mine });
  } catch (e) {
    d = LayoutDefault.make();
    mine = false;
    b = LayoutBuild.build(d, { events: on });
    b.issues.unshift({ code: 'build.failed', id: null, why: String((e && e.message) || e) });
  }
  made.set(b.legacy, {
    doc: d,
    own: mine,
    ev: keyOf(on),
    grid: b.grid,
    draw: b.draw,
    shell: b.shell,
    pinned,
    built: b,
  });
  return b;
}
// The default's builds for the hub, by the events' key, and the one for the events now (defaultBuilt).
const defaults = new Map();
let defaultsOf = null,
  defaultNow = null;
// A scene from elsewhere with the events on: its own copy (what it shares stays shared), the events' cells taken as
// the build takes them; the scene itself left as it was.
function copyWith(base, on) {
  if (!on.length) return base;
  const copy = SceneWire.decode(SceneWire.encode(base));
  // (the big tree blocks nobody: PO 01/12/2026)
  if (on.includes('christmas')) EventLandmark.take(copy.EVENT_LAND);
  made.set(copy, { base, ev: keyOf(on) });
  return copy;
}

// The items with those the events (a key of keyOf) place themselves, as LayoutBuild's place() adds them
// (LayoutBuild.eventAdds): after the document's, those of a definition it already has left out.
function withEvents(items, ev, size) {
  if (!ev) return items;
  const added = LayoutBuild.eventAdds(
    items.map(p => p.it),
    ev.split(','),
    size,
  ).map(it => ({ it, def: Catalog.get(it.d) }));
  return [...items, ...added.filter(p => p.def)];
}
// The items a scene stands for: its build's; for a scene from elsewhere what it kept (its base's for a copy, with the
// events' pieces as a build adds them), null when it kept none (a scene read from a file).
function itemsOf(L) {
  const o = made.get(L);
  if (o && o.built) return o.built.items;
  const B = o && o.base ? o.base : L;
  const bo = made.get(B);
  return B.items ? withEvents(B.items, o && o.base && !B.own ? o.ev : '', (bo && bo.doc && bo.doc.size) || 'm') : null;
}
// Whether a scene is the user's own: its build's flag, a copy's (copyWith) its base's.
function ownOf(L) {
  const o = made.get(L);
  return !!(L.own || (o && o.base && o.base.own));
}
// The event's pieces in a scene: { has: the definitions standing (null: as today, for a scene from elsewhere), cells,
// church: its site, tree: the big tree's item }, once per scene.
// (the big tree's none: it blocks nobody, PO 01/12/2026)
const TODAY_CELLS = [...EventLandmark.WALK_OFF];
function piecesOf(L) {
  if (!pieces.has(L)) {
    const o = made.get(L),
      own = ownOf(L),
      items = itemsOf(L),
      mine = (items || []).filter(p => p.def.event || BuildEvent.PIECES.has(p.def.id)),
      church = mine.find(p => p.def.id === 'block.church'),
      events = mine.filter(p => p.def.event),
      // (the default as today, the look saying what shows, but for a piece its build left out: BuildEvent.fit)
      left = new Set(((o && o.built && o.built.issues) || []).filter(i => i.code === 'event.blocked').map(i => i.d)),
      has = own
        ? new Set(mine.map(p => p.def.id))
        : left.size
          ? new Set([...BuildEvent.PIECES].filter(d => !left.has(d)))
          : null;
    pieces.set(L, {
      own,
      has,
      cells: own
        ? new Set(
            events
              .filter(({ def }) => def.block === 'mask')
              .flatMap(({ it, def }) =>
                Catalog.footprint(def, Rot.of(it, def))
                  .cells.filter(c => c[2] === '#')
                  .map(([dx, dy]) => it.x + dx + ',' + (it.y + dy)),
              ),
          )
        : new Set(TODAY_CELLS),
      // (any but the user's own: SITE as today while the build left none out, the frame and the bake asking whether its
      // lawn is free and the look whether it shows)
      church: church
        ? EventLandmark.siteAt(church.it.x, church.it.y)
        : !has || has.has('block.church')
          ? EventLandmark.SITE
          : null,
      tree: mine.find(p => p.def.id === 'event.big-tree') || null,
    });
  }
  return pieces.get(L);
}

export const SceneLayout = {
  doc: () => doc || (doc = LayoutDefault.make()),
  build: () => build(SceneLayout.doc(), events, own),
  built: () => last,
  defaultBuilt() {
    if (defaultsOf !== events) {
      const k = keyOf(events);
      if (!defaults.has(k)) defaults.set(k, make(LayoutDefault.make(), events, false, true));
      defaultsOf = events;
      defaultNow = defaults.get(k);
    }
    return defaultNow;
  },
  // A swap (two adopts, every onBuilt handler run twice) costs about 0.13 ms on the default (GĐ2 Task 8): fine now
  // and then, too much per island per frame; the hub pins one scene instead (web/world-draw.js hubPin).
  withBuilt(built, fn) {
    const before = SceneHooks.scene();
    if (before === built.legacy) return fn();
    SceneHooks.adopt(built.legacy);
    try {
      return fn();
    } finally {
      SceneHooks.adopt(before);
    }
  },
  revOf: LayoutBuild.revOf,
  // the Built a scene was adopted from, null for a scene from elsewhere (and a copy of one with the events on)
  builtOf(scene) {
    const o = made.get(scene.legacy || scene);
    return (o && o.built) || null;
  },
  paintOf(scene) {
    const L = scene.legacy || scene,
      o = made.get(L);
    if (o && o.built) return o.built;
    if (o && o.base && made.get(o.base) && made.get(o.base).built) return made.get(o.base).built;
    if (!views.has(L)) {
      const B = o && o.base ? o.base : L,
        items = withEvents(B.items || [], o && o.base ? o.ev : ''),
        shell = SceneLayout.shellOf(L),
        grid = SceneLayout.gridOf(L),
        seats = BuildSpots.seats(items),
        desks = items
          .filter(p => p.def.limit === 'desk')
          .map(({ it }) => ({ id: it.id, seats: seats.filter(s => s.item === it.id).map(s => s.tile) })),
        rev = LayoutBuild.revOf(L);
      views.set(L, {
        rev: { all: rev, land: rev, shell: rev },
        shell,
        grid,
        items,
        byId: new Map(items.map(p => [p.it.id, p])),
        zones: BuildZones.make({ shell, grid, desks, seeds: [] }).zones,
        legacy: L,
      });
    }
    return views.get(L);
  },
  use(next, mine = false) {
    const b = build(next, events, !!mine),
      o = made.get(b.legacy);
    doc = o.doc;
    own = o.own;
    return b;
  },
  own: () => own,
  preview(b, d) {
    if (!made.has(b.legacy))
      made.set(b.legacy, {
        doc: d,
        own: true,
        ev: keyOf(events),
        grid: b.grid,
        draw: b.draw,
        shell: b.shell,
        preview: true,
        built: b,
      });
    return b;
  },
  // An island's owner's layout on the hub (web/world-layouts.js): built as its own with `events`, known here as a
  // preview is (its grid and draw order; an event coming or going builds nothing), never taken as doc() or built()
  island: (d, on) => SceneLayout.preview(LayoutBuild.build(d, { events: on, own: true }), d),
  MAX_BYTES: LayoutSchema.MAX_BYTES,
  stands(scene, d) {
    const has = piecesOf(scene.legacy || scene).has;
    return !has || has.has(d);
  },
  eventCells: scene => piecesOf(scene.legacy || scene).cells,
  churchOf: scene => piecesOf(scene.legacy || scene).church,
  ownOf: scene => piecesOf(scene.legacy || scene).own,
  treeOf: scene => piecesOf(scene.legacy || scene).tree,
  events: () => events.slice(),
  occasions: (event, season) => [
    ...(event ? [event] : []),
    ...(season && Catalog.seasonsAsked().has(season) ? [season] : []),
  ],
  // A document from elsewhere (the server's: web/layout-sync.js), brought up to this version and checked first:
  // { built, why } with why null when it is shown, else why the default (with the events' pieces) is shown instead.
  take(next) {
    const instead = why => ({ built: SceneLayout.use(LayoutDefault.make()), why });
    if (next === null) return instead(null);
    const m = LayoutMigrate.up(next);
    if (m.error) return instead(m.error);
    const c = LayoutSchema.clean(m.doc);
    if (!c.ok) return instead(c.errors[0]);
    const built = SceneLayout.use(c.doc, true),
      failed = built.issues.find(i => i.code === 'build.failed');
    return { built, why: failed ? failed.why : null };
  },
  vet(next) {
    const m = LayoutMigrate.up(next),
      c = m.error ? null : LayoutSchema.clean(m.doc);
    return c && c.ok ? c.doc : null;
  },
  vetIsland(next) {
    const z = next && typeof next === 'object' && Array.isArray(next.zones) ? next.zones : null;
    const bare = e => e && typeof e === 'object' && !Array.isArray(e) && !('project' in e);
    return SceneLayout.vet(z && z.some(bare) ? { ...next, zones: z.filter(e => !bare(e)) } : next);
  },
  gridOf(scene) {
    const L = scene.legacy || scene,
      o = made.get(L);
    if (o && o.grid) return o.grid;
    // (its landing, the boat dock, where someone off every walk starts: a build's legacy keeps it; an older file has
    // none, and starts them in the way in's building as before GĐ5)
    if (!grids.has(L))
      grids.set(L, BuildGrid.nav(BuildGrid.make(L.ISLAND.bounds), L, SceneLayout.shellOf(L), L.landing || null));
    return grids.get(L);
  },
  shellOf(scene) {
    const L = scene.legacy || scene,
      o = made.get(L);
    if (o && o.shell) return o.shell;
    if (!shells.has(L)) shells.set(L, foreignShell(L, o && o.base ? o.base : L));
    return shells.get(L);
  },
  standOf(scene) {
    const L = scene.legacy || scene;
    if (L.stand) return L.stand;
    if (!stands.has(L)) stands.set(L, BuildStand.make(personGrid(L), standParts(L)));
    return stands.get(L);
  },
  groupsOf(scene) {
    const L = scene.legacy || scene;
    if (!standGroups.has(L)) {
      const stand = SceneLayout.standOf(scene),
        groups = (scene.places && scene.places.groups) || BuildStand.groups(stand);
      standGroups.set(L, { groups, spots: BuildStand.spots(stand, groups) });
    }
    return standGroups.get(L);
  },
  // FW3 B4: the cells of those who find no place to stand (BuildStand.spare), nearest the places on foot first (the
  // walking grid's canStep, review 9): a build's own grid and parts; a copy with the events' cells (copyWith) its
  // base build's, the copy's BLOCK left out too; a scene from elsewhere with no build its own sets (personGrid,
  // standParts: review 3, the grid standOf uses). Made once per scene, on the first ask.
  spareOf(scene) {
    const L = scene.legacy || scene;
    if (!spares.has(L)) {
      const o = made.get(L),
        bo = o && o.base ? made.get(o.base) : null,
        b = (o && o.built) || (bo && bo.built) || null,
        nav = SceneLayout.gridOf(scene),
        step = (p, q) => nav.canStep(p, q);
      let grid, parts;
      if (b && b.standParts) {
        grid = b.grid;
        parts = b.legacy === L ? b.standParts : { ...b.standParts, off: [...b.standParts.off, ...(L.BLOCK || [])] };
      } else {
        grid = personGrid(L);
        parts = standParts(L);
      }
      spares.set(L, BuildStand.spare(grid, parts, SceneLayout.standOf(scene), nav.canStep ? step : null));
    }
    return spares.get(L);
  },
  todayProps: () =>
    BuildSpots.props(
      LayoutDefault.make()
        .items.map(it => ({ it, def: Catalog.get(it.d) }))
        .filter(p => p.def && !p.def.event),
    ).names,
  order: BuildOrder,
  drawOf(scene) {
    const L = scene.legacy || scene,
      o = made.get(L);
    if (o && o.draw) return o.draw;
    if (o && o.base && !o.ev) return SceneLayout.drawOf(o.base);
    if (!foreign.has(L)) {
      // a copy with events on (copyWith): its base's items and the events' own, as a build adds them
      const B = o && o.base ? o.base : L,
        items = withEvents(B.items || [], o && o.base ? o.ev : '');
      foreign.set(
        L,
        BuildOrder.make({
          items,
          shell: SceneLayout.shellOf(L),
          segs: L.SEGS || [],
          grid: SceneLayout.gridOf(L),
          legacyZ: BuildOrder.legacyZ(items),
        }),
      );
    }
    return foreign.get(L);
  },
  sceneFor(scene, on) {
    const o = made.get(scene),
      k = keyOf(on);
    events = on.slice();
    if (o ? o.ev === k || o.preview : !k) return null;
    if (o && o.pinned) return SceneLayout.defaultBuilt().legacy;
    return o && o.doc ? build(o.doc, events, o.own).legacy : copyWith(o ? o.base : scene, events);
  },
};
