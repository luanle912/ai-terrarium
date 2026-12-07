// Shinden-zukuri Interior Chōdo Furnishings & Workstations (12 items):
// fuzukue-desk, tatami-mat, byobu-screen, kicho-curtain, chabudai-meet, irori-hearth,
// tansu-shelf, tea-bar, chodai-bed, andon-lamp, ikebana-stand, koto-stand.
// Strict bottom-to-top & isometric back-to-front painter's order.
import { F, shade } from './decor-kit.js';
import { fitTurn } from './decor-room.js';
import { softGlow } from './decor-garden.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

const HINOKI = '#d8b482',
  HINOKI_L = '#b8905c',
  HINOKI_R = '#8c6a3e',
  LACQ = '#291d19',
  RED_L = '#9f1d28',
  GOLD = '#eab308';

// 7. Fuzukue Desk (文机) — Low Heian writing/AI-work desk with Zabuton cushion, laptop & tea
F.shindenFuzukueDesk = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 2, 2, 2, 2, false);
  // Subtle tatami work mat underneath (z=0..0.4)
  R.box(0.08, 0.08, 1.84, 1.84, 0, 0.4, '#c4c78a', '#9ea368', '#7d824f');
  R.faceL(0.08, 1.92, 1.92, 0, 0.45, LACQ);
  // Low crimson-lacquer Fuzukue desk at back (legs FIRST, then tabletop, then laptop/scroll!)
  [0.24, 1.62].forEach(lx => R.box(lx, 0.24, 0.14, 0.72, 0.4, 7.2, LACQ));
  R.box(0.16, 0.18, 1.68, 0.84, 7.2, 8.6, RED_L, shade(RED_L, -22), shade(RED_L, -36));
  // Sleek dark laptop + glowing screen + inkstone & matcha cup on tabletop
  R.box(0.62, 0.42, 0.62, 0.36, 8.6, 9.2, '#334155', '#1e293b', '#0f172a');
  R.box(0.64, 0.32, 0.58, 0.08, 9.2, 14.2, '#1e293b');
  R.faceL(0.68, 1.18, 0.41, 9.8, 13.6, '#38bdf8');
  R.box(1.38, 0.48, 0.24, 0.24, 8.6, 10.6, '#f8fafc', '#cbd5e1', '#94a3b8');
  R.box(0.28, 0.44, 0.22, 0.3, 8.6, 9.4, '#fef3c7');
  // Brocade Zabuton floor cushion in front of desk (y=1.18..1.78)
  R.box(0.64, 1.18, 0.72, 0.62, 0.4, 2.2, '#1d4ed8', '#1e40af', '#1e3a8a');
  R.box(0.72, 1.26, 0.56, 0.46, 2.2, 2.6, '#2563eb');
  if (o.night) {
    const [gx, gy] = R.pt(0.95, 0.45, 12);
    softGlow(K, gx, gy, 14, '#38bdf8', 0.28);
  }
};

// 8. Tatami Mat with Kōrai-beri brocade borders (2x2 flat)
F.shindenTatamiMat = K => {
  const R = fitTurn(K, 's', 2, 2, 2, 2, false);
  R.box(0.02, 0.02, 1.96, 1.96, 0, 0.55, '#c7ca8c', '#a3a76c', '#828652');
  // Kōrai-beri black-and-gold brocade borders along edges & center seam
  [0.02, 1.84].forEach(ey => R.box(0.02, ey, 1.96, 0.14, 0.55, 0.68, LACQ));
  R.box(0.02, 0.94, 1.96, 0.12, 0.55, 0.68, LACQ);
  for (let gx = 0.18; gx < 1.85; gx += 0.32) {
    K.line(R.pt(gx, 0.08, 0.72), R.pt(gx + 0.12, 0.08, 0.72), GOLD, 1.0);
    K.line(R.pt(gx, 1.0, 0.72), R.pt(gx + 0.12, 1.0, 0.72), GOLD, 1.0);
    K.line(R.pt(gx, 1.9, 0.72), R.pt(gx + 0.12, 1.9, 0.72), GOLD, 1.0);
  }
};

