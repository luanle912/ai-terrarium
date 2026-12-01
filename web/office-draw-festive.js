// The office's floors as the look has them, and what the Christmas event lays on its windows, shelf, pot plants
// and clock (docs/specs/2026-11-18-asset-labels-design.md §6), registered through Paint (web/paint.js):
//   floor.corridor  'plain' (nothing over the tiles) or 'runner': a red carpet with gold edges down both corridors,
//                   kept off the big tree's trunk (EventLogic.treeTrunk)
//   floor.pantry    the kitchen side's tile at (x, y) for a daylight factor: 'checker' or 'checker-red'
//   window          frost in the glass's corners, a star hung in the middle (on every one of WINDOWS, a back wall's or
//                   a left-hand wall's)
//   shelf           a short garland along the shelf's top (SHELF), plant.pot red baubles and a bow (POTS), clock a
//                   sprig of holly over it (CLOCK)
// Rectangles and polygons only, every place worked out once; a frame without the event pushes nothing.
import { EventLogic } from './event-logic.js';
import { CLOCK, POTS, SHELF, WINDOWS } from './office-instances.js';
import { litStar, treeNight } from './office-draw-xmas.js';
import { P, PG, currentScene, lerpHex, mix } from './office-scene.js';
import { SceneLayout } from './scene-layout.js';
import { ClaudeOffice, mixin } from './office.js';
import { Paint } from './paint.js';
import { Light } from './light.js';
import { SceneHooks } from './scene-hooks.js';

const R = Math.round;
// A palette in the light of dfB (0..10), worked out once per level: dim(c, dfB) gives one colour.
// (the palette made apart: a frame that finds it makes no closure context)
const toned = (cs, dim) => {
  const at = [],
    make = dfB => (at[dfB] = cs.map(c => dim(c, dfB)));
  return dfB => at[dfB] || make(dfB);
};
const xmasTone = cs => toned(cs, treeNight);
// Floors darken much more than the things in the room after dark (as the office's own tiles do).
const floorTone = cs => toned(cs, (c, dfB) => mix(c, '#141526', 0.72 * (1 - dfB / 10)));

