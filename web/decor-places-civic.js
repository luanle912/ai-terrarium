// Places Wave 1 — Cultural, Civic & Sports Mega Landmarks (5):
// amphitheater (6x6), pagoda-complex (6x7), tennis-court (8x5), ferris-fair (7x7), observatory (6x6).
import { F, shade } from './decor-kit.js';
import { fitTurn } from './decor-room.js';
import { outdoorKit, softGlow } from './decor-garden.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

const W_T = '#b68657',
  W_L = '#8f653c',
  W_R = '#6e4c2b',
  XMAS = ['#ff5a5f', '#ffd166', '#50fa7b', '#38bdf8'];

function snowCap(o, c) {
  return o.snow > 0.35 ? '#eef4fb' : c;
}
function pad(R, W, H, top, edge, o) {
  const t = o.snow > 0.45 ? '#dde6f0' : top;
  R.box(0, 0, W, H, 0, 1.5, t, shade(edge, -10), shade(edge, -24));
}

F.placeAmphitheater = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 6, 6, 6, 6, false);
  pad(R, 6, 6, '#9ca3af', '#6b7280', o);
  // Raised timber stage along back (x: 0.35..5.65, y: 0.28..2.25)
  R.box(0.35, 0.28, 5.3, 1.95, 1.5, 6.2, W_T, W_L, W_R);
  // Truss frame & cinema / live concert backdrop screen
  R.box(0.55, 0.38, 0.18, 0.18, 6.2, 34, '#334155', '#1e293b', '#0f172a');
  R.box(5.27, 0.38, 0.18, 0.18, 6.2, 34, '#334155', '#1e293b', '#0f172a');
  R.box(0.55, 0.38, 4.9, 0.2, 33, 35, '#1e293b', '#0f172a', '#020617');
  R.box(0.76, 0.42, 4.48, 0.26, 11.5, 32, '#0f172a', '#1e293b', '#020617');
  // Animated screen frames (sunset cinema / equalizer bars)
  const ph = Math.floor((t || 0) * 3);
  R.faceL(0.92, 5.08, 0.69, 12.8, 30.8, o.night ? '#1e1b4b' : '#312e81');
  for (let i = 0; i < 6; i++) {
    const h = 4 + ((ph * 3 + i * 5) % 9) * 1.4;
    const col = ['#38bdf8', '#f472b6', '#fbbf24', '#34d399', '#a78bfa', '#fb7185'][(i + ph) % 6];
    R.faceL(1.15 + i * 0.62, 1.62 + i * 0.62, 0.71, 13.5, 13.5 + h, col);
  }
  // Stage speakers, mic stand & acoustic guitar
  [0.62, 5.05].forEach(sx => R.box(sx, 1.35, 0.42, 0.45, 6.2, 13.5, '#1e293b', '#0f172a', '#020617'));
  OK.line(R.pt(2.95, 1.55, 6.2), R.pt(2.95, 1.55, 14.2), '#cbd5e1', 1.4);
  R.box(3.55, 1.42, 0.36, 0.24, 6.2, 10.5, '#d97706', '#b45309', '#92400e');
  // 2 tiered semicircular/stepped seating benches + colorful beanbags
  R.box(0.55, 3.05, 4.9, 0.68, 1.5, 5.2, '#b68657', '#8f653c', '#6e4c2b');
  R.box(0.35, 4.25, 5.3, 0.72, 1.5, 6.8, '#a8784a', '#825b35', '#634427');
  [[1.25, 5.35, '#ef4444'], [2.95, 5.4, '#38bdf8'], [4.65, 5.35, '#f59e0b']].forEach(([bx, by, col]) => {
    const [px, py] = R.pt(bx, by, 3.4);
    K.ell(px, py, 6.2, 4.2, col);
  });
  // Night projector beam & stage spotlight glow
  if (o.night) {
    const [sx, sy] = R.pt(3.0, 0.8, 22);
    softGlow(K, sx, sy, 34, '#818cf8', 0.38);
    const [p1, p2] = [R.pt(3.0, 5.1, 8), R.pt(3.0, 0.8, 22)];
    OK.line(p1, p2, 'rgba(196,181,253,0.22)', 9);
  }
};

