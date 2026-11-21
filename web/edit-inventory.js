// The builder's inventory (docs/specs/2026-11-20-island-builder-design.md §7, §10): what can be put on the island, by
// group, each piece with its picture, its name and how many the island holds over its max (Catalog.maxOf); a piece
// greyed, saying why, when a limit stops it (its group's, its own, the total) or its event is off. React elements
// through h(); the office's builder state (host.edit, web/office-build.js) is read, never kept here.
//   EditInventory.groups({ doc, events })  [{ id, items: [cell] }]: office, pantry, outdoor, build, block, and event
//                     while the event is on or the document holds one of its pieces; cell = { def, group, n, max, off,
//                     why, note }: n the document's items of it (hidden ones too, as limit.item counts), why the issue
//                     that greys it ({ code, args }: limit.<group>, limit.item, limit.total, event.hidden), note the
//                     line a place with people's or animals' life says (it works only where it is placed). Only
//                     movable, placeable pieces the editor puts down. The build group (GĐ3 Task 15, BUILD in its order)
//                     holds what goes into or onto the shell: the doors, the windows of three sizes, the pieces hung on
//                     the walls (put up on the edge under the pointer, web/edit-tools.js), the bookshelf, the stairs
//                     and the zone sign; no other hung piece is offered. A counter-top piece (layer 'top': the espresso
//                     machine, the desk lamp) goes into a free slot of a table, a counter or a shelf, its note says so.
//                     An event's pieces (the big tree, the church) are the event group's; they stand only on their own
//                     cell, so a click puts one there.
//   EditInventory.grid(group, { thumb, active, onPick })  the group's cells (thumb(def) a picture's URL or null)
//   EditInventory.panel(host)  the panel while building: the group tabs, the cells, the notes; the same element
//                     while nothing it shows changed (React then leaves it alone: no render per pointer move)
//   EditInventory.WIDTH  the panel's width (px, border box): the toolbar keeps clear of it (web/edit-ui.js)
// The pictures are web/edit-thumb.js's.
import { tr } from './i18n.js';
import { Catalog } from './catalog.js';
import { CatalogNames } from './catalog-names.js';
import { LayoutDefault } from './layout-default.js';
import { LayoutRules } from './layout-rules.js';
import { SceneLayout } from './scene-layout.js';
import { EditText } from './edit-text.js';
import { EditThumb } from './edit-thumb.js';
import { h } from './office-scene.js';

const GROUPS = ['office', 'pantry', 'outdoor', 'build', 'block', 'event'];
// the build group, in this order (taken out of their catalogue groups)
const BUILD = Object.freeze([
  ...['door.plain', 'door.glass', 'door.exit', 'wall.window-small', 'wall.window', 'wall.window-wide'],
  ...['clock', 'usage-board', 'wall.decor', 'wall.ledges', 'wall.books', 'bookshelf', 'stairs', 'sign.zone'],
]);
const GROUP_NAME = {
  office: () => tr('build.group.office'),
  pantry: () => tr('build.group.pantry'),
  outdoor: () => tr('build.group.outdoor'),
  build: () => tr('build.group.build'),
  block: () => tr('build.group.block'),
  event: () => tr('build.group.event'),
};
// The places whose life runs only where they are placed: no bench, nobody rests outside; no igloo, no bears...
const NOTE = {
  bench: () => tr('build.place.bench'),
  igloo: () => tr('build.place.igloo'),
  'block.smoking': () => tr('build.place.smoking'),
  'block.kennel': () => tr('build.place.kennel'),
  'lamp.desk': () => tr('build.place.desk'),
};
const noteOf = def =>
  NOTE[def.id]
    ? NOTE[def.id]()
    : def.layer === 'top'
      ? tr('build.place.top')
      : def.layer === 'mount'
        ? tr('build.place.wall')
        : null;
const CELL_W = 72,
  { W: THUMB_W, H: THUMB_H } = EditThumb;

