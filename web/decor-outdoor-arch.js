// Outdoor Phase 2A — Groups B & C: High-Detail Garden Architecture (8) + Camp & Park Leisure (7).
// True pitched A-frame roofs (glamping-tent, mini-greenhouse, garden-gazebo), curved rose arch, authentic Torii,
// log-ring campfire with seats, gingham picnic scenes, !R.flip occlusion & night softGlow.
import { F, shade } from './decor-kit.js';
import { fitTurn, turn } from './decor-room.js';
import { outdoorKit, softGlow } from './decor-garden.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

const W_T = '#b68657',
  W_L = '#8f653c',
  W_R = '#6e4c2b',
  CREAM = '#efe9dc',
  CREAM_L = '#d8d0c0',
  XMAS = ['#ff5a5f', '#ffd166', '#50fa7b', '#38bdf8'];

F.gardenPergola = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 2.8, 1.8, 3, 2, false);
  // 4 pillars with stone footings + knee braces
  [
    [0.12, 0.12], [2.54, 0.12],
    [0.12, 1.54], [2.54, 1.54],
  ].forEach(([x, y]) => {
    R.box(x - 0.03, y - 0.03, 0.2, 0.2, 0, 3.2, '#94a3b8', '#64748b', '#475569');
    R.box(x, y, 0.14, 0.14, 3.2, 32, W_T, W_L, W_R);
  });
  // Main beams + 7 overhead rafters
  R.box(0.06, 0.08, 2.68, 0.18, 31.5, 34, W_L, W_R, '#4a321d');
  R.box(0.06, 1.52, 2.68, 0.18, 31.5, 34, W_L, W_R, '#4a321d');
  for (let i = 0; i < 7; i++) R.box(0.16 + i * 0.4, 0.08, 0.12, 1.64, 33.8, 35.4, W_T, W_L, W_R);
  // Climbing vines along posts + draping blooms across rafters
  const vine = o.season === 'autumn' ? '#d97706' : o.season === 'winter' ? '#b8cadb' : '#2e8556';
  const bloom = o.season === 'spring' ? '#f9a8d4' : o.christmas ? '#ff5a5f' : '#c4b5fd';
  [12, 20, 28].forEach(z => {
    const [vx, vy] = R.pt(0.18, 1.6, z);
    OK.blob(vx, vy, 3.2, vine, 0.35);
    K.rect(vx - 1, vy - 1, 2, 2, bloom);
  });
  [0.45, 0.95, 1.45, 1.95, 2.4].forEach((x, i) => {
    const [vx, vy] = R.pt(x, 0.3 + (i % 2) * 1.05, 35.6);
    OK.blob(vx, vy, 5.2, i % 2 ? '#3a9155' : vine, 0.65);
    K.rect(vx - 1.2, vy - 1.2, 2.4, 2.4, bloom);
  });
  const ph = Math.floor((t || 0) * 3);
  [0.45, 0.95, 1.45, 1.95, 2.4].forEach((x, i) => {
    const [bx, by] = R.pt(x, 1.62, 30.8 - (i === 2 ? 2.2 : i === 1 || i === 3 ? 1.2 : 0));
    const col = o.christmas ? XMAS[(ph + i) % 4] : '#ffe7a3';
    K.rect(bx - 1.2, by, 2.4, 2.4, col);
    if (o.night && i === 2) softGlow(K, bx, by + 2, 20, col, 0.34);
  });
};

F.roseArch = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.85, 0.56, 2, 1, true);
  // White lattice side posts + arched curved top
  [0.12, 1.6].forEach(x => {
    R.box(x - 0.02, 0.14, 0.16, 0.28, 0, 2.5, '#cbd5e1', '#94a3b8', '#64748b');
    R.box(x, 0.16, 0.12, 0.24, 2.5, 29, '#f8fafc', '#e2e8f0', '#cbd5e1');
  });
  const archPts = [0.18, 0.42, 0.7, 0.96, 1.22, 1.5, 1.66].map((x, i) =>
    R.pt(x, 0.28, 28.5 + [0, 3.8, 6.2, 7.2, 6.2, 3.8, 0][i]),
  );
  for (let i = 0; i < archPts.length - 1; i++) OK.line(archPts[i], archPts[i + 1], '#f8fafc', 3.2);
  const rose = o.christmas ? '#dc2626' : o.season === 'autumn' ? '#fb923c' : '#fb7185';
  // Dense foliage & rose clusters climbing up and over the arch
  archPts.forEach(([rx, ry], i) => {
    OK.blob(rx, ry - 1, 4.4, i % 2 ? '#3a9155' : '#266b43', 0.55);
    K.rect(rx - 2, ry - 2.2, 2.4, 2.4, rose);
    K.rect(rx + 0.5, ry - 0.8, 2, 2, '#fda4af');
  });
  [12, 20].forEach(z => {
    [0.18, 1.66].forEach(x => {
      const [lx, ly] = R.pt(x, 0.32, z);
      OK.blob(lx, ly, 3.2, '#2e8556', 0.3);
      K.rect(lx - 1, ly - 1, 2.2, 2.2, rose);
    });
  });
  if (o.christmas) {
    const [wx, wy] = R.pt(0.92, 0.32, 32);
    K.ell(wx, wy, 4, 4, '#1f6b41');
    K.rect(wx - 1.4, wy - 1.4, 2.8, 2.8, '#ff5a5f');
  }
};

