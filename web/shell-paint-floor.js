// ShellPaint's floor (web/shell-paint.js; GĐ3 Task 6): today's live floor (web/office-draw-floor.js drawFloor), call
// for call, read from the build instead of today's box: the shell's floor cells (built.shell: level, style, colour),
// the zones (built.zones: a work zone with a project mixes its colour in, 0.34 by day and 0.3 at night; an empty one
// darkens 0.24 and says EMPTY; any other cell of the boards darkens 0.14, today's corridor; the pantry's tiles and
// planks, and any other style, take no mix), each work zone's name at its label, the walls' contact shadow along every
// wall line with a floor in front of it (mitred at a corner), the floor's paint items (floor.aisle with the look's
// runner, floor.word), and the EXIT's mat and each window's light from the hung items.
//   floorPlan(built)  laid out once per Built (every cell's points, each piece's), by ShellPaint.plan
//   drawFloorPlan(G, plan, box, host)  the floor; box [x0, y0, x1, y1]: only those cells and only the paint that comes
//       within N of them (a rim's cells, drawn after its wall strip), as drawFloor(G, box)
// A frame allocates nothing here: the colours it mixes are kept (shell-art.js memo), the points made with the plan.
import { BuildArt } from './build-art.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';
import { P, lerpHex, mix } from './office-scene.js';
import { Paint } from './paint.js';
import {
  ALONG_X,
  ALONG_Y,
  aisleOf,
  aislePen,
  drawAisle,
  drawWord,
  fill,
  lightOf,
  matOf,
  memo,
  shadeOf,
  wordColour,
  wordOf,
} from './shell-art.js';

// What the floor's paint may reach past its box (its pixels' edges), in cells.
const N = 0.25;
const R = Math.round;
// a cell's pass over the boards: a work zone's mix, the corridor's, the pantry's tiles or planks, a style's own art
const WORK = 0,
  CORRIDOR = 1,
  TILE = 2,
  PLANK = 3,
  ART = 4;
const SHADOW = [
  [0.45, 'rgba(0,0,0,0.06)'],
  [0.22, 'rgba(0,0,0,0.1)'],
];
const mixOf = memo(mix, 64),
  lerpOf = memo(lerpHex);

const edgeOf = at => {
  const p = at.split(',');
  return [+p[0], +p[1], p[2]];
};