// The definitions the inventory offers, by group, in the catalogue's order (made once: the catalogue is fixed).
let byGroup = null;
function defs() {
  if (byGroup) return byGroup;
  byGroup = new Map(GROUPS.map(g => [g, []]));
  for (const id of BUILD) {
    const d = Catalog.get(id);
    if (d && Catalog.placeable(d) && d.movable) byGroup.get('build').push(d);
  }
  for (const d of Catalog.all()) {
    if (!Catalog.placeable(d) || !(d.movable || d.event) || d.layer === 'mount' || BUILD.includes(d.id)) continue;
    const g = d.event ? 'event' : d.group;
    if (byGroup.has(g)) byGroup.get(g).push(d);
  }
  return byGroup;
}

// The limit that stops one more of def, or null.
function whyOff(def, n, counts, events) {
  const L = Catalog.LIMITS;
  if (def.event && !events.includes(def.event)) return { code: 'event.hidden', args: { event: def.event } };
  if (def.limit !== 'total' && (counts[def.limit] || 0) >= L[def.limit])
    return { code: 'limit.' + def.limit, args: { max: L[def.limit] } };
  if (n >= Catalog.maxOf(def)) return { code: 'limit.item', args: { max: Catalog.maxOf(def) } };
  if ((counts.total || 0) >= L.total) return { code: 'limit.total', args: { max: L.total } };
  return null;
}

// Worked out once per document (and events): O(items).
let memo = { doc: null, events: null, out: null };
function groups({ doc, events = [] }) {
  if (memo.doc === doc && memo.events === events) return memo.out;
  const counts = LayoutRules.counts(doc),
    per = new Map();
  let held = false;
  for (const it of doc.items) {
    per.set(it.d, (per.get(it.d) || 0) + 1);
    if (!held && Catalog.get(it.d)?.event) held = true;
  }
  const out = [];
  for (const [id, list] of defs()) {
    if (id === 'event' && !held && !list.some(d => events.includes(d.event))) continue;
    if (!list.length) continue;
    const items = list.map(def => {
      const n = per.get(def.id) || 0,
        why = whyOff(def, n, counts, events);
      return {
        def,
        group: id,
        n,
        max: Catalog.maxOf(def),
        off: !!why,
        why,
        note: noteOf(def),
      };
    });
    out.push({ id, items });
  }
  memo = { doc, events, out };
  return out;
}

// ---- the elements ----
const count = c => tr('build.count', { n: String(c.n), max: String(c.max) });
function cell(c, { thumb: pic, active, onPick }) {
  const name = CatalogNames.name(c.def.id),
    why = c.why ? EditText.issue(c.why) : null,
    title = [name + ' · ' + count(c), why, c.note].filter(Boolean).join('\n'),
    url = pic(c.def),
    on = active === c.def.id;
  return h(
    'button',
    {
      key: c.def.id,
      className: 'btn' + (on ? ' btn-active' : ''),
      'data-d': c.def.id,
      'aria-disabled': c.off,
      'aria-pressed': on,
      title,
      onClick: () => !c.off && onPick && onPick(c),
      style: {
        width: CELL_W,
        padding: '3px 2px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 1,
        opacity: c.off ? 0.4 : 1,
        cursor: c.off ? 'not-allowed' : 'pointer',
        outline: on ? '2px solid #ffd166' : 'none',
      },
    },
    url
      ? h('img', { src: url, alt: '', width: THUMB_W, height: THUMB_H, style: { imageRendering: 'pixelated' } })
      : // no picture (no document, as in the tests): an empty frame
        h('span', {
          style: { width: THUMB_W - 8, height: THUMB_H - 8, margin: 4, border: '1px dashed var(--border)' },
        }),
    h(
      'span',
      {
        // two lines at most (the longest names, tests/text-fit.test.mjs, fit one)
        style: {
          fontSize: 10,
          lineHeight: '11px',
          height: 22,
          width: CELL_W - 6,
          overflow: 'hidden',
          textAlign: 'center',
          overflowWrap: 'anywhere',
        },
      },
      name,
    ),
    h('span', { style: { fontSize: 9, color: c.off ? '#ff8b8f' : 'var(--muted)' } }, count(c)),
  );
}
function grid(group, opts) {
  return h(
    'div',
    { style: { display: 'grid', gridTemplateColumns: `repeat(3, ${CELL_W}px)`, gap: 4 } },
    group.items.map(c => cell(c, opts)),
  );
}

