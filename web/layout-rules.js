// The rules a layout must keep (docs/specs/2026-11-20-island-builder-design.md §7.3), the one check the page (the
// editor) and the server (lib/layout-store.js, by await import() under Node 18) run on a document and its build.
// Pure: no office-scene, no React, no document.
//   LayoutRules.check(doc, built, { before })  Issue[]: every rule over the whole document and its build
//                     (LayoutBuild.build(doc)); before is the Reach (LayoutReach.of) of the build before the edit just
//                     made, null when the document is loaded rather than edited
//   LayoutRules.fits(built, cand)  Issue[]: the rules of one item's own place only (no build), for the
//                     ghost under the mouse while dragging: cand = { id?, d, x, y, f, on, slot, rides? } (id: an item
//                     of the build being moved, left out of what it is checked against, with what rides it, rides;
//                     group: one of a group moved together, whose flood the group asks once, reachGroup below;
//                     none: a new item, counted against the limits); the item's shell rules too (a hung piece, the
//                     stairs: layout-rules-shell.js) and, with nothing else against it, reach.cut when it would leave a
//                     seat, a door or the restroom (its own seat too) out of reach, a moved one off its old cells
//                     (LayoutReach.ghost: one flood; G9)
//   LayoutRules.fitsShell(built, cand)  Issue[]: the local rules of one stroke of a shell tool while it is dragged (a
//                     floor, a wall, a hung piece or the stairs: web/layout-rules-shell.js), no build, no flood
//   LayoutRules.counts(doc)       { group: n } what the limits count (below)
//   RULES   { code: cls } every code and its class; ENTRIES the caps on the document's lists
// Issue = { code, cls, id, cells?, key, args? }: key the tr() key ('rules.' + code with its dots), id the item at
// fault (null for the document), cells [[x, y]] where.
//
// Classes (spec 7.3):
//   reject   the edit is refused (the server answers 422): the document may never hold it
//   pending  allowed in a draft, Done is off: something a later edit must mend
//   warn     never in the way
// The rules, by code:
//   fit.island   every cell of the footprint ('#' and 's') on the island's land (ISLAND.cells), on water only for an
//                item whose ground is water
//   fit.frame    the drawn box (the footprint raised by def.height, on the floor's lift indoors) inside the frame of
//                the island's size (LayoutFrame.fits)
//   fit.ground   floor -> every cell on a floor run; grass -> the land off the floors (not water, not the mountain);
//                both -> either, all cells the same; water -> water; shore -> land beside water or the sea; a piece
//                whose rules say off-path (the snowman) on no path's cell either (a trail's or a tile run's)
//   fit.overlap  a cell '#' on no '#' or 's' of another stand, block or low item (a cell 's' on no '#'); no '#' on a
//                block's way in (def.entrances, the restroom's walk, the smoking corner's entry), a door's cells
//                (both sides of its edge), a cell of a piece kept hidden out of its event or season (built.hidden);
//                flat on no flat (the big tree's gift spot lies in its own box, which nothing else takes). Two of the
//                default's own items exactly where the default places them (same id, d, x, y, f and nudge as in
//                LayoutDefault.make(): today's pantry has eight such pairs overlap, off the grid) pass while both stand
//                on one building's floor with no wall on an edge between them (C12, LayoutRulesShell.pairOk); moved,
//                or cut by a wall, either is checked. fits() also checks the ghost's own ways in against
//                what stands (check() finds the same on the item standing there). A piece drawn as parts
//                (Catalog.parts: a mask with '.' cells and no parts of its own) takes its holes ('.' cells inside its
//                box) as well: people walk them, nothing else stands there (its art, drawn whole at its first part,
//                would be painted over)
//   fit.edge     no wall, glass wall, planter or door on an edge inside the footprint's box (its holes' too)
//   (a standing seasonal piece's fit.ground off the floor and fit.edge: warn.shownGround / warn.shownEdge in check(),
//   a ghost's refused: web/layout-rules-season.js, with warn.hiddenEdge)
//   fit.surface  a piece standing on (on) items that are not pieces themselves, the first with a surface (the
//                microwave rests on a cabinet and the drink fridge beside it, which has none); a slot
//                within the first host's slots and free (a piece with no slot holds the slot nearest its place)
//   limit.<group> Catalog.limitsOf(size): total counts every item but a blocker and a hidden one (cover is no
//                item), each group its own definitions'; limit.walls / floors / paths / cover / zones the document's
//                lists, limit.wallEdges the wall runs' edges all together (ENTRIES)
//   limit.item   a definition's own max (Catalog.maxOf(def, size)), every item of it counted (hidden ones too);
//                args { d, max }
//   event.twice  one piece of each event definition
//   event.blocked (warn) an event's piece the build would place itself in a default (LayoutDefault.eventItems) left
//                out, its spot taken (web/build-event.js)
//   reach.cut    (reject) a target (a seat, a door, the restroom's way in: LayoutReach) reached before the edit and
//                not after it, or a new one (a desk just placed) not reached
//   reach.lost   (pending) a target not reached, not by the edit just made (the document came so)
//   build.failed (pending) what the build could not build as asked (built.issues)
//   order.cycle  (pending) a ring in the drawing order
//   order.inside (warn) a cell walked over inside a block's drawing (build-order.js)
//   order.parts  (warn) something drawn after a piece's first part and behind a later one (build-order.js: its art,
//                drawn whole at the first part, is painted over); fit.overlap and fit.edge refuse what leads to it
//                (a thing in its holes, a wall inside its box), the draw graph orders the piece as a whole, and a piece
//                hung on a wall a part stands against is not counted: what is left warns as a safety net
//   the scenery's (web/layout-rules-scenery.js): scenery.clear, fit.shadow, pavilion.stones, pavilion.one (reject);
//                lake.spill, falls.shore, chair.water (pending)
//   fit.dock     (reject: a ghost, a stroke; warn.dock in check) the boat dock kept clear (web/layout-rules-dock.js)
//   fit.behind   (reject: a ghost; warn.behind in check) a lamp or zone sign right behind a kennel (layout-rules-hide)
//   warn.treeCells  fit.overlap in check() on the big tree's cells before its presents, a ghost's refused (r.-tree)
//   the shell's (web/layout-rules-shell.js): floor.margin, surface.land, wall.island, fit.mount, stairs.side,
//                stairs.edge, block.attach, fit.hidden (reject); building.stairs, building.levels, door.need
//                (pending); zone.seed, door.step, door.out, warn.hiddenBare, warn.mountSide (warn)
//   warn.unreached an item with spots none of which is reached; warn.noDesk no desk; warn.eventHidden a piece
//                kept hidden out of its event or season; warn.bears bears with no igloo (the igloo deleted: no bears);
//                warn.noBench no bench (no rest corner); warn.noSmoking no smoking corner (nobody goes out to smoke).
//                In the user's own document a deleted bench, smoking corner or igloo is simply not there (LayoutBuild)
// The check is worked out whole each time (O(cells + items) and one flood); what depends on the build alone is
// worked out once per build and kept (by the build, weakly), so fits() under the mouse costs the item's own cells.
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import './catalog-office.js';
import './catalog-pantry.js';
import './catalog-outdoor.js';
import './catalog-blocks.js';
import './catalog-scenery.js';
import './catalog-event.js';
import './catalog-build.js';
import { LayoutDefault } from './layout-default.js';
import { LayoutFrame } from './layout-frame.js';
import { LayoutReach } from './layout-reach.js';
import { BuildGrid } from './build-grid.js';
import { LayoutSlots } from './layout-slots.js';
import { LayoutRulesShell } from './layout-rules-shell.js';
import { LayoutRulesScenery } from './layout-rules-scenery.js';
import { LayoutRulesDock } from './layout-rules-dock.js';
import { LayoutRulesHide } from './layout-rules-hide.js';
import { LayoutRulesTree } from './layout-rules-tree.js';
import { LayoutRulesSeason } from './layout-rules-season.js';
import { IslandScenery } from './island-scenery.js';
import { BuildEvent } from './build-event.js';

