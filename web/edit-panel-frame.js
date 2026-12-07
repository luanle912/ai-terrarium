// The Build panel's frame (docs/history.md#build-panel-b §4.1, §4.2; R9 Task 1): the head and the foot,
// which stay, and the middle, which follows what is being done. The rail between the head and the foot, on the left
// of the middle, is web/edit-rail.js's; the root that lays them out is web/edit-panel.js's.
//   head    (data-panel="head", one row) "Build", ↶ Undo, ↷ Redo, Cancel, Done (the accent), A−, A+, ?, »; where the
//           row would not hold them all in this language and on this pointer (headFits), A−, A+ and ? go into a ⋮ menu
//           (a <details data-menu="more">)
//   middle  (data-panel="middle") a hint line of one fixed line (data-hint: the page's name, the piece being placed,
//           a locked piece under the pointer, else the tool's caption, EditShellUi.caption; the rest "…" and the whole
//           in its tooltip), then what scrolls: an open page (web/edit-pages.js: View, Island, the issues' list), else
//           Select many (on a touch screen, or while on), the tool's options (EditShellUi.options) and what the tool
//           works with: the selection's item panel (web/edit-props.js), a path run's (web/edit-path-panel.js); Floor
//           or Zone: the building or zone panel (web/edit-shell-panels.js); Select with a building pinned: its panel
//           over the inventory; else the inventory (web/edit-inventory.js)
//   foot    (data-panel="foot", one row, at most two lines) the draft's state (data-draft: ✓ saved, saving, not saved
//           yet, failed), then the status (role="status": a refusal in red, a fix to make in gold, what went with a
//           piece deleted) in the counters' place while there is one, else the counters (data-count: all items, and
//           while the middle is the inventory the limits its tab's pieces count toward), and "N to fix"
//           (data-action="issues", red when one is refused, else orange) opening the issues' page
//   EditPanelFrame.places(host)  whether the panel shows the inventory on the places (open, not folded, no page, the
//           middle the inventory, EditInventory.onPlaces): the dock's marker shows then (web/edit-overlay.js)
//   EditPanelFrame.line(host)  [text, colour, kind]: the panel's line (kind 'alert', 'hint', 'pending' or 'draft');
//           EditPanel.status is its first two
// React elements through h(); every string through tr(). Nothing here runs per frame or per pointer move.
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { Catalog } from './catalog.js';
import { LayoutOps } from './layout-ops.js';
import { CatalogNames } from './catalog-names.js';
import { LayoutRules } from './layout-rules.js';
import { EditText } from './edit-text.js';
import { EditInventory } from './edit-inventory.js';
import { EditProps } from './edit-props.js';
import { EditPathPanel } from './edit-path-panel.js';
import { EditShellUi } from './edit-shell-ui.js';
import { EditShellPanels } from './edit-shell-panels.js';
import { EditRail } from './edit-rail.js';
import { EditPages } from './edit-pages.js';
import { EditOnboard } from './edit-onboard.js';

const RED = '#ff8b8f',
  ORANGE = '#f5a524',
  GOLD = '#ffd166',
  MUTED = 'var(--muted)';
const issueText = EditText.issue;
const { btn, ROW } = EditPages;

