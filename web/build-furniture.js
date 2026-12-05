// New furniture of the catalogue (docs/plans/2026-11-20-island-builder-gd0-plan.md, Task 6), drawn with the furniture
// kit (web/decor-kit.js) at the kit's origin: the folding chair at the fishing spot, a desk lamp, a zone's name sign
// and a dining table for four. Phase 0 shows them on /assets only (web/assets-cat-build.js). Each registers its
// catalogue painter (web/item-paint.js). They run every frame: polygons, lines and rectangles, nothing else.
import { mix, shade, text3, wallPen } from './decor-kit.js';
import { night } from './island-art.js';
import { ItemPaint } from './item-paint.js';
import { Light } from './light.js';
import { rotKit } from './rot-kit.js';
import { Catalog } from './catalog.js';

// A folding chair on the bank at the fishing spot: at r=0 backrest sits at x=0.28 facing +x (SE, matching the lake
// shore & Rot.frontVec(0, 'se')), wrapped in rotKit(K, 1, 1, r) with backX/backY Z-order so backrest draws behind
// the seat on r=0,1 and in front on r=2,3. Outdoors, so it darkens with the lawn (df).
export function fishingChair(K, t, df, r = 0) {
  const R = rotKit(K, 1, 1, r),
    { box, P, line, backX, backY } = R,
    N = c => night(c, df),
    metal = N('#5d6578'),
    canvas = N('#3e8ed0'),
    bait = () => box(0.08, 0.76, 0.22, 0.16, 0, 4, N('#46a758')),
    back = () => box(0.28, 0.3, 0.06, 0.4, 9, 18, canvas, shade(canvas, -16), shade(canvas, -30)),
    side = (y, armY) => {
      line(P(0.3, y, 0), P(0.7, y, 9), metal);
      line(P(0.7, y, 0), P(0.3, y, 9), metal);
      box(0.32, armY, 0.36, 0.04, 12, 13, metal);
    };
  if (backY) bait();
  side(backY ? 0.7 : 0.3, backY ? 0.7 : 0.26);
  if (!backX) back();
  box(0.3, 0.3, 0.4, 0.4, 8, 9.5, canvas);
  if (backX) back();
  side(backY ? 0.3 : 0.7, backY ? 0.26 : 0.7);
  if (!backY) bait();
}

// A desk lamp standing z px up (on its host's top): a round foot, a bent arm and a red shade; after dark the bulb is
// lit and a soft pool of light lies under the shade. Rotates cleanly across all 4 directions via rotKit(K, 1, 1, r).
export function deskLamp(K, df, z = 0, r = 0) {
  const R = rotKit(K, 1, 1, r),
    { box, cyl, P, line, rect, poly, alpha } = R,
    arm = '#4a5066';
  if (Light.night(df))
    alpha(0.22, () => poly([P(0.3, 0.3, z), P(0.95, 0.3, z), P(0.95, 0.85, z), P(0.3, 0.85, z)], '#ffd166'));
  cyl(0.5, 0.5, z, z + 1.5, 0.12, '#2d3142');
  line(P(0.5, 0.5, z + 1.5), P(0.42, 0.42, z + 10), arm, 2);
  line(P(0.42, 0.42, z + 10), P(0.6, 0.5, z + 13), arm, 2);
  box(0.55, 0.42, 0.18, 0.16, z + 11, z + 14.5, '#e5484d');
  const [bx, by] = P(0.64, 0.5, z + 11);
  rect(bx - 1, by, 3, 1, Light.night(df) ? '#fff3b0' : '#c9cfdc');
}