// 9. Byōbu (屏風) — 6-panel zig-zag gold-leaf folding screen with pine & cranes
F.shindenByobuScreen = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 2, 1, 2, 1, false);
  for (let i = 0; i < 4; i++) {
    const x0 = 0.08 + i * 0.46,
      y0 = i % 2 ? 0.28 : 0.62,
      y1 = i % 2 ? 0.62 : 0.28;
    R.poly([[x0, y0, 0], [x0 + 0.46, y1, 0], [x0 + 0.46, y1, 25], [x0, y0, 25]], LACQ);
    R.poly(
      [[x0 + 0.04, y0, 1.5], [x0 + 0.42, y1, 1.5], [x0 + 0.42, y1, 23.5], [x0 + 0.04, y0, 23.5]],
      i % 2 ? '#eab308' : '#facc15',
    );
    // Painted pine bough & white crane motif
    const [px, py] = R.pt(x0 + 0.23, (y0 + y1) / 2, 13);
    K.ell(px, py + 2, 4.2, 2.5, '#15803d');
    if (i === 1 || i === 2) K.ell(px, py - 4, 2.5, 1.8, '#ffffff');
  }
};

// 10. Kichō (几帳) — Lacquered T-frame Heian silk privacy curtain stand
F.shindenKichoCurtain = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 2, 1, 2, 1, false);
  // Base lacquer plinth + twin vertical uprights + top crossbar
  R.box(0.24, 0.32, 1.52, 0.36, 0, 2.2, LACQ, '#18100d', '#0f0a08');
  [0.42, 1.5].forEach(px => R.box(px, 0.45, 0.08, 0.08, 2.2, 24.5, LACQ));
  R.box(0.1, 0.44, 1.8, 0.1, 24.2, 25.6, LACQ);
  // 5 layered pastel/crimson silk curtain strips with dark ribbons
  for (let i = 0; i < 5; i++) {
    const sx = 0.18 + i * 0.33;
    R.faceL(sx, sx + 0.3, 0.54, 2.6, 24.2, i % 2 ? '#fce7f3' : '#f5d0fe');
    R.faceL(sx + 0.11, sx + 0.19, 0.55, 6, 24.2, RED_L);
  }
};

// 11. Chabudai Meeting Table (ちゃぶ台) — 3x2 low cypress table with 4 Zabuton & matcha set
F.shindenChabudaiMeet = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 3, 2, 3, 2, false);
  // Back 2 Zabuton cushions (y=0.14) FIRST
  [0.65, 1.85].forEach(cx => R.box(cx, 0.12, 0.55, 0.42, 0, 2.0, RED_L, shade(RED_L, -20), shade(RED_L, -32)));
  // Table legs FIRST, then low solid cypress slab, then matcha tea set & scroll
  [[0.42, 0.62], [2.44, 0.62], [0.42, 1.24], [2.44, 1.24]].forEach(([lx, ly]) =>
    R.box(lx, ly, 0.14, 0.14, 0, 7.2, HINOKI_R),
  );
  R.box(0.32, 0.56, 2.36, 0.88, 7.2, 8.8, HINOKI, HINOKI_L, HINOKI_R);
  R.box(1.32, 0.84, 0.36, 0.32, 8.8, 11.4, '#334155', '#1e293b', '#0f172a');
  [0.82, 1.92].forEach(tx => R.box(tx, 0.9, 0.18, 0.18, 8.8, 10.4, '#86efac', '#4ade80', '#16a34a'));
  // Front 2 Zabuton cushions (y=1.48) LAST
  [0.65, 1.85].forEach(cx => R.box(cx, 1.48, 0.55, 0.42, 0, 2.0, '#1d4ed8', '#1e40af', '#1e3a8a'));
};

// 12. Irori Hearth (囲炉裏) — 2x2 sunken charcoal hearth with glowing embers & steaming kettle
F.shindenIroriHearth = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, 's', 2, 2, 2, 2, false);
  R.box(0.18, 0.18, 1.64, 1.64, 0, 4.2, HINOKI_L, HINOKI_R, '#5c4223');
  R.box(0.38, 0.38, 1.24, 1.24, 3.6, 4.35, '#9ca3af');
  // Animated glowing charcoal bed
  const ph = Math.floor((t || 0) * 3);
  R.box(0.72, 0.72, 0.56, 0.56, 4.35, 5.2, ph % 2 ? '#f97316' : '#ef4444');
  R.box(0.84, 0.84, 0.32, 0.32, 5.1, 5.6, '#fde047');
  // Hanging Jizaikagi iron hook + cast-iron Tetsubin kettle + rising steam
  K.line(R.pt(1.0, 1.0, 26), R.pt(1.0, 1.0, 11.5), '#334155', 1.8);
  R.box(0.78, 0.78, 0.44, 0.44, 7.8, 11.5, '#334155', '#1e293b', '#0f172a');
  const lift = ((t || 0) * 2.0) % 1.2;
  const [sx, sy] = R.pt(1.0 + Math.sin((t || 0) * 2.5) * 0.12, 1.0, 12.5 + lift * 8);
  K.ell(sx, sy, 2.2 + lift, 1.6, 'rgba(255,255,255,0.48)');
  if (o.night) {
    const [gx, gy] = R.pt(1.0, 1.0, 6.5);
    softGlow(K, gx, gy, 24, '#f97316', 0.42);
  }
};

