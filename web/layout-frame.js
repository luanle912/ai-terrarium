// The scene's frame (logical canvas size LW x LH, the origin OX/OY of tile 0,0, and the fitted height FH) depends on
// the island size only, never on what stands on the island: moving a tree must not resize the canvas and throw away
// every bake. Only the medium island exists so far; sizes 's' and 'l' come with phase 4a.
// M is the frame SkyLogic.sceneFrame works out for the default island (27 x 14 tiles, TW 16, TH 8, wall 64, pad 16).
const M = Object.freeze({ LW: 1104, LH: 931, OX: 368, OY: 202, FH: 834 });

function of(size) {
  if (size === 'm') return { ...M };
  if (size === 's' || size === 'l') throw new Error(`layout frame for size '${size}' is not yet there (phase 4a)`);
  throw new Error(`unknown island size '${size}'`);
}

// Whether a drawn box { x0, y0, x1, y1 } (logical px) lies inside the frame.
function fits(frame, box) {
  return box.x0 >= 0 && box.y0 >= 0 && box.x1 <= frame.LW && box.y1 <= frame.LH;
}

export const LayoutFrame = { M, of, fits };