// ---- the plan ----
export function floorPlan(built) {
  const { shell, grid } = built,
    { x0, y0, w, h } = grid;
  let bx0 = Infinity,
    by0 = Infinity,
    bx1 = -Infinity,
    by1 = -Infinity;
  for (let i = 0; i < w * h; i++)
    if (shell.level[i] >= 0) {
      const x = (i % w) + x0,
        y = Math.floor(i / w) + y0;
      (bx0 = Math.min(bx0, x)), (bx1 = Math.max(bx1, x + 1)), (by0 = Math.min(by0, y)), (by1 = Math.max(by1, y + 1));
    }
  if (bx0 > bx1) (bx0 = by0 = 0), (bx1 = by1 = 0);
  // the work zones (built.zones has them first), by grid index
  const works = built.zones.filter(z => z.work),
    work = new Int16Array(w * h).fill(-1);
  works.forEach((z, zi) => z.cells.forEach(c => (work[c] = zi)));
  const BW = bx1 - bx0,
    at = new Int32Array(BW * (by1 - by0)).fill(-1),
    cells = [];
  for (let y = by0; y < by1; y++)
    for (let x = bx0; x < bx1; x++) {
      const i = grid.idx(x, y);
      if (i < 0 || shell.level[i] < 0) continue;
      const st = Catalog.FLOOR_STYLES[shell.style[i] - 1],
        c = shell.colour[i],
        kind =
          work[i] >= 0
            ? WORK
            : c
              ? ART
              : st === 'wood-light'
                ? CORRIDOR
                : st === 'tile'
                  ? TILE
                  : st === 'wood-dark'
                    ? PLANK
                    : ART,
        jx = x + (y % 2 ? 0.3 : 0.7);
      at[(y - by0) * BW + x - bx0] = cells.length;
      cells.push({
        x,
        y,
        i,
        par: (x + y) % 2,
        kind,
        zi: work[i],
        st,
        c,
        quad: [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)],
        grain: [P(x, y + 0.5), P(x + 1, y + 0.5), P(x + 1, y + 0.52), P(x, y + 0.52)],
        speck: (x * 7 + y * 3) % 5 === 0 ? P(x + 0.5, y + 0.5) : null,
        plank:
          kind === PLANK
            ? [
                [P(x, y + 0.5), P(x + 1, y + 0.5), P(x + 1, y + 0.53), P(x, y + 0.53)],
                [P(jx, y), P(jx + 0.03, y), P(jx + 0.03, y + 0.5), P(jx, y + 0.5)],
              ]
            : null,
      });
    }
  const items = built.items.filter(p => !p.it.hide),
    of = d => items.filter(p => p.def.id === d);
  return {
    grid,
    bounds: [bx0, by0, bx1, by1],
    at,
    cells,
    names: works.map((z, zi) => ({ zi, x: z.label[0], y: z.label[1], dk: null, len: 0, word: null, empty: null })),
    aisles: of('floor.aisle').map(({ it }) => {
      const o = it.o || {};
      return aisleOf(P, it.x, it.y, !!it.f, o.n ?? 1, o.mid ?? 0.5);
    }),
    words: of('floor.word').map(({ it }) => {
      const o = it.o || {},
        text = String(o.text || ''),
        X = it.x + (o.dx || 0),
        Y = it.y + (o.dy || 0),
        len = ((text.length * 4 - 1) * 2.5) / 16;
      return {
        box: [X, Y, X + len, Y + 1],
        w: wordOf(P, X, Y, text, 2.5, ALONG_X),
      };
    }),
    mats: of('door.exit')
      .filter(({ it }) => it.at)
      .map(({ it }) => {
        const [x, y, side] = edgeOf(it.at);
        return matOf(P, x, y, side, (side === 'n' ? x : y) + (it.u || 0));
      }),
    lights: items
      .filter(p => p.it.at && (p.def.id === 'wall.window' || p.def.id === 'wall.window-wide'))
      .map(({ it, def }) => {
        const [x, y, side] = edgeOf(it.at),
          u = def.id === 'wall.window' ? it.u || 0 : 0;
        return lightOf(P, side === 'n' ? x + u : x, side === 'n' ? y : y + u, side, def.size[0]);
      }),
    ...shadowsOf(shell, grid),
  };
}
// The contact shadow's lines: the wall strips (any look, doors too) that follow on along a row (n) or a column (w),
// with a floor cell in front (+y, +x); a line mitred at its start where an n strip's cap is (cap0), a w line at that
// corner too.
function shadowsOf(shell, grid) {
  const floorAt = (x, y) => {
    const i = grid.idx(x, y);
    return i >= 0 && shell.level[i] >= 0;
  };
  const lines = [];
  let L = null;
  for (const s of shell.strips) {
    const n = s.side === 'n';
    if (!floorAt(s.x, s.y)) {
      L = null;
      continue;
    }
    if (L && L.n === n && (n ? L.y === s.y && L.x1 === s.x : L.x === s.x && L.y1 === s.y)) {
      if (n) L.x1 += s.n;
      else L.y1 += s.n;
      continue;
    }
    lines.push(
      (L = { n, x: s.x, y: s.y, x1: n ? s.x + s.n : s.x, y1: n ? s.y : s.y + s.n, mitre: n && s.cap0 === 'mitre' }),
    );
  }
  for (const l of lines) if (!l.n) l.mitre = lines.some(m => m.n && m.mitre && m.x === l.x && m.y === l.y);
  const pts = ({ n, x, y, x1, y1, mitre }) =>
    SHADOW.map(([b]) =>
      n
        ? [P(x, y), P(x1, y), P(x1, y + b), P(mitre ? x + b : x, y + b)]
        : [P(x, y), P(x + b, mitre ? y + b : y), P(x + b, y1), P(x, y1)],
    );
  return {
    shadowN: lines.filter(l => l.n).map(l => ({ ...l, pts: pts(l) })),
    shadowW: lines.filter(l => !l.n).map(l => ({ ...l, pts: pts(l) })),
  };
}

