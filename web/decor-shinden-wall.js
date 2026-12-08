// Shinden-zukuri Wall & Architectural Openings v2 (6 handcrafted Heian mount pieces):
// shinden.shitomido, shinden.shoji-door, shinden.sudare, shinden.kakejiku, shinden.ranma, shinden.lantern-wall.
import { F, shade } from './decor-kit.js';
import { turn } from './decor-room.js';
import { softGlow } from './decor-garden.js';
import { ItemPaint } from './item-paint.js';
import { Light } from './light.js';

const HINOKI = '#dfb984',
  HINOKI_L = '#be945c',
  HINOKI_R = '#8f6b3d',
  LACQ = '#261a16',
  CRIMSON = '#a31b26',
  GOLD = '#eab308';

// 1. Shitomido (蔀戸) — Heian split lattice shutter, upper half propped open with underside lattice & iron hooks
F.shindenShitomido = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.84, 0.24, 0.08);
  // Hinoki outer surround with corner metal brackets
  R.box(0, 0.02, 1.84, 0.1, 8, 46, HINOKI, HINOKI_L, HINOKI_R);
  R.faceL(0.08, 1.76, 0.125, 9, 45, o.night ? '#fde68a' : '#2a1f16');
  // Lower fixed dark-lacquered lattice panel (z=9..26) with crisp cross-bars
  R.faceL(0.1, 1.74, 0.13, 9, 26, '#3b2921');
  for (let i = 1; i < 8; i++) {
    const x = 0.1 + (1.64 * i) / 8;
    K.line(R.pt(x, 0.136, 9), R.pt(x, 0.136, 26), '#1c130f', 1.1);
  }
  for (let z = 12.5; z < 26; z += 3.5) K.line(R.pt(0.1, 0.136, z), R.pt(1.74, 0.136, z), '#1c130f', 1.1);
  // Horizontal rail with brass center clasp
  R.box(0.06, 0.08, 1.72, 0.08, 25.5, 27.2, LACQ);
  R.faceL(0.84, 1.0, 0.165, 25.6, 27.2, GOLD);
  // Propped-open upper lattice panel projecting outward with visible lattice ribs
  R.poly([[0.08, 0.12, 44.8], [1.76, 0.12, 44.8], [1.76, 0.62, 36.8], [0.08, 0.62, 36.8]], '#473329', '#1c130f');
  for (let i = 1; i < 6; i++) {
    const lx = 0.08 + (1.68 * i) / 6;
    K.line(R.pt(lx, 0.14, 44.5), R.pt(lx, 0.6, 37.0), '#261a16', 1.0);
  }
  K.line(R.pt(0.1, 0.37, 40.8), R.pt(1.74, 0.37, 40.8), '#261a16', 1.0);
  // Brass suspension hooks holding propped shutter
  [0.24, 1.6].forEach(hx => {
    K.line(R.pt(hx, 0.14, 46.2), R.pt(hx, 0.6, 37.2), GOLD, 1.3);
  });
  if (o.night) {
    const [gx, gy] = R.pt(0.92, 0.24, 33);
    softGlow(K, gx, gy, 26, '#ffb84d', 0.36);
  }
};

// 2. Shoji / Fusuma Sliding Door (障子・襖) — Hinoki kumiko lattice + gold-mist lower Fusuma kickboard
F.shindenShojiDoor = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.86, 0.16, 0.07);
  R.box(0, 0.02, 1.86, 0.1, 0, 44.5, HINOKI, HINOKI_L, HINOKI_R);
  const pane = o.night ? '#fef08a' : '#faf6ec';
  [0.08, 0.94].forEach((px, idx) => {
    // Upper washi kumiko lattice (z=12..43)
    R.faceL(px, px + 0.84, 0.125, 12, 43, pane);
    for (let c = 1; c < 4; c++) {
      const gx = px + (0.84 * c) / 4;
      K.line(R.pt(gx, 0.132, 12), R.pt(gx, 0.132, 43), HINOKI_L, 0.9);
    }
    for (let gz = 17; gz < 43; gz += 5.0) K.line(R.pt(px, 0.132, gz), R.pt(px + 0.84, 0.132, gz), HINOKI_L, 0.9);
    // Lower Fusuma silk panel with gold mist cloud & lacquered Hikite finger pull
    R.faceL(px, px + 0.84, 0.128, 2, 12, '#e6d3ad');
    R.faceL(px + 0.12, px + 0.72, 0.132, 5.5, 8.2, '#eab308');
    R.faceL(px + (idx ? 0.12 : 0.6), px + (idx ? 0.24 : 0.72), 0.135, 18.5, 21.8, LACQ);
    R.faceL(px + (idx ? 0.15 : 0.63), px + (idx ? 0.21 : 0.69), 0.138, 19.3, 21.0, GOLD);
  });
  if (o.night) {
    const [gx, gy] = R.pt(0.93, 0.16, 26);
    softGlow(K, gx, gy, 26, '#ffd166', 0.3);
  }
};

