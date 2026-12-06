// Pantry, Cafe & Lounge expansion assets (8): stove, toaster & kettle, pool table, bar shelf,
// blue drink vending machine, L-shaped sofa, home water dispenser and speaker tower — detailed to match pantry-lounge.
import { F, shade } from './decor-kit.js';
import { fitTurn, turn } from './decor-room.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

F.stove = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.9, 0.78);
  R.box(0.06, 0.06, 0.78, 0.64, 0, 14, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.faceL(0.14, 0.76, 0.702, 2.5, 10, '#1e293b');
  R.faceL(0.2, 0.7, 0.704, 4, 8.5, '#334155');
  R.faceL(0.28, 0.62, 0.706, 9, 9.6, '#cbd5e1');
  // 4 control knobs + 2 burners + steaming pot
  [0.2, 0.36, 0.52, 0.68].forEach(kx => {
    const [x, y] = R.pt(kx, 0.705, 12);
    K.rect(x, y, 2, 2, '#1e293b');
  });
  R.box(0.16, 0.16, 0.24, 0.24, 14, 15, '#1e293b');
  R.box(0.48, 0.2, 0.24, 0.24, 14, 15, '#1e293b');
  R.box(0.5, 0.22, 0.2, 0.2, 15, 19.5, '#94a3b8', '#64748b', '#475569');
  R.box(0.54, 0.26, 0.12, 0.12, 19.5, 20.5, '#cbd5e1');
  const p = (t * 0.9) % 1;
  const [sx, sy] = R.pt(0.6, 0.32, 21 + p * 9);
  K.alpha(0.75 * (1 - p), () => K.rect(sx, sy, 2, 2, '#ffffff'));
};

F.toasterKettle = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.82, 0.58);
  R.box(0.06, 0.08, 0.7, 0.42, 0, 2, '#a86b45');
  R.box(0.12, 0.16, 0.28, 0.24, 2, 9, '#cbd5e1', '#94a3b8', '#64748b');
  R.box(0.16, 0.2, 0.18, 0.05, 9, 11, '#d9a441');
  R.box(0.48, 0.16, 0.22, 0.24, 2, 12.5, '#e5484d', '#c0392b', '#992d22');
  R.box(0.68, 0.22, 0.06, 0.12, 5, 11, '#1e293b');
};

F.poolTable = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 2.8, 1.72, 3, 2, false);
  [
    [0.16, 0.16],
    [2.56, 0.16],
    [0.16, 1.48],
    [2.56, 1.48],
  ].forEach(([x, y]) => R.box(x, y, 0.1, 0.1, 0, 9, '#5c3a22'));
  R.box(0.08, 0.08, 2.64, 1.54, 9, 13, '#7a4f2f', '#5c3a22', '#472c19');
  R.poly(
    [
      [0.2, 0.2, 13.1],
      [2.6, 0.2, 13.1],
      [2.6, 1.5, 13.1],
      [0.2, 1.5, 13.1],
    ],
    '#1f8a4c',
  );
  // 6 corner/side pockets
  [
    [0.22, 0.22],
    [1.4, 0.22],
    [2.58, 0.22],
    [0.22, 1.48],
    [1.4, 1.48],
    [2.58, 1.48],
  ].forEach(([px, py]) => {
    const [sx, sy] = R.pt(px, py, 13.15);
    K.ell(sx, sy, 2.5, 1.4, '#0f172a');
  });
  // Cue stick + racked balls
  K.line(R.pt(0.4, 0.5, 13.3), R.pt(1.2, 1.25, 13.3), '#e8d9bf', 1.5);
  [
    [1.8, 0.85, '#ffd166'],
    [1.92, 0.78, '#e5484d'],
    [1.92, 0.92, '#3e8ed0'],
    [2.04, 0.72, '#8e4ec6'],
    [2.04, 0.85, '#1e293b'],
    [2.04, 0.98, '#ff8b3d'],
    [0.65, 0.85, '#ffffff'],
  ].forEach(([bx, by, c]) => {
    const [px, py] = R.pt(bx, by, 13.25);
    K.rect(px, py, 2, 2, c);
  });
};

F.barShelf = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.4, 0.3, 0.4375); // centred on its 2 cells
  R.box(0.06, 0, 1.28, 0.26, 32, 34, '#8a5a3a');
  R.box(0.06, 0, 1.28, 0.26, 44, 46, '#8a5a3a');
  [
    [0.18, 34, '#2e8556'],
    [0.34, 34, '#d97757'],
    [0.5, 34, '#3e8ed0'],
    [0.72, 34, '#e5484d'],
    [0.24, 46, '#ffd166'],
    [0.44, 46, '#e5484d'],
    [0.68, 46, '#9fd3ff'],
  ].forEach(([bx, bz, c]) => R.box(bx, 0.08, 0.1, 0.1, bz, bz + 7, c));
};

