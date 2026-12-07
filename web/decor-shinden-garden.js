// Shinden-zukuri Outdoor Jōdo Garden Architecture v2 (5 museum-grade modular pieces):
// shinden.watadono (3x2), shinden.tsuijibei (3x1), shinden.taikobashi (3x2),
// shinden.yarimizu (3x2), shinden.karesansui (3x3).
import { F, shade } from './decor-kit.js';
import { fitTurn } from './decor-room.js';
import { outdoorKit, softGlow } from './decor-garden.js';
import { snowCap, plankDeck, tileRoof, pagodaRoof, lantern, registerPlace } from './decor-places-kit.js';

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
  plankDeck(R, OK, 0.04, 0.14, 2.92, 1.72, 4.4, 6.0, HINOKI, o);
  // Back vermilion Kōran two-tier railing & columns FIRST
  [0.18, 1.44, 2.7].forEach(px => {
    R.box(px - 0.02, 0.16, 0.18, 0.18, 6.0, 7.6, '#1e293b');
    R.box(px, 0.18, 0.14, 0.14, 7.6, 31.2, VERM, shade(VERM, -22));
  });
  R.box(0.08, 0.18, 2.84, 0.09, 10.6, 11.8, VERM);
  R.box(0.08, 0.18, 2.84, 0.09, 13.4, 14.6, VERM);
  // Front vermilion columns + two-tier Kōran railing + balusters + Giboshi finials
  [0.18, 1.44, 2.7].forEach(px => {
    R.box(px - 0.02, 1.66, 0.18, 0.18, 6.0, 7.6, '#1e293b');
    R.box(px, 1.68, 0.14, 0.14, 7.6, 31.2, VERM, shade(VERM, -22));
  });
  R.box(0.08, 1.72, 2.84, 0.09, 10.6, 11.8, VERM);
  R.box(0.08, 1.72, 2.84, 0.09, 13.4, 14.6, VERM);
  [0.82, 2.08].forEach(bx => R.box(bx, 1.72, 0.08, 0.08, 6.0, 14.2, VERM));
  lantern(K, R, 1.5, 1.0, 26.8, '#fbbf24', o.night, 22);
  // Sweeping upturned Hiwadabuki cypress-bark roof
  pagodaRoof(R, OK, 0.05, 0.08, 2.9, 1.84, 30.8, 42.5, BARK_F, BARK_B, o);
};

// 20. Tsuijibei (築地塀) — Rammed-earth Heian wall with 5 Jōgisen stripes, timber pilasters & Kawara tiles
F.shindenTsuijibei = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 3, 1, 3, 1, false);
  R.box(0.02, 0.22, 2.96, 0.56, 0, 4.6, '#94a3b8', '#64748b', '#475569');
  R.box(0.08, 0.28, 2.84, 0.44, 4.6, 22.8, '#f2e8d0', '#dfd2b5', '#c7b898');
  // 5 iconic Heian horizontal Jōgisen status stripes + exposed dark timber pilasters
  [7.8, 10.6, 13.4, 16.2, 19.0].forEach(sz => {
    OK.line(R.pt(0.1, 0.725, sz), R.pt(2.9, 0.725, sz), '#b59f7a', 0.9);
  });
  [0.12, 1.46, 2.78].forEach(px => R.box(px, 0.68, 0.1, 0.07, 4.6, 22.6, '#5c3a22'));
  tileRoof(R, OK, 0, 0.1, 3.0, 0.8, 22.4, 30.0, '#3b4252', '#2e3440', '#1e293b', o);
  // Round white Nokimarugawara eave end-tiles along front eave
  for (let tx = 0.22; tx < 2.85; tx += 0.34) {
    const [ex, ey] = R.pt(tx, 0.9, 22.2);
    K.ell(ex, ey, 1.5, 1.5, '#cbd5e1');
  }
};

// 21. Taikobashi (太鼓橋) — Steeply arched vermilion drum bridge with curved balusters & onion Giboshi finials
F.shindenTaikobashi = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 3, 2, 3, 2, false);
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

// 23. Karesansui / Shirasu (白砂・枯山水) — Weathered timber border, raked wave gravel, emerald moss & sculpted Zen peaks
F.shindenKaresansui = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, 's', 3, 3, 3, 3, false);
  // Dark weathered cypress garden curb + luminous white Shirasu raked gravel
  R.box(0.02, 0.02, 2.96, 2.96, 0, 1.0, '#6b4e2e', '#523a20', '#3d2a16');
  R.box(0.14, 0.14, 2.72, 2.72, 0.9, 1.15, o.snow > 0.45 ? '#eef4fb' : '#f1ede4');
  // Alternating fine raked sand wave ridges
  for (let gy = 0.34; gy < 2.74; gy += 0.22) {
    OK.line(R.pt(0.2, gy, 1.22), R.pt(2.8, gy, 1.22), '#d5cfc2', 0.9);
  }
  // Concentric ripple rings around the central mossy Zen rock island
  const [cx, cy] = R.pt(1.5, 1.48, 1.26);
  K.ell(cx, cy, 24, 12.5, 'rgba(180,174,160,0.45)');
  K.ell(cx, cy, 20, 10.5, o.snow > 0.45 ? '#eef4fb' : '#f1ede4');
  K.ell(cx, cy, 16, 8.2, 'rgba(180,174,160,0.45)');
  // Plush multi-layered emerald moss island + 3 sculpted jagged Zen mountain rocks!
  if (o.snow < 0.45) {
    K.ell(cx, cy, 13.5, 7.0, '#2e6b38');
    K.ell(cx - 1.5, cy - 0.8, 10.5, 5.2, '#41964c');
  }
  zenRock(K, R, 1.38, 1.24, 1.3, 7.5, 4.2, 10.5, o, false);
  zenRock(K, R, 1.82, 1.52, 1.3, 5.6, 3.4, 6.4, o, false);
  zenRock(K, R, 1.12, 1.66, 1.3, 4.6, 2.8, 4.8, o, false);
};

registerPlace('shinden.watadono', F.shindenWatadono, true);
registerPlace('shinden.tsuijibei', F.shindenTsuijibei, true);
registerPlace('shinden.taikobashi', F.shindenTaikobashi, true);
registerPlace('shinden.yarimizu', F.shindenYarimizu, true);
registerPlace('shinden.karesansui', F.shindenKaresansui, false);
