// ShellPaint's bake (GĐ3 Task 7): what of the shell lies still, drawn into the island's image (web/sky-island.js
// renderIsland, after the land and before the low decor, so a rock or a flower lies over it) and so baked again only
// when it changes (the image is keyed by rev.shell, web/office-draw.js): the user's paths of tiles (shell.paths,
// BuildArt.pathTile), the raised floors' faces (shell.faces: a soft shadow on the lawn, the stone faces, a lit lip and
// the joints every 4 cells), the flights of stairs (shell.stairs, BuildArt.stairs), then every floor cell by its style
// and colour (the plan's cells, web/shell-paint-floor.js; a corridor's darkened as the zones' tint does), the aisles'
// dashed lines and the look's runner, and the words painted on the floor. No zone's tint and no name: those are the
// frame's (ShellPaint.overlay), as the projects come and go.
//   bake(ctx, P, built, F, th, look, df, snow)  P the island's projection (the lawn's level), F the floor's plan;
//   th the office's theme at the bake's light df (a tenth of a day), look the scene's look, snow the snow lying
// The bake runs once per image, so it may lay its points out as it goes.
import { BuildArt } from './build-art.js';
import { night } from './island-art.js';
import { Paint } from './paint.js';
import { FLOOR_Z, P as OP, THEMES, lerpHex, mix } from './office-scene.js';
import { officeG, shade } from './office-util.js';
import { aislePen, drawAisle, drawWord, fill, wordColour } from './shell-art.js';
import { ART, CORRIDOR, PLANK, TILE, WORK } from './shell-paint-floor.js';

// The faces' stone: the plinth's (today's), under the light.
const STONE = '#b9b2a3';
// how far past its end a face's shadow and joints reach under a wall standing at that end (the wall's thickness)
const WT = BuildArt.WT;

export function bake(ctx, P, built, F, th, look, df, snow) {
  const { shell, grid } = built;
  // (a tile off the land, in a document saved before surface.land and not brought up: never drawn; a scene from
  // elsewhere has no offLand)
  const off = built.offLand || null;
  for (const p of shell.paths)
    for (let x = p.x; x < p.x + p.n; x++)
      if (!off || !off(x, p.y)) BuildArt.pathTile(ctx, P, x, p.y, p.st, th, { snow });
  faces(ctx, P, shell, grid, df);
  for (const s of shell.stairs)
    BuildArt.stairs(ctx, P, s.side === 'east' ? `${s.x},${s.y},w` : `${s.x},${s.y},n`, th, { n: s.len });
  cells(ctx, F, th, look, df);
  ctx.strokeStyle = aislePen(th, df);
  ctx.lineWidth = 1;
  for (const A of F.aisles) drawAisle(ctx, A, null);
  if (F.aisles.length) {
    const G = officeG(ctx, P, th);
    G.df = df;
    G.th = th;
    Paint.painter('floor.corridor', look.of('floor.corridor'))(G, null);
  }
  for (const W of F.words) drawWord(ctx, W.w, wordColour(df), th, null);
}

