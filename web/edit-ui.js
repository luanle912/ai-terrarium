// What the builder shows on the page (docs/specs/2026-11-20-island-builder-design.md §7): the Build button, the
// toolbar while building (Undo, Redo, Cancel, Done; Grid, Auto/Day/Night, Back to default, Clear all; the status
// line, the island's counts against its limits, what keeps Done off as a list that selects the item named), the
// inventory and the item panel (web/edit-inventory.js, web/edit-props.js), the questions (throw changes away, back
// to default, clear all, take the lock over), the server's refusal listed, and a note (the draft not saved, the lock
// taken, the server's notice on the layout file). React elements through h(); every string through tr(). The office's
// builder state is read (web/office-build.js: host.edit, buildAsk, buildIssues, buildNote, buildBusy, buildSaving),
// never kept here.
//   EditUi.button(host)    the Build button (none as the wallpaper, in the world, on a phone, or while building)
//   EditUi.bar(host)       the toolbar and its status line, while building; the shell tools and their options are
//                          sections of their own (web/edit-shell-ui.js); its buttons carry data-action (undo, redo,
//                          cancel, done, grid, light, reset-default, clear)
//   EditUi.panels(host)    the inventory and the item panel, while building
//   EditUi.dialog(host)    the question or the list open now, or null (data-section "dialog", data-dialog its kind;
//                          the server's newer revision at Done: keep mine / take theirs, data-action keep / theirs)
//   EditUi.note(host)      the last note (NOTE_MS), or null
//   EditUi.issueText(q)    an issue of web/layout-rules.js as one line of the language shown (web/edit-text.js)
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { Catalog } from './catalog.js';
import { CatalogNames } from './catalog-names.js';
import { LayoutRules } from './layout-rules.js';
import { EditText } from './edit-text.js';
import { EditInventory } from './edit-inventory.js';
import { EditProps } from './edit-props.js';
import { EditShellUi } from './edit-shell-ui.js';

const NOTE_MS = 10000;

// The notes the builder leaves (web/office-build.js buildSay), by key; the server's notice on the layout file
// (GET /api/layout notice, web/layout-sync.js onNotice) too.
const NOTE_TEXT = {
  'build.saveFailed': () => tr('build.saveFailed'),
  'build.behind': () => tr('build.behind'),
  'build.draftRefused': () => tr('build.draftRefused'),
  'build.tooBig': a => tr('build.tooBig', { kb: String((a && a.kb) ?? '') }),
  'build.conflict': () => tr('build.conflict'),
  'build.taken': () => tr('build.taken'),
  'layout.notice.reset-bad': () => tr('layout.notice.resetBad'),
  'layout.notice.reset-newer': () => tr('layout.notice.resetNewer'),
  'layout.notice.migrated': () => tr('layout.notice.migrated'),
};
const issueText = EditText.issue;

// What the limits count now (LayoutRules.counts), once per draft.
const COUNTS = new WeakMap();
const countsOf = doc => {
  if (!COUNTS.has(doc)) COUNTS.set(doc, LayoutRules.counts(doc));
  return COUNTS.get(doc);
};
const SHOWN = ['total', 'desk', 'plant', 'lamp'];

const PANEL = {
  position: 'absolute',
  zIndex: 100,
  background: 'var(--surface)',
  border: '2px solid var(--border)',
  color: 'var(--fg)',
  fontSize: 12,
  boxShadow: '2px 2px 0 rgba(0,0,0,0.35)',
};
const btn = (label, onClick, { accent = false, off = false, title, active = false, act } = {}) =>
  h(
    'button',
    {
      'data-action': act,
      className: 'btn' + (accent ? ' btn-accent' : '') + (active ? ' btn-active' : ''),
      disabled: off,
      title,
      style: { padding: '4px 10px', fontSize: 11, opacity: off ? 0.5 : 1, cursor: off ? 'default' : 'pointer' },
      onClick,
    },
    label,
  );

function button(host) {
  if (host.building || !host.canBuild || !host.canBuild()) return null;
  if (host.narrowMq && host.narrowMq.matches) return null;
  return h(
    'button',
    {
      className: 'btn',
      'data-action': 'build',
      title: tr('build.title'),
      disabled: !!host.buildOpening,
      style: { position: 'absolute', bottom: 12, right: 56, zIndex: 100, height: 36, padding: '0 12px' },
      onClick: () => host.enterBuild(),
    },
    '⚒ ' + tr('build.button'),
  );
}

