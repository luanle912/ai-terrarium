// The terrain (docs/plans/2026-11-24-island-builder-gd4b-plan.md, Task 8, Q3): the scenery at the island size's caps,
// for the gates of many lakes (the bake, the lakes' life, the walking grid, the rules). terrain(size) starts from
// LayoutDefault.blank(size) (bare: no scenery), puts down the scenery, then buildings A and D of town(size)
// (tools/fixtures/town-layout.js, which is not changed by a byte: they are taken out of its document), then desks on
// the lawn up to the size's cap, or the most that fits.
//   terrain('l')  4 lakes (the caps: lake 4, mountain 2, falls 2, pavilion 4, fishing chair 4):
//      a  scenery.lake.l (31, 20) on the south-east shore, its falls (44, 32), pavilion (38, 26), chair (31, 23):
//         where GĐ4a's large island had its lake (LayoutShrink.AT.l)
//      b  scenery.lake.l (12, 20) on the south-west shore, its falls (23, 32), pavilion (19, 26), chair (12, 24)
//      c  scenery.lake.s (14, 4), pavilion (17, 7), chair (13, 8)      d  scenery.lake.s (30, 4), pavilion (33, 7),
//         chair (29, 8): inland, between A and the south lakes
//      mountain.l (-8, -19) at the north point (LayoutShrink.AT.l), the igloo at its foot (4, -13) as in town('l'),
//      mountain.s (38, -3) on the east lawn (where town('l') has B)
//      A as in town('l') [14, -9, 30, -1) (raised, 16 desks, its stairs, its zones); D MOVED by (-12, -4) to
//      [0, 11, 10, 18) (town('l')'s D at [12, 15, 22, 22) is under lake b), the toilet against its east edge (10, 11);
//      22 desks on the lawn, every third cell: y -16 x 9..27 and y -13 x 9..33 north of A (x 6 is the igloo's ring),
//      y 13 x 16..31 between the lakes: desk 38 of 38. 48 simulated agents (as town('l')'s eval).
//   terrain('s')  2 lakes (the caps: lake 2, mountain 1, falls 1, pavilion 2, fishing chair 2):
//      a  scenery.lake.l (21, 10), its falls (34, 22), pavilion (28, 16), chair (21, 13) (LayoutShrink.AT.s)
//      b  scenery.lake.s (12, 13), pavilion (15, 16), chair (11, 17), west of a
//      mountain.l (2, -9) (LayoutShrink.AT.s), the igloo at its foot (14, -3) as in town('s')
//      A' [16, -7, 26, 2) and D' [4, 5, 14, 12) as in town('s') (not moved), 12 desks in A'; 4 on the lawn north of
//      A' (y -9, x 14..23): 16 of 16. 32 simulated agents.
// A building is taken whole out of town(size): its floor runs (each starting in its box), its walls (each starting on
// its box's edges or inside), what stands or hangs within a cell of it (its desks, pantry, doors, windows, stairs and
// toilet: never the lawn's pieces, which town() keeps two cells off a floor) and its zones' projects; moved by a
// whole (dx, dy). It holds: nothing to reject or mend, every seat reached (tests/terrain-layout.test.mjs).
// Node only. `node tools/fixtures/terrain-layout.js` writes terrain-s-eval.js, terrain-l-eval.js and
// terrain-l-fit-eval.js (tests/terrain-layout.test.mjs fails when they are stale).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import '../../web/catalog-build.js';
import { LayoutBuild } from '../../web/layout-build.js';
import { LayoutDefault } from '../../web/layout-default.js';
import { Catalog } from '../../web/catalog.js';
import { LayoutRules } from '../../web/layout-rules.js';
import { town, BOXES } from './town-layout.js';
import { evalOf } from './heavy-layout.js';