F.placePagodaComplex = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, 's', 6, 7, 6, 7, false);
  // Flagstone temple courtyard
  pad(R, 6, 7, '#c7bfb1', '#9e9588', o);
  R.box(2.15, 0.3, 1.7, 6.4, 1.5, 1.8, o.snow > 0.45 ? '#e2e8f0' : '#d6cfc2');
  // 2-tier curved vermilion Pagoda Hall at back (x: 0.75..5.25, y: 0.35..3.45)
  R.box(0.75, 0.45, 4.5, 2.95, 1.5, 5.5, '#94a3b8', '#64748b', '#475569');
  R.box(1.05, 0.72, 3.9, 2.4, 5.5, 21.5, '#b91c1c', '#991b1b', '#7f1d1d');
  // Golden temple doorway
  R.faceL(2.45, 3.55, 3.14, 5.5, 16.5, '#1e293b');
  R.faceL(2.58, 3.42, 3.16, 6.5, 15.5, o.night ? '#fde047' : '#d97706');
  // Tier 1 curved pagoda roof (upturned eaves)
  const tierRoof = (x, y, w, h, z0, z1) => {
    const mx = x + w / 2,
      my = y + h / 2,
      rc = snowCap(o, '#334155'),
      rcL = snowCap(o, '#475569');
    R.poly([[x - 0.35, y - 0.2, z0 + 2], [x + w + 0.35, y - 0.2, z0 + 2], [mx, my, z1]], rc);
    R.poly([[x - 0.35, y + h + 0.2, z0 + 2], [x + w + 0.35, y + h + 0.2, z0 + 2], [mx, my, z1]], rcL);
    R.poly([[x + w + 0.35, y - 0.2, z0 + 2], [x + w + 0.35, y + h + 0.2, z0 + 2], [mx, my, z1]], shade(rc, -18));
    R.poly([[x - 0.35, y - 0.2, z0 + 2], [x - 0.35, y + h + 0.2, z0 + 2], [mx, my, z1]], shade(rcL, -10));
  };
  tierRoof(0.82, 0.52, 4.36, 2.8, 20.5, 30.5);
  // Tier 2 upper pavilion + curved roof + golden spire finial
  R.box(1.65, 1.15, 2.7, 1.55, 29.5, 38.5, '#dc2626', '#b91c1c', '#991b1b');
  tierRoof(1.45, 0.98, 3.1, 1.9, 37.5, 46.5);
  OK.line(R.pt(3.0, 1.93, 46.2), R.pt(3.0, 1.93, 52.8), '#fbbf24', 2.4);
  const [fx, fy] = R.pt(3.0, 1.93, 52.8);
  K.ell(fx, fy, 2.4, 2.4, '#fef08a');
  // Bronze incense burner in center courtyard with animated rising smoke
  R.box(2.68, 4.25, 0.64, 0.64, 1.5, 6.2, '#78716c', '#57534e', '#44403c');
  R.box(2.74, 4.31, 0.52, 0.52, 6.2, 8.2, '#b45309', '#92400e', '#78350f');
  const sm = (t || 0) * 1.8;
  for (let i = 0; i < 3; i++) {
    const lift = (sm + i * 0.45) % 1.3;
    const [sx, sy] = R.pt(3.0 + Math.sin(sm + i) * 0.14, 4.57, 9.2 + lift * 9.5);
    K.ell(sx, sy, 2.4 + lift, 1.8, 'rgba(226,232,240,0.52)');
  }
  // Front temple gate (Tam Quan) + twin glowing red lanterns
  [1.75, 4.05].forEach(gx => {
    R.box(gx, 6.05, 0.24, 0.24, 1.5, 17.5, '#b91c1c', '#991b1b', '#7f1d1d');
    const [lx, ly] = R.pt(gx + 0.12, 6.25, 13.5);
    K.ell(lx, ly, 2.6, 3.2, o.night ? '#ffe7a3' : '#ef4444');
    if (o.night) softGlow(K, lx, ly, 16, '#ef4444', 0.34);
  });
  R.box(1.55, 5.95, 2.95, 0.42, 17.2, 19.8, snowCap(o, '#334155'), '#1e293b', '#0f172a');
  // Courtyard flowering tree (sakura/autumn/snow)
  R.box(0.82, 4.75, 0.24, 0.24, 1.5, 13.5, '#5c3a22', '#4a2e1a', '#382112');
  const lc =
    o.season === 'spring' ? '#f9a8d4' : o.season === 'autumn' ? '#ea580c' : o.christmas ? '#ff5a5f' : '#2e8556';
  const [tx, ty] = R.pt(0.94, 4.87, 17.5);
  OK.blob(tx, ty, 10, snowCap(o, lc), 0.5);
  if (o.night) {
    const [dx, dy] = R.pt(3.0, 3.2, 12);
    softGlow(K, dx, dy, 26, '#fbbf24', 0.34);
  }
};

