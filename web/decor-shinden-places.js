// Shinden-zukuri Mega Destination Places (3 landmarks, Agent-scale 21z, walkable 's' zones):
// place.tsuridono (6x6, z=56), place.chumon-gate (7x5, z=62), place.shinden-pavilion (8x7, z=68).
// Strict isometric back-to-front painter's order.
import { F, shade } from './decor-kit.js';
import { fitTurn } from './decor-room.js';
import { outdoorKit, softGlow } from './decor-garden.js';
import {
  W_T, W_L, W_R, snowCap, paverPad, plankDeck, tileRoof, pagodaRoof,
  lantern, groundPool, shrub, registerPlace,
} from './decor-places-kit.js';

const HINOKI = '#d8b482',
  HINOKI_L = '#b8905c',
  HINOKI_R = '#8c6a3e',
  VERM = '#c8322b',
  BARK_F = '#6e4e35',
  BARK_B = '#543b27',
  CRIMSON = '#9f1d28',
  GOLD = '#eab308';

// 24. Tsuridono (釣殿) — 6x6 Moon-Viewing & Fishing Pavilion cantilevered over a lotus pond
F.placeTsuridono = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 6, 6, 6, 6, false);
  // 1. Stone pond rim & tranquil Jōdo lotus pond (front & right water basin)
  paverPad(R, 6, 6, '#9ca3af', '#8b929e', '#64748b', o, 0.5);
  R.box(0.35, 1.85, 5.3, 3.8, 1.2, 1.9, o.night ? '#0c4a6e' : '#0284c7');
  R.box(0.55, 2.05, 4.9, 3.4, 1.5, 2.0, o.night ? '#0369a1' : '#0ea5e9');
  // Animated water ripples, golden night moon reflection & lotus pads
  const sh = Math.sin((t || 0) * 2.4) * 0.2;
  [2.9, 4.1, 4.9].forEach((wy, i) => {
    OK.line(R.pt(0.95 + i * 0.4 + sh, wy, 2.1), R.pt(4.5 - i * 0.3 + sh, wy, 2.1), 'rgba(255,255,255,0.38)', 1.3);
  });
  if (o.night) {
    const [mx, my] = R.pt(3.1, 4.55, 2.15);
    K.ell(mx, my, 9.5, 4.8, 'rgba(254,240,138,0.62)');
  }
  [[1.25, 4.65], [4.65, 4.45], [2.15, 5.05]].forEach(([lx, ly]) => {
    const [px, py] = R.pt(lx, ly, 2.15);
    K.ell(px, py, 5.2, 2.8, o.season === 'winter' ? '#94a3b8' : '#16a34a');
    if (o.season !== 'winter') K.ell(px, py - 0.8, 2.2, 1.6, '#f9a8d4');
  });
  // 2. Cantilevered timber stilts & elevated Hinoki pavilion deck (x: 0.75..5.25, y: 0.35..3.55)
  [[0.95, 0.55], [4.95, 0.55], [0.95, 3.35], [4.95, 3.35]].forEach(([px, py]) =>
    R.box(px, py, 0.18, 0.18, 1.4, 7.5, '#5c3a22', '#4a2e1a', '#382112'),
  );
  plankDeck(R, OK, 0.75, 0.35, 4.5, 3.2, 7.2, 9.2, HINOKI, o);
  // 3. Back vermilion columns & Kōran railings FIRST
  [[0.9, 0.5], [2.9, 0.5], [4.9, 0.5]].forEach(([px, py]) =>
    R.box(px, py, 0.18, 0.18, 9.2, 34.5, VERM, shade(VERM, -22)),
  );
  R.box(0.85, 0.5, 4.25, 0.12, 15.2, 16.8, VERM);
  // Interior low moon-viewing tea table & Zabuton cushions
  R.box(2.35, 1.55, 1.3, 0.95, 9.2, 13.8, HINOKI_L, HINOKI_R, '#5c4223');
  R.box(2.8, 1.85, 0.35, 0.35, 13.8, 16.0, '#fef3c7');
  // 4. Front vermilion columns & overhanging Kōran railings + Giboshi finials
  [[0.9, 3.3], [4.9, 3.3]].forEach(([px, py]) => {
    R.box(px, py, 0.18, 0.18, 9.2, 34.5, VERM, shade(VERM, -22));
  });
  R.box(0.85, 3.35, 1.4, 0.12, 15.2, 16.8, VERM);
  R.box(3.75, 3.35, 1.35, 0.12, 15.2, 16.8, VERM);
  // 5. Sweeping curved Hiwadabuki cypress-bark Irimoya roof (z=34..54.5) + bronze lantern
  lantern(K, R, 3.0, 3.45, 30.2, '#fbbf24', o.night, 26);
  pagodaRoof(R, OK, 0.65, 0.25, 4.7, 3.35, 33.8, 54.2, BARK_F, BARK_B, o);
  if (o.christmas) {
    const [cx, cy] = R.pt(3.0, 1.9, 54.6);
    K.ell(cx, cy, 3.2, 3.2, '#ffd166');
  }
  if (o.night) groundPool(K, R, 3.0, 3.6, 36, 16, '#ffd166', 0.24);
};

