// The layout document (docs/specs/2026-11-20-island-builder-design.md §2): what the user built, the one thing saved.
// Pure: no DOM, no canvas, so the page, the server and later the hub load the same check. The catalogue (pure data)
// only for one thing: how a definition turns (GĐ5 Task 12; the 4-direction rotation's write rule, Catalog.turnOf).
//   clean(doc, { maxErrors })  { ok: true, doc } (a copy) | { ok: false, errors: ['items[3].x: ...'] }: types,
//               ranges, unique ids, the size, and that openings and doors match (below); never geometry (overlaps,
//               ground, limits) and never whether a d is in the catalogue (web/layout-rules.js, later). Keys it does
//               not know are kept, at the top and in an entry, so an older page passes a newer document through
//               unharmed. An item's f on a definition that does not flip (flip 'none': a hand-edited document's) is
//               dropped from the copy, never refused (GĐ5 Task 12; an unknown d keeps it); an item with an r has its
//               turn written again by the one rule (turnIn: Rot.of, then Catalog.turnOf). maxErrors (default: all):
//               the check stops at that many errors (the hub's, hub/layouts.js: a refusal stays small and quick
//               however broken the document)
//   VERSION, MAX_BYTES, SIZES, LIMITS, PROJECT_MAX
//   clipProject(name)  name cut to PROJECT_MAX characters, never through a surrogate pair (clean still refuses a longer
//               one: the page cuts what it writes, web/layout-ops-shell.js, and what it loads, web/layout-migrate.js)
//
// v1's hard limits (LIMITS), so that a small file cannot ask for a huge build: every cell and edge coordinate within
// ±64 (the medium island's land spans x -5..43, y -17..30; the large island's, the largest, x -8..46, y -20..33),
// every run (a floor, a path of tiles, a wall) 1..128 cells long and ending within ±64, and the trails at most 64
// points all together (a trail's cost grows with its segments times the island's area), each within ±64. The default
// and the Christmas default sit well inside (10 trail points). A document at every limit builds in well
// under a second (tests/layout-limits.test.mjs).
//
// The document, every list optional but items:
//   v: 1, size: 's' | 'm' | 'l'
//   floors   [{ y, x, n, st, lv, c? }]  a run of n cells along x from (x, y); st a floor style; lv 0 flat, 1 raised
//            (8 px); c the style's colour (an index into its colour axis, a whole number >= 0; absent: the first)
//   paths    [{ id, k: 'tiles', y, x, n, st }]  a run of path cells drawn by the user
//            [{ id, k: 'trail', pts: [[x, y], ...] }]  today's garden path: a rounded line, removed whole, never edited
//            k is any name (a newer kind passes unchecked, as a wall's k does); tiles and trail are checked
//   cover    [{ x, y, k }]  the low cover (flowers): not blocking, not counted against the limits
//   walls    [{ e, n, k, st?, c?, open? }]  a straight run of n edges from edge e ('x,y,n' runs along +x, 'x,y,w'
//            along +y); k 'wall' | 'low' | 'planter' (any name passes); st its style (absent: the kind's own look);
//            c its colour, as a floor's;
//            open: 'door' a hole in the run, each of its edges filled by exactly one door item (d 'door.*') hanging on
//            it, and every door item hangs on such an edge: one door, one record (the item; the wall only has the
//            hole). People leave the island by the edge of the door.exit item.
//   items    [{ id, d, ... }]  id unique (also against paths), never reused; d a catalogue definition's id; where it
//            stands, one of:
//              x, y      the anchor cell (whole cells, may be negative)
//              at, u     a wall-mounted piece: the edge it hangs on ('x,y,n' | 'x,y,w') and its place along it (0..1;
//                        a door's from -0.5: the default's EXIT, its leaf on its opening's start corner, where people
//                        step out, GĐ5 R8); u only with at, and an item on an edge stands on nothing else (no x, y, no
//                        on)
//              on        the ids of the items it stands on (a counter-top piece). The default's keep x, y and
//                        nudge too, and LayoutBuild places them at x, y (+ nudge), today's exact places; the editor
//                        (web/layout-ops.js) moves them with their host, keeping their place on it. A piece the editor
//                        puts down or moves itself has on + slot alone (no x, y): LayoutBuild stands it in that slot
//                        of its first host (web/layout-slots.js), z the host's surface.z; one whose host or slot is
//                        not there is left out (issue 'top.place')
//            Counter-top precedence, enforced here: nudge only with x, y; slot only with on. An item with both
//            x, y (+ nudge) and on + slot stands at x, y (+ nudge).
//            and what it may say besides:
//              f 0|1 flipped; c [colour index per axis]; s [x, y] the shape tile (spec §3.3); o {} options (a
//              lake's { ducks, fish, weed, lotus }, each a boolean, false to switch it off, one left out on: GĐ4b
//              Q10, LayoutOps.setItem; the default writes none on its lake; a floor mark's (floor.aisle,
//              floor.word) own fields; no other item has o: the fix wave, M5);
//              slot which of its support's slots; nudge [fx, fy] today's offset off the anchor, each |f| < 1 (only
//              the default writes it; the editor drops it on the first move); hide true: placed but not drawn and
//              occupying nothing (no mask; its spots still offered: the default's fishing chair, whose spot is
//              today's). Only LayoutDefault writes it, for the fishing chair today's island does not draw
//              (LayoutDefault.HIDDEN); the editor shows it dashed and drops hide on the item's first edit (a move,
//              a restyle: GĐ4b Q8); saved documents are not migrated. A desk ('desk', 'desk.*') may not be hidden:
//              a desk is a seat, so hide is refused on it
//              rather than half-honoured; wn 1 (the 'igloo' only): drawn in winter alone, as today's default
//              draws it (LayoutDefault writes it; the editor drops it on the first edit; clean drops it from any
//              other piece, GĐ5 Task 13); holiday true (a 'tree' only): a tree that stands as the holiday's tree
//              on a holiday (SeasonIsland.holidayTrees; LayoutDefault writes it on today's three)
//   critters { dogs, bears, birds }   zones [{ cell: [x, y], project }]   nextId  the next 'i' + n id
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import './catalog-office.js';
import './catalog-pantry.js';
import './catalog-outdoor.js';
import './catalog-blocks.js';
import './catalog-scenery.js';
import './catalog-event.js';
import './catalog-build.js';
const VERSION = 1;
const MAX_BYTES = 262144;
const SIZES = Object.freeze(['xs', 's', 'm', 'l']);
const EDGE = /^-?\d+,-?\d+,[nw]$/;
// v1's hard limits (header): coordinates within ±CELL, runs 1..RUN long, all the trails at most TRAIL points.
const LIMITS = Object.freeze({ CELL: 64, RUN: 128, TRAIL: 64 });
// a zone's project name: at most this many characters (a hub-bound file takes no 100,000-character name)
const PROJECT_MAX = 64;
const clipProject = name => {
  if (name.length <= PROJECT_MAX) return name;
  const c = name.charCodeAt(PROJECT_MAX - 1);
  return name.slice(0, c >= 0xd800 && c <= 0xdbff ? PROJECT_MAX - 1 : PROJECT_MAX);
};
const { CELL, RUN, TRAIL } = LIMITS;
const DESK = /^desk(\.|$)/;

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
// a lake's options (web/layout-ops.js LAKE_O): only these keys, each a boolean
const LAKE = /^scenery\.lake\./;
const LAKE_O = Object.freeze(['ducks', 'fish', 'weed', 'lotus']);
const O_DEFS = new Set(['floor.aisle', 'floor.word']);
const lakeOptions = v => isObj(v) && Object.keys(v).every(k => LAKE_O.includes(k) && typeof v[k] === 'boolean');
const isInt = v => Number.isInteger(v);
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const isStr = v => typeof v === 'string' && v !== '';
const inRange = v => Math.abs(v) <= CELL;
const edgeXY = e => e.split(',').slice(0, 2).map(Number);

