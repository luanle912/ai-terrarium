// How someone whose session starts comes onto the island (GĐ5 Q1, Q3, Q7): by the sky stairs or a cloud boat at the
// boat dock, or by parachute, balloon, beam or a big bird onto an open lawn cell (web/arrive-logic.js chooses the way
// and the cell; web/office-draw-arrive.js draws the scene).
//   arriveStyle()    the way people arrive here: the Settings choice (state.arriveChoice, 'random' or a style), or
//                    'door' on an island of the world view (this.hubIsland: the hub keeps today's door, Q7)
//   arriveStart(a)   a new person not seated by the first snapshot: puts them where they arrive. A scene plays there
//                    (a.arrive = { kind, tile, pt, u, dur, e }: u the seconds played, dur its length, e its entry in
//                    the frame's list, made once) unless motion is reduced (calm: no scene) or 12 play already (no
//                    scene: they stand there at once). The style's place must lead to their desk or place to stand (a
//                    flood back from it, once per arrival): a lawn style with none falls back to `walk` at the dock
//                    (ArriveLogic.place); a dock nobody gets on from, or the door style, is today's door (entryFor)
//   arriveStep(a, dt)  one step of a.arrive (web/office-agents.js updateAgent, before anything else): true while it
//                    plays (they stand still, unseen but by the scene); once over, or once they leave, a.arrive is
//                    null, they stand at its pt and walk on to goalFor as anyone does
//   arriveLive()     the scenes playing, their entries kept in this.arrivals (ended ones dropped in place): how many
// Sub-agents keep coming in by their parent's door (addAgent): they are spawned by work going on, not a session
// arriving, and Task 6 gives them a desk of their own.
import { ArriveLogic } from './arrive-logic.js';
import { SceneLayout } from './scene-layout.js';
import { currentScene } from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';

// at most this many arrival scenes play at once (as the fates' scenes, web/office-draw-fate.js)
export const ARRIVE_MAX = 12;

// The cells someone reaches `to` from (1), by the grid's steps (grid.canStep), as a flood back from it over the grid:
// its buffers kept and grown, so an arrival makes nothing but its answer's view.
let mark = new Uint8Array(0),
  queue = new Int32Array(0);
const nb = [0, 0],
  at = [0, 0];
const SIDES = [1, 0, -1, 0, 0, 1, 0, -1];
function reachTo(grid, to) {
  const n = grid.w * grid.h;
  if (mark.length < n) (mark = new Uint8Array(n)), (queue = new Int32Array(n));
  mark.fill(0, 0, n);
  const g = grid.idx(to[0], to[1]);
  if (g < 0) return mark;
  mark[g] = 1;
  queue[0] = g;
  let head = 0,
    tail = 1;
  while (head < tail) {
    const c = queue[head++],
      cx = c % grid.w,
      cy = (c - cx) / grid.w;
    (at[0] = cx + grid.x0), (at[1] = cy + grid.y0);
    for (let s = 0; s < 8; s += 2) {
      (nb[0] = at[0] + SIDES[s]), (nb[1] = at[1] + SIDES[s + 1]);
      const i = grid.idx(nb[0], nb[1]);
      // (a step from nb onto `at`, the route's goal `to` or a cell stood on)
      if (i < 0 || mark[i] || !grid.canStep(nb, at, to)) continue;
      mark[i] = 1;
      queue[tail++] = i;
    }
  }
  return mark;
}

mixin(
  ClaudeOffice,
  class {
    arriveStyle() {
      if (this.hubIsland) return 'door';
      return (this.state && this.state.arriveChoice) || 'random';
    }
    arriveStart(a) {
      const style = this.arriveStyle(),
        P = style === 'door' ? null : SceneLayout.paintOf(currentScene()),
        places = P && P.places && P.places.arrive;
      a.arrive = null;
      if (places) {
        const c = this.fateCtx(),
          kind = ArriveLogic.pick(style, c, Math.random, this.lastArrive),
          grid = SceneLayout.gridOf(currentScene()),
          goal = this.goalFor(a),
          reach = reachTo(grid, goal.tile),
          ok = t => {
            const s = grid.start(t[0] + 0.5, t[1] + 0.5),
              i = grid.idx(s[0], s[1]);
            return i >= 0 && reach[i] === 1;
          },
          to = ArriveLogic.place(kind, places, Math.random, ok);
        if (to) {
          [a.x, a.y] = to.pt;
          a.moving = false;
          a.path = [];
          if (c.calm || this.arriveLive() >= ARRIVE_MAX) return;
          this.lastArrive = to.kind;
          const r = { kind: to.kind, tile: to.tile, pt: to.pt, u: 0, dur: ArriveLogic.STYLES[to.kind].dur, e: null };
          r.e = { x: to.pt[0], y: to.pt[1], z: to.pt[0] + to.pt[1] + 0.02, a, r, f: null };
          r.e.f = () => this.drawArrive(r.e);
          a.arrive = r;
          a.status = 'entering';
          if (!this.arrivals) this.arrivals = [];
          this.arrivals.push(r.e);
          return;
        }
      }
      // in by the door of their desk's building (entryFor), their first route from its inner cell (a.from, while
      // they still stand where they came in)
      a.from = this.entryFor(a);
      [a.x, a.y] = a.from.pt;
    }
    arriveStep(a, dt) {
      const r = a.arrive;
      if (!a.leaving && !a.gone) {
        r.u += dt * this.speed;
        if (r.u < r.dur) return true;
      }
      a.arrive = null;
      a.x = r.pt[0];
      a.y = r.pt[1];
      a.moving = false;
      return false;
    }
    arriveLive() {
      const L = this.arrivals;
      if (!L) return 0;
      let j = 0;
      for (let i = 0; i < L.length; i++) {
        const e = L[i],
          a = e.a;
        if (a.arrive === e.r && !a.gone && !a.leaving) L[j++] = e;
      }
      L.length = j;
      return j;
    }
  },
);
