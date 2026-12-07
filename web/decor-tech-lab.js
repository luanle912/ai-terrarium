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
  R.box(0.06, 0.08, 1.78, 0.68, 17, 19, OAK, OAK_L, OAK_R);
  R.faceL(1.52, 1.76, 0.762, 17.4, 18.4, '#1e293b');
  R.faceL(1.56, 1.66, 0.764, 17.7, 18.2, '#50fa7b');
  // Ultrawide curved monitor + keyboard + mouse + mug
  R.box(0.84, 0.18, 0.22, 0.14, 19, 20, DARK);
  R.box(0.92, 0.2, 0.06, 0.06, 20, 23, DARK);
  R.box(0.42, 0.2, 1.06, 0.08, 22, 31, DARK, DARK_L, DARK_R);
  R.faceL(0.46, 1.44, 0.282, 23, 30, o.night ? '#0f2a44' : '#1e3a5f');
  R.faceL(0.52, 0.92, 0.284, 27.5, 28.6, '#38bdf8');
  R.faceL(0.52, 1.24, 0.284, 25.5, 26.4, '#50fa7b');
  R.box(0.62, 0.44, 0.58, 0.18, 19, 19.8, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.box(1.3, 0.48, 0.1, 0.14, 19, 19.7, '#475569');
  R.box(1.52, 0.34, 0.14, 0.14, 19, 21.5, '#e07a5f');
};

F.streamingPod = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 1.9, 0.85, 2, 1, false);
  const ph = Math.floor((t || 0) * 2) % 3;
  const rgb = ['#ff5a8a', '#38bdf8', '#a78bfa'][ph];
  [0.12, 1.68].forEach(x => R.box(x, 0.16, 0.1, 0.54, 0, 14.5, DARK, DARK_L, DARK_R));
  R.box(0.06, 0.08, 1.78, 0.68, 14.5, 16.5, '#1e2433', '#151a26', '#0e121b');
  R.faceL(0.08, 1.82, 0.762, 15.1, 15.9, rgb);
  // Dual monitors + stream deck + boom mic
  [0.24, 0.98].forEach((mx, i) => {
    R.box(mx, 0.18, 0.66, 0.08, 19, 28, DARK, DARK_L, DARK_R);
    R.faceL(mx + 0.04, mx + 0.62, 0.262, 20, 27, i === 0 ? '#1d1136' : '#0d2638');
    R.faceL(mx + 0.08, mx + 0.5, 0.264, 24.5, 25.6, i === 0 ? rgb : '#50fa7b');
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
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.86, 0.82);
  R.box(0.08, 0.08, 0.7, 0.66, 0, 44, '#1b202c', '#12161f', '#0a0d14');
  R.faceL(0.14, 0.72, 0.742, 4, 41, '#0e131d');
  const ph = Math.floor((t || 0) * 3);
  for (let i = 0; i < 6; i++) {
    const z = 6 + i * 5.8;
    R.faceL(0.18, 0.68, 0.744, z, z + 3.4, '#1f293d');
    const col = (ph + i) % 3 === 0 ? '#38bdf8' : (ph + i) % 3 === 1 ? '#a78bfa' : '#50fa7b';
    R.faceL(0.22, 0.56, 0.746, z + 1.2, z + 2.2, col);
    R.faceL(0.6, 0.65, 0.746, z + 1.2, z + 2.2, '#f8fafc');
  }
  if (o.night) {
    const [gx, gy] = R.pt(0.43, 0.75, 24);
    softGlow(K, gx, gy, 18, '#38bdf8', 0.28);
  }
};

