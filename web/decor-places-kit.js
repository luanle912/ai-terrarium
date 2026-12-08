// Shared high-detail pixel-art architectural primitives for Places Wave 1 (Agent scale: standing agent = 21z).
// Provides checkerboard pavers, slatted plank decks, multi-course tiled roofs, curved pagoda eaves, masonry joints,
// shoji lattice windows, scalloped striped awnings, lanterns, ground night light pools, and layered foliage.
import { shade, text3 } from './decor-kit.js';
import { softGlow } from './decor-garden.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

export const W_T = '#b68657',
  W_L = '#8f653c',
  W_R = '#6e4c2b',
  W_D = '#4a321d',
  XMAS = ['#ff5a5f', '#ffd166', '#50fa7b', '#38bdf8'];

export const snowCap = (o, c) => (o.snow > 0.35 ? '#eef4fb' : c);

// Base stone/terrazzo pad with checkerboard 0.5x0.5 paver tiles and mortar seams (like office-draw-smoking.js).
export function paverPad(R, W, H, c1, c2, edge, o, step = 0.5) {
  const sn = o.snow > 0.45;
  R.box(0, 0, W, H, 0, 1.4, sn ? '#cdd8e6' : edge, shade(edge, -14), shade(edge, -28));
  const a = sn ? '#e6eef8' : c1,
    b = sn ? '#dae4f0' : c2;
  for (let y = 0; y < H - 0.05; y += step) {
    for (let x = 0; x < W - 0.05; x += step) {
      const w = Math.min(step - 0.05, W - x - 0.04),
        h = Math.min(step - 0.05, H - y - 0.04);
      const col = (Math.round(x / step) + Math.round(y / step)) & 1 ? a : b;
      R.poly(
        [
          [x + 0.03, y + 0.03, 1.45],
          [x + 0.03 + w, y + 0.03, 1.45],
          [x + 0.03 + w, y + 0.03 + h, 1.45],
          [x + 0.03, y + 0.03 + h, 1.45],
        ],
        col,
      );
    }
  }
}

// Slatted wooden deck / engawa / stage planks with crisp seam lines.
export function plankDeck(R, OK, x, y, w, h, z0, z1, col, o) {
  const top = o.snow > 0.45 ? '#dde6f0' : col;
  R.box(x, y, w, h, z0, z1, top, shade(col, -20), shade(col, -36));
  const seam = shade(top, -28);
  for (let py = y + 0.25; py < y + h - 0.08; py += 0.25) {
    OK.line(R.pt(x + 0.04, py, z1 + 0.1), R.pt(x + w - 0.04, py, z1 + 0.1), seam, 0.85);
  }
}

// Pitched ceramic/slate tiled roof with horizontal tile courses, eave overhang, bargeboards & ridge cap.
export function tileRoof(R, OK, x, y, w, h, z0, z1, cF, cB, ridge, o) {
  const my = y + h / 2,
    f = snowCap(o, cF),
    b = snowCap(o, cB);
  R.poly([[x, y, z0], [x + w, y, z0], [x + w, my, z1], [x, my, z1]], b);
  R.poly([[x, my, z1], [x + w, my, z1], [x + w, y + h, z0], [x, y + h, z0]], f);
  R.poly([[x + w, y, z0], [x + w, y + h, z0], [x + w, my, z1]], shade(f, -26));
  // Horizontal tile courses along the visible front slope
  const course = shade(f, -18);
  for (let k = 1; k <= 4; k++) {
    const f0 = k / 5,
      cy = my + (h / 2) * f0,
      cz = z1 - (z1 - z0) * f0;
    OK.line(R.pt(x + 0.06, cy, cz + 0.2), R.pt(x + w - 0.06, cy, cz + 0.2), course, 1.0);
  }
  // Vertical tile ribs
  const rib = shade(f, -12);
  for (let rx = x + 0.45; rx < x + w - 0.2; rx += 0.45) {
    OK.line(R.pt(rx, my, z1), R.pt(rx, y + h, z0), rib, 0.8);
  }
  // Eave fascia trim + ridge beam + end finials
  OK.line(R.pt(x, y + h, z0), R.pt(x + w, y + h, z0), shade(f, -34), 2.0);
  R.box(x - 0.06, my - 0.08, w + 0.12, 0.16, z1 - 0.6, z1 + 1.6, ridge, shade(ridge, -18), shade(ridge, -32));
  R.box(x - 0.08, my - 0.1, 0.16, 0.2, z1 + 1.2, z1 + 3.0, ridge);
  R.box(x + w - 0.08, my - 0.1, 0.16, 0.2, z1 + 1.2, z1 + 3.0, ridge);
}