// ---- drawing ----
// the box drawn (null: the whole floor), for near(); the plan's floor and the rim cells' mask (the walk's) drawn over
let BOX = null,
  F = null,
  MASK = null,
  WALK = null;
// the plan's cell at (x, y), or null; and whether the rims draw it (left out of the whole floor)
function cellAt(x, y) {
  const b = F.bounds;
  if (x < b[0] || x >= b[2] || y < b[1] || y >= b[3]) return null;
  const k = F.at[(y - b[1]) * (b[2] - b[0]) + x - b[0]];
  return k < 0 ? null : F.cells[k];
}
const rim = c => MASK !== null && MASK[WALK.grid === F.grid ? c.i : WALK.grid.idx(c.x, c.y)] === 1;
const near = (x0, y0, x1, y1) => !BOX || (x1 > BOX[0] - N && x0 < BOX[2] + N && y1 > BOX[1] - N && y0 < BOX[3] + N);
const ART_O = { c: 0, tile: null };
// a look's tile colour, kept by its painter, the cell's parity and the light (both of today's looks check by parity)
const tileOf = memo((tile, par, df) => tile(par, 0, df));
// A zone's name: its project's, at most MAXC letters (a longer name drops its leading words first, then is cut)
const MAXC = 12,
  FS = 2;
function nameOf(dk) {
  let name = dk.toUpperCase();
  while (name.length > MAXC && /[-_.]/.test(name)) name = name.replace(/^[^-_.]*[-_.]/, '');
  return name.slice(0, MAXC);
}
function zoneWord(Z, name) {
  const len = ((name.length * 4 - 1) * FS) / 16;
  return { len, word: wordOf(P, Z.x, Z.y + len / 2, name, FS, ALONG_Y) };
}

