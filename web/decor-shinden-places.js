// Shinden-zukuri Mega Destination Places v2 (3 museum-grade Heian landmarks, Agent-scale 21z, walkable 's' zones):
// place.tsuridono (6x6, z=56), place.chumon-gate (7x5, z=62), place.shinden-pavilion (8x7, z=68).
// Features true Irimoya-zukuri Hiwadabuki roofs with white plaster Hafu gables, Kōran railings with Giboshi finials,
// organic layered Sakura & Maple trees, and strict isometric back-to-front painter's order.
import { F, shade } from './decor-kit.js';
import { fitTurn } from './decor-room.js';
import { outdoorKit, softGlow } from './decor-garden.js';
import {
  snowCap, paverPad, plankDeck, tileRoof, pagodaRoof, lantern, groundPool, shrub, registerPlace,
} from './decor-places-kit.js';

const HINOKI = '#dfb984',
  HINOKI_L = '#be945c',
  HINOKI_R = '#8f6b3d',
  VERM = '#c8322b',
  BARK_F = '#6e4e35',
  BARK_B = '#543b27',
  CRIMSON = '#a31b26',
  GOLD = '#eab308';

function giboshi(K, R, x, y, z) {
  const [gx, gy] = R.pt(x, y, z);
  K.ell(gx, gy + 0.5, 2.2, 1.8, '#b45309');
  K.ell(gx, gy - 0.3, 2.0, 1.7, GOLD);
  K.rect(gx - 0.7, gy - 2.8, 1.4, 1.4, '#fef08a');
}

// Organic multi-layered Heian garden tree (gnarled trunk + 4 overlapping shaded foliage clouds)
function heianTree(K, R, x, y, z0, h, col, o) {
  const c = snowCap(o, col);
  R.box(x - 0.14, y - 0.14, 0.28, 0.28, z0, z0 + h * 0.72, '#5c3a22', '#4a2e1a', '#382112');
  shrub(K, R, x - 0.38, y + 0.15, z0 + h * 0.78, 9.5, shade(c, 16), shade(c, -6), shade(c, -26));
  shrub(K, R, x + 0.38, y - 0.12, z0 + h * 0.82, 9.0, shade(c, 18), shade(c, -4), shade(c, -24));
  shrub(K, R, x, y, z0 + h, 11.5, shade(c, 24), c, shade(c, -22));
}

