// Places Wave 1 — Social & Hospitality Destination Landmarks (5):
// coffee-kiosk (4x4), ramen-stall (4x4), night-market (7x6), onsen-ryokan (6x6), resort-pool (7x6).
import { F, shade } from './decor-kit.js';
import { fitTurn } from './decor-room.js';
import { outdoorKit, softGlow } from './decor-garden.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

const W_T = '#b68657',
  W_L = '#8f653c',
  W_R = '#6e4c2b',
  XMAS = ['#ff5a5f', '#ffd166', '#50fa7b', '#38bdf8'];

function snowCap(o, c) {
  return o.snow > 0.35 ? '#eef4fb' : c;
}
function pad(R, W, H, top, edge, o) {
  const t = o.snow > 0.45 ? '#dde6f0' : top;
  R.box(0, 0, W, H, 0, 1.5, t, shade(edge, -10), shade(edge, -24));
}
function pitchedRoof(R, x, y, w, h, z0, z1, cF, cB, o) {
  const my = y + h / 2,
    f = snowCap(o, cF),
    b = snowCap(o, cB);
  R.poly([[x, y, z0], [x + w, y, z0], [x + w, my, z1], [x, my, z1]], b);
  R.poly([[x, my, z1], [x + w, my, z1], [x + w, y + h, z0], [x, y + h, z0]], f);
  R.poly([[x + w, y, z0], [x + w, y + h, z0], [x + w, my, z1]], shade(f, -24));
  R.box(x - 0.04, my - 0.06, w + 0.08, 0.12, z1 - 0.5, z1 + 1.2, '#334155', '#1e293b', '#0f172a');
}
function lantern(K, R, x, y, z, col, night, glow = 16) {
  const [lx, ly] = R.pt(x, y, z);
  K.rect(lx - 1.5, ly - 2.6, 3, 1.2, '#1e293b');
  K.ell(lx, ly, 2.8, 3.4, night ? '#ffe7a3' : col);
  K.rect(lx - 1.4, ly + 2.4, 2.8, 1.1, '#1e293b');
  if (night) softGlow(K, lx, ly, glow, col, 0.32);
}

