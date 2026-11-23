// The builder's one panel (docs/specs/2026-11-20-island-builder-design.md §7.4b; GĐ3 Task 15b): every control of
// Build mode in one panel fixed on the right of the stage, folded to a narrow strip on a click (remembered in
// localStorage). From the top down, each part with its data-panel:
//   head     "Build the island", "?" (the shortcuts: EditUi.dialog 'keys'), the fold button (data-action="panel-fold");
//            Undo, Redo, Cancel, Done (the accent)
//   tools    the tool buttons (web/edit-shell-ui.js: Pan, Select, Floor, Path, Flowers, Wall, Zone) and the chosen
//            tool's options (Hide walls among them)
//   status   one line (red: refused, orange: to fix, grey: the rest), the island's counts against their limits (two
//            by two), and what keeps Done off as a list that selects the item named
//   main     what the tool works with: the selection's item panel (web/edit-props.js); else Floor: the building
//            panel, Zone: the zone panel (web/edit-shell-panels.js); else the inventory (web/edit-inventory.js)
//   view     (folded) Grid, Auto / Day / Night
//   animals  (folded) dogs, polar bears, birds (EditProps.animalsPanel)
//   island   (folded) the three sizes (a row, caps under), Back to default,
//            Clear all: far from Done, each asked first (EditUi.dialog)
// The panel is as tall as what it holds (at most the stage's height, the middle scrolling then): with the Floor or the
// Zone tool, whose part is short, it ends under it and leaves the island below uncovered (review UX #3).
// Folded: a strip of Unfold, Undo, Redo and Done. React elements through h(); every string through tr(); the state is
// the office's (host.edit, host.buildPanelMin, host.buildKeys).
//   EditPanel.panel(host)  the panel while building, or null; the same element while the toolbar's render key
//                          (web/office-build-ui.js buildUi) and the language stay (the page renders every 300 ms)
//   EditPanel.pad(host)    the px the panel takes off the stage's right (the island is laid out left of it), 0 when
//                          not building
//   EditPanel.restore(host) / fold(host)  the folded state read back / switched (and kept), each in a try/catch
//   EditPanel.WIDTH, STRIP its widths (px, border box)
// Nothing here runs per frame or per pointer move: React renders it when what it shows changed.
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { Catalog } from './catalog.js';
import { CatalogNames } from './catalog-names.js';
import { LayoutRules } from './layout-rules.js';
import { EditText } from './edit-text.js';
import { EditInventory } from './edit-inventory.js';
import { EditProps } from './edit-props.js';
import { EditShellUi } from './edit-shell-ui.js';
import { EditShellPanels } from './edit-shell-panels.js';

const WIDTH = 340,
  STRIP = 44,
  GAP = 10,
  STORE = 'ai-terrarium.buildPanel';
const issueText = EditText.issue;

function restore(host) {
  let min = false;
  try {
    min = typeof localStorage !== 'undefined' && localStorage.getItem(STORE) === 'min';
  } catch (e) {
    min = false;
  }
  host.buildPanelMin = min;
}
function fold(host) {
  host.buildPanelMin = !host.buildPanelMin;
  try {
    if (host.buildPanelMin) localStorage.setItem(STORE, 'min');
    else localStorage.removeItem(STORE);
  } catch (e) {
    // (private window, storage off: folded for this visit only)
  }
  host.buildUi(true);
}
const pad = host => (host.building && host.edit ? (host.buildPanelMin ? STRIP : WIDTH) + 2 * GAP : 0);

// What the limits count now (LayoutRules.counts), once per draft.
const COUNTS = new WeakMap();
const countsOf = doc => {
  if (!COUNTS.has(doc)) COUNTS.set(doc, LayoutRules.counts(doc));
  return COUNTS.get(doc);
};
const SHOWN = ['total', 'desk', 'plant', 'lamp'];
const RED = '#ff8b8f',
  ORANGE = '#f5a524',
  GOLD = '#ffd166';

const btn = (label, onClick, { accent = false, off = false, title, active = false, act, big = false } = {}) =>
  h(
    'button',
    {
      'data-action': act,
      className: 'btn' + (accent ? ' btn-accent' : '') + (active ? ' btn-active' : ''),
      disabled: off,
      title,
      'aria-label': title || undefined,
      style: {
        padding: big ? '5px 14px' : '3px 8px',
        fontSize: big ? 12 : 11,
        opacity: off && !active ? 0.5 : 1,
        cursor: off ? 'default' : 'pointer',
      },
      onClick,
    },
    label,
  );
