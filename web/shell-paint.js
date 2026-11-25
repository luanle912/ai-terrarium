// ShellPaint (docs/plans/2026-11-20-island-builder-gd3-plan.md, Tasks 6, 7): the office's walls and floor drawn from
// the build's shell (built.shell, web/build-shell.js) and its hung items; the only shell painter.
//   ShellPaint.strip(G, s, o)  one strip of shell.strips (the draw graph's wall or door node; null: an end a block
//       stands at), clipped to its screen columns o.band [c0, c1]: every piece of its own line and the lines and runs
//       that meet it (an end on the other: two walls meeting at a corner each draw the other's corner too; another
//       building's walls never) whose columns come within M of the band (an end: of every line), in this order: the
//       walls' faces, top trims, feet, caps (mitred where a corner is: cap0), cut ends (end1) and snow, a line at a
//       time
//       (a line: the strips of kind 'wall', style 'white' and no colour that follow on along one row or column, doors
//       too), every other strip by BuildArt.wallRun; the look's lights (xmasWallLights); the hung items by MOUNT_ORDER,
//       then in the document's order; the look's dressing (dressWalls); the doors (door.*).
//       o = { band, hide, cut, host, built }: hide (view.hideWalls, build mode only) draws the walls' feet only (a 4 px
//       strip), what hangs and the doors as ever; cut (outside Build mode) draws the walls on a building's south and
//       east outer edges as low walls, a door there as a sill, nothing hung there (web/shell-paint-cut.js); host the
//       office (its usage, snow, look methods), built the Built
//   ShellPaint.bake(ctx, P, built, th, look, df, snow)  the still part of the floor into the island's image
//       (web/shell-paint-bake.js; renderIsland calls it after the land), baked again only when rev.shell changes
//   ShellPaint.overlay(G, built, own, depts, box)  what lies on the floor and changes frame to frame: the work zones'
//       tints and names, the walls' contact shadow, the EXIT's mat, the windows' light (web/shell-paint-floor.js); box
//       a
//       rim's cells or null
//   ShellPaint.rim(G, r)  a strip's first rim (r its boxes of cells, web/office-draw-static.js run): those cells
//   stamped
//       back from the island's image (G.bake, at G.k) after the strip, clipped to them, then overlay(…, box); nothing
//       while there is no image (C23). G carries what the frame drew with: built, bake, k, own, depts, lined (the
//       image's theme outlines the cells)
//   ShellPaint.plan(built)  what all of them draw from, laid out once per Built (every point made then): nothing per
//       frame. A line, a run, a door and a hung piece are laid out on their own floor (the strip's lv, the edge's
//       built.shell.edgeLv: P raised, PG flat; GĐ3 Task 14b), so a kept list records them there
import { BuildArt } from './build-art.js';
import { DrawList } from './draw-list.js';
import { WALL_BAND } from './decor-kit.js';
import { OfficeDecor as OD } from './office-decor.js';
import { WINDOW_PART, doorBack } from './decor-wall.js';
import { FLOOR_Z, OX, OY, P, PG, TW } from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';
import { painted } from './office-draw-paint.js';
import { artU } from './mount-side.js';
import { snowTones } from './office-draw-winter.js';
import { Light } from './light.js';
import { themeAt20 } from './office-themes.js';
import { SnowLogic } from './snow-logic.js';
import { SceneLayout } from './scene-layout.js';
import { booksOf, drawBooks, drawLedges, edge, fill, ledgesOf, setsOf, shadeOf } from './shell-art.js';
import { floorPlan, overlay as overlayOf, rim as rimOf } from './shell-paint-floor.js';
import { bake as bakeOf } from './shell-paint-bake.js';
import { ShellCut } from './shell-paint-cut.js';
import { DrawCull } from './draw-cull.js';
import { DrawSprite } from './draw-sprite.js';

// The order the hung pieces are drawn in on a strip (today's: the windows, the usage board, the ledges, the books, the
// clock); any other hung piece after them, the doors last.
export const MOUNT_ORDER = Object.freeze([
  'wall.window',
  'wall.window-wide',
  'wall.window-small',
  'usage-board',
  'wall.ledges',
  'wall.books',
  'clock',
  'wall.decor',
]);
const { WT, WALL_Z: WALL } = BuildArt,
  ZT = WALL + 3,
  // a piece is drawn on a strip when its columns reach within M of the strip's (as today's)
  M = 0.1;
