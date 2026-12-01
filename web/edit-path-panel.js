// The selected path run's panel (docs/specs/2026-11-25-build-panel-b-design.md §4.4; R9 Task 4): the Build panel's
// middle while the Select tool has a run selected (state.pathSel, web/edit-path-sel.js).
//   EditPathPanel.panel(host)  "← Inventory" (data-action="back": the run unselected, as Esc),
//                     "Path · Stone · M cells" (data-path-run), "Change style" and a chip per path style
//                     (data-path-style, today's pressed),
//                     "Delete this run" (data-action="delete-run"; the Delete key does the same). Each change is one
//                     command (EditState pathStyle, delete). The same element while the run, its style and the
//                     language stay
// React elements through h(); every string through tr(). Nothing here runs per frame or per pointer move.
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { Catalog } from './catalog.js';
import { EditShellUi } from './edit-shell-ui.js';

const PANEL = { display: 'flex', flexDirection: 'column', gap: 6 },
  ROW = { display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  BTN = { alignSelf: 'flex-start', padding: '3px 8px', fontSize: 11 },
  DELETE = Object.freeze({ type: 'delete' }),
  BACK = Object.freeze({ type: 'esc' });

function panel(host) {
  const s = host.edit,
    r = s && s.pathSel;
  if (!r) return null;
  const lang = tr('build.pathSel.title') + tr('build.back'),
    c = host.pathPanelEl;
  if (c && c.r === r && c.lang === lang) return c.el;
  const name = EditShellUi.pathName(r.st),
    el = h(
      'div',
      { role: 'region', 'aria-label': tr('build.tool.path'), 'data-section': 'path', style: PANEL },
      h(
        'button',
        {
          className: 'btn',
          'data-action': 'back',
          title: tr('build.back') + ' (Esc)',
          onClick: () => host.buildDo(BACK),
          style: BTN,
        },
        tr('build.back'),
      ),
      h(
        'strong',
        { 'data-path-run': r.path.length, style: { fontSize: 12 } },
        tr('build.pathSel.title', { st: name, n: String(r.path.length) }),
      ),
      h(
        'div',
        { style: ROW },
        h('span', { style: { fontSize: 10, color: 'var(--muted)' } }, tr('build.pathSel.restyle')),
        ...Catalog.PATH_STYLES.map(st =>
          EditShellUi.chip(EditShellUi.pathName(st), () => host.buildDo({ type: 'pathStyle', st }), {
            on: st === r.st,
            swatch: EditShellUi.PATH_SWATCH[st] || null,
            data: { key: st, 'data-path-style': st },
          }),
        ),
      ),
      h(
        'button',
        {
          className: 'btn',
          'data-action': 'delete-run',
          title: tr('build.pathSel.delete') + ' (Delete)',
          onClick: () => host.buildDo(DELETE),
          style: BTN,
        },
        tr('build.pathSel.delete'),
      ),
    );
  host.pathPanelEl = { r, lang, el };
  return el;
}

export const EditPathPanel = { panel };