F.toriiGate = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.85, 0.56, 2, 1, true);
  [0.24, 1.46].forEach(x => {
    R.box(x - 0.04, 0.14, 0.22, 0.26, 0, 4.5, '#1e293b', '#0f172a', '#020617');
    R.box(x, 0.18, 0.14, 0.18, 4.5, 34, '#dc2626', '#b91c1c', '#991b1b');
  });
  // Lower nuki tie-beam + center gakuzuka tablet
  R.box(0.06, 0.18, 1.72, 0.18, 27.5, 30, '#dc2626', '#b91c1c', '#991b1b');
  R.box(0.82, 0.16, 0.2, 0.22, 29.8, 34.2, '#0f172a');
  R.faceL(0.86, 0.98, 0.382, 30.8, 33.4, '#ffd166');
  // Curved upturned kasagi lintel + black roof cap
  R.poly([
    [0, 0.28, 36.2], [0.22, 0.28, 34.4], [1.62, 0.28, 34.4], [1.84, 0.28, 36.2],
    [1.84, 0.28, 38.4], [1.62, 0.28, 36.6], [0.22, 0.28, 36.6], [0, 0.28, 38.4],
  ], '#1e293b');
  R.box(0.04, 0.14, 1.76, 0.28, 33.6, 35.6, '#dc2626', '#b91c1c', '#991b1b');
  // Twin hanging paper lanterns
  [0.44, 1.4].forEach(x => {
    const [lx, ly] = R.pt(x, 0.32, 25.5);
    K.ell(lx, ly, 2.4, 3, o.night ? '#ffe7a3' : '#ef4444');
    if (o.night) softGlow(K, lx, ly, 12, '#ff9233', 0.3);
  });
};

F.miniGreenhouse = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir, 2.8, 1.8, 3, 2, false);
  // Brick foundation + interior shelves & lush potted plants
  R.box(0.08, 0.1, 2.64, 1.6, 0, 7.5, '#cbd5e1', '#94a3b8', '#64748b');
  R.box(0.14, 0.16, 2.52, 1.48, 7.5, 24, '#d6effc', '#a9daf7', '#7cc4ee');
  [0.48, 1.1, 1.72, 2.26].forEach((x, i) => {
    const [px, py] = R.pt(x, 0.85, 11.5);
    OK.blob(px, py, 4.4, i % 2 ? '#3a9155' : '#266b43', 0);
    K.rect(px - 1, py - 2, 2.2, 2.2, i % 2 ? '#fb7185' : '#fde047');
  });
  // White iron frame mullions + pitched triangular gable glass roof
  [0.12, 0.94, 1.76, 2.58].forEach(x => R.box(x, 0.14, 0.08, 1.52, 7.5, 24, '#f8fafc', '#e2e8f0', '#cbd5e1'));
  R.poly([[0.12, 0.14, 24], [2.68, 0.14, 24], [2.68, 0.9, 34], [0.12, 0.9, 34]], '#e0f2fe');
  R.poly([[0.12, 1.66, 24], [2.68, 1.66, 24], [2.68, 0.9, 34], [0.12, 0.9, 34]], '#bae6fd');
  R.poly([[2.68, 0.14, 24], [2.68, 1.66, 24], [2.68, 0.9, 34]], '#93c5fd');
  OK.line(R.pt(0.12, 0.9, 34), R.pt(2.68, 0.9, 34), '#f8fafc', 2.4);
  if (!R.flip) {
    R.faceL(1.08, 1.72, 1.662, 1.5, 22, '#f8fafc');
    R.faceL(1.16, 1.64, 1.664, 8, 20.5, o.night ? '#ffe7a3' : '#7dd3fc');
    K.alpha(0.35, () => R.faceL(0.34, 0.62, 1.664, 12, 21, '#ffffff'));
  }
  if (o.night) {
    const [gx, gy] = R.pt(1.4, 0.95, 17);
    softGlow(K, gx, gy, 26, '#ffe7a3', 0.36);
  }
};

