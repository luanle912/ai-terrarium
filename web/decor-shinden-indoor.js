// Shinden-zukuri Interior Chōdo Furnishings v3 (14 museum-grade Heian items):
// desk.shinden (Agent workstation), koran-veranda, fuzukue-desk, tatami-mat, byobu-screen, kicho-curtain,
// chabudai-meet, irori-hearth, tansu-shelf, tea-bar, chodai-bed, andon-lamp, ikebana-stand, koto-stand.
import { F, shade } from './decor-kit.js';
import { fitTurn } from './decor-room.js';
import { softGlow } from './decor-garden.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

const HINOKI = '#dfb984',
  HINOKI_L = '#be945c',
  HINOKI_R = '#8f6b3d',
  LACQ = '#261a16',
  RED_L = '#a31b26',
  GOLD = '#eab308';

// 7a. Shinden Agent Workstation (寝殿文机デスク) — Authentic Hinoki/lacquer desk + silk Zabuton seat for Agents
F.shindenDesk = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 2, 2, 2, 2, false);
  // Woven brocade tatami work mat underneath (full 2x2 bay)
  R.box(0.04, 0.04, 1.92, 1.92, 0, 0.5, '#c9cd8e', '#a5a96d', '#828652');
  [0.04, 1.84].forEach(ey => R.box(0.04, ey, 1.92, 0.12, 0.5, 0.62, LACQ));
  // Back row: Hinoki & black-lacquer Fuzukue workstation (z=0.6..11.6)
  [0.18, 1.68].forEach(lx => {
    R.box(lx, 0.16, 0.14, 0.78, 0.6, 10.2, LACQ);
    R.box(lx - 0.03, 0.14, 0.2, 0.82, 0.6, 1.8, '#3b241c');
  });
  R.box(0.28, 0.22, 1.44, 0.12, 4.2, 9.6, HINOKI_R, '#6e4e35');
  R.box(0.12, 0.12, 1.76, 0.88, 10.2, 11.8, HINOKI, HINOKI_L, HINOKI_R);
  R.box(0.12, 0.94, 1.76, 0.06, 10.4, 11.8, LACQ);
  K.line(R.pt(0.16, 0.98, 11.85), R.pt(1.84, 0.98, 11.85), GOLD, 1.1);
  // Timber-framed sleek monitor (center), calligraphy scroll (left), mini glowing Andon lamp (right)
  R.box(0.66, 0.34, 0.64, 0.09, 12.6, 19.4, LACQ);
  R.box(0.92, 0.36, 0.12, 0.16, 11.8, 13.0, '#3b241c');
  R.faceL(0.7, 1.26, 0.44, 13.2, 18.8, o.night ? '#38bdf8' : '#7dd3fc');
  R.box(0.68, 0.54, 0.58, 0.28, 11.8, 12.3, '#334155', '#1e293b');
  R.box(0.2, 0.36, 0.34, 0.44, 11.8, 12.4, '#fef3c7', '#e5ddc8');
  // Mini square Hinoki & Washi Andon desk lantern on right corner
  R.box(1.48, 0.34, 0.3, 0.3, 11.8, 16.4, '#fef3c7', '#fde68a', '#f59e0b');
  R.box(1.46, 0.32, 0.34, 0.34, 16.4, 17.0, LACQ);
  // Front row (seat zone 'ss'): Plush crimson-and-gold brocade Zabuton + low curved Zaisu backrest
  R.box(0.56, 1.12, 0.88, 0.7, 0.6, 2.6, RED_L, shade(RED_L, -22), shade(RED_L, -36));
  R.box(0.64, 1.2, 0.72, 0.54, 2.6, 3.1, '#dc2626');
  R.box(0.66, 1.74, 0.68, 0.12, 2.6, 6.2, LACQ, '#18100d');
  [[0.56, 1.12], [1.42, 1.12], [0.56, 1.8], [1.42, 1.8]].forEach(([tx, ty]) => {
    const [px, py] = R.pt(tx, ty, 2.0);
    K.rect(px - 1, py - 1, 2, 2, GOLD);
  });
  if (o.night) {
    const [gx, gy] = R.pt(1.62, 0.48, 14.4);
    softGlow(K, gx, gy, 18, '#fbbf24', 0.42);
    const [mx, my] = R.pt(0.98, 0.44, 15.8);
    softGlow(K, mx, my, 14, '#38bdf8', 0.25);
  }
};

