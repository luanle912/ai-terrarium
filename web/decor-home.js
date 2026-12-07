// Home & Living assets (10): double bed, vanity table, TV stand, washing machine, home dining table,
// shoe cabinet, clothes rack, fireplace, piano and aquarium — detailed to match decor-furniture.js.
import { F, shade } from './decor-kit.js';
import { fitTurn, turn } from './decor-room.js';
import { miniChair } from './decor-office-pro.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

const BED_TONES = { sage: '#4f8f7a', terracotta: '#d97757', navy: '#486591' };
const DIRS4 = ['s', 'e', 'n', 'w'];

F.bedDouble = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 1.9, 2.05, 2, 2, false);
  const wood = '#a86b45',
    blank = BED_TONES[o.tone || 'sage'] || BED_TONES.sage;
  [
    [0.05, 0.05],
    [1.77, 0.05],
    [0.05, 1.92],
    [1.77, 1.92],
  ].forEach(([x, y]) => R.box(x, y, 0.08, 0.08, 0, 4, '#5c3a22'));
  R.box(0, 0, 1.9, 2.05, 4, 7.5, wood, shade(wood, -20), shade(wood, -35));
  const head = () => {
    R.box(0, 0, 1.9, 0.14, 7.5, 24, '#9c623e', '#7d4d2f', '#633c24');
    if (!R.flip) {
      R.faceL(0.12, 1.78, 0.142, 15, 16.5, '#7d4d2f');
      R.faceL(0.12, 1.78, 0.142, 19.5, 21, '#7d4d2f');
    }
  };
  const foot = () => R.box(0, 1.93, 1.9, 0.12, 7.5, 11.5, '#9c623e', '#7d4d2f', '#633c24');
  const pillows = () => {
    R.box(0.18, 0.22, 0.72, 0.36, 11.5, 14, '#ffffff', '#e6e9ef', '#d2d7e0');
    R.box(1.0, 0.22, 0.72, 0.36, 11.5, 14, '#ffffff', '#e6e9ef', '#d2d7e0');
  };
  const blanket = () => {
    R.box(0.05, 0.7, 1.8, 1.24, 11.5, 13, blank, shade(blank, -20), shade(blank, -34));
    R.box(0.05, 0.68, 1.8, 0.16, 13, 13.5, shade(blank, 22), shade(blank, 6), shade(blank, -10));
    R.box(0.35, 1.35, 1.2, 0.45, 13, 13.4, '#e8d9bf');
  };
  if (R.flip) foot();
  else head();
  R.box(0.06, 0.14, 1.78, 1.8, 7.5, 11.5, '#f3efe6', '#dfd8c8', '#c9c1af');
  if (R.flip) {
    blanket();
    pillows();
    head();
  } else {
    pillows();
    blanket();
    foot();
  }
};

F.vanityTable = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 1.4, 0.8, 2, 1, false);
  const w = '#e6d8c3';
  [
    [0.06, 0.06],
    [1.28, 0.06],
    [0.06, 0.44],
    [1.28, 0.44],
  ].forEach(([x, y]) => R.box(x, y, 0.06, 0.06, 0, 10, '#a86b45'));
  R.box(0.04, 0.04, 1.32, 0.48, 10, 14, w, shade(w, -18), shade(w, -32));
  [0.14, 0.76].forEach(dx => {
    R.faceL(dx, dx + 0.5, 0.522, 10.8, 13.2, '#c79a6b');
    const [kx, ky] = R.pt(dx + 0.25, 0.524, 12);
    K.rect(kx, ky, 2, 1.5, '#ffd166');
  });
  // Framed mirror with diagonal sheen + perfume bottles + cushioned stool
  R.box(0.32, 0.06, 0.76, 0.08, 14, 30, '#a86b45');
  R.faceL(0.38, 1.02, 0.142, 16, 28, '#9fd3ff');
  R.poly(
    [
      [0.44, 0.144, 26.5],
      [0.54, 0.144, 26.5],
      [0.72, 0.144, 17.5],
      [0.62, 0.144, 17.5],
    ],
    '#cfeaff',
  );
  R.box(0.16, 0.18, 0.12, 0.12, 14, 17, '#f472b6');
  R.box(1.12, 0.18, 0.14, 0.14, 14, 16.5, '#ffd166');
  // Stool with legs + cushion
  R.box(0.56, 0.54, 0.06, 0.06, 0, 6, '#5c3a22');
  R.box(0.8, 0.54, 0.06, 0.06, 0, 6, '#5c3a22');
  R.box(0.54, 0.52, 0.34, 0.24, 6, 8.5, '#d97757');
};

