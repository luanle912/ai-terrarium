// The item catalogue (docs/specs/2026-11-20-island-builder-design.md §3): one pure-data definition per object on
// the island, its footprint, ground, layer, colours, limits and agent spots. Painters live apart (item-paint.js).
// Pure: no canvas, no React, no document, so the server can load it to check a layout.
//   register(defs)       add definitions (a duplicate id is reported by problems(), not thrown)
//   get(id) / all() / byGroup(group)
//   problems()           every way the registered definitions break the rules, as strings ([] when sound)
//   footprint(def, flip) { w, h, cells: [[dx, dy, '#' | 's']] }; flip swaps x and y, '.' cells are omitted
//   placeable(def)       has an /assets entry and a painter (everything but the internal group)
//   maxOf(def | id)      how many of it an island may hold: its own max (every placeable definition has one), Infinity
//                        for the internal group or an unknown id
//   registerCover(kinds) names of painted cover (flowers...) that the limits do not count; Catalog.COVER is the Set
//   LIMITS, ANIMALS, GROUNDS, LAYERS, GROUPS, FLIPS   the frozen tables
//   FLOOR_STYLES, WALL_STYLES, WALL_KINDS   what a floor region and a wall run of the layout may be (spec §2: st, k)
//   FLOOR_COLORS, WALL_COLORS   each style's colour axis (spec 12.8), day colours; the first is the style's own, for
//                               wood-light and white today's office (THEMES.day fa and wr)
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
const ANIMALS = Object.freeze({ dog: 3, bear: 2, bird: 1 });
const GROUNDS = Object.freeze(['floor', 'grass', 'both', 'water', 'shore']);
const LAYERS = Object.freeze(['stand', 'low', 'flat', 'top', 'mount', 'ceiling', 'block', 'scenery']);
const GROUPS = Object.freeze(['office', 'pantry', 'outdoor', 'block', 'scenery', 'event', 'build', 'internal']);
const FLIPS = Object.freeze(['kit', 'mirror', 'none']);
const FLOOR_STYLES = Object.freeze(['wood-light', 'wood-dark', 'tile', 'carpet-grey', 'carpet-blue', 'concrete']);
const WALL_STYLES = Object.freeze(['white', 'brick', 'wood', 'glass']);
const WALL_KINDS = Object.freeze(['wall', 'low', 'planter']);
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
function maxOf(d) {
  const def = typeof d === 'string' ? byId.get(d) : d;
  return def && Number.isInteger(def.max) ? def.max : Infinity;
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

function footprint(d, flip) {
  const [w, h] = d.size;
  const cells = cellsOf(d);
  if (!flip) return { w, h, cells };
  return { w: h, h: w, cells: cells.map(([x, y, ch]) => [y, x, ch]).sort((a, b) => a[1] - b[1] || a[0] - b[0]) };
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
    if (!(x >= -1 && x <= w && y >= -1 && y <= h)) out.push(`${at}: spot ${s.act} tile is beyond the size's ring`);
    else if (d.mask?.[y]?.[x] === '#' && !s.host)
      out.push(`${at}: spot ${s.act} is on a solid cell without host: true`);
  }
  return out;
}

function colorProblems(d, at) {
  const axes = d.colors || [];
  const bad = axes.length > 4 || axes.some(a => !Array.isArray(a) || a.length < 2 || a.length > 4);
  return bad ? [`${at}: colors take at most 4 axes of 2-4 colors`] : [];
}

function defProblems(d) {
  const at = d.id;
  const out = maskProblems(d, at);
  if (!GROUPS.includes(d.group)) out.push(`${at}: group ${d.group} is not in GROUPS`);
  if (!GROUNDS.includes(d.ground)) out.push(`${at}: ground ${d.ground} is not in GROUNDS`);
  if (!LAYERS.includes(d.layer)) out.push(`${at}: layer ${d.layer} is not in LAYERS`);
  if (d.layer === 'top' && d.surface) out.push(`${at}: a top layer cannot have a surface`);
  if (!Object.hasOwn(LIMITS, d.limit)) out.push(`${at}: limit ${d.limit} is not in LIMITS`);
  if (d.seats?.length && d.limit !== 'desk') out.push(`${at}: seats belong to limit desk only`);
  if (!FLIPS.includes(d.flip)) out.push(`${at}: flip ${d.flip} is not kit, mirror or none`);
  if (placeable(d) && !(Number.isInteger(d.max) && d.max >= 1))
    out.push(`${at}: a placeable definition needs max >= 1`);
  if (!placeable(d) && d.max != null) out.push(`${at}: an internal definition has no max`);
  return [...out, ...spotProblems(d, at), ...colorProblems(d, at)];
}

function problems() {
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
  placeable,
  maxOf,
  registerCover,
  COVER,
  LIMITS,
  ANIMALS,
  GROUNDS,
  LAYERS,
  GROUPS,
  FLIPS,
  FLOOR_STYLES,
  WALL_STYLES,
  WALL_KINDS,
  FLOOR_COLORS,
  WALL_COLORS,
};
