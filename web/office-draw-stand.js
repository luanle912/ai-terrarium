// Someone with no desk standing and working at their place (GĐ5 Task 5, docs/plans/2026-11-24-island-builder-gd5-plan
// .md Q5): both hands on an open laptop whose screen shows their status (ST[status][1], blinking on error, as a desk's
// screen does). Facing front (the back half of their group) the viewer sees the lid's back, lit along its top edge
// and at its logo; facing in, the screen itself, held out to their right.
//   standsAtWork(a)            whether drawPerson hands a person to drawStander: at their place to stand (goalKey their
//                              standKey), still, in no arrival scene; never on the hub's islands (Q7: drawn as today)
//   drawStander(G, a, sx, sy)  the pose at screen point (sx, sy), the feet's (drawPerson's, rounded, the error's shake
//                              in it). Nothing allocated per frame: the person's own pixels (body, top, legs, hair,
//                              face, outfit) are recorded once through the very PERSON / XMAS painters drawPerson uses
//                              and kept on them (a.standArt), made again only when what they show changes (outfit,
//                              look, top's colour, facing, crown, place); each frame replays them with fillRect.
import { FONT, ICON, ST, shade } from './office-util.js';
import { LOOK, PERSON } from './office-people.js';
import { XMAS, breathAt, lookUnder, shirtOf } from './office-people-xmas.js';
import { outdoors } from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';

const LID = '#2d3142',
  LID_EDGE = '#4a5068',
  BASE = '#b8c0d0',
  INK = '#1a1a1a',
  CODE = '#e6f0ff',
  CROWN = '#ffd166',
  WHITE = '#ffffff',
  CONFETTI = ['#e5484d', '#ffd166', '#46a758', '#3e8ed0', '#e93d82'];
// each status's screen colour, and its dim half of the error's blink (made once)
const SCREEN = {},
  ERR_DIM = shade(ST.error[1], -70);
for (const k of Object.keys(ST)) SCREEN[k] = ST[k][1];
// an icon's white pixels and the Z's as (x, y) pairs, made once from ICON and FONT
const pixels = rows => {
  const out = [];
  rows.forEach((row, y) => [...row].forEach((ch, x) => ch === '#' && out.push(x, y)));
  return Int8Array.from(out);
};
const ICON_PX = {};
for (const k of Object.keys(ICON)) ICON_PX[k] = pixels(ICON[k]);
const Z_PX = pixels([0, 1, 2, 3, 4].map(r => FONT.Z.slice(r * 3, r * 3 + 3).replace(/1/g, '#')));

// What a painter drew through R, as offsets from (sx, by) and colours: replayed with fillRect.
function record(paint) {
  const xs = [],
    ys = [],
    ws = [],
    hs = [],
    cs = [];
  paint((x, y, w, h, c) => {
    xs.push(Math.round(x));
    ys.push(Math.round(y));
    ws.push(w);
    hs.push(h);
    cs.push(c);
  });
  return {
    n: xs.length,
    x: Int16Array.from(xs),
    y: Int16Array.from(ys),
    w: Int16Array.from(ws),
    h: Int16Array.from(hs),
    c: cs,
  };
}
function replay(ctx, r, sx, by) {
  for (let k = 0; k < r.n; k++) {
    ctx.fillStyle = r.c[k];
    ctx.fillRect(sx + r.x[k], by + r.y[k], r.w[k], r.h[k]);
  }
}
const NONE = record(() => {});
// The person's pixels standing at (0, 0) facing as `front` says (drawPerson's standing branch, legs still):
//   body   the torso, top, legs, neck and head; from behind everything (hair, headset, scarf, hat, crown)
//   face   from the front, open/blinking × talking/not (PERSON.face), then `over`: headset, scarf, hat, crown
function art(a, o, L, sh, front) {
  const sk = a.skin,
    skD = shade(sk, -25),
    shD = shade(sh, -30),
    shL = shade(sh, 30),
    hy = -18;
  let slv = sh;
  const top = R => {
    R(-4, -11, 8, 7, sh);
    R(2, -11, 2, 7, shD);
    R(-4, -11, 1, 7, shL);
    slv = o && o.top ? XMAS.top(R, o, 0, 0, front) : PERSON.top(R, L, 0, 0, sh, sk, skD, front);
    PERSON.legs(R, L, 0, 0, sh, 0, 0, front);
    R(-1, -12, 2, 1, skD);
    if (o && front) XMAS.scarf(R, o, 0, -12);
    R(-3, hy, 6, 6, sk);
    R(2, hy, 1, 6, skD);
    if (front) PERSON.hairFront(R, L, 0, hy, sh);
    else PERSON.hairBack(R, L, 0, hy, sh, sk);
  };
  const over = R => {
    if (a.acc === 'headset') {
      R(-3, hy - 2, 6, 1, INK);
      R(-4, hy + 1, 1, 3, INK);
      R(3, hy + 1, 1, 3, INK);
    }
    if (o && !front) XMAS.scarf(R, o, 0, -12);
    if (o) XMAS.hatEvent(R, o, 0, hy);
    if (a.parent && !o) {
      R(-3, hy - 2, 6, 2, CROWN);
      R(0, hy - 5, 1, 3, CROWN);
      R(-1, hy - 6, 3, 1, WHITE);
    }
  };
  const face = (blink, talk) =>
    front ? record(R => PERSON.face(R, L, 0, hy, sk, skD, blink, talk, a.acc === 'glasses')) : NONE;
  const body = record(R => (top(R), front ? null : over(R)));
  return {
    body,
    face: [face(false, false), face(false, true), face(true, false), face(true, true)],
    over: front ? record(over) : NONE,
    slv,
    slvD: shade(slv, -30),
  };
}

