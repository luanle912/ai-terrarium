// What the builder shows on the page besides its panel (docs/specs/2026-11-20-island-builder-design.md §7; the panel,
// every control while building, is web/edit-panel.js's): the Build button, the questions (throw changes away, back to
// default, clear all, take the lock over), the server's refusal listed, the shortcuts, and a note (the draft not
// saved, the lock taken, the server's notice on the layout file). React elements through h(); every string through
// tr(). The office's builder state is read (web/office-build.js: host.edit, buildAsk, buildIssues, buildNote,
// buildBusy, buildKeys), never kept here.
//   EditUi.button(host)    the Build button (none as the wallpaper, in the world, on a phone, or while building);
//                          a dot on it (data-badge "event") while an event brings new pieces (US-43)
//   EditUi.hint(host)      a one-time hint by the Build button (data-section "build-hint", GĐ4b Q15) until Build mode
//                          is first entered or its × pressed (EditUi.hinted, kept in storage; a storage that throws:
//                          for this visit); every pointer goes through it to the island but its ×
//   EditUi.hintShown(host) whether the hint shows now; EditUi.hinted(host) Build mode entered: the hint never again
//   EditUi.dialog(host)    the question or the list open now, or null (data-section "dialog", data-dialog its kind;
//                          the server's newer revision at Done: keep mine / take theirs, data-action keep / theirs;
//                          the shortcuts: 'keys', closed by data-action keys-close or Esc)
//   EditUi.note(host)      the last note (NOTE_MS), or null
//   EditUi.issueText(q)    an issue of web/layout-rules.js as one line of the language shown (web/edit-text.js)
import { tr, I18n } from './i18n.js';
import { h } from './office-scene.js';
import { EditText } from './edit-text.js';
import { EditPanel } from './edit-panel.js';
import { EditInventory } from './edit-inventory.js';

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
  // the hub's refusals (GĐ6b Task 10, web/office-build-draft.js buildFail)
  'build.signedOut': () => tr('build.signedOut'),
  'build.tooFast': a => tr('build.tooFast', { n: String((a && a.n) ?? 1) }),
  'build.tooFastSoon': () => tr('build.tooFastSoon'),
  'build.hubBusy': () => tr('build.hubBusy'),
  'build.banned': () => tr('build.banned'),
  // a layout file imported (GĐ6b Task 11, web/own-boot.js buildImport)
  'build.import.done': () => tr('build.import.done'),
  'build.import.tooBig': a => tr('build.import.tooBig', { kb: String((a && a.kb) ?? '') }),
  'build.import.notJson': () => tr('build.import.notJson'),
  'build.import.invalid': () => tr('build.import.invalid'),
  'build.import.default': () => tr('build.import.default'),
  'build.import.readFailed': () => tr('build.import.readFailed'),
  'layout.notice.reset-bad': () => tr('layout.notice.resetBad'),
  'layout.notice.reset-newer': () => tr('layout.notice.resetNewer'),
  'layout.notice.migrated': () => tr('layout.notice.migrated'),
};
const issueText = EditText.issue;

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

// (a gold dot while an event brings new pieces: the Event tab's, EditInventory.eventNew; US-43)
const BADGE = { color: '#ffd166', marginLeft: 4 };
const BTN_STYLE = { position: 'absolute', bottom: 12, right: 56, zIndex: 100, height: 36, padding: '0 12px' },
  OUT_STYLE = { ...BTN_STYLE, opacity: 0.5, cursor: 'default' };
const shown = host => !host.building && !!host.canBuild && host.canBuild() && !(host.narrowMq && host.narrowMq.matches);
function button(host) {
  if (!shown(host)) return null;
  const badge = EditInventory.eventNew(),
    // (signed out on the hub's /build: nothing could be saved, QA H-24; and it looks it)
    out = !!(host.ownMode && host.own && host.own.signedOut);
  return h(
    'button',
    {
      className: 'btn',
      'data-action': 'build',
      'data-badge': badge ? 'event' : undefined,
      title: badge ? tr('build.title') + ' · ' + tr('build.event.badge') : tr('build.title'),
      disabled: !!host.buildOpening || out,
      'aria-describedby': hintShown(host) ? HINT_ID : undefined,
      style: out ? OUT_STYLE : BTN_STYLE,
      onClick: () => host.enterBuild(),
    },
    '⚒ ' + tr('build.button'),
    badge ? h('span', { style: BADGE, 'aria-hidden': 'true' }, '•') : null,
  );
}

