// The Build panel's pages (docs/history.md#build-panel-b §4.2; R9 Task 1): what its middle shows in
// the tool's place when one is open (web/edit-rail.js page/openPage; the frame is web/edit-panel-frame.js).
//   EditPages.view(host)          (👁, data-page="view") Hide walls (data-action="hide-walls"), Grid, Auto / Day /
//                                 Night (data-action "grid", "light-auto", "light-day", "light-night")
//   EditPages.island(host, busy)  (🏝, data-page="island") the four sizes in one row (data-action "size-xs" to
//                                 "size-l", the one in use off and bold, its cap under each), the animals
//                                 (EditProps.animalsPanel), then Restore previous (GĐ5 Q12: the island before the
//                                 last Done, off while unknown, with a note when there is none), Back to default and
//                                 Clear all, each asked first (EditUi.dialog); on the hub's /build (own mode) only,
//                                 Import layout from file (data-action "import-layout", a hidden <input type="file"
//                                 accept="application/json"> it opens: web/own-boot.js buildImport)
//   EditPages.issues(host, open)  (data-page="issues") what keeps Done off, each a button that selects the item it
//                                 names (a mountain's shadow over pieces, fit.shadow: those pieces), "← Back" first
//   EditPages.btn(label, onClick, o)  the panel's button (soft: off by aria-disabled, the focus kept on it: FW4 fix N1)
// React elements through h(); every string through tr(); the state is the office's (host.edit).
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { Catalog } from './catalog.js';
import { EditText } from './edit-text.js';
import { EditProps } from './edit-props.js';
import { EditShellUi } from './edit-shell-ui.js';
import { EditRail } from './edit-rail.js';

const RED = '#ff8b8f',
  ORANGE = '#f5a524',
  GOLD = '#ffd166';
const NOOP = () => {};
const btn = (
  label,
  onClick,
  { accent = false, off = false, title, active = false, act, big = false, soft = false, aria, glyph = false } = {},
) =>
  h(
    'button',
    {
      'data-action': act,
      className: 'btn' + (accent ? ' btn-accent' : '') + (active ? ' btn-active' : ''),
      disabled: off && !soft,
      'aria-disabled': soft && off ? true : undefined,
      title,
      'aria-label': aria || title || undefined,
      style: {
        padding: big ? '5px 10px' : '3px 8px',
        fontSize: glyph ? 15 : big ? 12 : 11,
        opacity: off && !active ? 0.5 : 1,
        cursor: off ? 'default' : 'pointer',
        whiteSpace: 'nowrap',
      },
      onClick: soft && off ? NOOP : onClick,
    },
    label,
  );