const RULES = Object.freeze({
  'fit.island': 'reject',
  'fit.frame': 'reject',
  'fit.ground': 'reject',
  'fit.overlap': 'reject',
  'fit.edge': 'reject',
  'fit.surface': 'reject',
  ...Object.fromEntries(Object.keys(Catalog.LIMITS).map(k => ['limit.' + k, 'reject'])),
  'limit.item': 'reject',
  'limit.walls': 'reject',
  'limit.wallEdges': 'reject',
  'limit.floors': 'reject',
  'limit.paths': 'reject',
  'limit.cover': 'reject',
  'limit.zones': 'reject',
  'event.twice': 'reject',
  'event.blocked': 'warn',
  'reach.cut': 'reject',
  'reach.lost': 'pending',
  'build.failed': 'pending',
  'order.cycle': 'pending',
  'order.inside': 'warn',
  'order.parts': 'warn',
  'warn.unreached': 'warn',
  'warn.noDesk': 'warn',
  'warn.eventHidden': 'warn',
  'warn.bears': 'warn',
  'warn.noBench': 'warn',
  'warn.noSmoking': 'warn',
  ...LayoutRulesShell.RULES,
  ...LayoutRulesScenery.RULES,
  ...LayoutRulesDock.RULES,
  ...LayoutRulesHide.RULES,
  ...LayoutRulesTree.RULES,
  ...LayoutRulesSeason.RULES,
});
// The caps on the document's lists besides the items, so that a document the rules take always builds fast (spec 9:
// the heavy Built in 70 ms): a 256 KB file could otherwise hold ~2,000 wall runs (a build of ~375 ms). What costs is
// the wall's edges (the drawing order cuts a run at every floor's rim it crosses: 160 runs of 128 edges across 160
// floor runs make 12,000 nodes, a second's build), so their sum is capped too (wallEdges; the default has 107).
// heavy() with every list at its cap builds in ~40 ms (tests/layout-rules.test.mjs, "a document at every cap").
const ENTRIES = Object.freeze({ walls: 160, wallEdges: 1536, floors: 160, paths: 128, cover: 400, zones: 256 });

