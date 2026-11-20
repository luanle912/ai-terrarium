// The layout document (docs/specs/2026-11-20-island-builder-design.md §2): what the user built, the one thing saved.
// Pure: no DOM, no canvas, no catalogue, so the page, the server and later the hub load the same check.
//   clean(doc)  { ok: true, doc } (a copy) | { ok: false, errors: ['items[3].x: ...'] }: types, ranges, unique ids,
//               the size, and that openings and doors match (below); never geometry (overlaps, ground, limits) and
//               never whether a d is in the catalogue (web/layout-rules.js, later). Keys it does not know are kept,
//               at the top and in an entry, so an older page passes a newer document through unharmed.
//   VERSION, MAX_BYTES, SIZES
//
// The document, every list optional but items:
//   v: 1, size: 's' | 'm' | 'l'
//   floors   [{ y, x, n, st, lv }]  a run of n cells along x from (x, y); st a floor style; lv 0 flat, 1 raised (8 px)
//   paths    [{ id, k: 'tiles', y, x, n, st }]  a run of path cells drawn by the user
//            [{ id, k: 'trail', pts: [[x, y], ...] }]  today's garden path: a rounded line, removed whole, never edited
//            k is any name (a newer kind passes unchecked, as a wall's k does); tiles and trail are checked
//   cover    [{ x, y, k }]  the low cover (flowers): not blocking, not counted against the limits
//   walls    [{ e, n, k, st?, open? }]  a straight run of n edges from edge e ('x,y,n' runs along +x, 'x,y,w'
//            along +y); k 'wall' | 'low' | 'planter' (any name passes); st its style (absent: the kind's own look);
//            open: 'door' a hole in the run, each of its edges filled by exactly one door item (d 'door.*') hanging on
//            it, and every door item hangs on such an edge: one door, one record (the item; the wall only has the
//            hole). People leave the island by the edge of the door.exit item.
//   items    [{ id, d, ... }]  id unique (also against paths), never reused; d a catalogue definition's id; where it
//            stands, one of:
//              x, y      the anchor cell (whole cells, may be negative)
//              at, u     a wall-mounted piece: the edge it hangs on ('x,y,n' | 'x,y,w') and its place along it (0..1);
//                        u only with at, and an item on an edge stands on nothing else (no x, y, no on)
//              on        the ids of the items it stands on (a counter-top piece); the default's keep x, y and nudge
//                        too: while nudge is there LayoutBuild trusts x, y (+ nudge), today's exact place; from the
//                        editor's first move (which drops nudge) it trusts on + slot
//            and what it may say besides:
//              f 0|1 flipped; c [colour index per axis]; s [x, y] the shape tile (spec §3.3); o {} options (the lake);
//              slot which of its support's slots; nudge [fx, fy] today's offset off the anchor, each |f| < 1 (only
//              the default writes it; the editor drops it on the first move); hide true: placed but neither drawn
//              nor occupying anything (no mask, no spots). Only LayoutDefault writes it, for the fishing chair today's
//              island does not draw (LayoutDefault.HIDDEN); a later LayoutMigrate step drops it once the game draws
//              the chair
//   critters { dogs, bears, birds }   zones [{ cell: [x, y], project }]   nextId  the next 'i' + n id
const VERSION = 1;
const MAX_BYTES = 262144;
const SIZES = Object.freeze(['s', 'm', 'l']);
const EDGE = /^-?\d+,-?\d+,[nw]$/;

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = v => Number.isInteger(v);
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const isStr = v => typeof v === 'string' && v !== '';

// One checker per document; err(path, why) collects.
function checker() {
  const errors = [];
  const err = (path, why) => errors.push(`${path}: ${why}`);
  const want = (ok, path, why) => ok || err(path, why);
  const opt = (o, k, test, path, why) => k in o && want(test(o[k]), `${path}.${k}`, why);
  const list = (doc, key, each, required = false) => {
    if (!(key in doc)) return required && err(key, 'is required');
    if (!Array.isArray(doc[key])) return err(key, 'is not a list');
    doc[key].forEach((e, i) => (isObj(e) ? each(e, `${key}[${i}]`) : err(`${key}[${i}]`, 'is not an object')));
  };
  return { errors, err, want, opt, list };
}

const pair = test => v => Array.isArray(v) && v.length === 2 && v.every(test);
const run = (c, e, p) => {
  c.want(isInt(e.x), p + '.x', 'is not a whole cell');
  c.want(isInt(e.y), p + '.y', 'is not a whole cell');
  c.want(isInt(e.n) && e.n >= 1, p + '.n', 'is not a whole number of cells, 1 or more');
  c.want(isStr(e.st), p + '.st', 'is not a style name');
};

