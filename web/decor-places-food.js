// Places Wave 1 v2 — Saigon Sidewalk Coffee Kiosk (5x5, z=48) & Yatai Ramen Stall (5x5, z=48).
// Scaled to 21z standing Agent: counter z=11..13, service window z=13..29, eave z=35, tile roof peak z=48.
import { F, shade } from './decor-kit.js';
import { fitTurn } from './decor-room.js';
import { outdoorKit, softGlow } from './decor-garden.js';
import {
  W_T, W_L, W_R, W_D, XMAS, snowCap, paverPad, tileRoof, stripedAwning,
  latticeWindow, lantern, groundPool, shrub, signText, registerPlace,
} from './decor-places-kit.js';

F.placeCoffeeKiosk = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 5, 5, 5, 5, false);
  // Checkerboard Saigon terrazzo sidewalk pad (5x5) + curb border
  paverPad(R, 5, 5, '#dfd6c5', '#cec3b0', '#9f9380', o, 0.5);
  if (o.night) {
    groundPool(K, R, 2.5, 3.6, 36, 18, '#ffd166', 0.24);
  }
  // Colonial Saigon yellow-ochre stucco kiosk (x: 0.35..4.55, y: 0.25..2.35, z: 1.4..35)
  R.box(0.35, 0.28, 4.2, 2.02, 1.4, 34.5, '#f2d388', '#e2be6c', '#c9a350');
  // Molded stone plinth & timber wainscot dado
  R.box(0.3, 0.24, 4.3, 2.1, 1.4, 5.2, '#9ca3af', '#788290', '#5c6674');
  R.box(0.32, 0.26, 4.26, 2.06, 5.2, 12.2, '#7c5334', '#634026', '#4c301c');
  // Timber corner pilasters & cornice trim
  [0.34, 4.4].forEach(px => {
    R.box(px, 2.24, 0.18, 0.14, 1.4, 34.5, '#5c3a22', '#4a2e1a', '#382112');
  });
  R.box(0.28, 0.22, 4.34, 2.14, 32.8, 34.8, '#fef3c7', '#e5d4a6', '#cbb682');
  // Wide recessed espresso service window (z=12.4..27.8) + warm glowing interior
  R.faceL(0.68, 3.32, 2.34, 12.4, 27.8, o.night ? '#63411d' : '#2d2116');
  // Interior backlit menu shelves & coffee jars
  R.faceL(0.84, 3.16, 2.35, 22.8, 24.0, W_L);
  [1.05, 1.48, 1.92, 2.45, 2.86].forEach((jx, i) => {
    R.faceL(jx, jx + 0.22, 2.36, 24.0, 26.2, ['#dc2626', '#16a34a', '#d97706', '#f8fafc', '#2563eb'][i]);
  });
  // Timber service counter ledge + gleaming steel espresso machine + phin filter + cup stack
  R.box(0.55, 2.18, 2.95, 0.42, 11.4, 13.0, W_T, W_L, W_R);
  R.box(0.82, 1.92, 0.72, 0.4, 13.0, 19.2, '#e2e8f0', '#94a3b8', '#475569');
  R.faceL(0.92, 1.42, 2.33, 16.5, 18.2, '#0f172a');
  R.box(1.82, 2.08, 0.34, 0.28, 13.0, 16.5, '#cbd5e1', '#94a3b8', '#64748b');
  R.box(2.38, 2.1, 0.24, 0.24, 13.0, 15.8, '#f8fafc', '#e2e8f0', '#cbd5e1');
  R.box(2.74, 2.12, 0.32, 0.22, 13.0, 15.2, '#fef08a', '#f59e0b', '#b45309');
  // Framed sidewalk chalkboard menu on right facade + pixel CAFE signboard
  R.box(3.52, 2.26, 0.78, 0.1, 13.5, 25.5, W_R);
  R.faceL(3.6, 4.22, 2.37, 14.5, 24.5, '#1e293b');
  R.faceL(3.68, 4.14, 2.38, 21.5, 22.6, '#ffd166');
  R.faceL(3.68, 4.06, 2.38, 19.0, 19.8, '#e2e8f0');
  R.faceL(3.68, 4.1, 2.38, 16.8, 17.6, '#93c5fd');
  // Side shuttered colonial window on right wall
  R.faceR(4.56, 0.68, 1.72, 14.5, 26.2, o.night ? '#fde68a' : '#1e3a5f');
  // Pitched terracotta Saigon tile roof (z=34.5..47.5) + ornate ridge
  tileRoof(R, OK, 0.16, 0.12, 4.58, 2.36, 34.4, 47.2, '#c85a3a', '#a14328', '#7c2d12', o);
  // Sloped terracotta & cream striped awning with scalloped valance
  stripedAwning(R, 0.42, 2.32, 4.08, 1.02, 31.8, 26.2, 8, '#c94c38', '#faf3e6', o);
  // Sign plaque above awning
  R.box(1.45, 2.24, 1.9, 0.18, 31.8, 36.2, '#292524', '#1c1917', '#0c0a09');
  signText(K, R, 2.4, 2.44, 34.2, 'CAFE', '#fde68a');
  // 3 Saigon sidewalk tables + 6 low stools + iced coffee glasses in front walkable patio
  [[0.98, 4.02], [2.48, 4.08], [3.95, 3.98]].forEach(([tx, ty], idx) => {
    R.box(tx - 0.36, ty - 0.34, 0.72, 0.68, 6.2, 7.4, W_T, W_L, W_R);
    R.box(tx - 0.08, ty - 0.08, 0.16, 0.16, 1.4, 6.2, '#334155');
    R.box(tx - 0.24, ty - 0.22, 0.48, 0.44, 1.4, 2.0, '#1e293b');
    // Iced milk coffee cup + saucer
    R.box(tx - 0.14, ty - 0.12, 0.15, 0.15, 7.4, 9.4, '#e0f2fe', '#bae6fd', '#78350f');
    if (idx !== 1) R.box(tx + 0.08, ty + 0.04, 0.14, 0.14, 7.4, 9.2, '#fef3c7', '#fde68a', '#92400e');
    // Twin iconic Saigon plastic/wood stools
    R.box(tx - 0.56, ty + 0.22, 0.3, 0.3, 1.4, 4.6, '#2563eb', '#1d4ed8', '#1e40af');
    R.box(tx + 0.26, ty + 0.22, 0.3, 0.3, 1.4, 4.6, '#dc2626', '#b91c1c', '#991b1b');
  });
  // Terracotta corner planter with lush bougainvillea / seasonal foliage
  R.box(4.25, 2.55, 0.55, 0.55, 1.4, 6.8, '#b85d38', '#964829', '#75361d');
  const lc = o.season === 'autumn' ? '#ea580c' : o.season === 'spring' ? '#ec4899' : '#2e8556';
  shrub(K, R, 4.52, 2.82, 11.2, 7.5, shade(lc, 24), lc, shade(lc, -24));
  // Edison festoon string lights strung on iron poles at front corners (animated twinkle)
  [0.18, 4.7].forEach(px => {
    R.box(px, 4.68, 0.12, 0.12, 1.4, 28.5, '#334155', '#1e293b', '#0f172a');
    OK.line(R.pt(px + 0.06, 4.74, 28.2), R.pt(px + 0.06, 2.38, 28.2), '#1e293b', 1.1);
  });
  OK.line(R.pt(0.24, 4.74, 28.2), R.pt(4.76, 4.74, 28.2), '#1e293b', 1.2);
  const ph = Math.floor((t || 0) * 3);
  [0.85, 1.5, 2.15, 2.8, 3.45, 4.1].forEach((bx0, i) => {
    const sag = i === 2 || i === 3 ? 1.8 : i === 1 || i === 4 ? 0.9 : 0;
    const [bx, by] = R.pt(bx0, 4.74, 27.4 - sag);
    const col = o.christmas ? XMAS[(ph + i) % 4] : (ph + i) % 3 === 0 ? '#fffbeb' : '#ffd166';
    K.rect(bx - 1.3, by, 2.6, 2.6, col);
    if (o.night && i % 2 === 0) softGlow(K, bx, by + 1, 18, col, 0.34);
  });
  if (o.night) {
    const [gx, gy] = R.pt(2.0, 2.38, 20);
    softGlow(K, gx, gy, 30, '#ffb84d', 0.36);
  }
};

