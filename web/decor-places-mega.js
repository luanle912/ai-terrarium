// Places Wave 1 v2 — Mega Ferris Fairground (9x9, z=88) & Classical Observatory Dome (8x8, z=74).
// Scaled to 21z standing Agent with walkable carnival midway & stargazing terrace.
import { F, shade } from './decor-kit.js';
import { fitTurn } from './decor-room.js';
import { outdoorKit, softGlow } from './decor-garden.js';
import {
  W_T, W_L, W_R, XMAS, snowCap, paverPad, plankDeck, stripedAwning, groundPool, signText, registerPlace,
} from './decor-places-kit.js';

F.placeFerrisFair = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, 's', 9, 9, 9, 9, false);
  // Festive cobblestone fairground midway plaza (9x9)
  paverPad(R, 9, 9, '#e7decb', '#d9ceb8', '#b0a38b', o, 0.5);
  // Elevated boarding platform with safety railings & entry steps (x: 2.3..6.7, y: 1.6..4.4)
  plankDeck(R, OK, 2.35, 1.65, 4.3, 2.75, 1.4, 5.2, W_T, o);
  R.box(3.8, 4.4, 1.4, 0.55, 1.4, 3.4, W_L, W_R, '#4a321d');
  // Cross-braced steel A-frame support towers for Mega Ferris Wheel (hub at z=50)
  const [hx, hy] = R.pt(4.5, 3.0, 50);
  [[2.75, 1.9], [6.25, 1.9], [2.75, 4.1], [6.25, 4.1]].forEach(([lx, ly]) => {
    OK.line(R.pt(lx, ly, 5.0), [hx, hy], '#cbd5e1', 3.4);
    OK.line(R.pt(lx, ly, 5.0), [hx, hy], '#f8fafc', 1.2);
  });
  // Horizontal cross-braces on steel legs
  OK.line(R.pt(3.4, 2.4, 24), R.pt(5.6, 2.4, 24), '#94a3b8', 2.0);
  OK.line(R.pt(3.4, 3.6, 24), R.pt(5.6, 3.6, 24), '#94a3b8', 2.0);
  // Rotating 10-cabin Mega Ferris Wheel (radius 34px, peak ~86z!)
  const ang0 = (t || 0) * 0.52;
  const rad = 33.5;
  const cabCols = o.christmas
    ? XMAS
    : ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#8b5cf6', '#06b6d4', '#f97316', '#eab308', '#14b8a6'];
  const pts = [],
    inner = [];
  for (let i = 0; i < 10; i++) {
    const a = ang0 + (i * Math.PI) / 5;
    const px = hx + Math.cos(a) * rad * 0.94,
      py = hy + Math.sin(a) * rad * 0.96;
    const ix = hx + Math.cos(a) * rad * 0.62,
      iy = hy + Math.sin(a) * rad * 0.64;
    pts.push([px, py, cabCols[i % cabCols.length]]);
    inner.push([ix, iy]);
    OK.line([hx, hy], [px, py], '#e2e8f0', 1.4);
  }
  for (let i = 0; i < 10; i++) {
    OK.line(inner[i], inner[(i + 1) % 10], o.night ? '#38bdf8' : '#cbd5e1', 1.6);
    OK.line(pts[i], pts[(i + 1) % 10], o.night ? '#fde68a' : '#f8fafc', 2.6);
  }
  // 10 colorful enclosed gondolas with glowing cabin windows & roof caps
  pts.forEach(([px, py, col], i) => {
    K.rect(px - 4.2, py + 0.5, 8.4, 6.4, col);
    K.rect(px - 4.6, py - 0.5, 9.2, 1.6, shade(col, -24));
    K.rect(px - 3.0, py + 1.8, 6.0, 2.8, o.night ? '#fef9c3' : '#e0f2fe');
    if (o.night && i % 2 === 0) softGlow(K, px, py + 2.5, 20, col, 0.36);
  });
  // Glowing golden central star hub
  K.ell(hx, hy, 5.8, 5.8, '#f59e0b');
  K.ell(hx, hy, 3.0, 3.0, '#fef08a');
  if (o.night) softGlow(K, hx, hy, 38, '#ffd166', 0.36);
  // Ornate Striped Ticket Booth (front-left) + Carnival Prize Stall (front-right)
  const booth = (x, y, c1, c2, label) => {
    R.box(x, y, 2.35, 1.8, 1.4, 21.5, '#fef3c7', '#fde68a', '#f59e0b');
    R.box(x - 0.06, y + 1.65, 2.47, 0.32, 10.5, 11.8, W_T, W_L, W_R);
    R.faceL(x + 0.36, x + 1.98, y + 1.82, 11.8, 19.2, o.night ? '#fef08a' : '#1e293b');
    stripedAwning(R, x - 0.14, y - 0.12, 2.64, 2.15, 26.8, 21.8, 6, c1, c2, o);
    R.box(x + 0.38, y + 1.72, 1.6, 0.18, 22.8, 26.8, '#1e293b', '#0f172a', '#020617');
    signText(K, R, x + 1.18, y + 1.92, 25.0, label, '#fef08a');
  };
  booth(0.55, 6.25, '#ef4444', '#ffffff', 'TICKET');
  booth(6.05, 6.25, '#3b82f6', '#fef08a', 'PRIZE');
  // Festive bunting flags & warm fairy lights spanning the midway entrance
  OK.line(R.pt(2.9, 6.8, 23.5), R.pt(6.05, 6.8, 23.5), '#334155', 1.2);
  [3.4, 3.95, 4.5, 5.05, 5.55].forEach((bx, i) => {
    const [fx, fy] = R.pt(bx, 6.8, 22.4 - (i === 2 ? 1.4 : i === 1 || i === 3 ? 0.7 : 0));
    K.rect(fx - 1.8, fy, 3.6, 3.6, XMAS[i % 4]);
    if (o.night && i % 2 === 0) softGlow(K, fx, fy + 1, 16, XMAS[i % 4], 0.32);
  });
  if (o.night) groundPool(K, R, 4.5, 6.8, 48, 22, '#ffd166', 0.22);
};

