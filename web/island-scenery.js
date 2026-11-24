// The island's big scenery as lists (docs/plans/2026-11-24-island-builder-gd4b-plan.md, Q2): every reader of the lake,
// the mountain, the falls and the pavilion reads ISLAND.lakes, .mountains, .falls, .pavilions (and .occluded), which
// are NOT enumerable (like legacy.items: Object.keys(ISLAND) and the scene's fixture stay as they are). The island's
// old single fields (pond, waterfall, pavilion, lotus, duckweed, ducks, mountain) stay as the lists' merged view, read
// only by the legacy view (Object.keys(ISLAND), scene-default.json, a scene from elsewhere). Pure: no DOM, no canvas.
//   IslandScenery.listsOf(I, ids?)  { lakes, mountains, falls, pavilions, occluded } from the old fields of I, one of
//                                   each it has (the medium land's own, and an island made without lists: of()); ids
//                                   names them ({ lake, mountain, falls, pavilion }: the default document's item ids)
//   IslandScenery.attach(I, lists?)  defines the lists on I (not enumerable) and hands I back
//   IslandScenery.of(I)  I's lists (I itself when it has them; else listsOf(I), once per I): what every reader reads
//   IslandScenery.view(lists)  the merged view's fields { pond, waterfall, pavilion, lotus, duckweed, ducks,
//                              mountain }: with one of each, equal to the fields they were made from
//   IslandScenery.fallAt(falls, x, y, f)  whether a fall pours over cell (x, y)'s +y side (f 1: its +x side, a flipped
//                                    one's, GĐ5 Q16)
//   IslandScenery.KEYS  the lists' names
//   Lake      { id, d, x, y, cells: Set<'x,y'>, baths: [{ x, y }], o: { ducks, fish, weed, lotus }, pavilion, lotus,
//               duckweed, lanes, shift? }   (x, y: the corner of its cells' box, as the item's anchor)
//   Mountain  { id, d, x, y, cells: Set, peaks, gap | null, pool: { cells: Set, rim }, shadow: Set, shift? }
//   shift     [dx, dy] its shape tile less its anchor (web/scenery-stamp.js; none in lists made from old fields: 0, 0)
//   IslandScenery.shiftOf(L)  L.shift, else [0, 0]
//   falls     [{ id, x, y, s?, f? }] (s: a moved falls' shape tile; f: 1 flipped, pouring over its +x side)
//   pavilions [Lake.pavilion = { id, x, y, pillar: { x, y }, path: [{ x, y }] }]
//   occluded  Set<'x,y'>: the mountains' shadows (SceneryStamp: off people's lawn but for the stamp's walkable cells,
//             web/build-grid.js; off the dogs' too; nothing stands there); empty in lists made from old fields
// Since GĐ4b Task 3 a build's lists are made from its items (web/build-land.js), not from the land's fields.
// A list's entries share the land's Sets and arrays (cells, baths, lotus, ...): nothing is copied, nothing is written.
import { pos } from './island-grid.js';

const KEYS = Object.freeze(['lakes', 'mountains', 'falls', 'pavilions', 'occluded']);
const NO_SHIFT = Object.freeze([0, 0]);
const shiftOf = L => (L && L.shift) || NO_SHIFT;
const IDS = Object.freeze({ lake: 'lake', mountain: 'mountain', falls: 'falls', pavilion: 'pavilion' });
// a lake's options (spec §2 `o`): all on unless the item says otherwise (phase 4b's Task 6)
const ON = Object.freeze({ ducks: true, fish: true, weed: true, lotus: true });

// the corner of the box round the cells of the given sets
function corner(...sets) {
  let x0 = Infinity,
    y0 = Infinity;
  for (const s of sets)
    for (const k of s) {
      const [x, y] = pos(k);
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
    }
  return [x0, y0];
}

