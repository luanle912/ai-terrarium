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
  R.box(0.08, 0.08, 1.69, 0.62, 11, 22, '#cfe7f8', '#9ecae6', '#7ba9c7');
  R.box(0.14, 0.14, 1.57, 0.5, 11.5, 13, CREAM, CREAM_L, CREAM_R);
  R.box(0.14, 0.14, 1.57, 0.44, 16.5, 17.5, '#e2e8f0');
  [0.28, 0.62, 0.98, 1.34].forEach((px, i) => {
    R.box(px, 0.24, 0.22, 0.22, 13, 15.6, ['#f59e0b', '#f472b6', '#a855f7', '#d97706'][i]);
    R.box(px + 0.04, 0.22, 0.18, 0.18, 17.5, 19.8, ['#fde047', '#fb7185', '#fef3c7', '#fb923c'][i]);
  });
  if (o.night) {
    const [gx, gy] = R.pt(0.92, 0.45, 17);
    softGlow(K, gx, gy, 16, '#ffe7a3', 0.26);
  }
};

F.bobaCounter = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 1.85, 0.8, 2, 1, true);
  R.box(0.05, 0.06, 1.75, 0.68, 0, 14, '#e7d5b8', '#cbb492', '#ad9574');
  R.box(0.03, 0.04, 1.79, 0.72, 14, 16, CREAM, CREAM_L, CREAM_R);
  // Boba sealer + 3 tea dispensers + topping jars
  R.box(0.18, 0.16, 0.36, 0.34, 16, 25, '#334155', '#1e293b', '#0f172a');
  R.faceL(0.24, 0.48, 0.502, 18, 23, '#50fa7b');
  [0.68, 0.98, 1.28].forEach((tx, i) => {
    R.box(tx, 0.16, 0.22, 0.24, 16, 23, ['#d97706', '#4f8f7a', '#f472b6'][i]);
    R.box(tx + 0.04, 0.2, 0.14, 0.14, 23, 24.5, '#1e293b');
  });
  R.box(1.56, 0.26, 0.16, 0.22, 16, 19.5, '#f59e0b');
};

F.icecreamCart = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir, 1.8, 0.8, 2, 1, false);
  R.box(0.14, 0.14, 1.52, 0.54, 3, 14, '#f8fafc', '#cbd5e1', '#94a3b8');
  R.faceL(0.16, 1.64, 0.682, 5, 11, o.christmas ? '#9e2a2b' : '#f472b6');
  R.box(0.24, 0.2, 1.32, 0.42, 14, 16, '#bfe3ff', '#93c5fd', '#60a5fa');
  [0.2, 1.5].forEach(x => R.box(x, 0.16, 0.06, 0.06, 14, 26, '#64748b'));
  R.box(0.1, 0.08, 1.6, 0.68, 25, 28, o.christmas ? '#1f6b41' : '#ec4899', '#be185d', '#9d174d');
  R.box(0.16, 0.12, 1.48, 0.6, 28, 28.6, '#f8fafc');
  const [w1x, w1y] = R.pt(0.4, 0.68, 2.5),
    [w2x, w2y] = R.pt(1.36, 0.68, 2.5);
  OK.ell(w1x, w1y, 3.5, 3.5, '#1e293b', 0.1);
  OK.ell(w2x, w2y, 3.5, 3.5, '#1e293b', 0.1);
};

F.popcornCart = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  OK.box(0.18, 0.18, 0.64, 0.6, 2, 11, '#b91c1c', '#991b1b', '#7f1d1d', 0.3);
  OK.box(0.22, 0.22, 0.56, 0.52, 11, 22, '#e0f2fe', '#bae6fd', '#7dd3fc', 0.2);
  OK.box(0.26, 0.26, 0.48, 0.44, 11.5, 15.5, '#fde047', '#facc15', '#eab308', 0);
  const pop = Math.floor((t || 0) * 5) % 3;
  const [px, py] = K.P(0.5, 0.5, 16.5 + pop * 1.2);
  K.rect(px - 2, py, 2, 2, '#fef08a');
  K.rect(px + 2, py - 2, 2, 2, '#fef08a');
  OK.box(0.14, 0.14, 0.72, 0.68, 22, 25, '#dc2626', '#b91c1c', '#991b1b', 0.85);
};

