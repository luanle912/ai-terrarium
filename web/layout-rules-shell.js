// The rules of the shell (docs/specs/2026-11-20-island-builder-design.md §7.3; docs/plans/2026-11-20-island-builder-
// gd3-plan.md, Task 9): where floors and walls may go, what hangs on the walls, the stairs, and what a building still
// lacks. web/layout-rules.js runs them in check() and fits() and hands them out as LayoutRules.fitsShell; its RULES
// holds these codes too. Pure: no office-scene, no React, no document; the server loads it.
//   LayoutRulesShell.RULES   { code: cls } the codes below
//   LayoutRulesShell.check(built, issue, out, doc)   the rules over the whole build (its shell, zones, doors, hung
//                   pieces) and doc's cover
//   LayoutRulesShell.item(built, it, def, issue, out, ghost)   one item's own (a hung piece, a pantry wall piece, the
//                   stairs); ghost: the item is a ghost under the mouse (an id of the build, or null for a new one), so
//                   its band is held against every other hung piece's, not met pair by pair as check() does
//   LayoutRulesShell.fitsShell(built, cand, issue)  Issue[]: the local rules of one stroke of a shell tool while it is
//                   dragged: cand = { kind: 'floor' | 'path' | 'cover' | 'wall' | 'mount', rect | e + n | d + at (or
//                   d + x, y, f: a piece standing on cells, the stairs or the pantry's), id?, u?, erase }. No build, no
//                   flood; nothing allocated but the issues (what it reads is made once per build). floor:
//                   floor.margin, fit.dock, fit.hidden; path: surface.land, fit.dock, fit.hidden; cover:
//                   surface.land; wall: wall.island, fit.hidden (an edge inside a hidden piece's box,
//                   web/layout-rules-season.js); mount: fit.mount, stairs.*, fit.dock (a piece on cells); erasing a
//                   floor: fit.hidden under a hidden floor piece (the big tree out of Christmas), else nothing (what
//                   it leaves, fit.ground of an item on a floor erased, reach.cut, is the check's at the commit)
//   LayoutRulesShell.pairOk(built, a, b)  C12: whether two default pieces overlapping where it places them still may:
//                   both on one building's floor, no wall on an edge inside the box round the two (fit.overlap)
// The rules, by code:
//   reject  floor.level    a floor stroke at an explicit level (cand.lv) touching or joining a building of the other
//                  (R7: Flat beside a raised building, Raised beside a flat one; Auto never)
//   reject  floor.margin   a floor cell not on free land (water, off the island, a mountain or its shadow, a big
//                          scenery piece's cell) or less than a cell from the water or the shore (a neighbour across
//                          a side not land)
//           surface.land   a path's tile (k 'tiles') or a flower (cover) not on land: off the island, the water, the
//                          mountain, a big scenery piece's cell (the shore is fine). The island's image draws them
//                          where they are, so one laid off the land hung in the sky, over the lake or the mountain
//           wall.island    a wall edge with land on neither side
//           fit.mount      a hung piece: each edge it covers (LayoutOpsShell.hungEdges) a wall of kind 'wall' (a
//                          low one also for a piece no higher than Catalog.LOW_TOP px, mount[1]: Catalog.hangsOn,
//                          which LayoutOps.addMount asks too), the face it is seen on (the
//                          +y cell of an n edge, the +x cell of a w one) a floor, no door's edge among them, and its
//                          band (along the line its span, web/mount-side.js spanOf: from at + u, its longest side
//                          long; by mount [z0, z1] up) clear of every other hung piece's on the line but one it may
//                          stand against (LEAN: the usage board and the glass ledges); a door: its edge a wall of
//                          kind 'wall' (in check(), opened for it). A piece of def.onCells (the pantry's wall
//                          cabinet and neon) stands on cells (x, y; nudge along its line): every cell a floor, no
//                          door's edge behind them (n edges; flipped, w), the band as above, no wall
//                          (catalog-item.js). Any other hung piece with no edge (at) is on no wall: why 'wall'. A
//                          piece being put up or moved (fitsShell) on a side it does not hang on (web/mount-side.js
//                          sideOk: the wall decor, back walls only, GĐ5 R8): why 'side'
//                          args.why 'wall' | 'face' | 'door' | 'overlap' (with) | 'side'
//           stairs.side    the flight's top on no south or east edge of a floor: the floor is on the flight's side
//           stairs.edge    the top's inner cell no raised floor, the flight's cell not lower, or a wall with no door on
//                          the top's edge (the flight leads nowhere: BuildGrid.nav steps across heights only at STAIR);
//                          a door is one edge and a flight two, so a flight one of whose top edges is a door may have
//                          its other walled (GĐ5 FW2 B2: people go up through the door); args.why 'flat' when
//                          a top's inner cell is a flat floor (the fix: raise it)
//           fit.hidden     a cell a piece hidden out of its season or event keeps (built.hidden: the snowman out of
//                          winter, the big tree out of Christmas) under what it could not stand with when shown: a
//                          floor under a lawn piece, a path's tile under an off-path one (R6 fix round 2: never a
//                          layout that turns into a reject when the season comes back; an item on one is fit.overlap
//                          already, its cells kept); in a stroke also a floor erased under a floor piece and a wall
//                          on an edge inside a hidden piece's box (GĐ5 final review I1)
//           block.attach   a block of rule attach-floor (the restroom): the cell west of each of its ways in
//                          (def.entrances, placed) a floor, all of one building and one level (WC.lv is it)
//   pending building.stairs a raised building no flight climbs to
//           building.levels a building of both levels
//           door.need      a zone (BuildZones) every edge round which is shut (WALL, LOW or PLANTER, no door): no gap,
//                          no rim of the floor; a zone with no seat smaller than ROOM cells (a sliver between a wall
//                          and a partition) is no room and never needs one
//   warn    zone.seed      a zone seed that gives no work zone its project (built.zoneIssues, BuildZones)
//           door.step      a door between heights (a raised floor and the lawn) that no flight meets: people only
//                          appear at it, nobody walks through; the EXIT door (door.exit) is the way people appear by
//                          and is not warned
//           warn.hiddenBare  a floor piece hidden out of its event (the big tree) with no floor under a cell of it: a
//                          warning while it is hidden (a document saved so stays a document the server takes, R6 fix
//                          round 3); when its event comes back it stands, warn.shownGround (layout-rules-season)
//           warn.mountSide  a hung piece saved on a side it does not hang on (the wall decor on a left wall, before GĐ5
//                          R8): drawn as it was, a warning, so a document saved so stays one the server takes
//           door.out       a door whose outer cell nobody stands on (water, the mountain, a big scenery piece, off the
//                          island)
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import { BuildShell } from './build-shell.js';
import { BuildGrid } from './build-grid.js';
import { IslandScenery } from './island-scenery.js';
import { SceneryStamp } from './scenery-stamp.js';
import { LayoutRulesDock } from './layout-rules-dock.js';
import { LayoutRulesSeason } from './layout-rules-season.js';
import { sideOk, spanLen, spanStart } from './mount-side.js';