F.placeCoffeeKiosk = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 4, 4, 4, 4, false);
  pad(R, 4, 4, '#d8cfc0', '#b8ad9b', o);
  for (let i = 1; i < 4; i++) {
    OK.line(R.pt(i, 0.08, 1.6), R.pt(i, 3.92, 1.6), 'rgba(100,90,75,0.18)', 0.9);
    OK.line(R.pt(0.08, i, 1.6), R.pt(3.92, i, 1.6), 'rgba(100,90,75,0.18)', 0.9);
  }
  // Kiosk body along back-left (x: 0.25..3.55, y: 0.2..1.75)
  R.box(0.28, 0.22, 3.22, 1.45, 1.5, 25, '#f2e8d5', '#dfd2bc', '#c8b89e');
  R.box(0.24, 0.18, 3.3, 1.52, 1.5, 10.5, '#7c5334', '#634026', '#4c301c');
  // Open service window + glowing warm interior
  R.faceL(0.55, 2.75, 1.71, 10.5, 20.5, o.night ? '#4a3520' : '#2f2419');
  if (o.night) {
    const [gx, gy] = R.pt(1.65, 1.72, 16);
    softGlow(K, gx, gy, 24, '#ffb84d', 0.36);
  }
  // Counter shelf, espresso machine, phin dripper & menu chalkboard
  R.box(0.42, 1.56, 2.52, 0.32, 10, 11.4, W_T, W_L, W_R);
  R.box(0.68, 1.32, 0.56, 0.32, 11.4, 15.8, '#cbd5e1', '#94a3b8', '#475569');
  R.box(1.52, 1.46, 0.24, 0.2, 11.4, 13.8, '#94a3b8', '#64748b', '#475569');
  R.faceL(2.86, 3.36, 1.71, 12.2, 19.6, '#1e293b');
  R.faceL(2.94, 3.28, 1.72, 16.5, 17.6, '#ffd166');
  R.faceL(2.94, 3.22, 1.72, 14.4, 15.2, '#e2e8f0');
  // Pitched kiosk roof + striped terracotta/cream front awning
  pitchedRoof(R, 0.18, 0.12, 3.42, 1.66, 24.8, 33.5, '#c25b3c', '#9e452a', o);
  for (let i = 0; i < 6; i++) {
    const ax = 0.26 + i * 0.53;
    const col = snowCap(o, i % 2 ? '#f8f1e5' : '#c94c38');
    R.poly([[ax, 1.66, 24.6], [ax + 0.53, 1.66, 24.6], [ax + 0.53, 2.42, 20.8], [ax, 2.42, 20.8]], col);
    R.faceL(ax, ax + 0.53, 2.42, 19.3, 20.8, shade(col, -16));
  }
  // 3 Saigon sidewalk low tables & stools + iced coffee cups
  [[0.85, 3.05], [2.05, 3.05], [3.2, 2.95]].forEach(([tx, ty]) => {
    R.box(tx - 0.32, ty - 0.3, 0.64, 0.6, 5.2, 6.2, W_T, W_L, W_R);
    R.box(tx - 0.06, ty - 0.06, 0.12, 0.12, 1.5, 5.2, '#475569');
    R.box(tx - 0.12, ty - 0.1, 0.14, 0.14, 6.2, 7.8, '#e0f2fe', '#93c5fd', '#78350f');
    R.box(tx - 0.48, ty + 0.24, 0.28, 0.28, 1.5, 4.2, '#3b82f6', '#2563eb', '#1d4ed8');
    R.box(tx + 0.2, ty + 0.24, 0.28, 0.28, 1.5, 4.2, '#ef4444', '#dc2626', '#b91c1c');
  });
  // Corner potted tropical plant
  R.box(3.38, 1.88, 0.42, 0.42, 1.5, 5.5, '#b85d38', '#964829', '#75361d');
  const [px, py] = R.pt(3.59, 2.09, 9.5);
  OK.blob(px, py, 6, o.season === 'autumn' ? '#d97706' : '#2e8556', 0.4);
  // Overhead Edison string lights (twinkle animated)
  const ph = Math.floor((t || 0) * 3);
  R.box(0.18, 3.68, 0.12, 0.12, 1.5, 22.5, '#334155');
  R.box(3.68, 3.68, 0.12, 0.12, 1.5, 22.5, '#334155');
  OK.line(R.pt(0.24, 3.74, 22), R.pt(3.74, 3.74, 22), '#1e293b', 1.1);
  [0.75, 1.4, 2.05, 2.7, 3.3].forEach((x, i) => {
    const [bx, by] = R.pt(x, 3.74, 21.3 - (i === 2 ? 1.2 : i === 1 || i === 3 ? 0.6 : 0));
    const col = o.christmas ? XMAS[(ph + i) % 4] : (ph + i) % 3 === 0 ? '#fffbeb' : '#ffd166';
    K.rect(bx - 1.2, by, 2.4, 2.4, col);
    if (o.night && i % 2 === 0) softGlow(K, bx, by + 1, 15, col, 0.32);
  });
};