// the band being drawn, for on(); CUT: the cutaway on (outside Build mode), a front line or run drawn low (`cut`)
let B0 = 0,
  B1 = 0,
  SPRITES = false,
  CUT = false,
  VIEW = null;
const cut = l => CUT && l.front === true;
const on = (a, b) => b > B0 - M && a < B1 + M;
// (and in the view, VIEW: web/draw-cull.js, null: all; x.vb its box, DrawCull.shell)
const onv = (x, c) => on(c[0], c[1]) && (!VIEW || !x.vb || DrawCull.sees(VIEW, x.vb, 0));

// ---- the plan ----
// The projection a wall, a door or a hung piece is laid out in: its own floor's (GĐ3 Task 14b): a raised floor's the
// office's P (FLOOR_Z up), a flat one's and the lawn's PG. Chosen once a plan (one of the two functions, kept on the
// line, run or piece): nothing per frame.
const projOf = lv => (lv >= 1 ? P : PG);
// The white lines: runs of strips of today's outer wall look (kind wall, white, no colour) along one row or column.
const plain = s => s.st === 'white' && !s.c;
// (each strip's line or run in segOf, by the strip; front: the strips the cutaway lowers, ShellCut.fronts, which a
// line never mixes with the others; each front line or run keeps its low walls, `low`, its doors left out)
const lowOf = s => (s.door ? null : layRun({ ...s, k: 'low' }));
function linesOf(strips, segOf, front) {
  const lines = [],
    other = [];
  let L = null;
  for (const s of strips) {
    if (!plain(s)) {
      const r = layRun(s);
      if (front.has(s)) (r.front = true), (r.low = lowOf(s));
      other.push(r);
      segOf.set(s, r);
      L = null;
      continue;
    }
    const n = s.side === 'n',
      f = front.has(s);
    if (
      L &&
      L.n === n &&
      L.lv === s.lv &&
      L.front === f &&
      (n ? L.y === s.y && L.x1 === s.x : L.x === s.x && L.y1 === s.y)
    ) {
      if (n) L.x1 += s.n;
      else L.y1 += s.n;
      L.end = s.end1;
      L.strips.push(s);
      continue;
    }
    lines.push(
      (L = {
        ...{ n, x: s.x, y: s.y, x1: s.x + (n ? s.n : 0), y1: s.y + (n ? 0 : s.n) },
        ...{ mitre: n && s.cap0 === 'mitre', end: s.end1, strips: [s], lv: s.lv, Q: projOf(s.lv), front: f },
      }),
    );
  }
  // a line along y takes the other half of the corner an n line's mitre starts at
  for (const l of lines) if (!l.n) l.mitre = lines.some(m => m.n && m.mitre && m.x === l.x && m.y === l.y);
  const laid = lines.map(layLine);
  laid.forEach(l => l.strips.forEach(s => segOf.set(s, l)));
  for (const l of laid) if (l.front) l.low = l.strips.map(lowOf).filter(Boolean);
  return { lines: laid, other };
}
function layLine(l) {
  const { n, x, y, x1, y1, mitre, Q } = l,
    face = (z0, z1) =>
      n
        ? [Q(x, y, z0), Q(x1, y, z0), Q(x1, y, z1), Q(x, y, z1)]
        : [Q(x, y, z0), Q(x, y1, z0), Q(x, y1, z1), Q(x, y, z1)];
  const cap = n
    ? [Q(mitre ? x - WT : x, y - WT, ZT), Q(x1, y - WT, ZT), Q(x1, y, ZT), Q(x, y, ZT)]
    : [Q(x - WT, mitre ? y - WT : y, ZT), Q(x, y, ZT), Q(x, y1, ZT), Q(x - WT, y1, ZT)];
  return {
    ...l,
    // the columns: of the line and its cap, of its cut end, of its snow
    cols: n ? [x - y - WT, x1 - y + WT] : [x - y1 - WT, x - y],
    endCols: n ? [x1 - y, x1 - y + WT] : [x - y1 - WT, x - y1],
    snowCols: n ? [x - y - WT, x1 - y] : [x - y1, x - y + WT],
    face: face(0, WALL),
    trim: face(WALL, WALL + 3),
    foot: face(0, 4),
    cap,
    endPts: n
      ? [Q(x1, y - WT, 0), Q(x1, y, 0), Q(x1, y, ZT), Q(x1, y - WT, ZT)]
      : [Q(x - WT, y1, 0), Q(x, y1, 0), Q(x, y1, ZT), Q(x - WT, y1, ZT)],
    snow: { d: 0, a: null, b: null },
  };
}
// snow d px deep on a line's cap (web/office-draw-winter.js snowOnWall), laid out again only when d changes
function snowOf(L, d) {
  const S = L.snow;
  if (S.d === d) return S;
  const { n, x, y, x1, y1, mitre, Q } = L,
    z = ZT;
  if (n) {
    const a0 = mitre ? x - WT : x;
    S.a = [Q(a0, y, z), Q(x1, y, z), Q(x1, y, z + d), Q(a0, y, z + d)];
    S.b = [Q(a0, y - WT, z + d), Q(x1, y - WT, z + d), Q(x1, y, z + d), Q(a0, y, z + d)];
  } else {
    S.a = [Q(x, y, z), Q(x, y1, z), Q(x, y1, z + d), Q(x, y, z + d)];
    S.b = [Q(x - WT, y, z + d), Q(x, y, z + d), Q(x, y1, z + d), Q(x - WT, y1, z + d)];
  }
  S.d = d;
  return S;
}
// a strip of another look: BuildArt.wallRun over it (in Q, its floor's projection), its columns, its foot (for hide)
function layRun(s) {
  const n = s.side === 'n',
    [x, y] = [s.x, s.y],
    x1 = n ? x + s.n : x,
    y1 = n ? y : y + s.n,
    Q = projOf(s.lv);
  return {
    kind: 'run',
    kept: null,
    s,
    Q,
    ...{ n, x, y, x1, y1 },
    cols: n ? [x - y - WT, x1 - y + WT] : [x - y1 - WT, x - y],
    foot: n ? [Q(x, y, 0), Q(x1, y, 0), Q(x1, y, 4), Q(x, y, 4)] : [Q(x, y, 0), Q(x, y1, 0), Q(x, y1, 4), Q(x, y, 4)],
  };
}

