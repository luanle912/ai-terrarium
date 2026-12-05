// Front-facing seated people, 4-direction desk sleeper & 4-direction fishing rod (split from office-draw-people.js).
import { WATER_Z } from './island-land.js';
import { LOOK, PERSON } from './office-people.js';
import { XMAS, lookUnder, shirtOf } from './office-people-xmas.js';
import { shade } from './office-util.js';
import { litX, litY, rotKit } from './rot-kit.js';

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

// Status icon bubble above a seated agent's head (shared layout with back-facing seated agents).
function drawSeatIcon(R, skey, sx, sy, t) {
  const ix = sx + 4,
    iy = sy - 34;
  const badge = (bg, pat) => {
    R(ix - 1, iy - 1, 7, 7, bg);
    R(ix + 1, iy + 6, 3, 1, bg);
    R(ix + 2, iy + 7, 1, 1, bg);
    pat.forEach((row, ry) =>
      [...row].forEach((ch, rx) => {
        if (ch === '#') R(ix + rx, iy + ry, 1, 1, '#ffffff');
      }),
    );
  };
  if (skey === 'thinking') {
    R(ix - 4, iy + 1, 13, 7, '#ffffff');
    R(ix - 5, iy + 2, 15, 5, '#ffffff');
    R(ix - 2, iy + 9, 2, 2, '#ffffff');
    R(ix - 4, iy + 12, 1, 1, '#ffffff');
    const n = Math.floor(t * 3) % 4;
    for (let k = 0; k < 3; k++) R(ix - 1 + k * 4, iy + 4, 2, 2, k < n ? '#8e4ec6' : '#d6c7ea');
  } else if (skey === 'permission' && Math.floor(t * 3) % 2)
    badge('#f5a524', ['..#..', '..#..', '..#..', '.....', '..#..']);
  else if (skey === 'error') badge('#e5484d', ['#...#', '.#.#.', '..#..', '.#.#.', '#...#']);
  else if (skey === 'done') {
    badge('#46a758', ['....#', '...#.', '#.#..', '.#...', '.....']);
    const cc = ['#e5484d', '#ffd166', '#46a758', '#3e8ed0', '#e93d82'];
    for (let k = 0; k < 12; k++) {
      const p = (t * 0.6 + k * 0.083) % 1;
      R(sx - 18 + ((k * 11) % 36), sy - 34 + p * 36, 1 + (k % 2), 1, cc[k % 5]);
    }
  } else if (skey === 'subagent') {
    const r = Math.floor(t * 1.2) % 4;
    badge('#c9a227', ['#####', '.###.', '..#..', '.###.', '#####']);
    if (r === 1 || r === 3) R(ix + 2, iy + 2, 1, 1, '#ffd166');
  }
}

