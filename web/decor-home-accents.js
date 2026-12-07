// Phase 1 Accents — 10 high-impact top/flat/mount/ceiling items from Packs 3–4.
import { F } from './decor-kit.js';
import { fitTurn, turn } from './decor-room.js';
import { softGlow } from './decor-garden.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

F.persianRug = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 2.8, 1.8, 3, 2, false);
  R.poly([[0, 0, 0.25], [2.8, 0, 0.25], [2.8, 1.8, 0.25], [0, 1.8, 0.25]], '#8c2d38', '#d4a72c');
  R.poly([[0.22, 0.2, 0.3], [2.58, 0.2, 0.3], [2.58, 1.6, 0.3], [0.22, 1.6, 0.3]], '#a63a46', '#e6c26e');
  R.poly([[0.85, 0.55, 0.35], [1.95, 0.55, 0.35], [1.95, 1.25, 0.35], [0.85, 1.25, 0.35]], '#2b4570', '#e6c26e');
};

F.braidedRug = K => {
  const [cx, cy] = K.P(1.0, 1.0, 0.3);
  K.ell(cx, cy, 20, 10, '#c8bba6');
  K.ell(cx, cy, 15, 7.5, '#dfd5c3');
  K.ell(cx, cy, 9, 4.5, '#b6a58b');
  K.ell(cx, cy, 4, 2, '#e8dfd0');
};

F.wallTapestry = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.4, 0.14, 0.3);
  R.box(0.06, 0.02, 1.28, 0.05, 42, 43.5, '#8a5a3a');
  R.faceL(0.14, 1.26, 0.062, 22, 42, '#dfd5c3');
  R.faceL(0.24, 1.16, 0.064, 34, 39, '#c97c5d');
  R.faceL(0.36, 1.04, 0.064, 28, 33, '#4f8f7a');
  R.faceL(0.2, 1.2, 0.064, 20, 22, '#bfb29c');
};

F.windowCurtains = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.8, 0.18, 0.1);
  R.box(0.04, 0.02, 1.72, 0.05, 48, 49.5, '#64748b');
  R.box(0.08, 0.04, 0.34, 0.1, 14, 48, '#d9cfc1', '#bfb3a3', '#a69a8a');
  R.box(1.38, 0.04, 0.34, 0.1, 14, 48, '#d9cfc1', '#bfb3a3', '#a69a8a');
};

F.wallSconce = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 0.5, 0.2, 0.25);
  R.box(0.18, 0.02, 0.14, 0.08, 28, 34, '#b45309', '#92400e', '#78350f');
  R.box(0.14, 0.08, 0.22, 0.12, 33, 39, o.night ? '#ffe7a3' : '#f5efe6');
  if (o.night) {
    const [gx, gy] = R.pt(0.25, 0.14, 35);
    softGlow(K, gx, gy, 16, '#ffd166', 0.32);
  }
};

F.globeStand = K => {
  K.cyl(0.5, 0.5, 0, 2.2, 0.16, '#8a5a3a', '#6b4428');
  const [cx, cy] = K.P(0.5, 0.5, 7);
  K.ell(cx, cy, 4.8, 4.8, '#3b82f6');
  K.rect(cx - 3, cy - 2, 3, 2, '#46a758');
  K.rect(cx + 1, cy, 2, 3, '#46a758');
};

F.aromaDiffuser = (K, t) => {
  K.cyl(0.5, 0.5, 0, 5.5, 0.18, '#f5efe6', '#d6cfc2');
  K.cyl(0.5, 0.5, 0, 2.2, 0.19, '#c79a6b', '#a87d52');
  const p = ((t || 0) * 0.8) % 1;
  const [sx, sy] = K.P(0.5, 0.5, 6.5 + p * 5);
  K.alpha(0.55 * (1 - p), () => K.rect(sx - 1, sy, 2, 2, '#e0f2fe'));
};

F.hangingPothos = K => {
  K.line(K.P(0.5, 0.5, 56), K.P(0.5, 0.5, 45), '#94a3b8', 1);
  K.cyl(0.5, 0.5, 41, 45, 0.18, '#c46a48', '#a5573b');
  const [px, py] = K.P(0.5, 0.5, 43);
  K.blob(px - 3, py + 2, 4, '#2e8556');
  K.blob(px + 3, py + 2, 4, '#46a758');
  K.rect(px - 5, py + 5, 2, 6, '#3fa36b');
  K.rect(px + 3, py + 5, 2, 7, '#2e8556');
};

F.riceCooker = (K, t) => {
  K.cyl(0.5, 0.5, 0, 6.2, 0.24, '#f8fafc', '#cbd5e1');
  K.cyl(0.5, 0.5, 5.8, 6.8, 0.2, '#475569', '#334155');
  const [px, py] = K.P(0.5, 0.74, 3);
  K.rect(px - 1, py, 2, 2, '#f97316');
  const p = ((t || 0) * 0.9) % 1;
  const [sx, sy] = K.P(0.5, 0.5, 7.5 + p * 4);
  K.alpha(0.55 * (1 - p), () => K.rect(sx, sy, 2, 2, '#f8fafc'));
};

F.fruitBowl = K => {
  K.cyl(0.5, 0.5, 0, 3.2, 0.26, '#e2e8f0', '#94a3b8');
  const [cx, cy] = K.P(0.5, 0.5, 4);
  K.ell(cx - 2.5, cy, 2.2, 2.2, '#e5484d');
  K.ell(cx + 2.2, cy + 0.5, 2.2, 2.2, '#f97316');
  K.ell(cx, cy - 1.5, 2, 2, '#facc15');
  K.ell(cx - 0.5, cy + 1.5, 1.8, 1.8, '#46a758');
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
