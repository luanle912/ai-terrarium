// The Build panel's vertical tool rail and its folded strip (docs/history.md#build-panel-b §4.1, §4.6;
// R9 Task 1), and the panel's own navigation: which page its middle shows and whether it is folded.
//   rail      (data-panel="rail") the seven tools, a Lucide icon each (web/edit-icons.js; Pan, Select, Floor, Path,
//             Flowers, Wall, Zone: data-tool and data-action, the tool's name), then a gap, then the pages
//             (data-action "page-view", "page-island", "page-help"). The one on carries aria-pressed and the gold ring;
//             each is named by aria-label and by a tooltip with its keys (the tool's letter where it has one, and its
//             digit 1–9: KEYS). The name shows small under the icon wherever it fits in two lines (else the icon
//             alone; docs/specs/2026-12-07-build-panel-ux-design.md §3)
//             The tools and the pages are two groups (role="group", "Tools" and "Pages": T1 review P10)
//   strip     (folded) ✓ Done, ↶ Undo, ↷ Redo (T1 review P1), the seven tools, and « at the foot to open the panel
//             again
// A page (View, Island, the issues' list) is the panel's state, never the document's: host.buildPage, null or
// { p, at }, at the tool and the selection it was opened on; another tool or another selection closes it (a click on
// a tool's button too). It is in the render key (web/office-build-ui.js buildUi).
//   EditRail.page(host)          null, 'view', 'island', 'help' or 'issues' (the issues' page only while there are
//                                some)
//   EditRail.openPage(host, p)   page p in the middle, or the tool's again when p is open already (or p null)
//   EditRail.pick(host, t)       tool t's button: the page closed, the tool on; folded, a tool with options (Floor,
//                                Path, Flowers, Wall, Zone) opens the panel again
//   EditRail.key(host, k)        a digit key: 1–7 a tool (as its button), 8 View, 9 Island; whether k was one
//   EditRail.restore(host) / fold(host, e) / unfold(host)  the folded state read back / switched / opened (each kept
//                                in localStorage, in a try/catch: a storage that throws keeps it for this visit)
//   EditRail.selected(host, was, s)  a selection made on the island while folded: the panel opens again (§4.6), once
//                                its drag (a press on the piece) is let go
// React elements through h(); every string through tr(). Nothing here runs per frame or per pointer move.
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { EditShellUi } from './edit-shell-ui.js';
import { EditIcons } from './edit-icons.js';

const { TOOLS, TOOL_NAME, TOOL_KEY, TOOL_ICON } = EditShellUi;
const STORE = 'ai-terrarium.buildPanel',
  GOLD = '#ffd166';
const PAGES = ['view', 'island', 'help'];
const PAGE_NAME = {
  view: () => tr('build.part.view'),
  island: () => tr('build.part.island'),
  help: () => tr('build.part.help'),
};
// (the Guide: the onboarding's steps and keys again, web/edit-onboard.js; no digit of its own)
const PAGE_ICON = { view: 'eye', island: 'tree-palm', help: 'circle-question-mark' };
// the digit keys: the tools in the rail's order, then the two pages
const KEYS = Object.freeze(
  Object.fromEntries([
    ...TOOLS.map((t, i) => [String(i + 1), { tool: t }]),
    ['8', { p: 'view' }],
    ['9', { p: 'island' }],
  ]),
);
const digitOf = (k, v) => Object.keys(KEYS).find(d => KEYS[d][k] === v);
// the tools whose options live in the panel: folded, their button opens it again
const OPTIONED = new Set(['floor', 'path', 'cover', 'wall', 'zone']);

const isCoarse = host => !!(host.coarseMq && host.coarseMq.matches);
const anyCoarse = host => isCoarse(host) || !!(host.anyCoarseMq && host.anyCoarseMq.matches);