F.printer3d = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.84, 0.82);
  R.box(0.1, 0.1, 0.64, 0.62, 0, 6, DARK, DARK_L, DARK_R);
  [0.12, 0.66].forEach(x => {
    R.box(x, 0.12, 0.06, 0.06, 6, 26, STEEL_L);
    R.box(x, 0.64, 0.06, 0.06, 6, 26, STEEL_L);
  });
  R.box(0.1, 0.1, 0.64, 0.62, 25, 27, DARK, DARK_L, DARK_R);
  R.box(0.2, 0.2, 0.44, 0.42, 6, 8, '#334155');
  const hx = 0.28 + ((Math.sin((t || 0) * 3) + 1) / 2) * 0.26;
  R.box(0.14, 0.38, 0.56, 0.06, 17, 18.5, STEEL);
  R.box(hx, 0.34, 0.14, 0.14, 15, 19.5, '#f59e0b', '#d97706', '#b45309');
  R.box(0.32, 0.32, 0.18, 0.18, 8, 12.5, '#38bdf8');
  R.box(0.32, 0.32, 0.18, 0.18, 27, 30.5, '#e5484d', '#b91c1c', '#991b1b');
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
  R.faceL(1.24, 1.56, 0.522, 18, 23.5, '#062b1c');
  R.faceL(1.28, 1.52, 0.524, 20.5, 21.3, '#50fa7b');
  R.box(0.14, 0.14, 0.14, 0.14, 16, 26, '#475569');
  R.box(0.14, 0.14, 0.28, 0.22, 25.5, 27.5, o.night ? '#ffe7a3' : '#e2e8f0');
};

F.robotArm = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.84, 0.84);
  R.box(0.16, 0.16, 0.52, 0.52, 0, 6, DARK, DARK_L, DARK_R);
  K.cyl(0.42, 0.42, 6, 10, 0.2, '#f59e0b', '#d97706');
  const sw = Math.sin((t || 0) * 1.8) * 0.12;
  R.box(0.34, 0.34, 0.16, 0.16, 10, 21, '#f59e0b', '#d97706', '#b45309');
  R.box(0.34 + sw, 0.34, 0.14, 0.28, 20, 24, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.box(0.36 + sw, 0.56, 0.1, 0.14, 18, 21, DARK);
};

F.phoneBooth = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.94, 0.94);
  R.box(0.06, 0.06, 0.82, 0.82, 0, 2, DARK, DARK_L, DARK_R);
  R.box(0.06, 0.06, 0.82, 0.1, 2, 42, '#475569', '#334155', '#1e293b');
  R.box(0.06, 0.06, 0.1, 0.82, 2, 42, '#475569', '#334155', '#1e293b');
  R.box(0.78, 0.06, 0.1, 0.82, 2, 42, '#475569', '#334155', '#1e293b');
  R.box(0.18, 0.18, 0.58, 0.24, 15, 16.5, OAK, OAK_L, OAK_R);
  R.box(0.06, 0.06, 0.82, 0.82, 42, 44.5, '#334155', '#1e293b', '#0f172a');
  K.alpha(0.32, () => R.faceL(0.16, 0.78, 0.88, 3, 41, o.night ? '#ffe7a3' : '#bfe3ff'));
  R.faceL(0.7, 0.74, 0.884, 18, 25, '#e2e8f0');
};

F.podcastDesk = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 1.9, 0.85, 2, 1, false);
  [0.14, 1.66].forEach(x => R.box(x, 0.16, 0.1, 0.52, 0, 14, DARK, DARK_L, DARK_R));
  R.box(0.06, 0.08, 1.78, 0.68, 14, 16, '#8a5a3a', '#6b4428', '#52341e');
  R.box(0.68, 0.22, 0.54, 0.34, 16, 18, DARK, DARK_L, DARK_R);
  [0.74, 0.86, 0.98, 1.1].forEach((sx, i) => R.box(sx, 0.3, 0.06, 0.18, 18, 18.8, i === 1 ? '#50fa7b' : '#38bdf8'));
  [0.26, 1.54].forEach(mx => {
    R.box(mx, 0.2, 0.05, 0.05, 16, 25, STEEL_L);
    R.box(mx - 0.04, 0.3, 0.12, 0.16, 23.5, 26, DARK);
  });
  R.box(0.78, 0.1, 0.34, 0.1, 16, 19.5, '#b91c1c', '#991b1b', '#7f1d1d');
  R.faceL(0.82, 1.08, 0.202, 16.8, 18.6, '#ff5a5f');
};

