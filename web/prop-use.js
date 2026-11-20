// Which office props are in use (docs/specs/2026-11-08-props-idle-off-design.md): a device lights up or moves only
// while someone has arrived at it and is using it. Each prop has an index (ID) into two arrays a scene keeps: `on`
// (1 while used this tick) and `lit` (0..1, eased toward `on`), so nothing is allocated per frame.
// The table is the adopted build's (built.props.names, web/build-spots.js: the scene's legacy view carries it as
// propNames): the first 16 desks by desk index, then the devices, then the desks past 16, so every device keeps its
// index whatever the number of desks. NAMES is today's, the table of the default layout and of a scene that brings
// none; PropUse.NAMES, ID and N are the current table's, worked out again once per adopt (SceneHooks), never per
// frame. size(desks) is the arrays' length.
import { SceneHooks } from './scene-hooks.js';

const DESKS = 16;
const NAMES = [
  ...Array.from({ length: DESKS }, (_, i) => 'desk' + i),
  'fridge',
  'espresso',
  'grinder',
  'sink',
  'microwave',
  'drinkfridge',
  'island',
  'cafe0',
  'cafe1',
  'cafe2',
  'arcade0',
  'arcade1',
  'foosball',
  'basin-m0',
  'basin-m1',
  'basin-f0',
  'basin-f1',
];
// A table: each name's index (ID), and each desk's (desk[i] for 'desk' + i, in order), n names in all.
function table(names) {
  const ID = Object.create(null),
    desk = [];
  names.forEach((n, i) => (ID[n] = i));
  while (ID['desk' + desk.length] != null) desk.push(ID['desk' + desk.length]);
  return { names, ID, desk, n: names.length };
}
const TODAY = table(NAMES);
let T = TODAY;
const ID = TODAY.ID;
// A desk past the table's own lights one after the table, in desk order (a layout with more desks than its table).
const deskProp = i => (i < T.desk.length ? T.desk[i] : T.n + i - T.desk.length),
  size = desks => T.n + Math.max(0, desks - T.desk.length);
// Takes the table of `names` (a build's props.names) as the current one; none: today's.
function use(names) {
  if ((names || NAMES) === T.names) return;
  T = names ? table(names) : TODAY;
  PropUse.NAMES = T.names;
  PropUse.ID = T.ID;
  PropUse.N = T.n;
}
// The table of the scene adopted (a Built, or its legacy view), followed on every adopt.
const namesOf = s => s && (s.propNames || (s.props && s.props.names) || (s.legacy && s.legacy.propNames));
const follow = () => use(namesOf(SceneHooks.scene()));
// Seconds to light up fully, and to go fully dark (a little slower, so it eases off).
const UP = 0.3,
  DOWN = 0.6;
// A desk is in use while its owner sits at it (not asleep, not leaving; sub-agents only stand by). An idle spot's prop
// is in use once the agent has arrived there and is doing that spot's act (actNow is set only on arrival and cleared
// when the goal changes); someone still walking there does not count. A restroom visitor uses the basin of the spot's
// `wash` place while washing there. A desk past the arrays' end (made for fewer desks) is left out.
function mark(on, agents, spots) {
  on.fill(0);
  for (const a of agents) {
    if (a.leaving || a.gone) continue;
    if (!a.parent && a.seated && !a.sleeping && a.desk >= 0 && deskProp(a.desk) < on.length) on[deskProp(a.desk)] = 1;
    const s = a.idleSpot != null && a.status === 'idle' && !a.moving && a.actNow ? spots[a.idleSpot] : null;
    if (!s || a.actNow !== s.act || !a.goalKey) continue;
    const id = T.ID;
    if (s.prop != null && a.goalKey.startsWith('idle') && id[s.prop] != null) on[id[s.prop]] = 1;
    else if (s.wash && s.wash.prop != null && a.goalKey.startsWith('wash') && id[s.wash.prop] != null)
      on[id[s.wash.prop]] = 1;
  }
  return on;
}
function ease(lit, on, dt) {
  for (let i = 0; i < lit.length; i++) {
    const v = on[i] ? lit[i] + dt / UP : lit[i] - dt / DOWN;
    lit[i] = v < 0 ? 0 : v > 1 ? 1 : v;
  }
  return lit;
}
// For a scene drawn before its first step: nothing lit.
const DARK = new Float32Array(NAMES.length);
// Pantry LAYOUT entry -> prop index (-1 for furniture that is not a device): arcades and cafe tables take their
// numbered props in LAYOUT order.
function layoutProps(layout) {
  const seen = Object.create(null);
  return layout.map(([name]) => {
    const n = (seen[name] = (seen[name] || 0) + 1) - 1,
      key = name === 'arcade' ? 'arcade' + n : name === 'cafetable' ? 'cafe' + n : name;
    return ID[key] != null && ID[key] >= DESKS ? ID[key] : -1;
  });
}
export const PropUse = {
  NAMES,
  ID,
  N: NAMES.length,
  DESKS,
  UP,
  DOWN,
  DARK,
  deskProp,
  size,
  mark,
  ease,
  layoutProps,
  table,
  use,
};
SceneHooks.onBuilt(follow);
follow();
