// Pack 2 — Cozy Cafe, Bakery & Bistro (20 assets): fitTurn grid-aligned, 1/2/4-way rot, outdoorKit + Christmas.
import { F, shade } from './decor-kit.js';
import { fitTurn, turn } from './decor-room.js';
import { outdoorKit, softGlow } from './decor-garden.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

const W_T = '#b68657',
  W_L = '#8f653c',
  W_R = '#6e4c2b',
  CREAM = '#efe9dc',
  CREAM_L = '#d8d0c0',
  CREAM_R = '#bfb6a4',
  XMAS = ['#ff5a5f', '#ffd166', '#50fa7b', '#38bdf8'];

F.pastryCase = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 1.85, 0.78, 2, 1, true);
  R.box(0.05, 0.06, 1.75, 0.66, 0, 11, W_T, W_L, W_R);
  if (!R.flip) {
    R.faceL(0.08, 1.77, 0.722, 0.6, 2.2, '#b45309');
    R.faceL(0.12, 1.73, 0.722, 4, 9.2, '#9a6e43');
  }
  R.box(0.08, 0.08, 1.69, 0.62, 11, 22, '#cfe7f8', '#9ecae6', '#7ba9c7');
  R.box(0.14, 0.14, 1.57, 0.5, 11.5, 13, CREAM, CREAM_L, CREAM_R);
  R.box(0.14, 0.14, 1.57, 0.44, 16.5, 17.5, '#e2e8f0');
  [0.28, 0.62, 0.98, 1.34].forEach((px, i) => {
    R.box(px, 0.24, 0.22, 0.22, 13, 15.6, ['#f59e0b', '#f472b6', '#a855f7', '#d97706'][i]);
    R.box(px + 0.04, 0.22, 0.18, 0.18, 17.5, 19.8, ['#fde047', '#fb7185', '#fef3c7', '#fb923c'][i]);
    if (!R.flip) R.faceL(px + 0.04, px + 0.16, 0.703, 12, 13.2, '#f8fafc');
  });
  if (!R.flip) K.alpha(0.32, () => R.faceL(0.24, 0.48, 0.704, 14, 21, '#ffffff'));
  if (o.night) {
    const [gx, gy] = R.pt(0.92, 0.45, 17);
    softGlow(K, gx, gy, 16, '#ffe7a3', 0.26);
  }
};

F.bobaCounter = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 1.85, 0.8, 2, 1, true);
  R.box(0.05, 0.06, 1.75, 0.68, 0, 14, '#e7d5b8', '#cbb492', '#ad9574');
  if (!R.flip) for (let i = 0; i < 6; i++) R.faceL(0.14 + i * 0.26, 0.28 + i * 0.26, 0.742, 1.5, 12.5, '#b68657');
  R.box(0.03, 0.04, 1.79, 0.72, 14, 16, CREAM, CREAM_L, CREAM_R);
  // Boba cup sealer + 3 tea dispensers + stacked cups & straw jar
  R.box(0.16, 0.14, 0.38, 0.34, 16, 25.5, '#334155', '#1e293b', '#0f172a');
  R.box(0.22, 0.18, 0.26, 0.2, 25.5, 27, '#f472b6');
  if (!R.flip) R.faceL(0.22, 0.48, 0.482, 18, 23, '#50fa7b');
  [0.66, 0.94, 1.22].forEach((tx, i) => {
    R.box(tx, 0.14, 0.22, 0.24, 16, 23, ['#d97706', '#4f8f7a', '#f472b6'][i]);
    R.box(tx + 0.04, 0.18, 0.14, 0.14, 23, 24.5, '#1e293b');
    if (!R.flip) R.faceL(tx + 0.08, tx + 0.14, 0.382, 17, 18.6, '#cbd5e1');
  });
  R.box(1.52, 0.22, 0.14, 0.14, 16, 21.5, '#f8fafc', '#e2e8f0', '#cbd5e1');
  R.box(1.54, 0.44, 0.14, 0.14, 16, 19.2, '#f59e0b');
};

