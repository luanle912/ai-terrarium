// The builder's overlay for the shell's tools (docs/plans/2026-11-20-island-builder-gd3-plan.md, Task 14), drawn by
// web/edit-overlay.js into its own canvas, in the same picture (only when the builder's state or the view changes,
// one requestAnimationFrame; never from the frame loop). Its colours are the overlay's one palette (PALETTE): each
// colour has one meaning, the issue marks' own (C26) shared with nothing else.
//   EditOverlayShell.draw(ctx, st, raised)  what the shell's tools show, the transform the scene's (rk) already:
//     the zones        tool 'zone': each zone of built.zones tinted a light colour of its own (ZONE_TINTS by its
//                      index), a polygon per row run of its cells (zone.runs), and the name of a work zone's project
//                      in the middle of a cell of its own (namePoint: its label's, else the zone's cell nearest its
//                      cells' centre; a sliver, no seat and under 3 cells, never one); the zone asked about
//                      (zonePick) outlined. The polygons and names are laid out once per Built (zonesOf), never per
//                      draw
//     a rect drag      floor, path, flower (drag.kind 'rect'): the cells of drag.rect filled green (fits) or red;
//                      the cells a floor stroke leaves out (drag.drop, the shore margin's: GĐ5 FW2 B7) red over it;
//                      (refused), outlined; an erase (Alt, drag.erase): only a red dashed outline
//     a line drag      wall (drag.kind 'line'): each edge of the line a 3 px segment on the floor, red where the rule
//                      refused that edge (drag.why.cells, wall.island), green elsewhere; an erase: red, dashed
//     a hung piece     placed (placing.at) or dragged (drag.hung, drag.at): its shadow on the wall over the edge (the
//                      band def.mount, its length a door's 1 or its longest side), green or red, and the edge lit
//     the edge         tool 'wall' with no drag: the edge under the pointer (state.edge) lit
//     a path run       tool 'select': the run selected (state.pathSel, R9 Task 4) outlined in the selection's colour
//   EditOverlayShell.PALETTE, MARK, ZONE_TINTS, STATS (zones: plans laid out)
// Walls (and so what hangs on them) stand on their edge's floor, the higher cell beside it (web/shell-paint.js, GĐ3
// Task 14b): a hung piece's shadow too; what lies on the floor (cells, edges) is at the cell's own level (raised:
// EditPick.FLOOR).
import { Catalog } from './catalog.js';
import { EditPick } from './edit-pick.js';
import { spanOf } from './mount-side.js';

const TW = 16,
  TH = 8,
  FLOOR = EditPick.FLOOR;

// One colour, one meaning (C26). A meaning's fills and tints are its colour with an alpha.
export const PALETTE = Object.freeze({
  fits: '#46a758', // a ghost, a frame, an edge that fits
  refused: '#e5484d', // ... that the rules refuse; an issue that rejects (MARK.reject)
  pending: '#f5a524', // an issue pending
  warn: '#8b93a7', // an issue that only warns
  fixed: '#5d6578', // a fixed item under the pointer, dashed
  hidden: '#b07cf0', // an event's pieces kept while their event is off, dashed
  selected: '#3e8ed0', // the selection, the box being dragged out, the zone asked about
  hover: 'rgba(255,255,255,0.9)', // the item under the pointer
  grid: 'rgba(214,226,255,0.28)', // the grid by night
  gridDay: 'rgba(24,40,16,0.42)', // the grid by day
  slot: 'rgba(255,209,102,0.75)', // a free slot on a counter
  edge: '#5ee0f0', // the edge under the pointer
  dock: '#2b8fb3', // the boat dock (GĐ5 Q2): its cell dashed, its name
  cursor: '#fff1b8', // the keyboard's cell cursor (GĐ5 Task 10): a light diamond, on a dark cell (FW4 B14)
  cursorDark: '#14161c', // ... a dark diamond, on a light cell (FW4 B14)
  ink: '#141821', // text: an issue's "!", a zone's name
});
export const MARK = Object.freeze({ reject: PALETTE.refused, pending: PALETTE.pending, warn: PALETTE.warn });
export const ZONE_TINTS = Object.freeze([
  '#9ec5fe',
  '#c9b8fb',
  '#fbb6ce',
  '#fcd9a0',
  '#a7e8d4',
  '#d9f2a6',
  '#f9c9a4',
  '#b9e3f9',
]);
const FITS_FILL = PALETTE.fits + '80',
  REFUSED_FILL = PALETTE.refused + '80',
  DASH = [3, 2],
  SOLID = [],
  SLIVER = 3;
export const STATS = { zones: 0 };

