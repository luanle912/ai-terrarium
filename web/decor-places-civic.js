// Places Wave 1 v2 — Pagoda Temple Complex (8x9, z=76) & Championship Tennis Court (10x7, z=48).
// Scaled to 21z standing Agent with walkable temple courtyard & player sideline.
import { F, shade } from './decor-kit.js';
import { fitTurn } from './decor-room.js';
import { outdoorKit, softGlow } from './decor-garden.js';
import {
  W_T, W_L, W_R, snowCap, paverPad, pagodaRoof, tileRoof, lantern, groundPool, shrub, signText, registerPlace,
} from './decor-places-kit.js';

F.placePagodaComplex = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, 's', 8, 9, 8, 9, false);
  // Checkerboard temple flagstone courtyard + central ceremonial red-stone runner
  paverPad(R, 8, 9, '#d0c8ba', '#bfb6a6', '#8f8678', o, 0.5);
  R.box(2.95, 0.35, 2.1, 8.3, 1.4, 1.75, o.snow > 0.45 ? '#e2e8f0' : '#b85d4b');
  // Carved stone steps + grand raised sanctuary plinth (x: 0.85..7.15, y: 0.45..4.45, z: 1.4..8.2)
  R.box(0.85, 0.45, 6.3, 4.0, 1.4, 8.2, '#cbd5e1', '#94a3b8', '#64748b');
  R.box(2.85, 4.45, 2.3, 0.65, 1.4, 5.2, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.box(3.05, 4.95, 1.9, 0.45, 1.4, 3.0, '#e2e8f0', '#cbd5e1', '#94a3b8');
  // Tier 1 majestic vermilion Pagoda Sanctuary Hall (z=8.2..33.5)
  R.box(1.3, 0.88, 5.4, 3.2, 8.2, 33.2, '#b91c1c', '#991b1b', '#7f1d1d');
  // Lacquered vermilion portico columns along front facade
  [1.42, 2.55, 5.25, 6.42].forEach(cx => {
    R.box(cx, 4.02, 0.22, 0.22, 8.2, 33.2, '#dc2626', '#b91c1c', '#991b1b');
    R.box(cx - 0.04, 3.98, 0.3, 0.3, 8.2, 10.4, '#cbd5e1', '#94a3b8', '#64748b');
  });
  // Ornate golden sanctuary doorway + red bracket beam trim
  R.faceL(3.12, 4.88, 4.1, 8.2, 27.5, '#1e293b');
  R.faceL(3.28, 4.72, 4.12, 9.6, 26.2, o.night ? '#fde047' : '#d97706');
  R.faceL(3.96, 4.04, 4.14, 9.6, 26.2, '#78350f');
  // Flanking lattice temple windows
  [1.82, 5.56].forEach(wx => {
    R.faceL(wx, wx + 0.62, 4.1, 15.2, 24.5, o.night ? '#fef08a' : '#451a03');
  });
  // Sweeping Tier 1 curved pagoda roof (z=32..46)
  pagodaRoof(R, OK, 1.0, 0.62, 6.0, 3.65, 31.8, 45.8, '#334155', '#1e293b', o);
  // Tier 2 upper pavilion (z=44..59) + Tier 2 curved pagoda roof (z=57.5..68.5)
  R.box(2.15, 1.45, 3.7, 2.1, 44.5, 58.2, '#dc2626', '#b91c1c', '#991b1b');
  R.faceL(3.45, 4.55, 3.57, 46.5, 55.5, o.night ? '#fef08a' : '#f59e0b');
  pagodaRoof(R, OK, 1.88, 1.2, 4.24, 2.6, 57.2, 68.5, '#334155', '#1e293b', o);
  // Towering golden lotus spire finial (z=68.5..76.5)
  OK.line(R.pt(4.0, 2.5, 68.2), R.pt(4.0, 2.5, 76.2), '#fbbf24', 2.8);
  [70.2, 72.6, 75.8].forEach((fz, i) => {
    const [fx, fy] = R.pt(4.0, 2.5, fz);
    K.ell(fx, fy, 3.4 - i * 0.6, 2.4 - i * 0.3, i === 2 ? '#fef08a' : '#f59e0b');
  });
  // Ornate bronze incense cauldron in center courtyard (x: 3.55..4.45, y: 5.85..6.75) + animated smoke
  R.box(3.52, 5.85, 0.96, 0.96, 1.4, 6.8, '#94a3b8', '#64748b', '#475569');
  R.box(3.62, 5.95, 0.76, 0.76, 6.8, 11.2, '#b45309', '#92400e', '#78350f');
  R.box(3.72, 6.05, 0.56, 0.56, 11.0, 11.6, '#d6d3d1');
  const sm = (t || 0) * 1.8;
  for (let i = 0; i < 4; i++) {
    const lift = (sm + i * 0.42) % 1.45;
    const [sx, sy] = R.pt(4.0 + Math.sin(sm + i) * 0.18, 6.33, 12.6 + lift * 11.5);
    K.ell(sx, sy, 2.8 + lift * 1.3, 2.0 + lift * 0.5, 'rgba(226,232,240,0.52)');
  }
  // Front 3-bay Tam Quan ceremonial temple gate (y=7.95, z=0..29) + twin red silk lanterns
  [2.15, 5.55].forEach(gx => {
    R.box(gx, 7.95, 0.3, 0.3, 1.4, 24.5, '#b91c1c', '#991b1b', '#7f1d1d');
    lantern(K, R, gx + 0.15, 8.28, 18.5, '#ef4444', o.night, 22);
  });
  tileRoof(R, OK, 1.85, 7.72, 4.3, 0.82, 23.8, 29.8, '#334155', '#1e293b', '#fbbf24', o);
  // Courtyard flowering tree (sakura / autumn / Xmas) + stone lantern
  R.box(1.05, 6.05, 0.32, 0.32, 1.4, 18.2, '#5c3a22', '#4a2e1a', '#382112');
  const lc =
    o.season === 'spring' ? '#f9a8d4' : o.season === 'autumn' ? '#ea580c' : o.christmas ? '#ff5a5f' : '#2e8556';
  shrub(K, R, 1.2, 6.2, 24.2, 15, shade(snowCap(o, lc), 22), snowCap(o, lc), shade(snowCap(o, lc), -24));
  R.box(6.55, 6.15, 0.5, 0.5, 1.4, 10.2, '#94a3b8', '#64748b', '#475569');
  R.box(6.62, 6.22, 0.36, 0.36, 10.2, 13.5, o.night ? '#fde68a' : '#cbd5e1');
  if (o.night) {
    const [dx, dy] = R.pt(4.0, 4.2, 18);
    softGlow(K, dx, dy, 36, '#fbbf24', 0.38);
    groundPool(K, R, 4.0, 6.4, 42, 20, '#ffd166', 0.22);
  }
};

