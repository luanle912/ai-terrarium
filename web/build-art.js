// The art of the build parts (docs/specs/2026-11-20-island-builder-design.md §4.3): floors, walls, doors, windows and
// stairs, on any cell or cell edge, in any projection P(x, y, z) → [sx, sy]. The defaults are today's office, call for
// call (tests/build-art.test.mjs reads the lines of web/office-draw.js that draw it and compares): a wood-light floor
// is its floor's first pass, a white wall its outer walls, a flight of stairs drawOfficeStairs. Phase 0 shows them on
// /assets only (web/assets-cat-build.js); the game draws its office its own way until phase 3.
// They run every frame: polygons and 1 px rectangles, no gradients, filters, shadows or canvases of their own.
//   edge  'x,y,n' the north edge of cell (x, y): the line y from x to x + 1, a run of n going on along +x;
//         'x,y,w' its west edge: the line x from y to y + 1, a run going on along +y
//   th    the office theme of the moment (office-scene.js THEMES, lerpTheme): fa, fb, wl, wr, trim, stroke, _day (the
//         daylight, 0 night .. 1 day; 1 when missing)
//   o     optional: c the colour's place on the style's axis (Catalog.FLOOR_COLORS / WALL_COLORS; 0 the style's own,
//         for wood-light and white the theme's own, for tile and wood-dark absent or 0 today's pantry: its kitchen
//         tiles, the look's 'floor.pantry' painter o.tile (x, y, df) -> colour, the everyday checker without one, and
//         its warm planks), snow the snow lying (0..1, as env.snow), n a flight's width
import { Catalog } from './catalog.js';
import { IslandLand } from './island-land.js';
import { night } from './island-art.js';
import { Light } from './light.js';
import { SnowLogic } from './snow-logic.js';
import { mix, shade } from './decor-kit.js';
import { ItemPaint } from './item-paint.js';
import { lerpHex } from './office-themes.js';

// Today's measures (office-scene.js WALL, FLOOR_Z; office-draw.js WT): the wall's height, the floor's height over the
// lawn, how thick a wall is (its cap and cut ends show).
const WALL_Z = 56,
  FLOOR_Z = 8,
  WT = 0.35;
// How high each kind of wall stands (its trim and cap go 3 px higher).
const KIND_Z = { wall: WALL_Z, low: 22, planter: 12 };
const NONE = {};

// office-util.js officeG's poly, its outline given: the corners rounded to whole pixels, filled, then outlined.
function poly(ctx, pts, fill, stroke) {
  ctx.beginPath();
  pts.forEach((p, i) =>
    i ? ctx.lineTo(Math.round(p[0]), Math.round(p[1])) : ctx.moveTo(Math.round(p[0]), Math.round(p[1])),
  );
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
function dot(ctx, p, w, h, col) {
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(p[0]), Math.round(p[1]), w, h);
}
const dayOf = th => (th._day != null ? th._day : 1);
// A day colour under the light: toward the night's ink as it gets dark, as the theme goes from day to night. Kept per
// colour and twentieth of the light, so a frame makes no new strings.
const TONES = new Map();
function lit(c, df) {
  const b = Math.round(df * 20),
    k = c + b;
  let v = TONES.get(k);
  if (!v) TONES.set(k, (v = mix(mix(c, '#141a29', 0.82), c, b / 20)));
  return v;
}
// The snow's colours under the light (as office-draw-winter.js snowTones).
const SNOW = new Map();
function snowTones(df) {
  const b = Math.round(df * 10);
  let t = SNOW.get(b);
  if (!t) {
    const S = c => SnowLogic.night(c, b / 10),
      { PAL } = SnowLogic;
    SNOW.set(b, (t = { lit: S(PAL.lit), base: S(PAL.base), shade: S(PAL.shade) }));
  }
  return t;
}
// An edge as { x, y, s }, kept per address.
const EDGES = new Map();
function edgeOf(e) {
  let v = EDGES.get(e);
  if (!v) {
    const [x, y, s] = e.split(',');
    if (s !== 'n' && s !== 'w') throw new Error('BuildArt: bad edge ' + e);
    EDGES.set(e, (v = { x: +x, y: +y, s }));
  }
  return v;
}
// P along an edge: u along the run, v across it (negative behind the wall), z up.
const alongOf = (P, e) => (e.s === 'n' ? (u, v, z) => P(e.x + u, e.y + v, z) : (u, v, z) => P(e.x + v, e.y + u, z));