F.gardenGazebo = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  // Stone base + timber floor + railings + inner bench
  OK.box(0.12, 0.12, 1.76, 1.76, 0, 3.2, '#cbd5e1', '#94a3b8', '#64748b', 0.5);
  OK.box(0.22, 0.22, 1.56, 1.56, 3.2, 4.4, W_T, W_L, W_R, 0.4);
  OK.box(0.24, 0.24, 1.52, 0.1, 4.4, 11, '#f8fafc', '#e2e8f0', '#cbd5e1', 0.2);
  OK.box(0.24, 0.24, 0.1, 1.52, 4.4, 11, '#f8fafc', '#e2e8f0', '#cbd5e1', 0.2);
  OK.box(0.46, 0.38, 1.08, 0.38, 4.4, 9.2, W_L, W_R, '#4a321d', 0.15);
  [
    [0.22, 0.22], [1.64, 0.22],
    [0.22, 1.64], [1.64, 1.64],
  ].forEach(([x, y]) => OK.box(x, y, 0.14, 0.14, 4.2, 27, '#f8fafc', '#e2e8f0', '#cbd5e1', 0.1));
  // True pitched pyramid roof + gold finial
  const roof = o.christmas ? '#1f6b41' : '#8a4b2d';
  const peak = K.P(1.0, 1.0, 39),
    pNW = K.P(0.06, 0.06, 27),
    pNE = K.P(1.94, 0.06, 27),
    pSE = K.P(1.94, 1.94, 27),
    pSW = K.P(0.06, 1.94, 27);
  OK.poly([peak, pNW, pNE], shade(roof, 12));
  OK.poly([peak, pNW, pSW], roof);
  OK.poly([peak, pSW, pSE], shade(roof, -16));
  OK.poly([peak, pNE, pSE], shade(roof, -28));
  OK.line(peak, pSW, shade(roof, -36), 1.5);
  OK.line(peak, pSE, shade(roof, -36), 1.5);
  K.ell(peak[0], peak[1] - 1, 2.5, 2.5, '#ffd166');
  if (o.christmas) {
    [0.35, 0.78, 1.22, 1.65].forEach((x, i) => {
      const [bx, by] = K.P(x, 1.92, 26.5);
      K.rect(bx - 1.2, by, 2.4, 2.4, XMAS[i % 4]);
    });
  }
  if (o.night) {
    const [gx, gy] = K.P(1.0, 1.0, 21);
    softGlow(K, gx, gy, 24, '#ffe7a3', 0.36);
  }
};

F.stoneWall = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.9, 0.46, 2, 1, true);
  R.box(0.02, 0.08, 1.86, 0.3, 0, 11.2, '#94a3b8', '#64748b', '#475569');
  R.box(0, 0.04, 1.9, 0.38, 11.2, 13.2, '#cbd5e1', '#94a3b8', '#64748b');
  [0.44, 0.96, 1.48].forEach(x => R.faceL(x, x + 0.04, 0.382, 5.8, 11, '#334155'));
  [0.24, 0.72, 1.22, 1.66].forEach(x => R.faceL(x, x + 0.04, 0.382, 0.8, 5.4, '#334155'));
  R.faceL(0.04, 1.86, 0.382, 5.4, 6, '#334155');
  const [mx, my] = R.pt(0.65, 0.24, 13.3);
  OK.ell(mx, my, 4, 1.8, '#4ca868', 0.6);
};

F.woodenSignpost = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = turn(OK, o.dir, 0.84, 0.84);
  R.box(0.32, 0.32, 0.2, 0.2, 0, 2.2, '#94a3b8', '#64748b', '#475569');
  R.box(0.36, 0.36, 0.12, 0.12, 2.2, 26.5, W_L, W_R, '#4a321d');
  R.box(0.14, 0.34, 0.56, 0.1, 20.5, 23.8, W_T, W_L, W_R);
  R.box(0.24, 0.36, 0.48, 0.1, 15.2, 18.4, '#c79a6b', W_T, W_L);
  R.box(0.46, 0.36, 0.18, 0.1, 24.5, 25.8, '#334155');
  const [lx, ly] = R.pt(0.6, 0.41, 22);
  K.rect(lx - 1.8, ly - 0.5, 3.6, 4.2, o.night ? '#ffe7a3' : '#e2e8f0');
  if (o.night) softGlow(K, lx, ly + 1, 16, '#ffd166', 0.36);
};