// Curved upturned East-Asian pagoda roof tier with upturned corner horns & ribbed hip ridges.
export function pagodaRoof(R, OK, x, y, w, h, z0, z1, cF, cB, o) {
  const mx = x + w / 2,
    my = y + h / 2,
    f = snowCap(o, cF),
    b = snowCap(o, cB);
  const ov = 0.42,
    lift = 2.6;
  // 4 sloped facets in strict isometric back-to-front order: far faces (y-ov, x-ov) first, near faces last!
  R.poly([[x - ov, y - ov, z0 + lift], [x + w + ov, y - ov, z0 + lift], [mx, my, z1]], b);
  R.poly([[x - ov, y - ov, z0 + lift], [x - ov, y + h + ov, z0 + lift], [mx, my, z1]], shade(b, -12));
  R.poly([[x - ov, y + h + ov, z0 + lift], [x + w + ov, y + h + ov, z0 + lift], [mx, my, z1]], f);
  R.poly([[x + w + ov, y - ov, z0 + lift], [x + w + ov, y + h + ov, z0 + lift], [mx, my, z1]], shade(f, -20));
  // Horizontal tile courses on front face
  for (let k = 1; k <= 3; k++) {
    const f0 = k / 4;
    const lx = mx + (x - ov - mx) * f0,
      rx = mx + (x + w + ov - mx) * f0,
      cy = my + (y + h + ov - my) * f0,
      cz = z1 + (z0 + lift - z1) * f0;
    OK.line(R.pt(lx, cy, cz), R.pt(rx, cy, cz), shade(f, -22), 1.0);
  }
  // Ornate curved hip ridges & upturned gold corner tips
  [
    [x - ov, y - ov], [x + w + ov, y - ov],
    [x - ov, y + h + ov], [x + w + ov, y + h + ov],
  ].forEach(([cx, cy]) => {
    OK.line(R.pt(mx, my, z1 + 0.5), R.pt(cx, cy, z0 + lift + 0.6), '#fbbf24', 1.5);
  });
}

// Sloped striped storefront awning with scalloped front valance & underside shadow.
export function stripedAwning(R, x, y, w, depth, zTop, zBot, stripes, c1, c2, o) {
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++) {
    const ax = x + i * sw,
      col = snowCap(o, i % 2 ? c2 : c1);
    R.poly([[ax, y, zTop], [ax + sw, y, zTop], [ax + sw, y + depth, zBot], [ax, y + depth, zBot]], col);
    R.faceL(ax, ax + sw, y + depth, zBot - 2.2, zBot, shade(col, -18));
  }
}

// Multi-pane lattice window (shoji / cafe / observatory) with warm night glow.
export function latticeWindow(R, OK, x0, x1, y, z0, z1, cols, rows, paneCol, frameCol) {
  R.faceL(x0, x1, y, z0, z1, paneCol);
  for (let c = 0; c <= cols; c++) {
    const x = x0 + ((x1 - x0) * c) / cols;
    OK.line(R.pt(x, y + 0.02, z0), R.pt(x, y + 0.02, z1), frameCol, c === 0 || c === cols ? 1.5 : 0.9);
  }
  for (let r = 0; r <= rows; r++) {
    const z = z0 + ((z1 - z0) * r) / rows;
    OK.line(R.pt(x0, y + 0.02, z), R.pt(x1, y + 0.02, z), frameCol, r === 0 || r === rows ? 1.5 : 0.9);
  }
}

// Hanging glowing paper lantern with top/bottom caps + night halo.
export function lantern(K, R, x, y, z, col, night, glow = 18) {
  const [lx, ly] = R.pt(x, y, z);
  K.rect(lx - 1.6, ly - 3.2, 3.2, 1.3, '#1e293b');
  K.ell(lx, ly, 3.1, 3.8, night ? '#ffe7a3' : col);
  K.rect(lx - 2.6, ly - 0.6, 5.2, 0.9, shade(col, -25));
  K.rect(lx - 1.5, ly + 2.7, 3.0, 1.2, '#1e293b');
  if (night) softGlow(K, lx, ly, glow, col, 0.34);
}

// Warm glowing light pool cast onto stone pavers after dark.
export function groundPool(K, R, x, y, rx, ry, col, alpha = 0.24) {
  const [lx, ly] = R.pt(x, y, 1.55);
  const ctx = K.ctx;
  if (!ctx) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.ellipse(lx, ly, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Shaded pixel foliage cluster (lit top, midtone body, shaded right side).
export function shrub(K, R, x, y, z, rad, cL, cM, cD) {
  const [cx, cy] = R.pt(x, y, z);
  K.ell(cx + 2, cy + 2, rad * 1.1, rad * 0.78, cD);
  K.ell(cx, cy, rad * 1.05, rad * 0.75, cM);
  K.ell(cx - rad * 0.28, cy - rad * 0.28, rad * 0.58, rad * 0.42, cL);
}

// Isometric-skewed pixel signboard drawn flush along a faceL ('L') or faceR ('R') wall plane.
export function signText(K, R, x, y, z, label, col, face = 'L') {
  const ctx = K.ctx;
  if (!ctx) return;
  const [sx, sy] = R.pt(x, y, z);
  const w = label.length * 4 - 1;
  // On 's' facing: faceL slopes down-right (+0.5), faceR slopes up-right (-0.5). On 'e' (rotated 90°), they swap!
  const isR = (face === 'R') !== (R.d === 'e');
  const slope = isR ? -0.5 : 0.5;
  ctx.save();
  ctx.transform(1, slope, 0, 1, Math.round(sx - w / 2), Math.round(sy - 2.5 - (slope * w) / 2));
  text3(ctx, label, 0, 0, col);
  ctx.restore();
}

// Shared ItemPaint registration factory for Places.
const PL_O = { night: false, snow: 0, season: 'summer', christmas: false, dir: 'front', C: null };
export function registerPlace(id, fn, rot2 = true) {
  ItemPaint.register(id, (K, inst, t, st) => {
    PL_O.dir = rot2 && ItemPaint.rotOf(inst, Catalog.get(id)) & 1 ? 'side' : 'front';
    PL_O.night = Light.night(st.df);
    PL_O.snow = st.snow || 0;
    PL_O.season = (st.look && st.look.season) || 'summer';
    PL_O.christmas = !!(
      st.look &&
      ((st.look.event && st.look.event.key === 'christmas') || (st.look.extras && st.look.extras.size > 0))
    );
    PL_O.C = K.C || null;
    fn(K.kit, t, PL_O);
  });
}
