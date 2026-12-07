// Phase 1 Accents — 10 high-impact top/flat/mount/ceiling items from Packs 3–4.
import { F } from './decor-kit.js';
import { fitTurn, turn } from './decor-room.js';
import { softGlow } from './decor-garden.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

F.persianRug = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 2.6, 1.7, 3, 2, false);
  // Fringe tassels on short ends
  [0.2, 0.55, 0.9, 1.25, 1.52].forEach(y => {
    K.line(R.pt(-0.04, y, 0.2), R.pt(0.08, y, 0.2), '#efe9dc', 1.2);
    K.line(R.pt(2.52, y, 0.2), R.pt(2.64, y, 0.2), '#efe9dc', 1.2);
  });
  R.poly(
    [
      [0.06, 0.06, 0.25],
      [2.54, 0.06, 0.25],
      [2.54, 1.64, 0.25],
      [0.06, 1.64, 0.25],
    ],
    '#8c2d38',
    '#d4a72c',
  );
  R.poly(
    [
      [0.26, 0.22, 0.3],
      [2.34, 0.22, 0.3],
      [2.34, 1.48, 0.3],
      [0.26, 1.48, 0.3],
    ],
    '#a63a46',
    '#e6c26e',
  );
  R.poly(
    [
      [0.82, 0.52, 0.35],
      [1.78, 0.52, 0.35],
      [1.78, 1.18, 0.35],
      [0.82, 1.18, 0.35],
    ],
    '#2b4570',
    '#e6c26e',
  );
  R.poly(
    [
      [1.12, 0.72, 0.4],
      [1.48, 0.72, 0.4],
      [1.48, 0.98, 0.4],
      [1.12, 0.98, 0.4],
    ],
    '#d4a72c',
  );
};

F.braidedRug = K => {
  const [cx, cy] = K.P(1.0, 1.0, 0.3);
  K.ell(cx, cy, 20, 10, '#b6a58b');
  K.ell(cx, cy, 17, 8.5, '#dfd5c3');
  K.ell(cx, cy, 13, 6.5, '#c8bba6');
  K.ell(cx, cy, 9, 4.5, '#b6a58b');
  K.ell(cx, cy, 5, 2.5, '#e8dfd0');
  [-14, -7, 7, 14].forEach(dx => K.rect(cx + dx, cy - 0.5, 2, 1.5, '#8f7d63'));
};

F.wallTapestry = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.4, 0.14, 0.3);
  K.line(R.pt(0.7, 0.06, 46), R.pt(0.16, 0.06, 43), '#8a5a3a', 1.2);
  K.line(R.pt(0.7, 0.06, 46), R.pt(1.24, 0.06, 43), '#8a5a3a', 1.2);
  R.box(0.04, 0.02, 1.32, 0.05, 42, 43.6, '#8a5a3a', '#6b4428', '#52341e');
  R.faceL(0.14, 1.26, 0.062, 22, 42, '#dfd5c3');
  R.faceL(0.24, 1.16, 0.064, 34, 39, '#c97c5d');
  R.faceL(0.36, 1.04, 0.064, 28, 33, '#4f8f7a');
  R.faceL(0.56, 0.84, 0.066, 29.5, 31.8, '#e6c26e');
  for (let i = 0; i < 6; i++) R.faceL(0.18 + i * 0.18, 0.24 + i * 0.18, 0.064, 18.5, 22, '#bfb29c');
};

F.windowCurtains = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.8, 0.18, 0.1);
  R.box(0.02, 0.02, 1.76, 0.05, 48, 49.5, '#475569', '#334155', '#1e293b');
  [0.08, 1.36].forEach(cx => {
    R.box(cx, 0.04, 0.36, 0.1, 14, 48, '#d9cfc1', '#bfb3a3', '#a69a8a');
    R.faceL(cx + 0.1, cx + 0.15, 0.142, 15, 47, '#a69a8a');
    R.faceL(cx + 0.22, cx + 0.27, 0.142, 15, 47, '#e8dfd0');
    R.faceL(cx, cx + 0.36, 0.144, 27, 29, '#d4a72c');
  });
};

F.wallSconce = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 0.5, 0.24, 0.41);
  R.box(0.17, 0.02, 0.16, 0.06, 27, 34, '#b45309', '#92400e', '#78350f');
  R.box(0.22, 0.06, 0.06, 0.1, 30, 32, '#d97706');
  R.box(0.13, 0.1, 0.24, 0.14, 32, 39, o.night ? '#fff4cc' : '#f5efe6', '#e6dcc8', '#d4c8b2');
  R.box(0.13, 0.1, 0.24, 0.14, 38.6, 39.6, '#b45309');
  if (o.night) {
    const [gx, gy] = R.pt(0.25, 0.16, 35);
    softGlow(K, gx, gy, 18, '#ffd166', 0.35);
  }
};