// The hung pieces and the doors, each with its columns and what draws it (edge: an edge key's x, y and side).
function hungOf(built) {
  const rank = d => (MOUNT_ORDER.includes(d) ? MOUNT_ORDER.indexOf(d) : MOUNT_ORDER.length);
  const hung = [],
    doors = [];
  built.items.forEach((p, doc) => {
    const { it, def } = p;
    if (it.hide || !it.at || def.layer !== 'mount') return;
    const piece = layHung(p, built);
    if (!piece) return;
    piece.doc = doc;
    piece.at0 = it.at;
    (def.id.startsWith('door.') ? doors : hung).push(piece);
  });
  hung.sort((a, b) => rank(a.d) - rank(b.d) || a.doc - b.doc);
  return { hung, doors };
}
function layHung(p, built) {
  const { it, def } = p,
    d = def.id,
    [x, y, side] = edge(it.at),
    n = side === 'n',
    // the point its art is laid out from along the edge (artU: u, or past it so the art is centred on its span
    // [u, u + its length), web/mount-side.js), its column
    u = artU(d, it.u || 0, side),
    px = n ? x + u : x,
    py = n ? y : y + u,
    c = px - py,
    // its wall's floor: the projection it is laid out in (projOf)
    Q = projOf(built.shell.edgeLv(x, y, side));
  if (d === 'wall.window' || d === 'clock' || d === 'wall.decor') {
    const o = painted(p, built.byId, undefined, built.shell);
    if (!o) return null;
    const cols =
      d === 'clock'
        ? [c - 0.6, c + 0.6]
        : d === 'wall.decor'
          ? n
            ? [c, c + 5]
            : [c - 5, c]
          : n
            ? [c + 0.2, c + 2.8]
            : [c - 2.8, c - 0.2];
    return { d, kind: 'painted', o, cols };
  }
  if (d === 'wall.window-wide') return { d, kind: 'wide', at: it.at, Q, n: 4, cols: n ? [c, c + 4] : [c - 4, c] };
  if (d === 'wall.window-small') return { d, kind: 'wide', at: it.at, Q, n: 1, cols: n ? [c, c + 1] : [c - 1, c] };
  if (d === 'usage-board') {
    const w = OD.BW / TW,
      at = n ? Q(px + 4.9 - w, py, 50) : Q(px, py + 4.9, 50),
      b = n ? c + 4.9 - w : c - 4.9;
    return { d, kind: 'board', at, dir: n ? 'back' : 'left', cols: [b, b + M + w - 0.2] };
  }
  if (d === 'wall.ledges') return { d, kind: 'ledges', list: ledgesOf(Q, x, y, side, u), cols: null };
  if (d === 'wall.books') return { d, kind: 'books', books: booksOf(Q, x, y, side, u), cols: null };
  if (d === 'door.exit') {
    // the kit stands half the door's length (its def's size along the wall) back from its edge (web/decor-wall.js
    // draws the leaf off the kit: today's 1.5, OFFICE_PLACES.exitLeaf)
    const L = def.size[1] / 2,
      [kx, ky] = n ? [px - L, py] : [px, py - L],
      k = kx - ky;
    return {
      d,
      kind: 'exit',
      n,
      at: Q(kx, ky),
      kit: null,
      ctx: null,
      cols: n ? [k + 0.5, k + 2.4] : [k - 2.4, k - 0.5],
    };
  }
  if (d === 'door.plain' || d === 'door.glass')
    return { d, kind: 'door', at: it.at, Q, style: d.slice(5), cols: n ? [x - y, x - y + 1] : [x - y - 1, x - y] };
  // a hung piece of a later definition: its painter, over its footprint's length
  const o = painted(p, built.byId, undefined, built.shell),
    len = n ? def.size[0] : def.size[1];
  return o ? { d, kind: 'painted', o, cols: n ? [c, c + len] : [c - len, c] } : null;
}

