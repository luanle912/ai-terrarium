// Outdoor Phase 2A — Groups B & C: Garden Architecture (8) + Camp & Park Leisure (7) = 15 assets.
// Full outdoorKit support, fitTurn/turn grid alignment, !R.flip back-face occlusion & night softGlow.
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
  CREAM_R = '#bfb6a4',
  XMAS = ['#ff5a5f', '#ffd166', '#50fa7b', '#38bdf8'];

F.gardenPergola = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 2.8, 1.8, 3, 2, false);
  [
    [0.12, 0.12],
    [2.54, 0.12],
    [0.12, 1.54],
    [2.54, 1.54],
  ].forEach(([x, y]) => R.box(x, y, 0.14, 0.14, 0, 32, W_T, W_L, W_R));
  R.box(0.08, 0.1, 2.64, 0.16, 31.5, 34, W_L, W_R, '#4a321d');
  R.box(0.08, 1.54, 2.64, 0.16, 31.5, 34, W_L, W_R, '#4a321d');
  for (let i = 0; i < 5; i++) R.box(0.2 + i * 0.56, 0.1, 0.14, 1.6, 33.5, 35.2, W_T, W_L, W_R);
  // Vine foliage + seasonal blooms
  const vine = o.season === 'autumn' ? '#d97706' : o.season === 'winter' ? '#b8cadb' : '#3a9155';
  const bloom = o.season === 'spring' ? '#f9a8d4' : o.christmas ? '#ff5a5f' : '#fde047';
  [0.5, 1.2, 2.0, 2.4].forEach((x, i) => {
    const [vx, vy] = R.pt(x, 0.25 + (i % 2) * 1.1, 35.5);
    OK.blob(vx, vy, 5.2, vine, 0.65);
    K.rect(vx - 1, vy - 1, 2.2, 2.2, bloom);
  });
  const ph = Math.floor((t || 0) * 3);
  [0.5, 1.1, 1.7, 2.3].forEach((x, i) => {
    const [bx, by] = R.pt(x, 1.62, 30.5 - (i === 1 || i === 2 ? 1.5 : 0));
    const col = o.christmas ? XMAS[(ph + i) % 4] : '#ffe7a3';
    K.rect(bx - 1, by, 2.2, 2.2, col);
    if (o.night && i === 1) softGlow(K, bx, by, 18, col, 0.3);
  });
};

F.roseArch = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.85, 0.55, 2, 1, true);
  [0.1, 1.62].forEach(x => R.box(x, 0.16, 0.12, 0.22, 0, 32, '#f8fafc', '#e2e8f0', '#cbd5e1'));
  R.box(0.08, 0.14, 1.68, 0.26, 31.5, 34, '#f8fafc', '#e2e8f0', '#cbd5e1');
  const rose = o.christmas ? '#dc2626' : o.season === 'autumn' ? '#fb923c' : '#fb7185';
  [0.24, 0.62, 0.96, 1.32, 1.64].forEach((x, i) => {
    const [rx, ry] = R.pt(x, 0.28, 34.5 - Math.abs(i - 2) * 1.2);
    OK.blob(rx, ry, 4.2, '#2e8556', 0.55);
    K.rect(rx - 1.2, ry - 1.2, 2.4, 2.4, rose);
  });
  if (o.christmas) {
    const [wx, wy] = R.pt(0.92, 0.32, 31);
    K.ell(wx, wy, 3.6, 3.6, '#1f6b41');
    K.rect(wx - 1.2, wy - 1.2, 2.4, 2.4, '#ff5a5f');
  }
};

F.toriiGate = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.85, 0.55, 2, 1, true);
  [0.22, 1.48].forEach(x => {
    R.box(x - 0.02, 0.16, 0.18, 0.22, 0, 4, '#1e293b', '#0f172a', '#020617');
    R.box(x, 0.18, 0.14, 0.18, 4, 34, '#dc2626', '#b91c1c', '#991b1b');
  });
  R.box(0.06, 0.18, 1.72, 0.18, 28, 30.5, '#dc2626', '#b91c1c', '#991b1b');
  R.box(0.84, 0.18, 0.16, 0.18, 30.5, 34, '#1e293b');
  R.box(0.02, 0.12, 1.8, 0.3, 33.5, 35.8, '#dc2626', '#b91c1c', '#991b1b');
  R.box(0, 0.1, 1.84, 0.34, 35.6, 37.5, '#1e293b', '#0f172a', '#020617');
  if (o.night) {
    const [gx, gy] = R.pt(0.92, 0.28, 29);
    softGlow(K, gx, gy, 16, '#ffd166', 0.28);
  }
};

