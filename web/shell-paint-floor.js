// ShellPaint's floor (web/shell-paint.js; GĐ3 Tasks 6, 7). What lies on the shell's floor cells (built.shell: level,
// style, colour) in two parts:
//   baked into the island's image once per rev.shell (web/shell-paint-bake.js draws it from this plan): every cell by
//   its
//     style and colour, a corridor's cell (no work zone, today's wood-light boards) darkened 0.14 (0.03 outlined), the
//     floor's paint items (floor.aisle with the look's runner, floor.word);
//   drawn over it every frame (overlay): each work zone's tint in one fill, a polygon per row run of its cells
//     (zone.runs; its project's colour 0.34, 0.3 at night, 0.14 outlined; an empty zone black 0.24, 0.06 outlined) and
//     its cells' outlines again when the theme outlines (by day), its name at its label (EMPTY while nobody works
//     there), the walls' contact shadow along every wall line with a floor in front of it (mitred at a corner), the
//     EXIT's mat and each window's light.
//   floorPlan(built)  laid out once per Built (every point made then), by ShellPaint.plan
//   overlay(G, plan, own, depts, box)  box [x0, y0, x1, y1] (a rim's cells) or null: only the zones, names and paint
//       that come within N of it
//   rimPlan(plan, boxes)  a rim's boxes of cells as polygons and pixel boxes, made once per Built and rim
// A frame allocates nothing here: the colours it mixes are kept (shell-art.js memo), the points made with the plan.
import { DrawCull } from './draw-cull.js';
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import { Light } from './light.js';
import { FLOOR_Z, P, lerpHex } from './office-scene.js';
import { ALONG_X, ALONG_Y, aisleOf, drawWord, fill, lightOf, matOf, memo, shadeOf, wordOf } from './shell-art.js';
import { ShellCut } from './shell-paint-cut.js';
import { artU } from './mount-side.js';

// What the floor's paint may reach past its box (its pixels' edges), in cells.
const N = 0.25;
const R = Math.round;
// a cell's pass in the bake: a work zone's (its style; tinted each frame), the corridor's mix, the pantry's tiles or
// planks, a style's own art
export const WORK = 0,
  CORRIDOR = 1,
  TILE = 2,
  PLANK = 3,
  ART = 4;
const SHADOW = [
  [0.45, 'rgba(0,0,0,0.06)'],
  [0.22, 'rgba(0,0,0,0.1)'],
];
const lerpOf = memo(lerpHex);

const edgeOf = at => {
  const p = at.split(',');
  return [+p[0], +p[1], p[2]];
};

// The buildings with no wall of any kind on any of their cells' edges (GĐ5 FW2 B10), by building: open to the sky, so
// lit at night as the lawn is (the bake: their day boards under the night's veil), not as a room. The walls are not in
// rev.shell, so the island image's key holds this too (web/office-draw.js imageKey).
const SHUT = 1 | 2 | 4;
export function openOf(shell, grid) {
  return shell.buildings.map(b =>
    b.cells.every(i => {
      const cx = i % grid.w,
        cy = (i - cx) / grid.w;
      if ((shell.edgeN[i] | shell.edgeW[i]) & SHUT) return false;
      if (cy + 1 < grid.h && shell.edgeN[i + grid.w] & SHUT) return false;
      return !(cx + 1 < grid.w && shell.edgeW[i + 1] & SHUT);
    }),
  );
}

