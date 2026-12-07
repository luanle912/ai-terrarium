// Outdoor Phase 2A — Group A: Botanical Flora & Natural Terrain (10 assets).
// Full outdoorKit support (night tone, winter snow, 4 seasons, Christmas variants) + softGlow.
import { F, shade } from './decor-kit.js';
import { fitTurn } from './decor-room.js';
import { outdoorKit, softGlow } from './decor-garden.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

const XMAS = ['#ff5a5f', '#ffd166', '#50fa7b', '#38bdf8'];
const W_T = '#b68657',
  W_L = '#8f653c',
  W_R = '#6e4c2b';

F.treePine = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  OK.cyl(0.5, 0.5, 0, 9, 0.14, '#7c5330', '#5c3a22', 0.1);
  const tiers = [
    [10, 12.5, 6.2, '#1d5c3a'],
    [17, 10.5, 5.4, '#246e46'],
    [24, 8.2, 4.4, '#2e8556'],
    [30, 5.6, 3.2, '#3a9b66'],
  ];
  tiers.forEach(([z, rx, ry, c]) => {
    const [cx, cy] = K.P(0.5, 0.5, z);
    OK.ell(cx, cy + 1.2, rx, ry, shade(c, -18), 0.15);
    OK.ell(cx, cy - 0.8, rx * 0.9, ry * 0.85, c, 0.85);
  });
  const [tx, ty] = K.P(0.5, 0.5, 35);
  OK.poly([[tx, ty - 5], [tx - 4.5, ty + 2], [tx + 4.5, ty + 2]], '#3a9b66');
  if (o.christmas) {
    const ph = Math.floor((t || 0) * 3);
    [
      [12, -7, 0],
      [13, 6, 1],
      [19, -5, 2],
      [20, 5, 3],
      [26, -3, 0],
      [27, 3, 1],
    ].forEach(([z, dx, i]) => {
      const [bx, by] = K.P(0.5, 0.5, z);
      K.rect(bx + dx - 1, by, 2.2, 2.2, XMAS[(ph + i) % 4]);
    });
    K.rect(tx - 1.5, ty - 6.5, 3, 3, '#ffd166');
    if (o.night) softGlow(K, tx, ty + 6, 20, '#ffd166', 0.32);
  }
};

F.treeMaple = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const s = o.season || 'summer';
  const pal =
    s === 'autumn'
      ? ['#c94a29', '#e07a3c', '#f59e0b']
      : s === 'spring'
        ? ['#46a758', '#68c16f', '#f9a8d4']
        : s === 'winter'
          ? ['#8fa3b8', '#b8c7d9', '#dce6f4']
          : ['#2e8556', '#46a758', '#68c16f'];
  OK.cyl(0.5, 0.5, 0, 14, 0.14, '#7c5330', '#5c3a22', 0.15);
  const [cx, cy] = K.P(0.5, 0.5, 21);
  OK.blob(cx - 5, cy + 2, 7.5, pal[0], 0.55);
  OK.blob(cx + 5, cy + 2, 7.5, pal[0], 0.55);
  OK.blob(cx, cy - 3, 8.5, pal[1], 0.75);
  OK.blob(cx - 3, cy - 5, 5.5, pal[2], 0.85);
  OK.blob(cx + 4, cy - 2, 5, pal[2], 0.85);
  // Animated drifting leaf
  const p = ((t || 0) * 0.8) % 1;
  const [lx, ly] = K.P(0.5, 0.5, 16 - p * 12);
  K.rect(lx + Math.sin((t || 0) * 4) * 5, ly, 2, 1.8, pal[2]);
};

F.treeWillow = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const s = o.season || 'summer';
  const c0 = s === 'autumn' ? '#9c9e3a' : s === 'winter' ? '#8ea5b8' : '#3a8f5c';
  const c1 = s === 'autumn' ? '#c9bf4a' : s === 'winter' ? '#b8cadb' : '#5cb87a';
  OK.cyl(0.5, 0.5, 0, 15, 0.15, '#705036', '#543b27', 0.15);
  const [cx, cy] = K.P(0.5, 0.5, 23);
  OK.ell(cx, cy, 12.5, 7, c0, 0.7);
  OK.ell(cx, cy - 2.5, 10, 5.5, c1, 0.85);
  const sway = Math.sin((t || 0) * 2.2) * 1.8;
  [-9, -5.5, -2, 1.5, 5, 8.5].forEach((dx, i) => {
    const len = 11 + (i % 2) * 4;
    OK.line([cx + dx, cy + 1], [cx + dx + sway, cy + len], i % 2 ? c1 : c0, 1.8);
  });
};

