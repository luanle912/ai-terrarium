// Shinden-zukuri Outdoor Jōdo Garden Architecture (5 modular items):
// shinden.watadono (3x2), shinden.tsuijibei (3x1), shinden.taikobashi (3x2),
// shinden.yarimizu (3x2), shinden.karesansui (3x3).
import { F, shade } from './decor-kit.js';
import { fitTurn } from './decor-room.js';
import { outdoorKit, softGlow } from './decor-garden.js';
import { snowCap, plankDeck, tileRoof, lantern, registerPlace } from './decor-places-kit.js';

const HINOKI = '#d8b482',
  HINOKI_L = '#b8905c',
  HINOKI_R = '#8c6a3e',
  VERM = '#c8322b',
  BARK_F = '#6e4e35',
  BARK_B = '#543b27',
  GOLD = '#eab308';

// 19. Watadono (渡殿) — Covered elevated cypress corridor with vermilion railings & Hiwadabuki roof
F.shindenWatadono = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 3, 2, 3, 2, false);
  // Stilt footings + elevated slatted Hinoki corridor floor
  [[0.2, 0.2], [2.65, 0.2], [0.2, 1.65], [2.65, 1.65]].forEach(([px, py]) =>
    R.box(px, py, 0.16, 0.16, 0, 4.5, '#64748b', '#475569', '#334155'),
  );
  plankDeck(R, OK, 0.05, 0.15, 2.9, 1.7, 4.2, 5.8, HINOKI, o);
  // Back vermilion railing & back columns FIRST
  R.box(0.08, 0.18, 2.84, 0.1, 10.5, 11.8, VERM, shade(VERM, -20), shade(VERM, -34));
  [0.18, 1.44, 2.7].forEach(px => R.box(px, 0.18, 0.14, 0.14, 5.8, 30.5, VERM, shade(VERM, -22)));
  // Front vermilion Kōran railing & front columns SECOND
  [0.18, 1.44, 2.7].forEach(px => R.box(px, 1.68, 0.14, 0.14, 5.8, 30.5, VERM, shade(VERM, -22)));
  R.box(0.08, 1.72, 2.84, 0.1, 10.5, 11.8, VERM, shade(VERM, -20), shade(VERM, -34));
  // Hanging bronze corridor lantern + cypress-bark Hiwadabuki pitched roof
  lantern(K, R, 1.5, 1.0, 26.5, '#fbbf24', o.night, 20);
  tileRoof(R, OK, 0, 0.02, 3.0, 1.96, 30.2, 41.2, BARK_F, BARK_B, '#3b281a', o);
};

// 20. Tsuijibei (築地塀) — Rammed-earth Heian perimeter wall with horizontal bands & tiled cap
F.shindenTsuijibei = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 3, 1, 3, 1, false);
  // Stone plinth + cream-ochre plastered earth wall with iconic 5 horizontal status stripes
  R.box(0.04, 0.24, 2.92, 0.52, 0, 4.2, '#94a3b8', '#64748b', '#475569');
  R.box(0.08, 0.28, 2.84, 0.44, 4.2, 22.5, '#efe4cc', '#dcd0b6', '#c4b69a');
  [9, 13, 17].forEach(sz => {
    OK.line(R.pt(0.1, 0.725, sz), R.pt(2.9, 0.725, sz), '#b59f7a', 1.0);
  });
  // Pitched dark-slate Kawara tile coping roof
  tileRoof(R, OK, 0, 0.12, 3.0, 0.76, 22.2, 29.2, '#3b4252', '#2e3440', '#1e293b', o);
};

// 21. Taikobashi (太鼓橋) — Arched vermilion drum bridge with golden Giboshi finials
F.shindenTaikobashi = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 3, 2, 3, 2, false);
  // 5 arched wooden deck segments rising in the center
  const zs = [2.0, 6.2, 9.2, 6.2, 2.0];
  zs.forEach((z, i) => {
    const x0 = 0.08 + i * 0.57;
    R.box(x0, 0.22, 0.58, 1.56, Math.max(0, z - 2.2), z, snowCap(o, HINOKI), HINOKI_L, HINOKI_R);
  });
  // Back arched vermilion railing + Giboshi gold post caps FIRST
  const railPts = y => [0.16, 0.85, 1.5, 2.15, 2.84].map((x, i) => R.pt(x, y, zs[i] + 7.5));
  const backR = railPts(0.26);
  for (let i = 0; i < 4; i++) OK.line(backR[i], backR[i + 1], VERM, 2.4);
  [0.16, 1.5, 2.84].forEach((px, i) => {
    const zTop = zs[i * 2] + 9.2;
    R.box(px - 0.06, 0.22, 0.12, 0.12, zs[i * 2], zTop, VERM);
    const [gx, gy] = R.pt(px, 0.28, zTop + 1.0);
    K.ell(gx, gy, 2.2, 2.2, GOLD);
  });
  // Front arched vermilion railing + Giboshi caps LAST
  const frontR = railPts(1.74);
  for (let i = 0; i < 4; i++) OK.line(frontR[i], frontR[i + 1], VERM, 2.4);
  [0.16, 1.5, 2.84].forEach((px, i) => {
    const zTop = zs[i * 2] + 9.2;
    R.box(px - 0.06, 1.66, 0.12, 0.12, zs[i * 2], zTop, VERM);
    const [gx, gy] = R.pt(px, 1.72, zTop + 1.0);
    K.ell(gx, gy, 2.2, 2.2, GOLD);
  });
};

