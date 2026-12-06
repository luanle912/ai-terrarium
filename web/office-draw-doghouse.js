// Drawing the dogs' houses on the lawn along the restroom block's east wall (DOG_HOUSES in web/office-scene.js).
import { SkyRender } from './sky-render.js';
import { DogSprites } from './dog-sprites.js';
import { PG, DOG_HOUSES, FLOOR_Z, mix } from './office-scene.js';
import { shade } from './office-util.js';
import { SnowLogic } from './snow-logic.js';
import { snowTones } from './office-draw-winter.js';
import { ClaudeOffice, mixin } from './office.js';
import { Light } from './light.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';

// One roof colour per dog, in DogLogic.BREEDS order: the corgi's red, the husky's blue, the dalmatian's green.
const ROOF = ['#c8553d', '#3e6fb0', '#3f8f5a'];
const WOOD = '#c99a62',
  STONE = '#9a8f80',
  TRIM = '#efe6d4',
  HOLE = '#1d1712';
// The body's depth (from the wall, x) and half width (y) in tiles; base, wall, eave and ridge heights in px; the roof's
// overhang; the door's half width (tiles) and height (px, from the base).
const X0 = 0.08,
  X1 = 0.9,
  HW = 0.36,
  ZB = 2,
  ZW = 14,
  ZE = 13,
  ZR = 26,
  OV = 0.07,
  DW = 0.18,
  DH = 10;
// for whatever hangs on a kennel's gable (the event's lights, web/office-draw-xmas.js)
export const KENNEL = { X1, HW, OV, ZE, ZR };
// Where a frame's head is: the middle column (hc) and top row (ht) of what is drawn in its top three rows.
const headOf = f => {
  const cols = [];
  let ht = -1;
  f.rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      if (ht < 0) ht = y;
      if (y < ht + 3) cols.push(x);
    }),
  );
  return { hc: Math.round((Math.min(...cols) + Math.max(...cols)) / 2), ht };
};
const Q = (pts, k) => pts.map(p => [Math.round(p[0]), Math.round(p[1])])[k];