const CLASSES = {
  reject: [
    'floor.margin',
    'floor.level',
    'surface.land',
    'wall.island',
    'fit.mount',
    'stairs.side',
    'stairs.edge',
    'block.attach',
    'fit.hidden',
  ],
  pending: ['building.stairs', 'building.levels', 'door.need'],
  warn: ['zone.seed', 'door.step', 'door.out', 'warn.hiddenBare', 'warn.mountSide'],
};
const RULES = Object.freeze(Object.fromEntries(Object.entries(CLASSES).flatMap(([cls, l]) => l.map(c => [c, cls]))));
const { WALL, LOW, PLANTER, DOOR, STAIR } = BuildShell.E,
  SHUT = WALL | LOW | PLANTER,
  { WATER, PERSON, FLOOR } = BuildGrid;
// a zone with no seat this small is no room (carry 6)
const ROOM = 3;
const isDoor = def => def.id.startsWith('door.');
// an edge's wall kind by its bits (Catalog.hangsOn reads it), null for none
const kindOf = b => (b & WALL ? 'wall' : b & LOW ? 'low' : b & PLANTER ? 'planter' : null);
// a hung piece (on an edge) and a pantry wall piece (on cells: layer mount, no at)
const hungAt = (it, def) => def.layer === 'mount' && typeof it.at === 'string';
const onCells = (it, def) => def.onCells && !it.at && Number.isInteger(it.x) && Number.isInteger(it.y);

// An edge 'x,y,n' | 'x,y,w' read into one record, reused (fitsShell allocates nothing).
const PE = { x: 0, y: 0, n: false, ok: false };
function parseEdge(s) {
  PE.ok = false;
  if (typeof s !== 'string') return PE;
  let k = 0,
    sign = 1,
    num = 0,
    digits = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (k === 2) {
      if (i !== s.length - 1 || (c !== 110 && c !== 119)) return PE;
      PE.n = c === 110;
      PE.ok = true;
    } else if (c === 45 && digits === 0 && sign === 1) sign = -1;
    else if (c >= 48 && c <= 57 && digits < 6) (num = num * 10 + c - 48), digits++;
    else if (c === 44 && digits > 0) {
      if (k === 0) PE.x = sign * num;
      else PE.y = sign * num;
      (k += 1), (sign = 1), (num = 0), (digits = 0);
    } else return PE;
  }
  return PE;
}