// The plan of a Built, made once (again only if the scene's projection moved: OX, OY, FLOOR_Z).
const PLANS = new WeakMap();
function plan(built) {
  let p = PLANS.get(built);
  if (p && p.ox === OX && p.oy === OY && p.fz === FLOOR_Z) return p;
  const segOf = new Map(),
    front = ShellCut.fronts(built);
  p = { ox: OX, oy: OY, fz: FLOOR_Z, ...linesOf(built.shell.strips, segOf, front), ...hungOf(built), floor: null };
  Object.assign(p, setsOf(p, segOf));
  // what hangs on a front wall: not drawn cut; a door there: its sill
  for (const pc of [...p.hung, ...p.doors]) pc.front = !!(pc.seg && pc.seg.front);
  for (const pc of p.doors)
    if (pc.front) {
      const [x, y, side] = edge(pc.at0);
      pc.sill = { kind: 'sill', kept: null, at: pc.at0, Q: projOf(built.shell.edgeLv(x, y, side)), cols: pc.cols };
      pc.sill.style = pc.kind === 'door' ? pc.style : 'plain';
    }
  p.floor = floorPlan(built, p);
  DrawCull.shell(p, ZT);
  PLANS.set(built, p);
  return p;
}

// ---- drawing ----
// The usage board's numbers, filled in place each frame (today's: a plan's limits, minutes to their resets).
const BOARD = { h5: null, d7: null, r5: 0, r7: 0, variant: 'led', night: false };
const NO_USAGE = Object.freeze([]);
const minutesTo = r => (r ? Math.max(0, ((typeof r === 'number' ? r : Date.parse(r)) - Date.now()) / 60000) : 0);
function board(G, host, piece) {
  if (!OD.drawUsageBoard || host.noUsage || !(host.usagePlan === undefined || host.usagePlan === true)) return;
  if (!on(piece.cols[0], piece.cols[1])) return;
  const u = host.usage || NO_USAGE;
  let h5 = null,
    d7 = null;
  for (let i = 0; i < u.length; i++)
    if (u[i].kind === 'five_hour' && !h5) h5 = u[i];
    else if (u[i].kind === 'seven_day' && !d7) d7 = u[i];
  BOARD.h5 = h5 && h5.pct != null ? h5.pct / 100 : null;
  BOARD.d7 = d7 && d7.pct != null ? d7.pct / 100 : null;
  BOARD.r5 = minutesTo(h5 && h5.resets);
  BOARD.r7 = minutesTo(d7 && d7.resets);
  BOARD.night = Light.night(G.df);
  // (its numbers as one number for the key: the two shares in tenths of a percent, the minutes left)
  const n =
    ((BOARD.h5 === null ? -1 : Math.round(BOARD.h5 * 1000)) * 2003 +
      (BOARD.d7 === null ? -1 : Math.round(BOARD.d7 * 1000))) *
      1e7 +
    Math.floor(BOARD.r5) * 20011 +
    Math.floor(BOARD.r7);
  kept(G, host, piece, stateOf(G, piece), n);
}
// The art of a hung piece or another look's wall run, kept as its calls (web/draw-list.js) per strip band and state:
// the decor kit and BuildArt make arrays, closures and colour strings as they draw, so each drawing is recorded once
// and replayed until what it is drawn from changes (EPOCH: the theme, the light, the look, the snow, the scale; the
// piece's own state: a window's clouds and stars, the EXIT sign's blink, the usage board's numbers and blink).
const REC = DrawList.recorder(),
  RG = {};
