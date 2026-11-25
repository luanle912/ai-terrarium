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
//   island   (folded) the three sizes (a row, caps under), Back to default, Clear all, Restore previous (GĐ5 Q12:
//            the island before the last Done, off with a note when there is none): far from Done, each asked first
//            (EditUi.dialog)
// The panel is as tall as what it holds (at most the stage's height, the middle scrolling then): with the Floor or the
// Zone tool, whose part is short, it ends under it and leaves the island below uncovered (review UX #3). Under the head
// the rest is one body (data-panel body) that scrolls when even the middle at its least (MAIN_MIN) does not fit (D15:
// a stage under 450 px); the head, Done in it, never scrolls away. On any touch screen ((any-pointer: coarse), a
// touch laptop's too: GĐ5 Q14) every button is at least 36 px (web/styles.css); on one whose finger is the pointer
// ((pointer: coarse), isCoarse) the tools show their names too (web/edit-shell-ui.js).
// Folded: a strip of Unfold, Undo, Redo and Done. React elements through h(); every string through tr(); the state is
// the office's (host.edit, host.buildPanelMin, host.buildKeys).
//   EditPanel.panel(host)  the panel while building, or null; the same element while the toolbar's render key
//                          (web/office-build-ui.js buildUi) and the language stay (the page renders every 300 ms)
//   EditPanel.status(host) [text, colour]: the status line (statusOf below; a wall piece placed says its wall's
//                          edge, GĐ5 FW2 B15; a floor stroke over the shore names what it leaves out, B7)
//   EditPanel.pad(host)    the px the panel takes off the stage's right (the island is laid out left of it), 0 when
//                          not building
//   EditPanel.restore(host) / fold(host)  the folded state read back / switched (and kept), each in a try/catch
//   EditPanel.WIDTH, STRIP its widths (px, border box)
//   EditPanel.textEntry(el)  whether el takes typing (a text-like input, a textarea, a select, an editable element):
//                          the builder's keys leave it alone; a checkbox, a radio or a button is none (US-28)
//   EditPanel.noFocus(e)   the panel's and the dialogs' mousedown: a press on a button or a checkbox (a label too)
//                          takes no focus, so Space after it pans and never clicks that button again (US-47 / G2); a
//                          text entry takes it as ever. The keyboard's Tab still reaches every control
// Nothing here runs per frame or per pointer move: React renders it when what it shows changed.
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { Catalog } from './catalog.js';
import { LayoutOps } from './layout-ops.js';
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

const NOT_TEXT = /^(checkbox|radio|button|submit|reset|color|file|image)$/i,
  NO_FOCUS = 'button, [role="button"], input[type="checkbox"], input[type="radio"], label';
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
// Where the shortcuts dialog hands the focus as it shuts (FW4 fix M4): its opener while it is still on the page (and
// not the body), else the panel's "?" button, else (folded) the strip's first button, else the stage itself
function focusBack(doc, stage, from) {
  if (from && from !== (doc && doc.body) && from.isConnected !== false) return from;
  const panel = stage && stage.querySelector ? stage.querySelector('[data-section="panel"]') : null,
    b =
      panel && panel.querySelector
        ? panel.querySelector('[data-action="keys"]') || panel.querySelector('button')
        : null;
  return b || stage || null;
}
// Where the shortcuts dialog hands the focus back as it shuts: the button that opened it (a click on "?" takes no
// focus, noFocus), else what had the focus at the "?" key, else (the page's body) the panel's "?" button.
function keysFrom(doc, stage, opener) {
  if (opener) return opener;
  const at = doc ? doc.activeElement : null;
  if (at && at !== doc.body) return at;
  return stage && stage.querySelector ? stage.querySelector('[data-section="panel"] [data-action="keys"]') : null;
}