F.icecreamCart = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir, 1.8, 0.8, 2, 1, false);
  R.box(0.14, 0.14, 1.52, 0.54, 3, 14, '#f8fafc', '#cbd5e1', '#94a3b8');
  if (!R.flip) {
    R.faceL(0.16, 1.64, 0.682, 5, 11.5, o.christmas ? '#9e2a2b' : '#f472b6');
    R.faceL(0.56, 1.24, 0.684, 6.8, 9.8, '#f8fafc');
  }
  R.box(0.24, 0.2, 1.32, 0.42, 14, 16, '#bfe3ff', '#93c5fd', '#60a5fa');
  [0.34, 0.66, 0.98, 1.3].forEach((tx, i) =>
    R.box(tx, 0.28, 0.2, 0.22, 15.8, 17.2, ['#fde047', '#f472b6', '#86efac', '#f8fafc'][i]),
  );
  // Push handle + canopy poles + striped awning
  R.box(0.02, 0.28, 0.12, 0.24, 12.5, 14, '#64748b');
  [0.2, 1.5].forEach(x => R.box(x, 0.16, 0.06, 0.06, 14, 26, '#64748b'));
  for (let i = 0; i < 6; i++) {
    const c = i % 2 ? '#f8fafc' : o.christmas ? '#1f6b41' : '#ec4899';
    R.box(0.1 + i * 0.265, 0.08, 0.265, 0.68, 25.5, 28.5, c, shade(c, -22), shade(c, -38));
  }
  const [w1x, w1y] = R.pt(0.42, 0.68, 2.6),
    [w2x, w2y] = R.pt(1.36, 0.68, 2.6);
  [
    [w1x, w1y],
    [w2x, w2y],
  ].forEach(([wx, wy]) => {
    OK.ell(wx, wy, 4, 4, '#1e293b', 0.1);
    OK.ell(wx, wy, 2.2, 2.2, '#cbd5e1', 0);
    K.rect(wx - 0.8, wy - 0.8, 1.6, 1.6, '#475569');
  });
};

F.popcornCart = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = turn(OK, o.dir, 0.92, 0.92);
  R.box(0.14, 0.14, 0.64, 0.6, 2.5, 11.5, '#b91c1c', '#991b1b', '#7f1d1d');
  if (!R.flip) R.faceL(0.2, 0.72, 0.742, 4.5, 9.5, '#fef08a');
  R.box(0.18, 0.18, 0.56, 0.52, 11.5, 22, '#e0f2fe', '#bae6fd', '#7dd3fc');
  [
    [0.16, 0.16],
    [0.7, 0.16],
    [0.16, 0.66],
    [0.7, 0.66],
  ].forEach(([cx, cy]) => R.box(cx, cy, 0.06, 0.06, 11.5, 22, '#f8fafc', '#cbd5e1', '#94a3b8'));
  R.box(0.22, 0.22, 0.48, 0.44, 12, 15.8, '#fde047', '#facc15', '#eab308');
  R.box(0.38, 0.38, 0.16, 0.14, 18.5, 21.5, '#64748b', '#475569', '#334155');
  const pop = Math.floor((t || 0) * 5) % 3;
  const [px, py] = R.pt(0.46, 0.46, 16.5 + pop * 1.2);
  K.rect(px - 2.5, py, 2, 2, '#fef08a');
  K.rect(px + 2, py - 2, 2, 2, '#fffbeb');
  R.box(0.1, 0.1, 0.72, 0.68, 22, 25, '#dc2626', '#b91c1c', '#991b1b');
  R.box(0.18, 0.18, 0.56, 0.52, 25, 26.2, '#f8fafc', '#e2e8f0', '#cbd5e1');
  R.box(0.02, 0.3, 0.12, 0.28, 10.5, 12, '#64748b', '#475569', '#334155');
  const [w1x, w1y] = R.pt(0.28, 0.74, 2.5),
    [w2x, w2y] = R.pt(0.66, 0.74, 2.5);
  [
    [w1x, w1y],
    [w2x, w2y],
  ].forEach(([wx, wy]) => {
    OK.ell(wx, wy, 3.6, 3.6, '#1e293b', 0.1);
    OK.ell(wx, wy, 1.8, 1.8, '#facc15', 0);
  });
};

