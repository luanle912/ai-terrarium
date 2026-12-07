// UI enhancement assets registered into F & ItemPaint: nightstand (with night lamp), small rug, sideboard, wooden
// room divider, 2.5D wall shelf with trailing plant, ceiling fan, and outdoor wooden fence.
import { F, shade } from './decor-kit.js';
import { outdoorKit } from './decor-garden.js';
import { fitTurn, turn } from './decor-room.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';
import { THEMES } from './office-themes.js';

F.nightstand = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.65, 0.6);
  const w = '#a86b45',
    wD = '#5c3a22';
  [
    [0.08, 0.08],
    [0.5, 0.08],
    [0.08, 0.46],
    [0.5, 0.46],
  ].forEach(([x, y]) => R.box(x, y, 0.06, 0.06, 0, 2, wD));
  R.box(0.05, 0.05, 0.55, 0.5, 2, 11, w, shade(w, -20), shade(w, -35));
  R.faceL(0.1, 0.55, 0.552, 3, 6, '#8a5a3a');
  R.faceL(0.1, 0.55, 0.552, 7, 10, '#8a5a3a');
  [4.5, 8.5].forEach(z => {
    const [kx, ky] = R.pt(0.32, 0.56, z);
    K.rect(kx - 1, ky, 2, 1, '#ffd166');
  });
  if (o.night) {
    K.alpha(0.24, () => {
      const [gx, gy] = R.pt(0.32, 0.3, 12);
      K.ell(gx, gy, 10, 5, '#ffd166');
    });
  }
  const [lx, ly] = R.pt(0.32, 0.28, 11);
  K.cyl(R.d === 'e' ? 0.28 : 0.32, R.d === 'e' ? 0.32 : 0.28, 11, 14, 0.08, '#c46a48', '#a5573b');
  K.rect(lx - 1, ly - 5, 2, 2, '#5c3a22');
  K.rect(lx - 4, ly - 9, 8, 5, o.night ? '#fff3b0' : '#f3efe6');
  K.rect(lx + 1, ly - 9, 3, 5, o.night ? '#ffd166' : '#dfd8c8');
};

F.rugSmall = K => {
  const { poly, P, rect } = K;
  const cols = ['#c46a48', '#e8d9bf', '#2f5f73', '#d9a441'];
  poly([P(0.1, 0.1), P(1.9, 0.1), P(1.9, 1.9), P(0.1, 1.9)], cols[0]);
  poly([P(0.24, 0.24), P(1.76, 0.24), P(1.76, 1.76), P(0.24, 1.76)], cols[1]);
  poly([P(0.45, 0.45), P(1.55, 0.45), P(1.55, 1.55), P(0.45, 1.55)], cols[2]);
  poly([P(1.0, 0.62), P(1.38, 1.0), P(1.0, 1.38), P(0.62, 1.0)], cols[3]);
  for (let k = 0; k < 6; k++) {
    const [fx, fy] = P(0.25 + k * 0.3, 1.92);
    rect(fx, fy, 1, 2, '#f2ead9');
  }
};

F.sideboard = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 1.75, 0.52, 2, 1, true);
  const w = '#8a5a3a',
    wD = '#5c3a22';
  [
    [0.06, 0.06],
    [1.62, 0.06],
    [0.06, 0.4],
    [1.62, 0.4],
  ].forEach(([x, y]) => R.box(x, y, 0.07, 0.07, 0, 3, wD));
  R.box(0, 0, 1.75, 0.52, 3, 17, w, shade(w, -20), shade(w, -35));
  R.box(-0.02, -0.02, 1.79, 0.56, 17, 18.2, '#a06b45', w, wD);
  [0.08, 0.62, 1.16].forEach(sx => {
    R.faceL(sx, sx + 0.5, 0.522, 4.5, 15.5, '#754b2e');
    const [kx, ky] = R.pt(sx + 0.25, 0.53, 12);
    K.rect(kx - 1, ky, 3, 1, '#ffd166');
  });
  // Books, ceramic vase & small plant on top
  R.box(0.18, 0.14, 0.36, 0.24, 18.2, 19.6, '#3e8ed0');
  R.box(0.22, 0.16, 0.3, 0.2, 19.6, 20.6, '#e5484d');
  R.box(1.28, 0.16, 0.22, 0.22, 18.2, 21.2, '#c46a48');
  const [px, py] = R.pt(1.39, 0.27, 21.2);
  K.rect(px - 2, py - 5, 4, 5, '#46a758');
  K.rect(px - 4, py - 3, 2, 2, '#2e8556');
  K.rect(px + 2, py - 4, 2, 2, '#6fae5f');
};