// ---- the line: what is wrong under the pointer (a drag's, the piece being placed), else what was refused (alerts);
// what the pointer is about to do (hints); what is left to fix; the save's state ----
function line(host) {
  const s = host.edit,
    g = s.drag,
    p = s.tool === 'place' ? s.placing : null;
  if (g && g.kind === 'move' && !g.ok && g.why) return [issueText(g.why), RED, 'alert'];
  // a shell stroke refused, or a floor stroke leaving the shore margin's cells out, while dragging (GĐ5 FW2 B7)
  if (g && (g.kind === 'rect' || g.kind === 'line') && g.why)
    return g.ok
      ? [tr('build.floor.clipped', { why: issueText(g.why) }), GOLD, 'alert']
      : [issueText(g.why), RED, 'alert'];
  if (s.status && s.status.code === 'floor.clipped')
    return [tr('build.floor.clipped', { why: issueText(s.status.issue) }), GOLD, 'alert'];
  if (p && p.to && !p.ok && p.why && !g) return [issueText(p.why), RED, 'alert'];
  if (s.status && s.status.code === 'zone.cell') return [tr('build.zone.noDesk'), GOLD, 'alert'];
  // (a lake deleted: what went with it, g3; no refusal)
  if (s.status && s.status.code === 'removed.with') return [EditText.removed(s.status.ds), MUTED, 'alert'];
  if (s.status) return [s.status.issue ? issueText(s.status.issue) : EditText.op(s.status.code), RED, 'alert'];
  if (s.hover && !s.hover.id && s.hover.lock && !g) return [tr('build.locked'), MUTED, 'hint'];
  if (p) {
    const def = Catalog.get(p.d),
      name = CatalogNames.name(p.d);
    // (a piece hung on a wall, a door or a window, goes on a wall's edge: GĐ5 FW2 B15)
    if (def && LayoutOps.isHung(def)) return [tr('build.placeHintWall', { name }), MUTED, 'hint'];
    const hint = def?.layer === 'top' ? tr('build.placeHintTop', { name }) : tr('build.placeHint', { name });
    return [hint, MUTED, 'hint'];
  }
  const open = openOf(s);
  if (open.length)
    return [tr('build.pending', { n: String(open.length) }) + ' · ' + EditText.open(open[0]), ORANGE, 'pending'];
  if (host.buildBusy || host.buildSaving) return [tr('build.saving'), MUTED, 'draft'];
  return [s.dirty ? tr('build.unsaved') : tr('build.draftSaved'), MUTED, 'draft'];
}
const openOf = s => s.issues.filter(q => q.cls === 'pending' || q.cls === 'reject');

// ---- the head ----
// Whether the head's one row holds every button in this language: the panel's 340 px of middle and its 44 px rail, less
// the borders and the head's padding; each button its text's width at the panel's JetBrains Mono (EditRail.fitsTwo's
// measure) and its padding and borders, at least 32 px (44 on any touch screen); a gap of 3 between two.
const HEAD_PX = 384 - 4 - 8,
  HEAD_GAP = 3;