// 7b. Kōran Veranda Rail (高欄付き簀子縁) — Flush-snapping 3x1 vermilion Sunoko-en veranda with Giboshi finials
F.shindenKoranVeranda = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 3, 1, 3, 1, false);
  // Slatted Hinoki Sunoko veranda edge planks flush 0.0 -> 3.0
  R.box(0, 0.18, 3.0, 0.74, 0, 1.2, HINOKI, HINOKI_L, HINOKI_R);
  for (let px = 0.25; px < 2.95; px += 0.25) {
    K.line(R.pt(px, 0.2, 1.25), R.pt(px, 0.9, 1.25), 'rgba(110,78,53,0.38)', 0.8);
  }
  // Vermilion Kōran two-tier rails + balusters + 4 golden Giboshi posts
  R.box(0, 0.72, 3.0, 0.1, 7.2, 8.4, '#c8322b', '#991b1b');
  R.box(0, 0.7, 3.0, 0.13, 11.2, 12.6, '#c8322b', '#991b1b');
  [0.54, 1.5, 2.46].forEach(bx => R.box(bx, 0.73, 0.08, 0.08, 1.2, 11.2, '#b91c1c'));
  [0.08, 1.02, 1.98, 2.86].forEach(px => {
    R.box(px - 0.02, 0.68, 0.16, 0.16, 1.2, 2.6, '#1e293b');
    R.box(px, 0.7, 0.12, 0.12, 2.6, 13.8, '#c8322b', '#991b1b');
    const [gx, gy] = R.pt(px + 0.06, 0.76, 14.6);
    K.ell(gx, gy + 0.4, 2.1, 1.7, '#b45309');
    K.ell(gx, gy - 0.3, 1.9, 1.6, GOLD);
    K.rect(gx - 0.7, gy - 2.6, 1.4, 1.4, '#fef08a');
  });
};

// 7. Fuzukue Desk (文机) — Curved-leg lacquer desk with gold inlay, laptop, scroll & tufted Zabuton
F.shindenFuzukueDesk = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 2, 2, 2, 2, false);
  // Woven brocade tatami work mat underneath
  R.box(0.06, 0.06, 1.88, 1.88, 0, 0.45, '#c8cc8e', '#a4a86c', '#828652');
  [0.06, 1.84].forEach(ey => R.box(0.06, ey, 1.88, 0.1, 0.45, 0.55, LACQ));
  // Curved black-lacquer legs + gold-inlaid crimson tabletop
  [0.2, 1.66].forEach(lx => {
    R.box(lx, 0.22, 0.14, 0.78, 0.55, 7.2, LACQ);
    R.box(lx - 0.03, 0.2, 0.2, 0.82, 0.55, 1.6, LACQ);
  });
  R.box(0.14, 0.16, 1.72, 0.9, 7.2, 8.8, RED_L, shade(RED_L, -22), shade(RED_L, -36));
  K.line(R.pt(0.18, 1.04, 8.85), R.pt(1.82, 1.04, 8.85), GOLD, 1.1);
  // Sleek dark laptop + glowing screen + unrolled scroll + celadon teacup
  R.box(0.62, 0.42, 0.62, 0.36, 8.8, 9.4, '#334155', '#1e293b', '#0f172a');
  R.box(0.64, 0.32, 0.58, 0.08, 9.4, 14.6, '#1e293b');
  R.faceL(0.68, 1.18, 0.41, 10.0, 14.0, '#38bdf8');
  R.box(0.24, 0.38, 0.28, 0.42, 8.8, 9.5, '#fef3c7', '#e5ddc8');
  R.box(1.4, 0.48, 0.24, 0.24, 8.8, 11.0, '#86efac', '#4ade80', '#16a34a');
  // Plush tufted indigo Zabuton floor cushion with gold corner tassels
  R.box(0.62, 1.18, 0.76, 0.64, 0.55, 2.5, '#1e40af', '#1e3a8a', '#172554');
  R.box(0.7, 1.26, 0.6, 0.48, 2.5, 3.0, '#2563eb');
  [[0.62, 1.18], [1.36, 1.18], [0.62, 1.8], [1.36, 1.8]].forEach(([tx, ty]) => {
    const [px, py] = R.pt(tx, ty, 1.8);
    K.rect(px - 1, py - 1, 2, 2, GOLD);
  });
  if (o.night) {
    const [gx, gy] = R.pt(0.95, 0.45, 12.2);
    softGlow(K, gx, gy, 15, '#38bdf8', 0.3);
  }
};