F.steppingStonePad = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  [
    [0.48, 0.48, 8.2, 4.1], [1.36, 0.52, 8.6, 4.3],
    [0.58, 1.38, 8.6, 4.3], [1.44, 1.36, 7.8, 3.9],
    [0.98, 0.96, 6.8, 3.4], [0.96, 0.34, 4.6, 2.3], [0.98, 1.56, 4.8, 2.4],
  ].forEach(([x, y, rx, ry], i) => {
    const [sx, sy] = K.P(x, y, 0.4);
    OK.ell(sx, sy + 1, rx, ry, '#475569', 0.25);
    OK.ell(sx, sy, rx - 0.8, ry - 0.4, i % 2 ? '#cbd5e1' : '#b8c4d4', 0.7);
  });
};

F.campfirePit = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const [cx, cy] = K.P(1.0, 1.0, 1);
  // 2 curved timber log benches flanking the fire pit
  OK.box(0.14, 0.55, 0.26, 0.9, 0, 5.2, W_T, W_L, W_R, 0.55);
  OK.box(1.6, 0.55, 0.26, 0.9, 0, 5.2, W_T, W_L, W_R, 0.55);
  OK.ell(cx, cy, 13.5, 6.8, '#475569', 0.25);
  OK.ell(cx, cy, 9.8, 5, '#1e293b', 0);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    OK.ell(cx + Math.cos(a) * 11.4, cy + Math.sin(a) * 5.6, 3.2, 2.2, i % 2 ? '#94a3b8' : '#64748b', 0.6);
  }
  OK.line([cx - 6.5, cy + 1.5], [cx + 6.5, cy - 2], '#5c3a22', 3.4);
  OK.line([cx - 6.5, cy - 2], [cx + 6.5, cy + 1.5], '#7c5330', 3.4);
  const fl = Math.sin((t || 0) * 6) * 2.4;
  K.poly([[cx, cy - 15 - fl], [cx - 6.8, cy], [cx + 6.8, cy]], '#ea580c');
  K.poly([[cx, cy - 11 - fl * 0.8], [cx - 4.5, cy], [cx + 4.5, cy]], '#f97316');
  K.poly([[cx, cy - 7 - fl * 0.5], [cx - 2.4, cy], [cx + 2.4, cy]], '#fef08a');
  for (let i = 0; i < 3; i++) {
    const sp = ((t || 0) * 1.3 + i * 0.33) % 1;
    K.rect(cx + Math.sin((t || 0) * 5 + i * 2) * 5, cy - 14 - sp * 11, 2, 2, '#fde047');
  }
  if (o.night) softGlow(K, cx, cy - 5, 32, '#ff9233', 0.45);
};

F.glampingTent = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir, 2.8, 1.8, 3, 2, false);
  // Wooden deck base
  R.box(0.06, 0.08, 2.68, 1.64, 0, 2.4, W_T, W_L, W_R);
  // True pitched A-frame canvas tent slopes + gables
  R.poly([[0.16, 0.16, 2.4], [2.64, 0.16, 2.4], [2.64, 0.9, 30], [0.16, 0.9, 30]], CREAM);
  R.poly([[0.16, 1.64, 2.4], [2.64, 1.64, 2.4], [2.64, 0.9, 30], [0.16, 0.9, 30]], CREAM_L);
  R.poly([[2.64, 0.16, 2.4], [2.64, 1.64, 2.4], [2.64, 0.9, 30]], '#c9bfa8');
  R.poly([[0.16, 0.16, 2.4], [0.16, 1.64, 2.4], [0.16, 0.9, 30]], '#e6dfd1');
  // Timber ridge beam + center tent poles
  OK.line(R.pt(0.12, 0.9, 30.2), R.pt(2.68, 0.9, 30.2), W_R, 2.6);
  // Front A-frame entrance opening + terracotta rolled flaps + bunting
  if (!R.flip) {
    R.poly([[1.02, 1.64, 2.4], [1.78, 1.64, 2.4], [1.4, 1.18, 19]], o.night ? '#ffe7a3' : '#263145');
    R.poly([[0.82, 1.64, 2.4], [1.04, 1.64, 2.4], [1.4, 1.18, 19]], '#c97c5d');
    R.poly([[1.76, 1.64, 2.4], [1.98, 1.64, 2.4], [1.4, 1.18, 19]], '#b56548');
    [0.5, 0.95, 1.4, 1.85, 2.3].forEach((x, i) => {
      const [fx, fy] = R.pt(x, 1.32, 15.5);
      K.rect(fx - 1.2, fy, 2.4, 2.4, XMAS[i % 4]);
    });
  }
  if (o.night) {
    const [gx, gy] = R.pt(1.4, 1.62, 11);
    softGlow(K, gx, gy, 26, '#ffd166', 0.4);
  }
};