F.roomDivider = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 1.8, 0.22, 2, 1, true);
  const frame = '#7a4f2f',
    shoji = '#f3efe6';
  [0.04, 0.64, 1.24].forEach((px, idx) => {
    const py = idx === 1 ? 0.08 : 0.02;
    R.box(px, py, 0.54, 0.12, 0, 40, frame, shade(frame, -20), shade(frame, -35));
    R.faceL(px + 0.06, px + 0.48, py + 0.122, 4, 37, shoji);
    for (let s = 1; s <= 3; s++) R.faceL(px + s * 0.12, px + s * 0.12 + 0.02, py + 0.124, 4, 37, '#c79a6b');
    R.faceL(px + 0.06, px + 0.48, py + 0.124, 20, 21.2, '#c79a6b');
  });
};

F.wallShelf = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.25, 0.3, 0.53125); // centred on its 2 cells
  const wood = '#a86b45';
  R.box(0.05, 0, 1.15, 0.28, 38, 40, wood, shade(wood, -20), shade(wood, -35));
  [0.2, 1.0].forEach(bx => R.box(bx, 0, 0.06, 0.22, 34, 38, '#5c3a22'));
  // Books + trailing plant
  [
    [0.14, 7, '#e5484d'],
    [0.24, 8, '#3e8ed0'],
    [0.34, 6.5, '#f5a524'],
  ].forEach(([bx, h, c]) => R.box(bx, 0.06, 0.08, 0.16, 40, 40 + h, c));
  R.box(0.84, 0.06, 0.18, 0.18, 40, 44, '#c46a48');
  const [px, py] = R.pt(0.93, 0.15, 44);
  K.rect(px - 3, py - 4, 6, 4, '#46a758');
  K.rect(px - 1, py, 2, 5, '#2e8556');
  K.rect(px + 2, py + 1, 2, 4, '#6fae5f');
};

F.ceilingFan = (K, t, o) => {
  o = o || {};
  const on = o.power !== 'off';
  const [cx, cy] = K.P(0.5, 0.5, 48);
  const [tx, ty] = K.P(0.5, 0.5, 56);
  K.rect(cx - 1, ty, 2, cy - ty, '#64748b');
  K.ell(cx, cy, 5, 2.5, '#8a5a3a');
  const base = on ? t * 7 : 0.4;
  for (let k = 0; k < 4; k++) {
    const a = base + (k * Math.PI) / 2;
    const bx = cx + Math.cos(a) * 14,
      by = cy + Math.sin(a) * 7;
    K.line([cx, cy], [bx, by], k % 2 ? '#a86b45' : '#c79a6b', 3);
  }
  K.ell(cx, cy, 3, 1.5, '#ffd166');
};

F.fence = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 1.0, 0.22);
  const OK = outdoorKit(K, o || {});
  const R2 = turn(OK, (o && o.dir) === 'side' ? 'e' : 's', 1.0, 0.25);
  const wood = '#b69c7a',
    post = '#8c6540';
  R2.box(0.04, 0.06, 0.12, 0.12, 0, 14, post, shade(post, -20), shade(post, -35));
  R2.box(0.84, 0.06, 0.12, 0.12, 0, 14, post, shade(post, -20), shade(post, -35));
  R2.box(0.08, 0.08, 0.84, 0.06, 4.5, 6.2, wood);
  R2.box(0.08, 0.08, 0.84, 0.06, 10, 11.7, wood);
  [0.26, 0.46, 0.66].forEach(px => R2.box(px, 0.07, 0.08, 0.08, 1.5, 13, wood));
};