// ---- the folded state ----
function restore(host) {
  let min = false;
  try {
    min = typeof localStorage !== 'undefined' && localStorage.getItem(STORE) === 'min';
  } catch (e) {
    min = false;
  }
  host.buildPanelMin = min;
}
function keep(min) {
  try {
    if (min) localStorage.setItem(STORE, 'min');
    else localStorage.removeItem(STORE);
  } catch (e) {
    // (private window, storage off: for this visit only)
  }
}
// (by keyboard, a click of detail 0, the focus goes to the fold button that replaces this one: FW4 fix M5; by mouse it
// stays where it was, as EditPanel.noFocus keeps it)
function fold(host, e = null) {
  host.buildPanelMin = !host.buildPanelMin;
  if (e && e.detail === 0) {
    host.buildFocusTo = '[data-action="panel-fold"]';
    host.buildFocusDue = true;
  }
  keep(host.buildPanelMin);
  host.buildMeasureDue = true;
  host.buildUi(true);
}
// (render: false when the caller renders next itself)
function unfold(host, render = true) {
  if (!host.buildPanelMin) return false;
  host.buildPanelMin = false;
  keep(false);
  host.buildMeasureDue = true;
  if (render) host.buildUi(true);
  return true;
}
const selKey = sel => (sel.length ? sel.join(',') : '');
// (a press on a piece picks it and starts its drag: the panel opens once the drag is let go, never mid-press, as the
// wider panel lays the island out again under the pointer and the piece would jump: T1 review P7, seen in the browser)
function selected(host, was, s) {
  if (!host.buildPanelMin || !s || !s.sel.length) return (host.buildUnfoldDue = false);
  if (!(was && selKey(was.sel) === selKey(s.sel))) host.buildUnfoldDue = true;
  if (!host.buildUnfoldDue || s.drag) return false;
  host.buildUnfoldDue = false;
  return unfold(host);
}

// ---- the page ----
const atOf = s => (s.tool === 'place' ? 'select' : s.tool) + '|' + selKey(s.sel);
const openOf = s => s.issues.filter(q => q.cls === 'pending' || q.cls === 'reject');
function page(host) {
  const P = host.buildPage,
    s = host.edit;
  if (!P) return null;
  // (another tool or selection since: closed for good, so coming back to that tool shows the tool's own middle)
  if (!s || P.at !== atOf(s) || (P.p === 'issues' && !openOf(s).length)) {
    host.buildPage = null;
    return null;
  }
  return P.p;
}
function openPage(host, p) {
  const s = host.edit;
  if (!s) return;
  host.buildPage = !p || page(host) === p ? null : { p, at: atOf(s) };
  if (host.buildPage) unfold(host, false);
  host.buildUi(true);
}
function pick(host, t) {
  if (!tools(host).includes(t)) return;
  const had = !!host.buildPage;
  host.buildPage = null;
  if (OPTIONED.has(t)) unfold(host);
  host.buildDo({ type: 'tool', tool: t });
  // (the same tool again: no new state, so no render of its own; the page closed still wants one)
  if (had) host.buildUi(true);
}
function key(host, k) {
  const d = KEYS[k];
  if (!d) return false;
  if (d.tool) pick(host, d.tool);
  else openPage(host, d.p);
  return true;
}

// ---- the buttons ----
// A name under its icon (touch, or --build-ui 1.3 and up): 8 px in the panel's JetBrains Mono (0.6 em a Latin letter,
// 1 em a CJK or Hangul one, about 0.62 em a Thai one, the marks over or under a letter none), at most two lines of
// NAME_PX; a word wider than a line (es "Seleccionar") leaves the name out: the icon alone, named in its tooltip.
const NAME_PX = 38,
  NAME_SIZE = 8;
