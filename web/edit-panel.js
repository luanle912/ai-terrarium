// The builder's one panel (docs/specs/2026-11-20-island-builder-design.md §7.4b; GĐ3 Task 15b; R9 Task 1, Build panel
// B: docs/specs/2026-11-25-build-panel-b-design.md §4): every control of Build mode in one panel fixed on the right of
// the stage, folded to a narrow strip on a click (remembered in localStorage). Four regions, each with its data-panel,
// in this order:
//   head     (stays) "Build", ↶ Undo, ↷ Redo, Cancel, Done (the accent), A−, A+, "?" (the shortcuts: EditUi.dialog
//            'keys'; the three in a ⋮ menu where the row would not hold them), » (data-action="panel-fold")
//   rail     (stays, on the left, 44 px) the seven tools and the View and Island pages (web/edit-rail.js)
//   middle   (follows what is being done) a one-line hint, then an open page (View, Island, the issues' list:
//            web/edit-pages.js), else the tool's options and what it works with: the selection's item panel, the
//            building or zone panel, the inventory (web/edit-panel-frame.js)
//   foot     (stays) the draft's state, the status in the counters' place while there is one, else the counters,
//            and "N to fix" opening the issues' page (web/edit-panel-frame.js)
// The panel is always as tall as the stage (less GAP above and below: PO 01/12, over review UX #3's panel that ended
// under a short tool), whatever the tool or what it holds: the head and the foot stay pinned, the rail and the middle
// fill the height between them (the middle's content from its top, the room left at its bottom) and scroll inside
// when it is short (D15: under 450 px): Done never scrolls away. Folded, the strip spans the height too. On any
// touch screen ((any-pointer: coarse), a touch laptop's too: GĐ5 Q14) every button is at least 44 px (web/styles.css),
// the rail is 52 px (the panel 8 px wider with it) and names its tools under their icons, as it does from
// --build-ui 1.3.
// Folded: a strip of Done, Undo, Redo, the seven tools and Unfold (web/edit-rail.js). React elements through h(); every
// string through tr(); the state is the office's (host.edit, host.buildPanelMin, host.buildPage, host.buildKeys).
//   EditPanel.panel(host)  the panel while building, or null; the same element while the toolbar's render key
//                          (web/office-build-ui.js buildUi, the page in it) and the language stay (the page renders
//                          every 300 ms)
//   EditPanel.status(host) [text, colour]: the panel's line (EditPanelFrame.line; a wall piece placed says its
//                          wall's edge, GĐ5 FW2 B15; a floor stroke over the shore names what it leaves out, B7)
//   EditPanel.page(host) / openPage(host, p)  the page the middle shows (null, 'view', 'island', 'issues') / one
//                          opened, or shut when it is open already (EditRail)
//   EditPanel.pad(host)    the px the panel takes off the stage's right (the island is laid out left of it), 0 when
//                          not building
//   EditPanel.restore(host) / fold(host) / unfold(host)  the folded state read back / switched / opened (and kept),
//                          each in a try/catch
//   EditPanel.WIDTH, STRIP its widths (px, border box, at scale 1)
//   EditPanel.textEntry(el)  whether el takes typing (a text-like input, a textarea, a select, an editable element):
//                          the builder's keys leave it alone; a checkbox, a radio or a button is none (US-28)
//   EditPanel.focusKeep(doc, panel, at)  the focus, lost with the control that had it (at), to the rail's button on
//   EditPanel.shutMenu(root, target)  the head's ⋮ menu shut (Esc, a press outside it): whether it was open
//   EditPanel.noFocus(e)   the panel's and the dialogs' mousedown: a press on a button or a checkbox (a label too)
//                          takes no focus, so Space after it pans and never clicks that button again (US-47 / G2); a
//                          text entry takes it as ever. The keyboard's Tab still reaches every control
// Nothing here runs per frame or per pointer move: React renders it when what it shows changed.
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { EditRail } from './edit-rail.js';
import { EditPanelFrame } from './edit-panel-frame.js';

// (the middle's 340 px and the rail's 44: the spec's ceiling at scale 1)
const WIDTH = 384,
  STRIP = 44,
  GAP = 10;

const NOT_TEXT = /^(checkbox|radio|button|submit|reset|color|file|image)$/i,
  NO_FOCUS = 'button, summary, [role="button"], input[type="checkbox"], input[type="radio"], label';