// 8. Tatami Mat (高麗縁畳) — Woven rush texture + crisp Kōrai-beri black-and-gold brocade borders
F.shindenTatamiMat = K => {
  const R = fitTurn(K, 's', 2, 2, 2, 2, false);
  R.box(0.02, 0.02, 1.96, 1.96, 0, 0.55, '#c9cd8e', '#a5a96d', '#828652');
  for (let ry = 0.24; ry < 1.8; ry += 0.22) {
    K.line(R.pt(0.06, ry, 0.6), R.pt(1.94, ry, 0.6), 'rgba(130,134,82,0.32)', 0.8);
  }
  [0.02, 0.94, 1.84].forEach(ey => R.box(0.02, ey, 1.96, 0.14, 0.55, 0.68, LACQ));
  for (let gx = 0.16; gx < 1.86; gx += 0.28) {
    [0.09, 1.01, 1.91].forEach(ey => {
      const [px, py] = R.pt(gx, ey, 0.72);
      K.rect(px - 1, py - 0.5, 2, 1.2, GOLD);
    });
  }
};

// 9. Kin-Byōbu (金屏風) — 6-panel zig-zag gold-leaf screen with Pine & Cranes (Matsu-ni-Tsuru)
F.shindenByobuScreen = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 2, 1, 2, 1, false);
  for (let i = 0; i < 6; i++) {
    const x0 = 0.05 + i * 0.315,
      y0 = i % 2 ? 0.32 : 0.66,
      y1 = i % 2 ? 0.66 : 0.32;
    R.poly([[x0, y0, 0], [x0 + 0.315, y1, 0], [x0 + 0.315, y1, 26.5], [x0, y0, 26.5]], LACQ);
    R.poly(
      [[x0 + 0.03, y0, 1.4], [x0 + 0.285, y1, 1.4], [x0 + 0.285, y1, 25.1], [x0 + 0.03, y0, 25.1]],
      i % 2 ? '#eab308' : '#facc15',
    );
    // Gold-leaf mist band & Kanō pine / crane painting across the 6 panels
    const mx = x0 + 0.16,
      my = (y0 + y1) / 2;
    const [px, py] = R.pt(mx, my, 14);
    K.ell(px, py - 5, 4.5, 1.8, '#fef08a');
    if (i <= 2) {
      K.line(R.pt(x0 + 0.05, y0, 4), R.pt(x0 + 0.26, y1, 16), '#5c3a22', 1.8);
      K.ell(px, py - 1, 4.6, 2.4, '#166534');
      K.ell(px - 1, py - 2.2, 3.2, 1.6, '#22c55e');
    } else if (i === 3 || i === 4) {
      K.ell(px, py + 2, 3.4, 2.0, '#ffffff');
      K.rect(px - 2.8, py + 1.5, 1.8, 1.4, '#1e293b');
      K.rect(px + 2.2, py + 0.2, 1.4, 1.1, '#dc2626');
    }
  }
};