// What the rules read off a build, once per build: where floor may go (bad: 0 free land, 1 not land, 2 a mountain or
// its shadow, 3 a big scenery piece's cell, by its item, 4 at the margin), land (not water, on the island), the hung
// pieces' bands by line.
const CTX = new WeakMap();
function ctxOf(built) {
  let c = CTX.get(built);
  if (!c) CTX.set(built, (c = makeCtx(built)));
  return c;
}
function makeCtx(built) {
  const g = built.grid,
    { w, h, idx } = g,
    N = w * h,
    I = built.island;
  const land = new Uint8Array(N),
    bad = new Uint8Array(N).fill(1);
  for (const c of I.list) {
    const i = idx(c.x, c.y);
    if (i >= 0 && !(g.flags[i] & WATER)) land[i] = 1;
  }
  for (let i = 0; i < N; i++) if (land[i]) bad[i] = 0;
  // (the mountains and their shadows: the island's lists, built from the items, web/build-land.js)
  const sc = IslandScenery.of(I),
    rock = k => {
      const j = k.indexOf(','),
        i = idx(+k.slice(0, j), +k.slice(j + 1));
      if (i >= 0 && land[i]) bad[i] = 2;
    };
  for (const m of sc.mountains) {
    for (const k of m.cells) rock(k);
    // its shadow but the cells people still walk (SceneryStamp's clear, Q13)
    const S = SceneryStamp.of(m.d);
    if (S && S.clear) for (const [dx, dy] of S.clear) rock(m.x + dx + ',' + (m.y + dy));
  }
  for (const { it, def } of built.items) {
    if (def.layer !== 'scenery' || !Number.isInteger(it.x)) continue;
    for (const [dx, dy] of feet(def, Rot.of(it, def)).cells) {
      const i = idx(it.x + dx, it.y + dy);
      if (i >= 0 && !bad[i]) bad[i] = 3;
    }
  }
  // the margin: a side's neighbour not land (off the grid is no land); a corner's is not counted (the town's C touches
  // the shore so at (0, 21), tools/fixtures/town-layout.js)
  for (let i = 0; i < N; i++) {
    if (bad[i]) continue;
    const cx = i % w,
      cy = (i - cx) / w;
    if (cx === 0 || cy === 0 || cx === w - 1 || cy === h - 1) bad[i] = 4;
    else if (!land[i - 1] || !land[i + 1] || !land[i - w] || !land[i + w]) bad[i] = 4;
  }
  // the bands of what hangs, by line (an n line y: 2y, a w line x: 2x + 1)
  const lines = new Map();
  built.items.forEach((p, n) => {
    const b = bandOf(p.it, p.def);
    if (!b) return;
    b.n = n;
    b.id = p.it.id;
    if (!lines.has(b.line)) lines.set(b.line, []);
    lines.get(b.line).push(b);
  });
  // what a hidden piece's cells hold off (fit.hidden, warn.hiddenBare): index -> its id, its def's needs (FLOOR_NO,
  // PATH_NO, FLOOR_YES)
  const held = new Map();
  for (const hd of built.hidden || []) {
    const def = Catalog.get(hd.d);
    if (!def) continue;
    const want =
      (def.ground === 'floor' ? FLOOR_YES : def.ground === 'both' ? 0 : FLOOR_NO) |
      (def.rules.includes('off-path') ? PATH_NO : 0);
    for (const k of hd.cells) {
      const j = k.indexOf(','),
        i = idx(+k.slice(0, j), +k.slice(j + 1));
      if (i >= 0 && want) held.set(i, { id: hd.id, want });
    }
  }
  return { g, land, bad, lines, held };
}
const FLOOR_NO = 1,
  PATH_NO = 2,
  FLOOR_YES = 4;