// ---- floor.corridor: the runner ----
// Its strips in tiles [x0, y0, x1, y1]: along every aisle (floor.aisle) that runs down a corridor, 0.38 either side of
// its line, from the aisle's second cell to its end (today's: down the corridor between the zones, column 9, from the
// shelf to the front, and across between the back and the front zones on the line y = 7, from the door's mat to the
// pantry), cut where the big tree stands (its item's trunk cells). A corridor: the cells either side of the strip are
// floor of no work zone (an aisle beside a glass wall, as the one by the pantry's planter, has none). A strip is cut
// where the floor's level changes, and lies on its own ([x0, y0, x1, y1, lv]: GĐ3 Task 14b). Laid out with the
// pieces below for each scene (place, at the end).
let TREE;
export let RUNNER;
const HALF = 0.38;
function layRunner() {
  // (the big tree's trunk cells where its item stands, GĐ3 Task 12; the default's where none does, but on the user's
  // own island, which has no big tree then: none, GĐ5 FW1 L3; its trunk's column only: the runner still goes under
  // its presents, which its mask takes too since PO 01/12/2026)
  const tp = SceneLayout.treeOf(currentScene()),
    [ax, ay] = EventLogic.TREE_CELLS[0].split(',').map(Number);
  TREE = new Set(
    tp ? EventLogic.treeTrunk(tp.it) : SceneLayout.ownOf(currentScene()) ? [] : EventLogic.treeTrunk({ x: ax, y: ay }),
  );
  RUNNER = [];
  const b = SceneLayout.paintOf(currentScene());
  if (!b) return;
  const { shell, grid } = b,
    work = new Set(b.zones.filter(z => z.work).flatMap(z => [...z.cells])),
    corridor = (x, y) => {
      const i = grid.idx(x, y);
      return i >= 0 && shell.level[i] >= 0 && !work.has(i);
    },
    lvOf = (x, y) => {
      const i = grid.idx(x, y);
      return i >= 0 && shell.level[i] >= 1 ? 1 : 0;
    };
  // (lv(i): the level along the strip at step i; a strip is cut where it changes)
  const strips = (from, to, free, put, lv) => {
    let a = -1;
    for (let i = from; i <= to; i++) {
      const ok = i < to && free(i);
      if (ok && a >= 0 && lv(i) !== lv(a)) put(a, i, lv(a)), (a = -1);
      if (ok && a < 0) a = i;
      if (!ok && a >= 0) put(a, i, lv(a)), (a = -1);
    }
  };
  for (const { it, def } of b.items) {
    if (it.hide || def.id !== 'floor.aisle') continue;
    const o = it.o || {},
      n = o.n ?? 1,
      mid = o.mid ?? 0.5;
    if (!it.f) {
      const c = it.x + mid,
        x0 = c - HALF,
        x1 = c + HALF,
        col = Math.floor(x0);
      if (!corridor(Math.floor(x0 - 0.5), it.y + 1) || !corridor(Math.floor(x1 + 0.5), it.y + 1)) continue;
      strips(
        it.y + 1,
        it.y + n,
        y => !TREE.has(col + ',' + y),
        (a, e, lv) => RUNNER.push([x0, a, x1, e, lv]),
        y => lvOf(col, y),
      );
    } else {
      const c = it.y + mid,
        y0 = c - HALF,
        y1 = c + HALF,
        r0 = Math.floor(y0),
        r1 = Math.floor(y1);
      if (!corridor(it.x + 1, Math.floor(y0 - 0.5)) || !corridor(it.x + 1, Math.floor(y1 + 0.5))) continue;
      strips(
        it.x + 1,
        it.x + n,
        x => !TREE.has(x + ',' + r0) && !TREE.has(x + ',' + r1),
        (a, e, lv) => RUNNER.push([a, y0, e, y1, lv]),
        x => lvOf(x, r0),
      );
    }
  }
}
// The pieces to fill, in order, each { pts, k, box }: k the colour (0 gold edge, 1 red, 2 the dark red line, 3 a
// motif), box its cells [x0, y0, x1, y1].
const RUN_TONE = floorTone(['#e2b13c', '#b3262f', '#8e1c25', '#d79c2c']);
let RUN_PIECES;
function layPieces() {
  RUN_PIECES = [];
  // (Q: the strip's floor's projection, P raised, PG flat)
  let Q = P;
  const quad = (x0, y0, x1, y1, k) =>
    RUN_PIECES.push({ pts: [Q(x0, y0), Q(x1, y0), Q(x1, y1), Q(x0, y1)], k, box: [x0, y0, x1, y1] });
  const diamond = (x, y, k) =>
    RUN_PIECES.push({
      pts: [Q(x - 0.12, y), Q(x, y - 0.12), Q(x + 0.12, y), Q(x, y + 0.12)],
      k,
      box: [x - 0.12, y - 0.12, x + 0.12, y + 0.12],
    });
  for (const [x0, y0, x1, y1, lv] of RUNNER) {
    Q = lv >= 1 ? P : PG;
    const along = y1 - y0 > x1 - x0; // down the corridor (along y) or across (along x)
    quad(x0, y0, x1, y1, 0);
    if (along) {
      quad(x0 + 0.07, y0 + 0.05, x1 - 0.07, y1 - 0.05, 1);
      quad(x0 + 0.16, y0 + 0.12, x0 + 0.22, y1 - 0.12, 2);
      quad(x1 - 0.22, y0 + 0.12, x1 - 0.16, y1 - 0.12, 2);
      for (let y = y0 + 0.5; y < y1; y++) diamond((x0 + x1) / 2, y, 3);
    } else {
      quad(x0 + 0.05, y0 + 0.07, x1 - 0.05, y1 - 0.07, 1);
      quad(x0 + 0.12, y0 + 0.16, x1 - 0.12, y0 + 0.22, 2);
      quad(x0 + 0.12, y1 - 0.22, x1 - 0.12, y1 - 0.16, 2);
      for (let x = x0 + 0.5; x < x1; x++) diamond(x, (y0 + y1) / 2, 3);
    }
  }
}
// (near(x0, y0, x1, y1), when given: only the pieces near those floor cells; ShellPaint's bake draws it whole)
function runner(G, near) {
  const tone = RUN_TONE(R(G.df * 10));
  for (const p of RUN_PIECES) if (!near || near(...p.box)) G.poly(p.pts, tone[p.k], null);
}
Paint.variant('floor.corridor', 'plain', () => {});
Paint.variant('floor.corridor', 'runner', runner);