// 24. Tsuridono (釣殿) — 6x6 Moon-Viewing & Fishing Pavilion cantilevered over a Jōdo lotus pond
F.placeTsuridono = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 6, 6, 6, 6, false);
  // 1. Stone pond coping & layered Jōdo lotus pond (deep cerulean center + turquoise shallows)
  paverPad(R, 6, 6, '#9ca3af', '#8b929e', '#64748b', o, 0.5);
  R.box(0.32, 1.82, 5.36, 3.86, 1.2, 1.9, o.night ? '#0c4a6e' : '#0284c7');
  R.box(0.55, 2.05, 4.9, 3.4, 1.5, 2.02, o.night ? '#0369a1' : '#0ea5e9');
  // Animated water ripples, golden moon reflection at night & blooming pink lotuses
  const sh = Math.sin((t || 0) * 2.4) * 0.22;
  [2.9, 4.1, 4.9].forEach((wy, i) => {
    OK.line(R.pt(0.95 + i * 0.4 + sh, wy, 2.12), R.pt(4.5 - i * 0.3 + sh, wy, 2.12), 'rgba(255,255,255,0.42)', 1.3);
  });
  if (o.night) {
    const [mx, my] = R.pt(3.1, 4.55, 2.18);
    K.ell(mx, my, 10.5, 5.2, 'rgba(254,240,138,0.68)');
    K.ell(mx, my, 5.5, 2.6, 'rgba(255,255,255,0.55)');
  }
  [[1.25, 4.65], [4.65, 4.45], [2.15, 5.05]].forEach(([lx, ly]) => {
    const [px, py] = R.pt(lx, ly, 2.18);
    K.ell(px, py, 5.8, 3.0, o.season === 'winter' ? '#94a3b8' : '#15803d');
    if (o.season !== 'winter') {
      K.ell(px - 0.5, py - 1.0, 2.5, 1.8, '#f472b6');
      K.ell(px - 0.5, py - 1.4, 1.2, 1.0, '#fff1f2');
    }
  });
  // 2. Cantilevered timber stilts & elevated slatted Hinoki pavilion deck
  [[0.95, 0.55], [4.95, 0.55], [0.95, 3.35], [4.95, 3.35]].forEach(([px, py]) =>
    R.box(px, py, 0.18, 0.18, 1.4, 7.6, '#5c3a22', '#4a2e1a', '#382112'),
  );
  plankDeck(R, OK, 0.75, 0.35, 4.5, 3.2, 7.2, 9.2, HINOKI, o);
  // 3. Back vermilion columns with black-and-gold collars & back Kōran railing FIRST
  [[0.9, 0.5], [2.9, 0.5], [4.9, 0.5]].forEach(([px, py]) => {
    R.box(px - 0.02, py - 0.02, 0.22, 0.22, 9.2, 10.8, '#1e293b');
    R.box(px, py, 0.18, 0.18, 10.8, 34.5, VERM, shade(VERM, -22));
  });
  R.box(0.85, 0.5, 4.25, 0.12, 15.2, 16.8, VERM);
  // Interior low moon-viewing tea table, sake set & crimson Zabuton cushions
  R.box(2.25, 1.45, 1.5, 1.0, 9.2, 13.8, '#7c4e2a', '#5e391d', '#452813');
  R.box(2.75, 1.75, 0.42, 0.38, 13.8, 16.2, '#fef3c7');
  R.box(1.55, 1.65, 0.52, 0.52, 9.2, 11.2, CRIMSON);
  R.box(3.95, 1.65, 0.52, 0.52, 9.2, 11.2, '#1d4ed8');
  // 4. Front vermilion columns + two-tier Kōran railing + Giboshi finials
  [[0.9, 3.3], [4.9, 3.3]].forEach(([px, py]) => {
    R.box(px - 0.02, py - 0.02, 0.22, 0.22, 9.2, 10.8, '#1e293b');
    R.box(px, py, 0.18, 0.18, 10.8, 34.5, VERM, shade(VERM, -22));
  });
  R.box(0.85, 3.35, 1.45, 0.12, 15.2, 16.8, VERM);
  R.box(3.7, 3.35, 1.4, 0.12, 15.2, 16.8, VERM);
  giboshi(K, R, 2.25, 3.4, 17.8);
  giboshi(K, R, 3.75, 3.4, 17.8);
  // 5. Hanging bronze lantern + sweeping Irimoya Hiwadabuki cypress-bark roof
  lantern(K, R, 3.0, 3.45, 30.2, '#fbbf24', o.night, 26);
  pagodaRoof(R, OK, 0.6, 0.22, 4.8, 3.42, 33.8, 49.2, BARK_F, BARK_B, o);
  tileRoof(R, OK, 1.25, 0.65, 3.5, 2.55, 45.5, 55.2, BARK_F, BARK_B, GOLD, o);
  if (o.christmas) {
    const [cx, cy] = R.pt(3.0, 1.9, 55.8);
    K.ell(cx, cy, 3.2, 3.2, '#ffd166');
  }
  if (o.night) groundPool(K, R, 3.0, 3.6, 38, 16, '#ffd166', 0.26);
};

