// The item catalogue (docs/specs/2026-11-20-island-builder-design.md §3): one pure-data definition per object on
// the island, its footprint, ground, layer, colours, limits and agent spots. Painters live apart (item-paint.js).
// Pure: no canvas, no React, no document, so the server can load it to check a layout.
//   register(defs)       add definitions (a duplicate id is reported by problems(), not thrown)
//   get(id) / all() / byGroup(group)
//   problems({ drawsText })  every way the registered definitions break the rules, as strings ([] when sound);
//                        drawsText(def), when given: a mirror-flipped definition whose painter draws letters is one
//   footprint(def, r)    { w, h, cells: [[dx, dy, '#' | 's']] }; turned r (0..3, Rot.cell; a legacy true flip:
//                        rotArg), '.' cells are omitted
//   parts(def, r)        null for a mask with no '.' cell, else its greedy cover as [x0, y0, x1, y1] rectangles
//                        (relative, r applied): each row's runs of cells, merged down while [x0, x1) stays the
//                        same, in order of their first row, then x. The draw order makes a node of each (a part).
//                        A '.' cell inside the box is walkable only when the definition says holes: 'front': each such
//                        cell in front of (behind(part, cell)) every part whose screen columns (x - y) hold the
//                        cell's middle, at every r it turns to (problems() checks it; not the partition, whose
//                        two wings BuildOrder draws apart); else the build blocks it. A mask
//                        with holes behind a part that still says 'front' is caught by problems() alone (the
//                        catalog-coverage test runs it on every definition): nothing at build time checks it again
//   turnOf(def, r)       how a turn r (0..3, clamped) of def is written on an item: {} at 0, { f: 1 } for a 2-way kit
//                        piece (the stairs, the aisle, the floor's word: their painters read f), else { r }. The one
//                        write rule (LayoutOps.turnOf; LayoutSchema.clean and strip normalize a document by it)
//   placeable(def)       has an /assets entry and a painter (everything but the internal group)
//   limitsOf(size)       the limits of an island size (SIZE_LIMITS xs, s, m = LIMITS, l); maxOf(def | id, size) takes
//                        def.maxBy[size] when it has one
//   maxOf(def | id)      how many of it an island may hold: its own max (every placeable definition has one), Infinity
//                        for the internal group or an unknown id
//   registerCover(kinds) names of painted cover (flowers...) that the limits do not count; Catalog.COVER is the Set
//   LIMITS, ANIMALS, GROUNDS, LAYERS, GROUPS, FLIPS   the frozen tables
//   FLOOR_STYLES, WALL_STYLES, WALL_KINDS   what a floor region and a wall run of the layout may be (spec §2: st, k)
//   hangsOn(def, k)      whether hung piece def (layer mount) may hang on a wall edge of kind k: every one on 'wall',
//                        on 'low' only one hung no higher than LOW_TOP px (mount[1]: the glass ledges), never on a
//                        planter. The one test of it: the op (LayoutOps.addMount, moveMount) and the rule (fit.mount)
//   PATH_STYLES   what a user's path of tiles (layout paths, k 'tiles') may be (BuildArt.pathTile draws them)
//   FLOOR_COLORS, WALL_COLORS   each style's colour axis (spec 12.8), day colours; the first is the style's own, for
//                               wood-light and white today's office (THEMES.day fa and wr)
import { Rot } from './rot.js';
const LIMITS = Object.freeze({
  total: 400,
  desk: 32,
  plant: 120,
  lamp: 20,
  lake: 3,
  mountain: 2,
  falls: 2,
  restroom: 1,
  smoking: 1,
  church: 1,
  kennel: 3,
});
// The limits by island size (GĐ4a, Q3): the medium island's are LIMITS itself; the unchanged groups carry over. GĐ4a
// Task 12 (PO, 23/11): the small and large islands a fifth smaller, their limits a fifth lower with them (they were s
// 250 / 20 / 80 / 12, l 600 / 48 / 180 / 30; benches s 8, l 18; rocks s 38, l 90; stairs s 4, l 8).
// GĐ4b Task 8 (plan Q3): the scenery by size too, the lakes s 2 / m 3 / l 4, the mountains and the falls 1 / 2 / 2
// (the medium island's R§4 numbers, the others by Task 12's factors x 0.5 and x 1.2, rounded, at least 1).
// R5 (PO 2026-11-25): the extra-small island, about half the small one's land, its limits the small one's halved,
// rounded, at least 1.
const SIZE_LIMITS = Object.freeze({
  xs: Object.freeze({ ...LIMITS, total: 100, desk: 8, plant: 32, lamp: 5, lake: 1, mountain: 1, falls: 1 }),
  s: Object.freeze({ ...LIMITS, total: 200, desk: 16, plant: 64, lamp: 10, lake: 2, mountain: 1, falls: 1 }),
  m: LIMITS,
  l: Object.freeze({ ...LIMITS, total: 480, desk: 38, plant: 144, lamp: 24, lake: 4, mountain: 2, falls: 2 }),
});
const limitsOf = (size = 'm') => SIZE_LIMITS[size] || LIMITS;
const ANIMALS = Object.freeze({ dog: 3, bear: 2, bird: 1 });
const GROUNDS = Object.freeze(['floor', 'grass', 'both', 'water', 'shore']);
const LAYERS = Object.freeze(['stand', 'low', 'flat', 'top', 'mount', 'ceiling', 'block', 'scenery']);
const GROUPS = Object.freeze(['office', 'pantry', 'outdoor', 'block', 'scenery', 'event', 'build', 'internal']);
const FLIPS = Object.freeze(['kit', 'mirror', 'none']);
const ROTS = Object.freeze([1, 2, 4]);
const FACES = Object.freeze(['sw', 'nw', 'ne', 'se']);
const FLOOR_STYLES = Object.freeze(['wood-light', 'wood-dark', 'tile', 'carpet-grey', 'carpet-blue', 'concrete']);
const WALL_STYLES = Object.freeze(['white', 'brick', 'wood', 'glass']);
const WALL_KINDS = Object.freeze(['wall', 'low', 'planter']);
const PATH_STYLES = Object.freeze(['stone', 'gravel', 'wood']);
const LOW_TOP = 22;
const hangsOn = (def, k) => k === 'wall' || (k === 'low' && !!def.mount && def.mount[1] <= LOW_TOP);
const colorTable = o => Object.freeze(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Object.freeze(v)])));
const FLOOR_COLORS = colorTable({
  'wood-light': ['#d8b689', '#e6cfa6', '#c9a27a'],
  'wood-dark': ['#8a5a3a', '#6b4428', '#a8734a'],
  tile: ['#e8e2d6', '#d6dde8', '#ead2c4'],
  'carpet-grey': ['#8b93a7', '#6f7686', '#a7a39a'],
  'carpet-blue': ['#3e5f9a', '#2f7a8a', '#5b5bd6'],
  concrete: ['#b9b2a3', '#a4a7ab', '#c9c2b2'],
});
const WALL_COLORS = colorTable({
  white: ['#eadbc2', '#dfe4ea', '#ecd6d0'],
  brick: ['#b5523b', '#8f3f2e', '#c4855a'],
  wood: ['#9a6b45', '#c99862', '#5c4330'],
  glass: ['#a9dbff', '#bfe8d6', '#d8d0f0'],
});