F.bathroom = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 2.0, 2.8, 2, 3, false);
  const th = o.night ? THEMES.night : THEMES.day;
  const cap = shade(th.trim, 18),
    WHITE = o.night ? '#cfd5e0' : '#f6f4ee',
    W_L = o.night ? '#aeb6c4' : '#e3ddd0',
    W_R = o.night ? '#959dad' : '#d6cfbf',
    STEEL = '#c9d3e3',
    WOOD = '#a8763e',
    WORK = o.night ? '#c8c3b8' : '#efe9dc';
  // Plinth + checker tiled floor (matching office restroom floor)
  R.box(0, 0, 2.0, 2.8, 0, 1, '#9c9588', '#837c70', '#6d675c');
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 5; j++) {
      const x = i * 0.5,
        y = j * 0.56,
        c = (i + j) % 2 ? (o.night ? '#475063' : '#d6dde8') : o.night ? '#5a606d' : '#e8e2d6';
      R.poly(
        [
          [x, y, 1.02],
          [x + 0.5, y, 1.02],
          [x + 0.5, y + 0.56, 1.02],
          [x, y + 0.56, 1.02],
        ],
        c,
      );
    }
  // Back wall (y = 0) & left wall (x = 0) in game theme (skirting + wall + top band + cap)
  const wallBack = () => {
    R.box(0, 0, 2.0, 0.14, 1, 34, th.trim, th.wr, shade(th.wr, -34));
    R.box(0, 0, 2.0, 0.14, 34, 37, cap, th.trim, th.trim);
    R.faceL(0, 2.0, 0.142, 1, 5, th.trim);
  };
  const wallLeft = () => {
    R.box(0, 0.14, 0.14, 2.66, 1, 34, th.trim, shade(th.wl, -20), th.wl);
    R.box(0, 0.14, 0.14, 2.66, 34, 37, cap, th.trim, th.trim);
    R.faceR(0.142, 0.14, 2.8, 1, 5, th.trim);
  };
  wallBack();
  wallLeft();
  if (o.night) {
    K.alpha(0.18, () => {
      const [gx, gy] = R.pt(1.55, 0.7, 14);
      K.ell(gx, gy, 18, 9, '#ffd166');
    });
  }
  // 1. Bathtub with rim, water shimmer, chrome rain shower & bath bottle (back-left)
  R.box(0.16, 0.16, 1.08, 0.88, 1, 10.5, WHITE, W_L, W_R);
  R.poly(
    [
      [0.24, 0.24, 10.6],
      [1.16, 0.24, 10.6],
      [1.16, 0.96, 10.6],
      [0.24, 0.96, 10.6],
    ],
    '#7dd3fc',
  );
  R.poly(
    [
      [0.34, 0.36, 10.65],
      [0.72, 0.36, 10.65],
      [0.62, 0.46, 10.65],
      [0.34, 0.46, 10.65],
    ],
    '#cfeaff',
  );
  R.box(0.22, 0.16, 0.06, 0.06, 10.5, 31, STEEL);
  R.box(0.22, 0.16, 0.06, 0.28, 30, 31.4, STEEL);
  R.box(0.18, 0.38, 0.14, 0.14, 28.5, 30, '#e2e8f0');
  R.box(1.06, 0.2, 0.1, 0.1, 10.5, 13.5, '#e07a5f');
  // 2. Vanity cabinet with recessed door panel, brass knob, stone top, steel sink & mirror (back-right)
  R.box(1.34, 0.18, 0.58, 0.6, 1, 2.5, '#2d1c10');
  R.box(1.32, 0.16, 0.62, 0.62, 2.5, 12.5, WOOD, '#8a5f30', '#74501f');
  R.faceL(1.38, 1.88, 0.782, 3.8, 11.2, shade(WOOD, 10));
  R.faceL(1.42, 1.84, 0.784, 4.6, 10.4, shade(WOOD, -10));
  R.faceL(1.6, 1.66, 0.786, 8.6, 9.6, '#e0b23a');
  R.box(1.3, 0.14, 0.66, 0.66, 12.5, 14, WORK, '#d6cfbf', '#bfb7a6');
  R.poly(
    [
      [1.42, 0.26, 14.02],
      [1.84, 0.26, 14.02],
      [1.84, 0.68, 14.02],
      [1.42, 0.68, 14.02],
    ],
    '#aab4c6',
  );
  R.poly(
    [
      [1.47, 0.31, 14.03],
      [1.79, 0.31, 14.03],
      [1.79, 0.63, 14.03],
      [1.47, 0.63, 14.03],
    ],
    '#6b768c',
  );
  R.box(1.6, 0.18, 0.06, 0.06, 14, 18.5, STEEL);
  R.box(1.6, 0.18, 0.06, 0.16, 17.5, 18.5, STEEL);
  // Mirror in th.trim frame with th.glass & diagonal sheen
  R.faceL(1.36, 1.9, 0.143, 18, 32, th.trim);
  R.faceL(1.4, 1.86, 0.145, 19, 31, th.glass);
  R.poly(
    [
      [1.46, 0.147, 29.5],
      [1.54, 0.147, 29.5],
      [1.68, 0.147, 20.5],
      [1.6, 0.147, 20.5],
    ],
    th.glassHi,
  );
  R.faceL(1.56, 1.7, 0.146, 32.5, 33.8, o.night ? '#fff3b0' : '#ffd166');
  // 3. Toilet (tank, chrome flush button, bowl + seat + TP roll)
  R.box(0.2, 1.5, 0.56, 0.24, 1, 15.5, WHITE, W_L, W_R);
  R.box(0.43, 1.58, 0.1, 0.08, 15.5, 16.3, STEEL);
  R.box(0.24, 1.74, 0.48, 0.48, 1, 10, WHITE, W_L, W_R);
  R.poly(
    [
      [0.29, 1.79, 10.1],
      [0.67, 1.79, 10.1],
      [0.67, 2.17, 10.1],
      [0.29, 2.17, 10.1],
    ],
    '#e8e2d6',
  );
  R.box(0.14, 1.88, 0.1, 0.14, 10.5, 13, '#ffffff');
  // 4. Bath mat + towel rack + low front partial wall (70% height, matching restroom outer wall)
  R.poly(
    [
      [1.06, 1.38, 1.1],
      [1.78, 1.38, 1.1],
      [1.78, 2.16, 1.1],
      [1.06, 2.16, 1.1],
    ],
    '#4f8f7a',
  );
  R.box(1.44, 2.34, 0.44, 0.14, 1, 16.5, WOOD, '#8a5f30', '#74501f');
  R.box(1.5, 2.36, 0.32, 0.18, 9.5, 16, '#e07a5f');
  // Low front partial wall on left half (leaving right doorway open)
  R.box(0, 2.66, 0.92, 0.14, 1, 22, th.trim, th.wr, shade(th.wr, -34));
  R.box(0, 2.66, 0.92, 0.14, 22, 24.5, cap, th.trim, th.trim);
  R.faceL(0, 0.92, 2.8, 1, 4, th.trim);
};

