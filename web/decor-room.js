// Bedroom and appliance pieces registered into F: single bed, bunk bed, wardrobe, 2.5D wall air conditioner, and
// 2000s-style standing fan, with 2-way or 4-way isometric rotation and back-to-front painter's order.
import { F, shade, text3 } from './decor-kit.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

const BED_TONES = {
  sage: '#4f8f7a',
  terracotta: '#d97757',
  navy: '#486591',
};

// Rotates canonical (x, y) in [0..W] x [0..H] into one of 4 isometric directions ('s'|'e'|'n'|'w'). sx shifts the
// piece along x first: a hung piece centred on its span (tests/hung-place.test.mjs).
export function turn(K, dir, W, H, sx = 0) {
  const d = dir === 'side' ? 'e' : dir === 'front' ? 's' : dir || 's';
  const pt = (x0, y, z = 0, x = x0 + sx) =>
    d === 'e' ? K.P(y, x, z) : d === 'n' ? K.P(W - x, H - y, z) : d === 'w' ? K.P(H - y, W - x, z) : K.P(x, y, z);
  const box = (x0, y, w, h, z0, z1, top, l, r, x = x0 + sx) => {
    if (d === 'e') K.box(y, x, h, w, z0, z1, top, l, r);
    else if (d === 'n') K.box(W - x - w, H - y - h, w, h, z0, z1, top, l, r);
    else if (d === 'w') K.box(H - y - h, W - x - w, h, w, z0, z1, top, l, r);
    else K.box(x, y, w, h, z0, z1, top, l, r);
  };
  const faceL = (a0, a1, y, z0, z1, c, x0 = a0 + sx, x1 = a1 + sx) => {
    if (d === 'e') K.faceR(y, x0, x1, z0, z1, c);
    else if (d === 'n') K.faceL(W - x1, W - x0, H - y, z0, z1, c);
    else if (d === 'w') K.faceR(H - y, W - x1, W - x0, z0, z1, c);
    else K.faceL(x0, x1, y, z0, z1, c);
  };
  const faceR = (x0, y0, y1, z0, z1, c, x = x0 + sx) => {
    if (d === 'e') K.faceL(y0, y1, x, z0, z1, c);
    else if (d === 'n') K.faceR(W - x, H - y1, H - y0, z0, z1, c);
    else if (d === 'w') K.faceL(H - y1, H - y0, W - x, z0, z1, c);
    else K.faceR(x, y0, y1, z0, z1, c);
  };
  const poly = (pts, fill, st) =>
    K.poly(
      pts.map(([x, y, z = 0]) => pt(x, y, z)),
      fill,
      st,
    );
  return { d, pt, box, faceL, faceR, poly, flip: d === 'n' || d === 'w' };
}

export function fitTurn(K, dir, w0, h0, W, H, keepD = false) {
  const R = turn(K, dir, W, H),
    mx = 0.05,
    sx = (W - mx * 2) / w0,
    sy = keepD ? 1 : (H - mx * 2) / h0,
    my = keepD ? (H - h0) / 2 : mx;
  return {
    d: R.d,
    flip: R.flip,
    pt: (x, y, z = 0) => R.pt(mx + x * sx, my + y * sy, z),
    box: (x, y, w, h, z0, z1, top, l, r) => R.box(mx + x * sx, my + y * sy, w * sx, h * sy, z0, z1, top, l, r),
    faceL: (x0, x1, y, z0, z1, c) => R.faceL(mx + x0 * sx, mx + x1 * sx, my + y * sy, z0, z1, c),
    faceR: (x, y0, y1, z0, z1, c) => R.faceR(mx + x * sx, my + y0 * sy, my + y1 * sy, z0, z1, c),
    poly: (pts, fill, st) => R.poly(pts.map(([x, y, z = 0]) => [mx + x * sx, my + y * sy, z]), fill, st),
  };
}

