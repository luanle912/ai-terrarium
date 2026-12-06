// Indoor plants & outdoor garden assets (16) — island-toned lighting, winter snow, and Christmas event variants.
import { F, mix } from './decor-kit.js';
import { fitTurn, turn } from './decor-room.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

const XMAS_LIGHTS = ['#ff5a5f', '#ffd166', '#50fa7b', '#38bdf8'];

export function toneCol(o, col, sn = 0) {
  if (!col || col[0] !== '#') return col;
  if (o && o.C) return o.C(col, sn);
  let c = o && o.night ? mix(col, '#1c2842', 0.44) : col;
  if (sn && o && o.snow) c = mix(c, '#dce6f4', Math.min(1, sn * o.snow));
  return c;
}

export function outdoorKit(K, o) {
  const T = (c, sn = 0) => toneCol(o, c, sn);
  return {
    g: K.g,
    P: K.P,
    poly: (pts, c) => K.poly(pts, T(c, 0.2)),
    line: (a, b, c, w) => K.line(a, b, T(c, 0.2), w),
    rect: (x, y, w, h, c, sn = 0) => K.rect(x, y, w, h, T(c, sn)),
    ell: (x, y, rx, ry, c, sn = 0) => K.ell(x, y, rx, ry, T(c, sn)),
    blob: (x, y, r, c, sn = 0) => K.blob(x, y, r, T(c, sn)),
    alpha: K.alpha,
    faceL: (x0, x1, y, z0, z1, c, sn = 0) => K.faceL(x0, x1, y, z0, z1, T(c, sn)),
    faceR: (x, y0, y1, z0, z1, c, sn = 0) => K.faceR(x, y0, y1, z0, z1, T(c, sn)),
    cyl: (x, y, z0, z1, r, top, side, snTop = 0.72) => K.cyl(x, y, z0, z1, r, T(top, snTop), T(side, 0.15)),
    box: (x, y, w, d, z0, z1, top, left, right, snTop = 0.75) => {
      const l = left || mix(top, '#0f172a', 0.18),
        r = right || mix(top, '#0f172a', 0.34);
      K.box(x, y, w, d, z0, z1, T(top, snTop), T(l, 0.12), T(r, 0.12));
    },
  };
}