F.tvStand = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 1.65, 0.58, 2, 1, true);
  [
    [0.08, 0.08],
    [1.52, 0.08],
    [0.08, 0.44],
    [1.52, 0.44],
  ].forEach(([x, y]) => R.box(x, y, 0.06, 0.06, 0, 2, '#5c3a22'));
  R.box(0.05, 0.05, 1.55, 0.45, 2, 10, '#8a5a3a', '#70462b', '#5c3a22');
  R.faceL(0.12, 0.62, 0.502, 3, 9, '#70462b');
  R.faceL(0.68, 1.0, 0.502, 3, 9, '#1e293b');
  R.faceL(1.06, 1.52, 0.502, 3, 9, '#70462b');
  R.box(0.7, 0.2, 0.25, 0.15, 10, 12.5, '#334155');
  R.box(0.18, 0.22, 1.28, 0.1, 12.5, 29, '#1e293b', '#0f172a', '#020617');
  const ph = Math.floor(t * 2) % 2;
  R.faceL(0.24, 1.4, 0.322, 14, 27.5, o.night ? '#3e8ed0' : '#1e3a5f');
  R.faceL(0.34 + ph * 0.2, 0.72 + ph * 0.2, 0.324, 18, 23, '#ffd166');
  if (o.night) {
    K.alpha(0.14, () => {
      const [gx, gy] = R.pt(0.82, 0.65, 12);
      K.ell(gx, gy, 18, 8, '#5ef2ff');
    });
  }
};

F.washingMachine = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.85, 0.75);
  R.box(0.08, 0.08, 0.68, 0.6, 0, 22, '#f8fafc', '#dce3ee', '#cbd5e1');
  R.faceL(0.12, 0.34, 0.682, 18, 21, '#cbd5e1');
  R.faceL(0.4, 0.7, 0.682, 18, 21, '#1e293b');
  const [dx, dy] = R.pt(0.46, 0.684, 19.5);
  K.rect(dx, dy, 3, 1.5, '#50fa7b');
  const [cx, cy] = R.pt(0.42, 0.69, 9.5);
  K.ell(cx, cy, 7, 7, '#64748b');
  K.ell(cx, cy, 5.2, 5.2, '#7dd3fc');
  const a = t * 8;
  K.rect(cx + Math.cos(a) * 2 - 1, cy + Math.sin(a) * 2 - 1, 3, 2, '#e5484d');
  K.rect(cx - Math.cos(a) * 2, cy - Math.sin(a) * 2, 2, 2, '#ffffff');
};