F.placeRamenStall = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 4, 4, 4, 4, false);
  pad(R, 4, 4, '#6b645c', '#504a44', o);
  // Back wall & timber Yatai cart frame
  R.box(0.32, 0.35, 3.36, 1.55, 1.5, 24.5, '#4b3624', '#3a291b', '#2b1e14');
  R.box(0.32, 1.75, 3.36, 0.45, 1.5, 10.5, W_T, W_L, W_R);
  R.box(0.24, 1.85, 3.52, 0.42, 10.5, 11.8, '#d4a373', W_T, W_L);
  // Warm interior glow + simmering broth pot + bowls
  R.faceL(0.52, 3.48, 1.76, 11.8, 22, o.night ? '#633c17' : '#3d2a1a');
  R.box(1.55, 1.32, 0.72, 0.5, 11.8, 15.2, '#94a3b8', '#64748b', '#475569');
  R.box(1.63, 1.38, 0.56, 0.38, 15, 15.5, '#fef3c7');
  // Animated rising broth steam
  const stPh = (t || 0) * 2.2;
  for (let i = 0; i < 3; i++) {
    const dy = (stPh + i * 0.45) % 1.3;
    const [sx, sy] = R.pt(1.88 + Math.sin(stPh + i) * 0.14, 1.55, 16.5 + dy * 7.5);
    K.ell(sx, sy, 2.2 + dy, 1.8, 'rgba(255,255,255,0.52)');
  }
  [0.78, 2.62, 3.15].forEach(bx => {
    R.box(bx, 1.94, 0.28, 0.24, 11.8, 13.1, '#f8fafc', '#dc2626', '#991b1b');
  });
  // 4 crimson Noren curtains across upper front opening
  for (let i = 0; i < 4; i++) {
    const nx = 0.48 + i * 0.78;
    R.faceL(nx, nx + 0.68, 1.92, 18.2, 23.6, '#b91c1c');
    R.faceL(nx + 0.24, nx + 0.44, 1.93, 20.1, 21.8, '#fef3c7');
  }
  // Pitched dark-slate tiled Yatai roof
  pitchedRoof(R, 0.16, 0.22, 3.68, 2.02, 24.4, 34.5, '#3b4252', '#2e3440', o);
  // 3 wooden bar stools along front counter
  [0.88, 1.98, 3.08].forEach(sx => {
    R.box(sx - 0.22, 2.72, 0.44, 0.44, 6.2, 7.6, W_T, W_L, W_R);
    R.box(sx - 0.16, 2.78, 0.1, 0.1, 1.5, 6.2, W_R);
    R.box(sx + 0.06, 2.78, 0.1, 0.1, 1.5, 6.2, W_R);
    R.box(sx - 0.16, 3.0, 0.1, 0.1, 1.5, 6.2, W_R);
    R.box(sx + 0.06, 3.0, 0.1, 0.1, 1.5, 6.2, W_R);
  });
  // Twin glowing red chōchin lanterns
  lantern(K, R, 0.36, 2.18, 21.5, '#ef4444', o.night, 20);
  lantern(K, R, 3.64, 2.18, 21.5, '#ef4444', o.night, 20);
  if (o.night) {
    const [cx, cy] = R.pt(2.0, 2.0, 15.5);
    softGlow(K, cx, cy, 24, '#ff9233', 0.32);
  }
};