// ---- floors ----
// Today's pantry (GĐ2's floor painter's pantry branch, tests/fixtures/gd2-shell/office-draw-floor.js): the everyday
// look's checker tiles (office-draw-festive.js 'floor.pantry' 'checker'), and the warm planks, each by the day's light.
const checker = (x, y, df) => ((x + y) % 2 ? lerpHex('#2e2d3a', '#ebe7dd', df) : lerpHex('#282734', '#dfdace', df));
const plank = (y, df) => (y % 2 ? lerpHex('#3a2d2b', '#c99862', df) : lerpHex('#332725', '#c18f59', df));
const hash2 = (x, y) => (((x * 73856093) ^ (y * 19349663)) >>> 0) % 97;
// One cell of floor. wood-light: today's boards (the light and dark checker, the day's grain line, the night's specks);
// wood-dark: planks with a staggered joint; tile: grouted tiles; carpet: a flat pile with a few flecks; concrete:
// slabs with a joint every two cells. Tile and wood-dark of no colour: today's pantry (header).
function floorTile(ctx, P, x, y, style, th, o = NONE) {
  const df = dayOf(th),
    c = o.c || 0,
    line = th.stroke ? '#dfe5ef' : null,
    cell = [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)];
  if (!c && style === 'tile') return poly(ctx, cell, (o.tile || checker)(x, y, df), line);
  if (!c && style === 'wood-dark') {
    const col = plank(y, df),
      sm = shade(col, -16),
      jx = x + (y % 2 ? 0.3 : 0.7);
    poly(ctx, cell, col, line);
    poly(ctx, [P(x, y + 0.5), P(x + 1, y + 0.5), P(x + 1, y + 0.53), P(x, y + 0.53)], sm, null);
    return poly(ctx, [P(jx, y), P(jx + 0.03, y), P(jx + 0.03, y + 0.5), P(jx, y + 0.5)], sm, null);
  }
  let fa = th.fa,
    fb = th.fb;
  if (style !== 'wood-light' || c) {
    const cols = Catalog.FLOOR_COLORS[style];
    if (!cols) throw new Error('BuildArt: no floor style ' + style);
    fa = lit(cols[c] || cols[0], df);
    fb = shade(fa, -7);
  }
  if (style === 'wood-light') {
    poly(ctx, cell, (x + y) % 2 ? fa : fb, line);
    if (Light.grain(df)) {
      ctx.globalAlpha = df;
      poly(ctx, [P(x, y + 0.5), P(x + 1, y + 0.5), P(x + 1, y + 0.52), P(x, y + 0.52)], shade(fa, -18), null);
      ctx.globalAlpha = 1;
    }
    if (Light.specks(df) && (x * 7 + y * 3) % 5 === 0) {
      ctx.globalAlpha = 1 - df;
      dot(ctx, P(x + 0.5, y + 0.5), 1, 1, shade(fa, 14));
      ctx.globalAlpha = 1;
    }
  } else if (style === 'wood-dark') {
    const col = y % 2 ? fa : fb,
      sm = shade(col, -16),
      jx = x + (y % 2 ? 0.3 : 0.7);
    poly(ctx, cell, col, line);
    poly(ctx, [P(x, y + 0.5), P(x + 1, y + 0.5), P(x + 1, y + 0.53), P(x, y + 0.53)], sm, null);
    poly(ctx, [P(jx, y), P(jx + 0.03, y), P(jx + 0.03, y + 0.5), P(jx, y + 0.5)], sm, null);
  } else if (style === 'tile') {
    const grout = shade(fa, 16);
    poly(ctx, cell, (x + y) % 2 ? fa : fb, line);
    poly(ctx, [P(x, y), P(x + 1, y), P(x + 1, y + 0.04), P(x, y + 0.04)], grout, null);
    poly(ctx, [P(x, y), P(x + 0.04, y), P(x + 0.04, y + 1), P(x, y + 1)], grout, null);
  } else if (style === 'concrete') {
    poly(ctx, cell, fa, line);
    const joint = shade(fa, -14);
    if (x % 2 === 0) poly(ctx, [P(x, y), P(x + 0.03, y), P(x + 0.03, y + 1), P(x, y + 1)], joint, null);
    if (y % 2 === 0) poly(ctx, [P(x, y), P(x + 1, y), P(x + 1, y + 0.03), P(x, y + 0.03)], joint, null);
    if (hash2(x, y) % 4 === 0) dot(ctx, P(x + 0.35, y + 0.6), 1, 1, shade(fa, -10));
  } else {
    // carpet: grey or blue
    poly(ctx, cell, fa, line);
    const h = hash2(x, y);
    dot(ctx, P(x + 0.2 + (h % 5) * 0.12, y + 0.3), 1, 1, shade(fa, 12));
    dot(ctx, P(x + 0.7 - (h % 3) * 0.15, y + 0.75), 1, 1, shade(fa, -12));
  }
}

