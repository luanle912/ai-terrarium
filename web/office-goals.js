// Where each agent goes next (goalFor: the desk, a sub-agent's spot by its parent, a visit, an idle spot, the way
// out by the door nearest to them; with no desk, a place to stand and work). Split from web/office-agents.js; what a
// new layout does to them, and where the deskless stand, is web/office-rebuilt.js.
import { RestroomLogic } from './restroom-logic.js';
import { SeasonLogic } from './season-logic.js';
import { EventIdle } from './event-idle.js';
import { DESKS, IDLE_SPOTS } from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';
import { SceneKeys } from './office-rebuilt.js';
mixin(
  ClaudeOffice,
  class {
    goalFor(a) {
      if (a.leaving) {
        if (a.fateGoal) return { key: 'fate', ...a.fateGoal };
        // out by the door nearest to them, or the dock (a.exitAt, set as they left: web/office-zones.js exitFor)
        const e = a.exitAt || (a.exitAt = this.exitFor(a));
        return { key: 'exit', tile: e.tile, pt: e.pt };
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
      if (a.status === 'idle') return { key: 'sleep', tile: [d.gx, d.gy + 1], pt: [d.gx + 0.75, d.gy + 0.62] };
      return { key: 'seat', tile: [d.gx, d.gy + 1], pt: [d.gx + 1, d.gy + 1.45] };
    }
    // (goalFor's parts that make lists: apart, so that goalFor itself, the one every standing person's frame runs,
    // keeps nothing for a closure and allocates nothing on the way to standGoal, GĐ5 Q18)
    // A sub-agent: beside its parent's desk; a standing parent: its sub-agent stands in its group.
    subGoal(a) {
      const p = this.byId(a.parent),
        d = DESKS[p ? p.desk : a.desk];
      // a standing parent: its sub-agent stands beside it (the parent's place taken first, if it has none yet)
      if (!d) {
        if (p && p.standAt == null && !p.leaving) this.standGoal(p);
        return this.standGoal(a, p);
      }
      // (those beside it: a sub-agent at a desk of its own takes no place here, GĐ5 Q6)
      const subs = this.agents.filter(o => !o.leaving && o.parent === a.parent && !o.subDesk);
      const slot = Math.max(0, subs.indexOf(a));
      const baseSpots = [
        [
          [d.gx + 2, d.gy],
          [d.gx + 2.45, d.gy + 0.55],
        ],
        [
          [d.gx + 2, d.gy + 1.2],
          [d.gx + 2.45, d.gy + 1.7],
        ],
        [
          [d.gx + 0.8, d.gy + 2.2],
          [d.gx + 1.3, d.gy + 2.6],
        ],
        [
          [d.gx + 2, d.gy + 2.2],
          [d.gx + 2.45, d.gy + 2.7],
        ],
        [
          [d.gx - 0.2, d.gy + 2.2],
          [d.gx + 0.3, d.gy + 2.6],
        ],
      ];
      const si = slot % baseSpots.length,
        row = Math.floor(slot / baseSpots.length);
      const s = baseSpots[si];
      return {
        key: 'sub' + a.parent + '-' + slot,
        tile: [s[0][0], s[0][1] + row * 1.2],
        pt: [s[1][0], s[1][1] + row * 1.2],
      };
    }
    // A visit to someone's desk (talking, waiting): one of three places beside it.
    visitGoal(a, t) {
      const d = DESKS[t.desk];
      const visitors = this.agents.filter(
        o => !o.leaving && o.target === t.id && (o.status === 'talking' || o.status === 'waiting') && o.parent !== t.id,
      );
      const slot = Math.max(0, visitors.indexOf(a)) % 3;
      const spots = [
        [
          [d.gx + 2, d.gy],
          [d.gx + 2.45, d.gy + 0.55],
        ],
        [
          [d.gx + 2, d.gy + 1],
          [d.gx + 2.45, d.gy + 1.5],
        ],
        [
          [d.gx + 2, d.gy + 2],
          [d.gx + 2.4, d.gy + 2.3],
        ],
      ];
      return { key: 'visit' + t.id + '-' + slot, tile: spots[slot][0], pt: spots[slot][1] };
    }
    // Someone idle: their idle spot, or null (none free: on to their desk, or their place to stand).
    idleGoal(a) {
      // An index past the end (an event's spot, the event over: its build adopted without layoutAdopted): pick again.
      if (a.idleSpot != null && !IDLE_SPOTS[a.idleSpot]) a.idleSpot = null;
      // Whoever was at a spot a new layout took away waits a moment where they stand (a.hold, web/office-rebuilt.js).
      if (a.idleSpot == null && a.hold > 0)
        return { key: 'hold', tile: [Math.floor(a.x), Math.floor(a.y)], pt: [a.x, a.y] };
      const taken = new Set(
        this.agents
          .filter(o => o !== a && !o.leaving && o.status === 'idle' && o.idleSpot != null)
          .map(o => o.idleSpot),
      );
      // A restroom visit is short: once it is over the person moves on, and does not go back while still idle.
      if (a.idleSpot != null && IDLE_SPOTS[a.idleSpot].act === 'wc' && RestroomLogic.visit(a.wcT || 0) === 'done') {
        a.idleSpot = null;
        a.wcDone = true;
      }
      // Men use WC NAM and women WC NỮ (RestroomLogic.roomOf); about one idle choice in four is a free stall there.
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
      if (a.idleSpot == null || taken.has(a.idleSpot)) {
        const all = IDLE_SPOTS.map((_, i) => i).filter(i => !taken.has(i)),
          free = EventIdle.open(IDLE_SPOTS, SeasonLogic.idleOpen(IDLE_SPOTS, all, frozen), c),
          room = a.wcDone && was == null ? null : RestroomLogic.roomOf(a);
        a.idleSpot = RestroomLogic.pickIdle(IDLE_SPOTS, RestroomLogic.moveOn(IDLE_SPOTS, free, was), room, Math.random);
        a.wcDone = a.wcDone && was == null;
        a.idleT = 0;
        a.idleFor = RestroomLogic.stint(Math.random);
      }
      // the spot held by its key: what a layout that moves or removes spots keeps (layoutAdopted)
      a.spotKey = SceneKeys.spotKey(a.idleSpot);
      if (a.idleSpot != null) {
        const sp = IDLE_SPOTS[a.idleSpot];
        // After the stall comes the vanity: same visit, so the visit clock keeps running (keepWc).
        if (sp.act === 'wc' && RestroomLogic.visit(a.wcT || 0) === 'wash')
          return { key: 'wash' + a.idleSpot, tile: sp.wash.tile, pt: sp.wash.pt, spot: sp, keepWc: true };
        return { key: 'idle' + a.idleSpot, tile: sp.tile, pt: sp.pt, stool: sp.stool || 0, spot: sp };
      }
      return null;
    }
  },
);