const { WATER } = BuildGrid;
const SOLID = new Set(['stand', 'block', 'low']);
const issue = (code, id, cells, args) => {
  const o = { code, cls: RULES[code], id: id ?? null, key: 'rules.' + code };
  if (cells && cells.length) o.cells = cells;
  if (args) o.args = args;
  return o;
};

// Footprints by definition and rotation (0..3), made once.
const FEET = new Map();
function feet(def, r) {
  const k = def.id + '|' + r;
  let v = FEET.get(k);
  if (!v) FEET.set(k, (v = Catalog.footprint(def, r)));
  return v;
}
// Cells a piece takes against others (fit.overlap): its footprint's, and for a multi-part mask its holes ('h').
const BODY = new Map();
function body(def, r) {
  const k = def.id + '|' + r;
  let v = BODY.get(k);
  if (v) return v;
  const fp = feet(def, r);
  v = fp.cells;
  if (!def.parts && Catalog.parts(def, r)) {
    const has = new Set(fp.cells.map(([dx, dy]) => dx * 64 + dy));
    v = fp.cells.slice();
    for (let dy = 0; dy < fp.h; dy++)
      for (let dx = 0; dx < fp.w; dx++) if (!has.has(dx * 64 + dy)) v.push([dx, dy, 'h']);
  }
  BODY.set(k, v);
  return v;
}
// An edge as a number: 'x,y,n' | 'x,y,w' (coordinates within ±256).
const edgeNo = (x, y, w) => ((x + 256) * 512 + (y + 256)) * 2 + (w ? 1 : 0);

// What the rules read off a build, once per build: the cells' grounds, the wall edges, who stands where, the cells
// kept clear, the pieces' slots, the counts.
const CTX = new WeakMap();
const G_NONE = 0,
  G_GRASS = 1,
  G_FLOOR = 2,
  G_WATER = 3,
  G_ROCK = 4;