// ---- paths ----
// One cell of a user's path of tiles (layout paths, k 'tiles'; Catalog.PATH_STYLES), lying on the ground at P's level
// (the island's bake, web/shell-paint-bake.js): stone flags with a joint, gravel with a few pebbles, a boardwalk's
// planks. Under the light as the floors' own colours; snow (o.snow) lies on it as on the lawn's edge.
const PATH_COLORS = { stone: '#b9b2a3', gravel: '#c9bfa6', wood: '#a8734a' };
function pathTile(ctx, P, x, y, style, th, o = NONE) {
  const df = dayOf(th),
    base = lit(PATH_COLORS[style] || PATH_COLORS.stone, df),
    col = (x + y) % 2 ? base : shade(base, -6),
    cell = [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)];
  poly(ctx, cell, col, null);
  const h = hash2(x, y);
  if (style === 'gravel') {
    for (let k = 0; k < 3; k++)
      dot(ctx, P(x + 0.2 + ((h + k * 31) % 7) * 0.09, y + 0.2 + ((h + k * 17) % 5) * 0.14), 1, 1, shade(base, -18));
  } else if (style === 'wood') {
    const j = shade(base, -22);
    for (const v of [0.33, 0.66])
      poly(ctx, [P(x, y + v), P(x + 1, y + v), P(x + 1, y + v + 0.03), P(x, y + v + 0.03)], j, null);
  } else {
    const j = shade(base, -16),
      u = 0.35 + (h % 4) * 0.1;
    poly(ctx, [P(x + u, y), P(x + u + 0.03, y), P(x + u + 0.03, y + 1), P(x + u, y + 1)], j, null);
    poly(ctx, [P(x, y), P(x + 1, y), P(x + 1, y + 0.03), P(x, y + 0.03)], j, null);
  }
  const d = SnowLogic.depth(o.snow || 0);
  if (d) {
    ctx.globalAlpha = Math.min(1, 0.3 + d * 0.15);
    poly(ctx, cell, snowTones(df).lit, null);
    ctx.globalAlpha = 1;
  }
}

