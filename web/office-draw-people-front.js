// Front-facing seated people & 4-direction fishing rod rendering (split out of web/office-draw-people.js).
import { WATER_Z } from './island-land.js';

// 4-direction fishing rod, line, water ripple and bobber.
// Reads `[dx, dy] = a.fishDir || [1, 0]` and projects hand, rod tip and bobber via `P(x, y, z)` so the line and
// bobber land in the water on all 4 lake shores (+x SE, +y SW, -x NW, -y NE) without canvas mirroring.
export function drawRod4(ctx, a, t, P, calm = false) {
  const dir = a.fishDir || [1, 0],
    dx = dir[0],
    dy = dir[1],
    nib = !calm && t % 7 < 0.6;
  const h = P(a.x + dx * 0.25, a.y + dy * 0.25, 9),
    hx = Math.round(h[0]),
    hy = Math.round(h[1]);
  const tip = P(a.x + dx * 1.0, a.y + dy * 1.0, 26 - (nib ? 2 : 0)),
    tx = Math.round(tip[0]),
    ty = Math.round(tip[1]);
  const b = P(a.x + dx * 1.5, a.y + dy * 1.5, WATER_Z),
    bx = Math.round(b[0]),
    bob = Math.round(b[1]) + (calm ? 0 : nib ? 1 : Math.round(Math.sin(t * 2.2) * 0.6));

  ctx.fillStyle = '#6b4a2b';
  for (let k = 0; k <= 12; k++) {
    const rx = hx + Math.round(((tx - hx) * k) / 12),
      ry = hy + Math.round(((ty - hy) * k) / 12);
    ctx.fillRect(rx, ry, 1, 1);
  }
  ctx.strokeStyle = 'rgba(232,238,245,0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tx + 0.5, ty + 0.5);
  ctx.quadraticCurveTo((tx + bx) / 2 + 1, Math.min(ty, bob) + 6, bx + 0.5, bob - 1);
  ctx.stroke();
  if (!calm) {
    const p = (t * 0.45) % 1;
    ctx.globalAlpha = 0.45 * (1 - p);
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(bx + 0.5, bob + 1, 2 + p * 5, 1 + p * 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#e5484d';
  ctx.fillRect(bx - 1, bob - 1, 2, 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx - 1, bob, 2, 1);
}