// Front-facing seated agent pose for desks at r = 1 (facing SE +x) and r = 2 (facing SW +y).
// Drawn BEFORE the desk and monitor back housing so the desk naturally occludes the waist and typing forearms.
// (its R is one for every call, on the canvas the call sets: a frame makes no closure for it, spec §5)
let RC = null;
const R = (x, y, w, h, col) => {
  RC.fillStyle = col;
  RC.fillRect(Math.round(x), Math.round(y), w, h);
};
export function drawSeatedFront(ctx, a, t, P, theme, o = null) {
  RC = ctx;
  const pt = P(a.x, a.y, 11.5);
  let sx = Math.round(pt[0]),
    sy = Math.round(pt[1]);
  const st = a.status || 'working';
  const skey =
    st === 'working' && a.tool && a.tool[0] === 'Bash'
      ? 'terminal'
      : st === 'talking'
        ? 'visitor'
        : st === 'waiting'
          ? 'subagent'
          : st;
  if (skey === 'reading') sy += 1;
  if (skey === 'thinking' || skey === 'terminal') sy -= 1;
  if (skey === 'error') sx += Math.floor(t * 16) % 2 ? 1 : -1;

  const sh = shirtOf(a),
    shD = shade(sh, -30),
    shL = shade(sh, 30),
    sk = a.skin,
    skD = shade(sk, -25),
    L = lookUnder(LOOK(a), o),
    ph = Math.floor(t * 8) % 2,
    id = a.id || 0;

  // Front torso
  R(sx - 5, sy - 11, 10, 11, sh);
  R(sx + 2, sy - 11, 3, 11, shD);
  R(sx - 5, sy - 11, 1, 11, shL);
  const slv = o && o.top ? XMAS.top(R, o, sx, sy, true) : PERSON.top(R, L, sx, sy, sh, sk, skD, true),
    slvD = shade(slv, -30);
  // Neck & scarf
  R(sx - 1, sy - 13, 3, 2, skD);
  if (o) XMAS.scarf(R, o, sx, sy - 13, 8);

  // Front head, hair & face
  const hy = sy - 19 + (skey === 'reading' ? 1 : 0);
  R(sx - 3, hy, 6, 6, sk);
  R(sx + 2, hy, 1, 6, skD);
  PERSON.hairFront(R, L, sx, hy, sh);
  const blink = (t + id * 0.71) % 3.2 < 0.12,
    yawn = skey === 'idle' && (t + id * 0.5) % 6 < 1.1,
    talk = yawn || skey === 'visitor' || (skey === 'error' && Math.floor(t * 6) % 2);
  PERSON.face(R, L, sx, hy, sk, skD, blink || skey === 'thinking', talk, a.acc === 'glasses');
  if (a.acc === 'headset') {
    R(sx - 3, hy - 2, 6, 1, '#1a1a1a');
    R(sx - 4, hy + 1, 1, 3, '#1a1a1a');
    R(sx + 3, hy + 1, 1, 3, '#1a1a1a');
  }
  if (o) XMAS.hatEvent(R, o, sx, hy, 6);
  else if (a.parent) {
    R(sx - 3, hy - 2, 6, 2, '#ffd166');
    R(sx, hy - 5, 1, 3, '#ffd166');
    R(sx - 1, hy - 6, 3, 1, '#ffffff');
  }

  // Arms forward toward desk/keyboard (or status gestures)
  if (skey === 'working' || skey === 'reading' || skey === 'terminal') {
    R(sx - 6, sy - 10, 2, 5, slv);
    R(sx + 4, sy - 10, 2, 5, slvD);
    R(sx - 5, sy - 5, 3, 2, slv);
    R(sx + 2, sy - 5, 3, 2, slvD);
    R(sx - 3, sy - 4 + (skey === 'working' ? ph : 0), 2, 2, sk);
    R(sx + 1, sy - 4 + (skey === 'working' ? 1 - ph : 0), 2, 2, sk);
    if (skey === 'terminal') {
      const up = Math.floor(t * 0.6) % 3 === 0;
      R(sx - 7, sy - (up ? 15 : 12), 3, 4, '#c0392b');
      R(sx - 8, sy - (up ? 14 : 11), 1, 2, '#c0392b');
    }
  } else if (skey === 'thinking') {
    R(sx - 6, sy - 10, 2, 5, slv);
    R(sx + 4, sy - 14, 2, 5, slvD);
    R(sx + 1, hy + 5, 3, 2, sk);
  } else if (skey === 'permission') {
    const w = Math.floor(t * 3) % 2;
    R(sx - 6, sy - 10, 2, 5, slv);
    R(sx + 4, sy - 20 - w, 2, 10 + w, slv);
    R(sx + 4, sy - 22 - w, 2, 2, sk);
  } else if (skey === 'error') {
    R(sx - 7, sy - 17, 2, 7, slv);
    R(sx + 5, sy - 17, 2, 7, slvD);
    R(sx - 5, hy + 1, 2, 3, sk);
    R(sx + 3, hy + 1, 2, 3, sk);
    for (let k = 0; k < 3; k++) {
      const p = (t * 0.8 + k * 0.33) % 1;
      ctx.globalAlpha = 0.6 * (1 - p);
      R(sx - 2 + k * 2 + Math.round(Math.sin(p * 7) * 1.5), sy - 23 - p * 9, 2, 2, '#aab2c5');
      ctx.globalAlpha = 1;
    }
  } else if (skey === 'done') {
    const b = Math.floor(t * 4) % 2;
    R(sx - 7, sy - 21 - b, 2, 11, slv);
    R(sx + 5, sy - 21 - b, 2, 11, slvD);
    R(sx - 8, sy - 23 - b, 2, 2, sk);
    R(sx + 6, sy - 23 - b, 2, 2, sk);
  } else if (skey === 'visitor') {
    const g = Math.floor(t * 2) % 2;
    R(sx - 6, sy - 10, 2, 5, slv);
    R(sx + 4, sy - 11 - g, 3, 3, slvD);
    R(sx + 7, sy - 12 - g, 2, 2, sk);
  } else {
    R(sx - 6, sy - 10, 2, 5, slvD);
    R(sx + 4, sy - 10, 2, 5, slvD);
    if (yawn) R(sx - 1, hy + 5, 2, 2, sk);
  }
  if (theme && theme.stroke) {
    ctx.strokeStyle = '#33415c';
    ctx.strokeRect(sx - 5.5, hy - 1.5, 11, 19);
  }
  drawSeatIcon(R, skey, sx, sy, t);
}