// 25. Chūmon Gate (中門) — 7x5 Grand Two-Tier Shinden Estate Entrance Gate & Tsuijibei Walls
F.placeChumonGate = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 7, 5, 7, 5, false);
  // 1. Flagstone approach apron + central ceremonial granite runner
  paverPad(R, 7, 5, '#d5cec0', '#c4bcad', '#968d7e', o, 0.5);
  R.box(2.45, 0.15, 2.1, 4.7, 1.4, 1.75, o.snow > 0.45 ? '#e2e8f0' : '#94a3b8');
  // 2. Flanking cream-ochre Tsuijibei earthen walls (left x: 0.1..1.75, right x: 5.25..6.9)
  [[0.12, 1.65], [5.22, 1.65]].forEach(([wx, ww]) => {
    R.box(wx, 1.6, ww, 0.72, 1.4, 5.5, '#94a3b8', '#64748b', '#475569');
    R.box(wx + 0.05, 1.66, ww - 0.1, 0.6, 5.5, 25.5, '#efe4cc', '#dcd0b6', '#c4b69a');
    tileRoof(R, OK, wx - 0.06, 1.45, ww + 0.12, 1.02, 25.2, 33.2, '#3b4252', '#2e3440', '#1e293b', o);
  });
  // 3. Grand central Chūmon gate columns (4 massive Hinoki/vermilion pillars)
  [[1.88, 1.35], [4.88, 1.35], [1.88, 2.55], [4.88, 2.55]].forEach(([px, py]) => {
    R.box(px - 0.06, py - 0.06, 0.36, 0.36, 1.4, 5.2, '#64748b', '#475569', '#334155');
    R.box(px, py, 0.24, 0.24, 5.2, 34.5, VERM, shade(VERM, -22), shade(VERM, -36));
  });
  // Open lacquered double wooden gate leaves swung inward + overhead red lintel
  R.box(1.82, 1.28, 3.36, 1.56, 30.8, 34.8, HINOKI_L, HINOKI_R, '#5c4223');
  // 4. Majestic sweeping Hiwadabuki hip-and-gable gate roof (z=34.5..60.5)
  pagodaRoof(R, OK, 1.45, 0.95, 4.1, 2.15, 34.2, 48.5, BARK_F, BARK_B, o);
  tileRoof(R, OK, 1.95, 1.25, 3.1, 1.55, 46.5, 60.5, BARK_F, BARK_B, GOLD, o);
  // 5. Twin carved stone lanterns flanking the front entrance (y=3.55)
  [1.65, 4.9].forEach(lx => {
    R.box(lx, 3.55, 0.56, 0.56, 1.4, 11.5, '#94a3b8', '#64748b', '#475569');
    R.box(lx + 0.08, 3.63, 0.4, 0.4, 11.5, 15.2, o.night ? '#fde68a' : '#cbd5e1');
    R.box(lx - 0.14, 3.4, 0.84, 0.84, 15.2, 18.0, snowCap(o, '#64748b'), '#475569', '#334155');
    if (o.night) {
      const [gx, gy] = R.pt(lx + 0.28, 3.83, 13.5);
      softGlow(K, gx, gy, 24, '#ffb84d', 0.4);
    }
  });
  if (o.christmas) lantern(K, R, 3.5, 2.8, 28.5, '#ff5a5f', o.night, 22);
  if (o.night) groundPool(K, R, 3.5, 3.8, 42, 16, '#ffd166', 0.22);
};

