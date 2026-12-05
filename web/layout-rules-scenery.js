// The rules of the big scenery (docs/plans/2026-11-24-island-builder-gd4b-plan.md, Task 3, Q4, Q5, Q7, Q8): where a
// lake, a mountain, a falls, a pavilion and a fishing chair may stand, and what a mountain's shadow keeps clear.
// web/layout-rules.js runs it for every item in check() and fits() (its place()); its RULES holds these codes too.
// Pure: no office-scene, no React, no document; the server loads it.
//   LayoutRulesScenery.check(built, ctx, it, def, out, ghost)  pushes the item's issues to out; true when the item is a
//                   piece of the scenery layer (a lake, a mountain, a falls), whose place these rules check whole (the
//                   general ones, fit.island, fit.ground, fit.overlap, do not apply: its own cells are water or rock),
//                   false for every other item, whose general rules run after. ctx: web/layout-rules.js's context of
//                   the build (its grounds, who stands where, the wall edges) with its issue(), edgeCuts() and edge();
//                   ghost: fits() (the item is the ghost under the mouse, held against every other item but itself
//                   and, moved, what rides it: it.rides, LayoutOps.riders), else check() (each pair met once: an item
//                   against those before it in the build's order)
//   LayoutRulesScenery.RULES  { code: cls } the codes below
// The rules, by code:
//   reject   scenery.clear  a cell of a lake's, a mountain's or a falls' mask not on the island's land, on another
//                           item (a stand, block, low or flat one; a lake's pavilion on its water aside), on another
//                           lake or mountain (two lakes overlapping: US-L1) or a falls (a lake's falls aside), on a
//                           floor, a path's tile, a flower, the size's landing (BuildLand.LANDING), or a wall on an
//                           edge inside its box; a garden path (trail) may touch a lake's water, not a mountain.
//                           args { with: the pieces, lakes, mountains, falls it meets }, else { off: true } when the
//                           island's edge is its only fault (GĐ5 Task 11, g2: the plainer words, rules.scenery.off)
//            fit.shadow     a mountain's shadow (SceneryStamp: the cells behind it its picture covers on screen)
//                           over an item, a floor, a path (tiles or a trail), a flower, a wall, a lake, another
//                           mountain or a falls; its walkable cells (Q13: people walk them) only over an item, a
//                           lake, a mountain or a falls (M2: no piece stands there either); never over the size's
//                           landing (M3: args.landing true). The mountain at fault in check(), args { with: the
//                           pieces it hides, ds: their definitions } (the panel names and selects them, the overlay
//                           marks them); in
//                           fits() the mountain, or any piece put into a shadow (a tree's ghost: args { with: the
//                           mountain }). A shadow off the land is fine (the sky)
//            fit.hidden     fits() only: a ghost's mask or a mountain's shadow on a cell of a piece hidden out of
//                           its season (built.hidden: what it could not stand with when it shows, final review I1)
//            floor.margin   fits() only: a lake's ghost with a floor's cell beside its water (check() finds it as the
//                           floor's, web/layout-rules-shell.js), so the ghost is red at once
//            fit.frame      the mask's drawn box (raised by the definition's height: the mountain's 102 px) outside
//                           the frame of the island's size (LayoutFrame.fits), as for every item
//            pavilion.stones  a pavilion whose 3 x 3 round its pillar is not all water of one lake, or whose stepping
//                           stones find no line to the shore (IslandLake.stonesOf null)
//            pavilion.one   a pavilion on a lake that already has one (the earlier in the build's order; in fits()
//                           any other)
//   pending  lake.spill     a lake with a cell of water whose +y or +x side is the sea, and no falls on any such cell
//                           of it (place the lake first, its falls after: fits() leaves it out); args { east: true }
//                           when no such cell has the sea at +y (a flipped falls pours there: GĐ5 Q16, the words say
//                           to press R; GĐ4b B-14's red ghost for it is gone); args.full when the island already
//                           holds as many falls as its size may (the words: move the lake or remove a falls)
//            falls.shore    a falls not on a lake's water, or whose +y side (+x flipped, GĐ5 Q16) is not the sea (it
//                           is not built, nor drawn: web/build-land.js); fits() says it too, so its ghost is red
//            chair.water    a fishing chair whose +x cell (the side it faces; +y flipped) is not a lake's water
//                           (hidden or not)
// What these read off a build is worked out once per build (kept weakly); fits() under the mouse costs the item's own
// cells and, for a mountain, its shadow's.
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import './catalog-scenery.js';
import { LayoutFrame } from './layout-frame.js';
import { SceneryStamp } from './scenery-stamp.js';
import { stonesOf } from './island-lake.js';