F.globeStand = K => {
  K.cyl(0.5, 0.5, 0, 2.2, 0.18, '#8a5a3a', '#6b4428');
  K.cyl(0.5, 0.5, 2.2, 3.6, 0.06, '#d97706', '#b45309');
  const [cx, cy] = K.P(0.5, 0.5, 7.6);
  K.ell(cx, cy, 5.6, 5.6, '#d4a72c');
  K.ell(cx, cy, 4.7, 4.7, '#3b82f6');
  K.rect(cx - 3, cy - 2, 3, 2, '#46a758');
  K.rect(cx + 1, cy, 2, 3, '#46a758');
  K.rect(cx - 2, cy - 3, 1.5, 1.5, '#93c5fd');
};

F.aromaDiffuser = (K, t) => {
  K.cyl(0.5, 0.5, 0, 5.6, 0.19, '#f5efe6', '#d6cfc2');
  K.cyl(0.5, 0.5, 0, 2.2, 0.2, '#c79a6b', '#a87d52');
  K.cyl(0.5, 0.5, 2.1, 2.7, 0.205, '#ffe7a3', '#fbbf24');
  const p = ((t || 0) * 0.8) % 1;
  const [sx, sy] = K.P(0.5, 0.5, 6.5 + p * 5);
  K.alpha(0.55 * (1 - p), () => {
    K.rect(sx - 1, sy, 2, 2, '#e0f2fe');
    K.rect(sx + 1, sy - 2, 1.5, 1.5, '#f8fafc');
  });
};

F.hangingPothos = K => {
  K.line(K.P(0.5, 0.5, 56), K.P(0.36, 0.5, 45), '#d6cfc2', 1.2);
  K.line(K.P(0.5, 0.5, 56), K.P(0.64, 0.5, 45), '#d6cfc2', 1.2);
  K.cyl(0.5, 0.5, 40.5, 44.5, 0.18, '#c46a48', '#a5573b');
  K.cyl(0.5, 0.5, 44.2, 45.4, 0.2, '#d97757', '#b65f40');
  const [px, py] = K.P(0.5, 0.5, 43);
  K.blob(px - 3, py + 2, 4.2, '#2e8556');
  K.blob(px + 3, py + 2, 4.2, '#46a758');
  K.blob(px, py + 1, 3.4, '#5cc187');
  K.rect(px - 5.5, py + 5, 2.2, 7, '#3fa36b');
  K.rect(px - 1, py + 6, 2, 6, '#46a758');
  K.rect(px + 3.2, py + 5, 2.2, 8, '#2e8556');
};

F.riceCooker = (K, t) => {
  K.cyl(0.5, 0.5, 0, 6.2, 0.25, '#f8fafc', '#cbd5e1');
  K.cyl(0.5, 0.5, 5.8, 7, 0.21, '#475569', '#334155');
  const [px, py] = K.P(0.5, 0.74, 3);
  K.rect(px - 2.5, py - 1, 5, 2.6, '#0f172a');
  K.rect(px - 1.5, py - 0.2, 3, 1.2, '#f97316');
  const p = ((t || 0) * 0.9) % 1;
  const [sx, sy] = K.P(0.5, 0.5, 7.6 + p * 4);
  K.alpha(0.55 * (1 - p), () => K.rect(sx, sy, 2, 2, '#f8fafc'));
};

F.fruitBowl = K => {
  K.cyl(0.5, 0.5, 0, 3.2, 0.27, '#e2e8f0', '#94a3b8');
  K.cyl(0.5, 0.5, 2.8, 3.5, 0.29, '#f8fafc', '#cbd5e1');
  const [cx, cy] = K.P(0.5, 0.5, 4);
  K.ell(cx - 2.6, cy, 2.3, 2.3, '#e5484d');
  K.ell(cx + 2.2, cy + 0.5, 2.3, 2.3, '#f97316');
  K.ell(cx, cy - 1.6, 2.2, 2, '#facc15');
  K.ell(cx - 0.6, cy + 1.6, 1.8, 1.8, '#46a758');
  K.rect(cx - 3.2, cy - 0.8, 1.2, 1.2, '#fecaca');
};

const HA_O = { dir: 'front', wall: 'back', night: false };
ItemPaint.register('persian-rug', (K, inst, t) => {
  HA_O.dir = ItemPaint.rotOf(inst, Catalog.get('persian-rug')) & 1 ? 'side' : 'front';
  F.persianRug(K.kit, t, HA_O);
});
[
  ['braided-rug', F.braidedRug],
  ['globe-stand', F.globeStand],
  ['aroma-diffuser', F.aromaDiffuser],
  ['hanging-pothos', F.hangingPothos],
  ['rice-cooker', F.riceCooker],
  ['fruit-bowl', F.fruitBowl],
].forEach(([id, fn]) => ItemPaint.register(id, (K, inst, t) => fn(K.kit, t)));
[
  ['wall-tapestry', F.wallTapestry],
  ['window-curtains', F.windowCurtains],
  ['wall-sconce', F.wallSconce],
].forEach(([id, fn]) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    HA_O.wall = inst.flip || inst.side === 'w' ? 'left' : 'back';
    HA_O.night = Light.night(st.df);
    fn(K.kit, t, HA_O);
  }),
);