function listsOf(I, ids = IDS) {
  const lakes = [],
    mountains = [],
    falls = [],
    pavilions = [];
  if (I.pond && I.pond.cells.size) {
    const p = I.pavilion,
      pavilion = p ? { id: ids.pavilion, x: p.x, y: p.y, pillar: p.pillar, path: p.path } : null,
      [x, y] = corner(I.pond.cells);
    lakes.push({
      id: ids.lake,
      d: 'scenery.lake.l',
      x,
      y,
      cells: I.pond.cells,
      baths: I.pond.spots,
      o: ON,
      pavilion,
      lotus: I.lotus || [],
      duckweed: I.duckweed || [],
      lanes: I.ducks ? I.ducks.lanes : [],
    });
    if (pavilion) pavilions.push(pavilion);
  }
  if (I.waterfall) falls.push({ id: ids.falls, x: I.waterfall.x, y: I.waterfall.y });
  const m = I.mountain;
  if (m && m.cells.size) {
    const [x, y] = corner(m.cells, m.pool.cells);
    mountains.push({
      id: ids.mountain,
      d: 'scenery.mountain.l',
      x,
      y,
      cells: m.cells,
      peaks: m.peaks,
      gap: m.gap || null,
      pool: m.pool,
      shadow: new Set(),
    });
  }
  return { lakes, mountains, falls, pavilions, occluded: new Set() };
}

function attach(I, lists = listsOf(I)) {
  for (const k of KEYS)
    Object.defineProperty(I, k, { value: lists[k], enumerable: false, writable: true, configurable: true });
  return I;
}

// The merged view (Q2): the lakes' cells joined and their lists one after another, the first fall and pavilion, the
// mountains' cells and peaks joined with the first one's gap. With one lake (one mountain) the view holds that
// lake's (mountain's) own Sets and arrays, as the land's fields share them with its lists.
function view({ lakes, mountains, falls, pavilions }) {
  let pond, lotus, duckweed, lanes, mountain;
  if (lakes.length === 1) {
    const l = lakes[0];
    (pond = { cells: l.cells, spots: l.baths }), (lotus = l.lotus), (duckweed = l.duckweed), (lanes = l.lanes);
  } else {
    (pond = { cells: new Set(), spots: [] }), (lotus = []), (duckweed = []), (lanes = []);
    for (const l of lakes) {
      for (const k of l.cells) pond.cells.add(k);
      pond.spots.push(...l.baths);
      lotus.push(...l.lotus);
      duckweed.push(...l.duckweed);
      lanes.push(...l.lanes);
    }
  }
  if (mountains.length === 1) {
    const m = mountains[0];
    mountain = { cells: m.cells, peaks: m.peaks, gap: m.gap, pool: m.pool };
  } else {
    mountain = { cells: new Set(), peaks: [], gap: mountains.length ? mountains[0].gap : null };
    mountain.pool = { cells: new Set(), rim: [] };
    for (const m of mountains) {
      for (const k of m.cells) mountain.cells.add(k);
      mountain.peaks.push(...m.peaks);
      for (const k of m.pool.cells) mountain.pool.cells.add(k);
      mountain.pool.rim.push(...m.pool.rim);
    }
  }
  const f = falls[0],
    p = pavilions[0];
  return {
    waterfall: f ? { x: f.x, y: f.y } : null,
    pond,
    pavilion: p ? { x: p.x, y: p.y, pillar: p.pillar, path: p.path } : null,
    lotus,
    duckweed,
    ducks: { lanes },
    mountain,
  };
}

// An island's lists: its own (the land's, a build's ISLAND), or for an island made without them (a test's copy of
// one with a field changed, a scene from elsewhere) the lists of its old fields, worked out once.
const DERIVED = new WeakMap();
function of(I) {
  if (I.lakes) return I;
  let L = DERIVED.get(I);
  if (!L) DERIVED.set(I, (L = listsOf(I)));
  return L;
}

function fallAt(falls, x, y, f = 0) {
  for (let i = 0; i < falls.length; i++) if (falls[i].x === x && falls[i].y === y && !falls[i].f === !f) return true;
  return false;
}

export const IslandScenery = { shiftOf, KEYS, IDS, listsOf, attach, of, view, fallAt };