// 25. Chūmon Gate (中門) — 7x5 Grand Two-Tier Shinden Estate Gate with Tsuijibei Jōgisen walls & Irimoya roof
F.placeChumonGate = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 7, 5, 7, 5, false);
  paverPad(R, 7, 5, '#d5cec0', '#c4bcad', '#968d7e', o, 0.5);
  R.box(2.4, 0.15, 2.2, 4.7, 1.4, 1.75, o.snow > 0.45 ? '#e2e8f0' : '#94a3b8');
  // Flanking cream-ochre Tsuijibei earthen walls with 5 Jōgisen status stripes
  [[0.12, 1.68], [5.2, 1.68]].forEach(([wx, ww]) => {
    R.box(wx, 1.58, ww, 0.74, 1.4, 5.5, '#94a3b8', '#64748b', '#475569');
    R.box(wx + 0.05, 1.64, ww - 0.1, 0.62, 5.5, 25.5, '#f2e8d0', '#dfd2b5', '#c7b898');
    [9, 12.5, 16, 19.5].forEach(sz => {
      OK.line(R.pt(wx + 0.08, 2.27, sz), R.pt(wx + ww - 0.08, 2.27, sz), '#b59f7a', 0.9);
    });
    tileRoof(R, OK, wx - 0.06, 1.44, ww + 0.12, 1.04, 25.2, 33.4, '#3b4252', '#2e3440', '#1e293b', o);
  });
  // 4 massive vermilion Chūmon gate columns with black-and-gold base collars + heavy cedar lintel
  [[1.88, 1.32], [4.88, 1.32], [1.88, 2.58], [4.88, 2.58]].forEach(([px, py]) => {
    R.box(px - 0.06, py - 0.06, 0.36, 0.36, 1.4, 5.4, '#64748b', '#475569', '#334155');
    R.box(px - 0.02, py - 0.02, 0.28, 0.28, 5.4, 7.2, '#1e293b');
    R.box(px, py, 0.24, 0.24, 7.2, 34.5, VERM, shade(VERM, -22), shade(VERM, -36));
  });
  R.box(1.8, 1.26, 3.4, 1.6, 30.8, 34.8, HINOKI_L, HINOKI_R, '#5c4223');
  R.faceL(2.95, 4.05, 2.88, 31.2, 34.4, '#1e293b');
  R.faceL(3.12, 3.88, 2.9, 32.0, 33.6, GOLD);
  // Sweeping double-tier Irimoya Hiwadabuki roof with white plaster Hafu gable accent
  pagodaRoof(R, OK, 1.4, 0.92, 4.2, 2.2, 34.2, 49.0, BARK_F, BARK_B, o);
  tileRoof(R, OK, 1.9, 1.22, 3.2, 1.6, 46.8, 61.0, BARK_F, BARK_B, GOLD, o);
  // Twin carved stone Tōrō lanterns flanking front approach
  [1.62, 4.92].forEach(lx => {
    R.box(lx, 3.55, 0.56, 0.56, 1.4, 11.5, '#94a3b8', '#64748b', '#475569');
    R.box(lx + 0.08, 3.63, 0.4, 0.4, 11.5, 15.2, o.night ? '#fde68a' : '#cbd5e1');
    R.box(lx - 0.14, 3.4, 0.84, 0.84, 15.2, 18.2, snowCap(o, '#64748b'), '#475569', '#334155');
    if (o.night) {
      const [gx, gy] = R.pt(lx + 0.28, 3.83, 13.5);
      softGlow(K, gx, gy, 24, '#ffb84d', 0.42);
    }
  });
  if (o.christmas) lantern(K, R, 3.5, 2.8, 28.5, '#ff5a5f', o.night, 22);
  if (o.night) groundPool(K, R, 3.5, 3.8, 44, 16, '#ffd166', 0.24);
};