// fit.hidden over the cells (x, y) of a floor (floor) or a path's tile (else): pushed per hidden piece into out, named
// by its id (named; a stroke's ghost: null, as its other issues)
function heldUnder(c, cells, floor, issue, out, named = true) {
  const by = new Map();
  for (const [x, y] of cells) {
    const h = c.held.get(c.g.idx(x, y));
    if (h && h.want & (floor ? FLOOR_NO : PATH_NO)) (by.get(h.id) || by.set(h.id, []).get(h.id)).push([x, y]);
  }
  for (const [id, at] of by) out.push(issue('fit.hidden', named ? id : null, at));
}
// fit.hidden over the floor cells in rect [x0, y0, x1, y1) a hidden floor piece stands on (an erase stroke's)
function heldFloor(c, sh, r, issue, out) {
  let at = null;
  for (let y = r[1]; y < r[3]; y++)
    for (let x = r[0]; x < r[2]; x++) {
      const i = c.g.idx(x, y),
        h = i < 0 ? null : c.held.get(i);
      if (h && h.want & FLOOR_YES && sh.level[i] >= 0) (at || (at = [])).push([x, y]);
    }
  if (at) out.push(issue('fit.hidden', null, at));
}
// The band of a hung piece or a pantry wall piece into b ({ line, a0, a1, z0, z1, door }; a new one when none is
// given), null for anything else.
const band = () => ({ line: 0, a0: 0, a1: 0, z0: 0, z1: 0, door: false, id: null, n: -1, d: '' });
function bandOf(it, def, b = band()) {
  if (it.hide || !def.mount) return null;
  if (hungAt(it, def)) {
    const e = parseEdge(it.at);
    if (!e.ok) return null;
    b.line = e.n ? 2 * e.y : 2 * e.x + 1;
    // its span (web/mount-side.js spanOf: from u, its length; the usage board's from its art)
    b.a0 = (e.n ? e.x : e.y) + spanStart(def, it.u || 0);
    b.a1 = b.a0 + spanLen(def);
    b.door = isDoor(def);
  } else if (onCells(it, def)) {
    const r = Rot.of(it, def),
      w = (r & 1) !== 0,
      fp = feet(def, r),
      nu = it.nudge;
    b.line = w ? 2 * it.x + 1 : 2 * it.y;
    b.a0 = w ? it.y + (nu ? nu[1] : 0) : it.x + (nu ? nu[0] : 0);
    b.a1 = b.a0 + (w ? fp.h : fp.w);
    b.door = false;
  } else return null;
  b.z0 = def.mount[0];
  b.z1 = def.mount[1];
  b.d = def.id;
  return b;
}
// the ghost's band, reused (fitsShell allocates nothing)
const GHOST = band();
const longest = def => (def.size[0] > def.size[1] ? def.size[0] : def.size[1]);
// a definition's footprints across r = 0..3, made once
const FEET = new WeakMap();
function feet(def, r) {
  let v = FEET.get(def);
  if (!v) {
    v = [
      Catalog.footprint(def, 0),
      Catalog.footprint(def, 1),
      Catalog.footprint(def, 2),
      Catalog.footprint(def, 3),
    ];
    FEET.set(def, v);
  }
  return v[r & 3];
}
const crosses = (a, b) => a.a0 < b.a1 && b.a0 < a.a1 && a.z0 < b.z1 && b.z0 < a.z1;
// The two kinds whose bands may cross (GĐ5 R8 fix round 1, the PO): the usage board stands against the glass ledges,
// as the default hangs them on its left wall. The ledges are clear glass half a px thick, 18 px up, drawn over the
// board's face; the board's band reaches down to them since its mount is its art's (z 2..50, no longer 50..98). No
// other pair may.
const LEAN = Object.freeze({ 'usage-board': 'wall.ledges', 'wall.ledges': 'usage-board' });
const clash = (a, b) => LEAN[a.d] !== b.d && crosses(a, b);

// The bits of edge (x, y, n | w), 0 off the grid.
function bits(built, x, y, n) {
  const i = built.grid.idx(x, y);
  return i < 0 ? 0 : n ? built.shell.edgeN[i] : built.shell.edgeW[i];
}
const level = (built, x, y) => {
  const i = built.grid.idx(x, y);
  return i < 0 ? -1 : built.shell.level[i];
};
// The cells at fault by why, reused (the lists made go into the issues): reset() before an item.
const BAD = { wall: null, face: null, door: null, side: null, edge: null },
  WHYS = ['wall', 'face', 'door', 'side'];
function reset() {
  BAD.wall = BAD.face = BAD.door = BAD.side = BAD.edge = null;
  return BAD;
}
function add(o, k, x, y) {
  (o[k] || (o[k] = [])).push([x, y]);
}

