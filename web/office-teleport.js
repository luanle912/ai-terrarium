// The teleports back to work (web/teleport-logic.js plans and steps them, web/office-draw-teleport.js draws them), as
// the page and every island of the world view ask for them (web/island-scene.js SCENE_METHODS):
//   tpPlan(a, key, prev)  the agent's teleport for a goal change, or null; `prev` is the agent before the change reset
//                         it. The chairs and stair cells it keeps clear are the scene's own, read when asked: the
//                         desks and stairs move with Build mode and differ from island to island (adopt,
//                         office-scene.js)
//   tpHoliday(now)        the holiday this page shows, for TpStyles (web/tp-styles.js useHoliday)
import { TeleportLogic } from './teleport-logic.js';
import { TpStyles } from './tp-styles.js';
import { Moment } from './moment.js';
import { DESKS, STAIRS } from './office-scene.js';
import { deskX, deskY } from './desk-at.js';
import { ClaudeOffice, mixin } from './office.js';

// The chairs (a desk's seat, turned with it: web/desk-at.js) of the scene's desks.
const chairsOf = desks => desks.map(d => [deskX(d, 1, 1.45), deskY(d, 1, 1.45)]);
// The stairs' cells (as web/layout-reach.js stairCells): a teleport landing there would lie across the steps.
const stepsOf = stairs =>
  stairs.flatMap(s =>
    Array.from({ length: s.len }, (_, k) =>
      s.side === 'east' ? [s.x + 0.5, s.y + k + 0.5] : [s.x + k + 0.5, s.y + 0.5],
    ),
  );

mixin(
  ClaudeOffice,
  class {
    tpPlan(a, key, prev) {
      const c = { prev, key, agents: this.agents, chairs: chairsOf(DESKS), stairs: stepsOf(STAIRS), speed: this.speed };
      return TeleportLogic.plan(a, c);
    }
    // The moment (web/moment.js) at `now`, worked out afresh, as planning may run before this frame's computeMoment and
    // eventNow would block the tree's cells.
    tpHoliday(now) {
      const { seasonChoice, seasonPreview, eventChoice, eventPreview } = this,
        date = new Date(now),
        m = Moment.at({ date, now, seasonChoice, seasonPreview, eventChoice, eventPreview, df: 1, snow: 0 });
      return TpStyles.holidayOf(m.holiday || 'default', m.event);
    }
  },
);