const ROW = { display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' };
const COL = { display: 'flex', flexDirection: 'column', gap: 10 };
const heading = text => h('div', { style: { fontSize: 10, color: GOLD } }, text);
const section = (key, title, ...body) =>
  h(
    'div',
    { key, 'data-part': key, style: { display: 'flex', flexDirection: 'column', gap: 4 } },
    heading(title),
    ...body,
  );

const LIGHTS = [
  ['auto', () => tr('build.light.auto')],
  ['day', () => tr('build.light.day')],
  ['night', () => tr('build.light.night')],
];
function view(host) {
  const s = host.edit,
    hide = !!s.view.hideWalls;
  return h(
    'div',
    { 'data-page': 'view', style: COL },
    h(
      'div',
      { style: ROW },
      EditShellUi.chip(tr('build.hideWalls'), () => host.buildDo({ type: 'view', patch: { hideWalls: !hide } }), {
        on: hide,
        data: { 'data-action': 'hide-walls' },
      }),
      btn(tr('build.grid'), () => host.buildDo({ type: 'view', patch: { grid: !s.view.grid } }), {
        active: s.view.grid,
        act: 'grid',
      }),
    ),
    section(
      'light',
      tr('build.light'),
      h(
        'span',
        { role: 'group', 'aria-label': tr('build.light'), style: { display: 'flex', gap: 4 } },
        LIGHTS.map(([k, name]) =>
          h(
            'span',
            { key: k },
            btn(name(), () => host.buildDo({ type: 'view', patch: { light: k } }), {
              active: s.view.light === k,
              act: 'light-' + k,
            }),
          ),
        ),
      ),
    ),
  );
}

// The four sizes in one row (R5: xs first), the one in use off and bold, its cap (the most pieces) under each.
const SIZES = [
  ['xs', () => tr('build.size.xs')],
  ['s', () => tr('build.size.s')],
  ['m', () => tr('build.size.m')],
  ['l', () => tr('build.size.l')],
];
function sizes(host, s, busy) {
  const now = s.draft.size || 'm';
  return h(
    'div',
    { role: 'group', 'aria-label': tr('build.size.title'), style: { display: 'flex', gap: 4 } },
    SIZES.map(([k, name]) =>
      h(
        'div',
        { key: k, style: { flex: '1 1 0', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 2 } },
        btn(name(), () => host.buildDo({ type: 'reset', how: 'size', size: k }), {
          off: busy || k === now,
          active: k === now,
          act: 'size-' + k,
        }),
        h(
          'span',
          { style: { fontSize: 10, textAlign: 'center', color: 'var(--muted)' } },
          tr('build.size.cap', { n: String(Catalog.limitsOf(k).total) }),
        ),
      ),
    ),
  );
}
// Restore previous (GĐ5 Q12): off while it is not known yet (GET /api/layout/prev under way, or not answered), and
// with a note when there is none.
function restoreRow(host, s, busy) {
  return h(
    'div',
    { style: ROW },
    btn(tr('build.restore.button'), () => host.buildDo({ type: 'reset', how: 'prev' }), {
      off: busy || !s.prev,
      act: 'restore',
    }),
    s.prev === null
      ? h('span', { 'data-note': 'restore', style: { fontSize: 10, color: 'var(--muted)' } }, tr('build.restore.none'))
      : null,
  );
}
// Import layout from file (GĐ6b Task 11, own mode only): the button opens the file input kept hidden beside it; the
// file chosen goes to buildImport (web/own-boot.js), the input emptied so the same file can be chosen again.
function importRow(host, busy) {
  let input = null;
  const pick = e => {
    const el = e && e.target,
      f = el && el.files && el.files[0];
    if (el) el.value = '';
    if (f) host.buildImport(f);
  };
  return h(
    'div',
    { style: ROW },
    btn(tr('build.import.button'), () => input && input.click(), { off: busy, act: 'import-layout' }),
    h('input', {
      type: 'file',
      accept: 'application/json',
      tabIndex: -1,
      'aria-hidden': true,
      style: { display: 'none' },
      ref: el => (input = el),
      onChange: pick,
    }),
  );
}
const PRESETS = [
  ['classic', () => tr('build.preset.classic')],
  ['techlab', () => tr('build.preset.techlab')],
  ['cafe', () => tr('build.preset.cafe')],
];
function presets(host, s, busy) {
  return h(
    'div',
    { role: 'group', 'aria-label': tr('build.preset.label'), style: { display: 'flex', gap: 4 } },
    PRESETS.map(([k, name]) =>
      h(
        'div',
        { key: k, style: { flex: '1 1 0', display: 'flex', flexDirection: 'column', alignItems: 'stretch' } },
        btn(name(), () => host.buildDo({ type: 'reset', how: 'preset', preset: k }), {
          off: busy,
          act: 'preset-' + k,
        }),
      ),
    ),
  );
}
const defaultLabel = s => {
  const size = s.draft.size === 'xs' || s.draft.size === 's' ? s.draft.size : 'm';
  return tr('build.reset.defaultOf', { size: (SIZES.find(([k]) => k === size) || SIZES[2])[1]() });
};
function island(host, busy) {
  const s = host.edit;
  return h(
    'div',
    { 'data-page': 'island', style: COL },
    section('size', tr('build.size.label'), sizes(host, s, busy)),
    section('preset', tr('build.preset.label'), presets(host, s, busy)),
    EditProps.animalsPanel(host),
    // the heavy ones last, far from Done (in the head), each asked first
    h(
      'div',
      { 'data-part': 'reset', style: { ...COL, gap: 6, borderTop: '1px solid var(--border)', paddingTop: 8 } },
      restoreRow(host, s, busy),
      h(
        'div',
        { style: ROW },
        // (named by the size it goes back to: spec 2026-12-07 §5; Large has none, the Medium one stands for it)
        btn(defaultLabel(s), () => host.buildDo({ type: 'reset', how: 'default' }), {
          off: busy,
          act: 'reset-default',
          title: tr('build.reset.default'),
        }),
      ),
      host.ownMode ? importRow(host, busy) : null,
    ),
    // Clear all apart, last, in red (spec 2026-12-07 §5)
    h(
      'div',
      {
        'data-part': 'danger',
        style: { ...COL, gap: 6, border: '1px solid #5a2a2e', borderRadius: 6, padding: 8 },
      },
      h('span', { style: { fontSize: 10, color: RED } }, tr('build.danger')),
      h(
        'div',
        { style: ROW },
        btn(tr('build.clear.button'), () => host.buildDo({ type: 'reset', how: 'blank' }), {
          off: busy,
          act: 'clear',
        }),
      ),
    ),
  );
}

// What keeps Done off, each a button that selects the item it names: for a mountain's shadow over pieces
// (fit.shadow, args.with) those pieces, what is to be moved.
const pick = q => (q.code === 'fit.shadow' && q.args && Array.isArray(q.args.with) ? q.args.with : [q.id]);
function issues(host, open) {
  return h(
    'div',
    { 'data-page': 'issues', style: { ...COL, gap: 6 } },
    h(
      'div',
      null,
      btn(tr('build.back'), () => EditRail.openPage(host, null), { act: 'page-back' }),
    ),
    h(
      'ul',
      { style: { margin: 0, paddingLeft: 16, fontSize: 11, display: 'flex', flexDirection: 'column', gap: 4 } },
      open.map((q, i) =>
        h(
          'li',
          { key: i, style: { color: q.cls === 'reject' ? RED : ORANGE } },
          q.id
            ? h(
                'button',
                {
                  className: 'btn',
                  title: tr('build.selectIt'),
                  style: { padding: '0 6px', fontSize: 11, textAlign: 'left' },
                  onClick: () => host.buildDo({ type: 'select', ids: pick(q) }),
                },
                EditText.issue(q),
              )
            : EditText.issue(q),
        ),
      ),
    ),
  );
}

export const EditPages = { view, island, issues, btn, ROW };
