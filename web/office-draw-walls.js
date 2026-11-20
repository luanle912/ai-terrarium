// The office's walls as nodes of the draw graph (web/build-order.js): each strip of a wall (cut at corners and doors)
// draws today's walls (their faces, trims and caps, the snow on them, what the look strings along them, the
// windows, the usage board, the glass and the bookshelf, the clock, the EXIT door) clipped to its own screen columns
// (x - y), so what stands behind one strip and before another is drawn between them. Within a strip the pieces come
// in today's order, those whose columns do not reach it left out.
// The rims, the raised floor's back edges in front of a strip, draw the floor cells in front of it after it
// (web/office-draw-floor.js), as the floor was drawn after the walls: what reached down over them is covered again.
import { OfficeDecor } from './office-decor.js';
import { WALL_BAND } from './decor-kit.js';
import { EXIT, WINDOWS, CLOCK } from './office-instances.js';
import { H, OX, P, TW, W, WALL } from './office-scene.js';
import { shade } from './office-util.js';
import { ClaudeOffice, mixin } from './office.js';
import { SnowLogic } from './snow-logic.js';
import { Light } from './light.js';
import { drawOfficeClock } from './office-draw-fixtures.js';
import { snowOnWall, snowTones } from './office-draw-winter.js';

// A piece is drawn in a strip when its columns (x - y, tiles) reach within M of the strip's (its edge pixels): a
// piece on the left wall ends short of the corner's column 0, one on the back wall starts past it.
const M = 0.1;
const rMin = r => (r ? Math.max(0, (new Date(r) - Date.now()) / 60000) : 0);
mixin(
  ClaudeOffice,
  class {
    // node: a wall or door strip; band: its columns [c0, c1] (either side open: ±Infinity).
    drawWallRun(G, c0, c1) {
      const { ctx } = G,
        k = this.k,
        cv = ctx.canvas,
        xa = c0 === -Infinity ? -1 : Math.round((OX + c0 * TW) * k),
        xb = c1 === Infinity ? cv.width + 1 : Math.round((OX + c1 * TW) * k);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath();
      ctx.rect(xa, -1, xb - xa, cv.height + 2);
      ctx.clip();
      ctx.setTransform(k, 0, 0, k, 0, 0);
      // the wall pens and the strings leave out what the clip drops
      WALL_BAND.k = k;
      WALL_BAND.xa = xa;
      WALL_BAND.xb = xb;
      this.wallPieces(G, c0, c1);
      WALL_BAND.xa = -Infinity;
      WALL_BAND.xb = Infinity;
      ctx.restore();
    }
    // The walls' ends a block stands at (the office's back wall's, under the restroom's), in the flat pass.
    drawWallEnds(G) {
      for (const [c0, c1] of this.walkState.S.ends)
        (this.shellPaint === 'new' && this.shellStrip(G, null, c0, c1)) || this.drawWallRun(G, c0, c1);
    }
    // Today's walls, the pieces within M of the columns c0..c1.
    wallPieces(G, c0, c1) {
      const { ctx, poly, box, th, t, df } = G,
        on = (a, b) => b > c0 - M && a < c1 + M,
        snow = this.snowShown || 0;
      // Walls are WT tiles thick so their cut edges show; openings sit RD deep in the wall.
      const WT = 0.35,
        ZT = WALL + 3,
        back = on(-WT, W + WT),
        left = on(-H - WT, 0);
      if (back) poly([P(0, 0, 0), P(W, 0, 0), P(W, 0, WALL), P(0, 0, WALL)], th.wr);
      if (left) poly([P(0, 0, 0), P(0, H, 0), P(0, H, WALL), P(0, 0, WALL)], th.wl);
      if (back) poly([P(0, 0, WALL), P(W, 0, WALL), P(W, 0, WALL + 3), P(0, 0, WALL + 3)], th.trim);
      if (left) poly([P(0, 0, WALL), P(0, H, WALL), P(0, H, WALL + 3), P(0, 0, WALL + 3)], th.trim);
      if (back) poly([P(0, 0, 0), P(W, 0, 0), P(W, 0, 4), P(0, 0, 4)], th.trim);
      if (left) poly([P(0, 0, 0), P(0, H, 0), P(0, H, 4), P(0, 0, 4)], th.trim);
      if (back) poly([P(-WT, -WT, ZT), P(W, -WT, ZT), P(W, 0, ZT), P(0, 0, ZT)], shade(th.trim, 18), null);
      if (left) poly([P(-WT, -WT, ZT), P(0, 0, ZT), P(0, H, ZT), P(-WT, H, ZT)], shade(th.trim, 18), null);
      if (on(W, W + WT)) poly([P(W, -WT, 0), P(W, 0, 0), P(W, 0, ZT), P(W, -WT, ZT)], shade(th.wr, -34), null);
      if (on(-H - WT, -H)) poly([P(-WT, H, 0), P(0, H, 0), P(0, H, ZT), P(-WT, H, ZT)], shade(th.wl, -20), null);
      const depth = SnowLogic.depth(snow);
      if (depth) {
        const T = snowTones(G.df),
          d = depth + 1;
        if (on(-WT, W)) snowOnWall(poly, P, 'x', -0.35, W, 0, WALL + 3, 0.35, d, T);
        if (on(-H, WT)) snowOnWall(poly, P, 'y', 0, H, 0, WALL + 3, 0.35, d, T);
      }
      this.xmasWallLights(G, c0 - M, c1 + M);
      const OD = OfficeDecor;
      if (OD)
        WINDOWS.forEach(
          ({ x }) => on(x + 0.2, x + 2.8) && OD.F.window(OD.kit(ctx, ...P(x, 0)), t, { night: Light.night(df) }),
        );
      // Shown only with a claude.ai plan (usagePlan true; undefined from an older server) and not on hub islands.
      if (OD && OD.drawUsageBoard && !this.noUsage && (this.usagePlan === undefined || this.usagePlan === true)) {
        const u = this.usage || [],
          u5h = u.find(x => x.kind === 'five_hour') || { pct: null, resets: '' },
          u7d = u.find(x => x.kind === 'seven_day') || { pct: null, resets: '' },
          [bx, by] = P(0, 4.9, 50); // hub islands and the public preview carry no usage
        if (on(-4.9, M - 4.9 + OD.BW / TW - 0.2))
          OD.drawUsageBoard(
            ctx,
            bx,
            by,
            {
              h5: u5h.pct == null ? null : u5h.pct / 100,
              d7: u7d.pct == null ? null : u7d.pct / 100,
              r5: rMin(u5h.resets),
              r7: rMin(u7d.resets),
              variant: 'led',
              night: Light.night(df),
            },
            t,
            'left',
          );
      }
      [
        [1.3, 2.5, 18, '#c9cfdc'],
        [2.8, 4.2, 18, '#c9cfdc'],
      ].forEach(([a, b, z, col]) => {
        if (!on(-b, -a)) return;
        ctx.globalAlpha = 0.3;
        poly([P(0, a, z), P(0, b, z), P(0, b, z + 0.5), P(0, a, z + 0.5)], col, null);
        ctx.globalAlpha = 1;
      });
      if (on(-12, -9.6 + 0.28)) {
        box(0, 9.6, 0.28, 2.4, 20, 22, shade(th.trim, -10));
        ['#e5484d', '#3e8ed0', '#f5a524', '#46a758', '#8e4ec6', '#12a594', '#e8e2d6', '#5b5bd6'].forEach((col, k) => {
          const hh = [8, 6, 9, 7, 8, 5, 7, 9][k];
          box(0.03, 9.68 + k * 0.27, 0.2, 0.2, 22, 22 + hh, col);
        });
      }
      const [ax, ay] = CLOCK[0].at;
      if (on(ax - ay - 0.6, ax - ay + 0.6)) drawOfficeClock(ctx);
      this.dressWalls(G, c0 - M, c1 + M);
      const [kx, ky] = EXIT.kit;
      if (OD && on(kx - ky - 2.4, kx - ky - 0.5)) OD.F.door(OD.kit(ctx, ...P(kx, ky)), t);
    }
    // A strip's first rim: the floor cells in front of the strip (run: boxes of cells), each box clipped to itself,
    // as the floor drawn after the walls covered whatever reached over them (the feet of what stands behind, the
    // usage board's foot, the EXIT's mat). The flat pass left these cells out.
    drawRim(G, run) {
      if (!run) return;
      const { ctx } = G;
      for (const [x0, y0, x1, y1] of run) {
        const pts = [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)];
        ctx.save();
        ctx.beginPath();
        pts.forEach((p, i) =>
          i ? ctx.lineTo(Math.round(p[0]), Math.round(p[1])) : ctx.moveTo(Math.round(p[0]), Math.round(p[1])),
        );
        ctx.closePath();
        ctx.clip();
        this.drawFloor(G, [x0, y0, x1, y1]);
        ctx.restore();
      }
    }
  },
);
