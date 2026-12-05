// Documents saved on the small or large island before GĐ4a Task 12 made each a fifth smaller (the product owner, 23/11:
// s R 18 -> 16, l R 29 -> 26, IslandLand.SHAPES). Their scenery stands where the old land had it and some of what the
// user built may now lie off the land, in the sky, or under the lake or the mountain, which moved with the shore.
// LayoutMigrate runs fix(doc) at any version, so the island still loads and builds. Pure (the server loads it).
//   LayoutShrink.fix(doc)  the same doc when it is not one of those (its size is not s or l, or no scenery item stands
//                          where the old land had it), else a new doc:
//                          - the lake, the falls, the pavilion and the fishing chair moved by the lake's change of
//                            place, the mountain by the mountain's (OLD below), to where Task 12's land had them (AT)
//                          - floor runs cut round the cells where a floor may not stand now (off the land, the water,
//                            the mountain or its shadow, a big scenery piece's cell, or beside a cell that is not such
//                            land: floor.margin's cells, a little stricter)
//                          - wall runs cut round edges with neither side on the land (a wall may be left standing on
//                            the lawn with no floor beside it: no rule refuses that)
//                          - an item dropped when a cell of its footprint is off the land (on water only for an item
//                            whose ground is water), a floor item off the floors left, a hung item off the walls left
//                            or off its face's floor (every edge it covers, LayoutOpsShell.hungEdges: u counts), a
//                            piece on a counter whose counter went; a trail with a point off the land
//                          - an opening whose door went made a plain wall again (its run kept, open dropped), so the
//                            document still passes LayoutSchema.clean (each opening's edge one door)
//                          (paths' tiles and flowers: LayoutLand.clean, the next fix-up). LayoutMigrate tells a
//                          shrunk document by fix() handing back another object (the same one when it has nothing to
//                          do). floorOk below is a second copy of floor.margin's cells, on purpose a little stricter
//                          (it reads the scenery's stamps at AT, not the build's grid): it runs on old documents only.
//   LayoutShrink.OLD       { s, l: { lake, mountain } } IslandLand.SHIFT before Task 12 (how far the medium island's
//                          lake and mountain stood moved on Task 1's land)
//   LayoutShrink.seed(doc) the same doc, or a GĐ4a small or large island's lake at AT with no s (or the medium
//                          lake's s but no a) given the medium lake's anchor as s and AT less it as a, its art offset
//                          (below: its life worked out as the medium lake's, its picture hashed where it stands, as
//                          GĐ4a drew it)
//   LayoutShrink.AT        { s, l: { defId: [x, y] } } where Task 12's land had the five scenery pieces a blank island
//                          kept (the lake, mountain, falls, pavilion's pillar and fishing chair), frozen as numbers:
//                          IslandLand.SHIFT (s lake [-7, -7], mountain [7, 7]; l [3, 3], [-3, -3]) is gone since
//                          GĐ4b Task 3 (the scenery is items; the small and large lands are bare)
import { IslandLand } from './island-land.js';
import { SceneryStamp } from './scenery-stamp.js';
import { LayoutLand } from './layout-land.js';
import { LayoutOpsShell } from './layout-ops-shell.js';
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
// every catalogue, so Catalog.get knows each piece an old document may hold (as layout-build.js loads them)
import './catalog-office.js';
import './catalog-pantry.js';
import './catalog-outdoor.js';
import './catalog-blocks.js';
import './catalog-scenery.js';
import './catalog-event.js';
import './catalog-build.js';

const F = Object.freeze;
const OLD = F({
  s: F({ lake: F([-5, -5]), mountain: F([5, 5]) }),
  l: F({ lake: F([6, 6]), mountain: F([-6, -6]) }),
});
// Task 12's places (above), and how far each has moved since Task 1's: the lake's and the mountain's SHIFT then, s
// [-7, -7] / [7, 7] and l [3, 3] / [-3, -3]
const AT = F({
  s: F({
    'scenery.lake.l': F([21, 10]),
    'scenery.mountain.l': F([2, -9]),
    'scenery.falls': F([34, 22]),
    pavilion: F([28, 16]),
    'fishing-chair': F([21, 13]),
  }),
  l: F({
    'scenery.lake.l': F([31, 20]),
    'scenery.mountain.l': F([-8, -19]),
    'scenery.falls': F([44, 32]),
    pavilion: F([38, 26]),
    'fishing-chair': F([31, 23]),
  }),
});
const SHIFT12 = F({
  s: F({ lake: F([-7, -7]), mountain: F([7, 7]) }),
  l: F({ lake: F([3, 3]), mountain: F([-3, -3]) }),
});
// each scenery piece the blank island kept, and which of the two it moves with
const WITH = F({
  'scenery.lake.l': 'lake',
  'scenery.falls': 'lake',
  pavilion: 'lake',
  'fishing-chair': 'lake',
  'scenery.mountain.l': 'mountain',
});
const N4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const isInt = Number.isInteger;
const arr = v => (Array.isArray(v) ? v : []);