// 10. Kichō (几帳) — Sculpted T-frame lacquer stand with 5 flowing ombre silk Katabira & Nohimo ribbons
F.shindenKichoCurtain = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 2, 1, 2, 1, false);
  // Sculpted curved Tsuchii black-lacquer foot plinth with gold corner brackets
  R.box(0.22, 0.3, 1.56, 0.4, 0, 2.2, LACQ, '#18100d', '#0f0a08');
  R.box(0.32, 0.36, 1.36, 0.28, 2.2, 3.2, '#3b241c', LACQ);
  [0.44, 1.48].forEach(px => R.box(px, 0.46, 0.08, 0.08, 3.2, 25.2, LACQ));
  // Overhanging curved top crossbar (Te) with gold end-caps
  R.box(0.06, 0.44, 1.88, 0.1, 24.8, 26.2, LACQ);
  [0.08, 1.92].forEach(gx => {
    const [px, py] = R.pt(gx, 0.49, 25.5);
    K.ell(px, py, 1.8, 1.8, GOLD);
  });
  // 5 layered silk Katabira panels (ivory -> sakura -> plum) with hanging crimson Nohimo ribbons
  for (let i = 0; i < 5; i++) {
    const sx = 0.16 + i * 0.34;
    R.faceL(sx, sx + 0.31, 0.54, 14, 24.8, '#fff7ed');
    R.faceL(sx, sx + 0.31, 0.542, 6, 14, i % 2 ? '#fbcfe8' : '#f5d0fe');
    R.faceL(sx, sx + 0.31, 0.544, 2.6, 6, '#e879f9');
    R.faceL(sx + 0.12, sx + 0.19, 0.55, 5.2, 24.8, RED_L);
    R.faceL(sx + 0.14, sx + 0.17, 0.554, 5.2, 24.8, GOLD);
  }
};

// 11. Chabudai Meeting Table (ちゃぶ台) — Dark zelkova cypress table, 4 tufted Zabuton & matcha tray
F.shindenChabudaiMeet = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 3, 2, 3, 2, false);
  const zab = (x, y, col) => {
    R.box(x, y, 0.58, 0.44, 0, 2.0, col, shade(col, -20), shade(col, -34));
    R.box(x + 0.08, y + 0.06, 0.42, 0.32, 2.0, 2.4, shade(col, 16));
  };
  // Back 2 crimson Zabuton FIRST
  [0.62, 1.82].forEach(cx => zab(cx, 0.1, RED_L));
  // Tapered legs FIRST -> beveled zelkova tabletop -> lacquer tea tray, Kyūsu & cups
  [[0.4, 0.62], [2.46, 0.62], [0.4, 1.24], [2.46, 1.24]].forEach(([lx, ly]) =>
    R.box(lx, ly, 0.14, 0.14, 0, 7.2, '#5c3a22'),
  );
  R.box(0.3, 0.54, 2.4, 0.92, 7.2, 8.9, '#8f5b34', '#704424', '#543118');
  R.box(1.05, 0.72, 0.9, 0.56, 8.9, 9.5, LACQ);
  R.box(1.34, 0.84, 0.34, 0.3, 9.5, 11.8, '#334155', '#1e293b', '#0f172a');
  [[1.14, 0.88], [1.74, 0.88], [0.56, 0.84]].forEach(([tx, ty]) =>
    R.box(tx, ty, 0.16, 0.16, 9.2, 10.6, '#86efac', '#4ade80', '#16a34a'),
  );
  R.box(2.08, 0.76, 0.42, 0.42, 8.9, 9.4, '#fef3c7');
  // Front 2 indigo Zabuton LAST
  [0.62, 1.82].forEach(cx => zab(cx, 1.46, '#1d4ed8'));
};