// One checker per document; err(path, why) collects, and throws FULL once maxErrors are in.
const FULL = Symbol('full');
function checker(maxErrors = Infinity) {
  const errors = [];
  const err = (path, why) => {
    errors.push(`${path}: ${why}`);
    if (errors.length >= maxErrors) throw FULL;
  };
  const want = (ok, path, why) => ok || err(path, why);
  const opt = (o, k, test, path, why) => k in o && want(test(o[k]), `${path}.${k}`, why);
  const list = (doc, key, each, required = false) => {
    if (!(key in doc)) return required && err(key, 'is required');
    if (!Array.isArray(doc[key])) return err(key, 'is not a list');
    doc[key].forEach((e, i) => (isObj(e) ? each(e, `${key}[${i}]`) : err(`${key}[${i}]`, 'is not an object')));
  };
  return { errors, err, want, opt, list, trail: 0 };
}

const pair = test => v => Array.isArray(v) && v.length === 2 && v.every(test);
const cellIn = v => isInt(v) && inRange(v);
// A whole cell within ±CELL, at path p.
const coord = (c, v, p) => (isInt(v) ? c.want(inRange(v), p, `is outside ±${CELL}`) : c.err(p, 'is not a whole cell'));
// A run's length, 1..RUN, its last cell (from `from`) within ±CELL.
const length = (c, n, from, p, what) => {
  if (!(isInt(n) && n >= 1 && n <= RUN)) return c.err(p, `is not a whole number of ${what}, 1 to ${RUN}`);
  if (isInt(from) && inRange(from)) c.want(inRange(from + n - 1), p, `runs past ±${CELL}`);
};
const run = (c, e, p) => {
  coord(c, e.x, p + '.x');
  coord(c, e.y, p + '.y');
  length(c, e.n, e.x, p + '.n', 'cells');
  c.want(isStr(e.st), p + '.st', 'is not a style name');
};
// An edge 'x,y,n' | 'x,y,w' with x, y within ±CELL.
const edge = (c, v, p) => {
  if (!(typeof v === 'string' && EDGE.test(v))) return c.err(p, "is not an edge 'x,y,n' or 'x,y,w'");
  c.want(edgeXY(v).every(inRange), p, `is outside ±${CELL}`);
};
const point = v => pair(isNum)(v) && v.every(inRange);