F.miniGreenhouse = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir, 2.8, 1.8, 3, 2, false);
  R.box(0.08, 0.1, 2.64, 1.6, 0, 7, '#cbd5e1', '#94a3b8', '#64748b');
  // Glass body + potted plants visible inside
  R.box(0.12, 0.14, 2.56, 1.52, 7, 26, '#e0f2fe', '#bae6fd', '#7dd3fc');
  [0.5, 1.2, 1.9].forEach(x => {
    const [px, py] = R.pt(x, 0.85, 11);
    OK.blob(px, py, 4.2, '#3a9155', 0);
  });
  // White frame mullions & gable roof
  [0.12, 0.96, 1.8, 2.6].forEach(x => R.box(x, 0.14, 0.08, 1.52, 7, 26, '#f8fafc', '#e2e8f0', '#cbd5e1'));
  R.box(0.16, 0.2, 2.48, 1.4, 26, 30, '#e0f2fe', '#bae6fd', '#7dd3fc');
  R.box(0.32, 0.42, 2.16, 0.96, 30, 33.5, '#f8fafc', '#e2e8f0', '#cbd5e1');
  if (!R.flip) {
    R.faceL(1.12, 1.68, 1.702, 2, 23, '#f8fafc');
    R.faceL(1.18, 1.62, 1.704, 8, 21, o.night ? '#ffe7a3' : '#93c5fd');
  }
  if (o.night) {
    const [gx, gy] = R.pt(1.4, 0.95, 18);
    softGlow(K, gx, gy, 24, '#ffe7a3', 0.34);
  }
};

F.gardenGazebo = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  OK.box(0.14, 0.14, 1.72, 1.72, 0, 3, '#cbd5e1', '#94a3b8', '#64748b', 0.5);
  OK.box(0.24, 0.24, 1.52, 1.52, 3, 4.2, W_T, W_L, W_R, 0.4);
  // Built-in bench + 4 corner pillars
  OK.box(0.42, 0.34, 1.16, 0.36, 4.2, 9, W_L, W_R, '#4a321d', 0.2);
  [
    [0.24, 0.24],
    [1.62, 0.24],
    [0.24, 1.62],
    [1.62, 1.62],
  ].forEach(([x, y]) => OK.box(x, y, 0.14, 0.14, 4, 28, '#f8fafc', '#e2e8f0', '#cbd5e1', 0.1));
  // Tiered pagoda/gazebo roof
  const roof = o.christmas ? '#1f6b41' : '#7c472d';
  OK.box(0.08, 0.08, 1.84, 1.84, 28, 31.5, roof, shade(roof, -20), shade(roof, -35), 0.85);
  OK.box(0.32, 0.32, 1.36, 1.36, 31.5, 35, shade(roof, 10), roof, shade(roof, -20), 0.9);
  OK.box(0.68, 0.68, 0.64, 0.64, 35, 38, '#d4a72c', '#b45309', '#92400e', 0.7);
  if (o.christmas) {
    [0.4, 0.8, 1.2, 1.6].forEach((x, i) => {
      const [bx, by] = K.P(x, 1.88, 28);
      K.rect(bx - 1, by, 2.2, 2.2, XMAS[i % 4]);
    });
  }
  if (o.night) {
    const [gx, gy] = K.P(1.0, 1.0, 22);
    softGlow(K, gx, gy, 22, '#ffe7a3', 0.34);
  }
};

F.stoneWall = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.9, 0.45, 2, 1, true);
  R.box(0.02, 0.08, 1.86, 0.3, 0, 11, '#94a3b8', '#64748b', '#475569');
  R.box(0, 0.05, 1.9, 0.36, 11, 13, '#cbd5e1', '#94a3b8', '#64748b');
  [0.42, 0.96, 1.48].forEach(x => R.faceL(x, x + 0.04, 0.382, 1, 10.5, '#334155'));
  R.faceL(0.06, 1.82, 0.382, 5.4, 6, '#334155');
};

F.woodenSignpost = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = turn(OK, o.dir, 0.84, 0.84);
  R.box(0.36, 0.36, 0.12, 0.12, 0, 26, W_L, W_R, '#4a321d');
  R.box(0.16, 0.34, 0.54, 0.1, 20, 23.5, W_T, W_L, W_R);
  R.box(0.24, 0.36, 0.48, 0.1, 15, 18.2, '#c79a6b', W_T, W_L);
  R.box(0.46, 0.36, 0.14, 0.12, 23.5, 25, '#334155');
  const [lx, ly] = R.pt(0.56, 0.42, 22);
  K.rect(lx - 1.5, ly, 3, 3.5, o.night ? '#ffe7a3' : '#e2e8f0');
  if (o.night) softGlow(K, lx, ly + 1, 14, '#ffd166', 0.34);
};

