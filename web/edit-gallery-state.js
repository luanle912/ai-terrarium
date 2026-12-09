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
//   tryOpen(s)        whether the bar shows: a Try whose draft is still the one shown (any other edit closes it)
import { EditCommit } from './edit-commit.js';
import { LayoutOps } from './layout-ops.js';
import { LayoutSeed } from './layout-seed.js';
import { LayoutPresets } from './layout-presets.js';
import { PresetTier } from './preset-tier.js';

const tierOf = t => (PresetTier.TIERS.includes(t) ? t : 'full');

function apply(s, preset, tier) {
  return EditCommit.commit(
    { ...s, tool: 'select', placing: null },
    doc => LayoutOps.reset(doc, 'default', { base: LayoutSeed.dflt(s.events, doc.size, preset, tierOf(tier)) }),
    () => [],
  );
}

const tryOpen = s => !!s.tryBar && s.tryBar.draft === s.draft;

function step(s, a, undo) {
  switch (a.type) {
    case 'galleryTier':
      return PresetTier.TIERS.includes(a.tier) ? { ...s, gallery: { ...s.gallery, tier: a.tier } } : s;
    case 'presetTry': {
      if (!LayoutPresets.has(a.preset, s.draft.size || 'm')) return s;
      const out = apply(s, a.preset, a.tier || (s.gallery && s.gallery.tier));
      return out.draft === s.draft ? out : { ...out, tryBar: { preset: a.preset, draft: out.draft } };
    }
    case 'presetKeep':
      return s.tryBar ? { ...s, tryBar: null } : s;
    case 'presetBack':
      return tryOpen(s) ? { ...undo(s), tryBar: null } : s.tryBar ? { ...s, tryBar: null } : s;
    default:
      return s;
  }
}

export const EditGalleryState = { apply, step, tryOpen };
