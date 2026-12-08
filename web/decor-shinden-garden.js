// Shinden-zukuri Outdoor Jōdo Garden Architecture v3 (10 museum-grade modular pieces):
// watadono (3x2), tsuijibei (3x1), tsuijibei-corner (2x2), chumon-ro (2x3), taikobashi (3x2),
// yarimizu (3x2), yarimizu-turn (2x2), karesansui (3x3), shirasu-rock (2x2), tachibana (1x1).
import { F, shade } from './decor-kit.js';
import { fitTurn } from './decor-room.js';
import { outdoorKit, softGlow } from './decor-garden.js';
import { snowCap, plankDeck, tileRoof, pagodaRoof, lantern, shrub, registerPlace } from './decor-places-kit.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

const HINOKI = '#dfb984',
  HINOKI_L = '#be945c',
  HINOKI_R = '#8f6b3d',
  VERM = '#c8322b',
  BARK_F = '#6e4e35',
  BARK_B = '#543b27',
  GOLD = '#eab308';

// Helper: Onion-shaped golden bronze Giboshi (擬宝珠) finial crowning a railing post.
function giboshi(K, R, x, y, z) {
  const [gx, gy] = R.pt(x, y, z);
  K.ell(gx, gy + 0.6, 2.3, 1.9, '#b45309');
  K.ell(gx, gy - 0.3, 2.1, 1.8, GOLD);
  K.rect(gx - 0.8, gy - 3.0, 1.6, 1.6, '#fef08a');
}

// Helper: Sculpted organic mossy river/Zen boulder (NEVER a flat rectangular cube!).
function zenRock(K, R, x, y, z, rx, ry, h, o, moss = true) {
  const [cx, cy] = R.pt(x, y, z);
  const cTop = snowCap(o, '#94a3b8'),
    cMid = '#64748b',
    cSh = '#475569';
  if (moss && o.snow < 0.4) K.ell(cx, cy + 1.5, rx * 1.35, ry * 1.1, '#3f7d44');
  K.poly([[cx - rx, cy + 1], [cx - rx * 0.55, cy - h], [cx + rx * 0.25, cy - h * 0.92], [cx + rx, cy + 1]], cMid);
  K.poly([[cx + rx * 0.15, cy - h * 0.92], [cx + rx, cy + 1], [cx + rx * 0.1, cy + ry * 0.7]], cSh);
  K.poly([[cx - rx * 0.55, cy - h], [cx + rx * 0.25, cy - h * 0.92], [cx, cy - h * 0.45]], cTop);
}

// 19. Watadono (渡殿) — Covered elevated cypress corridor with Kōran railings, Giboshi & curved Hiwadabuki roof
F.shindenWatadono = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 3, 2, 3, 2, false);
  [[0.18, 0.18], [2.66, 0.18], [0.18, 1.66], [2.66, 1.66]].forEach(([px, py]) =>
    R.box(px, py, 0.18, 0.18, 0, 4.6, '#64748b', '#475569', '#334155'),
  );
  plankDeck(R, OK, 0.0, 0.14, 3.0, 1.72, 4.4, 6.0, HINOKI, o);
  // Back vermilion Kōran two-tier railing & columns FIRST
  [0.14, 1.44, 2.74].forEach(px => {
    R.box(px - 0.02, 0.16, 0.18, 0.18, 6.0, 7.6, '#1e293b');
    R.box(px, 0.18, 0.14, 0.14, 7.6, 31.2, VERM, shade(VERM, -22));
  });
  R.box(0.0, 0.18, 3.0, 0.09, 10.6, 11.8, VERM);
  R.box(0.0, 0.18, 3.0, 0.09, 13.4, 14.6, VERM);
  // Front vermilion columns + two-tier Kōran railing + balusters + Giboshi finials
  [0.14, 1.44, 2.74].forEach(px => {
    R.box(px - 0.02, 1.66, 0.18, 0.18, 6.0, 7.6, '#1e293b');
    R.box(px, 1.68, 0.14, 0.14, 7.6, 31.2, VERM, shade(VERM, -22));
  });
  R.box(0.0, 1.72, 3.0, 0.09, 10.6, 11.8, VERM);
  R.box(0.0, 1.72, 3.0, 0.09, 13.4, 14.6, VERM);
  [0.82, 2.08].forEach(bx => R.box(bx, 1.72, 0.08, 0.08, 6.0, 14.2, VERM));
  lantern(K, R, 1.5, 1.0, 26.8, '#fbbf24', o.night, 22);
  // Sweeping upturned Hiwadabuki cypress-bark roof flush 0 -> 3.0
  pagodaRoof(R, OK, 0.0, 0.08, 3.0, 1.84, 30.8, 42.5, BARK_F, BARK_B, o);
};

