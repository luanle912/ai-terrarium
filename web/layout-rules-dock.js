// The boat dock's rule (docs/plans/2026-11-24-island-builder-gd5-plan.md, Q2): the dock (built.landing, BuildLand.
// LANDING of the size) is the island's own place where people come ashore, kept clear. web/layout-rules.js runs it on
// every item in check() and on the ghost in fits(), web/layout-rules-shell.js on the floors and the paths of tiles
// (check), on a floor or path stroke and on a mount candidate standing on cells (fitsShell); its RULES hold the code.
// Pure: no office-scene, no React, no document; the server loads it.
//   LayoutRulesDock.RULES  { 'fit.dock': 'reject', 'warn.dock': 'warn' }
//   LayoutRulesDock.HOLD   { warn.dock }: an edit may not bring it (EditCommit refuses one new to the draft)
//   LayoutRulesDock.check(built, it, def, out, saved)  an item one of whose footprint cells is the dock: fit.dock,
//                   cells [the dock], args { with: [its id] } (none for a ghost not yet placed), so the status line
//                   and the overlay pick the piece a document saved before the dock holds there (as fit.shadow's,
//                   GĐ4b Q12); saved (check(), the whole document): warn.dock instead, the warn-not-reject family
//                   (warn.behind): a document saved before the dock was kept clear stays one Done and the server's
//                   draft and put take (GĐ5 final review M1), the ghost and the stroke refuse it
//   LayoutRulesDock.runs(built, runs, out, saved)  runs [{ x, y, n }] (floors, paths of tiles) along x: fit.dock
//                   (id null; saved: warn.dock) when one holds the dock
//   LayoutRulesDock.rect(built, r, out)  a stroke's rect [x0, y0, x1, y1) holding the dock: fit.dock
// Refused: every piece standing on cells (a hung piece, at an edge, is on a wall: the loose reading, pre-flight
// ruling M3, wall edges never count; a piece on a counter stands on its host, which is checked; a hidden one stands
// nowhere), a floor, a path's tile. Not refused: a flower (cover), a garden trail, a wall or a door on an edge of the
// dock (a dock walls cut off is the arrivals' fallback, Task 3).
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';

const RULES = Object.freeze({ 'fit.dock': 'reject', 'warn.dock': 'warn' });
const HOLD = new Set(['warn.dock']);
// the issue in LayoutRules' shape ({ code, cls, id, key, cells?, args? })
const issue = (id, cell, args, saved = false) => {
  const code = saved ? 'warn.dock' : 'fit.dock',
    o = { code, cls: RULES[code], id, key: 'rules.' + code, cells: [[cell[0], cell[1]]] };
  if (args) o.args = args;
  return o;
};
// A definition's footprint cells across r = 0..3, kept per definition (fits runs per pointer move).
const FEET = new WeakMap();
function feet(def, r) {
  let a = FEET.get(def);
  if (!a) FEET.set(def, (a = [null, null, null, null]));
  const k = r & 3;
  return a[k] || (a[k] = Catalog.footprint(def, k).cells);
}

function check(built, it, def, out, saved = false) {
  const d = built.landing;
  // (a counter-top piece: its host is checked; layer top is tested too, for a ghost not yet given its host's on)
  if (!d || it.at || it.on || it.hide || def.layer === 'top') return;
  if (!Number.isInteger(it.x) || !Number.isInteger(it.y)) return;
  const dx = d[0] - it.x,
    dy = d[1] - it.y,
    cells = feet(def, Rot.of(it, def));
  for (let i = 0; i < cells.length; i++)
    if (cells[i][0] === dx && cells[i][1] === dy) {
      const id = it.id ?? null;
      out.push(issue(id, d, id === null ? null : { with: [id] }, saved));
      return;
    }
}

function runs(built, list, out, saved = false) {
  const d = built.landing;
  if (!d || !list) return;
  for (const r of list)
    if (r.y === d[1] && d[0] >= r.x && d[0] < r.x + r.n) {
      out.push(issue(null, d, null, saved));
      return;
    }
}

function rect(built, r, out) {
  const d = built.landing;
  if (d && d[0] >= r[0] && d[0] < r[2] && d[1] >= r[1] && d[1] < r[3]) out.push(issue(null, d));
}

export const LayoutRulesDock = { RULES, HOLD, check, runs, rect };
