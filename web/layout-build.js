// LayoutBuild.build(layout, { events }) -> Built (docs/specs/2026-11-20-island-builder-design.md §5.2): the scene a
// layout document (web/layout-schema.js) describes. Pure: no DOM, no canvas, no React; every call builds new objects.
//   rev     { all, land, shell, items, nav }: this build's number (phase 1 bumps every part on every build)
//   frame   { LW, LH, OX, OY, FH } of the island's size (web/layout-frame.js)
//   island  the land (web/build-land.js), the ISLAND of today's scene
//   items   [{ it, def }]: the document's items with their catalogue definitions, in document order; byId by item id
//   zones   the desk zones' boxes ({ x0, y0, x1, y1 }, x1 and y1 past the last cell), in ZONES' order
//   issues  what the document asks that this phase cannot build ({ code, id, why }); the build goes on without it
//   legacy  the scene in the shape and under the names web/office-scene.js exports (adopt reads it)
//
// Phase 1 moves the legacy keys over group by group (docs/plans/2026-11-20-island-builder-gd1-plan.md, Task 6): those
// worked out here come from the document; the rest are still today's generators (buildLegacy, web/scene-legacy.js),
// run on what was read from the document (its land, its stairs, its way in), so the scene stays whole.
import { Catalog } from './catalog.js';
import './catalog-office.js';
import './catalog-pantry.js';
import './catalog-outdoor.js';
import './catalog-blocks.js';
import './catalog-scenery.js';
import './catalog-event.js';
import { LayoutFrame } from './layout-frame.js';
import { BuildLand } from './build-land.js';
import { buildLegacy } from './scene-legacy.js';

// The projection's tile (px) and the walls' height (px), as today.
const TW = 16,
  TH = 8,
  WALL = 56;
let REV = 0;

// The edges of the wall runs of kind k: { side, x, y }, a run's edges in order along it.
function edgesOf(walls, k) {
  const out = [];
  for (const w of walls) {
    if (w.k !== k) continue;
    const [x, y, side] = w.e.split(',');
    for (let i = 0; i < w.n; i++) out.push(side === 'n' ? { side, x: +x + i, y: +y } : { side, x: +x, y: +y + i });
  }
  return out;
}
// Runs of the numbers in `cuts` ([a, b) between neighbours) in which `inside` finds something.
const bands = (cuts, inside) =>
  cuts
    .slice(1)
    .map((b, i) => [cuts[i], b])
    .filter(([a, b]) => a < b && inside(a, b));
const uniq = list => [...new Set(list)].sort((a, b) => a - b);

// The shell (phase 1): the desk zones are the boxes the glass walls (k 'low') bound, still four rectangles as today
// (general zones come in phase 3): the office's columns between the walls' x lines, up to the pantry's planter, that a
// glass wall runs across, by its rows between the walls' y lines that a glass wall runs along. Each glass edge counts
// in the zone on either side of it, the planter's in the pantry (zone ZONES.length, which drawSeg paints as such);
// SEGS lists them by zone, upright ones first, along each line in turn, and EDGE closes both ways across each.
function shellOf(walls, W, H) {
  const low = edgesOf(walls, 'low'),
    planter = edgesOf(walls, 'planter');
  const up = low.filter(e => e.side === 'w'),
    across = low.filter(e => e.side === 'n');
  const end = planter.length ? Math.min(...planter.map(e => e.x)) : W;
  const cols = bands(uniq([0, ...up.map(e => e.x).filter(x => x > 0 && x < end), end]), (a, b) =>
    across.some(e => e.x >= a && e.x < b),
  );
  const rows = bands(uniq([0, ...across.map(e => e.y).filter(y => y > 0 && y < H), H]), (a, b) =>
    up.some(e => e.y >= a && e.y < b),
  );
  const boxes = rows.flatMap(([y0, y1]) => cols.map(([x0, x1]) => ({ x0, y0, x1, y1 })));
  const zoneOf = (x, y) => boxes.findIndex(z => x >= z.x0 && x < z.x1 && y >= z.y0 && y < z.y1);
  const either = (a, b) => (a >= 0 ? a : b);
  const SEGS = [
    ...low.map(e =>
      e.side === 'w'
        ? { zi: either(zoneOf(e.x - 1, e.y), zoneOf(e.x, e.y)), v: true, X: e.x, y: e.y }
        : { zi: either(zoneOf(e.x, e.y - 1), zoneOf(e.x, e.y)), v: false, Y: e.y, x: e.x },
    ),
    ...planter.map(e => ({ zi: boxes.length, v: true, X: e.x, y: e.y })),
  ].sort((a, b) => a.zi - b.zi || b.v - a.v || (a.v ? a.X - b.X || a.y - b.y : a.Y - b.Y || a.x - b.x));
  const EDGE = new Set(),
    both = (a, b) => EDGE.add(a + '|' + b).add(b + '|' + a);
  for (const sg of SEGS)
    if (sg.v) both(sg.X - 1 + ',' + sg.y, sg.X + ',' + sg.y);
    else both(sg.x + ',' + (sg.Y - 1), sg.x + ',' + sg.Y);
  return { ZONES: boxes.map(z => ({ zx: z.x0, zy: z.y0 })), boxes, zoneOf, SEGS, EDGE };
}

