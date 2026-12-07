// Pack 1 — AI Tech Lab & Dev Studio (20 assets): rich pixel-art office/maker hardware, wall panels & desk-top props.
import { F, shade } from './decor-kit.js';
import { fitTurn, turn } from './decor-room.js';
import { softGlow } from './decor-garden.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

const OAK = '#c79a6b',
  OAK_L = '#a87d52',
  OAK_R = '#8a643f',
  DARK = '#252c3b',
  DARK_L = '#1b202c',
  DARK_R = '#12161f',
  STEEL = '#94a3b8',
  STEEL_L = '#64748b',
  STEEL_R = '#475569';

F.standingDesk = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 1.9, 0.85, 2, 1, false);
  [0.14, 1.66].forEach(x => {
    R.box(x, 0.14, 0.1, 0.56, 0, 1.6, DARK, DARK_L, DARK_R);
    R.box(x + 0.02, 0.36, 0.08, 0.1, 1.6, 17, DARK, DARK_L, DARK_R);
  });
  R.box(0.22, 0.38, 1.46, 0.06, 15.2, 16.4, DARK_L);
  R.box(0.06, 0.08, 1.78, 0.68, 17, 19, OAK, OAK_L, OAK_R);
  R.box(0.48, 0.38, 0.96, 0.3, 19, 19.3, '#1e293b');
  if (!R.flip) {
    R.faceL(1.52, 1.76, 0.762, 17.4, 18.4, '#1e293b');
    R.faceL(1.56, 1.66, 0.764, 17.7, 18.2, '#50fa7b');
    R.faceL(1.69, 1.73, 0.764, 17.7, 18.2, '#38bdf8');
  }
  // Ultrawide curved monitor + code lines + keyboard + mouse + mug
  R.box(0.84, 0.18, 0.22, 0.14, 19, 20, DARK);
  R.box(0.92, 0.2, 0.06, 0.06, 20, 23, DARK);
  R.box(0.42, 0.2, 1.06, 0.08, 22, 31, DARK, DARK_L, DARK_R);
  if (!R.flip) {
    R.faceL(0.46, 1.44, 0.282, 23, 30, o.night ? '#0b2239' : '#1e3a5f');
    R.faceL(0.46, 0.68, 0.283, 23, 30, '#0f172a');
    R.faceL(0.74, 1.12, 0.284, 28, 28.9, '#38bdf8');
    R.faceL(0.74, 1.32, 0.284, 26.2, 27.1, '#50fa7b');
    R.faceL(0.74, 1.04, 0.284, 24.4, 25.3, '#f472b6');
  }
  R.box(0.62, 0.44, 0.58, 0.18, 19.3, 20, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.box(0.66, 0.48, 0.48, 0.1, 20, 20.4, '#475569');
  R.box(1.3, 0.48, 0.1, 0.14, 19.3, 20, '#475569');
  R.box(1.52, 0.34, 0.14, 0.14, 19, 21.6, '#e07a5f', '#c8644a', '#a85038');
  R.box(1.54, 0.36, 0.1, 0.1, 21.5, 21.8, '#3b281c');
  if (o.night) {
    const [gx, gy] = R.pt(0.95, 0.35, 25);
    softGlow(K, gx, gy, 14, '#38bdf8', 0.22);
  }
};

F.streamingPod = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 1.9, 0.85, 2, 1, false);
  const ph = Math.floor((t || 0) * 2) % 3;
  const rgb = ['#ff5a8a', '#38bdf8', '#a78bfa'][ph];
  [0.12, 1.68].forEach(x => R.box(x, 0.16, 0.1, 0.54, 0, 14.5, DARK, DARK_L, DARK_R));
  R.box(0.06, 0.08, 1.78, 0.68, 14.5, 16.5, '#1e2433', '#151a26', '#0e121b');
  if (!R.flip) R.faceL(0.08, 1.82, 0.762, 15.1, 15.9, rgb);
  // Dual monitors + stream deck + boom mic
  [0.24, 0.98].forEach((mx, i) => {
    R.box(mx, 0.18, 0.66, 0.08, 19, 28, DARK, DARK_L, DARK_R);
    if (!R.flip) {
      R.faceL(mx + 0.04, mx + 0.62, 0.262, 20, 27, i === 0 ? '#1d1136' : '#0d2638');
      R.faceL(mx + 0.08, mx + 0.5, 0.264, 24.5, 25.6, i === 0 ? rgb : '#50fa7b');
    }
  });
  R.box(0.22, 0.46, 0.16, 0.16, 16.5, 18.2, '#0f172a');
  R.box(0.25, 0.49, 0.1, 0.1, 18.2, 18.5, rgb);
  R.box(1.58, 0.24, 0.06, 0.06, 16.5, 25, STEEL_L);
  R.box(1.42, 0.36, 0.22, 0.1, 24, 25.5, DARK);
  if (o.night) {
    const [gx, gy] = R.pt(0.95, 0.35, 22);
    softGlow(K, gx, gy, 18, rgb, 0.25);
  }
};

