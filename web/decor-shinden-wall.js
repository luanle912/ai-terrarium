// Shinden-zukuri Wall & Architectural Openings (6 mount pieces):
// shinden.shitomido, shinden.shoji-door, shinden.sudare, shinden.kakejiku, shinden.ranma, shinden.lantern-wall.
import { F, shade } from './decor-kit.js';
import { turn } from './decor-room.js';
import { softGlow } from './decor-garden.js';
import { ItemPaint } from './item-paint.js';
import { Light } from './light.js';

const HINOKI = '#d8b482',
  HINOKI_L = '#b8905c',
  HINOKI_R = '#8c6a3e',
  LACQ = '#291d19',
  CRIMSON = '#9f1d28',
  GOLD = '#eab308';

// 1. Shitomido (蔀戸) — Heian split lattice shutter, upper half propped open with iron hooks
F.shindenShitomido = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.84, 0.24, 0.08);
  // Outer Hinoki frame + warm interior backdrop
  R.box(0, 0.02, 1.84, 0.1, 8, 46, HINOKI, HINOKI_L, HINOKI_R);
  R.faceL(0.08, 1.76, 0.125, 9, 45, o.night ? '#fde68a' : '#2f2419');
  // Lower fixed black-lacquered lattice panel (z=9..26)
  R.faceL(0.1, 1.74, 0.13, 9, 26, '#362720');
  for (let i = 1; i < 6; i++) {
    const x = 0.1 + (1.64 * i) / 6;
    K.line(R.pt(x, 0.135, 9), R.pt(x, 0.135, 26), '#1f1612', 1.1);
  }
  for (let z = 13; z < 26; z += 4.2) K.line(R.pt(0.1, 0.135, z), R.pt(1.74, 0.135, z), '#1f1612', 1.1);
  // Upper shutter panel propped outward/upward at an angle (z=38..45)
  R.poly([[0.08, 0.12, 44.5], [1.76, 0.12, 44.5], [1.76, 0.56, 37.5], [0.08, 0.56, 37.5]], '#3e2d24', '#1f1612');
  // Metal suspension hooks holding upper shutter open
  [0.24, 1.6].forEach(hx => K.line(R.pt(hx, 0.14, 46), R.pt(hx, 0.54, 37.8), '#94a3b8', 1.2));
  if (o.night) {
    const [gx, gy] = R.pt(0.92, 0.2, 32);
    softGlow(K, gx, gy, 24, '#ffb84d', 0.34);
  }
};

// 2. Shoji / Fusuma Sliding Door (障子・襖) — Hinoki frame with fine kumiko washi lattice
F.shindenShojiDoor = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.86, 0.16, 0.07);
  R.box(0, 0.02, 1.86, 0.1, 0, 44, HINOKI, HINOKI_L, HINOKI_R);
  const pane = o.night ? '#fef08a' : '#f8f4e8';
  // Left & right sliding panels with recessed handles + kumiko grid
  [0.08, 0.94].forEach(px => {
    R.faceL(px, px + 0.84, 0.125, 2, 42.5, pane);
    R.faceL(px, px + 0.84, 0.128, 2, 11, '#e7d5b5');
    for (let c = 1; c < 4; c++) {
      const gx = px + (0.84 * c) / 4;
      K.line(R.pt(gx, 0.132, 11), R.pt(gx, 0.132, 42.5), HINOKI_L, 0.9);
    }
    for (let gz = 16; gz < 42; gz += 5.2) {
      K.line(R.pt(px, 0.132, gz), R.pt(px + 0.84, 0.132, gz), HINOKI_L, 0.9);
    }
    R.faceL(px + 0.36, px + 0.48, 0.134, 18.5, 21.5, LACQ);
  });
  if (o.night) {
    const [gx, gy] = R.pt(0.93, 0.15, 24);
    softGlow(K, gx, gy, 24, '#ffd166', 0.28);
  }
};

// 3. Sudare (御簾) — Rolled-up split-bamboo blind with crimson brocade trim & gold silk tassels
F.shindenSudare = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.84, 0.18, 0.08);
  // Top crimson brocade header bar
  R.box(0.02, 0.02, 1.8, 0.08, 43.5, 46.2, CRIMSON, shade(CRIMSON, -20), shade(CRIMSON, -35));
  // Fine split-bamboo curtain sheet hanging down (z=30..43.5)
  R.faceL(0.08, 1.76, 0.105, 30.5, 43.5, '#d9c28c');
  for (let z = 32; z < 43; z += 2.2) K.line(R.pt(0.08, 0.11, z), R.pt(1.76, 0.11, z), '#b59a62', 0.8);
  // Side crimson brocade borders
  R.faceL(0.06, 0.18, 0.112, 30.5, 43.5, CRIMSON);
  R.faceL(1.66, 1.78, 0.112, 30.5, 43.5, CRIMSON);
  // Rolled bamboo cylinder at bottom + twin crimson cords & gold tassels
  R.box(0.06, 0.04, 1.72, 0.12, 28.2, 30.8, '#cbb078', '#b59a62', '#8f7748');
  [0.42, 1.42].forEach(tx => {
    K.line(R.pt(tx, 0.14, 44.5), R.pt(tx, 0.16, 26.5), CRIMSON, 1.6);
    const [gx, gy] = R.pt(tx, 0.16, 25.5);
    K.ell(gx, gy, 2.0, 2.8, GOLD);
  });
};