mixin(
  ClaudeOffice,
  class {
    // One wooden kennel at h ({ x, y, r? }), colour index i, supporting all 4 directions:
    //   r=0: SE door (+x, preserves exact default pixel geometry)
    //   r=1: SW door (+y), arched door + paw plaque + bowl visible on +y gable
    //   r=2: NW door (-x), closed wood back panel visible on +x gable
    //   r=3: NE door (-y), closed wood back panel visible on +y gable
    // Fixed upper-left lighting across all 4 angles; zero canvas mirroring.
    drawKennel(G, h, i, snow, dfB, snB, dog) {
      const { ctx, poly, t, df } = G,
        N = c => SkyRender.night(c, df),
        sd = SnowLogic.depth(snow),
        face = (pts, col) => poly(pts, col, shade(col, -48)),
        flat = (pts, col) => poly(pts, col, null),
        r = h.r || 0,
        yAxis = (r & 1) === 1,
        showDoor = r === 0 || r === 1,
        hx = h.x,
        hy = Math.floor(h.y),
        L = yAxis ? (d, w, z) => PG(hx + 0.5 + w, hy + d, z) : (d, w, z) => PG(h.x + d, h.y + w, z),
        xa = X0,
        xb = X1,
        yc = 0,
        ya = -HW,
        yb = HW,
        ci = i % ROOF.length,
        roof = N(mix(ROOF[ci], '#eef3f7', snow * 0.2)),
        wood = N(WOOD),
        stone = N(STONE);
      const onX = (X, y0, y1, z0, z1) => [L(X, y0, z0), L(X, y1, z0), L(X, y1, z1), L(X, y0, z1)],
        onY = (Y, x0, x1, z0, z1) => [L(x0, Y, z0), L(x1, Y, z0), L(x1, Y, z1), L(x0, Y, z1)];
      const arch = (w, hh) => {
        const pts = [];
        for (let k = 0; k <= 8; k++) {
          const a = (Math.PI * k) / 8;
          pts.push(L(xb, yc + w * Math.cos(a), ZB + hh - w * 18 + w * 18 * Math.sin(a)));
        }
        return [...pts, L(xb, yc - w, ZB), L(xb, yc + w, ZB)];
      };
      // Fixed upper-left lighting: SW (+y) is mid-lit, SE (+x) is shaded.
      const sideStone = yAxis ? shade(stone, -28) : shade(stone, -10),
        gableStone = yAxis ? shade(stone, -10) : shade(stone, -28),
        sideWood = yAxis ? shade(wood, -26) : shade(wood, -8),
        sideLine = yAxis ? shade(wood, -44) : shade(wood, -26),
        gableWood = yAxis ? shade(wood, -10) : shade(wood, -26),
        gableLineCol = yAxis ? shade(wood, -30) : shade(wood, -45),
        farRoof = yAxis ? shade(roof, -16) : shade(roof, -30),
        nearRoof = yAxis ? shade(roof, -24) : roof,
        shingleCol = yAxis ? shade(roof, -44) : shade(roof, -26);
      const gableLine = z => {
        const k = z <= ZW ? 0 : (z - ZW) / (ZR - 1 - ZW);
        flat(onX(xb, ya + k * HW, yb - k * HW, z, z + 1), gableLineCol);
      };
      // contact shadow on the grass
      flat(
        [L(xa, ya, 0), L(xb + 0.16, ya, 0), L(xb + 0.16, yb + 0.14, 0), L(xa, yb + 0.14, 0)],
        'rgba(18,28,12,0.22)',
      );
      // stone base
      face(onY(yb + 0.03, xa, xb + 0.03, 0, ZB), sideStone);
      face(onX(xb + 0.03, ya, yb + 0.03, 0, ZB), gableStone);
      // far roof slope, then the side wall and the gable end, each in planks
      face(
        [L(xa - OV, yc, ZR), L(xb + OV, yc, ZR), L(xb + OV, ya - OV, ZE), L(xa - OV, ya - OV, ZE)],
        farRoof,
      );
      face(onY(yb, xa, xb, ZB, ZW), sideWood);
      for (const z of [5, 8, 11]) flat(onY(yb, xa, xb, z, z + 1), sideLine);
      face([L(xb, ya, ZB), L(xb, yb, ZB), L(xb, yb, ZW), L(xb, yc, ZR - 1), L(xb, ya, ZW)], gableWood);
      [5, 8, 11, 17, 21].forEach(gableLine);
      // arched door, cushion and opening only on front-facing gables (r=0 SE, r=1 SW); r=2,3 show closed back panel
      let door = null;
      if (showDoor) {
        flat(arch(DW + 0.04, DH + 1.5), N('#6b4a2a'));
        door = arch(DW, DH);
        flat(door, N(HOLE));
        flat(onX(xb, yc - DW, yc + DW, ZB, ZB + 1.5), N(mix(ROOF[ci], '#ffffff', 0.35)));
      }
      // near roof slope with rows of shingles, the ridge cap and white bargeboards over the gable
      face([L(xa - OV, yb + OV, ZE), L(xb + OV, yb + OV, ZE), L(xb + OV, yc, ZR), L(xa - OV, yc, ZR)], nearRoof);
      this.doghouseShingles(ctx, L, xa - OV, xb + OV, yc, yb + OV, shingleCol);
      flat(
        [
          L(xa - OV, yc, ZR + 0.5),
          L(xb + OV, yc, ZR + 0.5),
          L(xb + OV, yc + 0.04, ZR - 1.5),
          L(xa - OV, yc + 0.04, ZR - 1.5),
        ],
        shade(roof, -45),
      );
      // snow lying on the near slope, from the ridge most of the way down, thicker with the depth
      if (sd) {
        const T = snowTones(df),
          at = (x, f, up) => L(x, yc + (yb + OV - yc) * f, ZR - (ZR - ZE) * f + up);
        const xm = (xa + xb) / 2,
          edge = [
            at(xb + OV, 0.62, sd),
            at((xm + xb) / 2 + 0.06, 0.7, sd),
            at(xm + 0.04, 0.6, sd),
            at(xm - 0.1, 0.76, sd),
            at((xa + xm) / 2, 0.64, sd),
            at(xa - OV, 0.7, sd),
          ];
        flat([at(xa - OV, 0, sd + 1), at(xb + OV, 0, sd + 1), ...edge], T.base);
        flat([at(xa - OV, 0, sd + 1), at(xb + OV, 0, sd + 1), at(xb + OV, 0.3, sd), at(xa - OV, 0.34, sd)], T.lit);
        ctx.strokeStyle = T.rim;
        ctx.lineWidth = 1;
        ctx.beginPath();
        edge.forEach(([ex, ey], k) =>
          k
            ? ctx.lineTo(Math.round(ex) + 0.5, Math.round(ey) + 0.5)
            : ctx.moveTo(Math.round(ex) + 0.5, Math.round(ey) + 0.5),
        );
        ctx.stroke();
        flat([at(xb + OV, 0, sd + 1), at(xb + OV, 0.62, sd), at(xb + OV, 0.62, 0), at(xb + OV, 0, 0)], T.shade);
      }
      for (const ye of [ya - OV, yb + OV])
        flat([L(xb + OV, ye, ZE), L(xb + OV, yc, ZR), L(xb + OV, yc, ZR - 2), L(xb + OV, ye, ZE - 2)], N(TRIM));
      if (showDoor) {
        // the paw plaque over the door
        flat(onX(xb, yc - 0.08, yc + 0.08, ZB + DH + 3, ZB + DH + 7), N(TRIM));
        const [px, py] = Q([L(xb, yc, ZB + DH + 5)], 0);
        ctx.fillStyle = shade(roof, -20);
        ctx.fillRect(px, py, 1, 1);
        ctx.fillRect(px - 1, py - 1, 1, 1);
        ctx.fillRect(px + 1, py - 1, 1, 1);
        this.doghouseBowl(ctx, L(xb + 0.26, yb - 0.02, 0), roof, N);
        if (i === 0) this.doghouseBone(ctx, L(xb + 0.35, ya - 0.05, 0), N(TRIM));
      }
      if (dog) {
        if (showDoor && door) this.doghouseSleeper(ctx, dog, door, L(xb, yc, ZB), dfB, snB, G.look.of('dog.costume'));
        if (dog.nap) this.doghouseZs(ctx, L(xb, yc, ZR + 2), t + i * 0.7, N('#e8ecf5'));
      }
    }
    doghouseItems(G, items, snow, dfB, snB) {
      const { ctx, t, df } = G,
        N = c => SkyRender.night(c, df),
        dogs = this.dogs || [];
      DOG_HOUSES.forEach((h, i) => {
        const dog = dogs.find(d => d.act === 'inside' && (d.house ?? d.id) === i);
        items.push({
          node: h,
          z: h.x + X1 + h.y + HW,
          f: () => this.drawKennel(G, h, i, snow, dfB, snB, dog),
        });
      });
      // a lantern on the restroom block's east wall between the first two houses (r=0 default), glowing warm after dark
      const [a, b] = DOG_HOUSES,
        at = a && b && !a.r && !b.r && PG(a.x + 0.02, (a.y + b.y) / 2, FLOOR_Z + 30);
      if (at)
        items.push({
          x: a.x - 0.1,
          y: (a.y + b.y) / 2,
          z: a.x + (a.y + b.y) / 2,
          f: () => this.doghouseLantern(ctx, at, df, t, N),
        });
    }
    // Rows of shingles on the near slope: lines along the roof and short joints staggered between them.
    doghouseShingles(ctx, L, x0, x1, yc, ye, col) {
      ctx.fillStyle = col;
      [1 / 4, 2 / 4, 3 / 4].forEach((f, r) => {
        const y = ye + (yc - ye) * f,
          z = ZE + (ZR - ZE) * f,
          [ax, ay] = L(x0, y, z),
          [bx, by] = L(x1, y, z),
          n = Math.round(Math.abs(bx - ax));
        for (let k = 0; k <= n; k++) {
          const x = Math.round(ax + ((bx - ax) * k) / n),
            yy = Math.round(ay + ((by - ay) * k) / n);
          ctx.fillRect(x, yy, 1, 1);
          // a joint every 4 px, half a shingle along on every other row
          if (k > 1 && k < n - 1 && (k + r * 2) % 4 === 0) ctx.fillRect(x, yy - 2, 1, 2);
        }
      });
    }
    // The dog lying inside its house, head up in the doorway looking out (sprites face right, out of the door):
    // only what the opening shows is drawn. Its 'lie' frame always, which has the head up; the z's
    // over the roof tell when it sleeps. Dressed as the dogs out on the lawn are (the look's dog.costume, drawDog), not
    // by a clock of its own.
    doghouseSleeper(ctx, d, door, [bx, by], dfB, snB, costume) {
      const f = DogSprites.frame(d.breed, 'lie'),
        img = this.dogSprite(d.breed, 'lie', dfB, snB, costume),
        { hc, ht } = headOf(f),
        left = Math.round(bx) - hc,
        top = Math.round(by) - DH + 2 - ht;
      ctx.save();
      ctx.beginPath();
      door.forEach((_, k) => (k ? ctx.lineTo(...Q(door, k)) : ctx.moveTo(...Q(door, k))));
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(img, left, top - img.pad);
      ctx.restore();
    }
    // A small bowl in the roof's colour with kibble in it.
    doghouseBowl(ctx, [x, y], col, N) {
      x = Math.round(x);
      y = Math.round(y);
      ctx.fillStyle = 'rgba(18,28,12,0.25)';
      ctx.fillRect(x - 3, y, 7, 1);
      ctx.fillStyle = shade(col, -25);
      ctx.fillRect(x - 3, y - 2, 7, 2);
      ctx.fillStyle = col;
      ctx.fillRect(x - 3, y - 3, 7, 1);
      ctx.fillStyle = N('#8a5a2b');
      ctx.fillRect(x - 2, y - 3, 5, 1);
      ctx.fillStyle = N('#b07a3e');
      ctx.fillRect(x - 1, y - 4, 2, 1);
    }
    // A chew bone on the grass.
    doghouseBone(ctx, [x, y], col) {
      x = Math.round(x);
      y = Math.round(y);
      ctx.fillStyle = 'rgba(18,28,12,0.25)';
      ctx.fillRect(x - 3, y + 1, 7, 1);
      ctx.fillStyle = col;
      ctx.fillRect(x - 2, y - 1, 5, 1);
      for (const dx of [-3, 3]) {
        ctx.fillRect(x + dx, y - 2, 1, 1);
        ctx.fillRect(x + dx, y, 1, 1);
      }
      ctx.fillStyle = shade(col, -30);
      ctx.fillRect(x - 2, y, 5, 1);
    }
    // A small lantern on a bracket, and after dark a warm glow round it.
    doghouseLantern(ctx, [x, y], df, t, N) {
      x = Math.round(x);
      y = Math.round(y);
      const glow = Light.glow(df);
      if (glow > 0.01) {
        const smooth = ctx.imageSmoothingEnabled,
          g = ctx.createRadialGradient(x + 3, y + 4, 0, x + 3, y + 4, 22);
        g.addColorStop(0, 'rgba(255,214,140,0.55)');
        g.addColorStop(1, 'rgba(255,214,140,0)');
        ctx.imageSmoothingEnabled = true;
        ctx.globalAlpha = glow * (0.94 + 0.06 * Math.sin(t * 0.7));
        ctx.fillStyle = g;
        ctx.fillRect(x - 19, y - 18, 44, 44);
        ctx.globalAlpha = 1;
        ctx.imageSmoothingEnabled = smooth;
      }
      const iron = N('#2f3440'),
        glass = glow > 0.01 ? '#ffe7a3' : N('#d9c99a');
      // the arm out from the wall, the cap, the glass between two posts and the base
      ctx.fillStyle = iron;
      ctx.fillRect(x - 2, y - 1, 4, 1);
      ctx.fillRect(x + 1, y, 1, 1);
      ctx.fillRect(x, y + 1, 3, 1);
      ctx.fillRect(x - 1, y + 2, 5, 1);
      ctx.fillRect(x - 1, y + 3, 1, 4);
      ctx.fillRect(x + 3, y + 3, 1, 4);
      ctx.fillRect(x - 1, y + 7, 5, 1);
      ctx.fillStyle = glass;
      ctx.fillRect(x, y + 3, 3, 4);
    }
    // Three small z's drifting up and fading, one after another.
    doghouseZs(ctx, [sx, sy], t, col) {
      ctx.fillStyle = col;
      for (let k = 0; k < 3; k++) {
        const p = (t * 0.35 + k / 3) % 1,
          x = Math.round(sx + p * 4),
          y = Math.round(sy - 6 - p * 21);
        ctx.globalAlpha = Math.min(1, (1 - p) * 1.6);
        ctx.fillRect(x, y, 5, 1);
        for (let j = 1; j < 4; j++) ctx.fillRect(x + 4 - j, y + j, 1, 1);
        ctx.fillRect(x, y + 4, 5, 1);
      }
      ctx.globalAlpha = 1;
    }
  },
);

// The catalogue's painter (web/item-paint.js): one of today's kennels (inst.n, else the one standing on the anchor,
// else the first; its roof takes that kennel's colour), as doghouseItems lays it out, its anchor cell moved to the
// origin. Its dog at home is the office's (this.dogs).
ItemPaint.register('block.kennel', (K, inst, t, st) => {
  const at = DOG_HOUSES.findIndex(h => h.x === inst.x && Math.floor(h.y) === inst.y),
    i = inst.n ?? Math.max(0, at),
    r = ItemPaint.rotOf(inst, Catalog.get('block.kennel')),
    h = at >= 0 && (DOG_HOUSES[at].r || 0) === r ? DOG_HOUSES[at] : { x: inst.x, y: inst.y + 0.5, r },
    snow = st.snow || 0,
    dogs = (K.host && K.host.dogs) || [],
    dog = at >= 0 ? dogs.find(d => d.act === 'inside' && (d.house ?? d.id) === at) : null;
  K.scene(
    h.x,
    Math.floor(h.y),
    0,
    () => K.host.drawKennel(K.G, h, i, snow, Math.round(st.df * 10), Math.round(snow * 10), dog),
    true,
  );
});
