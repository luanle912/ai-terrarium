// The Build panel's onboarding (docs/specs/2026-12-07-build-panel-ux-design.md §6): the "Quick start" card the middle
// shows above the tool's own content until it is dismissed once, and the Guide page (the rail's pages group,
// data-page="help") with the same four steps and the keys, there to open again any time.
//   EditOnboard.seen(host)     whether the card was dismissed (host.storage, the page's localStorage handle or null;
//                              read once per page into host.buildToured: a storage that throws counts as not seen)
//   EditOnboard.dismiss(host)  gone for good (kept under ai-terrarium.buildTour; a storage that throws: for this
//                              visit), the panel drawn again
//   EditOnboard.card(host)     the card (data-section="tour"), or null once seen
//   EditOnboard.page(host)     the Guide page
// React elements through h(); every string through tr(). Nothing here runs per frame or per pointer move.
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { EditIcons } from './edit-icons.js';

const KEY = 'ai-terrarium.buildTour',
  GOLD = '#ffd166';
function seen(host) {
  if (host.buildToured === undefined) {
    let v = false;
    try {
      v = !!(host.storage && host.storage.getItem(KEY) === 'done');
    } catch (e) {
      v = false;
    }
    host.buildToured = v;
  }
  return host.buildToured;
}
function dismiss(host) {
  host.buildToured = true;
  try {
    if (host.storage) host.storage.setItem(KEY, 'done');
  } catch (e) {
    // (private window, storage off: gone for this visit only)
  }
  if (host.buildUi) host.buildUi(true);
}

// the four steps: an icon and a line each
const STEPS = [
  ['armchair', () => tr('build.tour.step1')],
  ['mouse-pointer-2', () => tr('build.tour.step2')],
  ['grid-2x2', () => tr('build.tour.step3')],
  ['tree-palm', () => tr('build.tour.step4')],
];
function steps() {
  return h(
    'ol',
    { style: { margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 7 } },
    STEPS.map(([icon, line], i) =>
      h(
        'li',
        { key: i, 'data-step': i + 1, style: { display: 'flex', gap: 8, alignItems: 'flex-start' } },
        h(
          'span',
          {
            'aria-hidden': true,
            style: {
              flex: 'none',
              width: 22,
              height: 22,
              borderRadius: 11,
              display: 'grid',
              placeItems: 'center',
              border: '1px solid var(--border)',
              color: GOLD,
            },
          },
          EditIcons.icon(icon, 13),
        ),
        h('span', { style: { fontSize: 11, lineHeight: '15px' } }, line()),
      ),
    ),
  );
}
const BOX = {
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  padding: 10,
  border: '1px solid ' + GOLD,
  borderRadius: 8,
  background: 'rgba(255, 209, 102, 0.06)',
};
const title = () =>
  h(
    'strong',
    { style: { display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, color: GOLD } },
    EditIcons.icon('circle-question-mark', 14),
    tr('build.tour.title'),
  );
function card(host) {
  if (seen(host)) return null;
  return h(
    'section',
    { 'data-section': 'tour', 'aria-label': tr('build.tour.title'), style: BOX },
    title(),
    steps(),
    h(
      'div',
      { style: { display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' } },
      h('span', { style: { fontSize: 10, color: 'var(--muted)' } }, tr('build.tour.again')),
      h(
        'button',
        {
          className: 'btn btn-accent',
          'data-action': 'tour-ok',
          onClick: () => dismiss(host),
          style: { flex: 'none', padding: '4px 12px', fontSize: 11 },
        },
        tr('build.tour.ok'),
      ),
    ),
  );
}

// the keys worth knowing first (the full list: ?, the shortcuts' dialog)
const KEYS = [
  ['/', () => tr('build.tour.k.find')],
  ['R', () => tr('build.tour.k.turn')],
  ['Ctrl+D', () => tr('build.tour.k.dup')],
  ['Delete', () => tr('build.tour.k.del')],
  ['Esc', () => tr('build.tour.k.esc')],
  ['Ctrl+Z', () => tr('build.tour.k.undo')],
  ['1–9', () => tr('build.tour.k.digits')],
  ['?', () => tr('build.tour.k.all')],
];
const KBD = {
  fontFamily: 'inherit',
  fontSize: 10,
  padding: '0 5px',
  border: '1px solid var(--border)',
  borderRadius: 3,
  justifySelf: 'start',
};
function page() {
  return h(
    'div',
    { 'data-page': 'help', style: { display: 'flex', flexDirection: 'column', gap: 12 } },
    h('div', { style: BOX }, title(), steps()),
    h(
      'section',
      { 'aria-label': tr('build.tour.keys'), style: { display: 'flex', flexDirection: 'column', gap: 6 } },
      h('strong', { style: { fontSize: 11 } }, tr('build.tour.keys')),
      h(
        'dl',
        {
          'data-keys': '',
          style: { margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 10px', fontSize: 11 },
        },
        KEYS.flatMap(([k, what]) => [
          h('dt', { key: k + '-k' }, h('kbd', { style: KBD }, k)),
          h('dd', { key: k + '-d', style: { margin: 0, color: 'var(--muted)' } }, what()),
        ]),
      ),
    ),
  );
}

export const EditOnboard = { seen, dismiss, card, page, KEY };