F.hedgeTrim = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.88, 0.66, 2, 1, true);
  R.box(0.04, 0.08, 1.8, 0.5, 0, 2.6, '#94a3b8', '#64748b', '#475569');
  R.box(0.06, 0.1, 1.76, 0.46, 2.6, 13.5, '#3a9155', '#2b7342', '#1f5731');
  R.box(0.1, 0.14, 1.68, 0.38, 13.5, 15, '#4ca868', '#3a9155', '#2b7342');
  if (o.season === 'spring') {
    [0.35, 0.78, 1.22, 1.58].forEach((x, i) => {
      const [fx, fy] = R.pt(x, 0.45, 11 + (i % 2) * 2.5);
      K.rect(fx - 1, fy - 1, 2.2, 2.2, i % 2 ? '#f9a8d4' : '#fde047');
    });
  }
  if (o.christmas) {
    const ph = Math.floor((t || 0) * 3);
    [0.25, 0.65, 1.05, 1.45, 1.7].forEach((x, i) => {
      const [bx, by] = R.pt(x, 0.58, 10 + (i % 2) * 2);
      const col = XMAS[(ph + i) % 4];
      K.rect(bx - 1, by - 1, 2.2, 2.2, col);
      if (o.night && i === 2) softGlow(K, bx, by, 14, '#ffd166', 0.25);
    });
  }
};

F.hedgeCorner = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  OK.box(0.2, 0.2, 0.6, 0.6, 0, 6, '#cbd5e1', '#94a3b8', '#64748b', 0.3);
  OK.box(0.16, 0.16, 0.68, 0.68, 5.5, 7, '#e2e8f0', '#cbd5e1', '#94a3b8', 0.6);
  OK.cyl(0.5, 0.5, 7, 10, 0.08, '#6b4428', '#52341e', 0);
  const [cx, cy] = K.P(0.5, 0.5, 15);
  OK.ell(cx, cy + 1, 7.5, 6.5, '#2b7342', 0.2);
  OK.ell(cx, cy - 0.6, 6.8, 5.8, '#46a758', 0.8);
  OK.ell(cx - 1.5, cy - 2, 3.2, 2.4, '#68c16f', 0.9);
};

F.wildflowerPatch = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const s = o.season || 'summer';
  const fl =
    s === 'spring'
      ? ['#f9a8d4', '#fbcfe8', '#fde047', '#c4b5fd']
      : s === 'autumn'
        ? ['#f59e0b', '#fb923c', '#fde047', '#e07a5f']
        : s === 'winter'
          ? ['#e2e8f0', '#cbd5e1', '#bae6fd', '#f8fafc']
          : ['#fde047', '#fb7185', '#a78bfa', '#38bdf8'];
  const [cx, cy] = K.P(1.0, 1.0, 0.4);
  OK.ell(cx, cy, 20, 10, '#4ca868', 0.75);
  [
    [0.45, 0.55],
    [0.85, 0.4],
    [1.35, 0.6],
    [0.65, 1.1],
    [1.15, 1.0],
    [1.55, 1.2],
    [0.85, 1.55],
    [1.3, 1.45],
  ].forEach(([x, y], i) => {
    const [fx, fy] = K.P(x, y, 1.2);
    OK.rect(fx - 2, fy, 4, 2, '#2e8556', 0.3);
    K.rect(fx - 1, fy - 2, 2.4, 2.4, fl[i % 4]);
  });
};