function textEntry(t) {
  if (!t) return false;
  const tag = t.tagName || '';
  if (t.isContentEditable || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return tag === 'INPUT' && !NOT_TEXT.test(t.type || '');
}
function noFocus(e) {
  const t = e && e.target;
  if (!t || textEntry(t) || (e.button !== undefined && e.button !== 0)) return;
  if (t.closest && t.closest(NO_FOCUS)) e.preventDefault();
}

// B13 (GĐ5 FW4): entering Build hands the focus to the panel's active tool (Select by default; FW4 fix round 1),
// else its first tool, else (folded) the strip's first button; or to `prefer` when it is there (the fold button after
// a fold by keyboard, M5). Whether there was one to take it (none yet: asked again after the next render)
const FOCUS = { preventScroll: true };
const ACTIVE_TOOL = '[data-tool][aria-pressed="true"]';
function focusIn(panel, prefer = null) {
  const q = sel => (sel && panel && panel.querySelector ? panel.querySelector(sel) : null);
  const b = q(prefer) || q(ACTIVE_TOOL) || q('[data-tool]') || q('button');
  if (!b || !b.focus) return false;
  b.focus(FOCUS);
  return true;
}
// The control that had the focus gone with a render ("← Back" on the issues' page, an issue picked, a page shut by its
// digit): the focus to the rail's button that is on (the page's, else the tool's), never left on the body (T1 review
// P2). at: what had it before the render (office-build-ui.js buildUi); whether it moved it
const RAIL_ON = '[data-panel="rail"] [aria-pressed="true"]';
function focusKeep(doc, panel, at) {
  const now = doc ? doc.activeElement : null;
  if (!at || at.isConnected !== false || (now && now !== doc.body)) return false;
  return focusIn(panel, RAIL_ON);
}
// Where the shortcuts dialog hands the focus as it shuts (FW4 fix M4): its opener while it is still on the page (and
// not the body), else the panel's "?" button, else (folded) the strip's first button, else the stage itself
// ("?" in the ⋮ menu while it is shut: the menu's own button)
const shown = b => {
  const d = b && b.closest ? b.closest('details:not([open])') : null;
  return d && d.querySelector ? d.querySelector('summary') || b : b;
};
function focusBack(doc, stage, from) {
  if (from && from !== (doc && doc.body) && from.isConnected !== false) return from;
  const panel = stage && stage.querySelector ? stage.querySelector('[data-section="panel"]') : null,
    b =
      panel && panel.querySelector
        ? shown(panel.querySelector('[data-action="keys"]')) || panel.querySelector('button')
        : null;
  return b || stage || null;
}
// Where the shortcuts dialog hands the focus back as it shuts: the button that opened it (a click on "?" takes no
// focus, noFocus), else what had the focus at the "?" key, else (the page's body) the panel's "?" button.
function keysFrom(doc, stage, opener) {
  if (opener) return opener;
  const at = doc ? doc.activeElement : null;
  if (at && at !== doc.body) return at;
  return stage && stage.querySelector
    ? shown(stage.querySelector('[data-section="panel"] [data-action="keys"]'))
    : null;
}

// A touch screen (GĐ4a Q10, (pointer: coarse): office.js coarseMq): the tools' names under their icons, Select many.
// Any touch screen, a touch laptop's too (GĐ5 Q14, (any-pointer: coarse): anyCoarseMq): every button of the panel
// at least 36 px (web/styles.css).
const { isCoarse, anyCoarse } = EditRail;
// (folded on any touch screen the strip is 8 px wider: its buttons 44 px, GĐ5 FW4)
const stripW = EditRail.railW;
// the open panel's width: the middle's 340 beside the rail (its 8 px more on any touch screen widen the panel, so the
// middle keeps its 340: the sweep found the inventory 4 px too wide for it there, R9 Task 5)
const openW = host => WIDTH + stripW(host) - STRIP;

// The panel's scale (GĐ5 FW4 R3b): one CSS custom property, --build-ui, on the panel, which is zoomed by it (every
// px inside it with it: the tools, the cards, the status, the building panel). Auto by the viewport's CSS width (1
// under 1600 px, 1.15 from 1600, 1.3 from 1920, 1.5 from 2400), A−/A+ one step either side (kept per viewer); above 1
// never wider than 30% of the viewport (nor under 1 by that cap).
const STEPS = [0.85, 1, 1.15, 1.3, 1.5, 1.75],
  SCALE_STORE = 'ai-terrarium.buildScale',
  CAP = 0.3;
const autoStep = vw => (vw >= 2400 ? 4 : vw >= 1920 ? 3 : vw >= 1600 ? 2 : 1);
function scaleOf(vw, pick = 0) {
  const s = STEPS[Math.max(0, Math.min(STEPS.length - 1, autoStep(vw) + pick))];
  return s <= 1 ? s : Math.max(1, Math.min(s, Math.floor(((CAP * vw) / WIDTH) * 1000) / 1000));
}
const scaleNow = host => host.buildScale || 1;
// the lowest A− step: on any touch screen none that takes the panel under 1 (its 44 px targets, FW4 fix M7)
const minPick = (host, vw) => (anyCoarse(host) && scaleOf(vw, -1) < 1 ? 0 : -1);
const viewOf = host => (host.viewW ? host.viewW() : 0);
function scaleRead(host) {
  let pick = 0;
  try {
    pick = typeof localStorage !== 'undefined' ? Number(localStorage.getItem(SCALE_STORE)) || 0 : 0;
  } catch (e) {
    pick = 0;
  }
  host.buildScalePick = Math.max(-1, Math.min(1, Math.round(pick)));
}
// The scale for a viewport vw px wide: whether it changed
function rescale(host, vw) {
  const s = scaleOf(vw, Math.max(minPick(host, vw), host.buildScalePick || 0));
  if (s === host.buildScale) return false;
  host.buildScale = s;
  return true;
}
// A−/A+: the choice kept (a storage that throws: for this visit), the scale again, the panel measured once rendered
function resize(host, step) {
  const was = Math.max(minPick(host, viewOf(host)), host.buildScalePick || 0),
    pick = Math.max(minPick(host, viewOf(host)), Math.min(1, was + step));
  if (pick === was) return;
  host.buildScalePick = pick;
  try {
    if (pick) localStorage.setItem(SCALE_STORE, String(pick));
    else localStorage.removeItem(SCALE_STORE);
  } catch (e) {
    // (private window, storage off)
  }
  rescale(host, viewOf(host));
  host.buildMeasureDue = true;
  host.buildUi(true);
}
// What the panel takes off the stage's right, measured (its left edge to the end of the stage's padding box, read
// on a resize and after a render that changed the scale or the fold, never per frame): whether it changed. Kept with
// what it was measured at; another scale, fold or pointer falls back to the width the scale gives until measured.
const measureKey = host => scaleNow(host) + (host.buildPanelMin ? 'm' : 'f') + (anyCoarse(host) ? 'c' : '');
function measure(host, stage, el) {
  if (!stage || !el || !el.getBoundingClientRect) return false;
  const r = stage.getBoundingClientRect(),
    q = el.getBoundingClientRect(),
    w = Math.ceil(r.left + (stage.clientLeft || 0) + stage.clientWidth - q.left),
    k = measureKey(host),
    m = host.buildPanelW;
  if (!(w > 0) || (m && m.k === k && m.w === w)) return false;
  host.buildPanelW = { k, w };
  return true;
}
function pad(host) {
  if (!host.building || !host.edit) return 0;
  const m = host.buildPanelW;
  if (m && m.k === measureKey(host)) return m.w + GAP;
  return Math.ceil((host.buildPanelMin ? stripW(host) : openW(host)) * scaleNow(host)) + 2 * GAP;
}

const PANEL = {
  position: 'absolute',
  zIndex: 100,
  top: GAP,
  right: GAP,
  height: 'calc(100% - ' + 2 * GAP + 'px)',
  boxSizing: 'border-box',
  background: 'var(--surface)',
  border: '2px solid var(--border)',
  color: 'var(--fg)',
  fontSize: 12,
  boxShadow: '2px 2px 0 rgba(0,0,0,0.35)',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
};
// The rail and the middle side by side between the head and the foot: all the height the two leave (each scrolls
// inside when it is not enough: D15), so the head (Done in it) and the foot always show, at the panel's top and foot.
const ROW = { display: 'flex', flex: '1 1 auto', minHeight: 0, alignItems: 'stretch' };
// what the head's A−/A+ do and whether they can (web/edit-panel-frame.js head)
const UI = {
  resize,
  canSmaller: host => (host.buildScalePick || 0) > minPick(host, viewOf(host)),
  canBigger: host => (host.buildScalePick || 0) < 1,
};

function panel(host) {
  const s = host.edit;
  if (!host.building || !s) return null;
  const min = !!host.buildPanelMin,
    lang = tr('build.panel'),
    k = host.buildUiKey,
    c = host.panelEl;
  const coarse = isCoarse(host) + 2 * anyCoarse(host),
    scale = scaleNow(host);
  if (k && c && c.k === k && c.min === min && c.lang === lang && c.look === host.look && c.coarse === coarse)
    if (c.scale === scale) return c.el;
  const busy = !!host.buildBusy,
    open = EditPanelFrame.openOf(s),
    blocked = open.length > 0,
    pg = EditRail.page(host);
  const el = h(
    'div',
    {
      role: 'region',
      'aria-label': lang,
      'data-section': 'panel',
      'data-folded': min ? 'yes' : 'no',
      onMouseDown: noFocus,
      style: {
        ...PANEL,
        ...(min
          ? { width: stripW(host), padding: '6px 4px', gap: 3, alignItems: 'stretch', overflowY: 'auto' }
          : { width: openW(host) }),
        '--build-ui': scale,
        zoom: 'var(--build-ui)',
      },
    },
    ...(min
      ? EditRail.strip(host, busy, blocked)
      : [
          EditPanelFrame.head(host, s, busy, blocked, open, UI),
          h('div', { 'data-row': '', style: ROW }, EditRail.rail(host), EditPanelFrame.middle(host, s, busy, open, pg)),
          EditPanelFrame.foot(host, s, open, pg),
        ]),
  );
  host.panelEl = { k, min, lang, look: host.look, coarse, scale, el };
  return el;
}

const statusOf = host => EditPanelFrame.line(host).slice(0, 2);
const { restore, fold, unfold, page, openPage, selected } = EditRail;
const { shutMenu } = EditPanelFrame;

export const EditPanel = {
  ...{ panel, status: statusOf, pad, restore, fold, unfold, page, openPage, selected, isCoarse, textEntry, noFocus },
  ...{ scaleOf, scaleRead, rescale, measure, focusIn, focusBack, keysFrom, focusKeep, shutMenu },
  ...{ WIDTH, STRIP, STEPS },
};