const ROW = { display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' };

// The status line: what is wrong under the pointer (a drag's, the piece being placed), else what was refused, else
// what is left to fix, else the save's state.
function statusOf(host) {
  const s = host.edit,
    g = s.drag,
    p = s.tool === 'place' ? s.placing : null;
  if (g && g.kind === 'move' && !g.ok && g.why) return [issueText(g.why), RED];
  if (p && p.to && !p.ok && p.why && !g) return [issueText(p.why), RED];
  if (s.status && s.status.code === 'zone.cell') return [tr('build.zone.noDesk'), GOLD];
  if (s.status) return [s.status.issue ? issueText(s.status.issue) : EditText.op(s.status.code), RED];
  if (s.hover && !s.hover.id && s.hover.lock && !g) return [tr('build.locked'), 'var(--muted)'];
  if (p) {
    const top = Catalog.get(p.d)?.layer === 'top';
    const name = CatalogNames.name(p.d);
    return [top ? tr('build.placeHintTop', { name }) : tr('build.placeHint', { name }), 'var(--muted)'];
  }
  const open = s.issues.filter(q => q.cls === 'pending' || q.cls === 'reject');
  if (open.length) return [tr('build.pending', { n: String(open.length) }) + ' · ' + issueText(open[0]), ORANGE];
  if (host.buildBusy || host.buildSaving) return [tr('build.saving'), 'var(--muted)'];
  return [s.dirty ? tr('build.unsaved') : tr('build.draftSaved'), 'var(--muted)'];
}
// The island's counts against their limits: all items, desks, plants, lamps.
function counts(s) {
  const n = countsOf(s.draft),
    L = Catalog.limitsOf(s.draft.size);
  return SHOWN.map(k => {
    const max = L[k],
      v = n[k] || 0;
    return h(
      'span',
      { key: k, style: { color: v >= max ? RED : 'var(--muted)', whiteSpace: 'nowrap' } },
      CatalogNames.limit(k) + ' ' + tr('build.count', { n: String(v), max: String(max) }),
    );
  });
}
// What keeps Done off, each a button that selects the item it names.
function openList(host, open) {
  return h(
    'ul',
    { style: { margin: 0, paddingLeft: 16, fontSize: 11, display: 'flex', flexDirection: 'column', gap: 2 } },
    open.slice(0, 6).map((q, i) =>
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
                onClick: () => host.buildDo({ type: 'select', ids: [q.id] }),
              },
              issueText(q),
            )
          : issueText(q),
      ),
    ),
  );
}

// ---- the parts ----
function head(host, s, busy, blocked, open) {
  return h(
    'div',
    { 'data-panel': 'head', style: { display: 'flex', flexDirection: 'column', gap: 6 } },
    h(
      'div',
      { style: { ...ROW, flexWrap: 'nowrap' } },
      h('strong', { style: { color: GOLD, flex: '1 1 auto' } }, tr('build.panel')),
      btn('?', () => host.buildKeysShow(true), { act: 'keys', title: tr('build.keys') }),
      btn('»', () => fold(host), { act: 'panel-fold', title: tr('build.panel.fold') }),
    ),
    h(
      'div',
      { style: ROW },
      btn('↶ ' + tr('build.undo'), () => host.buildDo({ type: 'undo' }), {
        off: busy || !s.past.length,
        title: tr('build.undo') + ' (Ctrl+Z)',
        act: 'undo',
      }),
      btn('↷ ' + tr('build.redo'), () => host.buildDo({ type: 'redo' }), {
        off: busy || !s.future.length,
        title: tr('build.redo') + ' (Ctrl+Y)',
        act: 'redo',
      }),
      h('span', { style: { flex: '1 1 8px' } }),
      btn(tr('build.cancel'), () => host.leaveBuild('cancel'), { off: busy, act: 'cancel' }),
      btn(tr('build.done'), () => host.leaveBuild('done'), {
        act: 'done',
        accent: true,
        big: true,
        off: busy || blocked,
        title: blocked ? tr('build.pending', { n: String(open.length) }) : tr('build.done'),
      }),
    ),
  );
}
function status(host, s, open) {
  const [line, colour] = statusOf(host);
  return h(
    'div',
    { 'data-panel': 'status', style: { display: 'flex', flexDirection: 'column', gap: 4 } },
    h('div', { role: 'status', style: { color: colour, fontSize: 11, minHeight: 14 } }, line),
    h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 8, fontSize: 11 } }, counts(s)),
    open.length ? openList(host, open) : null,
  );
}
// The tool's own panel, else the inventory: what the middle of the panel holds.
const INLINE = { display: 'flex', flexDirection: 'column', gap: 4 };
function main(host, s) {
  let el = null;
  if (s.sel.length) el = EditProps.panel(host);
  else if (s.tool === 'floor' || s.tool === 'zone')
    el =
      EditShellPanels.panel(host, INLINE) ||
      h('div', { style: { fontSize: 11, color: 'var(--muted)' } }, tr('build.building.hint'));
  else el = EditInventory.panel(host);
  return h(
    'div',
    { 'data-panel': 'main', style: { flex: '0 1 auto', minHeight: 40, overflowY: 'auto', paddingRight: 2 } },
    el,
  );
}
// A folded part (a <details>: its body stays in the page, the browser opens and shuts it).
const part = (key, title, ...body) =>
  h(
    'details',
    { 'data-panel': key, style: { borderTop: '1px solid var(--border)', paddingTop: 4 } },
    h('summary', { style: { cursor: 'pointer', fontSize: 11, color: GOLD, userSelect: 'none' } }, title),
    h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 6 } }, ...body),
  );