const RULES = Object.freeze({
  'scenery.clear': 'reject',
  'fit.shadow': 'reject',
  'pavilion.stones': 'reject',
  'pavilion.one': 'reject',
  'lake.spill': 'pending',
  'falls.shore': 'pending',
  'chair.water': 'pending',
});
const G_FLOOR = 2; // web/layout-rules.js's ground of a floor cell
const SOLID = new Set(['stand', 'block', 'low']);
const FALLS = 'scenery.falls';
const N4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

// a definition's footprint, made once per rotation
const FEET = new Map();
function feet(def, r) {
  const k = def.id + '|' + r;
  let v = FEET.get(k);
  if (!v) FEET.set(k, (v = Catalog.footprint(def, r)));
  return v;
}
const whole = it => Number.isInteger(it.x) && Number.isInteger(it.y);
const kindOf = def => {
  if (def.id === FALLS) return 'falls';
  if (def.id === 'pavilion') return 'pavilion';
  if (def.id === 'fishing-chair') return 'chair';
  const S = def.layer === 'scenery' ? SceneryStamp.of(def.id) : null;
  return S ? S.kind : null;
};
const push = (map, i, e) => {
  const l = map.get(i);
  l ? l.push(e) : map.set(i, [e]);
};

// What the rules read off a build, once per build.
const CTX = new WeakMap();
function sceneOf(built, c) {
  let s = CTX.get(built);
  if (!s) CTX.set(built, (s = make(built, c)));
  return s;
}
function make(built, c) {
  const g = c.g,
    N = g.w * g.h,
    I = built.island,
    land = new Uint8Array(N),
    tiles = new Uint8Array(N),
    trail = new Uint8Array(N),
    flower = new Uint8Array(N),
    lake = new Int16Array(N).fill(-1),
    mask = new Map(), // cell -> [{ n, id, kind, d }] the lakes' and mountains' masks
    falls = new Map(), // cell -> [{ n, id }]
    // cell -> [{ n, id, walk }] the mountains' shadows on the land (walk: a cell people still walk, Q13: clear of the
    // big scenery only, SceneryStamp's walkable)
    shadow = new Map(),
    rank = new Map(),
    pavs = [];
  // (the falls the island holds, hidden ones too, as limit.item counts them, against what its size may hold: a lake
  // that spills when none is left to place says so, GĐ5 Task 12 round 2)
  let fallsN = 0;
  const at = (x, y) => g.idx(x, y),
    key = k => {
      const j = k.indexOf(',');
      return g.idx(+k.slice(0, j), +k.slice(j + 1));
    };
  for (const q of I.list) land[at(q.x, q.y)] = 1;
  // the cells of the pieces hidden out of their season (built.hidden), which a ghost may not take (fit.hidden)
  const hid = new Set();
  for (const hd of built.hidden || []) for (const k of hd.cells) if (key(k) >= 0) hid.add(key(k));
  for (const p of (built.shell && built.shell.paths) || [])
    for (let x = p.x; x < p.x + p.n; x++) if (at(x, p.y) >= 0) tiles[at(x, p.y)] = 1;
  for (const k of I.paths.cells) if (key(k) >= 0) trail[key(k)] = 1;
  for (const d of I.decor) if (Catalog.COVER.has(d.kind) && at(d.x, d.y) >= 0) flower[at(d.x, d.y)] = 1;
  const lakes = I.lakes || [];
  for (let li = lakes.length - 1; li >= 0; li--) for (const k of lakes[li].cells) if (key(k) >= 0) lake[key(k)] = li;
  built.items.forEach(({ it, def }, n) => {
    rank.set(it.id, n);
    if (def.id === FALLS) fallsN++;
    if (it.hide || it.at || !whole(it)) return;
    const kind = kindOf(def);
    if (kind === 'lake' || kind === 'mountain') {
      for (const [dx, dy] of feet(def, Rot.of(it, def)).cells) {
        const i = at(it.x + dx, it.y + dy);
        if (i >= 0) push(mask, i, { n, id: it.id, kind, d: def.id });
      }
      if (kind === 'mountain') {
        const S = SceneryStamp.of(def.id);
        for (const [dx, dy] of S.shadow) {
          const i = at(it.x + dx, it.y + dy);
          if (i >= 0 && land[i]) push(shadow, i, { n, id: it.id, walk: walkable(S, dx, dy) });
        }
      }
    } else if (kind === 'falls') {
      const i = at(it.x, it.y);
      if (i >= 0) push(falls, i, { n, id: it.id });
    } else if (kind === 'pavilion') pavs.push({ n, id: it.id, x: it.x, y: it.y });
  });
  const F = Catalog.get(FALLS),
    full = fallsN >= Math.min(Catalog.maxOf(F, built.size), Catalog.limitsOf(built.size).falls);
  return {
    ...{ land, tiles, trail, flower, lake, lakes, mask, falls, shadow, rank, pavs, full, hid },
    landing: at(...built.landing),
  };
}