F.placeTennisCourt = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, o.dir === 'side' ? 'e' : 's', 8, 5, 8, 5, false);
  // Outer dark-green surround + crisp blue inner playing court
  pad(R, 8, 5, '#2d6a4f', '#1b4332', o);
  R.box(0.65, 0.55, 6.7, 3.9, 1.5, 1.75, o.snow > 0.45 ? '#cbd5e1' : '#2563eb');
  // Crisp white court lines (baselines, sidelines, doubles alleys, service boxes)
  const ln = (x0, y0, x1, y1) => OK.line(R.pt(x0, y0, 1.9), R.pt(x1, y1, 1.9), '#f8fafc', 1.3);
  ln(0.72, 0.62, 7.28, 0.62);
  ln(0.72, 4.38, 7.28, 4.38);
  ln(0.72, 0.62, 0.72, 4.38);
  ln(7.28, 0.62, 7.28, 4.38);
  ln(0.72, 1.12, 7.28, 1.12);
  ln(0.72, 3.88, 7.28, 3.88);
  ln(2.15, 1.12, 2.15, 3.88);
  ln(5.85, 1.12, 5.85, 3.88);
  ln(2.15, 2.5, 5.85, 2.5);
  // Taut center net across x = 4.0
  R.box(3.96, 0.48, 0.1, 0.1, 1.6, 8.2, '#1e293b');
  R.box(3.96, 4.42, 0.1, 0.1, 1.6, 8.2, '#1e293b');
  R.poly([[4.0, 0.52, 2.2], [4.0, 4.48, 2.2], [4.0, 4.48, 7.4], [4.0, 0.52, 7.4]], 'rgba(241,245,249,0.34)');
  OK.line(R.pt(4.0, 0.52, 7.4), R.pt(4.0, 4.48, 7.4), '#ffffff', 1.8);
  // Elevated umpire chair at back-center + 2 shaded player benches
  R.box(3.75, 0.08, 0.5, 0.36, 1.5, 12.5, '#cbd5e1', '#94a3b8', '#64748b');
  R.box(3.8, 0.1, 0.4, 0.32, 12.5, 15.2, '#1d4ed8', '#1e40af', '#1e3a8a');
  [2.1, 5.2].forEach(bx => R.box(bx, 0.12, 0.85, 0.28, 1.5, 4.4, W_T, W_L, W_R));
  // Backstop chain-link fence poles along ends + 4 tall corner floodlights
  [
    [0.12, 0.12], [7.78, 0.12], [0.12, 4.78], [7.78, 4.78],
  ].forEach(([fx, fy]) => {
    R.box(fx, fy, 0.12, 0.12, 1.5, 31.5, '#475569', '#334155', '#1e293b');
    R.box(fx - 0.08, fy - 0.06, 0.28, 0.24, 31.2, 33.4, o.night ? '#fef9c3' : '#cbd5e1', '#94a3b8', '#64748b');
    if (o.night) {
      const [lx, ly] = R.pt(fx + 0.06, fy + 0.06, 32.5);
      softGlow(K, lx, ly, 24, '#fef08a', 0.32);
    }
  });
  OK.line(R.pt(0.18, 0.18, 13), R.pt(0.18, 4.84, 13), 'rgba(203,213,225,0.45)', 1.2);
  OK.line(R.pt(7.84, 0.18, 13), R.pt(7.84, 4.84, 13), 'rgba(203,213,225,0.45)', 1.2);
};