// 13. Kaidan-dansu (階段箪笥) — Stepped staircase chest with iron pulls & celadon vase
F.shindenTansuShelf = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 2, 1, 2, 1, false);
  // 3 stepped lacquer cabinet tiers
  R.box(0.1, 0.14, 0.6, 0.72, 0, 28, '#7c4a26', '#61381b', '#4a2912');
  R.box(0.7, 0.14, 0.6, 0.72, 0, 20, '#7c4a26', '#61381b', '#4a2912');
  R.box(1.3, 0.14, 0.6, 0.72, 0, 12, '#7c4a26', '#61381b', '#4a2912');
  // Iron drawer handles & celadon vase on top step
  if (!R.flip) {
    [[0.3, 22], [0.3, 14], [0.3, 6], [0.9, 14], [0.9, 6], [1.5, 6]].forEach(([dx, dz]) => {
      R.faceL(dx, dx + 0.2, 0.865, dz, dz + 1.6, '#1e293b');
    });
  }
  R.box(0.28, 0.34, 0.24, 0.24, 28, 32.5, '#86efac', '#4ade80', '#16a34a');
};

// 14. Chashitsu Tea Bar (茶室台) — Hinoki matcha counter with ceramic tea set & Wagashi
F.shindenTeaBar = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 2, 1, 2, 1, false);
  R.box(0.1, 0.12, 1.8, 0.76, 0, 14.5, HINOKI_L, HINOKI_R, '#6b4e2b');
  R.box(0.06, 0.08, 1.88, 0.84, 14.5, 16.0, HINOKI, HINOKI_L, HINOKI_R);
  // Matcha bowl, Natsume lacquer caddy, Kyūsu teapot & Wagashi sweets tray
  R.box(0.28, 0.32, 0.28, 0.28, 16.0, 18.2, '#1e293b');
  R.box(0.32, 0.36, 0.2, 0.2, 18.0, 18.4, '#4ade80');
  R.box(0.76, 0.36, 0.22, 0.22, 16.0, 18.6, RED_L);
  R.box(1.18, 0.3, 0.32, 0.28, 16.0, 18.8, '#78350f', '#5c2d0c', '#451a03');
  R.box(1.58, 0.36, 0.24, 0.24, 16.0, 17.6, '#f9a8d4', '#f472b6', '#db2777');
};

// 15. Chōdai Bed (帳台) — Raised aristocratic lacquer dais with 4 posts & silk curtains
F.shindenChodaiBed = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 2, 2, 2, 2, false);
  // Raised black lacquer dais + thick brocade tatami mattress & silk futon
  R.box(0.08, 0.08, 1.84, 1.84, 0, 5.2, LACQ, '#18100d', '#0f0a08');
  R.box(0.18, 0.18, 1.64, 1.64, 5.2, 6.8, '#c7ca8c', '#a3a76c', '#828652');
  R.box(0.28, 0.28, 1.44, 1.12, 6.8, 8.8, RED_L, shade(RED_L, -20), shade(RED_L, -34));
  R.box(0.55, 0.36, 0.9, 0.32, 8.8, 10.6, '#fef3c7', '#fde68a', '#f59e0b');
  // Back posts -> draped rear silk curtains -> front posts -> top canopy frame!
  [[0.12, 0.12], [1.78, 0.12]].forEach(([px, py]) => R.box(px, py, 0.1, 0.1, 5.2, 30.5, LACQ));
  R.faceL(0.22, 1.78, 0.18, 14, 29.5, '#fce7f3');
  [[0.12, 1.78], [1.78, 1.78]].forEach(([px, py]) => R.box(px, py, 0.1, 0.1, 5.2, 30.5, LACQ));
  R.box(0.08, 0.08, 1.84, 1.84, 29.5, 31.4, LACQ, RED_L, shade(RED_L, -25));
  R.faceL(0.18, 0.56, 1.88, 18, 29.5, '#fce7f3');
  R.faceL(1.44, 1.82, 1.88, 18, 29.5, '#fce7f3');
};