const walkable = (S, dx, dy) => S.walkable.some(([a, b]) => a === dx && b === dy);
// the mountain whose shadow cell i is: no piece may stand there, its walkable cells too (people walk them, Q13; the
// rock is drawn under every sprite, so a piece there would stand over it: the GĐ4b fix wave, M2)
const hidden = (s, i) => {
  const l = s.shadow.get(i);
  return l ? l[0] : null;
};
// the entries of list that count against the item: in check() those before it (n), in fits() any but its own (id)
// and what rides it (skip)
const counts = (e, me) => (me.ghost ? e.id !== me.id && !me.skip.includes(e.id) : e.n < me.n);
const NO_SKIP = Object.freeze([]);
const OFF = Object.freeze({ off: true });
const ME = { ghost: false, id: null, n: 0, skip: NO_SKIP };
const mine = id => id === ME.id || ME.skip.includes(id);

// Why a cell i of a lake's, mountain's or falls' mask is no place for it ('' for fine); the ids it meets go to with.
function blocked(c, s, i, kind, with_) {
  if (i < 0 || !s.land[i]) return 'off';
  let bad = '';
  for (const e of c.occ.get(i) || [])
    if (!mine(e.p.it.id) && !(kind === 'lake' && e.p.def.id === 'pavilion')) {
      bad = 'item';
      if (!with_.includes(e.p.it.id)) with_.push(e.p.it.id);
    }
  for (const e of c.flat.get(i) || [])
    if (!mine(e.p.it.id)) {
      bad = 'item';
      if (!with_.includes(e.p.it.id)) with_.push(e.p.it.id);
    }
  for (const e of s.mask.get(i) || [])
    if (counts(e, ME) && !(kind === 'falls' && e.kind === 'lake')) {
      bad = 'scenery';
      if (!with_.includes(e.id)) with_.push(e.id);
    }
  if (kind !== 'lake')
    for (const e of s.falls.get(i) || [])
      if (counts(e, ME)) {
        bad = 'scenery';
        if (!with_.includes(e.id)) with_.push(e.id);
      }
  if (c.ground[i] === G_FLOOR) bad = bad || 'floor';
  if (s.tiles[i] || s.flower[i] || (kind === 'mountain' && s.trail[i])) bad = bad || 'path';
  if (i === s.landing) bad = bad || 'landing';
  return bad;
}
// Whether a shadow cell i holds anything (above): an item, a floor, a path, a flower, a wall on its edges, a lake or a
// mountain (not its own), a falls. The pieces it holds (items, lakes, mountains, falls) go to ids, each once, with
// their definitions to ds, so the issue names what to move.
function covers(c, s, i, x, y, ids, ds, walk) {
  let hit = false;
  const add = (id, d) => {
    hit = true;
    if (!ids.includes(id)) ids.push(id), ds.includes(d) || ds.push(d);
  };
  for (const e of s.mask.get(i) || []) if (!mine(e.id) && (ME.ghost || e.n < ME.n)) add(e.id, e.d);
  for (const e of s.falls.get(i) || []) if (!mine(e.id)) add(e.id, FALLS);
  for (const e of c.occ.get(i) || []) if (!mine(e.p.it.id)) add(e.p.it.id, e.p.def.id);
  for (const e of c.flat.get(i) || []) if (!mine(e.p.it.id)) add(e.p.it.id, e.p.def.id);
  // (a cell people still walk, Q13: the big scenery and the pieces only, M2; its ground as people find it)
  if (walk) return hit;
  if (hit || c.ground[i] === G_FLOOR || s.tiles[i] || s.trail[i] || s.flower[i]) return true;
  return c.edge(x, y, false) || c.edge(x, y, true) || c.edge(x + 1, y, true) || c.edge(x, y + 1, false);
}