F.picnicTable = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.85, 1.8, 2, 2, false);
  // Twin benches + angled A-frame timber legs
  R.box(0.12, 0.12, 1.62, 0.34, 5.2, 6.8, W_T, W_L, W_R);
  R.box(0.12, 1.34, 1.62, 0.34, 5.2, 6.8, W_T, W_L, W_R);
  [0.34, 1.5].forEach(x => {
    OK.line(R.pt(x, 0.24, 0), R.pt(x, 0.72, 12), W_R, 2.4);
    OK.line(R.pt(x, 1.56, 0), R.pt(x, 1.08, 12), W_R, 2.4);
  });
  // Tabletop + gingham runner + wicker basket & mugs
  R.box(0.08, 0.44, 1.7, 0.92, 11.5, 13.5, W_T, W_L, W_R);
  R.box(0.7, 0.46, 0.46, 0.88, 13.5, 14, '#e5484d', '#dc2626', '#b91c1c');
  R.box(0.84, 0.56, 0.18, 0.68, 14, 14.3, '#f8fafc');
  R.box(0.28, 0.66, 0.36, 0.36, 13.5, 17.5, '#d4a72c', '#b45309', '#92400e');
  R.box(1.32, 0.74, 0.14, 0.14, 13.5, 15.6, '#f8fafc');
};

F.treeHammock = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.85, 0.72, 2, 1, true);
  [0.1, 1.62].forEach(x => {
    R.box(x, 0.28, 0.14, 0.16, 0, 18.5, W_L, W_R, '#4a321d');
    R.box(x - 0.02, 0.26, 0.18, 0.2, 18.5, 19.6, W_T, W_L, W_R);
  });
  const sw = Math.sin((t || 0) * 2.2) * 1.5;
  const p0 = R.pt(0.2, 0.36, 15.5),
    p1 = R.pt(0.92, 0.36, 8 + sw),
    p2 = R.pt(1.64, 0.36, 15.5);
  OK.line(p0, [p0[0] + 4, p0[1] + 2], '#e2e8f0', 1.5);
  OK.line(p2, [p2[0] - 4, p2[1] + 2], '#e2e8f0', 1.5);
  OK.poly([[p0[0] + 3, p0[1] + 1], [p1[0] - 7, p1[1] + 5], [p1[0] + 7, p1[1] + 5], [p2[0] - 3, p2[1] + 1]], '#e07a5f');
  OK.poly([[p0[0] + 6, p0[1] + 2], [p1[0] - 4, p1[1] + 4], [p1[0] + 4, p1[1] + 4], [p2[0] - 6, p2[1] + 2]], CREAM);
  OK.ell(p0[0] + 9, p0[1] + 4, 3.2, 2, '#4f8f7a', 0.2);
};

F.stargazeTelescope = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = turn(OK, o.dir, 0.84, 0.84);
  const top = R.pt(0.42, 0.42, 15.5);
  [
    [0.18, 0.22], [0.66, 0.22], [0.42, 0.7],
  ].forEach(([x, y]) => OK.line(top, R.pt(x, y, 0), W_L, 2.2));
  const a = R.pt(0.24, 0.32, 13.5),
    b = R.pt(0.7, 0.58, 23);
  OK.line(a, b, '#b45309', 5.2);
  OK.line(a, b, '#facc15', 2.4);
  K.ell(b[0], b[1], 2.2, 2.2, '#38bdf8');
  const [lx, ly] = R.pt(0.22, 0.62, 3);
  K.rect(lx - 1.8, ly - 2.2, 3.6, 4.4, o.night ? '#ffe7a3' : '#94a3b8');
  if (o.night) softGlow(K, lx, ly, 14, '#ffd166', 0.34);
};