// ---- walls ----
// A wall's colours: face (the run's own side: the back wall's along x, the left wall's lit side along y), trim.
function wallColours(e, style, th, c, df) {
  if (style === 'white' && !c) return [e.s === 'n' ? th.wr : th.wl, th.trim];
  const cols = Catalog.WALL_COLORS[style];
  if (!cols) throw new Error('BuildArt: no wall style ' + style);
  const base = lit(cols[c] || cols[0], df);
  return [e.s === 'n' ? base : shade(base, 9), lit(shade(cols[c] || cols[0], style === 'glass' ? -70 : -29), df)];
}
// The shell of a run, as office-draw.js draws the outer walls: its face, the trim along its top and its foot, the cap
// (mitred at the start so two runs meet in a corner), the cut end toward the viewer. The cap is `capCol` (soil for a
// planter) and the face is see-through for glass.
function shell(ctx, Q, e, n, h, face, trim, capCol, line, glass) {
  if (glass) ctx.globalAlpha = 0.38;
  poly(ctx, [Q(0, 0, 0), Q(n, 0, 0), Q(n, 0, h), Q(0, 0, h)], face, line);
  if (glass) ctx.globalAlpha = 1;
  poly(ctx, [Q(0, 0, h), Q(n, 0, h), Q(n, 0, h + 3), Q(0, 0, h + 3)], trim, line);
  poly(ctx, [Q(0, 0, 0), Q(n, 0, 0), Q(n, 0, 4), Q(0, 0, 4)], trim, line);
  const z = h + 3;
  if (e.s === 'n') poly(ctx, [Q(-WT, -WT, z), Q(n, -WT, z), Q(n, 0, z), Q(0, 0, z)], capCol, null);
  else poly(ctx, [Q(-WT, -WT, z), Q(0, 0, z), Q(n, 0, z), Q(n, -WT, z)], capCol, null);
  poly(ctx, [Q(n, -WT, 0), Q(n, 0, 0), Q(n, 0, z), Q(n, -WT, z)], shade(face, e.s === 'n' ? -34 : -20), null);
}
// What each style lays on the face between the foot's trim (4 px) and the top's (h).
function brick(ctx, Q, n, h, face) {
  const mortar = shade(face, 26);
  for (let z = 10, k = 0; z < h; z += 6, k++) {
    poly(ctx, [Q(0, 0, z), Q(n, 0, z), Q(n, 0, z + 1), Q(0, 0, z + 1)], mortar, null);
    for (let u = k % 2 ? 0.5 : 0; u < n; u += 1) if (u > 0) dot(ctx, Q(u, 0, z + 6), 1, 5, mortar);
  }
}
function boards(ctx, Q, n, h, face) {
  const seam = shade(face, -20);
  for (let z = 11; z < h; z += 7) poly(ctx, [Q(0, 0, z), Q(n, 0, z), Q(n, 0, z + 1), Q(0, 0, z + 1)], seam, null);
}
function mullions(ctx, Q, n, h, trim) {
  for (let u = 1; u < n; u++)
    poly(ctx, [Q(u - 0.03, 0, 4), Q(u + 0.03, 0, 4), Q(u + 0.03, 0, h), Q(u - 0.03, 0, h)], trim);
  ctx.globalAlpha = 0.5;
  for (let u = 0; u < n; u++) dot(ctx, Q(u + 0.25, 0, h - 6), 2, 1, '#ffffff');
  ctx.globalAlpha = 1;
}
// Leaves along the top of a planter: two tufts a cell, their place from the cell.
function leaves(ctx, Q, e, n, z, df) {
  const a = lit('#3f9a5a', df),
    b = lit('#2e7d4a', df);
  for (let u = 0; u < n; u++) {
    const h = hash2(e.x + (e.s === 'n' ? u : 0), e.y + (e.s === 'w' ? u : 0));
    for (let k = 0; k < 2; k++) {
      const p = Q(u + 0.25 + k * 0.5, -WT / 2, z),
        t = 4 + ((h >> k) % 3);
      dot(ctx, [p[0] - 3, p[1] - t], 6, t, k ? b : a);
      dot(ctx, [p[0] - 1, p[1] - t - 2], 3, 2, a);
    }
  }
}
// Snow on the cap, as office-draw-winter.js snowOnWall lays it.
function snowCap(ctx, Q, e, n, z, d, T) {
  if (e.s === 'n') {
    poly(ctx, [Q(-WT, 0, z), Q(n, 0, z), Q(n, 0, z + d), Q(-WT, 0, z + d)], T.base, null);
    poly(ctx, [Q(-WT, -WT, z + d), Q(n, -WT, z + d), Q(n, 0, z + d), Q(-WT, 0, z + d)], T.lit, null);
  } else {
    poly(ctx, [Q(0, 0, z), Q(n, 0, z), Q(n, 0, z + d), Q(0, 0, z + d)], T.shade, null);
    poly(ctx, [Q(0, -WT, z + d), Q(0, 0, z + d), Q(n, 0, z + d), Q(n, -WT, z + d)], T.lit, null);
  }
}
// A straight run of n edges from `edge` on: kind wall (full height), low (a partition) or planter (a box of plants).
function wallRun(ctx, P, edge, n, kind, style, th, o = NONE) {
  const e = edgeOf(edge),
    Q = alongOf(P, e),
    df = dayOf(th),
    h = KIND_Z[kind],
    glass = style === 'glass';
  if (!h) throw new Error('BuildArt: no wall kind ' + kind);
  const [face, trim] = wallColours(e, style, th, o.c || 0, df),
    line = th.stroke,
    cap = kind === 'planter' ? lit('#5c4330', df) : shade(trim, 18);
  shell(ctx, Q, e, n, h, face, trim, cap, line, glass);
  if (style === 'brick') brick(ctx, Q, n, h, face);
  else if (style === 'wood') boards(ctx, Q, n, h, face);
  else if (glass) mullions(ctx, Q, n, h, trim);
  if (kind === 'planter') leaves(ctx, Q, e, n, h + 3, df);
  const d = SnowLogic.depth(o.snow || 0);
  if (d) snowCap(ctx, Q, e, n, h + 3, d + 1, snowTones(df));
}