F.steppingStonePad = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  [
    [0.52, 0.52, 7.5, 3.8],
    [1.36, 0.54, 8, 4],
    [0.62, 1.38, 8.2, 4.1],
    [1.42, 1.36, 7.2, 3.6],
    [0.98, 0.96, 6.2, 3.1],
  ].forEach(([x, y, rx, ry], i) => {
    const [sx, sy] = K.P(x, y, 0.4);
    OK.ell(sx, sy + 0.8, rx, ry, '#64748b', 0.3);
    OK.ell(sx, sy, rx - 0.8, ry - 0.4, i % 2 ? '#cbd5e1' : '#b8c4d4', 0.7);
  });
};

F.campfirePit = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const [cx, cy] = K.P(1.0, 1.0, 1);
  OK.ell(cx, cy, 13, 6.5, '#475569', 0.25);
  OK.ell(cx, cy, 9.5, 4.8, '#1e293b', 0);
  // Ring of 8 stones
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    OK.ell(cx + Math.cos(a) * 11, cy + Math.sin(a) * 5.4, 3.2, 2.2, i % 2 ? '#94a3b8' : '#64748b', 0.6);
  }
  // Crossed logs + flickering flames + sparks
  OK.line([cx - 6, cy + 1], [cx + 6, cy - 2], '#5c3a22', 3);
  OK.line([cx - 6, cy - 2], [cx + 6, cy + 1], '#7c5330', 3);
  const fl = Math.sin((t || 0) * 6) * 2.2;
  K.poly([[cx, cy - 13 - fl], [cx - 6, cy], [cx + 6, cy]], '#f97316');
  K.poly([[cx, cy - 9 - fl * 0.7], [cx - 3.5, cy], [cx + 3.5, cy]], '#facc15');
  const sp = ((t || 0) * 1.4) % 1;
  K.rect(cx - 2 + Math.sin((t || 0) * 5) * 4, cy - 14 - sp * 10, 2, 2, '#fde047');
  if (o.night) softGlow(K, cx, cy - 6, 28, '#ff9233', 0.42);
};

F.glampingTent = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir, 2.8, 1.8, 3, 2, false);
  // Wooden deck base + A-frame canvas tiers
  R.box(0.06, 0.08, 2.68, 1.64, 0, 2.2, W_T, W_L, W_R);
  R.box(0.16, 0.16, 2.48, 1.48, 2.2, 13, CREAM, CREAM_L, CREAM_R);
  R.box(0.32, 0.34, 2.16, 1.12, 13, 22, '#f5efe6', CREAM, CREAM_L);
  R.box(0.5, 0.56, 1.8, 0.68, 22, 29, '#f8fafc', '#f5efe6', CREAM);
  R.box(0.46, 0.84, 1.88, 0.12, 29, 31, W_L, W_R, '#4a321d');
  // Entrance flap + warm interior glow + bunting flags
  if (!R.flip) {
    R.faceL(1.02, 1.78, 1.642, 2.2, 16, o.night ? '#ffe7a3' : '#334155');
    R.faceL(0.84, 1.04, 1.644, 2.2, 15, '#c97c5d');
    R.faceL(1.76, 1.96, 1.644, 2.2, 15, '#c97c5d');
  }
  [0.6, 1.1, 1.6, 2.1].forEach((x, i) => {
    const [fx, fy] = R.pt(x, 1.56, 20);
    K.rect(fx - 1, fy, 2.4, 2.4, XMAS[i % 4]);
  });
  if (o.night) {
    const [gx, gy] = R.pt(1.4, 1.65, 11);
    softGlow(K, gx, gy, 24, '#ffd166', 0.38);
  }
};

