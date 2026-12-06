// Wall pieces of the office: windows, clock, EXIT sign, posters, doors and the rug, registered into F.
import { F, mix, mount, text3, wallPen } from './decor-kit.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { rotKit } from './rot-kit.js';
import { Light } from './light.js';
import { OFFICE_PLACES } from './office-places.js';
import { ART } from './mount-side.js';
// Where the wall decor's art starts and ends (web/mount-side.js ART): its poster's mount at DECOR[0] + its pen's 2 px,
// its EXIT sign's 27 px ending at DECOR[1]; the EXIT door's leaf and mat from LEAF[0] to LEAF[1] past its kit (its
// point OFFICE_PLACES.exitLeaf along, the leaf centred on it).
const DECOR = ART['wall.decor'].slice(1),
  LEAF = ART['door.exit'].slice(1).map(v => OFFICE_PLACES.exitLeaf + v);
// The pane, 38 × 36: its sky, what is out there (the sun and the clouds; the moon, the stars, the town and its lit
// windows), the blinds, the frame's bars and the glare. part (GĐ4b Task 9, M2: the large island's images,
// web/shell-paint.js): 0 all of it; 1 what stands still behind (the sky, the sun, the moon, the town); 2 only what
// moves (the clouds; the stars and the lit windows: a few dozen pixels, none under a thing of part 1); 3 what stands
// still over it (the blinds, the bars, the glare). Parts 1, 2, 3 in turn draw what 0 draws
// (tests/window-west.test.mjs).
export function windowDraw(g, night, t, part = 0) {
  const back = part === 0 || part === 1,
    live = part === 0 || part === 2,
    front = part === 0 || part === 3;
  if (back) {
    g.fillStyle = night ? '#3d4970' : '#f6f4ee';
    g.fillRect(0, 0, 38, 36);
    g.fillStyle = night ? '#2b3452' : '#d9cfbd';
    g.fillRect(0, 34, 38, 2);
    for (let y = 2; y < 32; y++) {
      g.fillStyle = night ? mix('#0c1a33', '#24477a', y / 32) : mix('#7cc4ff', '#d6efff', y / 32);
      g.fillRect(2, y, 34, 1);
    }
  }
  if (night) {
    if (live)
      [
        [6, 8],
        [14, 5],
        [28, 10],
        [22, 16],
        [9, 20],
        [31, 24],
      ].forEach(([x, y], k) => {
        g.fillStyle = (Math.floor(t * 1.3) + k) % 4 ? '#cfe3ff' : '#4a6fa8';
        g.fillRect(x, y, 1, 1);
      });
    if (back) {
      g.fillStyle = '#f3f0d0';
      g.fillRect(26, 4, 5, 5);
      g.fillStyle = mix('#0c1a33', '#24477a', 0.15);
      g.fillRect(28, 4, 3, 3);
      g.fillStyle = '#16294a';
      [
        [2, 28, 7, 4],
        [9, 25, 6, 7],
        [15, 27, 8, 5],
        [23, 24, 6, 8],
        [29, 26, 7, 6],
      ].forEach(r => g.fillRect(...r));
    }
    if (live) {
      g.fillStyle = '#ffd166';
      [
        [11, 27],
        [17, 29],
        [25, 26],
        [31, 28],
        [5, 30],
      ].forEach(([x, y], k) => {
        if ((Math.floor(t * 0.5) + k) % 5) g.fillRect(x, y, 1, 1);
      });
    }
  } else {
    if (back) {
      g.fillStyle = '#fff3b0';
      g.fillRect(6, 6, 5, 5);
      g.fillStyle = '#ffe066';
      g.fillRect(7, 7, 3, 3);
    }
    if (live) {
      const off = Math.floor((t * 3) % 44) - 8;
      g.fillStyle = '#ffffff';
      g.fillRect(off, 14, 9, 2);
      g.fillRect(off + 2, 12, 5, 2);
      g.fillRect(off + 16, 22, 7, 2);
      g.fillRect(off + 18, 20, 3, 2);
    }
  }
  if (!front) return;
  g.fillStyle = night ? '#4a5780' : '#ffffff';
  for (let y = 2; y < 12; y += 2) {
    g.fillRect(2, y, 34, 1);
  }
  g.fillStyle = night ? '#2b3452' : '#d9cfbd';
  g.fillRect(2, 12, 34, 1);
  g.fillRect(30, 12, 1, 7);
  g.fillStyle = '#ffd166';
  g.fillRect(29, 19, 3, 2);
  g.fillStyle = night ? '#3d4970' : '#f6f4ee';
  g.fillRect(18, 2, 2, 30);
  g.fillRect(2, 20, 34, 2);
  g.fillStyle = 'rgba(255,255,255,0.18)';
  for (let k = 0; k < 7; k++) g.fillRect(5 + k, 30 - k * 2, 2, 2);
}
export function clockDraw(g) {
  for (let y = 0; y < 15; y++)
    for (let x = 0; x < 15; x++) {
      const d = Math.hypot(x - 7, y - 7);
      if (d <= 7.4) {
        g.fillStyle = d > 6.2 ? '#2d3142' : '#f6f4ee';
        g.fillRect(x, y, 1, 1);
      }
    }
  g.fillStyle = '#8b93a7';
  [
    [7, 2],
    [12, 7],
    [7, 12],
    [2, 7],
  ].forEach(([x, y]) => g.fillRect(x, y, 1, 1));
  const d = new Date(),
    mA = (d.getMinutes() / 60) * Math.PI * 2 - Math.PI / 2,
    hA = (((d.getHours() % 12) + d.getMinutes() / 60) / 12) * Math.PI * 2 - Math.PI / 2,
    sA = (d.getSeconds() / 60) * Math.PI * 2 - Math.PI / 2;
  for (let r = 0; r < 5; r += 0.5) {
    g.fillStyle = '#2d3142';
    g.fillRect(Math.round(7 + Math.cos(mA) * r), Math.round(7 + Math.sin(mA) * r), 1, 1);
    if (r < 3.5) g.fillRect(Math.round(7 + Math.cos(hA) * r), Math.round(7 + Math.sin(hA) * r), 1, 1);
    g.fillStyle = '#e5484d';
    g.fillRect(Math.round(7 + Math.cos(sA) * r), Math.round(7 + Math.sin(sA) * r), 1, 1);
  }
}
export function exitDraw(g, t) {
  g.fillStyle = '#14532d';
  g.fillRect(0, 0, 27, 11);
  g.fillStyle = '#1f8a4c';
  g.fillRect(1, 1, 25, 9);
  text3(g, 'EXIT', 4, 3, '#ffffff');
  g.fillStyle = '#ffffff';
  const f = Math.floor(t * 4) % 2;
  g.fillRect(22, 2, 2, 2);
  g.fillRect(21, 4, 3, 2);
  g.fillRect(20 + f, 6, 1, 3);
  g.fillRect(23 - f, 6, 1, 3);
}
export function posterDraw(g) {
  g.fillStyle = '#2d3142';
  g.fillRect(0, 0, 22, 28);
  g.fillStyle = '#f6f4ee';
  g.fillRect(1, 1, 20, 26);
  g.fillStyle = '#d97757';
  g.fillRect(2, 2, 18, 16);
  g.fillStyle = '#ffffff';
  g.fillRect(10, 5, 2, 8);
  g.fillRect(9, 7, 4, 5);
  g.fillRect(10, 4, 2, 1);
  g.fillStyle = '#2d3142';
  g.fillRect(10, 8, 2, 2);
  g.fillStyle = '#ffd166';
  g.fillRect(10, 13, 2, 2);
  g.fillStyle = '#ff8b3d';
  g.fillRect(10, 15, 2, 1);
  g.fillStyle = '#ffffff';
  g.fillRect(8, 11, 1, 2);
  g.fillRect(13, 11, 1, 2);
  text3(g, 'SHIP', 3, 20, '#2d3142');
  g.fillStyle = '#d97757';
  g.fillRect(19, 20, 1, 5);
}
export function doorDraw(g) {
  g.fillStyle = '#5c4330';
  g.fillRect(0, 0, 20, 42);
  g.fillStyle = '#8a5a3a';
  g.fillRect(2, 2, 16, 40);
  g.fillStyle = '#7a4f2f';
  g.fillRect(4, 24, 12, 14);
  g.fillRect(4, 4, 12, 2);
  g.fillStyle = '#9fd3ff';
  g.fillRect(5, 7, 10, 13);
  g.fillStyle = '#cfeaff';
  g.fillRect(6, 8, 2, 4);
  g.fillStyle = '#ffd166';
  g.fillRect(14, 22, 3, 2);
  g.fillStyle = '#c9a77a';
  g.fillRect(6, 21, 6, 1);
}
// Which part of a window F.window and windowLeft draw (WINDOW_PART.now, set round a call by web/shell-paint.js on the
// large island, GĐ4b Task 9, M2): 0 all of it; 1 the mount and the pane's still sky behind; 2 only what moves on the
// pane; 3 what stands still over it, the sill and the pot plant. 1, 2, 3 in turn draw what 0 draws.
export const WINDOW_PART = { now: 0 };
// the pane's parts 2 and 3 (windowDraw), drawn with the pen mount() draws it with (dir: 'back' or 'left')
const panePart = (ctx, X, Y, dir, night, t, part) =>
  windowDraw(wallPen(ctx, X + (dir === 'left' ? 2 : -2), Y + 1, dir), night, t, part);