// 4-direction desk sleeper using rotKit(K, 2, 2, r). At r = 0, executes the exact calls of the original drawSleeper.
export function drawSleeperRot(K, a, t, r = 0, th = null, o = null) {
  const rk = rotKit(K, 2, 2, r),
    { P, poly, box, faceL, faceR, faceBack, faceLeft } = rk,
    stroke = !!(th && th.stroke),
    br = Math.sin(t * 2.2 + (a.id || 0)) * 0.4;

  // Floor mat + woven stripes + visible front/side edges
  poly([P(0.08, 0.3, 0.5), P(1.32, 0.3, 0.5), P(1.32, 1.12, 0.5), P(0.08, 1.12, 0.5)], stroke ? '#ffffff' : '#d9c27a');
  const stripe = stroke ? '#dfe5ef' : '#b89f5a';
  for (let k = 1; k < 8; k++)
    poly(
      [
        P(0.08, 0.3 + k * 0.1, 0.5),
        P(1.32, 0.3 + k * 0.1, 0.5),
        P(1.32, 0.31 + k * 0.1, 0.5),
        P(0.08, 0.31 + k * 0.1, 0.5),
      ],
      stripe,
      null,
    );
  const edge = stroke ? '#c9d3e3' : '#a68b45';
  if (r === 0) {
    poly([P(0.08, 1.12, 0.5), P(1.32, 1.12, 0.5), P(1.32, 1.12, 0), P(0.08, 1.12, 0)], edge, null);
  } else {
    // (its edges lit by the plane each lands on, SW the edge, SE a shade under: spec §1)
    const edgeD = shade(edge, -16);
    faceL(0.08, 1.32, 1.12, 0, 0.5, litY(rk, edge, edgeD));
    faceBack(0.08, 1.32, 0.3, 0, 0.5, litY(rk, edge, edgeD));
    faceR(1.32, 0.3, 1.12, 0, 0.5, litX(rk, edge, edgeD));
    faceLeft(0.08, 0.3, 1.12, 0, 0.5, litX(rk, edge, edgeD));
  }

  const head = () => {
    box(0.14, 0.42, 0.26, 0.4, 0.5, 2.5, '#f6f4ee');
    box(0.2, 0.5, 0.2, 0.24, 2.5, 6, a.skin);
    box(0.18, 0.48, 0.12, 0.28, 2.5, 6.5, a.hair);
    const hs = LOOK(a).hairStyle;
    if (hs === 'long' || hs === 'wavy' || hs === 'bob')
      box(0.09, 0.44, 0.11, hs === 'bob' ? 0.32 : 0.38, 0.5, hs === 'bob' ? 4 : 3, a.hair);
    else if (hs === 'bun') box(0.12, 0.56, 0.07, 0.12, 4, 6.5, a.hair);
    else if (hs === 'ponytail') box(0.08, 0.58, 0.11, 0.08, 0.5, 2.5, shade(a.hair, -26));
    if (o) XMAS.hatSleep(box, o, 0, 0);
    else if (a.parent) box(0.18, 0.48, 0.08, 0.28, 6.5, 7, '#ffd166');
  };
  const torso = () => {
    box(0.4, 0.44, 0.34, 0.36, 0.5, 4.5 + br, shirtOf(a));
    if (o) XMAS.sleep(box, o, 0, 0, br);
  };
  const blanket = () => {
    const top = shirtOf(a),
      bl = shade(top, -50) === top ? '#5b8def' : ['#3e8ed0', '#e5484d', '#46a758', '#8e4ec6'][(a.id || 0) % 4];
    box(0.6, 0.4, 0.62, 0.44, 0.5, 4 + br * 0.6, bl);
    [0.75, 0.92, 1.09].forEach(k =>
      poly(
        [
          P(k, 0.4, 4 + br * 0.6),
          P(k + 0.05, 0.4, 4 + br * 0.6),
          P(k + 0.05, 0.84, 4 + br * 0.6),
          P(k, 0.84, 4 + br * 0.6),
        ],
        shade(bl, 40),
        null,
      ),
    );
  };
  const feet = () => {
    box(1.2, 0.5, 0.08, 0.1, 0.5, 2, '#141414');
    box(1.2, 0.66, 0.08, 0.1, 0.5, 2, '#141414');
  };

  if (rk.backX) {
    feet();
    blanket();
    torso();
    head();
  } else {
    head();
    torso();
    blanket();
    feet();
  }
}