// 20. Tsuijibei (築地塀) — Flush-snapping rammed-earth Heian wall with 5 Jōgisen stripes & Kawara tiles
F.shindenTsuijibei = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 3, 1, 3, 1, false);
  R.box(0.0, 0.22, 3.0, 0.56, 0, 4.6, '#94a3b8', '#64748b', '#475569');
  R.box(0.0, 0.28, 3.0, 0.44, 4.6, 22.8, '#f2e8d0', '#dfd2b5', '#c7b898');
  [7.8, 10.6, 13.4, 16.2, 19.0].forEach(sz => {
    OK.line(R.pt(0.02, 0.725, sz), R.pt(2.98, 0.725, sz), '#b59f7a', 0.9);
  });
  [0.06, 1.46, 2.84].forEach(px => R.box(px, 0.68, 0.1, 0.07, 4.6, 22.6, '#5c3a22'));
  tileRoof(R, OK, 0, 0.1, 3.0, 0.8, 22.4, 30.0, '#3b4252', '#2e3440', '#1e293b', o);
  for (let tx = 0.2; tx < 2.9; tx += 0.34) {
    const [ex, ey] = R.pt(tx, 0.9, 22.2);
    K.ell(ex, ey, 1.5, 1.5, '#cbd5e1');
  }
};

// 21. Taikobashi (太鼓橋) — Steeply arched vermilion drum bridge spanning a cerulean water channel
F.shindenTaikobashi = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 3, 2, 3, 2, false);
  // Flowing cerulean canal directly underneath the bridge so it ALWAYS crosses water!
  R.poly([[0.36, 0.0, 0.25], [2.64, 0.0, 0.25], [2.64, 2.0, 0.25], [0.36, 2.0, 0.25]], '#94a3b8');
  R.poly([[0.52, 0.0, 0.38], [2.48, 0.0, 0.38], [2.48, 2.0, 0.38], [0.52, 2.0, 0.38]], o.night ? '#0c4a6e' : '#38bdf8');
  R.poly([[0.76, 0.0, 0.46], [2.24, 0.0, 0.46], [2.24, 2.0, 0.46], [0.76, 2.0, 0.46]], o.night ? '#082f49' : '#0284c7');
  const sh = Math.sin((t || 0) * 2.2) * 0.12;
  [0.4, 1.55].forEach(wy =>
    OK.line(R.pt(0.9 + sh, wy, 0.54), R.pt(2.05 + sh, wy, 0.54), 'rgba(255,255,255,0.55)', 1.2),
  );
  // Stone abutments at both ends of the bridge
  [0.02, 2.58].forEach(ax => R.box(ax, 0.18, 0.4, 1.64, 0, 2.2, '#94a3b8', '#64748b', '#475569'));
  // 7 steeply arched Hinoki deck slats forming the classic semi-circular drum profile
  const zs = [1.6, 6.2, 10.6, 13.0, 10.6, 6.2, 1.6];
  const xs = [0.06, 0.47, 0.88, 1.29, 1.7, 2.11, 2.52];
  // Curved dark structural arch ribs under the deck
  const under = xs.map((x, i) => R.pt(x + 0.2, 1.78, Math.max(0, zs[i] - 2.6)));
  for (let i = 0; i < 6; i++) OK.line(under[i], under[i + 1], '#4a321d', 2.4);
  zs.forEach((z, i) => {
    R.box(xs[i], 0.22, 0.43, 1.56, Math.max(0, z - 2.2), z, snowCap(o, HINOKI), HINOKI_L, HINOKI_R);
  });
  // Back arched vermilion balustrade + balusters + Giboshi finials FIRST
  const rail = (y, dz) => xs.map((x, i) => R.pt(x + 0.2, y, zs[i] + dz));
  const bTop = rail(0.26, 8.2),
    bMid = rail(0.26, 4.8);
  for (let i = 0; i < 6; i++) {
    OK.line(bMid[i], bMid[i + 1], VERM, 1.8);
    OK.line(bTop[i], bTop[i + 1], VERM, 2.6);
  }
  [0, 3, 6].forEach(idx => {
    const px = xs[idx] + 0.2,
      zTop = zs[idx] + 9.2;
    R.box(px - 0.06, 0.22, 0.12, 0.12, zs[idx], zTop, VERM);
    giboshi(K, R, px, 0.28, zTop + 1.0);
  });
  // Front arched vermilion balustrade + vertical balusters + Giboshi finials LAST
  const fTop = rail(1.74, 8.2),
    fMid = rail(1.74, 4.8);
  [1, 2, 4, 5].forEach(idx => {
    const px = xs[idx] + 0.2;
    R.box(px - 0.04, 1.7, 0.08, 0.08, zs[idx], zs[idx] + 8.0, VERM);
  });
  for (let i = 0; i < 6; i++) {
    OK.line(fMid[i], fMid[i + 1], VERM, 1.8);
    OK.line(fTop[i], fTop[i + 1], VERM, 2.6);
  }
  [0, 3, 6].forEach(idx => {
    const px = xs[idx] + 0.2,
      zTop = zs[idx] + 9.2;
    R.box(px - 0.06, 1.68, 0.12, 0.12, zs[idx], zTop, VERM);
    giboshi(K, R, px, 1.74, zTop + 1.0);
  });
};