// Where Task 12's land had each kept piece, and where Task 1's had it.
function moves(size) {
  const d = k => [SHIFT12[size][k][0] - OLD[size][k][0], SHIFT12[size][k][1] - OLD[size][k][1]];
  return Object.entries(WITH).map(([id, k]) => {
    const [x, y] = AT[size][id],
      [dx, dy] = d(k);
    return { id, to: [x, y], from: [x - dx, y - dy] };
  });
}
// The cells of the lake's and the mountain's stamps at AT: the water (the lake, the pool) and the land's scenery
// items over the bare land (off: LayoutLand.off of the pieces at AT, the mountain's shadow with it).
function sceneryAt(size) {
  const at = AT[size],
    items = Object.entries(at).map(([d, [x, y]]) => ({ id: d, d, x, y })),
    water = new Set(),
    add = (list, [x, y]) => {
      for (const [dx, dy] of list) water.add(x + dx + ',' + (y + dy));
    };
  add(SceneryStamp.of('scenery.lake.l').cells, at['scenery.lake.l']);
  add(SceneryStamp.of('scenery.mountain.l').pool, at['scenery.mountain.l']);
  return { off: LayoutLand.off({ size, items }), water };
}

// a run { x, n, ... } along a row cut round the cells bad(x) leaves out, each piece the run's other fields (floors and
// walls have no ids); [] when none is left
function cut(run, bad) {
  const out = [];
  for (let x = run.x; x < run.x + run.n; ) {
    if (bad(x)) {
      x++;
      continue;
    }
    let n = 0;
    while (x + n < run.x + run.n && !bad(x + n)) n++;
    out.push({ ...run, x, n });
    x += n;
  }
  return out;
}
const edgeOf = s => {
  const m = typeof s === 'string' && /^(-?\d+),(-?\d+),([nw])$/.exec(s);
  return m ? { x: +m[1], y: +m[2], n: m[3] === 'n' } : null;
};

