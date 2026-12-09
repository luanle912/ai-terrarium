// The untouched default as Build opens on it (R6, PO 01/12/2026, GĐ5 final review I2): while an event or a season's
// pieces show, the pieces the build places itself in the default (LayoutBuild.eventAdds: the big tree, the church),
// its own snowmen (BuildEvent.snowmen) and its own reindeer (BuildEvent.reindeer) join it as items, so they stay
// where they stand and are the user's after Done. One base for a fresh Build open (web/office-build.js baseOf), Back
// to default and Restore previous with no island before (LayoutOps.reset / restore, web/edit-state.js). Pure: no
// office-scene, no React, no DOM.
//   LayoutSeed.seed(doc, events, built)  doc (the default) with those items joined, built its build with events (the
//                   default's own, not the user's); doc itself when none joins
//   LayoutSeed.dflt(events, size, preset, tier)  a fresh copy of that template's layout (LayoutPresets.make; classic,
//                   the island default, when the template or its size is not loaded) seeded so, then cut to tier
//                   (PresetTier.of: land | shell | full, the default; built once per size, template, tier and set of
//                   events, kept as JSON: every call parses its own copy)
import { LayoutPresets } from './layout-presets.js';
import { PresetStore } from './preset-store.js';
import { PresetTier } from './preset-tier.js';
import { LayoutBuild } from './layout-build.js';
import { BuildEvent } from './build-event.js';
import { LayoutRules } from './layout-rules.js';

// (the snowmen and reindeer stand on tiles the season picks on the island's box, not on the pieces: one on a piece or
// in a mountain's shadow would be a hard error the user never made, keeping Done off; such ones are left out, checked
// on the seeded document as the rules see it, until none is: 07/12/2026, the Small default's snowman on a piece)
function seed(doc, events, built) {
  if (!events || !events.length) return doc;
  let adds = [
    ...LayoutBuild.eventAdds(doc.items, events, doc.size),
    ...(built ? BuildEvent.snowmen(built, events) : []),
    ...(built ? BuildEvent.reindeer(built, events) : []),
  ];
  for (let round = 0; adds.length && round < 4; round++) {
    const mine = new Set(adds.map(it => it.id)),
      out = { ...doc, items: [...doc.items, ...adds] },
      bad = new Set();
    for (const q of LayoutRules.check(out, LayoutBuild.build(out, { events }), {})) {
      if (q.cls !== 'reject') continue;
      for (const id of [q.id, ...[].concat((q.args && q.args.with) || [])]) if (mine.has(id)) bad.add(id);
    }
    if (!bad.size) return out;
    adds = adds.filter(it => !bad.has(it.id));
  }
  return adds.length ? { ...doc, items: [...doc.items, ...adds] } : doc;
}

// kept per template as the store holds it: a template saved again under its id is a new object, so its layouts are
// seeded again (the store's own objects, never compared by content)
const KEPT = new WeakMap();
function dflt(events = [], size = 'm', preset = 'classic', tier = 'full') {
  const on = [...events],
    sz = size === 'xs' || size === 's' || size === 'l' ? size : 'm',
    pr = LayoutPresets.has(preset, sz) ? preset : 'classic',
    tr = PresetTier.TIERS.includes(tier) ? tier : 'full',
    k = sz + '|' + pr + '|' + tr + '|' + on.join(',');
  const owner = PresetStore.get(pr);
  if (!KEPT.has(owner)) KEPT.set(owner, new Map());
  const kept = KEPT.get(owner);
  if (!kept.has(k)) {
    const doc = LayoutPresets.make(sz, pr);
    const seeded = on.length ? seed(doc, on, LayoutBuild.build(doc, { events: on })) : doc;
    kept.set(k, JSON.stringify(PresetTier.of(seeded, tr)));
  }
  return JSON.parse(kept.get(k));
}

export const LayoutSeed = { seed, dflt };
