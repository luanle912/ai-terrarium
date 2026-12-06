// Where each agent goes next (goalFor: the desk, a sub-agent's spot by its parent, a visit, an idle spot, the way
// out by the door nearest to them; with no desk, a place to stand and work). Split from web/office-agents.js; what a
// new layout does to them, and where the deskless stand, is web/office-rebuilt.js.
// goalFor runs for everyone every frame and allocates nothing (GĐ5 Q18): a desk's and a spot's goals are made once
// per scene, the rest kept on the person (a.goals) and filled in; what is made only when something changes is made
// apart, in goalsOf (once a person), keyOf (a goal's name, when its place by a desk changes), fateOf (when a way out
// is picked) and idlePick (a new idle spot), so that tests/frame-alloc.test.mjs tells them from the frame's.
import { RestroomLogic } from './restroom-logic.js';
import { SeasonLogic } from './season-logic.js';
import { EventIdle } from './event-idle.js';
import { DESKS, IDLE_SPOTS } from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';
import { memoScene } from './scene-hooks.js';
import { SceneKeys } from './office-rebuilt.js';
import { deskCell, deskCellX, deskCellY, deskPt, deskRot, deskX, deskY } from './desk-at.js';
import { Rot } from './rot.js';

// The places beside a desk ([tile, pt] from its anchor, as today's numbers: web/desk-at.js swaps them for a flipped
// one): a sub-agent's (further rows 1.2 along its front), a visitor's.
const SUB_SPOTS = [
  [
    [2, 0],
    [2.45, 0.55],
  ],
  [
    [2, 1.2],
    [2.45, 1.7],
  ],
  [
    [0.8, 2.2],
    [1.3, 2.6],
  ],
  [
    [2, 2.2],
    [2.45, 2.7],
  ],
  [
    [-0.2, 2.2],
    [0.3, 2.6],
  ],
];
const VISIT_SPOTS = [
  [
    [2, 0],
    [2.45, 0.55],
  ],
  [
    [2, 1],
    [2.45, 1.5],
  ],
  [
    [2, 2],
    [2.4, 2.3],
  ],
];
// The current scene's goals at each desk (seat, sleep) and idle spot (idle, and wash after a stall), made once.
const fixed = memoScene(() => ({
  seat: DESKS.map(d => {
    const r = deskRot(d);
    return { key: 'seat', tile: deskCell(d, 0, 1), pt: deskPt(d, 1, 1.45), r, seatFront: Rot.isBack(r, 'sw') };
  }),
  sleep: DESKS.map(d => ({ key: 'sleep', tile: deskCell(d, 0, 1), pt: deskPt(d, 0.75, 0.62), r: deskRot(d) })),
  idle: IDLE_SPOTS.map((sp, i) => ({ key: 'idle' + i, tile: sp.tile, pt: sp.pt, stool: sp.stool || 0, spot: sp })),
  wash: IDLE_SPOTS.map((sp, i) =>
    sp.wash ? { key: 'wash' + i, tile: sp.wash.tile, pt: sp.wash.pt, spot: sp, keepWc: true } : null,
  ),
}));
// A person's own goals, filled in as they change: waiting where they stand, beside a parent's desk, at a visit, on the
// way out (by a door, or to a fate's spot)
// (the desk it was worked out at kept as its numbers, gx, gy, r: no desk object of a scene since left held, review L3)
const place = key => ({ key, tile: [0, 0], pt: [0, 0], by: null, slot: -1, gx: NaN, gy: NaN, r: -1 });
const moved = (g, d) => g.gx !== d.gx || g.gy !== d.gy || g.r !== deskRot(d);
const goalsOf = a =>
  a.goals ||
  (a.goals = {
    hold: { key: 'hold', tile: [0, 0], pt: [0, 0] },
    sub: place(''),
    visit: place(''),
    exit: { key: 'exit', tile: null, pt: null },
    fate: null,
    fateOf: null,
  });
const keyOf = (kind, id, slot) => kind + id + '-' + slot;
const fateOf = (f, via) => ({ key: 'fate', ...f, via });
// (who is counted beside a parent's desk, and at a visit to t's: today's lists, by which a place is picked)
const besideParent = (o, parent) => !o.leaving && o.parent === parent && !o.subDesk;
const visiting = (o, t) =>
  !o.leaving && o.target === t.id && (o.status === 'talking' || o.status === 'waiting') && o.parent !== t.id;
