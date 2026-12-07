// Outdoor Phase 2A — Group A: High-Detail Botanical Flora & Natural Terrain (10 assets).
// Handcrafted multi-layered silhouettes, bark/stone textures, ground shadows, 4-season palettes & Xmas glow.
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
  const [gx, gy] = K.P(0.5, 0.5, 0);
  K.alpha(0.24, () => K.ell(gx, gy + 1, 13, 6.2, '#0f172a'));
  // Bark trunk + roots
  OK.cyl(0.5, 0.5, 0, 10, 0.15, '#7c5330', '#54351e', 0.1);
  OK.rect(gx - 3.5, gy - 2, 2.5, 2, '#5c3a22', 0.2);
  OK.rect(gx + 1.5, gy - 1.5, 2.5, 2, '#4a2e1a', 0.2);
  // 5 layered bough tiers with jagged shadows & bright highlights
  const tiers = [
    [9, 13.5, 7, '#164a2e', '#1f633e'],
    [15, 11.8, 6.2, '#1b5736', '#267549'],
    [21, 9.8, 5.4, '#216640', '#2e8856'],
    [27, 7.6, 4.4, '#28784b', '#389c64'],
    [32, 5.2, 3.4, '#2f8a57', '#46b275'],
  ];
  tiers.forEach(([z, w, h, c0, c1]) => {
    const [cx, cy] = K.P(0.5, 0.5, z);
    OK.poly([[cx, cy - h - 2], [cx - w, cy + 2], [cx, cy + 4.5], [cx + w, cy + 2]], c0);
    OK.poly([[cx, cy - h - 2], [cx - w * 0.82, cy + 0.5], [cx, cy + 2.5], [cx + w * 0.82, cy + 0.5]], c1);
    if (o.snow > 0.1) {
      OK.poly([[cx, cy - h - 2], [cx - w * 0.55, cy - 1.5], [cx, cy - 0.5], [cx + w * 0.55, cy - 1.5]], '#dce6f4');
    }
  });
  const [tx, ty] = K.P(0.5, 0.5, 38);
  if (o.christmas) {
    const ph = Math.floor((t || 0) * 3);
    [
      [11, -8, 0], [12, 0, 1], [11, 7, 2],
      [17, -6, 3], [18, 2, 0], [17, 6, 1],
      [23, -4, 2], [24, 4, 3], [29, -2, 0], [29, 2, 1],
    ].forEach(([z, dx, i]) => {
      const [bx, by] = K.P(0.5, 0.5, z);
      K.rect(bx + dx - 1, by, 2.4, 2.4, XMAS[(ph + i) % 4]);
    });
    K.poly([[tx, ty - 4], [tx - 3, ty], [tx + 3, ty]], '#ffd166');
    K.rect(tx - 1.5, ty - 2, 3, 3, '#fff4cc');
    if (o.night) softGlow(K, tx, ty + 10, 22, '#ffd166', 0.36);
  }
};

