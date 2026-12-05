// 4-direction office furniture painters with fixed upper-left 3D lighting and clean back panels (imported by
// web/decor-furniture.js so every web/*.js module stays well under 700 lines).
import { shade } from './decor-kit.js';
import { litY, rotKit } from './rot-kit.js';

export const BOOKS = [
  [
    [0.08, 8, '#e5484d'],
    [0.06, 9, '#3e8ed0'],
    [0.1, 7, '#f5a524'],
    [0.07, 9, '#46a758'],
    [0.05, 8, '#e8e2d6'],
    [0.09, 8.5, '#8e4ec6'],
    [0.08, 7, '#12a594'],
  ],
  [
    [0.1, 8, '#5b5bd6'],
    [0.07, 9, '#e93d82'],
    [0.06, 7.5, '#ffd166'],
    [0.09, 9, '#2d3142'],
    [0.08, 8, '#ff8b3d'],
    [0.12, 5, '#c9d3e3'],
  ],
  [
    [0.07, 9, '#46a758'],
    [0.07, 8, '#3e8ed0'],
    [0.09, 9, '#e5484d'],
    [0.06, 7, '#e8e2d6'],
    [0.1, 8, '#12a594'],
  ],
];

export function drawBookshelf(K, t, r = 0, span = 2, ox = 0) {
  const R = rotKit(K, span, 1, r),
    { box, faceL, faceBack, cyl, P, blob } = R,
    w = '#8a5a3a',
    D = 0.42;
  const trophy = () => {
    box(ox + 0.25, 0.12, 0.12, 0.12, 46, 47.5, '#5c3a22');
    box(ox + 0.28, 0.15, 0.06, 0.06, 47.5, 50, '#e0b23a');
    box(ox + 0.24, 0.11, 0.14, 0.14, 50, 53.5, '#ffd166', '#e0b23a', '#c9971f');
  };
  if (R.backY) {
    // Solid wood back cabinet (visible on r=1 NW and r=2 NE)
    box(ox, 0, 1.2, D, 0, 46, w, '#a06b45', '#6b4428');
    faceBack(ox + 0.05, ox + 1.15, 0, 1.5, 44.5, '#5c3a22');
    [11.5, 23, 34.5].forEach(z => faceBack(ox + 0.05, ox + 1.15, 0, z, z + 0.8, '#4a2e1b'));
    faceBack(ox + 0.59, ox + 0.61, 0, 1.5, 44.5, '#4a2e1b');
    trophy();
    return;
  }
  box(ox, 0, 1.2, 0.05, 0, 46, '#5c3a22');
  const sideL = () => box(ox, 0, 0.07, D, 0, 46, w, '#a06b45', '#6b4428');
  const sideR = () => box(ox + 1.13, 0, 0.07, D, 0, 46, w, '#a06b45', '#6b4428');
  if (R.backX) sideR();
  else sideL();
  [0, 11.5, 23].forEach((z, si) => {
    box(ox, 0, 1.2, D, z, z + 2, w, '#a06b45', '#6b4428');
    const row = [];
    let x = ox + 0.12;
    for (const [bw, bh, c] of BOOKS[si]) {
      row.push([x, bw, bh, c]);
      x += bw + 0.012;
    }
    if (R.backX) row.reverse();
    for (const [bx, bw, bh, c] of row) {
      box(bx, 0.08, bw, 0.3, z + 2, z + 2 + bh, c);
      faceL(bx + 0.01, bx + bw - 0.01, 0.38, z + 2 + bh * 0.62, z + 3 + bh * 0.62, shade(c, 45));
    }
  });
  box(ox, 0, 1.2, D, 34.5, 36.5, w, '#a06b45', '#6b4428');
  const topBooks = () => {
    box(ox + 0.15, 0.12, 0.3, 0.25, 36.5, 40, '#e8e2d6');
    box(ox + 0.18, 0.1, 0.3, 0.25, 40, 42.5, '#3e8ed0');
  };
  const topPlant = () => {
    cyl(ox + 0.85, 0.22, 36.5, 40.5, 0.09, '#f6f4ee', '#d6d1c6');
    const [px, py] = P(ox + 0.85, 0.22, 40.5);
    [
      [-4, -4, 3],
      [3, -5, 3],
      [0, -8, 3],
      [-1, -2, 2],
    ].forEach(([dx, dy, rad], i) => blob(px + dx, py + dy, rad, i % 2 ? '#2e8556' : '#3fa36b'));
  };
  if (R.backX) (topPlant(), topBooks());
  else (topBooks(), topPlant());
  box(ox, 0, 1.2, D, 44, 46, w, '#a06b45', '#6b4428');
  if (R.backX) sideL();
  else sideR();
  trophy();
}