// three cells and their gaps, the padding, the border and room for a scroll bar
const WIDTH = 3 * CELL_W + 2 * 4 + 16 + 4 + 14;
const PANEL = {
  position: 'absolute',
  zIndex: 100,
  top: 10,
  left: 10,
  width: WIDTH,
  boxSizing: 'border-box',
  background: 'var(--surface)',
  border: '2px solid var(--border)',
  color: 'var(--fg)',
  fontSize: 12,
  boxShadow: '2px 2px 0 rgba(0,0,0,0.35)',
  padding: 8,
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  maxHeight: 'calc(100% - 72px)',
  overflowY: 'auto',
};
// A click: an event's piece that does not move straight onto its own cell; another piece (the big tree too, movable
// since GĐ3 Task 12) taken up to place (again: put back).
function pick(host, c) {
  const def = c.def,
    s = host.edit;
  if (def.event && !def.movable) {
    const at = LayoutDefault.eventItems(def.event).find(e => e.d === def.id);
    if (at) host.buildDo({ type: 'add', d: def.id, x: at.x, y: at.y, f: at.f || 0 });
    return;
  }
  if (s.tool === 'place' && s.placing && s.placing.d === def.id) host.buildDo({ type: 'esc' });
  else host.buildDo({ type: 'pick', d: def.id });
}
function panel(host) {
  const s = host.edit;
  if (!host.building || !s) return null;
  const events = s.events,
    gs = groups({ doc: s.draft, events }),
    tab = gs.some(g => g.id === host.buildTab) ? host.buildTab : gs[0].id,
    active = s.tool === 'place' && s.placing ? s.placing.d : null,
    fresh = events.length > 0 && SceneLayout.own(),
    lang = tr('build.inventory'),
    m = host.invEl;
  if (m && m.gs === gs && m.tab === tab && m.active === active && m.fresh === fresh && m.look === host.look)
    if (m.lang === lang) return m.el;
  // one line per note: the pieces sharing one (the counter-top ones) named together
  const g = gs.find(q => q.id === tab),
    notes = [];
  for (const c of g.items) {
    if (!c.note) continue;
    const n = notes.find(q => q.note === c.note);
    if (n) n.names.push(CatalogNames.name(c.def.id));
    else notes.push({ note: c.note, names: [CatalogNames.name(c.def.id)] });
  }
  const el = h(
    'div',
    { role: 'region', 'aria-label': lang, 'data-section': 'inventory', style: PANEL },
    h('strong', { style: { color: '#ffd166' } }, lang),
    h(
      'div',
      { role: 'tablist', style: { display: 'flex', flexWrap: 'wrap', gap: 3, maxWidth: 3 * CELL_W + 8 } },
      gs.map(q =>
        h(
          'button',
          {
            key: q.id,
            role: 'tab',
            'data-group': q.id,
            'aria-selected': q.id === tab,
            className: 'btn' + (q.id === tab ? ' btn-active' : ''),
            style: { padding: '2px 6px', fontSize: 11 },
            onClick: () => {
              host.buildTab = q.id;
              host.buildUi(true);
            },
          },
          GROUP_NAME[q.id]() + (q.id === 'event' && fresh ? ' •' : ''),
        ),
      ),
    ),
    tab === 'event' && fresh
      ? h('div', { style: { fontSize: 10, color: '#ffd166', maxWidth: 3 * CELL_W + 8 } }, tr('build.event.new'))
      : null,
    grid(g, { thumb: def => EditThumb.of(host, def), active, onPick: c => pick(host, c) }),
    notes.length
      ? h(
          'ul',
          { style: { margin: 0, paddingLeft: 14, fontSize: 10, color: 'var(--muted)', maxWidth: 3 * CELL_W } },
          notes.map(c => h('li', { key: c.note }, c.names.join(', ') + ': ' + c.note)),
        )
      : null,
  );
  host.invEl = { gs, tab, active, fresh, look: host.look, lang, el };
  return el;
}

export const EditInventory = { groups, grid, panel, GROUPS, BUILD, CELL_W, WIDTH };