// ---- floor.pantry: the kitchen side's tiles ----
Paint.variant('floor.pantry', 'checker', (x, y, df) =>
  (x + y) % 2 ? lerpHex('#2e2d3a', '#ebe7dd', df) : lerpHex('#282734', '#dfdace', df),
);
Paint.variant('floor.pantry', 'checker-red', (x, y, df) =>
  (x + y) % 2 ? lerpHex('#3a2028', '#c23b43', df) : lerpHex('#2e2d3a', '#efe8de', df),
);

// ---- window: frost and a star ----
// Where each window's glass is drawn from (the pen of F.window's mount, or windowLeft's on a left-hand wall: side
// 'w'; web/decor-wall.js): a pixel (c, r) of the 38 × 36 pane is at (x + c, y + r + c >> 1) on the back wall, at
// (x + c, y + r - c >> 1) on a left-hand one.
export const windowPen = (X, Y, side) => [R(side === 'w' ? X + 2 : X - 2), R(Y + 1)];
let WIN_AT;
// The frost, by pairs of columns (two columns drop together on the wall): [first column, height, from the top (1) or
// the bottom (0)]. The corner the sill's pot plant stands in front of stays nearly clear: the bottom-left on a back
// wall; on a left-hand wall the plant stands at the pane's other end, so the frost is laid mirrored there (column c
// at 36 - c, a pair's first column; the crystals and the star likewise).
const FROST = [
  [2, 5, 1],
  [4, 3, 1],
  [6, 2, 1],
  [8, 1, 1],
  [34, 4, 1],
  [32, 3, 1],
  [30, 1, 1],
  [2, 3, 0],
  [4, 1, 0],
  [34, 9, 0],
  [32, 7, 0],
  [30, 5, 0],
  [28, 3, 0],
  [26, 2, 0],
  [24, 1, 0],
];
const FROST_DAY = ['#f4f9ff', '#cde3f6'],
  FROST_NIGHT = ['#aebde0', '#7f95c3'];
function frost(G, win, x, y) {
  const { ctx } = G,
    tones = Light.night(G.df) ? FROST_NIGHT : FROST_DAY,
    body = tones[0],
    rim = tones[1],
    w = win !== null && win.side === 'w';
  for (let i = 0; i < FROST.length; i++) {
    const c = w ? 36 - FROST[i][0] : FROST[i][0],
      h = FROST[i][1],
      top = FROST[i][2],
      r = top ? 2 : 32 - h,
      sy = w ? y + r - (c >> 1) : y + r + (c >> 1);
    ctx.fillStyle = body;
    ctx.fillRect(x + c, sy, 2, h);
    ctx.fillStyle = rim;
    ctx.fillRect(x + c, top ? sy + h - 1 : sy, 2, 1);
  }
  // a crystal or two on the glass by the big corner
  ctx.fillStyle = body;
  if (w) {
    ctx.fillRect(x + 10, y + 24 - 5, 1, 1);
    ctx.fillRect(x + 6, y + 20 - 3, 1, 1);
  } else {
    ctx.fillRect(x + 27, y + 24 + 13, 1, 1);
    ctx.fillRect(x + 31, y + 20 + 15, 1, 1);
  }
}
// The star hangs on a red thread from the top of the glass, in the middle; it glows after dark.
function star(G, win, x, y) {
  const { ctx } = G,
    w = win !== null && win.side === 'w',
    c = w ? 19 : 18,
    dy = w ? y - (c >> 1) : y + (c >> 1);
  ctx.fillStyle = '#c8323a';
  ctx.fillRect(x + c, dy + 2, 1, 4);
  litStar(ctx, x + c, dy + 6, R(G.t * 1.3) & 1, Light.glow(G.df) * 0.7);
}
Paint.overlay('window', 'frost', frost);
Paint.overlay('window', 'star', star);