const textW = (text, size) => {
  let w = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0);
    w += c >= 0x2e80 ? size : c >= 0x300 && c <= 0x36f ? 0 : size * 0.6;
  }
  return w;
};
function headFits(host) {
  const min = EditRail.anyCoarse(host) ? 44 : 32,
    b = (text, size, pad) => Math.max(min, textW(text, size) + 2 * pad + 4),
    fixed =
      textW(tr('build.button'), 12) +
      2 * min + // ↶ ↷
      b(tr('build.cancel'), 11, 8) +
      b(tr('build.done'), 12, 10) +
      min; // »
  // (nine in the row: eight gaps)
  return { all: fixed + 2 * b('A−', 11, 8) + min + 8 * HEAD_GAP <= HEAD_PX, min };
}
// The ⋮ menu shut after a click on A−, A+ or ? in it, on Esc and on a press outside it (shutMenu; T1 review P3), the
// focus that was in it handed to its ⋮ (never left on a button no longer shown): close(d) its ⋮; shut(e) the ⋮ of the
// menu clicked in, else the button clicked
function close(d) {
  const sum = d.querySelector ? d.querySelector('summary') : null,
    doc = d.ownerDocument,
    at = doc ? doc.activeElement : null;
  d.open = false;
  if (sum && sum.focus && at && at !== sum && d.contains && d.contains(at)) sum.focus({ preventScroll: true });
  return sum;
}
const shut = e => {
  const b = e && e.currentTarget,
    d = b && b.closest ? b.closest('details[open]') : null;
  return (d && close(d)) || b || null;
};
function sizers(host, ui) {
  return [
    btn('A−', e => (ui.resize(host, -1), shut(e)), {
      act: 'ui-smaller',
      title: tr('build.ui.smaller'),
      off: !ui.canSmaller(host),
      soft: true,
    }),
    btn('A+', e => (ui.resize(host, 1), shut(e)), {
      act: 'ui-bigger',
      title: tr('build.ui.bigger'),
      off: !ui.canBigger(host),
      soft: true,
    }),
    // (the dialog's opener the ⋮ in the menu: the focus goes back there as it shuts)
    btn('?', e => host.buildKeysShow(true, shut(e)), {
      act: 'keys',
      title: tr('build.keys'),
    }),
  ];
}
// The ⋮ menu shut (Esc, a press outside it: web/office-build-input.js), when it is open under root and target (the
// press's) is not in it: whether it was
function shutMenu(root, target = null) {
  const d = root && root.querySelector ? root.querySelector('[data-section="panel"] [data-menu="more"][open]') : null;
  if (!d || (target && d.contains && d.contains(target))) return false;
  close(d);
  return true;
}
function more(host, ui) {
  return h(
    'details',
    { 'data-menu': 'more', style: { position: 'relative', flex: 'none' } },
    h(
      'summary',
      {
        className: 'btn',
        'data-action': 'more',
        title: tr('build.more'),
        'aria-label': tr('build.more'),
        style: {
          listStyle: 'none',
          minWidth: 32,
          boxSizing: 'border-box',
          padding: '0 8px',
          textAlign: 'center',
          cursor: 'pointer',
          userSelect: 'none',
        },
      },
      '⋮',
    ),
    h(
      'div',
      {
        style: {
          position: 'absolute',
          right: 0,
          top: 'calc(100% + 4px)',
          zIndex: 3,
          display: 'flex',
          gap: 4,
          padding: 4,
          background: 'var(--surface)',
          border: '2px solid var(--border)',
          boxShadow: '2px 2px 0 rgba(0,0,0,0.35)',
        },
      },
      ...sizers(host, ui),
    ),
  );
}
function head(host, s, busy, blocked, open, ui) {
  const title = tr('build.button'),
    fit = headFits(host);
  return h(
    'div',
    {
      'data-panel': 'head',
      style: {
        ...ROW,
        gap: HEAD_GAP,
        flexWrap: 'nowrap',
        flex: '0 0 auto',
        padding: '6px 4px',
        borderBottom: '1px solid var(--border)',
      },
    },
    h(
      'strong',
      {
        title,
        style: {
          color: GOLD,
          flex: '1 1 auto',
          minWidth: 0,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        },
      },
      title,
    ),
    // (the two glyphs a size up: at 11 px they read small, T1 review P12)
    btn('↶', () => host.buildDo({ type: 'undo' }), {
      off: busy || !s.past.length,
      title: tr('build.undo') + ' (Ctrl+Z)',
      act: 'undo',
      glyph: true,
    }),
    btn('↷', () => host.buildDo({ type: 'redo' }), {
      off: busy || !s.future.length,
      title: tr('build.redo') + ' (Ctrl+Y)',
      act: 'redo',
      glyph: true,
    }),
    btn(tr('build.cancel'), () => host.leaveBuild('cancel'), { off: busy, act: 'cancel' }),
    btn(tr('build.done'), () => host.leaveBuild('done'), {
      act: 'done',
      accent: true,
      big: true,
      off: busy || blocked,
      title: blocked ? tr('build.pending', { n: String(open.length) }) : tr('build.done'),
    }),
    ...(fit.all ? sizers(host, ui) : [more(host, ui)]),
    btn('»', e => EditRail.fold(host, e), { act: 'panel-fold', title: tr('build.panel.fold') }),
  );
}

