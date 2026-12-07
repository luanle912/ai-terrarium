// The untouched default as Build opens on it (R6, PO 01/12/2026, GĐ5 final review I2): while an event or a season's
// pieces show, the pieces the build places itself in the default (LayoutBuild.eventAdds: the big tree, the church),
// its own snowmen (BuildEvent.snowmen) and its own reindeer (BuildEvent.reindeer) join it as items, so they stay
// where they stand and are the user's after Done. One base for a fresh Build open (web/office-build.js baseOf), Back
// to default and Restore previous with no island before (LayoutOps.reset / restore, web/edit-state.js). Pure: no
// office-scene, no React, no DOM.
//   LayoutSeed.seed(doc, events, built)  doc (the default) with those items joined, built its build with events (the
//                   default's own, not the user's); doc itself when none joins
//   LayoutSeed.dflt(events)  a fresh copy of LayoutDefault.make() seeded so (built once per set of events, kept as
//                   JSON: every call parses its own copy)
import { LayoutPresets } from './layout-presets.js';
import { LayoutBuild } from './layout-build.js';
import { BuildEvent } from './build-event.js';

function seed(doc, events, built) {
  if (!events || !events.length) return doc;
  const adds = [
    ...LayoutBuild.eventAdds(doc.items, events, doc.size),
    ...(built ? BuildEvent.snowmen(built, events) : []),
    ...(built ? BuildEvent.reindeer(built, events) : []),
  ];
  return adds.length ? { ...doc, items: [...doc.items, ...adds] } : doc;
}

const KEPT = new Map();
function dflt(events = [], size = 'm', preset = 'classic') {
  const on = [...events],
    sz = size === 'xs' || size === 's' || size === 'l' ? size : 'm',
    pr = LayoutPresets.VALID.has(preset) ? preset : 'classic',
    k = sz + '|' + pr + '|' + on.join(',');
  if (!KEPT.has(k)) {
    const doc = LayoutPresets.make(sz, pr);
    KEPT.set(k, JSON.stringify(on.length ? seed(doc, on, LayoutBuild.build(doc, { events: on })) : doc));
  }
  return JSON.parse(KEPT.get(k));
}

export const LayoutSeed = { seed, dflt };