// 22. Yarimizu (遣水) — Organic S-curve stream with layered water depth, mossy river stones & purple water iris
F.shindenYarimizu = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 3, 2, 3, 2, false);
  // White pebble shore bank -> shallow turquoise -> deeper cerulean center channel
  R.poly(
    [[0.04, 0.28, 0.3], [1.45, 0.1, 0.3], [2.96, 0.45, 0.3], [2.96, 1.78, 0.3], [1.55, 1.48, 0.3], [0.04, 1.66, 0.3]],
    o.snow > 0.45 ? '#e2e8f0' : '#d6cfc2',
  );
  R.poly(
    [[0.06, 0.42, 0.4], [1.45, 0.24, 0.4], [2.94, 0.58, 0.4], [2.94, 1.62, 0.4], [1.55, 1.32, 0.4], [0.06, 1.5, 0.4]],
    o.snow > 0.45 ? '#bae6fd' : '#38bdf8',
  );
  R.poly(
    [
      [0.12, 0.62, 0.48], [1.48, 0.48, 0.48], [2.88, 0.8, 0.48],
      [2.88, 1.38, 0.48], [1.52, 1.08, 0.48], [0.12, 1.26, 0.48],
    ],
    o.snow > 0.45 ? '#7dd3fc' : '#0284c7',
  );
  // Animated flowing water shimmer ripples + drifting seasonal cherry petal / maple leaf
  const sh = ((t || 0) * 1.4) % 1.0;
  for (let i = 0; i < 3; i++) {
    const rx = 0.28 + ((i * 0.85 + sh * 0.85) % 2.3);
    const ry = 0.92 + Math.sin(rx * 2.2) * 0.16;
    OK.line(R.pt(rx, ry, 0.56), R.pt(rx + 0.34, ry + 0.04, 0.56), 'rgba(255,255,255,0.68)', 1.3);
  }
  const lx = 0.4 + sh * 2.1;
  const [px, py] = R.pt(lx, 0.95 + Math.sin(lx * 2.2) * 0.16, 0.68);
  const pc = o.season === 'autumn' ? '#dc2626' : o.season === 'winter' ? '#e2e8f0' : '#f9a8d4';
  K.ell(px, py, 2.4, 1.5, pc);
  // Smooth organic mossy river stones & purple Shōbu water iris tufts (back -> front!)
  zenRock(K, R, 0.52, 0.3, 0.4, 5.2, 3.0, 4.6, o);
  zenRock(K, R, 1.62, 0.22, 0.4, 6.2, 3.4, 5.8, o);
  zenRock(K, R, 2.55, 0.42, 0.4, 4.8, 2.8, 4.2, o);
  // Water iris reeds + purple blooms on bank
  [[0.95, 0.26], [2.25, 1.56]].forEach(([ix, iy]) => {
    OK.line(R.pt(ix, iy, 0.4), R.pt(ix - 0.08, iy, 6.2), '#15803d', 1.4);
    OK.line(R.pt(ix, iy, 0.4), R.pt(ix + 0.1, iy, 7.2), '#22c55e', 1.4);
    if (o.season !== 'winter') {
      const [fx, fy] = R.pt(ix + 0.06, iy, 7.4);
      K.ell(fx, fy, 2.0, 1.6, '#a855f7');
    }
  });
  zenRock(K, R, 0.65, 1.62, 0.4, 5.4, 3.0, 4.4, o);
  zenRock(K, R, 1.92, 1.56, 0.4, 5.8, 3.2, 5.2, o);
};