F.placeObservatory = (K, t, o) => {
  o = o || {};
  const OK = outdoorKit(K, o);
  const R = fitTurn(OK, 's', 8, 8, 8, 8, false);
  // Elevated octagonal stone astronomy plaza (8x8) + grand curved entry steps
  paverPad(R, 8, 8, '#cbd5e1', '#b6c2d1', '#64748b', o, 0.5);
  R.box(0.8, 0.8, 6.4, 6.4, 1.4, 5.2, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.box(2.85, 7.15, 2.3, 0.72, 1.4, 3.8, '#f1f5f9', '#cbd5e1', '#94a3b8');
  // Classical cylindrical/octagonal stone observatory rotunda (z=5.2..42.5)
  R.box(1.55, 1.55, 4.9, 4.9, 5.2, 41.8, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.box(1.25, 2.15, 5.5, 3.7, 5.2, 41.8, '#e2e8f0', '#cbd5e1', '#94a3b8');
  R.box(2.15, 1.25, 3.7, 5.5, 5.2, 41.8, '#e2e8f0', '#cbd5e1', '#94a3b8');
  // Ashlar stone course lines & corbelled observation balcony gallery (z=40..43.8)
  [14, 24, 34].forEach(cz => {
    OK.line(R.pt(2.15, 6.76, cz), R.pt(5.85, 6.76, cz), '#94a3b8', 0.9);
  });
  R.box(1.1, 1.1, 5.8, 5.8, 40.2, 43.8, '#475569', '#334155', '#1e293b');
  // Recessed arched bronze doorway (z=5.2..26.5) + warm lantern glow
  R.faceL(3.3, 4.7, 6.76, 5.2, 26.5, '#334155');
  R.faceL(3.48, 4.52, 6.78, 6.8, 25.0, o.night ? '#fbbf24' : '#1e293b');
  // Tall arched astronomy windows with mullions & red night-vision illumination
  [2.3, 5.15].forEach(wx => {
    R.faceL(wx, wx + 0.55, 6.76, 20.5, 33.5, '#334155');
    R.faceL(wx + 0.08, wx + 0.47, 6.78, 21.5, 32.5, o.night ? '#f87171' : '#1e293b');
  });
  // Majestic ribbed hemispherical white metal dome (z=42..72) with curved steel collar
  const [dx, dy] = R.pt(4.0, 4.0, 47.5);
  K.ell(dx, dy + 4.5, 39, 22, '#64748b');
  K.ell(dx, dy, 38, 28, snowCap(o, '#f8fafc'));
  K.ell(dx - 5, dy - 6, 28, 20, '#ffffff');
  // Subtle dome rib seams
  OK.line([dx - 24, dy + 12], [dx - 6, dy - 26], '#cbd5e1', 1.2);
  OK.line([dx - 10, dy + 18], [dx, dy - 27], '#cbd5e1', 1.2);
  // Open dark viewing slit revealing gleaming brass refractor telescope aimed at the sky
  K.poly([[dx - 2, dy - 26], [dx + 12, dy - 23], [dx + 20, dy + 4], [dx + 6, dy + 7]], '#0f172a');
  OK.line([dx + 6, dy - 8], [dx + 32, dy - 29], '#b45309', 6.4);
  OK.line([dx + 8, dy - 9.5], [dx + 32, dy - 29], '#fbbf24', 3.0);
  K.ell(dx + 32, dy - 29, 3.8, 3.8, '#38bdf8');
  // Courtyard brass armillary sphere (front-right) + stargazer wooden bench (front-left)
  R.box(6.25, 6.25, 0.65, 0.65, 5.2, 10.5, '#94a3b8', '#64748b', '#475569');
  const [ax, ay] = R.pt(6.58, 6.58, 15.5);
  K.ell(ax, ay, 5.2, 5.2, '#d97706');
  K.ell(ax, ay, 3.2, 3.2, '#cbd5e1');
  R.box(1.1, 6.25, 1.35, 0.48, 5.2, 9.2, W_T, W_L, W_R);
  // Warm gold doorway glow + red astronomy slit glow at night
  if (o.night) {
    const [gx, gy] = R.pt(4.0, 6.85, 16);
    softGlow(K, gx, gy, 32, '#fbbf24', 0.36);
    softGlow(K, dx + 8, dy - 8, 28, '#f87171', 0.32);
    groundPool(K, R, 4.0, 7.3, 34, 15, '#ffd166', 0.24);
  }
};

registerPlace('place.ferris-fair', F.placeFerrisFair, false);
registerPlace('place.observatory', F.placeObservatory, false);