F.gpuCluster = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir, 0.86, 0.82);
  R.box(0.08, 0.08, 0.7, 0.66, 0, 44, '#1b202c', '#12161f', '#0a0d14');
  const ph = Math.floor((t || 0) * 3);
  if (!R.flip) {
    R.faceL(0.14, 0.72, 0.742, 4, 41, '#0e131d');
    for (let i = 0; i < 6; i++) {
      const z = 6 + i * 5.8;
      R.faceL(0.18, 0.68, 0.744, z, z + 3.4, '#1f293d');
      const col = (ph + i) % 3 === 0 ? '#38bdf8' : (ph + i) % 3 === 1 ? '#a78bfa' : '#50fa7b';
      R.faceL(0.22, 0.56, 0.746, z + 1.2, z + 2.2, col);
      R.faceL(0.6, 0.65, 0.746, z + 1.2, z + 2.2, '#f8fafc');
    }
  }
  if (o.night) {
    const [gx, gy] = R.pt(0.43, 0.75, 24);
    softGlow(K, gx, gy, 18, '#38bdf8', 0.28);
  }
};

F.printer3d = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir, 0.84, 0.82);
  R.box(0.1, 0.1, 0.64, 0.62, 0, 6, DARK, DARK_L, DARK_R);
  if (!R.flip) {
    R.faceL(0.18, 0.46, 0.722, 1.5, 4.6, '#0b192c');
    R.faceL(0.22, 0.42, 0.724, 2.4, 3.8, '#38bdf8');
  }
  [0.12, 0.66].forEach(x => {
    R.box(x, 0.12, 0.06, 0.06, 6, 26, STEEL_L);
    R.box(x, 0.64, 0.06, 0.06, 6, 26, STEEL_L);
  });
  R.box(0.1, 0.1, 0.64, 0.62, 25, 27, DARK, DARK_L, DARK_R);
  R.box(0.18, 0.18, 0.48, 0.46, 6, 7.6, '#334155');
  R.box(0.22, 0.22, 0.4, 0.38, 7.6, 8.2, '#475569');
  const hx = 0.26 + ((Math.sin((t || 0) * 3) + 1) / 2) * 0.26;
  R.box(0.14, 0.38, 0.56, 0.06, 17, 18.4, STEEL);
  R.box(hx, 0.34, 0.14, 0.14, 15, 19.6, '#f59e0b', '#d97706', '#b45309');
  R.box(hx + 0.05, 0.38, 0.04, 0.04, 13.4, 15, '#e2e8f0');
  R.box(0.32, 0.32, 0.18, 0.18, 8.2, 12.6, '#38bdf8', '#0284c7', '#0369a1');
  // Top filament spool + holder
  R.box(0.38, 0.38, 0.08, 0.08, 27, 28.5, STEEL_L);
  R.box(0.28, 0.32, 0.28, 0.18, 28.2, 31.8, '#e5484d', '#b91c1c', '#991b1b');
  R.box(0.36, 0.34, 0.12, 0.14, 29.2, 30.8, '#1e293b');
};

F.solderingBench = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 1.9, 0.85, 2, 1, false);
  [0.12, 1.68].forEach(x => R.box(x, 0.14, 0.1, 0.56, 0, 14, STEEL_L, STEEL_R, DARK));
  R.box(0.06, 0.08, 1.78, 0.68, 14, 16, OAK, OAK_L, OAK_R);
  R.box(0.34, 0.22, 0.72, 0.44, 16, 16.5, '#1f6f54');
  R.box(0.52, 0.34, 0.32, 0.2, 16.5, 17.5, '#15803d');
  // Oscilloscope + pegboard tools + lamp
  R.box(1.18, 0.16, 0.54, 0.36, 16, 25, '#e2e8f0', '#cbd5e1', '#94a3b8');
  if (!R.flip) {
    R.faceL(1.24, 1.56, 0.522, 18, 23.5, '#062b1c');
    R.faceL(1.28, 1.52, 0.524, 20.5, 21.3, '#50fa7b');
  }
  R.box(0.14, 0.14, 0.14, 0.14, 16, 26, '#475569');
  R.box(0.14, 0.14, 0.28, 0.22, 25.5, 27.5, o.night ? '#ffe7a3' : '#e2e8f0');
};