const LIGHTS = [
  ['auto', () => tr('build.light.auto')],
  ['day', () => tr('build.light.day')],
  ['night', () => tr('build.light.night')],
];
function view(host, s) {
  return part(
    'view',
    tr('build.part.view'),
    h(
      'div',
      { style: ROW },
      btn(tr('build.grid'), () => host.buildDo({ type: 'view', patch: { grid: !s.view.grid } }), {
        active: s.view.grid,
        act: 'grid',
      }),
      h(
        'span',
        { role: 'group', 'aria-label': tr('build.light'), style: { display: 'flex', gap: 2 } },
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
// The three sizes in one row, the one in use off and bold, its cap (the most pieces) under each.
const SIZES = [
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
function island(host, s, busy) {
  return part(
    'island',
    tr('build.part.island'),
    sizes(host, s, busy),
    h(
      'div',
      { style: ROW },
      btn(tr('build.reset.default'), () => host.buildDo({ type: 'reset', how: 'default' }), {
        off: busy,
        act: 'reset-default',
      }),
      btn(tr('build.clear.button'), () => host.buildDo({ type: 'reset', how: 'blank' }), { off: busy, act: 'clear' }),
    ),
  );
}
const PANEL = {
  position: 'absolute',
  zIndex: 100,
  top: GAP,
  right: GAP,
  maxHeight: 'calc(100% - ' + 2 * GAP + 'px)',
  boxSizing: 'border-box',
  background: 'var(--surface)',
  border: '2px solid var(--border)',
  color: 'var(--fg)',
  fontSize: 12,
  boxShadow: '2px 2px 0 rgba(0,0,0,0.35)',
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  overflow: 'hidden',
};
// Folded: Unfold, Undo, Redo, Done, one under the other.
function strip(host, s, busy, blocked) {
  const icon = (label, title, onClick, act, o = {}) =>
    h(
      'button',
      {
        className: 'btn' + (o.accent ? ' btn-accent' : ''),
        'data-action': act,
        title,
        'aria-label': title,
        disabled: !!o.off,
        onClick,
        style: { width: 32, height: 32, padding: 0, fontSize: 14, opacity: o.off ? 0.5 : 1 },
      },
      label,
    );
  return [
    icon('«', tr('build.panel.unfold'), () => fold(host), 'panel-fold'),
    icon('↶', tr('build.undo'), () => host.buildDo({ type: 'undo' }), 'undo', { off: busy || !s.past.length }),
    icon('↷', tr('build.redo'), () => host.buildDo({ type: 'redo' }), 'redo', { off: busy || !s.future.length }),
    icon('✓', tr('build.done'), () => host.leaveBuild('done'), 'done', { accent: true, off: busy || blocked }),
  ];
}

function panel(host) {
  const s = host.edit;
  if (!host.building || !s) return null;
  const min = !!host.buildPanelMin,
    lang = tr('build.panel'),
    k = host.buildUiKey,
    c = host.panelEl;
  if (k && c && c.k === k && c.min === min && c.lang === lang && c.look === host.look) return c.el;
  const busy = !!host.buildBusy,
    open = s.issues.filter(q => q.cls === 'pending' || q.cls === 'reject'),
    blocked = open.length > 0;
  const el = h(
    'div',
    {
      role: 'region',
      'aria-label': lang,
      'data-section': 'panel',
      'data-folded': min ? 'yes' : 'no',
      style: min
        ? { ...PANEL, width: STRIP, padding: '6px 4px', alignItems: 'center' }
        : { ...PANEL, width: WIDTH, padding: 8 },
    },
    ...(min
      ? strip(host, s, busy, blocked)
      : [
          head(host, s, busy, blocked, open),
          h(
            'div',
            { 'data-panel': 'tools', style: { display: 'flex', flexDirection: 'column', gap: 4 } },
            EditShellUi.tools(host),
            EditShellUi.options(host),
          ),
          status(host, s, open),
          main(host, s),
          view(host, s),
          part('animals', tr('build.critters'), EditProps.animalsPanel(host)),
          island(host, s, busy),
        ]),
  );
  host.panelEl = { k, min, lang, look: host.look, el };
  return el;
}

export const EditPanel = { panel, pad, restore, fold, WIDTH, STRIP };
