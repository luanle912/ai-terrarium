// A desk's workstation on the large island (GĐ4a Task 11, lever 3), 4-direction native (no canvas mirror of the
// furniture): caches still parts per rotation r (0..3) and reverses draw order on r = 1, 2 (backrest -> chairBase ->
// sitter -> desk + monitor back) so the desk naturally occludes front-facing seated agents.
//   DeskSprite.draw(ctx, PF, d, t, o, empty, push, fab, person, mx)  person(): draws the sitter (empty: none), mirrored
//       round screen column mx (NaN: as it is; web/office-decor.js sitterCol: a desk at r 3)
//   DeskSprite.sitter(ctx, person, mx)  person(), mirrored round column mx when it is a number (the person only)
import { DrawList } from './draw-list.js';
import { DrawSprite } from './draw-sprite.js';
import { F, kit } from './decor-kit.js';
import { Rot } from './rot.js';
import { deskRot } from './desk-at.js';
import { ItemPaint } from './item-paint.js';

const REC = DrawList.recorder();
const DESK = 0,
  CHAIR = 1,
  BACK = 2,
  BASE = 3;

function chairAt(d, push, r) {
  if (r === 1) return [d.gx + (1 - push[1]), d.gy + push[0]];
  if (r === 2) return [d.gx + (1 - push[0]), d.gy + (1 - push[1])];
  if (r === 3) return [d.gx + push[1], d.gy + (1 - push[0])];
  return [d.gx + push[0], d.gy + push[1]];
}

// what part p of the workstation looks like (a, b, c: its key, r: rotation 0..3) at (ox, oy)
function part(ctx, S, p, a, b, c, ox, oy, o, r) {
  const pk = (p << 2) | r;
  let list = S.lists.get(pk, a, b, c, ox, oy);
  if (!list) {
    list = [];
    const K = kit(REC.start(list, ctx), ox, oy);
    if (p === DESK) F.deskStill(K, o, r);
    else if (p === CHAIR) F.chair(K, 0, a, r);
    else if (p === BASE) F.chairBase(K, 0, a, r);
    else F.backrest(K, 0, a, r);
    S.lists.put(list, pk, a, b, c, ox, oy);
  }
  if (!DrawSprite.draw(ctx, S.img[p], list, DrawSprite.state.k)) DrawList.replay(ctx, list);
}

function draw(ctx, PF, d, t, o, empty, push, fab, person, mx = NaN) {
  const S = d.spr || (d.spr = { lists: DrawList.cache(16), img: [{}, {}, {}, {}] }),
    r = deskRot(d),
    [dx, dy] = PF(d.gx, d.gy),
    [px, py] = chairAt(d, push, r),
    [cx, cy] = PF(px, py);
  if (Rot.isBack(r, 'sw')) {
    part(ctx, S, BACK, fab, 0, 0, cx, cy, null, r);
    part(ctx, S, BASE, fab, 0, 0, cx, cy, null, r);
    if (!empty) sitter(ctx, person, mx);
    part(ctx, S, DESK, o.screen, o.noMug ? 1 : 0, o.wood, dx, dy, o, r);
    F.deskLive(kit(ctx, dx, dy), t, o, r);
    return;
  }
  part(ctx, S, DESK, o.screen, o.noMug ? 1 : 0, o.wood, dx, dy, o, r);
  F.deskLive(kit(ctx, dx, dy), t, o, r);
  part(ctx, S, CHAIR, fab, 0, 0, cx, cy, null, r);
  if (!empty) {
    sitter(ctx, person, mx);
    part(ctx, S, BACK, fab, 0, 0, cx, cy, null, r);
  }
}

function sitter(ctx, person, mx = NaN) {
  if (Number.isNaN(mx)) return person();
  ItemPaint.mirrorOn(ctx, mx);
  try {
    person();
  } finally {
    ctx.restore();
  }
}

export const DeskSprite = { draw, sitter };