F.diningTableHome = K => {
  const { box, cyl, rect, P } = K;
  const R = turn(K, 's', 2.0, 2.0);
  miniChair(R, 0.82, 0.04, '#d97757', 'n');
  miniChair(R, 0.04, 0.82, '#d97757', 'w');
  [
    [0.46, 0.46],
    [1.44, 0.46],
    [0.46, 1.44],
    [1.44, 1.44],
  ].forEach(([x, y]) => box(x, y, 0.06, 0.06, 0, 10, '#5c3a22'));
  box(0.4, 0.4, 1.15, 1.15, 10, 12, '#c79a6b', '#a87d52', '#8a623c');
  // Plates + flower vase
  [
    [0.95, 0.56],
    [0.95, 1.32],
    [0.56, 0.95],
    [1.32, 0.95],
  ].forEach(([px, py]) => cyl(px, py, 12, 12.4, 0.08, '#ffffff', '#e2e8f0'));
  cyl(0.98, 0.98, 12, 15.8, 0.08, '#c46a48', '#a5573b');
  const [px, py] = P(0.98, 0.98, 15.8);
  rect(px - 2, py - 4, 4, 4, '#e5484d');
  rect(px - 3, py - 2, 2, 2, '#46a758');
  miniChair(R, 0.82, 1.62, '#d97757', 's');
  miniChair(R, 1.62, 0.82, '#d97757', 'e');
};

F.shoeCabinet = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 1.45, 0.48, 2, 1, true);
  [
    [0.06, 0.06],
    [1.3, 0.06],
    [0.06, 0.36],
    [1.3, 0.36],
  ].forEach(([x, y]) => R.box(x, y, 0.06, 0.06, 0, 2, '#5c3a22'));
  R.box(0.04, 0.04, 1.36, 0.38, 2, 18, '#a86b45', '#8a5a3a', '#6b4428');
  [0.12, 0.74].forEach(sx => {
    R.faceL(sx, sx + 0.56, 0.422, 4, 15.5, '#c79a6b');
    R.faceL(sx + 0.08, sx + 0.48, 0.424, 13, 14, '#7a4f2f');
  });
  R.box(0.2, 0.12, 0.24, 0.18, 18, 22, '#c46a48');
  const [px, py] = R.pt(0.32, 0.21, 22);
  K.rect(px - 2, py - 4, 5, 4, '#46a758');
  R.box(0.95, 0.12, 0.22, 0.16, 18, 20, '#3e8ed0');
};

F.clothesRack = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.92, 0.48);
  R.box(0.12, 0.12, 0.68, 0.24, 1.5, 3, '#a86b45');
  [0.12, 0.74].forEach(x => {
    R.box(x, 0.1, 0.05, 0.28, 0, 2, '#334155');
    R.box(x, 0.21, 0.05, 0.05, 2, 36, '#64748b');
  });
  R.box(0.12, 0.21, 0.67, 0.04, 35, 36.5, '#cbd5e1');
  [
    [0.2, '#e5484d'],
    [0.36, '#3e8ed0'],
    [0.52, '#f5a524'],
  ].forEach(([sx, c]) => {
    R.box(sx, 0.16, 0.12, 0.12, 18, 34, c);
    R.box(sx + 0.04, 0.2, 0.04, 0.04, 34, 35, '#ffd166');
  });
};

F.fireplace = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 1.58, 0.58, 2, 1, true);
  R.box(0.04, 0.04, 1.48, 0.5, 0, 2, '#64748b');
  R.box(0.06, 0.04, 1.44, 0.46, 2, 24, '#94a3b8', '#78859b', '#64748b');
  R.box(0.02, 0.02, 1.52, 0.5, 24, 27, '#8a5a3a', '#6b4428', '#5c3a22');
  R.box(0.32, 0.04, 0.9, 0.36, 27, 36, '#b5523b', '#8f3f2e', '#733022');
  // Mantel clock + candles on shelf
  R.box(0.68, 0.16, 0.2, 0.14, 27, 31, '#5c3a22');
  R.box(0.2, 0.18, 0.08, 0.08, 27, 30, '#f3efe6');
  R.faceL(0.36, 1.18, 0.502, 2, 16, '#1e293b');
  R.box(0.5, 0.4, 0.54, 0.12, 2, 4, '#5c3a22');
  const fl = Math.floor(t * 6) % 2;
  R.faceL(0.55, 1.0, 0.504, 4, 11 + fl * 3, '#ff8b3d');
  R.faceL(0.65, 0.9, 0.505, 4, 9 + fl * 2, '#ffd166');
  if (o.night) {
    K.alpha(0.24, () => {
      const [gx, gy] = R.pt(0.78, 0.72, 4);
      K.ell(gx, gy, 18, 9, '#ff8b3d');
    });
  }
};