export function softGlow(K, gx, gy, rad, col = '#ffd166', a = 0.36) {
  const g = K.g;
  if (g && typeof g.createRadialGradient === 'function') {
    const gr = g.createRadialGradient(gx, gy, 0, gx, gy, rad);
    const n = parseInt(col.slice(1), 16),
      rgb = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
    gr.addColorStop(0, `rgba(${rgb},${a})`);
    gr.addColorStop(0.5, `rgba(${rgb},${(a * 0.42).toFixed(2)})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(gx - rad, gy - rad, rad * 2, rad * 2);
  } else {
    K.alpha(a * 0.5, () => K.ell(gx, gy, rad * 0.7, rad * 0.45, col));
  }
}

F.plantMonstera = K => {
  K.cyl(0.5, 0.5, 0, 7, 0.18, '#c46a48', '#a5573b');
  K.cyl(0.5, 0.5, 6.8, 7.2, 0.15, '#4a3527', '#4a3527');
  const [px, py] = K.P(0.5, 0.5, 7);
  [
    [-6, -6, 4.5, '#2e8556'],
    [5, -8, 4.5, '#3fa36b'],
    [0, -13, 5, '#46a758'],
    [6, -2, 3.5, '#25704a'],
    [-6, -1, 3.5, '#25704a'],
  ].forEach(([dx, dy, r, c]) => {
    K.blob(px + dx, py + dy, r, c);
    K.rect(px + dx - 1, py + dy, 2, 1, '#5cc187');
  });
};

F.plantCactus = K => {
  K.cyl(0.5, 0.5, 0, 6, 0.16, '#d97757', '#b45f43');
  const [px, py] = K.P(0.5, 0.5, 6);
  K.rect(px - 2, py - 15, 5, 15, '#3f9a5a');
  K.rect(px, py - 14, 1, 13, '#5cc187');
  K.rect(px - 6, py - 10, 4, 3, '#3f9a5a');
  K.rect(px - 6, py - 13, 2, 3, '#3f9a5a');
  K.rect(px + 3, py - 12, 4, 3, '#46a758');
  K.rect(px + 5, py - 15, 2, 3, '#46a758');
};

F.plantBamboo = K => {
  K.box(0.28, 0.28, 0.44, 0.44, 0, 8, '#334155', '#1e293b', '#0f172a');
  const [px, py] = K.P(0.5, 0.5, 8);
  [-4, 0, 4].forEach((dx, i) => {
    const h = 18 + i * 2;
    K.rect(px + dx, py - h, 2, h, '#6fae5f');
    K.rect(px + dx, py - h + 5, 2, 1, '#3f7d4a');
    K.rect(px + dx, py - h + 11, 2, 1, '#3f7d4a');
    K.rect(px + dx - 2, py - h + 2, 5, 3, '#46a758');
  });
};

F.plantBonsai = K => {
  K.box(0.26, 0.28, 0.48, 0.42, 0, 5, '#475569', '#334155', '#1e293b');
  const [px, py] = K.P(0.5, 0.5, 5);
  K.rect(px - 1, py - 9, 3, 9, '#7a4f2f');
  K.rect(px - 4, py - 10, 4, 2, '#7a4f2f');
  K.blob(px - 4, py - 11, 4, '#2e8556');
  K.blob(px + 3, py - 13, 3.5, '#46a758');
  K.blob(px, py - 15, 3, '#5cc187');
};

F.treeSakura = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  OK.cyl(0.5, 0.5, 0, 18, 0.13, '#7a4f2f', '#5c3a22', 0.2);
  const [px, py] = K.P(0.5, 0.5, 22);
  OK.blob(px, py + 2, 10, '#db2777', 0.25);
  OK.blob(px, py, 10, '#f472b6', 0.35);
  OK.blob(px - 5, py + 2, 7, '#f9a8d4', 0.4);
  OK.blob(px + 5, py + 1, 7, '#fbcfe8', 0.4);
  OK.blob(px - 1, py - 5, 6, '#fdf2f8', 0.85);
  if (o.christmas) {
    const ph = Math.floor((t || 0) * 2);
    [
      [-5, 1],
      [4, -1],
      [0, 4],
    ].forEach(([dx, dy], i) => K.rect(px + dx, py + dy, 2, 2, XMAS_LIGHTS[(ph + i) % 4]));
  }
};

F.treePalm = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  OK.cyl(0.5, 0.5, 0, 24, 0.11, '#a86b45', '#7a4f2f', 0.2);
  const [px, py] = K.P(0.5, 0.5, 25);
  [
    [-11, 2, '#2e8556'],
    [4, 2, '#2e8556'],
    [-9, -4, '#46a758'],
    [2, -4, '#46a758'],
    [-4, -7, '#6fae5f'],
  ].forEach(([dx, dy, c]) => OK.rect(px + dx, py + dy, 9, 3, c, 0.72));
  OK.rect(px - 2, py + 1, 2, 2, '#5c3a22');
  OK.rect(px + 1, py + 1, 2, 2, '#5c3a22');
};

F.flowerBed = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.8, 0.8, 2, 1, false);
  R.box(0.08, 0.08, 1.64, 0.64, 0, 4.5, '#8a5a3a', '#6b4428', '#5c3a22');
  R.box(0.14, 0.14, 1.52, 0.52, 4, 4.6, '#4a3527');
  [
    [0.32, 0.38, '#e5484d'],
    [0.64, 0.34, '#ffd166'],
    [0.98, 0.42, '#f472b6'],
    [1.32, 0.36, '#a78bfa'],
    [1.52, 0.44, '#ff8b3d'],
  ].forEach(([fx, fy, c]) => {
    const [px, py] = R.pt(fx, fy, 4.6);
    OK.rect(px - 2, py - 1, 4, 2, '#3d7a47', 0.55);
    OK.rect(px - 1, py - 4, 3, 3, c, 0.4);
  });
};

F.woodenBridge = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.8, 0.92, 2, 1, false);
  for (let i = 0; i < 6; i++) {
    const z = i === 0 || i === 5 ? 1.5 : i === 1 || i === 4 ? 3 : 4;
    R.box(0.1 + i * 0.28, 0.12, 0.24, 0.68, z - 1.5, z, '#9a633f', '#7d4f32', '#613d25');
  }
  [0.14, 0.9, 1.62].forEach(x => {
    R.box(x, 0.1, 0.08, 0.08, 2, 11, '#7a4f2f');
    R.box(x, 0.74, 0.08, 0.08, 2, 11, '#7a4f2f');
  });
  R.box(0.14, 0.1, 1.56, 0.06, 10, 11.5, '#b68657');
  R.box(0.14, 0.74, 1.56, 0.06, 10, 11.5, '#b68657');
};

F.fountain = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const icy = !!(o.frozen || o.snow > 0.2);
  // Stepped stone plinth + carved basin wall matching island STONE palette
  OK.cyl(1.0, 1.0, 0, 1.8, 0.88, '#6f7887', '#4e5663', 0.65);
  OK.cyl(1.0, 1.0, 1.8, 6.0, 0.8, '#8a94a6', '#5e6775', 0.85);
  // Water or frozen winter ice
  OK.cyl(1.0, 1.0, 5.2, 5.7, 0.66, icy ? '#9cb8d4' : '#3578b8', icy ? '#7b99b8' : '#24588a', 0.35);
  for (let a = 0; a < 8; a++) {
    const th = (a / 8) * Math.PI * 2;
    OK.box(0.9 + Math.cos(th) * 0.7, 0.9 + Math.sin(th) * 0.7, 0.2, 0.2, 5.6, 6.8, '#9aa4b6', '#697382', '#4c5461');
  }
  // Central fluted pedestal + carved collar + upper stone bowl
  OK.cyl(1.0, 1.0, 5.6, 13.0, 0.2, '#8b95a7', '#5f6876', 0.35);
  OK.cyl(1.0, 1.0, 8.8, 10.0, 0.28, '#9aa4b6', '#687180', 0.65);
  OK.cyl(1.0, 1.0, 12.6, 15.0, 0.38, '#9aa4b6', '#687180', 0.85);
  OK.cyl(1.0, 1.0, 14.7, 15.2, 0.29, icy ? '#a9c4de' : '#4a90cc', '#2c6496', 0.45);
  OK.cyl(1.0, 1.0, 15.0, 20.0, 0.11, '#8b95a7', '#5f6876', 0.5);
  const [fx, fy] = K.P(1.0, 1.0, 20.5);
  if (icy) {
    OK.rect(fx - 7, fy + 10, 14, 1, '#dce7f3', 0.9);
    OK.rect(fx - 4, fy + 6, 1, 3, '#c8daec', 0.8);
    OK.rect(fx + 3, fy + 6, 1, 3, '#c8daec', 0.8);
  } else {
    const dy = Math.floor((t || 0) * 6) % 3;
    OK.rect(fx - 2, fy - 4 - dy, 4, 4, '#9ecdf2', 0);
    OK.rect(fx - 5, fy - 1 + dy, 2, 4, '#79b8ec', 0);
    OK.rect(fx + 3, fy - 1 + dy, 2, 4, '#79b8ec', 0);
  }
  if (o.christmas) {
    const ph = Math.floor((t || 0) * 2.5);
    for (let i = 0; i < 6; i++) {
      const th = (i / 6) * Math.PI * 2;
      const [lx, ly] = K.P(1.0 + Math.cos(th) * 0.74, 1.0 + Math.sin(th) * 0.74, 5.4);
      OK.rect(lx - 2, ly - 1, 4, 2, '#235c38', 0.3);
      K.rect(lx, ly - 1, 2, 2, XMAS_LIGHTS[(ph + i) % 4]);
    }
    if (o.night) softGlow(K, fx, fy - 2, 18, '#ffd166', 0.3);
    K.rect(fx - 2, fy - 4, 4, 3, '#ffd166');
  }
};

F.swing = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.6, 0.8, 2, 1, false);
  [0.14, 1.38].forEach(x => {
    R.box(x, 0.18, 0.08, 0.44, 0, 2, '#5c3a22');
    R.box(x, 0.34, 0.08, 0.12, 2, 28, '#7a4f2f');
  });
  R.box(0.12, 0.34, 1.36, 0.1, 27, 29.5, '#9d6641');
  const sw = Math.sin((t || 0) * 2) * 2;
  const [lx, ly] = R.pt(0.55, 0.4, 27);
  const [rx, ry] = R.pt(1.05, 0.4, 27);
  OK.line([lx, ly], [lx + sw, ly + 17], '#5c6675');
  OK.line([rx, ry], [rx + sw, ry + 17], '#5c6675');
  OK.rect(lx + sw - 2, ly + 17, rx - lx + 4, 3, '#b68657', 0.6);
  if (o.christmas) {
    const ph = Math.floor((t || 0) * 2);
    for (let i = 0; i < 4; i++) {
      const [bx, by] = R.pt(0.28 + i * 0.32, 0.4, 27);
      K.rect(bx, by, 2, 2, XMAS_LIGHTS[(ph + i) % 4]);
    }
  }
};

F.loungerUmbrella = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.6, 0.9, 2, 1, false);
  // Weighted cast-iron umbrella stand beside lounger + pole + side tray
  R.box(1.3, 0.62, 0.24, 0.24, 0, 1.6, '#4c5461', '#3b424d', '#2b313a');
  const [ux, uy] = R.pt(1.42, 0.74, 1.5);
  OK.rect(ux - 1, uy - 23, 2, 23, '#6b4428', 0);
  R.box(1.32, 0.64, 0.2, 0.2, 9, 10, '#8a5a3a');
  // Teak slatted lounger frame & legs
  [
    [0.14, 0.12],
    [1.26, 0.12],
    [0.14, 0.56],
    [1.26, 0.56],
  ].forEach(([x, y]) => R.box(x, y, 0.07, 0.07, 0, 3, '#6b4428'));
  R.box(0.1, 0.08, 1.28, 0.56, 2.8, 4.1, '#8a5a3a', '#6b4428', '#52341e');
  // Tailored linen cushion + stepped reclined backrest + pillow
  R.box(0.42, 0.12, 0.92, 0.48, 4.1, 5.6, '#c7c0b3', '#aba395', '#8f8779');
  R.box(0.28, 0.12, 0.16, 0.48, 4.1, 6.8, '#c7c0b3', '#aba395', '#8f8779');
  R.box(0.16, 0.12, 0.14, 0.48, 4.1, 8.2, '#c7c0b3', '#aba395', '#8f8779');
  R.box(0.1, 0.12, 0.1, 0.48, 4.1, 9.6, '#c7c0b3', '#aba395', '#8f8779');
  R.box(0.13, 0.18, 0.14, 0.36, 8.8, 10.4, o.christmas ? '#9e2a2b' : '#6c798c');
  // Ribbed paneled beach umbrella canopy (holly & crimson in Christmas)
  const cA = o.christmas ? '#1f6b41' : '#a83b3a',
    cB = o.christmas ? '#9e2a2b' : '#cfc8ba',
    rim = o.christmas ? '#c79b2b' : '#852d2c';
  OK.ell(ux, uy - 21.5, 13.5, 6.5, rim, 0.2);
  OK.ell(ux, uy - 22.8, 13, 6.0, cA, 0.65);
  OK.poly([[ux, uy - 28.5], [ux - 10, uy - 21.5], [ux - 3, uy - 17.5]], cB);
  OK.poly([[ux, uy - 28.5], [ux + 10, uy - 21.5], [ux + 3, uy - 17.5]], cB);
  OK.poly([[ux, uy - 28.5], [ux - 4, uy - 27.5], [ux + 4, uy - 27.5]], cA);
  OK.rect(ux - 1, uy - 30, 2, 2, o.christmas ? '#eab308' : '#7a4f2f', 0.7);
  if (o.snow > 0.1) OK.ell(ux, uy - 26.2, 7.5, 3.0, '#d8e3f0', 0.9);
  if (o.christmas) {
    const ph = Math.floor((t || 0) * 2.5);
    [-9, -3, 3, 9].forEach((dx, i) => {
      const dy = Math.abs(dx) > 5 ? 2 : 0;
      K.rect(ux + dx, uy - 18 - dy, 2, 2, XMAS_LIGHTS[(ph + i) % 4]);
    });
    if (o.night) softGlow(K, ux, uy - 18, 15, '#ffd166', 0.24);
  }
};

F.bbqGrill = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = turn(OK, o.dir === 'side' ? 'e' : 's', 0.82, 0.72);
  [
    [0.16, 0.16],
    [0.58, 0.16],
    [0.16, 0.5],
    [0.58, 0.5],
  ].forEach(([x, y]) => R.box(x, y, 0.06, 0.06, 0, 10, '#475569'));
  R.box(0.12, 0.12, 0.56, 0.46, 10, 15, '#2b3444', '#1a2230', '#0e141f');
  K.box(0.18, 0.18, 0.44, 0.34, 15, 16, '#ff8b3d');
  OK.box(0.24, 0.24, 0.16, 0.1, 16, 17, '#a86b45', '#7a4f2f', '#5c3a22', 0);
  const p = ((t || 0) * 0.8) % 1;
  const [sx, sy] = R.pt(0.4, 0.35, 18 + p * 10);
  K.alpha(0.55 * (1 - p), () => OK.rect(sx, sy, 3, 2, '#cbd5e1', 0));
};

F.mailbox = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = turn(OK, o.dir === 'side' ? 'e' : 's', 0.62, 0.62);
  R.box(0.26, 0.26, 0.08, 0.08, 0, 14, '#7a4f2f');
  R.box(0.16, 0.16, 0.28, 0.28, 14, 21, '#3e8ed0', '#2563eb', '#1d4ed8');
  OK.faceL(0.2, 0.4, 0.442, 18, 19.2, '#d8e0eb');
  R.box(0.44, 0.28, 0.04, 0.04, 17, 22, '#e5484d', '#b91c1c', '#991b1b', 0);
  if (o.christmas) {
    const [wx, wy] = R.pt(0.3, 0.45, 16);
    OK.rect(wx - 2, wy - 2, 4, 4, '#235c38', 0.2);
    K.rect(wx - 1, wy - 1, 2, 2, '#ff5a5f');
  }
};

F.stoneLantern = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  OK.box(0.3, 0.3, 0.4, 0.4, 0, 3, '#8a94a6', '#5f6876', '#464e5a');
  OK.box(0.4, 0.4, 0.2, 0.2, 3, 12, '#8a94a6', '#697382', '#4c5461', 0.25);
  OK.box(0.32, 0.32, 0.36, 0.36, 12, 18, '#697382', '#4e5663', '#3b424d', 0.2);
  if (o.night) {
    K.faceL(0.37, 0.63, 0.682, 13, 17, '#ffe7a3');
    K.faceR(0.682, 0.37, 0.63, 13, 17, '#f5c451');
  }
  OK.box(0.22, 0.22, 0.56, 0.56, 18, 21, '#9aa4b6', '#697382', '#4c5461', 0.85);
  OK.box(0.42, 0.42, 0.16, 0.16, 21, 23, '#b0bacb', '#7a8494', '#58606e', 0.9);
  if (o.christmas) {
    OK.box(0.7, 0.42, 0.08, 0.08, 0, 10, '#c8ced8', '#a8b0be', '#8b95a7', 0.85);
    K.faceL(0.71, 0.77, 0.502, 2, 4, '#c93434');
    K.faceL(0.71, 0.77, 0.502, 6, 8, '#c93434');
  }
  if (o.night) {
    const [gx, gy] = K.P(0.5, 0.5, 15);
    softGlow(K, gx, gy, 22, '#ffd166', 0.36);
  }
};

F.well = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const icy = !!(o.frozen || o.snow > 0.2);
  OK.cyl(0.5, 0.5, 0, 10, 0.34, '#8a94a6', '#5e6775', 0.6);
  OK.cyl(0.5, 0.5, 9.8, 10.2, 0.26, icy ? '#9cb8d4' : '#3578b8', '#24588a', 0.4);
  [0.24, 0.7].forEach(x => OK.box(x, 0.46, 0.06, 0.06, 10, 24, '#7a4f2f', '#5c3a22', '#472c19', 0));
  OK.box(0.2, 0.3, 0.6, 0.4, 23, 27.5, '#9d6641', '#7d4f32', '#613d25', 0.9);
  OK.box(0.42, 0.42, 0.16, 0.16, 11, 14, '#7a4f2f', '#5c3a22', '#472c19', 0);
  if (o.christmas) {
    const ph = Math.floor((t || 0) * 2.2);
    [0.25, 0.45, 0.65].forEach((x, i) => {
      const [lx, ly] = K.P(x, 0.7, 23);
      OK.rect(lx - 1, ly, 3, 2, '#235c38', 0.2);
      K.rect(lx, ly, 2, 2, XMAS_LIGHTS[(ph + i) % 4]);
    });
  }
};

F.bicycle = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 1.4, 0.5, 2, 1, true);
  const [w1x, w1y] = R.pt(0.3, 0.25, 4);
  const [w2x, w2y] = R.pt(1.1, 0.25, 4);
  OK.ell(w1x, w1y, 5, 5, '#1e293b', 0.1);
  OK.ell(w1x, w1y, 3, 3, '#94a3b8', 0.2);
  OK.ell(w2x, w2y, 5, 5, '#1e293b', 0.1);
  OK.ell(w2x, w2y, 3, 3, '#94a3b8', 0.2);
  OK.line([w1x, w1y], [(w1x + w2x) / 2, w1y - 5], '#c93b40', 2);
  OK.line([(w1x + w2x) / 2, w1y - 5], [w2x - 2, w2y - 7], '#c93b40', 2);
  OK.line([w2x, w2y], [w2x - 2, w2y - 10], '#64748b', 2);
  OK.rect((w1x + w2x) / 2 - 2, w1y - 8, 5, 2, '#1e293b', 0.6);
};

const GD_O = { dir: 'front', night: false, snow: 0, frozen: false, christmas: false, C: null };
const setEnv = (K, st, rot) => {
  GD_O.dir = rot & 1 ? 'side' : 'front';
  GD_O.night = Light.night(st.df);
  GD_O.snow = st.snow || 0;
  GD_O.frozen = st.season === 'winter';
  GD_O.christmas = !!(
    st.look &&
    ((st.look.event && st.look.event.key === 'christmas') ||
      (st.look.of && st.look.of('lamp') === 'christmas') ||
      (st.look.extras && st.look.extras.size > 0))
  );
  GD_O.C = K.C || null;
};
const regG2 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    setEnv(K, st, ItemPaint.rotOf(inst, Catalog.get(id)));
    fn(K.kit, t, GD_O);
  });
['flower-bed', 'wooden-bridge', 'swing', 'lounger-umbrella', 'bbq-grill', 'mailbox', 'bicycle'].forEach(id =>
  regG2(id, F[id.replace(/-([a-z])/g, (_, c) => c.toUpperCase())]),
);
['tree-sakura', 'tree-palm', 'fountain', 'well', 'stone-lantern'].forEach(id => {
  const fn = F[id.replace(/-([a-z])/g, (_, c) => c.toUpperCase())];
  ItemPaint.register(id, (K, inst, t, st) => {
    setEnv(K, st, 0);
    fn(K.kit, t, GD_O);
  });
});
['plant-monstera', 'plant-cactus', 'plant-bamboo', 'plant-bonsai'].forEach(id => {
  const fn = F[id.replace(/-([a-z])/g, (_, c) => c.toUpperCase())];
  ItemPaint.register(id, (K, inst, t) => fn(K.kit, t));
});