function floor(c, e, p) {
  run(c, e, p);
  c.want(e.lv === 0 || e.lv === 1, p + '.lv', 'is not 0 or 1');
}

function path(c, e, p) {
  c.want(isStr(e.id), p + '.id', 'is not an id');
  if (e.k === 'tiles') run(c, e, p);
  else if (e.k === 'trail')
    c.want(Array.isArray(e.pts) && e.pts.length >= 2 && e.pts.every(pair(isNum)), p + '.pts', 'is not a line');
  else c.want(isStr(e.k), p + '.k', 'is not a path kind');
}

function cover(c, e, p) {
  c.want(isInt(e.x), p + '.x', 'is not a whole cell');
  c.want(isInt(e.y), p + '.y', 'is not a whole cell');
  c.want(isStr(e.k), p + '.k', 'is not a cover name');
}

function wall(c, e, p) {
  c.want(typeof e.e === 'string' && EDGE.test(e.e), p + '.e', "is not an edge 'x,y,n' or 'x,y,w'");
  c.want(isInt(e.n) && e.n >= 1, p + '.n', 'is not a whole number of edges, 1 or more');
  c.want(isStr(e.k), p + '.k', 'is not a wall kind');
  c.opt(e, 'st', isStr, p, 'is not a style name');
  c.opt(e, 'open', v => v === 'door', p, "is not 'door'");
}

function item(c, e, p) {
  c.want(isStr(e.id), p + '.id', 'is not an id');
  c.want(isStr(e.d), p + '.d', 'is not a definition id');
  const hasX = 'x' in e,
    hasY = 'y' in e;
  if (hasX || hasY) {
    c.want(hasX && isInt(e.x), p + '.x', 'is not a whole cell');
    c.want(hasY && isInt(e.y), p + '.y', 'is not a whole cell');
  }
  if ('at' in e) {
    c.want(typeof e.at === 'string' && EDGE.test(e.at), p + '.at', "is not an edge 'x,y,n' or 'x,y,w'");
    c.want(!hasX && !hasY, p + '.at', 'an item on an edge has no x, y');
    c.want(!('on' in e), p + '.on', 'an item on an edge stands on no other item');
  } else c.want(!('u' in e), p + '.u', 'is a place along an edge, but the item has no at');
  if (!hasX && !hasY && !('at' in e) && !('on' in e)) c.err(p, 'stands nowhere: no x, y, at or on');
  c.opt(e, 'u', v => isNum(v) && v >= 0 && v < 1, p, 'is not in 0..1');
  c.opt(e, 'f', v => v === 0 || v === 1, p, 'is not 0 or 1');
  c.opt(e, 'c', v => Array.isArray(v) && v.length <= 4 && v.every(n => isInt(n) && n >= 0), p, 'is not colour indices');
  c.opt(e, 's', pair(isInt), p, 'is not a cell [x, y]');
  c.opt(e, 'o', isObj, p, 'is not an object');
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
}

function top(c, doc) {
  c.want(doc.v === VERSION, 'v', `is not ${VERSION}`);
  c.want(SIZES.includes(doc.size), 'size', "is not 's', 'm' or 'l'");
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
    c.want(pair(isInt)(e.cell), p + '.cell', 'is not a cell [x, y]');
    c.want(isStr(e.project), p + '.project', 'is not a project name');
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
  isObj(w) && w.open === 'door' && typeof w.e === 'string' && EDGE.test(w.e) && isInt(w.n) && w.n >= 1 && w.n <= 1024;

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

function clean(doc) {
  if (!isObj(doc)) return { ok: false, errors: ['doc: is not an object'] };
  const text = JSON.stringify(doc);
  const n = bytes(text);
  if (n > MAX_BYTES) return { ok: false, errors: [`doc: ${n} bytes, over MAX_BYTES (${MAX_BYTES})`] };
  const c = checker();
  top(c, doc);
  unique(c, doc);
  doors(c, doc);
  // a path written as '.nextId' at the top reads 'nextId'
  const errors = c.errors.map(e => e.replace(/^\./, ''));
  return errors.length ? { ok: false, errors } : { ok: true, doc: JSON.parse(text) };
}

export const LayoutSchema = { clean, VERSION, MAX_BYTES, SIZES };