// A colour: an index into a style's colour axis (Catalog.FLOOR_COLORS, WALL_COLORS), a whole number >= 0.
const colourOf = v => isInt(v) && v >= 0;

function floor(c, e, p) {
  run(c, e, p);
  c.want(e.lv === 0 || e.lv === 1, p + '.lv', 'is not 0 or 1');
  c.opt(e, 'c', colourOf, p, 'is not a colour index (a whole number >= 0)');
}

function path(c, e, p) {
  c.want(isStr(e.id), p + '.id', 'is not an id');
  if (e.k === 'tiles') run(c, e, p);
  else if (e.k === 'trail') {
    if (!(Array.isArray(e.pts) && e.pts.length >= 2 && e.pts.every(pair(isNum)))) c.err(p + '.pts', 'is not a line');
    else if ((c.trail += e.pts.length) > TRAIL)
      c.err(p + '.pts', `brings the trails to ${c.trail} points, over ${TRAIL}`);
    else c.want(e.pts.every(point), p + '.pts', `has a point outside ±${CELL}`);
  } else c.want(isStr(e.k), p + '.k', 'is not a path kind');
}

function cover(c, e, p) {
  coord(c, e.x, p + '.x');
  coord(c, e.y, p + '.y');
  c.want(isStr(e.k), p + '.k', 'is not a cover name');
}

