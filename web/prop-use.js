// Which office props are in use (docs/specs/2026-11-08-props-idle-off-design.md): a device lights up or moves only
// while someone has arrived at it and is using it. Each prop has an index (ID) into two arrays a scene keeps: `on`
// (1 while used this tick) and `lit` (0..1, eased toward `on`), so nothing is allocated per frame.
// The table is the adopted build's (built.props.names, web/build-spots.js: the scene's legacy view carries it as
// propNames): the first 16 desks by desk index, then the devices, then the desks past 16, so every device keeps its
// index whatever the number of desks. NAMES is today's, the table of the default layout and of a scene that brings
// none; PropUse.NAMES, ID and N are the current table's, worked out again once per adopt (SceneHooks), never per
// frame. size(desks) is the arrays' length. DARK, nothing lit, is as long as the adopted scene's arrays.
import { SceneHooks } from './scene-hooks.js';
import { SceneLayout } from './scene-layout.js';

// today's table: the default layout's (built.props.names of LayoutBuild.build(LayoutDefault.make())): its 16 desks,
// then the devices in document order
const NAMES = SceneLayout.todayProps();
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
// The table of the scene adopted (a Built, or its legacy view), followed on every adopt, and DARK sized to its desks.
const namesOf = s => s && (s.propNames || (s.props && s.props.names) || (s.legacy && s.legacy.propNames));
const desksOf = s => (s && (s.DESKS || (s.legacy && s.legacy.DESKS) || s.desks)) || [];
// For a scene drawn before its first step: nothing lit (made again only when the arrays' length changes).
let DARK = new Float32Array(NAMES.length);
// Each scene's table and DARK, kept by scene (a WeakMap): the hub's islands, drawn each with its own Built
// (SceneLayout.withBuilt) in turn, find theirs again on every swap, and a Built no longer referenced takes its own
// with it.
const KEPT = new WeakMap();
function follow() {
  const s = SceneHooks.scene(),
    k = s && KEPT.get(s);
  if (k) {
    if (k.T !== T) {
      T = k.T;
      PropUse.NAMES = T.names;
      PropUse.ID = T.ID;
      PropUse.N = T.n;
    }
    PropUse.DARK = DARK = k.dark;
    return;
  }
  use(namesOf(s));
  const n = size(desksOf(s).length);
  if (DARK.length !== n) PropUse.DARK = DARK = new Float32Array(n);
  if (s) KEPT.set(s, { T, dark: DARK });
}
// Seconds to light up fully, and to go fully dark (a little slower, so it eases off).
const UP = 0.3,
  DOWN = 0.6;
// A desk is in use while its owner sits at it (not asleep, not leaving; a sub-agent beside its parent only stands by,
// one at a desk of its own, GĐ5 Q6, is its owner). An idle spot's prop
// is in use once the agent has arrived there and is doing that spot's act (actNow is set only on arrival and cleared
// when the goal changes); someone still walking there does not count. A restroom visitor uses the basin of the spot's
// `wash` place while washing there. A desk past the arrays' end (made for fewer desks) is left out.
function mark(on, agents, spots) {
  on.fill(0);
  for (const a of agents) {
    if (a.leaving || a.gone) continue;
    if ((!a.parent || a.subDesk) && a.seated && !a.sleeping && a.desk >= 0 && deskProp(a.desk) < on.length)
      on[deskProp(a.desk)] = 1;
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
export const PropUse = {
  NAMES,
  ID: TODAY.ID,
  N: NAMES.length,
  UP,
  DOWN,
  DARK,
  deskProp,
  size,
  mark,
  ease,
  table,
  use,
};
SceneHooks.onBuilt(follow);
follow();
