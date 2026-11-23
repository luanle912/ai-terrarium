// The scene's frame (logical canvas size LW x LH, the origin OX/OY of tile 0,0, and the fitted height FH) depends on
// the island size only, never on what stands on the island: moving a tree must not resize the canvas and throw away
// every bake. Pure; worked out once and pinned here, never per build.
//   of(size)    { LW, LH, OX, OY, FH } of 's' | 'm' | 'l', a fresh copy
//   M           the medium frame: what SkyLogic.sceneFrame works out for the default island (27 x 14 tiles, TW 16,
//               TH 8, wall 64, pad 16)
//   MARGIN      { left, right, top, bottom, fit }: how far M reaches past the medium land's box on screen (its cells
//               and cliffs, the falls, the peaks with their sky; tests/frame-derive.mjs landBox), each side in px, and
//               FH past the lowest point of the land's top (fit: sceneFrame's 40 px under it and its pad)
//   kMax(frame) the largest render scale a scene canvas of that frame may take (docs/plans/
//               2026-11-23-island-builder-gd4a-plan.md, Q7): 4 on a frame no larger than M, less on a larger one, so
//               no canvas holds more pixels than the medium one at 4 (about 16.4 MP); past it the browser scales up
// The small and large frames (GĐ4a Q9) are each size's land box (IslandLand.landOf(size), tests/frame-derive.mjs)
// with MARGIN round it, FH the same way: an item tall enough to fit at the medium island's edge just fits at every
// size's. tests/layout-sizes.test.mjs works them out again and checks them.
const M = Object.freeze({ LW: 1104, LH: 931, OX: 368, OY: 202, FH: 834 });
const MARGIN = Object.freeze({ left: 16, right: 16, top: 16, bottom: 16, fit: 56 });
// small: land box x -224..608, y -106..633, top 496; large: x -480..848, y -282..836, top 672
const FRAMES = Object.freeze({
  s: Object.freeze({ LW: 864, LH: 771, OX: 240, OY: 122, FH: 674 }),
  m: M,
  l: Object.freeze({ LW: 1360, LH: 1150, OX: 496, OY: 298, FH: 1026 }),
});
const K_MAX = 4;

function of(size) {
  const f = FRAMES[size];
  if (!f || !Object.hasOwn(FRAMES, size)) throw new Error(`unknown island size '${size}'`);
  return { ...f };
}

const kMax = frame => Math.min(K_MAX, K_MAX * Math.sqrt((M.LW * M.LH) / (frame.LW * frame.LH)));

// Whether a drawn box { x0, y0, x1, y1 } (logical px) lies inside the frame.
function fits(frame, box) {
  return box.x0 >= 0 && box.y0 >= 0 && box.x1 <= frame.LW && box.y1 <= frame.LH;
}

export const LayoutFrame = { M, MARGIN, of, kMax, fits };
