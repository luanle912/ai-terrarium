// The painters by item id (docs/specs/2026-11-20-island-builder-design.md §3.1): the function that draws a catalogue
// definition, registered by the module that draws the item, beside the code that draws it, so the catalogue stays
// pure data the server can load. Pure: no canvas, no React, no document.
//   register(id, fn)  fn draws the item; a second registration of the same id throws
//   get(id)           the painter, or undefined
//   missing(ids)      the ids that have no painter
//   onTile(K, inst)   for a painter that projects its tile: { d, P } (see IP below)
//   shape(d, P)       [d, P] on d's shape cell: the scene's own loops' form of onTile (the island's bake)
//   drawSorted(fill)  fill(items) pushes { z, f } as the office's draw methods do; runs the f in z order
//   mirrored(def, it)  whether item it of def is drawn as its mirror image: a falls turned (Rot.of odd: r 1 or legacy
//                     f 1) pours east; every other piece turns through its own painter (rot-kit), never mirrored
//   mirror(ctx, inst, paint)  paint() drawn as its mirror image round the screen column X0 (inst.mx, or X0 itself as a
//                     number: the art origin's, the back corner of the anchor cell): save; translate(X0, 0);
//                     scale(-1, 1); translate(-X0, 0); paint(); restore. Swapping x and y round the anchor is that
//                     mirror on screen (a cell's column is x - y, its row x + y), so the footprint, spots and seats
//                     swap as Catalog.footprint does and the drawing is today's painter's, mirrored
//   mirrorOn(ctx, X0)  the first half of mirror (no closure: the frame's own loops), its ctx.restore() the caller's
// Each painter adapts today's drawing to one contract, fn(K, inst, t, st), and draws the item with its art's origin
// (the anchor cell's corner plus the nudge) on K's origin (audit: docs/specs/2026-11-20-island-builder-painters.md).
//   K     the drawing kit, shaped like AssetsStage.stage(ctx, view, t) (web/assets-stage.js); every family reads
//         K.ctx and K.ox, K.oy (the screen point of the art's origin, on the ground it stands on: floor or lawn), and
//           K  furniture kit   K.kit (OfficeDecor.kit at the origin)
//           PK pantry kit      K.pantryKit (PantryItems.kit at the origin)
//           IP island painter  K.PG(x, y, z) (an iso projection, K.PG(0, 0, 0) = the origin), K.C(colour, snow) (the
//                              island's colours under st, sky-island.js bakeTools), K.S and K.depth (the lying snow)
//           M  office method   K.host (the office: `this` of its draw methods), K.G (its G of the frame: t, df, th,
//                              look, cold), K.scene(x, y, z, fn, lawn) (runs fn with the scene's point on the origin)
//   inst  { id, x, y, flip, nudge, s?, ... }: x, y the anchor cell; flip; s the shape tile (spec §3.3). What some read:
//         use (0..1, a pantry piece's use), z (px, a pantry piece on a counter), lit (0..1, the desk), n (which of
//         today's kennels), gifts (the big tree), variant, h5, d7, r5, r7 (the usage board)
//   t     seconds
// Mapping from the spec's layout item (design §2: { id: instanceId, d: defId, x, y, f: 0|1, c, s, at: 'x,y,side', u })
// to inst, which LayoutBuild will do (the placements of tests/catalog-placements.mjs say
// { id: defId, cell, flip, nudge }):
//   layout d -> inst.id (the instance id stays with the layout; painters never see it)
//   f -> inst.flip (0 false, 1 true)   layout x, y -> inst.x, inst.y   s -> inst.s (passes through)
//   nudge: not stored, the editor clears it on the first move
//   c -> inst.c (passes through): the colour index per axis; the desk (wood, the chair's fabric), the pot and the sofa
//   honour it (GĐ2 Task 6), index 0 today's colour
//   a wall-mounted item has no x, y: its edge key at ('x,y,side') gives the cell (inst.x, inst.y = x, y) and u the
//   place along the edge; the side picks the flip, per item (the painters' own convention today):
//     wall.window   n (back wall) unflipped, w (left wall) flipped
//     door.exit     w unflipped, n flipped; its at is the edge of the opening it fills (the wall run's open: 'door'),
//                   u the leaf's middle along it; the painter draws today's kit OFFICE_PLACES.exitLeaf cells back
//     clock         w unflipped, n flipped
//     usage-board   w unflipped, n flipped
//   `at` means only that edge key; a placement's anchor cell is called `cell` in the tests.
//   st    the scene, shaped like the office's env (office.js envNow): df, season, fx, reduced, snow (the cover), look
import { Rot } from './rot.js';
const PAINTERS = new Map(); // id -> fn