// the projection of the picture being drawn (set by draw: the Built's frame)
let OX = 0,
  OY = 0;
const X = (x, y) => OX + (x - y) * TW,
  Y = (x, y, z) => OY + (x + y) * TH - z;

// A zone's name: its project's, at most 12 letters (a longer name drops its leading words first, then is cut), as
// the floor's (web/shell-paint-floor.js nameOf) and a zone sign's.
function nameOf(dk) {
  let name = String(dk).toUpperCase();
  while (name.length > 12 && /[-_.]/.test(name)) name = name.replace(/^[^-_.]*[-_.]/, '');
  return name.slice(0, 12);
}

// The zones of a Built laid out once: each run's quad (x, y of its four corners at its level), the runs of zone k
// from at[k] to at[k + 1], the names to write ({ x, y, text }).
const ZONES = new WeakMap();
function zonesOf(built, raised) {
  let p = ZONES.get(built);
  if (p) return p;
  STATS.zones++;
  const zones = built.zones || [],
    ox = built.frame.OX,
    oy = built.frame.OY;
  let n = 0;
  for (const z of zones) n += z.runs.length / 3;
  const quad = new Float32Array(n * 8),
    at = new Int32Array(zones.length + 1),
    names = [];
  let r = 0;
  zones.forEach((z, k) => {
    at[k] = r;
    for (let j = 0; j < z.runs.length; j += 3, r++) {
      const y = z.runs[j],
        xa = z.runs[j + 1],
        xb = z.runs[j + 2],
        h = raised(xa, y) ? FLOOR : 0,
        q = r * 8;
      quad.set([xa, y, xb, y, xb, y + 1, xa, y + 1], q);
      for (let c = 0; c < 8; c += 2) {
        const cx = quad[q + c],
          cy = quad[q + c + 1];
        quad[q + c] = ox + (cx - cy) * TW;
        quad[q + c + 1] = oy + (cx + cy) * TH - h;
      }
    }
    // a name: a work zone's project (a sliver never: no seat and under SLIVER cells; it holds no project, and its
    // label point is the middle of a strip of lawn-thin floor)
    const sliver = !z.work && z.cells.length < SLIVER;
    if (z.project && z.label && !sliver) {
      const [lx, ly] = namePoint(z, built.grid),
        h = raised(Math.floor(lx), Math.floor(ly)) ? FLOOR : 0;
      names.push({ x: ox + (lx - ly) * TW, y: oy + (lx + ly) * TH - h, text: nameOf(z.project), at: [lx, ly] });
    }
  });
  at[zones.length] = r;
  ZONES.set(built, (p = { quad, at, names }));
  return p;
}
// Where a zone's name is written (cells x, y on its floor): the middle of a cell of its own, so the name sits on the
// zone's floor (a cell is 32 px wide in its middle): the cell half a cell on from its label (down the screen 8 px,
// where the floor's word is) when that is the zone's, else its cell nearest the centre of its cells (an L's or a U's
// label can fall off its floor: GĐ3 Task 14 M2). Once per Built.
function namePoint(z, grid) {
  const lx = Math.floor(z.label[0] + 0.5),
    ly = Math.floor(z.label[1] + 0.5);
  if (z.cells.includes(grid.idx(lx, ly))) return [lx + 0.5, ly + 0.5];
  let cx = 0,
    cy = 0;
  for (const i of z.cells) (cx += (i % grid.w) + grid.x0 + 0.5), (cy += Math.floor(i / grid.w) + grid.y0 + 0.5);
  (cx /= z.cells.length), (cy /= z.cells.length);
  let best = z.cells[0],
    far = Infinity;
  for (const i of z.cells) {
    const d = Math.hypot((i % grid.w) + grid.x0 + 0.5 - cx, Math.floor(i / grid.w) + grid.y0 + 0.5 - cy);
    if (d < far) (far = d), (best = i);
  }
  return [(best % grid.w) + grid.x0 + 0.5, Math.floor(best / grid.w) + grid.y0 + 0.5];
}
function runsPath(ctx, p, k) {
  const q = p.quad;
  for (let r = p.at[k]; r < p.at[k + 1]; r++) {
    const o = r * 8;
    ctx.moveTo(q[o], q[o + 1]);
    ctx.lineTo(q[o + 2], q[o + 3]);
    ctx.lineTo(q[o + 4], q[o + 5]);
    ctx.lineTo(q[o + 6], q[o + 7]);
    ctx.closePath();
  }
}
function drawZones(ctx, st, raised) {
  const p = zonesOf(st.built, raised),
    nz = p.at.length - 1;
  ctx.globalAlpha = 0.45;
  for (let k = 0; k < nz; k++) {
    ctx.beginPath();
    runsPath(ctx, p, k);
    ctx.fillStyle = ZONE_TINTS[k % ZONE_TINTS.length];
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const pick = st.zonePick;
  if (pick && pick.zone >= 0 && pick.zone < nz) {
    ctx.beginPath();
    runsPath(ctx, p, pick.zone);
    ctx.setLineDash(SOLID);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.selected;
    ctx.stroke();
    ctx.lineWidth = 1;
  }
  if (p.names.length) {
    ctx.font = 'bold 6px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.ink;
    for (let i = 0; i < p.names.length; i++) ctx.fillText(p.names[i].text, p.names[i].x, p.names[i].y);
  }
}

// The cells of rect [x0, y0, x1, y1) as quads, one a run of cells of one level along each row.
function rectPath(ctx, r, raised) {
  ctx.beginPath();
  for (let y = r[1]; y < r[3]; y++) {
    let xa = r[0];
    while (xa < r[2]) {
      const h = raised(xa, y) ? FLOOR : 0;
      let xb = xa + 1;
      while (xb < r[2] && (raised(xb, y) ? FLOOR : 0) === h) xb++;
      ctx.moveTo(X(xa, y), Y(xa, y, h));
      ctx.lineTo(X(xb, y), Y(xb, y, h));
      ctx.lineTo(X(xb, y + 1), Y(xb, y + 1, h));
      ctx.lineTo(X(xa, y + 1), Y(xa, y + 1, h));
      ctx.closePath();
      xa = xb;
    }
  }
}
function drawRect(ctx, g, raised) {
  if (!g.rect) return;
  rectPath(ctx, g.rect, raised);
  if (g.erase) {
    ctx.setLineDash(DASH);
    ctx.strokeStyle = PALETTE.refused;
    ctx.stroke();
    ctx.setLineDash(SOLID);
    return;
  }
  ctx.fillStyle = g.ok ? FITS_FILL : REFUSED_FILL;
  ctx.fill();
  ctx.strokeStyle = g.ok ? PALETTE.fits : PALETTE.refused;
  ctx.stroke();
  // the cells a floor stroke leaves out (the shore margin's, GĐ5 FW2 B7): red over the green
  if (!g.drop) return;
  ctx.beginPath();
  for (const c of g.drop) {
    const h = raised(c[0], c[1]) ? FLOOR : 0;
    ctx.moveTo(X(c[0], c[1]), Y(c[0], c[1], h));
    ctx.lineTo(X(c[0] + 1, c[1]), Y(c[0] + 1, c[1], h));
    ctx.lineTo(X(c[0] + 1, c[1] + 1), Y(c[0] + 1, c[1] + 1, h));
    ctx.lineTo(X(c[0], c[1] + 1), Y(c[0], c[1] + 1, h));
    ctx.closePath();
  }
  ctx.fillStyle = REFUSED_FILL;
  ctx.fill();
}

// An edge (x, y, n: along x; else along y) as a segment on the floor, at the level of the higher cell beside it.
const edgeZ = (raised, x, y, n) => (raised(x, y) || (n ? raised(x, y - 1) : raised(x - 1, y)) ? FLOOR : 0);
function edgePath(ctx, raised, x, y, n) {
  const h = edgeZ(raised, x, y, n);
  ctx.moveTo(X(x, y), Y(x, y, h));
  ctx.lineTo(n ? X(x + 1, y) : X(x, y + 1), n ? Y(x + 1, y, h) : Y(x, y + 1, h));
}
const refusedAt = (cells, x, y) => {
  for (let i = 0; i < cells.length; i++) if (cells[i][0] === x && cells[i][1] === y) return true;
  return false;
};
function drawLine(ctx, g, raised) {
  const n = g.side === 'n',
    a = Math.min(g.a0, g.a),
    cells = g.why && g.why.cells ? g.why.cells : null;
  ctx.lineWidth = 3;
  ctx.lineCap = 'butt';
  // each pass: the edges it takes (red: refused, or every one of an erase; green: the rest)
  for (let pass = 0; pass < 2; pass++) {
    const red = pass === 1;
    let any = false;
    ctx.beginPath();
    for (let k = 0; k < g.n; k++) {
      const x = n ? a + k : g.x,
        y = n ? g.y : a + k,
        bad = g.erase || (!!cells && refusedAt(cells, x, y));
      if (bad !== red) continue;
      edgePath(ctx, raised, x, y, n);
      any = true;
    }
    if (!any) continue;
    ctx.setLineDash(g.erase ? DASH : SOLID);
    ctx.strokeStyle = red ? PALETTE.refused : PALETTE.fits;
    ctx.stroke();
  }
  ctx.setLineDash(SOLID);
  ctx.lineWidth = 1;
}

// An edge's name 'x,y,n' | 'x,y,w' read into one record (none: null).
const E = { x: 0, y: 0, n: true };
function edgeOf(at) {
  if (typeof at !== 'string') return null;
  const a = at.indexOf(','),
    b = at.indexOf(',', a + 1);
  if (a < 0 || b < 0) return null;
  E.x = +at.slice(0, a);
  E.y = +at.slice(a + 1, b);
  E.n = at.charCodeAt(b + 1) === 110; // 'n'
  return Number.isInteger(E.x) && Number.isInteger(E.y) ? E : null;
}
function litEdge(ctx, at, raised) {
  const e = edgeOf(at);
  if (!e) return;
  ctx.beginPath();
  edgePath(ctx, raised, e.x, e.y, e.n);
  ctx.setLineDash(SOLID);
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.edge;
  ctx.stroke();
  ctx.lineWidth = 1;
}
// A hung piece's shadow on the wall over edge `at`: the band def.mount up the wall from its floor (shell.edgeLv, where
// the art stands: GĐ3 Task 14b), over its span (web/mount-side.js spanOf: put up or moved, u 0); then the edge lit.
function hungShadow(ctx, d, at, ok, raised, shell) {
  const def = Catalog.get(d),
    e = edgeOf(at);
  if (!def || !e) return;
  const [a0, a1] = spanOf(def, 0),
    m = def.mount || [0, def.height || 0],
    // (the level the art stands at: the shell's edgeLv, which a raised restroom block beside it does not lift)
    f =
      shell && shell.edgeLv ? (shell.edgeLv(e.x, e.y, e.n ? 'n' : 'w') >= 1 ? FLOOR : 0) : edgeZ(raised, e.x, e.y, e.n),
    z0 = f + m[0],
    z1 = f + m[1],
    x0 = e.n ? e.x + a0 : e.x,
    y0 = e.n ? e.y : e.y + a0,
    x1 = e.n ? e.x + a1 : e.x,
    y1 = e.n ? e.y : e.y + a1;
  ctx.beginPath();
  ctx.moveTo(X(x0, y0), Y(x0, y0, z0));
  ctx.lineTo(X(x1, y1), Y(x1, y1, z0));
  ctx.lineTo(X(x1, y1), Y(x1, y1, z1));
  ctx.lineTo(X(x0, y0), Y(x0, y0, z1));
  ctx.closePath();
  ctx.fillStyle = ok ? FITS_FILL : REFUSED_FILL;
  ctx.fill();
  ctx.setLineDash(SOLID);
  ctx.strokeStyle = ok ? PALETTE.fits : PALETTE.refused;
  ctx.stroke();
  litEdge(ctx, at, raised);
}

// The path run the Select tool selected (state.pathSel, R9 Task 4): its outline in the selection's colour. Its edges
// were worked out once at the click (EditPick.pathRun: x, y, along x?), so a draw allocates nothing.
function drawPathSel(ctx, r, raised) {
  const e = r.edges;
  ctx.beginPath();
  for (let i = 0; i < e.length; i += 3) edgePath(ctx, raised, e[i], e[i + 1], e[i + 2] === 1);
  ctx.setLineDash(SOLID);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = PALETTE.selected;
  ctx.stroke();
  ctx.lineWidth = 1;
}

const hungPlacing = st =>
  st.tool === 'place' && st.placing && typeof st.placing.at === 'string' && !st.placing.to ? st.placing : null;

function draw(ctx, st, raised) {
  OX = st.built.frame.OX;
  OY = st.built.frame.OY;
  const g = st.drag;
  if (st.tool === 'zone') drawZones(ctx, st, raised);
  if (g && g.kind === 'rect') drawRect(ctx, g, raised);
  else if (g && g.kind === 'line') drawLine(ctx, g, raised);
  else if (g && g.hung) hungShadow(ctx, g.d, g.at, g.ok !== false, raised, st.built.shell);
  const p = hungPlacing(st);
  if (p) hungShadow(ctx, p.d, p.at, p.ok !== false, raised, st.built.shell);
  if (st.tool === 'wall' && !g && st.edge) litEdge(ctx, st.edge, raised);
  if (st.pathSel && st.tool === 'select') drawPathSel(ctx, st.pathSel, raised);
}

export const EditOverlayShell = { draw, drawPathSel, zonesOf, PALETTE, MARK, ZONE_TINTS, STATS };