// ---- the middle ----
const INLINE = { display: 'flex', flexDirection: 'column', gap: 4 };
function work(host, s) {
  // one piece selected: its card, the inventory under it (the place being browsed kept; spec 2026-12-07 §4)
  if (s.sel.length === 1)
    return h('div', { style: { ...INLINE, gap: 10 } }, EditProps.panel(host), EditInventory.panel(host));
  if (s.sel.length) return EditProps.panel(host);
  // (a path run selected with Select, R9 Task 4)
  if (s.pathSel) return EditPathPanel.panel(host);
  if (s.tool === 'floor' || s.tool === 'zone')
    return (
      EditShellPanels.panel(host, INLINE) ||
      h('div', { style: { fontSize: 11, color: MUTED } }, tr('build.building.hint'))
    );
  // Select with a building pinned (a click or Enter on its floor, GĐ5 FW2 R3a, B9): its panel over the inventory
  if (s.tool === 'select' && EditShellPanels.pinned(s) >= 0)
    return h('div', { style: { ...INLINE, gap: 8 } }, EditShellPanels.panel(host, INLINE), EditInventory.panel(host));
  return EditInventory.panel(host);
}
// whether the middle is the inventory (no page, nothing selected, no building or zone panel in its place)
const onInventory = (s, pg) => !pg && !s.sel.length && !s.pathSel && s.tool !== 'floor' && s.tool !== 'zone';
function places(host) {
  const s = host.edit;
  if (!host.building || !s || host.buildPanelMin || !onInventory(s, EditRail.page(host))) return false;
  return EditInventory.onPlaces(host);
}
const PAGE_TITLE = {
  view: () => tr('build.part.view'),
  island: () => tr('build.part.island'),
  help: () => tr('build.part.help'),
};
function hint(host, s, pg, open) {
  let el, text;
  if (pg) {
    text = pg === 'issues' ? tr('build.pending', { n: String(open.length) }) : PAGE_TITLE[pg]();
    el = h('strong', { style: { color: GOLD } }, text);
  } else {
    const [said, , kind] = line(host);
    if (kind === 'hint') el = text = said;
    else [el, text] = EditShellUi.caption(host);
  }
  return h(
    'div',
    {
      'data-hint': pg || s.tool,
      title: text,
      style: {
        flex: 'none',
        height: 16,
        lineHeight: '16px',
        fontSize: 11,
        color: MUTED,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      },
    },
    el,
  );
}
function middle(host, s, busy, open, pg) {
  const multi = !!s.view.multi,
    body = pg
      ? [
          pg === 'view'
            ? EditPages.view(host)
            : pg === 'island'
              ? EditPages.island(host, busy)
              : pg === 'help'
                ? EditOnboard.page(host)
                : EditPages.issues(host, open),
        ]
      : [
          // the Quick start card until dismissed once (spec 2026-12-07 §6)
          EditOnboard.card(host),
          // Select many (GĐ4a Q10): a tap or a click on a piece adds it to the selection or takes it out, as Shift
          // does; on a touch screen, or while it is on
          EditRail.isCoarse(host) || multi
            ? h(
                'div',
                { key: 'multi', style: ROW },
                EditShellUi.chip(tr('build.multi'), () => host.buildDo({ type: 'view', patch: { multi: !multi } }), {
                  on: multi,
                  title: tr('build.keys.multi'),
                  data: { 'data-action': 'multi' },
                }),
              )
            : null,
          EditShellUi.options(host),
          work(host, s),
        ];
  return h(
    'div',
    {
      'data-panel': 'middle',
      style: {
        flex: '1 1 auto',
        minWidth: 0,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        padding: 6,
      },
    },
    hint(host, s, pg, open),
    h(
      'div',
      {
        'data-scroll': '',
        // (the middle's height all its own: the content from the top, what is left below it)
        style: {
          flex: '1 1 auto',
          minHeight: 0,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          paddingRight: 2,
        },
      },
      ...body,
    ),
  );
}