// ---- the plan ----
export function floorPlan(built) {
  const { shell, grid } = built,
    cut = ShellCut.frontEdges(built);
  // P at a cell's level (a flat floor FLOOR_Z under the raised one P stands on)
  const lvAt = (x, y) => {
    const i = grid.idx(Math.floor(x), Math.floor(y));
    return i >= 0 && shell.level[i] === 0 ? -FLOOR_Z : 0;
  };
  const Q = (x, y, z = 0, at = null) => P(x, y, z + (at === null ? lvAt(x, y) : at));
  // the work zones (built.zones has them first), by grid index
  const works = built.zones.filter(z => z.work),
    work = new Int16Array(grid.w * grid.h).fill(-1);
  works.forEach((z, zi) => z.cells.forEach(c => (work[c] = zi)));
  const open = openOf(shell, grid);
  const cells = [];
  for (let i = 0; i < grid.w * grid.h; i++) {
    if (shell.level[i] < 0) continue;
    const x = (i % grid.w) + grid.x0,
      y = Math.floor(i / grid.w) + grid.y0,
      z = lvAt(x, y),
      st = Catalog.FLOOR_STYLES[shell.style[i] - 1],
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
    cells.push({
      ...{ x, y, z, i, par: (x + y) % 2, kind, st, c, open: shell.bld[i] >= 0 && open[shell.bld[i]] },
      quad: [Q(x, y, 0, z), Q(x + 1, y, 0, z), Q(x + 1, y + 1, 0, z), Q(x, y + 1, 0, z)],
      plank:
        kind === PLANK
          ? [
              [Q(x, y + 0.5, 0, z), Q(x + 1, y + 0.5, 0, z), Q(x + 1, y + 0.53, 0, z), Q(x, y + 0.53, 0, z)],
              [Q(jx, y, 0, z), Q(jx + 0.03, y, 0, z), Q(jx + 0.03, y + 0.5, 0, z), Q(jx, y + 0.5, 0, z)],
            ]
          : null,
    });
  }
  // (y, x) order, as the floor was drawn row by row
  cells.sort((a, b) => a.y - b.y || a.x - b.x);
  const items = built.items.filter(p => !p.it.hide),
    of = d => items.filter(p => p.def.id === d);
  return {
    cells,
    zones: works.map((z, zi) => zoneOf(z, zi, Q)),
    // (turned as Rot.of reads it: a legacy or written f, or an r a document not from the editor holds, final review M1)
    aisles: of('floor.aisle').map(({ it, def }) => {
      const o = it.o || {};
      return aisleOf(Q, it.x, it.y, (Rot.of(it, def) & 1) !== 0, o.n ?? 1, o.mid ?? 0.5);
    }),
    words: of('floor.word').map(({ it, def }) => {
      const o = it.o || {},
        text = String(o.text || ''),
        X = it.x + (o.dx || 0),
        Y = it.y + (o.dy || 0),
        len = ((text.length * 4 - 1) * 2.5) / 16,
        alongY = (Rot.of(it, def) & 1) !== 0;
      return {
        box: alongY ? [X, Y - len, X + 1, Y] : [X, Y, X + len, Y + 1],
        w: wordOf(Q, X, Y, text.toUpperCase(), 2.5, alongY ? ALONG_Y : ALONG_X),
      };
    }),
    mats: of('door.exit')
      .filter(({ it }) => it.at)
      .map(({ it }) => {
        const [x, y, side] = edgeOf(it.at);
        // (under its leaf: the opening's middle, artU)
        return matOf(Q, x, y, side, (side === 'n' ? x : y) + artU('door.exit', it.u || 0, side));
      }),
    // (lowered: its window on a wall the cutaway lowers: no light while cut, web/shell-paint-cut.js)
    lights: items
      .filter(p => p.it.at && (p.def.id === 'wall.window' || p.def.id === 'wall.window-wide'))
      .map(({ it, def }) => {
        const [x, y, side] = edgeOf(it.at),
          u = def.id === 'wall.window' ? it.u || 0 : 0,
          l = lightOf(Q, side === 'n' ? x + u : x, side === 'n' ? y : y + u, side, def.size[0]);
        if (cut.has(it.at)) l.lowered = true;
        return l;
      }),
    ...shadowsOf(shell, grid, Q),
  };
}
// A work zone: its box, its row runs as polygons (one fill), its cells' outlines (the edges of each run's cells), the
// point its name is written at and the name laid out for the project there (made again only when it changes).
function zoneOf(z, zi, Q) {
  const polys = [],
    lines = [];
  for (let r = 0; r < z.runs.length; r += 3) {
    const y = z.runs[r],
      xa = z.runs[r + 1],
      xb = z.runs[r + 2];
    polys.push([Q(xa, y), Q(xb, y), Q(xb, y + 1), Q(xa, y + 1)]);
    lines.push([Q(xa, y), Q(xb, y)], [Q(xa, y + 1), Q(xb, y + 1)]);
    for (let x = xa; x <= xb; x++) lines.push([Q(x, y), Q(x, y + 1)]);
  }
  return {
    zi,
    box: [z.x0, z.y0, z.x1, z.y1],
    polys,
    lines,
    ...{ x: z.label[0], y: z.label[1], Q, dk: null, len: 0, word: null, empty: null },
  };
}
// The contact shadow's lines: the wall strips (any look, doors too) that follow on along a row (n) or a column (w),
// with a floor cell in front (+y, +x); a line mitred at its start where an n strip's cap is (cap0), a w line at that
// corner too.
function shadowsOf(shell, grid, Q) {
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
        ? [Q(x, y), Q(x1, y), Q(x1, y + b), Q(mitre ? x + b : x, y + b)]
        : [Q(x, y), Q(x + b, mitre ? y + b : y), Q(x + b, y1), Q(x, y1)],
    );
  return {
    shadowN: lines.filter(l => l.n).map(l => ({ ...l, pts: pts(l) })),
    shadowW: lines.filter(l => !l.n).map(l => ({ ...l, pts: pts(l) })),
  };
}
// A rim's boxes of cells: each its polygon (the clip) and its pixels' box at scale 1 [x0, y0, x1, y1] (the part of the
// island's image stamped back), made once per plan and rim and kept on the rim's list itself (its plan, its layout).
export function rimPlan(F, boxes) {
  if (boxes.plan === F) return boxes.laid;
  const r = boxes.map(([x0, y0, x1, y1]) => {
    const z = F.cells.find(c => c.x === x0 && c.y === y0)?.z || 0,
      pts = [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)].map(p => [R(p[0]), R(p[1])]);
    return {
      box: [x0, y0, x1, y1],
      pts,
      px: [
        Math.min(...pts.map(p => p[0])),
        Math.min(...pts.map(p => p[1])),
        Math.max(...pts.map(p => p[0])),
        Math.max(...pts.map(p => p[1])),
      ],
    };
  });
  boxes.plan = F;
  boxes.laid = r;
  return r;
}