F.outdoorEasel = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = turn(OK, o.dir, 0.82, 0.82);
  const apex = R.pt(0.41, 0.34, 25);
  OK.line(apex, R.pt(0.18, 0.56, 0), W_L, 2.2);
  OK.line(apex, R.pt(0.64, 0.56, 0), W_L, 2.2);
  OK.line(apex, R.pt(0.41, 0.14, 0), W_R, 1.8);
  R.box(0.14, 0.36, 0.54, 0.1, 9, 10.2, W_T, W_L, W_R);
  R.box(0.16, 0.36, 0.5, 0.08, 10.2, 22.5, '#f8fafc', '#e2e8f0', '#cbd5e1');
  if (!R.flip) {
    R.faceL(0.2, 0.62, 0.442, 16.5, 21.8, '#38bdf8');
    R.faceL(0.2, 0.62, 0.442, 11, 16.5, '#46a758');
    R.faceL(0.24, 0.42, 0.444, 15.5, 19.2, '#94a3b8');
    R.faceL(0.48, 0.58, 0.444, 19, 20.6, '#fde047');
  }
};

F.picnicBlanket = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  OK.poly([K.P(0.1, 0.1, 0.3), K.P(1.9, 0.1, 0.3), K.P(1.9, 1.9, 0.3), K.P(0.1, 1.9, 0.3)], '#f8fafc');
  // Gingham check pattern
  for (let i = 0; i < 3; i++) {
    const a = 0.2 + i * 0.56;
    OK.poly([K.P(a, 0.14, 0.36), K.P(a + 0.28, 0.14, 0.36), K.P(a + 0.28, 1.86, 0.36), K.P(a, 1.86, 0.36)], '#e5484d');
    OK.poly([K.P(0.14, a, 0.38), K.P(1.86, a, 0.38), K.P(1.86, a + 0.28, 0.38), K.P(0.14, a + 0.28, 0.38)], '#ef4444');
  }
  OK.box(0.44, 0.44, 0.46, 0.36, 0.5, 5.2, '#d4a72c', '#b45309', '#92400e', 0.3);
  OK.box(0.48, 0.48, 0.38, 0.28, 5.2, 6, '#e5484d', '#dc2626', '#b91c1c', 0.2);
  OK.box(1.12, 1.06, 0.38, 0.3, 0.5, 1.6, '#f8fafc', '#cbd5e1', '#94a3b8', 0.2);
  OK.cyl(1.24, 0.62, 0.5, 3.4, 0.13, '#38bdf8', '#0284c7', 0.2);
  OK.box(0.6, 1.24, 0.34, 0.28, 0.5, 2.2, '#fde047', '#facc15', '#eab308', 0.2);
};

const OA_O = { dir: 's', night: false, snow: 0, season: 'summer', christmas: false, C: null };
const DIRS4 = ['s', 'e', 'n', 'w'];
const setOA = (K, st) => {
  OA_O.night = Light.night(st.df);
  OA_O.snow = st.snow || 0;
  OA_O.season = (st.look && st.look.season) || 'summer';
  OA_O.christmas = !!(
    st.look &&
    ((st.look.event && st.look.event.key === 'christmas') || (st.look.extras && st.look.extras.size > 0))
  );
  OA_O.C = K.C || null;
};
const regA1 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    setOA(K, st);
    fn(K.kit, t, OA_O);
  });
const regA2 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    OA_O.dir = ItemPaint.rotOf(inst, Catalog.get(id)) & 1 ? 'side' : 'front';
    setOA(K, st);
    fn(K.kit, t, OA_O);
  });
const regA4 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    OA_O.dir = DIRS4[ItemPaint.rotOf(inst, Catalog.get(id)) & 3];
    setOA(K, st);
    fn(K.kit, t, OA_O);
  });

[
  ['garden-gazebo', F.gardenGazebo],
  ['stepping-stone-pad', F.steppingStonePad],
  ['campfire-pit', F.campfirePit],
  ['picnic-blanket', F.picnicBlanket],
].forEach(([id, fn]) => regA1(id, fn));
[
  ['garden-pergola', F.gardenPergola],
  ['rose-arch', F.roseArch],
  ['torii-gate', F.toriiGate],
  ['stone-wall', F.stoneWall],
  ['picnic-table', F.picnicTable],
  ['tree-hammock', F.treeHammock],
].forEach(([id, fn]) => regA2(id, fn));
[
  ['mini-greenhouse', F.miniGreenhouse],
  ['wooden-signpost', F.woodenSignpost],
  ['glamping-tent', F.glampingTent],
  ['stargaze-telescope', F.stargazeTelescope],
  ['outdoor-easel', F.outdoorEasel],
].forEach(([id, fn]) => regA4(id, fn));
