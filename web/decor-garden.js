// Indoor plants & outdoor garden assets (16) — rich foliage shading, stone tiers, arched bridge, spoked bicycle.
import { F } from './decor-kit.js';
import { turn } from './decor-room.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

F.plantMonstera = K => {
  K.cyl(0.5, 0.5, 0, 7, 0.18, '#c46a48', '#a5573b');
  K.cyl(0.5, 0.5, 6.8, 7.2, 0.15, '#4a3527', '#4a3527');
  const [px, py] = K.P(0.5, 0.5, 7);
  [
    [-6, -6, 4.5, '#2e8556'],
    [5, -8, 4.5, '#3fa36b'],
    [0, -13, 5, '#46a758'],
    [6, -2, 3.5, '#25704a'],
    [-6, -1, 3.5, '#25704a'],
  ].forEach(([dx, dy, r, c]) => {
    K.blob(px + dx, py + dy, r, c);
    K.rect(px + dx - 1, py + dy, 2, 1, '#5cc187');
  });
};

F.plantCactus = K => {
  K.cyl(0.5, 0.5, 0, 6, 0.16, '#d97757', '#b45f43');
  const [px, py] = K.P(0.5, 0.5, 6);
  K.rect(px - 2, py - 15, 5, 15, '#3f9a5a');
  K.rect(px, py - 14, 1, 13, '#5cc187');
  K.rect(px - 6, py - 10, 4, 3, '#3f9a5a');
  K.rect(px - 6, py - 13, 2, 3, '#3f9a5a');
  K.rect(px + 3, py - 12, 4, 3, '#46a758');
  K.rect(px + 5, py - 15, 2, 3, '#46a758');
};

F.plantBamboo = K => {
  K.box(0.28, 0.28, 0.44, 0.44, 0, 8, '#334155', '#1e293b', '#0f172a');
  const [px, py] = K.P(0.5, 0.5, 8);
  [-4, 0, 4].forEach((dx, i) => {
    const h = 18 + i * 2;
    K.rect(px + dx, py - h, 2, h, '#6fae5f');
    K.rect(px + dx, py - h + 5, 2, 1, '#3f7d4a');
    K.rect(px + dx, py - h + 11, 2, 1, '#3f7d4a');
    K.rect(px + dx - 2, py - h + 2, 5, 3, '#46a758');
  });
};

F.plantBonsai = K => {
  K.box(0.26, 0.28, 0.48, 0.42, 0, 5, '#475569', '#334155', '#1e293b');
  const [px, py] = K.P(0.5, 0.5, 5);
  K.rect(px - 1, py - 9, 3, 9, '#7a4f2f');
  K.rect(px - 4, py - 10, 4, 2, '#7a4f2f');
  K.blob(px - 4, py - 11, 4, '#2e8556');
  K.blob(px + 3, py - 13, 3.5, '#46a758');
  K.blob(px, py - 15, 3, '#5cc187');
};

F.treeSakura = K => {
  K.cyl(0.5, 0.5, 0, 18, 0.13, '#7a4f2f', '#5c3a22');
  const [px, py] = K.P(0.5, 0.5, 22);
  K.blob(px, py + 2, 10, '#db2777');
  K.blob(px, py, 10, '#f472b6');
  K.blob(px - 5, py + 2, 7, '#f9a8d4');
  K.blob(px + 5, py + 1, 7, '#fbcfe8');
  K.blob(px - 1, py - 5, 6, '#fdf2f8');
  K.rect(px - 8, py + 22, 2, 1, '#f9a8d4');
  K.rect(px + 6, py + 23, 2, 1, '#fbcfe8');
};

F.treePalm = K => {
  K.cyl(0.5, 0.5, 0, 24, 0.11, '#a86b45', '#7a4f2f');
  const [px, py] = K.P(0.5, 0.5, 25);
  [
    [-11, 2, '#2e8556'],
    [4, 2, '#2e8556'],
    [-9, -4, '#46a758'],
    [2, -4, '#46a758'],
    [-4, -7, '#6fae5f'],
  ].forEach(([dx, dy, c]) => K.rect(px + dx, py + dy, 9, 3, c));
  K.rect(px - 2, py + 1, 2, 2, '#5c3a22');
  K.rect(px + 1, py + 1, 2, 2, '#5c3a22');
};