let EPOCH = 0;
// how many lists were recorded (tests)
const STATS = { records: 0, df: NaN, keptDf: NaN, mismatch: 0 };
const SEEN = { wl: null, wr: null, trim: null, stroke: null, fa: null, df: NaN, look: null, snow: NaN, k: NaN };
// The theme and the light the walls are drawn in, kept pictures and live lines alike (strip): G's own, but at dusk
// and dawn (the frame's theme of a light between night and day, which steps every minute) one quantized df,
// Light.step's (a twentieth, never across a threshold the scene reads: a window kept as night is drawn as night), and
// its theme, so the kept ones are drawn again when that steps, not each minute (GĐ5 D15, Task 14 fix round 1).
// One object, filled per call; STATS.df the df the walls were last drawn in, STATS.keptDf the last recorded list's.
const LIT = { th: null, df: 1 };
function lightOf(G) {
  const df = G.df;
  if (df > 0 && df < 1 && G.th && G.th._day === df) {
    const v = Light.step(df);
    (LIT.th = themeAt20(Math.round(v * 20))), (LIT.df = v);
  } else (LIT.th = G.th), (LIT.df = df);
  return LIT;
}
function epoch(G, host) {
  // (the snow as the art reads it: its depth, which steps at three tenths of the cover, not the cover itself, which
  // changes every frame while snow builds or melts)
  const th = G.th,
    snow = SnowLogic.depth(host.snowShown || 0),
    S = SEEN;
  if (
    S.wl !== th.wl ||
    S.wr !== th.wr ||
    S.trim !== th.trim ||
    S.stroke !== th.stroke ||
    S.fa !== th.fa ||
    S.df !== G.df ||
    S.look !== G.look ||
    S.snow !== snow ||
    S.k !== host.k
  ) {
    (S.wl = th.wl), (S.wr = th.wr), (S.trim = th.trim), (S.stroke = th.stroke), (S.fa = th.fa);
    (S.df = G.df), (S.look = G.look), (S.snow = snow), (S.k = host.k);
    EPOCH++;
  }
}
// what a piece's picture turns on besides EPOCH and the band, as a number (-1: drawn as it is every frame)
function stateOf(G, piece) {
  const t = G.t;
  if (piece.kind === 'painted')
    return piece.d === 'wall.window'
      ? Light.night(G.df)
        ? 100 + (Math.floor(t * 1.3) % 4) * 5 + (Math.floor(t * 0.5) % 5)
        : Math.floor((t * 3) % 44)
      : -1;
  if (piece.kind === 'exit') return Math.floor(t * 4) % 2;
  if (piece.kind === 'board') {
    // the board's blinks (web/decor-boards.js boardLED), each only while it shows: the lamp at a limit (3 Hz), a full
    // bar (2.5 Hz), the last lit segment of a bar at 90–99 % (4 Hz); and the night
    const h5 = BOARD.h5,
      d7 = BOARD.d7,
      worst = Math.max(h5 || 0, d7 || 0),
      near = (h5 !== null && h5 >= 0.9 && h5 < 1) || (d7 !== null && d7 >= 0.9 && d7 < 1);
    return (
      (worst >= 1 ? Math.floor(t * 3) % 2 : 0) +
      2 * (worst >= 1 ? Math.floor(t * 2.5) % 2 : 0) +
      4 * (near ? Math.floor(t * 4) % 2 : 0) +
      8 * (BOARD.night ? 1 : 0)
    );
  }
  return 0;
}
// draws piece (or a wall run r) on G, recorded or replayed; extra: a further part of its key (the board's numbers).
// Recorded whole (the wall pens' band open: WALL_BAND), so one list serves every strip it is drawn in, the strip's
// clip cutting it there.
function kept(G, host, piece, state, extra) {
  const list = listOf(G, host, piece, state, extra);
  // (on the large island, from an image of the list: web/draw-sprite.js)
  if (!SPRITES || !DrawSprite.draw(G.ctx, piece, list, WALL_BAND.k, WALL_BAND.xa, WALL_BAND.xb))
    DrawList.replay(G.ctx, list, WALL_BAND.xa, WALL_BAND.xb, WALL_BAND.k);
}
// piece's list at (EPOCH, state, extra), recorded the first time
function listOf(G, host, piece, state, extra) {
  const c = piece.kept || (piece.kept = DrawList.cache(64));
  let list = c.get(EPOCH, state, extra, 0, 0, 0);
  if (!list) {
    STATS.records++;
    list = [];
    const xa = WALL_BAND.xa,
      xb = WALL_BAND.xb;
    WALL_BAND.xa = -Infinity;
    WALL_BAND.xb = Infinity;
    Object.assign(RG, G);
    STATS.keptDf = RG.df;
    // (a window's list keyed as night, or as day, drawn so: Light.step keeps the walls' df on the night's side; its
    // still parts, 1 and 3 on the large island, are keyed 1 by night, its moving part and a whole pane 100 and up)
    const night = piece.part === 1 || piece.part === 3 ? state === 1 : state >= 100;
    if (piece.d === 'wall.window' && night !== Light.night(RG.df)) STATS.mismatch++;
    RG.ctx = REC.start(list, G.ctx);
    WINDOW_PART.now = piece.part || 0;
    try {
      art(RG, host, piece);
    } finally {
      WALL_BAND.xa = xa;
      WALL_BAND.xb = xb;
      WINDOW_PART.now = 0;
    }
    c.put(list, EPOCH, state, extra, 0, 0, 0);
  }
  return list;
}
// A window on the large island (GĐ4b Task 9, M2): what moves on its pane (the clouds; the stars and the lit windows)
// steps every third of a second or so, and an image drawn again at each step was a new image about every frame. So
// it is three pieces (web/decor-wall.js WINDOW_PART): the mount and the pane's still sky, and what stands still over
// the pane with the sill and the pot plant, each an image by day or by night; between them what moves, a few dozen
// calls replayed from its kept list. The parts are made the first time (nothing per frame).
const PART_KEYS = { kept: null, spr: null };
// (made apart: its closure over the piece would make a context at every call, every frame)
const partsOf = piece => [1, 2, 3].map(part => ({ ...piece, ...PART_KEYS, parts: null, part }));
function windowParts(G, host, piece, state) {
  const p = piece.parts || (piece.parts = partsOf(piece));
  const night = state >= 100 ? 1 : 0;
  kept(G, host, p[0], night, 0);
  DrawList.replay(G.ctx, listOf(G, host, p[1], state, 0), WALL_BAND.xa, WALL_BAND.xb, WALL_BAND.k);
  kept(G, host, p[2], night, 0);
}
function art(G, host, piece) {
  const { ctx, th } = G;
  if (piece.kind === 'painted') piece.o.draw(G, host);
  else if (piece.kind === 'board') OD.drawUsageBoard(ctx, piece.at[0], piece.at[1], BOARD, G.t, piece.dir);
  else if (piece.kind === 'wide') BuildArt.window(ctx, piece.Q, piece.at, piece.n, th);
  else if (piece.kind === 'door') BuildArt.door(ctx, piece.Q, piece.at, piece.style, th);
  else if (piece.kind === 'sill') BuildArt.sill(ctx, piece.Q, piece.at, piece.style, th);
  else if (piece.kind === 'exit') {
    // the kit made once per canvas (OfficeDecor.makeKit at today's point: kept, so not the canvas's one kit)
    if (piece.ctx !== ctx) (piece.ctx = ctx), (piece.kit = OD.makeKit(ctx, piece.at[0], piece.at[1]));
    (piece.n ? doorBack : OD.F.door)(piece.kit, G.t);
  } else if (piece.kind === 'run') {
    RUN_O.c = piece.s.c;
    RUN_O.snow = host.snowShown || 0;
    BuildArt.wallRun(ctx, piece.Q, piece.s.key, piece.s.n, piece.s.k, piece.s.st, th, RUN_O);
  }
}
function hungPiece(G, host, piece) {
  const { ctx, th } = G;
  if ((piece.cols && !on(piece.cols[0], piece.cols[1])) || (VIEW && piece.vb && !DrawCull.sees(VIEW, piece.vb, 0)))
    return;
  if (piece.kind === 'ledges') return drawLedges(ctx, piece.list, on);
  if (piece.kind === 'books') return drawBooks(ctx, piece.books, th, on);
  if (piece.kind === 'board') return board(G, host, piece);
  const state = stateOf(G, piece);
  if (state < 0) piece.o.draw(G, host);
  else if (SPRITES && piece.d === 'wall.window') windowParts(G, host, piece, state);
  else kept(G, host, piece, state, 0);
}