const MARK = c => (c >= 0x300 && c <= 0x36f) || c === 0xe31 || (c >= 0xe34 && c <= 0xe3a) || (c >= 0xe47 && c <= 0xe4e);
const wide = c => c >= 0x2e80;
function widthOf(word, size = NAME_SIZE) {
  let w = 0;
  for (const ch of word.normalize('NFC')) {
    const c = ch.codePointAt(0);
    if (!MARK(c)) w += wide(c) ? size : c >= 0xe00 && c <= 0xe7f ? size * 0.62 : size * 0.6;
  }
  return w;
}
function fitsTwo(name, px = NAME_PX, size = NAME_SIZE) {
  const space = size * 0.6;
  let lines = 1,
    at = 0;
  // a piece w wide on the line, a space before it when the line has one already
  const put = (w, gap) => {
    const need = at ? at + gap + w : w;
    if (need <= px + 1e-9) at = need;
    else lines++, (at = w);
  };
  for (const word of name.split(/\s+/).filter(Boolean)) {
    // (a CJK word breaks between any two of its letters)
    if ([...word].every(ch => wide(ch.codePointAt(0)))) [...word].forEach((ch, i) => put(size, i ? 0 : space));
    else {
      const w = widthOf(word, size);
      if (w > px + 1e-9) return false;
      put(w, space);
    }
    if (lines > 2) return false;
  }
  return true;
}
// (always since docs/specs/2026-12-07-build-panel-ux-design.md §3: an icon alone was hard to tell apart; it was only
// on a touch screen or from --build-ui 1.3)
const showNames = () => true;
const keysOf = (letter, digit) => [letter, digit].filter(Boolean).join(' · ');
function railBtn(icon, name, keys, on, onClick, data, named) {
  return h(
    'button',
    {
      ...data,
      className: 'btn' + (on ? ' btn-active' : ''),
      'aria-pressed': on,
      'aria-label': name,
      title: name + (keys ? ' (' + keys + ')' : ''),
      onClick,
      style: {
        width: '100%',
        padding: '2px 0',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 1,
        flex: 'none',
        outline: on ? '2px solid ' + GOLD : 'none',
      },
    },
    h('span', { 'aria-hidden': true, style: { display: 'flex', height: 18 } }, EditIcons.icon(icon, 18)),
    named && fitsTwo(name)
      ? h(
          'span',
          {
            'data-rail-name': '',
            style: { fontSize: NAME_SIZE, lineHeight: '9px', maxWidth: NAME_PX, textAlign: 'center' },
          },
          name,
        )
      : null,
  );
}
// (in the rail a page open takes the ring from the tool; the folded strip shows no page)
// The tools offered: all but Zone on the owner's page on the hub (host.ownMode), whose zones carry no project.
const tools = host => (host && host.ownMode ? TOOLS.filter(t => t !== 'zone') : TOOLS);
function toolBtns(host, named, paged) {
  const s = host.edit;
  return tools(host).map(t => {
    const on = !paged && (s.tool === t || (t === 'select' && s.tool === 'place'));
    return h(
      'span',
      { key: t, style: { display: 'flex' } },
      railBtn(
        TOOL_ICON[t],
        TOOL_NAME[t](),
        keysOf(TOOL_KEY[t], digitOf('tool', t)),
        on,
        () => pick(host, t),
        {
          'data-tool': t,
          'data-action': t,
        },
        named,
      ),
    );
  });
}
const COLUMN = { display: 'flex', flexDirection: 'column', gap: 3, flex: 'none', boxSizing: 'border-box' };
const GROUP = { display: 'flex', flexDirection: 'column', gap: 3, flex: 'none' };
// the rail's width: 44 px, 52 on any touch screen (its 44 px buttons)
const railW = host => 44 + (anyCoarse(host) ? 8 : 0);
function rail(host) {
  const named = showNames(host),
    now = page(host);
  return h(
    'div',
    {
      'data-panel': 'rail',
      style: {
        ...COLUMN,
        width: railW(host),
        padding: '6px 4px',
        borderRight: '1px solid var(--border)',
        overflowY: 'auto',
        overscrollBehavior: 'contain',
        minHeight: 0,
      },
    },
    h('div', { role: 'group', 'aria-label': tr('build.tools'), style: GROUP }, ...toolBtns(host, named, !!now)),
    h('span', { 'aria-hidden': true, style: { flex: '1 0 10px' } }),
    h(
      'div',
      { role: 'group', 'aria-label': tr('build.pages'), style: GROUP },
      ...PAGES.map(p =>
        h(
          'span',
          { key: p, style: { display: 'flex' } },
          railBtn(
            PAGE_ICON[p],
            PAGE_NAME[p](),
            digitOf('p', p),
            now === p,
            () => openPage(host, p),
            {
              'data-action': 'page-' + p,
            },
            named,
          ),
        ),
      ),
    ),
  );
}
// Folded: ✓ Done, ↶ Undo, ↷ Redo, the seven tools, « at the foot.
function strip(host, busy, blocked) {
  const s = host.edit;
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
        // (its height the stylesheet's: 32 px, 44 on any touch screen)
        style: { width: '100%', padding: 0, fontSize: 14, flex: 'none', opacity: o.off ? 0.5 : 1 },
      },
      label,
    );
  return [
    icon('✓', tr('build.done'), () => host.leaveBuild('done'), 'done', { accent: true, off: busy || blocked }),
    icon('↶', tr('build.undo'), () => host.buildDo({ type: 'undo' }), 'undo', { off: busy || !s.past.length }),
    icon('↷', tr('build.redo'), () => host.buildDo({ type: 'redo' }), 'redo', { off: busy || !s.future.length }),
    ...toolBtns(host, false, false),
    h('span', { key: 'gap', 'aria-hidden': true, style: { flex: '1 0 8px' } }),
    icon('«', tr('build.panel.unfold'), e => fold(host, e), 'panel-fold'),
  ];
}

export const EditRail = {
  ...{ rail, strip, page, openPage, pick, key, tools, restore, fold, unfold, selected, fitsTwo, railW },
  ...{ isCoarse, anyCoarse, KEYS, PAGES, NAME_PX },
};