// One item's own rules (above). ghost undefined: check(), the bands met pair by pair there.
function item(built, it, def, issue, out, ghost) {
  if (def.id === 'stairs' && !it.at && Number.isInteger(it.x) && Number.isInteger(it.y))
    return stairs(built, it, def, issue, out);
  if (def.rules.includes('attach-floor')) return attach(built, it, def, issue, out);
  if (!def.mount || it.hide) return;
  const id = it.id ?? null,
    bad = reset();
  if (hungAt(it, def)) {
    const e = parseEdge(it.at);
    if (!e.ok) return;
    const { x, y, n } = e;
    if (isDoor(def)) {
      const b = bits(built, x, y, n),
        own = ghost !== undefined && ghost !== null && built.byId.get(ghost)?.it.at === it.at;
      // a ghost door opens its edge at the commit: a plain wall, or its own opening
      if (!(b & WALL) || (ghost === undefined ? !(b & DOOR) : b & DOOR && !own)) add(bad, 'wall', x, y);
      else if (ghost !== undefined) {
        const list = lineOf(built, n ? 2 * y : 2 * x + 1);
        for (let j = 0; j < list.length; j++) doorUnder(list[j], ghost, n ? x : y, bad, x, y);
      }
    } else {
      // on a side it does not hang on: refused while it is put up or moved, a warning on a saved document
      if (!sideOk(def.id, n ? 'n' : 'w')) {
        if (ghost !== undefined) add(bad, 'side', x, y);
        else out.push(issue('warn.mountSide', id, [[x, y]]));
      }
      const cnt = Math.ceil((it.u || 0) + spanLen(def));
      for (let k = 0; k < cnt; k++) {
        const ex = n ? x + k : x,
          ey = n ? y : y + k,
          b = bits(built, ex, ey, n);
        if (b & DOOR) add(bad, 'door', ex, ey);
        else if (!Catalog.hangsOn(def, kindOf(b))) add(bad, 'wall', ex, ey);
        if (level(built, ex, ey) < 0) add(bad, 'face', ex, ey);
      }
    }
  } else if (onCells(it, def)) {
    const r = Rot.of(it, def),
      w = (r & 1) !== 0,
      cells = feet(def, r).cells;
    for (let j = 0; j < cells.length; j++) {
      const cx = it.x + cells[j][0],
        cy = it.y + cells[j][1];
      if (level(built, cx, cy) < 0) add(bad, 'face', cx, cy);
      if (bits(built, cx, cy, !w) & DOOR) add(bad, 'door', cx, cy);
    }
  } else if (Number.isInteger(it.x) && Number.isInteger(it.y)) add(bad, 'wall', it.x, it.y);
  else return;
  for (let j = 0; j < WHYS.length; j++) {
    const why = WHYS[j];
    if (bad[why]) out.push(issue('fit.mount', id, bad[why], { why }));
  }
  if (ghost === undefined || isDoor(def)) return;
  const me = bandOf(it, def, GHOST);
  if (!me) return;
  const list = lineOf(built, me.line);
  for (let j = 0; j < list.length; j++) {
    const o = list[j];
    if (o.id !== ghost && !o.door && clash(me, o))
      return void out.push(issue('fit.mount', id, [cellAt(me)], { why: 'overlap', with: o.id }));
  }
}
const NONE = [];
const lineOf = (built, line) => ctxOf(built).lines.get(line) || NONE;
// a ghost door at (x, y) under hung piece o (not a door, not the ghost): its edge in o's edges
function doorUnder(o, ghost, a, bad, x, y) {
  if (o.door || o.id === ghost) return;
  if (a >= Math.floor(o.a0) && a < Math.ceil(o.a1) && !bad.door) add(bad, 'door', x, y);
}
// the cell a band starts at
const cellAt = b => (b.line & 1 ? [(b.line - 1) / 2, Math.floor(b.a0)] : [Math.floor(b.a0), b.line / 2]);