const RUN_O = { c: 0, snow: 0 },
  VC = new Float64Array(2);
function pieces(G, plan, host, hide) {
  // (plan: the set the strip draws, setsOf)
  const { ctx, th } = G,
    L = plan.lines,
    line = th.stroke;
  if (hide) {
    for (let i1 = 0; i1 < L.length; i1++) {
      const l = L[i1];
      if (onv(l, l.cols)) fill(ctx, l.foot, th.trim, line);
    }
    for (let i2 = 0; i2 < plan.other.length; i2++) {
      const r = plan.other[i2];
      if (onv(r, r.cols)) fill(ctx, r.foot, th.trim, line);
    }
  } else {
    for (let i3 = 0; i3 < L.length; i3++) {
      const l = L[i3];
      if (!cut(l) && onv(l, l.cols)) fill(ctx, l.face, l.n ? th.wr : th.wl, line);
    }
    for (let i4 = 0; i4 < L.length; i4++) {
      const l = L[i4];
      if (!cut(l) && onv(l, l.cols)) fill(ctx, l.trim, th.trim, line);
    }
    for (let i5 = 0; i5 < L.length; i5++) {
      const l = L[i5];
      if (!cut(l) && onv(l, l.cols)) fill(ctx, l.foot, th.trim, line);
    }
    for (let i6 = 0; i6 < L.length; i6++) {
      const l = L[i6];
      if (!cut(l) && onv(l, l.cols)) fill(ctx, l.cap, shadeOf(th.trim, 18), null);
    }
    for (let i7 = 0; i7 < L.length; i7++) {
      const l = L[i7];
      if (l.end && !cut(l) && onv(l, l.endCols))
        fill(ctx, l.endPts, l.n ? shadeOf(th.wr, -34) : shadeOf(th.wl, -20), null);
    }
    // a front line cut: its low walls, as another look's runs are drawn
    if (CUT)
      for (let j = 0; j < L.length; j++) {
        const l = L[j];
        if (!l.front || !on(l.cols[0], l.cols[1])) continue;
        for (let k = 0; k < l.low.length; k++)
          if (on(l.low[k].cols[0], l.low[k].cols[1])) kept(G, host, l.low[k], 0, 0);
      }
    const depth = SnowLogic.depth(host.snowShown || 0);
    if (depth) {
      const T = snowTones(G.df);
      for (let i8 = 0; i8 < L.length; i8++) {
        const l = L[i8];
        if (!cut(l) && onv(l, l.snowCols)) {
          const S = snowOf(l, depth + 1);
          fill(ctx, S.a, l.n ? T.base : T.shade, null);
          fill(ctx, S.b, T.lit, null);
        }
      }
    }
    for (let i9 = 0; i9 < plan.other.length; i9++) {
      const r = plan.other[i9],
        w = cut(r) ? r.low : r;
      if (w && onv(r, r.cols)) kept(G, host, w, 0, 0);
    }
    host.xmasWallLights(G, Math.max(B0 - M, VC[0]), Math.min(B1 + M, VC[1]));
  }
  for (let i10 = 0; i10 < plan.hung.length; i10++) {
    const piece = plan.hung[i10];
    if (!cut(piece)) hungPiece(G, host, piece);
  }
  if (!hide) host.dressWalls(G, Math.max(B0 - M, VC[0]), Math.min(B1 + M, VC[1]));
  for (let i11 = 0; i11 < plan.doors.length; i11++) {
    const piece = plan.doors[i11];
    if (!cut(piece)) hungPiece(G, host, piece);
    else if (on(piece.sill.cols[0], piece.sill.cols[1])) kept(G, host, piece.sill, 0, 0);
  }
}