F.flowerBed = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 1.8, 0.8);
  R.box(0.08, 0.08, 1.64, 0.64, 0, 4.5, '#8a5a3a', '#6b4428', '#5c3a22');
  R.box(0.14, 0.14, 1.52, 0.52, 4, 4.6, '#4a3527');
  [
    [0.32, 0.38, '#e5484d'],
    [0.64, 0.34, '#ffd166'],
    [0.98, 0.42, '#f472b6'],
    [1.32, 0.36, '#a78bfa'],
    [1.52, 0.44, '#ff8b3d'],
  ].forEach(([fx, fy, c]) => {
    const [px, py] = R.pt(fx, fy, 4.6);
    K.rect(px - 2, py - 1, 4, 2, '#46a758');
    K.rect(px - 1, py - 4, 3, 3, c);
  });
};

F.woodenBridge = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 1.8, 0.92);
  for (let i = 0; i < 6; i++) {
    const z = i === 0 || i === 5 ? 1.5 : i === 1 || i === 4 ? 3 : 4;
    R.box(0.1 + i * 0.28, 0.12, 0.24, 0.68, z - 1.5, z, '#a86b45', '#8a5a3a', '#6b4428');
  }
  [0.14, 0.9, 1.62].forEach(x => {
    R.box(x, 0.1, 0.08, 0.08, 2, 11, '#7a4f2f');
    R.box(x, 0.74, 0.08, 0.08, 2, 11, '#7a4f2f');
  });
  R.box(0.14, 0.1, 1.56, 0.06, 10, 11.5, '#c79a6b');
  R.box(0.14, 0.74, 1.56, 0.06, 10, 11.5, '#c79a6b');
};

F.fountain = (K, t) => {
  K.cyl(1.0, 1.0, 0, 5, 0.82, '#cbd5e1', '#94a3b8');
  K.cyl(1.0, 1.0, 4.8, 5.2, 0.68, '#38bdf8', '#0284c7');
  K.cyl(1.0, 1.0, 5, 13, 0.18, '#e2e8f0', '#94a3b8');
  K.cyl(1.0, 1.0, 12, 14.5, 0.36, '#f1f5f9', '#cbd5e1');
  K.cyl(1.0, 1.0, 14.5, 20, 0.1, '#e2e8f0', '#94a3b8');
  const [fx, fy] = K.P(1.0, 1.0, 21);
  const dy = Math.floor(t * 6) % 3;
  K.rect(fx - 2, fy - 4 - dy, 4, 4, '#cfeaff');
  K.rect(fx - 6, fy - 1 + dy, 3, 4, '#9fd3ff');
  K.rect(fx + 3, fy - 1 + dy, 3, 4, '#9fd3ff');
};

F.swing = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 1.6, 0.8);
  [0.14, 1.38].forEach(x => {
    R.box(x, 0.18, 0.08, 0.44, 0, 2, '#5c3a22');
    R.box(x, 0.34, 0.08, 0.12, 2, 28, '#7a4f2f');
  });
  R.box(0.12, 0.34, 1.36, 0.1, 27, 29.5, '#a86b45');
  const sw = Math.sin(t * 2) * 2;
  const [lx, ly] = R.pt(0.55, 0.4, 27);
  const [rx, ry] = R.pt(1.05, 0.4, 27);
  K.line([lx, ly], [lx + sw, ly + 17], '#64748b');
  K.line([rx, ry], [rx + sw, ry + 17], '#64748b');
  K.rect(lx + sw - 2, ly + 17, rx - lx + 4, 3, '#c79a6b');
};

F.loungerUmbrella = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 1.6, 0.85);
  [
    [0.2, 0.22],
    [1.3, 0.22],
    [0.2, 0.62],
    [1.3, 0.62],
  ].forEach(([x, y]) => R.box(x, y, 0.06, 0.06, 0, 3, '#8a5a3a'));
  R.box(0.15, 0.18, 1.25, 0.5, 3, 5.5, '#f3efe6', '#dfd8c8', '#c9c1af');
  R.box(0.12, 0.18, 0.32, 0.5, 5.5, 10, '#f3efe6');
  const [ux, uy] = R.pt(1.3, 0.42, 3);
  K.rect(ux, uy - 23, 2, 23, '#8a5a3a');
  K.ell(ux + 1, uy - 22, 13, 6.5, '#e5484d');
  K.ell(ux + 1, uy - 23.5, 9, 4.5, '#ffffff');
  K.ell(ux + 1, uy - 24.5, 4, 2, '#e5484d');
};