function register(id, fn) {
  if (typeof fn !== 'function') throw new Error(`ItemPaint: ${id} needs a function`);
  if (PAINTERS.has(id)) throw new Error(`ItemPaint: ${id} already has a painter`);
  PAINTERS.set(id, fn);
}

const get = id => PAINTERS.get(id);
const missing = ids => ids.filter(id => !PAINTERS.has(id));
// IP: d is inst on its shape tile (inst.s, else the anchor), P is K.PG moved so that tile lands on K's origin: the
// shifted projection P' of spec §3.3, so a painter that reads hash(d.x, d.y) keeps its shape wherever it stands.
function onTile(K, inst) {
  const [x, y] = inst.s || [inst.x, inst.y];
  return {
    d: x === inst.x && y === inst.y ? inst : { ...inst, x, y },
    P: (a, b, z = 0) => K.PG(a - x, b - y, z),
  };
}

// The same for a loop that draws in the scene's projection P (web/sky-island.js): d on its shape cell s and P' (spec
// §3.3), P'(x, y, z) = P(x + ax - hx, y + ay - hy, z), so it draws at its anchor (ax, ay) what the shape cell (hx, hy)
// would draw. The shift is whole cells, so whole px: d.moved = [dx, dy], the px it moves the picture by, for a painter
// that hashes its own screen pixels (island-art-season.js bareTree's twig snow) to hash them where the shape cell
// would put them. d and P themselves when s is missing or the anchor (no d.moved: [0, 0]).
function shape(d, P) {
  const s = d.s;
  if (!s || (s[0] === d.x && s[1] === d.y)) return [d, P];
  const ox = d.x - s[0],
    oy = d.y - s[1],
    [x0, y0] = P(0, 0, 0),
    [x1, y1] = P(ox, oy, 0);
  return [{ ...d, x: s[0], y: s[1], moved: [x1 - x0, y1 - y0] }, (x, y, z = 0) => P(x + ox, y + oy, z)];
}

// M: what an office method pushes into the scene's sorted list ({ z, f }), drawn in its order.
function drawSorted(fill) {
  const items = [];
  fill(items);
  items.sort((p, q) => p.z - q.z).forEach(it => it.f());
}

// All furniture, pantry, and outdoor items handle 2-dir/4-dir rotation natively via rotKit with fixed upper-left
// lighting (zero ctx.scale(-1, 1)). Only scenery.falls keeps legacy canvas mirroring for its poured water sheet.
const mirrored = (def, it) => !!def && def.id === 'scenery.falls' && (Rot.of(it, def) & 1) === 1;
const rotOf = (inst, def) => {
  if (!inst) return 0;
  if (Number.isInteger(inst.r)) return Rot.clamp(inst.r, def);
  return inst.flip ? Rot.of({ f: 1 }, def) : 0;
};
function mirrorOn(ctx, X0) {
  ctx.save();
  ctx.translate(X0, 0);
  ctx.scale(-1, 1);
  ctx.translate(-X0, 0);
}
function mirror(ctx, inst, paint) {
  mirrorOn(ctx, typeof inst === 'number' ? inst : inst.mx);
  try {
    paint();
  } finally {
    ctx.restore();
  }
}

export const ItemPaint = { register, get, missing, onTile, shape, drawSorted, mirrored, rotOf, mirror, mirrorOn };