// ---- doors and windows ----
// A door in the middle of an edge, on the wall's face, with a mat on the floor in front: plain (a wooden leaf with
// panels and a brass handle) or glass (a metal frame round a pane).
function door(ctx, P, edge, style, th, o = NONE) {
  const e = edgeOf(edge),
    Q = alongOf(P, e),
    df = dayOf(th),
    dark = Light.night(df),
    glass = style === 'glass';
  poly(ctx, [Q(0.04, 0.3, 0), Q(0.96, 0.3, 0), Q(0.96, 0.02, 0), Q(0.04, 0.02, 0)], lit('#9e3b2b', df), null);
  poly(ctx, [Q(0.08, 0, 0), Q(0.92, 0, 0), Q(0.92, 0, 44), Q(0.08, 0, 44)], lit(glass ? '#5d6578' : '#5c4330', df));
  if (glass) {
    ctx.globalAlpha = 0.55;
    poly(ctx, [Q(0.14, 0, 2), Q(0.86, 0, 2), Q(0.86, 0, 40), Q(0.14, 0, 40)], dark ? '#3d4970' : '#9fd3ff', null);
    ctx.globalAlpha = 1;
    poly(ctx, [Q(0.14, 0, 20), Q(0.86, 0, 20), Q(0.86, 0, 22), Q(0.14, 0, 22)], lit('#8b93a7', df), null);
    dot(ctx, Q(0.25, 0, 36), 1, 6, '#ffffff');
  } else {
    const leaf = lit('#8a5a3a', df),
      panel = shade(leaf, -14);
    poly(ctx, [Q(0.13, 0, 0), Q(0.87, 0, 0), Q(0.87, 0, 41), Q(0.13, 0, 41)], leaf, null);
    poly(ctx, [Q(0.22, 0, 24), Q(0.78, 0, 24), Q(0.78, 0, 37), Q(0.22, 0, 37)], panel, null);
    poly(ctx, [Q(0.22, 0, 4), Q(0.78, 0, 4), Q(0.78, 0, 19), Q(0.22, 0, 19)], panel, null);
  }
  dot(ctx, Q(0.76, 0, 22), 2, 2, '#ffd166');
}
// A door's way in where its wall is cut away to a low wall (outside Build mode, a building's front: ShellPaint's
// cutaway, web/shell-paint-cut.js): the mat, a sill across the opening and the frame's two jambs at a low wall's
// height, in the door's own colour (plain: wood, glass: metal), so the opening still reads as a door.
function sill(ctx, P, edge, style, th) {
  const Q = alongOf(P, edgeOf(edge)),
    df = dayOf(th),
    frame = lit(style === 'glass' ? '#5d6578' : '#5c4330', df),
    z = KIND_Z.low;
  poly(ctx, [Q(0.04, 0.3, 0), Q(0.96, 0.3, 0), Q(0.96, 0.02, 0), Q(0.04, 0.02, 0)], lit('#9e3b2b', df), null);
  poly(ctx, [Q(0.04, -WT, 2), Q(0.96, -WT, 2), Q(0.96, 0, 2), Q(0.04, 0, 2)], shade(frame, 24), null);
  poly(ctx, [Q(0.04, 0, 0), Q(0.96, 0, 0), Q(0.96, 0, 2), Q(0.04, 0, 2)], frame, null);
  for (const u of [0, 0.88]) poly(ctx, [Q(u, 0, 0), Q(u + 0.12, 0, 0), Q(u + 0.12, 0, z), Q(u, 0, z)], frame);
}
// A window of n edges on the wall's face: a frame, panes of sky (stars after dark) split by mullions and a transom,
// and a sill standing out into the room.
function windowRun(ctx, P, edge, n, th, o = NONE) {
  const e = edgeOf(edge),
    Q = alongOf(P, e),
    df = dayOf(th),
    dark = Light.night(df),
    frame = dark ? '#4a5780' : '#ffffff',
    a = 0.2,
    b = n - 0.2;
  poly(ctx, [Q(a - 0.06, 0, 16), Q(b + 0.06, 0, 16), Q(b + 0.06, 0, 52), Q(a - 0.06, 0, 52)], frame);
  poly(ctx, [Q(a, 0, 19), Q(b, 0, 19), Q(b, 0, 49), Q(a, 0, 49)], dark ? '#1b2f55' : '#9fd3ff', null);
  poly(ctx, [Q(a, 0, 19), Q(b, 0, 19), Q(b, 0, 27), Q(a, 0, 27)], dark ? '#16294a' : '#c4e6ff', null);
  for (let u = 1; u < n; u++)
    poly(ctx, [Q(u - 0.04, 0, 19), Q(u + 0.04, 0, 19), Q(u + 0.04, 0, 49), Q(u - 0.04, 0, 49)], frame, null);
  poly(ctx, [Q(a, 0, 40), Q(b, 0, 40), Q(b, 0, 41.5), Q(a, 0, 41.5)], frame, null);
  if (dark) for (let u = 0; u < n; u++) dot(ctx, Q(u + 0.35, 0, 45 - (u % 2) * 4), 1, 1, '#cfe3ff');
  else for (let u = 0; u < n; u++) dot(ctx, Q(u + 0.3, 0, 46), 3, 1, '#ffffff');
  const sill = dark ? '#3d4970' : '#e6e9ef';
  poly(ctx, [Q(a - 0.1, 0, 15), Q(b + 0.1, 0, 15), Q(b + 0.1, 0.2, 15), Q(a - 0.1, 0.2, 15)], sill, null);
  poly(
    ctx,
    [Q(a - 0.1, 0.2, 13), Q(b + 0.1, 0.2, 13), Q(b + 0.1, 0.2, 15), Q(a - 0.1, 0.2, 15)],
    shade(sill, -24),
    null,
  );
}