F.bbqGrill = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.82, 0.72);
  [
    [0.16, 0.16],
    [0.58, 0.16],
    [0.16, 0.5],
    [0.58, 0.5],
  ].forEach(([x, y]) => R.box(x, y, 0.06, 0.06, 0, 10, '#475569'));
  R.box(0.12, 0.12, 0.56, 0.46, 10, 15, '#1e293b', '#0f172a', '#020617');
  R.box(0.18, 0.18, 0.44, 0.34, 15, 16, '#ff8b3d');
  R.box(0.24, 0.24, 0.16, 0.1, 16, 17, '#a86b45');
  const p = (t * 0.8) % 1;
  const [sx, sy] = R.pt(0.4, 0.35, 18 + p * 10);
  K.alpha(0.65 * (1 - p), () => K.rect(sx, sy, 3, 2, '#cbd5e1'));
};

F.mailbox = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.62, 0.62);
  R.box(0.26, 0.26, 0.08, 0.08, 0, 14, '#7a4f2f');
  R.box(0.16, 0.16, 0.28, 0.28, 14, 21, '#3e8ed0', '#2563eb', '#1d4ed8');
  R.faceL(0.2, 0.4, 0.442, 18, 19.2, '#ffffff');
  R.box(0.44, 0.28, 0.04, 0.04, 17, 22, '#e5484d');
};

F.stoneLantern = (K, t, o) => {
  o = o || {};
  K.box(0.3, 0.3, 0.4, 0.4, 0, 3, '#94a3b8');
  K.box(0.4, 0.4, 0.2, 0.2, 3, 12, '#cbd5e1');
  K.box(0.32, 0.32, 0.36, 0.36, 12, 18, o.night ? '#ffd166' : '#64748b');
  K.box(0.24, 0.24, 0.52, 0.52, 18, 21, '#94a3b8');
  K.box(0.42, 0.42, 0.16, 0.16, 21, 23, '#cbd5e1');
  if (o.night) {
    K.alpha(0.24, () => {
      const [gx, gy] = K.P(0.5, 0.5, 14);
      K.ell(gx, gy, 16, 8, '#ffd166');
    });
  }
};

F.well = K => {
  K.cyl(0.5, 0.5, 0, 10, 0.34, '#94a3b8', '#64748b');
  K.cyl(0.5, 0.5, 9.8, 10.2, 0.26, '#38bdf8', '#0284c7');
  [0.24, 0.7].forEach(x => K.box(x, 0.46, 0.06, 0.06, 10, 24, '#7a4f2f'));
  K.box(0.2, 0.3, 0.6, 0.4, 23, 27.5, '#a86b45', '#8a5a3a', '#6b4428');
  K.box(0.42, 0.42, 0.16, 0.16, 11, 14, '#7a4f2f');
};

F.bicycle = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 1.4, 0.5);
  const [w1x, w1y] = R.pt(0.3, 0.25, 4);
  const [w2x, w2y] = R.pt(1.1, 0.25, 4);
  K.ell(w1x, w1y, 5, 5, '#1e293b');
  K.ell(w1x, w1y, 3, 3, '#cbd5e1');
  K.ell(w2x, w2y, 5, 5, '#1e293b');
  K.ell(w2x, w2y, 3, 3, '#cbd5e1');
  K.line([w1x, w1y], [(w1x + w2x) / 2, w1y - 5], '#e5484d', 2);
  K.line([(w1x + w2x) / 2, w1y - 5], [w2x - 2, w2y - 7], '#e5484d', 2);
  K.line([w2x, w2y], [w2x - 2, w2y - 10], '#64748b', 2);
  K.rect((w1x + w2x) / 2 - 2, w1y - 8, 5, 2, '#1e293b');
};

const GD_O = { dir: 'front', night: false };
const regG2 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    const r = ItemPaint.rotOf(inst, Catalog.get(id));
    GD_O.dir = r & 1 ? 'side' : 'front';
    GD_O.night = Light.night(st.df);
    fn(K.kit, t, GD_O);
  });
['flower-bed', 'wooden-bridge', 'swing', 'lounger-umbrella', 'bbq-grill', 'mailbox', 'bicycle'].forEach(id =>
  regG2(id, F[id.replace(/-([a-z])/g, (_, c) => c.toUpperCase())]),
);
[
  'plant-monstera',
  'plant-cactus',
  'plant-bamboo',
  'plant-bonsai',
  'tree-sakura',
  'tree-palm',
  'fountain',
  'well',
].forEach(id => {
  const fn = F[id.replace(/-([a-z])/g, (_, c) => c.toUpperCase())];
  ItemPaint.register(id, (K, inst, t) => fn(K.kit, t));
});
ItemPaint.register('stone-lantern', (K, inst, t, st) => {
  GD_O.night = Light.night(st.df);
  F.stoneLantern(K.kit, t, GD_O);
});