function wall(c, e, p) {
  edge(c, e.e, p + '.e');
  const ok = typeof e.e === 'string' && EDGE.test(e.e),
    [x, y] = ok ? edgeXY(e.e) : [];
  length(c, e.n, ok ? (e.e.endsWith(',n') ? x : y) : null, p + '.n', 'edges');
  c.want(isStr(e.k), p + '.k', 'is not a wall kind');
  c.opt(e, 'st', isStr, p, 'is not a style name');
  c.opt(e, 'c', colourOf, p, 'is not a colour index (a whole number >= 0)');
  c.opt(e, 'open', v => v === 'door', p, "is not 'door'");
}

function item(c, e, p) {
  c.want(isStr(e.id), p + '.id', 'is not an id');
  c.want(isStr(e.d), p + '.d', 'is not a definition id');
  const hasX = 'x' in e,
    hasY = 'y' in e;
  if (hasX || hasY) {
    hasX ? coord(c, e.x, p + '.x') : c.err(p + '.x', 'is not a whole cell');
    hasY ? coord(c, e.y, p + '.y') : c.err(p + '.y', 'is not a whole cell');
  }
  if ('at' in e) {
    edge(c, e.at, p + '.at');
    c.want(!hasX && !hasY, p + '.at', 'an item on an edge has no x, y');
    c.want(!('on' in e), p + '.on', 'an item on an edge stands on no other item');
  } else c.want(!('u' in e), p + '.u', 'is a place along an edge, but the item has no at');
  if (!hasX && !hasY && !('at' in e) && !('on' in e)) c.err(p, 'stands nowhere: no x, y, at or on');
  const u0 = isStr(e.d) && e.d.startsWith('door.') ? -0.5 : 0;
  c.opt(e, 'u', v => isNum(v) && v >= u0 && v < 1, p, `is not in ${u0}..1`);
  c.opt(e, 'f', v => v === 0 || v === 1, p, 'is not 0 or 1');
  c.opt(e, 'r', v => isInt(v) && v >= 0 && v <= 3, p, 'is not 0, 1, 2 or 3');
  c.opt(e, 'c', v => Array.isArray(v) && v.length <= 4 && v.every(n => isInt(n) && n >= 0), p, 'is not colour indices');
  c.opt(e, 's', pair(cellIn), p, `is not a cell [x, y] within ±${CELL}`);
  // a: a lake's art offset (GĐ4b Task 4: a GĐ4a small or large island's lake, LayoutShrink.seed)
  c.opt(e, 'a', pair(cellIn), p, `is not a cell offset [x, y] within ±${CELL}`);
  if ('a' in e) c.want(e.d === 'scenery.lake.l', p + '.a', 'only a lake has an art offset');
  // o: a lake's four switches (GĐ4b Q10), each true or false, as LayoutOps.setItem writes them; a floor mark's own
  // fields (an aisle's, a word's: their painters read them); no other item has any (the fix wave, M5)
  if (typeof e.d === 'string' && LAKE.test(e.d))
    c.opt(e, 'o', lakeOptions, p, `is not a lake's options: ${LAKE_O.join(', ')}, each true or false`);
  else {
    c.opt(e, 'o', isObj, p, 'is not an object');
    if ('o' in e) c.want(O_DEFS.has(e.d), p + '.o', 'only a lake or a floor mark has options');
  }
  c.opt(e, 'on', v => Array.isArray(v) && v.length >= 1 && v.every(isStr), p, 'is not a list of ids');
  c.opt(e, 'slot', v => isInt(v) && v >= 0, p, 'is not a slot number');
  c.opt(
    e,
    'nudge',
    pair(v => isNum(v) && Math.abs(v) < 1),
    p,
    'is not [fx, fy] with each |f| under 1',
  );
  c.opt(e, 'hide', v => typeof v === 'boolean', p, 'is not true or false');
  c.opt(e, 'holiday', v => typeof v === 'boolean', p, 'is not true or false');
  if ('holiday' in e) c.want(e.d === 'tree', p + '.holiday', "only a tree stands as the holiday's tree");
  // counter-top precedence (header): nudge only with x, y; slot only with on
  if ('nudge' in e) c.want(hasX && hasY, p + '.nudge', 'is an offset off x, y, but the item has no x, y');
  if ('slot' in e) c.want('on' in e, p + '.slot', 'is a slot of what the item stands on, but the item has no on');
  if (e.hide === true && typeof e.d === 'string')
    c.want(!DESK.test(e.d), p + '.hide', 'a desk is a seat: it may not be hidden');
}