function ctxOf(built) {
  let c = CTX.get(built);
  if (!c) CTX.set(built, (c = makeCtx(built)));
  return c;
}
// (what web/layout-rules-scenery.js reads besides: the issues, the wall edges)
const scn = c => ((c.issue = issue), (c.edgeCuts = (it, fp) => edgeCuts(c, it, fp)), (c.edge = edgeAt(c)), c);
const edgeAt = c => (x, y, w) => c.edges.has(edgeNo(x, y, w));
function makeCtx(built) {
  const g = built.grid,
    L = built.legacy,
    { idx, w, h } = g,
    I = built.island;
  const ground = new Uint8Array(w * h),
    shore = new Uint8Array(w * h);
  for (const c of I.list) ground[idx(c.x, c.y)] = G_GRASS;
  for (const m of IslandScenery.of(I).mountains) for (const k of m.cells) mark(g, ground, k, G_ROCK);
  for (let i = 0; i < w * h; i++) if (ground[i] && g.flags[i] & WATER) ground[i] = G_WATER;
  for (const f of L.shell.floors)
    for (let x = f.x; x < f.x + f.n; x++) {
      const i = idx(x, f.y);
      if (i >= 0 && ground[i]) ground[i] = G_FLOOR;
    }
  for (const c of I.list) {
    const i = idx(c.x, c.y);
    if (ground[i] === G_GRASS && [-1, 1].some(d => !land(g, ground, c.x + d, c.y) || !land(g, ground, c.x, c.y + d)))
      shore[i] = 1;
  }
  const edges = new Set();
  for (const wl of L.shell.walls) {
    const [x, y, side] = wl.e.split(',');
    for (let i = 0; i < wl.n; i++) edges.add(side === 'n' ? edgeNo(+x + i, +y, 0) : edgeNo(+x, +y + i, 1));
  }
  // who stands on each cell: [{ n, p, ch, nudge }] (n the item's place in the build's order), stand/block/low only;
  // flat the same for what lies flat
  const occ = new Map(),
    flat = new Map(),
    kept = new Map(); // cell -> the id of the item whose way in it is (null: no item's)
  // (how many reservations for no item each cell has, whoever made them: a flight under a door is let through only
  // when the doors it goes through are all of them, below)
  const nulls = new Map();
  const keep = (x, y, owner) => {
    const i = idx(x, y);
    if (i >= 0 && owner === null) nulls.set(i, (nulls.get(i) || 0) + 1);
    if (i >= 0 && !kept.has(i)) kept.set(i, owner);
  };
  built.items.forEach((p, n) => {
    const { it, def } = p;
    if (it.at || it.hide || !Number.isInteger(it.x)) return;
    const map = SOLID.has(def.layer) ? occ : def.layer === 'flat' ? flat : null,
      rot = Rot.of(it, def);
    if (map) {
      const dflt = asDefault(it);
      for (const [dx, dy, ch] of map === occ ? body(def, rot) : feet(def, rot).cells) {
        const i = idx(it.x + dx, it.y + dy);
        if (i < 0) continue;
        if (!map.has(i)) map.set(i, []);
        map.get(i).push({ n, p, ch, dflt });
      }
    }
    for (const [ex, ey] of def.entrances || []) {
      const [ax, ay] = rot ? Rot.cell(def.size[0], def.size[1], rot, ex, ey) : [ex, ey];
      keep(it.x + ax, it.y + ay, it.id);
    }
  });
  const wc = built.items.find(p => p.def.id === 'block.restroom'),
    smoke = built.items.find(p => p.def.id === 'block.smoking');
  for (const k of (L.WC && L.WC.walk) || []) keepKey(keep, k, wc ? wc.it.id : null);
  for (const [x, y] of (L.SMOKE && L.SMOKE.entry) || []) keep(x, y, smoke ? smoke.it.id : null);
  // (a door's own cell: the side of its edge a flight meeting it stands on; how many doors of each side have it as
  // their own, n in the low byte, w in the next; with nulls, doorCell(i, south) says whether every reservation for
  // no item on cell i is a door a flight of that way there goes through: FW2 review 3)
  const doorCell = new Map();
  for (const { it, def } of built.items)
    if (def.id.startsWith('door.') && typeof it.at === 'string') {
      const [x, y, side] = it.at.split(','),
        i = idx(+x, +y);
      keep(+x, +y, null);
      side === 'n' ? keep(+x, +y - 1, null) : keep(+x - 1, +y, null);
      if (i >= 0) doorCell.set(i, (doorCell.get(i) || 0) + (side === 'n' ? 1 : 256));
    }
  for (const hd of built.hidden) for (const k of hd.cells) keepKey(keep, k, hd.id);
  const slots = slotsOf(built);
  const mine = builtDocItems(built),
    per = new Map();
  for (const it of mine) per.set(it.d, (per.get(it.d) || 0) + 1);
  const through = (i, south) => {
    const v = doorCell.get(i) || 0,
      n = south ? v & 255 : v >> 8;
    return n > 0 && n === nulls.get(i);
  };
  return scn({ g, ground, shore, edges, occ, flat, kept, through, slots, counts: countsOf(mine), per });
}
const land = (g, ground, x, y) => {
  const i = g.idx(x, y);
  return i >= 0 && ground[i] !== G_NONE && ground[i] !== G_WATER;
};
function mark(g, arr, k, v) {
  const c = k.indexOf(','),
    i = g.idx(+k.slice(0, c), +k.slice(c + 1));
  if (i >= 0) arr[i] = v;
}
function keepKey(keep, k, owner) {
  const c = k.indexOf(',');
  keep(+k.slice(0, c), +k.slice(c + 1), owner);
}
// The items a build stands for as the document's: what stands and what is hidden, without the event's pieces the
// build adds itself to the default (not the document's: LayoutBuild eventAdds, BuildEvent.PIECES).
function builtDocItems(built) {
  const own = built.legacy.own,
    out = [];
  for (const { it, def } of built.items) if (own || !(def.event || BuildEvent.PIECES.has(def.id))) out.push(it);
  for (const hd of built.hidden) out.push({ id: hd.id, d: hd.d });
  return out;
}