// (a flight at a flat floor's edge: its fix is to raise that floor, GĐ5 FW2)
const FLAT = Object.freeze({ why: 'flat' });
// A flight: each edge of its top (unflipped, east: 'x,y+k,w', flipped, south: 'x+k,y,n') between the inner cell a
// (west, north of it) and the flight's cell b.
function stairs(built, it, def, issue, out) {
  const south = Rot.of(it, def) === 1,
    len = longest(def),
    id = it.id ?? null,
    bad = reset();
  let door = false,
    flat = false;
  for (let k = 0; k < len; k++) {
    const bx = south ? it.x + k : it.x,
      by = south ? it.y : it.y + k,
      ax = south ? bx : bx - 1,
      ay = south ? by - 1 : by,
      la = level(built, ax, ay),
      lb = level(built, bx, by),
      b = bits(built, bx, by, south);
    if (b & DOOR) door = true;
    if (lb >= 0 && la < 0) add(bad, 'side', bx, by);
    else if (la !== 1 || lb === 1) {
      add(bad, 'edge', bx, by);
      if (la === 0) flat = true;
    } else if (b & SHUT && !(b & DOOR)) add(bad, 'wall', bx, by);
  }
  // a door is one edge, a flight two: a flight meeting a door goes through it, its other edge walled (GĐ5 FW2 B2)
  if (bad.wall && !door) for (let j = 0; j < bad.wall.length; j++) add(bad, 'edge', bad.wall[j][0], bad.wall[j][1]);
  if (bad.side) out.push(issue('stairs.side', id, bad.side));
  else if (bad.edge) out.push(flat ? issue('stairs.edge', id, bad.edge, FLAT) : issue('stairs.edge', id, bad.edge));
}

// block.attach (above); the entrances are unflipped (the block does not flip: catalog-blocks.js).
function attach(built, it, def, issue, out) {
  if (it.hide || !Number.isInteger(it.x) || !Number.isInteger(it.y)) return;
  const en = def.entrances || NONE,
    { bld, level: lvl } = built.shell;
  let b = -1,
    l = -1,
    cells = null;
  for (let j = 0; j < en.length; j++) {
    const x = it.x + en[j][0],
      y = it.y + en[j][1],
      i = built.grid.idx(x - 1, y);
    if (i < 0 || bld[i] < 0 || (j > 0 && (bld[i] !== b || lvl[i] !== l))) (cells || (cells = [])).push([x, y]);
    else if (j === 0) (b = bld[i]), (l = lvl[i]);
  }
  if (cells) out.push(issue('block.attach', it.id ?? null, cells));
}

// A cell a path's tile or a flower may not lie on (ctx.bad 1 not land, 2 the mountain, 3 a big scenery piece's; the
// margin, 4, is land).
const offLand = (c, i) => i < 0 || (c.bad[i] > 0 && c.bad[i] < 4);

// The rules over the whole build.
function check(built, issue, out, doc = null) {
  const c = ctxOf(built),
    sh = built.shell,
    g = built.grid,
    L = built.legacy;
  // floors and walls
  const margin = [];
  for (const f of L.shell.floors || [])
    for (let x = f.x; x < f.x + f.n; x++) {
      const i = g.idx(x, f.y);
      if (i < 0 || c.bad[i]) margin.push([x, f.y]);
    }
  if (margin.length) out.push(issue('floor.margin', null, margin));
  const off = [];
  for (const p of sh.paths || [])
    for (let x = p.x; x < p.x + p.n; x++) if (offLand(c, g.idx(x, p.y))) off.push([x, p.y]);
  for (const f of (doc && doc.cover) || []) if (offLand(c, g.idx(f.x, f.y))) off.push([f.x, f.y]);
  if (off.length) out.push(issue('surface.land', null, off));
  // what a hidden piece keeps (fit.hidden): no floor or path's tile laid under it; a floor gone from under a floor one
  // is said (warn.hiddenBare)
  if (c.held.size) {
    const run = list => (list || []).flatMap(r => Array.from({ length: r.n }, (_, k) => [r.x + k, r.y]));
    heldUnder(c, run(L.shell.floors), true, issue, out);
    heldUnder(c, run(sh.paths), false, issue, out);
    const bare = new Map();
    for (const [i, h] of c.held)
      if (h.want & FLOOR_YES && !(sh.level[i] >= 0))
        (bare.get(h.id) || bare.set(h.id, []).get(h.id)).push([(i % g.w) + g.x0, Math.floor(i / g.w) + g.y0]);
    for (const [id, at] of bare) out.push(issue('warn.hiddenBare', id, at));
  }
  // the boat dock: no floor, no path's tile on it (web/layout-rules-dock.js)
  LayoutRulesDock.runs(built, L.shell.floors, out, true);
  LayoutRulesDock.runs(built, sh.paths, out, true);
  for (const wl of L.shell.walls || []) offIsland(c, g, wl.e, wl.n, issue, out);
  LayoutRulesSeason.walls(built, L.shell.walls, issue, out);
  // each item's own; the bands pair by pair (the later one in the build's order at fault)
  for (const { it, def } of built.items) item(built, it, def, issue, out);
  for (const list of c.lines.values())
    for (let j = 1; j < list.length; j++)
      for (let i = 0; i < j; i++)
        if (!list[i].door && !list[j].door && clash(list[i], list[j])) {
          out.push(issue('fit.mount', list[j].id, [cellAt(list[j])], { why: 'overlap', with: list[i].id }));
          break;
        }
  // the buildings
  const first = b => {
    const i = b.cells[0];
    return [(i % g.w) + g.x0, Math.floor(i / g.w) + g.y0];
  };
  for (const b of sh.buildings) {
    if (b.lv < 0) out.push(issue('building.levels', null, [first(b)], { building: b.id }));
    else if (b.lv === 1 && !b.stairs.length) out.push(issue('building.stairs', null, [first(b)], { building: b.id }));
  }
  doorNeed(built, issue, out);
  // the doors
  for (const d of sh.doors) {
    const [ox, oy] = d.outer,
      oi = g.idx(ox, oy),
      e = parseEdge(d.at),
      hi = Math.max(0, level(built, d.inner[0], d.inner[1])),
      ho = Math.max(0, level(built, ox, oy));
    if (oi < 0 || !(g.flags[oi] & (PERSON | FLOOR))) out.push(issue('door.out', d.id, [[ox, oy]]));
    else if (hi !== ho && d.d !== 'door.exit' && !(bits(built, e.x, e.y, e.n) & STAIR))
      out.push(issue('door.step', d.id, [[ox, oy]]));
  }
  for (const z of built.zoneIssues || []) out.push(issue('zone.seed', z.id, z.cells));
}
const landAt = (c, g, x, y) => {
  const i = g.idx(x, y);
  return i >= 0 && c.land[i] === 1;
};
// wall.island: the edges of the run of n from edge e with land on neither side
function offIsland(c, g, e0, n, issue, out) {
  const e = parseEdge(e0);
  if (!e.ok || !Number.isInteger(n) || n < 1) return;
  const { x, y } = e,
    side = e.n;
  let cells = null;
  for (let k = 0; k < n; k++) {
    const ex = side ? x + k : x,
      ey = side ? y : y + k;
    if (!landAt(c, g, ex, ey) && !landAt(c, g, side ? ex : ex - 1, side ? ey - 1 : ey))
      (cells || (cells = [])).push([ex, ey]);
  }
  if (cells) out.push(issue('wall.island', null, cells, { e: e0 }));
}

