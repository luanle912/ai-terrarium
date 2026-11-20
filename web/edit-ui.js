// What the builder shows on the page (docs/specs/2026-11-20-island-builder-design.md §7): the Build button, the
// toolbar while building (status, Undo, Redo, Grid, Cancel, Done), the questions (throw changes away, take the lock
// over), the server's refusal listed, and a note (the draft not saved, the lock taken). React elements through h();
// every string through tr(). The office's builder state is read (web/office-build.js: host.edit, buildAsk,
// buildIssues, buildNote, buildBusy, buildSaving), never kept here.
//   EditUi.button(host)    the Build button (none as the wallpaper, in the world, on a phone, or while building)
//   EditUi.bar(host)       the toolbar and its status line, while building
//   EditUi.dialog(host)    the question or the list open now, or null
//   EditUi.note(host)      the last note (NOTE_MS), or null
//   EditUi.issueText(q)    an issue of web/layout-rules.js as one line of the language shown
import { tr } from './i18n.js';
import { h } from './office-scene.js';

const NOTE_MS = 10000;

// One line per rule (the limits share theirs: the group's max says which).
const RULE_TEXT = {
  'fit.island': () => tr('rules.fit.island'),
  'fit.frame': () => tr('rules.fit.frame'),
  'fit.ground': () => tr('rules.fit.ground'),
  'fit.overlap': () => tr('rules.fit.overlap'),
  'fit.edge': () => tr('rules.fit.edge'),
  'fit.surface': () => tr('rules.fit.surface'),
  'limit.item': q => tr('rules.limit.item', { max: String((q.args && q.args.max) ?? '') }),
  'event.fixed': () => tr('rules.event.fixed'),
  'event.twice': () => tr('rules.event.twice'),
  'reach.cut': () => tr('rules.reach.cut'),
  'reach.lost': () => tr('rules.reach.lost'),
  'build.failed': () => tr('rules.build.failed'),
  'order.cycle': () => tr('rules.order.cycle'),
  'order.inside': () => tr('rules.order.inside'),
  'warn.unreached': () => tr('rules.warn.unreached'),
  'warn.noDesk': () => tr('rules.warn.noDesk'),
  'warn.eventHidden': () => tr('rules.warn.eventHidden'),
  'warn.bears': () => tr('rules.warn.bears'),
  'warn.noBench': () => tr('rules.warn.noBench'),
  'warn.noSmoking': () => tr('rules.warn.noSmoking'),
};
// The notes the builder leaves (web/office-build.js buildSay), by key.
const NOTE_TEXT = {
  'build.saveFailed': () => tr('build.saveFailed'),
  'build.draftRefused': () => tr('build.draftRefused'),
  'build.tooBig': a => tr('build.tooBig', { kb: String((a && a.kb) ?? '') }),
  'build.conflict': () => tr('build.conflict'),
  'build.taken': () => tr('build.taken'),
};
const LISTS = new Set(['limit.walls', 'limit.wallEdges', 'limit.floors', 'limit.paths', 'limit.cover']);
function issueText(q) {
  if (!q || typeof q !== 'object') return String(q || '');
  const f = RULE_TEXT[q.code];
  if (f) return f(q);
  if (LISTS.has(q.code)) return tr('rules.limit.list');
  if (/^limit\./.test(q.code)) return tr('rules.limit.group', { max: String((q.args && q.args.max) ?? '') });
  return tr('build.refused');
}

const PANEL = {
  position: 'absolute',
  zIndex: 100,
  background: 'var(--surface)',
  border: '2px solid var(--border)',
  color: 'var(--fg)',
  fontSize: 12,
  boxShadow: '2px 2px 0 rgba(0,0,0,0.35)',
};
const btn = (label, onClick, { accent = false, off = false, title, active = false } = {}) =>
  h(
    'button',
    {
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
      title: tr('build.title'),
      disabled: !!host.buildOpening,
      style: { position: 'absolute', bottom: 12, right: 56, zIndex: 100, height: 36, padding: '0 12px' },
      onClick: () => host.enterBuild(),
    },
    '⚒ ' + tr('build.button'),
  );
}