// What the limits count: { total, <group>: n }: total every item but a blocker and a hidden one, each group its
// definitions' (the same exceptions); an item of no known definition counts nowhere.
function counts(doc) {
  return countsOf(doc.items);
}
function countsOf(items) {
  const n = { total: 0 };
  for (const it of items) {
    const def = Catalog.get(it.d);
    if (!def || def.id === 'blocker' || it.hide) continue;
    n.total++;
    if (def.limit !== 'total') n[def.limit] = (n[def.limit] || 0) + 1;
  }
  return n;
}

// The slot a piece on a counter holds: its own, else the host's slot nearest where it stands (web/layout-slots.js).
const slotOf = (it, host) => LayoutSlots.slotOf(it, host.it, host.def);
// host id -> Map(slot -> [the pieces' ids in build order])
function slotsOf(built) {
  const out = new Map();
  for (const { it, def } of built.items) {
    if (def.layer !== 'top' || !it.on) continue;
    const host = built.byId.get(it.on[0]);
    if (!host) continue;
    const s = slotOf(it, host);
    if (!out.has(host.it.id)) out.set(host.it.id, new Map());
    const m = out.get(host.it.id);
    if (!m.has(s)) m.set(s, []);
    m.get(s).push(it.id);
  }
  return out;
}

// The drawn box of an item at (x, y): its footprint's corners raised by height, on the floor's lift when on the
// floor; frame { OX, OY }.
function boxOf(frame, x, y, fw, fh, z, height) {
  return {
    x0: frame.OX + (x - (y + fh)) * 16,
    x1: frame.OX + (x + fw - y) * 16,
    y0: frame.OY + (x + y) * 8 - z - height,
    y1: frame.OY + (x + fw + y + fh) * 8 - z,
  };
}

