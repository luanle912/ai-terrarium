// A desk's workstation on the large island (GĐ4a Task 11, the plan's lever 3): what does not move (the desk but for
// its screen, keys and the mug's steam; the chair; the chair's backrest over its sitter) drawn from images of it
// (web/draw-sprite.js), each image the desk's own, drawn once per screen mode, mug and colours and kept on the desk
// (sceneItems' desk: a new scene, new desks, new images); what moves drawn over it each frame (F.deskLive). The
// person sits between the chair and the backrest as before.
//   DeskSprite.draw(ctx, PF, d, t, o, empty, push, fab, person, pdx)  o: F.desk's options (screen, noMug, lit, wood);
//       push: where the chair stands from the desk; fab: its fabric; person(): draws the sitter (empty: none), pdx px
//       along (a flipped desk's, drawn in its mirror: web/office-decor.js; its images are the unflipped desk's, drawn
//       mirrored by the canvas's transform, so no image is made for a flip)
//   DeskSprite.sitter(ctx, person, pdx)  person() pdx px along (0: as it is)
import { DrawList } from './draw-list.js';
import { DrawSprite } from './draw-sprite.js';
import { F, kit } from './decor-kit.js';

const REC = DrawList.recorder();
const DESK = 0,
  CHAIR = 1,
  BACK = 2;
// what part p of the workstation looks like (a, b, c: its key) at (ox, oy), as a list (kept on the desk), drawn on ctx
// from its image
function part(ctx, S, p, a, b, c, ox, oy, o) {
  let list = S.lists.get(p, a, b, c, ox, oy);
  if (!list) {
    list = [];
    const K = kit(REC.start(list, ctx), ox, oy);
    if (p === DESK) F.deskStill(K, o);
    else if (p === CHAIR) F.chair(K, 0, a);
    else F.backrest(K, 0, a);
    S.lists.put(list, p, a, b, c, ox, oy);
  }
  if (!DrawSprite.draw(ctx, S.img[p], list, DrawSprite.state.k)) DrawList.replay(ctx, list);
}
function draw(ctx, PF, d, t, o, empty, push, fab, person, pdx = 0) {
  const S = d.spr || (d.spr = { lists: DrawList.cache(12), img: [{}, {}, {}] }),
    [dx, dy] = PF(d.gx, d.gy);
  part(ctx, S, DESK, o.screen, o.noMug ? 1 : 0, o.wood, dx, dy, o);
  F.deskLive(kit(ctx, dx, dy), t, o);
  const [cx, cy] = PF(d.gx + push[0], d.gy + push[1]);
  part(ctx, S, CHAIR, fab, 0, 0, cx, cy, null);
  if (!empty) {
    sitter(ctx, person, pdx);
    part(ctx, S, BACK, fab, 0, 0, cx, cy, null);
  }
}

// The sitter (person()), shifted pdx px (a flipped desk's) when not 0.
function sitter(ctx, person, pdx) {
  if (!pdx) return person();
  ctx.save();
  ctx.translate(pdx, 0);
  try {
    person();
  } finally {
    ctx.restore();
  }
}

export const DeskSprite = { draw, sitter };
