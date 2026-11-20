// LayoutBuild.build(layout, { events }) -> Built (docs/specs/2026-11-20-island-builder-design.md §5.2): the scene a
// layout document (web/layout-schema.js) describes. Pure: no DOM, no canvas, no React; every call builds new objects.
//   rev     { all, land, shell, items, nav }: this build's number (phase 1 bumps every part on every build)
//   frame   { LW, LH, OX, OY, FH } of the island's size (web/layout-frame.js)
//   island  the land (web/build-land.js), the ISLAND of today's scene
//   items   [{ it, def }]: the document's items with their catalogue definitions, in document order; byId by item id
//   issues  what the document asks that this phase cannot build ({ code, id, why }); the build goes on without it
//   legacy  the scene in the shape and under the names web/office-scene.js exports (adopt reads it)
//
// Phase 1 moves the legacy keys over group by group (docs/plans/2026-11-20-island-builder-gd1-plan.md, Task 6): those
// worked out here come from the document; the rest are still today's generators (buildLegacy, web/scene-legacy.js),
// run on what was read from the document (its land and its stairs), so the scene stays whole.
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
  const L = buildLegacy({ land: ISLAND, stairs: STAIRS });
  const rev = ++REV;
  return {
    rev: { all: rev, land: rev, shell: rev, items: rev, nav: rev },
    frame: { ...frame },
    island: ISLAND,
    items,
    byId: new Map(items.map(p => [p.it.id, p])),
    issues,
    legacy: {
      ...L,
      ...{ W, H, TW, TH, WALL, ISLAND, FLOOR_Z, ...frame, STAIRS, WALL_REACH, DRAW_REACH },
    },
  };
}

export const LayoutBuild = { build };