F.jukebox = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir, 0.86, 0.78);
  const ph = Math.floor((t || 0) * 3) % 4;
  R.box(0.1, 0.1, 0.66, 0.58, 0, 28, '#7c3aed', '#5b21b6', '#4c1d95');
  R.box(0.14, 0.12, 0.58, 0.54, 28, 33, '#d97706', '#b45309', '#92400e');
  R.faceL(0.18, 0.68, 0.682, 4, 16, '#1e1b4b');
  [6, 9, 12].forEach(z => R.faceL(0.24, 0.62, 0.684, z, z + 1.2, '#f59e0b'));
  R.faceL(0.18, 0.68, 0.682, 18, 27, XMAS[ph]);
  R.faceL(0.24, 0.62, 0.684, 20, 25, '#fef3c7');
  if (o.night) {
    const [gx, gy] = R.pt(0.43, 0.7, 20);
    softGlow(K, gx, gy, 18, XMAS[ph], 0.28);
  }
};

F.bistroTable = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  OK.cyl(0.5, 0.5, 0, 11, 0.08, '#334155', '#1e293b', 0);
  OK.cyl(0.5, 0.5, 11, 13.5, 0.4, '#d6cfc2', '#b8b0a0', 0.8);
  OK.cyl(0.5, 0.5, 13.4, 14.0, 0.28, '#b91c1c', '#991b1b', 0.75);
  OK.box(0.44, 0.44, 0.12, 0.12, 14, 16, '#f8fafc', '#e2e8f0', '#cbd5e1', 0.4);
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
  OK.poly([[ux, uy - 25], [ux - 11, uy - 18], [ux - 3, uy - 14]], cB);
  OK.poly([[ux, uy - 25], [ux + 11, uy - 18], [ux + 3, uy - 14]], cB);
  if (o.snow > 0.1) OK.ell(ux, uy - 22.5, 8.5, 3.2, '#dce6f4', 0.9);
  if (o.christmas) {
    const ph = Math.floor((t || 0) * 2.5);
    [-10, -4, 4, 10].forEach((dx, i) => K.rect(ux + dx, uy - 15, 2, 2, XMAS[(ph + i) % 4]));
    if (o.night) softGlow(K, ux, uy - 15, 18, '#ffd166', 0.28);
  }
};

F.breadRack = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.86, 0.64);
  [0.1, 0.72].forEach(x => R.box(x, 0.1, 0.06, 0.44, 0, 28, '#334155'));
  [6, 14, 22].forEach(z => {
    R.box(0.12, 0.12, 0.62, 0.4, z, z + 1.5, W_T, W_L, W_R);
    R.box(0.18, 0.18, 0.22, 0.24, z + 1.5, z + 4.5, '#d97706', '#b45309', '#92400e');
    R.box(0.46, 0.18, 0.22, 0.24, z + 1.5, z + 4.2, '#f59e0b', '#d97706', '#b45309');
  });
};

F.coffeeBarrel = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  OK.cyl(0.5, 0.5, 0, 14, 0.3, '#8a5a3a', '#6b4428', 0.85);
  OK.cyl(0.5, 0.5, 3, 4.5, 0.31, '#334155', '#1e293b', 0.1);
  OK.cyl(0.5, 0.5, 10, 11.5, 0.31, '#334155', '#1e293b', 0.1);
  OK.cyl(0.5, 0.5, 13.8, 14.4, 0.24, '#4a3527', '#3b281c', 0.8);
};

F.menuAframe = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = turn(OK, o.dir === 'side' ? 'e' : 's', 0.72, 0.52);
  R.box(0.12, 0.14, 0.48, 0.24, 0, 16, W_T, W_L, W_R);
  OK.faceL(0.18, 0.54, 0.382, 3, 14, '#1e293b', 0.1);
  OK.faceL(0.22, 0.48, 0.384, 10, 11.5, o.christmas ? '#ff5a5f' : '#ffd166', 0);
  OK.faceL(0.22, 0.42, 0.384, 7, 8.2, '#e2e8f0', 0);
  if (o.christmas) OK.box(0.24, 0.14, 0.24, 0.24, 16, 18, '#1f6b41', '#164e30', '#0f3621', 0.5);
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
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.8, 0.55, 0.1);
  const c1 = o.christmas ? '#9e2a2b' : '#c94a4a',
    c2 = o.christmas ? '#1f6b41' : CREAM;
  for (let i = 0; i < 6; i++) {
    R.box(0.06 + i * 0.28, 0.04, 0.28, 0.46, 42, 47, i % 2 ? c2 : c1);
  }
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
  K.cyl(0.5, 0.5, 0, 2.5, 0.16, '#e2e8f0', '#cbd5e1');
  K.cyl(0.5, 0.5, 2.5, 3.5, 0.28, '#f8fafc', '#cbd5e1');
  K.cyl(0.5, 0.5, 3.5, 7, 0.2, '#f9a8d4', '#ec4899');
  K.cyl(0.5, 0.5, 7, 7.6, 0.12, '#fef08a', '#facc15');
};