// door.need: a zone every edge round which is shut and none a door's (above).
function doorNeed(built, issue, out) {
  const { grid: g, shell: sh } = built,
    { w } = g,
    { edgeN, edgeW } = sh;
  const zoneOf = i => (i < 0 ? -1 : cellZoneOf(built)[i]);
  const shut = b => (b & SHUT) !== 0 && !(b & DOOR);
  for (const z of built.zones) {
    if (!z.work && z.cells.length < ROOM) continue;
    let closed = true;
    for (let c = 0; c < z.cells.length && closed; c++) {
      const i = z.cells[c],
        cx = i % w,
        e = i + 1 < w * g.h && cx < w - 1 ? i + 1 : -1,
        s = i + w < w * g.h ? i + w : -1;
      if (zoneOf(cx > 0 ? i - 1 : -1) !== z.i && !shut(edgeW[i])) closed = false;
      else if (zoneOf(i >= w ? i - w : -1) !== z.i && !shut(edgeN[i])) closed = false;
      else if (zoneOf(e) !== z.i && !(e >= 0 && shut(edgeW[e]))) closed = false;
      else if (zoneOf(s) !== z.i && !(s >= 0 && shut(edgeN[s]))) closed = false;
    }
    if (closed) out.push(issue('door.need', null, [z.seed], { zone: z.i }));
  }
}
// each cell's zone by grid index (once per build)
const ZONED = new WeakMap();
function cellZoneOf(built) {
  let a = ZONED.get(built);
  if (a) return a;
  a = new Int16Array(built.grid.w * built.grid.h).fill(-1);
  for (const z of built.zones) for (let c = 0; c < z.cells.length; c++) a[z.cells[c]] = z.i;
  ZONED.set(built, a);
  return a;
}