// whether someone other than a is idle at spot i (today's Set of their spots, as flags; one array, filled per call)
let TAKEN = new Uint8Array(64);
// the place beside desk d at (u, v) as today's numbers, one row (1.2 along the desk's front, x beside a flipped one)
// out per `row`, written into g
function besideDesk(g, d, u, v, row) {
  const r = deskRot(d),
    [fx, fy] = Rot.frontVec(r, 'sw');
  g.tile[0] = deskCellX(d, u[0], u[1]) + fx * row * 1.2;
  g.tile[1] = deskCellY(d, u[0], u[1]) + fy * row * 1.2;
  g.pt[0] = deskX(d, v[0], v[1]) + fx * row * 1.2;
  g.pt[1] = deskY(d, v[0], v[1]) + fy * row * 1.2;
  (g.gx = d.gx), (g.gy = d.gy), (g.r = r);
}
mixin(
  ClaudeOffice,
  class {
    goalFor(a) {
      if (a.leaving) {
        // (out of the door they leave by first, when they stand in its building and the spot is not: FW3 B3)
        if (a.fateGoal) {
          const G = goalsOf(a);
          if (G.fateOf !== a.fateGoal) (G.fate = fateOf(a.fateGoal, null)), (G.fateOf = a.fateGoal);
          G.fate.via = this.fateVia(a);
          return G.fate;
        }
        // out by the door nearest to them, or the dock (a.exitAt, set as they left: web/office-zones.js exitFor)
        const e = a.exitAt || (a.exitAt = this.exitFor(a)),
          g = goalsOf(a).exit;
        g.tile = e.tile;
        g.pt = e.pt;
        return g;
      }
      // (a sub-agent at a desk of its own, GĐ5 Q6: on as anyone with a desk)
      if (a.parent && !a.subDesk) return this.subGoal(a);
      const t = (a.status === 'talking' || a.status === 'waiting') && a.target && this.byId(a.target);
      if (t && !t.leaving && t.parent !== a.id && DESKS[t.desk]) return this.visitGoal(a, t);
      const d = DESKS[a.desk];
      if (a.status !== 'idle') {
        a.idleSpot = a.spotKey = null;
        a.wcDone = false;
      } else if (!a.leaving) {
        const g = this.idleGoal(a);
        if (g) return g;
      }
      if (!d) return this.standGoal(a);
      // (a turned desk's, web/desk-at.js: its sitter is mirrored by the workstation at r 3, web/office-decor.js; its
      // sleeper is drawn for its turn, drawSleeperRot)
      return (a.status === 'idle' ? fixed().sleep : fixed().seat)[a.desk];
    }
    // A sub-agent: beside its parent's desk; a standing parent: its sub-agent stands in its group.
    subGoal(a) {
      const p = this.byId(a.parent),
        d = DESKS[p ? p.desk : a.desk];
      // a standing parent: its sub-agent stands beside it (the parent's place taken first, if it has none yet)
      if (!d) {
        if (p && p.standAt == null && !p.leaving) this.standGoal(p);
        return this.standGoal(a, p);
      }
      // (those beside it: a sub-agent at a desk of its own takes no place here, GĐ5 Q6; its place among them, counted)
      const list = this.agents;
      let slot = 0,
        i = 0;
      for (; i < list.length && list[i] !== a; i++) if (besideParent(list[i], a.parent)) slot++;
      if (i === list.length || !besideParent(a, a.parent)) slot = 0;
      const g = goalsOf(a).sub;
      if (g.by !== a.parent || g.slot !== slot || moved(g, d)) {
        const s = SUB_SPOTS[slot % SUB_SPOTS.length];
        besideDesk(g, d, s[0], s[1], Math.floor(slot / SUB_SPOTS.length));
        if (g.by !== a.parent || g.slot !== slot) g.key = keyOf('sub', a.parent, slot);
        (g.by = a.parent), (g.slot = slot);
      }
      return g;
    }
    // A visit to someone's desk (talking, waiting): one of three places beside it.
    visitGoal(a, t) {
      const d = DESKS[t.desk],
        list = this.agents;
      // (its place among those visiting, counted: none when it is not one of them)
      let slot = 0,
        i = 0;
      for (; i < list.length && list[i] !== a; i++) if (visiting(list[i], t)) slot++;
      if (i === list.length || !visiting(a, t)) slot = 0;
      slot %= 3;
      const g = goalsOf(a).visit;
      if (g.by !== t.id || g.slot !== slot || moved(g, d)) {
        const v = VISIT_SPOTS[slot];
        besideDesk(g, d, v[0], v[1], 0);
        if (g.by !== t.id || g.slot !== slot) g.key = keyOf('visit', t.id, slot);
        (g.by = t.id), (g.slot = slot);
      }
      return g;
    }
    // Someone idle: their idle spot, or null (none free: on to their desk, or their place to stand).
    idleGoal(a) {
      // An index past the end (an event's spot, the event over: its build adopted without layoutAdopted): pick again.
      if (a.idleSpot != null && !IDLE_SPOTS[a.idleSpot]) a.idleSpot = null;
      // Whoever was at a spot a new layout took away waits a moment where they stand (a.hold, web/office-rebuilt.js).
      if (a.idleSpot == null && a.hold > 0) {
        const g = goalsOf(a).hold;
        (g.tile[0] = Math.floor(a.x)), (g.tile[1] = Math.floor(a.y)), (g.pt[0] = a.x), (g.pt[1] = a.y);
        return g;
      }
      const n = IDLE_SPOTS.length,
        list = this.agents;
      if (TAKEN.length < n) TAKEN = new Uint8Array(n * 2);
      const taken = TAKEN.fill(0, 0, n);
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        if (o !== a && !o.leaving && o.status === 'idle' && o.idleSpot != null && o.idleSpot < n) taken[o.idleSpot] = 1;
      }
      // A restroom visit is short: once it is over the person moves on, and does not go back while still idle.
      if (a.idleSpot != null && IDLE_SPOTS[a.idleSpot].act === 'wc' && RestroomLogic.visit(a.wcT || 0) === 'done') {
        a.idleSpot = null;
        a.wcDone = true;
      }
      // On the frozen lakes nobody fishes or bathes: whoever is there leaves (SeasonLogic.idleStays).
      // The Christmas event's own spots are open by the look, the snow and the ice (EventIdle.open).
      const frozen = SeasonLogic.look(this.seasonNow()).frozen,
        c = this.idleCtx(frozen);
      // (Someone the Look just sent away lingers a moment first, a.linger seconds: web/office-look.js.)
      const stays = SeasonLogic.idleStays(IDLE_SPOTS, a.idleSpot, frozen) && EventIdle.stays(IDLE_SPOTS, a.idleSpot, c);
      if (!stays && !(a.linger > 0)) a.idleSpot = null;
      // After ten minutes or so at one thing (a.idleT against a.idleFor) the person goes on to a different one.
      const was = a.idleSpot != null && a.idleT >= a.idleFor ? a.idleSpot : null;
      if (was != null) a.idleSpot = null;
      if (a.idleSpot == null || taken[a.idleSpot]) this.idlePick(a, was, frozen, c, taken);
      // the spot held by its key: what a layout that moves or removes spots keeps (layoutAdopted)
      a.spotKey = SceneKeys.spotKey(a.idleSpot);
      if (a.idleSpot != null) {
        const sp = IDLE_SPOTS[a.idleSpot];
        // After the stall comes the vanity: same visit, so the visit clock keeps running (keepWc).
        if (sp.act === 'wc' && RestroomLogic.visit(a.wcT || 0) === 'wash') return fixed().wash[a.idleSpot];
        return fixed().idle[a.idleSpot];
      }
      return null;
    }
    // A new idle spot for a (was: the one they stayed at long enough, or null): men use WC NAM and women WC NỮ
    // (RestroomLogic.roomOf); about one idle choice in four is a free stall there.
    idlePick(a, was, frozen, c, taken) {
      const all = IDLE_SPOTS.map((_, i) => i).filter(i => !taken[i]),
        free = EventIdle.open(IDLE_SPOTS, SeasonLogic.idleOpen(IDLE_SPOTS, all, frozen), c),
        room = a.wcDone && was == null ? null : RestroomLogic.roomOf(a);
      a.idleSpot = RestroomLogic.pickIdle(IDLE_SPOTS, RestroomLogic.moveOn(IDLE_SPOTS, free, was), room, Math.random);
      a.wcDone = a.wcDone && was == null;
      a.idleT = 0;
      a.idleFor = RestroomLogic.stint(Math.random);
    }
  },
);