// 16. Andon Lamp (行灯) — Standing wooden washi paper lantern with flickering candlelight
F.shindenAndonLamp = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, 's', 1, 1, 1, 1, false);
  R.box(0.26, 0.26, 0.48, 0.48, 0, 2.4, HINOKI_R);
  R.box(0.3, 0.3, 0.4, 0.4, 2.4, 19.5, o.night ? '#fef08a' : '#faf5e8', o.night ? '#fde047' : '#e7dfd0');
  [[0.28, 0.28], [0.64, 0.28], [0.28, 0.64], [0.64, 0.64]].forEach(([px, py]) =>
    R.box(px, py, 0.08, 0.08, 2.4, 21.5, HINOKI_L),
  );
  const fl = Math.floor((t || 0) * 2) % 2;
  const [cx, cy] = R.pt(0.5, 0.5, 11.5);
  K.ell(cx, cy, fl ? 2.2 : 1.7, fl ? 3.0 : 2.4, '#f97316');
  if (o.night) softGlow(K, cx, cy, fl ? 20 : 17, '#ffb84d', 0.4);
};

// 17. Ikebana Stand (生け花台) — Tall lacquer flower stand with seasonal blossoms
F.shindenIkebanaStand = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, 's', 1, 1, 1, 1, false);
  [[0.24, 0.24], [0.68, 0.24], [0.24, 0.68], [0.68, 0.68]].forEach(([px, py]) =>
    R.box(px, py, 0.08, 0.08, 0, 14.5, LACQ),
  );
  R.box(0.2, 0.2, 0.6, 0.6, 14.5, 16.0, LACQ, RED_L, shade(RED_L, -25));
  R.box(0.34, 0.34, 0.32, 0.32, 16.0, 21.5, '#cbd5e1', '#94a3b8', '#64748b');
  K.line(R.pt(0.5, 0.5, 21.2), R.pt(0.32, 0.42, 29.5), '#5c3a22', 1.6);
  K.line(R.pt(0.5, 0.5, 21.2), R.pt(0.72, 0.58, 27.5), '#5c3a22', 1.4);
  const bl = o.season === 'autumn' ? '#ea580c' : o.season === 'winter' ? '#dc2626' : '#f9a8d4';
  [[0.32, 0.42, 29.5], [0.46, 0.46, 26.5], [0.72, 0.58, 27.5]].forEach(([bx, by, bz]) => {
    const [px, py] = R.pt(bx, by, bz);
    K.ell(px, py, 3.0, 2.6, bl);
  });
};

// 18. Koto Stand (琴・太鼓) — 13-string paulownia Koto zither with Taiko drum
F.shindenKotoStand = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 2, 1, 2, 1, false);
  // Koto wooden stands FIRST, then curved paulownia body + ivory bridges + strings
  [0.24, 1.56].forEach(lx => R.box(lx, 0.3, 0.14, 0.38, 0, 4.2, HINOKI_R));
  R.box(0.12, 0.28, 1.76, 0.42, 4.2, 6.4, HINOKI, HINOKI_L, HINOKI_R);
  for (let i = 0; i < 4; i++) {
    K.line(R.pt(0.22, 0.36 + i * 0.08, 6.6), R.pt(1.78, 0.36 + i * 0.08, 6.6), '#fef3c7', 0.7);
  }
  [0.52, 0.85, 1.18, 1.48].forEach(bx => R.box(bx, 0.42, 0.06, 0.14, 6.4, 7.5, '#f8fafc'));
};

const SI_O = { dir: 's', night: false, season: 'summer' };
const DIRS4 = ['s', 'e', 'n', 'w'];
const setSI = st => {
  SI_O.night = Light.night(st.df);
  SI_O.season = (st.look && st.look.season) || 'summer';
};
[
  ['shinden.tatami-mat', F.shindenTatamiMat],
  ['shinden.irori-hearth', F.shindenIroriHearth],
  ['shinden.andon-lamp', F.shindenAndonLamp],
  ['shinden.ikebana-stand', F.shindenIkebanaStand],
].forEach(([id, fn]) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    setSI(st);
    fn(K.kit, t, SI_O);
  }),
);
[
  ['shinden.byobu-screen', F.shindenByobuScreen],
  ['shinden.kicho-curtain', F.shindenKichoCurtain],
  ['shinden.chabudai-meet', F.shindenChabudaiMeet],
  ['shinden.chodai-bed', F.shindenChodaiBed],
  ['shinden.koto-stand', F.shindenKotoStand],
].forEach(([id, fn]) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    SI_O.dir = ItemPaint.rotOf(inst, Catalog.get(id)) & 1 ? 'side' : 'front';
    setSI(st);
    fn(K.kit, t, SI_O);
  }),
);
[
  ['shinden.fuzukue-desk', F.shindenFuzukueDesk],
  ['shinden.tansu-shelf', F.shindenTansuShelf],
  ['shinden.tea-bar', F.shindenTeaBar],
].forEach(([id, fn]) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    SI_O.dir = DIRS4[ItemPaint.rotOf(inst, Catalog.get(id)) & 3];
    setSI(st);
    fn(K.kit, t, SI_O);
  }),
);