function restore(host) {
  let min = false;
  try {
    min = typeof localStorage !== 'undefined' && localStorage.getItem(STORE) === 'min';
  } catch (e) {
    min = false;
  }
  host.buildPanelMin = min;
}
// (by keyboard, a click of detail 0, the focus goes to the fold button that replaces this one: FW4 fix M5; by mouse it
// stays where it was, as noFocus keeps it)
function fold(host, e = null) {
  host.buildPanelMin = !host.buildPanelMin;
  if (e && e.detail === 0) {
    host.buildFocusTo = '[data-action="panel-fold"]';
    host.buildFocusDue = true;
  }
  try {
    if (host.buildPanelMin) localStorage.setItem(STORE, 'min');
    else localStorage.removeItem(STORE);
  } catch (e) {
    // (private window, storage off: folded for this visit only)
  }
  host.buildMeasureDue = true;
  host.buildUi(true);
}
// A touch screen (GĐ4a Q10, (pointer: coarse): office.js coarseMq): the tools' names under their icons, Select many.
// Any touch screen, a touch laptop's too (GĐ5 Q14, (any-pointer: coarse): anyCoarseMq): every button of the panel
// at least 36 px (web/styles.css).
const isCoarse = host => !!(host.coarseMq && host.coarseMq.matches);
const anyCoarse = host => isCoarse(host) || !!(host.anyCoarseMq && host.anyCoarseMq.matches);
// (folded on any touch screen the strip is 8 px wider: its buttons 44 px, GĐ5 FW4)
const stripW = host => STRIP + (anyCoarse(host) ? 8 : 0);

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
  return Math.ceil((host.buildPanelMin ? stripW(host) : WIDTH) * scaleNow(host)) + 2 * GAP;
}

// What the limits count now (LayoutRules.counts), once per draft.
const COUNTS = new WeakMap();
const countsOf = doc => {
  if (!COUNTS.has(doc)) COUNTS.set(doc, LayoutRules.counts(doc));
  return COUNTS.get(doc);
};
// (GĐ4b Task 8: the scenery's groups too, by size: Lakes 3/3 in red at the medium island's cap; Task 10: those only
// while the inventory shows its "Lakes & mountains" tab, the panel kept compact)
const SHOWN = ['total', 'desk', 'plant', 'lamp'],
  SHOWN_SCENERY = [...SHOWN, 'lake', 'mountain', 'falls'];
// whether the middle of the panel is the inventory on its scenery tab (main below: no selection, no floor/zone panel)
const onScenery = (host, s) => host.buildTab === 'scenery' && !s.sel.length && s.tool !== 'floor' && s.tool !== 'zone';
const RED = '#ff8b8f',
  ORANGE = '#f5a524',
  GOLD = '#ffd166';