let defs = []; // in registration order
let byId = new Map();
const COVER = new Set();

const register = list => {
  for (const d of list) {
    defs.push(d);
    if (d?.id && !byId.has(d.id)) byId.set(d.id, d);
  }
};
const get = id => byId.get(id);
const all = () => defs.slice();
const byGroup = group => defs.filter(d => d.group === group);
const placeable = d => d.group !== 'internal';
// The seasons a definition's `when` may name besides the events (the shown season: web/season-logic.js KEYS).
const SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);
// When a definition stands (R6): its `when`, the events and seasons it shows in (the snowman: ['christmas',
// 'winter']); else its event's alone (the big tree); else null, all year.
const whenOf = d => (d.when && d.when.length ? d.when : d.event ? [d.event] : null);
// Whether a definition stands with `on` (the build's events, which carry the shown season a `when` asks for:
// SceneLayout.occasions), an array or a Set: always with no `when`, else while one of them is on.
function shownIn(d, on) {
  const w = whenOf(d);
  return !w || w.some(k => (on instanceof Set ? on.has(k) : on.includes(k)));
}
// The seasons some definition's `when` names: those the shown season is carried into a build for.
const seasonsAsked = () => new Set(defs.flatMap(d => (d.when || []).filter(k => SEASONS.includes(k))));
function rotOf(d) {
  const def = typeof d === 'string' ? byId.get(d) : d;
  if (!def) return 1;
  if (def.layer === 'mount' && !def.onCells) return 1;
  if (def.rot === 1 || def.rot === 2 || def.rot === 4) return def.rot;
  return def.flip === 'none' ? 1 : 2;
}
const canRotate = d => rotOf(d) > 1;
const isKit2 = def => def.flip === 'kit' && rotOf(def) === 2;
const turnOf = (def, r) => (!r ? {} : isKit2(def) ? { f: 1 } : { r });
function maxOf(d, size = 'm') {
  const def = typeof d === 'string' ? byId.get(d) : d;
  if (!def || !Number.isInteger(def.max)) return Infinity;
  return (def.maxBy && def.maxBy[size]) || def.max;
}
const registerCover = kinds => kinds.forEach(k => COVER.add(k));
// Test support only: empties the catalogue (definitions and cover). Not on Catalog, which the page and the server's
// checker (lib/layout-check-worker.mjs) use: no game or server code may call it (tests/catalog.test.mjs pins that).
export function resetCatalogForTest() {
  defs = [];
  byId = new Map();
  COVER.clear();
}