// 4. Kakejiku (掛軸) — Hanging sumi-e ink scroll with lacquer rollers & silk mounting
F.shindenKakejiku = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 0.9, 0.12, 0.05);
  K.line(R.pt(0.45, 0.06, 46), R.pt(0.14, 0.06, 43.5), '#92400e', 1.1);
  K.line(R.pt(0.45, 0.06, 46), R.pt(0.76, 0.06, 43.5), '#92400e', 1.1);
  R.box(0.06, 0.02, 0.78, 0.05, 42.5, 43.8, LACQ);
  R.faceL(0.12, 0.78, 0.072, 18.5, 42.5, '#cbd5c0');
  R.faceL(0.18, 0.72, 0.075, 22, 39.5, '#f5f0e1');
  // Sumi-e mountain peak, red sun seal & calligraphy strokes
  R.poly([[0.22, 0.078, 23], [0.46, 0.078, 32], [0.68, 0.078, 23]], '#475569');
  R.faceL(0.56, 0.64, 0.08, 35.5, 37.5, '#dc2626');
  K.line(R.pt(0.28, 0.08, 38), R.pt(0.28, 0.08, 32.5), '#1e293b', 1.3);
  R.box(0.04, 0.02, 0.82, 0.06, 17.2, 18.6, LACQ);
};

// 5. Ranma (欄間) — Carved cypress transom panel with cloud & crane motif
F.shindenRanma = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.84, 0.14, 0.08);
  R.box(0, 0.02, 1.84, 0.09, 36.5, 46.5, HINOKI_L, HINOKI_R, '#6b4e2b');
  R.faceL(0.08, 1.76, 0.112, 37.8, 45.2, '#3a2b1d');
  // Carved golden-wood cloud scrolls & crane silhouette
  [0.35, 0.92, 1.48].forEach(cx => {
    const [px, py] = R.pt(cx, 0.12, 41.5);
    K.ell(px, py, 6.2, 2.6, HINOKI);
    K.ell(px + 3, py - 1.5, 4.0, 2.0, '#edd1a0');
  });
  R.faceL(0.84, 1.0, 0.12, 41.8, 43.8, '#f8fafc');
};

// 6. Tsuridōrō (釣灯籠) — Hexagonal bronze corridor hanging lantern
F.shindenLanternWall = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 0.8, 0.3, 0.1);
  // Wall bracket arm & suspension chain
  R.box(0.35, 0.02, 0.1, 0.24, 38.5, 40.0, '#475569', '#334155', '#1e293b');
  K.line(R.pt(0.4, 0.24, 38.5), R.pt(0.4, 0.24, 34.5), '#64748b', 1.2);
  // Hexagonal bronze roof, glowing washi lantern body & finial
  R.box(0.24, 0.12, 0.32, 0.24, 32.5, 34.8, '#57534e', '#44403c', '#292524');
  R.box(0.28, 0.16, 0.24, 0.16, 26.8, 32.5, o.night ? '#fde68a' : '#e7e5e4', o.night ? '#fbbf24' : '#d6d3d1');
  R.box(0.26, 0.14, 0.28, 0.2, 25.5, 26.8, '#44403c');
  if (o.night) {
    const [gx, gy] = R.pt(0.4, 0.24, 29.5);
    softGlow(K, gx, gy, 22, '#ffb84d', 0.42);
  }
};

const SW_O = { wall: 'back', night: false };
[
  ['shinden.shitomido', F.shindenShitomido],
  ['shinden.shoji-door', F.shindenShojiDoor],
  ['shinden.sudare', F.shindenSudare],
  ['shinden.kakejiku', F.shindenKakejiku],
  ['shinden.ranma', F.shindenRanma],
  ['shinden.lantern-wall', F.shindenLanternWall],
].forEach(([id, fn]) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    SW_O.wall = inst.flip || inst.side === 'w' ? 'left' : 'back';
    SW_O.night = Light.night(st.df);
    fn(K.kit, t, SW_O);
  }),
);