const rectCells = r => {
  const out = [];
  for (let y = r[1]; y < r[3]; y++) for (let x = r[0]; x < r[2]; x++) out.push([x, y]);
  return out;
};
// The local rules of a stroke while it is dragged (above).
function fitsShell(built, cand, issue) {
  const out = [];
  if (!cand || (cand.erase && cand.kind !== 'floor')) return out;
  const c = ctxOf(built),
    g = built.grid;
  // erasing: only the floor under a floor piece hidden out of its season, which it holds (fit.hidden)
  if (cand.erase) {
    if (c.held.size && Array.isArray(cand.rect)) heldFloor(c, built.shell, cand.rect, issue, out);
    return out;
  }
  if (cand.kind === 'floor') {
    const r = cand.rect;
    if (!Array.isArray(r) || r.length !== 4) return out;
    let cells = null;
    for (let y = r[1]; y < r[3]; y++)
      for (let x = r[0]; x < r[2]; x++) {
        const i = g.idx(x, y);
        if (i < 0 || c.bad[i]) (cells || (cells = [])).push([x, y]);
      }
    if (cells) out.push(issue('floor.margin', null, cells));
    // floor.level: a stroke at an explicit level (cand.lv 0 | 1, R7) may not touch or join a building of the other
    // one (a cell in it or beside it across a side: the 4-connected scan of EditTools' levelFor)
    if ((cand.lv === 0 || cand.lv === 1) && built.shell) {
      const sh = built.shell;
      let other = false;
      for (let y = r[1] - 1; y <= r[3] && !other; y++)
        for (let x = r[0] - 1; x <= r[2] && !other; x++) {
          if ((x < r[0] || x >= r[2]) && (y < r[1] || y >= r[3])) continue;
          const i = g.idx(x, y),
            b = i < 0 ? -1 : sh.bld[i];
          if (b >= 0 && sh.buildings[b].lv !== cand.lv) other = true;
        }
      if (other) out.push(issue('floor.level', null, null, { lv: cand.lv }));
    }
    if (c.held.size) heldUnder(c, rectCells(r), true, issue, out, false);
    LayoutRulesDock.rect(built, r, out);
  } else if (cand.kind === 'path' || cand.kind === 'cover') {
    const r = cand.rect;
    if (!Array.isArray(r) || r.length !== 4) return out;
    let cells = null;
    for (let y = r[1]; y < r[3]; y++)
      for (let x = r[0]; x < r[2]; x++) if (offLand(c, g.idx(x, y))) (cells || (cells = [])).push([x, y]);
    if (cells) out.push(issue('surface.land', null, cells));
    if (cand.kind === 'path' && c.held.size) heldUnder(c, rectCells(r), false, issue, out, false);
    if (cand.kind === 'path') LayoutRulesDock.rect(built, r, out);
  } else if (cand.kind === 'wall') {
    offIsland(c, g, cand.e, cand.n, issue, out);
    LayoutRulesSeason.wall(built, cand.e, cand.n, issue, out);
  } else if (cand.kind === 'mount') {
    const def = Catalog.get(cand.d);
    if (def) item(built, cand, def, issue, out, cand.id ?? null);
    // a piece standing on cells (the stairs, the pantry's wall pieces: x, y) on the dock, as fits() has it; one hung
    // at an edge (at) never counts (M3)
    if (def) LayoutRulesDock.check(built, cand, def, out);
  }
  return out;
}

// the building every cell of a footprint fp at p is on (want: that one, -2 any), -1 none or another
function bldOf(g, sh, p, fp, want) {
  const cells = fp.cells;
  for (let c = 0; c < cells.length; c++) {
    const i = g.idx(p.x + cells[c][0], p.y + cells[c][1]),
      k = i < 0 ? -1 : sh.bld[i];
    if (k < 0 || (want !== -2 && k !== want)) return -1;
    want = k;
  }
  return want;
}
// C12: two of the default's own pieces overlapping where it places them still may (above).
function pairOk(built, a, b) {
  const g = built.grid,
    sh = built.shell,
    fa = feet(a.def, Rot.of(a.it, a.def)),
    fb = feet(b.def, Rot.of(b.it, b.def));
  const k = bldOf(g, sh, a.it, fa, -2);
  if (k < 0 || bldOf(g, sh, b.it, fb, k) < 0) return false;
  const ax = a.it.x,
    ay = a.it.y,
    bx = b.it.x,
    by = b.it.y,
    ex = ax + fa.w,
    ey = ay + fa.h,
    fx = bx + fb.w,
    fy = by + fb.h;
  // (the box round the two, by comparison: no Math.min/max call on the way)
  const x0 = ax < bx ? ax : bx,
    y0 = ay < by ? ay : by,
    x1 = ex > fx ? ex : fx,
    y1 = ey > fy ? ey : fy;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      if (x > x0 && bits(built, x, y, false) & SHUT) return false;
      if (y > y0 && bits(built, x, y, true) & SHUT) return false;
    }
  return true;
}

export const LayoutRulesShell = { RULES, check, item, fitsShell, pairOk };