// The status line: what is wrong under the pointer (a drag's, the piece being placed), else what was refused, else
// what is left to fix, else the save's state.
function statusOf(host) {
  const s = host.edit,
    g = s.drag,
    p = s.tool === 'place' ? s.placing : null;
  if (g && g.kind === 'move' && !g.ok && g.why) return [issueText(g.why), '#ff8b8f'];
  if (p && p.to && !p.ok && p.why && !g) return [issueText(p.why), '#ff8b8f'];
  if (s.status && s.status.code === 'zone.cell') return [tr('build.zone.noDesk'), '#ffd166'];
  if (s.status) return [s.status.issue ? issueText(s.status.issue) : tr('build.refused'), '#ff8b8f'];
  if (s.hover && !s.hover.id && s.hover.lock && !g) return [tr('build.locked'), 'var(--muted)'];
  if (p) {
    const top = Catalog.get(p.d)?.layer === 'top';
    const name = CatalogNames.name(p.d);
    return [top ? tr('build.placeHintTop', { name }) : tr('build.placeHint', { name }), 'var(--muted)'];
  }
  const open = s.issues.filter(q => q.cls === 'pending' || q.cls === 'reject');
  if (open.length) return [tr('build.pending', { n: String(open.length) }) + ' · ' + issueText(open[0]), '#f5a524'];
  if (host.buildBusy || host.buildSaving) return [tr('build.saving'), 'var(--muted)'];
  return [s.dirty ? tr('build.unsaved') : tr('build.draftSaved'), 'var(--muted)'];
}