F.treeMaple = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const s = o.season || 'summer';
  const pal =
    s === 'autumn'
      ? ['#9e2a1c', '#c94a29', '#e07a3c', '#f59e0b']
      : s === 'spring'
        ? ['#2b7342', '#46a758', '#68c16f', '#f9a8d4']
        : s === 'winter'
          ? ['#64748b', '#8fa3b8', '#b8c7d9', '#dce6f4']
          : ['#1f633e', '#2e8556', '#46a758', '#86efac'];
  const [gx, gy] = K.P(0.5, 0.5, 0);
  K.alpha(0.24, () => K.ell(gx, gy + 1, 12.5, 6, '#0f172a'));
  // Trunk + forked Y branches
  OK.cyl(0.5, 0.5, 0, 13, 0.14, '#7c5330', '#54351e', 0.1);
  OK.line(K.P(0.5, 0.5, 11), K.P(0.32, 0.45, 19), '#5c3a22', 2.6);
  OK.line(K.P(0.5, 0.5, 12), K.P(0.68, 0.52, 20), '#5c3a22', 2.4);
  // Multi-cluster lush crown (7 depth-shaded blobs)
  const [cx, cy] = K.P(0.5, 0.5, 22);
  OK.blob(cx - 7, cy + 3, 6.2, pal[0], 0.35);
  OK.blob(cx + 7, cy + 3, 6.2, pal[0], 0.35);
  OK.blob(cx, cy + 2, 7.5, pal[1], 0.5);
  OK.blob(cx - 5, cy - 2, 6.8, pal[1], 0.65);
  OK.blob(cx + 5, cy - 2, 6.4, pal[2], 0.7);
  OK.blob(cx - 2, cy - 6, 5.8, pal[2], 0.8);
  OK.blob(cx + 2, cy - 5, 4.6, pal[3], 0.9);
  // 2 drifting animated leaves
  for (let i = 0; i < 2; i++) {
    const p = ((t || 0) * 0.75 + i * 0.5) % 1;
    const [lx, ly] = K.P(0.5, 0.5, 18 - p * 15);
    K.rect(lx + Math.sin((t || 0) * 4 + i * 3) * 6, ly, 2.2, 1.8, pal[3 - i]);
  }
};

F.treeWillow = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const s = o.season || 'summer';
  const c0 = s === 'autumn' ? '#7a7d2b' : s === 'winter' ? '#64748b' : '#266b43';
  const c1 = s === 'autumn' ? '#a8a838' : s === 'winter' ? '#94a3b8' : '#3a8f5c';
  const c2 = s === 'autumn' ? '#d4c950' : s === 'winter' ? '#cbd5e1' : '#68c16f';
  const [gx, gy] = K.P(0.5, 0.5, 0);
  K.alpha(0.24, () => K.ell(gx, gy + 1, 13, 6.2, '#0f172a'));
  OK.cyl(0.5, 0.5, 0, 16, 0.16, '#6e4e35', '#4f3624', 0.15);
  const [cx, cy] = K.P(0.5, 0.5, 24);
  OK.blob(cx - 6, cy + 1, 6.5, c0, 0.5);
  OK.blob(cx + 6, cy + 1, 6.5, c0, 0.5);
  OK.blob(cx, cy - 2, 8.2, c1, 0.75);
  OK.blob(cx - 2, cy - 5, 5.4, c2, 0.85);
  const sw = Math.sin((t || 0) * 2.2) * 2;
  [-10, -7.5, -5, -2.5, 0, 2.5, 5, 7.5, 10].forEach((dx, i) => {
    const len = 11 + (i % 3) * 3.5;
    OK.line([cx + dx, cy + 1], [cx + dx + sw * 0.6, cy + len * 0.5], i % 2 ? c1 : c0, 1.8);
    OK.line([cx + dx + sw * 0.6, cy + len * 0.5], [cx + dx + sw, cy + len], i % 2 ? c2 : c1, 1.5);
  });
};

F.hedgeTrim = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.88, 0.66, 2, 1, true);
  // Stone curb + sculpted boxwood + dappled leaf texture
  R.box(0.02, 0.06, 1.84, 0.54, 0, 3, '#94a3b8', '#64748b', '#475569');
  R.box(0.06, 0.1, 1.76, 0.46, 3, 13.5, '#2e7d47', '#236137', '#194728');
  R.box(0.1, 0.14, 1.68, 0.38, 13.5, 15.2, '#46a758', '#34854c', '#236137');
  [0.24, 0.56, 0.9, 1.24, 1.56].forEach((x, i) => {
    const [lx, ly] = R.pt(x, 0.34, 15.3);
    OK.ell(lx, ly, 3.2, 1.8, i % 2 ? '#68c16f' : '#3a9155', 0.85);
  });
  if (o.season === 'spring') {
    [0.3, 0.7, 1.1, 1.5].forEach((x, i) => {
      const [fx, fy] = R.pt(x, 0.54, 9.5 + (i % 2) * 3);
      K.rect(fx - 1.2, fy - 1.2, 2.4, 2.4, i % 2 ? '#f9a8d4' : '#fde047');
    });
  }
  if (o.christmas) {
    const ph = Math.floor((t || 0) * 3);
    [0.22, 0.58, 0.94, 1.3, 1.66].forEach((x, i) => {
      const [bx, by] = R.pt(x, 0.58, 9.5 + (i % 2) * 2.5);
      K.rect(bx - 1.2, by - 1.2, 2.4, 2.4, XMAS[(ph + i) % 4]);
      if (o.night && i === 2) softGlow(K, bx, by, 16, '#ffd166', 0.28);
    });
  }
};