F.robotArm = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir, 0.84, 0.84);
  R.box(0.14, 0.14, 0.56, 0.56, 0, 5.5, DARK, DARK_L, DARK_R);
  if (!R.flip) [0.18, 0.36, 0.54].forEach(x => R.faceL(x, x + 0.1, 0.702, 1.2, 3.6, '#facc15'));
  K.cyl(0.42, 0.42, 5.5, 10, 0.22, '#f59e0b', '#d97706');
  const sw = Math.sin((t || 0) * 1.8) * 0.12;
  R.box(0.34, 0.34, 0.16, 0.16, 10, 20.5, '#f59e0b', '#d97706', '#b45309');
  R.box(0.31, 0.31, 0.22, 0.22, 18.5, 21.5, '#334155', '#1e293b', '#0f172a');
  R.box(0.34 + sw, 0.34, 0.14, 0.3, 20.5, 24, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.box(0.32 + sw, 0.58, 0.05, 0.14, 17.5, 21, DARK);
  R.box(0.44 + sw, 0.58, 0.05, 0.14, 17.5, 21, DARK);
};

F.phoneBooth = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir, 0.94, 0.94);
  R.box(0.06, 0.06, 0.82, 0.82, 0, 2, DARK, DARK_L, DARK_R);
  const backWall = () => R.box(0.06, 0.06, 0.82, 0.1, 2, 42, '#3b4a62', '#2c384b', '#1e293b');
  if (!R.flip) backWall();
  R.box(0.06, 0.06, 0.1, 0.82, 2, 42, '#3b4a62', '#2c384b', '#1e293b');
  R.box(0.78, 0.06, 0.1, 0.82, 2, 42, '#3b4a62', '#2c384b', '#1e293b');
  if (!R.flip) for (let i = 0; i < 4; i++) R.faceL(0.2 + i * 0.15, 0.28 + i * 0.15, 0.164, 4, 40, OAK_L);
  // Desk shelf + padded stool + ceiling LED
  R.box(0.18, 0.18, 0.58, 0.24, 16, 17.6, OAK, OAK_L, OAK_R);
  R.box(0.34, 0.44, 0.26, 0.24, 2, 10, '#475569', '#334155', '#1e293b');
  R.box(0.32, 0.42, 0.3, 0.28, 10, 11.8, '#e07a5f', '#c8644a', '#a85038');
  R.box(0.24, 0.24, 0.46, 0.42, 40.5, 42, o.night ? '#fff4cc' : '#e2e8f0');
  if (R.flip) backWall();
  R.box(0.06, 0.06, 0.82, 0.82, 42, 44.5, '#334155', '#1e293b', '#0f172a');
  // Glass door + metal frame + sheen + handle (front only)
  if (!R.flip) {
    K.alpha(0.28, () => R.faceL(0.16, 0.78, 0.88, 3, 41, o.night ? '#ffe7a3' : '#bfe3ff'));
    K.alpha(0.35, () => R.faceL(0.24, 0.36, 0.882, 28, 38, '#ffffff'));
    R.faceL(0.16, 0.78, 0.883, 2, 3.4, DARK);
    R.faceL(0.16, 0.78, 0.883, 40.6, 42, DARK);
    R.faceL(0.7, 0.75, 0.885, 18, 25, '#e2e8f0');
  }
  if (o.night) {
    const [gx, gy] = R.pt(0.47, 0.55, 28);
    softGlow(K, gx, gy, 16, '#ffe7a3', 0.28);
  }
};