export function drawFloorPlan(G, plan, box, host) {
  const { ctx, th, df } = G,
    line = th.stroke ? '#dfe5ef' : null,
    w = host.walkState;
  F = plan.floor;
  BOX = box;
  WALK = w;
  MASK = !box && w ? w.S.mask : null;
  const xa = box ? box[0] : F.bounds[0],
    ya = box ? box[1] : F.bounds[1],
    xb = box ? box[2] : F.bounds[2],
    yb = box ? box[3] : F.bounds[3];
  // the boards under every cell
  const grain = Light.grain(df),
    specks = Light.specks(df),
    gcol = grain ? shadeOf(th.fa, -18) : null,
    scol = specks ? shadeOf(th.fa, 14) : null;
  for (let y = ya; y < yb; y++)
    for (let x = xa; x < xb; x++) {
      const c = cellAt(x, y);
      if (!c || rim(c)) continue;
      fill(ctx, c.quad, c.par ? th.fa : th.fb, line);
      if (grain) {
        ctx.globalAlpha = df;
        fill(ctx, c.grain, gcol, null);
        ctx.globalAlpha = 1;
      }
      if (specks && c.speck) {
        ctx.globalAlpha = 1 - df;
        ctx.fillStyle = scol;
        ctx.fillRect(R(c.speck[0]), R(c.speck[1]), 1, 1);
        ctx.globalAlpha = 1;
      }
    }
  // each cell's zone or style over them
  const own = box && w && w.own ? w.own : host.colOwners(),
    tile = Paint.painter('floor.pantry', G.look.of('floor.pantry')),
    night = Light.night(df);
  for (let y = ya; y < yb; y++)
    for (let x = xa; x < xb; x++) {
      const c = cellAt(x, y);
      if (!c || rim(c)) continue;
      const base = c.par ? th.fa : th.fb;
      let col;
      if (c.kind === WORK) {
        const dk = own[c.zi];
        col = dk
          ? mixOf(base, host.depts.get(dk).color, th.stroke ? 0.14 : night ? 0.3 : 0.34)
          : mixOf(base, '#000000', th.stroke ? 0.06 : 0.24);
      } else if (c.kind === CORRIDOR) col = mixOf(base, '#000000', th.stroke ? 0.03 : 0.14);
      else if (c.kind === TILE) col = tileOf(tile, c.par, df);
      else if (c.kind === PLANK) {
        col = y % 2 ? lerpOf('#3a2d2b', '#c99862', df) : lerpOf('#332725', '#c18f59', df);
        fill(ctx, c.quad, col, line);
        const sm = shadeOf(col, -16);
        fill(ctx, c.plank[0], sm, null);
        fill(ctx, c.plank[1], sm, null);
        continue;
      } else {
        ART_O.c = c.c;
        ART_O.tile = tile;
        BuildArt.floorTile(ctx, P, x, y, c.st, th, ART_O);
        continue;
      }
      fill(ctx, c.quad, col, line);
    }
  // the aisles' dashed lines and the look's runner along them
  ctx.strokeStyle = aislePen(th, df);
  ctx.lineWidth = 1;
  for (const A of F.aisles) drawAisle(ctx, A, box ? near : null);
  if (F.aisles.length) Paint.painter('floor.corridor', G.look.of('floor.corridor'))(G, box ? near : null);
  // the soft contact shadow where the walls meet the floor
  for (let k = 0; k < SHADOW.length; k++) {
    for (const L of F.shadowN)
      if (!box || (ya === L.y && xa < L.x1 && xb > L.x)) fill(ctx, L.pts[k], SHADOW[k][1], null);
    for (const L of F.shadowW)
      if (!box || (xa === L.x && ya < L.y1 && yb > L.y)) fill(ctx, L.pts[k], SHADOW[k][1], null);
  }
  // each work zone's name along its middle aisle (EMPTY in grey while nobody works there)
  const each = box ? near : null;
  for (const Z of F.names) {
    const dk = own[Z.zi];
    if (!dk) {
      if (!Z.empty) Z.empty = zoneWord(Z, 'EMPTY');
      const e = Z.empty;
      if (near(Z.x, Z.y - e.len / 2, Z.x + 1, Z.y + e.len / 2))
        drawWord(
          ctx,
          e.word,
          th.stroke ? '#9aa3b5' : Light.day(df) ? shadeOf(th.fa, -45) : shadeOf(th.fa, 30),
          th,
          each,
        );
      continue;
    }
    if (Z.dk !== dk) {
      const z = zoneWord(Z, nameOf(dk));
      (Z.dk = dk), (Z.len = z.len), (Z.word = z.word);
    }
    const col = host.depts.get(dk).color;
    if (near(Z.x, Z.y - Z.len / 2, Z.x + 1, Z.y + Z.len / 2))
      drawWord(ctx, Z.word, Light.day(df) ? shadeOf(col, -80) : shadeOf(col, 10), th, each);
  }
  for (const W of F.words)
    if (near(W.box[0], W.box[1], W.box[2], W.box[3])) drawWord(ctx, W.w, wordColour(df), th, each);
  // the EXIT's mat, each window's light
  for (const m of F.mats)
    if (near(m.box[0], m.box[1], m.box[2], m.box[3])) fill(ctx, m.pts, lerpOf('#3a2f55', '#b5523b', df), null);
  for (const l of F.lights) {
    if (!near(l.box[0], l.box[1], l.box[2], l.box[3])) continue;
    ctx.globalAlpha = 0.07 + (0.22 - 0.07) * df;
    fill(ctx, l.pts, lerpOf('#7fb2ff', '#fff3c4', df), null);
    ctx.globalAlpha = 1;
  }
  BOX = F = MASK = WALK = null;
}
