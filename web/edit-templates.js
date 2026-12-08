// The island templates as the Build panel shows them (spec 2026-12-07 §5, the templates of web/layout-presets.js): the
// Island page's cards and the size question's choices, one look for both. Only what is shown lives here (an icon, a
// name, a line on what the template holds); the list is LayoutPresets.LIST in its order (tests/build-ux.test.mjs keeps
// them equal), so this file imports no layout module.
//   EditTemplates.LIST                 [{ id, icon, name(), note() }]: Office (the default), AI Lab, Cafe
//   EditTemplates.BLANK                the empty island, as a choice of the size question
//   EditTemplates.name(id)             a template's name ('' for none)
//   EditTemplates.card(t, o)           one choice as a button: o = { act, onClick, off?, radio?, on? }; a radio
//                                      (role radio, aria-checked) when o.radio
// React elements through h(); every string through tr().
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { EditIcons } from './edit-icons.js';

const LIST = Object.freeze([
  {
    id: 'classic',
    icon: 'monitor',
    name: () => tr('build.preset.classic'),
    note: () => tr('build.preset.classic.note'),
  },
  { id: 'techlab', icon: 'cpu', name: () => tr('build.preset.techlab'), note: () => tr('build.preset.techlab.note') },
  { id: 'cafe', icon: 'coffee', name: () => tr('build.preset.cafe'), note: () => tr('build.preset.cafe.note') },
  { id: 'shinden', icon: 'house', name: () => tr('build.preset.shinden'), note: () => tr('build.preset.shinden.note') },
]);
const BLANK = Object.freeze({
  id: 'blank',
  icon: 'square-dashed',
  name: () => tr('build.size.startBlank'),
  note: () => tr('build.size.startBlankNote'),
});
const name = id => {
  const t = LIST.find(q => q.id === id);
  return t ? t.name() : '';
};

const GOLD = '#ffd166';
function card(t, o) {
  const on = !!o.on;
  return h(
    'button',
    {
      key: t.id,
      type: 'button',
      className: 'btn' + (on ? ' btn-active' : ''),
      'data-action': o.act,
      // (soft off as the panel's buttons are: aria-disabled, the focus kept on it, FW4 fix N1)
      'aria-disabled': o.off ? true : undefined,
      onClick: o.off ? undefined : o.onClick,
      ...(o.radio ? { role: 'radio', 'aria-checked': on } : {}),
      style: {
        display: 'flex',
        gap: 8,
        alignItems: 'center',
        padding: '6px 8px',
        textAlign: 'left',
        // (the active button's own colours: gold on its light ground could not be read; the ring says it)
        outline: on ? '2px solid ' + GOLD : 'none',
      },
    },
    h(
      'span',
      {
        'aria-hidden': true,
        style: {
          flex: 'none',
          width: 28,
          height: 28,
          borderRadius: 6,
          display: 'grid',
          placeItems: 'center',
          border: '1px solid var(--border)',
        },
      },
      EditIcons.icon(t.icon, 16),
    ),
    h(
      'span',
      { style: { display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 } },
      h('strong', { style: { fontSize: 11 } }, t.name()),
      h('span', { style: { fontSize: 10, opacity: 0.75, lineHeight: '13px' } }, t.note()),
    ),
  );
}

export const EditTemplates = { LIST, BLANK, name, card };
