// The builder's command (web/edit-state.js, web/edit-tools.js): an edit of the draft taken as one step of the
// history, built once. Pure: no office-scene, no React, no DOM.
//   EditCommit.commit(s, op, selAfter, carry, force) -> State: op(draft) the new draft (or { doc, ids });
//                     selAfter(result) the selection after it (sel kept unless given). A command pushes { draft, sel }
//                     onto past (the last CAP kept), empties future, calls rebuild once, dirty true. One whose result
//                     the rules reject (an issue of class reject that the draft before did not have, or a warning
//                     an edit may not bring: HOLD, a hidden piece's box, the dock, GĐ5 final review) is not taken:
//                     draft, built and history stay, status says why; an OpError is status too. One that changes
//                     nothing is no command. force: taken whatever the rules say (Restore previous: a document of the
//                     user's, as a loaded one is; what the rules find is listed and keeps Done off). carry: a shell
//                     edit (a floor, a wall, a door): the zones' projects carried over it. The rebuild is asked
//                     rebuild(doc, s, { carry }) and does it (the page: carried() between the build and
//                     SceneLayout.preview and the rules, so what is painted and checked is the carried document),
//                     answering { built, issues, doc } with the carried doc; one that answers no doc (a test's fake) is
//                     carried here. Built once either way
//   EditCommit.snap(s)  the history's snapshot: { draft, sel }, with pathSel while a path run is selected
//   EditCommit.carried(doc, before, built) -> { doc, built }  that carry (below)
//   EditCommit.firstReject(issues, group)  the first issue of class reject, an overlap with the group being moved left
//                     out (it moves too); null for none
import { LayoutOps } from './layout-ops.js';
import { BuildZones } from './build-zones.js';
import { LayoutRulesSeason } from './layout-rules-season.js';
import { LayoutRulesDock } from './layout-rules-dock.js';

const CAP = 200;
// the warnings of a document loaded so (warn-not-reject: Done and the server take it) that an edit may not bring
const HOLD = new Set([...LayoutRulesSeason.HOLD, ...LayoutRulesDock.HOLD]);
const barred = q => q.cls === 'reject' || HOLD.has(q.code);

function firstReject(issues, group) {
  for (const q of issues) {
    if (q.cls !== 'reject') continue;
    const w = q.code === 'fit.overlap' && q.args && q.args.with;
    if (group && w && w.length && w.every(id => group.includes(id))) continue;
    return q;
  }
  return null;
}

function commit(s, op, selAfter = () => s.sel, carry = false, force = false) {
  let out;
  try {
    out = op(s.draft);
  } catch (e) {
    if (!(e instanceof LayoutOps.OpError)) throw e;
    return { ...s, drag: null, status: { code: e.code, why: e.message } };
  }
  let doc = out && out.doc ? out.doc : out;
  if (doc === s.draft) return s.drag ? { ...s, drag: null } : s;
  let r = s.rebuild(doc, s, { carry });
  // a rebuild that does not carry (a test's fake): carried here, the build's zones set again
  if (r.doc) doc = r.doc;
  else if (carry) {
    const c = carried(doc, s.built, r.built);
    if (c.doc !== doc) (doc = c.doc), (r = { ...r, built: c.built });
  }
  const had = new Set(s.issues.filter(barred).map(q => q.code + '|' + q.id)),
    bad = r.issues.find(q => barred(q) && !had.has(q.code + '|' + q.id));
  if (bad && !force) return { ...s, drag: null, status: { code: bad.code, issue: bad } };
  const past = s.past.length >= CAP ? s.past.slice(s.past.length - CAP + 1) : s.past.slice();
  past.push(snap(s));
  return {
    ...s,
    ...{ draft: doc, built: r.built, issues: r.issues, past, future: [], sel: selAfter(out), drag: null },
    ...{ dirty: true, status: null },
  };
}

// The history's snapshot of a state: { draft, sel }, and pathSel while a path run is selected (R9 Task 4)
const snap = s => (s.pathSel ? { draft: s.draft, sel: s.sel, pathSel: s.pathSel } : { draft: s.draft, sel: s.sel });

// The zones' projects carried over an edit (LayoutOps.carryZones, before: the build before it, built: the edit's):
// { doc, built }, built a copy with its zones and zoneIssues set again by the carried seeds (BuildZones.reseed: no
// flood, no build); the same doc and built when nothing moved.
function carried(doc, before, built) {
  if (!before || !before.zones || !built || !built.zones) return { doc, built };
  const next = LayoutOps.carryZones(doc, before.zones, built.zones);
  if (next === doc) return { doc, built };
  const z = BuildZones.reseed(built.zones, next.zones || []);
  return { doc: next, built: { ...built, zones: z.zones, zoneIssues: z.issues } };
}

export const EditCommit = { commit, carried, firstReject, snap, CAP, HOLD };