// ---- drawing ----
// the box drawn (null: the whole floor), for near()
// (its edges N out, kept unboxed)
let BOX = null,
  VIS = null;
const NB = new Float64Array(4);
// (and the cells the view can show, VIS or null: web/draw-cull.js cells)
const seen = (x0, y0, x1, y1) => !VIS || DrawCull.meets(VIS, x0, y0, x1, y1);
const near = (x0, y0, x1, y1) =>
  (!BOX || (x1 > NB[0] && x0 < NB[2] && y1 > NB[1] && y0 < NB[3])) && seen(x0, y0, x1, y1);
// A zone's name: its project's, at most MAXC letters (a longer name drops its leading words first, then is cut); a
// zone's sign (web/office-draw-paint.js) is cut so too
const MAXC = 12,
  FS = 2;
export function nameOf(dk) {
  let name = dk.toUpperCase();
  while (name.length > MAXC && /[-_.]/.test(name)) name = name.replace(/^[^-_.]*[-_.]/, '');
  return name.slice(0, MAXC);
}
function zoneWord(Z, name) {
  const len = ((name.length * 4 - 1) * FS) / 16;
  return { len, word: wordOf(Z.Q, Z.x, Z.y + len / 2, name, FS, ALONG_Y) };
}
// one path of polygons, filled once
function polys(ctx, list) {
  ctx.beginPath();
  for (let k = 0; k < list.length; k++) {
    const p = list[k];
    ctx.moveTo(R(p[0][0]), R(p[0][1]));
    for (let i = 1; i < p.length; i++) ctx.lineTo(R(p[i][0]), R(p[i][1]));
    ctx.closePath();
  }
}