mixin(
  ClaudeOffice,
  class {
    standsAtWork(a) {
      return a.goalKey != null && a.goalKey === a.standKey && !a.moving && !a.arrive && !this.hubIsland;
    }
    drawStander(G, a, sx, sy) {
      const { ctx, th, t } = G,
        o = a.outfit || null,
        L = lookUnder(LOOK(a), o),
        sh = shirtOf(a),
        front = !!a.dirFront,
        sub = !!a.parent;
      let k = a.standArt;
      if (
        !k ||
        k.o !== o ||
        k.L !== L ||
        k.sh !== sh ||
        k.front !== front ||
        k.sub !== sub ||
        k.x !== a.x ||
        k.y !== a.y
      ) {
        k = a.standArt = { o, L, sh, front, sub, x: a.x, y: a.y, out: outdoors(a.x, a.y), ...art(a, o, L, sh, front) };
      }
      const st = a.status,
        sk = a.skin,
        by = sy,
        hy = by - 18,
        blinkErr = st === 'error' && Math.floor(t * 4) % 2 === 1,
        scr = blinkErr ? ERR_DIM : SCREEN[st] || SCREEN.working;
      ctx.fillStyle = th.shadow;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 6, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!front) {
        // facing in: the open laptop held out to their right, beyond them, its screen toward the viewer
        ctx.fillStyle = LID;
        ctx.fillRect(sx + 2, by - 16, 10, 8);
        ctx.fillStyle = scr;
        ctx.fillRect(sx + 3, by - 15, 8, 6);
        if (st === 'working') {
          ctx.fillStyle = CODE;
          ctx.fillRect(sx + 5, by - 14 + (Math.floor(t * 5 + a.id) % 4), 3, 1);
          ctx.fillRect(sx + 6, by - 13 + (Math.floor(t * 5 + a.id + 2) % 4), 4, 1);
        }
      }
      replay(ctx, k.body, sx, by);
      if (front) {
        const blink = (t + a.id * 0.71) % 3.2 < 0.12,
          talk = st === 'talking' && Math.floor(t * 6) % 2 === 1;
        replay(ctx, k.face[(blink ? 2 : 0) + (talk ? 1 : 0)], sx, by);
        replay(ctx, k.over, sx, by);
        if (G.cold && k.out) XMAS.breath(G.rect, breathAt(t, a.id), sx, hy);
        // arms down the sides to the hands at the keyboard's corners; the lid's back toward the viewer, lit at its
        // top edge and its logo by the screen beyond it
        ctx.fillStyle = k.slvD;
        ctx.fillRect(sx - 5, by - 11, 1, 5);
        ctx.fillRect(sx + 4, by - 11, 1, 5);
        ctx.fillStyle = BASE;
        ctx.fillRect(sx - 5, by - 5, 10, 1);
        ctx.fillStyle = LID;
        ctx.fillRect(sx - 4, by - 9, 8, 4);
        ctx.fillStyle = LID_EDGE;
        ctx.fillRect(sx - 4, by - 5, 8, 1);
        ctx.fillStyle = scr;
        ctx.fillRect(sx - 4, by - 10, 8, 1);
        ctx.fillRect(sx - 1, by - 8, 2, 2);
        ctx.fillStyle = sk;
        ctx.fillRect(sx - 6, by - 6, 2, 2);
        ctx.fillRect(sx + 4, by - 6, 2, 2);
      } else {
        // the keyboard under the screen, on their right forearm; the left elbow out
        ctx.fillStyle = BASE;
        ctx.fillRect(sx + 2, by - 8, 11, 1);
        ctx.fillStyle = k.slvD;
        ctx.fillRect(sx - 6, by - 10, 2, 3);
        ctx.fillRect(sx + 3, by - 10, 3, 2);
        ctx.fillStyle = sk;
        ctx.fillRect(sx - 6, by - 7, 1, 1);
        ctx.fillRect(sx + 6, by - 10, 2, 2);
      }
      if (th.stroke) {
        ctx.strokeStyle = '#33415c';
        ctx.strokeRect(sx - 4.5, hy - 1.5, 9, 19);
      }
      if (st === 'talking') {
        ctx.fillStyle = WHITE;
        for (let i = 0; i < 3; i++)
          if ((Math.floor(t * 4) + i) % 3 !== 0) ctx.fillRect(sx - 8 - i * 2, hy + 2 - i, 1, 1 + i);
      }
      this.standMark(G, a, sx, sy - 21 - (o ? 5 : 0));
    }
    // What drawPerson hangs over a standing head for the status (the thinking cloud, the Zs, the confetti, an icon),
    // from the pixel lists made once.
    standMark(G, a, hx, hy) {
      const { ctx, th, t } = G,
        st = a.status;
      if (st === 'thinking') {
        const n = Math.floor(t * 3) % 4;
        ctx.fillStyle = WHITE;
        ctx.fillRect(hx - 6, hy - 8, 13, 6);
        ctx.fillRect(hx - 7, hy - 7, 15, 4);
        ctx.fillRect(hx - 2, hy - 1, 2, 2);
        for (let k = 0; k < 3; k++) {
          ctx.fillStyle = k < n ? '#5b8def' : '#c8d2e6';
          ctx.fillRect(hx - 4 + k * 4, hy - 6, 2, 2);
        }
        return;
      }
      if (st === 'idle') {
        ctx.fillStyle = th.stroke ? '#33415c' : '#e6e9ef';
        for (let k = 0; k < 2; k++) {
          const p = (t * 0.6 + k * 0.5) % 1,
            x = Math.round(hx + 2 + p * 6),
            y = Math.round(hy - 6 - p * 12);
          ctx.globalAlpha = 1 - p;
          for (let i = 0; i < Z_PX.length; i += 2) ctx.fillRect(x + Z_PX[i], y + Z_PX[i + 1], 1, 1);
        }
        ctx.globalAlpha = 1;
        return;
      }
      if (st === 'done')
        for (let k = 0; k < 7; k++) {
          const p = (t * 0.8 + k * 0.17) % 1;
          ctx.fillStyle = CONFETTI[k % 5];
          ctx.fillRect(Math.round(hx - 9 + ((k * 7 + a.id * 3) % 18)), Math.round(hy - 14 + p * 16), 1, 1);
        }
      const px = ICON_PX[st];
      if (!px || st === 'talking' || (st === 'permission' && Math.floor(t * 3) % 2)) return;
      ctx.fillStyle = SCREEN[st];
      ctx.fillRect(hx - 4, hy - 9, 9, 9);
      if (st !== 'done') ctx.fillRect(hx - 1, hy, 3, 1);
      ctx.fillStyle = WHITE;
      for (let i = 0; i < px.length; i += 2) ctx.fillRect(hx - 2 + px[i], hy - 7 + px[i + 1], 1, 1);
    }
  },
);
