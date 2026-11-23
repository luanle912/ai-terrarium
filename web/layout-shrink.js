// Documents saved on the small or large island before GĐ4a Task 12 made each a fifth smaller (the product owner, 23/11:
// s R 18 -> 16, l R 29 -> 26, IslandLand.SHAPES). Their scenery stands where the old land had it and some of what the
// user built may now lie off the land, in the sky, or under the lake or the mountain, which moved with the shore.
// LayoutMigrate runs fix(doc) at any version, so the island still loads and builds. Pure (the server loads it).
//   LayoutShrink.fix(doc)  the same doc when it is not one of those (its size is not s or l, or no scenery item stands
//                          where the old land had it), else a new doc:
//                          - the lake, the falls, the pavilion and the fishing chair moved by the lake's change of
//                            IslandLand.SHIFT, the mountain by the mountain's (OLD below), to where the land has them
//                          - floor runs cut round the cells where a floor may not stand now (off the land, the water,
//                            the mountain, a big scenery piece's cell, or beside a cell that is not such land:
//                            floor.margin's cells, a little stricter)
//                          - wall runs cut round edges with neither side on the land
//                          - an item dropped when a cell of its footprint is off the land (on water only for an item
//                            whose ground is water), a floor item off the floors left, a hung item off the walls left,
//                            a piece on a counter whose counter went; a trail with a point off the land
//                          (paths' tiles and flowers: LayoutLand.clean, the next fix-up)
//   LayoutShrink.OLD       { s, l: { lake, mountain } } IslandLand.SHIFT before Task 12
import { IslandLand } from './island-land.js';
import { BuildLand } from './build-land.js';
import { LayoutLand } from './layout-land.js';
import { Catalog } from './catalog.js';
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
// each scenery piece the blank island keeps, and which of the two it moves with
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

// Where the size's land has each kept piece today, and how far it moved since Task 12.
function moves(size) {
  const I = IslandLand.landOf(size),
    a = BuildLand.anchors(I),
    now = { ...a, 'fishing-chair': [I.rest.fish.x, I.rest.fish.y] },
    d = k => [IslandLand.SHIFT[size][k][0] - OLD[size][k][0], IslandLand.SHIFT[size][k][1] - OLD[size][k][1]];
  return Object.entries(WITH).map(([id, k]) => {
    const [x, y] = now[id],
      [dx, dy] = d(k);
    return { id, to: [x, y], from: [x - dx, y - dy] };
  });
}

// runs { x, n, ... } along a row cut round the cells bad(x) leaves out; the first piece keeps the run, the others
// fresh(); [] when none is left
function cut(run, bad, fresh) {
  const out = [];
  for (let x = run.x; x < run.x + run.n; ) {
    if (bad(x)) {
      x++;
      continue;
    }
    let n = 0;
    while (x + n < run.x + run.n && !bad(x + n)) n++;
    out.push({ ...run, ...fresh(out.length), x, n });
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
    off = LayoutLand.off(doc.size),
    land = (x, y) => I.cells.has(x + ',' + y),
    water = (x, y) => I.pond.cells.has(x + ',' + y) || I.mountain.pool.cells.has(x + ',' + y),
    floorOk = (x, y) =>
      !off(x, y) && N4.every(([a, b]) => !off(x + a, y + b) || (land(x + a, y + b) && !water(x + a, y + b)));
  const taken = new Set();
  for (const list of [doc.items, doc.paths]) for (const e of arr(list)) e && taken.add(e.id);
  let next = isInt(doc.nextId) ? doc.nextId : 1;
  const fresh = i => {
    if (!i) return {};
    while (taken.has('i' + next)) next++;
    taken.add('i' + next);
    return { id: 'i' + next++ };
  };
  // floors, cut round where a floor may not stand (no id: fresh gives one only to later pieces of an item run)
  const floors = arr(doc.floors).flatMap(f =>
    f && isInt(f.x) && isInt(f.y) && isInt(f.n)
      ? cut(
          f,
          x => !floorOk(x, f.y),
          () => ({}),
        )
      : [f],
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
    const pieces = cut(
      { x: 0, n: w.n },
      k => !on(k),
      () => ({}),
    );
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
      const e = edgeOf(it.at),
        n = it.d.startsWith('door.') ? 1 : Math.max(def.size[0], def.size[1]);
      if (!e) return true;
      for (let i = 0; i < n; i++) {
        if (!edges.has(e.n ? `${e.x + i},${e.y},n` : `${e.x},${e.y + i},w`)) return false;
        if (e.n ? lost(e.x + i, e.y) : lost(e.x, e.y + i)) return false;
      }
      return true;
    }
    if (!isInt(it.x) || !isInt(it.y)) return true;
    for (const [dx, dy] of Catalog.footprint(def, it.f).cells) {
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
  const out = { ...doc, floors, walls, items, paths };
  if (isInt(doc.nextId) || next !== 1) out.nextId = next;
  return out;
}

export const LayoutShrink = { fix, OLD };