// The one-time hint (Q15): shown with the Build button until Build mode is entered once. host.storage is the page's
// localStorage handle (office.js: null when blocked); reading or writing it may throw, then the hint is gone for this
// visit only. Read once per page (host.buildHinted), never per render.
const HINT_KEY = 'ai-terrarium.buildHinted';
function hintSeen(host) {
  if (host.buildHinted === undefined) {
    let seen = false;
    try {
      seen = !!(host.storage && host.storage.getItem(HINT_KEY));
    } catch (e) {
      seen = false;
    }
    host.buildHinted = seen;
  }
  return host.buildHinted;
}
function hinted(host) {
  if (host.buildHinted === true) return;
  host.buildHinted = true;
  try {
    if (host.storage) host.storage.setItem(HINT_KEY, '1');
  } catch (e) {
    // (private window, storage off: no hint again for this visit)
  }
}
// The note lets every pointer through (pointer-events none: the island under it is clicked as ever); only its ×
// takes a click or a tap, and it is a button, so the keyboard reaches it too. The Build button names the note's text
// (not its ×) as its description while it shows (aria-describedby), so a screen reader reads it with the button.
const HINT_ID = 'build-hint-text';
const HINT = {
  position: 'absolute',
  bottom: 56,
  right: 56,
  zIndex: 100,
  maxWidth: 220,
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  padding: '4px 4px 4px 10px',
  background: 'var(--surface)',
  border: '2px solid #ffd166',
  color: 'var(--fg)',
  fontSize: 12,
  boxShadow: '2px 2px 0 rgba(0,0,0,0.35)',
  pointerEvents: 'none',
};
const HINT_X = { padding: '0 6px', fontSize: 11, pointerEvents: 'auto' };
const hintShown = host => shown(host) && !hintSeen(host);
// × : gone for good, as if Build mode had been entered (EditUi.hinted), and the page drawn again without it
function dismissHint(host) {
  hinted(host);
  if (host.setState) host.setState({});
}
function hint(host) {
  if (!hintShown(host)) return null;
  return h(
    'div',
    { id: 'build-hint', 'data-section': 'build-hint', role: 'note', style: HINT },
    h('span', { id: HINT_ID }, tr('build.hint') + ' ↓'),
    h(
      'button',
      {
        className: 'btn',
        'data-action': 'build-hint-close',
        'aria-label': tr('build.note.close'),
        style: HINT_X,
        onClick: () => dismissHint(host),
      },
      '×',
    ),
  );
}

// The shortcuts ("?" in the panel): [keys, what they do].
const KEYS = [
  ['H', () => tr('build.keys.pan')],
  [() => tr('build.keys.spaceDrag'), () => tr('build.keys.panHold')],
  ['W A S D', () => tr('build.keys.wasd')],
  ['← ↑ → ↓', () => tr('build.keys.arrows')],
  ['Enter', () => tr('build.keys.enter')],
  [
    'F · L · T · Z',
    () => [tr('build.tool.floor'), tr('build.tool.path'), tr('build.tool.wall'), tr('build.tool.zone')].join(' · '),
  ],
  // the rail's buttons by number (R9: web/edit-rail.js)
  ['1 – 7 · 8 · 9', () => [tr('build.tools'), tr('build.part.view'), tr('build.part.island')].join(' · ')],
  ['Esc', () => tr('build.keys.esc')],
  ['R', () => tr('build.rotate')],
  ['Shift+R', () => tr('build.rotateCcw')],
  ['Del', () => tr('build.delete')],
  ['Ctrl+Z', () => tr('build.undo')],
  ['Ctrl+Y · Ctrl+Shift+Z', () => tr('build.redo')],
  ['Ctrl+D', () => tr('build.keys.copy')],
  [() => tr('build.keys.shiftClick'), () => tr('build.keys.multi')],
  [() => tr('build.keys.altDrag'), () => tr('build.keys.erase')],
];
function keysBox(host) {
  return box(
    [
      h('strong', null, tr('build.keys')),
      h(
        'table',
        { style: { borderCollapse: 'collapse', fontSize: 11 } },
        h(
          'tbody',
          null,
          KEYS.map(([k, what], i) =>
            h(
              'tr',
              { key: i },
              h(
                'td',
                { style: { padding: '2px 12px 2px 0', whiteSpace: 'nowrap', color: '#ffd166', verticalAlign: 'top' } },
                typeof k === 'function' ? k() : k,
              ),
              h('td', { style: { padding: '2px 0', verticalAlign: 'top' } }, what()),
            ),
          ),
        ),
      ),
      row(btn(tr('build.issues.close'), () => host.buildKeysShow(false), { act: 'keys-close' })),
    ],
    'keys',
    'dialog',
    520,
    KEYS_PROPS,
  );
}
// The shortcuts take the focus as they open (GĐ5 Task 10 fix round 1: a keyboard-only user is in the dialog, Tab
// within it); shut, the page hands it back where it was (office-build-ui.js buildKeysShow). A ref made once: React
// calls it as the dialog mounts, never on its renders after.
const FOCUS = { preventScroll: true };
function focusIn(el) {
  if (!el || !el.focus) return;
  const doc = el.ownerDocument,
    at = doc && doc.activeElement;
  if (!(at && el.contains && el.contains(at))) el.focus(FOCUS);
}
const KEYS_PROPS = Object.freeze({ tabIndex: -1, ref: focusIn });

