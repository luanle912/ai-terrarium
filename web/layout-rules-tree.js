// The big tree's cells before its presents (PO 01/12/2026): its mask was ['#.', '#.'], its trunk's column taken and
// the two cells in front of it walkable holes; now it takes all four (['##', '##']). A document saved before may hold
// a piece there that the rules took then (on a hidden tree's hole, outside Christmas; a door's or a block's way in
// under a standing tree's hole): as warn.hiddenBare and warn.behind, check() says it as warn.treeCells, not
// fit.overlap, so Done and the server's draft and put still take that document; the ghost (fits) refuses it as
// before (fit.overlap, red). Pure: no office-scene, no React, no document; the server loads it.
//   LayoutRulesTree.RULES  { 'warn.treeCells': 'warn' }
//   LayoutRulesTree.soft(built, cells)  of a fit.overlap's cells ([[x, y]...]) those on such a cell of a big tree
//                   standing or kept hidden (its box less its trunk's column, EventLogic.treeTrunk), or null for none
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import { EventLogic } from './event-logic.js';

const RULES = Object.freeze({ 'warn.treeCells': 'warn' });
const TREE = 'event.big-tree';

// Per build, once: the cells before the trunk of each big tree, as keys.
const CTX = new WeakMap();
function cellsOf(built) {
  let s = CTX.get(built);
  if (s) return s;
  s = new Set();
  const def = Catalog.get(TREE),
    add = it => {
      if (!def || it.at || !Number.isInteger(it.x) || !Number.isInteger(it.y)) return;
      const trunk = new Set(EventLogic.treeTrunk(it));
      for (const [dx, dy] of Catalog.footprint(def, Rot.of(it, def)).cells) {
        const k = it.x + dx + ',' + (it.y + dy);
        if (!trunk.has(k)) s.add(k);
      }
    };
  for (const { it, def: d } of built.items) if (d.id === TREE && !it.hide) add(it);
  for (const hd of built.hidden) if (hd.d === TREE) add(hd);
  CTX.set(built, s);
  return s;
}

function soft(built, cells) {
  const s = cellsOf(built);
  if (!s.size) return null;
  const out = cells.filter(([x, y]) => s.has(x + ',' + y));
  return out.length ? out : null;
}

export const LayoutRulesTree = { RULES, soft };
