// Winter on what the office draws every frame (the island's own snow is baked, web/island-art-snow.js): the snow's
// tones, snow on a wall's top (the restroom block's; ShellPaint lays the shell's walls' own), and the footprints people
// and dogs leave on the lawn. A handful of polygons a frame.
import { SnowLogic } from './snow-logic.js';
import { PA } from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';

// The snow's colours through the light, worked out once per light level (0..10) and kept.
const TONES = new Map();
export function snowTones(df) {
  // (| 0: a small integer key; the tones made apart, so a frame that finds them makes no closure context)
  const b = Math.round(df * 10) | 0;
  return TONES.get(b) || tonesAt(b);
}
function tonesAt(b) {
  const S = c => SnowLogic.night(c, b / 10),
    { PAL } = SnowLogic,
    t = { lit: S(PAL.lit), base: S(PAL.base), shade: S(PAL.shade), rim: S(PAL.rim) };
  TONES.set(b, t);
  return t;
}
// Snow lying on top of a wall WT tiles thick whose cap is at height z: along x (from (x0, y) to (x1, y), the wall
// behind that line) or along y (from (x, y0) to (x, y1), the wall to the left of it), d px deep.
export function snowOnWall(poly, Pj, axis, a0, a1, c, z, WT, d, T) {
  if (axis === 'x') {
    poly([Pj(a0, c, z), Pj(a1, c, z), Pj(a1, c, z + d), Pj(a0, c, z + d)], T.base, null);
    poly([Pj(a0, c - WT, z + d), Pj(a1, c - WT, z + d), Pj(a1, c, z + d), Pj(a0, c, z + d)], T.lit, null);
  } else {
    poly([Pj(c, a0, z), Pj(c, a1, z), Pj(c, a1, z + d), Pj(c, a0, z + d)], T.shade, null);
    poly([Pj(c - WT, a0, z + d), Pj(c, a0, z + d), Pj(c, a1, z + d), Pj(c - WT, a1, z + d)], T.lit, null);
  }
}

mixin(
  ClaudeOffice,
  class {
    // Footprints on the lawn (this.prints, SnowLogic.prints): two dark pixels each, fading over PRINT_LIFE seconds.
    drawPrints(G, now) {
      const b = this.prints;
      if (!b || !b.n) return;
      const { ctx } = G,
        T = snowTones(G.df);
      ctx.fillStyle = T.rim;
      for (let i = 0; i < b.n; i++) {
        const age = now - b.t[i];
        if (age < 0 || age >= SnowLogic.PRINT_LIFE) continue;
        const [sx, sy] = PA(b.x[i], b.y[i]);
        ctx.globalAlpha = 0.85 * (1 - age / SnowLogic.PRINT_LIFE);
        ctx.fillRect(Math.round(sx) - 1, Math.round(sy), 2, 1);
      }
      ctx.globalAlpha = 1;
    }
  },
);