F.placeRamenStall = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 5, 5, 5, 5, false);
  // Dark cobblestone alley pad
  paverPad(R, 5, 5, '#645d55', '#524c45', '#3f3a34', o, 0.5);
  if (o.night) groundPool(K, R, 2.5, 3.3, 36, 18, '#ff9233', 0.28);
  // Cedar Yatai timber stall body (x: 0.35..4.65, y: 0.32..2.55, z: 1.4..35.5)
  R.box(0.38, 0.35, 4.24, 1.92, 1.4, 34.5, '#59402b', '#473221', '#362518');
  // Timber lower front counter panelling + slatted cedar trim + overhanging bar top
  R.box(0.38, 2.12, 4.24, 0.56, 1.4, 12.2, W_T, W_L, W_R);
  for (let sx = 0.62; sx < 4.5; sx += 0.38) {
    OK.line(R.pt(sx, 2.69, 1.8), R.pt(sx, 2.69, 12.0), W_D, 0.9);
  }
  R.box(0.26, 2.24, 4.48, 0.58, 12.2, 13.8, '#deb887', '#c89e6b', W_L);
  // Iconic spoked wooden cart wheel mounted on the right side
  const [wx, wy] = R.pt(4.68, 1.55, 7.2);
  K.ell(wx, wy, 6.2, 6.2, '#4a321d');
  K.ell(wx, wy, 4.4, 4.4, '#645d55');
  K.ell(wx, wy, 1.6, 1.6, '#b68657');
  // Warm glowing kitchen interior (z=13.8..31.5)
  R.faceL(0.58, 4.42, 2.26, 13.8, 31.5, o.night ? '#784417' : '#3a2717');
  // Copper broth cauldron, bamboo strainer, sake bottles, & steaming ramen bowls
  R.box(1.92, 1.58, 0.96, 0.65, 13.8, 18.8, '#b45309', '#92400e', '#78350f');
  R.box(2.02, 1.66, 0.76, 0.5, 18.6, 19.2, '#fef3c7');
  // Animated rising broth steam plumes
  const stPh = (t || 0) * 2.2;
  for (let i = 0; i < 4; i++) {
    const lift = (stPh + i * 0.38) % 1.45;
    const [sx, sy] = R.pt(2.38 + Math.sin(stPh + i * 1.3) * 0.18, 1.95, 20.2 + lift * 9.2);
    K.ell(sx, sy, 2.6 + lift * 1.4, 2.0 + lift * 0.6, 'rgba(255,255,255,0.52)');
  }
  // Serving bowls + chopsticks + condiment tray on bar counter
  [0.82, 1.52, 3.22, 3.92].forEach((bx, i) => {
    R.box(bx, 2.42, 0.32, 0.28, 13.8, 15.4, '#fef3c7', i % 2 ? '#dc2626' : '#1e293b', '#0f172a');
  });
  R.box(2.65, 2.38, 0.36, 0.24, 13.8, 15.0, '#78350f', '#451a03', '#292524');
  // 5 crimson Japanese Noren curtains with white kamon crests & gaps
  for (let i = 0; i < 5; i++) {
    const nx = 0.56 + i * 0.78;
    R.faceL(nx, nx + 0.66, 2.42, 24.2, 32.2, '#b91c1c');
    R.faceL(nx + 0.22, nx + 0.44, 2.43, 26.8, 29.2, '#fef3c7');
  }
  // Wooden RAMEN sign plaque + pitched Kawara dark-slate tiled roof (z=34.5..47.8)
  tileRoof(R, OK, 0.16, 0.18, 4.68, 2.68, 34.4, 47.6, '#3b4252', '#2e3440', '#1e293b', o);
  R.box(1.55, 2.48, 1.9, 0.16, 33.4, 37.8, '#78350f', '#5c2d0c', '#451a03');
  signText(K, R, 2.5, 2.66, 35.8, 'RAMEN', '#fef08a');
  // 4 slatted wooden bar stools in front walkable dining alley (y: 3.35..3.85)
  [0.95, 1.98, 3.02, 4.05].forEach(sx => {
    R.box(sx - 0.24, 3.38, 0.48, 0.46, 6.8, 8.2, '#deb887', W_T, W_L);
    [
      [sx - 0.18, 3.44], [sx + 0.08, 3.44],
      [sx - 0.18, 3.7], [sx + 0.08, 3.7],
    ].forEach(([lx, ly]) => R.box(lx, ly, 0.09, 0.09, 1.4, 6.8, W_R));
  });
  // Wooden menu A-frame stand on front-left corner
  R.box(0.28, 4.18, 0.56, 0.34, 1.4, 9.2, W_L, W_R, W_D);
  R.faceL(0.36, 0.76, 4.53, 3.2, 8.2, '#fef9ef');
  // Twin glowing red chōchin paper lanterns flanking eaves
  lantern(K, R, 0.38, 2.86, 27.5, '#ef4444', o.night, 22);
  lantern(K, R, 4.62, 2.86, 27.5, '#ef4444', o.night, 22);
  if (o.night) {
    const [cx, cy] = R.pt(2.5, 2.4, 21.5);
    softGlow(K, cx, cy, 32, '#ff9233', 0.36);
  }
};

registerPlace('place.coffee-kiosk', F.placeCoffeeKiosk, true);
registerPlace('place.ramen-stall', F.placeRamenStall, true);