// (soft: off by aria-disabled and a click that does nothing, never disabled, so the focus stays on it: FW4 fix N1)
const NOOP = () => {};
const btn = (
  label,
  onClick,
  { accent = false, off = false, title, active = false, act, big = false, soft = false } = {},
) =>
  h(
    'button',
    {
      'data-action': act,
      className: 'btn' + (accent ? ' btn-accent' : '') + (active ? ' btn-active' : ''),
      disabled: off && !soft,
      'aria-disabled': soft && off ? true : undefined,
      title,
      'aria-label': title || undefined,
      style: {
        padding: big ? '5px 14px' : '3px 8px',
        fontSize: big ? 12 : 11,
        opacity: off && !active ? 0.5 : 1,
        cursor: off ? 'default' : 'pointer',
      },
      onClick: soft && off ? NOOP : onClick,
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
  // a shell stroke refused, or a floor stroke leaving the shore margin's cells out, while dragging (GĐ5 FW2 B7)
  if (g && (g.kind === 'rect' || g.kind === 'line') && g.why)
    return g.ok ? [tr('build.floor.clipped', { why: issueText(g.why) }), GOLD] : [issueText(g.why), RED];
  if (s.status && s.status.code === 'floor.clipped')
    return [tr('build.floor.clipped', { why: issueText(s.status.issue) }), GOLD];
  if (p && p.to && !p.ok && p.why && !g) return [issueText(p.why), RED];
  if (s.status && s.status.code === 'zone.cell') return [tr('build.zone.noDesk'), GOLD];
  // (a lake deleted: what went with it, g3; no refusal)
  if (s.status && s.status.code === 'removed.with') return [EditText.removed(s.status.ds), 'var(--muted)'];
  if (s.status) return [s.status.issue ? issueText(s.status.issue) : EditText.op(s.status.code), RED];
  if (s.hover && !s.hover.id && s.hover.lock && !g) return [tr('build.locked'), 'var(--muted)'];
  if (p) {
    const def = Catalog.get(p.d),
      name = CatalogNames.name(p.d);
    // (a piece hung on a wall, a door or a window, goes on a wall's edge: GĐ5 FW2 B15)
    if (def && LayoutOps.isHung(def)) return [tr('build.placeHintWall', { name }), 'var(--muted)'];
    const hint = def?.layer === 'top' ? tr('build.placeHintTop', { name }) : tr('build.placeHint', { name });
    return [hint, 'var(--muted)'];
  }
  const open = s.issues.filter(q => q.cls === 'pending' || q.cls === 'reject');
  if (open.length) return [tr('build.pending', { n: String(open.length) }) + ' · ' + EditText.open(open[0]), ORANGE];
  if (host.buildBusy || host.buildSaving) return [tr('build.saving'), 'var(--muted)'];
  return [s.dirty ? tr('build.unsaved') : tr('build.draftSaved'), 'var(--muted)'];
}
// The island's counts against their limits: all items, desks, plants, lamps, lakes, mountains, falls.
function counts(host, s) {
  const n = countsOf(s.draft),
    L = Catalog.limitsOf(s.draft.size);
  return (onScenery(host, s) ? SHOWN_SCENERY : SHOWN).map(k => {
    const max = L[k],
      v = n[k] || 0;
    // over its cap (a document saved before its caps fell, GĐ4a Task 12): the tooltip says how many to take away
    const title = v > max ? issueText({ code: 'limit.' + k, args: { n: v, max, over: v - max } }) : undefined;
    return h(
      'span',
      { key: k, title, 'data-count': k, style: { color: v >= max ? RED : 'var(--muted)', whiteSpace: 'nowrap' } },
      CatalogNames.limit(k) + ' ' + tr('build.count', { n: String(v), max: String(max) }),
    );
  });
}
// What keeps Done off, each a button that selects the item it names: for a mountain's shadow over pieces
// (fit.shadow, args.with) those pieces, what is to be moved.
const pick = q => (q.code === 'fit.shadow' && q.args && Array.isArray(q.args.with) ? q.args.with : [q.id]);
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
                onClick: () => host.buildDo({ type: 'select', ids: pick(q) }),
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
    { 'data-panel': 'head', style: { display: 'flex', flexDirection: 'column', gap: 6, flex: '0 0 auto' } },
    h(
      'div',
      { style: { ...ROW, flexWrap: 'nowrap' } },
      h('strong', { style: { color: GOLD, flex: '1 1 auto' } }, tr('build.panel')),
      btn('A−', () => resize(host, -1), {
        act: 'ui-smaller',
        title: tr('build.ui.smaller'),
        off: (host.buildScalePick || 0) <= minPick(host, viewOf(host)),
        soft: true,
      }),
      btn('A+', () => resize(host, 1), {
        act: 'ui-bigger',
        title: tr('build.ui.bigger'),
        off: (host.buildScalePick || 0) >= 1,
        soft: true,
      }),
      btn('?', e => host.buildKeysShow(true, (e && e.currentTarget) || null), { act: 'keys', title: tr('build.keys') }),
      btn('»', e => fold(host, e), { act: 'panel-fold', title: tr('build.panel.fold') }),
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
    h(
      'div',
      { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 8, fontSize: 11 } },
      counts(host, s),
    ),
    open.length ? openList(host, open) : null,
  );
}
// The tool's own panel, else the inventory: what the middle of the panel holds. It gives up its height first (it
// scrolls), down to MAIN_MIN; on a shorter screen the body under the head scrolls as a whole (D15).
const MAIN_MIN = 120;
const INLINE = { display: 'flex', flexDirection: 'column', gap: 4 };
function main(host, s) {
  let el = null;
  if (s.sel.length) el = EditProps.panel(host);
  else if (s.tool === 'floor' || s.tool === 'zone')
    el =
      EditShellPanels.panel(host, INLINE) ||
      h('div', { style: { fontSize: 11, color: 'var(--muted)' } }, tr('build.building.hint'));
  // Select with a building pinned (a click or Enter on its floor, GĐ5 FW2 R3a, B9): its panel over the inventory
  else if (s.tool === 'select' && EditShellPanels.pinned(s) >= 0)
    el = h('div', { style: { ...INLINE, gap: 8 } }, EditShellPanels.panel(host, INLINE), EditInventory.panel(host));
  else el = EditInventory.panel(host);
  return h(
    'div',
    { 'data-panel': 'main', style: { flex: '0 1 auto', minHeight: MAIN_MIN, overflowY: 'auto', paddingRight: 2 } },
    el,
  );
}
// A folded part (a <details>: its body stays in the page, the browser opens and shuts it).
const part = (key, title, ...body) =>
  h(
    'details',
    // (its flex is the stylesheet's, [data-parts] > details, so an opened one's flex-basis 100% wins: re-review R1)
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
    restoreRow(host, s, busy),
  );
}
// Restore previous (GĐ5 Q12): the island before the last Done, asked first (EditUi.dialog 'prev'); off while it is not
// known yet (GET /api/layout/prev under way, or not answered), and with a note when there is none.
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
// Everything under the head: the tools, the status, the middle, the folded parts; it scrolls when the stage is too
// short for them (D15: under 450 px), the head (Undo, Redo, Cancel, Done) always in sight above it.
const BODY = {
  flex: '1 1 auto',
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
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
    icon('«', tr('build.panel.unfold'), e => fold(host, e), 'panel-fold'),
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
  const coarse = isCoarse(host) + 2 * anyCoarse(host),
    scale = scaleNow(host);
  if (k && c && c.k === k && c.min === min && c.lang === lang && c.look === host.look && c.coarse === coarse)
    if (c.scale === scale) return c.el;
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
      onMouseDown: noFocus,
      style: {
        ...PANEL,
        ...(min ? { width: stripW(host), padding: '6px 4px', alignItems: 'center' } : { width: WIDTH, padding: 8 }),
        '--build-ui': scale,
        zoom: 'var(--build-ui)',
      },
    },
    ...(min
      ? strip(host, s, busy, blocked)
      : [
          head(host, s, busy, blocked, open),
          h(
            'div',
            { 'data-panel': 'body', style: BODY },
            h(
              'div',
              { 'data-panel': 'tools', style: { display: 'flex', flexDirection: 'column', gap: 4, flex: 'none' } },
              EditShellUi.tools(host),
              EditShellUi.options(host),
            ),
            status(host, s, open),
            main(host, s),
            // the three folded parts in one row while shut (an opened one takes the whole width, styles.css), so a
            // short screen keeps the middle's room (FW4 fix M2: 1024 x 768 on touch, 44 px headings)
            h(
              'div',
              { 'data-parts': 'row', style: { display: 'flex', flexWrap: 'wrap', columnGap: 8 } },
              view(host, s),
              part('animals', tr('build.critters'), EditProps.animalsPanel(host)),
              island(host, s, busy),
            ),
          ),
        ]),
  );
  host.panelEl = { k, min, lang, look: host.look, coarse, scale, el };
  return el;
}

export const EditPanel = {
  ...{ panel, status: statusOf, pad, restore, fold, isCoarse, textEntry, noFocus },
  ...{ scaleOf, scaleRead, rescale, measure, focusIn, focusBack, keysFrom },
  ...{ WIDTH, STRIP, MAIN_MIN, STEPS },
};