export function drawCoffee(K, t, r = 0) {
  const R = rotKit(K, 2, 1, r),
    { box, faceL, faceBack, P, rect, cyl, line, alpha } = R;
  box(0, 0, 2, 0.8, 0, 12, '#7a5a40', '#6b4e36', '#563e2b');
  [0.05, 1.02].forEach(x => {
    faceL(x, x + 0.93, 0.8, 1.5, 11, '#8a6a4e');
    faceL(x + 0.76, x + 0.82, 0.8, 5, 8.5, '#e6d7bf');
  });
  // (its back, the counter's own side: lit by the plane it lands on, spec §1)
  faceBack(0.06, 1.94, 0, 1.5, 11, litY(R, '#6b4e36', '#563e2b'));
  faceBack(0.99, 1.01, 0, 1.5, 11, '#3e2b1d');
  box(-0.03, -0.03, 2.06, 0.86, 12, 13.5, '#f2efe8', '#d6d1c6', '#bdb7aa');
  const espresso = () => {
    const front = () => {
      box(0.33, 0.58, 0.2, 0.08, 18, 20.5, '#2d3142');
      box(0.24, 0.6, 0.42, 0.18, 13.5, 14.3, '#3b4058');
      cyl(0.43, 0.69, 14.3, 16.8, 0.06, '#ffffff', '#e6e9ef');
      if (!R.backY && Math.floor(t) % 4 < 2) {
        const [sx, sy] = P(0.43, 0.66, 18);
        rect(sx, sy, 1, 3, '#6b3e24');
      }
    };
    if (R.backY) front();
    box(0.12, 0.1, 0.62, 0.5, 13.5, 26, '#c9d3e3', '#aab4c6', '#8f9ab0');
    box(0.12, 0.1, 0.62, 0.5, 26, 27, '#e3e9f3', '#c9d3e3', '#aab4c6');
    faceL(0.2, 0.66, 0.6, 22, 25, '#2d3142');
    faceBack(0.18, 0.68, 0.1, 15, 24.5, '#8f9ab0');
    for (let z = 16; z <= 22; z += 2) faceBack(0.24, 0.62, 0.1, z, z + 0.9, '#3b4058');
    if (!R.backY) {
      const [ax, ay] = P(0.3, 0.6, 24);
      rect(ax, ay, 1, 1, '#46a758');
      const [bx, by] = P(0.55, 0.6, 24);
      rect(bx, by, 1, 1, Math.floor(t * 2) % 2 ? '#e5484d' : '#5a1a1d');
      front();
    }
    [0.25, 0.42, 0.59].forEach(x => cyl(x, 0.3, 27, 29, 0.05, '#ffffff', '#e6e9ef'));
    line(P(0.74, 0.42, 23), P(0.84, 0.5, 16), '#8f9ab0');
  };
  const grinder = () => {
    box(0.95, 0.22, 0.26, 0.26, 13.5, 21, '#2d3142');
    alpha(0.85, () => box(0.98, 0.25, 0.2, 0.2, 21, 27, '#a06b45', '#8a5a3a', '#6b4428'));
    box(0.96, 0.23, 0.24, 0.24, 27, 28, '#2d3142');
  };
  const cups = () =>
    [0, 1, 2, 3].forEach(k => cyl(1.42, 0.35, 13.5 + k * 1.6, 15 + k * 1.6, 0.07, '#ffffff', '#e6e9ef'));
  const carafe = () => {
    cyl(1.75, 0.4, 13.5, 18.5, 0.08, '#cfe8ff', '#a9d3f5');
    const [jx, jy] = P(1.75, 0.4, 14.5);
    rect(jx - 2, jy - 2, 4, 2, '#6b3e24');
  };
  const order = R.backX ? [carafe, cups, grinder, espresso] : [espresso, grinder, cups, carafe];
  for (const fn of order) fn();
  for (let k = 0; k < 2; k++) {
    const p = (t * 0.7 + k * 0.5) % 1,
      [sx, sy] = P(0.43, 0.69, 18 + p * 10);
    alpha(0.7 * (1 - p), () => rect(sx + (Math.floor(p * 4) % 2), sy, 1, 2, '#e6e9ef'));
  }
}

export function drawFridge(K, t, r = 0) {
  const R = rotKit(K, 1, 1, r),
    { box, faceL, faceBack } = R;
  box(0.05, 0.05, 0.75, 0.7, 0, 1.5, '#2d3142');
  box(0, 0, 0.8, 0.75, 1.5, 42, '#eef1f6', '#d6dce6', '#bcc4d2');
  faceL(0, 0.8, 0.75, 27, 27.6, '#9aa6bd');
  if (!R.backY) {
    box(0.64, 0.75, 0.04, 0.05, 29, 38, '#9aa6bd');
    box(0.64, 0.75, 0.04, 0.05, 15, 24, '#9aa6bd');
  }
  faceL(0.1, 0.34, 0.75, 13, 22, '#ffd166');
  [20, 18, 16].forEach(z => faceL(0.13, 0.3, 0.75, z, z + 0.6, '#c9a227'));
  faceL(0.32, 0.52, 0.75, 31, 37, '#ffffff');
  faceL(0.34, 0.5, 0.75, 32, 36, '#5ec8ff');
  faceL(0.34, 0.5, 0.75, 32, 33.5, '#46a758');
  [
    [0.14, 35, '#e5484d'],
    [0.22, 23, '#3e8ed0'],
    [0.45, 20, '#8e4ec6'],
  ].forEach(([x, z, c]) => faceL(x, x + 0.05, 0.75, z, z + 2, c));
  faceL(0.1, 0.22, 0.75, 39.5, 40.5, '#8b93a7');
  // Back panel + condenser coils (visible on r=1,2; no-op on r=0,3)
  faceBack(0.08, 0.72, 0, 4, 39, '#9aa6bd');
  for (let z = 8; z <= 34; z += 3.5) faceBack(0.14, 0.66, 0, z, z + 1.2, '#2d3142');
}