// The way in: the EXIT door item on its opening, a person stepping in from 0.9 of a tile outside it.
function doorOf(items, issues) {
  const p = items.find(q => q.def.id === 'door.exit');
  if (!p) {
    issues.push({ code: 'door.missing', id: null, why: "no EXIT door: today's way in stands in" });
    return null;
  }
  const [x, y] = p.it.at.split(',').slice(0, 2).map(Number),
    u = p.it.u || 0;
  return p.it.at.endsWith(',w') ? { tile: [x, y], pt: [x - 0.9, y + u] } : { tile: [x, y], pt: [x + u, y - 0.9] };
}

// The document's items with their definitions. An item of an event stands only while that event is on.
function place(layout, on, issues) {
  const out = [];
  for (const it of layout.items) {
    const def = Catalog.get(it.d);
    if (!def) issues.push({ code: 'item.def', id: it.id, why: `no catalogue definition ${it.d}` });
    else if (!def.event || on.has(def.event)) out.push({ it, def });
  }
  return out;
}

function build(layout, { events } = {}) {
  const on = new Set(events || []),
    issues = [],
    items = place(layout, on, issues);
  const frame = LayoutFrame.of(layout.size);
  const { W, H, FLOOR_Z, STAIRS, ISLAND } = BuildLand.make(layout, items, issues);
  // The walls rise this many tiles' worth up the screen; drawing sorts one row more (web/scene-legacy.js says why).
  const WALL_REACH = Math.floor((WALL + 3 + FLOOR_Z) / (2 * TH)),
    DRAW_REACH = WALL_REACH + 1;
  const shell = shellOf(layout.walls, W, H),
    door = doorOf(items, issues);
  const L = buildLegacy({ land: ISLAND, stairs: STAIRS, ...(door && { door: () => door }) });
  // the smoking corner's pad is entered only through its entrance
  L.SMOKE.shut.forEach(e => shell.EDGE.add(e));
  const rev = ++REV;
  return {
    rev: { all: rev, land: rev, shell: rev, items: rev, nav: rev },
    frame: { ...frame },
    island: ISLAND,
    zones: shell.boxes,
    items,
    byId: new Map(items.map(p => [p.it.id, p])),
    issues,
    legacy: {
      ...L,
      ...{ W, H, TW, TH, WALL, ISLAND, FLOOR_Z, ...frame, STAIRS, WALL_REACH, DRAW_REACH },
      ...{ ZONES: shell.ZONES, SEGS: shell.SEGS, EDGE: shell.EDGE, DOOR: L.DOOR },
    },
  };
}

export const LayoutBuild = { build };
