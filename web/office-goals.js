// Where each agent goes next (goalFor: the desk, a sub-agent's spot by its parent, a visit, an idle spot, the way
// out), and what a new layout does to them (layoutAdopted). Split from web/office-agents.js.
import { RestroomLogic } from './restroom-logic.js';
import { SeasonLogic } from './season-logic.js';
import { EventIdle } from './event-idle.js';
import { DESKS, DOOR, IDLE_SPOTS } from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';
mixin(
  ClaudeOffice,
  class {
    goalFor(a) {
      if (a.leaving) return a.fateGoal ? { key: 'fate', ...a.fateGoal } : { key: 'exit', tile: DOOR.tile, pt: DOOR.pt };
      if (a.parent) {
        const p = this.byId(a.parent),
          d = DESKS[p ? p.desk : a.desk];
        if (!d) return this.standGoal(a);
        const subs = this.agents.filter(o => !o.leaving && o.parent === a.parent);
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
      const t = (a.status === 'talking' || a.status === 'waiting') && a.target && this.byId(a.target);
      if (t && !t.leaving && t.parent !== a.id && DESKS[t.desk]) {
        const d = DESKS[t.desk];
        const visitors = this.agents.filter(
          o =>
            !o.leaving && o.target === t.id && (o.status === 'talking' || o.status === 'waiting') && o.parent !== t.id,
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
      const d = DESKS[a.desk];
      if (a.status !== 'idle') {
        a.idleSpot = null;
        a.wcDone = false;
      } else if (!a.leaving) {
        // An index from an earlier layout is never read (spots are numbered again on each build): pick again.
        if (a.idleSpot != null && !IDLE_SPOTS[a.idleSpot]) a.idleSpot = null;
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
        const stays =
          SeasonLogic.idleStays(IDLE_SPOTS, a.idleSpot, frozen) && EventIdle.stays(IDLE_SPOTS, a.idleSpot, c);
        if (!stays && !(a.linger > 0)) a.idleSpot = null;
        // After ten minutes or so at one thing (a.idleT against a.idleFor) the person goes on to a different one.
        const was = a.idleSpot != null && a.idleT >= a.idleFor ? a.idleSpot : null;
        if (was != null) a.idleSpot = null;
        if (a.idleSpot == null || taken.has(a.idleSpot)) {
          const all = IDLE_SPOTS.map((_, i) => i).filter(i => !taken.has(i)),
            free = EventIdle.open(IDLE_SPOTS, SeasonLogic.idleOpen(IDLE_SPOTS, all, frozen), c),
            room = a.wcDone && was == null ? null : RestroomLogic.roomOf(a);
          a.idleSpot = RestroomLogic.pickIdle(
            IDLE_SPOTS,
            RestroomLogic.moveOn(IDLE_SPOTS, free, was),
            room,
            Math.random,
          );
          a.wcDone = a.wcDone && was == null;
          a.idleT = 0;
          a.idleFor = RestroomLogic.stint(Math.random);
        }
        if (a.idleSpot != null) {
          const sp = IDLE_SPOTS[a.idleSpot];
          // After the stall comes the vanity: same visit, so the visit clock keeps running (keepWc).
          if (sp.act === 'wc' && RestroomLogic.visit(a.wcT || 0) === 'wash')
            return { key: 'wash' + a.idleSpot, tile: sp.wash.tile, pt: sp.wash.pt, spot: sp, keepWc: true };
          return { key: 'idle' + a.idleSpot, tile: sp.tile, pt: sp.pt, stool: sp.stool || 0, spot: sp };
        }
      }
      if (!d) return this.standGoal(a);
      if (a.status === 'idle') return { key: 'sleep', tile: [d.gx, d.gy + 1], pt: [d.gx + 0.75, d.gy + 0.62] };
      return { key: 'seat', tile: [d.gx, d.gy + 1], pt: [d.gx + 1, d.gy + 1.45] };
    }
    // Someone with no desk in this layout (layoutAdopted sends them out; until then): stays where they stand.
    standGoal(a) {
      return { key: 'stand', tile: [Math.floor(a.x), Math.floor(a.y)], pt: [a.x, a.y] };
    }
    // A new layout was adopted (web/layout-sync.js). A desk index the layout no longer has is never kept: its owner
    // takes a free desk (and walks there), or with none left leaves ('no-desk': not brought back while the session
    // lasts), and so do the sub-agents of one who leaves. Whoever sits or sleeps at a desk is put where it now stands;
    // whoever is on the way somewhere finds the way again over the new grid. Idle spots are numbered again on each
    // build (web/build-spots.js), so whoever is not at a desk lets go of the spot they held and picks again.
    layoutAdopted() {
      const away = a => {
        a.sleeping = a.seated = false;
        a.desk = -1;
        this.leave(a, 'no-desk');
      };
      for (const a of this.agents) {
        if (a.gone || a.leaving || a.parent || DESKS[a.desk]) continue;
        a.desk = -1;
        const i = this.freeDesk();
        if (i < 0) away(a);
        else [a.desk, a.sleeping, a.seated] = [i, false, false];
      }
      for (const a of this.agents) {
        const p = a.parent && this.byId(a.parent);
        if (a.parent && !a.leaving && !a.gone) {
          if (p && !p.leaving && DESKS[p.desk]) a.desk = p.desk;
          else away(a);
        }
        const d = DESKS[a.desk];
        if (!d) {
          a.desk = -1;
          a.sleeping = a.seated = false;
        }
        if (d && a.sleeping) [a.x, a.y] = [d.gx + 0.75, d.gy + 0.62];
        else if (d && a.seated) [a.x, a.y] = [d.gx + 1, d.gy + 1.45];
        else {
          a.goalKey = null;
          a.path = [];
          a.idleSpot = null;
          a.actNow = null;
          a.wcIn = false;
          a.wcT = 0;
          a.stool = false;
        }
      }
    }
  },
);