// 12. Irori Hearth (囲炉裏) — Oak hearth, ash bed, glowing logs, Jizaikagi koi-fish Yokogi & steaming kettle
F.shindenIroriHearth = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, 's', 2, 2, 2, 2, false);
  // Wide beveled oak floor frame + sculpted white-gray wood ash bed
  R.box(0.14, 0.14, 1.72, 1.72, 0, 4.4, '#7c4e2a', '#5e391d', '#452813');
  R.box(0.36, 0.36, 1.28, 1.28, 3.6, 4.5, '#cbd5e1', '#94a3b8');
  R.box(0.52, 0.52, 0.96, 0.96, 4.4, 4.8, '#e2e8f0');
  // Stacked glowing charcoal logs (animated flicker)
  const ph = Math.floor((t || 0) * 3);
  R.box(0.68, 0.78, 0.64, 0.2, 4.7, 5.5, '#451a03');
  R.box(0.78, 0.68, 0.2, 0.64, 4.7, 5.5, '#451a03');
  R.box(0.76, 0.76, 0.48, 0.48, 5.2, 5.9, ph % 2 ? '#f97316' : '#ef4444');
  R.box(0.86, 0.86, 0.28, 0.28, 5.8, 6.4, '#fef08a');
  // Bamboo Jizaikagi shaft + carved wooden koi-fish Yokogi lever + cast-iron Tetsubin kettle + steam
  K.line(R.pt(1.0, 1.0, 27.5), R.pt(1.0, 1.0, 12.0), '#65a30d', 2.0);
  const [yx, yy] = R.pt(1.0, 1.0, 18.5);
  K.ell(yx + 2.5, yy, 5.8, 2.4, '#b45309');
  K.rect(yx - 5.5, yy - 1.4, 3.0, 2.8, '#92400e');
  R.box(0.76, 0.76, 0.48, 0.48, 8.2, 12.2, '#334155', '#1e293b', '#0f172a');
  const [kx, ky] = R.pt(1.0, 1.0, 12.6);
  K.ell(kx, ky, 3.2, 1.8, '#475569');
  const lift = ((t || 0) * 2.0) % 1.25;
  for (let i = 0; i < 2; i++) {
    const lf = (lift + i * 0.6) % 1.25;
    const [sx, sy] = R.pt(1.0 + Math.sin((t || 0) * 2.5 + i) * 0.14, 1.0, 13.5 + lf * 9);
    K.ell(sx, sy, 2.4 + lf * 1.2, 1.6, 'rgba(255,255,255,0.5)');
  }
  if (o.night) {
    const [gx, gy] = R.pt(1.0, 1.0, 7.0);
    softGlow(K, gx, gy, 28, '#f97316', 0.46);
  }
};

// 13. Kaidan-dansu (階段箪笥) — Stepped keyaki wood staircase chest with Kanagu iron fittings & celadon vase
F.shindenTansuShelf = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 2, 1, 2, 1, false);
  R.box(0.08, 0.12, 0.62, 0.76, 0, 29, '#854d27', '#693b1c', '#4d2a12');
  R.box(0.7, 0.12, 0.6, 0.76, 0, 20.5, '#854d27', '#693b1c', '#4d2a12');
  R.box(1.3, 0.12, 0.62, 0.76, 0, 12.2, '#854d27', '#693b1c', '#4d2a12');
  // Dark wood step treads + Kanagu iron drawer lockplates & corner brackets
  [[0.08, 29], [0.7, 20.5], [1.3, 12.2]].forEach(([sx, sz]) => R.box(sx, 0.1, 0.62, 0.8, sz, sz + 1.0, '#4d2a12'));
  if (!R.flip) {
    [[0.26, 23], [0.26, 15], [0.26, 6], [0.88, 15], [0.88, 6], [1.48, 6]].forEach(([dx, dz]) => {
      R.faceL(dx, dx + 0.24, 0.885, dz, dz + 2.2, '#1e293b');
      R.faceL(dx + 0.08, dx + 0.16, 0.89, dz + 0.6, dz + 1.6, GOLD);
    });
  }
  // Tall celadon porcelain vase with pink plum sprig on top step
  R.box(0.28, 0.34, 0.24, 0.24, 30, 35.5, '#86efac', '#4ade80', '#16a34a');
  const [bx, by] = R.pt(0.4, 0.46, 37.5);
  K.ell(bx, by, 3.0, 2.2, '#f9a8d4');
};