F.placeNightMarket = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 7, 6, 7, 6, false);
  // Stone alley pavement + central market lane
  pad(R, 7, 6, '#57534e', '#44403c', o);
  R.box(0.15, 2.1, 6.7, 1.8, 1.5, 1.75, o.snow > 0.45 ? '#cbd5e1' : '#78716c');
  // Helper for 4 distinct food stalls
  const stall = (x, y, awning, body, accent, grill) => {
    R.box(x, y, 2.55, 1.55, 1.5, 11, body, shade(body, -16), shade(body, -30));
    R.box(x + 0.08, y + 0.08, 0.12, 0.12, 11, 22.5, W_R);
    R.box(x + 2.35, y + 0.08, 0.12, 0.12, 11, 22.5, W_R);
    R.box(x + 0.08, y + 1.35, 0.12, 0.12, 11, 22.5, W_R);
    R.box(x + 2.35, y + 1.35, 0.12, 0.12, 11, 22.5, W_R);
    for (let i = 0; i < 4; i++) {
      const col = snowCap(o, i % 2 ? '#fef9ef' : awning);
      R.box(x - 0.08 + i * 0.68, y - 0.06, 0.68, 1.72, 22.2, 24.4, col, shade(col, -16), shade(col, -28));
    }
    R.box(x + 0.32, y + 0.42, 0.72, 0.52, 11, 13.4, accent);
    R.box(x + 1.32, y + 0.38, 0.85, 0.56, 11, 13.6, grill ? '#ea580c' : '#e2e8f0');
    if (o.night) {
      const [sx, sy] = R.pt(x + 1.28, y + 0.85, 17);
      softGlow(K, sx, sy, 20, grill ? '#fb923c' : '#ffd166', 0.28);
    }
  };
  // Back row: Banh Mi (gold) + Boba Tea (teal)
  stall(0.35, 0.25, '#eab308', '#a16207', '#fde047', false);
  stall(3.95, 0.25, '#14b8a6', '#0f766e', '#99f6e4', false);
  // Front row: BBQ Skewers (crimson) + Gelato (pink)
  stall(0.35, 4.12, '#ef4444', '#7f1d1d', '#fca5a5', true);
  stall(3.95, 4.12, '#ec4899', '#9d174d', '#fbcfe8', false);
  // Iconic neon / lantern entry arch on the west-front lane
  R.box(0.18, 1.95, 0.24, 0.24, 1.5, 34, '#b91c1c', '#991b1b', '#7f1d1d');
  R.box(0.18, 3.82, 0.24, 0.24, 1.5, 34, '#b91c1c', '#991b1b', '#7f1d1d');
  R.box(0.12, 1.9, 0.36, 2.22, 30.5, 35.5, '#1e293b', '#0f172a', '#020617');
  R.faceR(0.49, 2.15, 3.88, 31.6, 34.4, o.night ? '#ff5a5f' : '#f43f5e');
  if (o.night) {
    const [gx, gy] = R.pt(0.35, 3.0, 33);
    softGlow(K, gx, gy, 24, '#ff5a5f', 0.38);
  }
  // 3 rows of festive glowing hanging lanterns across the alley
  const ph = Math.floor((t || 0) * 3);
  const cols = o.christmas ? XMAS : ['#ff5a5f', '#ffd166', '#fb923c', '#38bdf8'];
  [1.55, 3.45, 5.35].forEach((lx, row) => {
    OK.line(R.pt(lx, 1.85, 24), R.pt(lx, 4.15, 24), '#1e293b', 1.1);
    [2.3, 3.0, 3.7].forEach((ly, j) => {
      const col = cols[(ph + row + j) % 4];
      lantern(K, R, lx, ly, 23 - (j === 1 ? 1.2 : 0), col, o.night, 14);
    });
  });
};