// The status line: what is wrong under the pointer, else what was refused, else the save's state.
function statusOf(host) {
  const s = host.edit,
    g = s.drag;
  if (g && g.kind === 'move' && !g.ok && g.why) return [issueText(g.why), '#ff8b8f'];
  if (s.status) return [s.status.issue ? issueText(s.status.issue) : tr('build.refused'), '#ff8b8f'];
  if (s.hover && !s.hover.id && s.hover.lock && !g) return [tr('build.locked'), 'var(--muted)'];
  const open = s.issues.filter(q => q.cls === 'pending' || q.cls === 'reject');
  if (open.length) return [tr('build.pending', { n: String(open.length) }) + ' · ' + issueText(open[0]), '#f5a524'];
  if (host.buildBusy || host.buildSaving) return [tr('build.saving'), 'var(--muted)'];
  return [s.dirty ? tr('build.unsaved') : tr('build.draftSaved'), 'var(--muted)'];
}

function bar(host) {
  const s = host.edit;
  if (!host.building || !s) return null;
  const busy = !!host.buildBusy,
    blocked = s.issues.some(q => q.cls === 'pending' || q.cls === 'reject'),
    [line, colour] = statusOf(host);
  return h(
    'div',
    {
      role: 'toolbar',
      'aria-label': tr('build.paused'),
      style: {
        ...PANEL,
        top: 10,
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        padding: '8px 10px',
        maxWidth: 'calc(100% - 24px)',
      },
    },
    h(
      'div',
      { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
      h('strong', { style: { color: '#ffd166', marginRight: 6, whiteSpace: 'nowrap' } }, tr('build.paused')),
      btn(tr('build.undo'), () => host.buildDo({ type: 'undo' }), { off: busy || !s.past.length, title: 'Ctrl+Z' }),
      btn(tr('build.redo'), () => host.buildDo({ type: 'redo' }), { off: busy || !s.future.length }),
      btn(tr('build.grid'), () => host.buildDo({ type: 'view', patch: { grid: !s.view.grid } }), {
        active: s.view.grid,
      }),
      h('span', { style: { flex: '1 1 12px' } }),
      btn(tr('build.cancel'), () => host.leaveBuild('cancel'), { off: busy }),
      btn(tr('build.done'), () => host.leaveBuild('done'), { accent: true, off: busy || blocked }),
    ),
    h('div', { role: 'status', style: { color: colour, fontSize: 11 } }, line),
    h('div', { style: { color: 'var(--muted)', fontSize: 10 } }, tr('build.hint')),
  );
}

const box = (kids, role = 'dialog') =>
  h(
    'div',
    {
      role,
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
const row = (...kids) => h('div', { style: { display: 'flex', gap: 8, justifyContent: 'flex-end' } }, ...kids);

function dialog(host) {
  const ask = host.buildAsk;
  if (ask)
    return box([
      h('span', null, ask.kind === 'takeDone' ? tr('build.lock.takeDone') : tr('build.lock.take')),
      row(
        btn(tr('build.lock.no'), () => host.buildAnswer(false)),
        btn(tr('build.lock.yes'), () => host.buildAnswer(true), { accent: true }),
      ),
    ]);
  const s = host.edit;
  if (host.building && s && s.confirm === 'cancel')
    return box([
      h('span', null, tr('build.confirm.cancel')),
      row(
        btn(tr('build.confirm.no'), () => host.buildDo({ type: 'confirmNo' })),
        btn(tr('build.confirm.yes'), () => host.buildDo({ type: 'confirmYes' }), { accent: true }),
      ),
    ]);
  const list = host.buildIssues;
  if (host.building && list)
    return box([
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
    ]);
  return null;
}

function note(host) {
  const n = host.buildNote;
  if (!n || Date.now() - n.at > NOTE_MS) return null;
  return h(
    'div',
    {
      role: 'status',
      style: {
        ...PANEL,
        top: host.building ? 104 : 10,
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

export const EditUi = { button, bar, dialog, note, issueText, NOTE_MS };