// ---- shelf: a short garland under its top's front edge ----
const SWAG9 = [0, 1, 2, 1, 0, 1, 2, 1, 0];
let SHELF_AT;
const shelfAt = s => {
  const [sx, sy, sz] = s.at,
    [sw, sd, sh] = s.size,
    at = new Int16Array(SWAG9.length * 2);
  SWAG9.forEach((sag, i) => {
    const [x, y] = P(sx + 0.06 + (i / 8) * (sw - 0.12), sy + sd, sz + sh - 1);
    at[i * 2] = R(x);
    at[i * 2 + 1] = R(y) + sag;
  });
  return at;
};
const GARLAND = xmasTone(['#1f6b3a', '#2f8a4c', '#d94a5a', '#ffd166']);
function garland(G, shelf) {
  const { ctx } = G,
    at = SHELF_AT[SHELF.indexOf(shelf)],
    tone = GARLAND(R(G.df * 10));
  for (let i = 0; i < at.length; i += 2) {
    ctx.fillStyle = tone[(i >> 1) & 1];
    ctx.fillRect(at[i] - 1, at[i + 1] - 1, 3, 2);
  }
  for (let i = 0; i < at.length; i += 8) {
    ctx.fillStyle = tone[2];
    ctx.fillRect(at[i] - 1, at[i + 1] - 1, 2, 2);
  }
  ctx.fillStyle = tone[3];
  for (let i = 4; i < at.length; i += 8) ctx.fillRect(at[i], at[i + 1] + 1, 1, 1);
}
Paint.overlay('shelf', 'garland-small', garland);

// ---- plant.pot: a red ribbon round the pot with a bow, baubles in the leaves ----
const BAUBLES = [
  [-4, -6, 0],
  [2, -10, 1],
  [-1, -14, 0],
  [4, -4, 1],
];
let POT_AT;
// (dz: a pot on the lawn's, POTS: the bauble goes down with it)
const potAt = ({ x, y, dz = 0 }) => {
  const r = 0.2,
    [lx, ly] = P(x, y, 7 + dz),
    [bx, by] = P(x + r, y + r, 5.5 + dz),
    a = 4 + dz,
    b = 5.5 + dz;
  return {
    leaves: [R(lx), R(ly)],
    bow: [R(bx), R(by)],
    band: [
      [P(x - r, y + r, a), P(x + r, y + r, a), P(x + r, y + r, b), P(x - r, y + r, b)],
      [P(x + r, y - r, a), P(x + r, y + r, a), P(x + r, y + r, b), P(x + r, y - r, b)],
    ],
  };
};
const POT_TONE = xmasTone(['#d94a5a', '#a8323d', '#ffd166', '#fff3c4', '#8e1c25']);
function bauble(G, pot) {
  const { ctx } = G,
    p = POT_AT[POTS.indexOf(pot)],
    tone = POT_TONE(R(G.df * 10));
  G.poly(p.band[0], tone[0], null);
  G.poly(p.band[1], tone[1], null);
  const [bx, by] = p.bow;
  ctx.fillStyle = tone[0];
  ctx.fillRect(bx - 3, by - 2, 2, 3);
  ctx.fillRect(bx + 1, by - 2, 2, 3);
  ctx.fillStyle = tone[4];
  ctx.fillRect(bx - 1, by - 1, 2, 2);
  const [lx, ly] = p.leaves;
  for (const [dx, dy, gold] of BAUBLES) {
    ctx.fillStyle = tone[gold ? 2 : 0];
    ctx.fillRect(lx + dx, ly + dy, 2, 2);
    ctx.fillStyle = tone[3];
    ctx.fillRect(lx + dx, ly + dy, 1, 1);
  }
}
Paint.overlay('plant.pot', 'bauble', bauble);

// ---- clock: a sprig of holly on its rim ----
// Rows of the sprig, its middle berry over the clock's top (l, L the leaves, r, R the berries).
const SPRIG = ['ll.....ll', 'lLl...lLl', '.lLlrlLl.', '...rRr...', '....r....'];
const SPRIG_C = 'lLrR';
const SPRIG_RUNS = [];
SPRIG.forEach((row, j) => {
  for (let i = 0; i < row.length; ) {
    const k = SPRIG_C.indexOf(row[i]);
    let n = 1;
    while (k >= 0 && row[i + n] === row[i]) n++;
    if (k >= 0) SPRIG_RUNS.push(i - 4, j - 12, n, k);
    i += n;
  }
});
let CLOCK_AT;
const HOLLY = xmasTone(['#1f5e3a', '#2f7a4a', '#c8323a', '#e8505a']);
function holly(G, clock) {
  const { ctx } = G,
    at = CLOCK_AT[CLOCK.indexOf(clock)],
    cx = at[0],
    cy = at[1],
    tone = HOLLY(R(G.df * 10));
  for (let i = 0; i < SPRIG_RUNS.length; i += 4) {
    ctx.fillStyle = tone[SPRIG_RUNS[i + 3]];
    ctx.fillRect(cx + SPRIG_RUNS[i], cy + SPRIG_RUNS[i + 1], SPRIG_RUNS[i + 2], 1);
  }
}
Paint.overlay('clock', 'holly-sprig', holly);