// The raised floors' fronts (today's plinth, any shape), FLOOR_Z high (what is in front of a face is the lawn or a
// flat floor, both at 0): for each shadow band, the south faces' shadows then the east
// ones'; the faces, the lips, the joints. A face starts WT further back where a wall stands at its start (under the
// wall's thickness), and its shadow turns the corner with the face meeting its end.
// The faces laid out: { S, E } (also the island image's key: a wall at a face's start moves it).
export function facesOf(shell, grid) {
  const wallAt = (x, y, side) => {
    const i = grid.idx(x, y);
    return i >= 0 && ((side === 'n' ? shell.edgeN[i] : shell.edgeW[i]) & 1) !== 0;
  };
  const S = [],
    E = [];
  for (const f of shell.faces)
    if (f.side === 's')
      S.push({
        x0: wallAt(f.x, f.y - 1, 'w') ? f.x - WT : f.x,
        x1: f.x + f.n,
        y: f.y,
        z: FLOOR_Z,
      });
    else
      E.push({
        y0: wallAt(f.x - 1, f.y, 'n') ? f.y - WT : f.y,
        y1: f.y + f.n,
        x: f.x,
        z: FLOOR_Z,
      });
  // a south face whose end meets an east face's end (a corner of the floor): the shadows meet on its diagonal
  for (const s of S) s.corner = E.some(e => e.x === s.x1 && e.y1 === s.y);
  for (const e of E) e.corner = S.some(s => s.x1 === e.x && s.y === e.y1);
  return { S, E };
}
function faces(ctx, P, shell, grid, df) {
  const stone = night(STONE, df),
    { S, E } = facesOf(shell, grid);
  for (const [b, a] of [
    [0.5, 0.07],
    [0.25, 0.1],
  ]) {
    const sh = 'rgba(0,0,0,' + a + ')';
    for (const s of S)
      fill(ctx, [P(s.x0, s.y), P(s.x1, s.y), P(s.corner ? s.x1 + b : s.x1, s.y + b), P(s.x0, s.y + b)], sh, null);
    for (const e of E)
      fill(ctx, [P(e.x, e.y0), P(e.x + b, e.y0), P(e.x + b, e.corner ? e.y1 + b : e.y1), P(e.x, e.y1)], sh, null);
  }
  for (const s of S)
    fill(ctx, [P(s.x0, s.y, 0), P(s.x1, s.y, 0), P(s.x1, s.y, s.z), P(s.x0, s.y, s.z)], shade(stone, -18), null);
  for (const e of E)
    fill(ctx, [P(e.x, e.y0, 0), P(e.x, e.y1, 0), P(e.x, e.y1, e.z), P(e.x, e.y0, e.z)], shade(stone, -40), null);
  for (const s of S)
    fill(
      ctx,
      [P(s.x0, s.y, s.z - 1), P(s.x1, s.y, s.z - 1), P(s.x1, s.y, s.z), P(s.x0, s.y, s.z)],
      shade(stone, 12),
      null,
    );
  for (const e of E)
    fill(
      ctx,
      [P(e.x, e.y0, e.z - 1), P(e.x, e.y1, e.z - 1), P(e.x, e.y1, e.z), P(e.x, e.y0, e.z)],
      shade(stone, -10),
      null,
    );
  for (const s of S)
    for (let x = Math.ceil(s.x0) + 2; x < s.x1; x += 4)
      fill(
        ctx,
        [P(x, s.y, 1), P(x + 0.06, s.y, 1), P(x + 0.06, s.y, s.z - 1), P(x, s.y, s.z - 1)],
        shade(stone, -32),
        null,
      );
  for (const e of E)
    for (let y = Math.ceil(e.y0) + 2; y < e.y1; y += 4)
      fill(
        ctx,
        [P(e.x, y, 1), P(e.x, y + 0.06, 1), P(e.x, y + 0.06, e.z - 1), P(e.x, y, e.z - 1)],
        shade(stone, -52),
        null,
      );
}

// Every floor cell, row by row: first its boards (today's checker, outlined by day), then what its pass lays over
// them: a corridor's darkened boards, the pantry's tiles or planks, a style's own art; a work zone's boards stay as
// they
// are (the frame tints them).
// A floor open to the sky (no wall round its building, GĐ5 FW2 B10) is laid in the day's colours and then veiled as
// the lawn is at night (island-art.js night(): '#0d1322' at (1 - df) 0.6), not in the office's night boards.
const DAY = Object.freeze({ _day: 1, ...THEMES.day });
const veilOf = df => 'rgba(13,19,34,' + Math.round((1 - df) * 0.6 * 1000) / 1000 + ')';
function cells(ctx, F, th, look, df) {
  const line = th.stroke ? '#dfe5ef' : null,
    tile = Paint.painter('floor.pantry', look.of('floor.pantry')),
    o = { c: 0, tile },
    veil = df < 1 && F.cells.some(c => c.open) ? veilOf(df) : null;
  for (const c of F.cells) {
    const t = veil && c.open ? DAY : th;
    fill(ctx, c.quad, c.par ? t.fa : t.fb, line);
  }
  for (const c of F.cells) {
    const open = !!veil && c.open,
      t = open ? DAY : th,
      d = open ? 1 : df,
      base = c.par ? t.fa : t.fb;
    if (c.kind === WORK) {
      if (c.st === 'wood-light' && !c.c) fill(ctx, c.quad, base, null);
      else (o.c = c.c), BuildArt.floorTile(ctx, at(c), c.x, c.y, c.st, t, o);
    } else if (c.kind === CORRIDOR) fill(ctx, c.quad, mix(base, '#000000', t.stroke ? 0.03 : 0.14), line);
    else if (c.kind === TILE) fill(ctx, c.quad, tile(c.x, c.y, d), line);
    else if (c.kind === PLANK) {
      const col = c.y % 2 ? lerpHex('#3a2d2b', '#c99862', d) : lerpHex('#332725', '#c18f59', d),
        sm = shade(col, -16);
      fill(ctx, c.quad, col, line);
      fill(ctx, c.plank[0], sm, null);
      fill(ctx, c.plank[1], sm, null);
    } else if (c.kind === ART) (o.c = c.c), BuildArt.floorTile(ctx, at(c), c.x, c.y, c.st, t, o);
    if (open) fill(ctx, c.quad, veil, null);
  }
}
// BuildArt's projection for a cell: the office's at the cell's level (a flat floor FLOOR_Z under the raised one)
const FLAT = (x, y, z = 0) => OP(x, y, z - FLOOR_Z);
const at = c => (c.z ? FLAT : OP);