F.podcastDesk = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 1.9, 0.85, 2, 1, false);
  [0.14, 1.66].forEach(x => R.box(x, 0.16, 0.1, 0.52, 0, 14, DARK, DARK_L, DARK_R));
  R.box(0.06, 0.08, 1.78, 0.68, 14, 16, '#8a5a3a', '#6b4428', '#52341e');
  // Audio mixer + sliders + VU meter
  R.box(0.64, 0.24, 0.62, 0.36, 16, 18, DARK, DARK_L, DARK_R);
  [0.7, 0.82, 0.94, 1.06, 1.16].forEach((sx, i) =>
    R.box(sx, 0.32, 0.05, 0.2, 18, 18.8, i === 1 ? '#50fa7b' : i === 3 ? '#f472b6' : '#38bdf8'),
  );
  // Twin boom-arm mics + pop filters
  [0.24, 1.56].forEach(mx => {
    R.box(mx, 0.18, 0.05, 0.05, 16, 25.5, STEEL_L);
    R.box(mx - 0.04, 0.26, 0.13, 0.18, 23.5, 26.2, DARK);
    if (!R.flip) R.faceL(mx - 0.02, mx + 0.08, 0.442, 24, 25.8, '#475569');
  });
  // Headphones + ON AIR sign
  R.box(1.32, 0.38, 0.14, 0.14, 16, 20, '#334155');
  R.box(0.76, 0.1, 0.38, 0.1, 16, 20, '#b91c1c', '#991b1b', '#7f1d1d');
  if (!R.flip) R.faceL(0.8, 1.1, 0.202, 17, 19, o.night ? '#ff6b6b' : '#fca5a5');
  if (o.night) {
    const [gx, gy] = R.pt(0.95, 0.2, 18);
    softGlow(K, gx, gy, 12, '#ff5a5f', 0.24);
  }
};

F.vrStand = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir, 0.8, 0.8);
  const [cx, cy] = R.pt(0.4, 0.4, 0.5);
  K.alpha(0.35, () => K.ell(cx, cy, 11, 5.5, '#38bdf8'));
  R.box(0.22, 0.22, 0.36, 0.36, 0, 3, DARK, DARK_L, DARK_R);
  R.box(0.35, 0.35, 0.1, 0.1, 3, 21, STEEL_L, STEEL_R, DARK);
  // Side controller hooks + hanging controllers
  R.box(0.18, 0.36, 0.44, 0.06, 15, 16.5, STEEL);
  R.box(0.14, 0.34, 0.08, 0.12, 11.5, 15.5, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.box(0.58, 0.34, 0.08, 0.12, 11.5, 15.5, '#e2e8f0', '#cbd5e1', '#94a3b8');
  // Headset + glossy visor + strap
  R.box(0.22, 0.26, 0.36, 0.26, 21, 26.5, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.box(0.3, 0.18, 0.2, 0.1, 22.5, 25, '#334155');
  if (!R.flip) {
    R.faceL(0.26, 0.54, 0.522, 22, 25.5, '#0f172a');
    R.faceL(0.3, 0.5, 0.524, 23.2, 24.4, '#38bdf8');
  }
  if (o.night) {
    const [gx, gy] = R.pt(0.4, 0.52, 23.5);
    softGlow(K, gx, gy, 12, '#38bdf8', 0.26);
  }
};

F.upsBattery = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir, 0.78, 0.72);
  R.box(0.14, 0.12, 0.5, 0.48, 0, 26, DARK, DARK_L, DARK_R);
  R.box(0.16, 0.14, 0.46, 0.44, 26, 26.8, '#334155');
  if (!R.flip) {
    R.faceL(0.2, 0.58, 0.602, 17.5, 23.5, '#0b192c');
    R.faceL(0.24, 0.42, 0.604, 19.5, 21.8, '#50fa7b');
    R.faceL(0.46, 0.54, 0.604, 19.5, 21.8, '#38bdf8');
    R.faceL(0.5, 0.56, 0.604, 15.2, 16.4, '#facc15');
    [4.5, 7, 9.5, 12].forEach(z => R.faceL(0.2, 0.58, 0.602, z, z + 1.2, '#0f172a'));
  }
};

F.kanbanBoard = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.6, 0.18, 0.2);
  R.box(0.05, 0.02, 1.5, 0.08, 22, 46, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.faceL(0.12, 1.48, 0.102, 24, 44, '#f8fafc');
  R.faceL(0.12, 1.48, 0.104, 41.5, 44, '#334155');
  const cols = ['#ffd166', '#ff8b94', '#8be9fd', '#50fa7b'];
  [0.2, 0.66, 1.12].forEach((cx, ci) => {
    for (let r = 0; r < 3; r++) {
      R.faceL(cx, cx + 0.28, 0.105, 37 - r * 5, 40 - r * 5, cols[(ci + r) % 4]);
    }
  });
};