const lake = (id, d, x, y) => ({ id, d: 'scenery.lake.' + d, x, y });
const falls = (id, x, y) => ({ id, d: 'scenery.falls', x, y });
const pav = (id, x, y) => ({ id, d: 'pavilion', x, y });
const chair = (id, x, y) => ({ id, d: 'fishing-chair', x, y });
const mountain = (id, d, x, y) => ({ id, d: 'scenery.mountain.' + d, x, y });
// the bears' igloo against the large mountain's foot, where town(size) has it (12, 6 from the mountain's anchor)
const igloo = (mx, my) => ({ id: 'igloo', d: 'igloo', x: mx + 12, y: my + 6 });

// each size's scenery, its buildings' moves, where its lawn desks may go (rows of [x0, x1, y]: every third cell)
const PLAN = Object.freeze({
  l: {
    scenery: [
      lake('lake.a', 'l', 31, 20),
      falls('falls.a', 44, 32),
      pav('pavilion.a', 38, 26),
      chair('chair.a', 31, 23),
      lake('lake.b', 'l', 12, 20),
      falls('falls.b', 23, 32),
      pav('pavilion.b', 19, 26),
      chair('chair.b', 12, 24),
      lake('lake.c', 's', 14, 4),
      pav('pavilion.c', 17, 7),
      chair('chair.c', 13, 8),
      lake('lake.d', 's', 30, 4),
      pav('pavilion.d', 33, 7),
      chair('chair.d', 29, 8),
      mountain('mountain.a', 'l', -8, -19),
      mountain('mountain.b', 's', 38, -3),
      igloo(-8, -19),
    ],
    move: { A: [0, 0], D: [-12, -4] },
    rows: [
      [6, 31, -16],
      [6, 37, -13],
      [13, 37, 13],
    ],
    agents: 48,
  },
  s: {
    scenery: [
      lake('lake.a', 'l', 21, 10),
      falls('falls.a', 34, 22),
      pav('pavilion.a', 28, 16),
      chair('chair.a', 21, 13),
      lake('lake.b', 's', 12, 13),
      pav('pavilion.b', 15, 16),
      chair('chair.b', 11, 17),
      mountain('mountain.a', 'l', 2, -9),
      igloo(2, -9),
    ],
    move: { A: [0, 0], D: [0, 0] },
    rows: [
      [14, 30, -9],
      [27, 33, 4],
    ],
    agents: 32,
  },
});

const inBox = (x, y, [x0, y0, x1, y1], m = 0) => x >= x0 - m && y >= y0 - m && x < x1 + m && y < y1 + m;
const edgeOf = at => {
  const [x, y, side] = at.split(',');
  return [+x, +y, side];
};
const movedAt = (at, dx, dy) => {
  const [x, y, side] = edgeOf(at);
  return `${x + dx},${y + dy},${side}`;
};
// what of town(size) belongs to the building in box, moved by (dx, dy)
function building(T, box, [dx, dy]) {
  const [x0, y0, x1, y1] = box,
    onEdge = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  const near = it => {
    if (it.at) {
      const [x, y] = edgeOf(it.at);
      return onEdge(x, y);
    }
    const def = Catalog.get(it.d),
      [w, h] = it.f ? [def.size[1], def.size[0]] : def.size;
    for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) if (inBox(it.x + a, it.y + b, box, 1)) return true;
    return false;
  };
  const items = T.items.filter(it => Catalog.get(it.d).group !== 'scenery' && it.d !== 'igloo' && near(it));
  return {
    floors: T.floors.filter(f => inBox(f.x, f.y, box)).map(f => ({ ...f, x: f.x + dx, y: f.y + dy })),
    walls: T.walls.filter(w => onEdge(...edgeOf(w.e))).map(w => ({ ...w, e: movedAt(w.e, dx, dy) })),
    items: items.map(it => (it.at ? { ...it, at: movedAt(it.at, dx, dy) } : { ...it, x: it.x + dx, y: it.y + dy })),
    zones: T.zones
      .filter(z => inBox(z.cell[0], z.cell[1], box))
      .map(z => ({ cell: [z.cell[0] + dx, z.cell[1] + dy], project: z.project })),
  };
}