F.picnicTable = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.85, 1.8, 2, 2, false);
  // Twin benches
  R.box(0.14, 0.14, 1.58, 0.34, 0, 6.5, W_L, W_R, '#4a321d');
  R.box(0.14, 1.32, 1.58, 0.34, 0, 6.5, W_L, W_R, '#4a321d');
  // Central table + legs + gingham runner + picnic basket
  [0.28, 1.44].forEach(x => R.box(x, 0.48, 0.14, 0.84, 0, 11.5, W_R, '#4a321d', '#3b2414'));
  R.box(0.1, 0.44, 1.66, 0.92, 11.5, 13.5, W_T, W_L, W_R);
  R.box(0.72, 0.46, 0.42, 0.88, 13.5, 13.9, '#e5484d', '#dc2626', '#b91c1c');
  R.box(0.32, 0.68, 0.34, 0.34, 13.5, 17.2, '#d4a72c', '#b45309', '#92400e');
};

F.treeHammock = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.85, 0.72, 2, 1, true);
  [0.1, 1.62].forEach(x => R.box(x, 0.28, 0.14, 0.16, 0, 18, W_L, W_R, '#4a321d'));
  const sw = Math.sin((t || 0) * 2.2) * 1.4;
  const p0 = R.pt(0.18, 0.36, 15),
    p1 = R.pt(0.92, 0.36, 8.5 + sw),
    p2 = R.pt(1.66, 0.36, 15);
  OK.line(p0, p1, '#cbd5e1', 1.5);
  OK.line(p1, p2, '#cbd5e1', 1.5);
  OK.poly([[p0[0], p0[1] + 2], [p1[0] - 5, p1[1] + 4], [p1[0] + 5, p1[1] + 4], [p2[0], p2[1] + 2]], '#e07a5f');
  OK.poly([[p0[0] + 4, p0[1] + 2], [p1[0] - 2, p1[1] + 3], [p1[0] + 2, p1[1] + 3], [p2[0] - 4, p2[1] + 2]], CREAM);
};

F.stargazeTelescope = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = turn(OK, o.dir, 0.84, 0.84);
  const top = R.pt(0.42, 0.42, 15);
  [
    [0.2, 0.22],
    [0.64, 0.22],
    [0.42, 0.68],
  ].forEach(([x, y]) => OK.line(top, R.pt(x, y, 0), W_L, 2));
  const a = R.pt(0.26, 0.34, 14),
    b = R.pt(0.68, 0.56, 22);
  OK.line(a, b, '#d4a72c', 4.5);
  OK.line(a, b, '#fde68a', 1.8);
  const [lx, ly] = R.pt(0.24, 0.62, 3);
  K.rect(lx - 1.5, ly - 2, 3, 4, o.night ? '#ffe7a3' : '#94a3b8');
  if (o.night) softGlow(K, lx, ly, 12, '#ffd166', 0.32);
};

F.outdoorEasel = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = turn(OK, o.dir, 0.82, 0.82);
  const apex = R.pt(0.41, 0.34, 24);
  OK.line(apex, R.pt(0.2, 0.54, 0), W_L, 2);
  OK.line(apex, R.pt(0.62, 0.54, 0), W_L, 2);
  OK.line(apex, R.pt(0.41, 0.16, 0), W_R, 1.8);
  R.box(0.18, 0.36, 0.46, 0.08, 10, 22, '#f8fafc', '#e2e8f0', '#cbd5e1');
  if (!R.flip) {
    R.faceL(0.22, 0.6, 0.442, 16, 21, '#38bdf8');
    R.faceL(0.22, 0.6, 0.442, 11, 16, '#46a758');
    R.faceL(0.46, 0.56, 0.444, 18.5, 20, '#fde047');
  }
};

F.picnicBlanket = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const pts = [K.P(0.12, 0.12, 0.3), K.P(1.88, 0.12, 0.3), K.P(1.88, 1.88, 0.3), K.P(0.12, 1.88, 0.3)];
  OK.poly(pts, '#f8fafc');
  const inner = [K.P(0.24, 0.24, 0.36), K.P(1.76, 0.24, 0.36), K.P(1.76, 1.76, 0.36), K.P(0.24, 1.76, 0.36)];
  OK.poly(inner, '#e5484d');
  const mid = [K.P(0.46, 0.46, 0.42), K.P(1.54, 0.46, 0.42), K.P(1.54, 1.54, 0.42), K.P(0.46, 1.54, 0.42)];
  OK.poly(mid, '#fecaca');
  OK.box(0.48, 0.48, 0.42, 0.34, 0.5, 4.8, '#d4a72c', '#b45309', '#92400e', 0.3);
  OK.box(1.1, 1.05, 0.34, 0.28, 0.5, 1.5, '#f8fafc', '#cbd5e1', '#94a3b8', 0.2);
  OK.cyl(1.2, 0.65, 0.5, 3.2, 0.12, '#38bdf8', '#0284c7', 0.2);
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