// The rules of one item's own place (`it` with whole x, y or on), against the build's context. `before(e)` says
// whether another's cell entry is one to check against, `other(id)` the same of another piece on a counter (check:
// earlier in the build's order, so each pair is met once; fits: any but the item's own). Pushes to out.
function place(built, c, it, def, before, other, out, ghost = false) {
  const id = it.id ?? null;
  if (def.layer === 'top' || it.on) return surface(built, c, it, def, other, out);
  // the big scenery's own (web/layout-rules-scenery.js): a lake's, mountain's or falls' whole place (true), a
  // pavilion's, a fishing chair's and a ghost's in a mountain's shadow besides the rules below
  if (LayoutRulesScenery.check(built, c, it, def, out, ghost)) return;
  if (def.layer === 'mount' || it.at || it.hide) return;
  const { g, ground } = c,
    rot = Rot.of(it, def),
    fp = feet(def, rot),
    cells = fp.cells;
  const off = [],
    wrong = [],
    kinds = new Set(),
    offPath = def.rules.includes('off-path');
  for (const [dx, dy] of cells) {
    const x = it.x + dx,
      y = it.y + dy,
      i = g.idx(x, y),
      k = i < 0 ? G_NONE : ground[i];
    if (k === G_NONE || (k === G_WATER && def.ground !== 'water')) {
      off.push([x, y]);
      continue;
    }
    kinds.add(k);
    if (!groundOk(def.ground, k, c.shore[i]) || (offPath && built.onPath?.(x, y))) wrong.push([x, y]);
  }
  if (off.length) out.push(issue('fit.island', id, off));
  if (def.ground === 'both' && kinds.size > 1)
    out.push(
      issue(
        'fit.ground',
        id,
        cells.map(q => at(it, q)),
      ),
    );
  else if (wrong.length)
    out.push(issue(LayoutRulesSeason.code(def, 'fit.ground', ghost), id, wrong, { ground: def.ground }));
  const anchor = g.idx(it.x, it.y),
    z = anchor >= 0 && ground[anchor] === G_FLOOR ? built.legacy.FLOOR_Z : 0;
  if (!LayoutFrame.fits(built.frame, boxOf(built.frame, it.x, it.y, fp.w, fp.h, z, def.height)))
    out.push(issue('fit.frame', id, [[it.x, it.y]]));
  const cut = edgeCuts(c, it, fp);
  if (cut.length) out.push(issue(LayoutRulesSeason.code(def, 'fit.edge', ghost), id, cut));
  const hit = overlaps(built, c, it, def, body(def, rot), before);
  // (a spot in the ghost's own hole is met by both)
  if (ghost)
    for (const q of keptHit(c, it, def)) if (!hit.cells.some(r => r[0] === q[0] && r[1] === q[1])) hit.cells.push(q);
  // (on the big tree's cells before its presents a document saved so only warns: web/layout-rules-tree.js)
  const soft = ghost ? null : LayoutRulesTree.soft(built, hit.cells),
    hard = soft ? hit.cells.filter(q => !soft.includes(q)) : hit.cells;
  if (hard.length) out.push(issue('fit.overlap', id, hard, { with: hit.with }));
  if (soft) out.push(issue('warn.treeCells', id, soft, { with: hit.with }));
}
const at = (it, [dx, dy]) => [it.x + dx, it.y + dy];
function groundOk(want, k, shore) {
  if (want === 'floor') return k === G_FLOOR;
  if (want === 'grass') return k === G_GRASS;
  if (want === 'both') return k === G_FLOOR || k === G_GRASS;
  if (want === 'water') return k === G_WATER;
  if (want === 'shore') return k === G_GRASS && shore === 1;
  return false;
}
// The edges inside the footprint's box (between two of its box's cells) a wall stands on: the first cell of each.
function edgeCuts(c, it, fp) {
  const out = [];
  for (let dy = 0; dy < fp.h; dy++)
    for (let dx = 0; dx < fp.w; dx++) {
      const x = it.x + dx,
        y = it.y + dy;
      if (dx + 1 < fp.w && c.edges.has(edgeNo(x + 1, y, 1))) out.push([x, y]);
      else if (dy + 1 < fp.h && c.edges.has(edgeNo(x, y + 1, 0))) out.push([x, y]);
    }
  return out;
}
// The default's own items where it places them, as signatures (made once): id, d, x, y, f, nudge.
let DEFAULTS = null;
const sig = it => JSON.stringify([it.id, it.d, it.x, it.y, it.f || 0, it.r || 0, it.nudge || null]);
function asDefault(it) {
  if (!DEFAULTS) DEFAULTS = new Set(LayoutDefault.make().items.map(sig));
  return it.id != null && DEFAULTS.has(sig(it));
}
// A ghost's own kept cells (its ways in) on something solid standing there.
function keptHit(c, it, def) {
  const cells = [],
    r = Rot.of(it, def),
    add = (x, y) => {
      const i = c.g.idx(x, y);
      if (i >= 0 && (c.occ.get(i) || []).some(e => e.ch === '#' && e.p.it.id !== it.id)) cells.push([x, y]);
    };
  for (const [ex, ey] of def.entrances || []) {
    const [ax, ay] = r ? Rot.cell(def.size[0], def.size[1], r, ex, ey) : [ex, ey];
    add(it.x + ax, it.y + ay);
  }
  return cells;
}
const PAIR = { it: null, def: null }; // (the record pairOk is handed: one, so a pair asks allocate nothing)
function overlaps(built, c, it, def, cells, before) {
  const solid = SOLID.has(def.layer),
    map = solid ? c.occ : def.layer === 'flat' ? c.flat : null,
    stairs = def.id === 'stairs',
    out = { cells: [], with: [] };
  if (!map) return out;
  const dflt = asDefault(it);
  PAIR.it = it;
  PAIR.def = def;
  for (const [dx, dy, ch] of cells) {
    const x = it.x + dx,
      y = it.y + dy,
      i = c.g.idx(x, y);
    if (i < 0) continue;
    let bad = false;
    for (const e of map.get(i) || []) {
      if (!before(e) || (dflt && e.dflt && LayoutRulesShell.pairOk(built, PAIR, e.p))) continue;
      // (a piece's hole, 'h', takes any other cell)
      if (!solid || ch === '#' || e.ch === '#' || ch === 'h' || e.ch === 'h') {
        bad = true;
        if (!out.with.includes(e.p.it.id)) out.with.push(e.p.it.id);
      }
    }
    // a cell kept for no item (owner null: a door's, a block's with no item) or for another item; a flight's cell
    // under a door it meets (its top edge the door's: GĐ5 FW2 B2) is the way through it
    if (solid && ch === '#' && c.kept.has(i) && (c.kept.get(i) === null || c.kept.get(i) !== it.id))
      if (!(stairs && c.kept.get(i) === null && c.through(i, Rot.of(it, def) === 1))) bad = true;
    if (bad) out.cells.push([x, y]);
  }
  return out;
}
function surface(built, c, it, def, other, out) {
  const id = it.id ?? null,
    on = Array.isArray(it.on) ? it.on : [];
  const hosts = on.map(h => built.byId.get(h));
  if (def.layer !== 'top' || !hosts[0]?.def.surface || hosts.some(p => !p || p.def.layer === 'top'))
    return out.push(issue('fit.surface', id, null, { on }));
  const n = hosts[0].def.surface.slots.length;
  if ('slot' in it && !(Number.isInteger(it.slot) && it.slot >= 0 && it.slot < n))
    return out.push(issue('fit.surface', id, null, { slot: it.slot, slots: n }));
  const s = slotOf(it, hosts[0]),
    held = c.slots.get(hosts[0].it.id)?.get(s) || [];
  const taken = held.find(o => o !== id && other(o));
  if (taken) out.push(issue('fit.surface', id, null, { slot: s, with: taken }));
}