// desks on the lawn, along the rows, up to the size's cap: each where the rules refuse nothing under the mouse (a cell
// of lawn between two, an aisle between rows); then the whole is checked: nothing to reject or mend, no seat unreached
function lawnDesks(doc, rows) {
  const cap = Catalog.maxOf('desk', doc.size),
    n = () => doc.items.filter(it => it.d === 'desk').length,
    bad = q => q.cls === 'reject' || q.cls === 'pending' || q.code === 'warn.unreached';
  let built = LayoutBuild.build(doc, { own: true });
  for (const [x0, x1, y] of rows)
    for (let x = x0; x + 1 < x1 && n() < cap; x += 3) {
      const it = { id: `desk.lawn.${x}.${y}`, d: 'desk', x, y };
      if (LayoutRules.fits(built, it).some(bad)) continue;
      doc.items.push(it);
      built = LayoutBuild.build(doc, { own: true, prev: built });
    }
  const open = LayoutRules.check(doc, built).filter(bad);
  if (open.length) throw new Error(`terrain: ${open.map(q => q.code + ' ' + q.id).join(', ')}`);
}

function make(size) {
  const P = PLAN[size];
  if (!P) throw new Error(`terrain: no island size ${size}`);
  const T = town(size),
    A = building(T, BOXES[size].A, P.move.A),
    D = building(T, BOXES[size].D, P.move.D);
  const doc = {
    ...LayoutDefault.blank(size),
    floors: [...A.floors, ...D.floors].sort((a, b) => a.y - b.y || a.x - b.x),
    walls: [...A.walls, ...D.walls],
    items: [...P.scenery.map(it => ({ ...it })), ...A.items, ...D.items],
    critters: { dogs: 3, bears: 2, birds: true },
    zones: [...A.zones, ...D.zones],
  };
  lawnDesks(doc, P.rows);
  return doc;
}

// the boxes of A and D in terrain(size) (moved where the land needs it)
export const TERRAIN_BOXES = Object.freeze(
  Object.fromEntries(
    Object.entries(PLAN).map(([z, P]) => [
      z,
      Object.freeze(
        Object.fromEntries(
          ['A', 'D'].map(n => {
            const [x0, y0, x1, y1] = BOXES[z][n],
              [dx, dy] = P.move[n];
            return [n, Object.freeze([x0 + dx, y0 + dy, x1 + dx, y1 + dy])];
          }),
        ),
      ),
    ]),
  ),
);

// made once per process and size, handed out as a fresh copy each call
const MADE = new Map();
export function terrain(size = 'l') {
  if (!MADE.has(size)) MADE.set(size, JSON.stringify(make(size)));
  return JSON.parse(MADE.get(size));
}

// The evals for tools/perf-frame.mjs (--eval @tools/fixtures/terrain-l-eval.js, the page loaded with ?debug), as
// town-layout.js's: terrain-l-eval.js at the page's own (home) zoom, terrain-l-fit-eval.js at zoom 1 (the whole
// island), terrain-s-eval.js.
const FIT = '__office.setCam({ z: 1, tx: 0, ty: 0 });';
export const EVALS = Object.freeze({
  'terrain-s': { size: 's', call: "terrain('s')", agents: PLAN.s.agents },
  'terrain-l': { size: 'l', call: "terrain('l')", agents: PLAN.l.agents },
  'terrain-l-fit': { size: 'l', call: "terrain('l')", agents: PLAN.l.agents, after: FIT },
});
export function evalSource(file) {
  const { size, ...o } = EVALS[file];
  return evalOf(terrain(size), 'terrain', { file, ...o });
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  for (const file of Object.keys(EVALS)) writeFileSync(new URL(`./${file}-eval.js`, import.meta.url), evalSource(file));