// 3. Sudare (御簾) — Rolled split-bamboo blind with Unken-beri brocade trim & braided crimson/gold tassels
F.shindenSudare = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.84, 0.18, 0.17375);
  R.box(0.02, 0.02, 1.8, 0.09, 43.2, 46.2, CRIMSON, shade(CRIMSON, -20), shade(CRIMSON, -34));
  // Gold brocade pattern dots along top crimson header
  for (let gx = 0.18; gx < 1.72; gx += 0.24) R.faceL(gx, gx + 0.08, 0.115, 44.2, 45.2, GOLD);
  // Split-bamboo curtain weave
  R.faceL(0.08, 1.76, 0.105, 30.2, 43.2, '#dfc78e');
  for (let z = 31.5; z < 43; z += 1.9) K.line(R.pt(0.08, 0.11, z), R.pt(1.76, 0.11, z), '#b6995d', 0.85);
  // Crimson side brocade ribbons
  R.faceL(0.06, 0.18, 0.112, 30.2, 43.2, CRIMSON);
  R.faceL(1.66, 1.78, 0.112, 30.2, 43.2, CRIMSON);
  // Rolled bamboo cylinder at bottom + twin tied crimson cords & double gold tassels
  R.box(0.06, 0.04, 1.72, 0.14, 27.8, 30.6, '#ccb072', '#b39558', '#8c723f');
  [0.44, 1.4].forEach(tx => {
    K.line(R.pt(tx, 0.15, 44.8), R.pt(tx, 0.18, 25.5), CRIMSON, 1.8);
    const [bx, by] = R.pt(tx, 0.18, 28.5);
    K.ell(bx, by, 2.6, 1.6, CRIMSON);
    const [gx, gy] = R.pt(tx, 0.18, 24.5);
    K.ell(gx, gy, 2.2, 3.2, GOLD);
  });
};

// 4. Kakejiku (掛軸) — Layered silk-mounted Sumi-e mountain & pine ink scroll with lacquer rollers
F.shindenKakejiku = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 0.9, 0.12, 0.08125);
  K.line(R.pt(0.45, 0.06, 46.2), R.pt(0.14, 0.06, 43.4), '#92400e', 1.1);
  K.line(R.pt(0.45, 0.06, 46.2), R.pt(0.76, 0.06, 43.4), '#92400e', 1.1);
  R.box(0.06, 0.02, 0.78, 0.05, 42.4, 43.8, LACQ);
  // Celadon silk outer mount + cream brocade inner border + aged parchment canvas
  R.faceL(0.12, 0.78, 0.072, 18.2, 42.4, '#a7b8a3');
  R.faceL(0.16, 0.74, 0.075, 20.5, 40.4, '#e5ddc8');
  R.faceL(0.2, 0.7, 0.078, 22.0, 39.2, '#f8f4e8');
  // Layered misty sumi-e mountain peaks, ink pine branch & crimson hanko seal
  R.poly([[0.22, 0.08, 22.5], [0.42, 0.08, 33.5], [0.64, 0.08, 22.5]], '#94a3b8');
  R.poly([[0.32, 0.082, 22.5], [0.54, 0.082, 29.5], [0.68, 0.082, 22.5]], '#475569');
  K.line(R.pt(0.24, 0.084, 36.5), R.pt(0.42, 0.084, 34.5), '#1e293b', 1.3);
  R.faceL(0.57, 0.65, 0.084, 35.2, 37.4, '#dc2626');
  // Lacquer bottom roller with gold end-caps
  R.box(0.02, 0.02, 0.86, 0.06, 16.8, 18.4, LACQ);
  R.faceL(0.02, 0.08, 0.085, 16.8, 18.4, GOLD);
  R.faceL(0.82, 0.88, 0.085, 16.8, 18.4, GOLD);
};

// 5. Ranma (欄間) — Pierced gilded cypress transom with carved clouds & soaring crane
F.shindenRanma = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.84, 0.14, 0.1985);
  R.box(0, 0.02, 1.84, 0.09, 36.2, 46.6, HINOKI_L, HINOKI_R, '#6b4e2b');
  R.faceL(0.08, 1.76, 0.112, 37.5, 45.4, '#2e2116');
  // Layered carved gold-wood cloud scrolls
  [0.36, 0.92, 1.48].forEach(cx => {
    const [px, py] = R.pt(cx, 0.12, 41.2);
    K.ell(px, py + 0.5, 6.8, 2.8, HINOKI_L);
    K.ell(px, py - 0.5, 5.4, 2.2, HINOKI);
    K.ell(px + 3, py - 1.6, 3.6, 1.7, '#f3d9a8');
  });
  // Soaring white crane with black wingtips & crimson crown
  const [crx, cry] = R.pt(0.92, 0.125, 42.4);
  K.ell(crx, cry, 4.5, 2.0, '#ffffff');
  K.rect(crx - 4.5, cry - 1.2, 2.2, 1.6, '#1e293b');
  K.rect(crx + 3.2, cry - 1.4, 1.5, 1.2, '#dc2626');
};

// 6. Tsuridōrō (釣灯籠) — Hexagonal bronze corridor lantern with upturned eaves & warm halo
F.shindenLanternWall = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 0.8, 0.3, 0.35);
  R.box(0.35, 0.02, 0.1, 0.28, 38.5, 40.0, '#475569', '#334155', '#1e293b');
  K.line(R.pt(0.4, 0.26, 38.5), R.pt(0.4, 0.26, 34.5), '#94a3b8', 1.3);
  // Ornate bronze canopy roof with upturned corners + glowing lattice lantern body + lotus finial
  const [rx, ry] = R.pt(0.4, 0.26, 33.8);
  K.poly([[rx - 7, ry + 1], [rx, ry - 4], [rx + 7, ry + 1]], '#57534e');
  R.box(0.27, 0.16, 0.26, 0.18, 26.8, 32.8, o.night ? '#fde68a' : '#e7e5e4', o.night ? '#fbbf24' : '#d6d3d1');
  K.line(R.pt(0.4, 0.345, 27), R.pt(0.4, 0.345, 32.8), '#44403c', 1.0);
  R.box(0.24, 0.14, 0.32, 0.22, 25.4, 26.8, '#44403c');
  const [fx, fy] = R.pt(0.4, 0.26, 24.2);
  K.ell(fx, fy, 1.8, 2.2, GOLD);
  if (o.night) {
    const [gx, gy] = R.pt(0.4, 0.26, 29.8);
    softGlow(K, gx, gy, 24, '#ffb84d', 0.44);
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