F.vrStand = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.8, 0.8);
  const [cx, cy] = R.pt(0.4, 0.4, 0.5);
  K.alpha(0.35, () => K.ell(cx, cy, 11, 5.5, '#38bdf8'));
  R.box(0.24, 0.24, 0.32, 0.32, 0, 3, DARK);
  R.box(0.35, 0.35, 0.1, 0.1, 3, 21, STEEL_L);
  R.box(0.24, 0.28, 0.32, 0.24, 21, 26, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.faceL(0.28, 0.52, 0.522, 22, 25, '#0f172a');
  R.faceL(0.32, 0.48, 0.524, 23, 24, '#38bdf8');
};

F.upsBattery = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.78, 0.72);
  R.box(0.14, 0.12, 0.5, 0.48, 0, 26, DARK, DARK_L, DARK_R);
  R.faceL(0.2, 0.58, 0.602, 18, 23, '#0b192c');
  R.faceL(0.24, 0.5, 0.604, 19.5, 21.5, '#50fa7b');
  [6, 9, 12, 15].forEach(z => R.faceL(0.2, 0.58, 0.602, z, z + 1.2, '#0f172a'));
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
  R.box(0.08, 0.02, 1.34, 0.06, 28, 42, '#0f172a', '#090d16', '#05070c');
  const c1 = o.night ? '#ff5a8a' : '#e11d48',
    c2 = o.night ? '#38bdf8' : '#0284c7';
  R.faceL(0.18, 0.56, 0.084, 33, 37, c1);
  R.faceL(0.62, 0.96, 0.084, 33, 37, c2);
  R.faceL(1.02, 1.32, 0.084, 33, 37, '#50fa7b');
  if (o.night) {
    const [gx, gy] = R.pt(0.75, 0.1, 35);
    softGlow(K, gx, gy, 20, '#ff5a8a', 0.3);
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
  R.box(0.18, 0.14, 0.24, 0.12, 3.2, 3.8, '#f8fafc');
};

F.deskOrganizer = K => {
  K.box(0.28, 0.28, 0.44, 0.4, 0, 3.5, OAK, OAK_L, OAK_R);
  K.box(0.32, 0.32, 0.12, 0.12, 3.5, 7.5, '#38bdf8');
  K.box(0.48, 0.34, 0.18, 0.24, 3.5, 5.5, '#ffd166');
};

F.rubberDuck = K => {
  K.cyl(0.5, 0.5, 0, 0.8, 0.2, '#38bdf8', '#0284c7');
  K.box(0.38, 0.38, 0.24, 0.22, 0.8, 4.2, '#facc15', '#eab308', '#ca8a04');
  K.box(0.42, 0.4, 0.16, 0.16, 4.2, 7.2, '#fde047', '#facc15', '#eab308');
  K.box(0.56, 0.44, 0.08, 0.08, 4.8, 5.8, '#f97316');
};

F.miniSucculent = K => {
  K.box(0.36, 0.36, 0.28, 0.28, 0, 4.5, '#f1f5f9', '#cbd5e1', '#94a3b8');
  const [px, py] = K.P(0.5, 0.5, 5.5);
  K.blob(px, py, 4.5, '#2e8556');
  K.blob(px - 2, py - 2, 3, '#46a758');
  K.blob(px + 2, py - 2, 3, '#5cc187');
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
  ['soldering-bench', F.solderingBench],
  ['podcast-desk', F.podcastDesk],
].forEach(([id, fn]) => regT4(id, fn));
[
  ['gpu-cluster', F.gpuCluster],
  ['printer-3d', F.printer3d],
  ['phone-booth', F.phoneBooth],
  ['ups-battery', F.upsBattery],
  ['mech-kb-case', F.mechKbCase],
].forEach(([id, fn]) => regT2(id, fn));
[
  ['robot-arm', F.robotArm],
  ['vr-stand', F.vrStand],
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