F.jukebox = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir, 0.86, 0.78);
  const ph = Math.floor((t || 0) * 3) % 4;
  R.box(0.1, 0.1, 0.66, 0.58, 0, 27, '#7c3aed', '#5b21b6', '#4c1d95');
  R.box(0.14, 0.12, 0.58, 0.54, 27, 31.5, '#d97706', '#b45309', '#92400e');
  R.box(0.22, 0.16, 0.42, 0.46, 31.5, 34, XMAS[ph], shade(XMAS[ph], -24), shade(XMAS[ph], -42));
  if (!R.flip) {
    R.faceL(0.12, 0.17, 0.684, 3, 28, '#e2e8f0');
    R.faceL(0.69, 0.74, 0.684, 3, 28, '#e2e8f0');
    R.faceL(0.2, 0.66, 0.682, 3, 14.5, '#1e1b4b');
    [4.5, 7, 9.5, 12].forEach(z => R.faceL(0.24, 0.62, 0.684, z, z + 1.1, '#f59e0b'));
    R.faceL(0.2, 0.66, 0.682, 16, 19.5, '#f8fafc');
    R.faceL(0.24, 0.62, 0.684, 17, 18.5, '#334155');
    R.faceL(0.2, 0.66, 0.682, 21, 29.5, XMAS[ph]);
    R.faceL(0.26, 0.6, 0.684, 22.5, 28, '#fef3c7');
  }
  if (o.night) {
    const [gx, gy] = R.pt(0.43, 0.7, 22);
    softGlow(K, gx, gy, 18, XMAS[ph], 0.3);
  }
};

F.bistroTable = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  OK.cyl(0.5, 0.5, 0, 1.5, 0.22, '#334155', '#1e293b', 0);
  OK.cyl(0.5, 0.5, 1.5, 11, 0.08, '#475569', '#1e293b', 0);
  OK.cyl(0.5, 0.5, 11, 13.5, 0.4, '#f5efe6', '#d6cfc2', 0.8);
  OK.cyl(0.5, 0.5, 13.4, 14.0, 0.32, '#b91c1c', '#991b1b', 0.75);
  OK.cyl(0.42, 0.46, 14, 14.5, 0.1, '#f8fafc', '#cbd5e1', 0.3);
  OK.cyl(0.42, 0.46, 14.5, 16.2, 0.06, '#f8fafc', '#e2e8f0', 0.3);
  OK.cyl(0.58, 0.56, 14, 16.8, 0.05, '#2e8556', '#1f6b41', 0);
  const [fx, fy] = K.P(0.58, 0.56, 17.5);
  K.rect(fx - 1, fy - 1, 2.5, 2.5, '#fb7185');
};

F.patioUmbrellaTable = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  OK.cyl(1.0, 1.0, 0, 11, 0.1, '#475569', '#334155', 0);
  OK.cyl(1.0, 1.0, 10.5, 13, 0.66, W_T, W_L, 0.8);
  [
    [0.24, 0.9],
    [1.62, 0.9],
    [0.9, 0.24],
    [0.9, 1.62],
  ].forEach(([cx, cy]) => OK.box(cx, cy, 0.2, 0.2, 0, 7.5, W_L, W_R, '#4a321d', 0.7));
  const [ux, uy] = K.P(1.0, 1.0, 13);
  OK.rect(ux - 1, uy - 20, 2, 20, '#5c3a22', 0);
  const cA = o.christmas ? '#1f6b41' : '#3b6e8c',
    cB = o.christmas ? '#9e2a2b' : '#d6cfc2';
  OK.ell(ux, uy - 19, 15, 7.2, cA, 0.7);
  OK.poly(
    [
      [ux, uy - 25],
      [ux - 11, uy - 18],
      [ux - 3, uy - 14],
    ],
    cB,
  );
  OK.poly(
    [
      [ux, uy - 25],
      [ux + 11, uy - 18],
      [ux + 3, uy - 14],
    ],
    cB,
  );
  if (o.snow > 0.1) OK.ell(ux, uy - 22.5, 8.5, 3.2, '#dce6f4', 0.9);
  if (o.christmas) {
    const ph = Math.floor((t || 0) * 2.5);
    [-10, -4, 4, 10].forEach((dx, i) => K.rect(ux + dx, uy - 15, 2, 2, XMAS[(ph + i) % 4]));
    if (o.night) softGlow(K, ux, uy - 15, 18, '#ffd166', 0.28);
  }
};