function top(c, doc) {
  c.want(doc.v === VERSION, 'v', `is not ${VERSION}`);
  c.want(SIZES.includes(doc.size), 'size', "is not 'xs', 's', 'm' or 'l'");
  c.list(doc, 'floors', (e, p) => floor(c, e, p));
  c.list(doc, 'paths', (e, p) => path(c, e, p));
  c.list(doc, 'cover', (e, p) => cover(c, e, p));
  c.list(doc, 'walls', (e, p) => wall(c, e, p));
  c.list(doc, 'items', (e, p) => item(c, e, p), true);
  if ('critters' in doc) {
    const k = doc.critters;
    if (!isObj(k)) c.err('critters', 'is not an object');
    else {
      for (const n of ['dogs', 'bears']) c.opt(k, n, v => isInt(v) && v >= 0, 'critters', 'is not a count');
      c.opt(k, 'birds', v => typeof v === 'boolean', 'critters', 'is not true or false');
    }
  }
  c.list(doc, 'zones', (e, p) => {
    c.want(pair(cellIn)(e.cell), p + '.cell', `is not a cell [x, y] within ±${CELL}`);
    c.want(
      isStr(e.project) && e.project.length <= PROJECT_MAX,
      p + '.project',
      `is not a project name of at most ${PROJECT_MAX} characters`,
    );
  });
  c.opt(doc, 'nextId', v => isInt(v) && v >= 0, '', 'is not a whole number');
}

// The ids of items and paths, one namespace: a second use is an error at the later entry.
function unique(c, doc) {
  const seen = new Set();
  for (const key of ['items', 'paths'])
    if (Array.isArray(doc[key]))
      doc[key].forEach((e, i) => {
        if (!isObj(e) || !isStr(e.id)) return;
        if (seen.has(e.id)) c.err(`${key}[${i}].id`, `duplicate id ${e.id}`);
        seen.add(e.id);
      });
}

// The edges of a wall run, as edge keys.
function edgesOf(w) {
  const [x, y, side] = w.e.split(',');
  return Array.from({ length: w.n }, (_, i) => (side === 'n' ? `${+x + i},${y},n` : `${x},${+y + i},w`));
}

// A well-formed opening (a run's own errors are reported by wall(); a run longer than any island is not expanded).
const openRun = w =>
  isObj(w) && w.open === 'door' && typeof w.e === 'string' && EDGE.test(w.e) && isInt(w.n) && w.n >= 1 && w.n <= RUN;

// One door, one record: each edge of an open: 'door' run holds exactly one door item, each door item one such edge.
function doors(c, doc) {
  if (!Array.isArray(doc.items)) return;
  const walls = Array.isArray(doc.walls) ? doc.walls : [];
  const open = new Set();
  walls.forEach(w => openRun(w) && edgesOf(w).forEach(k => open.add(k)));
  const on = new Map();
  doc.items.forEach((it, i) => {
    if (!isObj(it) || typeof it.d !== 'string' || !it.d.startsWith('door.')) return;
    if (typeof it.at !== 'string' || !open.has(it.at)) c.err(`items[${i}].at`, "a door hangs on an open: 'door' edge");
    else on.set(it.at, (on.get(it.at) || 0) + 1);
  });
  walls.forEach((w, i) => {
    if (!openRun(w)) return;
    for (const k of edgesOf(w))
      if (on.get(k) !== 1) c.err(`walls[${i}].open`, `edge ${k} holds ${on.get(k) || 0} door items, not 1`);
  });
}

