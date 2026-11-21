// New furniture of the catalogue (docs/plans/2026-11-20-island-builder-gd0-plan.md, Task 6), drawn with the furniture
// kit (web/decor-kit.js) at the kit's origin: the folding chair at the fishing spot, a desk lamp, a zone's name sign
// and a dining table for four. Phase 0 shows them on /assets only (web/assets-cat-build.js). Each registers its
// catalogue painter (web/item-paint.js). They run every frame: polygons, lines and rectangles, nothing else.
import { mix, shade, text3, wallPen } from './decor-kit.js';
import { night } from './island-art.js';
import { ItemPaint } from './item-paint.js';
import { Light } from './light.js';

// A folding chair on the bank at the fishing spot (the middle of its cell), its back to the room, a rod reaching out
// over the water from it and the float bobbing at the line's end. Outdoors, so it darkens with the lawn (df).
export function fishingChair(K, t, df) {
  const { box, P, line, faceL, rect, alpha } = K,
    N = c => night(c, df),
    metal = N('#5d6578'),
    canvas = N('#3e8ed0');
  box(0.06, 0.62, 0.22, 0.16, 0, 4, N('#46a758'));
  line(P(0.3, 0.3, 0), P(0.7, 0.3, 9), metal);
  line(P(0.7, 0.3, 0), P(0.3, 0.3, 9), metal);
  faceL(0.3, 0.7, 0.3, 9, 18, shade(canvas, -18));
  box(0.3, 0.3, 0.4, 0.4, 8, 9.5, canvas);
  line(P(0.3, 0.7, 0), P(0.7, 0.7, 9), metal);
  line(P(0.7, 0.7, 0), P(0.3, 0.7, 9), metal);
  box(0.26, 0.32, 0.04, 0.36, 12, 13, metal);
  box(0.7, 0.32, 0.04, 0.36, 12, 13, metal);
  const tip = P(2.0, 0.7, 26),
    bob = Math.round(Math.sin(t * 2.2) * 1.2),
    [fx, fy] = P(2.1, 1.0, 0);
  line(P(0.72, 0.55, 11), tip, N('#6b4428'), 2);
  alpha(0.6, () => line(tip, [fx, fy + bob], '#e6e9ef'));
  rect(fx - 1, fy + bob - 1, 3, 2, N('#e5484d'));
  rect(fx - 1, fy + bob + 1, 3, 1, N('#f6f4ee'));
}

// A desk lamp standing z px up (on its host's top): a round foot, a bent arm and a red shade; after dark the bulb is
// lit and a soft pool of light lies under the shade.
export function deskLamp(K, df, z = 0) {
  const { box, cyl, P, line, rect, poly, alpha } = K,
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

// A zone's name sign on a post: a board in the zone's colour with its name (up to 12 letters, cut as the floor's zone
// names are: the caller's, web/office-draw-paint.js zoneSignOf) on the back plane of its cell, the board as wide as
// the name needs (one cell for 4 letters or fewer); '' a blank board. Its colour comes from the zone's project, so it
// is not a colour axis.
export function zoneSign(K, df, text = 'ZONE', color = '#3e8ed0') {
  const { box, faceL, P, ctx } = K,
    col = night(color, df),
    n = Math.min(12, text.length),
    // half the name's width in tiles (4 px a letter, 16 px a tile), and the board's ends round it
    half = (n * 4 - 1) / 32,
    x0 = n <= 4 ? -0.06 : 0.4 - half;
  box(0.46, 0.46, 0.08, 0.08, 0, 18, night('#8b93a7', df));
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
// with their backs to the viewer.
export function diningTable(K) {
  const { box, cyl, faceL, P, rect } = K,
    wood = '#c79a6b',
    woodD = '#9c7148';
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
  chair(0.55, 0.12, false);
  chair(1.45, 0.12, false);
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
  chair(0.55, 0.88, true);
  chair(1.45, 0.88, true);
}

// The catalogue's painters: the kit at the origin, one way round (flip 'none'); the lamp inst.z px up on its host, the
// sign with its zone's name and colour (inst.text, inst.color) when it has them.
ItemPaint.register('fishing-chair', (K, inst, t, st) => fishingChair(K.kit, t, st.df));
ItemPaint.register('lamp.desk', (K, inst, t, st) => deskLamp(K.kit, st.df, inst.z || 0));
ItemPaint.register('sign.zone', (K, inst, t, st) => zoneSign(K.kit, st.df, inst.text, signColour(K, inst)));
ItemPaint.register('table.dining', K => diningTable(K.kit));
