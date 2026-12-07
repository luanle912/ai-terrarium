// The art of the shell's fixed pieces, made items in GĐ3 Task 6 (web/catalog-build.js) so nothing of today's walls and
// floor is hard-coded: the left wall's two glass ledges and its row of books, an aisle's dashed line, a word painted on
// the floor, the EXIT's mat and a window's light on the floor. Each is laid out once in a projection P(x, y, z) (its
// points made then: ShellPaint lays them out once per Built, web/shell-paint.js) and drawn from that layout, call for
// call as GĐ2's painters drew them (web/office-draw-walls.js, office-draw-floor.js, gone since GĐ3 Task 7), so a frame
// allocates nothing for them.
// `on(c0, c1)` / `near(x0, y0, x1, y1)`, when given, leave out a piece whose screen columns (x - y) or floor box does
// not reach what is drawn (a wall strip's band, a rim's cells). The catalogue's painters (web/item-paint.js) for
// /assets lay them out on K.PG at the anchor (side 'w' unflipped, 'n' flipped).
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';
import { FONT, shade } from './office-util.js';
import { ART } from './mount-side.js';

const R = Math.round;
// officeG's poly (web/office-util.js) with its outline given, without a closure per call.
export function fill(ctx, pts, col, stroke) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++)
    i ? ctx.lineTo(R(pts[i][0]), R(pts[i][1])) : ctx.moveTo(R(pts[i][0]), R(pts[i][1]));
  ctx.closePath();
  if (col) {
    ctx.fillStyle = col;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
// The last few results of a colour function of (a, b, p), so a frame that asks the same again makes no new string.
export function memo(f, size = 32) {
  const A = new Array(size),
    B = new Array(size),
    C = new Array(size),
    V = new Array(size);
  let next = 0;
  return (a, b, p) => {
    for (let i = 0; i < size; i++) if (A[i] === a && B[i] === b && C[i] === p) return V[i];
    const v = f(a, b, p);
    (A[next] = a), (B[next] = b), (C[next] = p), (V[next] = v);
    next = (next + 1) % size;
    return v;
  };
}
export const shadeOf = memo(shade);
// G.box's three faces of x..x+w × y..y+hh from z0 to z1 (web/office-util.js officeG): front, side, top.
export const boxOf = (P, x, y, w, hh, z0, z1) => [
  [P(x, y + hh, z0), P(x + w, y + hh, z0), P(x + w, y + hh, z1), P(x, y + hh, z1)],
  [P(x + w, y, z0), P(x + w, y + hh, z0), P(x + w, y + hh, z1), P(x + w, y, z1)],
  [P(x, y, z1), P(x + w, y, z1), P(x + w, y + hh, z1), P(x, y + hh, z1)],
];
// G.box's faces drawn: top, and the front and side shaded from it unless given (l, r); outlined as G.poly outlines.
export function drawBox(ctx, b, top, l, r, stroke) {
  fill(ctx, b[0], l || shadeOf(top, -22), stroke);
  fill(ctx, b[1], r || shadeOf(top, -38), stroke);
  fill(ctx, b[2], top, stroke);
}

// ---- the glass ledges: two, 1.2 and 1.4 cells long with 0.3 between, 18 px up ----
const LEDGES = [
  [0, 1.2],
  [1.5, 2.9],
];
// A hung piece's start along its wall: on a w edge (x, y) at y + u, on an n edge at x + u.
const startOf = (x, y, side, u) => (side === 'n' ? x + u : y + u);
export function ledgesOf(P, x, y, side, u = 0) {
  const s = startOf(x, y, side, u);
  return LEDGES.map(([a, b]) => {
    const A = s + a,
      B = s + b,
      Q = (v, z) => (side === 'n' ? P(v, y, z) : P(x, v, z));
    return {
      pts: [Q(A, 18), Q(B, 18), Q(B, 18.5), Q(A, 18.5)],
      cols: side === 'n' ? [A - y, B - y] : [x - B, x - A],
    };
  });
}
export function drawLedges(ctx, list, on) {
  for (let i1 = 0, l; i1 < list.length; i1++) {
    l = list[i1];
    if (on && !on(l.cols[0], l.cols[1])) continue;
    ctx.globalAlpha = 0.3;
    fill(ctx, l.pts, '#c9cfdc', null);
    ctx.globalAlpha = 1;
  }
}

// ---- the row of books: a board 2.4 cells long (web/mount-side.js ART), 20 px up, 0.28 deep, eight books on it ----
const BOOKS = ['#e5484d', '#3e8ed0', '#f5a524', '#46a758', '#8e4ec6', '#12a594', '#e8e2d6', '#5b5bd6'],
  BOOK_H = [8, 6, 9, 7, 8, 5, 7, 9],
  BOARD = ART['wall.books'][2];
export function booksOf(P, x, y, side, u = 0) {
  const s = startOf(x, y, side, u),
    n = side === 'n';
  return {
    board: n ? boxOf(P, s, y, BOARD, 0.28, 20, 22) : boxOf(P, x, s, 0.28, BOARD, 20, 22),
    books: BOOKS.map((col, k) => ({
      box: n
        ? boxOf(P, s + 0.08 + k * 0.27, y + 0.03, 0.2, 0.2, 22, 22 + BOOK_H[k])
        : boxOf(P, x + 0.03, s + 0.08 + k * 0.27, 0.2, 0.2, 22, 22 + BOOK_H[k]),
      col,
      l: shade(col, -22),
      r: shade(col, -38),
    })),
    cols: n ? [s - y - 0.28, s + BOARD - y] : [x - (s + BOARD), x - s + 0.28],
  };
}
export function drawBooks(ctx, b, th, on) {
  if (on && !on(b.cols[0], b.cols[1])) return;
  drawBox(ctx, b.board, shadeOf(th.trim, -10), null, null, th.stroke);
  for (let i2 = 0; i2 < b.books.length; i2++) {
    const k = b.books[i2];
    drawBox(ctx, k.box, k.col, k.l, k.r, th.stroke);
  }
}

// ---- an aisle's dashed line: from (a, b) to (c, d), a dash 0.4 of every half cell ----
// x, y its anchor cell; along y from (x + mid, y), flipped along x from (x, y + mid); n cells long.
export function aisleOf(P, x, y, flip, n, mid) {
  const [a, b, c, d] = flip ? [x, y + mid, x + n, y + mid] : [x + mid, y, x + mid, y + n],
    L = Math.max(c - a, d - b) * 2,
    dashes = [];
  for (let k = 0; k < L; k += 2) {
    const u = a + ((c - a) * k) / L,
      v = b + ((d - b) * k) / L,
      u1 = a + ((c - a) * (k + 0.8)) / L,
      v1 = b + ((d - b) * (k + 0.8)) / L;
    dashes.push({ box: [u, v, u1, v1], p0: P(u, v), p1: P(u1, v1) });
  }
  return { box: [a, b, c, d], dashes };
}
// (the pen is set beforehand, once for all the aisles: web/shell-paint-bake.js)
export function drawAisle(ctx, A, near) {
  if (near && !near(A.box[0], A.box[1], A.box[2], A.box[3])) return;
  for (let i3 = 0, s; i3 < A.dashes.length; i3++) {
    s = A.dashes[i3];
    if (near && !near(s.box[0], s.box[1], s.box[2], s.box[3])) continue;
    ctx.beginPath();
    ctx.moveTo(s.p0[0], s.p0[1]);
    ctx.lineTo(s.p1[0], s.p1[1]);
    ctx.stroke();
  }
}
export const aislePen = (th, df) => (th.stroke ? '#c9d3e3' : Light.day(df) ? '#c9a77a' : '#3a4462');

// ---- a word painted on the floor (and a zone's name): the floor's paint ----
// (a, b, c, d) the text's reading and downward direction on screen: along x, or along y (a zone's name)
export const ALONG_X = Object.freeze([1, 0.5, -1, 0.5]),
  ALONG_Y = Object.freeze([1, -0.5, 1, 0.5]);
// The word from its top-left corner (x, y) on the floor, s its size: its point and each letter's floor box.
export function wordOf(P, x, y, text, s, m) {
  const ny = m === ALONG_Y;
  return {
    x,
    y,
    text: text.toUpperCase(),
    s,
    m,
    at: P(x, y),
    letters: [...text].map((_, i) => {
      const u0 = (4 * i * s) / 16,
        u1 = ((4 * i + 3) * s) / 16,
        v = (5 * s) / 16;
      return ny ? [x, y - u1, x + v, y - u0] : [x + u0, y, x + u1, y + v];
    }),
  };
}
// text3 (web/office-util.js) of a word already in capitals, a letter at a time from `from` to `to`, at x + 4 a letter
// from the first: the same calls, without the array and the closure text3 makes per call.
function glyphs(ctx, str, from, to, x, y, col) {
  ctx.fillStyle = col;
  for (let i = from; i < to; i++) {
    const f = FONT[str[i]];
    if (!f) continue;
    for (let b = 0; b < 15; b++) if (f[b] === '1') ctx.fillRect(x + i * 4 + (b % 3), y + Math.floor(b / 3), 1, 1);
  }
}
// near: the whole word, else only the letters near the cells drawn (each letter on its own)
export function drawWord(ctx, w, col, th, near) {
  ctx.save();
  ctx.translate(R(w.at[0]), R(w.at[1]));
  ctx.transform(w.m[0], w.m[1], w.m[2], w.m[3], 0, 0);
  ctx.scale(w.s, w.s);
  ctx.globalAlpha = th.stroke ? 0.7 : 0.6;
  if (!near) glyphs(ctx, w.text, 0, w.text.length, 0, 0, col);
  else
    for (let i = 0; i < w.text.length; i++) {
      const b = w.letters[i];
      if (near(b[0], b[1], b[2], b[3])) glyphs(ctx, w.text, i, i + 1, 0, 0, col);
    }
  ctx.restore();
  ctx.globalAlpha = 1;
}
export const wordColour = df => (Light.day(df) ? '#8a5a2a' : '#a8763e');

// ---- the EXIT's mat: in front of the door's leaf, its middle c along the wall ----
export function matOf(P, x, y, side, c) {
  const box = side === 'n' ? [c - 0.6, y, c + 0.6, y + 0.9] : [x, c - 0.6, x + 0.9, c + 0.6];
  const pts =
    side === 'n'
      ? [P(c - 0.6, y + 0.05), P(c - 0.6, y + 0.9), P(c + 0.6, y + 0.9), P(c + 0.6, y + 0.05)]
      : [P(x + 0.05, c - 0.6), P(x + 0.9, c - 0.6), P(x + 0.9, c + 0.6), P(x + 0.05, c + 0.6)];
  return { box, pts };
}
// ---- a window's light on the floor: from the sill (its start at x along the wall), 1.6 cells into the room ----
export function lightOf(P, x, y, side, n = 3) {
  const a = n - 0.9,
    b = n - 0.4;
  if (side === 'w')
    return {
      box: [x, y, x + 1.6, y + b],
      pts: [P(x + 0.05, y + 0.3), P(x + 0.05, y + a), P(x + 1.6, y + b), P(x + 1.6, y + 0.8)],
    };
  return {
    box: [x, y, x + b, y + 1.6],
    pts: [P(x + 0.3, y + 0.05), P(x + a, y + 0.05), P(x + b, y + 1.6), P(x + 0.8, y + 1.6)],
  };
}

// ---- the catalogue's painters (/assets): each laid out on K.PG at its anchor, drawn once ----
const sideOf = inst => (inst.flip ? 'n' : 'w');
ItemPaint.register('wall.ledges', (K, inst) => drawLedges(K.ctx, ledgesOf(K.PG, 0, 0, sideOf(inst))));
ItemPaint.register('wall.books', (K, inst, t, st) => drawBooks(K.ctx, booksOf(K.PG, 0, 0, sideOf(inst)), K.G.th));
ItemPaint.register('floor.aisle', (K, inst, t, st) => {
  const o = inst.o || {},
    vert = !!(ItemPaint.rotOf(inst, Catalog.get('floor.aisle')) & 1);
  K.ctx.strokeStyle = aislePen(K.G.th, st.df);
  K.ctx.lineWidth = 1;
  drawAisle(K.ctx, aisleOf(K.PG, 0, 0, vert, o.n || 3, o.mid ?? 0.5));
});
ItemPaint.register('floor.word', (K, inst, t, st) => {
  const o = inst.o || {},
    m = ItemPaint.rotOf(inst, Catalog.get('floor.word')) & 1 ? ALONG_Y : ALONG_X;
  const w = wordOf(K.PG, o.dx || 0, o.dy || 0, o.text || 'PANTRY', 2.5, m);
  drawWord(K.ctx, w, wordColour(st.df), K.G.th);
});

// An edge key 'x,y,side' as [x, y, side].
export const edge = at => {
  const p = at.split(',');
  return [+p[0], +p[1], p[2]];
};
// ---- the plan's sets (web/shell-paint.js plan) ----
// Whether two lines or runs ({ n, x, y, x1, y1 }: along x on row y, or along y on column x) meet: an end of one on
// the other (a corner, a T, one going on from the other).
const onSeg = (px, py, S) => (S.n ? py === S.y && px >= S.x && px <= S.x1 : px === S.x && py >= S.y && py <= S.y1);
const meet = (A, B) => onSeg(A.x, A.y, B) || onSeg(A.x1, A.y1, B) || onSeg(B.x, B.y, A) || onSeg(B.x1, B.y1, A);
// The lines and runs by the points of the grid (a row and a column) they touch: ends, the point -> the indexes (in
// order) of those with an end there; on, those passing through it, ends included. A point's key: one number.
const key = (x, y) => (x + 4096) * 8192 + (y + 4096);
const whole = S => Number.isInteger(S.x) && Number.isInteger(S.y) && Number.isInteger(S.x1) && Number.isInteger(S.y1);
function indexOf(segs) {
  const ends = new Map(),
    on = new Map(),
    put = (m, k, i) => {
      const l = m.get(k);
      if (!l) m.set(k, [i]);
      else if (l[l.length - 1] !== i) l.push(i);
    };
  segs.forEach((S, i) => {
    if (!whole(S)) return;
    put(ends, key(S.x, S.y), i);
    put(ends, key(S.x1, S.y1), i);
    if (S.n) for (let x = S.x; x <= S.x1; x++) put(on, key(x, S.y), i);
    else for (let y = S.y; y <= S.y1; y++) put(on, key(S.x, y), i);
  });
  // (a line or run off the grid's points, none so far: tried against every other)
  return { segs, ends, on, odd: segs.some(S => !whole(S)), mark: new Int32Array(segs.length) };
}
// The first line or run edge 'x,y,side' is on, or null.
function segAt(I, ex, ey, side) {
  const n = side === 'n',
    on = S => n === S.n && (n ? S.y === ey && ex >= S.x && ex < S.x1 : S.x === ex && ey >= S.y && ey < S.y1);
  if (I.odd) return I.segs.find(on) || null;
  for (const i of I.on.get(key(ex, ey)) || []) if (on(I.segs[i])) return I.segs[i];
  return null;
}
// The indexes, in order, of S (index i) and every line or run that meets it: one with an end on a point of S, or
// passing through an end of S.
function nearOf(I, S, i) {
  const { segs, mark } = I,
    out = [i],
    look = list => {
      if (list)
        for (const j of list)
          if (mark[j] !== i + 1 && j !== i && meet(S, segs[j])) {
            mark[j] = i + 1;
            out.push(j);
          }
    };
  if (I.odd || !whole(S)) segs.forEach((T, j) => j !== i && meet(S, T) && out.push(j));
  else {
    if (S.n) for (let x = S.x; x <= S.x1; x++) look(I.ends.get(key(x, S.y)));
    else for (let y = S.y; y <= S.y1; y++) look(I.ends.get(key(S.x, y)));
    look(I.on.get(key(S.x, S.y)));
    look(I.on.get(key(S.x1, S.y1)));
  }
  return out.sort((a, b) => a - b);
}
// What a strip draws: the lines and runs that meet its own (today's two walls meet at their corner, so either draws
// the other's corner), the hung pieces and the doors on them, each list in the plan's order; the pieces on no wall in
// every strip's. One set per line or run (segOf: strip -> its line or run), and `all` for an end (no strip). Found by
// row and column (D8: indexOf), the same sets as every line tried against every other.
export function setsOf(p, segOf) {
  const segs = [...p.lines, ...p.other],
    I = indexOf(segs),
    ix = new Map(segs.map((S, i) => [S, i])),
    // the pieces by the index of the line or run they hang on (-1: none)
    byOf = list => {
      const by = new Map();
      list.forEach((pc, k) => {
        const i = pc.seg ? ix.get(pc.seg) : -1;
        if (!by.has(i)) by.set(i, []);
        by.get(i).push(k);
      });
      return by;
    },
    pick = (list, by, near) => {
      const ks = [...(by.get(-1) || [])];
      for (const i of near) for (const k of by.get(i) || []) ks.push(k);
      return ks.sort((a, b) => a - b).map(k => list[k]);
    };
  for (const pc of [...p.hung, ...p.doors]) {
    const [x, y, side] = edge(pc.at0);
    pc.seg = segAt(I, x, y, side);
  }
  const hungBy = byOf(p.hung),
    doorsBy = byOf(p.doors),
    L = p.lines.length;
  const bySeg = new Map(
    segs.map((S, i) => {
      const near = nearOf(I, S, i);
      return [
        S,
        {
          lines: near.filter(j => j < L).map(j => segs[j]),
          other: near.filter(j => j >= L).map(j => segs[j]),
          hung: pick(p.hung, hungBy, near),
          doors: pick(p.doors, doorsBy, near),
        },
      ];
    }),
  );
  const sets = new Map();
  for (const [s, S] of segOf) sets.set(s, bySeg.get(S));
  return { sets, all: { lines: p.lines, other: p.other, hung: p.hung, doors: p.doors } };
}