const bytes = s => new TextEncoder().encode(s).length;

// An item's turn as the one write rule has it (Catalog.turnOf, LayoutOps'), in place: f only where the definition
// flips; an item with an r reads its turn as Rot.of does and is written again by the rule (r 0 omitted, a stale f
// beside r dropped, a 2-way kit piece's r written f: 1). A lone legacy f: 1 is left as it is: it reads as its turn
// (Rot.of) here and as the old flip on an older page (spec §2, the hub's 6b sync). An unknown d keeps its f, and its r
// clamped to 0..3 (0 omitted).
function turnIn(it) {
  const def = Catalog.get(it.d);
  if (!def) {
    if ('r' in it) {
      const nr = Rot.clamp(it.r, def);
      if (nr === 0) delete it.r;
      else it.r = nr;
    }
    return it;
  }
  if ('f' in it && def.flip === 'none') delete it.f;
  if (!('r' in it)) return it;
  const r = Rot.of(it, def);
  delete it.r;
  delete it.f;
  return Object.assign(it, Catalog.turnOf(def, r));
}

function clean(doc, { maxErrors = Infinity } = {}) {
  if (!isObj(doc)) return { ok: false, errors: ['doc: is not an object'] };
  const text = JSON.stringify(doc);
  const n = bytes(text);
  if (n > MAX_BYTES) return { ok: false, errors: [`doc: ${n} bytes, over MAX_BYTES (${MAX_BYTES})`] };
  const c = checker(maxErrors);
  try {
    top(c, doc);
    unique(c, doc);
    doors(c, doc);
  } catch (e) {
    if (e !== FULL) throw e;
  }
  // a path written as '.nextId' at the top reads 'nextId'
  const errors = c.errors.map(e => e.replace(/^\./, ''));
  if (errors.length) return { ok: false, errors };
  const out = JSON.parse(text);
  // (f only where the definition flips: GĐ5 Task 12; a turn with r written by the one rule: turnIn)
  for (const it of out.items) turnIn(it);
  // (wn only as the igloo's, true to 1: GĐ5 Task 13; a hand-edited document's stray one is dropped, never refused)
  for (const it of out.items) if ('wn' in it && !(it.d === 'igloo' && it.wn === 1)) delete it.wn;
  return { ok: true, doc: out };
}