// The cells of the mask as [dx, dy, ch]; row = y, column = x.
const cellsOf = d => {
  const out = [];
  d.mask.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && out.push([x, y, ch])));
  return out;
};

const LEGACY_F = Object.freeze({ f: 1 });
// Normalize a rotation argument: integer 0..3, or legacy boolean flip (true -> for rot=4 the turn a legacy f: 1
// reads as, Rot.of: 3, or 1 for a face0 'nw' or 'se'; else r=1).
const rotArg = (d, rotOrFlip) => {
  if (rotOrFlip === true)
    return d?.rot === 4 || (d?.rot === undefined && d?.flip === 'mirror')
      ? Rot.of(LEGACY_F, { rot: 4, face0: d?.face0 })
      : 1;
  return Number.isInteger(rotOrFlip) ? ((rotOrFlip % 4) + 4) % 4 : 0;
};

function footprint(d, rotOrFlip = 0) {
  const [w, h] = d.size;
  const r = rotArg(d, rotOrFlip);
  if (r === 0) return { w, h, cells: cellsOf(d) };
  const [W, H] = Rot.size(w, h, r);
  const cells = cellsOf(d)
    .map(([x, y, ch]) => [...Rot.cell(w, h, r, x, y), ch])
    .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  return { w: W, h: H, cells };
}

// The greedy cover of a footprint's cells (above), or null when they fill its box.
function parts(d, rotOrFlip = 0) {
  const { w, h, cells } = footprint(d, rotOrFlip);
  if (cells.length === w * h) return null;
  const on = new Uint8Array(w * h),
    out = [];
  for (const [x, y] of cells) on[y * w + x] = 1;
  // the runs of the row above, by x0 and x1
  let open = new Map();
  for (let y = 0; y < h; y++) {
    const next = new Map();
    for (let x = 0; x < w; x++) {
      if (!on[y * w + x]) continue;
      let x1 = x + 1;
      while (x1 < w && on[y * w + x1]) x1++;
      const key = x * (w + 1) + x1;
      let r = open.get(key);
      if (r) r[3] = y + 1;
      else out.push((r = [x, y, x1, y + 1]));
      next.set(key, r);
      x = x1 - 1;
    }
    open = next;
  }
  return out;
}
// The '.' cells of a footprint that are not in front of every part whose columns hold their middle, as 'x,y'.
function holesBehind(d, rotOrFlip) {
  const { w, h } = footprint(d, rotOrFlip),
    rects = parts(d, rotOrFlip) || [],
    out = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (rects.some(r => x >= r[0] && x < r[2] && y >= r[1] && y < r[3])) continue;
      const c = x - y;
      for (const [x0, y0, x1, y1] of rects)
        if (x0 - y1 < c && c < x1 - y0 && !((x1 <= x || y1 <= y) && x + 1 > x0 && y + 1 > y0)) {
          out.push(x + ',' + y);
          break;
        }
    }
  return out;
}
function holeProblems(d, at) {
  if (d.holes == null) return [];
  if (d.holes !== 'front') return [`${at}: holes may only be 'front'`];
  // partition splits its two L-wings into independent draw nodes in BuildOrder so actors sort cleanly at all 4 angles
  if (d.id === 'partition') return [];
  const out = [];
  // at every angle it turns to (rotOf: r 0 alone for a piece that does not turn, 0 and 1 for rot 2, 0..3 for rot 4)
  for (let r = 0; r < rotOf(d); r++) {
    const bad = holesBehind(d, r);
    if (bad.length) out.push(`${at}: holes ${bad.join(' ')} ${r ? `r=${r} ` : ''}are behind a part`);
  }
  return out;
}