F.placeOnsenRyokan = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 6, 6, 6, 6, false);
  // Gravel zen yard + wooden engawa deck
  pad(R, 6, 6, '#c7bfb1', '#9e9588', o);
  R.box(0.25, 0.25, 5.5, 2.45, 1.5, 4.5, W_T, W_L, W_R);
  // Ryokan bathhouse along back (x: 0.35..5.65, y: 0.28..2.2)
  R.box(0.38, 0.3, 5.24, 1.85, 4.5, 26.5, '#f3ecde', '#ded5c5', '#c8beae');
  // Timber beams + warm glowing shoji sliding doors
  [0.38, 1.95, 3.52, 5.5].forEach(px => R.box(px, 2.08, 0.14, 0.12, 4.5, 26.5, W_R));
  const shoji = o.night ? '#fde68a' : '#faf5e8';
  R.faceL(0.62, 1.84, 2.18, 6.2, 22.5, shoji);
  R.faceL(3.75, 5.38, 2.18, 6.2, 22.5, shoji);
  // Center entrance with indigo onsen noren
  R.faceL(2.15, 3.45, 2.18, 6.2, 22.5, '#2b1e14');
  R.faceL(2.22, 3.38, 2.2, 16.5, 22.2, '#1d4ed8');
  R.faceL(2.65, 2.95, 2.22, 18.4, 20.5, '#ffffff');
  pitchedRoof(R, 0.15, 0.12, 5.7, 2.38, 26, 40.5, '#334155', '#1e293b', o);
  if (o.night) {
    const [gx, gy] = R.pt(1.2, 2.25, 15);
    const [gx2, gy2] = R.pt(4.5, 2.25, 15);
    softGlow(K, gx, gy, 24, '#ffb84d', 0.34);
    softGlow(K, gx2, gy2, 24, '#ffb84d', 0.34);
  }
  // Natural rock-rimmed rotenburo hot-spring pool (x: 0.45..4.15, y: 3.05..5.65)
  R.box(0.55, 3.15, 3.45, 2.4, 1.5, 3.8, '#64748b', '#475569', '#334155');
  R.box(0.8, 3.4, 2.95, 1.9, 3.2, 4.0, '#67e8f9', '#22d3ee', '#06b6d4');
  // Mossy boulders around rim + bamboo shishi-odoshi spout
  [
    [0.5, 3.2, 0.55, 5.5], [1.6, 3.05, 0.62, 6.2], [3.55, 3.15, 0.6, 6.5],
    [0.45, 4.85, 0.55, 5.2], [3.65, 5.0, 0.58, 5.8],
  ].forEach(([bx, by, bs, bz]) => {
    R.box(bx, by, bs, bs * 0.85, 1.5, bz, snowCap(o, '#78716c'), '#57534e', '#44403c');
  });
  OK.line(R.pt(3.75, 3.45, 8.2), R.pt(3.2, 3.72, 6.2), '#65a30d', 2.4);
  // Rising animated hot-spring steam clouds
  const stPh = (t || 0) * 1.9;
  [1.45, 2.35, 3.1].forEach((sx0, i) => {
    const lift = (stPh + i * 0.5) % 1.4;
    const [sx, sy] = R.pt(sx0 + Math.sin(stPh + i) * 0.18, 4.3, 5.5 + lift * 9.5);
    K.ell(sx, sy, 4.2 + lift * 2, 2.6 + lift, 'rgba(255,255,255,0.44)');
  });
  // Seasonal Japanese maple tree + stone tōrō lantern on right courtyard
  R.box(4.85, 3.55, 0.26, 0.26, 1.5, 15.5, '#5c3a22', '#4a2e1a', '#382112');
  const leaf =
    o.season === 'autumn' ? '#dc2626' : o.season === 'spring' ? '#f9a8d4' : o.snow > 0.35 ? '#e2e8f0' : '#2e8556';
  const [tx, ty] = R.pt(4.98, 3.68, 21);
  OK.blob(tx, ty, 13, leaf, 0.55);
  OK.blob(tx - 6, ty + 3, 9, shade(leaf, -16), 0.35);
  if (o.christmas) K.rect(tx - 2, ty - 2, 3, 3, '#ffd166');
  // Stone tōrō lantern
  R.box(4.55, 5.05, 0.42, 0.42, 1.5, 8.5, '#94a3b8', '#64748b', '#475569');
  R.box(4.62, 5.12, 0.28, 0.28, 8.5, 11.2, o.night ? '#fde68a' : '#cbd5e1');
  R.box(4.44, 4.94, 0.64, 0.64, 11.2, 13.4, snowCap(o, '#64748b'), '#475569', '#334155');
  if (o.night) {
    const [lx, ly] = R.pt(4.76, 5.26, 10);
    softGlow(K, lx, ly, 16, '#ffb84d', 0.36);
  }
};