F.veggiePatch = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.85, 0.85, 2, 1, false);
  R.box(0.06, 0.08, 1.73, 0.7, 0, 5.2, W_T, W_L, W_R);
  R.box(0.14, 0.16, 1.57, 0.54, 4.2, 5.4, '#5c3a22', '#4a2e1a', '#3b2414');
  const crop = o.season === 'winter' ? '#cbd5e1' : o.season === 'autumn' ? '#f97316' : '#e5484d';
  [0.32, 0.68, 1.04, 1.4].forEach((x, i) => {
    const [px, py] = R.pt(x, 0.42, 6.2);
    OK.blob(px, py, 3.6, '#3a9155', 0.4);
    K.rect(px - 1.2, py - 1.5, 2.2, 2.2, i % 2 ? '#86efac' : crop);
  });
};

F.mossBoulders = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.8, 0.82, 2, 1, false);
  const [a, b] = R.pt(0.62, 0.44, 5),
    [c, d] = R.pt(1.24, 0.48, 3.5),
    [e, f] = R.pt(0.92, 0.62, 2);
  OK.ell(a, b, 10, 7.5, '#64748b', 0.45);
  OK.ell(a - 1, b - 2.5, 7, 4.5, '#94a3b8', 0.75);
  OK.ell(a + 2, b - 3.5, 4.5, 2.2, '#4ca868', 0.6);
  OK.ell(c, d, 8, 5.5, '#475569', 0.45);
  OK.ell(c - 1, d - 1.5, 5.5, 3.5, '#94a3b8', 0.75);
  OK.ell(e, f, 5.5, 3.5, '#64748b', 0.5);
};

F.treeStump = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  OK.cyl(0.5, 0.5, 0, 7.5, 0.3, '#8a5a3a', '#6b4428', 0.75);
  OK.cyl(0.5, 0.5, 7.2, 7.8, 0.24, '#d6b588', '#b89468', 0.7);
  const [mx, my] = K.P(0.68, 0.66, 3.5);
  const cap = o.night ? '#8be9fd' : '#f472b6';
  OK.rect(mx - 1, my, 2, 3, '#f8fafc', 0);
  K.ell(mx, my - 0.8, 3.2, 2, cap);
  if (o.night) softGlow(K, mx, my - 1, 14, '#38bdf8', 0.34);
};

F.bambooGrove = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const sw = Math.sin((t || 0) * 2.4) * 1.4;
  [
    [0.34, 0.38, 28],
    [0.54, 0.46, 34],
    [0.68, 0.6, 25],
    [0.42, 0.62, 22],
  ].forEach(([x, y, h], i) => {
    const [bx, by] = K.P(x, y, 0),
      [tx, ty] = K.P(x, y, h);
    OK.line([bx, by], [tx + sw, ty], i % 2 ? '#4ca868' : '#3a8f5c', 2.4);
    OK.blob(tx + sw, ty, 4.2, i % 2 ? '#68c16f' : '#46a758', 0.65);
  });
};

const FL_O = { dir: 'front', night: false, snow: 0, season: 'summer', christmas: false, C: null };
const setFL = (K, st) => {
  FL_O.night = Light.night(st.df);
  FL_O.snow = st.snow || 0;
  FL_O.season = (st.look && st.look.season) || 'summer';
  FL_O.christmas = !!(
    st.look &&
    ((st.look.event && st.look.event.key === 'christmas') || (st.look.extras && st.look.extras.size > 0))
  );
  FL_O.C = K.C || null;
};
const regF1 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    setFL(K, st);
    fn(K.kit, t, FL_O);
  });
const regF2 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    FL_O.dir = ItemPaint.rotOf(inst, Catalog.get(id)) & 1 ? 'side' : 'front';
    setFL(K, st);
    fn(K.kit, t, FL_O);
  });

[
  ['tree-pine', F.treePine],
  ['tree-maple', F.treeMaple],
  ['tree-willow', F.treeWillow],
  ['hedge-corner', F.hedgeCorner],
  ['wildflower-patch', F.wildflowerPatch],
  ['tree-stump', F.treeStump],
  ['bamboo-grove', F.bambooGrove],
].forEach(([id, fn]) => regF1(id, fn));
[
  ['hedge-trim', F.hedgeTrim],
  ['veggie-patch', F.veggiePatch],
  ['moss-boulders', F.mossBoulders],
].forEach(([id, fn]) => regF2(id, fn));