function maskProblems(d, at) {
  const [w, h] = d.size || [];
  const rows = Array.isArray(d.mask) ? d.mask : [];
  const ok = rows.length === h && rows.every(r => typeof r === 'string' && r.length === w);
  const out = ok ? [] : [`${at}: size ${JSON.stringify(d.size)} does not match mask`];
  if (rows.some(r => /[^#s.]/.test(r))) out.push(`${at}: mask may hold only #, s and .`);
  return out;
}

function spotProblems(d, at) {
  const out = [];
  const [w, h] = d.size || [];
  for (const s of d.spots || []) {
    const [x, y] = s.tile || [];
    // in the footprint or the one-cell ring round it (a counter's user stands in front of it)
    if (!s.late && !(x >= -1 && x <= w && y >= -1 && y <= h))
      out.push(`${at}: spot ${s.act} tile is beyond the size's ring`);
    // (a piece that blocks nobody, block 'none', is walked over: a spot may lie on its cells, the big tree's gift)
    else if (d.mask?.[y]?.[x] === '#' && d.block !== 'none' && !s.host)
      out.push(`${at}: spot ${s.act} is on a solid cell without host: true`);
  }
  return out;
}

function colorProblems(d, at) {
  const axes = d.colors || [];
  const bad = axes.length > 4 || axes.some(a => !Array.isArray(a) || a.length < 2 || a.length > 4);
  return bad ? [`${at}: colors take at most 4 axes of 2-4 colors`] : [];
}

// maxBy { xs, s, l } follows the island size; a definition as big as its group's cap must have one (Q3).
function maxByProblems(d, at) {
  const out = [],
    by = d.maxBy;
  if (by != null) {
    if (typeof by !== 'object' || Array.isArray(by)) return [`${at}: maxBy is an object { xs, s, l }`];
    for (const [k, v] of Object.entries(by)) {
      if (k !== 'xs' && k !== 's' && k !== 'l') out.push(`${at}: maxBy has the keys xs, s and l only, not ${k}`);
      else if (!(Number.isInteger(v) && v >= 1)) out.push(`${at}: maxBy.${k} needs an integer >= 1`);
      else if (d.limit !== 'total' && d.limit in LIMITS && v > SIZE_LIMITS[k][d.limit])
        out.push(`${at}: maxBy.${k} ${v} is over the ${k} island's ${d.limit} limit ${SIZE_LIMITS[k][d.limit]}`);
    }
    // the small island holds no more of it than the medium one, the large one no fewer (GĐ4a Task 4 carry); the
    // extra-small one no more than the small one (R5)
    if (Number.isInteger(by.xs) && Number.isInteger(by.s) && by.xs > by.s)
      out.push(`${at}: maxBy.xs ${by.xs} is over its maxBy.s ${by.s}`);
    if (Number.isInteger(by.s) && Number.isInteger(d.max) && by.s > d.max)
      out.push(`${at}: maxBy.s ${by.s} is over its max ${d.max}`);
    if (Number.isInteger(by.l) && Number.isInteger(d.max) && d.max > by.l)
      out.push(`${at}: max ${d.max} is over its maxBy.l ${by.l}`);
  }
  const sized =
    d.limit in LIMITS &&
    (SIZE_LIMITS.xs[d.limit] !== LIMITS[d.limit] ||
      SIZE_LIMITS.s[d.limit] !== LIMITS[d.limit] ||
      SIZE_LIMITS.l[d.limit] !== LIMITS[d.limit]);
  if (Number.isInteger(d.max) && sized && d.max === LIMITS[d.limit] && !(by && by.xs && by.s && by.l))
    out.push(`${at}: max equals the ${d.limit} cap, so it needs maxBy { xs, s, l }`);
  return out;
}

function defProblems(d) {
  const at = d.id;
  const out = maskProblems(d, at),
    maskOk = !out.length;
  if (!GROUPS.includes(d.group)) out.push(`${at}: group ${d.group} is not in GROUPS`);
  if (!GROUNDS.includes(d.ground)) out.push(`${at}: ground ${d.ground} is not in GROUNDS`);
  if (!LAYERS.includes(d.layer)) out.push(`${at}: layer ${d.layer} is not in LAYERS`);
  if (d.layer === 'top' && d.surface) out.push(`${at}: a top layer cannot have a surface`);
  if (!Object.hasOwn(LIMITS, d.limit)) out.push(`${at}: limit ${d.limit} is not in LIMITS`);
  if (d.seats?.length && d.limit !== 'desk') out.push(`${at}: seats belong to limit desk only`);
  if (!FLIPS.includes(d.flip)) out.push(`${at}: flip ${d.flip} is not kit, mirror or none`);
  if (d.rot !== undefined && !ROTS.includes(d.rot)) out.push(`${at}: rot ${d.rot} is not 1, 2 or 4`);
  if (d.face0 !== undefined && d.face0 !== null && !FACES.includes(d.face0))
    out.push(`${at}: face0 ${d.face0} is not sw, nw, ne, se or null`);
  if (placeable(d) && !(Number.isInteger(d.max) && d.max >= 1))
    out.push(`${at}: a placeable definition needs max >= 1`);
  if (!placeable(d) && d.max != null) out.push(`${at}: an internal definition has no max`);
  // an event's piece moves as any other (GĐ4b D15: the rules hold no fixed cell for one)
  if (d.event && !d.movable) out.push(`${at}: an event's piece must be movable`);
  // (`when`: the events and seasons it shows in, R6; a piece shown only then is movable as an event's is)
  if (d.when != null) {
    if (!Array.isArray(d.when) || !d.when.length || d.when.some(k => typeof k !== 'string' || !k))
      out.push(`${at}: when is a list of events and seasons`);
    else if (!d.movable) out.push(`${at}: a piece shown only at times must be movable`);
  }
  out.push(...maxByProblems(d, at));
  // a hung piece says how high it hangs on its wall: [z0, z1] px up from the floor
  const m = d.mount;
  if (d.layer === 'mount' && !(Array.isArray(m) && m.length === 2 && m[0] >= 0 && m[1] >= m[0]))
    out.push(`${at}: a hung piece needs mount [z0, z1]`);
  if (d.layer !== 'mount' && m != null) out.push(`${at}: mount is for hung pieces only`);
  return [...out, ...spotProblems(d, at), ...colorProblems(d, at), ...(maskOk ? holeProblems(d, at) : [])];
}

// drawsText(def): whether def's painter draws letters or digits (the catalogue holds no painters: a caller that has
// them, tests/mirror-flip.test.mjs, passes it); a definition that flips as a mirror image may not (GĐ5 Q15)
function problems({ drawsText = null } = {}) {
  const seen = new Set();
  const out = [];
  for (const d of defs) {
    if (!d || typeof d !== 'object' || d.id == null || d.id === '') {
      out.push(`a definition without an id (${d === null ? 'null' : typeof d})`);
      continue;
    }
    if (seen.has(d.id)) out.push(`duplicate id ${d.id}`);
    seen.add(d.id);
    out.push(...defProblems(d));
    if (d.flip === 'mirror' && drawsText && drawsText(d))
      out.push(`${d.id}: flips as a mirror image but draws letters`);
  }
  return out;
}

export const Catalog = {
  register,
  get,
  all,
  byGroup,
  problems,
  footprint,
  parts,
  placeable,
  whenOf,
  shownIn,
  seasonsAsked,
  SEASONS,
  maxOf,
  rotOf,
  canRotate,
  turnOf,
  ROTS,
  FACES,
  registerCover,
  COVER,
  LIMITS,
  SIZE_LIMITS,
  limitsOf,
  ANIMALS,
  GROUNDS,
  LAYERS,
  GROUPS,
  FLIPS,
  FLOOR_STYLES,
  WALL_STYLES,
  WALL_KINDS,
  PATH_STYLES,
  LOW_TOP,
  hangsOn,
  FLOOR_COLORS,
  WALL_COLORS,
};