F.breadRack = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir, 0.86, 0.64);
  [0.08, 0.72].forEach(x => R.box(x, 0.1, 0.06, 0.44, 0, 28, '#334155', '#1e293b', '#0f172a'));
  R.box(0.08, 0.12, 0.7, 0.08, 25.5, 28.5, '#1e293b', '#0f172a', '#020617');
  if (!R.flip) R.faceL(0.16, 0.7, 0.202, 26.4, 27.8, '#ffd166');
  [5, 12.5, 20].forEach((z, si) => {
    R.box(0.12, 0.12, 0.62, 0.4, z, z + 1.5, W_T, W_L, W_R);
    R.box(0.16, 0.16, 0.24, 0.28, z + 1.5, z + 4.4, '#d97706', '#b45309', '#92400e');
    R.box(0.2, 0.2, 0.14, 0.16, z + 4.4, z + 5, '#fef3c7');
    R.box(0.45, 0.18, 0.24, 0.24, z + 1.5, z + 4.1, si === 1 ? '#f59e0b' : '#c27834', '#9a5b20', '#7c4716');
  });
};

F.coffeeBarrel = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  OK.cyl(0.5, 0.5, 0, 14, 0.32, '#8a5a3a', '#6b4428', 0.85);
  OK.cyl(0.5, 0.5, 2.8, 4.4, 0.33, '#334155', '#1e293b', 0.1);
  OK.cyl(0.5, 0.5, 10, 11.6, 0.33, '#334155', '#1e293b', 0.1);
  OK.cyl(0.5, 0.5, 13.8, 14.5, 0.26, '#4a3527', '#3b281c', 0.8);
  const [bx, by] = K.P(0.5, 0.5, 14.6);
  K.rect(bx - 3, by - 1, 2, 2, '#6b4428');
  K.rect(bx + 1, by - 2, 2, 2, '#3b281c');
  K.rect(bx - 1, by + 1, 2, 2, '#5c3a22');
};

F.menuAframe = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = turn(OK, o.dir, 0.72, 0.56);
  R.box(0.12, 0.08, 0.48, 0.1, 0, 15.5, W_L, W_R, '#4a321d');
  R.box(0.12, 0.24, 0.48, 0.18, 0, 16.5, W_T, W_L, W_R);
  if (!R.flip) {
    R.faceL(0.18, 0.54, 0.422, 3, 14.5, '#1b2620');
    R.faceL(0.22, 0.5, 0.424, 11.5, 13, o.christmas ? '#ff5a5f' : '#ffd166');
    R.faceL(0.22, 0.46, 0.424, 8.5, 9.6, '#e2e8f0');
    R.faceL(0.22, 0.4, 0.424, 5.5, 6.6, '#94a3b8');
  }
  if (o.christmas) R.box(0.24, 0.18, 0.24, 0.24, 16.5, 18.5, '#1f6b41', '#164e30', '#0f3621');
};

F.chalkboardMenu = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.6, 0.16, 0.2);
  R.box(0.06, 0.02, 1.48, 0.08, 24, 46, W_L, W_R, '#4a321d');
  R.faceL(0.14, 1.46, 0.102, 26, 44, '#1b2620');
  R.faceL(0.22, 0.9, 0.104, 40, 41.5, '#ffd166');
  [36, 33, 30, 27.5].forEach((z, i) => R.faceL(0.22, 1.2 - i * 0.12, 0.104, z, z + 1, '#e2e8f0'));
};

F.cafeAwning = (K, t, o) => {
  o = o || {};
  // (shallow, 0.24 deep, and 1.5 wide in the middle of its two cells: its art stays inside its span, as every hung
  // piece's must, tests/hung-place.test.mjs; a scalloped valance hangs from its front edge)
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 2, 0.3, 0.15);
  const c1 = o.christmas ? '#9e2a2b' : '#c94a4a',
    c2 = o.christmas ? '#1f6b41' : CREAM;
  for (let i = 0; i < 6; i++) R.box(0.25 + i * 0.25, 0.04, 0.25, 0.24, 42, 47, i % 2 ? c2 : c1);
  for (let i = 0; i < 6; i++) R.faceL(0.27 + i * 0.25, 0.48 + i * 0.25, 0.28, 40.4, 42, i % 2 ? c2 : c1);
};