// The drawn box of a footprint at (x, y) on the lawn (web/layout-rules.js boxOf), raised by the definition's height;
// a mountain's top is its peaks' (each its height above its foot's middle), not its mask's corner raised by the
// tallest: its picture rises from its peaks, which stand inside the mask.
function frameOk(built, it, def, fp) {
  const F = built.frame,
    { x, y } = it,
    S = SceneryStamp.of(def.id);
  let top = F.OY + (x + y) * 8 - (S && S.kind === 'mountain' ? 0 : def.height);
  if (S && S.kind === 'mountain')
    for (const p of S.peaks) top = Math.min(top, F.OY + (x + p.dx + y + p.dy + 1) * 8 - p.h);
  return LayoutFrame.fits(F, {
    x0: F.OX + (x - (y + fp.h)) * 16,
    x1: F.OX + (x + fp.w - y) * 16,
    y0: top,
    y1: F.OY + (x + fp.w + y + fp.h) * 8,
  });
}

function check(built, c, it, def, out, ghost = false) {
  const kind = kindOf(def);
  if (!whole(it) || it.at) return kind === 'lake' || kind === 'mountain' || kind === 'falls';
  if (kind === null && (!ghost || it.hide)) return false;
  const s = sceneOf(built, c),
    id = it.id ?? null;
  ME.ghost = ghost;
  ME.id = id;
  ME.n = ghost ? -1 : (s.rank.get(id) ?? -1);
  ME.skip = ghost && Array.isArray(it.rides) ? it.rides : NO_SKIP;
  if (kind === 'lake' || kind === 'mountain' || kind === 'falls') {
    if (!it.hide) big(built, c, s, it, def, kind, out, ghost);
    return true;
  }
  if (kind === 'pavilion' && !it.hide) pavilion(c, s, it, out, ghost);
  else if (kind === 'chair') {
    const [dx, dy] = Rot.frontVec(Rot.of(it, def), 'se'),
      fx = it.x + dx,
      fy = it.y + dy,
      i = c.g.idx(fx, fy);
    if (i < 0 || s.lake[i] < 0) out.push(c.issue('chair.water', id, [[fx, fy]]));
  }
  // any other item put into a mountain's shadow (a tree's ghost, a fishing chair's, its lake carrying it there: B-13;
  // check() finds it as the mountain's)
  if ((kind === null || (ghost && kind === 'chair')) && s.shadow.size) {
    const cells = [];
    for (const [dx, dy] of feet(def, Rot.of(it, def)).cells) {
      const i = c.g.idx(it.x + dx, it.y + dy);
      if (i >= 0 && hidden(s, i)) cells.push([it.x + dx, it.y + dy]);
    }
    if (cells.length) out.push(c.issue('fit.shadow', id, cells, { with: hidden(s, c.g.idx(...cells[0])).id }));
  }
  return false;
}