const ENH_O = { dir: 'front', wall: 'back', power: 'on', night: false };
ItemPaint.register('nightstand', (K, inst, t, st) => {
  const r = ItemPaint.rotOf(inst, Catalog.get('nightstand'));
  ENH_O.dir = r & 1 ? 'side' : 'front';
  ENH_O.night = Light.night(st.df);
  F.nightstand(K.kit, t, ENH_O);
});
ItemPaint.register('rug.small', (K, inst, t) => F.rugSmall(K.kit, t));
ItemPaint.register('sideboard', (K, inst, t) => {
  const r = ItemPaint.rotOf(inst, Catalog.get('sideboard'));
  ENH_O.dir = r & 1 ? 'side' : 'front';
  F.sideboard(K.kit, t, ENH_O);
});
ItemPaint.register('room-divider', (K, inst, t) => {
  const r = ItemPaint.rotOf(inst, Catalog.get('room-divider'));
  ENH_O.dir = r & 1 ? 'side' : 'front';
  F.roomDivider(K.kit, t, ENH_O);
});
ItemPaint.register('wall-shelf', (K, inst, t) => {
  ENH_O.wall = inst.flip || inst.side === 'w' ? 'left' : 'back';
  F.wallShelf(K.kit, t, ENH_O);
});
ItemPaint.register('ceiling-fan', (K, inst, t) => {
  ENH_O.power = 'on';
  F.ceilingFan(K.kit, t, ENH_O);
});
ItemPaint.register('fence', (K, inst, t, st) => {
  const r = ItemPaint.rotOf(inst, Catalog.get('fence'));
  ENH_O.dir = r & 1 ? 'side' : 'front';
  ENH_O.night = Light.night(st.df);
  ENH_O.snow = st.snow || 0;
  ENH_O.C = K.C || null;
  F.fence(K.kit, t, ENH_O);
});
ItemPaint.register('bathroom', (K, inst, t, st) => {
  const r = ItemPaint.rotOf(inst, Catalog.get('bathroom'));
  ENH_O.dir = r & 1 ? 'side' : 'front';
  ENH_O.night = Light.night(st.df);
  F.bathroom(K.kit, t, ENH_O);
});
