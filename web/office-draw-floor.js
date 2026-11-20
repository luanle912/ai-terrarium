// The office's floor as the frame draws it flat, before anything stands on it (web/office-draw.js): the boards, the
// zones' colours and the pantry's tiles and planks, the aisles' dashes and the corridor's look, the walls' contact
// shadow, the names painted on the floor, the EXIT's mat and the windows' light. The cells in front of the walls are
// left out (the walk's rim cells, web/office-draw-static.js): the rims draw them after the walls, clipped to them
// (web/office-draw-walls.js): `box` [x0, y0, x1, y1] draws only those cells' boards and tiles and only the paint that
// reaches near them, the same calls the whole floor makes there.
import { H, P, PANTRY_ZONE, W, ZONES, lerpHex, mix, zoneAt } from './office-scene.js';
import { WINDOWS } from './office-instances.js';
import { shade, text3 } from './office-util.js';
import { ClaudeOffice, mixin } from './office.js';
import { Paint } from './paint.js';
import { Light } from './light.js';

// What the floor's paint may reach past its box (its pixels' edges), in cells.
const N = 0.25;
// The aisles' dashed lines [x0, y0, x1, y1] (floor cells).
const AISLES = [
  [9.5, 0, 9.5, 0],
  [0, 7, 20, 7],
  [19.5, 0, 19.5, 0],
];
mixin(
  ClaudeOffice,
  class {
    drawFloor(G, box = null) {
      // ShellPaint's floor instead (office.shellPaint 'new', a scene built here: web/shell-paint-floor.js)
      if (this.shellPaint === 'new' && this.shellFloor(G, box)) return;
      const { ctx, poly, rect, th, df } = G,
        cell = box,
        [xa, ya, xb, yb] = box || [0, 0, W, H],
        // whether the box x0..x1 × y0..y1 (cells) comes within N of the ones drawn
        near = (x0, y0, x1, y1) => !box || (x1 > xa - N && x0 < xb + N && y1 > ya - N && y0 < yb + N),
        w = this.walkState,
        // the cells the rims draw (none in a rim's own box)
        rim = (x, y) => !box && w && w.S.mask[w.grid.idx(x, y)] === 1;
      const grain = Light.grain(df),
        specks = Light.specks(df);
      for (let y = ya; y < yb; y++)
        for (let x = xa; x < xb; x++) {
          if (rim(x, y)) continue;
          poly(
            [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)],
            (x + y) % 2 ? th.fa : th.fb,
            th.stroke ? '#dfe5ef' : null,
          );
          if (grain) {
            ctx.globalAlpha = df;
            poly([P(x, y + 0.5), P(x + 1, y + 0.5), P(x + 1, y + 0.52), P(x, y + 0.52)], shade(th.fa, -18), null);
            ctx.globalAlpha = 1;
          }
          if (specks && (x * 7 + y * 3) % 5 === 0) {
            ctx.globalAlpha = 1 - df;
            const [px, py] = P(x + 0.5, y + 0.5);
            rect(px, py, 1, 1, shade(th.fa, 14));
            ctx.globalAlpha = 1;
          }
        }
      const own = this.colOwners(),
        tile = Paint.painter('floor.pantry', G.look.of('floor.pantry'));
      for (let y = ya; y < yb; y++)
        for (let x = xa; x < xb; x++) {
          if (rim(x, y)) continue;
          const zi = zoneAt(x, y);
          let col;
          if (zi === PANTRY_ZONE) {
            // pantry: light washable tiles on the kitchen side, warm wood planks where people sit
            if (y >= 9) {
              col = y % 2 ? lerpHex('#3a2d2b', '#c99862', df) : lerpHex('#332725', '#c18f59', df);
              poly([P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], col, th.stroke ? '#dfe5ef' : null);
              const sm = shade(col, -16),
                jx = x + (y % 2 ? 0.3 : 0.7);
              poly([P(x, y + 0.5), P(x + 1, y + 0.5), P(x + 1, y + 0.53), P(x, y + 0.53)], sm, null);
              poly([P(jx, y), P(jx + 0.03, y), P(jx + 0.03, y + 0.5), P(jx, y + 0.5)], sm, null);
              continue;
            }
            col = tile(x, y, df);
          } else if (zi < 0) col = mix((x + y) % 2 ? th.fa : th.fb, '#000000', th.stroke ? 0.03 : 0.14);
          else {
            const dk = own[zi];
            if (!dk) {
              col = mix((x + y) % 2 ? th.fa : th.fb, '#000000', th.stroke ? 0.06 : 0.24);
              poly([P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], col, th.stroke ? '#dfe5ef' : null);
              continue;
            }
            col = mix(
              (x + y) % 2 ? th.fa : th.fb,
              this.depts.get(dk).color,
              th.stroke ? 0.14 : Light.night(df) ? 0.3 : 0.34,
            );
          }
          poly([P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], col, th.stroke ? '#dfe5ef' : null);
        }
      ctx.strokeStyle = th.stroke ? '#c9d3e3' : Light.day(df) ? '#c9a77a' : '#3a4462';
      ctx.lineWidth = 1;
      for (const [a, b, c, d0] of AISLES) {
        const d = d0 || H,
          L = Math.max(c - a, d - b) * 2;
        if (!near(a, b, c, d)) continue;
        for (let k = 0; k < L; k += 2) {
          const u = a + ((c - a) * k) / L,
            v = b + ((d - b) * k) / L,
            u1 = a + ((c - a) * (k + 0.8)) / L,
            v1 = b + ((d - b) * (k + 0.8)) / L;
          if (!near(u, v, u1, v1)) continue;
          const p0 = P(u, v),
            p1 = P(u1, v1);
          ctx.beginPath();
          ctx.moveTo(p0[0], p0[1]);
          ctx.lineTo(p1[0], p1[1]);
          ctx.stroke();
        }
      }
      Paint.painter('floor.corridor', G.look.of('floor.corridor'))(G, box && near);
      // Soft contact shadow where the walls meet the floor.
      if (!cell || xa === 0 || ya === 0)
        [
          [0.45, 0.06],
          [0.22, 0.1],
        ].forEach(([b, a]) => {
          const sh = 'rgba(0,0,0,' + a + ')';
          if (!cell || ya === 0) poly([P(0, 0), P(W, 0), P(W, b), P(b, b)], sh, null);
          if (!cell || xa === 0) poly([P(0, 0), P(b, b), P(b, H), P(0, H)], sh, null);
        });
      // Floor paint: (a,b,c,d) is the text's reading and downward direction on screen; (x,y) is its top-left corner
      // on the floor.
      const paint = (x, y, txt, col, s, m) => {
        const [px, py] = P(x, y);
        ctx.save();
        ctx.translate(Math.round(px), Math.round(py));
        ctx.transform(...m, 0, 0);
        ctx.scale(s, s);
        ctx.globalAlpha = th.stroke ? 0.7 : 0.6;
        if (!box) text3(ctx, txt, 0, 0, col);
        // only the letters near the cells drawn: letter i covers 4i..4i + 3 text px along the reading direction
        // (s / 16 of a cell each), 5 down
        else
          for (let i = 0; i < txt.length; i++) {
            const u0 = (4 * i * s) / 16,
              u1 = ((4 * i + 3) * s) / 16,
              v = (5 * s) / 16,
              ny = m === ALONG_Y;
            if (ny ? near(x, y - u1, x + v, y - u0) : near(x + u0, y, x + u1, y + v)) text3(ctx, txt[i], i * 4, 0, col);
          }
        ctx.restore();
        ctx.globalAlpha = 1;
      };
      const ALONG_X = [1, 0.5, -1, 0.5],
        ALONG_Y = [1, -0.5, 1, 0.5];
      // Department names run along the zone's middle aisle (between the two desk columns), the only floor strip no
      // desk hides. All names share one size, so they are capped at MAXC characters: a longer name drops its leading
      // words first (core-payment-merchant → MERCHANT) so sibling projects stay distinguishable, then is cut.
      const MAXC = 12,
        FS = 2;
      ZONES.forEach((z, zi) => {
        const dk = own[zi],
          x = z.zx + 3.12;
        // Phòng chưa có session nào: in EMPTY bằng màu xám thay cho tên phòng.
        if (!dk) {
          const name = 'EMPTY',
            len = ((name.length * 4 - 1) * FS) / 16;
          if (near(x, z.zy + 3 - len / 2, x + 1, z.zy + 3 + len / 2))
            paint(
              x,
              z.zy + 3 + len / 2,
              name,
              th.stroke ? '#9aa3b5' : Light.day(df) ? shade(th.fa, -45) : shade(th.fa, 30),
              FS,
              ALONG_Y,
            );
          return;
        }
        const col = this.depts.get(dk).color;
        let name = dk.toUpperCase();
        while (name.length > MAXC && /[-_.]/.test(name)) name = name.replace(/^[^-_.]*[-_.]/, '');
        name = name.slice(0, MAXC);
        const len = ((name.length * 4 - 1) * FS) / 16;
        if (near(x, z.zy + 3 - len / 2, x + 1, z.zy + 3 + len / 2))
          paint(x, z.zy + 3 + len / 2, name, Light.day(df) ? shade(col, -80) : shade(col, 10), FS, ALONG_Y);
      });
      if (near(21.3, 13.2, 21.3 + (23 * 2.5) / 16, 14.2))
        paint(21.3, 13.2, 'PANTRY', Light.day(df) ? '#8a5a2a' : '#a8763e', 2.5, ALONG_X);
      if (near(0, 6.4, 0.9, 7.6))
        poly([P(0.05, 6.4), P(0.9, 6.4), P(0.9, 7.6), P(0.05, 7.6)], lerpHex('#3a2f55', '#b5523b', df), null);
      WINDOWS.forEach(({ x }) => {
        if (!near(x, 0, x + 2.6, 1.6)) return;
        ctx.globalAlpha = 0.07 + (0.22 - 0.07) * df;
        poly(
          [P(x + 0.3, 0.05), P(x + 2.1, 0.05), P(x + 2.6, 1.6), P(x + 0.8, 1.6)],
          lerpHex('#7fb2ff', '#fff3c4', df),
          null,
        );
        ctx.globalAlpha = 1;
      });
    }
  },
);