F.cafeArchLights = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.85, 0.45, 2, 1, true);
  R.box(0.08, 0.14, 0.12, 0.16, 0, 34, '#334155', '#1e293b', '#0f172a');
  R.box(1.65, 0.14, 0.12, 0.16, 0, 34, '#334155', '#1e293b', '#0f172a');
  R.box(0.08, 0.16, 1.69, 0.1, 32.5, 34.5, '#475569');
  const ph = Math.floor((t || 0) * 2.5);
  for (let i = 0; i < 5; i++) {
    const [bx, by] = R.pt(0.26 + i * 0.33, 0.22, 31.5 - (i === 2 ? 2 : i === 1 || i === 3 ? 1 : 0));
    const col = o.christmas ? XMAS[(ph + i) % 4] : '#ffe7a3';
    K.rect(bx - 1, by, 2, 2, col);
    if (o.night) softGlow(K, bx, by + 1, 10, col, 0.26);
  }
};

F.cakeStand = K => {
  K.cyl(0.5, 0.5, 0, 2.5, 0.14, '#e2e8f0', '#cbd5e1');
  K.cyl(0.5, 0.5, 2.5, 3.4, 0.28, '#f8fafc', '#cbd5e1');
  K.cyl(0.5, 0.5, 3.4, 7, 0.21, '#f9a8d4', '#ec4899');
  K.cyl(0.5, 0.5, 6.8, 7.6, 0.18, '#fef08a', '#facc15');
  const [cx, cy] = K.P(0.5, 0.5, 8.2);
  K.ell(cx, cy, 1.8, 1.8, '#e5484d');
  K.alpha(0.22, () => K.ell(cx, cy + 2, 7.2, 6.2, '#e0f2fe'));
};

F.pouroverSet = (K, t) => {
  K.cyl(0.46, 0.5, 0, 4.5, 0.18, '#bfe3ff', '#7dd3fc');
  K.cyl(0.46, 0.5, 0.5, 2.8, 0.15, '#5c3a22', '#3f2616');
  K.cyl(0.46, 0.5, 4.5, 7.2, 0.16, '#f8fafc', '#cbd5e1');
  K.box(0.62, 0.46, 0.1, 0.08, 1.4, 4.2, '#334155');
  const p = ((t || 0) * 0.9) % 1;
  const [sx, sy] = K.P(0.46, 0.5, 8 + p * 4);
  K.alpha(0.6 * (1 - p), () => K.rect(sx, sy, 2, 2, '#f8fafc'));
};

F.waffleMaker = K => {
  K.box(0.22, 0.26, 0.54, 0.46, 0, 3.5, '#334155', '#1e293b', '#0f172a');
  K.box(0.26, 0.22, 0.46, 0.08, 2.6, 4.4, '#94a3b8');
  K.box(0.28, 0.3, 0.44, 0.38, 3.5, 4.6, '#d97706', '#b45309', '#92400e');
  [0.34, 0.48, 0.6].forEach(wx => K.box(wx, 0.36, 0.08, 0.24, 4.6, 4.9, '#f59e0b'));
  K.faceL(0.42, 0.52, 0.722, 1.5, 2.5, '#50fa7b');
};

F.posRegister = K => {
  K.box(0.22, 0.26, 0.56, 0.46, 0, 3, '#1e293b', '#0f172a', '#020617');
  K.faceL(0.28, 0.72, 0.722, 1.1, 1.9, '#475569');
  K.box(0.28, 0.3, 0.4, 0.14, 3, 9.5, '#334155', '#1e293b', '#0f172a');
  K.faceL(0.32, 0.64, 0.442, 4.5, 8.5, '#38bdf8');
  K.faceL(0.36, 0.58, 0.444, 6.5, 7.6, '#e0f2fe');
  K.box(0.68, 0.36, 0.1, 0.14, 3, 5.8, '#f8fafc', '#e2e8f0', '#cbd5e1');
};

F.copperPots = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 1.7, 0.45, 2, 1, true);
  R.box(0.08, 0.18, 1.54, 0.1, 46, 48, '#334155', '#1e293b', '#0f172a');
  [0.32, 0.84, 1.36].forEach((px, i) => {
    const [hx, hy] = R.pt(px, 0.22, 46);
    const [bx, by] = R.pt(px, 0.22, 40 - i * 0.6);
    K.line([hx, hy], [bx, by - 4], '#94a3b8', 1.5);
    K.ell(bx, by, 5.2 - i * 0.4, 4.2 - i * 0.3, '#b45309');
    K.ell(bx - 0.8, by - 0.8, 3.6 - i * 0.3, 2.8 - i * 0.2, '#e07a3c');
    K.rect(bx - 2, by - 2, 2, 1.5, '#fde68a');
  });
};