// 23. Karesansui / Shirasu (白砂・枯山水) — Borderless raked Zen wave pattern + emerald moss & Sanzon-seki peaks
F.shindenKaresansui = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, 's', 3, 3, 3, 3, false);
  const sand = o.snow > 0.45 ? '#eef4fb' : '#ede7db';
  // Borderless soft Shirasu raked gravel sheet that blends seamlessly onto the Nan-tei gravel courtyard
  R.poly([[0.15, 0.08, 0.2], [2.85, 0.08, 0.2], [2.92, 2.85, 0.2], [0.08, 2.92, 0.2]], sand);
  for (let gy = 0.32; gy < 2.76; gy += 0.24) {
    OK.line(R.pt(0.18, gy, 0.32), R.pt(2.82, gy, 0.32), '#cfc7b8', 0.9);
  }
  const [cx, cy] = R.pt(1.5, 1.48, 0.42);
  K.ell(cx, cy, 24, 12.5, 'rgba(170,164,150,0.48)');
  K.ell(cx, cy, 20, 10.5, sand);
  K.ell(cx, cy, 16, 8.2, 'rgba(170,164,150,0.48)');
  if (o.snow < 0.45) {
    K.ell(cx, cy, 13.5, 7.0, '#2e6b38');
    K.ell(cx - 1.5, cy - 0.8, 10.5, 5.2, '#41964c');
  }
  zenRock(K, R, 1.38, 1.24, 0.55, 7.8, 4.4, 10.8, o, false);
  zenRock(K, R, 1.84, 1.52, 0.55, 5.8, 3.4, 6.6, o, false);
  zenRock(K, R, 1.1, 1.66, 0.55, 4.8, 2.8, 5.0, o, false);
};

// 24. Ukon-no-Tachibana (右近の橘) — Imperial courtyard evergreen citrus tree with golden Tachibana oranges
F.shindenTachibana = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, 's', 1, 1, 1, 1, false);
  const [bx, by] = R.pt(0.5, 0.5, 0.3);
  K.ell(bx, by, 10.5, 5.5, o.snow > 0.45 ? '#cbd5e1' : '#3f7d44');
  R.box(0.38, 0.38, 0.24, 0.24, 0.3, 13.5, '#5c3a22', '#4a2e1a', '#382112');
  const c1 = snowCap(o, '#15803d'),
    c2 = snowCap(o, '#166534'),
    c3 = snowCap(o, '#14532d');
  shrub(K, R, 0.26, 0.56, 17.5, 8.8, c1, c2, c3);
  shrub(K, R, 0.74, 0.44, 18.2, 8.4, c1, c2, c3);
  shrub(K, R, 0.5, 0.5, 22.5, 10.2, snowCap(o, '#22c55e'), c1, c2);
  // Bright golden-orange Tachibana citrus fruits nestled in the evergreen crown
  [
    [0.24, 0.62, 18.2], [0.42, 0.68, 21.0], [0.64, 0.64, 19.4],
    [0.74, 0.46, 22.8], [0.5, 0.48, 26.2], [0.32, 0.42, 23.4], [0.58, 0.54, 24.0],
  ].forEach(([fx, fy, fz]) => {
    const [px, py] = R.pt(fx, fy, fz);
    K.ell(px, py, 2.2, 2.0, '#f97316');
    K.rect(px - 0.8, py - 1.1, 1.3, 1.1, '#fde047');
  });
};