F.hedgeCorner = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  OK.box(0.2, 0.2, 0.6, 0.6, 0, 5.5, '#cbd5e1', '#94a3b8', '#64748b', 0.3);
  OK.box(0.15, 0.15, 0.7, 0.7, 5.5, 7, '#f1f5f9', '#cbd5e1', '#94a3b8', 0.65);
  OK.box(0.24, 0.24, 0.52, 0.52, 6.8, 7.4, '#5c3a22', '#4a2e1a', '#3b2414', 0.2);
  OK.cyl(0.5, 0.5, 7.2, 10.5, 0.08, '#7c5330', '#5c3a22', 0);
  const [cx, cy] = K.P(0.5, 0.5, 15.5);
  OK.ell(cx, cy + 1.5, 8, 6.8, '#1f5c35', 0.2);
  OK.ell(cx, cy - 0.5, 7.2, 6, '#3a9155', 0.75);
  OK.ell(cx - 2, cy - 2.2, 3.8, 2.8, '#68c16f', 0.85);
  OK.ell(cx + 2.5, cy - 1, 2.4, 1.8, '#46a758', 0.8);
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
  const [cx, cy] = K.P(1.0, 1.0, 0.3);
  OK.ell(cx, cy, 21, 10.5, '#3a8f5c', 0.7);
  OK.ell(cx - 2, cy - 1, 16, 8, '#4ca868', 0.75);
  [
    [0.38, 0.52], [0.75, 0.36], [1.18, 0.44], [1.56, 0.65],
    [0.52, 1.02], [0.95, 0.9], [1.38, 1.04], [1.66, 1.25],
    [0.65, 1.48], [1.08, 1.52], [1.42, 1.44], [0.85, 1.22],
  ].forEach(([x, y], i) => {
    const [fx, fy] = K.P(x, y, 1.2);
    OK.rect(fx - 2, fy + 0.5, 4, 1.8, '#266b43', 0.25);
    K.rect(fx - 1.2, fy - 2, 2.6, 2.6, fl[i % 4]);
    K.rect(fx - 0.4, fy - 1.2, 1, 1, '#fffbeb');
  });
};

F.veggiePatch = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.86, 0.86, 2, 1, false);
  // Corner timber posts + plank walls + furrowed soil
  R.box(0.06, 0.08, 1.74, 0.7, 0, 5.4, W_T, W_L, W_R);
  [0.06, 1.72].forEach(x => {
    R.box(x, 0.06, 0.08, 0.08, 0, 6.2, W_L, W_R, '#4a321d');
    R.box(x, 0.72, 0.08, 0.08, 0, 6.2, W_L, W_R, '#4a321d');
  });
  R.box(0.14, 0.16, 1.58, 0.54, 4.4, 5.6, '#5c3a22', '#4a2e1a', '#3b2414');
  // 2 rows of crops + tomato stakes
  const crop = o.season === 'winter' ? '#cbd5e1' : o.season === 'autumn' ? '#f97316' : '#e5484d';
  [0.32, 0.66, 1.0, 1.34, 1.58].forEach((x, i) => {
    const [px, py] = R.pt(x, 0.34 + (i % 2) * 0.22, 6.4);
    OK.blob(px, py, 3.6, i % 2 ? '#46a758' : '#2e8556', 0.4);
    K.rect(px - 1.4, py - 1.6, 2.4, 2.4, i % 2 ? '#86efac' : crop);
    if (i < 2) OK.line([px, py + 1], [px, py - 5], '#8a5a3a', 1.4);
  });
};