// The limits over counts n (the document's, or a build's and one more): one issue per group over its cap, at `id`.
function limits(n, id, out, L) {
  for (const [k, cap] of Object.entries(L))
    if ((n[k] || 0) > cap) out.push(issue('limit.' + k, id, null, { n: n[k], max: cap }));
}

function check(doc, built, { before = null } = {}) {
  const out = [];
  for (const [k, cap] of Object.entries(ENTRIES)) {
    const n = k === 'wallEdges' ? wallEdges(doc) : Array.isArray(doc[k]) ? doc[k].length : 0;
    if (n > cap) out.push(issue('limit.' + k, null, null, { n, max: cap }));
  }
  docLimits(doc, out);
  const c = ctxOf(built);
  // each pair met once: an item is checked against those before it in the build's order
  const rank = new Map(built.items.map((p, n) => [p.it.id, n]));
  built.items.forEach((p, n) =>
    place(
      built,
      c,
      p.it,
      p.def,
      e => e.n < n,
      o => rank.get(o) < n,
      out,
    ),
  );
  for (const p of built.items) LayoutRulesDock.check(built, p.it, p.def, out, true);
  LayoutRulesHide.check(built, out);
  // the hidden event pieces: said hidden (every event's piece is movable, Catalog.problems: no fixed cell to check)
  for (const hd of built.hidden) {
    if (Catalog.get(hd.d))
      out.push(
        issue(
          'warn.eventHidden',
          hd.id,
          hd.cells.map(k => k.split(',').map(Number)),
          { d: hd.d },
        ),
      );
  }
  reachIssues(built, before, out);
  for (const b of built.issues) {
    if (b.code === 'order.cycle') out.push(issue('order.cycle', null, null, { ids: b.ids }));
    else if (b.code === 'order.inside') out.push(issue('order.inside', b.id, b.cell ? [b.cell] : null));
    else if (b.code === 'order.parts') out.push(issue('order.parts', b.id, b.cells, { by: b.by }));
    else if (b.code === 'event.blocked') out.push(issue('event.blocked', b.id, b.cells, { d: b.d }));
    else out.push(issue('build.failed', b.id, null, { code: b.code, why: b.why }));
  }
  LayoutRulesShell.check(built, issue, out, doc);
  if (!doc.items.some(it => Catalog.get(it.d)?.limit === 'desk')) out.push(issue('warn.noDesk', null));
  if (!doc.items.some(it => it.d === 'bench')) out.push(issue('warn.noBench', null));
  if (!doc.items.some(it => it.d === 'block.smoking')) out.push(issue('warn.noSmoking', null));
  if ((doc.critters?.bears || 0) > 0 && !doc.items.some(it => it.d === 'igloo'))
    out.push(issue('warn.bears', null, null, { bears: doc.critters.bears }));
  return out;
}

const wallEdges = doc => (Array.isArray(doc.walls) ? doc.walls.reduce((n, w) => n + (w.n || 0), 0) : 0);

function docLimits(doc, out) {
  const L = Catalog.limitsOf(doc.size),
    size = doc.size;
  const n = { total: 0 },
    seen = new Map(),
    per = new Map(),
    over = [];
  for (const it of doc.items) {
    const def = Catalog.get(it.d);
    if (!def) continue;
    const k = (per.get(def.id) || 0) + 1;
    per.set(def.id, k);
    const mx = Catalog.maxOf(def, size);
    if (k === mx + 1) over.push(issue('limit.item', it.id, null, { d: def.id, max: mx }));
    if (def.event) {
      if (seen.has(def.id)) out.push(issue('event.twice', it.id, null, { first: seen.get(def.id) }));
      else seen.set(def.id, it.id);
    }
    if (def.id === 'blocker' || it.hide) continue;
    n.total++;
    if (n.total === L.total + 1) over.push(issue('limit.total', it.id, null, { max: L.total }));
    if (def.limit === 'total') continue;
    n[def.limit] = (n[def.limit] || 0) + 1;
    if (n[def.limit] === L[def.limit] + 1) over.push(issue('limit.' + def.limit, it.id, null, { max: L[def.limit] }));
  }
  // how many the document holds and how many over (a document saved before its caps fell: GĐ4a Task 12, M1)
  for (const q of over) {
    q.args.n = q.code === 'limit.item' ? per.get(q.args.d) : n[q.code.slice(6)];
    q.args.over = q.args.n - q.args.max;
    out.push(q);
  }
}

