// Places Wave 1 v2 — Resort Pool Club (9x8, z=52) & Outdoor Amphitheater (8x8, z=56).
// Scaled to 21z standing Agent with walkable sun deck & terraced seating plaza.
import { F, shade } from './decor-kit.js';
import { fitTurn } from './decor-room.js';
import { outdoorKit, softGlow } from './decor-garden.js';
import {
  W_T, W_L, W_R, W_D, snowCap, paverPad, plankDeck, tileRoof, groundPool, shrub, signText, registerPlace,
} from './decor-places-kit.js';

F.placeResortPool = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 9, 8, 9, 8, false);
  // Warm travertine stone resort deck (9x8)
  paverPad(R, 9, 8, '#ebe2ce', '#dfd3ba', '#b8a88a', o, 0.5);
  // Recessed mosaic-tiled turquoise swimming pool (x: 0.55..5.85, y: 0.55..6.35)
  R.box(0.55, 0.55, 5.3, 5.8, 1.4, 2.4, '#f8fafc', '#cbd5e1', '#94a3b8');
  R.box(0.8, 0.8, 4.8, 5.3, 1.6, 2.15, o.night ? '#0284c7' : '#0ea5e9');
  R.box(1.05, 1.05, 4.3, 4.8, 1.9, 2.25, o.night ? '#0ea5e9' : '#22d3ee');
  // Submerged white swim-lane dividers + corner steps
  [2.25, 3.85].forEach(lx => {
    OK.line(R.pt(lx, 1.25, 2.3), R.pt(lx, 5.65, 2.3), 'rgba(255,255,255,0.34)', 1.4);
  });
  R.box(0.85, 5.25, 1.1, 0.8, 1.9, 2.35, '#bae6fd');
  // Animated water caustics shimmer
  const sh = Math.sin((t || 0) * 2.6) * 0.25;
  for (let i = 0; i < 5; i++) {
    const sy = 1.4 + i * 1.02 + sh;
    OK.line(R.pt(1.25, sy, 2.35), R.pt(5.1, sy, 2.35), 'rgba(255,255,255,0.44)', 1.5);
  }
  // Bobbing pink flamingo float + colorful beach ball
  const bob = Math.sin((t || 0) * 2.6) * 0.16;
  const [fx, fy] = R.pt(3.1 + bob, 3.25, 3.6);
  K.ell(fx, fy, 7.2, 4.8, '#f472b6');
  K.ell(fx, fy, 2.8, 1.8, '#06b6d4');
  K.rect(fx + 4.2, fy - 7.0, 2.6, 7.0, '#ec4899');
  K.rect(fx + 5.8, fy - 7.0, 2.8, 2.2, '#1e293b');
  const [bx, by] = R.pt(4.55 - bob, 4.65, 3.4);
  K.ell(bx, by, 3.6, 3.6, '#facc15');
  K.ell(bx - 1, by - 1, 1.8, 1.8, '#ef4444');
  // Stainless steel pool ladder on east rim
  OK.line(R.pt(5.25, 5.05, 2.3), R.pt(5.78, 5.05, 8.2), '#e2e8f0', 2.0);
  OK.line(R.pt(5.25, 5.65, 2.3), R.pt(5.78, 5.65, 8.2), '#e2e8f0', 2.0);
  // Grand Tropical Tiki Pool-Bar Cabana (x: 6.2..8.75, y: 0.45..3.55, z: 1.4..47)
  plankDeck(R, OK, 6.22, 0.45, 2.52, 3.1, 1.4, 3.2, W_T, o);
  [[6.32, 0.55], [8.55, 0.55], [6.32, 3.35], [8.55, 3.35]].forEach(([px, py]) => {
    R.box(px, py, 0.18, 0.18, 3.2, 32.5, W_L, W_R, W_D);
  });
  R.box(6.35, 0.85, 2.2, 0.72, 3.2, 13.8, '#a16207', '#854d0e', '#713f12');
  R.box(6.28, 0.8, 2.34, 0.82, 13.8, 15.2, '#deb887', W_T, W_L);
  // Tropical cocktails & bar blender on counter
  [[6.65, '#fb7185'], [7.15, '#facc15'], [7.65, '#34d399'], [8.15, '#38bdf8']].forEach(([cx, col]) => {
    R.box(cx, 1.05, 0.22, 0.22, 15.2, 18.2, col);
  });
  // Layered palm-thatch pitched cabana roof (z=32..47.5)
  tileRoof(R, OK, 6.02, 0.26, 2.9, 3.48, 32.0, 47.2, '#d4a359', '#b8863d', '#92400e', o);
  signText(K, R, 7.45, 3.55, 33.5, 'BAR', '#fef08a');
  // 3 Resort sun loungers with rolled towels + 2 striped beach parasols
  [4.15, 5.35, 6.55].forEach((ly, i) => {
    R.box(6.45, ly, 2.15, 0.82, 1.4, 5.2, '#f8fafc', '#e2e8f0', '#cbd5e1');
    R.box(6.55, ly + 0.1, 0.62, 0.62, 5.2, 8.6, i % 2 ? '#fb7185' : '#38bdf8');
    R.box(8.15, ly + 0.15, 0.34, 0.52, 5.2, 6.4, '#fef3c7');
  });
  // Striped beach umbrella between loungers
  R.box(7.45, 4.98, 0.12, 0.12, 1.4, 29.5, '#cbd5e1');
  const [ux, uy] = R.pt(7.51, 5.04, 30.8);
  K.ell(ux, uy, 16, 9.6, '#f97316');
  K.ell(ux, uy - 1.2, 10.2, 6.2, '#fef3c7');
  // Potted tropical fan palms on front-left & back-right corners
  [[0.65, 6.95], [8.15, 7.25]].forEach(([px, py]) => {
    R.box(px, py, 0.56, 0.56, 1.4, 6.8, '#b85d38', '#964829', '#75361d');
    shrub(K, R, px + 0.28, py + 0.28, 12.2, 8.5, '#4ade80', '#22c55e', '#15803d');
  });
  // Night underwater cyan pool lights + warm cabana glow
  if (o.night) {
    const [p1, p2, cb] = [R.pt(3.2, 2.3, 2.5), R.pt(3.2, 4.7, 2.5), R.pt(7.45, 2.0, 22)];
    softGlow(K, p1[0], p1[1], 36, '#38bdf8', 0.38);
    softGlow(K, p2[0], p2[1], 36, '#38bdf8', 0.38);
    softGlow(K, cb[0], cb[1], 32, '#ffd166', 0.38);
    groundPool(K, R, 7.4, 4.8, 30, 16, '#ffd166', 0.22);
  }
};

