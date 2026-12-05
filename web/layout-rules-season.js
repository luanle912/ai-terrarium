// A piece shown only in a season or an event (GĐ5 final review I1): the big tree (Christmas), the snowman (winter or
// an event), the reindeer (Christmas). Out of its time it is kept hidden (built.hidden) and holds its box against
// what it could not stand with when it shows again; a document saved before it held so stays one Done and the
// server take. web/layout-rules.js and web/layout-rules-shell.js run it; its RULES hold the codes.
// Pure: no office-scene, no React, no document; the server loads it.
//   LayoutRulesSeason.RULES  the codes below
//   LayoutRulesSeason.HOLD   the warnings an edit may not bring: EditCommit refuses an edit whose result has one the
//                   draft before did not (code and id), as it refuses a new reject; a document loaded with one keeps
//                   it as a warning (warn-not-reject: Done and the server's draft and put take it)
//   LayoutRulesSeason.walls(built, walls, issue, out)  check(): each wall run's edges inside a hidden piece's box
//                   (between two of its box's cells, as fit.edge reads a standing one's): warn.hiddenEdge per piece
//   LayoutRulesSeason.wall(built, e, n, issue, out)  a wall stroke (fitsShell): the same edges, fit.hidden (id null)
//   LayoutRulesSeason.code(def, code, ghost)  the code check() gives a standing seasonal piece's fit.ground (one of
//                   the floor's on no floor) or fit.edge: its warning (warn.shownGround, warn.shownEdge), what the
//                   server, building with no event on (lib/layout-check-worker.mjs), sees as warn.hiddenBare or
//                   warn.hiddenEdge; a ghost's (fits) stays the reject
// The codes:
//   warn.hiddenEdge   a wall on an edge inside the box of a piece hidden out of its season (a document saved before
//                     the stroke was refused, fit.hidden)
//   warn.shownGround  a floor piece of a season standing in it with a cell on no floor (its floor erased while it was
//                     hidden: warn.hiddenBare then)
//   warn.shownEdge    a piece of a season standing in it with a wall inside its box (drawn while it was hidden)
// Held too (web/layout-rules-shell.js): a floor or a path's tile under a lawn or off-path piece (fit.hidden, reject),
// a floor erased under a floor piece (fit.hidden in the stroke; warn.hiddenBare in check()), an item on its cells
// (fit.overlap). Not held: its cells' reach (a hidden piece's cells are walked over; reach.lost when it shows).
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';

const RULES = Object.freeze({ 'warn.hiddenEdge': 'warn', 'warn.shownGround': 'warn', 'warn.shownEdge': 'warn' });
const HOLD = new Set(['warn.hiddenBare', 'warn.hiddenEdge', 'warn.shownGround', 'warn.shownEdge']);

// An edge as a number: 'x,y,n' | 'x,y,w' (coordinates within ±256), as web/layout-rules.js's.
const edgeNo = (x, y, w) => ((x + 256) * 512 + (y + 256)) * 2 + (w ? 1 : 0);
// Per build, once: the edges inside each hidden piece's box -> its id.
const EDGES = new WeakMap();
function edgesOf(built) {
  let m = EDGES.get(built);
  if (m) return m;
  m = new Map();
  for (const hd of built.hidden || []) {
    const def = Catalog.get(hd.d);
    if (!def || hd.at || !Number.isInteger(hd.x) || !Number.isInteger(hd.y)) continue;
    const { w, h } = Catalog.footprint(def, Rot.of(hd, def));
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++) {
        if (dx > 0) m.set(edgeNo(hd.x + dx, hd.y + dy, 1), hd.id);
        if (dy > 0) m.set(edgeNo(hd.x + dx, hd.y + dy, 0), hd.id);
      }
  }
  EDGES.set(built, m);
  return m;
}
// The run of n from edge e ('x,y,n' | 'x,y,w'): each edge inside a hidden box, its first cell (the one west or north
// of it, as fit.edge's) by the piece's id.
function cut(m, e, n, by) {
  const p = typeof e === 'string' ? e.split(',') : [],
    x = +p[0],
    y = +p[1],
    w = p[2] === 'w';
  if (p.length !== 3 || !Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(n)) return;
  for (let k = 0; k < n; k++) {
    const ex = w ? x : x + k,
      ey = w ? y + k : y,
      id = m.get(edgeNo(ex, ey, w));
    if (id === undefined) continue;
    if (!by.has(id)) by.set(id, []);
    by.get(id).push(w ? [ex - 1, ey] : [ex, ey - 1]);
  }
}

function walls(built, list, issue, out) {
  const m = edgesOf(built);
  if (!m.size) return;
  const by = new Map();
  for (const wl of list || []) cut(m, wl.e, wl.n, by);
  for (const [id, at] of by) out.push(issue('warn.hiddenEdge', id, at));
}

function wall(built, e, n, issue, out) {
  const m = edgesOf(built);
  if (!m.size) return;
  const by = new Map();
  cut(m, e, n, by);
  const at = [...by.values()].flat();
  if (at.length) out.push(issue('fit.hidden', null, at));
}

function code(def, c, ghost) {
  if (ghost || Catalog.shownIn(def, [])) return c;
  if (c === 'fit.edge') return 'warn.shownEdge';
  return c === 'fit.ground' && def.ground === 'floor' ? 'warn.shownGround' : c;
}

export const LayoutRulesSeason = { RULES, HOLD, walls, wall, code };