// The island's counts against their limits: all items, desks, plants, lamps.
function counts(s) {
  const n = countsOf(s.draft);
  return SHOWN.map(k => {
    const max = Catalog.LIMITS[k],
      v = n[k] || 0;
    return h(
      'span',
      { key: k, style: { color: v >= max ? '#ff8b8f' : 'var(--muted)', whiteSpace: 'nowrap' } },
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
        { key: i, style: { color: q.cls === 'reject' ? '#ff8b8f' : '#f5a524' } },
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

const LIGHTS = [
  ['auto', () => tr('build.light.auto')],
  ['day', () => tr('build.light.day')],
  ['night', () => tr('build.light.night')],
];
function bar(host) {
  const s = host.edit;
  if (!host.building || !s) return null;
  const busy = !!host.buildBusy,
    open = s.issues.filter(q => q.cls === 'pending' || q.cls === 'reject'),
    blocked = open.length > 0,
    [line, colour] = statusOf(host);
  return h(
    'div',
    {
      role: 'toolbar',
      'data-section': 'bar',
      'aria-label': tr('build.paused'),
      style: {
        ...PANEL,
        // between the inventory (left) and the item panel (right), centred there, wrapping when narrow: it never
        // covers either
        top: 10,
        left: EditInventory.WIDTH + 20,
        right: EditProps.WIDTH + 20,
        width: 'fit-content',
        marginLeft: 'auto',
        marginRight: 'auto',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        padding: '8px 10px',
      },
    },
    h(
      'div',
      { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
      h('strong', { style: { color: '#ffd166', marginRight: 6, whiteSpace: 'nowrap' } }, tr('build.paused')),
      btn(tr('build.undo'), () => host.buildDo({ type: 'undo' }), {
        off: busy || !s.past.length,
        title: 'Ctrl+Z',
        act: 'undo',
      }),
      btn(tr('build.redo'), () => host.buildDo({ type: 'redo' }), { off: busy || !s.future.length, act: 'redo' }),
      h('span', { style: { flex: '1 1 12px' } }),
      btn(tr('build.cancel'), () => host.leaveBuild('cancel'), { off: busy, act: 'cancel' }),
      btn(tr('build.done'), () => host.leaveBuild('done'), {
        act: 'done',
        accent: true,
        off: busy || blocked,
        title: blocked ? tr('build.pending', { n: String(open.length) }) : undefined,
      }),
    ),
    h(
      'div',
      { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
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
      h('span', { style: { flex: '1 1 12px' } }),
      btn(tr('build.reset.default'), () => host.buildDo({ type: 'reset', how: 'default' }), {
        off: busy,
        act: 'reset-default',
      }),
      btn(tr('build.clear.button'), () => host.buildDo({ type: 'reset', how: 'blank' }), { off: busy, act: 'clear' }),
    ),
    EditShellUi.tools(host),
    EditShellUi.options(host),
    h('div', { role: 'status', style: { color: colour, fontSize: 11 } }, line),
    h('div', { style: { display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 11 } }, counts(s)),
    blocked ? openList(host, open) : null,
    h('div', { style: { color: 'var(--muted)', fontSize: 10 } }, tr('build.hint')),
  );
}

// The inventory (left) and the item panel (right), while building.
function panels(host) {
  if (!host.building || !host.edit) return null;
  return [h('div', { key: 'inv' }, EditInventory.panel(host)), h('div', { key: 'props' }, EditProps.panel(host))];
}

const box = (kids, kind, role = 'dialog') =>
  h(
    'div',
    {
      role,
      'data-section': 'dialog',
      'data-dialog': kind,
      style: {
        ...PANEL,
        zIndex: 101,
        top: '50%',
        left: '50%',
        transform: 'translate(-50%,-50%)',
        width: 340,
        maxWidth: 'calc(100% - 24px)',
        maxHeight: 'calc(100% - 24px)',
        overflowY: 'auto',
        padding: 14,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        border: '2px solid #f5a524',
      },
    },
    ...kids,
  );
// The questions: [the question, the yes]. Back to default and Clear all are undoable (said in the question).
const CONFIRM = {
  cancel: [() => tr('build.confirm.cancel'), () => tr('build.confirm.yes')],
  default: [() => tr('build.confirm.default'), () => tr('build.confirm.ok')],
  blank: [() => tr('build.clear.confirm'), () => tr('build.confirm.ok')],
};
const row = (...kids) => h('div', { style: { display: 'flex', gap: 8, justifyContent: 'flex-end' } }, ...kids);

function dialog(host) {
  const ask = host.buildAsk;
  // the server's newer revision at Done (C16): whose wins
  if (ask && ask.kind === 'conflict')
    return box(
      [
        h('strong', null, tr('build.conflict.title')),
        h('span', null, tr('build.conflict.ask')),
        row(
          btn(tr('build.conflict.theirs'), () => host.buildAnswer('theirs'), { act: 'theirs' }),
          btn(tr('build.conflict.keep'), () => host.buildAnswer('keep'), { accent: true, act: 'keep' }),
        ),
      ],
      'conflict',
    );
  if (ask)
    return box(
      [
        h('span', null, ask.kind === 'takeDone' ? tr('build.lock.takeDone') : tr('build.lock.take')),
        row(
          btn(tr('build.lock.no'), () => host.buildAnswer(false), { act: 'lock-no' }),
          btn(tr('build.lock.yes'), () => host.buildAnswer(true), { accent: true, act: 'lock-yes' }),
        ),
      ],
      ask.kind,
    );
  const s = host.edit,
    q = host.building && s && CONFIRM[s.confirm];
  if (q)
    return box(
      [
        h('span', null, q[0]()),
        row(
          btn(tr('build.confirm.no'), () => host.buildDo({ type: 'confirmNo' }), { act: 'confirm-no' }),
          btn(q[1](), () => host.buildDo({ type: 'confirmYes' }), { accent: true, act: 'confirm-yes' }),
        ),
      ],
      'confirm-' + s.confirm,
    );
  const list = host.buildIssues;
  if (host.building && list)
    return box(
      [
        h('strong', null, tr('build.issues.title')),
        h(
          'ul',
          { style: { margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 4 } },
          list.slice(0, 12).map((q, i) => h('li', { key: i }, issueText(q))),
        ),
        row(
          btn(tr('build.issues.close'), () => {
            host.buildIssues = null;
            host.buildUi(true);
          }),
        ),
      ],
      'issues',
    );
  return null;
}

function note(host) {
  const n = host.buildNote;
  if (!n || Date.now() - n.at > NOTE_MS) return null;
  return h(
    'div',
    {
      role: 'status',
      'data-section': 'note',
      'data-note': n.key,
      style: {
        ...PANEL,
        // while building: under the island, clear of the toolbar and the panels
        ...(host.building ? { bottom: 16 } : { top: 10 }),
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 10px',
        border: '2px solid #f5a524',
        maxWidth: 'calc(100% - 24px)',
      },
    },
    h('span', null, NOTE_TEXT[n.key] ? NOTE_TEXT[n.key](n.args) : n.key),
    h(
      'button',
      {
        className: 'btn',
        'aria-label': tr('build.note.close'),
        style: { padding: '0 6px', fontSize: 11 },
        onClick: () => host.buildSay(null),
      },
      '×',
    ),
  );
}

export const EditUi = { button, bar, panels, dialog, note, issueText, NOTE_MS };