F.bedSingle = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 1.15, 2.1, 1, 2, false);
  const wood = '#a86b45',
    woodD = '#5c3a22',
    blank = BED_TONES[o.tone || 'sage'] || BED_TONES.sage;
  [
    [0.04, 0.04],
    [1.03, 0.04],
    [0.04, 1.98],
    [1.03, 1.98],
  ].forEach(([x, y]) => R.box(x, y, 0.08, 0.08, 0, 4, woodD));
  R.box(0, 0, 1.15, 2.1, 4, 7.5, wood, shade(wood, -20), shade(wood, -35));
  const head = () => {
    R.box(0, 0, 1.15, 0.14, 7.5, 22, '#9c623e', '#7d4d2f', '#633c24');
    if (!R.flip) {
      R.faceL(0.08, 1.07, 0.141, 14, 15, '#7d4d2f');
      R.faceL(0.08, 1.07, 0.141, 18, 19, '#7d4d2f');
    }
  };
  const foot = () => R.box(0, 1.98, 1.15, 0.12, 7.5, 11.5, '#9c623e', '#7d4d2f', '#633c24');
  const pillow = () => {
    R.box(0.16, 0.22, 0.83, 0.38, 11.5, 14, '#ffffff', '#e6e9ef', '#d2d7e0');
    K.line(R.pt(0.24, 0.4, 14), R.pt(0.91, 0.4, 14), '#dde3ec');
  };
  const blanket = () => {
    R.box(0.05, 0.72, 1.05, 1.26, 11.5, 12.9, blank, shade(blank, -20), shade(blank, -34));
    R.box(0.05, 0.7, 1.05, 0.16, 12.9, 13.4, shade(blank, 22), shade(blank, 6), shade(blank, -10));
  };
  if (R.flip) foot();
  else head();
  R.box(0.06, 0.14, 1.03, 1.84, 7.5, 11.5, '#f3efe6', '#dfd8c8', '#c9c1af');
  if (R.flip) {
    blanket();
    pillow();
    head();
  } else {
    pillow();
    blanket();
    foot();
  }
};

F.bedBunk = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 1.15, 2.15, 1, 2, false);
  const post = '#8a5a3a',
    rail = '#a86b45';
  const posts = y =>
    [0.02, 1.05].forEach(x => R.box(x, y, 0.09, 0.09, 0, 54, post, shade(post, -22), shade(post, -36)));
  const bunk = (z0, blank) => {
    R.box(0.04, 0.04, 1.07, 2.06, z0, z0 + 2.5, rail);
    R.box(0.08, 0.12, 0.99, 1.9, z0 + 2.5, z0 + 6, '#f3efe6', '#dfd8c8', '#c9c1af');
    const p = () => R.box(0.18, 0.18, 0.79, 0.35, z0 + 6, z0 + 8.3, '#ffffff', '#e6e9ef', '#d2d7e0');
    const b = () => R.box(0.07, 0.65, 1.01, 1.37, z0 + 6, z0 + 7.3, blank, shade(blank, -20), shade(blank, -34));
    if (R.flip) {
      b();
      p();
    } else {
      p();
      b();
    }
  };
  const ladder = () => {
    R.box(0.1, 2.06, 0.06, 0.06, 0, 38, '#7a4f2f');
    R.box(0.42, 2.06, 0.06, 0.06, 0, 38, '#7a4f2f');
    [8, 16, 24, 32].forEach(z => R.box(0.14, 2.07, 0.3, 0.04, z, z + 1.5, '#c79a6b'));
  };
  const guardrails = () => {
    R.box(1.06, 0.12, 0.06, 1.9, 38, 42, rail);
    R.box(0.11, 2.05, 0.94, 0.06, 38, 42, rail);
    R.box(0.11, 0.05, 0.94, 0.06, 38, 42, rail);
  };
  if (R.flip) {
    posts(2.04);
    ladder();
    bunk(4.5, '#4f86c6');
    bunk(28.5, '#e07a5f');
    guardrails();
    posts(0.02);
  } else {
    posts(0.02);
    bunk(4.5, '#4f86c6');
    bunk(28.5, '#e07a5f');
    posts(2.04);
    guardrails();
    ladder();
  }
};