// reach.cut / reach.lost from this build's flood against the one before the edit; then the spots no one reaches.
function reachIssues(built, before, out) {
  const now = LayoutReach.of(built);
  const was = before ? new Map(before.targets.map(t => [t.key, t.ok])) : null;
  const cut = [],
    lost = [];
  for (const t of now.targets) {
    if (t.ok) continue;
    if (was && was.get(t.key) !== false) cut.push(t);
    else lost.push(t);
  }
  const one = (code, list) =>
    list.length &&
    out.push(
      issue(
        code,
        list[0].id,
        list.map(t => t.cell),
        { ids: [...new Set(list.map(t => t.id))], kinds: list.map(t => t.kind) },
      ),
    );
  one('reach.cut', cut);
  one('reach.lost', lost);
  // spots: by item (the key before '#'), an item's spots none of which is reached
  const by = new Map();
  for (const s of built.spots) {
    const id = s.key.slice(0, s.key.lastIndexOf('#'));
    if (!built.byId.has(id)) continue;
    if (!by.has(id)) by.set(id, []);
    by.get(id).push(s.tile);
  }
  for (const [id, tiles] of by)
    if (!tiles.some(t => LayoutReach.ok(built, now, t))) out.push(issue('warn.unreached', id, tiles));
  return now;
}

// The event definitions a build holds, standing or hidden: once per Built (fits runs per mouse move).
const EVENT_DEFS = new WeakMap();
function eventDefsOf(built) {
  let s = EVENT_DEFS.get(built);
  if (!s) {
    s = new Set();
    for (const p of built.items) if (p.def.event) s.add(p.def.id);
    for (const h of built.hidden) s.add(h.d);
    EVENT_DEFS.set(built, s);
  }
  return s;
}
const movedIds = (id, rides) => (Array.isArray(rides) && rides.length ? [id, ...rides] : [id]);
function fits(built, cand) {
  const out = [],
    def = Catalog.get(cand.d);
  if (!def) return [issue('build.failed', cand.id ?? null, null, { code: 'item.def', why: `no definition ${cand.d}` })];
  const c = ctxOf(built),
    id = cand.id ?? null;
  const it = { ...cand, id };
  if (id === null) {
    const n = { ...c.counts };
    if (def.id !== 'blocker') {
      n.total = (n.total || 0) + 1;
      if (def.limit !== 'total') n[def.limit] = (n[def.limit] || 0) + 1;
    }
    // a Built made before the limits went by size (GĐ4a Task 3) carries none: its size's
    limits(n, null, out, built.limits || Catalog.limitsOf(built.size));
    const mx = Catalog.maxOf(def, built.size);
    if ((c.per.get(def.id) || 0) + 1 > mx) out.push(issue('limit.item', null, null, { d: def.id, max: mx }));
    if (def.event && eventDefsOf(built).has(def.id)) out.push(issue('event.twice', null));
  }
  place(
    built,
    c,
    it,
    def,
    e => e.p.it.id !== id,
    o => o !== id,
    out,
    true,
  );
  LayoutRulesShell.item(built, it, def, issue, out, id);
  LayoutRulesDock.check(built, it, def, out);
  LayoutRulesHide.fits(built, it, def, out);
  // a piece, new or moved (with what rides it, cand.rides, off its old cells), that would leave its own seat, or a
  // seat, a door or the restroom, out of reach: what check() says after the click, said by the ghost (G9; one flood,
  // the ghost asks once per hovered cell)
  if (!cand.on && !cand.group && Number.isInteger(cand.x) && !out.some(q => q.cls === 'reject')) {
    const cut = LayoutReach.ghost(built, it, def, id === null ? null : movedIds(id, cand.rides));
    if (cut.length) out.push(issue('reach.cut', id, cut));
  }
  return out;
}
// The local rules of one stroke of a shell tool while it is dragged (web/layout-rules-shell.js).
const fitsShell = (built, cand) => LayoutRulesShell.fitsShell(built, cand, issue);
// A group moved together (G9, GĐ4b Task 4 fix round): cands [{ id, d, x, y, f }] each where it would stand, ids every
// item moving (the group, what rides it); reach.cut of the one flood (LayoutReach.ghostMany), else null.
function reachGroup(built, cands, ids) {
  const list = [];
  for (const c of cands) {
    const def = Catalog.get(c.d);
    if (def && Number.isInteger(c.x)) list.push({ it: { ...c }, def });
  }
  const cut = LayoutReach.ghostMany(built, list, ids);
  return cut.length ? issue('reach.cut', cands[0].id ?? null, cut) : null;
}

export const LayoutRules = { check, fits, fitsShell, reachGroup, counts, RULES, ENTRIES };