export function drawCooler(K, t, r = 0) {
  const R = rotKit(K, 1, 1, r),
    { box, faceL, faceBack, P, rect, cyl, alpha } = R,
    cup = () => box(0.6, 0.22, 0.08, 0.08, 7, 17, '#ffffff', '#e6e9ef', '#c9cfdc');
  if (R.backX) cup();
  box(0.1, 0.1, 0.5, 0.5, 0, 20, '#eef1f6', '#d6dce6', '#bcc4d2');
  faceL(0.17, 0.53, 0.6, 10.5, 18, '#aab2c5');
  if (!R.backY) {
    box(0.22, 0.6, 0.07, 0.06, 15, 16.5, '#3e8ed0');
    box(0.41, 0.6, 0.07, 0.06, 15, 16.5, '#e5484d');
    box(0.19, 0.55, 0.32, 0.12, 10.5, 11.2, '#8b93a7');
  }
  faceL(0.17, 0.53, 0.6, 3, 6, '#d6dce6');
  faceBack(0.16, 0.54, 0.1, 4, 17, '#9aa6bd');
  for (let z = 6; z <= 14; z += 2.2) faceBack(0.2, 0.5, 0.1, z, z + 1, '#2d3142');
  alpha(0.9, () => cyl(0.35, 0.35, 20, 34, 0.17, '#bfe3ff', '#7fc4f5'));
  cyl(0.35, 0.35, 34, 36.5, 0.06, '#7fc4f5', '#5aaee8');
  {
    const [wx, wy] = P(0.35, 0.35, 30);
    alpha(0.5, () => R.ell(wx, wy, 3.8, 1.9, '#e9f6ff'));
  }
  for (let k = 0; k < 4; k++) {
    const p = (t * 0.55 + k * 0.25) % 1,
      [bx, by] = P(0.35, 0.35, 21 + p * 9);
    rect(bx - 3 + k * 2, by, 1, 1, '#ffffff');
  }
  if (!R.backX) cup();
}

export function drawPartition(K, t, o, r = 0) {
  const R = rotKit(K, 3, 2, r),
    { box, faceL, faceR, faceBack, faceLeft, alpha } = R,
    col = (o && o.color) || '#3e8ed0',
    wing = o && o.wing != null ? o.wing : null,
    base = '#3d4970';
  const seg = (x, y, w, h, alongX) => {
    box(x, y, w, h, 0, 4, base);
    alpha(0.32, () =>
      box(
        x + (alongX ? 0 : 0.02),
        y + (alongX ? 0.02 : 0),
        alongX ? w : 0.06,
        alongX ? 0.06 : h,
        4,
        19,
        '#bfe3ff',
        '#9fd3ff',
        '#7fbbea',
      ),
    );
    alpha(0.4, () => {
      if (alongX) {
        faceL(x, x + w, y + h - 0.02, 9, 12.5, '#ffffff');
        faceBack(x, x + w, y + 0.02, 9, 12.5, '#ffffff');
      } else {
        faceR(x + w - 0.02, y, y + h, 9, 12.5, '#ffffff');
        faceLeft(x + 0.02, y, y + h, 9, 12.5, '#ffffff');
      }
    });
    box(x, y, w, h, 19, 20.5, col);
  };
  // the corner post: the wing drawn last owns it, once, over both wings' glass (BuildOrder draws wing 1 first at
  // r = 1, 2: backY; wing 0 first at r = 0, 3). A post drawn twice thickens its anti-aliased outline (spec §1: r = 0
  // paints as before, wing 1's post).
  const postBy = R.backY ? 0 : 1,
    post = () => box(2.28, -0.02, 0.14, 0.14, 0, 21, '#8b93a7');
  const wing0 = () => {
    seg(0, 0, 2.4, 0.1, true);
    box(-0.04, -0.02, 0.14, 0.14, 0, 21, '#8b93a7');
    box(1.16, -0.02, 0.12, 0.14, 0, 21, '#8b93a7');
    if (postBy === 0) post();
  };
  const wing1 = () => {
    seg(2.3, 0.1, 0.1, 1.8, false);
    if (postBy === 1) post();
    box(2.28, 1.86, 0.14, 0.14, 0, 21, '#8b93a7');
  };
  if (wing === 0) return wing0();
  if (wing === 1) return wing1();
  if (R.backY) {
    wing1();
    wing0();
  } else {
    wing0();
    wing1();
  }
}