function fix(doc) {
  if (!doc || (doc.size !== 's' && doc.size !== 'l') || !Array.isArray(doc.items)) return doc;
  const M = moves(doc.size),
    old = it => M.find(m => m.id === it.d && it.x === m.from[0] && it.y === m.from[1]);
  if (!doc.items.some(it => it && old(it))) return doc;
  const I = IslandLand.landOf(doc.size),
    S = sceneryAt(doc.size),
    off = S.off,
    land = (x, y) => I.cells.has(x + ',' + y),
    water = (x, y) => S.water.has(x + ',' + y),
    floorOk = (x, y) =>
      !off(x, y) && N4.every(([a, b]) => !off(x + a, y + b) || (land(x + a, y + b) && !water(x + a, y + b)));
  // floors, cut round where a floor may not stand
  const floors = arr(doc.floors).flatMap(f =>
    f && isInt(f.x) && isInt(f.y) && isInt(f.n) ? cut(f, x => !floorOk(x, f.y)) : [f],
  );
  const cellsOf = list => {
    const out = new Set();
    for (const f of list) if (f && isInt(f.x) && isInt(f.n)) for (let i = 0; i < f.n; i++) out.add(f.x + i + ',' + f.y);
    return out;
  };
  const floor = cellsOf(floors),
    was = cellsOf(arr(doc.floors)),
    // a cell that was floor and is not now: what stood or hung on it no longer does
    lost = (x, y) => was.has(x + ',' + y) && !floor.has(x + ',' + y);
  // walls, cut round edges with land on neither side
  const walls = arr(doc.walls).flatMap(w => {
    const e = w && edgeOf(w.e);
    if (!e || !isInt(w.n)) return [w];
    const on = k => (e.n ? land(e.x + k, e.y) || land(e.x + k, e.y - 1) : land(e.x, e.y + k) || land(e.x - 1, e.y + k));
    const pieces = cut({ x: 0, n: w.n }, k => !on(k));
    // an opening (its edges each one door) goes whole or stays whole: its doors go with it (keep, below)
    if (w.open && !(pieces.length === 1 && pieces[0].n === w.n)) return [];
    return pieces.map(p => ({ ...w, e: e.n ? `${e.x + p.x},${e.y},n` : `${e.x},${e.y + p.x},w`, n: p.n }));
  });
  const edges = new Set();
  for (const w of walls) {
    const e = w && edgeOf(w.e);
    if (e && isInt(w.n)) for (let i = 0; i < w.n; i++) edges.add(e.n ? `${e.x + i},${e.y},n` : `${e.x},${e.y + i},w`);
  }
  // the items: the scenery moved, what no longer stands dropped
  const keep = it => {
    const def = it && Catalog.get(it.d);
    if (!def || it.hide) return true;
    if (it.at) {
      if (!edgeOf(it.at)) return true;
      for (const k of LayoutOpsShell.hungEdges(it, def)) {
        const e = edgeOf(k);
        if (!edges.has(k) || lost(e.x, e.y)) return false;
      }
      return true;
    }
    if (!isInt(it.x) || !isInt(it.y)) return true;
    // (the footprint it stands in: its r, or a legacy f: 1 read as its turn, Rot.of; spec §2)
    for (const [dx, dy] of Catalog.footprint(def, Rot.of(it, def)).cells) {
      const x = it.x + dx,
        y = it.y + dy;
      if (def.ground === 'water' ? !land(x, y) : off(x, y)) return false;
      if (lost(x, y) || ((def.ground === 'floor' || def.onCells) && !floor.has(x + ',' + y))) return false;
    }
    return true;
  };
  const moved = doc.items.map(it => {
    const m = it && old(it);
    return m ? { ...it, x: m.to[0], y: m.to[1] } : it;
  });
  let items = moved.filter(it => !it || WITH[it.d] || keep(it));
  // a piece on a counter goes with its counter
  const ids = new Set(items.map(it => it && it.id));
  items = items.filter(it => !it || !Array.isArray(it.on) || it.on.every(id => ids.has(id)));
  const paths = arr(doc.paths).filter(
    p =>
      !p || p.k !== 'trail' || !arr(p.pts).some(q => Array.isArray(q) && isInt(q[0]) && isInt(q[1]) && off(q[0], q[1])),
  );
  // an opening whose door went: a plain wall again (each of its edges must hold one door, LayoutSchema)
  const doors = new Set(items.filter(it => it && it.at && it.d.startsWith('door.')).map(it => it.at));
  const shut = walls.map(w => {
    const e = w && w.open && edgeOf(w.e);
    if (!e || !isInt(w.n)) return w;
    for (let i = 0; i < w.n; i++)
      if (!doors.has(e.n ? `${e.x + i},${e.y},n` : `${e.x},${e.y + i},w`)) {
        const { open, ...plain } = w;
        return plain;
      }
    return w;
  });
  return { ...doc, floors, walls: shut, items, paths };
}

// GĐ4b Task 3 review (Concern 4): a small or large island's lake saved in GĐ4a, where that land had it (AT) and with no
// shape tile s, takes the medium lake's anchor as its s: its life (lotus, duckweed, the ducks' lanes; SceneryStamp
// lakeAt works them out in the frame of s) is then the medium lake's moved, exactly what GĐ4a's land drew. Keyed on
// the place, so it is done once (a lake with s, or moved away, is left as it is) and needs no version.
const MEDIUM_LAKE = F([28, 17]);
function seed(doc) {
  if (!doc || (doc.size !== 's' && doc.size !== 'l') || !Array.isArray(doc.items)) return doc;
  const [x, y] = AT[doc.size]['scenery.lake.l'],
    [mx, my] = MEDIUM_LAKE,
    medium = s => Array.isArray(s) && s[0] === mx && s[1] === my,
    old = it =>
      it &&
      it.d === 'scenery.lake.l' &&
      it.x === x &&
      it.y === y &&
      (it.s === undefined || (medium(it.s) && it.a === undefined));
  if (!doc.items.some(old)) return doc;
  return { ...doc, items: doc.items.map(it => (old(it) ? { ...it, s: [mx, my], a: [x - mx, y - my] } : it)) };
}

export const LayoutShrink = { fix, seed, OLD, AT };