function strip(G, s, o) {
  const p = plan(o.built),
    { ctx } = G,
    k = o.host.k,
    cv = ctx.canvas,
    c0 = o.band[0],
    c1 = o.band[1],
    xa = c0 === -Infinity ? -1 : Math.round((OX + c0 * TW) * k),
    xb = c1 === Infinity ? cv.width + 1 : Math.round((OX + c1 * TW) * k);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.beginPath();
  ctx.rect(xa, -1, xb - xa, cv.height + 2);
  ctx.clip();
  ctx.setTransform(k, 0, 0, k, 0, 0);
  // the wall pens and the strings leave out what the clip drops
  WALL_BAND.k = k;
  WALL_BAND.xa = xa;
  WALL_BAND.xb = xb;
  B0 = c0;
  B1 = c1;
  CUT = !!o.cut;
  SPRITES = DrawSprite.on(o.built);
  VIEW = o.view || null;
  // the view's columns (the look's lights and dressing: by columns), ±Infinity with none
  VC[0] = VIEW ? (VIEW[0] - OX) / TW - 1 : -Infinity;
  VC[1] = VIEW ? (VIEW[2] - OX) / TW + 1 : Infinity;
  // (at dusk the walls in one quantized light and its theme, kept pictures and live lines alike: lightOf)
  const th = G.th,
    df = G.df,
    L = lightOf(G);
  (G.th = L.th), (G.df = L.df);
  STATS.df = L.df;
  try {
    epoch(G, o.host);
    pieces(G, (s && p.sets.get(s)) || p.all, o.host, o.hide);
  } finally {
    (G.th = th), (G.df = df);
  }
  WALL_BAND.xa = -Infinity;
  WALL_BAND.xb = Infinity;
  VIEW = null;
  ctx.restore();
}
const bake = (ctx, P, built, th, look, df, snow) => bakeOf(ctx, P, built, plan(built).floor, th, look, df, snow);
const overlay = (G, built, own, depts, box, vis) => overlayOf(G, plan(built).floor, own, depts, box, G.lined, vis);
function rim(G, r) {
  if (!G.bake || !G.built || !r || !r.length) return;
  rimOf(G, plan(G.built).floor, r, G.bake, G.k, G.own, G.depts, G.lined);
}