// 14. Chashitsu Tea Bar (茶室台) — Slatted Hinoki counter with Raku matcha bowl, Chasen, Natsume & Wagashi
F.shindenTeaBar = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir, 2, 1, 2, 1, false);
  R.box(0.1, 0.12, 1.8, 0.76, 0, 14.5, HINOKI_L, HINOKI_R, '#6b4e2b');
  if (!R.flip) {
    for (let sx = 0.24; sx < 1.82; sx += 0.18) K.line(R.pt(sx, 0.89, 1.5), R.pt(sx, 0.89, 13.8), '#5c4020', 0.9);
  }
  R.box(0.05, 0.08, 1.9, 0.84, 14.5, 16.2, HINOKI, HINOKI_L, HINOKI_R);
  // Black Raku matcha bowl with frothy emerald tea + red Natsume + iron Kyūsu + Wagashi plate
  R.box(0.22, 0.3, 0.32, 0.32, 16.2, 18.6, '#1e293b');
  R.box(0.26, 0.34, 0.24, 0.24, 18.4, 18.9, '#22c55e');
  R.box(0.68, 0.34, 0.24, 0.24, 16.2, 19.2, RED_L, shade(RED_L, -20));
  R.box(1.06, 0.28, 0.36, 0.3, 16.2, 19.4, '#334155', '#1e293b', '#0f172a');
  R.box(1.52, 0.3, 0.34, 0.34, 16.2, 17.0, LACQ);
  R.box(1.56, 0.34, 0.12, 0.12, 17.0, 18.2, '#f9a8d4');
  R.box(1.7, 0.44, 0.12, 0.12, 17.0, 18.2, '#86efac');
};

// 15. Chōdai Bed (帳台) — Stepped black-lacquer Hamayuka dais, brocade mat, 4 posts & draped Tobari silk curtains
F.shindenChodaiBed = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 2, 2, 2, 2, false);
  // Stepped Hamayuka black-lacquer dais with gold Maki-e trim
  R.box(0.04, 0.04, 1.92, 1.92, 0, 2.6, LACQ, '#18100d', '#0f0a08');
  R.box(0.1, 0.1, 1.8, 1.8, 2.6, 5.6, '#38221b', LACQ, '#18100d');
  K.line(R.pt(0.12, 1.9, 5.5), R.pt(1.88, 1.9, 5.5), GOLD, 1.2);
  // Layered tatami + crimson brocade Uwamusiro mat + silk Makura bolster
  R.box(0.18, 0.18, 1.64, 1.64, 5.6, 7.2, '#c9cd8e', '#a5a96d', '#828652');
  R.box(0.28, 0.28, 1.44, 1.18, 7.2, 9.4, RED_L, shade(RED_L, -20), shade(RED_L, -34));
  R.box(0.55, 0.36, 0.9, 0.32, 9.4, 11.4, '#fef3c7', '#fde68a', '#f59e0b');
  // Back posts -> draped rear ivory/sakura Tobari silk curtains -> front posts -> ornate canopy frame
  [[0.12, 0.12], [1.78, 0.12]].forEach(([px, py]) => R.box(px, py, 0.1, 0.1, 5.6, 31.2, LACQ));
  R.faceL(0.22, 1.78, 0.18, 12, 30.2, '#fff1f2');
  R.faceL(0.22, 1.78, 0.185, 12, 17, '#fbcfe8');
  [[0.12, 1.78], [1.78, 1.78]].forEach(([px, py]) => R.box(px, py, 0.1, 0.1, 5.6, 31.2, LACQ));
  R.box(0.06, 0.06, 1.88, 1.88, 30.2, 32.4, LACQ, RED_L, shade(RED_L, -24));
  K.line(R.pt(0.08, 1.94, 31.4), R.pt(1.92, 1.94, 31.4), GOLD, 1.2);
  // Tied-back front silk corner curtains with crimson cords
  [0.16, 1.42].forEach(cx => {
    R.faceL(cx, cx + 0.42, 1.9, 17, 30.2, '#fff1f2');
    R.faceL(cx, cx + 0.42, 1.905, 17, 21, '#f9a8d4');
    R.faceL(cx, cx + 0.42, 1.91, 21, 22.2, RED_L);
  });
};