// ---- stairs ----
// A flight down from a floor FLOOR_Z high across n edges from `edge` (P at the lawn's level): two stone steps, the
// back one first. On a west edge ('x,y,w', a floor's east side) they march out along +x, on a north edge ('x,y,n', a
// floor's south side) along +y: drawOfficeStairs (office-draw-fixtures.js), and snow on their treads when it lies.
function stairs(ctx, P, edge, th, o = NONE) {
  const e = edgeOf(edge),
    n = o.n || 1,
    df = dayOf(th),
    stone = night('#b9b2a3', df),
    run = IslandLand.STAIR_RUN / 3,
    d = SnowLogic.depth(o.snow || 0),
    T = d ? snowTones(df) : null;
  const step = (x0, x1, y0, y1, zt, top) => {
    poly(ctx, [P(x0, y1, 0), P(x1, y1, 0), P(x1, y1, zt), P(x0, y1, zt)], shade(top, -20), null);
    poly(ctx, [P(x1, y0, 0), P(x1, y1, 0), P(x1, y1, zt), P(x1, y0, zt)], shade(top, -38), null);
    poly(ctx, [P(x0, y0, zt), P(x1, y0, zt), P(x1, y1, zt), P(x0, y1, zt)], top, null);
    if (T) poly(ctx, [P(x0, y0, zt + 1), P(x1, y0, zt + 1), P(x1, y1, zt + 1), P(x0, y1, zt + 1)], T.lit, null);
  };
  for (let i = 0; i < 2; i++) {
    const zt = FLOOR_Z * (1 - (i + 1) / 3),
      top = shade(stone, 8 - i * 4),
      a = i * run,
      b = a + run;
    if (e.s === 'w') step(e.x + a, e.x + b, e.y, e.y + n, zt, top);
    else step(e.x, e.x + n, e.y + a, e.y + b, zt, top);
  }
}

// The catalogue's painters (web/item-paint.js): a door, the wide or the small window on the anchor cell's north edge
// (the back wall), on its west edge (the left wall) when flipped, in the theme of the moment (K.G.th).
const DOOR_STYLE = { 'door.plain': 'plain', 'door.glass': 'glass' };
const edgeFor = inst => (inst.flip ? '0,0,w' : '0,0,n');
for (const id of Object.keys(DOOR_STYLE))
  ItemPaint.register(id, (K, inst) => door(K.ctx, K.PG, edgeFor(inst), DOOR_STYLE[id], K.G.th));
ItemPaint.register('wall.window-wide', (K, inst) => windowRun(K.ctx, K.PG, edgeFor(inst), 4, K.G.th));
ItemPaint.register('wall.window-small', (K, inst) => windowRun(K.ctx, K.PG, edgeFor(inst), 1, K.G.th));

export const BuildArt = {
  ...{ floorTile, pathTile, wallRun, door, sill, window: windowRun, stairs },
  ...{ WALL_Z, FLOOR_Z, KIND_Z, WT },
};