// ---- the foot ----
// What the limits count now (LayoutRules.counts), once per draft.
const COUNTS = new WeakMap();
const countsOf = doc => {
  if (!COUNTS.has(doc)) COUNTS.set(doc, LayoutRules.counts(doc));
  return COUNTS.get(doc);
};
// the limits a tab's pieces count toward, in this order (GĐ4b Task 10: the scenery's only on its tab)
const ORDER = ['desk', 'plant', 'lamp', 'lake', 'mountain', 'falls', 'restroom', 'smoking', 'church', 'kennel'];
function tabLimits(host) {
  const cells = EditInventory.view(host).cells;
  if (!cells.length) return [];
  const has = new Set(cells.map(c => c.def.limit));
  return ORDER.filter(k => has.has(k));
}
function counts(host, s, pg) {
  const n = countsOf(s.draft),
    L = Catalog.limitsOf(s.draft.size),
    keys = ['total', ...(onInventory(s, pg) ? tabLimits(host) : [])];
  return keys.map(k => {
    const max = L[k],
      v = n[k] || 0;
    // over its cap (a document saved before its caps fell, GĐ4a Task 12): the tooltip says how many to take away
    const title = v > max ? issueText({ code: 'limit.' + k, args: { n: v, max, over: v - max } }) : undefined;
    return h(
      'span',
      { key: k, title, 'data-count': k, style: { color: v >= max ? RED : MUTED, whiteSpace: 'nowrap' } },
      CatalogNames.limit(k) + ' ' + tr('build.count', { n: String(v), max: String(max) }),
    );
  });
}
const CLAMP = {
  flex: '1 1 0',
  minWidth: 0,
  display: '-webkit-box',
  WebkitBoxOrient: 'vertical',
  WebkitLineClamp: 2,
  overflow: 'hidden',
  overflowWrap: 'anywhere',
};
const FAILED = /^build\.(saveFailed|tooBig|draftRefused)$/;
function draft(host, s) {
  const failed = !!(host.buildNote && FAILED.test(host.buildNote.key));
  const [text, colour] = failed
    ? ['✕ ' + tr('build.draft.failed'), RED]
    : host.buildBusy || host.buildSaving
      ? [tr('build.saving'), MUTED]
      : s.dirty
        ? [tr('build.unsaved'), MUTED]
        : ['✓ ' + tr('build.draftSaved'), MUTED];
  return h('span', { 'data-draft': failed ? 'failed' : 'ok', style: { color: colour, whiteSpace: 'nowrap' } }, text);
}
function foot(host, s, open, pg) {
  const [said, colour, kind] = line(host),
    alert = kind === 'alert',
    rejected = open.some(q => q.cls === 'reject');
  return h(
    'div',
    {
      'data-panel': 'foot',
      style: {
        ...ROW,
        flex: '0 0 auto',
        columnGap: 10,
        rowGap: 2,
        padding: '4px 6px',
        fontSize: 10,
        lineHeight: '14px',
        borderTop: '1px solid var(--border)',
      },
    },
    draft(host, s),
    // (a long refusal shares the row and is cut at two lines, the whole in its tooltip: the foot stays at most two
    // lines, T1 review P8)
    h(
      'span',
      {
        role: 'status',
        'aria-live': 'polite',
        title: alert ? said : undefined,
        style: alert ? { ...CLAMP, color: colour } : { color: colour },
      },
      alert ? said : null,
    ),
    ...(alert ? [] : counts(host, s, pg)),
    open.length
      ? h(
          'button',
          {
            className: 'btn',
            'data-action': 'issues',
            'aria-pressed': pg === 'issues',
            title: tr('build.pending', { n: String(open.length) }) + ' · ' + EditText.open(open[0]),
            onClick: () => EditRail.openPage(host, 'issues'),
            style: {
              marginLeft: 'auto',
              padding: '0 6px',
              fontSize: 10,
              color: rejected ? RED : ORANGE,
              borderColor: rejected ? RED : ORANGE,
              whiteSpace: 'nowrap',
            },
          },
          tr('build.issues', { n: String(open.length) }),
        )
      : null,
  );
}

export const EditPanelFrame = { head, middle, foot, line, headFits, openOf, shutMenu, places };
