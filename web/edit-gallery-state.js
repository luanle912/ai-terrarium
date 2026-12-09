// The template gallery's part of the builder's reducer (web/edit-state.js; spec 2026-12-09-island-presets-foundation-
// design.md §3). Pure.
//   apply(s, preset, tier)  the draft replaced by that template of the island's size cut to tier, as one command
//                     (Ctrl+Z takes it back whole); the confirm of a template (reset/preset) ends here too
//   step(s, a, undo)  the gallery's actions, s itself for any other:
//     { type: 'galleryTier', tier }   the tier the next Try applies (land | shell | full)
//     { type: 'presetTry', preset, tier? }  apply, and the Keep / Back bar shown (s.tryBar: the draft it made)
//     { type: 'presetKeep' }          the bar gone, the island kept
//     { type: 'presetBack' }          while the draft is still the one Try made: undo (undo(s), the reducer's own);
//                                     the bar gone either way
//     { type: 'kitPlace', kit }       a kit's pieces put down (LayoutStamp.add) on the first spot near the island's
//                                     middle where each one fits (s.fits, no build), as one command, selected so the
//                                     group can be dragged where wanted. A spot whose build a new hard issue
//                                     would bar is passed over (TRIES at most); over a limit (a piece's or a group's),
//                                     or no spot: the status says which
//   tryOpen(s)        whether the bar shows: a Try whose draft is still the one shown (any other edit closes it)
import { EditCommit } from './edit-commit.js';
import { LayoutOps } from './layout-ops.js';
import { LayoutSeed } from './layout-seed.js';
import { LayoutPresets } from './layout-presets.js';
import { PresetTier } from './preset-tier.js';
import { PresetStore } from './preset-store.js';
import { LayoutStamp } from './layout-stamp.js';
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';

const tierOf = t => (PresetTier.TIERS.includes(t) ? t : 'full');

function apply(s, preset, tier) {
  return EditCommit.commit(
    { ...s, tool: 'select', placing: null },
    doc => LayoutOps.reset(doc, 'default', { base: LayoutSeed.dflt(s.events, doc.size, preset, tierOf(tier)) }),
    () => [],
  );
}

const tryOpen = s => !!s.tryBar && s.tryBar.draft === s.draft;

const TRIES = 12;
const KIT_ROOM = Object.freeze({ code: 'kit.room', cls: 'reject', id: null, key: 'build.kit.room' });
function kitPlace(s, id) {
  const kit = PresetStore.get(id);
  if (!kit || kit.kind !== 'kit') return s;
  try {
    LayoutStamp.add(s.draft, kit, 0, 0);
  } catch (e) {
    if (!(e instanceof LayoutOps.OpError)) throw e;
    return { ...s, status: { code: e.code, why: e.message } };
  }
  // each standing piece with its own turn, as a copy's spot is checked (web/edit-state.js dup)
  const ground = kit.items.filter(it => it.x !== undefined).map(it => ({ ...it, r: Rot.of(it, Catalog.get(it.d)) }));
  let tries = 0;
  for (const [dx, dy] of LayoutStamp.near(s.draft, kit)) {
    const fits = ground.every(
      it => !EditCommit.firstReject(s.fits(s.built, { d: it.d, x: it.x + dx, y: it.y + dy, r: it.r }), null),
    );
    if (!fits) continue;
    const out = EditCommit.commit(
      { ...s, tool: 'select', placing: null },
      doc => LayoutStamp.add(doc, kit, dx, dy),
      o => o.ids,
    );
    if (out.draft !== s.draft) return out;
    // a limit (a group's, as the rules count it) is the same at every spot: said at once, as the kit's (the rules' own
    // line counts the island as if the kit were in: "6 / 5, remove 1" before anything was put down)
    if (out.status && /^limit\./.test(out.status.code)) {
      const a = (out.status.issue && out.status.issue.args) || {};
      const issue = { code: 'kit.limit', cls: 'reject', id: null, args: { code: out.status.code, d: a.d, max: a.max } };
      return { ...out, status: { code: issue.code, issue } };
    }
    if (++tries >= TRIES) break;
  }
  return { ...s, status: { code: KIT_ROOM.code, issue: KIT_ROOM } };
}

function step(s, a, undo) {
  switch (a.type) {
    case 'galleryTier':
      return PresetTier.TIERS.includes(a.tier) ? { ...s, gallery: { ...s.gallery, tier: a.tier } } : s;
    case 'presetTry': {
      if (!LayoutPresets.has(a.preset, s.draft.size || 'm')) return s;
      const out = apply(s, a.preset, a.tier || (s.gallery && s.gallery.tier));
      return out.draft === s.draft ? out : { ...out, tryBar: { preset: a.preset, draft: out.draft } };
    }
    case 'kitPlace':
      return kitPlace(s, a.kit);
    case 'presetKeep':
      return s.tryBar ? { ...s, tryBar: null } : s;
    case 'presetBack':
      return tryOpen(s) ? { ...undo(s), tryBar: null } : s.tryBar ? { ...s, tryBar: null } : s;
    default:
      return s;
  }
}

export const EditGalleryState = { apply, step, tryOpen };
