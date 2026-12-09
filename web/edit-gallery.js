// The template gallery on the builder's island page (web/edit-pages.js island(); spec 2026-12-09-island-presets-
// foundation-design.md §3): the tier switch (land | shell | full), then a card per island template in the store
// (web/preset-store.js, gallery order): its name, its desks at the island's size, Try. Try is one command (Ctrl+Z
// takes it back); after it a bar says what is tried, with Keep and Back (Back is that command's undo,
// web/edit-gallery-state.js). A template with no layout of the island's size is greyed, with the sizes it has.
// Until the store has loaded only classic (the island default) can be tried, and a line says the others are coming.
//   EditGallery.view(host, s, busy)
//   EditGallery.kits(host, s, busy)  the kits (D11: groups of pieces): a row each, its name, its pieces, Place
//                     (kitPlace: put down near the island's middle, selected, to be dragged where wanted)
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { PresetStore } from './preset-store.js';
import { PresetTier } from './preset-tier.js';
import { LayoutPresets } from './layout-presets.js';
import { EditGalleryState } from './edit-gallery-state.js';

const SIZES = ['xs', 's', 'm', 'l'];
// (each key written whole: tests/i18n.test.mjs finds the keys the page uses by their text)
const SIZE_NAME = {
  xs: () => tr('build.size.xs'),
  s: () => tr('build.size.s'),
  m: () => tr('build.size.m'),
  l: () => tr('build.size.l'),
};
const TIER_NAME = {
  land: () => tr('build.tier.land'),
  shell: () => tr('build.tier.shell'),
  full: () => tr('build.tier.full'),
};
const MUTED = { fontSize: 10, color: 'var(--muted)' };
const button = (label, onClick, { act, off = false, pressed } = {}) =>
  h(
    'button',
    {
      'data-action': act,
      className: 'btn' + (pressed ? ' btn-active' : ''),
      disabled: off,
      'aria-pressed': pressed,
      style: { padding: '3px 8px', fontSize: 11, opacity: off ? 0.5 : 1, whiteSpace: 'nowrap' },
      onClick,
    },
    label,
  );
// a shipped template's name is an i18n key; a saved one's is its own words
const nameOf = p => (p.name.startsWith('build.') ? tr(p.name) : p.name);

// desks per template and size, counted once per loaded file (the store hands out a new object per load)
const DESKS = new WeakMap();
function desks(p, size) {
  let m = DESKS.get(p);
  if (!m) DESKS.set(p, (m = new Map()));
  if (!m.has(size)) {
    const doc = PresetStore.layout(p.id, size);
    m.set(size, doc ? doc.items.filter(it => it.d === 'desk').length : null);
  }
  return m.get(size);
}

function tiers(host, now) {
  return h(
    'div',
    { role: 'group', 'aria-label': tr('build.tier.label'), style: { display: 'flex', gap: 4 } },
    PresetTier.TIERS.map(t =>
      h(
        'span',
        { key: t },
        button(TIER_NAME[t](), () => host.buildDo({ type: 'galleryTier', tier: t }), {
          act: 'tier-' + t,
          pressed: t === now,
        }),
      ),
    ),
  );
}

function card(host, p, size, busy) {
  const n = desks(p, size),
    has = n !== null && LayoutPresets.has(p.id, size),
    sizes = SIZES.filter(sz => desks(p, sz) !== null).map(sz => SIZE_NAME[sz]());
  return h(
    'div',
    {
      key: p.id,
      'data-preset': p.id,
      style: { display: 'flex', alignItems: 'center', gap: 6, opacity: has ? 1 : 0.6 },
    },
    h('span', { style: { flex: '1 1 auto', fontSize: 11 } }, nameOf(p)),
    h(
      'span',
      { style: MUTED },
      has ? tr('build.gallery.desks', { n: String(n) }) : tr('build.gallery.noSize', { sizes: sizes.join(', ') }),
    ),
    button(tr('build.gallery.try'), () => host.buildDo({ type: 'presetTry', preset: p.id }), {
      act: 'preset-try-' + p.id,
      off: busy || !has,
    }),
  );
}

function bar(host, s) {
  const p = PresetStore.get(s.tryBar.preset);
  return h(
    'div',
    { 'data-part': 'try-bar', style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
    h('span', { style: { flex: '1 1 auto', fontSize: 11 } }, tr('build.gallery.tried', { name: p ? nameOf(p) : '' })),
    button(tr('build.gallery.keep'), () => host.buildDo({ type: 'presetKeep' }), { act: 'preset-keep' }),
    button(tr('build.gallery.back'), () => host.buildDo({ type: 'presetBack' }), { act: 'preset-back' }),
  );
}

function view(host, s, busy) {
  const size = s.draft.size || 'm',
    st = PresetStore.status(),
    tier = (s.gallery && s.gallery.tier) || 'full';
  return h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
    tiers(host, tier),
    EditGalleryState.tryOpen(s) ? bar(host, s) : null,
    ...PresetStore.list('island').map(p => card(host, p, size, busy)),
    st === 'idle' || st === 'loading'
      ? h('span', { 'data-note': 'gallery-loading', style: MUTED }, tr('build.gallery.loading'))
      : st === 'failed'
        ? h('span', { 'data-note': 'gallery-failed', style: MUTED }, tr('build.gallery.failed'))
        : null,
  );
}

function kits(host, s, busy) {
  return h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
    ...PresetStore.list('kit').map(k =>
      h(
        'div',
        { key: k.id, 'data-kit': k.id, style: { display: 'flex', alignItems: 'center', gap: 6 } },
        h('span', { style: { flex: '1 1 auto', fontSize: 11 } }, nameOf(k)),
        h('span', { style: MUTED }, tr('build.kit.pieces', { n: String(k.items.length) })),
        button(tr('build.kit.place'), () => host.buildDo({ type: 'kitPlace', kit: k.id }), {
          act: 'kit-place-' + k.id,
          off: busy,
        }),
      ),
    ),
  );
}

export const EditGallery = { view, kits };