// A zone's name sign on a post: r=0 faces SW (+y, 'back' wallPen), r=1 faces SE (+x, 'left' wallPen), always readable
// left-to-right with fixed upper-left lighting and zero canvas mirroring.
export function zoneSign(K, df, text = 'ZONE', color = '#3e8ed0', r = 0) {
  const { box, faceL, faceR, P, ctx } = K,
    col = night(color, df),
    n = Math.min(12, text.length),
    // half the name's width in tiles (4 px a letter, 16 px a tile), and the board's ends round it
    half = (n * 4 - 1) / 32,
    x0 = n <= 4 ? -0.06 : 0.4 - half;
  box(0.46, 0.46, 0.08, 0.08, 0, 18, night('#8b93a7', df));
  if (r & 1) {
    faceR(0.5, x0, 1 - x0, 15, 28, shade(col, -55));
    faceR(0.5, x0 + 0.04, 0.96 - x0, 16, 27, shade(col, -16));
    if (!n) return;
    const [hx, hy] = P(0.5, n <= 4 ? 0.96 : 0.5 + half, 25);
    text3(wallPen(ctx, hx, hy, 'left'), n < text.length ? text.slice(0, 12) : text, 1, 0, mix(col, '#ffffff', 0.85));
    return;
  }
  faceL(x0, 1 - x0, 0.5, 15, 28, shade(col, -45));
  faceL(x0 + 0.04, 0.96 - x0, 0.5, 16, 27, col);
  if (!n) return;
  const [hx, hy] = P(n <= 4 ? 0.04 : 0.5 - half, 0.5, 25);
  text3(wallPen(ctx, hx, hy, 'back'), n < text.length ? text.slice(0, 12) : text, 1, 0, mix(col, '#ffffff', 0.85));
}
// the sign's colour: its project's department's (inst.dk, the office's depts), else its own
const signColour = (K, inst) => {
  const D = inst.dk != null && K.host && K.host.depts ? K.host.depts.get(inst.dk) : null;
  return D ? D.color : inst.color;
};

// A dining table for four on two cells: two chairs behind it, its legs and top with a fruit bowl, two chairs in front
// with their backs to the viewer. 2-dir symmetric (r=0 along x, r=1 along y) with fixed 3D lighting via rotKit.
export function diningTable(K, r = 0) {
  const R = rotKit(K, 2, 1, r & 1 ? 3 : 0),
    { box, cyl, faceL, P, rect } = R,
    wood = '#c79a6b',
    woodD = '#9c7148',
    xs = R.backX ? [1.45, 0.55] : [0.55, 1.45];
  const chair = (x, y, front) => {
    const back = front ? y + 0.15 : y - 0.15;
    if (!front) faceL(x - 0.15, x + 0.15, back, 7.5, 17, woodD);
    for (const [dx, dy] of [
      [-0.13, -0.13],
      [0.1, -0.13],
      [-0.13, 0.1],
      [0.1, 0.1],
    ])
      box(x + dx, y + dy, 0.03, 0.03, 0, 6, '#5c4330');
    box(x - 0.15, y - 0.15, 0.3, 0.3, 6, 7.5, '#e07a5f');
    if (front) faceL(x - 0.15, x + 0.15, back, 7.5, 17, woodD);
  };
  for (const x of xs) chair(x, 0.12, false);
  for (const [x, y] of [
    [0.2, 0.25],
    [1.74, 0.25],
    [0.2, 0.7],
    [1.74, 0.7],
  ])
    box(x, y, 0.06, 0.06, 0, 11, woodD);
  box(0.12, 0.18, 1.76, 0.64, 11, 12.5, wood, woodD, '#86603c');
  cyl(1, 0.5, 12.5, 14, 0.12, '#f6f4ee', '#d6d1c6');
  const [bx, by] = P(1, 0.5, 14);
  rect(bx - 3, by - 2, 2, 2, '#e5484d');
  rect(bx, by - 3, 2, 2, '#f5a524');
  rect(bx + 2, by - 1, 2, 2, '#46a758');
  for (const x of xs) chair(x, 0.88, true);
}

// The catalogue's painters: native 4-dir / 2-dir rotation via rotKit (zero canvas mirror).
ItemPaint.register('fishing-chair', (K, inst, t, st) =>
  fishingChair(K.kit, t, st.df, ItemPaint.rotOf(inst, Catalog.get('fishing-chair'))),
);
ItemPaint.register('lamp.desk', (K, inst, t, st) =>
  deskLamp(K.kit, st.df, inst.z || 0, ItemPaint.rotOf(inst, Catalog.get('lamp.desk'))),
);
ItemPaint.register('sign.zone', (K, inst, t, st) =>
  zoneSign(K.kit, st.df, inst.text, signColour(K, inst), ItemPaint.rotOf(inst, Catalog.get('sign.zone'))),
);
ItemPaint.register('table.dining', (K, inst) =>
  diningTable(K.kit, ItemPaint.rotOf(inst, Catalog.get('table.dining'))),
);