F.wardrobe = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 1.3, 0.62, 2, 1, true);
  const w = '#8a5a3a',
    wL = '#a06b45',
    wD = '#5c3a22';
  [
    [0.05, 0.05],
    [1.18, 0.05],
    [0.05, 0.54],
    [1.18, 0.54],
  ].forEach(([x, y]) => R.box(x, y, 0.07, 0.07, 0, 2, wD));
  R.box(0, 0, 1.3, 0.62, 2, 50, w, wL, '#6b4428');
  R.box(-0.03, -0.02, 1.36, 0.66, 50, 52.5, wL, w, wD);
  R.faceL(0.06, 1.24, 0.622, 3.5, 11, '#754b2e');
  R.faceL(0.08, 1.22, 0.624, 10.2, 11, '#a86b45');
  [0.38, 0.92].forEach(x => {
    const [kx, ky] = R.pt(x, 0.63, 7);
    K.rect(kx, ky, 2, 2, '#ffd166');
  });
  if (o.door === 'open') {
    R.faceL(0.06, 0.64, 0.621, 12.5, 48.5, '#2b1c12');
    R.faceL(0.08, 0.62, 0.61, 41, 42.5, w);
    R.faceL(0.12, 0.36, 0.6, 42.5, 45, '#e6e9ef');
    R.faceL(0.14, 0.35, 0.6, 45, 47, '#5b8def');
    R.faceL(0.08, 0.62, 0.58, 38.5, 39.2, '#b8c1d1');
    [
      [0.12, '#e5484d'],
      [0.27, '#3e8ed0'],
      [0.42, '#f3efe6'],
    ].forEach(([sx, col]) => {
      R.faceL(sx, sx + 0.12, 0.57, 25, 37.5, col);
      R.faceL(sx + 0.04, sx + 0.08, 0.57, 37.5, 38.8, '#ffd166');
    });
    R.box(-0.02, 0.62, 0.06, 0.52, 12.5, 49, wL, w, wD);
    R.faceL(0.66, 1.24, 0.622, 12.5, 48.5, '#7c5033');
    R.faceL(0.72, 1.18, 0.624, 15, 46, w);
    const [hx, hy] = R.pt(0.7, 0.63, 29);
    K.rect(hx, hy, 2, 5, '#ffd166');
  } else {
    R.faceL(0.06, 0.64, 0.622, 12.5, 48.5, '#7c5033');
    R.faceL(0.12, 0.58, 0.624, 15, 46, w);
    R.faceL(0.66, 1.24, 0.622, 12.5, 48.5, '#7c5033');
    R.faceL(0.72, 1.18, 0.624, 15, 46, w);
    R.faceL(0.645, 0.655, 0.625, 12.5, 48.5, '#422817');
    [0.58, 0.7].forEach(x => {
      const [hx, hy] = R.pt(x, 0.63, 29);
      K.rect(hx, hy, 2, 5, '#ffd166');
    });
  }
};

F.aircon = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 2, 0.36); // the unit centred on its 2-cell span
  const on = o.power !== 'off';
  K.alpha(0.22, () => {
    R.poly(
      [
        [0.345, 0, 42.5],
        [1.705, 0, 42.5],
        [1.705, 0.38, 42.5],
        [0.345, 0.38, 42.5],
      ],
      '#000000',
    );
  });
  if (on && o.night) {
    K.alpha(0.14, () => {
      R.poly(
        [
          [0.275, 0.36, 42],
          [1.725, 0.36, 42],
          [1.725, 0.8, 36],
          [0.275, 0.8, 36],
        ],
        '#7ef9ff',
      );
    });
  }
  R.box(0.325, 0, 1.35, 0.36, 44, 54, '#f8fafc', '#e6ebf2', '#c5cfdd');
  R.poly(
    [
      [0.405, 0.06, 54.05],
      [1.595, 0.06, 54.05],
      [1.595, 0.16, 54.05],
      [0.405, 0.16, 54.05],
    ],
    '#d5dde8',
  );
  R.faceL(0.365, 1.635, 0.362, 51.2, 51.9, '#cbd5e1');
  [46, 48, 50].forEach(z => R.faceR(1.677, 0.08, 0.28, z, z + 0.8, '#94a3b8'));
  if (on) {
    R.faceL(0.385, 1.545, 0.362, 44.6, 46.8, '#1e293b');
    R.faceL(0.385, 1.545, 0.39, 43.9, 44.7, '#f1f5f9');
  } else {
    R.faceL(0.385, 1.545, 0.362, 44.8, 45.8, '#cbd5e1');
  }
  const [lx, ly] = R.pt(1.585, 0.365, 48.8);
  K.rect(lx, ly, 2, 2, on ? '#50fa7b' : '#e5484d');
  if (on) {
    const [tx, ty] = R.pt(1.285, 0.365, 50.2);
    text3(K.ctx, '24', tx, ty, o.night ? '#7ef9ff' : '#3a6ea5');
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.9 + i * 0.33) % 1;
      // the breeze: two short strokes along the unit, so they turn with it onto a left wall
      const x = 0.545 + i * 0.38,
        y = 0.42 + ph * 0.65,
        z = 43 - ph * 14;
      K.alpha(0.65 * (1 - ph), () => {
        K.line(R.pt(x, y, z), R.pt(x + 0.3, y, z), '#9fd3ff');
        K.line(R.pt(x + 0.12, y + 0.1, z - 1.5), R.pt(x + 0.37, y + 0.1, z - 1.5), '#9fd3ff');
      });
    }
  }
};