F.placeResortPool = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 7, 6, 7, 6, false);
  // Warm travertine resort stone deck
  pad(R, 7, 6, '#e7dec8', '#cbbda0', o);
  // Recessed turquoise swimming pool (x: 0.45..4.55, y: 0.5..5.45)
  R.box(0.45, 0.5, 4.1, 4.95, 1.5, 2.3, '#f8fafc', '#cbd5e1', '#94a3b8');
  R.box(0.65, 0.7, 3.7, 4.55, 1.7, 2.15, o.night ? '#0ea5e9' : '#22d3ee');
  // Animated water shimmer ripples
  const sh = Math.sin((t || 0) * 2.6) * 0.22;
  for (let i = 0; i < 4; i++) {
    const sy = 1.35 + i * 1.05 + sh;
    OK.line(R.pt(0.95, sy, 2.25), R.pt(3.85, sy, 2.25), 'rgba(255,255,255,0.45)', 1.5);
  }
  // Pink flamingo float bobbing gently
  const bob = Math.sin((t || 0) * 2.6) * 0.14;
  const [fx, fy] = R.pt(2.35 + bob, 2.75, 3.2);
  K.ell(fx, fy, 5.5, 3.8, '#f472b6');
  K.ell(fx, fy, 2.2, 1.5, '#06b6d4');
  K.rect(fx + 3.2, fy - 5.5, 2.2, 5.5, '#ec4899');
  K.rect(fx + 4.4, fy - 5.5, 2.4, 2, '#1e293b');
  // Stainless steel pool ladder
  OK.line(R.pt(4.15, 4.45, 2.2), R.pt(4.52, 4.45, 6.2), '#e2e8f0', 1.8);
  OK.line(R.pt(4.15, 4.95, 2.2), R.pt(4.52, 4.95, 6.2), '#e2e8f0', 1.8);
  // Thatched tropical pool-bar cabana (x: 4.85..6.75, y: 0.4..2.85)
  [[4.95, 0.5], [6.55, 0.5], [4.95, 2.65], [6.55, 2.65]].forEach(([px, py]) =>
    R.box(px, py, 0.16, 0.16, 1.5, 21.5, W_L, W_R, '#4a321d'),
  );
  R.box(4.92, 0.65, 1.65, 0.55, 1.5, 10.5, '#a16207', '#854d0e', '#713f12');
  R.box(5.15, 0.8, 0.22, 0.22, 10.5, 12.8, '#fb7185');
  R.box(5.65, 0.8, 0.22, 0.22, 10.5, 12.8, '#facc15');
  pitchedRoof(R, 4.72, 0.28, 2.18, 2.68, 21, 31.5, '#d4a359', '#b8863d', o);
  // 2 poolside sun loungers + colorful umbrella parasol
  [3.65, 4.75].forEach(ly => {
    R.box(5.05, ly, 1.55, 0.68, 1.5, 4.2, '#f8fafc', '#e2e8f0', '#cbd5e1');
    R.box(5.12, ly + 0.08, 0.45, 0.52, 4.2, 6.8, '#38bdf8', '#0284c7', '#0369a1');
  });
  // Striped beach umbrella between loungers
  R.box(5.78, 4.38, 0.1, 0.1, 1.5, 20.5, '#cbd5e1');
  const [ux, uy] = R.pt(5.83, 4.43, 21.5);
  K.ell(ux, uy, 12, 7.2, '#f97316');
  K.ell(ux, uy - 1, 7.5, 4.5, '#fef3c7');
  // Night underwater cyan pool glow + warm cabana glow
  if (o.night) {
    const [p1x, p1y] = R.pt(2.4, 2.2, 2.5);
    const [p2x, p2y] = R.pt(2.4, 4.2, 2.5);
    const [bx, by] = R.pt(5.8, 1.5, 15.5);
    softGlow(K, p1x, p1y, 26, '#38bdf8', 0.34);
    softGlow(K, p2x, p2y, 26, '#38bdf8', 0.34);
    softGlow(K, bx, by, 22, '#ffd166', 0.34);
  }
};

const PS_O = { night: false, snow: 0, season: 'summer', christmas: false, dir: 'front', C: null };
const setPS = (K, st) => {
  PS_O.night = Light.night(st.df);
  PS_O.snow = st.snow || 0;
  PS_O.season = (st.look && st.look.season) || 'summer';
  PS_O.christmas = !!(
    st.look &&
    ((st.look.event && st.look.event.key === 'christmas') || (st.look.extras && st.look.extras.size > 0))
  );
  PS_O.C = K.C || null;
};
const regPS2 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    PS_O.dir = ItemPaint.rotOf(inst, Catalog.get(id)) & 1 ? 'side' : 'front';
    setPS(K, st);
    fn(K.kit, t, PS_O);
  });

[
  ['place.coffee-kiosk', F.placeCoffeeKiosk],
  ['place.ramen-stall', F.placeRamenStall],
  ['place.night-market', F.placeNightMarket],
  ['place.onsen-ryokan', F.placeOnsenRyokan],
  ['place.resort-pool', F.placeResortPool],
].forEach(([id, fn]) => regPS2(id, fn));