F.acousticPanel = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.6, 0.16, 0.2);
  R.box(0.05, 0.02, 1.5, 0.06, 12, 46, DARK, DARK_L, DARK_R);
  for (let i = 0; i < 8; i++) {
    R.box(0.1 + i * 0.18, 0.06, 0.1, 0.05, 13, 45, OAK, OAK_L, OAK_R);
  }
};

F.neonCode = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.5, 0.16, 0.25);
  R.box(0.08, 0.02, 1.34, 0.06, 27, 43, '#0f172a', '#090d16', '#05070c');
  const c1 = o.night ? '#ff5a8a' : '#e11d48',
    c2 = o.night ? '#38bdf8' : '#0284c7',
    c3 = o.night ? '#50fa7b' : '#22c55e';
  // Neon '</>' pixel strokes
  K.line(R.pt(0.42, 0.09, 39), R.pt(0.22, 0.09, 35), c1, 2);
  K.line(R.pt(0.22, 0.09, 35), R.pt(0.42, 0.09, 31), c1, 2);
  K.line(R.pt(0.84, 0.09, 40), R.pt(0.64, 0.09, 30), c2, 2);
  K.line(R.pt(1.06, 0.09, 39), R.pt(1.26, 0.09, 35), c3, 2);
  K.line(R.pt(1.26, 0.09, 35), R.pt(1.06, 0.09, 31), c3, 2);
  if (o.night) {
    const [gx, gy] = R.pt(0.75, 0.1, 35);
    softGlow(K, gx, gy, 22, '#ff5a8a', 0.34);
  }
};

F.statusWall = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.6, 0.16, 0.2);
  R.box(0.04, 0.02, 1.52, 0.08, 22, 46, DARK, DARK_L, DARK_R);
  R.faceL(0.1, 1.5, 0.102, 24, 44, '#071526');
  const ph = Math.floor((t || 0) * 3);
  for (let i = 0; i < 6; i++) {
    const h = 4 + ((ph + i * 3) % 10);
    R.faceL(0.18 + i * 0.21, 0.32 + i * 0.21, 0.104, 26, 26 + h, i % 2 ? '#38bdf8' : '#50fa7b');
  }
  R.faceL(0.18, 1.4, 0.104, 40.5, 42, '#ffd166');
};

F.mechKbCase = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.6, 0.45);
  R.box(0.08, 0.08, 0.44, 0.28, 0, 2, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.box(0.12, 0.12, 0.36, 0.18, 2, 3.2, '#f472b6', '#db2777', '#be185d');
  [0.14, 0.2, 0.26, 0.32, 0.38].forEach(kx => R.box(kx, 0.14, 0.04, 0.12, 3.2, 3.8, '#f8fafc'));
  R.box(0.24, 0.02, 0.12, 0.06, 0.4, 1.4, '#38bdf8');
};

F.deskOrganizer = K => {
  K.box(0.26, 0.28, 0.48, 0.4, 0, 3.6, OAK, OAK_L, OAK_R);
  K.box(0.3, 0.32, 0.14, 0.14, 3.6, 6.2, '#334155');
  K.box(0.32, 0.34, 0.04, 0.04, 6.2, 8.8, '#38bdf8');
  K.box(0.38, 0.36, 0.04, 0.04, 6.2, 8.2, '#f472b6');
  K.box(0.48, 0.34, 0.2, 0.24, 3.6, 5.4, '#ffd166', '#f59e0b', '#d97706');
  K.box(0.5, 0.36, 0.14, 0.14, 5.4, 6.2, '#f8fafc');
};

F.rubberDuck = K => {
  K.cyl(0.5, 0.5, 0, 0.8, 0.22, '#38bdf8', '#0284c7');
  K.box(0.38, 0.38, 0.26, 0.22, 0.8, 4.2, '#facc15', '#eab308', '#ca8a04');
  K.box(0.42, 0.36, 0.12, 0.06, 2.2, 3.6, '#fde047');
  K.box(0.42, 0.4, 0.16, 0.16, 4.2, 7.2, '#fde047', '#facc15', '#eab308');
  K.box(0.56, 0.44, 0.09, 0.08, 4.8, 5.8, '#f97316', '#ea580c', '#c2410c');
  const [ex, ey] = K.P(0.54, 0.52, 6.2);
  K.rect(ex, ey, 1.5, 1.5, '#0f172a');
};