// 25. Tsuijibei L-Corner (築地塀の角) — 2x2 90-degree mitered earthen wall & Kawara tile roof corner (4-way rot)
F.shindenTsuijibeiCorner = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir || 's', 2, 2, 2, 2, false);
  // Arm 1 along +x (y: 0.22..0.78, x: 0.22..2.0) & Arm 2 along +y (x: 0.22..0.78, y: 0.22..2.0)
  R.box(0.22, 0.22, 1.78, 0.56, 0, 4.6, '#94a3b8', '#64748b', '#475569');
  R.box(0.22, 0.78, 0.56, 1.22, 0, 4.6, '#94a3b8', '#64748b', '#475569');
  R.box(0.28, 0.28, 1.72, 0.44, 4.6, 22.8, '#f2e8d0', '#dfd2b5', '#c7b898');
  R.box(0.28, 0.72, 0.44, 1.28, 4.6, 22.8, '#f2e8d0', '#dfd2b5', '#c7b898');
  [7.8, 11.4, 15.0, 18.6].forEach(sz => {
    OK.line(R.pt(0.72, 0.725, sz), R.pt(1.98, 0.725, sz), '#b59f7a', 0.9);
    OK.line(R.pt(0.725, 0.72, sz), R.pt(0.725, 1.98, sz), '#b59f7a', 0.9);
  });
  R.box(0.68, 0.68, 0.1, 0.1, 4.6, 22.6, '#5c3a22');
  tileRoof(R, OK, 0.1, 0.1, 1.9, 0.8, 22.4, 30.0, '#3b4252', '#2e3440', '#1e293b', o);
  tileRoof(R, OK, 0.1, 0.9, 0.8, 1.1, 22.4, 30.0, '#3b4252', '#2e3440', '#1e293b', o);
  const [cx, cy] = R.pt(0.5, 0.5, 30.6);
  K.ell(cx, cy, 2.2, 2.0, GOLD);
};

// 26. Chūmon-rō (中門廊) — 2x3 North-South covered corridor with Renji-mado lattice, Kōran rail & Hiwadabuki roof
F.shindenChumonRo = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 2, 3, 2, 3, false);
  [[0.18, 0.14], [1.66, 0.14], [0.18, 2.68], [1.66, 2.68]].forEach(([px, py]) =>
    R.box(px, py, 0.18, 0.18, 0, 4.6, '#64748b', '#475569', '#334155'),
  );
  plankDeck(R, OK, 0.14, 0.0, 1.72, 3.0, 4.4, 6.0, HINOKI, o);
  // Outer west side: Heian plaster wainscot + vertical Renji-mado wooden lattice window
  R.box(0.16, 0.04, 0.12, 2.92, 6.0, 15.0, '#f2e8d0', '#dfd2b5');
  for (let ly = 0.3; ly < 2.8; ly += 0.34) R.box(0.18, ly, 0.08, 0.08, 15.0, 26.5, '#5c3a22');
  // Vermilion structural columns along both flanks
  [0.14, 1.44, 2.74].forEach(py => {
    R.box(0.16, py, 0.14, 0.14, 6.0, 31.2, VERM, shade(VERM, -22));
    R.box(1.68, py, 0.14, 0.14, 6.0, 31.2, VERM, shade(VERM, -22));
  });
  // Open courtyard-facing vermilion Kōran railing + Giboshi finials + hanging lantern
  R.box(1.7, 0.0, 0.1, 3.0, 10.6, 11.8, VERM);
  R.box(1.7, 0.0, 0.1, 3.0, 13.4, 14.6, VERM);
  [0.18, 1.5, 2.82].forEach(py => giboshi(K, R, 1.75, py, 15.4));
  lantern(K, R, 1.0, 1.5, 26.8, '#fbbf24', o.night, 22);
  pagodaRoof(R, OK, 0.08, 0.0, 1.84, 3.0, 30.8, 42.5, BARK_F, BARK_B, o);
};

