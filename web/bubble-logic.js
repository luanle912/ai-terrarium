// Speech bubbles: an agent "says" a line when its activity changes, then the bubble fades, so a crowded office is
// not buried under labels. Kept DOM-free so tests/bubble-logic.test.mjs can run it.
const SHOW_MS = 6000,
  FADE_MS = 600,
  COOL_MS = 15000,
  MAX_TALKING = 4;
// What counts as a new line: the status, plus the tool for work and the activity for a break with the words it is
// said in (`say`: the Look may change them, coffee -> cocoa). A tool change while still working is a minor change
// and waits out COOL_MS; any status change speaks at once.
function topic(a) {
  if (a.status === 'working') return 'working:' + ((a.tool && a.tool[0]) || '');
  if (a.status === 'idle') return 'idle:' + (a.actNow || '') + (a.say ? ':' + a.say : '');
  if (a.status === 'talking' || a.status === 'waiting') return a.status + ':' + (a.target || '');
  return a.status;
}
// mem: Map kept between calls. agents: [{id, status, tool, actNow, say, target, pinned}], pinned = always shown
// (needs approval, error, selected, hovered). Returns Map id -> 'show' | 'fade'; agents not in it have no bubble.
function step(mem, agents, now) {
  const ids = new Set();
  for (const a of agents) {
    ids.add(a.id);
    const key = topic(a);
    let m = mem.get(a.id);
    // On first sight only a session that is just clocking in speaks; the rest of an already busy office stays quiet.
    if (!m) {
      m = { key, status: a.status, until: -Infinity, cool: -Infinity, at: -Infinity };
      mem.set(a.id, m);
      if (a.status === 'entering') {
        m.until = now + SHOW_MS;
        m.cool = now + COOL_MS;
        m.at = now;
      }
      continue;
    }
    if (key !== m.key) {
      if (a.status !== m.status || now >= m.cool) {
        m.until = now + SHOW_MS;
        m.cool = now + COOL_MS;
        m.at = now;
      }
      m.key = key;
      m.status = a.status;
    }
  }
  for (const id of [...mem.keys()]) if (!ids.has(id)) mem.delete(id);
  const talking = agents
    .filter(a => !a.pinned && now < mem.get(a.id).until)
    .sort((x, y) => mem.get(y.id).at - mem.get(x.id).at);
  for (const a of talking.slice(MAX_TALKING)) mem.get(a.id).until = now;
  const out = new Map();
  for (const a of agents) {
    if (a.pinned) {
      out.set(a.id, 'show');
      continue;
    }
    const left = mem.get(a.id).until - now;
    if (left > 0) out.set(a.id, 'show');
    else if (left > -FADE_MS) out.set(a.id, 'fade');
  }
  return out;
}
// One bubble a standing group (FW3 B4): of the agents in a group (group >= 0, the index of their group to stand in;
// -1 at a desk or anywhere else) one speaker keeps a bubble: the one picked (selected or hovered) before the rest,
// then whoever last began a new line (mem's at, as step keeps it), a tie the first in the list; as another speaks,
// the bubble moves to them. Asking for approval or failing (urgent) is never hushed, and never the speaker: shown
// besides (FW3 review 2). Hand in only the agents whose bubble is drawn (review 6: a speaker with nothing to show
// would leave the group silent). Returns the Set of ids to keep quiet.
function quiet(mem, agents) {
  const best = new Map(),
    out = new Set();
  const at = a => {
    const m = mem.get(a.id);
    return m ? m.at : -Infinity;
  };
  for (const a of agents) {
    if (!(a.group >= 0) || a.urgent) continue;
    const b = best.get(a.group);
    if (!b || (a.pick && !b.pick) || (!!a.pick === !!b.pick && at(a) > at(b))) best.set(a.group, a);
  }
  for (const a of agents) if (a.group >= 0 && !a.urgent && best.get(a.group) !== a) out.add(a.id);
  return out;
}
// The bubbles drawn this frame moved apart in screen space (FW3 fix round): bubble i stands on its anchor (x[i], y[i])
// = the middle of its bottom edge, w[i] x h[i] in the same units. In the order given (approval and errors first, so
// they keep their place), each bubble that overlaps one before it moves up by its height and `gap`, again while it
// still overlaps, so later ones stack above earlier ones; at most `cap` heights (and gaps) in all. Moves y in place;
// allocates nothing (typed arrays the caller keeps).
function spread(n, x, y, w, h, gap, cap) {
  for (let i = 1; i < n; i++) {
    const step = h[i] + gap,
      most = cap * step;
    let moved = 0;
    for (let j = 0; j < i; j++) {
      const apart = Math.abs(x[i] - x[j]) * 2 >= w[i] + w[j] || y[i] - h[i] >= y[j] || y[j] - h[j] >= y[i];
      if (apart) continue;
      if (moved + step > most) break;
      y[i] -= step;
      moved += step;
      j = -1; // (looked at again from the first)
    }
  }
}
// Settings choice, remembered under STORAGE_KEY: 'speech' (compact: agents at work keep their bubble, a break speaks
// a line and fades), 'always', 'off' (only approvals, errors, the selected and the hovered agent).
const MODES = ['speech', 'always', 'off'],
  STORAGE_KEY = 'terrarium-bubbles';
const BUSY = new Set(['working', 'thinking', 'talking', 'waiting']);
export const BubbleLogic = {
  SHOW_MS,
  FADE_MS,
  COOL_MS,
  MAX_TALKING,
  MODES,
  STORAGE_KEY,
  BUSY,
  topic,
  step,
  quiet,
  spread,
};
