// Places Wave 1 v2 — Night Market Alley (9x8, z=54) & Onsen Ryokan Bathhouse (8x8, z=58).
// Scaled to 21z standing Agent with walkable front/alley zones, layered roofs, shoji windows, and night pools.
import { F, shade } from './decor-kit.js';
import { fitTurn } from './decor-room.js';
import { outdoorKit, softGlow } from './decor-garden.js';
import {
  W_T, W_L, W_R, W_D, XMAS, snowCap, paverPad, plankDeck, tileRoof, stripedAwning,
  latticeWindow, lantern, groundPool, shrub, signText, registerPlace,
} from './decor-places-kit.js';

F.placeNightMarket = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 9, 8, 9, 8, false);
  // Cobblestone street + lighter central market lane (y: 2.8..5.6) + front apron
  paverPad(R, 9, 8, '#5b5650', '#4d4842', '#3a3631', o, 0.5);
  R.box(0.2, 2.85, 8.6, 2.4, 1.4, 1.65, o.snow > 0.45 ? '#d8e3f0' : '#78716c');
  if (o.night) {
    groundPool(K, R, 2.6, 4.1, 38, 18, '#fb923c', 0.24);
    groundPool(K, R, 6.4, 4.1, 38, 18, '#38bdf8', 0.22);
  }
  // Detailed market food stall builder (3.45 x 2.15 tiles, eave z=31, Agent-scaled counter z=12)
  const stall = (x, y, c1, c2, body, sign, mode) => {
    R.box(x, y, 3.45, 2.1, 1.4, 12.2, body, shade(body, -18), shade(body, -34));
    R.box(x - 0.06, y + 1.82, 3.57, 0.38, 12.2, 13.4, W_T, W_L, W_R);
    // 4 timber posts supporting striped awning canopy
    [
      [x + 0.08, y + 0.08], [x + 3.25, y + 0.08],
      [x + 0.08, y + 1.92], [x + 3.25, y + 1.92],
    ].forEach(([px, py]) => R.box(px, py, 0.13, 0.13, 12.2, 31.2, W_R, W_D, '#2b1b0f'));
    // Back display wall & warm interior
    R.box(x + 0.1, y + 0.12, 3.25, 0.26, 12.2, 29.8, shade(body, -24), shade(body, -34), shade(body, -44));
    R.faceL(x + 0.26, x + 3.18, y + 0.4, 14.5, 27.5, o.night ? '#593718' : '#2c2219');
    // Themed stall counter props
    if (mode === 'banhmi') {
      R.box(x + 0.35, y + 1.35, 1.15, 0.56, 13.4, 18.2, '#e0f2fe', '#bae6fd', '#7dd3fc');
      R.box(x + 0.48, y + 1.48, 0.88, 0.34, 14.2, 16.4, '#d97706');
      R.box(x + 1.85, y + 1.38, 0.95, 0.5, 13.4, 16.2, '#f59e0b', '#d97706', '#b45309');
    } else if (mode === 'boba') {
      R.box(x + 0.42, y + 1.4, 0.85, 0.45, 13.4, 18.5, '#cbd5e1', '#94a3b8', '#475569');
      [1.55, 1.92, 2.28, 2.65].forEach((cx, i) =>
        R.box(x + cx, y + 1.5, 0.22, 0.22, 13.4, 16.4, ['#fde68a', '#f9a8d4', '#86efac', '#c4b5fd'][i]),
      );
    } else if (mode === 'bbq') {
      R.box(x + 0.45, y + 1.32, 1.65, 0.6, 13.4, 16.6, '#334155', '#1e293b', '#0f172a');
      R.box(x + 0.58, y + 1.4, 1.38, 0.44, 16.4, 17.0, '#f97316');
      const sm = (t || 0) * 2.1;
      for (let i = 0; i < 3; i++) {
        const lf = (sm + i * 0.45) % 1.3;
        const [sx, sy] = R.pt(x + 0.9 + i * 0.42, y + 1.6, 18.2 + lf * 8);
        K.ell(sx, sy, 2.4 + lf, 1.8, 'rgba(226,232,240,0.45)');
      }
    } else {
      R.box(x + 0.42, y + 1.3, 2.4, 0.62, 13.4, 17.6, '#f8fafc', '#e2e8f0', '#cbd5e1');
      [0.62, 1.12, 1.62, 2.12].forEach((gx, i) =>
        R.box(x + gx, y + 1.4, 0.38, 0.4, 17.4, 18.2, ['#f472b6', '#fde047', '#34d399', '#93c5fd'][i]),
      );
    }
    // Striped pitched canopy + signboard
    stripedAwning(R, x - 0.14, y - 0.1, 3.74, 2.38, 34.8, 29.8, 6, c1, c2, o);
    R.box(x + 0.72, y + 2.08, 2.0, 0.18, 30.8, 35.2, '#1e293b', '#0f172a', '#020617');
    signText(K, R, x + 1.72, y + 2.28, 33.2, sign, '#fef08a');
    if (o.night) {
      const [lx, ly] = R.pt(x + 1.72, y + 1.2, 22);
      softGlow(K, lx, ly, 28, mode === 'bbq' ? '#fb923c' : '#ffd166', 0.3);
    }
  };
  // Back row stalls (solid '#'): Golden Banh Mi + Teal Boba Tea
  stall(0.55, 0.35, '#eab308', '#fef9ef', '#92400e', 'BANH MI', 'banhmi');
  stall(4.95, 0.35, '#14b8a6', '#f0fdfa', '#0f766e', 'BOBA', 'boba');
  // Mid-front stalls: Crimson BBQ Skewers + Pastel Gelato
  stall(0.55, 5.45, '#ef4444', '#fef2f2', '#7f1d1d', 'BBQ', 'bbq');
  stall(4.95, 5.45, '#ec4899', '#fdf2f8', '#9d174d', 'GELATO', 'gelato');
  // Grand Neon Entry Arch on West street entrance (x=0.18, y=2.6..5.4, z=0..46)
  [2.65, 5.25].forEach(gy => {
    R.box(0.14, gy, 0.3, 0.3, 1.4, 44.5, '#b91c1c', '#991b1b', '#7f1d1d');
    R.box(0.08, gy - 0.06, 0.42, 0.42, 1.4, 5.2, '#475569', '#334155', '#1e293b');
  });
  R.box(0.1, 2.55, 0.4, 3.1, 38.5, 45.2, '#1e293b', '#0f172a', '#020617');
  R.faceR(0.51, 2.75, 5.45, 39.8, 43.8, o.night ? '#ff5a5f' : '#e11d48');
  signText(K, R, 0.32, 4.1, 41.8, 'MARKET', '#fef08a');
  if (o.night) {
    const [gx, gy] = R.pt(0.32, 4.1, 42);
    softGlow(K, gx, gy, 32, '#ff5a5f', 0.42);
  }
  // 4 overhead festoon lantern rows spanning the central street (animated shimmer)
  const ph = Math.floor((t || 0) * 3);
  const cols = o.christmas ? XMAS : ['#ff5a5f', '#ffd166', '#fb923c', '#38bdf8'];
  [1.75, 3.75, 5.75, 7.65].forEach((lx, row) => {
    OK.line(R.pt(lx, 2.45, 34.5), R.pt(lx, 5.55, 34.5), '#1e293b', 1.2);
    [3.05, 4.05, 5.05].forEach((ly, j) => {
      const col = cols[(ph + row + j) % 4];
      lantern(K, R, lx, ly, 33.4 - (j === 1 ? 1.8 : 0), col, o.night, 18);
    });
  });
};