// What clean checks and LayoutBuild understands, key by key (strip builds from this table; texts reads its strings).
//   top        v, size, floors, paths, cover, walls, items, critters, zones, nextId
//   floors     y, x, n, st, lv, c
//   paths      id, k always; k 'tiles': y, x, n, st; k 'trail': pts; any other k: nothing more
//   cover      x, y, k
//   walls      e, n, k, st, c, open
//   items      id, d, x, y, at, u, f, c, s, a, on, slot, nudge, hide, wn, holiday, and o:
//                o of a lake (scenery.lake.*): ducks, fish, weed, lotus (booleans)
//                o of floor.aisle: n, mid (numbers); o of floor.word: text (string), dx, dy (numbers)
//                o of any other item: dropped (clean refuses it)
//   critters   dogs, bears, birds
//   zones      cell, project
// Free strings (what a person types; texts lists them): zones[].project and floor.word's o.text. st, k, d, ids, e, at
// are style, kind, definition or place names, however open clean leaves them: they are not text a person wrote.
const KEYS = Object.freeze({
  top: ['v', 'size', 'floors', 'paths', 'cover', 'walls', 'items', 'critters', 'zones', 'nextId'],
  floors: ['y', 'x', 'n', 'st', 'lv', 'c'],
  tiles: ['id', 'k', 'y', 'x', 'n', 'st'],
  trail: ['id', 'k', 'pts'],
  path: ['id', 'k'],
  cover: ['x', 'y', 'k'],
  walls: ['e', 'n', 'k', 'st', 'c', 'open'],
  items: ['id', 'd', 'x', 'y', 'at', 'u', 'f', 'r', 'c', 's', 'a', 'on', 'slot', 'nudge', 'hide', 'wn', 'holiday'],
  critters: ['dogs', 'bears', 'birds'],
});
const FLOOR_O = Object.freeze({
  'floor.aisle': { n: isNum, mid: isNum },
  'floor.word': { text: v => typeof v === 'string', dx: isNum, dy: isNum },
});
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const copy = v => JSON.parse(JSON.stringify(v));
// A new object of the keys of `from` that are in `keys` (in from's order), their values copied.
const pick = (from, keys) => {
  const out = {};
  for (const k of Object.keys(from)) if (keys.includes(k)) out[k] = copy(from[k]);
  return out;
};
function optionsOf(d, o) {
  if (!isObj(o)) return undefined;
  if (typeof d === 'string' && LAKE.test(d)) return pick(o, LAKE_O);
  const rule = FLOOR_O[d];
  if (!rule) return undefined;
  const out = {};
  for (const k of Object.keys(o)) if (own(rule, k) && rule[k](o[k])) out[k] = o[k];
  return out;
}
function pathOf(e) {
  return pick(e, KEYS[e.k === 'tiles' ? 'tiles' : e.k === 'trail' ? 'trail' : 'path']);
}
function itemOf(e) {
  const out = turnIn(pick(e, KEYS.items));
  const o = own(e, 'o') ? optionsOf(e.d, e.o) : undefined;
  if (o) out.o = o;
  return out;
}

// strip(doc, { zoneProjects = true })  a new document of the known keys only (the table above), at the top and in each
// entry of each list: what the hub stores, so no unknown key (a newer page's, a hand-made one's) is kept there.
// zoneProjects false leaves each zone its cell alone (a project name never goes to the hub). For a doc clean passed;
// the input is not changed.
function strip(doc, { zoneProjects = true } = {}) {
  const out = {};
  for (const k of Object.keys(doc)) {
    if (!KEYS.top.includes(k)) continue;
    const v = doc[k];
    const each = f => (Array.isArray(v) ? v.map(e => (isObj(e) ? f(e) : copy(e))) : copy(v));
    if (k === 'floors') out[k] = each(e => pick(e, KEYS.floors));
    else if (k === 'paths') out[k] = each(pathOf);
    else if (k === 'cover') out[k] = each(e => pick(e, KEYS.cover));
    else if (k === 'walls') out[k] = each(e => pick(e, KEYS.walls));
    else if (k === 'items') out[k] = each(itemOf);
    else if (k === 'zones') out[k] = each(e => pick(e, zoneProjects ? ['cell', 'project'] : ['cell']));
    else if (k === 'critters') out[k] = isObj(v) ? pick(v, KEYS.critters) : copy(v);
    else out[k] = copy(v);
  }
  return out;
}

// texts(doc)  every free string of the document (the Free strings line above): the zones' project names and the floor
// words' texts, in the document's order.
function texts(doc) {
  const out = [];
  for (const z of Array.isArray(doc.zones) ? doc.zones : [])
    if (isObj(z) && typeof z.project === 'string') out.push(z.project);
  for (const it of Array.isArray(doc.items) ? doc.items : [])
    if (isObj(it) && it.d === 'floor.word' && isObj(it.o) && typeof it.o.text === 'string') out.push(it.o.text);
  return out;
}

export const LayoutSchema = { clean, strip, texts, VERSION, MAX_BYTES, SIZES, LIMITS, PROJECT_MAX, clipProject };