F.pouroverSet = (K, t) => {
  K.cyl(0.5, 0.5, 0, 4.5, 0.18, '#bfe3ff', '#7dd3fc');
  K.cyl(0.5, 0.5, 0.5, 2.8, 0.15, '#5c3a22', '#3f2616');
  K.cyl(0.5, 0.5, 4.5, 7.2, 0.16, '#f8fafc', '#cbd5e1');
  const p = ((t || 0) * 0.9) % 1;
  const [sx, sy] = K.P(0.5, 0.5, 8 + p * 4);
  K.alpha(0.6 * (1 - p), () => K.rect(sx, sy, 2, 2, '#f8fafc'));
};

F.waffleMaker = K => {
  K.box(0.24, 0.26, 0.52, 0.46, 0, 3.5, '#334155', '#1e293b', '#0f172a');
  K.box(0.28, 0.3, 0.44, 0.38, 3.5, 4.6, '#d97706', '#b45309', '#92400e');
  K.faceL(0.42, 0.5, 0.722, 1.5, 2.5, '#50fa7b');
};

F.posRegister = K => {
  K.box(0.24, 0.28, 0.52, 0.44, 0, 3, '#1e293b', '#0f172a', '#020617');
  K.box(0.3, 0.3, 0.4, 0.14, 3, 9.5, '#334155', '#1e293b', '#0f172a');
  K.faceL(0.34, 0.66, 0.442, 4.5, 8.5, '#38bdf8');
};

F.copperPots = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 1.7, 0.45, 2, 1, true);
  R.box(0.1, 0.18, 1.5, 0.1, 46, 48, '#334155');
  [0.34, 0.84, 1.34].forEach(px => {
    R.box(px, 0.16, 0.22, 0.16, 40, 45.5, '#d97706', '#b45309', '#92400e');
  });
};

F.cafeDoormat = K => {
  K.poly(
    [K.P(0.12, 0.22, 0.3), K.P(0.88, 0.22, 0.3), K.P(0.88, 0.78, 0.3), K.P(0.12, 0.78, 0.3)],
    '#a87d52',
    '#6e4c2b',
  );
  K.poly(
    [K.P(0.24, 0.34, 0.4), K.P(0.76, 0.34, 0.4), K.P(0.76, 0.66, 0.4), K.P(0.24, 0.66, 0.4)],
    '#7c5330',
  );
};

F.espressoBench = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir, 1.85, 0.7, 2, 1, true);
  [0.14, 1.6].forEach(x => R.box(x, 0.14, 0.1, 0.44, 0, 7, '#334155', '#1e293b', '#0f172a'));
  R.box(0.06, 0.12, 1.73, 0.48, 7, 9.8, '#9a5b3c', '#7c472d', '#5e3521');
  R.box(0.06, 0.1, 1.73, 0.12, 9.8, 16, '#8a5033', '#6e3f28', '#522e1d');
};

const CB_O = { dir: 's', wall: 'back', night: false, snow: 0, christmas: false, C: null };
const DIRS4 = ['s', 'e', 'n', 'w'];
const setCB = (K, st) => {
  CB_O.night = Light.night(st.df);
  CB_O.snow = st.snow || 0;
  CB_O.christmas = !!(
    st.look &&
    ((st.look.event && st.look.event.key === 'christmas') ||
      (st.look.extras && st.look.extras.size > 0))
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
  ['jukebox', F.jukebox],
  ['espresso-bench', F.espressoBench],
].forEach(([id, fn]) => regC4(id, fn));
[
  ['bread-rack', F.breadRack],
  ['menu-aframe', F.menuAframe],
  ['cafe-arch-lights', F.cafeArchLights],
  ['copper-pots', F.copperPots],
].forEach(([id, fn]) => regC2(id, fn));
[
  ['popcorn-cart', F.popcornCart],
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