F.piano = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 1.6, 0.85, 2, 1, false);
  R.box(0.08, 0.06, 1.44, 0.44, 0, 28, '#1e293b', '#141c2b', '#0f172a');
  R.box(0.08, 0.44, 1.44, 0.22, 12, 15, '#334155');
  R.faceL(0.16, 1.44, 0.662, 14, 15.4, '#ffffff');
  for (let kx = 0.22; kx < 1.38; kx += 0.12) R.faceL(kx, kx + 0.05, 0.664, 14.6, 15.4, '#1e293b');
  // Sheet music stand + brass pedals
  R.box(0.56, 0.28, 0.48, 0.06, 20, 26, '#f8fafc');
  R.faceL(0.7, 0.9, 0.502, 1, 2.5, '#ffd166');
  // Bench with 4 legs
  [
    [0.52, 0.7],
    [1.04, 0.7],
    [0.52, 0.84],
    [1.04, 0.84],
  ].forEach(([x, y]) => R.box(x, y, 0.05, 0.05, 0, 7, '#334155'));
  R.box(0.48, 0.68, 0.64, 0.22, 7, 9.5, '#5c3a22');
};

F.aquarium = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 1.5, 0.54, 2, 1, true);
  R.box(0.06, 0.06, 1.38, 0.4, 0, 14, '#5c3a22', '#472c19', '#362011');
  R.faceL(0.14, 0.72, 0.462, 2, 12, '#70462b');
  R.faceL(0.78, 1.36, 0.462, 2, 12, '#70462b');
  R.box(0.08, 0.08, 1.34, 0.36, 14, 28, o.night ? '#38bdf8' : '#7dd3fc', '#38bdf8', '#0284c7');
  // Sand bed + green seaweed + swimming fish + bubbles
  R.faceL(0.12, 1.38, 0.442, 14.5, 16, '#e8d9bf');
  R.faceL(0.24, 0.3, 0.444, 16, 22, '#2e8556');
  R.faceL(1.12, 1.18, 0.444, 16, 20, '#46a758');
  const fx = 0.3 + ((t * 0.25) % 0.8);
  const [px, py] = R.pt(fx, 0.445, 22);
  K.rect(px, py, 4, 2, '#ff8b3d');
  K.rect(px + 6, py + 3, 3, 2, '#ffd166');
  const [bx, by] = R.pt(0.95, 0.445, 18 + ((t * 5) % 8));
  K.rect(bx, by, 1.5, 1.5, '#ffffff');
};

const HM_O = { dir: 's', tone: 'sage', night: false };
ItemPaint.register('bed.double', (K, inst, t) => {
  const r = ItemPaint.rotOf(inst, Catalog.get('bed.double'));
  HM_O.dir = DIRS4[r] || 's';
  HM_O.tone = inst.tone || 'sage';
  F.bedDouble(K.kit, t, HM_O);
});
const regH2 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    const r = ItemPaint.rotOf(inst, Catalog.get(id));
    HM_O.dir = r & 1 ? 'side' : 'front';
    HM_O.night = Light.night(st.df);
    fn(K.kit, t, HM_O);
  });
[
  'vanity-table',
  'tv-stand',
  'washing-machine',
  'shoe-cabinet',
  'clothes-rack',
  'fireplace',
  'piano',
  'aquarium',
].forEach(id => {
  const fn = F[id.replace(/-([a-z])/g, (_, c) => c.toUpperCase())];
  regH2(id, fn);
});
ItemPaint.register('dining-table-home', (K, inst, t) => F.diningTableHome(K.kit, t));