F.window = (K, t, o) => {
  const { box, P, cyl, rect, blob } = K,
    part = WINDOW_PART.now;
  const [X, Y] = P(0.3, 0, 54);
  if (part === 0) mount(K.ctx, g => windowDraw(g, o.night, t), 38, 36, X, Y, 'back', '#1f2638');
  else if (part === 1) mount(K.ctx, g => windowDraw(g, o.night, t, 1), 38, 36, X, Y, 'back', '#1f2638');
  else panePart(K.ctx, X, Y, 'back', o.night, t, part);
  if (part === 1 || part === 2) return;
  box(0.2, 0, 2.55, 0.3, 17, 19, o.night ? '#4a5780' : '#ffffff');
  cyl(0.7, 0.15, 19, 23, 0.07, '#c46a48', '#a5573b');
  {
    const [px, py] = P(0.7, 0.15, 23);
    rect(px - 1, py - 6, 3, 6, '#3f9a5a');
    rect(px - 3, py - 4, 2, 2, '#3f9a5a');
    rect(px + 2, py - 5, 2, 2, '#3f9a5a');
  }
};
F.walldecor = (K, t) => {
  const { P, ctx } = K;
  let [X, Y] = P(DECOR[0] + 2 / 16, 0, 50);
  mount(ctx, posterDraw, 22, 28, X, Y, 'back', '#1a1c24');
  [X, Y] = P(2.0, 0, 46);
  mount(ctx, clockDraw, 15, 15, X, Y, 'back', '#1a1c24');
  [X, Y] = P(DECOR[1] - 27 / 16, 0, 54);
  mount(ctx, g => exitDraw(g, t), 27, 11, X, Y, 'back', '#0b2a17');
  const [gx, gy] = P(3.38, 0, 44);
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = '#50fa7b';
  ctx.fillRect(gx - 6, gy, 16, 10);
  ctx.globalAlpha = 1;
};
F.door = (K, t) => {
  const { P, poly, ctx } = K;
  const [X, Y] = P(0, LEAF[1], 44);
  mount(ctx, doorDraw, 20, 42, X, Y, 'left', '#3f2716');
  poly([P(0.05, LEAF[0]), P(0.95, LEAF[0]), P(0.95, LEAF[1]), P(0.05, LEAF[1])], '#9e3b2b');
  poly([P(0.12, 0.98), P(0.88, 0.98), P(0.88, 2.02), P(0.12, 2.02)], null, '#c95a43');
  const [ex, ey] = P(0, 2.3, 54);
  mount(ctx, g => exitDraw(g, t), 27, 11, ex, ey, 'left', '#0b2a17');
};
// F.window turned onto the left wall (x and y swapped): the pane mounted along y, the sill and the pot plant on it.
// The office never hangs one there; the catalogue's flipped window does.
export function windowLeft(K, t, o) {
  const { box, P, cyl, rect } = K,
    part = WINDOW_PART.now;
  const [X, Y] = P(0, 0.3 + 38 / 16, 54);
  if (part === 0) mount(K.ctx, g => windowDraw(g, o.night, t), 38, 36, X, Y, 'left', '#1f2638');
  else if (part === 1) mount(K.ctx, g => windowDraw(g, o.night, t, 1), 38, 36, X, Y, 'left', '#1f2638');
  else panePart(K.ctx, X, Y, 'left', o.night, t, part);
  if (part === 1 || part === 2) return;
  box(0, 0.2, 0.3, 2.55, 17, 19, o.night ? '#4a5780' : '#ffffff');
  cyl(0.15, 0.7, 19, 23, 0.07, '#c46a48', '#a5573b');
  const [px, py] = P(0.15, 0.7, 23);
  rect(px - 1, py - 6, 3, 6, '#3f9a5a');
  rect(px + 2, py - 4, 2, 2, '#3f9a5a');
  rect(px - 3, py - 5, 2, 2, '#3f9a5a');
}
// F.walldecor turned onto the left ('w') wall: poster (SHIP), clock and EXIT sign drawn left-to-right via 'left'
// mount (no canvas mirroring). Anchors sit at each sub-piece's screen-leftmost y so wallPen draws up-right.
export function walldecorLeft(K, t) {
  const { P, ctx } = K;
  let [X, Y] = P(0, DECOR[1], 54);
  mount(ctx, g => exitDraw(g, t), 27, 11, X, Y, 'left', '#0b2a17');
  const [gx, gy] = P(0, DECOR[1] - 13 / 16, 44);
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = '#50fa7b';
  ctx.fillRect(gx - 6, gy, 16, 10);
  ctx.globalAlpha = 1;
  [X, Y] = P(0, 2.0 + 15 / 16, 46);
  mount(ctx, clockDraw, 15, 15, X, Y, 'left', '#1a1c24');
  [X, Y] = P(0, DECOR[0] + 22 / 16, 50);
  mount(ctx, posterDraw, 22, 28, X, Y, 'left', '#1a1c24');
}
// F.door turned onto the back wall: the leaf, the mat in front of it and the EXIT sign over it, x and y swapped.
export function doorBack(K, t) {
  const { P, poly, ctx } = K;
  const [X, Y] = P(LEAF[1] - 20 / 16, 0, 44);
  mount(ctx, doorDraw, 20, 42, X, Y, 'back', '#3f2716');
  poly([P(LEAF[0], 0.05), P(LEAF[0], 0.95), P(LEAF[1], 0.95), P(LEAF[1], 0.05)], '#9e3b2b');
  poly([P(0.98, 0.12), P(0.98, 0.88), P(2.02, 0.88), P(2.02, 0.12)], null, '#c95a43');
  const [ex, ey] = P(2.3 - 27 / 16, 0, 54);
  mount(ctx, g => exitDraw(g, t), 27, 11, ex, ey, 'back', '#0b2a17');
}
// The catalogue's painters (web/item-paint.js): the window and the EXIT door as the office draws them (the pane on the
// back wall, the door on the left one), turned onto the other wall when flipped; the wall decor and the rug as /assets
// shows them, one way round.
const NIGHT_O = { night: false };
ItemPaint.register('wall.window', (K, inst, t, st) => {
  NIGHT_O.night = Light.night(st.df);
  (inst.flip ? windowLeft : F.window)(K.kit, t, NIGHT_O);
});
// The EXIT door hangs on its opening's edge (the anchor): its leaf's middle at its painted origin (web/mount-side.js
// artU: the opening's middle, GĐ5 R8 fix round 1), today's art drawn from a kit standing OFFICE_PLACES.exitLeaf cells
// further back along the wall, along y (left wall) or x.
const along = (kit, dx, dy) => ({ ...kit, P: (x, y, z) => kit.P(x + dx, y + dy, z) });
ItemPaint.register('door.exit', (K, inst, t) => {
  const d = -OFFICE_PLACES.exitLeaf;
  return inst.flip ? doorBack(along(K.kit, d, 0), t) : F.door(along(K.kit, 0, d), t);
});
ItemPaint.register('wall.decor', (K, inst, t) =>
  (inst.flip || inst.side === 'w' ? walldecorLeft : F.walldecor)(K.kit, t),
);
ItemPaint.register('rug', (K, inst, t) => F.rug(K.kit, t, ItemPaint.rotOf(inst, Catalog.get('rug'))));
F.rug = (K, t, r = 0) => {
  const R = rotKit(K, 3, 2, r & 1 ? 3 : 0),
    { poly, P } = R;
  const W = 3,
    H = 2,
    s = 0.25,
    cols = ['#3a2f55', '#5b4a8a', '#d97757', '#f2ead9'];
  for (let i = 0; i < W / s; i++)
    for (let j = 0; j < H / s; j++) {
      const x = i * s,
        y = j * s,
        edge = i === 0 || j === 0 || i === W / s - 1 || j === H / s - 1,
        in2 = i === 1 || j === 1 || i === W / s - 2 || j === H / s - 2;
      const ci = edge ? 0 : in2 ? 2 : (Math.abs(i - W / s / 2 + 0.5) + Math.abs(j - H / s / 2 + 0.5)) % 3 < 1 ? 3 : 1;
      poly([P(x, y), P(x + s, y), P(x + s, y + s), P(x, y + s)], cols[ci]);
    }
  for (let k = 0; k < 12; k++) {
    const [fx, fy] = P(k * 0.25 + 0.12, H);
    R.rect(fx, fy, 1, 2, '#f2ead9');
  }
};
export const PAINTING_STYLES = ['sunset', 'starry', 'geometric', 'botanical', 'wave', 'cat'];
const PAINTING_LAYERS = {
  sunset: [
    ['#ff9f43', 3, 3, 18, 5],
    ['#ff6b6b', 3, 8, 18, 4],
    ['#ffe066', 10, 6, 4, 4],
    ['#5f27cd', 3, 11, 9, 4],
    ['#341f97', 9, 10, 12, 5],
    ['#2e86de', 3, 15, 18, 4],
    ['#ffd166', 11, 16, 2, 1],
  ],
  starry: [
    ['#0c2461', 3, 3, 18, 16],
    ['#1e3799', 3, 9, 18, 6],
    ['#f6b93b', 16, 5, 3, 3],
    ['#0c2461', 17, 5, 2, 2],
    ['#f8efba', 6, 5, 2, 2],
    ['#f8efba', 11, 6, 2, 2],
    ['#f8efba', 8, 10, 2, 2],
    ['#f8efba', 14, 9, 2, 2],
    ['#1b1464', 5, 8, 2, 11],
    ['#0a0e29', 3, 16, 18, 3],
  ],
  geometric: [
    ['#f6f1e7', 3, 3, 18, 16],
    ['#d97757', 6, 5, 7, 7],
    ['#2d3142', 12, 10, 6, 6],
    ['#2d3142', 14, 8, 3, 2],
    ['#f5b83d', 5, 14, 14, 2],
    ['#3e8ed0', 16, 4, 2, 5],
  ],
  botanical: [
    ['#efe8d8', 3, 3, 18, 16],
    ['#c46a48', 9, 14, 6, 4],
    ['#2e8556', 11, 7, 2, 7],
    ['#2e8556', 7, 8, 4, 3],
    ['#2e8556', 13, 9, 4, 3],
    ['#46a758', 9, 5, 6, 3],
    ['#46a758', 6, 11, 3, 2],
  ],
  wave: [
    ['#dfeef5', 3, 3, 18, 16],
    ['#1b4965', 3, 13, 18, 6],
    ['#2c6e91', 5, 8, 8, 6],
    ['#2c6e91', 7, 6, 7, 3],
    ['#ffffff', 12, 6, 3, 2],
    ['#ffffff', 14, 8, 2, 2],
    ['#ffffff', 5, 14, 4, 1],
  ],
  cat: [
    ['#f7d9c4', 3, 3, 18, 16],
    ['#2d3142', 8, 8, 8, 8],
    ['#2d3142', 8, 6, 2, 2],
    ['#2d3142', 14, 6, 2, 2],
    ['#ffd166', 10, 10, 1, 1],
    ['#ffd166', 13, 10, 1, 1],
    ['#e5484d', 9, 13, 6, 1],
  ],
};
export function paintingDraw(g, style) {
  g.fillStyle = '#5c3a22';
  g.fillRect(0, 0, 24, 22);
  g.fillStyle = '#f3efe6';
  g.fillRect(2, 2, 20, 18);
  const layers = PAINTING_LAYERS[style] || PAINTING_LAYERS.sunset;
  for (let i = 0; i < layers.length; i++) {
    const [col, x, y, w, h] = layers[i];
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  }
}
const PAINT_O = { style: 'sunset', wall: 'back' };
ItemPaint.register('painting', (K, inst, t) => {
  PAINT_O.wall = inst.flip || inst.side === 'w' ? 'left' : 'back';
  PAINT_O.style = PAINTING_STYLES[(inst.c && inst.c[0]) || 0] || 'sunset';
  F.painting(K.kit, t, PAINT_O);
});
F.painting = (K, t, o) => {
  o = o || {};
  const dir = o.wall === 'left' ? 'left' : 'back';
  const [X, Y] = dir === 'left' ? K.P(0, 1.7875, 52) : K.P(0.3, 0, 52); // centred on its two cells, either wall
  mount(K.ctx, g => paintingDraw(g, o.style), 24, 22, X, Y, dir, '#1a1c24');
};