F.drinkVending = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.95, 0.78);
  R.box(0.06, 0.06, 0.82, 0.62, 0, 44, '#2563eb', '#1d4ed8', '#1e40af');
  R.faceL(0.14, 0.62, 0.682, 14, 40, o.night ? '#bfe3ff' : '#9fd3ff');
  const cols = ['#e5484d', '#ffd166', '#46a758', '#3e8ed0'];
  [17, 24, 31, 37].forEach((z, idx) => {
    for (let k = 0; k < 4; k++) {
      R.faceL(0.17 + k * 0.11, 0.25 + k * 0.11, 0.684, z, z + 3.5, cols[(idx + k) % 4]);
    }
  });
  R.faceL(0.14, 0.62, 0.682, 5, 11, '#0f172a');
  const [lx, ly] = R.pt(0.72, 0.685, 28 + (Math.floor(t * 2) % 2) * 3);
  K.rect(lx, ly, 2, 2, '#50fa7b');
};

F.sofaL = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 2.6, 1.7, 3, 2, false);
  const f = '#2f8f8a',
    fD = '#24706c',
    fDD = '#1c5956';
  [
    [0.12, 0.12],
    [2.4, 0.12],
    [0.12, 1.5],
    [0.78, 1.5],
    [2.4, 0.74],
  ].forEach(([x, y]) => R.box(x, y, 0.08, 0.08, 0, 2, '#5c3a22'));
  R.box(0.06, 0.06, 2.48, 0.76, 2, 7.5, f, fD, fDD);
  R.box(0.06, 0.06, 2.48, 0.22, 7.5, 18, shade(f, 6), fD, fDD);
  for (let i = 0; i < 3; i++) R.box(0.24 + i * 0.74, 0.28, 0.7, 0.5, 7.5, 9.8, shade(f, 14), shade(f, -4), fD);
  R.box(0.06, 0.82, 0.76, 0.82, 2, 7.5, f, fD, fDD);
  R.box(0.06, 0.82, 0.22, 0.82, 7.5, 18, shade(f, 6), fD, fDD);
  R.box(0.28, 0.82, 0.5, 0.78, 7.5, 9.8, shade(f, 14), shade(f, -4), fD);
  // Throw pillows + armrest
  R.box(2.36, 0.06, 0.18, 0.76, 7.5, 13, shade(f, 4), fD, fDD);
  R.box(0.32, 0.24, 0.36, 0.14, 9.8, 15, '#d9a441');
  R.box(1.94, 0.24, 0.36, 0.14, 9.8, 15, '#d97757');
};

F.waterDispenserHome = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.65, 0.6);
  R.box(0.12, 0.12, 0.42, 0.38, 0, 16, '#f1f5f9', '#dce3ee', '#cbd5e1');
  R.faceL(0.18, 0.48, 0.502, 10, 14, '#cbd5e1');
  const [r1x, r1y] = R.pt(0.26, 0.504, 12.5);
  const [r2x, r2y] = R.pt(0.4, 0.504, 12.5);
  K.rect(r1x, r1y, 2, 2, '#e5484d');
  K.rect(r2x, r2y, 2, 2, '#3e8ed0');
  K.cyl(0.33, 0.31, 16, 26, 0.14, '#9fd3ff', '#7dd3fc');
};

F.speakerTower = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.56, 0.56);
  R.box(0.1, 0.1, 0.36, 0.36, 0, 30, '#1e293b', '#0f172a', '#020617');
  R.faceL(0.14, 0.42, 0.462, 3, 28, '#2b3447');
  [9, 19, 25].forEach((z, idx) => {
    const [sx, sy] = R.pt(0.28, 0.464, z);
    K.ell(sx, sy, idx === 2 ? 2 : 3.5, idx === 2 ? 2 : 3.5, '#64748b');
    K.ell(sx, sy, 1.2, 1.2, '#1e293b');
  });
};

const LP_O = { dir: 'front', wall: 'back', night: false };
const regL2 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    const r = ItemPaint.rotOf(inst, Catalog.get(id));
    LP_O.dir = r & 1 ? 'side' : 'front';
    LP_O.night = Light.night(st.df);
    fn(K.kit, t, LP_O);
  });
['stove', 'toaster-kettle', 'pool-table', 'drink-vending', 'sofa-l', 'water-dispenser-home', 'speaker-tower'].forEach(
  id => regL2(id, F[id.replace(/-([a-z])/g, (_, c) => c.toUpperCase())]),
);
ItemPaint.register('bar-shelf', (K, inst, t) => {
  LP_O.wall = inst.flip || inst.side === 'w' ? 'left' : 'back';
  F.barShelf(K.kit, t, LP_O);
});