// lined: the floor's cells are outlined (the theme the island was baked in outlines them)
// vis: the cells the view can show (null: all), what lies wholly past them left out
export function overlay(G, F, own, depts, box, lined, vis = null) {
  const { ctx, th, df } = G;
  BOX = box;
  VIS = vis;
  if (box) (NB[0] = box[0] - N), (NB[1] = box[1] - N), (NB[2] = box[2] + N), (NB[3] = box[3] + N);
  const night = Light.night(df);
  // each work zone's tint, its outlines over it
  for (let k = 0; k < F.zones.length; k++) {
    const Z = F.zones[k];
    if ((box || vis) && !near(Z.box[0], Z.box[1], Z.box[2], Z.box[3])) continue;
    const dk = own[Z.zi];
    ctx.globalAlpha = dk ? (lined ? 0.14 : night ? 0.3 : 0.34) : lined ? 0.06 : 0.24;
    ctx.fillStyle = dk ? depts.get(dk).color : '#000000';
    polys(ctx, Z.polys);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (lined) {
      ctx.strokeStyle = '#dfe5ef';
      ctx.lineWidth = 1;
      polys(ctx, Z.lines);
      ctx.stroke();
    }
  }
  // the soft contact shadow where the walls meet the floor
  const xa = box ? box[0] : 0,
    ya = box ? box[1] : 0,
    xb = box ? box[2] : 0,
    yb = box ? box[3] : 0;
  for (let k = 0; k < SHADOW.length; k++) {
    for (let i1 = 0; i1 < F.shadowN.length; i1++) {
      const L = F.shadowN[i1];
      if (!box ? seen(L.x, L.y - 1, L.x1, L.y) : ya === L.y && xa < L.x1 && xb > L.x)
        fill(ctx, L.pts[k], SHADOW[k][1], null);
    }
    for (let i2 = 0; i2 < F.shadowW.length; i2++) {
      const L = F.shadowW[i2];
      if (!box ? seen(L.x - 1, L.y, L.x, L.y1) : xa === L.x && ya < L.y1 && yb > L.y)
        fill(ctx, L.pts[k], SHADOW[k][1], null);
    }
  }
  // each work zone's name along its middle aisle (EMPTY in grey while nobody works there)
  const each = box || vis ? near : null;
  for (let k = 0; k < F.zones.length; k++) {
    const Z = F.zones[k],
      dk = own[Z.zi];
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
    const col = depts.get(dk).color;
    if (near(Z.x, Z.y - Z.len / 2, Z.x + 1, Z.y + Z.len / 2))
      drawWord(ctx, Z.word, Light.day(df) ? shadeOf(col, -80) : shadeOf(col, 10), th, each);
  }
  // the EXIT's mat, each window's light
  for (let i3 = 0; i3 < F.mats.length; i3++) {
    const m = F.mats[i3];
    if (near(m.box[0], m.box[1], m.box[2], m.box[3])) fill(ctx, m.pts, lerpOf('#3a2f55', '#b5523b', df), null);
  }
  for (let i4 = 0, l; i4 < F.lights.length; i4++) {
    l = F.lights[i4];
    if ((l.lowered && G.cut) || !near(l.box[0], l.box[1], l.box[2], l.box[3])) continue;
    ctx.globalAlpha = 0.07 + (0.22 - 0.07) * df;
    fill(ctx, l.pts, lerpOf('#7fb2ff', '#fff3c4', df), null);
    ctx.globalAlpha = 1;
  }
  BOX = null;
  VIS = null;
}

// The rim: each box's cells stamped back from the island's image (img, at scale k), clipped to them, then the overlay
// over them.
export function rim(G, F, boxes, img, k, own, depts, lined) {
  const { ctx } = G,
    list = boxes.plan === F ? boxes.laid : rimPlan(F, boxes);
  for (let j = 0; j < list.length; j++) {
    const r = list[j],
      p = r.pts;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
    ctx.closePath();
    ctx.clip();
    const sx = Math.max(0, Math.floor(r.px[0] * k) - 1),
      sy = Math.max(0, Math.floor(r.px[1] * k) - 1),
      sw = Math.min(img.width, Math.ceil(r.px[2] * k) + 1) - sx,
      sh = Math.min(img.height, Math.ceil(r.px[3] * k) + 1) - sy;
    if (sw > 0 && sh > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(img, sx, sy, sw, sh, sx, sy, sw, sh);
      ctx.setTransform(k, 0, 0, k, 0, 0);
    }
    overlay(G, F, own, depts, r.box, lined);
    ctx.restore();
  }
}
