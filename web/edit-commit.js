// The builder's command (web/edit-state.js, web/edit-tools.js): an edit of the draft taken as one step of the
// history, built once. Pure: no office-scene, no React, no DOM.
//   EditCommit.commit(s, op, selAfter, carry) -> State: op(draft) the new draft (or { doc, ids }); selAfter(result) the
//                     selection after it (sel kept unless given). A command pushes { draft, sel } onto past (the last
//                     CAP kept), empties future, calls rebuild once, dirty true. One whose result the rules reject (an
//                     issue of class reject that the draft before did not have) is not taken: draft, built and
//                     history stay, status says why; an OpError is status too. One that changes nothing is no command.
//                     carry: a shell edit (a floor, a wall, a door): the zones' projects carried over it
//                     (LayoutOps.carryZones from the build before to the new one) and set again on the new build's
//                     zones (BuildZones.assign; nothing built twice)
//   EditCommit.firstReject(issues, group)  the first issue of class reject, an overlap with the group being moved left
//                     out (it moves too); null for none
import { LayoutOps } from './layout-ops.js';
import { BuildZones } from './build-zones.js';

const CAP = 200;

function firstReject(issues, group) {
  for (const q of issues) {
    if (q.cls !== 'reject') continue;
    const w = q.code === 'fit.overlap' && q.args && q.args.with;
    if (group && w && w.length && w.every(id => group.includes(id))) continue;
    return q;
  }
  return null;
}

function commit(s, op, selAfter = () => s.sel, carry = false) {
  let out;
  try {
    out = op(s.draft);
  } catch (e) {
    if (!(e instanceof LayoutOps.OpError)) throw e;
    return { ...s, drag: null, status: { code: e.code, why: e.message } };
  }
  let doc = out && out.doc ? out.doc : out;
  if (doc === s.draft) return s.drag ? { ...s, drag: null } : s;
  let r = s.rebuild(doc, s);
  const had = new Set(s.issues.filter(q => q.cls === 'reject').map(q => q.code + '|' + q.id)),
    bad = r.issues.find(q => q.cls === 'reject' && !had.has(q.code + '|' + q.id));
  if (bad) return { ...s, drag: null, status: { code: bad.code, issue: bad } };
  if (carry && s.built.zones && r.built.zones) {
    const kept = LayoutOps.carryZones(doc, s.built.zones, r.built.zones);
    if (kept !== doc) {
      doc = kept;
      r = { ...r, built: { ...r.built, zones: BuildZones.assign(r.built.zones, doc.zones || []) } };
    }
  }
  const past = s.past.length >= CAP ? s.past.slice(s.past.length - CAP + 1) : s.past.slice();
  past.push({ draft: s.draft, sel: s.sel });
  return {
    ...s,
    ...{ draft: doc, built: r.built, issues: r.issues, past, future: [], sel: selAfter(out), drag: null },
    ...{ dirty: true, status: null },
  };
}

export const EditCommit = { commit, firstReject, CAP };