F.placeOnsenRyokan = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 8, 8, 8, 8, false);
  // Zen raked gravel yard + stepping stones + front walkway
  paverPad(R, 8, 8, '#cfc7b8', '#bfb6a6', '#8f8678', o, 0.5);
  // Bamboo privacy fence along left & back-right perimeter
  for (let fy = 0.3; fy < 7.5; fy += 0.35) {
    R.box(0.14, fy, 0.14, 0.24, 1.4, 16.5, '#a3b18a', '#7f8f66', '#586945');
  }
  // Elevated slatted cedar engawa veranda (x: 0.4..7.6, y: 0.35..3.35, z: 1.4..6.2)
  plankDeck(R, OK, 0.4, 0.35, 7.2, 3.0, 1.4, 6.2, W_T, o);
  // Timber & white-plaster Ryokan bathhouse (x: 0.55..7.45, y: 0.4..2.85, z: 6.2..36.5)
  R.box(0.55, 0.42, 6.9, 2.38, 6.2, 36.2, '#f5efe2', '#e2d9c8', '#cbc0ac');
  // Exposed dark-cedar structural timber posts & lintel beam
  [0.55, 2.65, 5.15, 7.28].forEach(px => {
    R.box(px, 2.68, 0.18, 0.16, 6.2, 36.2, W_D, '#382414', '#26180d');
  });
  R.box(0.5, 2.68, 7.0, 0.18, 29.8, 31.6, W_D);
  // Multi-pane glowing Shoji lattice sliding doors flanking entrance
  const shojiCol = o.night ? '#fde68a' : '#fbf6ea';
  latticeWindow(R, OK, 0.82, 2.55, 2.81, 8.2, 28.8, 4, 4, shojiCol, W_R);
  latticeWindow(R, OK, 5.42, 7.18, 2.81, 8.2, 28.8, 4, 4, shojiCol, W_R);
  // Center arched entrance + deep indigo Onsen Noren with hot-spring steam emblem
  R.faceL(2.92, 4.92, 2.81, 6.2, 29.5, '#26180d');
  R.faceL(3.04, 4.8, 2.83, 20.5, 29.0, '#1d4ed8');
  R.faceL(3.72, 4.12, 2.85, 23.2, 26.2, '#ffffff');
  // Sweeping Kawara tiled pitched roof (z=36..56.5) with timber rafters & ridge finials
  tileRoof(R, OK, 0.22, 0.16, 7.56, 3.12, 35.8, 56.2, '#334155', '#1e293b', '#0f172a', o);
  if (o.night) {
    const [g1, g2] = [R.pt(1.7, 3.0, 19), R.pt(6.3, 3.0, 19)];
    softGlow(K, g1[0], g1[1], 30, '#ffb84d', 0.36);
    softGlow(K, g2[0], g2[1], 30, '#ffb84d', 0.36);
    groundPool(K, R, 3.9, 3.5, 42, 16, '#ffd166', 0.24);
  }
  // Natural sculpted rock-rimmed rotenburo hot-spring pool (x: 0.65..5.45, y: 3.75..6.85)
  R.box(0.68, 3.82, 4.65, 2.95, 1.4, 4.8, '#64748b', '#475569', '#334155');
  R.box(0.95, 4.08, 4.12, 2.42, 3.8, 4.9, '#38bdf8', '#0ea5e9', '#0284c7');
  R.box(1.22, 4.35, 3.58, 1.88, 4.5, 5.05, '#67e8f9');
  // Sculpted natural mossy boulders ringing the spring
  [
    [0.55, 3.72, 0.72, 8.8], [1.95, 3.62, 0.85, 9.6], [4.65, 3.75, 0.82, 10.4],
    [0.52, 5.85, 0.74, 7.8], [4.72, 5.95, 0.78, 8.5], [2.85, 6.42, 0.68, 6.4],
  ].forEach(([bx, by, bs, bz]) => {
    R.box(bx, by, bs, bs * 0.85, 1.4, bz, snowCap(o, '#78716c'), '#57534e', '#44403c');
  });
  // Bamboo shishi-odoshi water spout + wooden hinoki bath bucket & folded white towel
  OK.line(R.pt(4.85, 4.15, 12.2), R.pt(4.2, 4.45, 8.6), '#65a30d', 3.0);
  R.box(5.45, 5.85, 0.44, 0.44, 1.4, 4.6, '#d4a373', W_T, W_L);
  R.box(5.52, 5.92, 0.3, 0.3, 4.6, 5.6, '#f8fafc');
  // Layered rising animated hot-spring steam plumes
  const stPh = (t || 0) * 1.9;
  [1.65, 2.75, 3.85, 4.45].forEach((sx0, i) => {
    const lift = (stPh + i * 0.42) % 1.5;
    const [sx, sy] = R.pt(sx0 + Math.sin(stPh + i) * 0.22, 5.25, 6.8 + lift * 12.5);
    K.ell(sx, sy, 5.2 + lift * 2.5, 3.0 + lift * 1.2, 'rgba(255,255,255,0.44)');
  });
  // Gnarled seasonal Japanese maple tree on right garden + stone tōrō lantern
  R.box(6.48, 4.25, 0.34, 0.34, 1.4, 19.5, '#5c3a22', '#4a2e1a', '#382112');
  const leaf =
    o.season === 'autumn' ? '#dc2626' : o.season === 'spring' ? '#f9a8d4' : o.snow > 0.35 ? '#e2e8f0' : '#2e8556';
  shrub(K, R, 6.65, 4.4, 26.5, 16, shade(leaf, 24), leaf, shade(leaf, -26));
  shrub(K, R, 6.0, 4.85, 22.0, 11, shade(leaf, 18), shade(leaf, -8), shade(leaf, -30));
  if (o.christmas) {
    const [ox, oy] = R.pt(6.65, 4.4, 27);
    K.rect(ox - 2, oy - 2, 3.5, 3.5, '#ffd166');
  }
  // Carved stone tōrō lantern at front-right entrance
  R.box(6.25, 6.55, 0.56, 0.56, 1.4, 11.2, '#94a3b8', '#64748b', '#475569');
  R.box(6.34, 6.64, 0.38, 0.38, 11.2, 14.8, o.night ? '#fde68a' : '#cbd5e1');
  R.box(6.08, 6.38, 0.9, 0.9, 14.8, 17.6, snowCap(o, '#64748b'), '#475569', '#334155');
  if (o.night) {
    const [lx, ly] = R.pt(6.53, 6.83, 13);
    softGlow(K, lx, ly, 22, '#ffb84d', 0.38);
  }
};

registerPlace('place.night-market', F.placeNightMarket, true);
registerPlace('place.onsen-ryokan', F.placeOnsenRyokan, true);