const box = (kids, kind, role = 'dialog', width = 340, more = null) =>
  h(
    'div',
    {
      ...more,
      role,
      'data-section': 'dialog',
      'data-dialog': kind,
      onMouseDown: EditPanel.noFocus,
      style: {
        ...PANEL,
        zIndex: 101,
        top: '50%',
        left: '50%',
        transform: 'translate(-50%,-50%)',
        width,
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
// The questions: [the question, the yes, its title (a line of its own above it, or none)]. Back to default and Clear
// all are undoable (said in the question). The size's: the title asks, the line under it says what goes. Restore
// previous's says when that island was saved (GĐ5 Q12).
const CONFIRM = {
  cancel: [() => tr('build.confirm.cancel'), () => tr('build.confirm.yes')],
  default: [() => tr('build.confirm.default'), () => tr('build.confirm.ok')],
  blank: [() => tr('build.clear.confirm'), () => tr('build.confirm.ok')],
  prev: [s => tr('build.restore.confirm', { at: savedAt(s.prev) }), () => tr('build.confirm.ok')],
  size: [
    s => (s.confirmStart === 'default' ? tr('build.size.warnDefault') : tr('build.size.warn')),
    () => tr('build.size.yes'),
    () => tr('build.size.title'),
  ],
  preset: [() => tr('build.preset.warn'), () => tr('build.preset.yes'), () => tr('build.preset.title')],
};
// When the island before the last Done was saved, in the page's language ('?' when the file does not say).
function savedAt(prev) {
  const at = prev && prev.savedAt;
  if (!Number.isFinite(at)) return '?';
  try {
    return new Date(at).toLocaleString(I18n.locale, { dateStyle: 'medium', timeStyle: 'short' });
  } catch (e) {
    return new Date(at).toISOString();
  }
}
const row = (...kids) => h('div', { style: { display: 'flex', gap: 8, justifyContent: 'flex-end' } }, ...kids);
// The size's question (spec 2026-12-07 §5): start from that size's default (checked, Tiny, Small, Medium) or an empty
// island, each a radio (data-action start-default, start-blank); Large, with no default, says it starts empty
const SIZE_NAME = {
  xs: () => tr('build.size.xs'),
  s: () => tr('build.size.s'),
  m: () => tr('build.size.m'),
  l: () => tr('build.size.l'),
};
const GOLD = '#ffd166';
function startChoice(host, s) {
  if (s.confirmSize === 'l')
    return h('span', { 'data-line': 'no-default', style: { fontSize: 11, color: 'var(--muted)' } }, [
      tr('build.size.noDefault'),
    ]);
  const opt = (start, label, note) => {
    const on = s.confirmStart === start;
    return h(
      'button',
      {
        key: start,
        role: 'radio',
        'aria-checked': on,
        'data-action': 'start-' + start,
        className: 'btn' + (on ? ' btn-active' : ''),
        onClick: () => host.buildDo({ type: 'confirmStart', start }),
        style: {
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 2,
          padding: '6px 8px',
          textAlign: 'left',
          // (the colours the active button's own: gold on its light ground could not be read)
          outline: on ? '2px solid ' + GOLD : 'none',
        },
      },
      h('strong', { style: { fontSize: 11 } }, (on ? '◉ ' : '○ ') + label),
      note ? h('span', { style: { fontSize: 10, opacity: 0.75 } }, note) : null,
    );
  };
  return h(
    'div',
    {
      role: 'radiogroup',
      'aria-label': tr('build.size.title'),
      style: { display: 'flex', flexDirection: 'column', gap: 6 },
    },
    opt(
      'default',
      tr('build.size.startDefault', { size: SIZE_NAME[s.confirmSize]() }),
      tr('build.size.startDefaultNote'),
    ),
    opt('blank', tr('build.size.startBlank'), null),
  );
}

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
        h('span', null, ask.kind === 'take' ? tr('build.lock.take') : tr('build.lock.takeDone')),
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
        q[2] ? h('strong', { 'data-line': 'title' }, q[2]()) : null,
        s.confirm === 'size' ? startChoice(host, s) : null,
        h('span', { 'data-line': 'ask' }, q[0](s)),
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
  if (host.building && host.buildKeys) return keysBox(host);
  return null;
}

function note(host) {
  const n = host.buildNote;
  // (on the hub, "another tab took over" stays until closed: the tab that lost the builder is often not looked at for
  // a while, QA H-23 / US-08 AC5)
  const keep = n && n.key === 'build.taken' && !!host.ownMode;
  if (!n || (!keep && Date.now() - n.at > NOTE_MS)) return null;
  return h(
    'div',
    {
      role: 'status',
      'data-section': 'note',
      'data-note': n.key,
      style: {
        ...PANEL,
        // while building: under the island, in the middle of the stage left of the panel
        ...(host.building ? { bottom: 16 } : { top: 10 }),
        left: 'calc(50% - ' + EditPanel.pad(host) / 2 + 'px)',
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

export const EditUi = { button, hint, hintShown, hinted, dialog, note, issueText, NOTE_MS };