F.placeTennisCourt = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 10, 7, 10, 7, false);
  // Championship US-Open green outer surround (10x7) + crisp blue inner hardcourt
  paverPad(R, 10, 7, '#2d6a4f', '#275e45', '#1b4332', o, 1.0);
  R.box(0.85, 0.8, 8.3, 4.8, 1.4, 1.75, o.snow > 0.45 ? '#cbd5e1' : '#2563eb');
  // Crisp white regulation doubles & singles court lines
  const ln = (x0, y0, x1, y1, w = 1.4) => OK.line(R.pt(x0, y0, 1.9), R.pt(x1, y1, 1.9), '#f8fafc', w);
  ln(0.95, 0.9, 9.05, 0.9);
  ln(0.95, 5.5, 9.05, 5.5);
  ln(0.95, 0.9, 0.95, 5.5);
  ln(9.05, 0.9, 9.05, 5.5);
  // Doubles alleys & service boxes
  ln(0.95, 1.52, 9.05, 1.52);
  ln(0.95, 4.88, 9.05, 4.88);
  ln(2.75, 1.52, 2.75, 4.88);
  ln(7.25, 1.52, 7.25, 4.88);
  ln(2.75, 3.2, 7.25, 3.2);
  // Center baseline tick marks
  ln(0.95, 3.2, 1.25, 3.2);
  ln(8.75, 3.2, 9.05, 3.2);
  // Taut regulation center net (x=5.0, z=2.0..10.2) with white top tape & center strap
  R.box(4.94, 0.72, 0.12, 0.12, 1.6, 11.2, '#1e293b');
  R.box(4.94, 5.56, 0.12, 0.12, 1.6, 11.2, '#1e293b');
  R.poly([[5.0, 0.78, 2.2], [5.0, 5.62, 2.2], [5.0, 5.62, 10.2], [5.0, 0.78, 10.2]], 'rgba(241,245,249,0.34)');
  for (let ny = 1.2; ny < 5.5; ny += 0.55) {
    OK.line(R.pt(5.0, ny, 2.2), R.pt(5.0, ny, 10.2), 'rgba(226,232,240,0.45)', 0.8);
  }
  OK.line(R.pt(5.0, 0.78, 10.2), R.pt(5.0, 5.62, 10.2), '#ffffff', 2.2);
  OK.line(R.pt(5.0, 3.2, 2.0), R.pt(5.0, 3.2, 10.2), '#ffffff', 1.6);
  // Tall elevated Umpire Chair (x=4.68, y=0.12, z=1.4..25) with sun canopy & scoreboard
  R.box(4.68, 0.14, 0.64, 0.48, 1.4, 15.8, '#cbd5e1', '#94a3b8', '#64748b');
  R.box(4.74, 0.18, 0.52, 0.42, 15.8, 19.6, '#1d4ed8', '#1e40af', '#1e3a8a');
  R.box(4.62, 0.08, 0.76, 0.58, 23.8, 25.2, '#f8fafc', '#cbd5e1', '#94a3b8');
  // Court-side scoreboard & 2 shaded player benches with water coolers
  R.box(5.55, 0.15, 0.95, 0.24, 1.4, 11.8, '#1e293b', '#0f172a', '#020617');
  signText(K, R, 6.02, 0.4, 8.2, '40-30', '#fef08a');
  [2.55, 6.75].forEach(bx => {
    R.box(bx, 0.16, 1.25, 0.42, 1.4, 6.4, W_T, W_L, W_R);
    R.box(bx + 1.32, 0.2, 0.34, 0.34, 1.4, 5.2, '#f97316', '#ea580c', '#c2410c');
  });
  // Chain-link backstop fencing along ends + 4 towering stadium floodlight masts (z=46)
  [[0.14, 0.14], [9.72, 0.14], [0.14, 6.72], [9.72, 6.72]].forEach(([fx, fy]) => {
    R.box(fx, fy, 0.14, 0.14, 1.4, 42.5, '#475569', '#334155', '#1e293b');
    R.box(fx - 0.14, fy - 0.1, 0.42, 0.34, 42.2, 45.2, o.night ? '#fef9c3' : '#cbd5e1', '#94a3b8', '#64748b');
    if (o.night) {
      const [lx, ly] = R.pt(fx + 0.07, fy + 0.07, 43.8);
      softGlow(K, lx, ly, 34, '#fef08a', 0.38);
    }
  });
  [0.2, 9.8].forEach(ex => {
    [7, 13, 19].forEach(fz => {
      OK.line(R.pt(ex, 0.2, fz), R.pt(ex, 6.8, fz), 'rgba(203,213,225,0.42)', 1.1);
    });
  });
  if (o.night) groundPool(K, R, 5.0, 3.2, 58, 28, '#fef9c3', 0.16);
};

registerPlace('place.pagoda-complex', F.placePagodaComplex, false);
registerPlace('place.tennis-court', F.placeTennisCourt, true);