F.standingFan = (K, t, o) => {
  o = o || {};
  const side = o.dir === 'side';
  const R = turn(K, side ? 'e' : 's', 1.0, 1.0);
  const { ctx } = K;
  const on = o.power !== 'off';
  const sw = on ? Math.sin(t * 1.5) * 2.5 : 1.0;
  R.box(0.26, 0.26, 0.48, 0.48, 0, 2.2, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.box(0.33, 0.33, 0.34, 0.34, 2.2, 3.2, '#f1f5f9', '#cbd5e1', '#94a3b8');
  [
    [0.34, '#e5484d'],
    [0.42, '#f8fafc'],
    [0.5, '#93c5fd'],
    [0.58, '#3b82f6'],
  ].forEach(([bx, col]) => R.box(bx, 0.58, 0.05, 0.07, 2.2, 3.4, col));
  R.box(0.46, 0.46, 0.08, 0.08, 3.2, 19, '#f1f5f9', '#cbd5e1', '#94a3b8');
  R.box(0.44, 0.44, 0.12, 0.12, 11, 12.5, '#64748b');
  const [tx, ty] = R.pt(0.5, 0.5, 21);
  const hx = Math.round(tx + (side ? -sw : sw)),
    hy = Math.round(ty);
  K.rect(side ? hx : hx - 4, hy - 2, 4, 4, '#94a3b8');
  K.rect(side ? hx + 1 : hx - 4, hy - 2, 3, 1.5, '#cbd5e1');
  const cx = hx + (side ? -1.5 : 1.5),
    cy = hy + 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(side ? 0.22 : -0.22);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  for (let s = 0; s < 6; s++) {
    const sa = (s * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(sa) * 6.0, Math.sin(sa) * 6.6);
    ctx.stroke();
  }
  const baseAngle = on ? t * 14 : 0.5;
  for (let k = 0; k < 3; k++) {
    const a = baseAngle + (k * Math.PI * 2) / 3;
    const a1 = a - 0.36,
      a2 = a + 0.36;
    ctx.fillStyle = k === 0 ? '#60a5fa' : '#3b82f6';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a1) * 5.0, Math.sin(a1) * 5.6);
    ctx.lineTo(Math.cos(a) * 5.6, Math.sin(a) * 6.2);
    ctx.lineTo(Math.cos(a2) * 5.0, Math.sin(a2) * 5.6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(0, 0, 6.0, 6.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#94a3b8';
  ctx.beginPath();
  ctx.ellipse(0, 0, 3.2, 3.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-1.5, -1.5, 3, 3);
  ctx.fillStyle = '#e5484d';
  ctx.fillRect(-1, -1, 2, 1);
  ctx.restore();
};

const DIRS4 = ['s', 'e', 'n', 'w'];
const TONES = ['sage', 'terracotta', 'navy'];
const ROOM_O = { dir: 's', tone: 'sage', door: 'closed', power: 'on', wall: 'back', night: false };
ItemPaint.register('bed.single', (K, inst, t) => {
  const r = ItemPaint.rotOf(inst, Catalog.get('bed.single'));
  ROOM_O.dir = DIRS4[r] || 's';
  ROOM_O.tone = inst.tone || TONES[(inst.c && inst.c[0]) || 0] || 'sage';
  F.bedSingle(K.kit, t, ROOM_O);
});
ItemPaint.register('bed.bunk', (K, inst, t) => {
  const r = ItemPaint.rotOf(inst, Catalog.get('bed.bunk'));
  ROOM_O.dir = DIRS4[r] || 's';
  F.bedBunk(K.kit, t, ROOM_O);
});
ItemPaint.register('wardrobe', (K, inst, t) => {
  const r = ItemPaint.rotOf(inst, Catalog.get('wardrobe'));
  ROOM_O.dir = r & 1 ? 'side' : 'front';
  ROOM_O.door = inst.door || 'closed';
  F.wardrobe(K.kit, t, ROOM_O);
});
ItemPaint.register('aircon', (K, inst, t, st) => {
  ROOM_O.wall = inst.flip || inst.side === 'w' ? 'left' : 'back';
  ROOM_O.power = 'on';
  ROOM_O.night = Light.night(st.df);
  F.aircon(K.kit, t, ROOM_O);
});
ItemPaint.register('standing-fan', (K, inst, t) => {
  const r = ItemPaint.rotOf(inst, Catalog.get('standing-fan'));
  ROOM_O.dir = r & 1 ? 'side' : 'front';
  ROOM_O.power = inst.power || 'on';
  F.standingFan(K.kit, t, ROOM_O);
});
