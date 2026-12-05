// Office furniture registered into F: desks and chairs, bookshelves, coffee corner, fridge, cooler, vending machine,
// tables, glass partitions and plants.
import { SCREEN } from './office-decor.js';
import { F, shade, text3, wallPen } from './decor-kit.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { rotKit } from './rot-kit.js';
// The desk's wood and the chair's fabric by the desk's colour axes (catalog-office.js desk colors; the item's c): each
// axis's first is today's. A wood: its top, its shade (legs, the near face), the far face and the grain lines; a
// fabric: the seat and the backrest's slats.
const DESK_WOOD = [
  ['#c79a6b', '#9c7148', '#86603c', '#b88a5c'],
  ['#e8dcc6', '#c4b496', '#ad9d80', '#d6c7aa'],
  ['#6b4a32', '#513622', '#422b1b', '#7f5c42'],
];
const CHAIR_FAB = [
  ['#5b6b94', '#7a8ab8'],
  ['#e07a5f', '#eb9e88'],
  ['#46a758', '#6cc27d'],
];
const tone = (list, i) => list[i] || list[0];
// The desk drawn in parts (D): F.desk draws them all in this order; on the large island the still ones are drawn
// once into an image (F.deskStill, web/desk-sprite.js) and the moving ones over it each frame (F.deskLive).
const SCREEN_GLOW = {
  code: '#5ef2ff',
  read: '#ffffff',
  term: '#50fa7b',
  think: '#5b8def',
  perm: '#f5a524',
  error: '#ff5a5f',
  done: '#46a758',
};
const DESK_METAL = '#2d3142';
const D = {
  // the legs, the drawers, the top, its grain and the papers
  base(K, w) {
    const { box, faceL, faceBack, line, P } = K,
      [wood, woodD, woodF, grain] = tone(DESK_WOOD, w),
      leg = () => box(0.06, 0.1, 0.07, 0.72, 0, 10, woodD),
      drawers = () => {
        box(1.3, 0.1, 0.62, 0.72, 0, 10, '#d9cbb5', '#c4b39a', '#a8987f');
        [3.6, 7].forEach(z => faceL(1.32, 1.9, 0.82, z, z + 0.7, '#9c8d76'));
        [1.6, 5.2, 8.5].forEach(z => faceL(1.55, 1.68, 0.82, z, z + 0.9, '#5c5248'));
      };
    if (K.backX) {
      drawers();
      leg();
    } else {
      leg();
      drawers();
    }
    faceBack(0.13, 1.3, 0.1, 4.5, 10, shade(woodF, -10));
    box(0, 0.06, 2, 0.82, 10, 12, wood, woodD, woodF);
    [0.32, 0.6].forEach(y => line(P(0.12, y, 12), P(1.88, y, 12), grain));
    box(0.18, 0.18, 0.32, 0.38, 12, 12.6, '#f0ede6');
    box(0.22, 0.15, 0.32, 0.38, 12.6, 13.2, '#ffffff');
    [0.24, 0.31, 0.38].forEach(y => line(P(0.27, y, 13.2), P(0.47, y, 13.2), '#c9d3e3'));
  },
  // the screen's glow on the top, the monitor's stand and back
  glow(K, SG) {
    const { alpha, poly, P } = K;
    if (SG) alpha(0.14, () => poly([P(0.5, 0.24, 12), P(1.5, 0.24, 12), P(1.7, 0.85, 12), P(0.3, 0.85, 12)], SG));
  },
  monitor(K) {
    const { box, faceBack } = K;
    box(0.86, 0.16, 0.28, 0.18, 12, 12.8, DESK_METAL);
    box(0.97, 0.2, 0.06, 0.06, 12.8, 17, '#4a5066');
    box(0.52, 0.12, 0.96, 0.1, 16, 31, '#1a1c24', '#23262f', '#14161c');
    // Monitor back housing details (visible on r=1,2; no-op on r=0,3)
    faceBack(0.56, 1.44, 0.12, 16.8, 30.2, '#222633');
    faceBack(0.88, 1.12, 0.12, 20, 25, '#303546');
    faceBack(0.64, 1.36, 0.12, 28, 28.6, '#14161c');
  },
  backLed(K, t, o, on, SG) {
    if (!K.backY) return;
    const col = o.screen !== 'off' && on > 0.1 ? SG || '#5ef2ff' : Math.floor(t) % 2 ? '#e5484d' : '#3a1416';
    K.faceBack(0.96, 1.04, 0.12, 18.2, 19.2, col);
  },
  // How far the workstation is on (o.lit, web/prop-use.js): the screen fades up as the owner sits down; after they
  // get up it is already 'off' and a dimming afterglow fades out.
  dim(K, o, on) {
    const { alpha, faceL } = K;
    if (on < 1 && o.screen !== 'off') alpha(1 - on, () => faceL(0.57, 1.43, 0.22, 17.2, 30, '#08090d'));
    else if (on > 0 && o.screen === 'off') alpha(0.5 * on, () => faceL(0.57, 1.43, 0.22, 17.2, 30, '#2a3a55'));
  },
  keyboard(K) {
    K.box(0.62, 0.48, 0.66, 0.2, 12, 12.8, '#2b2f3c');
  },
  // The keyboard is backlit and its keys flash only while on.
  keys(K, t, o, on, SG) {
    const { poly, rect, P } = K,
      ctx = K.ctx;
    if (on > 0) {
      const g = ctx.globalAlpha;
      ctx.globalAlpha = g * 0.45 * on;
      poly([P(0.6, 0.46, 12.81), P(1.3, 0.46, 12.81), P(1.3, 0.7, 12.81), P(0.6, 0.7, 12.81)], SG || '#5ef2ff');
      ctx.globalAlpha = g;
    }
    const lit = on > 0.5 && o.screen !== 'off';
    for (let i = 0; i < 8; i++)
      for (let r = 0; r < 2; r++) {
        const [kx, ky] = P(0.67 + i * 0.075, 0.52 + r * 0.07, 12.8);
        rect(kx, ky, 1, 1, !lit ? '#3e4352' : (Math.floor(t * 10) + i * 3 + r) % 11 === 0 ? '#ffffff' : '#8a93ad');
      }
  },
  mouse(K) {
    const { box } = K;
    box(1.36, 0.46, 0.36, 0.3, 12, 12.3, '#3e4a6b');
    box(1.48, 0.55, 0.09, 0.12, 12.3, 13.4, '#e6e9ef');
  },
  mug(K) {
    const { cyl, rect, P } = K;
    cyl(1.8, 0.26, 12, 16, 0.07, '#c0392b', '#e5484d');
    const [mx, my] = P(1.8, 0.26, 14);
    rect(mx + 2, my - 1, 2, 3, '#c0392b');
  },
  steam(K, t) {
    const { alpha, rect, P } = K;
    for (let k = 0; k < 2; k++) {
      const p = (t * 0.8 + k * 0.5) % 1,
        [sx, sy] = P(1.8, 0.26, 17 + p * 9);
      alpha(0.7 * (1 - p), () => rect(sx + (Math.floor(p * 4) % 2) - 1, sy, 1, 2, '#e6e9ef'));
    }
  },
  // the desk lamp, lit while the screen is on: its stand and head, then its light (over the keyboard's corner)
  lamp(K) {
    const { box, line, P } = K;
    box(0.12, 0.62, 0.18, 0.18, 12, 13, DESK_METAL);
    line(P(0.21, 0.71, 13), P(0.21, 0.55, 25), '#4a5066', 2);
    line(P(0.21, 0.55, 25), P(0.36, 0.42, 27), '#4a5066', 2);
    box(0.3, 0.34, 0.18, 0.14, 24, 27.5, DESK_METAL);
  },
  lampLight(K, o) {
    const { alpha, poly, rect, P } = K;
    if (o.screen !== 'off') {
      alpha(0.2, () => poly([P(0.2, 0.3, 12), P(0.6, 0.3, 12), P(0.7, 0.7, 12), P(0.3, 0.7, 12)], '#ffd166'));
      const [lx, ly] = P(0.39, 0.48, 24);
      rect(lx - 2, ly, 4, 1, '#ffd166');
    }
  },
};
const onOf = o => (o.lit == null ? (o.screen === 'off' ? 0 : 1) : o.lit);
// o: screen, noMug, lit (below) and wood, the colour index of the desk's wood
F.desk = (K, t, o, r = 0) => {
  o = o || {};
  const R = rotKit(K, 2, 2, r),
    SG = SCREEN_GLOW[o.screen || 'code'],
    on = onOf(o);
  D.base(R, o.wood);
  D.glow(R, SG);
  if (R.backY) {
    D.keyboard(R);
    D.mouse(R);
    if (!o.noMug) {
      D.mug(R);
      if (o.screen !== 'off') D.steam(R, t);
    }
    D.lamp(R);
    D.lampLight(R, o);
    D.monitor(R);
    D.backLed(R, t, o, on, SG);
    return;
  }
  D.monitor(R);
  SCREEN(R, t, o.screen || 'code');
  D.dim(R, o, on);
  D.keyboard(R);
  D.keys(R, t, o, on, SG);
  D.mouse(R);
  if (!o.noMug) {
    D.mug(R);
    if (o.screen !== 'off') D.steam(R, t);
  }
  D.lamp(R);
  D.lampLight(R, o);
};
// The desk's still parts (no time, no lit: its wood, screen mode and mug), and the parts drawn over them each frame;
// one after the other they are F.desk's calls, only the keyboard, mouse, mug and the lamp's stand drawn before the
// screen and the keys, which none of them meets. The lamp's light does meet the keyboard's backlit corner: it stays
// after the keys, as F.desk draws it.
F.deskStill = (K, o, r = 0) => {
  const R = rotKit(K, 2, 2, r);
  D.base(R, o.wood);
  D.glow(R, SCREEN_GLOW[o.screen || 'code']);
  if (R.backY) {
    D.keyboard(R);
    D.mouse(R);
    if (!o.noMug) D.mug(R);
    D.lamp(R);
    D.monitor(R);
    return;
  }
  D.monitor(R);
  D.keyboard(R);
  D.mouse(R);
  if (!o.noMug) D.mug(R);
  D.lamp(R);
};
F.deskLive = (K, t, o, r = 0) => {
  const R = rotKit(K, 2, 2, r),
    SG = SCREEN_GLOW[o.screen || 'code'],
    on = onOf(o);
  if (R.backY) {
    if (!o.noMug && o.screen !== 'off') D.steam(R, t);
    D.lampLight(R, o);
    D.backLed(R, t, o, on, SG);
    return;
  }
  SCREEN(R, t, o.screen || 'code');
  D.dim(R, o, on);
  D.keys(R, t, o, on, SG);
  if (!o.noMug && o.screen !== 'off') D.steam(R, t);
  D.lampLight(R, o);
};
// c: the colour index of the chair's fabric
F.chairBase = (K, t, c, r = 0) => {
  const R = rotKit(K, 1, 1, r),
    { box, P, rect, line } = R,
    metal = '#4a5066',
    fab = tone(CHAIR_FAB, c)[0];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.3,
      ex = 0.5 + Math.cos(a) * 0.36,
      ey = 0.5 + Math.sin(a) * 0.36;
    line(P(0.5, 0.5, 2), P(ex, ey, 1.5), metal, 2);
    const [wx, wy] = P(ex, ey, 0);
    rect(wx - 1, wy - 2, 3, 2, '#14161c');
  }
  box(0.46, 0.46, 0.08, 0.08, 2, 8, '#8b93a7');
  box(0.2, 0.22, 0.6, 0.56, 8, 10, shade(fab, -20));
  box(0.23, 0.25, 0.54, 0.5, 10, 11.5, fab);
  const armL = () => {
    box(0.16, 0.42, 0.05, 0.06, 10, 15, metal);
    box(0.14, 0.3, 0.09, 0.3, 15, 16, '#4a5066');
  };
  const armR = () => {
    box(0.79, 0.42, 0.05, 0.06, 10, 15, metal);
    box(0.77, 0.3, 0.09, 0.3, 15, 16, '#4a5066');
  };
  if (R.backX) {
    armR();
    armL();
  } else {
    armL();
    armR();
  }
};
F.backrest = (K, t, c, r = 0) => {
  const R = rotKit(K, 1, 1, r),
    { box, faceL, faceBack } = R,
    metal = '#4a5066',
    slat = tone(CHAIR_FAB, c)[1];
  box(0.46, 0.7, 0.08, 0.06, 9, 13, metal);
  box(0.24, 0.74, 0.52, 0.08, 12, 27, metal);
  for (let k = 0; k < 6; k++) {
    const x = 0.28 + k * 0.08;
    faceL(x, x + 0.04, 0.82, 13.5, 25.5, slat);
    faceBack(x, x + 0.04, 0.74, 13.5, 25.5, slat);
  }
  faceL(0.24, 0.76, 0.82, 16, 17.5, '#e07a5f');
  faceBack(0.24, 0.76, 0.74, 16, 17.5, '#e07a5f');
};
F.chair = (K, t, c, r = 0) => {
  if (r === 1 || r === 2) {
    F.backrest(K, t, c, r);
    F.chairBase(K, t, c, r);
    return;
  }
  F.chairBase(K, t, c, r);
  F.backrest(K, t, c, r);
};
export const BOOKS = [
  [
    [0.08, 8, '#e5484d'],
    [0.06, 9, '#3e8ed0'],
    [0.1, 7, '#f5a524'],
    [0.07, 9, '#46a758'],
    [0.05, 8, '#e8e2d6'],
    [0.09, 8.5, '#8e4ec6'],
    [0.08, 7, '#12a594'],
  ],
  [
    [0.1, 8, '#5b5bd6'],
    [0.07, 9, '#e93d82'],
    [0.06, 7.5, '#ffd166'],
    [0.09, 9, '#2d3142'],
    [0.08, 8, '#ff8b3d'],
    [0.12, 5, '#c9d3e3'],
  ],
  [
    [0.07, 9, '#46a758'],
    [0.07, 8, '#3e8ed0'],
    [0.09, 9, '#e5484d'],
    [0.06, 7, '#e8e2d6'],
    [0.1, 8, '#12a594'],
  ],
];
F.bookshelf = (K, t) => {
  const { box, faceL, cyl, rect, P, blob } = K,
    w = '#8a5a3a',
    D = 0.42;
  box(0, 0, 1.2, 0.05, 0, 46, '#5c3a22');
  box(0, 0, 0.07, D, 0, 46, w, '#a06b45', '#6b4428');
  [0, 11.5, 23].forEach((z, si) => {
    box(0, 0, 1.2, D, z, z + 2, w, '#a06b45', '#6b4428');
    let x = 0.12;
    BOOKS[si].forEach(([bw, bh, c]) => {
      box(x, 0.08, bw, 0.3, z + 2, z + 2 + bh, c);
      faceL(x + 0.01, x + bw - 0.01, 0.38, z + 2 + bh * 0.62, z + 3 + bh * 0.62, shade(c, 45));
      x += bw + 0.012;
    });
  });
  box(0, 0, 1.2, D, 34.5, 36.5, w, '#a06b45', '#6b4428');
  box(0.15, 0.12, 0.3, 0.25, 36.5, 40, '#e8e2d6');
  box(0.18, 0.1, 0.3, 0.25, 40, 42.5, '#3e8ed0');
  cyl(0.85, 0.22, 36.5, 40.5, 0.09, '#f6f4ee', '#d6d1c6');
  {
    const [px, py] = P(0.85, 0.22, 40.5);
    [
      [-4, -4, 3],
      [3, -5, 3],
      [0, -8, 3],
      [-1, -2, 2],
    ].forEach(([dx, dy, r], i) => blob(px + dx, py + dy, r, i % 2 ? '#2e8556' : '#3fa36b'));
  }
  box(0, 0, 1.2, D, 44, 46, w, '#a06b45', '#6b4428');
  box(1.13, 0, 0.07, D, 0, 46, w, '#a06b45', '#6b4428');
  box(0.25, 0.12, 0.12, 0.12, 46, 47.5, '#5c3a22');
  box(0.28, 0.15, 0.06, 0.06, 47.5, 50, '#e0b23a');
  box(0.24, 0.11, 0.14, 0.14, 50, 53.5, '#ffd166', '#e0b23a', '#c9971f');
};
F.coffee = (K, t) => {
  const { box, faceL, P, rect, cyl, line, alpha } = K;
  box(0, 0, 2, 0.8, 0, 12, '#7a5a40', '#6b4e36', '#563e2b');
  [0.05, 1.02].forEach(x => {
    faceL(x, x + 0.93, 0.8, 1.5, 11, '#8a6a4e');
    faceL(x + 0.76, x + 0.82, 0.8, 5, 8.5, '#e6d7bf');
  });
  box(-0.03, -0.03, 2.06, 0.86, 12, 13.5, '#f2efe8', '#d6d1c6', '#bdb7aa');
  box(0.12, 0.1, 0.62, 0.5, 13.5, 26, '#c9d3e3', '#aab4c6', '#8f9ab0');
  box(0.12, 0.1, 0.62, 0.5, 26, 27, '#e3e9f3', '#c9d3e3', '#aab4c6');
  faceL(0.2, 0.66, 0.6, 22, 25, '#2d3142');
  {
    const [ax, ay] = P(0.3, 0.6, 24);
    rect(ax, ay, 1, 1, '#46a758');
    const [bx, by] = P(0.55, 0.6, 24);
    rect(bx, by, 1, 1, Math.floor(t * 2) % 2 ? '#e5484d' : '#5a1a1d');
  }
  box(0.33, 0.58, 0.2, 0.08, 18, 20.5, '#2d3142');
  box(0.24, 0.6, 0.42, 0.18, 13.5, 14.3, '#3b4058');
  cyl(0.43, 0.69, 14.3, 16.8, 0.06, '#ffffff', '#e6e9ef');
  if (Math.floor(t) % 4 < 2) {
    const [sx, sy] = P(0.43, 0.66, 18);
    rect(sx, sy, 1, 3, '#6b3e24');
  }
  [0.25, 0.42, 0.59].forEach(x => cyl(x, 0.3, 27, 29, 0.05, '#ffffff', '#e6e9ef'));
  line(P(0.74, 0.42, 23), P(0.84, 0.5, 16), '#8f9ab0');
  box(0.95, 0.22, 0.26, 0.26, 13.5, 21, '#2d3142');
  alpha(0.85, () => box(0.98, 0.25, 0.2, 0.2, 21, 27, '#a06b45', '#8a5a3a', '#6b4428'));
  box(0.96, 0.23, 0.24, 0.24, 27, 28, '#2d3142');
  [0, 1, 2, 3].forEach(k => cyl(1.42, 0.35, 13.5 + k * 1.6, 15 + k * 1.6, 0.07, '#ffffff', '#e6e9ef'));
  cyl(1.75, 0.4, 13.5, 18.5, 0.08, '#cfe8ff', '#a9d3f5');
  {
    const [jx, jy] = P(1.75, 0.4, 14.5);
    rect(jx - 2, jy - 2, 4, 2, '#6b3e24');
  }
  for (let k = 0; k < 2; k++) {
    const p = (t * 0.7 + k * 0.5) % 1,
      [sx, sy] = P(0.43, 0.69, 18 + p * 10);
    alpha(0.7 * (1 - p), () => rect(sx + (Math.floor(p * 4) % 2), sy, 1, 2, '#e6e9ef'));
  }
};
F.fridge = (K, t) => {
  const { box, faceL, P, rect, line } = K;
  box(0.05, 0.05, 0.75, 0.7, 0, 1.5, '#2d3142');
  box(0, 0, 0.8, 0.75, 1.5, 42, '#eef1f6', '#d6dce6', '#bcc4d2');
  faceL(0, 0.8, 0.75, 27, 27.6, '#9aa6bd');
  box(0.64, 0.75, 0.04, 0.05, 29, 38, '#9aa6bd');
  box(0.64, 0.75, 0.04, 0.05, 15, 24, '#9aa6bd');
  faceL(0.1, 0.34, 0.75, 13, 22, '#ffd166');
  [20, 18, 16].forEach(z => faceL(0.13, 0.3, 0.75, z, z + 0.6, '#c9a227'));
  faceL(0.32, 0.52, 0.75, 31, 37, '#ffffff');
  faceL(0.34, 0.5, 0.75, 32, 36, '#5ec8ff');
  faceL(0.34, 0.5, 0.75, 32, 33.5, '#46a758');
  [
    [0.14, 35, '#e5484d'],
    [0.22, 23, '#3e8ed0'],
    [0.45, 20, '#8e4ec6'],
  ].forEach(([x, z, c]) => faceL(x, x + 0.05, 0.75, z, z + 2, c));
  faceL(0.1, 0.22, 0.75, 39.5, 40.5, '#8b93a7');
};
F.cooler = (K, t) => {
  const { box, faceL, P, rect, cyl, alpha } = K;
  box(0.1, 0.1, 0.5, 0.5, 0, 20, '#eef1f6', '#d6dce6', '#bcc4d2');
  faceL(0.17, 0.53, 0.6, 10.5, 18, '#aab2c5');
  box(0.22, 0.6, 0.07, 0.06, 15, 16.5, '#3e8ed0');
  box(0.41, 0.6, 0.07, 0.06, 15, 16.5, '#e5484d');
  box(0.19, 0.55, 0.32, 0.12, 10.5, 11.2, '#8b93a7');
  faceL(0.17, 0.53, 0.6, 3, 6, '#d6dce6');
  alpha(0.9, () => cyl(0.35, 0.35, 20, 34, 0.17, '#bfe3ff', '#7fc4f5'));
  cyl(0.35, 0.35, 34, 36.5, 0.06, '#7fc4f5', '#5aaee8');
  {
    const [wx, wy] = P(0.35, 0.35, 30);
    alpha(0.5, () => K.ell(wx, wy, 3.8, 1.9, '#e9f6ff'));
  }
  for (let k = 0; k < 4; k++) {
    const p = (t * 0.55 + k * 0.25) % 1,
      [bx, by] = P(0.35, 0.35, 21 + p * 9);
    rect(bx - 3 + k * 2, by, 1, 1, '#ffffff');
  }
  box(0.6, 0.22, 0.08, 0.08, 7, 17, '#ffffff', '#e6e9ef', '#c9cfdc');
};
F.vending = (K, t, rot = 0) => {
  const R = rotKit(K, 1, 1, rot),
    { box, faceL, faceBack, P, ctx, alpha } = R;
  box(0, 0, 0.9, 0.8, 0, 46, '#d8343a', '#c02a30', '#9e1f24');
  // Front display (r=0 SW, r=3 SE); culled automatically on r=1,2
  faceL(0.06, 0.62, 0.8, 9, 41, '#14233b');
  const sn = [
    '#ffd166',
    '#46a758',
    '#5ec8ff',
    '#ff8b3d',
    '#e93d82',
    '#f6f4ee',
    '#8e4ec6',
    '#e5484d',
    '#12a594',
    '#ffd166',
    '#3e8ed0',
    '#ff8b3d',
  ];
  [34, 27, 20, 13].forEach((z, r) => {
    faceL(0.07, 0.61, 0.8, z - 1.4, z - 0.8, '#3d4970');
    for (let c = 0; c < 3; c++) {
      const x = 0.1 + c * 0.17;
      faceL(x, x + 0.12, 0.8, z, z + 4.5, sn[(r * 3 + c) % sn.length]);
      faceL(x + 0.02, x + 0.05, 0.8, z + 3, z + 4, '#ffffff');
    }
  });
  alpha(0.1, () => faceL(0.1, 0.18, 0.8, 11, 39, '#ffffff'));
  faceL(0.66, 0.85, 0.8, 18, 40, '#2d3142');
  faceL(0.68, 0.83, 0.8, 35, 38, '#0f2a1a');
  if (Math.floor(t * 1.5) % 2) faceL(0.7, 0.76, 0.8, 36, 37, '#50fa7b');
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) faceL(0.69 + c * 0.05, 0.72 + c * 0.05, 0.8, 31 - r * 2.4, 32.4 - r * 2.4, '#c9cfdc');
  faceL(0.73, 0.78, 0.8, 22, 24, '#0b0d12');
  faceL(0.1, 0.58, 0.8, 2.5, 7, '#0b0d12');
  faceL(0.03, 0.87, 0.8, 41.5, 45.5, '#ffd166');
  if (rot === 0) {
    const [hx, hy] = P(0.12, 0.8, 45);
    text3(wallPen(ctx, hx, hy, 'back'), 'SNACK', 2, 0, '#9e1f24');
  } else if (rot === 3) {
    R.text3('SNACK', 0.12, 0.8, 45, '#9e1f24', 'L');
  }
  // Closed back panel + cooling vents (visible on r=1 NW and r=2 NE; no-op on r=0,3)
  faceBack(0.08, 0.82, 0, 4, 42, '#8b2025');
  for (let z = 26; z <= 36; z += 2.4) faceBack(0.16, 0.74, 0, z, z + 1.2, '#2d3142');
  faceBack(0.16, 0.36, 0, 18, 22, '#c9cfdc');
  for (let z = 6; z <= 13; z += 2.2) faceBack(0.16, 0.74, 0, z, z + 1.1, '#2d3142');
};
F.table = (K, t) => {
  const { cyl, P, rect, ell, box } = K;
  const stool = (x, y) => {
    cyl(x, y, 0, 6.5, 0.035, '#8b93a7', '#5d6578');
    cyl(x, y, 6.5, 8.5, 0.17, '#e07a5f', '#c4644b');
  };
  stool(1, 0.2);
  stool(0.2, 1);
  cyl(1, 1, 0, 1, 0.2, '#3b4058');
  cyl(1, 1, 1, 10, 0.04, '#5d6578');
  cyl(1, 1, 10, 11.5, 0.56, '#f6f4ee', '#d6d1c6');
  const [tx, ty] = P(1, 1, 11.5);
  ell(tx + 3, ty + 1, 4, 2, '#ffffff');
  rect(tx + 1, ty - 1, 4, 2, '#e93d82');
  rect(tx + 2, ty - 1, 2, 1, '#ffb3cf');
  cyl(0.82, 0.9, 11.5, 13.6, 0.05, '#ffffff', '#e6e9ef');
  {
    const [cx, cy] = P(0.82, 0.9, 13.6);
    rect(cx - 1, cy, 2, 1, '#6b3e24');
  }
  box(1.12, 0.78, 0.12, 0.2, 11.5, 12, '#2d3142');
  stool(1.8, 1);
  stool(1, 1.8);
};
F.partition = (K, t, o) => {
  const { box, faceL, faceR, alpha } = K,
    col = (o && o.color) || '#3e8ed0',
    base = '#3d4970';
  const seg = (x, y, w, h, alongX) => {
    box(x, y, w, h, 0, 4, base);
    alpha(0.32, () =>
      box(
        x + (alongX ? 0 : 0.02),
        y + (alongX ? 0.02 : 0),
        alongX ? w : 0.06,
        alongX ? 0.06 : h,
        4,
        19,
        '#bfe3ff',
        '#9fd3ff',
        '#7fbbea',
      ),
    );
    alpha(0.4, () =>
      alongX ? faceL(x, x + w, y + h - 0.02, 9, 12.5, '#ffffff') : faceR(x + w - 0.02, y, y + h, 9, 12.5, '#ffffff'),
    );
    box(x, y, w, h, 19, 20.5, col);
  };
  seg(0, 0, 2.4, 0.1, true);
  box(-0.04, -0.02, 0.14, 0.14, 0, 21, '#8b93a7');
  box(1.16, -0.02, 0.12, 0.14, 0, 21, '#8b93a7');
  seg(2.3, 0.1, 0.1, 1.8, false);
  box(2.28, -0.02, 0.14, 0.14, 0, 21, '#8b93a7');
  box(2.28, 1.86, 0.14, 0.14, 0, 21, '#8b93a7');
};
// The three plants of the double planter (F.plants), each on its own: the fern in a white pot, the tall grass in a dark
// one, the little tree in a terracotta one, at (x, y) of the kit. F.plants draws the three where it always has; the
// inventory's single plants (plant.fern, plant.grass, plant.tree: GĐ5 FW5 R4) one in the middle of its cell.
const fern = (K, t, x, y) => {
  const { cyl, P, rect, blob, line } = K;
  cyl(x, y, 0, 9, 0.2, '#f6f4ee', '#e3ddd0');
  const [px, py] = P(x, y, 9);
  rect(px - 4, py - 1, 9, 1, '#5c4330');
  const sw = Math.sin(t * 1.2) * 0.6;
  [
    [-9, -11, 6],
    [7, -13, 6],
    [-1, -20, 6],
    [10, -4, 5],
    [-11, -3, 5],
  ].forEach(([dx, dy, r], i) => {
    line([px, py], [px + dx * 0.7 + sw, py + dy * 0.7], '#2e6b40');
    blob(px + dx + sw, py + dy, r, i % 2 ? '#2e8556' : '#3fa36b');
    rect(px + dx + sw - 1, py + dy - r + 2, 1, r * 2 - 3, '#25704a');
    rect(px + dx + sw + 2, py + dy - 1, 2, 1, shade('#3fa36b', -30));
  });
};
const grass = (K, t, x, y) => {
  const { cyl, P, rect } = K;
  cyl(x, y, 0, 7, 0.15, '#2d3142', '#20232d');
  const [px, py] = P(x, y, 7);
  [
    [-3, 18],
    [-1, 24],
    [1, 21],
    [3, 16],
    [0, 13],
    [-4, 12],
    [4, 11],
  ].forEach(([dx, h], i) => {
    const sw = Math.round(Math.sin(t * 1.5 + i) * 0.5);
    for (let y = 0; y < h; y++) {
      const w = y > h - 3 ? 1 : 2;
      rect(px + dx + sw * (y / h), py - y, w, 1, y % 4 === 0 ? '#6fae5f' : '#3f7d4a');
    }
    rect(px + dx - 1, py - h * 0.6, 1, h * 0.5, '#c9c25a');
  });
};
const sapling = (K, t, x, y) => {
  const { cyl, P, rect, blob } = K;
  cyl(x, y, 0, 8, 0.18, '#c46a48', '#a5573b');
  const [px, py] = P(x, y, 8);
  rect(px, py - 24, 2, 24, '#7a4a2a');
  [
    [-4, -22],
    [4, -19],
    [-5, -15],
    [4, -11],
    [-3, -26],
    [3, -27],
    [-4, -8],
  ].forEach(([dx, dy], i) => {
    blob(px + 1 + dx, py + dy, 3, i % 2 ? '#2f7a45' : '#3f9a5a');
    rect(px + 1 + dx, py + dy - 1, 1, 2, '#56b874');
  });
};
F.plants = (K, t) => {
  fern(K, t, 0.4, 0.4);
  grass(K, t, 1.5, 0.3);
  sapling(K, t, 1.25, 1.3);
};
F.plantFern = (K, t) => fern(K, t, 0.5, 0.5);
F.plantGrass = (K, t) => grass(K, t, 0.5, 0.5);
F.plantTree = (K, t) => sapling(K, t, 0.5, 0.5);
// The catalogue's painters (web/item-paint.js) for the kit pieces the live game never stands anywhere, as /assets shows
// them: the kit at the origin, one way round (flip 'none').
const KIT = {
  bookshelf: 'bookshelf',
  'coffee-bar': 'coffee',
  fridge: 'fridge',
  cooler: 'cooler',
  vending: 'vending',
  'table.pantry': 'table',
  partition: 'partition',
  plants: 'plants',
  'plant.fern': 'plantFern',
  'plant.grass': 'plantGrass',
  'plant.tree': 'plantTree',
};
for (const [id, key] of Object.entries(KIT))
  ItemPaint.register(id, (K, inst, t) =>
    id === 'vending' ? F.vending(K.kit, t, ItemPaint.rotOf(inst, Catalog.get(id))) : F[key](K.kit, t),
  );
// The one-cell bookshelf (GĐ5 FW5 R4): the kit's bookshelf, 1.2 tiles along x, an eighth of a cell back along x (2 px
// left, 1 up: whole px) so it overhangs its cell by at most 2 px at either end; the old two-cell one's art straddled
// its cells. Flipped, its mirror image round the anchor's column (ItemPaint.mirror) lies on the same cell. Drawn with
// its painter's own kit (made once, K.kit) under a whole-px translate, undone after: no kit a frame (fix round 1, F2;
// the kit rounds its points, so whole px move them exactly as a kit at the moved origin did).
const SHELF_BACK = [-2, -1];
ItemPaint.register('bookshelf.one', (K, inst, t) => {
  const ctx = K.ctx;
  ctx.translate(SHELF_BACK[0], SHELF_BACK[1]);
  try {
    F.bookshelf(K.kit, t);
  } finally {
    ctx.translate(-SHELF_BACK[0], -SHELF_BACK[1]);
  }
});