// A lake's, a mountain's or a falls' own place (above).
function big(built, c, s, it, def, kind, out, ghost) {
  const id = it.id ?? null,
    g = c.g,
    fp = feet(def, Rot.of(it, def)),
    clear = [],
    shade = [],
    held = [],
    with_ = [];
  let off = true; // (every cell refused is off the island: g2, the plainer words)
  for (const [dx, dy] of fp.cells) {
    const x = it.x + dx,
      y = it.y + dy,
      i = g.idx(x, y),
      why = blocked(c, s, i, kind, with_);
    if (ghost && s.hid.has(i)) held.push([x, y]);
    if (why) {
      clear.push([x, y]);
      if (why !== 'off') off = false;
    } else if (kind !== 'mountain' && s.shadow.has(i) && s.shadow.get(i).some(e => counts(e, ME))) shade.push([x, y]);
  }
  for (const q of c.edgeCuts(it, fp))
    if (!clear.some(r => r[0] === q[0] && r[1] === q[1])) clear.push(q), (off = false);
  if (clear.length) out.push(c.issue('scenery.clear', id, clear, with_.length ? { with: with_ } : off ? OFF : null));
  if (shade.length) out.push(c.issue('fit.shadow', id, shade));
  if (!frameOk(built, it, def, fp)) out.push(c.issue('fit.frame', id, [[it.x, it.y]]));
  if (kind === 'mountain') {
    const hid = [],
      ids = [],
      ds = [];
    const S = SceneryStamp.of(def.id);
    let landing = false;
    for (const [dx, dy] of S.shadow) {
      const x = it.x + dx,
        y = it.y + dy,
        i = g.idx(x, y);
      if (i < 0 || !s.land[i]) continue;
      // (the landing, where people come onto the island: never behind the rock, M3)
      if (i === s.landing) landing = true;
      if (ghost && s.hid.has(i)) held.push([x, y]);
      if (covers(c, s, i, x, y, ids, ds, walkable(S, dx, dy)) || i === s.landing) hid.push([x, y]);
    }
    // (with: the pieces it hides, ds their definitions: the panel names them and selects them, the overlay marks them;
    // landing: the landing is among its cells)
    if (hid.length) out.push(c.issue('fit.shadow', id, hid, shadowArgs(ids, ds, landing)));
    if (held.length) out.push(c.issue('fit.hidden', id, held));
  } else if (kind === 'lake') {
    if (held.length) out.push(c.issue('fit.hidden', id, held));
    if (ghost) margin(c, s, it, fp, out);
    spill(c, s, it, fp, out, ghost);
  } else {
    // (a falls pours over its cell's +y side, its +x side at r=1 / f=1)
    const i = g.idx(it.x, it.y),
      j = Rot.of(it, def) === 1 ? g.idx(it.x + 1, it.y) : g.idx(it.x, it.y + 1);
    if (i < 0 || s.lake[i] < 0 || (j >= 0 && s.land[j])) out.push(c.issue('falls.shore', id, [[it.x, it.y]]));
    if (held.length) out.push(c.issue('fit.hidden', id, held));
  }
}
const shadowArgs = (ids, ds, landing) => {
  if (!ids.length) return landing ? LANDING : null;
  return landing ? { with: ids, ds, landing } : { with: ids, ds };
};
const LANDING = Object.freeze({ landing: true });
// fits(): a lake's ghost beside a floor (floor.margin, the floor's cells)
function margin(c, s, it, fp, out) {
  const g = c.g,
    cells = [];
  for (const [dx, dy] of fp.cells)
    for (const [a, b] of N4) {
      const x = it.x + dx + a,
        y = it.y + dy + b,
        i = g.idx(x, y);
      if (i >= 0 && c.ground[i] === G_FLOOR && !cells.some(q => q[0] === x && q[1] === y)) cells.push([x, y]);
    }
  if (cells.length) out.push(c.issue('floor.margin', it.id ?? null, cells));
}
// check(): water whose +y or +x side is the sea, with no falls on any such cell (lake.spill); a falls pours south
// (falls.shore), flipped east (GĐ5 Q16), so a lake meeting the sea only on its +x side takes a flipped one:
// args { east: true } (the words say to put a falls there and press R). fits() says nothing: every such lake can be
// mended where it is (place the lake first, its falls after; GĐ4b B-14 made the east-only ghost red, no longer)
function spill(c, s, it, fp, out, ghost) {
  if (ghost) return;
  const g = c.g,
    edge = [];
  let fall = false,
    south = false;
  for (const [dx, dy] of fp.cells) {
    const x = it.x + dx,
      y = it.y + dy,
      i = g.idx(x, y);
    if (i < 0 || !s.land[i]) continue;
    const ey = g.idx(x, y + 1),
      ex = g.idx(x + 1, y);
    const sy = !(ey >= 0 && s.land[ey]);
    if (!sy && ex >= 0 && s.land[ex]) continue;
    edge.push([x, y]);
    if (sy) south = true;
    if (s.falls.has(i)) fall = true;
  }
  if (!edge.length) return;
  if (!fall)
    out.push(c.issue('lake.spill', it.id ?? null, edge, s.full ? (south ? FULL : EAST_FULL) : south ? null : EAST));
}
const EAST = Object.freeze({ east: true }),
  FULL = Object.freeze({ full: true }),
  EAST_FULL = Object.freeze({ east: true, full: true });
// A pavilion: its 3 x 3 the water of one lake, a line of stones, the lake's only one (above).
function pavilion(c, s, it, out, ghost) {
  const g = c.g,
    id = it.id ?? null,
    i = g.idx(it.x, it.y),
    li = i < 0 ? -1 : s.lake[i];
  let ok = li >= 0;
  for (let dy = -1; dy <= 1 && ok; dy++)
    for (let dx = -1; dx <= 1 && ok; dx++) {
      const j = g.idx(it.x + dx, it.y + dy);
      if (j < 0 || s.lake[j] !== li) ok = false;
    }
  const L = ok ? s.lakes[li] : null;
  if (!ok || !stonesOf(L.cells, { x: it.x, y: it.y }, L.baths))
    return void out.push(c.issue('pavilion.stones', id, [[it.x, it.y]]));
  for (const p of s.pavs) {
    const j = g.idx(p.x, p.y);
    if (p.id !== id && j >= 0 && s.lake[j] === li && (ghost || p.n < ME.n))
      return void out.push(c.issue('pavilion.one', id, [[it.x, it.y]], { with: p.id }));
  }
}

export const LayoutRulesScenery = { check, RULES };