// 26. Shinden Pavilion (寝殿離れ) — 8x7 Complete Miniature Shinden Hall with Shitomido, Sudare & Gold Byōbu
F.placeShindenPavilion = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 8, 7, 8, 7, false);
  // 1. South Shirasu white raked gravel ceremonial courtyard (8x7)
  paverPad(R, 8, 7, '#ece8de', '#e2ddd1', '#b5afa2', o, 0.5);
  for (let gy = 4.9; gy < 6.75; gy += 0.35) {
    OK.line(R.pt(0.35, gy, 1.55), R.pt(7.65, gy, 1.55), '#d1cabd', 0.9);
  }
  // 2. Elevated Hinoki timber stilts & wide Hisashi/Engawa veranda (x: 0.55..7.45, y: 0.4..4.35)
  [[0.75, 4.15], [2.65, 4.15], [5.15, 4.15], [7.1, 4.15]].forEach(([px, py]) =>
    R.box(px, py, 0.18, 0.18, 1.4, 8.2, '#5c3a22', '#4a2e1a', '#382112'),
  );
  plankDeck(R, OK, 0.55, 0.4, 6.9, 3.95, 7.8, 9.8, HINOKI, o);
  // Grand 5-step central ceremonial Hinoki staircase (x: 3.1..4.9, y: 4.35..5.25)
  R.box(3.1, 4.35, 1.8, 0.42, 1.4, 6.8, HINOKI, HINOKI_L, HINOKI_R);
  R.box(3.1, 4.75, 1.8, 0.45, 1.4, 4.2, HINOKI, HINOKI_L, HINOKI_R);
  // 3. Main Shinden Moya Hall (x: 0.9..7.1, y: 0.6..3.65, z: 9.8..39.5)
  R.box(0.92, 0.62, 6.16, 2.98, 9.8, 39.2, '#f5efe2', '#e2d9c8', '#cbc0ac');
  // Open Moya interior showing gleaming golden Byōbu screen inside!
  R.faceL(1.25, 6.75, 3.62, 10.5, 35.5, o.night ? '#6b471e' : '#3a291a');
  R.faceL(2.6, 5.4, 3.64, 12.2, 28.5, '#eab308');
  R.faceL(3.1, 4.9, 3.65, 14.5, 25.5, '#facc15');
  // Crimson-bordered rolled Sudare bamboo blinds across upper Moya bays
  [1.35, 3.15, 4.95].forEach(sx => {
    R.faceL(sx, sx + 1.65, 3.68, 28.5, 35.8, '#d9c28c');
    R.faceL(sx, sx + 1.65, 3.7, 34.4, 35.8, CRIMSON);
    R.faceL(sx, sx + 1.65, 3.7, 27.6, 29.0, '#b59a62');
  });
  // Exposed round Hinoki structural columns along the veranda
  [0.92, 2.92, 5.02, 6.92].forEach(cx => {
    R.box(cx, 3.56, 0.18, 0.18, 9.8, 39.2, HINOKI_L, HINOKI_R, '#5c4223');
  });
  // Flanking vermilion Kōran veranda railings (left & right of central stairs)
  R.box(0.62, 4.22, 2.45, 0.12, 15.2, 16.8, VERM);
  R.box(4.95, 4.22, 2.45, 0.12, 15.2, 16.8, VERM);
  // 4. Sweeping layered Hiwadabuki cypress-bark Irimoya roof (z=38.8..67.5)
  pagodaRoof(R, OK, 0.45, 0.25, 7.1, 4.1, 38.6, 56.5, BARK_F, BARK_B, o);
  tileRoof(R, OK, 1.35, 0.72, 5.3, 3.0, 53.5, 67.5, BARK_F, BARK_B, GOLD, o);
  // 5. Iconic Sakon-no-Sakura (left cherry tree) & Ukon-no-Tachibana (right citrus/maple) in courtyard!
  const sakura = o.season === 'autumn' ? '#ea580c' : o.season === 'winter' ? '#e2e8f0' : '#f9a8d4';
  R.box(0.85, 5.45, 0.28, 0.28, 1.4, 15.5, '#5c3a22');
  shrub(K, R, 0.98, 5.58, 20.5, 12.5, shade(sakura, 20), sakura, shade(sakura, -24));
  const citrus = o.christmas ? '#ff5a5f' : o.season === 'winter' ? '#e2e8f0' : '#2e8556';
  R.box(6.85, 5.45, 0.28, 0.28, 1.4, 14.5, '#5c3a22');
  shrub(K, R, 6.98, 5.58, 19.2, 11.5, shade(citrus, 20), citrus, shade(citrus, -24));
  // Hanging veranda lanterns + warm night glow
  lantern(K, R, 2.95, 4.05, 32.5, '#fbbf24', o.night, 24);
  lantern(K, R, 5.05, 4.05, 32.5, '#fbbf24', o.night, 24);
  if (o.night) {
    const [gx, gy] = R.pt(4.0, 3.7, 22);
    softGlow(K, gx, gy, 38, '#ffb84d', 0.36);
    groundPool(K, R, 4.0, 5.5, 46, 20, '#ffd166', 0.24);
  }
};

registerPlace('place.tsuridono', F.placeTsuridono, true);
registerPlace('place.chumon-gate', F.placeChumonGate, true);
registerPlace('place.shinden-pavilion', F.placeShindenPavilion, true);