// 16. Andon Lamp (行灯) — Tapered wooden lattice paper lantern with flickering candle flame
F.shindenAndonLamp = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, 's', 1, 1, 1, 1, false);
  R.box(0.24, 0.24, 0.52, 0.52, 0, 2.6, HINOKI_R, '#5c4020');
  R.box(0.28, 0.28, 0.44, 0.44, 2.6, 19.8, o.night ? '#fef08a' : '#faf6ec', o.night ? '#fde047' : '#e7dfd0');
  [[0.26, 0.26], [0.66, 0.26], [0.26, 0.66], [0.66, 0.66]].forEach(([px, py]) =>
    R.box(px, py, 0.08, 0.08, 2.6, 22.0, HINOKI_L),
  );
  R.box(0.26, 0.26, 0.48, 0.48, 19.5, 20.6, HINOKI_R);
  const fl = Math.floor((t || 0) * 2) % 2;
  const [cx, cy] = R.pt(0.5, 0.5, 11.5);
  K.ell(cx, cy, fl ? 2.4 : 1.8, fl ? 3.2 : 2.5, '#f97316');
  if (o.night) softGlow(K, cx, cy, fl ? 22 : 18, '#ffb84d', 0.42);
};

// 17. Ikebana Stand (生け花台) — Curved-leg lacquer stand, celadon Suiban basin & sculptural seasonal branch
F.shindenIkebanaStand = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, 's', 1, 1, 1, 1, false);
  [[0.22, 0.22], [0.7, 0.22], [0.22, 0.7], [0.7, 0.7]].forEach(([px, py]) => R.box(px, py, 0.08, 0.08, 0, 14.8, LACQ));
  R.box(0.18, 0.18, 0.64, 0.64, 14.8, 16.5, LACQ, RED_L, shade(RED_L, -24));
  R.box(0.26, 0.26, 0.48, 0.48, 16.5, 19.8, '#86efac', '#4ade80', '#16a34a');
  K.line(R.pt(0.5, 0.5, 19.5), R.pt(0.26, 0.4, 29.8), '#5c3a22', 1.8);
  K.line(R.pt(0.42, 0.46, 24.5), R.pt(0.76, 0.58, 27.8), '#5c3a22', 1.4);
  const bl = o.season === 'autumn' ? '#dc2626' : o.season === 'winter' ? '#e11d48' : '#f9a8d4';
  [[0.26, 0.4, 29.8], [0.42, 0.46, 26.8], [0.76, 0.58, 27.8], [0.58, 0.52, 24.2]].forEach(([bx, by, bz]) => {
    const [px, py] = R.pt(bx, by, bz);
    K.ell(px, py, 3.2, 2.4, bl);
    K.ell(px - 0.8, py - 0.8, 1.6, 1.2, '#fff1f2');
  });
};

// 18. Koto & Taiko Stand (琴・太鼓) — Arched paulownia Koto zither with crimson Kuchimae + lacquered Taiko drum
F.shindenKotoStand = (K, t, o) => {
  o = o || {};
  const R = fitTurn(K, o.dir === 'side' ? 'e' : 's', 2, 1, 2, 1, false);
  // Koto wooden feet -> arched paulownia soundboard -> crimson Kuchimae tail brocade -> strings & ivory bridges
  [0.2, 1.32].forEach(lx => R.box(lx, 0.34, 0.14, 0.34, 0, 4.4, HINOKI_R));
  R.box(0.1, 0.3, 1.4, 0.42, 4.4, 6.8, HINOKI, HINOKI_L, HINOKI_R);
  R.box(1.26, 0.3, 0.24, 0.42, 6.4, 7.0, RED_L);
  for (let i = 0; i < 4; i++) {
    K.line(R.pt(0.16, 0.38 + i * 0.08, 7.0), R.pt(1.44, 0.38 + i * 0.08, 7.0), '#fef3c7', 0.75);
  }
  [0.42, 0.66, 0.9, 1.12].forEach(bx => R.box(bx, 0.44, 0.06, 0.14, 6.8, 7.9, '#ffffff'));
  // Lacquered crimson-and-gold Taiko drum on stand beside Koto
  R.box(1.62, 0.34, 0.28, 0.32, 0, 3.6, LACQ);
  const [tx, ty] = R.pt(1.76, 0.5, 6.8);
  K.ell(tx, ty, 4.6, 4.6, RED_L);
  K.ell(tx, ty, 3.2, 3.2, '#fef3c7');
  K.ell(tx, ty, 1.2, 1.2, GOLD);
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
  ['shinden.koran-veranda', F.shindenKoranVeranda],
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
  ['desk.shinden', F.shindenDesk],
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