F.miniSucculent = K => {
  K.box(0.36, 0.36, 0.28, 0.28, 0, 4.2, '#c46a48', '#a5573b', '#87442c');
  K.box(0.34, 0.34, 0.32, 0.32, 4.2, 5.2, '#d97757', '#b65f40', '#964c31');
  const [px, py] = K.P(0.5, 0.5, 6);
  K.blob(px, py, 4.8, '#2e8556');
  K.blob(px - 2.5, py - 1.5, 3, '#46a758');
  K.blob(px + 2.5, py - 1.5, 3, '#46a758');
  K.blob(px, py - 2.5, 2.4, '#86efac');
};

F.ringLight = (K, t, o) => {
  o = o || {};
  K.box(0.45, 0.45, 0.1, 0.1, 0, 26, DARK, DARK_L, DARK_R);
  [
    [0.24, 0.24],
    [0.68, 0.24],
    [0.46, 0.72],
  ].forEach(([x, y]) => K.line(K.P(0.5, 0.5, 5), K.P(x, y, 0), '#475569', 1.5));
  const [cx, cy] = K.P(0.5, 0.5, 31);
  K.ell(cx, cy, 7.5, 7.5, o.night ? '#ffffff' : '#e2e8f0');
  K.ell(cx, cy, 4.5, 4.5, '#1e293b');
  K.rect(cx - 1.5, cy - 2, 3, 4, '#0f172a');
  if (o.night) softGlow(K, cx, cy, 18, '#e0f2fe', 0.32);
};

F.cableMat = K => {
  const c = '#1e2536',
    b = '#38bdf8';
  K.poly(
    [K.P(0.08, 0.08, 0.3), K.P(1.92, 0.08, 0.3), K.P(1.92, 1.92, 0.3), K.P(0.08, 1.92, 0.3)],
    c,
    shade(b, -40),
  );
  K.poly(
    [K.P(0.22, 0.22, 0.4), K.P(1.78, 0.22, 0.4), K.P(1.78, 1.78, 0.4), K.P(0.22, 1.78, 0.4)],
    '#252e42',
    b,
  );
};

const TL_O = { dir: 's', wall: 'back', night: false };
const DIRS4 = ['s', 'e', 'n', 'w'];
const regT4 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    TL_O.dir = DIRS4[ItemPaint.rotOf(inst, Catalog.get(id)) & 3];
    TL_O.night = Light.night(st.df);
    fn(K.kit, t, TL_O);
  });
const regT2 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    TL_O.dir = ItemPaint.rotOf(inst, Catalog.get(id)) & 1 ? 'side' : 'front';
    TL_O.night = Light.night(st.df);
    fn(K.kit, t, TL_O);
  });
const regT1 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    TL_O.night = Light.night(st.df);
    fn(K.kit, t, TL_O);
  });
const regTW = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    TL_O.wall = inst.flip || inst.side === 'w' ? 'left' : 'back';
    TL_O.night = Light.night(st.df);
    fn(K.kit, t, TL_O);
  });

[
  ['standing-desk', F.standingDesk],
  ['streaming-pod', F.streamingPod],
  ['gpu-cluster', F.gpuCluster],
  ['printer-3d', F.printer3d],
  ['soldering-bench', F.solderingBench],
  ['robot-arm', F.robotArm],
  ['phone-booth', F.phoneBooth],
  ['podcast-desk', F.podcastDesk],
  ['vr-stand', F.vrStand],
  ['ups-battery', F.upsBattery],
].forEach(([id, fn]) => regT4(id, fn));
[['mech-kb-case', F.mechKbCase]].forEach(([id, fn]) => regT2(id, fn));
[
  ['desk-organizer', F.deskOrganizer],
  ['rubber-duck', F.rubberDuck],
  ['mini-succulent', F.miniSucculent],
  ['ring-light', F.ringLight],
  ['cable-mat', F.cableMat],
].forEach(([id, fn]) => regT1(id, fn));
[
  ['kanban-board', F.kanbanBoard],
  ['acoustic-panel', F.acousticPanel],
  ['neon-code', F.neonCode],
  ['status-wall', F.statusWall],
].forEach(([id, fn]) => regTW(id, fn));