F.mossBoulders = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.82, 0.84, 2, 1, false);
  const [a, b] = R.pt(0.62, 0.44, 5.5),
    [c, d] = R.pt(1.26, 0.48, 3.8),
    [e, f] = R.pt(0.95, 0.66, 2),
    [sx, sy] = R.pt(0.92, 0.5, 0);
  K.alpha(0.22, () => K.ell(sx, sy + 1, 15, 7, '#0f172a'));
  OK.ell(a, b, 10.5, 7.8, '#475569', 0.4);
  OK.ell(a - 1.2, b - 2.4, 7.8, 5, '#7c8ea6', 0.7);
  OK.ell(a - 2.5, b - 3.6, 4.2, 2.2, '#cbd5e1', 0.85);
  OK.ell(a + 2.5, b - 3.2, 5, 2.4, '#4ca868', 0.65);
  OK.ell(c, d, 8.2, 5.8, '#475569', 0.4);
  OK.ell(c - 1, d - 1.6, 5.8, 3.6, '#94a3b8', 0.75);
  OK.ell(c + 1.5, d - 2, 3.2, 1.6, '#3a9155', 0.6);
  OK.ell(e, f, 5.4, 3.4, '#64748b', 0.5);
  OK.ell(e - 1, f - 1, 3.2, 1.8, '#94a3b8', 0.75);
};

F.treeStump = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const [gx, gy] = K.P(0.5, 0.5, 0);
  K.alpha(0.22, () => K.ell(gx, gy + 1, 10, 5, '#0f172a'));
  OK.cyl(0.5, 0.5, 0, 7.6, 0.31, '#7c5330', '#5c3a22', 0.7);
  OK.cyl(0.5, 0.5, 7.2, 8, 0.26, '#e0c094', '#c7a474', 0.75);
  const [tx, ty] = K.P(0.5, 0.5, 8);
  OK.ell(tx, ty, 4.2, 2.1, '#a87d52', 0.4);
  OK.ell(tx, ty, 2, 1, '#8a5a3a', 0.3);
  // Moss tuft + twin glowing mushrooms
  const [mx, my] = K.P(0.68, 0.66, 3.5);
  const cap = o.night ? '#8be9fd' : '#f472b6';
  OK.rect(mx - 1, my, 2, 3.2, '#f8fafc', 0);
  K.ell(mx, my - 0.8, 3.5, 2.2, cap);
  OK.rect(mx - 4.5, my + 1.5, 1.5, 2.4, '#f8fafc', 0);
  K.ell(mx - 3.8, my + 1, 2.2, 1.4, cap);
  if (o.night) softGlow(K, mx - 1, my, 16, '#38bdf8', 0.36);
};

F.bambooGrove = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const [gx, gy] = K.P(0.5, 0.5, 0);
  K.alpha(0.2, () => K.ell(gx, gy + 1, 10, 4.8, '#0f172a'));
  const sw = Math.sin((t || 0) * 2.4) * 1.5;
  [
    [0.32, 0.38, 29],
    [0.52, 0.44, 35],
    [0.68, 0.58, 26],
    [0.42, 0.64, 23],
  ].forEach(([x, y, h], i) => {
    const [bx, by] = K.P(x, y, 0),
      [tx, ty] = K.P(x, y, h);
    OK.line([bx, by], [tx + sw, ty], i % 2 ? '#4ca868' : '#32824d', 2.6);
    // Bamboo node rings
    for (let k = 1; k <= 3; k++) {
      const f = k / 4;
      OK.rect(bx + (tx + sw - bx) * f - 1.5, by + (ty - by) * f, 3, 1.2, '#1f5731', 0.2);
    }
    OK.blob(tx + sw, ty, 4.6, i % 2 ? '#68c16f' : '#46a758', 0.7);
    OK.blob(tx + sw - 3, ty + 3, 3.2, '#3a9155', 0.5);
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