// A window's overlays off the pane's mount (x, y: where F.window mounts it, P(0.3, 0, 54) off its kit; windowLeft,
// P(0, 0.3 + 38 / 16, 54), on a left-hand wall: side 'w'), for the /assets page's window: G holds ctx, t and df.
const LEFT_WIN = Object.freeze({ side: 'w' });
export function layWindow(G, look, X, Y, side = 'n') {
  if (!look) return;
  const [x, y] = windowPen(X, Y, side);
  for (const f of Paint.overlaysOf('window', look)) f(G, side === 'w' ? LEFT_WIN : null, x, y);
}

mixin(
  ClaudeOffice,
  class {
    // What the look lays on the office's windows and clock, drawn right after the wall pieces.
    // (only those whose screen columns, x - y, come near c0..c1: a strip of the walls, ShellPaint.strip)
    // (a window or a clock on a wall the cutaway lowers outside Build mode is not drawn, nor dressed: lowered)
    dressWalls(G, c0 = -Infinity, c1 = Infinity) {
      const wins = Paint.overlaysOf('window', G.look),
        clocks = Paint.overlaysOf('clock', G.look),
        cut = !this.building;
      for (let j = 0; j < wins.length; j++) {
        const f = wins[j];
        for (let i = 0; i < WINDOWS.length; i++) {
          // (its columns: x - y + 0.2 .. + 2.8 along a back wall, x - y - 2.8 .. - 0.2 along a left-hand one)
          const w = WINDOWS[i],
            c = w.x - w.y;
          if (cut && w.lowered) continue;
          else if (w.side === 'w' ? c - 0.2 > c0 && c - 2.8 < c1 : c + 2.8 > c0 && c + 0.2 < c1)
            f(G, w, WIN_AT[i][0], WIN_AT[i][1]);
        }
      }
      for (let j = 0; j < clocks.length; j++)
        for (let i = 0; i < CLOCK.length; i++) {
          const c = CLOCK[i];
          if (cut && c.lowered) continue;
          if (c.at[0] - c.at[1] + 0.6 > c0 && c.at[0] - c.at[1] - 0.6 < c1) clocks[j](G, c);
        }
    }
    // What it lays on the shelf and the pot plants, each just after the thing it dresses among the scene's sprites
    // (the shelf and a pot plant at its x + y).
    dressItems(G, items) {
      dressShelf(G, items);
      dressPots(G, items);
    }
  },
);

// The look's overlays on the shelf, then on each pot plant (POTS: the scene's pots, wherever they stand).
export function dressShelf(G, items) {
  const shelf = Paint.overlaysOf('shelf', G.look);
  if (shelf.length)
    for (const s of SHELF)
      items.push({
        z: s.z + 0.01,
        f: () => {
          for (const f of shelf) f(G, s);
        },
        host: s,
      });
}
export function dressPots(G, items) {
  const pots = Paint.overlaysOf('plant.pot', G.look);
  if (pots.length)
    for (const p of POTS)
      items.push({
        z: p.x + p.y + 0.01,
        f: () => {
          for (const f of pots) f(G, p);
        },
        host: p,
      });
}

// Every place above, worked out at load and again for each scene adopt() takes.
function place() {
  layRunner();
  layPieces();
  // (at the window's and the clock's own wall's floor: lift, web/office-instances.js)
  // (the pane's mount: F.window's P(0.3, 0, 54), windowLeft's P(0, 0.3 + 38 / 16, 54), web/decor-wall.js)
  WIN_AT = WINDOWS.map(w =>
    w.side === 'w'
      ? windowPen(...PG(w.x, w.y + 0.3 + 38 / 16, 54 + w.lift), 'w')
      : windowPen(...PG(w.x + 0.3, w.y, 54 + w.lift), 'n'),
  );
  SHELF_AT = SHELF.map(shelfAt);
  POT_AT = POTS.map(potAt);
  CLOCK_AT = CLOCK.map(c => PG(c.at[0], c.at[1], c.at[2] + c.lift).map(R));
}
place();
SceneHooks.onBuilt(place);