export const ShellPaint = { strip, bake, overlay, rim, plan, setsOf, MOUNT_ORDER, STATS };

// The office's side: the frame's calls into ShellPaint. Each office keeps one o for strip(), filled per call.
mixin(
  ClaudeOffice,
  class {
    // what the shell of the scene now is drawn from: its Built, or the view SceneLayout makes of a scene from elsewhere
    shellBuilt() {
      const w = this.walkState;
      return w ? SceneLayout.paintOf(w.of) : null;
    }
    // a strip of the walls (s: its strip, null for an end), its columns c0..c1
    shellStrip(G, s, c0, c1) {
      const built = G.built || this.shellBuilt();
      if (!built) return;
      const o =
        this.shellO || (this.shellO = { band: [0, 0], hide: false, cut: false, host: this, built: null, view: null });
      o.view = this.cullView || null;
      o.band[0] = c0;
      o.band[1] = c1;
      o.hide = !!(this.building && this.edit && this.edit.view.hideWalls);
      o.cut = !this.building;
      G.cut = o.cut; // (the floor's overlay: a cut window's light, web/shell-paint-floor.js)
      o.built = built;
      ShellPaint.strip(G, s, o);
    }
    // The flat pass's shell (web/office-draw.js): what lies on the floor this frame, then the walls' ends a block
    // stands at (the office's back wall's, under the restroom's).
    shellFlat(G) {
      if (!G.built) return;
      G.cut = !this.building;
      ShellPaint.overlay(G, G.built, G.own, this.depts, null, this.viewCells());
      const ends = this.walkState.S.ends;
      for (let i = 0; i < ends.length; i++) this.shellStrip(G, null, ends[i][0], ends[i][1]);
    }
  },
);