F.placeFerrisFair = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, 's', 7, 7, 7, 7, false);
  pad(R, 7, 7, '#e2d9c8', '#c4b8a1', o);
  // A-frame steel support legs for Mega Ferris Wheel centered at (3.5, 2.35, z=36)
  const [hx, hy] = R.pt(3.5, 2.35, 36);
  [[2.35, 1.55], [4.65, 1.55], [2.35, 3.15], [4.65, 3.15]].forEach(([lx, ly]) => {
    OK.line(R.pt(lx, ly, 1.5), [hx, hy], '#cbd5e1', 2.8);
  });
  // Rotating 8-cabin Ferris wheel (animated angle from t)
  const ang0 = (t || 0) * 0.55;
  const rad = 24;
  const cabCols = o.christmas
    ? XMAS
    : ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#8b5cf6', '#06b6d4', '#f97316'];
  // Outer rim + spokes + 8 colorful hanging gondolas
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = ang0 + (i * Math.PI) / 4;
    const px = hx + Math.cos(a) * rad * 0.92;
    const py = hy + Math.sin(a) * rad * 0.96;
    pts.push([px, py, cabCols[i % cabCols.length]]);
    OK.line([hx, hy], [px, py], '#e2e8f0', 1.3);
  }
  for (let i = 0; i < 8; i++) {
    OK.line(pts[i], pts[(i + 1) % 8], o.night ? '#fde68a' : '#f8fafc', 2.2);
  }
  pts.forEach(([px, py, col], i) => {
    K.rect(px - 3.6, py + 0.5, 7.2, 5.4, col);
    K.rect(px - 2.6, py + 1.4, 5.2, 2.2, o.night ? '#fef9c3' : '#e0f2fe');
    if (o.night && i % 2 === 0) softGlow(K, px, py + 2, 16, col, 0.34);
  });
  K.ell(hx, hy, 4.2, 4.2, '#f59e0b');
  if (o.night) softGlow(K, hx, hy, 30, '#ffd166', 0.32);
  // Striped Carnival Ticket Booth (front-left) + Ring-Toss Stall (front-right)
  const booth = (x, y, c1, c2) => {
    R.box(x, y, 1.85, 1.4, 1.5, 14.5, '#fef3c7', '#fde68a', '#f59e0b');
    R.faceL(x + 0.32, x + 1.52, y + 1.42, 7.2, 12.2, o.night ? '#fef08a' : '#1e293b');
    for (let i = 0; i < 4; i++) {
      R.box(x - 0.08 + i * 0.5, y - 0.08, 0.5, 1.56, 14.5, 17.5, snowCap(o, i % 2 ? c2 : c1));
    }
  };
  booth(0.45, 5.05, '#ef4444', '#ffffff');
  booth(4.65, 5.05, '#3b82f6', '#fef08a');
  // Festive bunting flags across the midway
  OK.line(R.pt(2.3, 5.4, 15.5), R.pt(4.65, 5.4, 15.5), '#334155', 1.1);
  [2.7, 3.15, 3.6, 4.05].forEach((bx, i) => {
    const [fx, fy] = R.pt(bx, 5.4, 14.5);
    K.rect(fx - 1.5, fy, 3, 3, XMAS[i % 4]);
  });
};