F.placeAmphitheater = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 8, 8, 8, 8, false);
  // Stone acoustic plaza (8x8)
  paverPad(R, 8, 8, '#a8a29e', '#948e8a', '#6b6662', o, 0.5);
  // Grand raised slatted-oak concert stage (x: 0.45..7.55, y: 0.35..3.05, z: 1.4..8.4)
  plankDeck(R, OK, 0.45, 0.35, 7.1, 2.7, 1.4, 8.4, W_T, o);
  // Front stage entry steps
  R.box(0.55, 3.05, 1.1, 0.45, 1.4, 5.2, W_L, W_R, W_D);
  R.box(6.35, 3.05, 1.1, 0.45, 1.4, 5.2, W_L, W_R, W_D);
  // Steel concert lighting truss rig (z=8.4..52) + overhead spotlights
  [0.65, 7.15].forEach(tx => {
    R.box(tx, 0.52, 0.22, 0.22, 8.4, 51.5, '#475569', '#334155', '#1e293b');
  });
  R.box(0.65, 0.5, 6.72, 0.26, 49.5, 52.2, '#334155', '#1e293b', '#0f172a');
  const ph = Math.floor((t || 0) * 3);
  [1.45, 2.65, 3.85, 5.05, 6.25].forEach((lx, i) => {
    const col = ['#38bdf8', '#f472b6', '#fbbf24', '#34d399', '#a78bfa'][(i + ph) % 5];
    R.box(lx, 0.62, 0.26, 0.24, 47.6, 49.6, col);
    if (o.night && i % 2 === 0) {
      const [sx, sy] = R.pt(lx + 0.13, 0.74, 48);
      softGlow(K, sx, sy, 22, col, 0.36);
    }
  });
  // Giant cinema / live equalizer LED backdrop screen (z=14..46.5)
  R.box(1.05, 0.56, 5.9, 0.3, 13.8, 47.2, '#0f172a', '#1e293b', '#020617');
  R.faceL(1.24, 6.76, 0.88, 15.2, 45.6, o.night ? '#1e1b4b' : '#312e81');
  for (let i = 0; i < 8; i++) {
    const h = 6 + ((ph * 3 + i * 5) % 10) * 2.2;
    const col = ['#38bdf8', '#f472b6', '#fbbf24', '#34d399', '#a78bfa', '#fb7185'][(i + ph) % 6];
    R.faceL(1.48 + i * 0.64, 1.98 + i * 0.64, 0.9, 16.2, 16.2 + h, col);
  }
  // Dual stacked PA speaker towers + stage monitors + mic stand + keyboard + acoustic guitar
  [0.72, 6.62].forEach(sx => {
    R.box(sx, 1.65, 0.62, 0.65, 8.4, 21.5, '#1e293b', '#0f172a', '#020617');
    R.faceL(sx + 0.12, sx + 0.5, 2.31, 10.5, 14.5, '#334155');
    R.faceL(sx + 0.12, sx + 0.5, 2.31, 16.2, 19.8, '#334155');
  });
  // Keyboard stand, mic stand & acoustic guitar
  R.box(2.05, 1.65, 1.15, 0.42, 14.5, 16.0, '#1e293b');
  R.box(2.12, 1.72, 1.0, 0.28, 16.0, 16.6, '#f8fafc');
  R.box(2.15, 1.75, 0.1, 0.1, 8.4, 14.5, '#475569');
  R.box(3.0, 1.75, 0.1, 0.1, 8.4, 14.5, '#475569');
  OK.line(R.pt(4.0, 2.1, 8.4), R.pt(4.0, 2.1, 20.5), '#cbd5e1', 1.6);
  R.box(5.05, 1.75, 0.48, 0.3, 8.4, 15.2, '#d97706', '#b45309', '#92400e');
  // 3 stepped timber amphitheater seating tiers with slatted benches
  [
    [0.75, 3.85, 6.5, 6.2],
    [0.55, 5.05, 6.9, 7.6],
    [0.35, 6.25, 7.3, 9.0],
  ].forEach(([bx, by, bw, bz]) => {
    R.box(bx, by, bw, 0.78, 1.4, bz, W_T, W_L, W_R);
    OK.line(R.pt(bx + 0.08, by + 0.38, bz + 0.1), R.pt(bx + bw - 0.08, by + 0.38, bz + 0.1), W_D, 0.9);
  });
  // 4 plush colorful beanbags along front seating row
  [[1.35, 7.35, '#ef4444'], [3.1, 7.4, '#38bdf8'], [4.85, 7.4, '#f59e0b'], [6.6, 7.35, '#10b981']].forEach(
    ([bx, by, col]) => {
      const [px, py] = R.pt(bx, by, 4.2);
      K.ell(px, py, 7.5, 4.8, col);
      K.ell(px - 1.5, py - 1.2, 4.2, 2.4, shade(col, 24));
    },
  );
  // Night projector beam & stage spotlight glow
  if (o.night) {
    const [sx, sy] = R.pt(4.0, 1.2, 30);
    softGlow(K, sx, sy, 44, '#818cf8', 0.4);
    OK.line(R.pt(4.0, 7.2, 10), R.pt(4.0, 1.0, 30), 'rgba(196,181,253,0.22)', 13);
    groundPool(K, R, 4.0, 5.0, 46, 22, '#a78bfa', 0.2);
  }
};

registerPlace('place.resort-pool', F.placeResortPool, true);
registerPlace('place.amphitheater', F.placeAmphitheater, true);