// 27. Yarimizu Bend (遣水・曲) — 2x2 90-degree garden stream curve (4-way rot) with mossy stones & water iris
F.shindenYarimizuTurn = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir || 's', 2, 2, 2, 2, false);
  const bank = o.snow > 0.45 ? '#e2e8f0' : '#d6cfc2';
  const shal = o.snow > 0.45 ? '#bae6fd' : '#38bdf8';
  const deep = o.snow > 0.45 ? '#7dd3fc' : '#0284c7';
  // L-shaped pebble bank -> turquoise shallows -> cerulean deep bend (North edge -> East edge)
  R.poly(
    [[0.28, 0.0, 0.3], [1.72, 0.0, 0.3], [1.72, 0.32, 0.3], [2.0, 0.32, 0.3], [2.0, 1.72, 0.3], [0.28, 1.72, 0.3]],
    bank,
  );
  R.poly(
    [[0.42, 0.0, 0.4], [1.56, 0.0, 0.4], [1.56, 0.46, 0.4], [2.0, 0.46, 0.4], [2.0, 1.56, 0.4], [0.42, 1.56, 0.4]],
    shal,
  );
  R.poly(
    [
      [0.64, 0.0, 0.48], [1.34, 0.0, 0.48], [1.34, 0.68, 0.48],
      [2.0, 0.68, 0.48], [2.0, 1.34, 0.48], [0.64, 1.34, 0.48],
    ],
    deep,
  );
  const sh = ((t || 0) * 1.4) % 1.0;
  OK.line(R.pt(0.98, 0.2 + sh * 0.6, 0.56), R.pt(0.98, 0.5 + sh * 0.6, 0.56), 'rgba(255,255,255,0.68)', 1.2);
  OK.line(R.pt(1.0 + sh * 0.6, 1.0, 0.56), R.pt(1.3 + sh * 0.6, 1.0, 0.56), 'rgba(255,255,255,0.68)', 1.2);
  zenRock(K, R, 0.32, 1.62, 0.4, 5.2, 3.0, 4.6, o);
  zenRock(K, R, 1.68, 0.32, 0.4, 4.8, 2.8, 4.2, o);
  if (o.season !== 'winter') {
    const [fx, fy] = R.pt(0.45, 1.4, 6.2);
    OK.line(R.pt(0.42, 1.42, 0.4), R.pt(0.45, 1.4, 6.0), '#15803d', 1.4);
    K.ell(fx, fy, 2.0, 1.6, '#a855f7');
  }
};

// 28. Shirasu Zen Boulder (白洲の庭石) — 2x2 borderless mossy Sanzon-seki rock island for the Nan-tei courtyard
F.shindenShirasuRock = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 2, 2, 2, 2, false);
  const [cx, cy] = R.pt(1.0, 1.0, 0.32);
  K.ell(cx, cy, 17, 9.0, 'rgba(170,164,150,0.45)');
  OK.ell(cx, cy, 13.5, 7.2, o.snow > 0.45 ? '#eef4fb' : '#ede7db');
  if (o.snow < 0.45) {
    OK.ell(cx, cy, 10.5, 5.6, '#2e6b38');
    OK.ell(cx - 1.2, cy - 0.6, 8.0, 4.0, '#41964c');
  }
  // (OK, not K: the night tone reaches the boulders as it does every other outdoor piece)
  zenRock(OK, R, 0.92, 0.86, 0.4, 6.8, 3.8, 9.6, o, false);
  zenRock(OK, R, 1.32, 1.12, 0.4, 4.8, 2.8, 5.6, o, false);
};

const DIRS4 = ['s', 'e', 'n', 'w'];
const SG_O = { dir: 's', night: false, snow: 0, season: 'summer', christmas: false, C: null };
// (as registerPlace sets its pieces' options: the scene's colour C, so night and snow tone them as the page does)
function registerGarden4(id, fn) {
  ItemPaint.register(id, (K, inst, t, st) => {
    SG_O.dir = DIRS4[ItemPaint.rotOf(inst, Catalog.get(id)) & 3];
    SG_O.night = Light.night(st.df);
    SG_O.snow = st.snow || 0;
    SG_O.season = st.season || 'summer';
    SG_O.christmas = !!(
      st.look &&
      ((st.look.event && st.look.event.key === 'christmas') || (st.look.extras && st.look.extras.size > 0))
    );
    SG_O.C = K.C || null;
    fn(K.kit, t, SG_O);
  });
}

registerPlace('shinden.watadono', F.shindenWatadono, true);
registerPlace('shinden.tsuijibei', F.shindenTsuijibei, true);
registerPlace('shinden.taikobashi', F.shindenTaikobashi, true);
registerPlace('shinden.yarimizu', F.shindenYarimizu, true);
registerPlace('shinden.karesansui', F.shindenKaresansui, false);
registerPlace('shinden.tachibana', F.shindenTachibana, false);
registerPlace('shinden.chumon-ro', F.shindenChumonRo, true);
registerPlace('shinden.shirasu-rock', F.shindenShirasuRock, true);
registerGarden4('shinden.tsuijibei-corner', F.shindenTsuijibeiCorner);
registerGarden4('shinden.yarimizu-turn', F.shindenYarimizuTurn);