F.cafeDoormat = K => {
  K.poly(
    [K.P(0.12, 0.22, 0.3), K.P(0.88, 0.22, 0.3), K.P(0.88, 0.78, 0.3), K.P(0.12, 0.78, 0.3)],
    '#a87d52',
    '#6e4c2b',
  );
  K.poly(
    [K.P(0.22, 0.32, 0.38), K.P(0.78, 0.32, 0.38), K.P(0.78, 0.68, 0.38), K.P(0.22, 0.68, 0.38)],
    '#8f653c',
    '#5c3a22',
  );
  const [cx, cy] = K.P(0.5, 0.5, 0.45);
  K.rect(cx - 2.5, cy - 1.5, 5, 3, '#efe9dc');
  K.rect(cx - 1.5, cy - 2.5, 3, 1.2, '#5c3a22');
};

F.espressoBench = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir, 1.85, 0.7, 2, 1, true);
  [0.14, 1.6].forEach(x => R.box(x, 0.14, 0.1, 0.44, 0, 7, '#334155', '#1e293b', '#0f172a'));
  const back = () => {
    R.box(0.06, 0.1, 1.73, 0.12, 9.8, 16.2, '#8a5033', '#6e3f28', '#522e1d');
    if (!R.flip) [0.5, 0.92, 1.34].forEach(x => R.faceL(x, x + 0.04, 0.222, 10.6, 15.6, '#522e1d'));
  };
  if (!R.flip) back();
  R.box(0.06, 0.12, 1.73, 0.48, 7, 9.8, '#9a5b3c', '#7c472d', '#5e3521');
  R.box(0.14, 0.18, 1.57, 0.36, 9.8, 10.6, '#b56e4b', '#9a5b3c', '#7c472d');
  if (R.flip) back();
};

const CB_O = { dir: 's', wall: 'back', night: false, snow: 0, christmas: false, C: null };
const DIRS4 = ['s', 'e', 'n', 'w'];
const setCB = (K, st) => {
  CB_O.night = Light.night(st.df);
  CB_O.snow = st.snow || 0;
  CB_O.christmas = !!(
    st.look &&
    ((st.look.event && st.look.event.key === 'christmas') || (st.look.extras && st.look.extras.size > 0))
  );
  CB_O.C = K.C || null;
};
const regC4 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    CB_O.dir = DIRS4[ItemPaint.rotOf(inst, Catalog.get(id)) & 3];
    setCB(K, st);
    fn(K.kit, t, CB_O);
  });
const regC2 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    CB_O.dir = ItemPaint.rotOf(inst, Catalog.get(id)) & 1 ? 'side' : 'front';
    setCB(K, st);
    fn(K.kit, t, CB_O);
  });
const regC1 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    setCB(K, st);
    fn(K.kit, t, CB_O);
  });
const regCW = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    CB_O.wall = inst.flip || inst.side === 'w' ? 'left' : 'back';
    setCB(K, st);
    fn(K.kit, t, CB_O);
  });

[
  ['pastry-case', F.pastryCase],
  ['boba-counter', F.bobaCounter],
  ['icecream-cart', F.icecreamCart],
  ['popcorn-cart', F.popcornCart],
  ['jukebox', F.jukebox],
  ['bread-rack', F.breadRack],
  ['menu-aframe', F.menuAframe],
  ['espresso-bench', F.espressoBench],
].forEach(([id, fn]) => regC4(id, fn));
[
  ['cafe-arch-lights', F.cafeArchLights],
  ['copper-pots', F.copperPots],
].forEach(([id, fn]) => regC2(id, fn));
[
  ['bistro-table', F.bistroTable],
  ['patio-umbrella-table', F.patioUmbrellaTable],
  ['coffee-barrel', F.coffeeBarrel],
  ['cake-stand', F.cakeStand],
  ['pourover-set', F.pouroverSet],
  ['waffle-maker', F.waffleMaker],
  ['pos-register', F.posRegister],
  ['cafe-doormat', F.cafeDoormat],
].forEach(([id, fn]) => regC1(id, fn));
[
  ['chalkboard-menu', F.chalkboardMenu],
  ['cafe-awning', F.cafeAwning],
].forEach(([id, fn]) => regCW(id, fn));