// 26. Shinden Pavilion (寝殿離れ) — 8x7 Miniature Shinden Main Hall with Shitomido, Sudare, Gold Byōbu & Imperial Trees
F.placeShindenPavilion = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 8, 7, 8, 7, false);
  // 1. South Shirasu raked white gravel ceremonial courtyard
  paverPad(R, 8, 7, '#f1ede4', '#e6e0d4', '#b8b1a3', o, 0.5);
  for (let gy = 4.95; gy < 6.75; gy += 0.32) OK.line(R.pt(0.35, gy, 1.55), R.pt(7.65, gy, 1.55), '#d4cdc0', 0.9);
  // 2. Elevated Hinoki timber stilts & wide Hisashi/Engawa veranda
  [[0.75, 4.15], [2.65, 4.15], [5.15, 4.15], [7.1, 4.15]].forEach(([px, py]) =>
    R.box(px, py, 0.18, 0.18, 1.4, 8.2, '#5c3a22', '#4a2e1a', '#382112'),
  );
  plankDeck(R, OK, 0.55, 0.4, 6.9, 3.95, 7.8, 9.8, HINOKI, o);
  // Grand 5-step central Hinoki staircase with vermilion Kōran handrails & Giboshi finials
  R.box(3.1, 4.35, 1.8, 0.44, 1.4, 7.2, HINOKI, HINOKI_L, HINOKI_R);
  R.box(3.1, 4.78, 1.8, 0.44, 1.4, 4.4, HINOKI, HINOKI_L, HINOKI_R);
  [3.08, 4.86].forEach(rx => {
    OK.line(R.pt(rx, 4.35, 15.2), R.pt(rx, 5.2, 8.5), VERM, 2.2);
    giboshi(K, R, rx, 5.2, 9.2);
  });
  // 3. Main Shinden Moya Hall showing gleaming gold-leaf Byōbu screen & pine painting inside
  R.box(0.92, 0.62, 6.16, 2.98, 9.8, 39.2, '#f7f2e6', '#e4dbc9', '#ccc1ac');
  R.faceL(1.22, 6.78, 3.62, 10.5, 35.8, o.night ? '#6b471e' : '#3a291a');
  R.faceL(2.45, 5.55, 3.64, 12.0, 28.8, '#eab308');
  R.faceL(2.95, 5.05, 3.66, 14.0, 26.2, '#facc15');
  const [px, py] = R.pt(4.0, 3.68, 20.5);
  K.ell(px, py, 6.5, 3.2, '#15803d');
  // Crimson-bordered rolled Sudare bamboo blinds across upper Moya bays
  [1.35, 3.15, 4.95].forEach(sx => {
    R.faceL(sx, sx + 1.65, 3.68, 28.5, 35.8, '#dfc78e');
    R.faceL(sx, sx + 1.65, 3.7, 34.4, 35.8, CRIMSON);
    R.faceL(sx, sx + 1.65, 3.7, 27.6, 29.0, '#b59a62');
  });
  // Exposed round Hinoki columns & flanking vermilion Kōran veranda railings with Giboshi
  [0.92, 2.92, 5.02, 6.92].forEach(cx => {
    R.box(cx, 3.56, 0.18, 0.18, 9.8, 39.2, HINOKI_L, HINOKI_R, '#5c4223');
  });
  R.box(0.62, 4.22, 2.45, 0.12, 15.2, 16.8, VERM);
  R.box(4.95, 4.22, 2.45, 0.12, 15.2, 16.8, VERM);
  giboshi(K, R, 0.65, 4.28, 17.8);
  giboshi(K, R, 7.35, 4.28, 17.8);
  // 4. Sweeping Irimoya Hiwadabuki cypress-bark roof (z=38.6..67.8) with gold ridge finials
  pagodaRoof(R, OK, 0.42, 0.24, 7.16, 4.12, 38.6, 56.8, BARK_F, BARK_B, o);
  tileRoof(R, OK, 1.32, 0.7, 5.36, 3.04, 53.5, 67.8, BARK_F, BARK_B, GOLD, o);
  // 5. Lush multi-layered Sakon-no-Sakura (left) & Ukon-no-Tachibana (right) imperial courtyard trees!
  const sakura = o.season === 'autumn' ? '#ea580c' : o.season === 'winter' ? '#e2e8f0' : '#f9a8d4';
  heianTree(K, R, 1.05, 5.55, 1.4, 21.5, sakura, o);
  const citrus = o.christmas ? '#ff5a5f' : o.season === 'winter' ? '#e2e8f0' : '#2e8556';
  heianTree(K, R, 6.95, 5.55, 1.4, 20.0, citrus, o);
  lantern(K, R, 2.95, 4.05, 32.5, '#fbbf24', o.night, 24);
  lantern(K, R, 5.05, 4.05, 32.5, '#fbbf24', o.night, 24);
  if (o.night) {
    const [gx, gy] = R.pt(4.0, 3.7, 22);
    softGlow(K, gx, gy, 40, '#ffb84d', 0.38);
    groundPool(K, R, 4.0, 5.5, 48, 20, '#ffd166', 0.26);
  }
};

registerPlace('place.tsuridono', F.placeTsuridono, true);
registerPlace('place.chumon-gate', F.placeChumonGate, true);
registerPlace('place.shinden-pavilion', F.placeShindenPavilion, true);