// 22. Yarimizu (遣水) — Meandering stone-lined Heian garden stream with animated ripples
F.shindenYarimizu = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 3, 2, 3, 2, false);
  // Pebble bed & curved turquoise stream channel
  R.poly(
    [[0.06, 0.35, 0.4], [1.5, 0.18, 0.4], [2.94, 0.55, 0.4], [2.94, 1.68, 0.4], [1.5, 1.38, 0.4], [0.06, 1.55, 0.4]],
    o.snow > 0.45 ? '#bae6fd' : '#38bdf8',
  );
  // Animated flowing water ripple dashes + drifting seasonal petal/leaf
  const sh = ((t || 0) * 1.4) % 1.0;
  for (let i = 0; i < 3; i++) {
    const rx = 0.28 + ((i * 0.85 + sh * 0.85) % 2.3);
    const ry = 0.92 + Math.sin(rx * 2.2) * 0.16;
    OK.line(R.pt(rx, ry, 0.55), R.pt(rx + 0.32, ry + 0.04, 0.55), 'rgba(255,255,255,0.62)', 1.3);
  }
  const lx = 0.4 + sh * 2.1;
  const [px, py] = R.pt(lx, 0.95 + Math.sin(lx * 2.2) * 0.16, 0.65);
  const pc = o.season === 'autumn' ? '#dc2626' : o.season === 'winter' ? '#e2e8f0' : '#f9a8d4';
  K.ell(px, py, 2.2, 1.5, pc);
  // Natural mossy stream-bank stones along back & front edges
  [[0.35, 0.18, 3.2], [1.65, 0.1, 4.0], [2.55, 0.32, 3.4], [0.55, 1.55, 3.0], [2.15, 1.52, 3.6]].forEach(
    ([sx, sy, sz]) => R.box(sx, sy, 0.42, 0.34, 0, sz, snowCap(o, '#78716c'), '#57534e', '#44403c'),
  );
};

// 23. Karesansui / Shirasu (白砂・枯山水) — 3x3 raked white Zen gravel courtyard with standing stones
F.shindenKaresansui = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, 's', 3, 3, 3, 3, false);
  // Stone timber curb + raked white Shirasu gravel bed
  R.box(0.02, 0.02, 2.96, 2.96, 0, 0.9, '#94a3b8', '#64748b', '#475569');
  R.box(0.12, 0.12, 2.76, 2.76, 0.8, 1.05, o.snow > 0.45 ? '#eef4fb' : '#edeae2');
  // Fine horizontal raked wave lines across the gravel
  for (let gy = 0.38; gy < 2.75; gy += 0.28) {
    OK.line(R.pt(0.2, gy, 1.12), R.pt(2.8, gy, 1.12), '#cfc9bc', 0.9);
  }
  // Concentric ripple rings around the central triad of mossy Zen boulders
  const [cx, cy] = R.pt(1.5, 1.45, 1.15);
  K.ell(cx, cy, 18, 9.5, 'rgba(180,174,160,0.45)');
  K.ell(cx, cy, 13, 6.8, '#edeae2');
  // 3 Triad Zen stones (back-to-front)
  R.box(1.15, 1.05, 0.56, 0.46, 1.0, 8.2, snowCap(o, '#64748b'), '#475569', '#334155');
  R.box(1.68, 1.38, 0.42, 0.38, 1.0, 5.2, snowCap(o, '#78716c'), '#57534e', '#44403c');
  R.box(0.95, 1.58, 0.36, 0.32, 1.0, 4.0, snowCap(o, '#78716c'), '#57534e', '#44403c');
};

registerPlace('shinden.watadono', F.shindenWatadono, true);
registerPlace('shinden.tsuijibei', F.shindenTsuijibei, true);
registerPlace('shinden.taikobashi', F.shindenTaikobashi, true);
registerPlace('shinden.yarimizu', F.shindenYarimizu, true);
registerPlace('shinden.karesansui', F.shindenKaresansui, false);