F.placeObservatory = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, 's', 6, 6, 6, 6, false);
  // Elevated circular-feel stone stargazing plaza + curved entry steps
  pad(R, 6, 6, '#94a3b8', '#64748b', o);
  R.box(0.65, 0.65, 4.7, 4.7, 1.5, 4.2, '#cbd5e1', '#94a3b8', '#64748b');
  R.box(2.2, 5.25, 1.6, 0.65, 1.5, 3.4, '#e2e8f0', '#cbd5e1', '#94a3b8');
  // Octagonal / cylindrical stone observatory tower body
  R.box(1.25, 1.25, 3.5, 3.5, 4.2, 26.5, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.box(1.05, 1.65, 3.9, 2.7, 4.2, 26.5, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.box(1.65, 1.05, 2.7, 3.9, 4.2, 26.5, '#e2e8f0', '#cbd5e1', '#94a3b8');
  // Observation gallery rim + arched doorway + warm night slits
  R.box(0.92, 0.92, 4.16, 4.16, 25.5, 28.2, '#475569', '#334155', '#1e293b');
  R.faceL(2.55, 3.45, 4.96, 4.2, 13.8, '#334155');
  R.faceL(2.68, 3.32, 4.98, 5.2, 12.8, o.night ? '#fbbf24' : '#1e293b');
  [1.75, 4.15].forEach(wx => R.faceL(wx, wx + 0.35, 4.76, 17, 21.5, o.night ? '#f87171' : '#1e293b'));
  // Hemispherical white metal dome with curved silver collar, open viewing slit & brass telescope
  const [dx, dy] = R.pt(3.0, 3.0, 31.5);
  K.ell(dx, dy + 3, 29, 17, '#64748b');
  K.ell(dx, dy, 28, 21, snowCap(o, '#f8fafc'));
  K.ell(dx - 3, dy - 4, 21, 15, '#ffffff');
  // Open dark viewing slit on dome
  K.poly([[dx - 2, dy - 19], [dx + 9, dy - 17], [dx + 15, dy + 2], [dx + 4, dy + 4]], '#0f172a');
  // Brass refractor telescope emerging from slit
  OK.line([dx + 4, dy - 6], [dx + 23, dy - 21], '#d97706', 4.8);
  OK.line([dx + 6, dy - 7.5], [dx + 23, dy - 21], '#fbbf24', 2.2);
  K.ell(dx + 23, dy - 21, 2.8, 2.8, '#38bdf8');
  // Stargazing deck bench + night red/gold astronomy lighting
  R.box(0.85, 4.55, 1.05, 0.42, 4.2, 6.8, W_T, W_L, W_R);
  if (o.night) {
    const [gx, gy] = R.pt(3.0, 5.0, 10);
    softGlow(K, gx, gy, 24, '#fbbf24', 0.34);
    softGlow(K, dx + 5, dy - 6, 22, '#f87171', 0.3);
  }
};

const PC_O = { night: false, snow: 0, season: 'summer', christmas: false, dir: 'front', C: null };
const setPC = (K, st) => {
  PC_O.night = Light.night(st.df);
  PC_O.snow = st.snow || 0;
  PC_O.season = (st.look && st.look.season) || 'summer';
  PC_O.christmas = !!(
    st.look &&
    ((st.look.event && st.look.event.key === 'christmas') || (st.look.extras && st.look.extras.size > 0))
  );
  PC_O.C = K.C || null;
};
const regPC1 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    setPC(K, st);
    fn(K.kit, t, PC_O);
  });
const regPC2 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    PC_O.dir = ItemPaint.rotOf(inst, Catalog.get(id)) & 1 ? 'side' : 'front';
    setPC(K, st);
    fn(K.kit, t, PC_O);
  });

[
  ['place.pagoda-complex', F.placePagodaComplex],
  ['place.ferris-fair', F.placeFerrisFair],
  ['place.observatory', F.placeObservatory],
].forEach(([id, fn]) => regPC1(id, fn));
[
  ['place.amphitheater', F.placeAmphitheater],
  ['place.tennis-court', F.placeTennisCourt],
].forEach(([id, fn]) => regPC2(id, fn));
